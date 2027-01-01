// Circuits without a board: build one by hand, run it, break it, save it, and the snap kit steps.
import { check, done, openApp, until } from './browser.mjs';

const { page, errors, close } = await openApp();
const button = (name) => page.getByRole('button', { name, exact: true });
const text = (q) => page.locator(q).textContent();
const shot = async (n) => { if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${n}.png` }); };
/** Where a dot is on the screen. */
const dot = (x, y) => page.evaluate(([x, y]) => { const s = document.querySelector('svg.circuit'), G = s.classList.contains('snap') ? 46 : 24, p = new DOMPoint(x * G, y * G).matrixTransform(s.getScreenCTM()); return [p.x, p.y]; }, [x, y]);
const click = async (x, y) => page.mouse.click(...(await dot(x, y)));
const drag = async (a, b) => { await page.mouse.move(...(await dot(...a))); await page.mouse.down(); await page.mouse.move(...(await dot(...b)), { steps: 5 }); await page.mouse.up(); };
const add = async (name, x, y) => { await page.locator('.tray').getByRole('button', { name, exact: true }).click(); await click(x, y); };
const saved = () => page.evaluate(() => [...window.fake.circuits.values()].at(-1));
const part = (name) => page.locator(`.circuit .item[aria-label^="${name},"]`);
const says = (re) => until(async () => re.test(await text('.about-part')));

await page.waitForSelector('.side');
await button('Circuits').click();
await shot('circuits-list');
await button('New circuit').click();

// A light with a switch, from nothing.
await add('Battery', 4, 3); await add('Resistor', 8, 3); await add('LED', 12, 3); await add('On/off switch', 8, 7);
const placed = async () => (await saved()).items.map((i) => `${i.kind} ${i.x},${i.y}`).join('; ');
check('parts land where you click', await until(async () => (await placed()) === 'battery 3,3; resistor 7,3; led 11,3; switch 7,7'), await placed().catch(String));
// The battery's + is at its left end, so turn it round.
await part('B1').focus(); await page.keyboard.press('Enter'); await page.keyboard.press('r'); await page.keyboard.press('r');
await drag([5, 3], [7, 3]); // crosses nothing: + to the resistor
await drag([9, 3], [11, 3]);
await drag([13, 3], [9, 7]); await drag([7, 7], [3, 3]);
check('a wire can go round a corner', await until(async () => (await saved()).items.filter((i) => i.kind === 'wire').length === 6), JSON.stringify(await saved()));
check('nothing flows until the switch is on', (await page.locator('.circuit .current').count()) === 0);
await click(8, 7);
check('a click works the switch', await until(async () => (await page.locator('.circuit .current').count()) > 5));
await click(12, 3);
check('the LED lights, with its numbers', await says(/D1: LED.*Voltage1\.\d+ V.*Current1\d(\.\d)? mA.*It is lit/s), await text('.about-part'));
await shot('circuits-light');

// The meter.
await button('Place the red probe').click(); await click(7, 3); await click(9, 3);
check('the meter reads the resistor', await until(async () => /^[67]\.\d\d V$/.test(await text('.scope .screen'))), await text('.scope .screen'));
check('and draws a graph', await until(async () => ((await page.locator('.trace .line').getAttribute('d')) ?? '').length > 30));

// Typed sizes, and breaking things.
await part('R1').focus(); await page.keyboard.press('Enter');
await page.getByLabel('or type it').fill('lots'); await button('Set').click();
check('a silly size is refused', /Type it like 470/.test(await text('.about-part')));
await page.getByLabel('or type it').fill('4.7k'); await button('Set').click();
check('a size can be typed', await says(/4\.7 kΩ lets 1\.\d+ mA/), await text('.about-part'));
await page.getByLabel('or type it').fill('10'); await button('Set').click();
check('too little resistance burns the LED', await until(async () => /D1 broke.*bigger resistor/s.test(await text('.stage'))), await text('.stage'));
await shot('circuits-burnt');
await button('Undo').click(); await button('Undo').click();
check('undo goes back', await until(async () => (await saved()).items[1].value === 470 && !/broke/.test(await text('.stage'))));
await button('Redo').click(); check('and redo forward', await until(async () => (await saved()).items[1].value === 4700));
await part('D1').focus(); await page.keyboard.press('Enter'); await page.keyboard.press('r'); await page.keyboard.press('r');
check('an LED the wrong way round says so', await says(/wrong way round/), await text('.about-part'));
await page.keyboard.press('ArrowDown'); check('arrow keys move a part', await until(async () => (await saved()).items[2].y === 4));
await page.keyboard.press('Delete'); check('Delete takes it away', await until(async () => (await saved()).items.every((i) => i.kind !== 'led')));
await button('Undo').click(); await until(async () => (await saved()).items.some((i) => i.kind === 'led'));

// A wire with the keyboard only.
await page.locator('.tray').getByRole('button', { name: 'Wire', exact: true }).focus(); await page.keyboard.press('Enter');
const before = (await saved()).items.length;
await page.keyboard.press('Enter'); await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight'); await page.keyboard.press('Enter'); await page.keyboard.press('Escape');
check('a wire can be drawn with the keyboard', await until(async () => (await saved()).items.length === before + 1));
await button('Undo').click();

// A short circuit, and the real thing.
await drag([5, 2], [5, 3]); await drag([5, 2], [3, 3]);
check('a short circuit is called out', await until(async () => /Short circuit!|short circuit/.test(await text('.stage'))), await text('.stage'));
await page.getByLabel('Circuit name').fill('My first lamp');
await page.getByRole('tab', { name: 'Build it' }).click();
check('it lists what to get', /1 × Battery, 9 V.*1 × Resistor, 4\.7 kΩ/s.test(await text('.about-part')) && /B1 \+ and R1 one leg|R1 one leg/.test(await text('.about-part')), await text('.about-part'));
await button('All circuits').click();
check('it is in the list', await until(async () => /My first lamp/.test(await text('.page'))));
check('saved once, not many times', (await page.evaluate(() => window.fake.circuits.size)) === 1);
await page.locator('.mine .open').click(); check('and opens again', (await page.getByLabel('Circuit name').inputValue()) === 'My first lamp');
await button('Learn').click(); await button('Circuits').click(); check('it stays open while you look elsewhere', (await page.getByLabel('Circuit name').inputValue()) === 'My first lamp');
await button('All circuits').click();
await button('Delete My first lamp').click(); await button('Move it').click(); check('it can be deleted', await until(async () => (await page.evaluate(() => window.fake.circuits.size)) === 0));

// Ready-made ones are not kept until they change.
await page.locator('.open', { hasText: 'A transistor as a switch' }).click();
const hold = await dot(4, 2); await page.mouse.move(...hold); await page.mouse.down();
check('a button works while it is held', await until(async () => (await page.locator('.circuit .current').count()) > 8)); await page.mouse.up();
check('and lets go', await until(async () => (await page.locator('.circuit .current').count()) === 0));
check('looking does not save a copy', (await page.evaluate(() => window.fake.circuits.size)) === 0);
await page.getByLabel('Time').selectOption('0.001'); check('time can be slowed', await until(async () => (await page.getByLabel('Time').inputValue()) === '0.001'));
await button('All circuits').click();
await page.locator('.open', { hasText: 'A 555 that flashes' }).click();
check('a flasher flashes', await until(async () => { const on = await page.locator('.circuit .item[aria-label^="D1,"] .glow').evaluate((e) => Number(getComputedStyle(e).opacity)); globalThis.seen ??= new Set(); globalThis.seen.add(on > 0.2); return globalThis.seen.size === 2; }));
await shot('circuits-555'); await button('All circuits').click();

// The snap kit.
await page.locator('.open', { hasText: 'Press for a light' }).click();
await page.getByRole('tab', { name: 'Build it' }).click();
const steps = await page.locator('.build li').allTextContents();
check('snap pieces come with holes to put them on', steps.length === 5 && /^ ?R1 \(Resistor, 100 Ω\): from D4 to B4\.$/.test(steps.find((s) => /R1/.test(s))), steps.join('|'));
check('the battery goes in last', /B1/.test(steps.at(-1)));
await page.locator('.build input').first().check(); await shot('circuits-snap');
await button('All circuits').click(); await button('New snap kit circuit').click();
check('a snap kit has its own pieces', (await page.locator('.tray button').count()) === 26 && /U1|Pick a part/.test(await text('.about-part')));

check('no errors in the page', errors.length === 0, errors.join('\n'));
await close(); done();
