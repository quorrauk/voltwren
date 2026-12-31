//! USB ports: finding boards, checking them, and talking to them.
use crate::Res;
use serde::Serialize;
use serialport::SerialPort;
use std::io::{Read, Write};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Port {
    pub name: String,
    pub label: String,
    /// The board's name in voltwren.json, when the USB chip makes it certain enough to suggest.
    pub likely: Option<&'static str>,
}

/// CH340 and FTDI chips are on both kinds of board, so they give no suggestion.
pub fn guess(vid: u16, pid: u16) -> Option<&'static str> {
    match (vid, pid) {
        (0x2341 | 0x2a03, 0x0001 | 0x0043) => Some("uno"),
        (0x2341, 0x1002) => Some("unor4"),
        (0x2886, 0x0056 | 0x8056) => Some("xiao"),
        (0x10c4, 0xea60 | 0xea70) | (0x1a86, 0x55d4) => Some("esp32"),
        _ => None,
    }
}

pub fn list() -> Res<Vec<Port>> {
    Ok(serialport::available_ports()
        .map_err(|e| format!("Windows could not list the ports: {e}"))?
        .into_iter()
        .filter_map(|p| match p.port_type {
            serialport::SerialPortType::UsbPort(u) => Some(Port {
                name: p.port_name,
                label: u.product.unwrap_or_else(|| "USB device".into()),
                likely: guess(u.vid, u.pid),
            }),
            _ => None,
        })
        .collect())
}

/// Accepts a port only if it is plugged in right now. This also means only real port names reach the tools.
pub fn present(name: &str) -> Res<String> {
    list()?.into_iter().map(|p| p.name).find(|n| n == name).ok_or_else(|| "That board is not plugged in any more.".into())
}

fn open(name: &str, baud: u32) -> Res<Box<dyn SerialPort>> {
    serialport::new(name, baud).timeout(Duration::from_millis(100)).open().map_err(|e| {
        let busy = matches!(e.kind(), serialport::ErrorKind::NoDevice | serialport::ErrorKind::Io(std::io::ErrorKind::PermissionDenied));
        if busy {
            "Another program is using the board. Close the Arduino IDE or any other serial window, then try again.".to_string()
        } else {
            format!("The board could not be opened: {e}")
        }
    })
}

/// Asks an Uno's built-in loader who it is (STK500). Changes nothing on the board.
pub fn ask_uno(port: &mut (impl Read + Write + ?Sized)) -> bool {
    let mut ask = |send: &[u8], want: usize| -> Vec<u8> {
        let mut got = vec![];
        if port.write_all(send).is_err() {
            return got;
        }
        let end = Instant::now() + Duration::from_millis(250);
        let mut b = [0u8; 64];
        while got.len() < want && Instant::now() < end {
            if let Ok(n) = port.read(&mut b) {
                got.extend_from_slice(&b[..n]);
            }
        }
        got
    };
    // "Are you there?" gets 14 10. Leftover output from the old program may come first.
    if !(0..6).any(|_| ask(&[0x30, 0x20], 2).windows(2).any(|w| w == [0x14, 0x10])) {
        return false;
    }
    // "Which chip?" gets 14, the ATmega328P's number, 10.
    ask(&[0x75, 0x20], 5).windows(5).any(|w| w == [0x14, 0x1e, 0x95, 0x0f, 0x10])
}

pub fn is_uno(name: &str) -> Res<bool> {
    let mut port = open(name, 115_200)?;
    // The same reset pulse the Arduino IDE uses.
    let _ = port.write_data_terminal_ready(false);
    let _ = port.write_request_to_send(false);
    std::thread::sleep(Duration::from_millis(100));
    let _ = port.write_data_terminal_ready(true);
    let _ = port.write_request_to_send(true);
    std::thread::sleep(Duration::from_millis(250));
    let _ = port.clear(serialport::ClearBuffer::Input);
    Ok(ask_uno(&mut *port))
}

/// USB chips Windows can see but has no driver for.
pub fn missing_driver() -> Option<&'static str> {
    #[cfg(windows)]
    {
        let root = std::env::var_os("SystemRoot")?;
        let mut cmd = std::process::Command::new(std::path::Path::new(&root).join("System32").join("pnputil.exe"));
        cmd.args(["/enum-devices", "/problem", "28"]);
        crate::tools::limit_environment(&mut cmd);
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x0800_0000);
        return driver_named_in(&String::from_utf8_lossy(&cmd.output().ok()?.stdout));
    }
    #[cfg(not(windows))]
    None
}

#[cfg_attr(not(windows), allow(dead_code))]
fn driver_named_in(text: &str) -> Option<&'static str> {
    let t = text.to_uppercase();
    [("VID_1A86", "CH340 (from the maker, WCH)"), ("VID_10C4", "CP210x (from the maker, Silicon Labs)"), ("VID_0403", "FTDI"), ("VID_2341", "Arduino")]
        .into_iter()
        .find(|(id, _)| t.contains(id))
        .map(|(_, n)| n)
}

