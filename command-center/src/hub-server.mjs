import { execFile, spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { dataDir as HUB_DATA, getExecutable, profileFields, profileId, readProfiles, removeProfile, saveProfile, writePrivateJson } from "./profiles.mjs";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

const HUB_DIR =
  typeof __dirname === "string" ? __dirname : path.dirname(process.argv[1]);
const APP_URI = "ui://antigravity-command-center/app.html";
const HTML_PATH = path.join(HUB_DIR, "dashboard.html");

const LOCAL_APPDATA =
  process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local");
const ROAMING_APPDATA =
  process.env.APPDATA || path.join(os.homedir(), "AppData", "Roaming");

const PREFS_PATH = path.join(HUB_DATA, "hub-prefs.json");
const DEFAULT_SCRATCH_PATH = path.join(os.homedir(), ".gemini", "antigravity", "scratch");
const CLAUDE_CACHE_TTL_MS = 90 * 1000;
const CLAUDE_MODELS_CACHE_TTL_MS = 5 * 60 * 1000;
const GEMINI_MODELS_CACHE_TTL_MS = 5 * 60 * 1000;

const CLAUDE_EFFORT_DESCRIPTIONS = {
  low: "Fast responses with light reasoning",
  medium: "Balanced reasoning and speed",
  high: "Deep multi-step engineering",
  xhigh: "Extra-high reasoning depth",
  max: "Maximum reasoning depth",
};

const CLAUDE_FALLBACK_MODELS = [
  {
    id: "claude-opus-5-5",
    displayName: "Claude Opus 5.5",
    description: "1M context · OPUS",
    defaultReasoningEffort: "high",
    supportedReasoningEfforts: [
      { reasoningEffort: "low", description: CLAUDE_EFFORT_DESCRIPTIONS.low },
      { reasoningEffort: "medium", description: CLAUDE_EFFORT_DESCRIPTIONS.medium },
      { reasoningEffort: "high", description: CLAUDE_EFFORT_DESCRIPTIONS.high },
      { reasoningEffort: "xhigh", description: CLAUDE_EFFORT_DESCRIPTIONS.xhigh },
      { reasoningEffort: "max", description: CLAUDE_EFFORT_DESCRIPTIONS.max },
    ],
    additionalSpeedTiers: [],
    isDefault: false,
  },
  {
    id: "claude-sonnet-5-5",
    displayName: "Claude Sonnet 5.5",
    description: "1M context · SONNET",
    defaultReasoningEffort: "medium",
    supportedReasoningEfforts: [
      { reasoningEffort: "low", description: CLAUDE_EFFORT_DESCRIPTIONS.low },
      { reasoningEffort: "medium", description: CLAUDE_EFFORT_DESCRIPTIONS.medium },
      { reasoningEffort: "high", description: CLAUDE_EFFORT_DESCRIPTIONS.high },
      { reasoningEffort: "xhigh", description: CLAUDE_EFFORT_DESCRIPTIONS.xhigh },
      { reasoningEffort: "max", description: CLAUDE_EFFORT_DESCRIPTIONS.max },
    ],
    additionalSpeedTiers: [],
    isDefault: true,
  },
  {
    id: "claude-fable-5-2",
    displayName: "Claude Fable 5.2",
    description: "1M context · FABLE",
    defaultReasoningEffort: "high",
    supportedReasoningEfforts: [
      { reasoningEffort: "low", description: CLAUDE_EFFORT_DESCRIPTIONS.low },
      { reasoningEffort: "medium", description: CLAUDE_EFFORT_DESCRIPTIONS.medium },
      { reasoningEffort: "high", description: CLAUDE_EFFORT_DESCRIPTIONS.high },
      { reasoningEffort: "xhigh", description: CLAUDE_EFFORT_DESCRIPTIONS.xhigh },
      { reasoningEffort: "max", description: CLAUDE_EFFORT_DESCRIPTIONS.max },
    ],
    additionalSpeedTiers: [],
    isDefault: false,
  },
  {
    id: "claude-haiku-5-5",
    displayName: "Claude Haiku 5.5",
    description: "1M context · HAIKU",
    defaultReasoningEffort: "low",
    supportedReasoningEfforts: [
      { reasoningEffort: "low", description: CLAUDE_EFFORT_DESCRIPTIONS.low },
      { reasoningEffort: "medium", description: CLAUDE_EFFORT_DESCRIPTIONS.medium },
      { reasoningEffort: "high", description: CLAUDE_EFFORT_DESCRIPTIONS.high },
      { reasoningEffort: "xhigh", description: CLAUDE_EFFORT_DESCRIPTIONS.xhigh },
      { reasoningEffort: "max", description: CLAUDE_EFFORT_DESCRIPTIONS.max },
    ],
    additionalSpeedTiers: ["fast"],
    isDefault: false,
  },
];

const COPILOT_EFFORTS = [
  { reasoningEffort: "low", description: "Fast execution" },
  { reasoningEffort: "medium", description: "Balanced reasoning" },
  { reasoningEffort: "high", description: "Deep reasoning" },
  { reasoningEffort: "xhigh", description: "Extra-high reasoning" },
  { reasoningEffort: "max", description: "Maximum reasoning" },
];

const COPILOT_MODELS = [
  {
    id: "auto",
    displayName: "Auto",
    description: "Automatic model routing via Copilot Fusion.",
    defaultReasoningEffort: "medium",
    supportedReasoningEfforts: COPILOT_EFFORTS,
    additionalSpeedTiers: [],
    isDefault: true,
  },
  {
    id: "claude-sonnet-5.5",
    displayName: "Claude Sonnet 5.5",
    description: "Anthropic Sonnet 5.5 via GitHub Copilot.",
    defaultReasoningEffort: "medium",
    supportedReasoningEfforts: COPILOT_EFFORTS,
    additionalSpeedTiers: [],
    isDefault: false,
  },
  {
    id: "claude-opus-5.5",
    displayName: "Claude Opus 5.5",
    description: "Anthropic Opus 5.5 via GitHub Copilot.",
    defaultReasoningEffort: "high",
    supportedReasoningEfforts: COPILOT_EFFORTS,
    additionalSpeedTiers: [],
    isDefault: false,
  },
  {
    id: "gpt-5.6-sol",
    displayName: "GPT-5.6 Sol",
    description: "OpenAI coding specialist via Copilot.",
    defaultReasoningEffort: "medium",
    supportedReasoningEfforts: COPILOT_EFFORTS,
    additionalSpeedTiers: [],
    isDefault: false,
  },
  {
    id: "gpt-5.4",
    displayName: "GPT-5.4",
    description: "OpenAI flagship reasoning and coding via Copilot.",
    defaultReasoningEffort: "medium",
    supportedReasoningEfforts: COPILOT_EFFORTS,
    additionalSpeedTiers: [],
    isDefault: false,
  },
  {
    id: "gemini-2.5-pro",
    displayName: "Gemini 2.5 Pro",
    description: "Google Gemini Pro via Copilot.",
    defaultReasoningEffort: "medium",
    supportedReasoningEfforts: COPILOT_EFFORTS,
    additionalSpeedTiers: [],
    isDefault: false,
  },
];

const GEMINI_FALLBACK_MODELS = [
  {
    id: "auto",
    displayName: "Auto",
    description: "Automatic free-tier model routing",
    defaultReasoningEffort: "medium",
    supportedReasoningEfforts: [],
    additionalSpeedTiers: [],
    isDefault: true,
  },
  {
    id: "gemini-2.5-pro",
    displayName: "Gemini 2.5 Pro",
    description: "Reasoning & complex coding (free tier)",
    defaultReasoningEffort: "medium",
    supportedReasoningEfforts: [],
    additionalSpeedTiers: [],
    isDefault: false,
  },
  {
    id: "gemini-2.5-flash",
    displayName: "Gemini 2.5 Flash",
    description: "Fast daily driver (free tier)",
    defaultReasoningEffort: "medium",
    supportedReasoningEfforts: [],
    additionalSpeedTiers: ["fast"],
    isDefault: false,
  },
  {
    id: "gemini-2.5-flash-lite",
    displayName: "Gemini 2.5 Flash-Lite",
    description: "Ultra-fast high-RPM free tier",
    defaultReasoningEffort: "low",
    supportedReasoningEfforts: [],
    additionalSpeedTiers: ["fast"],
    isDefault: false,
  },
];

let cachedZedVersion = undefined;
const cachedCopilotVersions = new Map();
const cachedGeminiVersions = new Map();

function currentYearMonth() {
  const now = new Date();
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
}

function normalizePrefs(raw) {
  const hideEmails = typeof raw?.hideEmails === "boolean" ? raw.hideEmails : true;
  const activePoolFilter = ["all", "company", "personal"].includes(raw?.activePoolFilter)
    ? raw.activePoolFilter
    : "all";
  const zedProjectPath =
    typeof raw?.zedProjectPath === "string" && raw.zedProjectPath.trim()
      ? raw.zedProjectPath.trim().slice(0, 260)
      : DEFAULT_SCRATCH_PATH;

  const thisMonth = currentYearMonth();
  const rawZc = raw?.zedCredits;
  const sameMonth = rawZc?.month === thisMonth;
  const rawSpent = sameMonth ? Number(rawZc?.spentUsd ?? 0) : 0;
  const spentUsd = Number.isFinite(rawSpent) && rawSpent >= 0 ? Math.min(1000, Math.round(rawSpent * 100) / 100) : 0;
  const zedCredits = { month: thisMonth, spentUsd };

  return { hideEmails, activePoolFilter, zedProjectPath, zedCredits };
}

function readPrefs() {
  if (!fs.existsSync(PREFS_PATH)) return normalizePrefs({});
  try {
    return normalizePrefs(JSON.parse(fs.readFileSync(PREFS_PATH, "utf8")));
  } catch {
    return normalizePrefs({});
  }
}

function writePrefs(nextRaw) {
  const prefs = normalizePrefs(nextRaw);
  writePrivateJson(PREFS_PATH, prefs);
  return prefs;
}

function readCodexAccount(codexBin, meta, hideEmails) {
  const base = {
    id: meta.id,
    provider: "codex",
    pool: meta.pool,
    defaultLabel: meta.defaultLabel,
    mcpServer: meta.mcpServer,
    signedIn: false,
    planType: null,
    workspaceName: null,
    primary: null,
    secondary: null,
    resetCreditsCount: 0,
    models: [],
  };

  if (!codexBin) {
    return Promise.resolve({ ...base, error: "Codex CLI unavailable." });
  }

  const profileDir = path.join(HUB_DATA, "profiles", meta.id);
  const env = { ...process.env, CODEX_HOME: profileDir };
  delete env.OPENAI_API_KEY;
  delete env.CODEX_API_KEY;
  delete env.ELECTRON_RUN_AS_NODE;

  return new Promise((resolve) => {
    let child;
    try {
      fs.mkdirSync(profileDir, { recursive: true });
      child = spawn(codexBin, ["app-server", "--stdio"], {
        cwd: profileDir,
        env,
        stdio: ["pipe", "pipe", "ignore"],
        windowsHide: true,
      });
    } catch {
      resolve({ ...base, error: "Unable to open Codex profile." });
      return;
    }

    let settled = false;
    let buf = "";
    const state = { rateLimits: undefined, models: undefined, account: undefined };

    const finish = (errMsg = null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        child.kill();
      } catch {
        // ignore
      }

      const acc = state.account;
      if (!acc) {
        resolve({ ...base, error: errMsg || "Not signed in." });
        return;
      }

      const limits = state.rateLimits?.rateLimits ?? null;
      const models = (Array.isArray(state.models?.data) ? state.models.data : [])
        .filter((m) => !m.hidden)
        .map((m) => ({
          id: m.id,
          displayName: m.displayName || m.id,
          description: m.description || "",
          defaultReasoningEffort: m.defaultReasoningEffort || "medium",
          supportedReasoningEfforts: Array.isArray(m.supportedReasoningEfforts)
            ? m.supportedReasoningEfforts.map((e) => ({
                reasoningEffort: e.reasoningEffort,
                description: e.description || "",
              }))
            : [],
          additionalSpeedTiers: Array.isArray(m.additionalSpeedTiers)
            ? m.additionalSpeedTiers
            : [],
          isDefault: Boolean(m.isDefault),
        }));

      const mapWindow = (w) =>
        w
          ? {
              usedPercent: w.usedPercent,
              windowDurationMins: w.windowDurationMins,
              resetsAt: w.resetsAt,
            }
          : null;

      resolve({
        ...base,
        signedIn: true,
        ...(hideEmails ? {} : { email: acc.email ?? null }),
        planType: acc?.planType ?? limits?.planType ?? null,
        workspaceName: acc?.workspaceName ?? null,
        primary: mapWindow(limits?.primary),
        secondary: mapWindow(limits?.secondary),
        resetCreditsCount: Number(
          state.rateLimits?.rateLimitResetCredits?.availableCount ?? 0
        ),
        models,
        error: errMsg,
      });
    };

    const sendRpc = (payload) => {
      if (!child.killed && child.stdin.writable) {
        child.stdin.write(`${JSON.stringify(payload)}\n`);
      }
    };

    const timer = setTimeout(() => finish("Timed out waiting for Codex."), 12000);

    child.once("error", () => finish("Could not start Codex CLI."));
    child.once("close", () => finish("Codex closed before returning data."));
    child.stdin.once("error", () => finish("Codex could not receive request."));
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (chunk) => {
      if (settled) return;
      buf += chunk;
      if (buf.length > 4 * 1024 * 1024) {
        finish("Codex response exceeded size limit.");
        return;
      }
      const lines = buf.split(/\r?\n/);
      buf = lines.pop() ?? "";
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || !trimmed.startsWith("{")) continue;
        let msg;
        try {
          msg = JSON.parse(trimmed);
        } catch {
          continue;
        }
        if (msg.id === 1) {
          if (msg.error) return finish("Could not initialize Codex profile.");
          sendRpc({ jsonrpc: "2.0", method: "initialized" });
          sendRpc({
            jsonrpc: "2.0",
            id: 4,
            method: "account/read",
            params: { refreshToken: false },
          });
        } else if (msg.id === 4) {
          if (msg.error) return finish("Could not read Codex sign-in status.");
          state.account = msg.result?.account ?? null;
          if (!state.account) return finish();
          sendRpc({ jsonrpc: "2.0", id: 2, method: "account/rateLimits/read", params: {} });
          sendRpc({ jsonrpc: "2.0", id: 3, method: "model/list", params: {} });
        } else if (msg.id === 2) {
          state.rateLimits = msg.result ?? null;
        } else if (msg.id === 3) {
          state.models = msg.result ?? null;
        }
        if (
          state.rateLimits !== undefined &&
          state.models !== undefined &&
          state.account !== undefined
        ) {
          return finish();
        }
      }
    });

    sendRpc({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: { clientInfo: { name: "antigravity-command-center", version: "2.1.0" } },
    });
  });
}

