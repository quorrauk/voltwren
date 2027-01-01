// Build it yourself: from an empty project to a program that runs, typed on the keyboard.
import { readFile } from 'node:fs/promises';
import { check, done, openApp, until } from './browser.mjs';

const { page, errors, close } = await openApp();
const button = (name) => page.getByRole('button', { name, exact: true });
const text = (q) => page.locator(q).textContent();
const steer = (o) => page.evaluate((x) => Object.assign(window.fake.steer, x), o);
const shot = async (n) => { if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${n}.png` }); };
const hex = async (n) => steer({ hex: { '*': await readFile(`/tmp/voltwren-hex/${n}.hex`, 'utf8') } });
const code = () => page.evaluate(() => [...window.fake.projects.values()].at(-1).files['main.ino']);
const tick = (words) => until(async () => new RegExp(words).test(await text('.course')));
const start = async (title, name) => { await page.locator('.course-list .open', { hasText: title }).click(); await page.getByLabel('1. Give your project a name').fill(name); await button('Make my project').click(); await page.waitForSelector('.course'); };

await page.waitForSelector('.side');
await button('Build it yourself, line by line').click();
check('it says no board is needed', /don't need a board/.test(await text('.page')));
await shot('course-list');
await start('Hello, world', 'Hi there');
check('the project starts empty', (await text('.title h1')) === 'Hi there' && !(await page.locator('.cm-content').textContent()).trim());

// Typed key by key, so the editor's own bracket closing is part of the test.
await page.locator('.cm-content').click();
await page.keyboard.type('void setup() {');
await page.keyboard.press('Enter');
await button('Check my typing').click();
check('it says what is still missing', await tick('Line \\d+\\..*void loop\\(\\)'), await text('.course'));
await page.locator('.cm-content').click(); await page.keyboard.press('Control+End');
await page.keyboard.type('\nvoid Loop() {\n');
await button('Check my typing').click();
check('it knows a wrong capital', await tick('You typed Loop\\. It has to be loop'), await text('.course'));
await shot('course-type');
await page.locator('.cm-content').click(); await page.keyboard.press('Control+Home'); for (let i = 0; i < 20 && !/void Loop/.test(await page.evaluate(() => document.querySelector('.editor').shadowRoot.querySelector('.cm-activeLine')?.textContent ?? '')); i++) await page.keyboard.press('ArrowDown');
await page.keyboard.press('Home'); for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowRight'); await page.keyboard.press('Delete'); await page.keyboard.type('l');
check('and ticks when it is right', await tick("That's right"), await code());
await button('Next').click();
await button('Type it for me').click(); check('it can type for you', await tick("That's right") && await until(async () => /Serial\.begin/.test(await code()))); await button('Next').click();
await button('Type it for me').click(); await tick("That's right"); await button('Next').click();
await hex('build-hello-0');
check('it asks for a guess first', (await button('Run').count()) === 1 && /Your guess/.test(await text('.course')));
await page.getByLabel('Once', { exact: true }).check();
await page.locator('.course').getByRole('button', { name: 'Run' }).click();
check('the board says hello', await until(async () => /Hello, world/.test(await text('.serial .log'))));
check('then it explains what happened', await tick('You guessed right.*setup\\(\\) runs once'));
await shot('course-run');
await button('Next').click();
await page.getByRole('tab', { name: 'Notes', exact: true }).click(); await page.getByRole('tab', { name: 'Build it yourself' }).click();
check('it keeps your place', /Step 5 of 7/.test(await text('.course')));

// Parts.
await button('All projects').click(); await button('Learn').click();
await start('Your first light', 'My light');
await button('Add it for me').click();
check('a part can be added', await tick('on pin 7'));
await button('Next').click();
await button('Type it for me').click(); await tick("That's right");
await shot('course-light');
for (let i = 0; i < 3; i++) { await button('Next').click(); await button('Type it for me').click(); await tick("That's right"); }
await button('Next').click();
await hex('build-light-0');
await page.getByLabel('Come on and stay on').check();
await page.locator('.course').getByRole('button', { name: 'Run' }).click();
check('the light is on, next to the question', await until(async () => /Pin 7On/.test(await text('.course .bench'))));
await tick('You guessed right'); await shot('course-light-run');
await button('All projects').click(); await button('Learn').click();
await page.locator('.course-list .open', { hasText: 'Your first light' }).click();
await button('Carry on').click();
check('a started one carries on', await until(async () => /Step 6 of/.test(await text('.course'))), await text('.course'));

const real = errors.filter((e) => !/^Applying inline style/.test(e));
check('no errors behind the scenes', real.length === 0, real.slice(0, 5).join(' | '));
await close();
done();
