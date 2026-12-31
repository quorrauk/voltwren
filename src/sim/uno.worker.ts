import { Uno, testUno } from './uno';
import type { Inputs, Step } from './types';

type In = { t: 'start'; hex: string; inputs: Inputs; paused: boolean } | { t: 'pause'; on: boolean } | { t: 'inputs'; inputs: Inputs } | { t: 'type'; text: string } | { t: 'test'; hex: string; steps: Step[]; ms: number };
let uno: Uno | null = null;

self.onmessage = ({ data }: MessageEvent<In>) => {
  try {
    if (data.t === 'test') postMessage({ t: 'tested', run: testUno(data.hex, data.steps, data.ms) });
    else if (data.t === 'inputs') uno?.set(data.inputs);
    else if (data.t === 'type') uno?.type(data.text);
    else if (data.t === 'pause') uno?.pause(data.on);
    else {
      const board = (uno = new Uno(data.hex));
      board.set(data.inputs);
      if (data.paused) board.pause(true);
      let stopped: string | null = null;
      board.onStop = (raw) => (stopped = raw);
      let bytes: number[] = [];
      let dropped = 0;
      board.onSerial = (b) => (bytes.length < 20_000 ? bytes.push(b) : dropped++);
      const letters = new TextDecoder();
      const began = performance.now();
      let skipped = 0;
      postMessage({ t: 'started' });
      const turn = () => {
        const due = performance.now() - began - skipped - board.ms;
        // If this computer can't keep up, let simulated time fall behind rather than freeze.
        if (due > 100) skipped += due - 100;
        if (due > 0) board.run(Math.min(due, 100));
        const text = letters.decode(new Uint8Array(bytes), { stream: true }) + (dropped ? `\n(${dropped} letters skipped: the program prints too fast)\n` : '');
        postMessage({ t: 'state', ms: board.ms, pins: board.pins(), shown: board.shown(), text });
        if (stopped !== null) postMessage({ t: 'at', raw: stopped });
        stopped = null;
        bytes = [];
        dropped = 0;
        setTimeout(turn, 16);
      };
      turn();
    }
  } catch (e) {
    postMessage({ t: 'error', message: e instanceof Error ? e.message : String(e) });
  }
};
