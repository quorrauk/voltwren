// talk.h: lets your ESP32 boards send each other short messages. They don't need a router.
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
  Serial.print("\x03" + _talkGroup + "|" + text.substring(0, 100) + "\x04");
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
    String all = Serial.readStringUntil('\n');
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
