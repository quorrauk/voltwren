// The bench tools: sums, burnt-out lights, stepping, the build sheet, versions that worked, plugging in, parts and wireless.
import { readFile } from 'node:fs/promises';
import { check, done, openApp, until } from './browser.mjs';

const { page, errors, close } = await openApp();
const file = (n) => readFile(`/tmp/voltwren-hex/${n}`, 'utf8');
const button = (name) => page.getByRole('button', { name, exact: true });
const status = () => page.locator('.status').textContent();
const tab = (name) => page.getByRole('tab', { name }).click();
const body = () => page.locator('.tab-body').textContent();
const code = () => page.locator('.cm-content');
const write = async (text) => { await code().click(); await page.keyboard.press('Control+a'); await page.keyboard.insertText(text); };
const steer = (o) => page.evaluate((x) => Object.assign(window.fake.steer, x), o);
const calls = () => page.evaluate(() => window.fake.calls);
const menu = async (name) => { await page.locator('.menu summary').click(); await button(name).click(); };
const shot = (n) => process.env.SHOTS && page.screenshot({ path: `${process.env.SHOTS}/${n}.png` });
const home = async () => { await button('All projects').click(); await page.waitForSelector('.side'); };

// One part from a Sparkbench list becomes a project.
await button('Parts drawer').click();
await steer({ parts: [{ name: 'Freenove Control Board V5 WiFi (Uno R4 WiFi style)', match: [] }, { name: 'Red LED, 5 mm', match: [] }, { name: 'Tweezers', match: [] }] });
check('without a parts file, every starter is offered', (await page.locator('.picks li').count()) > 15);
await button('Use my Sparkbench parts file…').click();
check('a parts file leaves only the parts with code', await until(async () => (await page.locator('.picks li').count()) === 1));
check('and it finds the board', (await page.getByLabel('My board').inputValue()) === 'unor4');
await shot('parts');
await page.locator('.picks button').click();
await page.waitForSelector('.cm-content');
check('a part becomes a wired project', await until(async () => /Uno R4 WiFi/.test(await page.locator('.title').textContent()) && /analogWrite\(LIGHT/.test(await code().innerText())));

// Sums on the wiring.
await page.locator('.diagram [role=button]').click();
check('clicking the LED shows its working', await until(async () => /5 V − 2 V =3 V/.test(await page.locator('.sums-box').textContent())), await body());
check('the sums use the resistor that was picked', /3 V ÷ 470 Ω =.*6\.4 mA/.test(await page.locator('.sums-box').textContent()), await page.locator('.sums-box').textContent());
await shot('sums');
await page.getByLabel(/^Resistor/).selectOption('100');
check('a small resistor is refused for this board', await until(async () => /limit for one pin/.test(await page.locator('.warnings').textContent())));

// A light with no resistor burns out, and says so.
await steer({ hex: { '*': await file('step-plain.hex') }, stepped: { kind: 'hex', hex: await file('step.hex') } });
await write(await file('step.ino'));
await page.getByLabel('has a resistor').uncheck();
await button('Run').click();
await tab('Bench');
check('a light with no resistor burns out', await until(async () => /Red LED burnt out/.test(await body())), await body());
check('and stays dark', /Burnt out\. Fix the resistor/.test(await page.locator('.bench').textContent()));
await shot('burnt');
await button('Stop').click();
await tab('Wiring');
await page.getByLabel('has a resistor').check(); await page.getByLabel(/^Resistor/).selectOption('470');

// One line at a time.
await button('Step').click();
check('it waits at the first line', await until(async () => /Waiting at line 5/.test(await page.locator('.steps').textContent())), await body());
await button('Next line').click(); await until(async () => /line 6/.test(await page.locator('.steps').textContent()));
await button('Next line').click();
check('the next line comes after a click', await until(async () => /Waiting at line 10/.test(await page.locator('.steps').textContent())), await body());
await button('Next line').click();
check('a value that changed stands out', await until(async () => /count.*1.*0/.test(await page.locator('.steps .moved').textContent())), await body());
check('the line is marked in the editor', await until(async () => (await page.evaluate(() => document.querySelector('.editor').shadowRoot.querySelector('.vw-here')?.textContent))?.includes('digitalWrite')));
await shot('steps');
await button('Carry on').click();
check('it can carry on', await until(async () => /^[\s\S]*3\s/.test(await page.locator('.serial .log').textContent())));
await button('Pause here').click();
check('and be paused again', await until(async () => /Waiting at line/.test(await page.locator('.steps').textContent())));
await button('Stop').click();
await until(async () => (await status()) === 'Stopped.');

// Versions that worked.
await button('Run').click();
await new Promise((r) => setTimeout(r, 5600));
await button('Stop').click();
await write('oops');
await steer({ build: { kind: 'failed', output: "src/main.ino:1:1: error: 'oops' does not name a type" } });
await button('Run').click();
await until(async () => (await page.locator('.problems').count()) === 1);
await page.getByRole('button', { name: /Go back to the last version that worked/ }).first().click();
check('one click goes back to the version that worked', await until(async () => /count = count \+ 1/.test(await code().innerText())), await code().innerText());
await tab('History');
check('versions that worked are marked', await until(async () => /✓ Worked: ran in the simulator/.test(await body())), await body());
await steer({ build: null });

// On paper, and in PowerShell.
await page.evaluate(() => { window.print = () => (window.printed = document.querySelector('.paper')?.textContent); });
await menu('Print a build sheet…');
check('the build sheet has parts, wires, sums and code', await until(async () => /Parts.*470 Ω resistor.*Wires.*long leg, through 470 Ω to 9.*Sums.*6 mA.*count = count/s.test(await page.evaluate(() => window.printed ?? ''))), await page.evaluate(() => window.printed));
await tab('Help'); await page.getByRole('button', { name: 'Read the manual' }).click();
check('the manual opens beside the code', await until(async () => /Voltwren manual/.test(await body()) && (await code().isVisible())));
if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/manual-beside.png` });
await page.getByRole('button', { name: 'Close the manual' }).click();
await menu('Send to KiCad…');
check('sending to KiCad says the design is yours', await until(async () => /doesn't place the parts or draw the tracks/.test(await page.getByRole('dialog').innerText())));
if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/kicad.png` });
await page.getByRole('button', { name: 'Save the file' }).click();
check('the KiCad file joins the light to its pin', await until(async () => /^\(export[\s\S]*LED_D5\.0mm[\s\S]*"PIN_9"[\s\S]*ref "D1"/.test(await page.evaluate(() => window.netlist ?? ''))), await page.evaluate(() => window.netlist));
if (process.env.SHOTS) {
  await page.evaluate(() => { window.print = () => new Promise(() => {}); window.requestAnimationFrame = () => 0; });
  await menu('Print a build sheet…');
  await page.pdf({ path: `${process.env.SHOTS}/sheet.pdf`, format: 'A4' });
  await page.reload();
} else {
  await menu('Open terminal here');
  check('PowerShell opens for this project', await until(async () => (await calls()).some((c) => /^terminal p\d/.test(c))));
  await home();
}

// Plugging a board in.
if (!process.env.SHOTS) {
  await steer({ plugged: [{ name: 'COM9', label: 'UNO WiFi R4', likely: 'unor4' }], board: { steps: [{ step: 'Board', ok: true, say: 'It is ready.' }], board: 'unor4', port: 'COM9' } });
  check('a board that is plugged in is announced', await until(async () => /plugged in on COM9.*Uno R4 WiFi/s.test(await page.locator('.plugged').textContent())));
  await button('Check it works').click();
  check('and checked with one click', await until(async () => /It is ready/.test(await page.locator('dialog').textContent())));
  await button('Close').click();
}

// Uploads over Wi-Fi.
await button('Projects').click(); await button('New project').click();
await page.getByLabel('Name', { exact: true }).fill('Wrist lamp');
await page.getByLabel('XIAO ESP32-S3', { exact: false }).check();
await button('Make it').click(); await page.waitForSelector('.cm-content');
await steer({ missing: ['WIFI_NAME'] });
await menu('Upload over Wi-Fi…');
check('it says which passwords are missing', await until(async () => /Still needed in Secrets: WIFI_NAME/.test(await body())));
check('nothing can be sent before it is ready', await button('Upload over Wi-Fi').isDisabled());
await steer({ missing: [] });
await tab('Bench'); await menu('Upload over Wi-Fi…');
await button('Add them for me').click();
check('the two lines go in', await until(async () => /startWireless[\s\S]*wirelessUpdates/.test(await code().innerText())));
await page.evaluate(() => window.boardSays('Wireless uploads are ready at 192.168.1.44\r\n'));
check('the address comes from the board', await until(async () => (await page.getByLabel("Board's address").inputValue()) === '192.168.1.44'), await page.getByLabel("Board's address").inputValue());
await shot('wireless');
await button('Upload over Wi-Fi').click();
check('the program goes over Wi-Fi', await until(async () => (await calls()).includes('wireless 192.168.1.44') && /Sent over Wi-Fi/.test(await status())), await status());

const real = errors.filter((e) => !/^Applying inline style/.test(e));
check('no errors behind the scenes', real.length === 0, real.slice(0, 5).join(' | '));
await close();
done();
