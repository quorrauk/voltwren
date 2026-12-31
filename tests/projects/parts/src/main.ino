#include <Adafruit_MPU6050.h>
#include <Adafruit_NeoPixel.h>
#include <Adafruit_SSD1306.h>
Adafruit_NeoPixel strip(8, 6);
Adafruit_SSD1306 screen(128, 64);
Adafruit_MPU6050 sensor;
void setup() {
  strip.begin();
  screen.begin(SSD1306_SWITCHCAPVCC, 0x3C);
  sensor.begin();
}
void loop() { strip.show(); delay(20); }
