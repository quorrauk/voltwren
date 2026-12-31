#include "talk.h"
int number = 0;
void setup() {
  Serial.begin(115200);
  startTalking("test");
}
void loop() {
  number = number + 1;
  sendMessage("number " + String(number));
  String got = nextMessage();
  if (got.startsWith("number ")) Serial.println("SELF-TEST OK");
  delay(200);
}
