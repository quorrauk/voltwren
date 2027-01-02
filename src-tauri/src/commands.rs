//! Everything the screen may ask for. Each command checks its input, then hands over to one module.
use crate::esp32sim::{Esp32Sim, Input};
use crate::paths::Paths;
use crate::projects::{self, Board, Meta, PinMap, Project};
use crate::settings::{self, Settings};
use crate::tools::{Built, Cancel, Goal, Script, Tools};
use crate::{backup, circuits, history, journal, ports, readings, secrets, share, Res};
use serde::Serialize;
use serde_json::{json, Value};
use std::collections::BTreeMap;
use std::path::PathBuf;
use std::sync::Mutex;
use tauri::{ipc::Channel, AppHandle, Emitter, Manager, State};
use tauri_plugin_dialog::DialogExt;

pub struct Core {
    pub tools: Tools,
    /// The second one is for the other board, when two boards talk.
    pub sims: [Esp32Sim; 2],
    pub monitor: ports::Monitor,
    /// Set while a build, upload or check runs, so two never share the board.
    pub job: Mutex<Option<Cancel>>,
}

impl Core {
    fn paths(&self) -> &Paths {
        &self.tools.paths
    }
}

struct Busy<'a>(&'a Core, Cancel);

impl<'a> Busy<'a> {
    fn start(core: &'a Core) -> Res<Self> {
        let mut job = core.job.lock().unwrap();
        if job.is_some() {
            return Err("Wait for the current job to finish, or press Cancel.".into());
        }
        let c = Cancel::default();
        *job = Some(c.clone());
        Ok(Self(core, c))
    }
}
impl Drop for Busy<'_> {
    fn drop(&mut self) {
        *self.0.job.lock().unwrap() = None;
    }
}

/// Frees the board for another job, and tells whichever window was listening to it.
fn free_board(app: &AppHandle, core: &Core) {
    if core.monitor.close() {
        let _ = app.emit("serial-end", "Voltwren needed the board for something else, so it stopped listening.");
    }
}

type C<'a> = State<'a, Core>;
type Lines = Channel<String>;

fn say(lines: &Lines) -> impl FnMut(&str) + '_ {
    |l| {
        let _ = lines.send(l.chars().take(2000).collect());
    }
}

// ---- settings

#[tauri::command]
pub fn get_settings(core: C) -> Settings {
    settings::get(core.paths())
}
#[tauri::command]
pub fn save_settings(core: C, settings: Settings) -> Res<()> {
    settings::set(core.paths(), &settings)
}

// ---- projects

#[tauri::command]
pub fn list_projects(core: C) -> Res<Vec<Value>> {
    projects::list(core.paths())
}
#[tauri::command]
pub fn create_project(core: C, meta: Meta, wiring: Value, files: BTreeMap<String, String>) -> Res<Project> {
    let p = projects::create(core.paths(), meta, wiring, files)?;
    history::keep(core.paths(), &p.slug, "Started")?;
    Ok(p)
}
#[tauri::command]
pub fn open_project(core: C, slug: String) -> Res<Project> {
    projects::open(core.paths(), &slug)
}
#[tauri::command]
pub fn save_project(core: C, project: Project) -> Res<()> {
    projects::save(core.paths(), &project)
}
#[tauri::command]
pub fn delete_project(core: C, slug: String) -> Res<()> {
    projects::delete(core.paths(), &slug)
}

#[tauri::command]
pub fn circuit_list(core: C) -> Res<Vec<Value>> {
    circuits::list(core.paths())
}
#[tauri::command]
pub fn circuit_save(core: C, slug: Option<String>, circuit: Value) -> Res<String> {
    circuits::save(core.paths(), slug, &circuit)
}
#[tauri::command]
pub fn circuit_delete(core: C, slug: String) -> Res<()> {
    circuits::delete(core.paths(), &slug)
}

async fn pick_file(app: &AppHandle, title: &str, kind: &str, ends: &[&str]) -> Option<PathBuf> {
    let (send, got) = std::sync::mpsc::channel();
    app.dialog().file().set_title(title).add_filter(kind, ends).pick_file(move |f| {
        let _ = send.send(f);
    });
    tauri::async_runtime::spawn_blocking(move || got.recv().ok().flatten()).await.ok().flatten()?.into_path().ok()
}

