// Exercises what a beginner's project uses: LED, button, dial, I2C sensor, PWM, sound, distance, typing, an LED strip, a screen.
#include <Arduino.h>
#include <Wire.h>

const int LED = 2, BUTTON = 4, DIAL = 34, DIMMER = 5, BUZZER = 18, TRIG = 26, ECHO = 27, STRIP = 13;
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

#if ESP_ARDUINO_VERSION_MAJOR < 3
rmt_obj_t *old;
#endif
// Ten colour lights, sent the way the usual libraries do it. Light n gets the bytes n, 100 + n, 200 + n.
void strip() {
  static rmt_data_t bits[240];
  for (int i = 0; i < 240; i++) {
    int light = i / 24, part = i / 8 % 3, value = part * 100 + light;
    bool one = value >> (7 - i % 8) & 1;
    bits[i].level0 = 1;
    bits[i].duration0 = one ? 8 : 4;
    bits[i].level1 = 0;
    bits[i].duration1 = one ? 4 : 8;
  }
#if ESP_ARDUINO_VERSION_MAJOR >= 3
  rmtWrite(STRIP, bits, 240, RMT_WAIT_FOR_EVER);
#else
  rmtWriteBlocking(old, bits, 240);
#endif
}

// A screen gets longer messages than a sensor does.
void screen() {
  Wire.beginTransmission(0x3C);
  Wire.write(0x40);
  for (int i = 1; i < 100; i++) Wire.write(i);
  Wire.endTransmission();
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
#if ESP_ARDUINO_VERSION_MAJOR >= 3
  rmtInit(STRIP, RMT_TX_MODE, RMT_MEM_NUM_BLOCKS_1, 10000000);
#else
  old = rmtInit(STRIP, RMT_TX_MODE, RMT_MEM_64);
  rmtSetTick(old, 100);
#endif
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
  strip();
  screen();
  delay(200);
}
