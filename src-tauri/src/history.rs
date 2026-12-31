//! Undo history: whole-project snapshots kept in the project's .history folder.
use crate::paths::{self, Paths};
use crate::projects::{self, Project};
use crate::{hash, now, Res};
use serde::{Deserialize, Serialize};
use std::fs;

const KEEP: usize = 200;
/// How the label starts on a version that ran without trouble.
const WORKED: &str = "Worked";

#[derive(Serialize, Deserialize)]
pub struct Snapshot {
    pub time: String,
    pub label: String,
    pub project: Project,
}

#[derive(Serialize)]
pub struct Entry {
    pub id: String,
    pub time: String,
    pub label: String,
}

fn check_id(id: &str) -> Res<&str> {
    let ok = id.len() == 29 && id.bytes().all(|b| b.is_ascii_hexdigit() || b == b'-');
    ok.then_some(id).ok_or_else(|| "That version is not there.".into())
}

fn ids(p: &Paths, slug: &str) -> Res<Vec<String>> {
    let mut all: Vec<String> = match fs::read_dir(p.project(slug)?.join(".history")) {
        Ok(d) => d.flatten().filter_map(|e| e.file_name().to_string_lossy().strip_suffix(".json").map(str::to_owned)).collect(),
        Err(_) => vec![],
    };
    all.retain(|i| check_id(i).is_ok());
    all.sort();
    Ok(all)
}

/// Keeps a copy of the project as it is on disk, unless nothing changed since the last one.
pub fn keep(p: &Paths, slug: &str, label: &str) -> Res<()> {
    let project = projects::open(p, slug)?;
    let all = ids(p, slug)?;
    let print = &hash(&serde_json::to_vec(&project).map_err(|e| e.to_string())?)[..12];
    if let Some(last) = all.last().filter(|l| l.ends_with(print)) {
        // The same version again. Only the news that it works is worth writing down.
        let was = load(p, slug, last)?;
        if label.starts_with(WORKED) && !was.label.starts_with(WORKED) {
            let snap = Snapshot { label: label.chars().take(80).collect(), ..was };
            paths::write(&p.project(slug)?.join(".history").join(format!("{last}.json")), &serde_json::to_vec(&snap).map_err(|e| e.to_string())?)?;
        }
        return Ok(());
    }
    // The number comes first, so sorting by name sorts by age.
    let n = all.last().and_then(|l| u64::from_str_radix(&l[..16], 16).ok()).unwrap_or(0) + 1;
    let dir = p.project(slug)?.join(".history");
    let snap = Snapshot { time: now(), label: label.chars().take(80).collect(), project };
    paths::write(&dir.join(format!("{n:016x}-{print}.json")), &serde_json::to_vec(&snap).map_err(|e| e.to_string())?)?;
    for old in all.iter().take((all.len() + 1).saturating_sub(KEEP)) {
        let _ = fs::remove_file(dir.join(format!("{old}.json")));
    }
    Ok(())
}

fn load(p: &Paths, slug: &str, id: &str) -> Res<Snapshot> {
    let file = p.project(slug)?.join(".history").join(format!("{}.json", check_id(id)?));
    serde_json::from_slice(&paths::read(&file, 80_000_000)?).map_err(|_| "That version is damaged.".into())
}

pub fn list(p: &Paths, slug: &str) -> Res<Vec<Entry>> {
    Ok(ids(p, slug)?
        .into_iter()
        .rev()
        .filter_map(|id| load(p, slug, &id).ok().map(|s| Entry { id, time: s.time, label: s.label }))
        .collect())
}

/// Puts an earlier version back. The present one is kept first, so this can be undone too.
pub fn restore(p: &Paths, slug: &str, id: &str) -> Res<Project> {
    let mut old = load(p, slug, id)?.project;
    keep(p, slug, "Before going back")?;
    old.slug = slug.into();
    projects::save(p, &old)?;
    keep(p, slug, "Went back to an earlier version")?;
    projects::open(p, slug)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::projects::tests::{sample, sandbox};

    #[test]
    fn goes_back_and_forward_again() {
        let (_d, p) = sandbox();
        let mut a = sample(&p);
        keep(&p, &a.slug, "one").unwrap();
        keep(&p, &a.slug, "same again").unwrap();
        assert_eq!(list(&p, &a.slug).unwrap().len(), 1, "no copy when nothing changed");
        keep(&p, &a.slug, "Worked: ran").unwrap();
        keep(&p, &a.slug, "Run").unwrap();
        assert_eq!(list(&p, &a.slug).unwrap()[0].label, "Worked: ran", "it stays marked as a version that worked");
        a.files.insert("main.ino".into(), "broken".into());
        projects::save(&p, &a).unwrap();
        let first = list(&p, &a.slug).unwrap().pop().unwrap().id;
        assert_eq!(restore(&p, &a.slug, &first).unwrap().files["main.ino"], "void setup(){}");
        let before = list(&p, &a.slug).unwrap().into_iter().find(|e| e.label == "Before going back").unwrap();
        assert_eq!(restore(&p, &a.slug, &before.id).unwrap().files["main.ino"], "broken");
        assert!(restore(&p, &a.slug, "../../x").is_err());
    }

    #[test]
    fn old_versions_are_dropped() {
        let (_d, p) = sandbox();
        let mut a = sample(&p);
        for i in 0..KEEP + 5 {
            a.files.insert("main.ino".into(), format!("// {i}"));
            projects::save(&p, &a).unwrap();
            keep(&p, &a.slug, "x").unwrap();
        }
        assert_eq!(ids(&p, &a.slug).unwrap().len(), KEEP);
    }
}
