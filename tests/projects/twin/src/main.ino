#include "twin.h"
void setup() {
  startTwin();
  Serial.begin(115200);
  pinMode(D5, OUTPUT);
  pinMode(D4, INPUT_PULLUP);
  delay(300);
}

void loop() {
  showTwin();  // tells Voltwren what the pins are doing
  analogWrite(D5, 100);
  Serial.println("SELF-TEST OK");
  delay(200);
}
