// Two boards talking, the multimeter, the light show designer, automatic backups and updates.
import { check, done, openApp, until } from './browser.mjs';

const { page, errors, close } = await openApp();
const button = (name) => page.getByRole('button', { name, exact: true });
const status = () => page.locator('.status').textContent();
const tab = (name) => page.getByRole('tab', { name }).click();
const text = (q) => page.locator(q).textContent();
const body = () => page.locator('.tab-body').textContent();
const steer = (o) => page.evaluate((x) => Object.assign(window.fake.steer, x), o);
const calls = () => page.evaluate(() => window.fake.calls);
const menu = async (name) => { await page.locator('.menu summary').click(); await button(name).click(); };
const shot = async (n) => { if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${n}.png` }); };
/** What the pretend simulator number `i` says. */
const says = (i, kind, text) => page.evaluate(([i, kind, text]) => window.fake.sims[i].on(kind, text), [i, kind, text]);
const heard = (i) => page.evaluate((i) => window.fake.sent[i].join(' '), i);

// A new version.
await page.waitForSelector('.side');
await steer({ newer: { version: '9.9.9', notes: '## What is new\n- **A thing**' } });
await button('Settings').click();
await button('Look for a new version now').click();
const bar = page.locator('.plugged');
check('a new version is offered', await until(async () => /Voltwren 9\.9\.9 is ready/.test(await bar.textContent())));
await shot('update');
check('nothing installs by itself', !(await calls()).includes('update'));
await button('Update now').click();
check('and one button installs it', await until(async () => (await calls()).includes('update')));
await button('Later').click();
check('the bar goes away', await until(async () => (await bar.count()) === 0));

// Backups, once they are set up.
await page.getByLabel('Passphrase, at least 12').fill('four random words'); await page.getByLabel('The same again').fill('four random words');
await button('Set up backups').click(); await button('I have written it down').click(); await button('Pick a folder').click();
check('picking a folder makes the first backup', await until(async () => (await calls()).includes('backup')));

// Two boards.
await button('Home').click();
await button('New project').click();
await page.getByLabel('Name').fill('Glow');
await page.getByLabel('ESP32 dev board', { exact: false }).first().check();
await page.getByLabel('Arduino C++', { exact: false }).first().check();
await button('Make it').click(); await page.waitForSelector('.cm-content');
await menu('Two boards talking…');
await button('Make a bracelet and a necklace').click();
check('a pair is made', await until(async () => /Bracelet/.test(await page.locator('.title').textContent()) && /Other board: Necklace/.test(await body())), await body());
await steer({ build: { kind: 'ready' } });
await button('Run both').click();
check('both boards run', await until(async () => (await page.evaluate(() => window.fake.sims.filter(Boolean).length)) === 2 && /Running/.test(await status())), await status());
await says(0, 'serial', 'Hello\n\x03my-props|pre'); await says(0, 'serial', 'ssed\x04');
check('a message reaches the other board', await until(async () => (await heard(1)).includes('\\u0001my-props|pressed\\n')), await heard(1));
check('and shows in the list', /Bracelet: pressed/.test(await body()));
const pin = await page.evaluate(() => [...window.fake.projects.values()].find((p) => p.meta.name === 'Necklace').wiring.parts.find((x) => x.kind === 'led').pins.signal);
await says(1, 'event', JSON.stringify({ e: 'pin', gpio: Number(pin), v: 1 }));
check('the light on the other board comes on', await until(async () => page.locator('.talk svg.led').nth(1).evaluate((x) => x.style.getPropertyValue('--on') === '1')));
await shot('talk');
await page.getByLabel('Move them too far apart', { exact: false }).check();
const before = await heard(0);
await says(1, 'serial', '\x03my-props|let go\x04');
check('a message is lost out of range', await until(async () => /Necklace \(lost\): let go/.test(await body())) && (await heard(0)) === before);
await button('Stop both').click();
check('both boards stop together', await until(async () => (await page.evaluate(() => window.fake.sims.filter(Boolean).length)) === 0));

// The multimeter.
await tab('Bench');
await page.locator('.meter summary').click();
const screen = page.getByLabel('Multimeter reading');
check('the meter is off with the board', (await screen.textContent()) === 'OFF');
await button('Run').click();
await page.getByLabel('Red probe on').selectOption('pin:3V3'); await page.getByLabel('Black probe on').selectOption('pin:GND');
check('it reads the supply', await until(async () => (await screen.textContent()) === '3.30 V'), await screen.textContent());
await page.getByLabel('Move the red probe').check();
await page.locator('.meter .spot').nth(3).click({ force: true });
check('a click in the picture moves the probe', await until(async () => (await page.getByLabel('Red probe on').inputValue()) !== 'pin:3V3'));
await page.getByLabel('Red probe on').selectOption('pin:3V3');
await page.getByLabel('My meter says').fill('3,28');
check('a close real reading passes', await until(async () => (await page.locator('.meter p.ok').count()) === 1));
await page.locator('.meter').scrollIntoViewIfNeeded(); await shot('meter');
await button('Stop').click();

// The light show.
await menu('Design a light show…');
await button('red').click();
await page.getByLabel('Step 1, light 1:', { exact: false }).click();
check('a square takes the colour', await until(async () => (await page.getByLabel('Step 1, light 1: red').count()) === 1));
const rows = () => page.locator('.show-steps > li').count(), had = await rows();
await button('Copy, moved along').first().click();
check('a step can be copied one place along', (await rows()) === had + 1 && (await page.getByLabel('Step 2, light 2: red').count()) === 1);
await button('Undo').click();
check('undo takes it back', await until(async () => (await rows()) === had));
await button('Play a preview').click(); await shot('lights'); await button('Stop the preview').click();
await button('Put it in this project').click();
if (await button('Add it anyway').count()) await button('Add it anyway').click();
check('the show goes into the project', await until(async () => page.evaluate(() => [...window.fake.projects.values()].some((p) => p.meta.name === 'Bracelet' && p.files['lightshow.h']))));

// Leaving a project backs it up.
const made = (await calls()).filter((c) => c === 'backup').length;
await button('Home').click(); await page.waitForSelector('.side');
check('leaving a project backs it up', await until(async () => (await calls()).filter((c) => c === 'backup').length > made));

// Finding projects, and deleting several at once.
const list = page.locator('.pickable');
const find = page.getByLabel('Search your projects');
await until(async () => (await list.count()) >= 2);
const had2 = await list.count();
check('the projects are listed', had2 >= 2, String(had2));
await find.fill('neck esp32');
check('the search box finds a project', await until(async () => (await list.count()) === 1 && /Necklace/.test(await list.textContent())));
await page.getByLabel('Select Necklace').check();
await find.fill('zzz');
check('it says when nothing matches', await until(async () => /No project matches/.test(await text('.page'))));
await find.fill('');
await page.getByLabel('Select Bracelet').check();
await shot('projects');
await button('Delete 2…').click();
check('it names what goes', await until(async () => /Necklace/.test(await text('dialog')) && /Bracelet/.test(await text('dialog')) && /Recycle Bin/.test(await text('dialog'))));
await shot('delete');
await button('Keep them').click();
check('saying no keeps them', (await list.count()) === had2);
await button('Delete 2…').click(); await button('Move all 2').click();
check('saying yes moves them all', await until(async () => (await list.count()) === had2 - 2 && /Moved 2 projects/.test(await text('.toast'))));
check('and nothing else', await page.evaluate((n) => window.fake.projects.size === n, had2 - 2));

// Another place for the projects.
await button('Settings').click();
await button('Choose another folder…').click();
check('it shows the folder that was picked', await until(async () => /D:\\My code.*already has 1 project/s.test(await text('dialog'))));
check('copying is ticked already', await page.getByLabel('Copy my 2 projects there too').isChecked());
await shot('folder');
await button('Use this folder').click();
check('and copies the projects if asked', await until(async () => (await calls()).includes('folder copy true')));

// The manual, on its own page.
await button('Manual').click();
const manual = page.locator('.manual');
check('the manual opens at its contents', await until(async () => /Voltwren manual/.test(await manual.locator('h1').innerText())));
await manual.getByRole('link', { name: 'Build it yourself' }).click();
check('a link opens the right place', await until(async () => page.evaluate(() => { const h = document.activeElement; return h?.textContent === 'Build it yourself' && h.getBoundingClientRect().top < 200; })));
await page.getByLabel('Chapter').selectOption('02-quick-start.md');
check('a chapter opens at its top', await until(async () => page.evaluate(() => document.activeElement?.tagName === 'H1' && document.activeElement.getBoundingClientRect().top > 0 && document.scrollingElement.scrollTop === 0)));
check('its pictures load', await until(async () => page.evaluate(() => { const all = [...document.querySelectorAll('.manual img')]; return all.length > 0 && all.every((i) => i.complete && i.naturalWidth > 100); })));
await shot('manual');
await page.evaluate(() => (document.documentElement.scrollTop = 700)); await shot('manual-down');
await manual.getByRole('button', { name: /^Next: / }).click();
check('next goes on to the next chapter', await until(async () => /The screens/.test(await manual.locator('h1').innerText())));
await page.getByLabel('Search the manual').fill('sda');
await until(async () => (await manual.locator('.found li').count()) > 0);
await shot('manual-search');
await manual.locator('.found button').first().click();
check('search opens what it found', await until(async () => (await manual.locator('.found').count()) === 0 && (await manual.locator('article').isVisible())));

const real = errors.filter((e) => !/^Applying inline style/.test(e));
check('no errors behind the scenes', real.length === 0, real.slice(0, 5).join(' | '));
await close();
done();
