import { strip } from '../model/code';

/** Added to a project that takes uploads over Wi-Fi. */
export const WIRELESS_H = `// wireless.h: lets Voltwren send new code to this board over Wi-Fi.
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
`;

/** The name a board answers to on the network. */
export const boardAddress = (slug: string) => slug.replace(/[^a-z0-9-]/g, '-').replace(/^-+|-+$/g, '').slice(0, 32).replace(/-+$/, '') || 'voltwren';

/** Puts wireless uploads into a program, or gives null if it has no plain setup() and loop() to put them in. */
export function addWireless(files: Record<string, string>, name: string): Record<string, string> | null {
  let code = files['main.ino'] ?? '';
  if (/\bwirelessUpdates\s*\(/.test(strip(code, 'cpp'))) return { ...files, 'wireless.h': WIRELESS_H };
  for (const [part, line] of [['loop', '  wirelessUpdates();  // looks for new code sent over Wi-Fi'], ['setup', `  startWireless("${name}");  // the board's name on your Wi-Fi`]] as const) {
    const m = new RegExp(`\\bvoid\\s+${part}\\s*\\(\\s*(?:void)?\\s*\\)\\s*\\{`).exec(strip(code, 'cpp'));
    if (!m) return null;
    const at = m.index + m[0].length;
    // Anything else on that line moves to the next one.
    const rest = code.slice(at);
    code = `${code.slice(0, at)}\n${line}${/^[ \t]*(\n|$)/.test(rest) ? '' : '\n  '}${rest.replace(/^[ \t]+(?=\S)/, '')}`;
  }
  return { ...files, 'main.ino': `#include "wireless.h"\n${code}`, 'wireless.h': WIRELESS_H };
}
export const isWireless = (files: Record<string, string>) => files['wireless.h'] !== undefined && /\bwirelessUpdates\s*\(/.test(strip(files['main.ino'] ?? '', 'cpp'));
