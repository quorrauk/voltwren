#include "secrets.h"
void setup() {
  Serial.begin(115200);
  pinMode(LED_BUILTIN, OUTPUT);
  Serial.println(sizeof(WIFI_PASSWORD));
}
void loop() { analogWrite(9, analogRead(A0) / 4); delay(20); }
