"""Runs a compiled ESP32 program in the simulator and checks the pins respond.

usage: check.py <simulator> <rom folder> <flash image>
"""
import json, queue, re, subprocess, sys, threading, time

sim, roms, image = sys.argv[1:4]
p = subprocess.Popen([sim, image, roms], stdin=subprocess.PIPE,
                     stdout=subprocess.PIPE, stderr=subprocess.PIPE)
serial, events, log = queue.Queue(), [], []
start = time.time()

def read_serial():
    for raw in p.stdout:
        line = raw.decode("utf-8", "replace").strip()
        log.append(line)
        m = re.match(r"ms:(\d+),temp:([\d.nan-]+),dial:(\d+),button:(\d),presses:(\d+),mm:(\d+),typed:(\d+)$", line)
        if m:
            serial.put((time.time(), int(m[1]), float(m[2]), *map(int, m.groups()[2:])))

def read_events():
    for raw in p.stderr:
        try:
            events.append((time.time(), json.loads(raw)))
        except ValueError:
            log.append("stderr: " + raw.decode("utf-8", "replace").strip())

for f in (read_serial, read_events):
    threading.Thread(target=f, daemon=True).start()

def send(*lines):
    p.stdin.write(("\n".join(lines) + "\n").encode()); p.stdin.flush()

def reading(settle=1.0, wait=40):
    """The latest reading after the change has had time to take effect."""
    time.sleep(settle)
    while not serial.empty():
        serial.get()
    return serial.get(timeout=wait)

results = []
def check(name, ok, detail=""):
    results.append(ok)
    print(("PASS " if ok else "FAIL ") + name, detail, flush=True)

try:
    send("pin 4 1")
    first = serial.get(timeout=90)
    check("program starts", True, f"first reading after {first[0]-start:.1f} s")
    r = reading()
    check("missing I2C sensor is reported as missing", r[2] != r[2], str(r[2]))
    send("i2c 72 0 1780")
    r = reading(); check("I2C temperature 23.5", r[2] == 23.5, str(r[2]))
    send("i2c 72 0 F600")
    r = reading(); check("I2C temperature -10", r[2] == -10, str(r[2]))
    for v in (0, 1000, 2048, 4095):
        send(f"adc 34 {v}")
        r = reading(); check(f"dial at {v}", abs(r[3] - v) <= 8, str(r[3]))
    for mm in (50, 200, 1500):
        send(f"sonar 26 27 {mm}")
        got = sorted(reading(0.3)[6] for _ in range(3))[1]  # the middle of three: a busy computer adds small delays
        check(f"distance {mm} mm", abs(got - mm) <= max(5, mm * 0.02), str(got))
    send("serial 4142")
    r = reading(); check("typed letters arrive", r[7] == 65 + 66, str(r[7]))
    send("i2c 60 0 00")
    reading()
    want = "".join(f"{b:02x}" for n in range(10) for b in (n, 100 + n, 200 + n))
    leds = [e["hex"] for _, e in events if e.get("e") == "leds" and e["gpio"] == 13]
    check("an LED strip gets every colour", want in leds, str(leds[-2:]))
    sent = [e for _, e in list(events) if e.get("e") == "i2cw" and e["addr"] == 60]
    whole = "40" + "".join(f"{b:02x}" for b in range(1, 100))
    check("a screen gets a long message whole", whole in "".join(e["hex"] for e in sent) and any(e["start"] and e["hex"].startswith("4001") for e in sent), str(sent[-3:]))
    pwm = {e["gpio"]: e for _, e in events if e.get("e") == "pwm"}
    check("dimmed light is reported", abs(pwm.get(5, {}).get("duty", 0) - 64 / 255) < 0.02, str(pwm.get(5)))
    check("sound is reported", abs(pwm.get(18, {}).get("freq", 0) - 440) <= 3, str(pwm.get(18)))
    before = reading()[5]
    check("button up reads 1", reading()[4] == 1)
    send("pin 4 0"); r = reading()
    check("button down reads 0", r[4] == 0)
    check("press interrupt fired once", r[5] == before + 1, f"{before} -> {r[5]}")
    send("pin 4 1")
    led = [e for e in events if e[1].get("e") == "pin" and e[1]["gpio"] == 2]
    check("LED pin blinks", len(led) > 10, f"{len(led)} changes")
    a, t0 = reading(), time.time(); time.sleep(8); b = reading()
    rate = (b[1] - a[1]) / 1000 / (b[0] - a[0])
    check("runs near real speed", 0.8 < rate < 1.2, f"{rate:.2f} simulated seconds per second")
    n = len(events)
    send("pin 99 1", "adc 34 5000", "i2c 72 250 " + "00" * 20, "rm -rf /", "sonar 26 6 10", "serial 4", "x" * 5000, "pin 4 1")
    time.sleep(1)
    errs = [e for e in events[n:] if e[1].get("e") == "error"]
    check("bad commands are refused", len(errs) == 7, f"{len(errs)} of 7")
    send("quit"); p.wait(timeout=10)
    check("stops when told", p.returncode == 0, str(p.returncode))
except Exception as e:
    check("no crash", False, repr(e))
finally:
    if p.poll() is None:
        p.kill()
if not all(results):
    print("\n".join(log[-60:]))
    print(events[-20:])
sys.exit(not all(results))
