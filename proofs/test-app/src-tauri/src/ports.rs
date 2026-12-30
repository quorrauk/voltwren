//! USB ports: finding boards and reading what they print.
use crate::boards::Board;
use serde::Serialize;
use std::io::Read;
use std::time::{Duration, Instant};

#[derive(Serialize)]
pub struct Port {
    pub name: String,
    pub label: String,
    pub board: Option<&'static str>,
}

pub fn list() -> Result<Vec<Port>, String> {
    let found = serialport::available_ports().map_err(|e| format!("Windows could not list the ports: {e}"))?;
    Ok(found
        .into_iter()
        .filter_map(|p| match p.port_type {
            serialport::SerialPortType::UsbPort(usb) => Some(Port {
                name: p.port_name,
                label: usb.product.unwrap_or_else(|| "USB device".into()),
                board: Board::from_usb(usb.vid, usb.pid).map(Board::id),
            }),
            _ => None,
        })
        .collect())
}

/// Accepts a port only if it is plugged in right now.
pub fn check(name: &str) -> Result<String, String> {
    list()?
        .into_iter()
        .map(|p| p.name)
        .find(|n| n == name)
        .ok_or_else(|| "That port is not there any more. Press \"Look for boards\" again.".into())
}

/// Reads the port until `wanted` appears, so we know the new program is running.
pub fn wait_for_text(name: &str, wanted: &str, limit: Duration, mut line: impl FnMut(&str)) -> Result<bool, String> {
    let mut port = serialport::new(name, 115_200)
        .timeout(Duration::from_millis(200))
        .open()
        .map_err(|e| format!("Uploaded, but the port could not be read: {e}"))?;
    let (start, mut text, mut buf) = (Instant::now(), String::new(), [0u8; 256]);
    while start.elapsed() < limit && text.len() < 16_384 {
        match port.read(&mut buf) {
            Ok(n) => text.push_str(&String::from_utf8_lossy(&buf[..n])),
            Err(e) if e.kind() == std::io::ErrorKind::TimedOut => {}
            Err(e) => return Err(format!("Uploaded, but the board stopped answering: {e}")),
        }
        if let Some(found) = text.lines().find(|l| l.contains(wanted)) {
            line(&format!("The board says: {found}"));
            return Ok(true);
        }
    }
    Ok(false)
}
