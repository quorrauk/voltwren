//! Projects are ordinary folders in Documents\Voltwren, or in the folder the person chose.
use crate::paths::{self, check_source_name, slug_from, Paths, MAX_FILES, MAX_SOURCE};
use crate::Res;
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::fs;
use std::path::Path;

#[derive(Clone, Copy, PartialEq, Eq, Debug, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Board {
    Uno,
    /// The Uno R4 WiFi and boards like it.
    UnoR4,
    Esp32,
    /// The Seeed Studio XIAO ESP32-S3.
    Xiao,
    /// The ESP32-C3 Super Mini.
    C3,
}

impl Board {
    /// Runs on the Uno simulator. The rest run on the ESP32 one.
    pub fn is_uno(self) -> bool {
        matches!(self, Self::Uno | Self::UnoR4)
    }
    /// The build for the simulator. An older Uno or an original ESP32 stands in for the newer boards.
    pub fn sim_env(self) -> &'static str {
        match self {
            Self::Uno | Self::UnoR4 => "uno",
            Self::Esp32 => "esp32",
            Self::Xiao | Self::C3 => "standin",
        }
    }
    /// The build for the real board.
    pub fn board_env(self) -> &'static str {
        match self {
            Self::Uno => "uno",
            Self::UnoR4 => "unor4",
            Self::Esp32 => "esp32",
            Self::Xiao => "xiao",
            Self::C3 => "c3",
        }
    }
    /// The pins of a board that an original ESP32 stands in for.
    pub fn stand_in(self) -> Option<StandIn> {
        match self {
            Self::Xiao => Some(StandIn { gpios: &[1, 2, 3, 4, 5, 6, 7, 8, 9, 21, 43, 44], pins_h: include_str!("../pins/xiao.h") }),
            Self::C3 => Some(StandIn { gpios: &[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 20, 21], pins_h: include_str!("../pins/c3.h") }),
            _ => None,
        }
    }
}

pub struct StandIn {
    pub gpios: &'static [u8],
    pub pins_h: &'static str,
}
/// Original ESP32 pins that are free to play another board's.
const FREE: [u8; 22] = [2, 4, 5, 13, 14, 15, 16, 17, 18, 19, 21, 22, 23, 25, 26, 27, 32, 33, 34, 35, 36, 39];

/// Which simulator pin plays each of the board's pins.
pub type PinMap = BTreeMap<u8, u8>;

impl StandIn {
    /// A map for when the screen has nothing special to ask for.
    pub fn any_map(&self) -> PinMap {
        self.gpios.iter().copied().zip(FREE).collect()
    }
    /// The code that makes the Arduino tools use the map. It holds numbers only, and only ones on the lists above.
    pub fn remap_cpp(&self, map: &PinMap) -> Res<String> {
        let mut used = std::collections::BTreeSet::new();
        let ok = map.len() == self.gpios.len() && map.iter().all(|(k, v)| self.gpios.contains(k) && FREE.contains(v) && used.insert(v));
        if !ok {
            return Err("The simulator can't match those pins.".into());
        }
        let to: String = map.iter().map(|(k, v)| format!("    case {k}: return {v};\n")).collect();
        let back: String = map.iter().map(|(k, v)| format!("    case {v}: return {k};\n")).collect();
        Ok(format!(
            "#include \"Arduino.h\"\n\nint8_t digitalPinToGPIONumber(int8_t pin) {{\n  switch (pin) {{\n{to}  }}\n  return -1;\n}}\n\n\
             int8_t gpioNumberToDigitalPin(int8_t gpio) {{\n  switch (gpio) {{\n{back}  }}\n  return -1;\n}}\n\n\
             // Libraries written in C look for the plain names.\n\
             extern \"C\" {{\n\
             int8_t voltwrenToGpio(int8_t pin) __asm__(\"digitalPinToGPIONumber\");\n\
             int8_t voltwrenToPin(int8_t gpio) __asm__(\"gpioNumberToDigitalPin\");\n\
             int8_t voltwrenToGpio(int8_t pin) {{ return digitalPinToGPIONumber(pin); }}\n\
             int8_t voltwrenToPin(int8_t gpio) {{ return gpioNumberToDigitalPin(gpio); }}\n\
             }}\n"
        ))
    }
}

