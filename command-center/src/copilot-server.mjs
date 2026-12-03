import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

const INSTANCE_NAME = process.env.COPILOT_INSTANCE_NAME || "copilot";
const HUB_DATA =
  process.env.ANTIGRAVITY_COMMAND_CENTER_DATA ||
  path.join(
    process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local"),
    "AntigravityCommandCenter",
    "data"
  );
const COPILOT_HOME =
  process.env.COPILOT_HOME || path.join(HUB_DATA, "profiles", INSTANCE_NAME);
const COPILOT_BIN = process.env.COPILOT_BIN || "";
const DEFAULT_WORKSPACE = path.join(HUB_DATA, "workspace");

const MODEL_RE = /^[A-Za-z0-9._:/-]{1,80}$/;
const SESSION_RE = /^[A-Za-z0-9_-]{7,80}$/;
const EFFORT_LEVELS = ["low", "medium", "high", "xhigh", "max"];

function verifyConfig() {
  if (!COPILOT_BIN || !path.isAbsolute(COPILOT_BIN)) return false;
  if (!path.isAbsolute(COPILOT_HOME)) return false;
  try {
    return fs.statSync(COPILOT_BIN).isFile();
  } catch {
    return false;
  }
}

function buildIsolatedEnv() {
  const env = { ...process.env };
  delete env.GH_TOKEN;
  delete env.GITHUB_TOKEN;
  delete env.COPILOT_GITHUB_TOKEN;
  delete env.ELECTRON_RUN_AS_NODE;
  env.COPILOT_HOME = COPILOT_HOME;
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

function mapCopilotError(rawText) {
  if (
    /not logged in|not authenticated|no authentication|unauthorized|401|login/i.test(
      rawText
    )
  ) {
    return "Chưa đăng nhập GitHub Copilot. Mở Command Center và bấm Sign In trên card GitHub Copilot.";
  }
  if (
    /no access|subscription|copilot_plan|not enabled|403|forbidden|activate copilot/i.test(
      rawText
    )
  ) {
    return "Tài khoản GitHub này chưa kích hoạt Copilot. Hãy kiểm tra tại https://github.com/settings/copilot.";
  }
  if (/rate limit|quota|429|premium request|exceeded/i.test(rawText)) {
    return "GitHub Copilot đã chạm giới hạn request/quota. Thử chọn model khác (như auto) hoặc kiểm tra lại sau.";
  }
  if (/session.*not found|no session|could not find.*session/i.test(rawText)) {
    return "Không tìm thấy session_id này trong profile GitHub Copilot.";
  }
  return (
    rawText.trim() ||
    "GitHub Copilot CLI không hoàn thành yêu cầu. Kiểm tra trạng thái bằng copilot_status."
  );
}

function runCopilotProcess(args, { cwd, signal }) {
  return new Promise((resolve, reject) => {
    fs.mkdirSync(COPILOT_HOME, { recursive: true });
    const child = spawn(COPILOT_BIN, args, {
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

function parseJsonlEvents(stdout) {
  const events = [];
  let sessionId = null;
  let finalText = "";
  let errorMsg = "";

  for (const rawLine of stdout.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line.startsWith("{")) continue;
    let obj;
    try {
      obj = JSON.parse(line);
    } catch {
      continue;
    }
    events.push(obj);
    const sid = obj.sessionId || obj.session_id || obj.data?.sessionId;
    if (!sessionId && typeof sid === "string" && SESSION_RE.test(sid)) {
      sessionId = sid;
    }
    if (
      (obj.type === "assistant.message" || obj.event === "assistant.message") &&
      typeof (obj.data?.content || obj.content) === "string"
    ) {
      finalText = obj.data?.content || obj.content;
    } else if (typeof obj.result === "string" && obj.result.trim()) {
      finalText = obj.result;
    } else if (typeof obj.text === "string" && obj.text.trim()) {
      finalText = obj.text;
    } else if (
      (obj.type === "assistant" || obj.role === "assistant") &&
      typeof obj.message?.content === "string"
    ) {
      finalText = obj.message.content;
    }
    if (obj.type === "error" || obj.is_error) {
      const msg = obj.message || obj.error?.message || obj.data?.message;
      if (typeof msg === "string" && msg.trim()) errorMsg = msg;
    }
  }

  return { events, sessionId, finalText: finalText.trim(), errorMsg: errorMsg.trim() };
}

function saveLastUsage(usageFile, modelUsed) {
  if (!fs.existsSync(usageFile)) return;
  try {
    const raw = JSON.parse(fs.readFileSync(usageFile, "utf8"));
    const compact = {
      updatedAt: new Date().toISOString(),
      model: modelUsed || raw?.model || "auto",
      premiumRequests:
        raw?.premiumRequests ?? raw?.premium_requests ?? raw?.totalPremiumRequests ?? null,
      aiCredits: raw?.aiCredits ?? raw?.ai_credits ?? null,
    };
    fs.writeFileSync(
      path.join(COPILOT_HOME, "last-usage.json"),
      JSON.stringify(compact, null, 2),
      "utf8"
    );
  } catch {
    // ignore usage parse error
  } finally {
    fs.rmSync(usageFile, { force: true });
  }
}

async function handleCopilotTask(args, extra) {
  const usageTmpPath = path.join(os.tmpdir(), `copilot-usage-${randomUUID()}.json`);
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
      args.prompt,
      "--output-format",
      "json",
      "--no-ask-user",
      "--no-auto-update",
      "--no-color",
      "--usage-output-file",
      usageTmpPath,
    ];

    cliArgs.push("--plan");

    if (args.model) cliArgs.push("--model", args.model);
    if (args.reasoning_effort) cliArgs.push("--reasoning-effort", args.reasoning_effort);
    if (args.session_id) cliArgs.push("--resume", args.session_id);

    const res = await runCopilotProcess(cliArgs, { cwd, signal: extra?.signal });
    saveLastUsage(usageTmpPath, args.model);

    const parsed = parseJsonlEvents(res.stdout);
    const sessionId = parsed.sessionId || args.session_id || null;

    if (res.code !== 0 || parsed.errorMsg) {
      const detail = [parsed.errorMsg, res.stderr, res.stdout]
        .filter((v) => typeof v === "string" && v.trim())
        .join("\n");
      return errorResult(mapCopilotError(detail), sessionId);
    }

    const header = [`instance: ${INSTANCE_NAME}`];
    if (sessionId) header.push(`session_id: ${sessionId}`);
    if (args.model) header.push(`model: ${args.model}`);
    header.push("---");

    const body =
      parsed.finalText ||
      res.stdout ||
      "(GitHub Copilot completed with empty text output)";

    return {
      content: [{ type: "text", text: `${header.join("\n")}\n${body}` }],
    };
  } catch (err) {
    fs.rmSync(usageTmpPath, { force: true });
    if (extra?.signal?.aborted || err?.name === "AbortError") {
      return errorResult("The Copilot request was cancelled.");
    }
    return errorResult("Unable to start GitHub Copilot CLI. Check the local installation.");
  }
}

function stripJsonc(raw) {
  let out = "";
  let inStr = false;
  let escape = false;
  let inLine = false;
  let inBlock = false;
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    const next = raw[i + 1];
    if (inLine) {
      if (ch === "\n") {
        inLine = false;
        out += ch;
      }
      continue;
    }
    if (inBlock) {
      if (ch === "*" && next === "/") {
        inBlock = false;
        i += 1;
      }
      continue;
    }
    if (inStr) {
      out += ch;
      if (escape) escape = false;
      else if (ch === "\\") escape = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') {
      inStr = true;
      out += ch;
      continue;
    }
    if (ch === "/" && next === "/") {
      inLine = true;
      i += 1;
      continue;
    }
    if (ch === "/" && next === "*") {
      inBlock = true;
      i += 1;
      continue;
    }
    out += ch;
  }
  return out.replace(/,\s*([}\]])/g, "$1");
}

