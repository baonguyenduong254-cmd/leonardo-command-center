import fs from "node:fs";
import { randomUUID } from "node:crypto";
import os from "node:os";
import path from "node:path";

const home = process.env.USERPROFILE || os.homedir();
const local = process.env.LOCALAPPDATA || path.join(home, "AppData", "Local");
const installed = path.join(home, ".gemini", "config", "plugins", "codex-hub");
const data = path.join(local, "LeonardoCodexHub", "data");
const profileRoot = path.join(data, "profiles");
const runtime = path.join(local, "LeonardoCodexHub", "command-hub-runtime");
const packages = path.join(local, "LeonardoCodexHub", "packages");
const zed = path.join(local, "Zed");
export const settingsPath = process.env.LEONARDO_CODEX_HUB_SETTINGS || path.join(local, "LeonardoCodexDesktopHub", "projects.json");
const policyRoot = path.join(path.dirname(settingsPath), "profile-policies");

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
  codex: { bin: "CODEX_BIN", home: "CODEX_HOME", instance: "CODEX_INSTANCE_NAME", file: "account-server.cjs",
    packageRoot: packages, executable: /^codex\.exe$/i },
  claude: { bin: "CLAUDE_BIN", home: "CLAUDE_CONFIG_DIR", instance: "CLAUDE_INSTANCE_NAME", file: "claude-server.cjs",
    packageRoot: path.join(packages, "claude-code"), executable: /^claude\.exe$/i },
  copilot: { bin: "COPILOT_BIN", home: "COPILOT_HOME", instance: "COPILOT_INSTANCE_NAME", file: "copilot-server.cjs",
    packageRoot: path.join(zed, "external_agents", "registry", "npx", "github-copilot-cli"), executable: /^copilot\.exe$/i },
  gemini: { bin: "GEMINI_CLI_JS", home: "GEMINI_CLI_HOME", instance: "GEMINI_INSTANCE_NAME", file: "gemini-server.cjs",
    packageRoot: path.join(packages, "gemini-cli"), executable: /^gemini\.(?:c|m)?js$/i },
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

function knownFile(candidate, root, name) {
  const target = canonical(candidate, false);
  const rootTarget = canonical(root, true);
  return target && rootTarget && inside(rootTarget, target) && (!name || name.test(path.basename(target)));
}

const nodeExecutable = /^node\.exe$/i;

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
}

export function discover() {
  let configured;
  try { configured = readJson(path.join(installed, "mcp_config.json")).mcpServers; }
  catch { throw new Error("The installed Antigravity Command Center configuration is unavailable."); }
  const physicalProfiles = canonical(profileRoot, true);
  if (!physicalProfiles) return [];
  return catalog.flatMap(([id, provider, pool]) => {
    const worker = configured?.[id];
    const preset = adapters[provider];
    const supplied = worker?.env;
    const profileDirectory = path.join(profileRoot, id);
    const expectedScript = path.join(installed, preset.file);
    // Some Windows packages launch their adapters with `node` rather than an absolute path.
    const command = worker?.command === "node" && nodeExecutable.test(path.basename(process.execPath))
      ? process.execPath : knownFile(worker?.command, runtime, nodeExecutable) ? worker.command : null;
    const bin = supplied?.[preset.bin];
    if (!supplied || supplied[preset.instance] !== id || !same(supplied.CODEX_HUB_DATA, data)
      || !same(supplied[preset.home], profileDirectory)
      || !same(canonical(profileDirectory, true), path.join(physicalProfiles, id))
      || !Array.isArray(worker.args) || worker.args.length !== 1 || !same(worker.args[0], expectedScript)
      || !knownFile(expectedScript, installed) || !command
      || (!knownFile(bin, runtime) && !knownFile(bin, preset.packageRoot, preset.executable))) return [];
    if (provider === "gemini" && !knownFile(supplied.NODE_BIN, runtime, nodeExecutable)
      && !knownFile(supplied.NODE_BIN, path.join(zed, "node"), nodeExecutable)) return [];

    const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => systemEnv.test(key) && key.toLowerCase() !== "path"));
    const systemPath = Object.entries(process.env).find(([key]) => key.toLowerCase() === "path")?.[1] || "";
    env.PATH = [path.join(runtime, "git", "cmd"), ...systemPath.split(path.delimiter)]
      .filter((entry) => entry && path.isAbsolute(entry) && !/[\\/]arg0-windows[\\/]/i.test(entry)).join(path.delimiter);
    for (const key of [preset.instance, preset.home, preset.bin, "CODEX_HUB_DATA", "NODE_BIN"]) {
      if (typeof supplied[key] === "string") env[key] = supplied[key];
    }
    return [{ id, provider, pool, command, script: expectedScript, bin, env, directory: profileDirectory }];
  });
}

function profilePolicyPath(id) {
  if (!catalog.some(([profileId]) => profileId === id)) throw new Error("Không tìm thấy hồ sơ này.");
  return path.join(policyRoot, id + ".json");
}

export function readProfilePolicy(id) {
  const file = profilePolicyPath(id);
  try {
    const { enabled, reservePercent } = readJson(file);
    if (typeof enabled !== "boolean" || !Number.isInteger(reservePercent) || reservePercent < 0 || reservePercent > 99) {
      throw new Error("Invalid policy");
    }
    return { enabled, reservePercent };
  } catch (error) {
    if (error.code === "ENOENT") return { enabled: true, reservePercent: 0 };
    throw new Error("Không đọc được điều kiện giao việc của hồ sơ " + id + ".");
  }
}

export function writeProfilePolicy(id, policy) {
  const file = profilePolicyPath(id);
  fs.mkdirSync(policyRoot, { recursive: true });
  const temp = path.join(policyRoot, randomUUID() + ".tmp");
  try {
    fs.writeFileSync(temp, JSON.stringify(policy) + "\n", { flag: "wx" });
    fs.renameSync(temp, file);
  } finally {
    fs.rmSync(temp, { force: true });
  }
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

export function readAdviserQuota(worker, now = Date.now()) {
  const { provider, directory } = worker;
  if (!["claude", "copilot"].includes(provider)) return undefined;
  const caches = [directory, data].flatMap((folder) => {
    try { return [readJson(path.join(folder, provider + "-usage-cache.json"))]; }
    catch { return []; }
  });
  const cache = caches.filter((entry) => Number.isFinite(entry?.fetchedAt) && entry.fetchedAt <= now)
    .sort((a, b) => b.fetchedAt - a.fetchedAt)[0];
  if (!cache) return undefined;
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
  return { windows, source: "agy-cache", checkedAt: cache.fetchedAt,
    stale: now - cache.fetchedAt > 90_000 || windows.some(({ resetsAt }) => resetsAt !== null && resetsAt * 1_000 <= now) };
}
