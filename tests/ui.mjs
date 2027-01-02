// Works the screens the way a person would. The core is pretend; the simulators are real.
import { readFile } from 'node:fs/promises';
import { check, done, openApp, until } from './browser.mjs';

const { page, errors, url, close } = await openApp();
const hexOf = async (n) => readFile(`/tmp/voltwren-hex/${n}.hex`, 'utf8');
const button = (name) => page.getByRole('button', { name, exact: true });
const status = () => page.locator('.status').textContent();
const tab = (name) => page.getByRole('tab', { name }).click();
const log = () => page.locator('.serial .log').textContent();
const home = async () => { await button('Home').click(); await page.waitForSelector('.side'); };
const lesson = async (list, title) => { await button(list).click(); await page.locator('.open', { hasText: title }).first().click(); await page.waitForSelector('.cm-content'); };
const code = () => page.locator('.cm-content');
const write = async (text) => { await code().click(); await page.keyboard.press('Control+a'); await page.evaluate((t) => navigator.clipboard?.writeText?.(t).catch(() => {}), ''); await page.keyboard.insertText(text); };
const steer = (o) => page.evaluate((x) => Object.assign(window.fake.steer, x), o);

// A C++ lesson, start to finish.
await page.waitForSelector('.side');
await steer({ hex: { '*': await hexOf('learn-button') } });
await lesson('Learn', '3. Use a button');
check('the lesson explains its lines', (await page.locator('.lines li').count()) > 10);
await page.locator('.lines button').nth(3).click();
check('a line in the lesson finds the line in the editor', await until(async () => (await page.evaluate(() => document.querySelector('.editor').shadowRoot.activeElement?.className))?.includes('cm-content')));
await button('Check my work').click();
check('right code passes its check', await until(async () => (await page.locator('.marks .ok').count()) === 2 && /That works/.test(await status())), await status());
check('a badge is earned', /Good listener/.test(await page.locator('.toast').textContent()));
await button('Run').click();
await tab('Bench');
check('the Uno program runs', await until(async () => /Running/.test(await status())), await status());
const press = button('Hold to press');
const light = page.locator('.part-card', { has: page.getByText('Pin 13') });
await press.focus(); await page.keyboard.down('Space');
check('pressing the button lights the light', await until(async () => /On/.test(await light.textContent())));
await page.keyboard.up('Space');
check('letting go turns it off', await until(async () => /Off/.test(await light.textContent())));
await button('Stop').click();
check('it stops', await until(async () => (await status()) === 'Stopped.'));

// Build mistakes in plain English.
await steer({ build: { kind: 'failed', output: "src/main.ino:6:3: error: expected ';' before 'pinMode'" } });
await button('Run').click();
check('a build mistake is explained', await until(async () => /missing a semicolon/.test(await page.locator('.problems').textContent())));
await page.locator('.problems button').first().click();
await steer({ build: { kind: 'ask', scripts: [{ lib: 'Odd', sha: 'a'.repeat(64), text: 'import os' }] } });
await button('Run').click();
check('a library script needs a yes', await until(async () => /wants to run a script/.test(await page.locator('dialog').textContent())));
await button("Don't allow").click();
check('saying no stops the build', await until(async () => /not allowed/.test(await status())));
await steer({ build: null });

