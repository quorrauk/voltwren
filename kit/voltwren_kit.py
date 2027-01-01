"""The only way Voltwren starts its Python tools. Each action is a fixed, named job.

Libraries come from strangers, so this file closes the three doors PlatformIO leaves open to them:
  * a library can ask for a command to run right after it is downloaded (refused here),
  * a library can pull in another one from any web address (refused here),
  * a library can add a script to the build, or settings that can run a command
    (reported by `scripts`, so the app can ask first).
"""
import hashlib
import json
import os
import re
import shlex
import sys

HERE = os.path.dirname(os.path.abspath(__file__))


def guard_libraries():
    from platformio.package.exception import PackageException
    from platformio.package.manager.library import LibraryPackageManager

    real_install = LibraryPackageManager._install

    def no_script(self, pkg, event):
        return None

    def registry_only(self, spec, *args, **kwargs):
        spec = self.ensure_spec(spec)
        if spec.external:
            raise PackageException("Refused: a library asked for code from outside the PlatformIO registry")
        return real_install(self, spec, *args, **kwargs)

    # Fail loudly if a new PlatformIO renames what we guard.
    if not callable(getattr(LibraryPackageManager, "call_pkg_script", None)):
        raise SystemExit("Voltwren does not know this version of PlatformIO")
    LibraryPackageManager.call_pkg_script = no_script
    LibraryPackageManager._install = registry_only


def platformio(args):
    guard_libraries()
    from platformio.__main__ import main

    sys.argv = ["platformio"] + args
    return main(sys.argv)


def libraries(project, env):
    root = os.path.join(project, ".pio", "libdeps", env)
    if not os.path.isdir(root):
        return
    for name in sorted(os.listdir(root)):
        folder = os.path.join(root, name)
        if os.path.isdir(folder):
            yield name, folder


def manifest(folder):
    for name in ("library.json", ".piopm"):
        path = os.path.join(folder, name)
        if os.path.isfile(path):
            with open(path, encoding="utf-8", errors="replace") as f:
                try:
                    data = json.load(f)
                except ValueError:
                    data = {}
            if isinstance(data, dict) and name == "library.json":
                return data
    return {}


# Compiler settings that can't start a program on this computer. Others can: "!command" runs one,
# "${...}" is read as Python, and -B, -wrapper, -specs and -fplugin make the compiler load other programs.
SAFE_FLAG = re.compile(
    r"-D\w+(=[\w.,:/+-]*)?|-U\w+|-I[\w./+-]*|-L[\w./+-]*|-l[\w.+-]+|-W[\w=+-]*|-O[0-3sgz]?|-g[0-3]?"
    r"|-std=[\w+]+|-f[a-z][\w-]*|-m[a-z][\w=-]*|[\w][\w./+-]*")
# These characters mean something to Windows' command line or to the build tool. No real library file needs them.
UNSAFE_NAME = re.compile(r"[$&|;^%\"<>`!\x00-\x1f]")
JUST_TEXT = ("description", "keywords", "authors", "repository", "homepage", "examples", "license", "export")


def flags_in(value):
    for item in value if isinstance(value, list) else [value]:
        try:
            yield from shlex.split(str(item))
        except ValueError:
            yield str(item)


def strings_in(value):
    if isinstance(value, dict):
        for k, v in value.items():
            yield str(k)
            yield from strings_in(v)
    elif isinstance(value, list):
        for v in value:
            yield from strings_in(v)
    elif isinstance(value, str):
        yield value


def odd_settings(folder):
    """Settings in a library's own description files that could run something here."""
    found = []
    for name in ("library.json", "module.json", "mbed_lib.json"):
        path = os.path.join(folder, name)
        if not os.path.isfile(path):
            continue
        with open(path, encoding="utf-8", errors="replace") as f:
            data = json.load(f)  # a damaged file stops the check, and with it the build
        if not isinstance(data, dict):
            raise ValueError(name + " is damaged")
        build = data.get("build") if isinstance(data.get("build"), dict) else {}
        for key in ("flags", "unflags"):
            found += [f"{key}: {x}" for x in flags_in(build.get(key) or []) if not SAFE_FLAG.fullmatch(x)]
        rest = {k: v for k, v in data.items() if k not in JUST_TEXT}
        found += [f"{name}: {x}" for x in strings_in(rest) if "$" in x]
    path = os.path.join(folder, "library.properties")
    if os.path.isfile(path):
        with open(path, encoding="utf-8", errors="replace") as f:
            for line in f:
                key, _, value = line.partition("=")
                key = key.strip().lower()
                if key == "ldflags":
                    found += [f"ldflags: {x}" for x in flags_in(value.strip()) if not SAFE_FLAG.fullmatch(x)]
                elif "$" in value and key not in ("author", "maintainer", "sentence", "paragraph", "url", "category"):
                    found.append(line.strip())
    return sorted(set(found))


def unsafe_name(folder):
    for _, dirs, files in os.walk(folder):
        for n in dirs + files:
            if UNSAFE_NAME.search(n):
                return n
    return None


