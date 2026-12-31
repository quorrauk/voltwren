/*
 * voltwren-esp32-sim: runs one ESP32 program and talks to its pins.
 *
 * This file replaces QEMU's system/main.c. It is a separate program from the
 * Voltwren app and, like QEMU, is licensed under GPL-2.0-or-later.
 *
 * It opens no network port. It reads one command per line on stdin:
 *   pin <gpio 0-39> <0|1>            drive an input pin
 *   adc <gpio 32-39> <0-4095>        set the raw reading of an analogue pin
 *   i2c <addr 3-119> <reg 0-255> <hex bytes>   set a pretend I2C device's data
 *   sonar <trig gpio> <echo gpio> <0-5000>     a distance sensor, that many mm from something
 *   serial <hex bytes>               type into the serial monitor
 *   quit
 * The ESP32's own serial output goes to stdout. Everything else goes to stderr,
 * one JSON object per line:
 *   {"e":"pin","gpio":2,"v":1}   {"e":"dir","gpio":2,"out":1}
 *   {"e":"pwm","gpio":2,"freq":5000,"duty":0.5}
 *   {"e":"i2cw","addr":60,"start":1,"hex":"00ae"}   bytes sent to one I2C device
 *   {"e":"leds","gpio":4,"hex":"ff0000"}            bytes sent to a colour LED strip
 *   {"e":"error","msg":"..."}
 */
#include "qemu/osdep.h"
#include "qemu-main.h"
#include "sysemu/sysemu.h"
#include "sysemu/runstate.h"
#include "hw/i2c/i2c.h"
#include "qemu/main-loop.h"
#include "qemu/timer.h"

typedef struct {
    void (*write_pin)(int pin, int value);
    void (*dir_pin)(int pin, int value);
    int (*i2c_event)(const uint8_t id, const uint8_t addr, const uint16_t event);
    uint8_t (*spi_event)(const uint8_t id, const uint16_t event);
    void (*uart_tx_event)(const uint8_t id, const uint8_t value);
    const short int *pinmap;
    void (*rmt_event)(const uint8_t channel, const uint32_t config0,
                      const uint32_t value);
} callbacks_t;

void qemu_picsimlab_register_callbacks(void *arg);
void qemu_picsimlab_set_apin(int chn, int value);
void qemu_picsimlab_set_pin(int pin, int value);
uint32_t *qemu_picsimlab_get_internals(int cfg);
void qemu_picsimlab_uart_receive(const int id, const uint8_t *buf, int size);

#define GPIOS 40
#define LINE_MAX_LEN 700

/* pinmap[0] is the count; entry n+1 is GPIO n. */
static short pinmap[GPIOS + 1];
static int last_out[GPIOS];

static struct {
    bool present;
    uint8_t reg[256];
    uint8_t ptr;
    bool want_ptr;
} dev[128];
static GMutex dev_lock;

static FILE *events;
static GMutex emit_lock;

/* One distance sensor. After a pulse on trig, echo goes high for 5.8 us per mm. */
static struct {
    int trig, echo, mm;
    int64_t rise, fall; /* simulated ns; 0 means no pulse is due */
    bool high;
    QEMUTimer *timer;
} sonar = { -1, -1 };

static void sonar_update(void *opaque)
{
    int64_t now = qemu_clock_get_ns(QEMU_CLOCK_VIRTUAL);
    bool high = sonar.rise && now >= sonar.rise && now < sonar.fall;
    if (high != sonar.high && sonar.echo >= 0) {
        sonar.high = high;
        qemu_picsimlab_set_pin(sonar.echo + 1, high);
    }
    if (sonar.rise && now >= sonar.fall) {
        sonar.rise = 0;
    } else if (sonar.rise) {
        timer_mod(sonar.timer, now < sonar.rise ? sonar.rise : sonar.fall);
    }
}

static void sonar_trig(int value)
{
    static int64_t went_high;
    int64_t now = qemu_clock_get_ns(QEMU_CLOCK_VIRTUAL);
    if (value) {
        went_high = now;
    } else if (now - went_high >= 8000 && !sonar.rise) {
        /* Nothing nearer than 4 m: the real sensor gives up after 38 ms. */
        int64_t us = sonar.mm > 4000 ? 38000 : sonar.mm * 58 / 10;
        sonar.rise = now + 460 * 1000;
        sonar.fall = sonar.rise + us * 1000;
        timer_mod(sonar.timer, sonar.rise);
    }
}

