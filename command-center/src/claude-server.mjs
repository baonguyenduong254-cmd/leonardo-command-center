import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

const INSTANCE_NAME = process.env.CLAUDE_INSTANCE_NAME || "claude";
const HUB_DATA =
  process.env.ANTIGRAVITY_COMMAND_CENTER_DATA ||
  path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local"), "AntigravityCommandCenter", "data");
const CLAUDE_CONFIG_DIR =
  process.env.CLAUDE_CONFIG_DIR || path.join(HUB_DATA, "profiles", INSTANCE_NAME);
const CLAUDE_BIN = process.env.CLAUDE_BIN || "";
const DEFAULT_WORKSPACE = path.join(HUB_DATA, "workspace");

const MODEL_RE = /^[A-Za-z0-9._:-]{1,80}$/;
const SESSION_RE = /^[0-9a-fA-F-]{8,64}$/;
const EFFORT_LEVELS = ["low", "medium", "high", "xhigh", "max"];
const PERMISSION_MODES = ["manual", "acceptEdits", "plan"];

function verifyConfig() {
  if (!CLAUDE_BIN || !path.isAbsolute(CLAUDE_BIN)) return false;
  if (!path.isAbsolute(CLAUDE_CONFIG_DIR)) return false;
  try {
    return fs.statSync(CLAUDE_BIN).isFile();
  } catch {
    return false;
  }
}