def scripts(project, env):
    """Lists what each library would run while building, one JSON object per line. No fingerprint means refuse."""
    for name, folder in libraries(project, env):
        bad = unsafe_name(folder)
        if bad or UNSAFE_NAME.search(name):
            print("@script " + json.dumps({"lib": name, "sha": "", "text": f"A file has an unsafe name: {bad or name}"}))
            continue
        text, inside = "", True
        build = manifest(folder).get("build")
        wanted = build.get("extraScript") if isinstance(build, dict) else None
        if wanted:
            path = os.path.realpath(os.path.join(folder, str(wanted)))
            inside = path.startswith(os.path.realpath(folder) + os.sep) and os.path.isfile(path)
            if inside:
                with open(path, "rb") as f:
                    raw = f.read(1_000_000)
                text = raw.decode("utf-8", "replace")
                if text.encode("utf-8", "replace") != raw:  # show exactly what would run, or refuse
                    inside = False
        odd = odd_settings(folder)
        if odd:
            text = "# Settings that can run commands:\n" + "".join(f"#   {x}\n" for x in odd) + text
        if not wanted and not odd:
            continue
        print("@script " + json.dumps({
            "lib": name,
            "sha": hashlib.sha256(text.encode("utf-8", "replace")).hexdigest() if inside else "",
            "text": text if inside else "This script can't be shown, so it can't be allowed.",
        }))
    return 0


def search(words):
    """Prints matching Arduino libraries as JSON. `words` is only ever a search text."""
    from platformio.registry.client import RegistryClient

    with RegistryClient() as client:
        found = client.list_packages(words, {"types": ["library"], "frameworks": ["arduino"]}, 1)
    for item in found.get("items", [])[:25]:
        print("@library " + json.dumps({
            "name": item["name"], "owner": item["owner"]["username"], "version": item["version"]["name"],
            "description": str(item.get("description") or "")[:300],
        }))
    return 0


SHARE_YOUR_CODE = ("GPL", "AGPL")


def licences(project, env):
    for name, folder in libraries(project, env):
        lic = manifest(folder).get("license") or ""
        if isinstance(lic, dict):
            lic = lic.get("type", "")
        if not lic:
            for f in sorted(os.listdir(folder)):
                if f.lower().startswith(("license", "licence", "copying")):
                    with open(os.path.join(folder, f), encoding="utf-8", errors="replace") as h:
                        head = h.read(3000).upper()
                    if "AFFERO" in head:
                        lic = "AGPL"
                    elif "LESSER GENERAL PUBLIC" in head:
                        lic = "LGPL"
                    elif "GENERAL PUBLIC LICENSE" in head:
                        lic = "GPL"
                    elif "APACHE LICENSE" in head:
                        lic = "Apache-2.0"
                    elif "PERMISSION IS HEREBY GRANTED, FREE OF CHARGE" in head:
                        lic = "MIT"
                    elif "REDISTRIBUTION AND USE IN SOURCE" in head:
                        lic = "BSD"
                    break
        up = str(lic).upper()
        share = up.startswith(SHARE_YOUR_CODE)
        print("@licence " + json.dumps({"lib": name, "licence": str(lic) or "Not stated", "share": share}))
    return 0


def merge(build, core, out):
    """Joins the parts of an ESP32 program into one 4 MB image for the simulator."""
    boot = os.path.join(core, "packages", "framework-arduinoespressif32", "tools", "partitions", "boot_app0.bin")
    import esptool

    esptool.main(["--chip", "esp32", "merge-bin", "--pad-to-size", "4MB", "-o", out,
                  "0x1000", os.path.join(build, "bootloader.bin"), "0x8000", os.path.join(build, "partitions.bin"),
                  "0xe000", boot, "0x10000", os.path.join(build, "firmware.bin")])
    return 0


def esp32_check(port):
    import esptool

    esptool.main(["--port", port, "--before", "default-reset", "--after", "hard-reset", "chip-id"])
    return 0


def esp32_firmware(port):
    import esptool

    esptool.main(["--chip", "esp32", "--port", port, "--baud", "460800", "write-flash", "--erase-all",
                  "0x1000", os.path.join(HERE, "micropython-esp32.bin")])
    return 0


def mpremote(args):
    from mpremote.main import main

    sys.argv = ["mpremote"] + args
    return main()


def has_micropython(port):
    return mpremote(["connect", port, "exec", "import sys; print('@micropython', sys.implementation[1])"])


def copy_python(port, folder):
    names = sorted(n for n in os.listdir(folder) if n.endswith(".py") or (n.endswith(".txt") and n != "notes.txt"))
    # main.py last, so an interrupted copy never starts a half-copied program
    names.sort(key=lambda n: n == "main.py")
    args = ["connect", port]
    for n in names:
        args += ["fs", "cp", os.path.join(folder, n), ":" + n, "+"]
    return mpremote(args + ["reset"])


def wireless(core, address, program):
    """Sends a program over Wi-Fi with the ESP32 tools' own sender. The password comes from the environment."""
    import ipaddress
    import runpy
    import socket

    try:
        found = socket.gethostbyname(address)
    except OSError:
        raise SystemExit(f"Nothing called {address} answered on this network")
    ip = ipaddress.ip_address(found)
    if ip.is_loopback or not ip.is_private:
        raise SystemExit("Refused: that address isn't on the home network")
    password = os.environ.pop("VOLTWREN_PASSWORD", "")
    sender = os.path.join(core, "packages", "framework-arduinoespressif32", "tools", "espota.py")
    # These stay inside this process, so other programs can't read them.
    sys.argv = ["espota.py", "-i", found, "-p", "3232", "-a", password, "-f", program, "-r"]
    runpy.run_path(sender, run_name="__main__")
    return 0


JOBS = {
    "pio": lambda *a: platformio(list(a)),
    "search": search,
    "scripts": scripts,
    "licences": licences,
    "merge": merge,
    "esp32-check": esp32_check,
    "esp32-firmware": esp32_firmware,
    "has-micropython": has_micropython,
    "copy-python": copy_python,
    "wireless": wireless,
}

if __name__ == "__main__":
    if len(sys.argv) < 2 or sys.argv[1] not in JOBS:
        raise SystemExit("unknown job")
    raise SystemExit(JOBS[sys.argv[1]](*sys.argv[2:]) or 0)
