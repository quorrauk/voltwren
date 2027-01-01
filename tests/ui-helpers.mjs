// The first-run guide, the doctor, wiring step by step, current, rewind, the live twin, search and notes.
import { readFile } from 'node:fs/promises';
import { check, done, openApp, until } from './browser.mjs';

const { page, errors, close } = await openApp();
const button = (name) => page.getByRole('button', { name, exact: true });
const text = (q) => page.locator(q).textContent();
const status = () => text('.status');
const tab = (name) => page.getByRole('tab', { name, exact: true }).click();
const steer = (o) => page.evaluate((x) => Object.assign(window.fake.steer, x), o);
const calls = () => page.evaluate(() => window.fake.calls);
const shot = async (n) => { if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${n}.png` }); };
const light = await readFile('/tmp/voltwren-hex/ready-nightlight.hex', 'utf8');
const board = { steps: [{ step: 'Board', ok: true, say: 'An Arduino Uno answered.' }], board: 'uno', port: 'COM3' };

// The guide.
await page.waitForSelector('.side');
await button('I have a board: guide me').click();
await page.getByLabel('More space between lines', { exact: false }).check();
check('a comfort setting works straight away', await page.evaluate(() => document.documentElement.classList.contains('roomy')));
await shot('guide');
await page.getByLabel('More space between lines', { exact: false }).uncheck();
await button('Next').click();
await page.getByLabel('Arduino Uno, or a copy', { exact: false }).or(page.locator('input[name=my-board]')).first().check();
await button('Next').click();
await button('Find my board').click();
check('the guide says what to do with no board', await until(async () => /different cable/.test(await text('.guide'))));
await steer({ board });
await button('Find my board').click();
check('and finds one', await until(async () => /Uno answered/.test(await text('.guide'))));
await button('Next').click();
await button('Put it on my board').click();
check('the guide sends the blink program', await until(async () => (await calls()).includes('upload COM3 false') && /Sent\. Is/.test(await text('.guide'))), await text('.guide'));
await button('Yes, it blinks').click();
await button('Change it and send it').click();
check('and then a faster one', await until(async () => /You have programmed a real board/.test(await text('.guide'))) && /delay\(100\)/.test(await page.evaluate(() => [...window.fake.projects.values()][0].files['main.ino'])));
await button('Pick something to build').click();

// A ready-made project, its current and rewind.
await steer({ hex: { '*': light } });
await page.locator('.picks .open', { hasText: 'Night light' }).click();
await page.waitForSelector('.bench');
await button('Run').click();
const slider = page.getByLabel('Brightness');
check('the current list shows the sensor', await until(async () => /Light sensor/.test(await text('.amps'))));
await slider.fill('5');
check('dark turns the light on, and its current moves', await until(async () => /Night light/.test(await text('.amps')) && (await page.locator('.flow .current').count()) >= 4), await text('.amps'));
await shot('current');
await slider.fill('95');
check('light turns it off', await until(async () => !/Night light/.test(await text('.amps'))));
await button('Change before').click();
check('rewind finds the change', await until(async () => /Night light: off/.test(await text('.rewind')) || /Light sensor/.test(await text('.rewind'))), await text('.rewind'));
for (let i = 0; i < 4 && !/Night light: on/.test(await text('.rewind')); i++) await button('Change before').click();
check('and the moment it came on', /Night light: on/.test(await text('.rewind')) && /Night light/.test(await text('.amps')), await text('.rewind'));
await shot('rewind');
await button('Back to now').click();
check('now is still going on', await until(async () => !/Night light/.test(await text('.amps')) && /Running/.test(await status())));
await button('Stop').click();

// Wiring, one step at a time.
await tab('Wire it up');
check('it starts with nothing wired', /Step 1 of/.test(await text('.along')) && (await page.locator('.breadboard .thing').count()) === 1);
await button('Done, next').click(); await button('Done, next').click(); await button('Done, next').click();
check('each step adds one thing', (await page.locator('.breadboard .thing').count()) === 4);
await shot('along');
await tab('Bench'); await tab('Wire it up');
check('it keeps the place', /Step 4 of/.test(await text('.along')));
while (await button('Done, next').count()) await button('Done, next').click();
check('it ends with a safety check', /Check it before you plug it in/.test(await text('.along')));
await shot('along-done');

// The doctor.
await button('It isn\'t working').click();
check('a sound project gets a list of real things to check', await until(async () => /what Voltwren can't see/.test(await text('.doctor'))), await text('.doctor'));
await shot('doctor-fine');
await page.locator('.cm-content').click(); await page.keyboard.press('Control+a');
await page.keyboard.insertText('const int LIGHT = 7;\nvoid setup() {\n  Serial.println("hi");\n}\nvoid loop() {\n  int dark = analogRead(A0);\n  if (dark = 3) {\n    digitalWrite(LIGHT, HIGH);\n  }\n}\n');
await button('Why isn\'t it working?').first().click();
check('the doctor finds hidden mistakes', await until(async () => /Start here/.test(await text('.doctor')) && /Line 7/.test(await text('.doctor')) && /Serial\.begin/.test(await text('.doctor'))), await text('.doctor'));
await shot('doctor');
await button('Show line 7').click();
check('and takes you to the line', await until(async () => page.evaluate(() => /dark = 3/.test(document.querySelector('.editor').shadowRoot.querySelector('.cm-activeLine')?.textContent ?? ''))));
await steer({ board: null });
await button('Check again').click();
check('no board is the first thing to fix', await until(async () => /Start here\.\s*Windows can't see a board/.test(await text('.doctor'))), await text('.doctor'));

// The live twin.
await steer({ board });
await tab('Bench');
await page.locator('.twin summary').click();
await button('Add it to my code').click();
check('the twin goes into the code', await until(async () => page.evaluate(() => [...window.fake.projects.values()].some((p) => p.files['twin.h'] && /showTwin/.test(p.files['main.ino'])))));
await page.locator('.twin').getByRole('button', { name: 'Upload' }).click();
await until(async () => /Uploaded/.test(await status()));
await page.evaluate(() => window.boardSays('\x05A0:120,7='));
await page.evaluate(() => window.boardSays('1\x06dark:3\n'));
check('the bench copies the real board', await until(async () => /showing your real board/.test(await text('.tab-body')) && (await slider.inputValue()) === '12' && /Night light/.test(await text('.amps'))), await text('.tab-body'));
check('the reports stay out of the monitor', !/A0:/.test(await text('.serial .log')) && /dark:3/.test(await text('.serial .log')));
await shot('twin');
check('and it stops when the board goes quiet', await until(async () => !/showing your real board/.test(await text('.tab-body'))));

// Notes and search.
await tab('Notes');
await page.getByRole('textbox', { name: 'Notes' }).fill('Cover the sensor <b>slowly</b>.');
check('the search box is ready before the next key', await page.evaluate(() => {
  document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true, cancelable: true }));
  return document.activeElement?.matches('.finder input');
}));
const box = page.getByLabel('Search everything', { exact: true }).last();
await box.fill('upload');
check('search finds a command', await until(async () => /Upload to my board/.test(await page.locator('.finder li').first().textContent())));
await shot('search');
await box.fill('servo');
check('search finds parts and help', await until(async () => (await page.locator('.finder li').count()) > 2));
await box.fill('dark theme'); await page.keyboard.press('Enter');
check('search changes a setting', await until(async () => page.evaluate(() => window.fake.settings.theme === 'dark')));
await shot('dark');
await page.keyboard.press('Control+k'); await box.fill('settings'); await page.keyboard.press('Enter');
check('search opens a page', await until(async () => (await page.getByRole('heading', { name: 'Settings', exact: true }).count()) === 1));

// A project from a friend.
await steer({ opened: { meta: { name: 'From Sam', board: 'uno', lang: 'cpp', libs: [], maybePatent: false, lesson: null }, wiring: { parts: [] }, files: { 'main.ino': 'void setup() {}\nvoid loop() {}\n', 'notes.txt': 'Hello <img src=x>' } } });
await page.evaluate(() => window.fileOpened());
check('a shared project opens on its notes', await until(async () => (await page.getByRole('textbox', { name: 'Notes' }).inputValue()) === 'Hello <img src=x>'));
check('notes are not in the list of code files', !/notes\.txt/.test(await text('.code')));

// Nothing hangs off a narrow window.
await page.setViewportSize({ width: 900, height: 700 });
for (const t of ['Wire it up', 'Bench', 'Notes']) { await tab(t); check(`${t} fits a small window`, await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); }

const real = errors.filter((e) => !/^Applying inline style/.test(e));
check('no errors behind the scenes', real.length === 0, real.slice(0, 5).join(' | '));
await close();
done();
