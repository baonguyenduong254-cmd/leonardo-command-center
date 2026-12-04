import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const output = path.join(root, 'dist');

await fs.mkdir(output, { recursive: true });
await build({
  entryPoints: ['hub-server', 'codex-server', 'claude-server', 'copilot-server', 'gemini-server']
    .map((name) => path.join(root, 'src', `${name}.mjs`)),
  platform: 'node',
  target: 'node22',
  bundle: true,
  format: 'cjs',
  outdir: output,
  outExtension: { '.js': '.cjs' },
  legalComments: 'eof',
});

const [{ outputFiles }, css] = await Promise.all([
  build({
    entryPoints: [path.join(root, 'src', 'ui', 'app.js')],
    bundle: true,
    platform: 'browser',
    target: 'es2022',
    format: 'esm',
    write: false,
    legalComments: 'eof',
  }),
  fs.readFile(path.join(root, 'src', 'ui', 'styles.css'), 'utf8'),
]);

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Leonardo Command Center for Antigravity</title>
<style>${css}</style>
<!-- CUSTOM_CSS -->
</head>
<body>
<div id="app"></div>
<script type="module">${outputFiles[0].text.replaceAll(/<\/script/gi, '<\\/script')}</script>
</body>
</html>
`;

await fs.writeFile(path.join(output, 'dashboard.html'), html);
console.log('Đã tạo bản Command Center trong thư mục dist.');
