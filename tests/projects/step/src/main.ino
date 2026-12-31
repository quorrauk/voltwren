#include "voltwren_step.h"
#line 1 "src/main.ino"
#include <Arduino.h>
const char WORD[] = "hello";
int count = 0;
float warm = 21.5;
String name = "wren";

int twice(int n) {
  if(_vw_on()){_vw_at(8);_vw_see(0,(long)n);_vw_go();}int answer = n * 2;
  if(_vw_on()){_vw_at(9);_vw_see(0,(long)n);_vw_see(1,(long)answer);_vw_go();}return answer;
}

void setup() {
  if(_vw_on()){_vw_at(13);_vw_go();}Serial.begin(115200);
  if(_vw_on()){_vw_at(14);_vw_go();}delay(200);
}

void loop() {
  if(_vw_on()){_vw_at(18);_vw_go();}for (int i = 0; i < 3; i++) {
    if(_vw_on()){_vw_at(19);_vw_see(2,(long)i);_vw_go();}count = twice(count) + 1;
    if(_vw_on()){_vw_at(20);_vw_see(2,(long)i);_vw_go();}warm += 0.5;
  }
  if(_vw_on()){_vw_at(22);_vw_go();}if (count == 63) Serial.println("SELF-TEST OK");
  if(_vw_on()){_vw_at(23);_vw_go();}delay(5);
}

void _vw_globals() {_vw_see(3,(long)count);_vw_see(4,(float)warm);_vw_see(5,name.c_str());}