function readClaudeCache(cachePath) {
  if (!fs.existsSync(cachePath)) return null;
  try {
    return JSON.parse(fs.readFileSync(cachePath, "utf8"));
  } catch {
    return null;
  }
}

function writeClaudeCache(cachePath, usageData) {
  try {
    fs.mkdirSync(HUB_DATA, { recursive: true });
    const payload = { fetchedAt: Date.now(), usage: usageData };
    fs.writeFileSync(cachePath, JSON.stringify(payload, null, 2), "utf8");
  } catch {
    // ignore cache write error
  }
}

function toWindowObj(block, defaultMins) {
  if (!block || typeof block.utilization !== "number") return null;
  const parsedReset = block.resets_at
    ? Math.floor(Date.parse(block.resets_at) / 1000)
    : null;
  return {
    usedPercent: Math.max(0, Math.min(100, Math.round(block.utilization))),
    windowDurationMins: defaultMins,
    resetsAt: Number.isFinite(parsedReset) ? parsedReset : null,
  };
}

function mapClaudeModelsPayload(rawList) {
  const effortOrder = ["low", "medium", "high", "xhigh", "max"];
  const flagshipPriority = new Map([
    ["claude-opus-5-5", 0],
    ["claude-sonnet-5-5", 1],
    ["claude-fable-5-2", 2],
    ["claude-haiku-5-5", 3],
  ]);

  const active = (Array.isArray(rawList) ? rawList : []).filter(
    (m) => m && m.id && m.lifecycle !== "deprecated"
  );
  if (!active.length) return CLAUDE_FALLBACK_MODELS;

  const mapped = active.map((m, idx) => {
    const capEffort = m.capabilities?.effort || {};
    const efforts = effortOrder
      .filter((lvl) => capEffort[lvl]?.supported)
      .map((lvl) => ({
        reasoningEffort: lvl,
        description: CLAUDE_EFFORT_DESCRIPTIONS[lvl] || "",
      }));

    const line = String(m.line || "").toLowerCase();
    const preferredDefault =
      line === "haiku" ? "low" : line === "opus" || line === "fable" ? "high" : "medium";
    const defaultReasoningEffort = efforts.some((e) => e.reasoningEffort === preferredDefault)
      ? preferredDefault
      : efforts[0]?.reasoningEffort || "medium";

    const maxIn = Number(m.max_input_tokens || 200000);
    const ctxLabel =
      maxIn >= 1000000 ? `${Math.round(maxIn / 1000000)}M context` : `${Math.round(maxIn / 1000)}K context`;
    const desc = m.line ? `${ctxLabel} · ${String(m.line).toUpperCase()}` : ctxLabel;

    return {
      id: m.id,
      displayName: m.display_name || m.id,
      description: desc,
      defaultReasoningEffort,
      supportedReasoningEfforts: efforts,
      additionalSpeedTiers: line === "haiku" ? ["fast"] : [],
      isDefault: false,
      _rank: flagshipPriority.has(m.id) ? flagshipPriority.get(m.id) : 100 + idx,
    };
  });

  mapped.sort((a, b) => a._rank - b._rank);
  const cleaned = mapped.map(({ _rank, ...rest }) => rest);
  const defaultIdx = cleaned.findIndex((m) => m.id === "claude-sonnet-5-5");
  if (defaultIdx >= 0) cleaned[defaultIdx].isDefault = true;
  else if (cleaned.length) cleaned[0].isDefault = true;
  return cleaned;
}