// Help on a word, wiring checks.
await code().click(); await page.keyboard.press('Control+Home'); for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowDown'); await page.keyboard.press('Home'); await page.keyboard.press('ArrowRight'); await page.keyboard.press('F1');
check('F1 explains the word', await until(async () => /Tells a pin whether to send power/.test(await page.locator('.command').first().textContent())));
check('and the whole line, with the part on that pin', await until(async () => /Line 5.*Sets pin \d+.*to (send power|listen)/s.test(await page.locator('.line-words').textContent())), await page.locator('.line-words').textContent());
if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/explain.png` });
await page.keyboard.press('ArrowDown');
check('it follows the cursor', await until(async () => /Line 6/.test(await page.locator('.line-words').textContent())));
await tab('Wiring');
check('the wiring matches the code', /No problems found/.test(await page.locator('.tab-body').textContent()));
await page.locator('.parts select').first().selectOption('7');
check('a mismatch is caught', await until(async () => /uses pin 13|never uses pin 7/.test(await page.locator('.warnings').textContent())));
check('the diagram draws each wire', (await page.locator('.diagram .wire').count()) === (await page.locator('.connect li').count()));
await tab('History');
check('runs are in the history', await until(async () => (await page.locator('.tab-body li').count()) >= 1));
await tab('Libraries');
await page.getByLabel('Search for a library').fill('servo'); await button('Search').click(); await button('Add').click();
check('a library keeps its exact version', await until(async () => /version 1\.2\.2/.test(await page.locator('.tab-body').textContent())));
await button('Check licences').click();
check('a share-your-code licence is flagged', await until(async () => /Share your code/.test(await page.locator('table').textContent())));
await tab('Log');
await page.getByLabel('What did you do or work out?').fill('Tried <b>two</b> buttons'); await button('Add to the log').click();
check('the log keeps an entry as plain text', await until(async () => /<b>two<\/b>/.test(await page.locator('.entries').textContent())));

// Upload and the real board.
await steer({ board: { steps: [{ step: 'Board', ok: true, say: 'An Arduino Uno answered.' }], board: 'uno', port: 'COM3' } });
await button('Check board').click();
check('the board check reports', await until(async () => /Uno answered/.test(await page.locator('dialog').textContent())));
await button('Close').click();
await button('Upload').click();
check('upload goes to the board that was found', await until(async () => (await page.evaluate(() => window.fake.calls)).includes('upload COM3 false')));
await until(async () => (await page.evaluate(() => window.fake.calls)).includes('open'));
await page.evaluate(() => window.boardSays('light:1,mood:2\nlight:3,mood:4\n'));
await tab('Bench');
check('the real board feeds the graph', await until(async () => (await page.locator('.strip').count()) === 2));
await button('Save run').click();
await page.evaluate(() => window.boardSays('light:9,mood:9\n')); await button('Save run').click();
await page.locator('.graph form select').first().waitFor();
await page.locator('.graph form select').first().selectOption({ index: 1 }); await page.locator('.graph form select').nth(1).selectOption({ index: 2 });
await page.locator('.graph form button').click();
await page.evaluate(() => window.boardGoes('The board was unplugged.'));
check('losing the board is explained', /unplugged.*listen again/.test(await status()), await status());
check('and the monitor comes back by itself', await until(async () => /board is back/.test(await status())), await status());
check('two runs can be compared', await until(async () => (await page.locator('.key').count()) === 1));
await write('void setup() {\npinMode(13, OUTPUT);   \n      if (true) {\ndelay(1);\n}\n}\nvoid loop() {}\n');
await page.keyboard.press('Alt+Shift+F');
check('the code can be tidied', await until(async () => (await page.evaluate(() => [...window.fake.projects.values()].at(-1).files['main.ino'])) === 'void setup() {\n  pinMode(13, OUTPUT);\n  if (true) {\n    delay(1);\n  }\n}\nvoid loop() {}\n'), await code().innerText());
await page.evaluate(() => { window.print = () => (window.printed = document.querySelector('.paper')?.textContent); });
await page.locator('.menu summary').click(); await button('Print the code…').click();
check('the code can be printed', await until(async () => /main\.ino.*pinMode/s.test(await page.evaluate(() => window.printed ?? ''))));
await home();

// Colour strips, the OLED and tilt, in the real simulator.
for (const [title, name, id] of [['Rainbow light strip', 'sample-rainbow', 'strip-lights'], ['Light meter on a small screen', 'sample-oled', 'oled'], ['Spirit level with lights', 'sample-level', 'strip-lights']]) {
  await steer({ hex: { '*': await hexOf(name) } });
  await lesson('Ready-made projects', title);
  await button('Run').click();
  await tab('Bench');
  const lit = () => page.locator(`canvas.${id}`).evaluate((c) => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3] && Math.max(d[i], d[i + 1], d[i + 2]) > 110) n++; return n; });
  check(`${title} draws on the bench`, await until(async () => (await lit()) > 50), String(await lit()));
  if (id === 'strip-lights') check(`${title} says how many lights are on`, /[1-9] of \d lights on/.test(await page.locator('.bench').textContent()));
  if (name === 'sample-rainbow') {
    const glowing = () => page.locator('.part-card svg.prop .halo circle').count();
    for (const shape of ['bracelet', 'necklace', 'ring', 'grid', 'visor', 'reactor']) {
      await page.getByLabel('Show it as').selectOption(shape);
      check(`the strip lights up as a ${shape}`, await until(async () => (await glowing()) > 2));
      if (process.env.SHOTS) await page.locator('.part-card svg.prop').screenshot({ path: `${process.env.SHOTS}/prop-${shape}.png` });
    }
    check('the shape is kept with the project', await until(() => page.evaluate(() => [...window.fake.projects.values()].some((p) => p.wiring.parts.some((x) => x.options?.shape === 'reactor')))));
    await button('Big view').click(); check('there is a big dark view', await until(() => page.locator('.big-prop svg.prop').isVisible()));
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/prop-big.png` });
    await page.keyboard.press('Escape'); check('Escape closes it', await until(async () => !(await page.locator('.big-prop').first().isVisible())));
    await page.getByLabel('Show it as').selectOption('straight');
  }
  if (name === 'sample-level') {
    await page.getByLabel('Tilt right').fill('50');
    check('tilting the sensor changes what the program reads', await until(async () => /side:7\.\d/.test(await log())), (await log()).slice(-80));
  }
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` });
  await button('Stop').click();
  await home();
}

// The newer boards, and a board that differs from the project.
await button('New project').click();
if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/new.png` });
await page.getByLabel('Name', { exact: true }).fill('Freenove');
await page.getByLabel('Arduino Uno', { exact: false }).first().check();
await button('Make it').click(); await page.waitForSelector('.cm-content');
await steer({ plugged: [{ name: 'COM5', label: 'UNO WiFi R4', likely: 'unor4' }] });
check('it offers to change to the board that is plugged in', await until(async () => (await page.locator('.offer').count()) === 1, 8000));
await page.locator('.offer button').click();
check('and changes in one click', await until(async () => /Uno R4 WiFi, Arduino/.test(await page.locator('.title').textContent())));
await steer({ plugged: null });
await write('void setup() {\n  Serial.begin(9600);\n}\nvoid loop() {}\n');
check('the serial speed follows the code', await until(async () => (await page.getByLabel('Speed').inputValue()) === '9600'));
await page.getByLabel('Speed').selectOption('57600');
check('a speed you pick stays', (await page.getByLabel('Speed').inputValue()) === '57600');
await button('Dark theme').click();
check('one click makes it dark', await until(async () => (await page.evaluate(() => document.documentElement.dataset.theme)) === 'dark'));
if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/dark.png` });
await button('Light theme').click();
check('and one click makes it light', await until(async () => (await page.evaluate(() => document.documentElement.dataset.theme)) === 'light'));
await steer({ opened: { meta: { name: 'From Sparkbench', board: 'xiao', lang: 'cpp', libs: [], maybePatent: false, lesson: null }, wiring: { parts: [] }, files: { 'main.ino': 'void setup() {}\nvoid loop() {}\n' } } });
await page.evaluate(() => window.fileOpened());
check('a project file opened from Windows appears', await until(async () => /From Sparkbench/.test(await page.locator('.title').textContent())));
await home();

// Fix the Bug, in Python, with real changes to the code.
await lesson('Fix the Bug', 'Words are not numbers');
await button('Check my work').click();
check('the bug is explained in plain English', await until(async () => /can't combine text with a whole number|needs text/.test(await page.locator('.problems').textContent())), await page.locator('.work').textContent());
await button('Give me a hint').click(); await button('Another hint').click();
check('hints come one at a time', (await page.locator('.hints li').count()) === 2);
const broken = await page.evaluate(() => [...window.fake.projects.values()].at(-1).files['main.py']);
await write(broken.replace('+ button.value()', '+ str(button.value())'));
await button('Check my work').click();
check('the fix is confirmed', await until(async () => /Fixed!/.test(await status())), await status());
check('the answer appears after the fix', /What was wrong/.test(await page.locator('.lesson').textContent()));

// Python running live, and programs that misbehave.
const python = async (text) => { await write(text); await button('Run').click(); };
await python('while True:\n    pass\n');
check('an endless loop starts', await until(async () => /Running/.test(await status())));
await button('Stop').click();
check('an endless loop can be stopped', await until(async () => (await status()) === 'Stopped.'));
await python('n = 0\nwhile True:\n    n += 1\n    print("n:%d" % n)\n');
await until(async () => /n:/.test(await log())); let t = Date.now(); await button('Stop').click(); await until(async () => (await status()) === 'Stopped.');
check('the screen survives endless printing', Date.now() - t < 3000, `${Date.now() - t} ms`);
await python('name = input("Name? ")\nprint("Hello " + name)\n');
await until(async () => /Name\?/.test(await log())); await page.getByLabel('Type to your program').fill('Ada'); await button('Send').click();
check('a program can ask a question', await until(async () => /Hello Ada/.test(await log())), await log());
await python('x = 1\nprint(nonsense)\n');
check('a Python mistake names its line', await until(async () => /Line 2.*doesn't know the name "nonsense"/.test(await page.locator('.problems').textContent())));

// A hostile program: every way out must fail.
const out = 'https://example.com/';
const escapes = {
  fetch: `js.fetch("${out}")`, XMLHttpRequest: 'js.XMLHttpRequest.new()', WebSocket: 'js.WebSocket.new("wss://example.com")', importScripts: `js.importScripts("${out}")`, indexedDB: 'js.indexedDB.open("x")',
  'a new worker': `js.Worker.new("${out}")`, eval: 'js.eval("1")', Function: 'js.Function.new("return 1")()', 'fetch from the prototype': `js.Object.getPrototypeOf(js.globalThis).fetch("${out}")`,
  'messages to the app': 'js.postMessage("x")', 'the core': 'js.__TAURI_INTERNALS__.invoke("list_ports")',
};
const seen = errors.length;
for (const [name, call] of Object.entries(escapes)) {
  await python(`import js\ntry:\n    r = ${call}\n    print("OPEN", r)\nexcept BaseException as e:\n    print("blocked", type(e))\nprint("over")\n`);
  await until(async () => /over|violates/.test(await log()) || /line|Stopped at/.test(await status()));
  const said = (await log()) + (await status());
  check(`a program can't use ${name}`, /blocked|violates|Content Security/.test(said) && !/OPEN/.test(said), said.slice(0, 200));
}
errors.splice(seen); // the browser reports each blocked try
check('the screens can\'t reach the internet', (await page.evaluate((u) => fetch(u, { mode: 'no-cors' }).then(() => 'open', () => 'blocked'), out)) === 'blocked');
errors.splice(seen);

