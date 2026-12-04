import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const home = process.env.USERPROFILE || os.homedir();
const local = process.env.LOCALAPPDATA || path.join(home, "AppData", "Local");
const installed = path.join(home, ".gemini", "config", "plugins", "codex-hub");
const data = path.join(local, "LeonardoCodexHub", "data");
const profileRoot = path.join(data, "profiles");
const runtime = path.join(local, "LeonardoCodexHub", "command-hub-runtime");
export const settingsPath = process.env.LEONARDO_CODEX_HUB_SETTINGS || path.join(local, "LeonardoCodexDesktopHub", "projects.json");

const catalog = [
  ["codex-business-1", "codex", "company"],
  ["codex-business-2", "codex", "company"],
  ["codex-business-3", "codex", "company"],
  ["codex-company-plus", "codex", "company"],
  ["codex-personal", "codex", "personal"],
  ["claude-company-pro", "claude", "company"],
  ["copilot-student", "copilot", "personal"],
  ["gemini-free", "gemini", "personal"],
];
const adapters = {
  codex: { bin: "CODEX_BIN", home: "CODEX_HOME", instance: "CODEX_INSTANCE_NAME", file: "account-server.cjs" },
  claude: { bin: "CLAUDE_BIN", home: "CLAUDE_CONFIG_DIR", instance: "CLAUDE_INSTANCE_NAME", file: "claude-server.cjs" },
  copilot: { bin: "COPILOT_BIN", home: "COPILOT_HOME", instance: "COPILOT_INSTANCE_NAME", file: "copilot-server.cjs" },
  gemini: { bin: "GEMINI_CLI_JS", home: "GEMINI_CLI_HOME", instance: "GEMINI_INSTANCE_NAME", file: "gemini-server.cjs" },
};
const systemEnv = /^(path|pathext|systemroot|windir|systemdrive|comspec|temp|tmp|home|userprofile|homedrive|homepath|username|userdomain|localappdata|appdata|programdata|programfiles(?:\(x86\))?|programw6432|commonprogramfiles|os|number_of_processors|processor_architecture|lang|lc_all)$/i;

function same(a, b) {
  if (!path.isAbsolute(a ?? "")) return false;
  return process.platform === "win32" ? path.normalize(a).toLowerCase() === path.normalize(b).toLowerCase()
    : path.normalize(a) === path.normalize(b);
}

function inside(root, candidate) {
  const rel = path.relative(root, candidate);
  return rel !== "" && rel !== ".." && !rel.startsWith(".." + path.sep) && !path.isAbsolute(rel);
}

function canonical(candidate, directory) {
  if (typeof candidate !== "string" || !path.isAbsolute(candidate)) return null;
  try {
    const resolved = fs.realpathSync(candidate);
    const stat = fs.statSync(resolved);
    return (directory ? stat.isDirectory() : stat.isFile()) ? resolved : null;
  } catch {
    return null;
  }
}

function knownFile(candidate, root) {
  const target = canonical(candidate, false);
  const rootTarget = canonical(root, true);
  return target && rootTarget && inside(rootTarget, target);
}

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
}

