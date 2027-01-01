//! The app's own settings, in one JSON file. There is no database, so there is no SQL to inject into.
use crate::paths::{self, Paths};
use crate::tools::Script;
use crate::Res;
use serde::{Deserialize, Serialize};

/// What the screen may read and change.
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct Settings {
    /// "auto", "light" or "dark".
    pub theme: String,
    /// Text size, in percent.
    pub text_size: u16,
    pub easy_font: bool,
    pub wire_patterns: bool,
    pub less_motion: bool,
    /// More space between lines and letters.
    pub roomy: bool,
    /// Back up changed projects without being asked, once backups are set up.
    pub auto_backup: bool,
    /// Look for a new version when the app starts.
    pub auto_update: bool,
    /// Lessons, bugs and badges done.
    pub done: Vec<String>,
    /// Parts the person owns.
    pub parts: Vec<String>,
    /// The name to put in the invention log.
    pub who: String,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            theme: "auto".into(),
            text_size: 100,
            easy_font: false,
            wire_patterns: true,
            less_motion: false,
            roomy: false,
            auto_backup: true,
            auto_update: true,
            done: vec![],
            parts: vec![],
            who: String::new(),
        }
    }
}

/// What only the core may change.
#[derive(Serialize, Deserialize, Default)]
#[serde(default)]
pub struct Private {
    pub approved: Vec<Script>,
    pub backup_folder: Option<std::path::PathBuf>,
    /// Where the projects are, if not in Documents\Voltwren.
    pub projects_folder: Option<std::path::PathBuf>,
    pub secret_names: Vec<String>,
}

impl Settings {
    pub fn check(&self) -> Res<()> {
        let short = |v: &[String]| v.len() <= 500 && v.iter().all(|s| s.len() <= 80);
        let ok = ["auto", "light", "dark"].contains(&self.theme.as_str())
            && (80..=200).contains(&self.text_size)
            && short(&self.done)
            && short(&self.parts)
            && self.who.len() <= 200;
        ok.then_some(()).ok_or_else(|| "Those settings are not valid.".into())
    }
}

fn load<T: serde::de::DeserializeOwned + Default>(p: &Paths, file: &str) -> T {
    paths::read(&p.data.join(file), 2_000_000).ok().and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or_default()
}

pub fn get(p: &Paths) -> Settings {
    let s: Settings = load(p, "settings.json");
    if s.check().is_ok() { s } else { Settings::default() }
}

pub fn set(p: &Paths, s: &Settings) -> Res<()> {
    s.check()?;
    paths::write(&p.data.join("settings.json"), &serde_json::to_vec_pretty(s).map_err(|e| e.to_string())?)
}

pub fn private(p: &Paths) -> Private {
    load(p, "private.json")
}

pub fn set_private(p: &Paths, s: &Private) -> Res<()> {
    paths::write(&p.data.join("private.json"), &serde_json::to_vec_pretty(s).map_err(|e| e.to_string())?)
}

#[test]
fn a_damaged_file_gives_the_defaults() {
    let (_d, p) = crate::projects::tests::sandbox();
    std::fs::write(p.data.join("settings.json"), "{oops").unwrap();
    assert_eq!(get(&p), Settings::default());
    assert!(set(&p, &Settings { text_size: 5000, ..Default::default() }).is_err());
}
