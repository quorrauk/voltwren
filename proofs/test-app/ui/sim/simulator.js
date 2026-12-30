// The screen side of the simulator: pretend parts, output and live graph.
import uPlot from '../vendor/uPlot.esm.js';
import { LEVEL, ANALOG, DEVICE, REGS, SIZE } from './shared.js';

const EXAMPLE = `from machine import Pin, ADC, I2C
from time import sleep_ms

led = Pin(2, Pin.OUT)               # the light
button = Pin(4, Pin.IN, Pin.PULL_UP)  # reads 0 while pressed
dial = ADC(Pin(34))                 # 0 to 4095
i2c = I2C(0, scl=Pin(22), sda=Pin(21))

def temperature():
    high, low = i2c.readfrom_mem(0x48, 0, 2)
    value = high << 8 | low
    if value > 32767:
        value -= 65536              # below zero
    return value / 256

while True:
    # Turn the dial to change how fast the light blinks
    led.value(not led.value())
    print("temp:%.1f,dial:%d,button:%d"
          % (temperature(), dial.read(), button.value()))
    sleep_ms(50 + dial.read() // 10)
`;
const COLOURS = ['#c2410c', '#1d5fa8', '#0b6b57', '#7a3b9a', '#8a6100', '#a3195b'];
const KEEP = 600, MAX_SERIES = 6, LOG_LINES = 400;
const $ = (id) => document.getElementById(id);

// "temp:21.5,dial:1200" becomes { temp: 21.5, dial: 1200 }
export function parseReadings(line) {
  const found = {};
  for (const bit of line.split(',')) {
    const m = /^\s*([A-Za-z_][\w ]{0,23}):\s*(-?\d+(?:\.\d+)?)\s*$/.exec(bit);
    if (!m) return null;
    found[m[1].trim()] = Number(m[2]);
  }
  return found;
}

export function startSimulator() {
  const memory = new Int32Array(new SharedArrayBuffer(SIZE * 4));
  let worker = null, watchdog = 0, plot = null, names = [], data = [[]], began = 0, paused = false, dirty = false;
  const log = [];
  $('source').value = EXAMPLE;

  const setTemp = () => {
    const raw = Math.round($('temp').value * 256) & 0xffff;
    memory[REGS + 0x48 * 256] = raw >> 8;
    memory[REGS + 0x48 * 256 + 1] = raw & 255;
    $('temp-v').value = Number($('temp').value).toFixed(1) + ' °C';
  };
  const setDial = () => { memory[ANALOG + 34] = Number($('dial').value); $('dial-v').value = $('dial').value; };
  const setButton = (down) => { memory[LEVEL + 4] = down ? 0 : 1; };
  memory[DEVICE + 0x48] = 1;
  $('temp').oninput = setTemp; $('dial').oninput = setDial;
  $('press').onpointerdown = () => setButton(true);
  addEventListener('pointerup', () => setButton(false));
  $('press').onkeydown = (e) => { if (e.key === ' ' || e.key === 'Enter') setButton(true); };
  $('press').onkeyup = () => setButton(false);
  setTemp(); setDial(); setButton(false);

  const led = (on) => { $('led').classList.toggle('on', on); $('led').setAttribute('aria-label', on ? 'LED on' : 'LED off'); };
  const status = (text, bad = false) => { $('status').textContent = text; $('status').classList.toggle('bad', bad); };

  function stop(text, bad) {
    clearTimeout(watchdog);
    worker?.terminate(); worker = null;
    $('run').disabled = false; $('stop').disabled = true;
    led(false); status(text, bad);
  }

  function drawPlot() {
    plot?.destroy();
    const scales = { x: { time: false } };
    // Each reading gets its own scale, so 21 °C and 4095 can share a graph.
    const series = [{ label: 'Seconds' }];
    names.forEach((n, i) => {
      scales['s' + i] = { auto: true };
      series.push({ label: n, scale: 's' + i, stroke: COLOURS[i], width: 2 });
    });
    const axes = [{ label: 'Seconds' }, ...names.slice(0, 2).map((n, i) => ({
      scale: 's' + i, label: n, stroke: COLOURS[i], side: i ? 1 : 3, grid: { show: i === 0 } }))];
    plot = new uPlot({ width: $('plot').clientWidth, height: 230, scales, series, axes }, data, $('plot'));
  }

  function addLine(line) {
    log.push(line);
    const r = parseReadings(line);
    if (!r) return;
    const fresh = Object.keys(r).filter((n) => !names.includes(n)).slice(0, MAX_SERIES - names.length);
    if (fresh.length) {
      names = names.concat(fresh);
      fresh.forEach(() => data.push(data[0].map(() => null)));
      drawPlot();
    }
    data[0].push((performance.now() - began) / 1000);
    names.forEach((n, i) => data[i + 1].push(r[n] ?? null));
    if (data[0].length > KEEP) data.forEach((d) => d.shift());
  }

  function frame() {
    if (dirty) {
      dirty = false;
      log.splice(0, log.length - LOG_LINES);
      const box = $('log'), atEnd = box.scrollTop + box.clientHeight > box.scrollHeight - 30;
      box.textContent = log.join('\n');
      if (atEnd) box.scrollTop = box.scrollHeight;
      if (!paused) plot?.setData(data);
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  $('run').onclick = () => {
    names = []; data = [[]]; log.length = 0; plot?.destroy(); plot = null; dirty = true;
    $('run').disabled = true; $('stop').disabled = false; status('Starting…');
    const base = new URL('.', document.baseURI).href;
    // A worker made from a blob inherits this page's security policy.
    const boot = new Blob([`import ${JSON.stringify(base + 'sim/worker.js')}; self.postMessage({t:'loaded'});`], { type: 'text/javascript' });
    const url = URL.createObjectURL(boot);
    const mine = worker = new Worker(url, { type: 'module' });
    watchdog = setTimeout(() => stop('The simulator did not start.', true), 15000);
    mine.onerror = () => { if (worker === mine) stop('The simulator could not start.', true); };
    mine.onmessage = ({ data: m }) => {
      if (worker !== mine || typeof m !== 'object' || !m) return;
      if (m.t === 'loaded') {
        URL.revokeObjectURL(url);
        mine.postMessage({ base, memory: memory.buffer, code: $('source').value });
      } else if (m.t === 'started') {
        clearTimeout(watchdog); began = performance.now(); status('Running.');
      } else if (m.t === 'out' && Array.isArray(m.lines)) {
        m.lines.forEach((l) => addLine(String(l)));
        if (m.dropped) log.push(`(${Number(m.dropped)} lines skipped: the program prints too fast)`);
        dirty = true;
      } else if (m.t === 'pin' && m.gpio === 2) {
        led(m.level === 1);
      } else if (m.t === 'ended') {
        stop('The program finished.');
      } else if (m.t === 'error') {
        log.push(String(m.message)); dirty = true;
        stop('The program stopped with an error. ' + (String(m.message).trim().split('\n').at(-1) || ''), true);
      }
    };
  };
  $('stop').onclick = () => stop('Stopped.');
  $('pause').onclick = () => {
    paused = !paused; dirty = true;
    $('pause').textContent = paused ? 'Resume graph' : 'Pause graph';
  };
  addEventListener('resize', () => plot?.setSize({ width: $('plot').clientWidth, height: 230 }));
}