#[derive(Clone, Copy, PartialEq, Eq, Debug, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Lang {
    Cpp,
    Python,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Meta {
    pub name: String,
    pub board: Board,
    pub lang: Lang,
    /// Exact library versions, such as "arduino-libraries/Servo@1.2.2".
    #[serde(default)]
    pub libs: Vec<String>,
    /// The person may want to patent this, so warn before anything leaves the computer.
    #[serde(default)]
    pub maybe_patent: bool,
    /// The lesson or sample this project came from.
    #[serde(default)]
    pub lesson: Option<String>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Project {
    pub slug: String,
    pub meta: Meta,
    /// The parts list, checked by the screen. Stored as wiring.json.
    pub wiring: serde_json::Value,
    pub files: BTreeMap<String, String>,
}

impl Meta {
    pub fn check(&self) -> Res<()> {
        let len = self.name.chars().count();
        if self.name.trim().is_empty() || len > 60 || self.name.chars().any(char::is_control) {
            return Err("Give the project a name of up to 60 letters.".into());
        }
        if self.board != Board::Esp32 && self.lang == Lang::Python {
            return Err("Voltwren can only run MicroPython on the original ESP32. Pick Arduino C++, or that board.".into());
        }
        if self.libs.len() > 30 {
            return Err("A project can use up to 30 libraries.".into());
        }
        self.libs.iter().try_for_each(|l| check_library(l))
    }

    pub fn main_file(&self) -> &'static str {
        match self.lang {
            Lang::Cpp => "main.ino",
            Lang::Python => "main.py",
        }
    }
}

/// owner/name@1.2.3 and nothing looser: no web addresses, no version ranges.
pub fn check_library(spec: &str) -> Res<()> {
    let bad = || "That is not a library with an exact version.".to_string();
    let (path, version) = spec.rsplit_once('@').ok_or_else(bad)?;
    let (owner, name) = path.split_once('/').ok_or_else(bad)?;
    let word = |s: &str, extra: &[u8]| {
        (1..=80).contains(&s.len()) && s.bytes().all(|b| b.is_ascii_alphanumeric() || extra.contains(&b))
    };
    let version_ok = word(version, b".-+") && version.as_bytes()[0].is_ascii_digit() && version.contains('.');
    if word(owner, b"-_") && word(name, b"-_ .") && !name.starts_with(['.', ' ']) && version_ok {
        Ok(())
    } else {
        Err(bad())
    }
}

pub fn check_files(files: &BTreeMap<String, String>, main: &str) -> Res<()> {
    if files.len() > MAX_FILES {
        return Err(format!("A project can have up to {MAX_FILES} code files."));
    }
    if !files.contains_key(main) {
        return Err(format!("The project needs a file called {main}."));
    }
    for (name, text) in files {
        check_source_name(name)?;
        if text.len() > MAX_SOURCE {
            return Err(format!("{name} is too big."));
        }
    }
    Ok(())
}

