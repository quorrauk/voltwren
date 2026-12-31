//! Talks to voltwren-esp32-sim, a separate GPL program that runs real ESP32 code.
use crate::paths::Paths;
use crate::tools::{self, Group};
use crate::Res;
use std::io::{BufRead, BufReader, Read, Write};
use std::path::Path;
use std::process::{ChildStdin, Command, Stdio};
use std::sync::Mutex;

#[derive(Default)]
pub struct Esp32Sim(Mutex<Option<(ChildStdin, Group)>>);

/// The only messages the screen may send to the simulator.
#[derive(serde::Deserialize)]
#[serde(rename_all = "lowercase", tag = "t")]
pub enum Input {
    Pin { gpio: u8, level: bool },
    Adc { gpio: u8, value: u16 },
    Sonar { trig: u8, echo: u8, mm: u16 },
    I2c { addr: u8, reg: u8, bytes: Vec<u8> },
    Serial { text: String },
}

impl Input {
    fn line(&self) -> Res<String> {
        let bad = || Err("The simulator can't do that.".to_string());
        Ok(match self {
            Self::Pin { gpio, level } if *gpio < 40 => format!("pin {gpio} {}\n", *level as u8),
            Self::Adc { gpio: gpio @ 32..=39, value } if *value < 4096 => format!("adc {gpio} {value}\n"),
            Self::Sonar { trig, echo, mm } if *trig < 40 && *echo < 40 && *mm <= 5000 => format!("sonar {trig} {echo} {mm}\n"),
            Self::I2c { addr: addr @ 3..=119, reg, bytes } if (1..=256 - *reg as usize).contains(&bytes.len()) => {
                format!("i2c {addr} {reg} {}\n", bytes.iter().map(|b| format!("{b:02x}")).collect::<String>())
            }
            Self::Serial { text } if (1..=256).contains(&text.len()) => {
                format!("serial {}\n", text.bytes().map(|b| format!("{b:02x}")).collect::<String>())
            }
            _ => return bad(),
        })
    }
}

impl Esp32Sim {
    /// `on` gets ("serial", text), ("event", JSON) and ("end", reason).
    pub fn start(&self, paths: &Paths, image: &Path, on: impl Fn(&str, String) + Send + Sync + 'static) -> Res<()> {
        self.stop();
        let dir = paths.kit.join("esp32-sim");
        let mut cmd = Command::new(dir.join(if cfg!(windows) { "voltwren-esp32-sim.exe" } else { "voltwren-esp32-sim" }));
        cmd.arg(image).arg(dir.join("roms")).current_dir(&dir);
        cmd.stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::piped());
        tools::limit_environment(&mut cmd);
        let mut child = tools::spawn(&mut cmd)?;
        let group = Group::around(&child)?;
        let stdin = child.stdin.take().ok_or("no input")?;
        let (out, err) = (child.stdout.take().ok_or("no output")?, child.stderr.take().ok_or("no output")?);
        let on = std::sync::Arc::new(on);
        let events = on.clone();
        std::thread::spawn(move || {
            for l in BufReader::new(err).lines().map_while(Result::ok) {
                if l.starts_with('{') && l.len() < 5000 {
                    events("event", l);
                }
            }
        });
        std::thread::spawn(move || {
            let (mut r, mut b) = (BufReader::new(out), [0u8; 4096]);
            while let Ok(n @ 1..) = r.read(&mut b) {
                on("serial", String::from_utf8_lossy(&b[..n]).into_owned());
            }
            let _ = child.wait();
            on("end", String::new());
        });
        *self.0.lock().unwrap() = Some((stdin, group));
        Ok(())
    }

    pub fn send(&self, inputs: &[Input]) -> Res<()> {
        let lines: String = inputs.iter().take(200).map(Input::line).collect::<Res<_>>()?;
        match self.0.lock().unwrap().as_mut() {
            Some((stdin, _)) => stdin.write_all(lines.as_bytes()).and_then(|_| stdin.flush()).map_err(|_| "The simulator has stopped.".into()),
            None => Err("The simulator is not running.".into()),
        }
    }

    pub fn stop(&self) {
        self.0.lock().unwrap().take();
    }
}

#[test]
fn only_sensible_messages_get_through() {
    assert_eq!(Input::Pin { gpio: 4, level: true }.line().unwrap(), "pin 4 1\n");
    assert_eq!(Input::Serial { text: "a\nquit".into() }.line().unwrap(), "serial 610a71756974\n");
    assert!(Input::Pin { gpio: 40, level: true }.line().is_err());
    assert!(Input::Adc { gpio: 31, value: 1 }.line().is_err());
    assert!(Input::I2c { addr: 60, reg: 255, bytes: vec![1, 2] }.line().is_err());
}
