import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);
const activeSignIns = new Map();

async function readJson(file) {
  return JSON.parse((await fs.readFile(file, "utf8")).replace(/^\uFEFF/, ""));
}

export async function checkAdviserSignIn(worker) {
  if (worker.provider === "claude") {
    try {
      const result = await run(worker.bin, ["auth", "status", "--json"], {
        env: worker.env, cwd: worker.directory, windowsHide: true, timeout: 7_000, maxBuffer: 16_384,
      }).catch((error) => {
        if (error.code !== 1) throw error;
        return error;
      });
      const info = JSON.parse(result.stdout);
      return typeof info.loggedIn === "boolean" ? info.loggedIn : null;
    } catch { return null; }
  }

  try {
    if (worker.provider === "copilot") {
      const info = await readJson(path.join(worker.directory, "config.json"));
      const active = info.lastLoggedInUser ?? info.last_logged_in_user;
      const users = info.loggedInUsers ?? info.logged_in_users;
      return Boolean(active?.login || (Array.isArray(users) && users.some((user) => user?.login)));
    }
    if (worker.provider === "gemini") {
      const auth = await fs.stat(path.join(worker.directory, ".gemini", "oauth_creds.json"));
      return auth.isFile() && auth.size > 0;
    }
  } catch (error) { return error.code === "ENOENT" ? false : null; }
  return null;
}

const quote = (value) => "'" + value.replaceAll("'", "''") + "'";
const encode = (script) => Buffer.from(script, "utf16le").toString("base64");

export async function launchSignIn(worker) {
  if (process.platform !== "win32") throw new Error("The provider sign-in window requires Windows.");
  if ((activeSignIns.get(worker.id) ?? 0) > Date.now()) return false;
  activeSignIns.set(worker.id, Date.now() + 10_000);

  const commands = {
    codex: [worker.bin, "login"],
    claude: [worker.bin, "auth", "login"],
    copilot: [worker.bin, "login", "--web-flow"],
    gemini: [worker.env.NODE_BIN, worker.bin],
  };
  const powershell = path.join(process.env.SystemRoot || "C:\\Windows", "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
  const script = "& " + commands[worker.provider].map(quote).join(" ");
  const args = ["-NoProfile", "-NoExit", "-EncodedCommand", encode(script)].map(quote).join(", ");
  const launcher = "$ErrorActionPreference = 'Stop'; Start-Process -FilePath " + quote(powershell)
    + " -WorkingDirectory " + quote(worker.directory) + " -ArgumentList @(" + args + ") -WindowStyle Normal";
  try {
    await run(powershell, ["-NoProfile", "-NonInteractive", "-EncodedCommand", encode(launcher)], {
      env: worker.env, cwd: worker.directory, windowsHide: true, timeout: 7_000,
    });
    return true;
  } catch {
    activeSignIns.delete(worker.id);
    throw new Error("Could not open the provider sign-in window. Try again or sign in from the provider’s CLI.");
  }
}