// Settings, parts drawer, help, large text, dark, small window.
await home();
await button('Parts drawer').click();
for (const x of ['Arduino Uno', 'LED light']) await page.getByLabel(x, { exact: true }).check();
check('the drawer suggests a project', await until(async () => /You can build these now[\s\S]*Make a light blink/.test(await page.locator('.page').textContent())));
await button('Help').click();
await page.getByLabel('Search the help').fill('driver');
check('the help can be searched', /no driver/.test(await page.locator('.page').textContent()));
await button('Settings').click();
await page.getByLabel('Name', { exact: true }).fill('wifi_password'); await page.getByLabel('Value').fill('hunter22'); await button('Save').click();
check('a secret is stored by name', await until(async () => /WIFI_PASSWORD/.test(await page.locator('.card .plain').textContent())));
await page.getByLabel('Passphrase, at least 12 characters').fill('four random words'); await page.getByLabel('The same again').fill('four random words'); await button('Set up backups').click();
check('the recovery key is shown once', await until(async () => /ABCD-EFGH/.test(await page.locator('dialog').textContent())));
await button('I have written it down').click();
await page.getByLabel('Colours').selectOption('dark');
await page.getByLabel('Use OpenDyslexic', { exact: false }).check();
await page.locator('input[type=range]').first().evaluate((e) => { e.value = 200; e.dispatchEvent(new Event('change', { bubbles: true })); });
for (const w of [1360, 720]) {
  await page.setViewportSize({ width: w, height: 860 });
  for (const p of ['Home', 'Learn', 'Fix the Bug', 'Parts drawer', 'Badges', 'Help', 'Settings']) {
    await button(p).click();
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    check(`${p} fits a ${w}-wide window with text at 200%`, wide <= 1, `${wide} px too wide`);
  }
}
// Every control needs a name, or a screen reader can't say it.
const nameless = await page.evaluate(() => [...document.querySelectorAll('button, input, select, textarea')].filter((e) => !(e.textContent.trim() || e.ariaLabel || e.labels?.length || e.title)).map((e) => e.outerHTML.slice(0, 80)));
check('every control has a name', nameless.length === 0, nameless.join());

await page.goto(url + '#monitor'); await page.reload();
check('the serial monitor opens on its own', await until(async () => (await button('Connect').count()) === 1));
// Chrome tries to style text it inserts into any editable box. The policy stops it, and the editor redraws the text anyway.
const real = errors.filter((e) => !/^Applying inline style/.test(e));
check('no errors behind the scenes', real.length === 0, real.slice(0, 5).join(' | '));
await close();
done();
