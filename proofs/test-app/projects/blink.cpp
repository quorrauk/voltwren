// Blinks the light on the board and says hello once a second.
#include <Arduino.h>

#ifndef LED_BUILTIN
#define LED_BUILTIN 2  // most ESP32 dev boards
#endif

void setup() {
  pinMode(LED_BUILTIN, OUTPUT);
  Serial.begin(115200);
}

void loop() {
  digitalWrite(LED_BUILTIN, HIGH);
  delay(500);
  digitalWrite(LED_BUILTIN, LOW);
  delay(500);
  Serial.println("Voltwren says hello");
}