static void emit(const char *fmt, ...) G_GNUC_PRINTF(1, 2);
static void emit(const char *fmt, ...)
{
    va_list ap;
    va_start(ap, fmt);
    g_mutex_lock(&emit_lock);
    vfprintf(events, fmt, ap);
    fputc('\n', events);
    fflush(events);
    g_mutex_unlock(&emit_lock);
    va_end(ap);
}

static void emit_hex(const char *head, const uint8_t *b, int n)
{
    g_autoptr(GString) hex = g_string_sized_new(n * 2);
    for (int i = 0; i < n; i++) {
        g_string_append_printf(hex, "%02x", b[i]);
    }
    emit("%s\"hex\":\"%s\"}", head, hex->str);
}

/* What the ESP32 is writing to an I2C device, sent on in pieces. Guarded by dev_lock. */
static struct {
    int addr, n;
    bool start;
    uint8_t b[64];
} wire;

static void wire_flush(void)
{
    if (wire.n) {
        char head[64];
        snprintf(head, sizeof(head), "{\"e\":\"i2cw\",\"addr\":%d,\"start\":%d,",
                 wire.addr, wire.start);
        emit_hex(head, wire.b, wire.n);
    }
    wire.n = 0;
    wire.start = false;
}

static void on_pin(int pin, int value)
{
    int gpio = pin - 1;
    if (gpio < 0 || gpio >= GPIOS || last_out[gpio] == value) {
        return;
    }
    last_out[gpio] = value;
    if (gpio == sonar.trig) {
        sonar_trig(value);
    }
    emit("{\"e\":\"pin\",\"gpio\":%d,\"v\":%d}", gpio, value ? 1 : 0);
}

static void on_dir(int pin, int value)
{
    if (pin == -1 && value == -1) {
        /* The program is about to read its pins, so bring echo up to date. */
        sonar_update(NULL);
    } else if (pin >= 1 && pin <= GPIOS) {
        emit("{\"e\":\"dir\",\"gpio\":%d,\"out\":%d}", pin - 1, value ? 1 : 0);
    }
}

static int on_i2c(const uint8_t id, const uint8_t addr, const uint16_t event)
{
    int ret = 0;
    uint8_t a = addr & 0x7f;

    g_mutex_lock(&dev_lock);
    if (!dev[a].present) {
        ret = 1; /* nobody at this address: NACK */
    } else {
        switch (event & 0xff) {
        case I2C_START_SEND:
            wire_flush();
            wire.addr = a;
            wire.start = true;
            dev[a].want_ptr = true;
            break;
        case I2C_START_RECV:
        case I2C_FINISH:
            wire_flush();
            break;
        case I2C_NACK + 1: { /* the ESP32 wrote a byte */
            uint8_t b = event >> 8;
            if (dev[a].want_ptr) {
                dev[a].ptr = b;
                dev[a].want_ptr = false;
            } else {
                dev[a].reg[dev[a].ptr++] = b;
            }
            wire.b[wire.n++] = b;
            if (wire.n == sizeof(wire.b)) {
                wire_flush();
            }
            break;
        }
        case I2C_NACK + 2: /* the ESP32 reads a byte */
            ret = dev[a].reg[dev[a].ptr++];
            break;
        default:
            break;
        }
    }
    g_mutex_unlock(&dev_lock);
    return ret;
}

static uint8_t on_spi(const uint8_t id, const uint16_t event) { return 0; }
static void on_uart(const uint8_t id, const uint8_t value)
{
    if (id == 0) {
        putchar(value);
        if (value == '\n' || value == '\r' || value == ' ') {
            fflush(stdout);
        }
    }
}

/* Colour LED strips. The ESP32 sends each bit as one long and one short pulse. */
#define LED_BYTES 1024
static struct {
    uint8_t b[LED_BYTES];
    int bits;
    int64_t sim_ns, real_us;
} leds[8];
static GMutex leds_lock;

static void leds_flush(int c)
{
    const uint32_t *out_sel = qemu_picsimlab_get_internals(2);
    int n = leds[c].bits / 8;
    leds[c].bits = 0;
    for (int g = 0; n && g < GPIOS; g++) {
        if (pinmap[g + 1] >= 0 && (int)(out_sel[g] & 0x1ff) == 87 + c) { /* 87-94 are the RMT channels */
            char head[48];
            snprintf(head, sizeof(head), "{\"e\":\"leds\",\"gpio\":%d,", g);
            emit_hex(head, leds[c].b, n);
        }
    }
}

