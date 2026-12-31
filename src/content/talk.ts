import { BOARDS } from '../model/boards';
import { strip } from '../model/code';
import type { Board, Meta, Part, Project } from '../model/types';
import { addCalls } from './calls';
import { starterProject, STARTERS } from './starters';

/** Lets ESP32 boards send each other short messages. Inside the simulator, Voltwren carries them. */
export const TALK_H = `// talk.h: lets your ESP32 boards send each other short messages. They don't need a router.
// You don't need to change this file. main.ino uses these three:
//   startTalking("my-props");      once in setup(). Boards with the same group name hear each other.
//   sendMessage("hello");          one line, up to 100 letters, to every board in the group.
//   String got = nextMessage();    the oldest message you haven't read, or "" if there is none.
// A message can get lost, and nobody tells you. If it matters, send it again until the other board answers.
// The messages aren't secret: anyone nearby with an ESP32 could read them or send their own.
#pragma once
#include <Arduino.h>
#if __has_include("secrets.h")
#include "secrets.h"
#endif

static String _talkGroup;

#ifdef VOLTWREN_SIMULATOR
// The simulator has no radio. Voltwren carries the messages through the serial line and hides them there.
inline void startTalking(const char* group) {
  _talkGroup = group;
  if (!Serial) Serial.begin(115200);
}
inline void sendMessage(const String& text) {
  Serial.print("\\x03" + _talkGroup + "|" + text.substring(0, 100) + "\\x04");
}
inline String nextMessage() {
  static unsigned long stuck = 0;
  while (Serial.available()) {
    if (Serial.peek() != 1) {  // something you typed. Your program gets a second to read it.
      if (!stuck) stuck = millis();
      if (millis() - stuck < 1000) return "";
      Serial.read();
      continue;
    }
    stuck = 0;
    Serial.read();
    String all = Serial.readStringUntil('\\n');
    if (all.startsWith(_talkGroup + "|")) return all.substring(_talkGroup.length() + 1);
  }
  stuck = 0;
  return "";
}
#else
#include <WiFi.h>
#include <esp_now.h>

struct _TalkMessage { char text[101]; };
static QueueHandle_t _talkQueue = nullptr;
static const uint8_t _talkAll[6] = {0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF};

// The radio calls this when a message arrives. Messages from other groups are dropped.
inline void _talkHeard(const esp_now_recv_info_t*, const uint8_t* data, int length) {
  int name = _talkGroup.length();
  if (length < name + 1 || length > name + 101 || data[name] != '|' || memcmp(data, _talkGroup.c_str(), name) != 0) return;
  _TalkMessage m = {};
  memcpy(m.text, data + name + 1, length - name - 1);
  xQueueSend(_talkQueue, &m, 0);
}
inline void startTalking(const char* group) {
  if (_talkQueue) return;
  _talkGroup = String(group).substring(0, 20);
  _talkQueue = xQueueCreate(10, sizeof(_TalkMessage));
  if (WiFi.getMode() == WIFI_OFF) WiFi.mode(WIFI_STA);
  if (esp_now_init() != ESP_OK) {
    Serial.println("The radio did not start.");
    return;
  }
  esp_now_register_recv_cb(_talkHeard);
  esp_now_peer_info_t all = {};
  memcpy(all.peer_addr, _talkAll, 6);
  esp_now_add_peer(&all);
}
inline void sendMessage(const String& text) {
  String all = _talkGroup + "|" + text.substring(0, 100);
  esp_now_send(_talkAll, (const uint8_t*)all.c_str(), all.length());
}
inline String nextMessage() {
  _TalkMessage m;
  if (_talkQueue && xQueueReceive(_talkQueue, &m, 0) == pdTRUE) return String(m.text);
  return "";
}
#endif
`;

/** Pulls the messages for the other board out of what a program prints. `rest` is a message that hasn't ended yet. */
export function takeMessages(text: string): { text: string; messages: string[]; rest: string } {
  const messages: string[] = [];
  let out = text.replace(/\x03([^\x03\x04\n]{0,200})\x04/g, (_, m: string) => (messages.push(m), ''));
  const open = out.lastIndexOf('\x03');
  let rest = '';
  if (open >= 0 && out.length - open < 200 && !out.slice(open).includes('\n')) {
    rest = out.slice(open);
    out = out.slice(0, open);
  }
  return { text: out, messages, rest };
}
/** How a message goes in to a simulated board. */
export const asInput = (message: string) => `\x01${message}\n`;

export const canTalk = (m: Meta) => BOARDS[m.board].family === 'esp32' && m.lang === 'cpp';
export const talks = (files: Record<string, string>) => files['talk.h'] !== undefined && /\b(sendMessage|nextMessage)\s*\(/.test(strip(files['main.ino'] ?? '', 'cpp'));
export const addTalk = (files: Record<string, string>) =>
  addCalls(files, { header: 'talk.h', text: TALK_H, setup: 'startTalking("my-props");  // use the same name on both boards', loop: 'String got = nextMessage();  // a message from the other board, or "" if there is none', sign: 'nextMessage' });

/** A button and a light for one of a pair. Press either button, and the other board's light comes on. */
export function pairProject(name: string, board: Board): Pick<Project, 'meta' | 'wiring' | 'files'> {
  const button = starterProject(STARTERS.find((s) => s.id === 'button')!, board).wiring.parts.find((x) => x.kind === 'button')!;
  const light = starterProject(STARTERS.find((s) => s.id === 'led')!, board, 'Red LED').wiring.parts.find((x) => x.kind === 'led')!;
  const parts: Part[] = [{ ...button, name: 'Button' }, { ...light, name: 'Light' }];
  return {
    meta: { name, board, lang: 'cpp', libs: [], maybePatent: false, lesson: null }, wiring: { parts },
    files: {
      'talk.h': TALK_H,
      'main.ino': `#include "talk.h"

const int BUTTON = ${button.pins.signal};  // joins the pin to GND when you press it
const int LIGHT = ${light.pins.signal};   // the LED's long leg, through its resistor

int before = HIGH;  // what the button was last time

void setup() {
  Serial.begin(115200);
  pinMode(BUTTON, INPUT_PULLUP);
  pinMode(LIGHT, OUTPUT);
  startTalking("my-props");  // use the same name on both boards
}

void loop() {
  // Tell the other board when the button changes.
  int now = digitalRead(BUTTON);
  if (now != before) {
    sendMessage(now == LOW ? "pressed" : "let go");
    before = now;
    delay(20);  // a real button's metal bounces for a moment
  }

  // Do what the other board says.
  String got = nextMessage();
  if (got == "pressed") {
    digitalWrite(LIGHT, HIGH);
  }
  if (got == "let go") {
    digitalWrite(LIGHT, LOW);
  }
  if (got != "") {
    Serial.println("Heard: " + got);
  }
  delay(5);
}
`,
    },
  };
}