/// The project's settings for PlatformIO. Voltwren always writes this and never reads it back,
/// so a project from someone else can't slip build scripts or compiler options in.
pub fn platformio_ini(meta: &Meta) -> String {
    const UNO: &str = "[env:uno]\nplatform = platformio/atmelavr@5.3.0\nboard = uno\n";
    // PlatformIO reads board_build.variants_dir from the build folder, where Voltwren writes the pin map.
    const STAND_IN: &str = "[env:standin]\nplatform = platformio/espressif32@9.0.0\nboard = esp32dev\n\
        board_build.variants_dir = variants\nboard_build.variant = standin\nbuild_flags = -DBOARD_HAS_PIN_REMAP\n";
    let envs: Vec<String> = match meta.board {
        Board::Uno => vec![UNO.into()],
        Board::UnoR4 => vec![UNO.into(), "[env:unor4]\nplatform = platformio/renesas-ra@1.9.0\nboard = uno_r4_wifi\n".into()],
        Board::Esp32 => vec!["[env:esp32]\nplatform = platformio/espressif32@9.0.0\nboard = esp32dev\n".into()],
        Board::Xiao => vec![STAND_IN.into(), "[env:xiao]\nplatform = platformio/espressif32@9.0.0\nboard = seeed_xiao_esp32s3\n".into()],
        Board::C3 => vec![
            STAND_IN.into(),
            "[env:c3]\nplatform = platformio/espressif32@9.0.0\nboard = esp32-c3-devkitm-1\nboard_build.variant = nologo_esp32c3_super_mini\n\
             build_flags = -DARDUINO_USB_MODE=1 -DARDUINO_USB_CDC_ON_BOOT=1\n"
                .into(),
        ],
    };
    let mut rest = "framework = arduino\nmonitor_speed = 115200\n".to_string();
    if !meta.libs.is_empty() {
        rest.push_str("lib_deps =\n");
        for l in &meta.libs {
            rest.push_str(&format!("  {l}\n"));
        }
    }
    envs.into_iter().map(|e| e + &rest).collect::<Vec<_>>().join("\n")
}

pub fn list(p: &Paths) -> Res<Vec<serde_json::Value>> {
    fs::create_dir_all(&p.projects).map_err(|e| format!("Could not make the projects folder: {e}"))?;
    let mut all: Vec<(std::time::SystemTime, serde_json::Value)> = vec![];
    for entry in fs::read_dir(&p.projects).map_err(|e| e.to_string())?.flatten() {
        let slug = entry.file_name().to_string_lossy().into_owned();
        let Ok(dir) = p.project(&slug) else { continue };
        let Ok(meta) = read_meta(&dir) else { continue };
        let when = fs::metadata(dir.join("voltwren.json")).and_then(|m| m.modified()).unwrap_or(std::time::UNIX_EPOCH);
        let ms = when.duration_since(std::time::UNIX_EPOCH).map(|d| d.as_millis() as u64).unwrap_or(0);
        all.push((when, serde_json::json!({ "slug": slug, "meta": meta, "changed": ms })));
    }
    all.sort_by(|a, b| b.0.cmp(&a.0));
    Ok(all.into_iter().map(|x| x.1).collect())
}

/// Says no to folders that would mix projects up with something else.
pub fn check_home(p: &Paths, folder: &Path) -> Res<()> {
    let full = |f: &Path| fs::canonicalize(f).unwrap_or_else(|_| f.into());
    let (f, now) = (full(folder), full(&p.projects));
    if !f.is_dir() {
        return Err("That folder is not there.".into());
    }
    if f.starts_with(full(&p.data)) || p.kit.parent().is_some_and(|app| f.starts_with(full(app))) {
        return Err("That folder belongs to Voltwren itself. Updating or removing Voltwren could delete it, so pick another one.".into());
    }
    if f != now && f.starts_with(&now) || f.ancestors().any(|a| a.join("voltwren.json").exists()) {
        return Err("That folder is inside a project, or inside your projects folder now. Pick one outside it.".into());
    }
    // Finds out now if Windows won't let Voltwren write here.
    let test = f.join(format!(".voltwren-test-{}", std::process::id()));
    fs::OpenOptions::new().write(true).create_new(true).open(&test).and_then(|_| fs::remove_file(&test)).map_err(|e| format!("Voltwren can't save files in that folder: {e}"))
}

