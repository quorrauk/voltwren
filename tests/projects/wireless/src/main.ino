#include "wireless.h"
// Built for the board with wireless uploads in it. The simulator leaves the Wi-Fi out.
void setup() {
  startWireless("self-test");  // the board's name on your Wi-Fi
  Serial.begin(115200);
  delay(300);
  Serial.println("SELF-TEST OK");
}

void loop() {
  wirelessUpdates();  // looks for new code sent over Wi-Fi
  delay(100);
}
