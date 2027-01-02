#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
//! Voltwren's core. The screens can't touch files, USB or other programs. They ask the core, and it decides.
mod backup;
mod circuits;
mod commands;
mod esp32sim;
mod history;
mod journal;
mod paths;
mod ports;
mod projects;
mod readings;
mod secrets;
mod settings;
mod share;
mod tools;

use commands::*;
use std::sync::Mutex;
use tauri::Manager;

/// Errors are plain sentences for the person at the screen.
pub type Res<T> = Result<T, String>;

pub fn hash(bytes: &[u8]) -> String {
    use sha2::Digest;
    sha2::Sha256::digest(bytes).iter().map(|b| format!("{b:02x}")).collect()
}

/// The time now in UTC, such as 2026-12-30T15:00:00Z.
pub fn now() -> String {
    let t = time::OffsetDateTime::now_utc().replace_nanosecond(0).unwrap_or(time::OffsetDateTime::UNIX_EPOCH);
    t.format(&time::format_description::well_known::Rfc3339).unwrap_or_default()
}

/// `--self-test <folder> <report file>`: builds every project in a folder and simulates the ESP32 one,
/// so the automated tests exercise the installed app with no board and no clicks.
fn self_test(paths: &paths::Paths, folder: &str, report: &str) -> Res<()> {
    let tools = tools::Tools { paths: paths.clone() };
    let mut log = String::new();
    let mut good = true;
    let hidden = [("WIFI_NAME", "home"), ("WIFI_PASSWORD", "a\"b\\c"), ("WIRELESS_PASSWORD", "test only")].map(|(n, v)| (n.to_string(), v.to_string()));
    for e in std::fs::read_dir(folder).map_err(|e| e.to_string())?.flatten() {
        let start = std::time::Instant::now();
        let bytes = std::fs::read(e.path()).map_err(|e| e.to_string())?;
        let project = share::import(paths, &bytes)?;
        let cancel = tools::Cancel::default();
        let mut result = tools.build(&project, &hidden, &[], tools::Goal::Simulate(None), &cancel, |_| {});
        let board = project.meta.board;
        if matches!(result, Ok(tools::Built::Ready)) {
            result = tools.esp32_image(&project.slug, board, &cancel).and_then(|image| {
                if project.files.contains_key("talk.h") {
                    return two_boards(paths, &image);
                }
                let (send, got) = std::sync::mpsc::channel();
                let sim = esp32sim::Esp32Sim::default();
                sim.start(paths, &image, move |k, t| { let _ = send.send((k.to_string(), t)); })?;
                // A program with stops waits for these two pins before it goes on. Others never look at them.
                let (mut level, mut stops) = (false, 0);
                let mut go = |on: bool| {
                    level = on && !level;
                    let _ = sim.send(&[esp32sim::Input::Pin { gpio: 37, level: false }, esp32sim::Input::Pin { gpio: 38, level }]);
                };
                go(false);
                let end = std::time::Instant::now() + std::time::Duration::from_secs(30);
                let mut text = String::new();
                while std::time::Instant::now() < end && !text.contains("SELF-TEST OK") {
                    match got.recv_timeout(std::time::Duration::from_secs(1)) {
                        Ok((k, t)) if k == "serial" => {
                            if t.contains('\u{2}') {
                                go(true);
                                stops += 1;
                            }
                            text.push_str(&t);
                        }
                        Ok((k, _)) if k == "end" => break,
                        _ => {}
                    }
                }
                let stopped = !project.files.contains_key("voltwren_step.h") || stops > 20;
                if text.contains("SELF-TEST OK") && stopped { Ok(tools::Built::Ready) } else { Err(format!("After {stops} stops, the simulator said: {text}")) }
            });
        }
        // A board with a stand-in has a second build, for the board itself.
        if board.sim_env() != board.board_env() && matches!(result, Ok(tools::Built::Hex { .. } | tools::Built::Ready)) {
            result = tools.build(&project, &hidden, &[], tools::Goal::Check, &cancel, |_| {});
        }
        let ok = matches!(result, Ok(tools::Built::Hex { .. } | tools::Built::Ready));
        good &= ok;
        let detail = if ok { String::new() } else { format!("{result:?}").replace("\\n", "\n") };
        log.push_str(&format!("{} {} in {} s {detail}\n", if ok { "PASS" } else { "FAIL" }, project.slug, start.elapsed().as_secs()));
    }
    std::fs::write(report, log).map_err(|e| e.to_string())?;
    good.then_some(()).ok_or_else(|| "failed".into())
}