async fn pick_save(app: &AppHandle, title: &str, name: &str, kind: &str, end: &str) -> Option<PathBuf> {
    let (send, got) = std::sync::mpsc::channel();
    app.dialog().file().set_title(title).set_file_name(name).add_filter(kind, &[end]).save_file(move |f| {
        let _ = send.send(f);
    });
    tauri::async_runtime::spawn_blocking(move || got.recv().ok().flatten()).await.ok().flatten()?.into_path().ok()
}

/// The core shows the file window itself, so the screen can never name a file outside the project folder.
#[tauri::command]
pub async fn import_sketch(app: AppHandle, core: C<'_>, board: Board) -> Res<Option<Project>> {
    let Some(f) = pick_file(&app, "Open an Arduino sketch", "Arduino sketch", &["ino"]).await else { return Ok(None) };
    projects::import_sketch(core.paths(), &f, board).map(Some)
}
#[tauri::command]
pub async fn import_shared(app: AppHandle, core: C<'_>) -> Res<Option<Project>> {
    let Some(f) = pick_file(&app, "Open a shared project", "Voltwren project", &["voltwren"]).await else { return Ok(None) };
    share::import(core.paths(), &crate::paths::read(&f, 100_000_000)?).map(Some)
}
/// Where a project that the person opened from Windows waits until the screen asks for it.
#[derive(Default)]
pub struct Opened(pub Mutex<Option<PathBuf>>);

/// Takes a `.voltwren` file from the way Windows started the app: one plain path and nothing else.
pub fn file_in(args: &[String]) -> Option<PathBuf> {
    let [_, file] = args else { return None };
    let f = PathBuf::from(file);
    let ours = f.extension().is_some_and(|e| e.eq_ignore_ascii_case("voltwren"));
    (ours && f.is_absolute() && f.is_file()).then_some(f)
}

/// The screen can't name the file. It only gets the one Windows handed over, once, checked like any shared project.
#[tauri::command]
pub fn opened_file(core: C, opened: State<Opened>) -> Res<Option<Project>> {
    let Some(f) = opened.0.lock().unwrap().take() else { return Ok(None) };
    share::import(core.paths(), &crate::paths::read(&f, 100_000_000)?).map(Some)
}
#[tauri::command]
pub fn share_warnings(core: C, slug: String) -> Res<Value> {
    let p = projects::open(core.paths(), &slug)?;
    Ok(json!({ "maybePatent": p.meta.maybe_patent, "secrets": share::find_secrets(&p) }))
}
#[tauri::command]
pub async fn export_shared(app: AppHandle, core: C<'_>, slug: String) -> Res<bool> {
    let name = format!("{}.voltwren", crate::paths::check_slug(&slug)?);
    let Some(f) = pick_save(&app, "Share a project", &name, "Voltwren project", "voltwren").await else { return Ok(false) };
    share::export(core.paths(), &slug, &f).map(|_| true)
}

/// The screen writes the netlist, but the person picks the place, and only a KiCad netlist of a sensible size is saved.
#[tauri::command]
pub async fn export_kicad(app: AppHandle, core: C<'_>, slug: String, text: String) -> Res<bool> {
    check_netlist(&text)?;
    if !core.paths().project(&slug)?.is_dir() {
        return Err("that project isn't there any more".into());
    }
    let Some(f) = pick_save(&app, "Send to KiCad", &format!("{slug}.net"), "KiCad netlist", "net").await else { return Ok(false) };
    crate::paths::write(&f, text.as_bytes()).map(|_| true)
}
fn check_netlist(text: &str) -> Res<()> {
    if text.len() > 1_000_000 || !text.starts_with("(export (version \"E\")") || text.contains('\0') {
        return Err("that isn't a KiCad netlist".into());
    }
    Ok(())
}

// ---- undo history

#[tauri::command]
pub fn history_list(core: C, slug: String) -> Res<Vec<history::Entry>> {
    history::list(core.paths(), &slug)
}
#[tauri::command]
pub fn history_keep(core: C, slug: String, label: String) -> Res<()> {
    history::keep(core.paths(), &slug, &label)
}
#[tauri::command]
pub fn history_restore(core: C, slug: String, id: String) -> Res<Project> {
    history::restore(core.paths(), &slug, &id)
}

// ---- invention log