async function fetchLiveClaudeModels(accessToken, modelsCachePath) {
  let cached = null;
  if (fs.existsSync(modelsCachePath)) {
    try {
      cached = JSON.parse(fs.readFileSync(modelsCachePath, "utf8"));
    } catch {
      cached = null;
    }
  }
  if (
    cached?.models?.length &&
    Date.now() - Number(cached.fetchedAt || 0) < CLAUDE_MODELS_CACHE_TTL_MS
  ) {
    return cached.models;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const resp = await fetch("https://api.anthropic.com/v1/models?limit=100", {
      method: "GET",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "anthropic-beta": "oauth-2025-04-20",
        "anthropic-version": "2023-06-01",
        "User-Agent": "claude-code/2.1.335",
      },
      signal: controller.signal,
    });
    if (resp.ok) {
      const json = await resp.json();
      const models = mapClaudeModelsPayload(json?.data);
      try {
        fs.writeFileSync(
          modelsCachePath,
          JSON.stringify({ fetchedAt: Date.now(), models }, null, 2),
          "utf8"
        );
      } catch {
        // ignore cache write failure
      }
      return models;
    }
  } catch {
    // ignore fetch errors, fall back to cache
  } finally {
    clearTimeout(timer);
  }

  return cached?.models?.length ? cached.models : CLAUDE_FALLBACK_MODELS;
}

async function readClaudeAccount(claudeBin, meta, hideEmails) {
  const profileDir = path.join(HUB_DATA, "profiles", meta.id);
  fs.mkdirSync(profileDir, { recursive: true });

  const base = {
    id: meta.id,
    provider: "claude",
    pool: meta.pool,
    defaultLabel: meta.defaultLabel,
    mcpServer: meta.mcpServer,
    signedIn: false,
    planType: "pro",
    workspaceName: null,
    primary: null,
    secondary: null,
    resetCreditsCount: 0,
    models: CLAUDE_FALLBACK_MODELS,
    cliAvailable: Boolean(claudeBin),
  };

  const credPath = path.join(profileDir, ".credentials.json");
  let accessToken = null;
  let subscriptionType = "pro";
  if (fs.existsSync(credPath)) {
    try {
      const creds = JSON.parse(fs.readFileSync(credPath, "utf8"));
      const oauth = creds?.claudeAiOauth;
      if (oauth?.accessToken && typeof oauth.accessToken === "string") {
        accessToken = oauth.accessToken;
        if (oauth.subscriptionType) subscriptionType = String(oauth.subscriptionType);
      }
    } catch {
      // ignore parse errors
    }
  }

  let email = null;
  const stateJsonPath = path.join(profileDir, ".claude.json");
  if (fs.existsSync(stateJsonPath)) {
    try {
      const st = JSON.parse(fs.readFileSync(stateJsonPath, "utf8"));
      if (typeof st?.oauthAccount?.emailAddress === "string") {
        email = st.oauthAccount.emailAddress;
      }
    } catch {
      // ignore
    }
  }

  if (!accessToken) {
    return {
      ...base,
      planType: subscriptionType,
      error: claudeBin ? "Not signed in." : "Claude CLI unavailable.",
    };
  }

  const cachePath = path.join(profileDir, "claude-usage-cache.json");
  const modelsCachePath = path.join(profileDir, "claude-models-cache.json");
  const cached = readClaudeCache(cachePath);
  const now = Date.now();
  let usage = null;
  let stale = false;
  let warning = null;

  const usagePromise = (async () => {
    if (cached?.usage && now - Number(cached.fetchedAt || 0) < CLAUDE_CACHE_TTL_MS) {
      usage = cached.usage;
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    try {
      const resp = await fetch("https://api.anthropic.com/api/oauth/usage", {
        method: "GET",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "anthropic-beta": "oauth-2025-04-20",
          "User-Agent": "claude-code/2.1.335",
          "Content-Type": "application/json",
        },
        signal: controller.signal,
      });
      if (resp.ok) {
        usage = await resp.json();
        writeClaudeCache(cachePath, usage);
      } else if (cached?.usage) {
        usage = cached.usage;
        stale = true;
        warning = `Cached usage (HTTP ${resp.status}).`;
      } else {
        warning =
          resp.status === 401
            ? "Session expired. Sign in again."
            : `Quota unavailable (HTTP ${resp.status}).`;
      }
    } catch {
      if (cached?.usage) {
        usage = cached.usage;
        stale = true;
        warning = "Cached usage (offline).";
      } else {
        warning = "Unable to reach Anthropic usage API.";
      }
    } finally {
      clearTimeout(timer);
    }
  })();

  const [, liveModels] = await Promise.all([usagePromise, fetchLiveClaudeModels(accessToken, modelsCachePath)]);

  const primary = toWindowObj(usage?.five_hour, 300);
  const secondary = toWindowObj(usage?.seven_day, 10080);
  const sonnetSub = toWindowObj(usage?.seven_day_sonnet, 10080);
  const opusSub = toWindowObj(usage?.seven_day_opus, 10080);

  return {
    ...base,
    models: liveModels,
    signedIn: true,
    ...(hideEmails ? {} : { email }),
    planType: subscriptionType,
    primary,
    secondary,
    subLimits: {
      sonnet: sonnetSub,
      opus: opusSub,
    },
    stale,
    error: primary || secondary ? null : warning,
    warning: (primary || secondary) && warning ? warning : null,
  };
}