static void on_rmt(const uint8_t c, const uint32_t cfg, const uint32_t v)
{
    int high = v & 0x7fff, low = (v >> 16) & 0x7fff;
    int64_t now = qemu_clock_get_ns(QEMU_CLOCK_VIRTUAL);
    if (c >= 8 || !(v & 0x8000) || (v >> 31) || !high || !low) {
        return;
    }
    g_mutex_lock(&leds_lock);
    if (now - leds[c].sim_ns > 2000000) { /* a pause starts the strip again */
        leds_flush(c);
    }
    if (leds[c].bits < LED_BYTES * 8) {
        int i = leds[c].bits++;
        if (i % 8 == 0) {
            leds[c].b[i / 8] = 0;
        }
        leds[c].b[i / 8] |= (high > low) << (7 - i % 8);
    }
    leds[c].sim_ns = now;
    leds[c].real_us = g_get_monotonic_time();
    g_mutex_unlock(&leds_lock);
}

/* Reports finished LED strip messages, fading lights and sounds: which pin carries which PWM channel. */
static void *pwm_thread(void *arg)
{
    static uint32_t was_freq[GPIOS];
    static float was_duty[GPIOS];
    for (;;) {
        g_usleep(10000);
        g_mutex_lock(&leds_lock);
        for (int c = 0; c < 8; c++) {
            if (leds[c].bits && g_get_monotonic_time() - leds[c].real_us > 5000) {
                leds_flush(c);
            }
        }
        g_mutex_unlock(&leds_lock);
        const uint32_t *out_sel = qemu_picsimlab_get_internals(2);
        const uint32_t *conf0 = qemu_picsimlab_get_internals(4);
        const uint32_t *hz = qemu_picsimlab_get_internals(5);
        const float *percent = (const float *)qemu_picsimlab_get_internals(6);
        for (int g = 0; g < GPIOS; g++) {
            int ch = (int)(out_sel[g] & 0x1ff) - 71; /* 71-86 are the LEDC channels */
            uint32_t freq = 0;
            float duty = 0;
            if (pinmap[g + 1] >= 0 && ch >= 0 && ch < 16) {
                freq = hz[(conf0[ch] & 3) + (ch >= 8 ? 4 : 0)];
                duty = percent[ch] / 100;
            }
            if (freq != was_freq[g] || duty != was_duty[g]) {
                was_freq[g] = freq;
                was_duty[g] = duty;
                emit("{\"e\":\"pwm\",\"gpio\":%d,\"freq\":%u,\"duty\":%.4f}",
                     g, freq, duty);
            }
        }
    }
    return NULL;
}

/* Whole-string decimal in [lo, hi], or false. */
static bool num(const char *s, long lo, long hi, int *out)
{
    char *end;
    long v;
    if (!s || !g_ascii_isdigit(*s)) {
        return false;
    }
    errno = 0;
    v = strtol(s, &end, 10);
    if (errno || *end || v < lo || v > hi) {
        return false;
    }
    *out = v;
    return true;
}

static bool set_i2c(const char *addr, const char *reg, const char *hex)
{
    int a, r;
    size_t n = hex ? strlen(hex) : 0;
    if (!num(addr, 3, 119, &a) || !num(reg, 0, 255, &r) ||
        n == 0 || n % 2 || n / 2 > 256 - r) {
        return false;
    }
    for (size_t i = 0; i < n; i++) {
        if (!g_ascii_isxdigit(hex[i])) {
            return false;
        }
    }
    g_mutex_lock(&dev_lock);
    dev[a].present = true;
    for (size_t i = 0; i < n / 2; i++) {
        dev[a].reg[r + i] = g_ascii_xdigit_value(hex[2 * i]) << 4 |
                            g_ascii_xdigit_value(hex[2 * i + 1]);
    }
    g_mutex_unlock(&dev_lock);
    return true;
}

static bool type_serial(const char *hex)
{
    uint8_t b[256];
    size_t n = strlen(hex);
    if (n == 0 || n % 2 || n / 2 > sizeof(b)) {
        return false;
    }
    for (size_t i = 0; i < n; i++) {
        if (!g_ascii_isxdigit(hex[i])) {
            return false;
        }
    }
    for (size_t i = 0; i < n / 2; i++) {
        b[i] = g_ascii_xdigit_value(hex[2 * i]) << 4 |
               g_ascii_xdigit_value(hex[2 * i + 1]);
    }
    /* The ESP32 holds 128 bytes, so send them in small bites. */
    for (size_t i = 0; i < n / 2; i += 32) {
        bql_lock();
        qemu_picsimlab_uart_receive(0, b + i, MIN(32, n / 2 - i));
        bql_unlock();
        g_usleep(5000);
    }
    return true;
}