#[tauri::command]
pub fn log_read(core: C, slug: String) -> Res<journal::Log> {
    journal::read(core.paths(), &slug)
}
#[tauri::command]
pub async fn log_add(app: AppHandle, core: C<'_>, slug: String, text: String, with_photo: bool) -> Res<Option<journal::Log>> {
    let photo = if with_photo {
        let Some(f) = pick_file(&app, "Add a photo", "Picture", &["jpg", "jpeg", "png", "webp"]).await else { return Ok(None) };
        vec![f]
    } else {
        vec![]
    };
    let who = settings::get(core.paths()).who;
    journal::add(core.paths(), &slug, &who, &text, &photo.iter().map(|p| p.as_path()).collect::<Vec<_>>()).map(Some)
}
#[tauri::command]
pub fn log_photo(core: C, slug: String, file: String) -> Res<String> {
    journal::photo(core.paths(), &slug, &file)
}
#[tauri::command]
pub async fn log_export(app: AppHandle, core: C<'_>, slug: String) -> Res<bool> {
    let name = format!("{}-evidence.zip", crate::paths::check_slug(&slug)?);
    let Some(f) = pick_save(&app, "Save the evidence pack", &name, "Zip file", "zip").await else { return Ok(false) };
    journal::evidence(core.paths(), &slug, &f).map(|_| true)
}

// ---- readings

#[tauri::command]
pub fn run_save(core: C, slug: String, name: String, csv: String) -> Res<()> {
    readings::save(core.paths(), &slug, &name, &csv)
}
#[tauri::command]
pub fn run_list(core: C, slug: String) -> Res<Vec<String>> {
    readings::list(core.paths(), &slug)
}
#[tauri::command]
pub fn run_read(core: C, slug: String, name: String) -> Res<String> {
    readings::read(core.paths(), &slug, &name)
}

// ---- secrets

#[tauri::command]
pub fn secret_names(core: C) -> Vec<String> {
    settings::private(core.paths()).secret_names
}
#[tauri::command]
pub fn secret_set(core: C, name: String, value: String) -> Res<()> {
    secrets::check_name(&name)?;
    secrets::check_value(&value)?;
    secrets::set("project", &name, &value)?;
    let mut s = settings::private(core.paths());
    if !s.secret_names.contains(&name) {
        s.secret_names.push(name);
        s.secret_names.sort();
        settings::set_private(core.paths(), &s)?;
    }
    Ok(())
}
#[tauri::command]
pub fn secret_delete(core: C, name: String) -> Res<()> {
    secrets::check_name(&name)?;
    secrets::delete("project", &name)?;
    let mut s = settings::private(core.paths());
    s.secret_names.retain(|n| *n != name);
    settings::set_private(core.paths(), &s)
}

/// Only the secrets the code names, and only while it is being built.
fn secrets_for(paths: &Paths, project: &Project) -> Res<Vec<(String, String)>> {
    let mut out = vec![];
    for name in settings::private(paths).secret_names {
        if project.files.values().any(|t| t.contains(&name)) {
            if let Some(v) = secrets::get("project", &name)? {
                out.push((name, v));
            }
        }
    }
    Ok(out)
}

// ---- backup

async fn pick_folder(app: &AppHandle, title: &str) -> Option<PathBuf> {
    let (send, got) = std::sync::mpsc::channel();
    app.dialog().file().set_title(title).pick_folder(move |f| {
        let _ = send.send(f);
    });
    tauri::async_runtime::spawn_blocking(move || got.recv().ok().flatten()).await.ok().flatten()?.into_path().ok()
}