function stripJsonc(raw) {
  let out = "";
  let inStr = false;
  let escape = false;
  let inLineComment = false;
  let inBlockComment = false;
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    const next = raw[i + 1];
    if (inLineComment) {
      if (ch === "\n") {
        inLineComment = false;
        out += ch;
      }
      continue;
    }
    if (inBlockComment) {
      if (ch === "*" && next === "/") {
        inBlockComment = false;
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
      inLineComment = true;
      i += 1;
      continue;
    }
    if (ch === "/" && next === "*") {
      inBlockComment = true;
      i += 1;
      continue;
    }
    out += ch;
  }
  return out.replace(/,\s*([}\]])/g, "$1");
}

function execAsync(bin, args, timeout = 3500) {
  return new Promise((resolve) => {
    execFile(bin, args, { encoding: "utf8", timeout, windowsHide: true }, (err, stdout, stderr) => {
      resolve({
        ok: !err,
        stdout: String(stdout || "").trim(),
        stderr: String(stderr || "").trim(),
      });
    });
  });
}

async function readCopilotAccount(copilotBin, meta, hideEmails) {
  const profileDir = path.join(HUB_DATA, "profiles", meta.id);
  fs.mkdirSync(profileDir, { recursive: true });

  const installed = Boolean(copilotBin);
  if (installed && !cachedCopilotVersions.has(copilotBin)) {
    const vRes = await execAsync(copilotBin, ["--version"], 4000);
    cachedCopilotVersions.set(copilotBin, vRes.ok
      ? vRes.stdout.split(/\r?\n/)[0].replace(/\.$/, "")
      : "Copilot CLI");
  }

  let username = null;
  let signedIn = false;
  const cfgPath = path.join(profileDir, "config.json");
  if (fs.existsSync(cfgPath)) {
    try {
      const cfg = JSON.parse(stripJsonc(fs.readFileSync(cfgPath, "utf8")));
      const lastLogin = cfg?.lastLoggedInUser?.login || cfg?.last_logged_in_user?.login;
      const list = Array.isArray(cfg?.loggedInUsers)
        ? cfg.loggedInUsers
        : Array.isArray(cfg?.logged_in_users)
        ? cfg.logged_in_users
        : [];
      const listLogin = list[0]?.login || null;
      username = lastLogin || listLogin || null;
      signedIn = Boolean(username);
    } catch {
      // ignore parse errors
    }
  }

  let lastUsage = null;
  const usagePath = path.join(profileDir, "last-usage.json");
  if (fs.existsSync(usagePath)) {
    try {
      lastUsage = JSON.parse(fs.readFileSync(usagePath, "utf8"));
    } catch {
      // ignore
    }
  }

  let activated = false;
  let quotaBars = [];
  const copilotPlan = signedIn ? "github" : null;
  let errMsg = !installed
    ? "Copilot CLI unavailable."
    : signedIn
    ? null
    : "Not signed in.";

  if (signedIn && username) {
    activated = true;
    quotaBars = [{
      label: "Premium requests",
      primaryText: lastUsage?.premiumRequests != null ? `${lastUsage.premiumRequests} used on last task` : "Ready",
      secondaryText: "(CLI sign-in)",
      footText: "See GitHub billing for remaining quota",
    }];
  }

  return {
    id: meta.id,
    provider: "copilot",
    pool: meta.pool,
    defaultLabel: meta.defaultLabel,
    mcpServer: meta.mcpServer,
    signedIn: signedIn && activated,
    hasLogin: signedIn,
    activated,
    ...(hideEmails ? {} : { username }),
    planType: copilotPlan,
    workspaceName: null,
    primary: null,
    secondary: null,
    quotaBars,
    resetCreditsCount: 0,
    models: COPILOT_MODELS,
    copilotInfo: {
      installed,
      version: cachedCopilotVersions.get(copilotBin) || null,
      settingsUrl: "https://github.com/settings/copilot",
      lastUsage,
    },
    error: errMsg,
  };
}

function getNextMonthResetSec() {
  const now = new Date();
  return Math.floor(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1, 0, 0, 0) / 1000);
}

async function readZedAccount(zedBin, meta, zedCredits) {
  const installed = Boolean(zedBin);
  if (installed && cachedZedVersion === undefined) {
    const vRes = await execAsync(zedBin, ["--version"], 4000);
    cachedZedVersion = vRes.ok ? vRes.stdout.split(/\s+/).slice(0, 2).join(" ") : "Zed";
  }

  let running = false;
  if (installed) {
    const taskRes = await execAsync("tasklist", ["/FI", "IMAGENAME eq Zed.exe", "/NH"], 3000);
    running = /zed\.exe/i.test(taskRes.stdout);
  }

  let agentServers = [];
  const settingsPath = path.join(ROAMING_APPDATA, "Zed", "settings.json");
  if (fs.existsSync(settingsPath)) {
    try {
      const parsed = JSON.parse(stripJsonc(fs.readFileSync(settingsPath, "utf8")));
      if (parsed?.agent_servers && typeof parsed.agent_servers === "object") {
        agentServers = Object.keys(parsed.agent_servers);
      }
    } catch {
      // ignore parse failure
    }
  }

  let threadsLastActive = null;
  const threadsDb = path.join(LOCAL_APPDATA, "Zed", "threads", "threads.db");
  if (fs.existsSync(threadsDb)) {
    try {
      threadsLastActive = fs.statSync(threadsDb).mtime.toISOString();
    } catch {
      // ignore
    }
  }

  const spentUsd = Number(zedCredits?.spentUsd ?? 0);

  const quotaBars = installed
    ? [
        {
          label: "Monthly usage",
          primaryText: `${spentUsd.toFixed(2)} recorded`,
          secondaryText: "(manually tracked)",
          resetsAt: getNextMonthResetSec(),
          isLongWindow: true,
          editableZedCredits: true,
        },
        {
          label: "Predictions",
          primaryText: "Unlimited",
          secondaryText: running ? "Running" : "Standby",
          usedPercent: 0,
          footText: "Sign in directly in Zed",
        },
      ]
    : [];

  return {
    id: meta.id,
    provider: "zed",
    pool: meta.pool,
    defaultLabel: meta.defaultLabel,
    mcpServer: null,
    signedIn: installed,
    planType: "local",
    workspaceName: null,
    primary: null,
    secondary: null,
    quotaBars,
    zedCredits: { month: zedCredits?.month || currentYearMonth(), spentUsd },
    resetCreditsCount: 0,
    models: [],
    zedInfo: {
      installed,
      version: cachedZedVersion || null,
      running,
      agentServers,
      threadsLastActive,
      billingUrl: "https://zed.dev/account",
    },
    error: installed ? null : "Zed.exe not found.",
  };
}

