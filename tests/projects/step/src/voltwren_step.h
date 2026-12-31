// Voltwren adds this for "Step" in the simulator. It never goes on a real board.
#pragma once
#include <Arduino.h>
void _vw_globals();
#ifdef __AVR__
static inline bool _vw_on() { return GPIOR0 & 1; }
static inline void _vw_out(char c) { GPIOR2 = c; }
static inline void _vw_wait() {}
#else
#include "driver/gpio.h"
#include "esp_rom_sys.h"
static inline bool _vw_on() {
  static bool ready = false;
  if (!ready) {
    ready = true;
    gpio_set_direction((gpio_num_t)37, GPIO_MODE_INPUT);
    gpio_set_direction((gpio_num_t)38, GPIO_MODE_INPUT);
  }
  return !gpio_get_level((gpio_num_t)37);
}
static inline void _vw_out(char c) { esp_rom_printf("%c", c); }
static int _vw_was;
static inline void _vw_wait() {
  while (gpio_get_level((gpio_num_t)38) == _vw_was && _vw_on()) vTaskDelay(1);
}
#endif
__attribute__((noinline, unused)) static void _vw_hex(unsigned long v, byte n) {
  while (n--) _vw_out("0123456789abcdef"[(v >> (4 * n)) & 15]);
}
__attribute__((noinline, unused)) static void _vw_num(byte id, char kind, unsigned long v) {
  _vw_out(',');
  _vw_hex(id, 2);
  _vw_out(kind);
  _vw_hex(v, 8);
}
__attribute__((unused)) static void _vw_see(byte id, long v) { _vw_num(id, 'i', (unsigned long)v); }
__attribute__((unused)) static void _vw_see(byte id, unsigned long v) { _vw_num(id, 'u', v); }
__attribute__((unused)) static void _vw_see(byte id, bool v) { _vw_num(id, 'b', v); }
__attribute__((unused)) static void _vw_see(byte id, char v) { _vw_num(id, 'c', (byte)v); }
__attribute__((unused)) static void _vw_see(byte id, float v) {
  uint32_t bits;
  memcpy(&bits, &v, 4);
  _vw_num(id, 'f', bits);
}
__attribute__((noinline, unused)) static void _vw_see(byte id, const char* v) {
  _vw_out(',');
  _vw_hex(id, 2);
  _vw_out('s');
  for (byte i = 0; v && v[i] && i < 40; i++) _vw_hex((byte)v[i], 2);
}
template <class T, unsigned N> static void _vw_list(byte id, const T (&v)[N]) {
  for (byte i = 0; i < N && i < 8; i++) _vw_see(id, (float)v[i]);
}
__attribute__((unused)) static void _vw_at(unsigned long place) {
  _vw_out(1);
  _vw_hex(place, 8);
  _vw_globals();
}
__attribute__((unused)) static void _vw_go() {
#ifndef __AVR__
  _vw_was = gpio_get_level((gpio_num_t)38);
#endif
  _vw_out(2);
  _vw_wait();
}
