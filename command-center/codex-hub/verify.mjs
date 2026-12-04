import assert from "node:assert/strict";
import { once } from "node:events";
import fs from "node:fs";
import { spawn } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { createInterface } from "node:readline";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { rankWorkers, quotaWindows, workerAvailability } from "./routing.mjs";
import { withCodexSlot } from "./workers.mjs";

const root = path.resolve(process.argv[2]);
const codex = process.argv[3];
const testHome = process.argv[4];
const live = process.argv.includes("--live");
const profiles = [
  { id: "c1", provider: "codex", pool: "company" },
  { id: "c2", provider: "codex", pool: "company" },
  { id: "c3", provider: "codex", pool: "company" },
  { id: "an", provider: "claude", pool: "company" },
  { id: "cross", provider: "codex", pool: "personal" },
];
const project = { pool: "company", advisory: ["claude"] };
const quotas = new Map([
  ["c1", { signedIn: true, windows: [{ remainingPercent: 24 }] }],
  ["c2", { signedIn: true, windows: [{ remainingPercent: 100 }, { remainingPercent: 0 }] }],
  ["c3", { signedIn: true, windows: [{ remainingPercent: 40 }] }],
  ["an", { signedIn: true, windows: [] }],
  ["cross", { signedIn: true, windows: [{ remainingPercent: 100 }] }],
]);
const order = (request) => rankWorkers(profiles, project, request, quotas).map((item) => item.id);
assert.deepEqual(order({ stage: "implement", mode: "workspace-write" }), ["c3", "c1"]);
assert.deepEqual(order({ stage: "plan", mode: "advisory" }), ["an", "c3", "c1"]);
assert.deepEqual(order({ stage: "review", mode: "read-only", avoidWorker: "c3" }), ["c1"]);
assert.deepEqual(quotaWindows({ rateLimits: { primary: { usedPercent: 22, windowDurationMins: 300 } } }), [
  { remainingPercent: 78, windowMinutes: 300, resetsAt: null },
]);
assert.equal(workerAvailability(undefined).reason, "unverified");
assert.equal(workerAvailability({ signedIn: false }).reason, "sign-in");
assert.equal(workerAvailability(quotas.get("c2")).reason, "exhausted");
assert.equal(workerAvailability(quotas.get("c3"), { enabled: false }).reason, "paused");
assert.equal(workerAvailability(quotas.get("c3"), { reservePercent: 40 }).reason, "reserve");
assert.equal(workerAvailability(quotas.get("an"), { reservePercent: 25 }).reason, "quota-unknown");
assert.equal(workerAvailability({ ...quotas.get("c3"), stale: true }, { reservePercent: 25 }).reason, "quota-unknown");

if (process.platform === "win32") {
  const a = { env: { CODEX_HUB_DATA: path.join(root, "fixture-lock") } };
  let finish;
  let ready;
  const liveLock = new Promise((resolve) => { ready = resolve; });
  const hold = new Promise((resolve) => { finish = resolve; });
  const first = withCodexSlot(a, () => { ready(); return hold; });
  await liveLock;
  try { assert.equal((await withCodexSlot(a, () => assert.fail("Overlapping slot acquired"))).status, "busy"); }
  finally { finish(); await first; }
  assert.equal(await withCodexSlot(a, () => "reopened"), "reopened");
}
console.log("Routing: account pools, adviser scope, quota ranking, and Windows dispatch lock passed.");