async function fetchLiveGeminiModels(apiKey, modelsCachePath) {
  let cached = null;
  if (fs.existsSync(modelsCachePath)) {
    try {
      cached = JSON.parse(fs.readFileSync(modelsCachePath, "utf8"));
    } catch {
      cached = null;
    }
  }
  if (
    cached?.models?.length &&
    Date.now() - Number(cached.fetchedAt || 0) < GEMINI_MODELS_CACHE_TTL_MS
  ) {
    return cached.models;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const resp = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}&pageSize=100`,
      { method: "GET", signal: controller.signal }
    );
    if (resp.ok) {
      const json = await resp.json();
      const rawList = (Array.isArray(json?.models) ? json.models : []).filter(
        (m) =>
          Array.isArray(m.supportedGenerationMethods) &&
          m.supportedGenerationMethods.includes("generateContent") &&
          /gemini-(2\.5|3|4)/i.test(String(m.name || "")) &&
          !/embedding|tts|image|audio|aqa|robotics/i.test(String(m.name || ""))
      );
      if (rawList.length) {
        const mapped = rawList.slice(0, 12).map((m) => {
          const slug = String(m.name).replace(/^models\//, "");
          const isFlash = /flash/i.test(slug);
          return {
            id: slug,
            displayName: m.displayName || slug,
            description: m.inputTokenLimit
              ? `${Math.round(Number(m.inputTokenLimit) / 1000)}K context`
              : "AI Studio free tier",
            defaultReasoningEffort: "medium",
            supportedReasoningEfforts: [],
            additionalSpeedTiers: isFlash ? ["fast"] : [],
            isDefault: slug === "gemini-2.5-flash",
          };
        });
        const models = [GEMINI_FALLBACK_MODELS[0], ...mapped];
        if (!models.some((m) => m.isDefault)) models[0].isDefault = true;
        try {
          fs.writeFileSync(
            modelsCachePath,
            JSON.stringify({ fetchedAt: Date.now(), models }, null, 2),
            "utf8"
          );
        } catch {
          // ignore
        }
        return models;
      }
    }
  } catch {
    // ignore fetch error
  } finally {
    clearTimeout(timer);
  }
  return cached?.models?.length ? cached.models : GEMINI_FALLBACK_MODELS;
}

function getPacificDayBoundsMs() {
  const now = new Date();
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Los_Angeles",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });
  const parts = Object.fromEntries(fmt.formatToParts(now).map((p) => [p.type, p.value]));
  const secIntoPtDay =
    Number(parts.hour) * 3600 + Number(parts.minute) * 60 + Number(parts.second);
  const startMs = now.getTime() - secIntoPtDay * 1000;
  const nextMidnightSec = Math.floor((startMs + 24 * 3600 * 1000) / 1000);
  return { startMs, nextMidnightSec };
}

async function readGeminiAccount(geminiCliJs, nodeBin, meta, hideEmails) {
  const profileDir = path.join(HUB_DATA, "profiles", meta.id);
  const dotGemini = path.join(profileDir, ".gemini");
  fs.mkdirSync(dotGemini, { recursive: true });

  const installed = Boolean(geminiCliJs && nodeBin);
  if (installed && !cachedGeminiVersions.has(geminiCliJs)) {
    const vRes = await execAsync(nodeBin, [geminiCliJs, "--version"], 5000);
    cachedGeminiVersions.set(geminiCliJs, vRes.ok ? vRes.stdout.split(/\r?\n/)[0].trim() : "Gemini CLI");
  }

  const oauthExists = fs.existsSync(path.join(dotGemini, "oauth_creds.json"));
  const keyPath = path.join(profileDir, "aistudio-key.txt");
  let aiStudioKey = null;
  if (fs.existsSync(keyPath)) {
    try {
      const k = fs.readFileSync(keyPath, "utf8").trim();
      if (k) aiStudioKey = k;
    } catch {
      // ignore
    }
  }

  let email = null;
  const accPath = path.join(dotGemini, "google_accounts.json");
  if (fs.existsSync(accPath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(accPath, "utf8"));
      if (typeof parsed?.active === "string" && parsed.active) email = parsed.active;
    } catch {
      // ignore
    }
  }

  const authMode = aiStudioKey
    ? "aistudio-free-key"
    : oauthExists
    ? "google-oauth-free"
    : "none";
  const signedIn = authMode !== "none";
  const models = aiStudioKey
    ? await fetchLiveGeminiModels(aiStudioKey, path.join(profileDir, "gemini-models-cache.json"))
    : GEMINI_FALLBACK_MODELS;

  const { startMs, nextMidnightSec } = getPacificDayBoundsMs();
  const oneMinAgo = Date.now() - 60 * 1000;
  let rpdUsed = 0;
  let rpmUsed = 0;
  const usageLogPath = path.join(profileDir, "usage-log.json");
  if (fs.existsSync(usageLogPath)) {
    try {
      const entries = JSON.parse(fs.readFileSync(usageLogPath, "utf8"));
      if (Array.isArray(entries)) {
        for (const e of entries) {
          const ts = Number(e?.ts || 0);
          if (ts >= startMs) rpdUsed += 1;
          if (ts >= oneMinAgo) rpmUsed += 1;
        }
      }
    } catch {
      // ignore
    }
  }

  const rpdLimit = aiStudioKey ? 250 : 1000;
  const rpmLimit = aiStudioKey ? 10 : 60;
  const rpdLeft = Math.max(0, rpdLimit - rpdUsed);
  const rpmLeft = Math.max(0, rpmLimit - rpmUsed);

  const quotaBars = signedIn
    ? [
        {
          label: "Daily (estimate)",
          primaryText: `${rpdLeft} left`,
          secondaryText: `(${rpdUsed}/${rpdLimit})`,
          usedPercent: Math.min(100, Math.round((rpdUsed / rpdLimit) * 100)),
          resetsAt: nextMidnightSec,
          isLongWindow: false,
        },
        {
          label: "Per minute (estimate)",
          primaryText: `${rpmLeft}/${rpmLimit} avail`,
          secondaryText: `(${rpmUsed}/min)`,
          usedPercent: Math.min(100, Math.round((rpmUsed / rpmLimit) * 100)),
          footText:
            authMode === "aistudio-free-key"
              ? "AI Studio Free · No billing"
              : "OAuth · Add AI Studio Free key if blocked",
        },
      ]
    : [];

  return {
    id: meta.id,
    provider: "gemini",
    pool: meta.pool,
    defaultLabel: meta.defaultLabel,
    mcpServer: meta.mcpServer,
    signedIn,
    authMode,
    ...(hideEmails ? {} : { email }),
    planType: "free",
    workspaceName: null,
    primary: null,
    secondary: null,
    quotaBars,
    resetCreditsCount: 0,
    models,
    geminiInfo: {
      installed,
      version: cachedGeminiVersions.get(geminiCliJs) || null,
      authMode,
      aiStudioUrl: "https://aistudio.google.com/apikey",
      note: authMode === "aistudio-free-key" ? "AI Studio Free" : "OAuth Free Tier",
    },
    error: !installed
      ? "Gemini CLI unavailable."
      : signedIn
      ? null
      : "Not signed in.",
  };
}

async function readColabAccount(colabBin, meta) {
  const installed = Boolean(colabBin);
  const chromePaths = [process.env.ProgramFiles, process.env['ProgramFiles(x86)'], LOCAL_APPDATA]
    .filter(Boolean).map((folder) => path.join(folder, "Google", "Chrome", "Application", "chrome.exe"));
  const chromeInstalled = chromePaths.some((p) => fs.existsSync(p));

  let activeMins = 0;
  let sessionRunning = false;
  if (installed) {
    const tRes = await execAsync(
      "tasklist",
      ["/FI", "IMAGENAME eq colab-mcp.exe", "/NH"],
      2500
    );
    sessionRunning = /colab-mcp\.exe/i.test(tRes.stdout);
    if (sessionRunning) {
      try {
        const tmpEntries = fs
          .readdirSync(os.tmpdir(), { withFileTypes: true })
          .filter((d) => d.isDirectory() && d.name.startsWith("colab-mcp-logs-"));
        let newestMs = 0;
        for (const d of tmpEntries) {
          const st = fs.statSync(path.join(os.tmpdir(), d.name));
          if (st.mtimeMs > newestMs) newestMs = st.mtimeMs;
        }
        if (newestMs > 0) {
          activeMins = Math.max(1, Math.round((Date.now() - newestMs) / 60000));
        }
      } catch {
        // ignore
      }
    }
  }

  const maxSessionMins = 720;
  const remMins = Math.max(0, maxSessionMins - activeMins);
  const sessionPct = Math.min(100, Math.round((activeMins / maxSessionMins) * 100));

  const quotaBars = installed
    ? [
        {
          label: "Session cap",
          primaryText: activeMins > 0 ? `${remMins}m left` : "12h max",
          secondaryText: activeMins > 0 ? `(${activeMins}m/12h)` : "(Standby)",
          usedPercent: sessionPct,
          footText: "Idle timeout 90m",
        },
        {
          label: "Compute",
          primaryText: "Dynamic Free",
          secondaryText: "(CPU / T4)",
          usedPercent: 0,
          footText: chromeInstalled ? "Chrome bridge ready" : "Chrome missing",
        },
      ]
    : [];

  return {
    id: meta.id,
    provider: "colab",
    pool: meta.pool,
    defaultLabel: meta.defaultLabel,
    mcpServer: meta.mcpServer,
    signedIn: installed,
    planType: "free",
    workspaceName: null,
    primary: null,
    secondary: null,
    quotaBars,
    resetCreditsCount: 0,
    models: [],
    colabInfo: {
      installed,
      chromeInstalled,
      sessionRunning,
      colabUrl: "https://colab.research.google.com",
      note: "Free CPU / T4 GPU",
    },
    error: installed ? null : "colab-mcp not installed.",
  };
}

function formatWindowText(label, w) {
  if (!w) return `${label} n/a`;
  return `${label} ${Math.max(0, 100 - w.usedPercent)}% left (used ${w.usedPercent}%)`;
}

async function buildSnapshot() {
  const prefs = readPrefs();
  const results = await Promise.all(readProfiles().map(async (meta) => {
    const binary = getExecutable(meta);
    try {
      if (meta.provider === "codex") return await readCodexAccount(binary, meta, prefs.hideEmails);
      if (meta.provider === "claude") return await readClaudeAccount(binary, meta, prefs.hideEmails);
      if (meta.provider === "copilot") return await readCopilotAccount(binary, meta, prefs.hideEmails);
      if (meta.provider === "gemini") return await readGeminiAccount(binary, process.execPath, meta, prefs.hideEmails);
      if (meta.provider === "colab") return await readColabAccount(binary, meta);
      return await readZedAccount(binary, meta, prefs.zedCredits);
    } catch {
      return { id: meta.id, provider: meta.provider, pool: meta.pool, defaultLabel: meta.defaultLabel,
        signedIn: false, models: [], error: "Unable to read profile status." };
    }
  }));

  const formatLine = (acc) => {
    const name = acc.defaultLabel || acc.id;
    const barSummary = (acc.quotaBars || [])
      .map((b) => `${b.label} ${b.primaryText}`)
      .join(" | ");
    if (acc.provider === "zed") {
      if (acc.error) return `- ${name}: ${acc.error}`;
      return `- ${name} (Zed): ${barSummary || acc.zedInfo?.version || "Zed"} | ${acc.zedInfo?.running ? "running" : "standby"}`;
    }
    if (acc.provider === "colab") {
      if (acc.error) return `- ${name}: ${acc.error}`;
      return `- ${name} (Colab): ${barSummary}`;
    }
    if (acc.provider === "gemini") {
      if (!acc.signedIn && acc.error) return `- ${name}: ${acc.error}`;
      const who = acc.email ? `${acc.email}, ` : "";
      return `- ${name} (${who}${acc.geminiInfo?.note || "free"}): ${barSummary} | ${acc.models.length} models`;
    }
    if (acc.provider === "copilot") {
      if (!acc.hasLogin && acc.error) return `- ${name}: ${acc.error}`;
      const who = acc.username ? `@${acc.username}, ` : "";
      if (!acc.activated) return `- ${name} (${who}${acc.planType}): ${acc.error || "Not enabled"}`;
      return `- ${name} (${who}${acc.planType}): ${barSummary} | ${acc.models.length} models`;
    }
    if (!acc.signedIn && acc.error) {
      return `- ${name}: ${acc.error}`;
    }
    const tag = acc.email ? `(${acc.email}, ${acc.planType})` : `(${acc.planType})`;
    return `- ${name} ${tag}: ${formatWindowText("5h", acc.primary)} | ${formatWindowText("7d", acc.secondary)} | ${acc.models.length} models`;
  };

  const companyLines = results.filter((a) => a.pool === "company").map(formatLine);
  const personalLines = results.filter((a) => a.pool === "personal").map(formatLine);

  const text = [
    "Command Center Snapshot:",
    "[Company Pool]",
    ...companyLines,
    "[Personal Pool]",
    ...personalLines,
  ].join("\n");

  return {
    content: [{ type: "text", text }],
    structuredContent: {
      updatedAt: new Date().toISOString(),
      accounts: results,
      prefs,
    },
  };
}

const profileHomeVariables = {
  codex: "CODEX_HOME",
  claude: "CLAUDE_CONFIG_DIR",
  copilot: "COPILOT_HOME",
  gemini: "GEMINI_CLI_HOME",
};

const excludedAuthVariables = [
  "OPENAI_API_KEY", "CODEX_API_KEY", "ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN",
  "GH_TOKEN", "GITHUB_TOKEN", "COPILOT_GITHUB_TOKEN", "GEMINI_API_KEY", "GOOGLE_API_KEY",
  "GOOGLE_CLOUD_PROJECT", "GOOGLE_APPLICATION_CREDENTIALS", "ELECTRON_RUN_AS_NODE",
];

async function launchSignInWindow(id) {
  const profile = readProfiles().find((item) => item.id === id);
  const homeVariable = profileHomeVariables[profile?.provider];
  if (!homeVariable) return { ok: false, message: "Sign in directly in this provider's app." };
  const binary = getExecutable(profile);
  if (!binary) return { ok: false, message: "Update this profile with the current CLI path." };
  const profileDir = path.join(HUB_DATA, "profiles", id);
  fs.mkdirSync(profileDir, { recursive: true });

  const command = {
    codex: [binary, "login"],
    claude: [binary, "auth", "login", "--claudeai"],
    copilot: [binary, "login", "--web-flow"],
    gemini: [process.execPath, binary],
  }[profile.provider];
  const script = [
    ...excludedAuthVariables.map((name) => "Remove-Item -LiteralPath Env:" + name + " -ErrorAction SilentlyContinue"),
    "$env:" + homeVariable + " = " + psSingleQuote(profileDir),
    "& " + command.map(psSingleQuote).join(" "),
  ].join("\r\n");
  const encoded = Buffer.from(script, "utf16le").toString("base64");
  const psPath = path.join(process.env.SystemRoot || "C:\\Windows", "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
  try {
    await launchDetached(psPath, ["-NoProfile", "-NoExit", "-EncodedCommand", encoded], profileDir);
    return { ok: true, message: "Complete sign-in in the new window, then click Refresh." };
  } catch {
    return { ok: false, message: "Could not open the provider sign-in window." };
  }
}

function launchDetached(binary, args, cwd) {
  return new Promise((resolve, reject) => {
    const child = spawn(binary, args, { cwd, detached: true, stdio: "ignore" });
    child.once("error", reject);
    child.once("spawn", () => {
      child.unref();
      resolve();
    });
  });
}

async function dispatchTask({ accountId, prompt, cwd, model, effort }, signal) {
  const profile = readProfiles().find((item) => item.id === accountId);
  const binary = getExecutable(profile);
  const homeVariable = profileHomeVariables[profile?.provider];
  if (!binary || !homeVariable) {
    return commandCenterError("Choose a configured Codex, Claude, Copilot, or Gemini profile.");
  }
  if (cwd && (!path.isAbsolute(cwd) || !fs.statSync(cwd, { throwIfNoEntry: false })?.isDirectory())) {
    return commandCenterError("Choose an existing workspace folder with its full path.");
  }
  const workspace = cwd || path.join(HUB_DATA, "workspace", profile.id);
  const profileDir = path.join(HUB_DATA, "profiles", profile.id);
  fs.mkdirSync(workspace, { recursive: true });
  fs.mkdirSync(profileDir, { recursive: true });
  const binaryVariable = {
    codex: "CODEX_BIN", claude: "CLAUDE_BIN", copilot: "COPILOT_BIN", gemini: "GEMINI_CLI_JS",
  }[profile.provider];
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !excludedAuthVariables.includes(name)));
  Object.assign(env, {
    [homeVariable]: profileDir,
    [binaryVariable]: binary,
    ANTIGRAVITY_COMMAND_CENTER_DATA: HUB_DATA,
    NODE_BIN: process.execPath,
  });
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [path.join(HUB_DIR, profile.provider + "-server.cjs")],
    env,
    stderr: "ignore",
  });
  const client = new Client({ name: "command-center", version: "2.1.0" });
  const options = { prompt, cwd: workspace, ...(model ? { model } : {}) };
  if (profile.provider === "claude") {
    options.permission_mode = "plan";
    if (effort) options.effort = effort;
  } else if (profile.provider !== "codex") {
    options.sandbox = "read-only";
  }
  if (effort && ["codex", "copilot"].includes(profile.provider)) options.reasoning_effort = effort;
  try {
    await client.connect(transport);
    return await client.callTool({ name: profile.provider, arguments: options }, undefined, { signal, timeout: 300_000 });
  } catch {
    return commandCenterError("Unable to complete this provider request. Check CLI availability and sign-in.");
  } finally {
    await client.close();
  }
}

function commandCenterError(text) {
  return { isError: true, content: [{ type: "text", text }] };
}

function psSingleQuote(val) {
  return `'${String(val).replace(/'/g, "''")}'`;
}

