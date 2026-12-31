//! Runs the build tools as separate programs. This is the only place that starts one.
use crate::paths::{self, Paths};
use crate::projects::{platformio_ini, Board, Lang, PinMap, Project};
use crate::Res;
use serde::{Deserialize, Serialize};
use std::fs;
use std::io::{BufRead, BufReader, Read};
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::{Arc, Mutex};

/// Lets the person cancel, and ends everything a job started when the app closes.
#[derive(Clone, Default)]
pub struct Cancel(Arc<Mutex<(bool, Option<Group>)>>);

impl Cancel {
    pub fn cancel(&self) {
        let mut s = self.0.lock().unwrap();
        s.0 = true;
        s.1 = None; // dropping the group ends its programs
    }
    fn hold(&self, group: Group) -> Res<()> {
        let mut s = self.0.lock().unwrap();
        if s.0 {
            return Err("Cancelled.".into());
        }
        s.1 = Some(group);
        Ok(())
    }
    fn cancelled(&self) -> bool {
        self.0.lock().unwrap().0
    }
}

#[derive(Clone, Serialize, Deserialize, PartialEq, Eq, Debug)]
pub struct Script {
    pub lib: String,
    pub sha: String,
    #[serde(default)]
    pub text: String,
}

#[derive(Serialize, Debug)]
#[serde(rename_all = "camelCase", tag = "kind")]
pub enum Built {
    /// An Uno program, for the simulator.
    Hex { hex: String },
    /// An ESP32 program, built and ready.
    Ready,
    /// These library scripts need a yes before the build can go on.
    Ask { scripts: Vec<Script> },
    /// The code has mistakes. The output says where.
    Failed { output: String },
}

