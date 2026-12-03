import { randomUUID } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { z } from "zod";

const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local");
const configuredData = process.env.ANTIGRAVITY_COMMAND_CENTER_DATA;
export const dataDir = configuredData && path.isAbsolute(configuredData)
  ? configuredData
  : path.join(localAppData, "AntigravityCommandCenter", "data");
const profilesFile = path.join(dataDir, "profiles.json");

export const profileFields = {
  provider: z.enum(["codex", "claude", "copilot", "gemini", "colab", "zed"]),
  label: z.string().trim().min(1).max(48).refine((value) => !/[\x00-\x1F\x7F]/.test(value)),
  pool: z.enum(["company", "personal"]),
  executable: z.string().trim().min(1).max(1024),
  mcpServer: z.string().trim().max(100).regex(/^[a-zA-Z0-9._-]*$/).optional(),
};
export const profileId = z.string().uuid();
const profileList = z.array(z.object({ id: profileId, ...profileFields })).max(32);

export function writePrivateJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temporary = `${file}.${randomUUID()}.tmp`;
  try {
    fs.writeFileSync(temporary, `${JSON.stringify(value, null, 2)}\n`, { flag: "wx", mode: 0o600 });
    fs.renameSync(temporary, file);
  } finally {
    fs.rmSync(temporary, { force: true });
  }
}

export function readProfiles() {
  try {
    const profiles = profileList.parse(JSON.parse(fs.readFileSync(profilesFile, "utf8")));
    return profiles.map(({ label, ...profile }) => ({ ...profile, defaultLabel: label }));
  } catch (error) {
    if (error.code === "ENOENT") return [];
    throw new Error("Unable to read local profiles.json.", { cause: error });
  }
}

export function getExecutable(profile) {
  const binary = profile?.executable;
  if (!binary || !path.isAbsolute(binary) || /[\x00-\x1F\x7F"]/.test(binary)) return null;
  const suffix = path.extname(binary).toLowerCase();
  const supported = profile.provider === "gemini"
    ? [".js", ".mjs", ".cjs"]
    : [".exe"];
  if (!supported.includes(suffix)) return null;
  try {
    return fs.statSync(binary).isFile() ? binary : null;
  } catch {
    return null;
  }
}

export function saveProfile(input) {
  const profiles = readProfiles();
  const current = input.id && profiles.find((profile) => profile.id === input.id);
  if (input.id && !current) throw new Error("Profile no longer exists. Refresh the dashboard.");
  if (current && current.provider !== input.provider) throw new Error("Create a separate profile to change provider.");
  if (input.provider === "zed" && profiles.some((profile) => profile.provider === "zed" && profile.id !== input.id)) {
    throw new Error("Use one Zed profile for the locally installed editor.");
  }
  const profile = { ...input, id: input.id || randomUUID(), executable: path.normalize(input.executable) };
  if (!getExecutable(profile)) {
    throw new Error(input.provider === "gemini"
      ? "Choose the existing Gemini CLI JavaScript entry point using its full path."
      : "Choose the existing provider .exe file using its full path.");
  }
  const next = current
    ? profiles.map((item) => item.id === profile.id ? profile : item)
    : [...profiles, profile];
  persistProfiles(next);
}

export function removeProfile(id) {
  persistProfiles(readProfiles().filter((profile) => profile.id !== id));
}

function persistProfiles(profiles) {
  const rows = profiles.map(({ defaultLabel, ...profile }) => ({ ...profile, label: profile.label ?? defaultLabel }));
  writePrivateJson(profilesFile, profileList.parse(rows));
}