async function launchForegroundApp(binPath, args, cwd) {
  try {
    await launchDetached(binPath, args, cwd);
    return { ok: true };
  } catch {
    return { ok: false };
  }
}

async function openZedProject(requestedPath) {
  const zedBin = getExecutable(readProfiles().find((profile) => profile.provider === "zed"));
  if (!zedBin) {
    return { ok: false, message: "Zed.exe not found." };
  }
  const prefs = readPrefs();
  const rawTarget = (requestedPath || prefs.zedProjectPath || DEFAULT_SCRATCH_PATH).trim();
  const resolved = path.resolve(rawTarget);
  if (!fs.statSync(resolved, { throwIfNoEntry: false })?.isDirectory()) {
    return { ok: false, message: `Path not found: ${resolved}` };
  }

  writePrefs({ ...prefs, zedProjectPath: resolved });
  const res = await launchForegroundApp(zedBin, [resolved], resolved);
  if (!res.ok) {
    return { ok: false, message: `Could not open Zed: ${res.stderr || "launch failed"}` };
  }

  return {
    ok: true,
    projectPath: resolved,
    message: `Opened Zed at ${resolved}.`,
  };
}

async function copyToWindowsClipboard(text) {
  const psScript = `Set-Clipboard -Value ${psSingleQuote(text)}`;
  const encoded = Buffer.from(psScript, "utf16le").toString("base64");
  const res = await execAsync(
    "powershell.exe",
    ["-NoProfile", "-ExecutionPolicy", "Bypass", "-EncodedCommand", encoded],
    4000
  );
  return res.ok;
}