#[tauri::command]
pub fn backup_state(core: C) -> Value {
    json!({ "ready": backup::is_set_up(core.paths()), "folder": settings::private(core.paths()).backup_folder, "last": backup::done(core.paths()).last })
}
#[tauri::command(async)]
pub fn backup_set_up(core: C, passphrase: String) -> Res<String> {
    backup::set_up(core.paths(), &passphrase)
}
#[tauri::command]
pub async fn backup_folder(app: AppHandle, core: C<'_>) -> Res<bool> {
    let Some(f) = pick_folder(&app, "Pick a folder that OneDrive, Google Drive or Dropbox already copies online").await else { return Ok(false) };
    let mut s = settings::private(core.paths());
    s.backup_folder = Some(f);
    settings::set_private(core.paths(), &s).map(|_| true)
}
fn cloud(core: &C) -> Res<PathBuf> {
    let folder = settings::private(core.paths()).backup_folder.ok_or("Pick a backup folder first.")?;
    folder.is_dir().then_some(folder).ok_or_else(|| "The backup folder is not there any more. Pick it again in Settings.".into())
}
#[tauri::command(async)]
pub fn backup_now(core: C, slug: String) -> Res<String> {
    let f = backup::back_up(core.paths(), &slug, &cloud(&core)?)?;
    Ok(f.file_name().unwrap_or_default().to_string_lossy().into_owned())
}
/// Backs up every project that changed. One at a time, because two could fight over the same file.
#[tauri::command(async)]
pub fn backup_changed(core: C) -> Res<Value> {
    static ONE: Mutex<()> = Mutex::new(());
    let Ok(_one) = ONE.try_lock() else { return Ok(json!({ "made": 0, "problem": null })) };
    let (made, problem) = backup::back_up_changed(core.paths(), &cloud(&core)?)?;
    Ok(json!({ "made": made, "problem": problem }))
}
#[tauri::command]
pub async fn backup_restore_all(app: AppHandle, core: C<'_>, key: String) -> Res<Option<Value>> {
    let Some(f) = pick_folder(&app, "Pick the folder with your backups in it").await else { return Ok(None) };
    let p = core.paths().clone();
    let (opened, failed) = tauri::async_runtime::spawn_blocking(move || backup::restore_all(&p, &f, &key)).await.map_err(|e| e.to_string())??;
    Ok(Some(json!({ "opened": opened, "failed": failed })))
}
#[tauri::command]
pub async fn backup_restore(app: AppHandle, core: C<'_>, key: String) -> Res<Option<String>> {
    let Some(f) = pick_file(&app, "Open a backup", "Voltwren backup", &["vwbackup"]).await else { return Ok(None) };
    let p = core.paths().clone();
    tauri::async_runtime::spawn_blocking(move || backup::restore(&p, &f, &key)).await.map_err(|e| e.to_string())?.map(Some)
}

// ---- where the projects are

pub struct Home {
    /// Documents\Voltwren.
    pub usual: PathBuf,
    /// The folder the person picked, until they say yes. The screen can never name one.
    pub picked: Mutex<Option<PathBuf>>,
}

#[tauri::command]
pub fn projects_folder(core: C, home: State<Home>) -> Value {
    let now = &core.paths().projects;
    json!({ "folder": now, "usual": *now == home.usual })
}
/// Asks for a folder, or takes the usual one. Nothing changes until `projects_folder_use`.
#[tauri::command]
pub async fn projects_folder_pick(app: AppHandle, core: C<'_>, home: State<'_, Home>, usual: bool) -> Res<Option<Value>> {
    let f = if usual {
        std::fs::create_dir_all(&home.usual).map_err(|e| e.to_string())?;
        home.usual.clone()
    } else {
        let Some(f) = pick_folder(&app, "Pick the folder to keep your projects in").await else { return Ok(None) };
        crate::tools::plain(f)
    };
    if f == core.paths().projects {
        return Err("Your projects are already in that folder.".into());
    }
    projects::check_home(core.paths(), &f)?;
    // The old folder may be on a drive that isn't plugged in. Then there is nothing to copy.
    let mine = projects::list(core.paths()).map_or(0, |l| l.len());
    let there = projects::list(&Paths { projects: f.clone(), ..core.paths().clone() })?.len();
    *home.picked.lock().unwrap() = Some(f.clone());
    Ok(Some(json!({ "folder": f, "mine": mine, "there": there })))
}
/// Copies the projects if asked, remembers the folder, and starts Voltwren again so that everything uses it.
#[tauri::command]
pub async fn projects_folder_use(app: AppHandle, core: C<'_>, home: State<'_, Home>, copy: bool) -> Res<()> {
    let _busy = Busy::start(&core)?;
    let f = home.picked.lock().unwrap().take().ok_or("Pick a folder first.")?;
    if copy {
        let (p, to) = (core.paths().clone(), f.clone());
        tauri::async_runtime::spawn_blocking(move || projects::copy_all(&p, &to)).await.map_err(|e| e.to_string())??;
    }
    let mut s = settings::private(core.paths());
    s.projects_folder = (f != home.usual).then_some(f);
    settings::set_private(core.paths(), &s)?;
    core.sims.iter().for_each(Esp32Sim::stop);
    app.restart();
}

// ---- new versions of Voltwren

/// The new version that was found, until the person installs it.
#[derive(Default)]
pub struct Newer(Mutex<Option<tauri_plugin_updater::Update>>);