/// What a build is for.
#[derive(Clone, Copy)]
pub enum Goal<'a> {
    /// Boards that need a stand-in can say which of its pins to use.
    Simulate(Option<&'a PinMap>),
    /// The real board's program, without sending it anywhere.
    Check,
    /// The port the board is on.
    Upload(&'a str),
}

pub struct Tools {
    pub paths: Paths,
}

/// Windows' `\\?\` form of a path confuses older programs, so use the plain form.
pub fn plain(p: PathBuf) -> PathBuf {
    match p.to_str().and_then(|s| s.strip_prefix(r"\\?\")) {
        Some(s) if !s.starts_with("UNC") => PathBuf::from(s),
        _ => p,
    }
}

impl Tools {
    fn core_dir(&self) -> PathBuf {
        self.paths.data.join("tools")
    }

    /// Runs one named job from kit/voltwren_kit.py and returns whether it worked.
    pub fn job(&self, args: &[&str], cwd: &Path, cancel: &Cancel, line: impl FnMut(&str)) -> Res<bool> {
        self.job_with(None, args, cwd, cancel, line)
    }

    /// A job that needs a password gets it this way, because other programs can read a command line.
    fn job_with(&self, password: Option<&str>, args: &[&str], cwd: &Path, cancel: &Cancel, mut line: impl FnMut(&str)) -> Res<bool> {
        #[cfg(windows)]
        let python = self.paths.kit.join("python").join("python.exe");
        #[cfg(not(windows))]
        let python = PathBuf::from("python3");
        let mut cmd = Command::new(python);
        // Each argument is passed separately. No shell ever reads this.
        cmd.args(["-I", "-u"]).arg(self.paths.kit.join("voltwren_kit.py")).args(args);
        cmd.current_dir(cwd).stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::piped());
        limit_environment(&mut cmd);
        cmd.env("PLATFORMIO_CORE_DIR", self.core_dir())
            .env("PLATFORMIO_SETTING_ENABLE_TELEMETRY", "no")
            .env("PLATFORMIO_SETTING_CHECK_PLATFORMIO_INTERVAL", "9999")
            .env("PLATFORMIO_NO_ANSI", "true")
            .env("PYTHONUTF8", "1")
            .env("NO_COLOR", "1");
        if let Some(p) = password {
            cmd.env("VOLTWREN_PASSWORD", p);
        }
        let mut child = spawn(&mut cmd)?;
        cancel.hold(Group::around(&child)?)?;
        let (send, lines) = std::sync::mpsc::channel::<String>();
        let out = child.stdout.take().ok_or("no output")?;
        let err = child.stderr.take().ok_or("no output")?;
        for stream in [Box::new(out) as Box<dyn Read + Send>, Box::new(err)] {
            let send = send.clone();
            std::thread::spawn(move || {
                let mut reader = BufReader::new(stream);
                let mut raw = Vec::new();
                while matches!(reader.read_until(b'\n', &mut raw), Ok(n) if n > 0) {
                    let _ = send.send(String::from_utf8_lossy(&raw).trim_end().to_owned());
                    raw.clear();
                }
            });
        }
        drop(send);
        for l in lines {
            line(&l);
        }
        let status = child.wait().map_err(|e| e.to_string())?;
        if cancel.cancelled() {
            return Err("Cancelled.".into());
        }
        Ok(status.success())
    }

    /// Copies the project into the app's own build folder, so building never changes the person's files.
    fn lay_out(&self, project: &Project, secrets: &[(String, String)], pins: Option<&PinMap>, simulate: bool) -> Res<PathBuf> {
        let dir = self.paths.build_dir(&project.slug)?;
        let src = dir.join("src");
        let _ = fs::remove_dir_all(&src);
        for (name, text) in &project.files {
            paths::write(&src.join(paths::check_source_name(name)?), text.as_bytes())?;
        }
        // Changing this file makes PlatformIO rebuild everything, so write it only when it differs.
        let ini = platformio_ini(&project.meta);
        let mut made = vec![(dir.join("platformio.ini"), ini)];
        if let Some(s) = project.meta.board.stand_in() {
            let variant = dir.join("variants").join("standin");
            made.push((variant.join("pins_arduino.h"), s.pins_h.into()));
            made.push((variant.join("io_pin_remap.cpp"), s.remap_cpp(pins.unwrap_or(&s.any_map()))?));
        }
        for (path, text) in made {
            if fs::read(&path).ok().as_deref() != Some(text.as_bytes()) {
                paths::write(&path, text.as_bytes())?;
            }
        }
        // talk.h asks this file whether it is in the simulator.
        if !secrets.is_empty() || project.files.contains_key("talk.h") {
            match project.meta.lang {
                Lang::Cpp => paths::write(&src.join("secrets.h"), crate::secrets::header(secrets, simulate).as_bytes())?,
                Lang::Python => paths::write(&src.join("secrets.py"), crate::secrets::python(secrets).as_bytes())?,
            }
        }
        Ok(dir)
    }

    /// Builds the project. `approved` lists the library scripts the person has said yes to.
    pub fn build(
        &self,
        project: &Project,
        secrets: &[(String, String)],
        approved: &[Script],
        goal: Goal,
        cancel: &Cancel,
        mut line: impl FnMut(&str),
    ) -> Res<Built> {
        let pins = if let Goal::Simulate(p) = goal { p } else { None };
        let dir = self.lay_out(project, secrets, pins, matches!(goal, Goal::Simulate(_)))?;
        let result = self.build_in(&dir, project, approved, goal, cancel, &mut line);
        // The compiled program still holds them, as it does on the board itself.
        for f in ["secrets.h", "secrets.py"] {
            let _ = fs::remove_file(dir.join("src").join(f));
        }
        result
    }

    fn build_in(
        &self,
        dir: &Path,
        project: &Project,
        approved: &[Script],
        goal: Goal,
        cancel: &Cancel,
        line: &mut impl FnMut(&str),
    ) -> Res<Built> {
        let d = dir.to_str().ok_or("Your Windows user folder has a name these tools can't read.")?;
        let board = project.meta.board;
        let env = if matches!(goal, Goal::Simulate(_)) { board.sim_env() } else { board.board_env() };
        let mut output = String::new();
        let mut keep = |l: &str, line: &mut dyn FnMut(&str)| {
            if output.len() < 200_000 {
                output.push_str(l);
                output.push('\n');
            }
            line(l);
        };
        if !project.meta.libs.is_empty() {
            if !self.job(&["pio", "pkg", "install", "-d", d, "-e", env], dir, cancel, |l| keep(l, line))? {
                return Err("The libraries could not be downloaded. Check your internet connection.".into());
            }
            let mut found: Vec<Script> = vec![];
            let ok = self.job(&["scripts", d, env], dir, cancel, |l| {
                if let Some(s) = l.strip_prefix("@script ").and_then(|j| serde_json::from_str(j).ok()) {
                    found.push(s);
                }
            })?;
            if !ok {
                return Err("The libraries could not be checked, so the build was stopped.".into());
            }
            if found.iter().any(|s| s.sha.is_empty()) {
                return Err("A library holds a script or file that isn't safe to use. The build was stopped.".into());
            }
            found.retain(|s| !approved.iter().any(|a| a.lib == s.lib && a.sha == s.sha));
            if !found.is_empty() {
                return Ok(Built::Ask { scripts: found });
            }
        }
        let mut args = vec!["pio", "run", "-d", d, "-e", env];
        if let Goal::Upload(port) = goal {
            args.extend(["-t", "upload", "--upload-port", port]);
        }
        if !self.job(&args, dir, cancel, |l| keep(l, line))? {
            return Ok(Built::Failed { output });
        }
        // The tools are unpacked by now, so their downloads (gigabytes, for the ESP32) are only taking up space.
        let _ = fs::remove_dir_all(self.core_dir().join(".cache").join("downloads"));
        let made = dir.join(".pio").join("build").join(env);
        if matches!(goal, Goal::Simulate(_)) && board.is_uno() {
            return Ok(Built::Hex { hex: paths::read_text(&made.join("firmware.hex"), 1_000_000)? });
        }
        Ok(Built::Ready)
    }

    /// Sends a finished ESP32 build over Wi-Fi. The kit checks that the address is on the home network.
    pub fn send_wireless(&self, project: &Project, address: &str, password: &str, cancel: &Cancel, line: impl FnMut(&str)) -> Res<bool> {
        check_address(address)?;
        let dir = self.paths.build_dir(&project.slug)?;
        let program = dir.join(".pio").join("build").join(project.meta.board.board_env()).join("firmware.bin");
        let core = self.core_dir();
        let s = |p: &Path| p.to_str().map(str::to_owned).ok_or("Your Windows user folder has a name these tools can't read.");
        self.job_with(Some(password), &["wireless", &s(&core)?, address, &s(&program)?], &dir, cancel, line)
    }

    /// Joins an ESP32 build into the single image the simulator loads.
    pub fn esp32_image(&self, slug: &str, board: Board, cancel: &Cancel) -> Res<PathBuf> {
        let dir = self.paths.build_dir(slug)?;
        let build = dir.join(".pio").join("build").join(board.sim_env());
        let image = dir.join("flash.bin");
        let core = self.core_dir();
        let s = |p: &Path| p.to_str().map(str::to_owned).ok_or("Your Windows user folder has a name these tools can't read.");
        let mut log = String::new();
        let ok = self.job(&["merge", &s(&build)?, &s(&core)?, &s(&image)?], &dir, cancel, |l| log = l.to_owned())?;
        ok.then_some(image).ok_or_else(|| format!("The program could not be prepared for the simulator. {log}"))
    }

    /// Copies a MicroPython project to the board. Returns false if the board has no MicroPython yet.
    pub fn copy_python(
        &self,
        project: &Project,
        secrets: &[(String, String)],
        port: &str,
        install: bool,
        cancel: &Cancel,
        mut line: impl FnMut(&str),
    ) -> Res<bool> {
        let dir = self.lay_out(project, secrets, None, false)?;
        let src = dir.join("src");
        let result = (|| {
            if install {
                line("Putting MicroPython on the board. This takes about a minute.");
                if !self.job(&["esp32-firmware", port], &dir, cancel, &mut line)? {
                    return Err("MicroPython could not be put on the board. Hold the board's BOOT button while it says \"Connecting\", then try again.".into());
                }
                std::thread::sleep(std::time::Duration::from_secs(3));
            }
            let mut found = false;
            self.job(&["has-micropython", port], &dir, cancel, |l| found |= l.contains("@micropython"))?;
            if !found {
                return Ok(false);
            }
            let s = src.to_str().ok_or("Your Windows user folder has a name these tools can't read.")?;
            if !self.job(&["copy-python", port, s], &dir, cancel, &mut line)? {
                return Err("The program could not be copied to the board. The details are below.".into());
            }
            Ok(true)
        })();
        let _ = fs::remove_file(src.join("secrets.py"));
        result
    }
}

/// A board on the home network: four numbers from a private range, or a name that ends in .local.
pub fn check_address(address: &str) -> Res<()> {
    let name = address.strip_suffix(".local").is_some_and(|n| {
        (1..=63).contains(&n.len()) && n.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-') && !n.starts_with('-') && !n.ends_with('-')
    });
    let number = address.parse::<std::net::Ipv4Addr>().is_ok_and(|a| a.is_private() || a.is_link_local());
    (name || number).then_some(()).ok_or_else(|| "That isn't an address on your home network. It looks like 192.168.1.50, or ends in .local.".into())
}

/// Opens Windows PowerShell in the project's folder, in a window of its own, for the person to type in.
/// Nothing is passed to it, so nothing runs until they type it.
pub fn open_terminal(folder: &Path) -> Res<()> {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NEW_CONSOLE: u32 = 0x0000_0010;
        let root = std::env::var_os("SystemRoot").ok_or("Windows didn't say where it is.")?;
        let shell = Path::new(&root).join("System32").join("WindowsPowerShell").join("v1.0").join("powershell.exe");
        let mut cmd = Command::new(shell);
        cmd.arg("-NoLogo").current_dir(folder).creation_flags(CREATE_NEW_CONSOLE);
        cmd.spawn().map(|_| ()).map_err(|e| format!("PowerShell could not be opened: {e}"))
    }
    #[cfg(not(windows))]
    {
        let _ = folder;
        Err("This works on Windows.".into())
    }
}

