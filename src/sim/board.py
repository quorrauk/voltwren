# Stands in for the parts of MicroPython that touch an ESP32's pins.
def _install():
    import sys, time as real
    import _voltwren as vw

    class Module:
        pass

    # Pins with an interrupt: [pin, handler, trigger, last level]. Checked while the program sleeps.
    watched = {}

    def check_interrupts():
        for w in list(watched.values()):
            now = vw.level(w[0]._id)
            if now != w[3]:
                w[3] = now
                if w[2] & (1 if now else 2):
                    w[1](w[0])

    def sleep_ms(ms):
        if ms < 0:
            raise ValueError("sleep needs a number that isn't below zero")
        while watched and ms > 5:
            vw.sleep(5)
            ms -= 5
            check_interrupts()
        vw.sleep(ms)
        if watched:
            check_interrupts()

    FLASH = (6, 7, 8, 9, 10, 11)
    MISSING = (20, 24, 28, 29, 30, 31)

    class Pin:
        IN = 1
        OUT = 3
        OPEN_DRAIN = 7
        PULL_DOWN = 1
        PULL_UP = 2
        IRQ_RISING = 1
        IRQ_FALLING = 2

        def __init__(self, id, mode=-1, pull=-1, *, value=None):
            if isinstance(id, Pin):
                id = id._id
            if not isinstance(id, int) or not 0 <= id < 40 or id in MISSING:
                raise ValueError("invalid pin")
            if id in FLASH:
                raise ValueError("GPIO %d runs the ESP32's own memory chip, so it can't be used" % id)
            self._id = id
            self._mode = mode
            self._out = 0
            self.init(mode, pull, value=value)

        def init(self, mode=-1, pull=-1, *, value=None):
            if mode in (Pin.OUT, Pin.OPEN_DRAIN) and self._id >= 34:
                raise ValueError("GPIO %d can only be an input" % self._id)
            if mode != -1:
                self._mode = mode
                vw.mode(self._id, mode, pull)
            if value is not None:
                self.value(value)

        def value(self, v=None):
            if v is None:
                return self._out if self._mode == Pin.OUT else vw.level(self._id)
            self._out = 1 if v else 0
            if self._mode in (Pin.OUT, Pin.OPEN_DRAIN):
                vw.out(self._id, self._out)

        __call__ = value

        def on(self):
            self.value(1)

        def off(self):
            self.value(0)

        def irq(self, handler=None, trigger=3, **k):
            if handler is None:
                watched.pop(self._id, None)
            else:
                watched[self._id] = [self, handler, trigger, vw.level(self._id)]

        def __repr__(self):
            return "Pin(%d)" % self._id

    class ADC:
        ATTN_0DB = 0
        ATTN_2_5DB = 1
        ATTN_6DB = 2
        ATTN_11DB = 3
        WIDTH_12BIT = 3

        def __init__(self, pin, *, atten=3):
            self._id = Pin(pin)._id
            if self._id not in (0, 2, 4, 12, 13, 14, 15, 25, 26, 27, 32, 33, 34, 35, 36, 37, 38, 39):
                raise ValueError("GPIO %d can't read an analogue sensor" % self._id)

        def atten(self, a):
            pass

        def width(self, w):
            pass

        def read(self):
            return vw.analog(self._id)

        def read_u16(self):
            v = vw.analog(self._id)
            return v << 4 | v >> 8

        def read_uv(self):
            return vw.analog(self._id) * 3300000 // 4095

    class PWM:
        def __init__(self, pin, freq=5000, duty=None, *, duty_u16=None):
            self._id = Pin(pin, Pin.OUT)._id
            self._freq = freq
            self._duty = 32768
            if duty is not None:
                self._duty = duty * 65535 // 1023
            if duty_u16 is not None:
                self._duty = duty_u16
            self._send()

        def _send(self):
            vw.pwm(self._id, self._freq, self._duty)

        def freq(self, f=None):
            if f is None:
                return self._freq
            if not 1 <= f <= 40000000:
                raise ValueError("frequency must be from 1Hz to 40MHz")
            self._freq = f
            self._send()

        def duty_u16(self, d=None):
            if d is None:
                return self._duty
            if not 0 <= d <= 65535:
                raise ValueError("duty_u16 must be from 0 to 65535")
            self._duty = d
            self._send()

        def duty(self, d=None):
            if d is None:
                return self._duty * 1023 // 65535
            self.duty_u16(d * 65535 // 1023)

        def deinit(self):
            self._duty = 0
            self._send()

    class I2C:
        def __init__(self, id=0, *, scl=None, sda=None, freq=400000):
            pass

        def _start(self, addr, writing):
            if not 0 <= addr < 128 or not vw.start(addr, writing):
                raise OSError(19, "ENODEV")

        def scan(self):
            return [a for a in range(8, 120) if vw.start(a, False)]

        def readfrom_mem(self, addr, reg, n, *, addrsize=8):
            self.writeto(addr, bytes((reg,)))
            return self.readfrom(addr, n)

        def readfrom_mem_into(self, addr, reg, buf, *, addrsize=8):
            buf[:] = self.readfrom_mem(addr, reg, len(buf))

        def writeto_mem(self, addr, reg, buf, *, addrsize=8):
            self.writeto(addr, bytes((reg,)) + bytes(buf))

        def writeto(self, addr, buf, stop=True):
            return self.writevto(addr, (buf,))

        def writevto(self, addr, bufs, stop=True):
            self._start(addr, True)
            n = 0
            for buf in bufs:
                for b in bytes(buf):
                    vw.send(b)
                    n += 1
            return n

        def readfrom(self, addr, n, stop=True):
            self._start(addr, False)
            return bytes(vw.take() for _ in range(n))

        def readfrom_into(self, addr, buf, stop=True):
            buf[:] = self.readfrom(addr, len(buf))

    class NeoPixel:
        ORDER = (1, 0, 2, 3)

        def __init__(self, pin, n, bpp=3, timing=1):
            self.pin = pin
            self.n = n
            self.bpp = bpp
            self.buf = bytearray(n * bpp)
            pin.init(Pin.OUT)

        def __len__(self):
            return self.n

        def _at(self, i):
            if not -self.n <= i < self.n:
                raise IndexError("the strip has %d lights, numbered from 0" % self.n)
            return i % self.n * self.bpp

        def __setitem__(self, i, colour):
            at = self._at(i)
            for k in range(self.bpp):
                self.buf[at + self.ORDER[k]] = colour[k]

        def __getitem__(self, i):
            at = self._at(i)
            return tuple(self.buf[at + self.ORDER[k]] for k in range(self.bpp))

        def fill(self, colour):
            for i in range(self.n):
                self[i] = colour

        def write(self):
            sent = self.buf if self.bpp == 3 else bytes(b for i, b in enumerate(self.buf) if i % self.bpp < 3)
            vw.strip(self.pin._id, "".join("%02x" % b for b in sent))

    strip = Module()
    strip.NeoPixel = NeoPixel
    sys.modules["neopixel"] = strip

    machine = Module()
    for name, thing in (("Pin", Pin), ("ADC", ADC), ("PWM", PWM), ("I2C", I2C), ("SoftI2C", I2C)):
        setattr(machine, name, thing)
    machine.freq = lambda f=None: 240000000

    def time_pulse_us(pin, level, timeout=1000000):
        return vw.pulse(pin._id, level, timeout)

    def reset():
        raise SystemExit("the program asked to restart")

    machine.time_pulse_us = time_pulse_us
    machine.reset = reset
    sys.modules["machine"] = machine

    clock = Module()
    for name in dir(real):
        if name[0] != "_":
            setattr(clock, name, getattr(real, name))
    clock.sleep = lambda s: sleep_ms(s * 1000)
    clock.sleep_ms = sleep_ms
    clock.sleep_us = lambda us: vw.sleep(us / 1000)
    clock.ticks_ms = lambda: int(vw.now()) & 0x3FFFFFFF
    clock.ticks_us = lambda: int(vw.now() * 1000) & 0x3FFFFFFF
    clock.ticks_cpu = clock.ticks_us
    clock.ticks_add = lambda t, d: (t + d) & 0x3FFFFFFF
    clock.ticks_diff = lambda a, b: ((a - b + 0x20000000) & 0x3FFFFFFF) - 0x20000000
    clock.time = lambda: int(vw.now() / 1000)
    sys.modules["time"] = sys.modules["utime"] = clock

    import builtins

    def typed(prompt=""):
        if prompt:
            print(prompt)
        return vw.typed()

    builtins.input = typed

    # Pause and step: the copy of the program that has stops in it calls this before each line.
    ours = set(globals())

    def stop(line, *inside):
        if not vw.paused():
            return
        seen = []

        def add(name, v):
            if v is None or isinstance(v, (int, float, str, bool, list, tuple, dict, bytes)):
                seen.append(name + "\x1f" + repr(v)[:80])

        for name, get in inside:
            try:
                add(name, get())
            except NameError:
                pass
        for name, v in globals().items():
            if name not in ours and name[0] != "_":
                add(name, v)
        vw.stop(line, "\x1e".join(seen))

    builtins._vw = stop


_install()
del _install