async function performZedHandoff({ projectPath, title, instructions, files, openZed = true }) {
  const prefs = readPrefs();
  const rawTarget = (projectPath || prefs.zedProjectPath || DEFAULT_SCRATCH_PATH).trim();
  const resolved = path.resolve(rawTarget);
  if (!fs.existsSync(resolved) || !fs.statSync(resolved).isDirectory()) {
    return {
      ok: false,
      message: `Directory not found: ${resolved}`,
    };
  }

  writePrefs({ ...prefs, zedProjectPath: resolved });

  let handoffFile = path.join(resolved, ".zed-handoff.md");
  const filesSection =
    Array.isArray(files) && files.length
      ? ["## Target Files", ...files.map((f) => `- \`${f}\``), ""].join("\n")
      : "";

  const doc = [
    `# Zed Handoff: ${title || "Antigravity Task"}`,
    `- Created: ${new Date().toISOString()}`,
    `- Workspace: \`${resolved}\``,
    "",
    filesSection,
    "## Instructions",
    instructions.trim(),
    "",
    "## Completion Note",
    "When finished, summarize all changed files and verification results so Antigravity can review.",
    "",
  ]
    .filter((line) => line !== undefined)
    .join("\n");

  try {
    fs.writeFileSync(handoffFile, doc, { encoding: "utf8", flag: "wx" });
  } catch (error) {
    if (error.code !== "EEXIST") throw error;
    handoffFile = path.join(resolved, ".zed-handoff-" + randomUUID() + ".md");
    fs.writeFileSync(handoffFile, doc, { encoding: "utf8", flag: "wx" });
  }

  const starterPrompt =
    "Read " + path.basename(handoffFile) + " in this workspace and implement the instructions. When finished, summarize all changed files.";
  const clipboardCopied = await copyToWindowsClipboard(starterPrompt);

  let openedZed = false;
  const zedBin = getExecutable(readProfiles().find((profile) => profile.provider === "zed"));
  if (openZed && zedBin) {
    const taskRes = await execAsync("tasklist", ["/FI", "IMAGENAME eq Zed.exe", "/NH"], 3000);
    const isRunning = /zed\.exe/i.test(taskRes.stdout);
    const zedArgs = isRunning ? ["-e", resolved, handoffFile] : [resolved, handoffFile];
    const launchRes = await launchForegroundApp(zedBin, zedArgs, resolved);
    openedZed = launchRes.ok;
  }

  return {
    ok: true,
    projectPath: resolved,
    handoffFile,
    clipboardCopied,
    openedZed,
    starterPrompt,
    message: `Handoff ready (${path.basename(handoffFile)})${clipboardCopied ? " — prompt copied" : ""}${openedZed ? ", Zed opened" : ""}.`,
  };
}

