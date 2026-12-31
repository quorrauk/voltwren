// Some of the projects that the installed app builds on Windows are made by the app's own code.
// After a change there, write them again with: UPDATE=1 npx vitest run tests/projects.test.ts
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { expect, it } from 'vitest';
import { TALK_H } from '../src/content/talk';
import { addWireless } from '../src/content/wireless';
import { withStops } from '../src/model/steps';
import type { Board } from '../src/model/types';

/** Says OK only after it has stopped, waited and gone on again, many times over. */
const STEP = `#include <Arduino.h>
const char WORD[] = "hello";
int count = 0;
float warm = 21.5;
String name = "wren";

int twice(int n) {
  int answer = n * 2;
  return answer;
}

void setup() {
  Serial.begin(115200);
  delay(200);
}

void loop() {
  for (int i = 0; i < 3; i++) {
    count = twice(count) + 1;
    warm += 0.5;
  }
  if (count == 63) Serial.println("SELF-TEST OK");
  delay(5);
}
`;
const WIRELESS = `// Built for the board with wireless uploads in it. The simulator leaves the Wi-Fi out.
void setup() {
  Serial.begin(115200);
  delay(300);
  Serial.println("SELF-TEST OK");
}

void loop() {
  delay(100);
}
`;
/** Runs on two boards at once. Each says OK when it has heard the other. */
const TALK = `#include "talk.h"
int number = 0;
void setup() {
  Serial.begin(115200);
  startTalking("test");
}
void loop() {
  number = number + 1;
  sendMessage("number " + String(number));
  String got = nextMessage();
  if (got.startsWith("number ")) Serial.println("SELF-TEST OK");
  delay(200);
}
`;
const project = (name: string, board: Board, files: Record<string, string>): Record<string, string> => ({
  'voltwren.json': `${JSON.stringify({ name, board, lang: 'cpp' })}\n`,
  'wiring.json': '{"parts": []}\n',
  ...Object.fromEntries(Object.entries(files).map(([n, t]) => [`src/${n}`, t])),
});

it.each([
  ['step', project('Self test step', 'esp32', withStops({ 'main.ino': STEP })!.files)],
  ['talk', project('Self test talk', 'xiao', { 'main.ino': TALK, 'talk.h': TALK_H })],
  ['wireless', project('Self test wireless', 'xiao', addWireless({ 'main.ino': WIRELESS }, 'self-test')!)],
])('keeps the "%s" project up to date', (dir, files) => {
  for (const [name, text] of Object.entries(files)) {
    const path = `tests/projects/${dir}/${name}`;
    if (process.env.UPDATE) { mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, text); }
    expect(readFileSync(path, 'utf8').replace(/\r/g, '')).toBe(text);
  }
});
