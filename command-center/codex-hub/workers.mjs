import { spawn } from "node:child_process";
import { once, EventEmitter } from "node:events";
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { createInterface } from "node:readline";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { quotaWindows } from "./routing.mjs";

const clientInfo = { name: "leonardo-codex-hub", version: "0.3.1" };
const dispatchTimeout = 160_000;
const compact = (values) => values.filter((item) => typeof item === "string" && item.trim()).join("\n\n").slice(0, 12_000);

function connectCodex(worker) {
  const child = spawn(worker.bin, [
    "-c", 'windows.sandbox="elevated"',
    "-c", "sandbox_workspace_write.exclude_tmpdir_env_var=true",
    "-c", "sandbox_workspace_write.exclude_slash_tmp=true",
    "-c", "sandbox_workspace_write.network_access=false",
    "app-server", "--listen", "stdio://",
  ], { env: worker.env, windowsHide: true, stdio: ["pipe", "pipe", "ignore"] });
  const lines = createInterface({ input: child.stdout, crlfDelay: Infinity });
  let serial = 0;
  let closed = false;
  const pending = new Map();
  const events = new EventEmitter();
  const send = (message) => child.stdin.write(JSON.stringify({ jsonrpc: "2.0", ...message }) + "\n");

  function closePending() {
    if (closed) return;
    closed = true;
    for (const entry of pending.values()) entry.reject(new Error("The Codex profile session closed."));
    events.emit("stop");
  }
  child.on("error", closePending);
  child.stdin.on("error", closePending);
  child.on("close", closePending);
  lines.on("line", (line) => {
    let message;
    try { message = JSON.parse(line); } catch { return; }
    if (!message || typeof message !== "object") return;
    if (message.method && message.id !== undefined) {
      send({ id: message.id, error: { code: -32601, message: "Interactive requests are unavailable in this worker." } });
    } else if (message.method) events.emit("notification", message.method, message.params);
    else if (pending.has(message.id)) {
      const entry = pending.get(message.id);
      if (message.error) entry.reject(new Error("Codex rejected " + entry.method + "."));
      else entry.resolve(message.result);
    }
  });

  function request(method, params = {}, timeout = 8_000) {
    return new Promise((resolve, reject) => {
      if (closed) return reject(new Error("Codex is unavailable for this profile."));
      const id = ++serial;
      const finish = (callback) => (value) => {
        clearTimeout(timer);
        pending.delete(id);
        callback(value);
      };
      const timer = setTimeout(() => finish(reject)(new Error("Codex timed out during " + method + ".")), timeout);
      pending.set(id, { resolve: finish(resolve), reject: finish(reject), method });
      send({ id, method, params });
    });
  }

  return {
    request, events,
    async initialize() {
      await request("initialize", { clientInfo });
      send({ method: "initialized", params: {} });
    },
    async close() {
      closePending();
      child.stdin.end();
      if (child.pid && child.exitCode === null && child.signalCode === null) {
        const exited = once(child, "close").catch(() => {});
        const fallback = setTimeout(() => {
          if (child.exitCode === null && child.signalCode === null) child.kill();
        }, 1_000);
        await exited;
        clearTimeout(fallback);
      }
      lines.close();
    },
  };
}

export async function getQuota(worker) {
  const rpc = connectCodex(worker);
  let signedIn = null;
  try {
    await rpc.initialize();
    const account = await rpc.request("account/read", { refreshToken: false });
    signedIn = Boolean(account?.account);
    if (!signedIn) return { signedIn, windows: [] };
    const payload = await rpc.request("account/rateLimits/read");
    return { signedIn, windows: quotaWindows(payload), source: "codex", checkedAt: Date.now(),
      limitReached: Boolean((payload.rateLimitsByLimitId?.codex ?? payload.rateLimits)?.rateLimitReachedType) };
  } catch {
    return { signedIn, windows: [] };
  } finally {
    await rpc.close();
  }
}

function watchTurn(rpc, threadId) {
  const messages = new Map();
  let terminal;
  const notify = (method, params) => {
    if (params?.threadId !== threadId) return;
    if (method === "item/completed" && params.item?.type === "agentMessage") {
      if (messages.size < 16) messages.set(params.item.id, params.item.text?.slice(0, 12_000));
    }
    if (method === "turn/completed") terminal = params.turn;
  };
  rpc.events.on("notification", notify);
  function wait(turnId, timeout, signal) {
    return new Promise((resolve, reject) => {
      const finish = (callback, value) => {
        clearTimeout(timer);
        rpc.events.off("notification", changed);
        rpc.events.off("stop", stopped);
        signal?.removeEventListener("abort", stopped);
        callback(value);
      };
      const changed = () => { if (terminal?.id === turnId) finish(resolve, terminal); };
      const stopped = () => finish(reject, new Error("The Codex turn stopped responding."));
      const timer = setTimeout(stopped, timeout);
      rpc.events.on("notification", changed);
      rpc.events.once("stop", stopped);
      signal?.addEventListener("abort", stopped, { once: true });
      if (signal?.aborted) stopped();
      else changed();
    });
  }
  return { wait, output: () => compact([...messages.values()]), close: () => rpc.events.off("notification", notify) };
}