function readCopilotConfigUsers() {
  const cfgPath = path.join(COPILOT_HOME, "config.json");
  if (!fs.existsSync(cfgPath)) return { exists: false, users: [] };
  try {
    const raw = JSON.parse(stripJsonc(fs.readFileSync(cfgPath, "utf8")));
    const users = [];
    const list = Array.isArray(raw?.loggedInUsers)
      ? raw.loggedInUsers
      : Array.isArray(raw?.logged_in_users)
      ? raw.logged_in_users
      : [];
    for (const u of list) {
      if (typeof u?.login === "string" && u.login && !users.includes(u.login)) {
        users.push(u.login);
      }
    }
    const last = raw?.lastLoggedInUser?.login || raw?.last_logged_in_user?.login;
    if (typeof last === "string" && last && !users.includes(last)) {
      users.push(last);
    }
    return { exists: true, users };
  } catch {
    return { exists: true, users: [] };
  }
}

async function handleCopilotStatus(_args, extra) {
  try {
    const verRes = await runCopilotProcess(["--version"], { cwd: COPILOT_HOME, signal: extra?.signal });
    const cfg = readCopilotConfigUsers();
    const signedIn = cfg.users.length > 0;
    const summary = {
      instance: INSTANCE_NAME,
      copilot_version: verRes.stdout.split(/\r?\n/)[0] || null,
      signed_in: signedIn,
      logged_in_users: cfg.users,
      copilot_home: COPILOT_HOME,
    };
    return {
      content: [{ type: "text", text: JSON.stringify(summary, null, 2) }],
    };
  } catch (err) {
    if (extra?.signal?.aborted || err?.name === "AbortError") {
      return errorResult("The status check was cancelled.");
    }
    return errorResult("Unable to check the local GitHub Copilot CLI.");
  }
}

