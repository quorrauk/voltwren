// twin.h: tells Voltwren what your real board's pins are doing, so the one on the screen can copy it.
// Voltwren writes this file from your pin list, and updates it when you upload. Don't change it.
// To stop using it, take startTwin() and showTwin() out of main.ino.
#pragma once
#include <Arduino.h>

struct _TwinPin { const char* name; int pin; char kind; int fade; int last; };
static _TwinPin _twinPins[] = {
  {"D5", D5, 'd', -1, -9999},
  {"D4", D4, 'd', -1, -9999},
  {nullptr, 0, 0, 0, 0}  // the end of the list
};

// Remembers how bright a faded pin is, because reading the pin would only say on or off.
inline void _twinFade(int pin, int value) {
  for (_TwinPin* p = _twinPins; p->name; p++) if (p->pin == pin) p->fade = value;
  analogWrite(pin, value);
}
#define analogWrite(pin, value) _twinFade(pin, value)

inline void startTwin() {
  Serial.begin(115200);
}
// Sends what has changed, up to 20 times a second, and everything once a second.
inline void showTwin() {
  static unsigned long sent = 0, all = 0;
  unsigned long now = millis();
  if (now - sent < 50) return;
  sent = now;
  bool every = now - all >= 1000;
  if (every) all = now;
  String line;
  for (_TwinPin* p = _twinPins; p->name; p++) {
    // Readings go as 0 to 1000, and brightness as 0 to 255.
    int value = p->kind == 'a' ? (int)(analogRead(p->pin) * 1000L / 4095) : p->fade >= 0 ? p->fade : digitalRead(p->pin);
    if (!every && abs(value - p->last) <= (p->kind == 'a' ? 8 : 0)) continue;
    p->last = value;
    if (line.length()) line += ',';
    line += p->name;
    line += p->kind == 'a' ? ':' : p->fade >= 0 ? '~' : '=';
    line += value;
  }
  if (line.length()) Serial.print("\x05" + line + "\x06");
}