/// The serial monitor. One port at a time.
#[derive(Default)]
pub struct Monitor(Mutex<Option<(Arc<AtomicBool>, Box<dyn SerialPort>, std::thread::JoinHandle<()>)>>);

pub const BAUDS: [u32; 10] = [300, 1200, 2400, 4800, 9600, 19200, 38400, 57600, 115200, 230400];

impl Monitor {
    pub fn open(&self, name: &str, baud: u32, on_text: impl Fn(String) + Send + 'static, on_end: impl Fn(String) + Send + 'static) -> Res<()> {
        if !BAUDS.contains(&baud) {
            return Err("That speed is not supported.".into());
        }
        self.close();
        let port = open(name, baud)?;
        let mut reader = port.try_clone().map_err(|e| e.to_string())?;
        let stop = Arc::new(AtomicBool::new(false));
        let stopped = stop.clone();
        let thread = std::thread::spawn(move || {
            let (mut buf, mut rest) = ([0u8; 4096], vec![]);
            while !stopped.load(Ordering::Relaxed) {
                match reader.read(&mut buf) {
                    Ok(n) => {
                        rest.extend_from_slice(&buf[..n]);
                        // Keep a letter that is split across two reads for next time.
                        let good = match std::str::from_utf8(&rest) {
                            Ok(_) => rest.len(),
                            Err(e) if e.error_len().is_none() => e.valid_up_to(),
                            Err(_) => rest.len(),
                        };
                        let text = String::from_utf8_lossy(&rest[..good]).into_owned();
                        rest.drain(..good);
                        if !text.is_empty() {
                            on_text(text);
                        }
                    }
                    Err(e) if e.kind() == std::io::ErrorKind::TimedOut => {}
                    Err(_) => {
                        on_end("The board was unplugged or stopped answering.".into());
                        return;
                    }
                }
                std::thread::sleep(Duration::from_millis(15));
            }
        });
        *self.0.lock().unwrap() = Some((stop, port, thread));
        Ok(())
    }

    /// Says whether anything was open.
    pub fn close(&self) -> bool {
        let Some((stop, port, thread)) = self.0.lock().unwrap().take() else { return false };
        stop.store(true, Ordering::Relaxed);
        drop(port);
        let _ = thread.join();
        true
    }

    pub fn send(&self, text: &str) -> Res<()> {
        let mut s = self.0.lock().unwrap();
        let (_, port, _) = s.as_mut().ok_or("Open the serial monitor first.")?;
        port.write_all(text.as_bytes()).map_err(|e| format!("Could not send: {e}"))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    struct Fake {
        noise: bool,
        chip: [u8; 3],
        out: Vec<u8>,
    }
    impl Write for Fake {
        fn write(&mut self, b: &[u8]) -> std::io::Result<usize> {
            if std::mem::take(&mut self.noise) {
                self.out.extend(b"old output");
            }
            match b {
                [0x30, 0x20] => self.out.extend([0x14, 0x10]),
                [0x75, 0x20] => self.out.extend([0x14, self.chip[0], self.chip[1], self.chip[2], 0x10]),
                _ => {}
            }
            Ok(b.len())
        }
        fn flush(&mut self) -> std::io::Result<()> {
            Ok(())
        }
    }
    impl Read for Fake {
        fn read(&mut self, b: &mut [u8]) -> std::io::Result<usize> {
            let n = b.len().min(self.out.len());
            b[..n].copy_from_slice(&self.out[..n]);
            self.out.drain(..n);
            Ok(n)
        }
    }

    #[test]
    fn knows_an_uno_by_its_chip() {
        assert!(ask_uno(&mut Fake { noise: true, chip: [0x1e, 0x95, 0x0f], out: vec![] }));
        assert!(!ask_uno(&mut Fake { noise: false, chip: [0x1e, 0x98, 0x01], out: vec![] }), "an Arduino Mega");
    }

    #[test]
    fn names_the_missing_driver() {
        assert_eq!(driver_named_in(r"Instance ID: USB\VID_1A86&PID_7523\5"), Some("CH340 (from the maker, WCH)"));
        assert_eq!(driver_named_in("No devices were found"), None);
    }

    #[test]
    fn shared_chips_give_no_guess() {
        assert_eq!(guess(0x1a86, 0x7523), None);
        assert_eq!(guess(0x2341, 0x0043), Some("uno"));
        assert_eq!(guess(0x2341, 0x1002), Some("unor4"));
        assert_eq!(guess(0x303a, 0x1001), None, "every newer ESP32 with USB inside");
    }
}