/// Passes on only what the tools need, so they see none of the person's other settings.
pub fn limit_environment(cmd: &mut Command) {
    cmd.env_clear();
    for name in [
        "SystemRoot", "SystemDrive", "TEMP", "TMP", "USERPROFILE", "LOCALAPPDATA", "APPDATA", "ComSpec", "PATHEXT",
        "NUMBER_OF_PROCESSORS", "PROCESSOR_ARCHITECTURE",
    ] {
        if let Some(v) = std::env::var_os(name) {
            cmd.env(name, v);
        }
    }
    if let Some(root) = std::env::var_os("SystemRoot") {
        cmd.env("PATH", Path::new(&root).join("System32"));
    }
    #[cfg(not(windows))]
    for name in ["PATH", "HOME"] {
        if let Some(v) = std::env::var_os(name) {
            cmd.env(name, v);
        }
    }
}

pub fn spawn(cmd: &mut Command) -> Res<Child> {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    cmd.spawn().map_err(|e| format!("Could not start {}: {e}", Path::new(cmd.get_program()).display()))
}

/// A program and everything it starts. Dropping this ends them all.
pub struct Group {
    #[cfg(windows)]
    _job: win32job::Job,
    #[cfg(not(windows))]
    pid: u32,
}

impl Group {
    #[cfg(windows)]
    pub fn around(child: &Child) -> Res<Self> {
        use std::os::windows::io::AsRawHandle;
        let mut limits = win32job::ExtendedLimitInfo::new();
        limits.limit_kill_on_job_close();
        let job = win32job::Job::create_with_limit_info(&limits).map_err(|e| e.to_string())?;
        job.assign_process(child.as_raw_handle() as isize).map_err(|e| e.to_string())?;
        Ok(Self { _job: job })
    }
    #[cfg(not(windows))]
    pub fn around(child: &Child) -> Res<Self> {
        Ok(Self { pid: child.id() })
    }
}

