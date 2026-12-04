import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const source = fileURLToPath(new URL(".", import.meta.url));
const repo = path.resolve(source, "../..");
const target = process.argv[2];
if (!target) throw new Error("Pass --repo or a marketplace output directory.");

const root = path.resolve(target);
const plugin = target === "--repo" ? path.join(source, "plugin") : path.join(root, "plugins", "leonardo-command-hub");
if (target !== "--repo") {
  const market = path.join(root, ".agents", "plugins");
  await fs.mkdir(market, { recursive: true });
  for (const entry of [".codex-plugin", ".mcp.json", "skills"]) {
    await fs.cp(path.join(source, "plugin", entry), path.join(plugin, entry), { recursive: true, force: true });
  }
  const catalog = JSON.parse(await fs.readFile(path.join(repo, ".agents", "plugins", "marketplace.json"), "utf8"));
  catalog.plugins[0].source.path = "./plugins/leonardo-command-hub";
  await fs.writeFile(path.join(market, "marketplace.json"), JSON.stringify(catalog, null, 2) + "\n");
  for (const name of ["README.md", "Register-Project.ps1"]) {
    await fs.copyFile(path.join(source, name), path.join(root, name));
  }
}

const [serverBuild, dashboardBuild, dashboardTemplate] = await Promise.all([build({
  absWorkingDir: path.resolve(source, ".."),
  entryPoints: [path.join(source, "server.mjs")],
  outfile: path.join(plugin, "server.cjs"),
  format: "cjs", platform: "node", target: "node22", bundle: true, minify: true,
  legalComments: "eof", metafile: true,
}), build({
  absWorkingDir: path.resolve(source, ".."),
  entryPoints: [path.join(source, "dashboard.mjs")],
  bundle: true, platform: "browser", target: "es2022", format: "esm", minify: true,
  write: false, legalComments: "eof", metafile: true,
}), fs.readFile(path.join(source, "dashboard.html"), "utf8")]);

const dashboardScript = dashboardBuild.outputFiles[0].text.replaceAll(/<\/script/gi, "<\\/script");
await fs.writeFile(path.join(plugin, "dashboard.html"), dashboardTemplate.replace("/* DASHBOARD_SCRIPT */", () => dashboardScript));

const dependencyRoots = new Set();
const inputs = { ...serverBuild.metafile.inputs, ...dashboardBuild.metafile.inputs };
for (const input of Object.keys(inputs)) {
  const parts = input.split("/");
  const index = parts.lastIndexOf("node_modules");
  if (index < 0) continue;
  const end = index + (parts[index + 1].startsWith("@") ? 3 : 2);
  dependencyRoots.add(path.join(source, "..", ...parts.slice(0, end)));
}
const notices = [];
for (const directory of dependencyRoots) {
  const details = JSON.parse(await fs.readFile(path.join(directory, "package.json"), "utf8"));
  const entries = await fs.readdir(directory, { withFileTypes: true });
  const files = entries.filter((entry) => entry.isFile() && /^(licenses?|licence|copying|notice)(?:\..+)?$/i.test(entry.name))
    .map((entry) => entry.name).sort();
  if (files.length === 0) throw new Error("Missing bundled dependency license: " + details.name);
  const contents = await Promise.all(files.map((file) => fs.readFile(path.join(directory, file), "utf8")));
  notices.push(details.name + "@" + details.version + "\n\n" + contents.map((text) => text.trim()).join("\n\n"));
}
await fs.writeFile(path.join(plugin, "THIRD-PARTY-NOTICES.txt"), notices.sort().join("\n\n" + "-".repeat(72) + "\n\n") + "\n");
console.log("Built Leonardo Command Center for Codex.");