fn copy_folder(from: &Path, to: &Path) -> std::io::Result<()> {
    fs::create_dir_all(to)?;
    for e in fs::read_dir(from)? {
        let e = e?;
        let (kind, name) = (e.file_type()?, e.file_name());
        if kind.is_symlink() || name == ".pio" {
            continue;
        }
        if kind.is_dir() {
            copy_folder(&e.path(), &to.join(name))?;
        } else {
            fs::copy(e.path(), to.join(name))?;
        }
    }
    Ok(())
}

/// Copies every project to another folder, and leaves the old ones alone. Gives how many were copied, and how many were there already.
pub fn copy_all(p: &Paths, to: &Path) -> Res<(usize, usize)> {
    let (mut copied, mut already) = (0, 0);
    for x in list(p)? {
        let slug = x["slug"].as_str().unwrap_or_default();
        let (from, end, part) = (p.project(slug)?, to.join(slug), to.join(format!(".copying-{slug}")));
        if fs::symlink_metadata(&end).is_ok() {
            already += 1;
            continue;
        }
        // Half a copy never looks like a whole project.
        let _ = fs::remove_dir_all(&part);
        copy_folder(&from, &part).and_then(|_| fs::rename(&part, &end)).map_err(|e| {
            let _ = fs::remove_dir_all(&part);
            format!("\"{slug}\" could not be copied, so your projects folder has not changed. Your projects are safe where they were. {e}")
        })?;
        copied += 1;
    }
    crate::circuits::copy_all(p, to)?;
    Ok((copied, already))
}

pub fn read_meta(dir: &Path) -> Res<Meta> {
    let meta: Meta = serde_json::from_slice(&paths::read(&dir.join("voltwren.json"), 100_000)?)
        .map_err(|e| format!("voltwren.json is damaged: {e}"))?;
    meta.check()?;
    Ok(meta)
}

pub fn open(p: &Paths, slug: &str) -> Res<Project> {
    let dir = p.project(slug)?;
    let meta = read_meta(&dir)?;
    let wiring = match paths::read(&dir.join("wiring.json"), 500_000) {
        Ok(b) => serde_json::from_slice(&b).map_err(|e| format!("wiring.json is damaged: {e}"))?,
        Err(_) => serde_json::json!({ "parts": [] }),
    };
    let mut files = BTreeMap::new();
    for e in fs::read_dir(dir.join("src")).map_err(|_| "The project's src folder is missing.")?.flatten() {
        let name = e.file_name().to_string_lossy().into_owned();
        if check_source_name(&name).is_ok() && files.len() < MAX_FILES {
            files.insert(name, paths::read_text(&e.path(), MAX_SOURCE)?);
        }
    }
    check_files(&files, meta.main_file())?;
    Ok(Project { slug: slug.into(), meta, wiring, files })
}

/// Saves everything the screen can change. Files it no longer lists are removed.
pub fn save(p: &Paths, project: &Project) -> Res<()> {
    let dir = p.project(&project.slug)?;
    project.meta.check()?;
    check_files(&project.files, project.meta.main_file())?;
    let wiring = serde_json::to_vec_pretty(&project.wiring).map_err(|e| e.to_string())?;
    if wiring.len() > 500_000 {
        return Err("The wiring list is too big.".into());
    }
    let src = dir.join("src");
    for (name, text) in &project.files {
        let path = src.join(name);
        if fs::read(&path).ok().as_deref() != Some(text.as_bytes()) {
            paths::write(&path, text.as_bytes())?;
        }
    }
    for e in fs::read_dir(&src).map_err(|e| e.to_string())?.flatten() {
        let name = e.file_name().to_string_lossy().into_owned();
        if check_source_name(&name).is_ok() && !project.files.contains_key(&name) {
            fs::remove_file(e.path()).map_err(|e| format!("Could not remove {name}: {e}"))?;
        }
    }
    paths::write(&dir.join("wiring.json"), &wiring)?;
    if project.meta.lang == Lang::Cpp {
        paths::write(&dir.join("platformio.ini"), platformio_ini(&project.meta).as_bytes())?;
    }
    paths::write(&dir.join("voltwren.json"), &serde_json::to_vec_pretty(&project.meta).map_err(|e| e.to_string())?)
}

