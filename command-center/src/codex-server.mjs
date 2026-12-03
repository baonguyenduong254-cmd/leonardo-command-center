import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

const server = new McpServer({ name: "command-center-codex", version: "2.1.0" });

function errorResult(text) {
  return { isError: true, content: [{ type: "text", text }] };
}

function runCodex({ cwd, prompt, model, reasoning_effort }, signal) {
  if (!path.isAbsolute(cwd) || !fs.statSync(cwd, { throwIfNoEntry: false })?.isDirectory()) {
    return Promise.resolve(errorResult("Choose an existing workspace folder."));
  }
  const env = { ...process.env };
  delete env.OPENAI_API_KEY;
  delete env.CODEX_API_KEY;
  delete env.ELECTRON_RUN_AS_NODE;
  const args = ["exec", "--json", "--sandbox", "read-only", "--skip-git-repo-check"];
  if (model) args.push("--model", model);
  if (reasoning_effort) args.push("-c", `model_reasoning_effort=${JSON.stringify(reasoning_effort)}`);
  args.push("-");

  return new Promise((resolve) => {
    const child = spawn(process.env.CODEX_BIN, args, {
      cwd, env, signal, windowsHide: true, stdio: ["pipe", "pipe", "ignore"],
    });
    child.stdout.setEncoding("utf8");
    let output = "";
    const timer = setTimeout(() => {
      child.kill();
      resolve(errorResult("Codex did not finish within five minutes."));
    }, 300_000);
    child.stdin.on("error", () => {});
    child.stdin.end(prompt);
    child.stdout.on("data", (chunk) => {
      output += chunk;
      if (output.length <= 4_194_304) return;
      child.kill();
      resolve(errorResult("Codex returned too much output."));
    });
    child.once("error", () => {
      clearTimeout(timer);
      resolve(errorResult("Could not start or complete the Codex CLI request."));
    });
    child.once("close", (code) => {
      clearTimeout(timer);
      if (code !== 0) {
        resolve(errorResult("Codex CLI failed. Check the profile sign-in and selected model."));
        return;
      }
      const messages = [];
      let sessionId;
      for (const line of output.split(/\r?\n/)) {
        try {
          const event = JSON.parse(line);
          if (event.type === "thread.started") sessionId = event.thread_id;
          if (event.type === "item.completed" && event.item?.type === "agent_message") messages.push(event.item.text);
        } catch {
          // Ignore non-protocol messages.
        }
      }
      resolve({
        content: [{ type: "text", text: messages.join("\n\n") || "Codex completed the task." }],
        ...(sessionId ? { structuredContent: { sessionId } } : {}),
      });
    });
  });
}

server.registerTool("codex", {
  description: "Run a Codex CLI request using the selected local profile.",
  inputSchema: {
    prompt: z.string().min(1).max(32000),
    cwd: z.string(),
    model: z.string().regex(/^[A-Za-z0-9_][A-Za-z0-9._:/-]{0,79}$/).optional(),
    reasoning_effort: z.enum(["minimal", "low", "medium", "high", "xhigh"]).optional(),
  },
}, (args, extra) => runCodex(args, extra.signal));

server.connect(new StdioServerTransport()).catch(() => {
  console.error("Could not start the Codex profile worker.");
  process.exitCode = 1;
});
