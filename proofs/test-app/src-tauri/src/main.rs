#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
//! Voltwren test app. The screen can ask for two things: list the ports, and upload one built-in program.
mod boards;
mod ports;
mod tools;

use boards::Board;
use std::sync::Mutex;
use std::time::Duration;
use tauri::{ipc::Channel, Manager, State};
use tools::Tools;

struct Core {
    tools: Tools,
    busy: Mutex<()>,
}

#[tauri::command]
fn list_ports() -> Result<Vec<ports::Port>, String> {
    ports::list()
}

#[tauri::command(async)]
fn upload(core: State<'_, Core>, board: String, port: String, on_line: Channel<String>) -> Result<String, String> {
    let _one_at_a_time = core.busy.try_lock().map_err(|_| "An upload is already running.")?;
    let board = Board::parse(&board)?;
    let port = ports::check(&port)?;
    let say = |l: &str| {
        let _ = on_line.send(l.to_owned());
    };
    core.tools.build(board, Some(&port), say)?;
    if ports::wait_for_text(&port, "Voltwren says hello", Duration::from_secs(10), say)? {
        Ok("It worked. The board is running the new program and its light should blink.".into())
    } else {
        Ok("Uploaded, but the board did not send its greeting. Check whether its light blinks.".into())
    }
}

/// `--self-test <board> <report file>` builds without a board, for the automated tests.
fn self_test(tools: &Tools, board: &str, report: &str) -> Result<(), String> {
    let mut text = String::new();
    let result = Board::parse(board).and_then(|b| {
        tools.build(b, None, |l| {
            text.push_str(l);
            text.push('\n');
        })
    });
    text.push_str(&format!("RESULT {result:?}\n"));
    std::fs::write(report, text).map_err(|e| e.to_string())?;
    result
}

fn main() {
    tauri::Builder::default()
        .setup(|app| {
            let tools = Tools { kit: app.path().resource_dir()?.join("tools"), data: app.path().app_local_data_dir()? };
            let args: Vec<String> = std::env::args().collect();
            if let [_, flag, board, report] = args.as_slice() {
                if flag == "--self-test" {
                    std::process::exit(self_test(&tools, board, report).is_err() as i32);
                }
            }
            app.manage(Core { tools, busy: Mutex::new(()) });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![list_ports, upload])
        .run(tauri::generate_context!())
        .expect("the app could not start");
}