pub fn create(p: &Paths, meta: Meta, wiring: serde_json::Value, files: BTreeMap<String, String>) -> Res<Project> {
    meta.check()?;
    check_files(&files, meta.main_file())?;
    let base = slug_from(&meta.name);
    let mut slug = base.clone();
    let mut n = 2;
    while p.projects.join(&slug).exists() {
        slug = format!("{base}-{n}");
        n += 1;
    }
    fs::create_dir_all(p.projects.join(&slug).join("src")).map_err(|e| format!("Could not make the project folder: {e}"))?;
    let project = Project { slug, meta, wiring, files };
    save(p, &project)?;
    Ok(project)
}

/// Sends the folder to the Recycle Bin, so a slip can be put right.
pub fn delete(p: &Paths, slug: &str) -> Res<()> {
    let dir = p.project(slug)?;
    #[cfg(windows)]
    trash::delete(&dir).map_err(|e| format!("Could not move the project to the Recycle Bin: {e}"))?;
    #[cfg(not(windows))]
    fs::rename(&dir, p.data.join(format!("deleted-{slug}"))).map_err(|e| e.to_string())?;
    Ok(())
}

/// Copies an Arduino sketch in. The original folder is left alone.
pub fn import_sketch(p: &Paths, ino: &Path, board: Board) -> Res<Project> {
    if ino.extension().and_then(|e| e.to_str()) != Some("ino") {
        return Err("Pick the sketch's .ino file.".into());
    }
    let name = ino.file_stem().unwrap_or_default().to_string_lossy().into_owned();
    let mut files = BTreeMap::from([("main.ino".to_string(), paths::read_text(ino, MAX_SOURCE)?)]);
    for e in fs::read_dir(ino.parent().ok_or("bad path")?).map_err(|e| e.to_string())?.flatten() {
        let n = e.file_name().to_string_lossy().into_owned();
        if e.path() != ino && check_source_name(&n).is_ok() && !n.ends_with(".txt") && !n.ends_with(".py") && files.len() < MAX_FILES {
            files.insert(n, paths::read_text(&e.path(), MAX_SOURCE)?);
        }
    }
    let meta = Meta { name: name.chars().take(60).collect(), board, lang: Lang::Cpp, libs: vec![], maybe_patent: false, lesson: None };
    create(p, meta, serde_json::json!({ "parts": [] }), files)
}

#[cfg(test)]
pub mod tests {
    use super::*;

    pub fn sandbox() -> (tempfile::TempDir, Paths) {
        let d = tempfile::tempdir().unwrap();
        let p = Paths { projects: d.path().join("p"), data: d.path().join("d"), kit: d.path().join("k") };
        fs::create_dir_all(&p.projects).unwrap();
        fs::create_dir_all(&p.data).unwrap();
        (d, p)
    }

    pub fn sample(p: &Paths) -> Project {
        let meta = Meta { name: "My Lamp".into(), board: Board::Uno, lang: Lang::Cpp, libs: vec![], maybe_patent: false, lesson: None };
        create(p, meta, serde_json::json!({"parts": []}), BTreeMap::from([("main.ino".into(), "void setup(){}".into())])).unwrap()
    }

    #[test]
    fn saves_and_opens() {
        let (_d, p) = sandbox();
        let mut a = sample(&p);
        assert_eq!(a.slug, "my-lamp");
        assert_eq!(sample(&p).slug, "my-lamp-2");
        a.files.insert("extra.h".into(), "// x".into());
        save(&p, &a).unwrap();
        assert_eq!(open(&p, "my-lamp").unwrap().files.len(), 2);
        a.files.remove("extra.h");
        save(&p, &a).unwrap();
        assert_eq!(open(&p, "my-lamp").unwrap().files.len(), 1);
        assert_eq!(list(&p).unwrap().len(), 2);
    }

