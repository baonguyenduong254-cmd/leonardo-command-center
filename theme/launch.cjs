'use strict';

const { execFile, spawn } = require('node:child_process');
const { readFile, stat } = require('node:fs/promises');
const path = require('node:path');
const { setTimeout: pause } = require('node:timers/promises');
const { parseArgs, promisify } = require('node:util');

const exec = promisify(execFile);
const appName = 'Antigravity.exe';
const loopback = '127.0.0.1';
const shellSelector = '.agy-shell';
const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const cssLimit = 8 * 1024 * 1024;
const iconLimit = 2 * 1024 * 1024;
const requestTimeout = 6000;

const processQuery = String.raw`
$ProgressPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
$processes = @(Get-CimInstance Win32_Process -Filter "Name='Antigravity.exe' or Name='language_server.exe'" -ErrorAction Stop)
ConvertTo-Json -Compress -InputObject @($processes | Select-Object ProcessId,ParentProcessId,ExecutablePath)
`;

class PrivatePipe {
  constructor(child) {
    this.writer = child.stdio[3];
    this.reader = child.stdio[4];
    this.pending = new Map();
    this.onEvent = () => {};
    this.nextId = 0;
    this.buffer = '';
    this.closed = false;
    this.reader.setEncoding('utf8');
    this.reader.on('data', (chunk) => this.receive(chunk));
    this.reader.on('error', () => this.close());
    this.reader.on('close', () => this.close());
    this.writer.on('error', () => this.close());
    child.on('error', () => this.close());
    child.on('exit', () => this.close());
  }

  request(method, params = {}, sessionId) {
    if (this.closed) return Promise.reject(new Error('Phiên tùy biến đã đóng.'));
    const id = ++this.nextId;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`Hết thời gian chờ Antigravity phản hồi (${method}).`));
      }, requestTimeout);
      this.pending.set(id, { resolve, reject, timer });
      this.writer.write(JSON.stringify({ id, method, params, sessionId }) + '\0');
    });
  }

  receive(chunk) {
    this.buffer += chunk;
    const messages = this.buffer.split('\0');
    this.buffer = messages.pop();
    if (this.buffer.length > 2 * 1024 * 1024) return this.close();
    for (const raw of messages) {
      if (!raw) continue;
      let message;
      try {
        message = JSON.parse(raw);
      } catch {
        return this.close();
      }
      if (!message || typeof message !== 'object') return this.close();
      if (message.id === undefined) {
        this.onEvent(message);
        continue;
      }
      const pending = this.pending.get(message.id);
      if (!pending) continue;
      this.pending.delete(message.id);
      clearTimeout(pending.timer);
      if (message.error) pending.reject(new Error('Antigravity từ chối yêu cầu tùy biến.'));
      else pending.resolve(message.result);
    }
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    this.writer.destroy();
    this.reader.destroy();
    for (const pending of this.pending.values()) {
      clearTimeout(pending.timer);
      pending.reject(new Error('Phiên tùy biến đã đóng.'));
    }
    this.pending.clear();
  }
}

function samePath(left, right) {
  return typeof left === 'string' &&
    path.win32.normalize(left).toLowerCase() === path.win32.normalize(right).toLowerCase();
}

function ownedOrigins(processes, sockets, app, appPid) {
  if (!processes.some((entry) => entry.ProcessId === appPid && samePath(entry.ExecutablePath, app))) {
    return new Set();
  }
  const server = path.win32.join(path.win32.dirname(app), 'resources', 'bin', 'language_server.exe');
  const serverPids = new Set(processes.filter((entry) => (
    entry.ParentProcessId === appPid && samePath(entry.ExecutablePath, server)
  )).map((entry) => entry.ProcessId));
  const origins = new Set();
  for (const row of sockets.split(/\r?\n/)) {
    const entry = row.match(/^\s*TCP\s+127\.0\.0\.1:(\d+)\s+0\.0\.0\.0:0\s+\S+\s+(\d+)\s*$/i);
    if (entry && serverPids.has(Number(entry[2]))) origins.add(`https://${loopback}:${entry[1]}`);
  }
  return origins;
}

function hubOrigin(rawUrl, origins) {
  try {
    const url = new URL(rawUrl);
    if (origins.has(url.origin) && url.pathname === '/' && !url.username && !url.password) {
      return url.origin;
    }
  } catch {
    // A site without a valid URL is not an Antigravity window.
  }
  return null;
}