function buildIsolatedEnv() {
  const env = { ...process.env };
  delete env.ANTHROPIC_API_KEY;
  delete env.ANTHROPIC_AUTH_TOKEN;
  delete env.ELECTRON_RUN_AS_NODE;
  env.CLAUDE_CONFIG_DIR = CLAUDE_CONFIG_DIR;
  if (process.env.CLAUDE_CODE_GIT_BASH_PATH) {
    env.CLAUDE_CODE_GIT_BASH_PATH = process.env.CLAUDE_CODE_GIT_BASH_PATH;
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

function mapClaudeError(rawText) {
  if (/not logged in|no_credential|authentication|unauthorized|401|oauth/i.test(rawText)) {
    return "Chưa đăng nhập Claude Code. Hãy mở Command Center và bấm Sign In.";
  }
  if (/rate limit|usage limit|429|overloaded|quota/i.test(rawText)) {
    return "Claude Pro đang chạm giới hạn quota (5h/7d hoặc rate limit). Kiểm tra lại trong Command Center.";
  }
  if (/git-bash|CLAUDE_CODE_GIT_BASH_PATH/i.test(rawText)) {
    return "Claude Code yêu cầu Git Bash cho lệnh shell này trên Windows (hãy cài Git for Windows hoặc đặt CLAUDE_CODE_GIT_BASH_PATH).";
  }
  if (/session.*not found|no conversation found|could not find.*session/i.test(rawText)) {
    return "Không tìm thấy session_id này trong profile Claude Code.";
  }
  return rawText.trim() || "Claude Code không hoàn thành yêu cầu. Kiểm tra trạng thái đăng nhập bằng claude_status.";
}

function runClaudeProcess(args, { cwd, prompt, signal }) {
  return new Promise((resolve, reject) => {
    fs.mkdirSync(CLAUDE_CONFIG_DIR, { recursive: true });
    const child = spawn(CLAUDE_BIN, args, {
      cwd,
      env: buildIsolatedEnv(),
      stdio: ["pipe", "pipe", "pipe"],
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

    if (prompt !== undefined) {
      child.stdin.write(prompt);
    }
    child.stdin.end();
  });
}

function parseJsonOutput(stdout) {
  if (!stdout) return null;
  try {
    return JSON.parse(stdout);
  } catch {
    const lines = stdout.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    for (let i = lines.length - 1; i >= 0; i -= 1) {
      if (!lines[i].startsWith("{")) continue;
      try {
        return JSON.parse(lines[i]);
      } catch {
        // continue scanning
      }
    }
    return null;
  }
}

async function handleClaudeTask(args, extra) {
  try {
    if (!args.prompt || !args.prompt.trim()) {
      return errorResult("Enter a task before sending.");
    }
    const cwd = resolveCwd(args.cwd);
    if (!cwd) {
      return errorResult("The requested working directory does not exist on this computer.");
    }

    const cliArgs = [
      "-p",
      "--output-format",
      "json",
      "--permission-mode",
      args.permission_mode || "acceptEdits",
    ];
    if (args.model) cliArgs.push("--model", args.model);
    if (args.effort) cliArgs.push("--effort", args.effort);
    if (args.session_id) cliArgs.push("--resume", args.session_id);

    const res = await runClaudeProcess(cliArgs, {
      cwd,
      prompt: args.prompt,
      signal: extra?.signal,
    });

    const parsed = parseJsonOutput(res.stdout);
    const sessionId = parsed?.session_id || args.session_id || null;
    const isErr = res.code !== 0 || Boolean(parsed?.is_error);

    if (isErr) {
      const detail =
        [parsed?.result, parsed?.api_error, res.stderr, res.stdout]
          .filter((v) => typeof v === "string" && v.trim())
          .join("\n") || "Unknown error";
      return errorResult(mapClaudeError(detail), sessionId);
    }

    const header = [`instance: ${INSTANCE_NAME}`];
    if (sessionId) header.push(`session_id: ${sessionId}`);
    if (args.model) header.push(`model: ${args.model}`);
    header.push("---");

    const body =
      (typeof parsed?.result === "string" && parsed.result.trim()) ||
      (typeof parsed?.text === "string" && parsed.text.trim()) ||
      res.stdout ||
      "(Claude completed with empty text output)";

    return {
      content: [{ type: "text", text: `${header.join("\n")}\n${body}` }],
    };
  } catch (err) {
    if (extra?.signal?.aborted || err?.name === "AbortError") {
      return errorResult("The Claude request was cancelled.");
    }
    return errorResult("Unable to start Claude Code CLI. Check the local installation.");
  }
}

async function handleClaudeStatus(_args, extra) {
  try {
    const [verRes, authRes] = await Promise.all([
      runClaudeProcess(["--version"], { cwd: CLAUDE_CONFIG_DIR, signal: extra?.signal }),
      runClaudeProcess(["auth", "status", "--json"], { cwd: CLAUDE_CONFIG_DIR, signal: extra?.signal }),
    ]);

    let authJson = null;
    try {
      authJson = JSON.parse(authRes.stdout);
    } catch {
      authJson = null;
    }

    let credSignedIn = false;
    let subscriptionType = null;
    let expiresAt = null;
    const credPath = path.join(CLAUDE_CONFIG_DIR, ".credentials.json");
    if (fs.existsSync(credPath)) {
      try {
        const raw = JSON.parse(fs.readFileSync(credPath, "utf8"));
        const oauth = raw?.claudeAiOauth;
        if (oauth && typeof oauth.accessToken === "string" && oauth.accessToken.length > 0) {
          credSignedIn = true;
          subscriptionType = oauth.subscriptionType || null;
          expiresAt = oauth.expiresAt || null;
        }
      } catch {
        // ignore parse errors
      }
    }

    const signedIn = Boolean(authJson?.loggedIn) || credSignedIn;
    const summary = {
      instance: INSTANCE_NAME,
      claude_version: verRes.stdout || null,
      signed_in: signedIn,
      auth_method: authJson?.authMethod || (credSignedIn ? "oauth" : "none"),
      subscription_type: subscriptionType || authJson?.subscriptionType || null,
      expires_at: authJson?.loginExpiresAt || expiresAt || null,
      config_dir: CLAUDE_CONFIG_DIR,
    };

    return {
      content: [{ type: "text", text: JSON.stringify(summary, null, 2) }],
    };
  } catch (err) {
    if (extra?.signal?.aborted || err?.name === "AbortError") {
      return errorResult("The status check was cancelled.");
    }
    return errorResult("Unable to check the local Claude Code installation.");
  }
}

async function main() {
  if (!verifyConfig()) {
    console.error("Claude worker missing valid CLAUDE_BIN or CLAUDE_CONFIG_DIR.");
    process.exitCode = 1;
    return;
  }

  const server = new McpServer({ name: INSTANCE_NAME, version: "2.0.0" });

  const commonSchema = {
    prompt: z.string().min(1).describe("Task to send to Claude Code."),
    cwd: z.string().min(1).optional().describe("Working directory. Uses Command Center workspace by default."),
    model: z.string().regex(MODEL_RE).optional().describe("Claude model slug (e.g. claude-sonnet-4-6, claude-opus-4-6, sonnet, opus)."),
    effort: z.enum(EFFORT_LEVELS).optional().describe("Effort level override."),
    permission_mode: z.enum(PERMISSION_MODES).default("acceptEdits").describe("Claude Code permission mode."),
  };

  server.registerTool(
    "claude",
    {
      title: `Run ${INSTANCE_NAME}`,
      description: "Run a new Claude Code task using a configured local Claude profile.",
      inputSchema: commonSchema,
    },
    handleClaudeTask
  );

  server.registerTool(
    "claude_reply",
    {
      title: `Continue ${INSTANCE_NAME} session`,
      description: "Continue an existing Claude Code session in the Company Claude Pro account.",
      inputSchema: {
        ...commonSchema,
        session_id: z.string().regex(SESSION_RE).describe("Session ID from a previous Claude task."),
      },
    },
    handleClaudeTask
  );

  server.registerTool(
    "claude_status",
    {
      title: `Check ${INSTANCE_NAME} status`,
      description: "Check the local Claude Code CLI version and profile sign-in status.",
      inputSchema: {},
    },
    handleClaudeStatus
  );

  await server.connect(new StdioServerTransport());
}

main().catch(() => {
  console.error("Unable to start Claude Code MCP worker.");
  process.exitCode = 1;
});