/// Looks for a newer version. The address and the key that must have signed it are fixed in tauri.conf.json.
#[tauri::command]
pub async fn update_check(app: AppHandle, newer: State<'_, Newer>) -> Res<Option<Value>> {
    use tauri_plugin_updater::UpdaterExt;
    let found = app.updater().map_err(|e| e.to_string())?.check().await.map_err(|e| match e {
        // GitHub was not reached, or the newest release has no update file.
        tauri_plugin_updater::Error::ReleaseNotFound => "Voltwren could not find out about new versions. Check your internet, then try again later. This version still works.".to_string(),
        e => format!("Voltwren could not look for a new version. {e}"),
    })?;
    let say = found.as_ref().map(|u| json!({ "version": u.version, "notes": u.body }));
    *newer.0.lock().unwrap() = found;
    Ok(say)
}
/// Downloads the version that was found, checks its signature, and starts its installer. Windows then closes this one.
#[tauri::command]
pub async fn update_install(app: AppHandle, core: C<'_>, newer: State<'_, Newer>) -> Res<()> {
    if core.job.lock().unwrap().is_some() {
        return Err("Voltwren is still building or uploading. Try again when it has finished.".into());
    }
    let found = newer.0.lock().unwrap().clone().ok_or("There is no new version to install.")?;
    let file = found.download(|_, _| {}, || {}).await.map_err(|e| format!("The new version could not be downloaded, so nothing has changed. {e}"))?;
    core.sims.iter().for_each(Esp32Sim::stop);
    found.install(file).map_err(|e| format!("The new version could not be installed. {e}"))?;
    app.restart();
}

// ---- build, upload, simulate

#[tauri::command(async)]
pub fn build(core: C, slug: String, stand_in: Option<PinMap>, stepped: Option<BTreeMap<String, String>>, lines: Lines) -> Res<Built> {
    let busy = Busy::start(&core)?;
    let mut p = projects::open(core.paths(), &slug)?;
    // A copy of the code with stops in it, for the simulator only. It goes through the same checks as any project's code.
    if let Some(files) = stepped {
        projects::check_files(&files, p.meta.main_file())?;
        p.files = files;
    }
    let approved = settings::private(core.paths()).approved;
    core.tools.build(&p, &secrets_for(core.paths(), &p)?, &approved, Goal::Simulate(stand_in.as_ref()), &busy.1, say(&lines))
}

