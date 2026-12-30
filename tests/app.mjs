// Drives the real, installed Windows app through its debugging port. Only the test copy of the app has one.
import { chromium } from 'playwright-core';
import { check, done, until } from './browser.mjs';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9222');
const page = browser.contexts()[0].pages()[0];
page.setDefaultTimeout(8000);
const button = (name) => page.getByRole('button', { name, exact: true });
const status = () => page.locator('.status').textContent();

await button('Learn').click();
await page.locator('.open', { hasText: 'Python 2. Use a button' }).click();
await page.waitForSelector('.cm-content');
await button('Check my work').click();
check('a Python lesson passes its check in the app', await until(async () => /That works/.test(await status()), 20000), await status());
await button('Run').click();
check('Python runs in the app', await until(async () => /Running/.test(await status())), await status());
await button('Stop').click();
await page.getByRole('tab', { name: 'History' }).click();
check('the run is in the history on disk', await until(async () => (await page.locator('.tab-body li').count()) >= 1));
await page.getByRole('tab', { name: 'Log' }).click();
await page.getByLabel('What did you do or work out?').fill('First idea'); await button('Add to the log').click();
check('the log is written and matches', await until(async () => /All 1 entries match/.test(await page.locator('.tab-body').textContent())));
await button('Check board').click();
check('the board check says what to do with no board', await until(async () => /another USB cable|driver/.test(await page.locator('dialog').textContent()), 20000));
await button('Close').click();
await button('All projects').click(); await button('Settings').click();
await page.getByLabel('Name', { exact: true }).fill('TEST_KEY'); await page.getByLabel('Value').fill('hunter22'); await button('Save').click();
check('Windows Credential Manager keeps a secret', await until(async () => /TEST_KEY/.test(await page.locator('.card .plain').textContent())));
await button('Forget').click(); await button('Forget it').click();
check('and forgets it', await until(async () => !/TEST_KEY/.test(await page.locator('.card .plain').textContent())));

// A C++ lesson: the real compiler, then the real program in the simulator.
await button('Learn').click();
await page.locator('.open', { hasText: '3. Use a button' }).click();
await page.waitForSelector('.cm-content');
await button('Check my work').click();
check('a C++ lesson is built and passes its check', await until(async () => /That works/.test(await status()), 300000), await status());

const invoke = (cmd, args) => page.evaluate(([c, a]) => window.__TAURI_INTERNALS__.invoke(c, a).then((v) => 'ok ' + JSON.stringify(v), (e) => 'no ' + JSON.stringify(e)), [cmd, args]);
for (const slug of ['..\\..\\Windows', '../x', 'C:\\Windows', 'con', '']) check(`the core refuses the project name "${slug}"`, (await invoke('open_project', { slug })).startsWith('no'));
check('the core refuses a port that isn\'t there', (await invoke('upload', { slug: 'x', port: 'COM1 & calc', installMicropython: false, lines: '__CHANNEL__:1' })).startsWith('no'));
check('the screens can\'t start a shell', (await invoke('plugin:shell|execute', { program: 'cmd' })).startsWith('no'));
check('the screens can\'t read files', (await invoke('plugin:fs|read_file', { path: 'C:\\Windows\\win.ini' })).startsWith('no'));
check('the screens can\'t open a new window of their own', (await invoke('plugin:webview|create_webview_window', { options: { label: 'x', url: 'https://example.com' } })).startsWith('no'));
check('the screens can\'t reach the internet', (await page.evaluate(() => fetch('https://example.com', { mode: 'no-cors' }).then(() => 'open', () => 'blocked'))) === 'blocked');
await browser.close();
done();
