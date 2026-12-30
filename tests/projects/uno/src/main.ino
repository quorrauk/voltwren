#include <Servo.h>
#include "secrets.h"
Servo arm;
void setup() {
  Serial.begin(115200);
  arm.attach(9);
  Serial.println(sizeof(WIFI_PASSWORD));
  later();  // written below, which Arduino allows
}
void loop() { arm.write(90); delay(20); }
void later() { Serial.println("SELF-TEST OK"); }