#[cfg(not(windows))]
impl Drop for Group {
    fn drop(&mut self) {
        // Development only. A finished program's number is simply not found.
        let _ = Command::new("kill").arg(self.pid.to_string()).stderr(Stdio::null()).status();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn plain_paths() {
        assert_eq!(plain(r"\\?\C:\a b".into()), PathBuf::from(r"C:\a b"));
        assert_eq!(plain(r"C:\a".into()), PathBuf::from(r"C:\a"));
        assert_eq!(plain(r"\\?\UNC\s\x".into()), PathBuf::from(r"\\?\UNC\s\x"));
    }

    #[test]
    fn wireless_uploads_stay_at_home() {
        for good in ["192.168.1.50", "10.0.0.7", "172.16.3.4", "wrist-lamp.local"] {
            assert!(check_address(good).is_ok(), "{good}");
        }
        for bad in ["8.8.8.8", "example.com", "-a.local", "a b.local", ".local", "x.local -p", "192.168.1.50; calc", "192.168.1", "", "a.b.local", "127.0.0.1"] {
            assert!(check_address(bad).is_err(), "{bad}");
        }
    }

    #[test]
    fn a_cancelled_job_stays_cancelled() {
        let c = Cancel::default();
        c.cancel();
        assert!(c.cancelled());
    }
}