async function main() {
  if (!verifyConfig()) {
    console.error("Copilot worker missing valid COPILOT_BIN or COPILOT_HOME.");
    process.exitCode = 1;
    return;
  }

  const server = new McpServer({ name: INSTANCE_NAME, version: "2.1.0" });

  const commonSchema = {
    prompt: z.string().min(1).describe("Task to send to GitHub Copilot CLI."),
    cwd: z
      .string()
      .min(1)
      .optional()
      .describe("Working directory. Uses Command Center workspace by default."),
    model: z
      .string()
      .regex(MODEL_RE)
      .optional()
      .describe("Copilot model slug (e.g. auto, claude-sonnet-4.6, gpt-5.4)."),
    reasoning_effort: z
      .enum(EFFORT_LEVELS)
      .optional()
      .describe("Reasoning effort override."),
    sandbox: z
      .literal("read-only")
      .default("read-only")
      .describe("Run in Copilot plan mode."),
  };

  server.registerTool(
    "copilot",
    {
      title: `Run ${INSTANCE_NAME}`,
      description: "Run a new GitHub Copilot CLI task using a configured local Copilot profile.",
      inputSchema: commonSchema,
    },
    handleCopilotTask
  );

  server.registerTool(
    "copilot_reply",
    {
      title: `Continue ${INSTANCE_NAME} session`,
      description: "Continue an existing GitHub Copilot CLI session.",
      inputSchema: {
        ...commonSchema,
        session_id: z
          .string()
          .regex(SESSION_RE)
          .describe("Session ID from a previous Copilot task."),
      },
    },
    handleCopilotTask
  );

  server.registerTool(
    "copilot_status",
    {
      title: `Check ${INSTANCE_NAME} status`,
      description: "Check GitHub Copilot CLI version and profile sign-in status.",
      inputSchema: {},
    },
    handleCopilotStatus
  );

  await server.connect(new StdioServerTransport());
}

main().catch(() => {
  console.error("Unable to start GitHub Copilot MCP worker.");
  process.exitCode = 1;
});
