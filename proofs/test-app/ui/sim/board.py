# Stands in for the parts of MicroPython that touch an ESP32's pins.
def _install():
    import sys, time as real
    import _voltwren as vw

    class Module:
        pass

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

        def irq(self, *a, **k):
            raise NotImplementedError("the simulator can't do Pin.irq yet")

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

        def _need(self, addr):
            if not 0 <= addr < 128 or not vw.device(addr):
                raise OSError(19, "ENODEV")

        def scan(self):
            return [a for a in range(8, 120) if vw.device(a)]

        def readfrom_mem(self, addr, reg, n, *, addrsize=8):
            self._need(addr)
            return bytes(vw.reg(addr, reg + i) for i in range(n))

        def writeto_mem(self, addr, reg, buf, *, addrsize=8):
            self._need(addr)
            for i, b in enumerate(buf):
                vw.set_reg(addr, reg + i, b)

        def writeto(self, addr, buf, stop=True):
            self._need(addr)
            if buf:
                self._ptr = buf[0]
                self.writeto_mem(addr, buf[0], buf[1:])
            return len(buf)

        def readfrom(self, addr, n, stop=True):
            return self.readfrom_mem(addr, getattr(self, "_ptr", 0), n)

    machine = Module()
    for name, thing in (("Pin", Pin), ("ADC", ADC), ("PWM", PWM), ("I2C", I2C), ("SoftI2C", I2C)):
        setattr(machine, name, thing)
    machine.freq = lambda f=None: 240000000
    sys.modules["machine"] = machine

    clock = Module()
    for name in dir(real):
        if name[0] != "_":
            setattr(clock, name, getattr(real, name))
    clock.sleep = lambda s: vw.sleep(s * 1000)
    clock.sleep_ms = lambda ms: vw.sleep(ms)
    clock.sleep_us = lambda us: vw.sleep(us / 1000)
    sys.modules["time"] = sys.modules["utime"] = clock


_install()
del _install
