// wireless.h: lets Voltwren send new code to this board over Wi-Fi.
// You don't need to change this file. main.ino uses it.
#pragma once
#include <Arduino.h>
#if __has_include("secrets.h")
#include "secrets.h"
#endif

// The simulator has no Wi-Fi, so there these two do nothing.
#if defined(WIFI_NAME) && defined(WIFI_PASSWORD) && defined(WIRELESS_PASSWORD) && !defined(VOLTWREN_SIMULATOR)
#include <ArduinoOTA.h>
#include <WiFi.h>

// Joins your Wi-Fi in the background. The rest of your program doesn't have to wait.
inline void startWireless(const char* name) {
  WiFi.mode(WIFI_STA);
  WiFi.setHostname(name);
  WiFi.setAutoReconnect(true);
  WiFi.begin(WIFI_NAME, WIFI_PASSWORD);
  ArduinoOTA.setHostname(name);
  ArduinoOTA.setPassword(WIRELESS_PASSWORD);
}
// Looks for new code. Call it often: a long delay() makes the board slow to answer.
inline void wirelessUpdates() {
  static bool ready = false;
  if (WiFi.status() != WL_CONNECTED) return;
  if (!ready) {
    ready = true;
    ArduinoOTA.begin();
    Serial.print("Wireless uploads are ready at ");
    Serial.println(WiFi.localIP());
  }
  ArduinoOTA.handle();
}
#else
inline void startWireless(const char*) {}
inline void wirelessUpdates() {}
#endif
