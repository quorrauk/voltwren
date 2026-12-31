#!/bin/sh
# Downloads the exact libraries the samples use, for the tests.
set -e
to="${LIBRARIES:-/tmp/voltwren-libraries}"
mkdir -p "$to"
while read -r repo tag; do
  dir="$to/$(basename "$repo")"
  [ -d "$dir" ] && continue
  mkdir "$dir"
  curl -fsSL "https://codeload.github.com/$repo/tar.gz/refs/tags/$tag" | tar xz -C "$dir" --strip-components=1
done <<END
arduino-libraries/Servo 1.2.2
adafruit/Adafruit_NeoPixel 1.15.6
adafruit/Adafruit_SSD1306 2.5.18
adafruit/Adafruit-GFX-Library 1.12.3
adafruit/Adafruit_BusIO 1.17.4
adafruit/Adafruit_MPU6050 2.2.9
adafruit/Adafruit_Sensor 1.2.0
END
