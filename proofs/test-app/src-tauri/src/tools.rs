//! Runs PlatformIO as a separate program. This is the only place that starts one.
use crate::boards::{Board, BLINK};
use std::fs;
use std::io::{BufRead, BufReader};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};

pub struct Tools {
    /// Python and PlatformIO, shipped inside the app.
    pub kit: PathBuf,
    /// This app's own data folder.
    pub data: PathBuf,
}

impl Tools {
    fn python(&self) -> PathBuf {
        self.kit.join("python").join("python.exe")
    }

    fn write_project(&self, board: Board) -> Result<PathBuf, String> {
        let dir = self.data.join("projects").join(board.id());
        let put = |path: &Path, text: &str| fs::write(path, text);
        fs::create_dir_all(dir.join("src"))
            .and_then(|_| put(&dir.join("platformio.ini"), board.project_file()))
            .and_then(|_| put(&dir.join("src").join("main.cpp"), BLINK))
            .map_err(|e| format!("Could not write the project: {e}"))?;
        Ok(dir)
    }

    /// Builds the project, and uploads it if a port is given.
    pub fn build(&self, board: Board, port: Option<&str>, mut line: impl FnMut(&str)) -> Result<(), String> {
        let project = self.write_project(board)?;
        let mut cmd = Command::new(self.python());
        // Each argument is passed separately. No shell ever reads this.
        cmd.args(["-I", "-u", "-m", "platformio", "run", "-e", board.id(), "-d"]).arg(&project);
        if let Some(port) = port {
            cmd.args(["-t", "upload", "--upload-port", port]);
        }
        self.limit_environment(&mut cmd);
        cmd.current_dir(&project).stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::piped());
        hide_console(&mut cmd);

        let mut child = cmd.spawn().map_err(|e| format!("Could not start the build tools: {e}"))?;
        // Closing the app, or an early return, ends everything the build started.
        let _group = ProcessGroup::around(&child)?;

        let (send, lines) = std::sync::mpsc::channel::<String>();
        let out = child.stdout.take().ok_or("no output")?;
        let err = child.stderr.take().ok_or("no output")?;
        for stream in [Box::new(out) as Box<dyn std::io::Read + Send>, Box::new(err)] {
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
        if status.success() {
            Ok(())
        } else if port.is_some() {
            Err("The upload failed. The details are below.".into())
        } else {
            Err("The build failed. The details are below.".into())
        }
    }

    /// Passes on only what the tools need, so they see none of the person's other settings.
    fn limit_environment(&self, cmd: &mut Command) {
        cmd.env_clear();
        for name in ["SystemRoot", "SystemDrive", "TEMP", "TMP", "USERPROFILE", "LOCALAPPDATA", "APPDATA", "ComSpec",
            "NUMBER_OF_PROCESSORS", "PROCESSOR_ARCHITECTURE"] {
            if let Some(v) = std::env::var_os(name) {
                cmd.env(name, v);
            }
        }
        if let Some(root) = std::env::var_os("SystemRoot") {
            cmd.env("PATH", Path::new(&root).join("System32"));
        }
        cmd.env("PLATFORMIO_CORE_DIR", self.data.join("pio"))
            .env("PLATFORMIO_SETTING_ENABLE_TELEMETRY", "no")
            .env("PLATFORMIO_NO_ANSI", "true")
            .env("PYTHONUTF8", "1");
    }
}

#[cfg(windows)]
fn hide_console(cmd: &mut Command) {
    use std::os::windows::process::CommandExt;
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    cmd.creation_flags(CREATE_NO_WINDOW);
}
#[cfg(not(windows))]
fn hide_console(_: &mut Command) {}

struct ProcessGroup {
    #[cfg(windows)]
    _job: win32job::Job,
}

impl ProcessGroup {
    #[cfg(windows)]
    fn around(child: &std::process::Child) -> Result<Self, String> {
        use std::os::windows::io::AsRawHandle;
        let mut limits = win32job::ExtendedLimitInfo::new();
        limits.limit_kill_on_job_close();
        let job = win32job::Job::create_with_limit_info(&limits).map_err(|e| e.to_string())?;
        job.assign_process(child.as_raw_handle() as isize).map_err(|e| e.to_string())?;
        Ok(Self { _job: job })
    }
    #[cfg(not(windows))]
    fn around(_: &std::process::Child) -> Result<Self, String> {
        Ok(Self {})
    }
}