static bool run_command(char *line)
{
    /* GPIO 36-39 are ADC1 channels 0-3, 32-35 are channels 4-7. */
    char *w[5] = { 0 };
    int n = 0, a, b, mm;
    for (char *t = strtok(line, " "); t && n < 5; t = strtok(NULL, " ")) {
        w[n++] = t;
    }
    if (n == 3 && !strcmp(w[0], "pin") && num(w[1], 0, GPIOS - 1, &a) &&
        num(w[2], 0, 1, &b) && pinmap[a + 1] >= 0) {
        qemu_picsimlab_set_pin(a + 1, b);
        return true;
    }
    if (n == 3 && !strcmp(w[0], "adc") && num(w[1], 32, 39, &a) &&
        num(w[2], 0, 4095, &b)) {
        qemu_picsimlab_set_apin(a >= 36 ? a - 36 : a - 28, b);
        return true;
    }
    if (n == 4 && !strcmp(w[0], "i2c")) {
        return set_i2c(w[1], w[2], w[3]);
    }
    if (n == 4 && !strcmp(w[0], "sonar") && num(w[1], 0, GPIOS - 1, &a) &&
        num(w[2], 0, GPIOS - 1, &b) && num(w[3], 0, 5000, &mm) &&
        pinmap[a + 1] >= 0 && pinmap[b + 1] >= 0) {
        bql_lock();
        sonar.trig = a;
        sonar.echo = b;
        sonar.mm = mm;
        bql_unlock();
        return true;
    }
    if (n == 2 && !strcmp(w[0], "serial")) {
        return type_serial(w[1]);
    }
    return false;
}

static void *stdin_thread(void *arg)
{
    char line[LINE_MAX_LEN];
    while (fgets(line, sizeof(line), stdin)) {
        size_t n = strcspn(line, "\r\n");
        bool whole = line[n] != 0;
        line[n] = 0;
        if (!whole) { /* too long: drop the rest of it */
            int c;
            while ((c = getchar()) != '\n' && c != EOF) { }
            emit("{\"e\":\"error\",\"msg\":\"line too long\"}");
            continue;
        }
        if (!strcmp(line, "quit")) {
            break;
        }
        if (!run_command(line)) {
            emit("{\"e\":\"error\",\"msg\":\"bad command\"}");
        }
    }
    /* Told to stop, or the app that started us has gone. */
    qemu_system_shutdown_request(SHUTDOWN_CAUSE_HOST_QMP_QUIT);
    return NULL;
}

int qemu_default_main(void)
{
    int status = qemu_main_loop();
    qemu_cleanup(status);
    return status;
}
int (*qemu_main)(void) = qemu_default_main;

int main(int argc, char **argv)
{
    static const callbacks_t cb = {
        on_pin, on_dir, on_i2c, on_spi, on_uart, pinmap, on_rmt
    };
    g_autofree char *drive = NULL;

    if (argc != 3) {
        fprintf(stderr, "usage: voltwren-esp32-sim <flash image> <rom folder>\n");
        return 2;
    }
    if (strchr(argv[1], ',')) {
        fprintf(stderr, "the flash image path may not contain a comma\n");
        return 2;
    }
    events = stderr;
    pinmap[0] = GPIOS;
    for (int g = 0; g < GPIOS; g++) {
        /* 6-11 belong to the flash chip; 20, 24 and 28-31 do not exist. */
        bool no = (g >= 6 && g <= 11) || g == 20 || g == 24 ||
                  (g >= 28 && g <= 31);
        pinmap[g + 1] = no ? -1 : g;
        last_out[g] = -1;
    }
    qemu_picsimlab_register_callbacks((void *)&cb);

    drive = g_strdup_printf("file=%s,if=mtd,format=raw,snapshot=on", argv[1]);
    const char *args[] = {
        "voltwren-esp32-sim", "-M", "esp32-picsimlab", "-L", argv[2],
        "-drive", drive, "-display", "none", "-monitor", "none",
        "-serial", "null", "-nic", "none",
        "-global", "driver=timer.esp32.timg,property=wdt_disable,value=true",
        NULL
    };
    qemu_init(ARRAY_SIZE(args) - 1, (char **)args);
    sonar.timer = timer_new_ns(QEMU_CLOCK_VIRTUAL, sonar_update, NULL);
    g_thread_new("pwm", pwm_thread, NULL);
    g_thread_new("commands", stdin_thread, NULL);
    return qemu_main();
}
