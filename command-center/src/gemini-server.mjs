import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

const INSTANCE_NAME = process.env.GEMINI_INSTANCE_NAME || "gemini";
const HUB_DATA =
  process.env.ANTIGRAVITY_COMMAND_CENTER_DATA ||
  path.join(
    process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local"),
    "AntigravityCommandCenter",
    "data"
  );
const GEMINI_CLI_HOME =
  process.env.GEMINI_CLI_HOME || path.join(HUB_DATA, "profiles", INSTANCE_NAME);
const GEMINI_CLI_JS = process.env.GEMINI_CLI_JS || "";
const NODE_BIN = process.env.NODE_BIN || "";
const DEFAULT_WORKSPACE = path.join(HUB_DATA, "workspace");

const MODEL_RE = /^[A-Za-z0-9._:/-]{1,80}$/;
const SESSION_RE = /^[A-Za-z0-9._-]{1,80}$/;
const SANDBOX_MODES = ["workspace-write", "read-only"];

function verifyConfig() {
  if (!GEMINI_CLI_JS || !path.isAbsolute(GEMINI_CLI_JS)) return false;
  if (!NODE_BIN || !path.isAbsolute(NODE_BIN)) return false;
  if (!path.isAbsolute(GEMINI_CLI_HOME)) return false;
  try {
    return fs.statSync(GEMINI_CLI_JS).isFile() && fs.statSync(NODE_BIN).isFile();
  } catch {
    return false;
  }
}

function readAiStudioKey() {
  const keyPath = path.join(GEMINI_CLI_HOME, "aistudio-key.txt");
  if (!fs.existsSync(keyPath)) return null;
  try {
    const val = fs.readFileSync(keyPath, "utf8").trim();
    return val || null;
  } catch {
    return null;
  }
}

function buildIsolatedEnv() {
  const env = { ...process.env };
  delete env.GEMINI_API_KEY;
  delete env.GOOGLE_API_KEY;
  delete env.GOOGLE_CLOUD_PROJECT;
  delete env.GOOGLE_APPLICATION_CREDENTIALS;
  delete env.ELECTRON_RUN_AS_NODE;
  env.GEMINI_CLI_HOME = GEMINI_CLI_HOME;

  const aiStudioKey = readAiStudioKey();
  if (aiStudioKey) {
    env.GEMINI_API_KEY = aiStudioKey;
  }
  return env;
}

function resolveCwd(requestedCwd) {
  const target = requestedCwd ? path.resolve(requestedCwd) : DEFAULT_WORKSPACE;
  if (!requestedCwd) {
    fs.mkdirSync(target, { recursive: true });
    return target;
  }
  try {
    return fs.statSync(target).isDirectory() ? target : null;
  } catch {
    return null;
  }
}

function errorResult(message, sessionId = null) {
  return {
    isError: true,
    content: [
      {
        type: "text",
        text: sessionId ? `${message}\nsession_id: ${sessionId}` : message,
      },
    ],
  };
}

function mapGeminiError(rawText) {
  if (
    /not authenticated|unauthenticated|login|oauth|401|api key|credentials|please set an auth/i.test(
      rawText
    )
  ) {
    return "Not signed in to Gemini Free. Open Command Center and click Sign in on the Gemini Free card.";
  }
  if (/resource_exhausted|rate limit|quota|429/i.test(rawText)) {
    return "Gemini rate limit reached. Try gemini-2.5-flash or wait briefly before retrying.";
  }
  if (/session.*not found|invalid session|no session/i.test(rawText)) {
    return "Could not find this session in the Gemini Free profile.";
  }
  return rawText.trim() || "Gemini CLI did not complete the request. Check gemini_status.";
}

function runGeminiProcess(args, { cwd, signal }) {
  return new Promise((resolve, reject) => {
    fs.mkdirSync(GEMINI_CLI_HOME, { recursive: true });
    const child = spawn(NODE_BIN, [GEMINI_CLI_JS, ...args], {
      cwd,
      env: buildIsolatedEnv(),
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
      signal,
    });

    let stdout = "";
    let stderr = "";
    const MAX_BUF = 8 * 1024 * 1024;

    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");

    child.stdout.on("data", (chunk) => {
      if (stdout.length < MAX_BUF) stdout += chunk;
    });
    child.stderr.on("data", (chunk) => {
      if (stderr.length < MAX_BUF) stderr += chunk;
    });

    child.once("error", (err) => reject(err));
    child.once("close", (code) => {
      resolve({ code: code ?? 1, stdout: stdout.trim(), stderr: stderr.trim() });
    });
  });
}

