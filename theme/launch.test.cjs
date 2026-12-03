'use strict';

const assert = require('node:assert/strict');
const { EventEmitter, once } = require('node:events');
const { PassThrough } = require('node:stream');
const test = require('node:test');
const { PrivatePipe, ownedOrigins, hubOrigin, attachHub, validateCss } = require('./launch.cjs');

const app = 'C:\\Test\\Antigravity.exe';
const server = 'C:\\Test\\resources\\bin\\language_server.exe';
const origin = 'https://127.0.0.1:44221';
const target = { targetId: 'window', type: 'page', url: origin + '/' };

test('only an app-owned language server on the loopback interface proves a Hub origin', () => {
  const processes = [
    { ProcessId: 21, ParentProcessId: 3, ExecutablePath: app.toUpperCase() },
    { ProcessId: 22, ParentProcessId: 21, ExecutablePath: server },
    { ProcessId: 23, ParentProcessId: 21, ExecutablePath: 'D:\\Other\\language_server.exe' },
    { ProcessId: 24, ParentProcessId: 5, ExecutablePath: server },
  ];
  const sockets = [
    '  TCP  127.0.0.1:44221  0.0.0.0:0  LISTENING  22',
    '  TCP  127.0.0.1:44222  0.0.0.0:0  LISTENING  23',
    '  TCP  127.0.0.1:44223  0.0.0.0:0  LISTENING  24',
    '  TCP  0.0.0.0:44224    0.0.0.0:0  LISTENING  22',
    '  TCP  127.0.0.1:44221  127.0.0.1:52124 ESTABLISHED 22',
  ].join('\r\n');
  const known = ownedOrigins(processes, sockets, app, 21);
  assert.deepEqual(known, new Set([origin]));
  assert.equal(hubOrigin(origin + '/#home', known), origin);
  assert.equal(hubOrigin(origin + '/oauth', known), null);
  assert.equal(hubOrigin('https://somebody@127.0.0.1:44221/', known), null);
  assert.equal(hubOrigin('https://127.0.0.1:44222/', known), null);
  assert.equal(ownedOrigins(processes, sockets, app, 3).size, 0);
});

test('a target navigated off its verified origin is detached before any stylesheet is created', async () => {
  const calls = [];
  const pipe = { request: async (method) => {
    calls.push(method);
    if (method === 'Target.attachToTarget') return { sessionId: 'session' };
    if (method === 'Page.getFrameTree') return { frameTree: { frame: { id: 'frame', url: origin + '/auth' } } };
    return {};
  } };
  assert.equal(await attachHub(pipe, target, new Set([origin])), null);
  assert.deepEqual(calls, [
    'Target.attachToTarget', 'Page.enable', 'Page.getFrameTree', 'Target.detachFromTarget',
  ]);
});

test('an owned top-level Hub with the expected shell gets a CSS-only session', async () => {
  const calls = [];
  const pipe = { request: async (method, params, sessionId) => {
    calls.push([method, params, sessionId]);
    if (method === 'Target.attachToTarget') return { sessionId: 'session' };
    if (method === 'Page.getFrameTree') return { frameTree: { frame: { id: 'frame', url: target.url } } };
    if (method === 'DOM.getDocument') return { root: { nodeId: 1 } };
    if (method === 'DOM.querySelector') return { nodeId: 2 };
    if (method === 'CSS.createStyleSheet') return { styleSheetId: 'stylesheet' };
    return {};
  } };
  assert.equal(await attachHub(pipe, { ...target, type: 'iframe' }, new Set([origin])), null);
  assert.equal(calls.length, 0);
  const session = await attachHub(pipe, target, new Set([origin]));
  await session.request('CSS.setStyleSheetText', { styleSheetId: session.styleSheetId, text: ':root { color: red; }' });
  assert.deepEqual(calls.at(-2), ['CSS.createStyleSheet', { frameId: 'frame' }, 'session']);
  assert.deepEqual(calls.at(-1), [
    'CSS.setStyleSheetText', { styleSheetId: 'stylesheet', text: ':root { color: red; }' }, 'session',
  ]);
  assert.equal(calls.some(([method]) => method.startsWith('Runtime.') || method === 'Target.detachFromTarget'), false);
});

test('style validation permits embedded raster assets and rejects stylesheet network requests', () => {
  assert.doesNotThrow(() => validateCss('.agy-shell { color: red; background: URL("data:image/webp;base64,AA=="); }'));
  assert.doesNotThrow(() => validateCss('/* url("https://example.invalid/") */ .agy-shell { color: red; }'));
  assert.throws(() => validateCss('@import "https://example.invalid/theme.css";'), /@import/);
  assert.throws(() => validateCss('a { background: url("https://example.invalid/"); }'), /base64/);
  assert.throws(() => validateCss('a { content: "/*"; background: url("https://example.invalid/"); content: "*/"; }'), /base64/);
  assert.throws(() => validateCss('a { background: image-set("https://example.invalid/" 1x); }'), /ngoài/);
  assert.throws(() => validateCss(String.raw`a { background: u\72l("https://example.invalid/"); }`), /thoát/);
});

test('pipe requests match fragmented null-terminated responses and clean up on close', async () => {
  const child = new EventEmitter();
  child.stdio = [null, null, null, new PassThrough(), new PassThrough()];
  const pipe = new PrivatePipe(child);
  const written = once(child.stdio[3], 'data');
  const pending = pipe.request('Browser.getVersion');
  const [packet] = await written;
  assert.equal(packet.toString(), '{"id":1,"method":"Browser.getVersion","params":{}}\0');
  child.stdio[4].write('{"id":1,"result":{"ok":');
  child.stdio[4].write('true}}\0');
  assert.deepEqual(await pending, { ok: true });
  const missed = pipe.request('Target.getTargets');
  pipe.close();
  await assert.rejects(missed, /đã đóng/);
});
