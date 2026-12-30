// Exercises what a beginner's project uses: LED, button, dial, I2C sensor, PWM, sound, distance, typing.
#include <Arduino.h>
#include <Wire.h>

const int LED = 2, BUTTON = 4, DIAL = 34, DIMMER = 5, BUZZER = 18, TRIG = 26, ECHO = 27;
const int LM75 = 0x48;  // temperature sensor, two bytes, 1/256 of a degree
volatile int presses = 0;

void IRAM_ATTR onPress() { presses++; }

float readTemperature() {
  Wire.beginTransmission(LM75);
  Wire.write(0);
  if (Wire.endTransmission(false) != 0) return NAN;
  if (Wire.requestFrom(LM75, 2) != 2) return NAN;
  int16_t raw = Wire.read() << 8;
  raw |= Wire.read();
  return raw / 256.0;
}

int distance() {
  digitalWrite(TRIG, LOW);
  delayMicroseconds(2);
  digitalWrite(TRIG, HIGH);
  delayMicroseconds(10);
  digitalWrite(TRIG, LOW);
  return pulseIn(ECHO, HIGH, 40000) * 10 / 58;  // mm
}

void setup() {
  pinMode(TRIG, OUTPUT);
  pinMode(ECHO, INPUT);
  Serial.begin(115200);
  pinMode(LED, OUTPUT);
  pinMode(BUTTON, INPUT_PULLUP);
  attachInterrupt(digitalPinToInterrupt(BUTTON), onPress, FALLING);
  analogReadResolution(12);
  Wire.begin();
  analogWrite(DIMMER, 64);
  tone(BUZZER, 440);
  Serial.println("ready");
}

void loop() {
  static bool on = false;
  static int typed = 0;
  while (Serial.available()) typed += Serial.read();
  digitalWrite(LED, on = !on);
  Serial.printf("ms:%lu,temp:%.2f,dial:%d,button:%d,presses:%d,mm:%d,typed:%d\n", millis(),
                readTemperature(), analogRead(DIAL), digitalRead(BUTTON), presses, distance(), typed);
  delay(200);
}
