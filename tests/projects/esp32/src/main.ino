#include <WiFi.h>
#include "secrets.h"
void setup() {
  Serial.begin(115200);
  pinMode(2, OUTPUT);
  if (String(WIFI_PASSWORD) == "a\"b\\c") Serial.println("SELF-TEST OK");
}
void loop() {
  if (millis() == 0) WiFi.begin("x", WIFI_PASSWORD);
  digitalWrite(2, !digitalRead(2));
  delay(100);
}