/// Runs the same program on two simulated boards and carries their messages, as the screens do.
/// Each one says OK when it has heard the other.
fn two_boards(paths: &paths::Paths, image: &std::path::Path) -> Res<tools::Built> {
    let copy = image.with_file_name("flash-2.bin");
    std::fs::copy(image, &copy).map_err(|e| e.to_string())?;
    let sims = [esp32sim::Esp32Sim::default(), esp32sim::Esp32Sim::default()];
    let (send, got) = std::sync::mpsc::channel();
    for (i, file) in [image, &copy].into_iter().enumerate() {
        let send = send.clone();
        sims[i].start(paths, file, move |k, t| { if k == "serial" { let _ = send.send((i, t)); } })?;
        let idle: Vec<_> = [37, 38].map(|gpio| esp32sim::Input::Pin { gpio, level: true }).into();
        let _ = sims[i].send(&idle);
    }
    let mut text = [String::new(), String::new()];
    let mut read = [0, 0];
    let end = std::time::Instant::now() + std::time::Duration::from_secs(40);
    while std::time::Instant::now() < end && !text.iter().all(|t| t.contains("SELF-TEST OK")) {
        let Ok((i, t)) = got.recv_timeout(std::time::Duration::from_secs(1)) else { continue };
        text[i].push_str(&t);
        while let Some((message, used)) = text[i][read[i]..].split_once('\u{3}').and_then(|(before, m)| m.split_once('\u{4}').map(|(m, _)| (m.to_owned(), before.len() + m.len() + 2))) {
            read[i] += used;
            let _ = sims[1 - i].send(&[esp32sim::Input::Serial { text: format!("\u{1}{message}\n") }]);
        }
    }
    sims.iter().for_each(esp32sim::Esp32Sim::stop);
    if text.iter().all(|t| t.contains("SELF-TEST OK")) { Ok(tools::Built::Ready) } else { Err(format!("The two boards said: {text:?}")) }
}

fn main() {
    let builder = tauri::Builder::default();
    // Opening a project file while Voltwren is running hands the file to the window that is already there.
    #[cfg(windows)]
    let builder = builder.plugin(tauri_plugin_single_instance::init(|app, args, _| {
        if let Some(w) = app.get_webview_window("main") {
            let _ = w.unminimize();
            let _ = w.set_focus();
        }
        if let (Some(f), Some(o)) = (file_in(&args), app.try_state::<Opened>()) {
            *o.0.lock().unwrap() = Some(f);
            let _ = tauri::Emitter::emit(app, "opened", ());
        }
    }));
    builder
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .setup(|app| {
            let docs = app.path().document_dir().or_else(|_| app.path().home_dir())?;
            let usual = tools::plain(docs.join("Voltwren"));
            let mut paths = paths::Paths {
                projects: usual.clone(),
                data: tools::plain(app.path().app_local_data_dir()?),
                kit: tools::plain(app.path().resource_dir()?.join("kit")),
            };
            std::fs::create_dir_all(&paths.data)?;
            let args: Vec<String> = std::env::args().collect();
            if let [_, flag, folder, report] = args.as_slice() {
                if flag == "--self-test" {
                    std::process::exit(self_test(&paths, folder, report).is_err() as i32);
                }
            }
            if let Some(f) = settings::private(&paths).projects_folder {
                paths.projects = f;
            }
            app.manage(Home { usual, picked: Mutex::new(None) });
            app.manage(Newer::default());
            app.manage(Opened(Mutex::new(file_in(&args))));
            app.manage(Core {
                tools: tools::Tools { paths },
                sims: Default::default(),
                monitor: Default::default(),
                job: Mutex::new(None),
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_settings, save_settings, list_projects, create_project, open_project, save_project, delete_project, circuit_list, circuit_save, circuit_delete,
            import_sketch, import_shared, opened_file, share_warnings, export_shared, history_list, history_keep, history_restore,
            log_read, log_add, log_photo, log_export, export_kicad, run_save, run_list, run_read, secret_names, secret_set,
            secret_delete, projects_folder, projects_folder_pick, projects_folder_use, backup_state, backup_set_up, backup_folder, backup_now, backup_changed, backup_restore, backup_restore_all, update_check, update_install, build,
            approve_scripts, upload, cancel_job, sim_start, sim_send, sim_stop, library_search, library_licences,
            list_ports, open_terminal, wireless_ready, upload_wireless, import_parts, own_parts, check_board, monitor_open, monitor_close, monitor_send, monitor_window
        ])
        .run(tauri::generate_context!())
        .expect("Voltwren could not start");
}
