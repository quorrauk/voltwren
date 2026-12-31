#include <WiFi.h>
#include <Wire.h>
#include <Adafruit_NeoPixel.h>
#include "secrets.h"
// The simulator plays this on an original ESP32, with the pins moved.
Adafruit_NeoPixel strip(8, D6);
void setup() {
  Serial.begin(115200);
  pinMode(LED_BUILTIN, OUTPUT);
  digitalWrite(LED_BUILTIN, LOW);
#ifdef BOARD_HAS_PIN_REMAP
  bool ok = digitalPinToGPIONumber(LED_BUILTIN) != LED_BUILTIN;
#else
  bool ok = true;
#endif
  strip.begin();
  strip.fill(0x102030);
  strip.show();
  Wire.begin();  // on this board's own SDA and SCL
  Wire.beginTransmission(0x27);
  ok = ok && Wire.endTransmission() == 2;  // nobody there, and the wires work
  ok = ok && String(WIFI_PASSWORD) == "a\"b\\c";
  delay(300);
  Serial.println(ok ? "SELF-TEST OK" : "SELF-TEST BAD");
}
void loop() {
  if (millis() == 0) WiFi.begin("x", WIFI_PASSWORD);
  analogWrite(D10, 40);
  delay(100);
}