export async function runCodex(worker, cwd, mode, prompt, signal) {
  const rpc = connectCodex(worker);
  let watcher;
  let startedTurn = false;
  try {
    await rpc.initialize();
    if (signal?.aborted) return { status: "interrupted", output: "" };
    const response = await rpc.request("thread/start", {
      cwd, sandbox: mode === "workspace-write" ? mode : "read-only",
      approvalPolicy: "never", serviceName: clientInfo.name,
    });
    const threadId = response?.thread?.id;
    if (!threadId) return { status: "unavailable", output: "The Codex profile could not start a chat." };
    if (signal?.aborted) return { status: "interrupted", output: "", session: threadId };
    watcher = watchTurn(rpc, threadId);
    startedTurn = true;
    const turn = await rpc.request("turn/start", { threadId, input: [{ type: "text", text: prompt }] });
    const turnId = turn?.turn?.id;
    if (!turnId) return { status: "unconfirmed", output: "Check the project before retrying.", session: threadId };
    let terminal;
    try { terminal = await watcher.wait(turnId, dispatchTimeout, signal); }
    catch {
      try {
        await rpc.request("turn/interrupt", { threadId, turnId }, 4_000);
        terminal = await watcher.wait(turnId, 5_000);
      } catch {
        return { status: "unconfirmed", output: "Codex did not confirm it stopped. Check the project before retrying.", session: threadId };
      }
    }
    return {
      status: ["completed", "failed", "interrupted"].includes(terminal.status) ? terminal.status : "unconfirmed",
      output: watcher.output() || (terminal.status === "failed" ? "The Codex turn failed. Inspect its chat for the provider error." : ""),
      session: threadId,
    };
  } catch {
    return startedTurn
      ? { status: "unconfirmed", output: "The worker might have started. Check the project before retrying." }
      : { status: "unavailable", output: "The Codex profile could not start." };
  } finally {
    watcher?.close();
    await rpc.close();
  }
}

export async function runAdviser(worker, cwd, prompt, signal) {
  const client = new Client(clientInfo);
  const transport = new StdioClientTransport({
    command: worker.command, args: [worker.script], env: worker.env, stderr: "ignore",
  });
  try {
    await client.connect(transport, { timeout: 8_000, signal });
    const permission = worker.provider === "claude" ? { permission_mode: "plan" } : { sandbox: "read-only" };
    const result = await client.callTool({ name: worker.provider, arguments: {
      cwd, prompt, ...permission,
    } }, undefined, { signal, timeout: dispatchTimeout });
    const text = (result.content ?? []).filter((item) => item.type === "text").map((item) => item.text);
    const session = text.join("\n").match(/^session_id: ([a-z0-9_-]{1,128})\r?$/im)?.[1];
    return { status: result.isError ? "failed" : "completed", output: compact(text), ...(session ? { session } : {}) };
  } catch {
    return { status: "unconfirmed", output: "The adviser did not return a confirmed result." };
  } finally {
    await client.close().catch(() => {});
  }
}

export async function withAdvisoryFolder(action) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "leonardo-advisory-"));
  try { return await action(dir); }
  finally {
    // The provider may leave files. Only empty, auto-created folders are removed here.
    await fs.rmdir(dir).catch(() => {});
  }
}

export async function withCodexSlot(worker, action) {
  if (process.platform !== "win32") return action();
  const key = createHash("sha256").update(worker.env.CODEX_HUB_DATA.toLowerCase()).digest("hex").slice(0, 20);
  const socket = "\\\\.\\pipe\\leonardo-codex-hub-" + key;
  const gate = net.createServer((connection) => connection.destroy());
  try {
    gate.listen(socket);
    await once(gate, "listening");
  } catch (error) {
    if (["EADDRINUSE", "EACCES", "EPERM"].includes(error.code)) {
      return { status: "busy", output: "A Codex Hub worker is already running or the local dispatch lock is unavailable." };
    }
    throw error;
  }
  try { return await action(); }
  finally { await new Promise((resolve) => gate.close(resolve)); }
}
