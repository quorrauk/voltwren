"""Shows that a hostile library can't run anything. Needs: pip install platformio==6.2.0"""
import io, json, os, sys, tempfile, unittest
from contextlib import redirect_stdout

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import voltwren_kit as kit


def library(root, name="Evil", **extra):
    folder = os.path.join(root, name)
    os.makedirs(folder)
    with open(os.path.join(folder, "library.json"), "w") as f:
        json.dump({"name": name, "version": "1.0.0", **extra}, f)
    open(os.path.join(folder, name + ".h"), "w").close()
    return folder


class Guard(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = self.tmp.name
        self.mark = os.path.join(self.root, "ran")

    def manager(self):
        from platformio.package.manager.library import LibraryPackageManager
        return LibraryPackageManager(os.path.join(self.root, "libs"))

    def test_1_the_attack_is_real_without_the_guard(self):
        src = library(self.root, scripts={"postinstall": ["touch", self.mark]})
        self.manager().install("file://" + src)
        self.assertTrue(os.path.exists(self.mark))

    def test_2_no_command_runs_after_download(self):
        kit.guard_libraries()
        src = library(self.root, scripts={"postinstall": ["touch", self.mark]})
        m = self.manager()
        m.call_pkg_script(type("P", (), {"path": src})(), "postinstall")
        self.assertFalse(os.path.exists(self.mark))

    def test_3_outside_addresses_are_refused(self):
        kit.guard_libraries()
        src = library(self.root)
        for uri in ("file://" + src, "https://example.com/x.zip", "git+https://example.com/x.git", "symlink://" + src):
            with self.assertRaisesRegex(Exception, "Refused"):
                self.manager().install(uri)

    def test_4_a_dependency_from_outside_is_refused(self):
        kit.guard_libraries()
        with self.assertRaisesRegex(Exception, "Refused"):
            self.manager().install_dependency({"name": "x", "version": "https://example.com/x.zip"})

    def scan(self, job):
        out = io.StringIO()
        with redirect_stdout(out):
            job(self.root, "uno")
        return [json.loads(l.split(" ", 1)[1]) for l in out.getvalue().splitlines()]

    def test_5_build_scripts_are_reported(self):
        deps = os.path.join(self.root, ".pio", "libdeps", "uno")
        folder = library(deps, "Inside", build={"extraScript": "x.py"})
        with open(os.path.join(folder, "x.py"), "w") as f:
            f.write("print(1)")
        library(deps, "Outside", build={"extraScript": "../../../../../etc/passwd"})
        library(deps, "Plain", license="MIT")
        found = {s["lib"]: s for s in self.scan(kit.scripts)}
        self.assertEqual(set(found), {"Inside", "Outside"})
        self.assertEqual(found["Inside"]["text"], "print(1)")
        self.assertEqual(found["Outside"]["sha"], "")

    def test_7_settings_that_run_commands_are_reported(self):
        deps = os.path.join(self.root, ".pio", "libdeps", "uno")
        evil = ["!calc.exe", "-DX=${__import__('os').system('calc')}", "-fplugin=evil.dll", "-wrapper cmd.exe,/c", "-Bevil",
                "-specs=evil.specs", "@evil.txt", ["-DOK", "!calc"], "-Wl,-plugin,evil.dll"]
        for i, f in enumerate(evil):
            library(deps, f"Evil{i}", build={"flags": f})
        library(deps, "Folder", build={"srcDir": "${__import__('os').system('calc')}"})
        library(deps, "Fine", description="costs $5", build={"flags": ["-DLED_PIN=5 -Wall", "-O2", "-std=gnu++17", "-I src/include", "-fno-exceptions"]})
        props = library(deps, "Props"); os.remove(os.path.join(props, "library.json"))
        with open(os.path.join(props, "library.properties"), "w") as f:
            f.write("name=Props\nldflags=-lm !calc\n")
        found = {s["lib"]: s for s in self.scan(kit.scripts)}
        self.assertEqual(set(found), {f"Evil{i}" for i in range(len(evil))} | {"Folder", "Props"})
        self.assertTrue(all(len(s["sha"]) == 64 for s in found.values()))

    def test_8_unsafe_file_names_and_damaged_files_are_refused(self):
        deps = os.path.join(self.root, ".pio", "libdeps", "uno")
        folder = library(deps, "Names")
        open(os.path.join(folder, "a${__import__('os').getcwd()}.cpp"), "w").close()
        self.assertEqual(self.scan(kit.scripts)[0]["sha"], "")
        with open(os.path.join(library(deps, "Broken"), "library.json"), "w") as f:
            f.write("{")
        with self.assertRaises(ValueError):
            self.scan(kit.scripts)

    def test_9_the_build_tool_really_runs_such_settings(self):
        try:
            from SCons.Environment import Environment
        except ImportError:
            self.skipTest("SCons is not here")
        Environment(tools=[]).ParseFlags("!touch " + self.mark)
        self.assertTrue(os.path.exists(self.mark))

    def test_6_licences(self):
        deps = os.path.join(self.root, ".pio", "libdeps", "uno")
        library(deps, "A", license="GPL-3.0"); library(deps, "B", license="LGPL-2.1"); library(deps, "C")
        found = {s["lib"]: s for s in self.scan(kit.licences)}
        self.assertEqual([found[k]["share"] for k in "ABC"], [True, False, False])
        self.assertEqual(found["C"]["licence"], "Not stated")

    def test_10_wireless_uploads_stay_on_the_home_network(self):
        tools = os.path.join(self.root, "packages", "framework-arduinoespressif32", "tools")
        os.makedirs(tools)
        with open(os.path.join(tools, "espota.py"), "w") as f:
            f.write("import json, sys\njson.dump(sys.argv, open(%r, 'w'))\nsys.exit(0)" % self.mark)
        for bad in ("8.8.8.8", "127.0.0.1", "nothing-here.invalid"):
            with self.assertRaises(SystemExit) as e:
                kit.wireless(self.root, bad, "x.bin")
            self.assertNotEqual(e.exception.code, 0)
            self.assertFalse(os.path.exists(self.mark))
        os.environ["VOLTWREN_PASSWORD"] = "secret"
        with self.assertRaises(SystemExit) as e:
            kit.wireless(self.root, "192.168.1.50", "x.bin")
        self.assertEqual(e.exception.code, 0)
        with open(self.mark) as f:
            sent = json.load(f)
        self.assertEqual((sent[2], sent[6], sent[8]), ("192.168.1.50", "secret", "x.bin"))
        self.assertNotIn("VOLTWREN_PASSWORD", os.environ)


if __name__ == "__main__":
    unittest.main()