#[tauri::command]
pub fn approve_scripts(core: C, scripts: Vec<Script>) -> Res<()> {
    let mut s = settings::private(core.paths());
    for mut x in scripts.into_iter().take(50) {
        if x.sha.len() == 64 && !s.approved.contains(&Script { text: String::new(), ..x.clone() }) {
            x.text.clear();
            s.approved.push(x);
        }
    }
    settings::set_private(core.paths(), &s)
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase", tag = "kind")]
pub enum Uploaded {
    Done,
    /// The ESP32 has no MicroPython yet. Putting it on wipes the board, so ask first.
    NeedsMicropython,
    Ask { scripts: Vec<Script> },
    Failed { output: String },
}

#[tauri::command(async)]
pub fn upload(app: AppHandle, core: C, slug: String, port: String, install_micropython: bool, lines: Lines) -> Res<Uploaded> {
    let busy = Busy::start(&core)?;
    let p = projects::open(core.paths(), &slug)?;
    let port = ports::present(&port)?;
    free_board(&app, &core);
    let hidden = secrets_for(core.paths(), &p)?;
    if p.meta.lang == projects::Lang::Python {
        let ok = core.tools.copy_python(&p, &hidden, &port, install_micropython, &busy.1, say(&lines))?;
        return Ok(if ok { Uploaded::Done } else { Uploaded::NeedsMicropython });
    }
    let approved = settings::private(core.paths()).approved;
    Ok(match core.tools.build(&p, &hidden, &approved, Goal::Upload(&port), &busy.1, say(&lines))? {
        Built::Hex { .. } | Built::Ready => Uploaded::Done,
        Built::Ask { scripts } => Uploaded::Ask { scripts },
        Built::Failed { output } => Uploaded::Failed { output },
    })
}

/// The three things a board needs before it can take uploads over Wi-Fi.
const WIRELESS: [&str; 3] = ["WIFI_NAME", "WIFI_PASSWORD", "WIRELESS_PASSWORD"];

/// Makes the password for wireless uploads the first time. Gives the names the person still has to fill in.
#[tauri::command]
pub fn wireless_ready(core: C) -> Res<Vec<String>> {
    if secrets::get("project", WIRELESS[2])?.is_none() {
        let mut b = [0u8; 16];
        getrandom::fill(&mut b).map_err(|e| format!("Windows could not make a random password: {e}"))?;
        secret_set(core.clone(), WIRELESS[2].into(), b.iter().map(|x| format!("{x:02x}")).collect())?;
    }
    let have = settings::private(core.paths()).secret_names;
    Ok(WIRELESS.iter().filter(|n| !have.iter().any(|h| h == *n)).map(|n| n.to_string()).collect())
}

#[tauri::command(async)]
pub fn upload_wireless(core: C, slug: String, address: String, lines: Lines) -> Res<Uploaded> {
    crate::tools::check_address(&address)?;
    let busy = Busy::start(&core)?;
    let p = projects::open(core.paths(), &slug)?;
    if p.meta.board.is_uno() || p.meta.lang != projects::Lang::Cpp {
        return Err("Only Arduino programs on an ESP32 can be sent over Wi-Fi.".into());
    }
    let hidden = secrets_for(core.paths(), &p)?;
    // Without all three, the new program would cut the board off from the next wireless upload.
    if WIRELESS.iter().any(|n| !hidden.iter().any(|(h, _)| h == n)) {
        return Err("This project isn't ready for wireless uploads. Follow the steps in the Wireless tab first.".into());
    }
    let password = hidden.iter().find(|(n, _)| n == WIRELESS[2]).map(|(_, v)| v.clone()).unwrap_or_default();
    let approved = settings::private(core.paths()).approved;
    match core.tools.build(&p, &hidden, &approved, Goal::Check, &busy.1, say(&lines))? {
        Built::Ask { scripts } => return Ok(Uploaded::Ask { scripts }),
        Built::Failed { output } => return Ok(Uploaded::Failed { output }),
        Built::Hex { .. } | Built::Ready => {}
    }
    if core.tools.send_wireless(&p, &address, &password, &busy.1, say(&lines))? {
        Ok(Uploaded::Done)
    } else {
        Err("The board didn't take the program. Check that it is switched on, near your Wi-Fi, and on the same network as this computer. If Windows asks about Python and your network, allow private networks.".into())
    }
}

// ---- the person's own folder and parts

#[tauri::command]
pub fn open_terminal(core: C, slug: String) -> Res<()> {
    crate::tools::open_terminal(&core.paths().project(&slug)?)
}

/// One part from the person's Sparkbench list. Only its name and the words that describe it come in.
#[derive(Serialize, serde::Deserialize, Debug, PartialEq)]
pub struct OwnPart {
    name: String,
    #[serde(default, rename = "match")]
    words: Vec<String>,
}

fn read_parts(bytes: &[u8]) -> Res<Vec<OwnPart>> {
    #[derive(serde::Deserialize)]
    struct File {
        app: String,
        parts: Vec<OwnPart>,
    }
    let f: File = serde_json::from_slice(bytes).map_err(|_| "That isn't a Sparkbench parts file.")?;
    if f.app != "sparkbench-parts" {
        return Err("That isn't a Sparkbench parts file.".into());
    }
    let short = |s: &str| s.chars().filter(|c| !c.is_control()).take(120).collect::<String>();
    Ok(f.parts.iter().take(1000).map(|p| OwnPart { name: short(&p.name), words: p.words.iter().take(10).map(|w| short(w)).collect() }).filter(|p| !p.name.is_empty()).collect())
}

#[tauri::command]
pub async fn import_parts(app: AppHandle, core: C<'_>) -> Res<Option<Vec<OwnPart>>> {
    let Some(f) = pick_file(&app, "Open your Sparkbench parts file", "Sparkbench parts", &["json"]).await else { return Ok(None) };
    let parts = read_parts(&crate::paths::read(&f, 5_000_000)?)?;
    crate::paths::write(&core.paths().data.join("parts.json"), &serde_json::to_vec(&parts).map_err(|e| e.to_string())?)?;
    Ok(Some(parts))
}
#[tauri::command]
pub fn own_parts(core: C) -> Vec<OwnPart> {
    crate::paths::read(&core.paths().data.join("parts.json"), 5_000_000).ok().and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or_default()
}

#[test]
fn takes_only_names_from_a_parts_file() {
    let f = br#"{"app":"sparkbench-parts","v":1,"parts":[{"id":"a","name":"Red LED\u0007","match":["LED"],"pics":["data:x"]},{"name":""}]}"#;
    assert_eq!(read_parts(f).unwrap(), [OwnPart { name: "Red LED".into(), words: vec!["LED".into()] }]);
    assert!(read_parts(b"{\"app\":\"other\",\"parts\":[]}").is_err());
    assert!(read_parts(b"[]").is_err());
}

#[tauri::command]
pub fn cancel_job(core: C) {
    if let Some(c) = core.job.lock().unwrap().as_ref() {
        c.cancel();
    }
}

#[tauri::command(async)]
pub fn sim_start(core: C, second: bool, slug: String, events: Channel<Value>) -> Res<()> {
    let image = {
        let busy = Busy::start(&core)?;
        let board = projects::open(core.paths(), &slug)?.meta.board;
        core.tools.esp32_image(&slug, board, &busy.1)?
    };
    core.sims[second as usize].start(core.paths(), &image, move |kind, text| {
        let _ = events.send(json!([kind, text]));
    })
}
#[tauri::command]
pub fn sim_send(core: C, second: bool, inputs: Vec<Input>) -> Res<()> {
    core.sims[second as usize].send(&inputs)
}
#[tauri::command]
pub fn sim_stop(core: C, second: bool) {
    core.sims[second as usize].stop();
}

// ---- libraries

#[tauri::command(async)]
pub fn library_search(core: C, words: String) -> Res<Vec<Value>> {
    let ok = (2..=60).contains(&words.len()) && words.chars().all(|c| c.is_alphanumeric() || " -_.".contains(c)) && !words.starts_with('-');
    if !ok {
        return Err("Search with letters and numbers only.".into());
    }
    let busy = Busy::start(&core)?;
    let mut found = vec![];
    let ok = core.tools.job(&["search", &words], &core.paths().data, &busy.1, |l| {
        if let Some(v) = l.strip_prefix("@library ").and_then(|j| serde_json::from_str(j).ok()) {
            found.push(v);
        }
    })?;
    if !ok {
        return Err("The library list could not be reached. Check your internet connection.".into());
    }
    Ok(found)
}
#[tauri::command(async)]
pub fn library_licences(core: C, slug: String) -> Res<Vec<Value>> {
    let busy = Busy::start(&core)?;
    let p = projects::open(core.paths(), &slug)?;
    let dir = core.paths().build_dir(&slug)?;
    let mut found = vec![];
    // Either build has the libraries, whichever the person made first.
    let envs = [p.meta.board.sim_env(), p.meta.board.board_env()];
    if let Some(env) = envs.into_iter().find(|e| dir.join(".pio").join("libdeps").join(e).is_dir()) {
        let d = dir.to_str().ok_or("bad folder name")?;
        core.tools.job(&["licences", d, env], &dir, &busy.1, |l| {
            if let Some(v) = l.strip_prefix("@licence ").and_then(|j| serde_json::from_str(j).ok()) {
                found.push(v);
            }
        })?;
    }
    Ok(found)
}

// ---- boards

#[tauri::command]
pub fn list_ports() -> Res<Vec<ports::Port>> {
    ports::list()
}

#[derive(Serialize)]
pub struct Check {
    pub step: &'static str,
    pub ok: bool,
    pub say: String,
}

/// Checks cable, driver and board in turn, and stops at the first thing that is wrong.
#[tauri::command(async)]
pub fn check_board(app: AppHandle, core: C, port: Option<String>) -> Res<Value> {
    let busy = Busy::start(&core)?;
    free_board(&app, &core);
    let mut steps = vec![];
    let mut add = |step, ok, say: String| steps.push(Check { step, ok, say });
    let found = ports::list()?;
    let chosen = match &port {
        Some(p) => found.iter().find(|x| x.name == *p),
        None => found.first(),
    };
    let Some(port) = chosen else {
        match ports::missing_driver() {
            Some(d) => {
                add("Cable", true, "Windows can see something plugged in.".into());
                add("Driver", false, format!("Windows needs the {d} driver for this board. Install it, then unplug the board and plug it back in."));
            }
            None => add("Cable", false, "Windows can't see a board. Try another USB cable first: many charge but carry no data. Then try another USB socket.".into()),
        }
        return Ok(json!({ "steps": steps, "board": null, "port": null }));
    };
    add("Cable", true, format!("Found on {}.", port.name));
    add("Driver", true, format!("Windows calls it \"{}\".", port.label));
    let mut board = None;
    if port.likely == Some("unor4") {
        // Its USB number says what it is. The other questions would only confuse it.
        board = port.likely;
        add("Board", true, "This is an Arduino Uno R4 WiFi, or a copy such as the Freenove Control Board V5 WiFi. It is ready.".into());
        return Ok(json!({ "steps": steps, "board": board, "port": port.name }));
    }
    match ports::is_uno(&port.name) {
        Err(e) => add("Port", false, e),
        Ok(true) => {
            board = Some("uno");
            add("Board", true, "An Arduino Uno answered. It is ready.".into());
        }
        Ok(false) => {
            let mut chip = None;
            let mut keep = |l: &str| {
                if let Some(i) = l.find("ESP32") {
                    chip.get_or_insert_with(|| l[i..].split([' ', ',', '(']).next().unwrap_or("ESP32").to_string());
                }
            };
            core.tools.job(&["esp32-check", &port.name], &core.paths().data, &busy.1, &mut keep)?;
            match chip.as_deref() {
                Some(c) if c.starts_with("ESP32-S3") => {
                    board = Some("xiao");
                    add("Board", true, "An ESP32-S3 answered. Voltwren treats it as a XIAO ESP32-S3. If yours is a bigger ESP32-S3 board, its pins have other names.".into());
                }
                Some(c) if c.starts_with("ESP32-C3") => {
                    board = Some("c3");
                    add("Board", true, "An ESP32-C3 answered. It is ready.".into());
                }
                Some(c) if ["ESP32-S2", "ESP32-C2", "ESP32-C5", "ESP32-C6", "ESP32-H2", "ESP32-P4"].iter().any(|x| c.starts_with(x)) => {
                    add("Board", false, format!("This is an {c}. Voltwren doesn't know that one yet. It knows the original ESP32, the XIAO ESP32-S3 and the ESP32-C3."));
                }
                Some(_) => {
                    board = Some("esp32");
                    add("Board", true, "An ESP32 answered. It is ready.".into());
                }
                None => add("Board", false, "Something is plugged in, but it did not answer as a board Voltwren knows. On an ESP32, hold the BOOT button and check again. On an Uno, unplug anything on pins 0 and 1.".into()),
            }
        }
    }
    Ok(json!({ "steps": steps, "board": board, "port": port.name }))
}

#[tauri::command(async)]
pub fn monitor_open(app: AppHandle, core: C, port: String, baud: u32) -> Res<()> {
    if core.job.lock().unwrap().is_some() {
        return Err("Wait for the upload to finish.".into());
    }
    let port = ports::present(&port)?;
    let ended = app.clone();
    core.monitor.open(&port, baud, move |t| { let _ = app.emit("serial", t); }, move |t| { let _ = ended.emit("serial-end", t); })
}
#[tauri::command(async)]
pub fn monitor_close(core: C) {
    core.monitor.close();
}
#[tauri::command]
pub fn monitor_send(core: C, text: String) -> Res<()> {
    if text.len() > 1000 {
        return Err("That is too long to send at once.".into());
    }
    core.monitor.send(&text)
}
#[tauri::command]
pub async fn monitor_window(app: AppHandle) -> Res<()> {
    if let Some(w) = app.get_webview_window("monitor") {
        return w.set_focus().map_err(|e| e.to_string());
    }
    tauri::WebviewWindowBuilder::new(&app, "monitor", tauri::WebviewUrl::App("index.html".into()))
        .title("Serial monitor")
        .inner_size(720.0, 520.0)
        .build()
        .map(|_| ())
        .map_err(|e| e.to_string())
}

#[test]
fn opens_only_a_real_project_file() {
    let d = tempfile::tempdir().unwrap();
    let good = d.path().join("a b.voltwren");
    std::fs::write(&good, "x").unwrap();
    std::fs::write(d.path().join("a.exe"), "x").unwrap();
    let args = |a: &[&str]| std::iter::once("voltwren").chain(a.iter().copied()).map(String::from).collect::<Vec<_>>();
    let g = good.to_str().unwrap();
    assert_eq!(file_in(&args(&[g])), Some(good.clone()));
    assert_eq!(file_in(&args(&[])), None);
    assert_eq!(file_in(&args(&[g, "--self-test"])), None);
    for bad in ["a b.voltwren", d.path().join("a.exe").to_str().unwrap(), d.path().join("gone.voltwren").to_str().unwrap()] {
        assert_eq!(file_in(&args(&[bad])), None, "{bad}");
    }
}

#[cfg(test)]
mod tests {
    use super::check_netlist;

    #[test]
    fn only_a_kicad_netlist_is_saved() {
        assert!(check_netlist("(export (version \"E\")\n  (design))\n").is_ok());
        assert!(check_netlist("@echo off").is_err());
        assert!(check_netlist("(export (version \"E\")\0").is_err());
        assert!(check_netlist(&format!("(export (version \"E\"){}", " ".repeat(1_000_000))).is_err());
    }
}