if (codex && testHome) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^CODEX_|^(OPENAI_API_KEY|OPENAI_ACCESS_TOKEN)$/i.test(key)));
  const child = spawn(codex, ["app-server", "--listen", "stdio://"], {
    env: { ...env, CODEX_HOME: testHome }, stdio: ["pipe", "pipe", "ignore"], windowsHide: true,
  });
  child.stdin.on("error", () => {});
  const read = createInterface({ input: child.stdout });
  const messages = new Map();
  let id = 0;
  read.on("line", (line) => {
    let message;
    try { message = JSON.parse(line); } catch { return; }
    messages.get(message.id)?.(message);
  });
  function request(method, params) {
    return new Promise((resolve, reject) => {
      const requestId = ++id;
      const timeout = setTimeout(() => reject(new Error(method + " timed out")), 20_000);
      messages.set(requestId, (message) => {
        clearTimeout(timeout);
        messages.delete(requestId);
        if (message.error) reject(new Error(method + " " + message.error.message));
        else resolve(message.result);
      });
      child.stdin.write(JSON.stringify({ id: requestId, method, params }) + "\n");
    });
  }
  try {
    await request("initialize", { clientInfo: { name: "command-hub-test", version: "1" } });
    child.stdin.write('{"method":"initialized"}\n');
    const { data } = await request("mcpServerStatus/list", { detail: "toolsAndAuthOnly" });
    const match = data.find((row) => Object.keys(row.tools ?? {}).includes("dispatch_task"));
    assert.ok(match, JSON.stringify(data.map(({ name, tools }) => ({ name, tools: Object.keys(tools ?? {}) }))));
    assert.ok(Object.keys(match.tools).includes("list_workers"));
    assert.ok(Object.keys(match.tools).includes("open_command_center"));
    console.log("Codex host: installed plugin discovered the dashboard and dispatch tools.");
  } finally {
    const exited = once(child, "close").catch(() => {});
    child.stdin.end();
    const timer = setTimeout(() => child.kill(), 1_000);
    await exited;
    clearTimeout(timer);
  }
}