export function discover() {
  let configured;
  try { configured = readJson(path.join(installed, "mcp_config.json")).mcpServers; }
  catch { throw new Error("The installed Antigravity Command Hub configuration is unavailable."); }
  const physicalProfiles = canonical(profileRoot, true);
  if (!physicalProfiles) return [];
  return catalog.flatMap(([id, provider, pool]) => {
    const worker = configured?.[id];
    const preset = adapters[provider];
    const supplied = worker?.env;
    const profileDirectory = path.join(profileRoot, id);
    const expectedScript = path.join(installed, preset.file);
    if (!supplied || supplied[preset.instance] !== id || !same(supplied.CODEX_HUB_DATA, data)
      || !same(supplied[preset.home], profileDirectory)
      || !same(canonical(profileDirectory, true), path.join(physicalProfiles, id))
      || !Array.isArray(worker.args) || worker.args.length !== 1 || !same(worker.args[0], expectedScript)
      || !knownFile(expectedScript, installed) || !knownFile(worker.command, runtime)
      || path.basename(worker.command).toLowerCase() !== "node.exe"
      || !knownFile(supplied[preset.bin], runtime)) return [];
    if (provider === "gemini" && !knownFile(supplied.NODE_BIN, runtime)) return [];

    const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => systemEnv.test(key) && key.toLowerCase() !== "path"));
    const systemPath = Object.entries(process.env).find(([key]) => key.toLowerCase() === "path")?.[1] || "";
    env.PATH = [path.join(runtime, "git", "cmd"), ...systemPath.split(path.delimiter)]
      .filter((entry) => entry && path.isAbsolute(entry) && !/[\\/]arg0-windows[\\/]/i.test(entry)).join(path.delimiter);
    for (const key of [preset.instance, preset.home, preset.bin, "CODEX_HUB_DATA", "NODE_BIN"]) {
      if (typeof supplied[key] === "string") env[key] = supplied[key];
    }
    return [{ id, provider, pool, command: worker.command, script: expectedScript,
      bin: supplied[preset.bin], env }];
  });
}

export function projectFor(candidate) {
  const root = canonical(candidate, true);
  if (!root) throw new Error("Use the absolute path of an existing project folder.");
  let settings;
  try { settings = readJson(settingsPath); }
  catch { throw new Error("Register this project and its account pool first using Register-Project.ps1."); }
  if (!Array.isArray(settings.projects)) throw new Error("The local project settings are invalid.");
  const matches = settings.projects.filter((entry) => same(canonical(entry?.path, true), root));
  if (matches.length > 1) throw new Error("This folder has multiple project registrations. Keep one to avoid ambiguous account routing.");
  const approved = matches[0];
  if (!approved || !["company", "personal"].includes(approved.pool)) {
    throw new Error("This project is not registered with a valid Company or Personal account pool.");
  }
  const advisory = Array.isArray(approved.advisoryProviders) ? approved.advisoryProviders : [];
  return { root, pool: approved.pool, advisory };
}

export function readAdviserQuota(provider, now = Date.now()) {
  if (!["claude", "copilot"].includes(provider)) return undefined;
  let cache;
  try { cache = readJson(path.join(data, provider + "-usage-cache.json")); }
  catch { return undefined; }
  if (!Number.isFinite(cache.fetchedAt) || cache.fetchedAt > now || now - cache.fetchedAt > 90_000) return undefined;
  const seconds = (date) => Number.isFinite(Date.parse(date)) ? Math.floor(Date.parse(date) / 1_000) : null;
  let windows;
  if (provider === "claude") {
    windows = [["five_hour", 300], ["seven_day", 10080]].flatMap(([name, windowMinutes]) => {
      const item = cache.usage?.[name];
      return Number.isFinite(item?.utilization) && item.utilization >= 0 && item.utilization <= 100
        ? [{ remainingPercent: 100 - item.utilization, windowMinutes, resetsAt: seconds(item.resets_at) }]
        : [];
    });
  } else {
    const snapshots = cache.data?.quota_snapshots;
    const item = [snapshots?.premium_interactions, snapshots?.chat].find((value) =>
      value?.unlimited === true || (Number.isFinite(value?.entitlement) && value.entitlement > 0 && Number.isFinite(value.remaining)));
    windows = item ? [{
      remainingPercent: item.unlimited ? 100 : Math.max(0, Math.min(100, item.remaining / item.entitlement * 100)),
      windowMinutes: null,
      resetsAt: seconds(cache.data.quota_reset_date_utc ?? cache.data.quota_reset_date),
    }] : [];
  }
  return { signedIn: null, windows: windows.filter((window) => window.resetsAt === null || window.resetsAt * 1_000 > now), source: "agy-cache" };
}
