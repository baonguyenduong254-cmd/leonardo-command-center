import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const slug = 'antigravity-command-center';
const source = path.join(path.dirname(fileURLToPath(import.meta.url)), 'dist');
const marker = '.command-center-owned.json';
const runtimeFiles = ['hub', 'codex', 'claude', 'copilot', 'gemini']
  .map((provider) => `${provider}-server.cjs`);
const required = ['plugin.json', 'mcp_config.json', 'dashboard.html', ...runtimeFiles, marker];
const optional = ['logo.png'];

async function existing(file) {
  try {
    return await fs.lstat(file);
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

async function checkInstall(directory) {
  const info = await existing(directory);
  if (!info) return false;
  if (!info.isDirectory() || info.isSymbolicLink()) {
    throw new Error('Đường dẫn plugin hiện có không phải thư mục do công cụ quản lý.');
  }
  const entries = await fs.readdir(directory, { withFileTypes: true });
  const owned = new Set([...required, ...optional]);
  if (!entries.some((entry) => entry.name === marker && entry.isFile()) ||
      entries.some((entry) => !owned.has(entry.name) || !entry.isFile())) {
    throw new Error('Thư mục plugin có tệp ngoài phạm vi quản lý.');
  }
  const manifest = JSON.parse(await fs.readFile(path.join(directory, marker), 'utf8'));
  if (manifest.owner !== slug) throw new Error('Thư mục này thuộc một plugin khác.');
  return true;
}

function writeJson(directory, file, value) {
  return fs.writeFile(path.join(directory, file), `${JSON.stringify(value, null, 2)}\n`, { flag: 'wx' });
}

async function readAsset(file, extensions, maxBytes) {
  if (!file) return null;
  if (!extensions.includes(path.extname(file).toLowerCase())) throw new Error(`Hãy chọn tệp ${extensions.join(' hoặc ')}.`);
  const info = await fs.stat(file);
  if (!info.isFile() || info.size > maxBytes) throw new Error(`Tệp phải có dung lượng tối đa ${maxBytes / 1048576} MB.`);
  return fs.readFile(file);
}

async function stageRelease(directory, flags) {
  const manifest = {
    name: slug,
    displayName: 'Leonardo Command Center for Antigravity',
    version: '2.1.0',
    description: 'Manage local AI profiles, view status and usage, and compose tasks in Antigravity.',
    suggestedPrompts: ['Open Leonardo Command Center for Antigravity'],
  };
  const logo = await readAsset(flags['plugin-icon'], ['.png'], 4 * 1048576);
  if (logo) {
    const pngHeader = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
    if (!logo.subarray(0, 8).equals(pngHeader)) throw new Error('Tệp biểu tượng phải là ảnh PNG hợp lệ.');
    await fs.writeFile(path.join(directory, 'logo.png'), logo, { flag: 'wx' });
    manifest.logo = './logo.png';
  }

  if (flags.node && (!path.isAbsolute(flags.node) || !(await fs.stat(flags.node)).isFile())) {
    throw new Error('--node cần đường dẫn tuyệt đối tới tệp thực thi Node.js.');
  }
  const css = await readAsset(flags['dashboard-css'], ['.css'], 2 * 1048576);
  let html = await fs.readFile(path.join(source, 'dashboard.html'), 'utf8');
  if (css) {
    const customStyle = css.toString('utf8');
    if (customStyle.includes('<')) throw new Error('Hãy bỏ ký tự “<” khỏi CSS dùng trong bảng điều khiển.');
    html = html.replace('<!-- CUSTOM_CSS -->', () => `<style id="custom-css">${customStyle}</style>`);
  }

  await Promise.all([
    ...runtimeFiles.map((file) => fs.copyFile(path.join(source, file), path.join(directory, file))),
    fs.writeFile(path.join(directory, 'dashboard.html'), html, { flag: 'wx' }),
    writeJson(directory, marker, { owner: slug }),
    writeJson(directory, 'plugin.json', manifest),
    writeJson(directory, 'mcp_config.json', {
      mcpServers: {
        hub: {
          command: flags.node || 'node',
          args: ['${PLUGIN_ROOT}/hub-server.cjs'],
          cwd: '${PLUGIN_ROOT}',
          env: { ANTIGRAVITY_COMMAND_CENTER_DATA: '${PLUGIN_DATA}' },
        },
      },
    }),
  ]);
}

async function cli() {
  const { values: flags, positionals } = parseArgs({
    options: {
      'plugin-dir': { type: 'string' },
      'dashboard-css': { type: 'string' },
      'plugin-icon': { type: 'string' },
      node: { type: 'string' },
    },
    allowPositionals: true,
  });
  const [command] = positionals;
  if (positionals.length !== 1 || !['install', 'uninstall', 'status'].includes(command)) {
    throw new Error('Dùng node install.mjs install | uninstall | status.');
  }
  const target = flags['plugin-dir'] || path.join(os.homedir(), '.gemini', 'config', 'plugins', slug);
  if (!path.isAbsolute(target) || path.basename(path.normalize(target)) !== slug) {
    throw new Error(`--plugin-dir cần đường dẫn tuyệt đối kết thúc bằng ${slug}.`);
  }
  const requestedParent = path.dirname(path.normalize(target));
  if (command === 'install') await fs.mkdir(requestedParent, { recursive: true });
  if (!await existing(requestedParent)) {
    console.log('Chưa cài Command Center.');
    return;
  }
  const parent = await fs.realpath(requestedParent);
  const directory = path.join(parent, slug);
  const current = await checkInstall(directory);
  if (command === 'status' || (command === 'uninstall' && !current)) {
    console.log(current ? 'Đã cài Command Center.' : 'Chưa cài Command Center.');
    return;
  }

  const temporary = await fs.mkdtemp(path.join(parent, `.${slug}-`));
  const previous = path.join(temporary, 'previous');
  try {
    if (command === 'uninstall') {
      await fs.rename(directory, previous);
      console.log('Đã gỡ plugin Command Center. Dữ liệu hồ sơ vẫn nằm trong thư mục dữ liệu riêng.');
      return;
    }

    const staged = path.join(temporary, 'staged');
    await fs.mkdir(staged);
    await stageRelease(staged, flags);
    if (await checkInstall(directory)) await fs.rename(directory, previous);
    try {
      await fs.rename(staged, directory);
    } catch (error) {
      if (await existing(previous)) {
        try {
          await fs.rename(previous, directory);
        } catch {
          throw new Error(`Không thể tự khôi phục plugin. Bản trước nằm tại ${previous}.`, { cause: error });
        }
      }
      throw error;
    }
    if (await existing(previous)) await fs.rename(previous, path.join(temporary, 'superseded'));
    console.log('Đã cài Command Center. Khởi động lại Antigravity để tải plugin.');
  } finally {
    if (command === 'uninstall' || !await existing(previous)) {
      await fs.rm(temporary, { recursive: true, force: true });
    }
  }
}

try {
  await cli();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