const catalog = JSON.parse(fs.readFileSync(path.join(root, ".agents", "plugins", "marketplace.json"), "utf8"));
const packageRoot = path.resolve(root, catalog.plugins.find((entry) => entry.name === "leonardo-command-hub").source.path);
const scratch = fs.mkdtempSync(path.join(path.dirname(root), "hub-check-"));
const settings = path.join(scratch, "projects.json");
const testProject = path.join(scratch, "project");
const testFile = path.join(testProject, "hub-write-probe.txt");
fs.mkdirSync(testProject);
fs.writeFileSync(settings, JSON.stringify({ projects: [{ path: testProject, pool: "company", advisoryProviders: [] }] }));
const client = new Client({ name: "plugin-verification", version: "1" });
const transport = new StdioClientTransport({
  command: process.execPath, args: [path.join(packageRoot, "server.cjs")],
  env: {
    ...Object.fromEntries(Object.entries(process.env).filter(([key]) => /^(PATH|LOCALAPPDATA|APPDATA|USERPROFILE|SYSTEMROOT|TEMP|TMP|COMSPEC|WINDIR|PROGRAMDATA)$/i.test(key))),
    LEONARDO_CODEX_HUB_SETTINGS: settings,
  },
});
try {
  await client.connect(transport);
  const tools = await client.listTools();
  assert.deepEqual(tools.tools.map((tool) => tool.name).sort(), ["configure_worker", "dispatch_task", "list_workers", "open_command_center", "open_worker_sign_in"]);
  for (const name of ["configure_worker", "open_worker_sign_in"]) {
    assert.deepEqual(tools.tools.find((tool) => tool.name === name)._meta.ui.visibility, ["app"]);
  }
  const dashboard = tools.tools.find((tool) => tool.name === "open_command_center");
  assert.deepEqual(dashboard._meta["openai/ui"].entrypoints.map(({ type }) => type), ["global", "thread"]);
  const uri = dashboard._meta.ui.resourceUri;
  const { contents: [view] } = await client.readResource({ uri });
  assert.equal(view.mimeType, "text/html;profile=mcp-app");
  assert.match(view.text, /<title>Leonardo Command Center<\/title>/);
  assert.match(view.text, /<html lang="en">/);
  assert.match(view.text, /Provider profiles/);
  assert.match(view.text, /Send a task to chat/);
  assert.ok(!view.text.includes("/* DASHBOARD_SCRIPT */"));
  const call = async (name, args = {}) => client.callTool({ name, arguments: args }, undefined, { timeout: 220_000 });
  const extract = (reply) => JSON.parse(reply.content[0].text);
  const installed = extract(await call("list_workers")).workers;
  const dashboardResult = await call("open_command_center", { refreshQuota: false });
  assert.deepEqual(dashboardResult.structuredContent.workers, installed);
  console.log("Local MCP: " + installed.length + " configured AGY profiles discovered.");
  assert.ok(installed.some((worker) => worker.provider === "codex"));
  const rejected = await call("dispatch_task", { workspace: os.tmpdir(), stage: "review", brief: "Ignored test text." });
  assert.equal(rejected.isError, true);
  assert.equal((await call("dispatch_task", { pool: "personal", stage: "review", mode: "workspace-write", brief: "Ignored." })).isError, true);
  assert.equal((await call("dispatch_task", { stage: "review", brief: "Ignored." })).isError, true);
  const availableWithoutProject = extract(await call("dispatch_task", {
    pool: "company", stage: "review", mode: "advisory", worker: "missing-worker", brief: "Ignored.",
  }));
  assert.equal(availableWithoutProject.status, "unavailable");
  const profile = installed.find((worker) => worker.provider === "codex" && worker.pool === "company");
  assert.ok(profile);
  const change = async (enabled, reservePercent) => {
    const result = extract(await call("configure_worker", { worker: profile.id, enabled, reservePercent }));
    const updated = result.workers.find(({ id }) => id === profile.id);
    assert.deepEqual(updated.policy, { enabled, reservePercent });
    return updated;
  };
  assert.equal((await change(false, 25)).availability, "paused");
  await change(true, 0);
  const available = extract(await call("list_workers", { workspace: testProject }));
  assert.ok(available.workers.every((worker) => worker.provider !== "claude" || worker.modes.length === 0));
  if (live) {
    const current = extract(await call("list_workers", { workspace: testProject, refreshQuota: true }));
    const usable = current.workers.filter((worker) => worker.signedIn && worker.quota.some((q) => q.remainingPercent > 0) &&
      !worker.quota.some((q) => q.remainingPercent === 0));
    console.log("Live authorized Codex profiles with remaining quota: " + usable.map((worker) => worker.id).join(", "));
    assert.ok(usable.length);
    const result = extract(await call("dispatch_task", {
      workspace: testProject, stage: "review", mode: "read-only",
      brief: "This is a connectivity check with no project data. Reply with LEONARDO_HUB_OK. Use no tools and make no edits.",
    }));
    assert.equal(result.status, "completed", JSON.stringify(result));
    assert.match(result.output, /LEONARDO_HUB_OK/);
    console.log("Live worker: " + result.worker + " completed the harmless read-only dispatch.");
    const edited = extract(await call("dispatch_task", {
      workspace: testProject, stage: "implement", mode: "workspace-write", worker: result.worker,
      brief: "In this disposable project, create only the file hub-write-probe.txt with the content LEONARDO_HUB_WRITE_OK. Use Set-Content or apply_patch, verify the file, and do not change any other file.",
    }));
    assert.equal(edited.status, "completed", JSON.stringify(edited));
    assert.equal(fs.readFileSync(testFile, "utf8").replace(/^\uFEFF/,"").trim(), "LEONARDO_HUB_WRITE_OK");
    console.log("Live worker: " + edited.worker + " wrote the expected file in the registered disposable project.");
  }
} finally {
  await client.close();
  if (fs.existsSync(testFile)) fs.unlinkSync(testFile);
  fs.rmdirSync(testProject);
  fs.unlinkSync(settings);
  const policies = path.join(scratch, "profile-policies");
  if (fs.existsSync(policies)) {
    for (const file of fs.readdirSync(policies)) fs.unlinkSync(path.join(policies, file));
    fs.rmdirSync(policies);
  }
  fs.rmdirSync(scratch);
}
