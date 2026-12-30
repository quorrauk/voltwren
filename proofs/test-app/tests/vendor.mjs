// Copies the two libraries the screens use, so the app loads nothing from the internet.
import { cpSync, mkdirSync } from 'node:fs';
const m = 'node_modules/@micropython/micropython-webassembly-pyscript/';
mkdirSync('ui/vendor', { recursive: true });
cpSync(m + 'micropython.mjs', 'ui/vendor/micropython.mjs');
cpSync(m + 'micropython.wasm', 'ui/vendor/micropython.wasm');
cpSync('node_modules/uplot/dist/uPlot.esm.js', 'ui/vendor/uPlot.esm.js');
cpSync('node_modules/uplot/dist/uPlot.min.css', 'ui/vendor/uPlot.min.css');
