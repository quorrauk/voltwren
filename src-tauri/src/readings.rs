//! Saved sensor readings, as spreadsheet (CSV) files in the project's runs folder.
use crate::paths::{self, Paths};
use crate::Res;
use std::fs;
use std::path::PathBuf;

fn file(p: &Paths, slug: &str, name: &str) -> Res<PathBuf> {
    let ok = (1..=60).contains(&name.len())
        && name.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_' || b == b' ')
        && name.trim() == name;
    if !ok {
        return Err("Use letters, numbers, spaces and - in the name.".into());
    }
    Ok(p.project(slug)?.join("runs").join(format!("run {name}.csv")))
}

pub fn save(p: &Paths, slug: &str, name: &str, csv: &str) -> Res<()> {
    if csv.len() > 20_000_000 {
        return Err("Those readings are too big to save.".into());
    }
    let f = file(p, slug, name)?;
    if f.exists() {
        return Err("There is already a run with that name.".into());
    }
    paths::write(&f, csv.as_bytes())
}

pub fn list(p: &Paths, slug: &str) -> Res<Vec<String>> {
    let mut all: Vec<String> = match fs::read_dir(p.project(slug)?.join("runs")) {
        Ok(d) => d
            .flatten()
            .filter_map(|e| Some(e.file_name().to_str()?.strip_prefix("run ")?.strip_suffix(".csv")?.to_owned()))
            .collect(),
        Err(_) => vec![],
    };
    all.sort();
    Ok(all)
}

pub fn read(p: &Paths, slug: &str, name: &str) -> Res<String> {
    paths::read_text(&file(p, slug, name)?, 20_000_000)
}

#[test]
fn names_stay_in_the_folder() {
    let (_d, p) = crate::projects::tests::sandbox();
    let s = crate::projects::tests::sample(&p).slug;
    for bad in ["", "../x", "a/b", "a.b", "a:b", " a"] {
        assert!(save(&p, &s, bad, "x").is_err(), "{bad}");
    }
    save(&p, &s, "first run", "s,temp\n0,1\n").unwrap();
    assert!(save(&p, &s, "first run", "x").is_err(), "never writes over a run");
    assert_eq!(list(&p, &s).unwrap(), ["first run"]);
}