function parseJsonOutput(stdout) {
  if (!stdout) return null;
  try {
    return JSON.parse(stdout);
  } catch {
    const start = stdout.indexOf("{");
    const end = stdout.lastIndexOf("}");
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(stdout.slice(start, end + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

function recordUsage(modelUsed) {
  const usagePath = path.join(GEMINI_CLI_HOME, "usage-log.json");
  const now = Date.now();
  const cutoff = now - 48 * 60 * 60 * 1000;
  let entries = [];
  if (fs.existsSync(usagePath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(usagePath, "utf8"));
      if (Array.isArray(parsed)) {
        entries = parsed.filter((e) => e && Number(e.ts) >= cutoff);
      }
    } catch {
      entries = [];
    }
  }
  entries.push({ ts: now, model: modelUsed || "auto" });
  try {
    fs.mkdirSync(GEMINI_CLI_HOME, { recursive: true });
    fs.writeFileSync(usagePath, JSON.stringify(entries), "utf8");
  } catch {
    // ignore log write failure
  }
}

async function handleGeminiTask(args, extra) {
  try {
    if (!args.prompt || !args.prompt.trim()) {
      return errorResult("Enter a task before sending.");
    }
    const cwd = resolveCwd(args.cwd);
    if (!cwd) {
      return errorResult("The requested working directory does not exist on this computer.");
    }

    const approvalMode = args.sandbox === "read-only" ? "plan" : "auto_edit";
    const cliArgs = [
      "-p",
      args.prompt,
      "--output-format",
      "json",
      "--approval-mode",
      approvalMode,
    ];
    if (args.model && args.model !== "auto") {
      cliArgs.push("--model", args.model);
    }
    if (args.session_id) {
      cliArgs.push("--resume", args.session_id);
    }

    recordUsage(args.model);
    const res = await runGeminiProcess(cliArgs, { cwd, signal: extra?.signal });
    const parsed = parseJsonOutput(res.stdout);
    const sessionId = parsed?.session_id || parsed?.sessionId || args.session_id || null;

    if (res.code !== 0 || parsed?.error) {
      const detail =
        [parsed?.error?.message, parsed?.error, res.stderr, res.stdout]
          .filter((v) => typeof v === "string" && v.trim())
          .join("\n") || "Unknown error";
      return errorResult(mapGeminiError(detail), sessionId);
    }

    const header = [`instance: ${INSTANCE_NAME}`];
    if (sessionId) header.push(`session_id: ${sessionId}`);
    if (args.model) header.push(`model: ${args.model}`);
    header.push("---");

    const body =
      (typeof parsed?.response === "string" && parsed.response.trim()) ||
      (typeof parsed?.text === "string" && parsed.text.trim()) ||
      res.stdout ||
      "(Gemini completed with empty text output)";

    return {
      content: [{ type: "text", text: `${header.join("\n")}\n${body}` }],
    };
  } catch (err) {
    if (extra?.signal?.aborted || err?.name === "AbortError") {
      return errorResult("The Gemini request was cancelled.");
    }
    return errorResult("Unable to start Gemini CLI. Check the local installation.");
  }
}

async function handleGeminiStatus(_args, extra) {
  try {
    const verRes = await runGeminiProcess(["--version"], {
      cwd: GEMINI_CLI_HOME,
      signal: extra?.signal,
    });

    const dotGemini = path.join(GEMINI_CLI_HOME, ".gemini");
    const oauthExists = fs.existsSync(path.join(dotGemini, "oauth_creds.json"));
    const aiStudioKeyExists = Boolean(readAiStudioKey());

    let activeEmail = null;
    const accountsPath = path.join(dotGemini, "google_accounts.json");
    if (fs.existsSync(accountsPath)) {
      try {
        const acc = JSON.parse(fs.readFileSync(accountsPath, "utf8"));
        if (typeof acc?.active === "string") activeEmail = acc.active;
      } catch {
        // ignore
      }
    }

    const authMode = aiStudioKeyExists
      ? "aistudio-free-key"
      : oauthExists
      ? "google-oauth-free"
      : "none";

    const summary = {
      instance: INSTANCE_NAME,
      gemini_version: verRes.stdout.split(/\r?\n/)[0] || null,
      signed_in: authMode !== "none",
      auth_mode: authMode,
      account: activeEmail,
      gemini_cli_home: GEMINI_CLI_HOME,
    };

    return {
      content: [{ type: "text", text: JSON.stringify(summary, null, 2) }],
    };
  } catch (err) {
    if (extra?.signal?.aborted || err?.name === "AbortError") {
      return errorResult("The status check was cancelled.");
    }
    return errorResult("Unable to check the local Gemini CLI installation.");
  }
}

async function main() {
  if (!verifyConfig()) {
    console.error("Gemini worker missing valid GEMINI_CLI_JS, NODE_BIN, or GEMINI_CLI_HOME.");
    process.exitCode = 1;
    return;
  }

  const server = new McpServer({ name: INSTANCE_NAME, version: "2.2.0" });

  const commonSchema = {
    prompt: z.string().min(1).describe("Task to send to Gemini CLI."),
    cwd: z
      .string()
      .min(1)
      .optional()
      .describe("Working directory. Uses Command Center workspace by default."),
    model: z
      .string()
      .regex(MODEL_RE)
      .optional()
      .describe("Gemini model slug (e.g. auto, gemini-2.5-pro, gemini-2.5-flash)."),
    sandbox: z
      .enum(SANDBOX_MODES)
      .default("workspace-write")
      .describe("Approval mode: workspace-write (auto_edit) or read-only (plan)."),
  };

  server.registerTool(
    "gemini",
    {
      title: `Run ${INSTANCE_NAME}`,
      description: "Run a new Gemini CLI task using a configured local Gemini profile.",
      inputSchema: commonSchema,
    },
    handleGeminiTask
  );

  server.registerTool(
    "gemini_reply",
    {
      title: `Continue ${INSTANCE_NAME} session`,
      description: "Continue an existing Gemini CLI session.",
      inputSchema: {
        ...commonSchema,
        session_id: z
          .string()
          .regex(SESSION_RE)
          .describe("Session ID or 'latest' from a previous Gemini task."),
      },
    },
    handleGeminiTask
  );

  server.registerTool(
    "gemini_status",
    {
      title: `Check ${INSTANCE_NAME} status`,
      description: "Check Gemini CLI version and zero-cost authentication status.",
      inputSchema: {},
    },
    handleGeminiStatus
  );

  await server.connect(new StdioServerTransport());
}

main().catch(() => {
  console.error("Unable to start Gemini CLI MCP worker.");
  process.exitCode = 1;
});
