"""The only way Voltwren starts its Python tools. Each action is a fixed, named job.

Libraries come from strangers, so this file closes the three doors PlatformIO leaves open to them:
  * a library can ask for a command to run right after it is downloaded (refused here),
  * a library can pull in another one from any web address (refused here),
  * a library can add a script to the build (reported by `scripts`, so the app can ask first).
"""
import hashlib
import json
import os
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


def scripts(project, env):
    """Lists build scripts inside the project's libraries, one JSON object per line."""
    for name, folder in libraries(project, env):
        build = manifest(folder).get("build")
        wanted = build.get("extraScript") if isinstance(build, dict) else None
        if not wanted:
            continue
        path = os.path.realpath(os.path.join(folder, str(wanted)))
        inside = path.startswith(os.path.realpath(folder) + os.sep)
        text = b""
        if inside and os.path.isfile(path):
            with open(path, "rb") as f:
                text = f.read(200_000)
        print("@script " + json.dumps({
            "lib": name,
            "sha": hashlib.sha256(text).hexdigest() if inside else "",
            "text": text.decode("utf-8", "replace") if inside else "This script is outside the library's own folder.",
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
    names = sorted(n for n in os.listdir(folder) if n.endswith(".py") or n.endswith(".txt"))
    # main.py last, so an interrupted copy never starts a half-copied program
    names.sort(key=lambda n: n == "main.py")
    args = ["connect", port]
    for n in names:
        args += ["fs", "cp", os.path.join(folder, n), ":" + n, "+"]
    return mpremote(args + ["reset"])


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
}

if __name__ == "__main__":
    if len(sys.argv) < 2 or sys.argv[1] not in JOBS:
        raise SystemExit("unknown job")
    raise SystemExit(JOBS[sys.argv[1]](*sys.argv[2:]) or 0)