const server = new McpServer({ name: "antigravity-command-center", version: "2.1.0" });

server.registerTool("command_center_profile_get", {
  description: "Read local profile configuration for editing in the dashboard.",
  inputSchema: { id: profileId },
  _meta: { ui: { visibility: ["app"] } },
}, ({ id }) => {
  const profile = readProfiles().find((item) => item.id === id);
  if (!profile) return commandCenterError("Profile no longer exists. Refresh the dashboard.");
  return { content: [], structuredContent: { profile } };
});

server.registerTool("command_center_profile_save", {
  description: "Save a local provider profile from the dashboard.",
  inputSchema: { id: profileId.optional(), ...profileFields },
  _meta: { ui: { visibility: ["app"] } },
}, (profile) => {
  try {
    saveProfile(profile);
    return { content: [{ type: "text", text: "Profile saved." }] };
  } catch (error) {
    return commandCenterError(error.message);
  }
});

server.registerTool("command_center_profile_remove", {
  description: "Remove the profile from the dashboard while preserving its local provider data.",
  inputSchema: { id: profileId },
  _meta: { ui: { visibility: ["app"] } },
}, ({ id }) => {
  removeProfile(id);
  return { content: [{ type: "text", text: "Profile removed from the dashboard." }] };
});

server.registerTool("command_center_run_task", {
  title: "Send task to a Command Center profile",
  description: "Run the user-requested prompt in the explicitly selected local AI profile from Command Center.",
  inputSchema: {
    accountId: profileId,
    prompt: z.string().min(1).max(32000),
    cwd: z.string().max(1024).optional(),
    model: z.string().regex(/^[A-Za-z0-9_][A-Za-z0-9._:/-]{0,79}$/).optional(),
    effort: z.enum(["minimal", "low", "medium", "high", "xhigh", "max"]).optional(),
  },
  _meta: { ui: { visibility: ["model", "app"] } },
}, (args, extra) => dispatchTask(args, extra.signal));

server.registerResource(
  "command-center-ui",
  APP_URI,
  {
    title: "Command Center UI",
    description:
      "Dashboard for local AI profiles.",
    mimeType: "text/html;profile=mcp-app",
    _meta: { ui: { prefersBorder: false } },
  },
  async () => {
    const html = fs.readFileSync(HTML_PATH, "utf8");
    return {
      contents: [
        {
          uri: APP_URI,
          mimeType: "text/html;profile=mcp-app",
          text: html,
          _meta: { ui: { prefersBorder: false } },
        },
      ],
    };
  }
);

server.registerTool(
  "command_center_dashboard",
  {
    title: "Leonardo Command Center for Antigravity",
    description:
      "Open the Command Center dashboard for local AI profiles, available usage and models.",
    inputSchema: {},
    _meta: {
      ui: { resourceUri: APP_URI },
      "com.google.antigravity/ui": {
        entrypoints: [
          { type: "aux_pane", title: "Leonardo Command Center for Antigravity" },
          { type: "global", title: "Leonardo Command Center for Antigravity" },
        ],
      },
    },
  },
  async () => buildSnapshot()
);

server.registerTool(
  "command_center_refresh",
  {
    title: "Refresh Command Center data",
    description: "App-only refresh tool for Command Center UI.",
    inputSchema: {},
    _meta: { ui: { visibility: ["app"] } },
  },
  async () => buildSnapshot()
);

server.registerTool(
  "command_center_save_prefs",
  {
    title: "Save Command Center preferences",
    description: "App-only preference persistence tool for Command Center UI.",
    inputSchema: {
      hideEmails: z.boolean().optional(),
      activePoolFilter: z.enum(["all", "company", "personal"]).optional(),
      zedProjectPath: z.string().optional(),
      zedCreditsSpent: z.number().min(0).max(1000).optional(),
    },
    _meta: { ui: { visibility: ["app"] } },
  },
  async (args = {}) => {
    const current = readPrefs();
    const nextZedCredits =
      typeof args.zedCreditsSpent === "number"
        ? {
            month: currentYearMonth(),
            spentUsd: args.zedCreditsSpent,
          }
        : current.zedCredits;
    const saved = writePrefs({
      hideEmails: typeof args.hideEmails === "boolean" ? args.hideEmails : current.hideEmails,
      activePoolFilter: args.activePoolFilter ?? current.activePoolFilter,
      zedProjectPath: args.zedProjectPath ?? current.zedProjectPath,
      zedCredits: nextZedCredits,
    });
    return {
      content: [{ type: "text", text: "Saved Command Center preferences." }],
      structuredContent: { prefs: saved },
    };
  }
);

server.registerTool(
  "command_center_launch_signin",
  {
    title: "Launch account sign-in",
    description:
      "App-only tool to open the provider CLI sign-in for a local profile.",
    inputSchema: {
      accountId: profileId,
    },
    _meta: { ui: { visibility: ["app"] } },
  },
  async ({ accountId }) => {
    const res = await launchSignInWindow(accountId);
    return {
      isError: !res.ok,
      content: [{ type: "text", text: res.message }],
      structuredContent: res,
    };
  }
);

server.registerTool(
  "command_center_open_zed",
  {
    title: "Open project in Zed",
    description: "App-only tool to open a workspace directory in Zed.",
    inputSchema: {
      projectPath: z.string().optional(),
    },
    _meta: { ui: { visibility: ["app"] } },
  },
  async ({ projectPath }) => {
    const res = await openZedProject(projectPath);
    return {
      isError: !res.ok,
      content: [{ type: "text", text: res.message }],
      structuredContent: res,
    };
  }
);

server.registerTool(
  "command_center_zed_handoff",
  {
    title: "Handoff task to Zed",
    description:
      "Write .zed-handoff.md into the target workspace, copy a 1-paste trigger prompt to the Windows clipboard, and open Zed directly on the project & handoff file.",
    inputSchema: {
      projectPath: z.string().optional().describe("Workspace folder path."),
      title: z.string().min(1).default("Antigravity Task").describe("Short task title."),
      instructions: z.string().min(1).describe("Detailed task spec for Zed."),
      files: z.array(z.string()).optional().describe("Optional list of target files."),
      openZed: z.boolean().default(true).describe("Whether to launch/focus Zed on the workspace."),
    },
    _meta: { ui: { visibility: ["model", "app"] } },
  },
  async (args) => {
    const res = await performZedHandoff(args);
    return {
      isError: !res.ok,
      content: [{ type: "text", text: res.message }],
      structuredContent: res,
    };
  }
);

server.connect(new StdioServerTransport()).catch(() => {
  process.stderr.write("Could not start the Command Center MCP server.\n");
  process.exitCode = 1;
});