async function findOrigins(app, pid) {
  const system = path.join(process.env.SystemRoot, 'System32');
  const powershell = path.join(system, 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  const options = { timeout: 10_000, windowsHide: true };
  const [processResult, netResult] = await Promise.all([
    exec(powershell, [
      '-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(processQuery, 'utf16le').toString('base64'),
    ], options),
    exec(path.join(system, 'netstat.exe'), ['-ano', '-p', 'tcp'], options),
  ]).catch(() => { throw new Error('Không xác minh được tiến trình Antigravity trên Windows.'); });
  let processes;
  try {
    processes = JSON.parse(processResult.stdout);
  } catch {
    throw new Error('Không đọc được danh sách tiến trình Antigravity.');
  }
  return ownedOrigins(processes, netResult.stdout, app, pid);
}

function validateCss(css) {
  if (!css.trim()) throw new Error('Tệp CSS đang trống.');
  const uncommented = css.replace(/"[^"\r\n]*"|'[^'\r\n]*'|\/\*[\s\S]*?\*\//g, (token) => (
    token.startsWith('/*') ? '' : token
  ));
  if (/\\|@\s*import\b|(?:\b(?:-webkit-)?image-set|\bimage|\bsrc)\s*\(/i.test(uncommented)) {
    throw new Error('CSS chỉ hỗ trợ màu, bố cục và ảnh raster nhúng. Hãy bỏ @import, ký tự thoát và hàm ảnh ngoài.');
  }
  const withoutEmbeddedImages = uncommented.replace(
    /\burl\(\s*(?:"(data:image\/(?:png|jpeg|webp|gif);base64,[a-z0-9+/=]+)"|'(data:image\/(?:png|jpeg|webp|gif);base64,[a-z0-9+/=]+)'|data:image\/(?:png|jpeg|webp|gif);base64,[a-z0-9+/=]+)\s*\)/gi,
    '',
  );
  if (/\burl\s*\(/i.test(withoutEmbeddedImages)) {
    throw new Error('Tệp CSS chỉ hỗ trợ URL dạng ảnh PNG, JPEG, WebP hoặc GIF nhúng base64.');
  }
}

async function loadFile(filename, limit, label) {
  const size = await stat(filename).then((info) => info.isFile() ? info.size : 0).catch(() => 0);
  if (size < 1 || size > limit) {
    throw new Error(`${label} phải là tệp có dung lượng từ 1 byte đến ${limit / 1024 / 1024} MB.`);
  }
  const data = await readFile(filename).catch(() => { throw new Error(`Không đọc được ${label}.`); });
  if (data.length > limit) throw new Error(`${label} vượt quá giới hạn dung lượng.`);
  return data;
}

async function loadStyle({ cssFile, iconFile }) {
  let css = '';
  if (cssFile) {
    const contents = await loadFile(cssFile, cssLimit, 'Tệp CSS');
    try {
      css = new TextDecoder('utf-8', { fatal: true }).decode(contents);
    } catch {
      throw new Error('Hãy lưu tệp CSS dưới dạng UTF-8.');
    }
    validateCss(css);
  }
  if (!iconFile) return css;

  const icon = await loadFile(iconFile, iconLimit, 'Ảnh PNG');
  if (icon.length < 33 || !icon.subarray(0, 8).equals(pngSignature) ||
      icon.readUInt32BE(8) !== 13 || icon.toString('ascii', 12, 16) !== 'IHDR' ||
      !icon.readUInt32BE(16) || !icon.readUInt32BE(20)) {
    throw new Error('Ảnh biểu tượng phải là tệp PNG hợp lệ.');
  }
  const iconStyle = `
[data-testid="title-menu-bar-item"]:first-child::before {
  content: "";
  display: inline-block;
  width: 16px;
  height: 16px;
  margin-inline-end: 5px;
  vertical-align: middle;
  background: url("data:image/png;base64,${icon.toString('base64')}") center / contain no-repeat;
}
`;
  return iconStyle + '\n' + css;
}

async function styleStamp({ cssFile, iconFile }) {
  const entries = await Promise.all([cssFile, iconFile].filter(Boolean).map(async (file) => {
    const info = await stat(file, { bigint: true }).catch(() => null);
    return info ? `${info.size}:${info.mtimeNs}:${info.ctimeNs}` : 'missing';
  }));
  return entries.join('|');
}

async function attachHub(pipe, target, origins) {
  const origin = hubOrigin(target.url, origins);
  if (target.type !== 'page' || !origin) return null;
  const { sessionId } = await pipe.request('Target.attachToTarget', { targetId: target.targetId, flatten: true });
  const request = (method, params) => pipe.request(method, params, sessionId);
  let attached = false;
  try {
    await request('Page.enable');
    const { frameTree } = await request('Page.getFrameTree');
    const frame = frameTree.frame;
    if (hubOrigin(frame.url, origins) !== origin) return null;
    await request('DOM.enable');
    const { root } = await request('DOM.getDocument', { depth: 0 });
    const { nodeId } = await request('DOM.querySelector', { nodeId: root.nodeId, selector: shellSelector });
    if (!nodeId) return null;
    await request('CSS.enable');
    const verified = await request('Page.getFrameTree');
    if (verified.frameTree.frame.id !== frame.id || hubOrigin(verified.frameTree.frame.url, origins) !== origin) {
      return null;
    }
    const { styleSheetId } = await request('CSS.createStyleSheet', { frameId: frame.id });
    attached = true;
    return { sessionId, origin, request, styleSheetId };
  } finally {
    if (!attached) await pipe.request('Target.detachFromTarget', { sessionId }).catch(() => {});
  }
}

async function startApp(options, css, stamp) {
  const child = spawn(options.app, ['--remote-debugging-pipe'], {
    cwd: path.dirname(options.app),
    stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'],
  });
  const pipe = new PrivatePipe(child);
  const sessions = new Map();
  const deadline = Date.now() + 55_000;
  let styleRevision = 0;
  let appliedRevision = -1;
  let origins = new Set();
  let nextOriginCheck = 0;

  pipe.onEvent = ({ method, params, sessionId }) => {
    const detached = method === 'Target.detachedFromTarget';
    const navigated = method === 'Page.frameNavigated' && !params?.frame?.parentId;
    if (!detached && !navigated && method !== 'DOM.documentUpdated') return;
    const expired = detached ? params?.sessionId : sessionId;
    for (const [targetId, session] of sessions) {
      if (session.sessionId !== expired) continue;
      sessions.delete(targetId);
      if (!detached) void pipe.request('Target.detachFromTarget', { sessionId: expired }).catch(() => {});
    }
  };

  try {
    await pipe.request('Browser.getVersion').catch(() => {
      throw new Error('Không mở được kênh tùy biến. Hãy thoát hoàn toàn Antigravity rồi chạy lại.');
    });
    while (!pipe.closed) {
      if (appliedRevision < 0 && Date.now() >= deadline) {
        throw new Error('Không tìm thấy cửa sổ Command Center tương thích. Hãy đăng nhập và mở Command Center.');
      }
      if (Date.now() >= nextOriginCheck) {
        origins = await findOrigins(options.app, child.pid);
        nextOriginCheck = Date.now() + (appliedRevision >= 0 ? 8000 : 1700);
      }
      const diskStamp = await styleStamp(options);
      if (diskStamp !== stamp) {
        stamp = diskStamp;
        try {
          const updated = await loadStyle(options);
          if (updated !== css) {
            css = updated;
            styleRevision++;
          }
        } catch (error) {
          console.error(`Giữ giao diện hiện tại. ${error.message}`);
        }
      }
      const { targetInfos } = await pipe.request('Target.getTargets');
      const candidates = new Map(targetInfos.filter((target) => (
        target.type === 'page' && hubOrigin(target.url, origins)
      )).map((target) => [target.targetId, target]));
      for (const [targetId, session] of sessions) {
        if (candidates.has(targetId) && hubOrigin(candidates.get(targetId).url, origins) === session.origin) continue;
        sessions.delete(targetId);
        await pipe.request('Target.detachFromTarget', { sessionId: session.sessionId }).catch(() => {});
      }
      for (const [targetId, target] of candidates) {
        let session = sessions.get(targetId);
        if (session?.revision === styleRevision) continue;
        try {
          session ||= await attachHub(pipe, target, origins);
          if (!session) continue;
          await session.request('CSS.setStyleSheetText', { styleSheetId: session.styleSheetId, text: css });
          session.revision = styleRevision;
          sessions.set(targetId, session);
          if (appliedRevision !== styleRevision) {
            console.log(appliedRevision < 0 ? 'Đã áp dụng tùy biến cho Command Center.' : 'Đã cập nhật giao diện.');
            appliedRevision = styleRevision;
          }
        } catch {
          sessions.delete(targetId);
          if (session) await pipe.request('Target.detachFromTarget', { sessionId: session.sessionId }).catch(() => {});
        }
      }
      if (!pipe.closed) await pause(700);
    }
    if (appliedRevision < 0) throw new Error('Antigravity đóng trước khi áp dụng được tùy biến.');
  } catch (error) {
    if (!pipe.closed || appliedRevision < 0) throw error;
  } finally {
    pipe.close();
    child.unref();
  }
}

async function main(args) {
  const { values } = parseArgs({ args, options: {
    app: { type: 'string' },
    css: { type: 'string' },
    icon: { type: 'string' },
    check: { type: 'boolean' },
    help: { type: 'boolean' },
  } });
  if (values.help) {
    console.log('node theme/launch.cjs [--app <Antigravity.exe>] [--css <theme.css>] [--icon <icon.png>] [--check]');
    return;
  }
  if (process.platform !== 'win32') throw new Error('Công cụ này dành cho Windows.');
  if (!values.css && !values.icon) throw new Error('Hãy chọn tệp CSS hoặc ảnh PNG.');
  const defaultApp = path.join(process.env.LOCALAPPDATA || '', 'Programs', 'Antigravity', appName);
  const app = path.resolve(values.app || defaultApp);
  const server = path.join(path.dirname(app), 'resources', 'bin', 'language_server.exe');
  if (path.basename(app).toLowerCase() !== appName.toLowerCase() ||
      !(await stat(app).catch(() => null))?.isFile() || !(await stat(server).catch(() => null))?.isFile()) {
    throw new Error('Hãy chọn Antigravity.exe của Antigravity App đã cài đặt.');
  }
  const options = { app, cssFile: values.css, iconFile: values.icon };
  const stamp = await styleStamp(options);
  const css = await loadStyle(options);
  if (values.check) {
    console.log('Đã kiểm tra tệp ứng dụng và tệp tùy biến.');
    return;
  }
  await startApp(options, css, stamp);
}

if (require.main === module) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}

module.exports = { PrivatePipe, ownedOrigins, hubOrigin, attachHub, loadStyle, validateCss };
