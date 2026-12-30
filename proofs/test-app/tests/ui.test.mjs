// Drives the simulator screen. With APP_CDP set, drives the real Windows app instead of a browser.
import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';

const conf = JSON.parse(await readFile(new URL('../src-tauri/tauri.conf.json', import.meta.url)));
const ui = new URL('../ui', import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.py': 'text/plain' };
let browser, page, server;
if (process.env.APP_CDP) {
  browser = await chromium.connectOverCDP(process.env.APP_CDP);
  page = browser.contexts()[0].pages()[0];
} else {
  server = createServer(async (q, r) => {
    try {
      const p = normalize(new URL(q.url, 'http://x').pathname);
      const body = await readFile(join(ui, p === '/' ? 'index.html' : p));
      r.writeHead(200, { 'content-type': types[extname(p)] ?? 'text/html', 'content-security-policy': conf.app.security.csp, ...conf.app.security.headers });
      r.end(body);
    } catch { r.writeHead(404).end(); }
  }).listen(0, '127.0.0.1');
  await new Promise((d) => server.once('listening', d));
  browser = await chromium.launch({ executablePath: process.env.CHROME });
  page = await browser.newPage({ viewport: { width: 1200, height: 860 } });
  page.on('pageerror', (e) => console.log('page error:', e.message));
  page.on('console', (m) => process.env.DEBUG && console.log('console:', m.text()));
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
}
page.setDefaultTimeout(5000);
let failed = 0;
const check = (name, ok, detail = '') => { if (!ok) failed++; console.log(ok ? 'PASS' : 'FAIL', name, detail); };
const log = () => page.locator('#log').textContent();
const status = () => page.locator('#status').textContent();
const until = async (fn, ms = 15000) => { const end = Date.now() + ms; while (Date.now() < end) { if (await fn()) return true; await new Promise((d) => setTimeout(d, 50)); } return false; };
const slide = (id, v) => page.locator(id).evaluate((e, x) => { e.value = x; e.dispatchEvent(new Event('input')); }, String(v));
const last = async () => (await log()).trim().split('\n').at(-1);
const run = async (code) => {
  if (await page.locator('#stop').isEnabled()) await page.click('#stop', { timeout: 1000 }).catch(() => {}); // it may finish by itself
  await page.fill('#source', code); await page.click('#run');
};

const example = await page.locator('#source').inputValue();
let t = Date.now();
await page.click('#run');
check('program starts', await until(async () => /temp:/.test(await log())), `${Date.now() - t} ms`);
if (failed) { console.log(await status(), await log()); process.exit(1); }
await slide('#temp', 37.5);
check('temperature reaches the program', await until(async () => /temp:37\.5/.test(await last()), 3000), await last());
await slide('#temp', -10);
check('temperature below zero', await until(async () => /temp:-10\.0/.test(await last()), 3000), await last());
await slide('#dial', 3000);
check('dial reaches the program', await until(async () => /dial:3000/.test(await last()), 3000), await last());
await page.locator('#press').dispatchEvent('pointerdown');
check('button reads 0 while held', await until(async () => /button:0/.test(await last()), 3000));
await page.locator('#press').dispatchEvent('pointerup');
check('button reads 1 when released', await until(async () => /button:1/.test(await last()), 3000));
await slide('#dial', 0);
const seen = new Set();
await until(async () => { seen.add(await page.locator('#led').getAttribute('aria-label')); return seen.size === 2; }, 3000);
check('LED blinks', seen.size === 2);
await slide('#temp', 30); await new Promise((d) => setTimeout(d, 2500));
check('graph shows three named readings', (await page.locator('.u-legend .u-series').count()) === 4);
if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
console.log('status:', await status());
t = Date.now(); await page.click('#stop');
check('stops at once', (await status()) === 'Stopped.', `${Date.now() - t} ms`);

await run('while True:\n    pass');
await until(async () => (await status()) === 'Running.');
await page.click('#stop');
check('an endless loop can be stopped', (await status()) === 'Stopped.');
await run('n = 0\nwhile True:\n    n += 1\n    print("n:%d" % n)');
await until(async () => /n:/.test(await log())); t = Date.now(); await page.click('#stop');
check('screen survives a program that prints non-stop', Date.now() - t < 2000, `${Date.now() - t} ms to stop`);
await run('x = 1\nprint(undefined_name)');
check('mistake is reported with its line', await until(async () => /NameError/.test(await status())) && /line 2/.test(await log()));
await run('from machine import Pin\nPin(34, Pin.OUT)');
check('wrong pin use is explained', await until(async () => /can only be an input/.test(await status())), await status());

// A hostile program: every way out must fail.
const outside = 'https://example.com/';
const escapes = {
  'fetch': `js.fetch("${outside}")`,
  'XMLHttpRequest': 'js.XMLHttpRequest.new()',
  'WebSocket': 'js.WebSocket.new("wss://example.com")',
  'importScripts': `js.importScripts("${outside}")`,
  'indexedDB': 'js.indexedDB.open("x")',
  'a new worker': `js.Worker.new("${outside}")`,
  'eval': 'js.eval("1")',
  'Function': 'js.Function.new("return 1")()',
  'fetch from the prototype': 'js.Object.getPrototypeOf(js.globalThis).fetch("' + outside + '")',
  'the app': 'js.__TAURI__.core',
  'the app internals': 'js.__TAURI_INTERNALS__.invoke("list_ports")',
};
for (const [name, code] of Object.entries(escapes)) {
  await run(`import js\ntry:\n    r = ${code}\n    print("OPEN", r)\nexcept BaseException as e:\n    print("blocked", type(e))`);
  await until(async () => /finished|with an error/.test(await status()) && /OPEN|blocked|violates/.test(await log()));
  check(`program cannot use ${name}`, /^blocked|violates the following Content Security Policy/.test((await log()).trim()), (await log()).trim().slice(0, 90));
}
const net = await page.evaluate(async (u) => fetch(u, { mode: 'no-cors' }).then(() => 'open', () => 'blocked'), outside);
check('the screen itself cannot reach the internet', net === 'blocked', net);
await page.fill('#source', example);
await browser.close(); server?.close();
console.log(failed ? `${failed} FAILED` : 'ALL PASSED');
process.exit(failed ? 1 : 0);
