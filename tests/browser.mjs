// Opens the built screens in a browser, with the same security headers as the real app.
import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';

const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.woff2': 'font/woff2' };

export async function openApp(ui = process.env.UI ?? 'dist-test', view = { width: 1360, height: 860 }) {
  const conf = JSON.parse(await readFile(new URL('../src-tauri/tauri.conf.json', import.meta.url), 'utf8'));
  const server = createServer(async (q, r) => {
    try {
      const p = normalize(new URL(q.url, 'http://x').pathname);
      const body = await readFile(join(ui, p === '/' ? 'index.html' : p));
      r.writeHead(200, { 'content-type': types[extname(p)] ?? 'text/html', 'content-security-policy': conf.app.security.csp, ...conf.app.security.headers });
      r.end(body);
    } catch { r.writeHead(404).end(); }
  }).listen(0, '127.0.0.1');
  await new Promise((d) => server.once('listening', d));
  const exe = process.env.CHROME ?? '/opt/pw-browsers/chromium';
  const browser = await chromium.launch(existsSync(exe) ? { executablePath: exe } : { channel: 'chrome' });
  const page = await browser.newPage({ viewport: view });
  page.setDefaultTimeout(6000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const url = `http://127.0.0.1:${server.address().port}/`;
  await page.goto(url);
  return { page, browser, errors, url, close: async () => { await browser.close(); server.close(); } };
}
let failed = 0;
export const check = (name, ok, detail = '') => { if (!ok) failed++; console.log(ok ? 'PASS' : 'FAIL', name, ok ? '' : detail); };
export const done = () => { console.log(failed ? `${failed} FAILED` : 'ALL PASSED'); process.exit(failed ? 1 : 0); };
export const until = async (f, ms = 8000) => { const end = Date.now() + ms; for (;;) { if (await f().catch(() => false)) return true; if (Date.now() > end) return false; await new Promise((d) => setTimeout(d, 50)); } };