    #[test]
    fn projects_can_live_somewhere_else() {
        let (d, mut p) = sandbox();
        p.kit = d.path().join("app/kit");
        let a = sample(&p);
        fs::create_dir_all(p.projects.join("my-lamp/log")).unwrap();
        fs::write(p.projects.join("my-lamp/log/a.jpg"), b"photo").unwrap();
        let to = d.path().join("My Code");
        assert!(check_home(&p, &to).is_err(), "it isn't there");
        fs::create_dir_all(&to).unwrap();
        check_home(&p, &to).unwrap();
        assert_eq!(copy_all(&p, &to).unwrap(), (1, 0));
        assert_eq!(copy_all(&p, &to).unwrap(), (0, 1), "never writes over one");
        let there = Paths { projects: to.clone(), ..p.clone() };
        assert_eq!(open(&there, &a.slug).unwrap().files, a.files);
        assert!(to.join("my-lamp/log/a.jpg").exists() && p.projects.join("my-lamp").exists());
        assert_eq!(fs::read_dir(&to).unwrap().count(), 1, "nothing half copied is left");
        for bad in [p.data.clone(), p.projects.join("my-lamp"), p.projects.join("my-lamp/src"), to.join("my-lamp/src")] {
            assert!(check_home(&p, &bad).is_err(), "{}", bad.display());
        }
    }

    #[test]
    fn refuses_bad_projects() {
        let (_d, p) = sandbox();
        let mut a = sample(&p);
        a.meta.lang = Lang::Python;
        assert!(save(&p, &a).is_err());
        let mut b = sample(&p);
        b.files.insert("../../evil.py".into(), "x".into());
        assert!(save(&p, &b).is_err());
    }

    #[test]
    fn a_stand_in_takes_only_sensible_pins() {
        let s = Board::Xiao.stand_in().unwrap();
        let good = s.any_map();
        assert!(s.remap_cpp(&good).unwrap().contains("case 43: return "));
        for (k, v) in [(1, 6), (1, *good.values().nth(3).unwrap()), (60, 4)] {
            let mut bad = good.clone();
            bad.insert(k, v);
            assert!(s.remap_cpp(&bad).is_err(), "{k} to {v}");
        }
        assert!(s.remap_cpp(&PinMap::new()).is_err());
        assert!(Board::C3.stand_in().unwrap().remap_cpp(&Board::C3.stand_in().unwrap().any_map()).is_ok());
    }

    #[test]
    fn every_board_has_its_builds() {
        for board in [Board::Uno, Board::UnoR4, Board::Esp32, Board::Xiao, Board::C3] {
            let meta = Meta { name: "x".into(), board, lang: Lang::Cpp, libs: vec!["a/b@1.0.0".into()], maybe_patent: false, lesson: None };
            let ini = platformio_ini(&meta);
            for env in [board.sim_env(), board.board_env()] {
                assert_eq!(ini.matches(&format!("[env:{env}]")).count(), 1, "{ini}");
            }
            assert_eq!(ini.matches("a/b@1.0.0").count(), ini.matches("[env:").count());
        }
        assert_eq!(serde_json::to_string(&Board::UnoR4).unwrap(), "\"unor4\"");
    }

    #[test]
    fn libraries_need_an_exact_registry_version() {
        for bad in ["Servo", "a/b", "a/b@^1.2.0", "https://x.com/a.git@1.0.0", "a/../b@1.0.0", "a/b@1.0.0\nextra_scripts = x.py", "file:///x/y@1.0.0", "a/b@latest"] {
            assert!(check_library(bad).is_err(), "{bad}");
        }
        assert!(check_library("arduino-libraries/Servo@1.2.2").is_ok());
        assert!(check_library("adafruit/Adafruit SSD1306@2.5.13").is_ok());
    }
}
