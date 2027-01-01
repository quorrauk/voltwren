//! Circuits without a board. Each one is a small file in the "My circuits" folder, next to the projects.
//! No project can have that folder's name, because project folders never have a space in theirs.
use crate::paths::{self, check_slug, slug_from, Paths};
use crate::Res;
use serde_json::{json, Value};
use std::fs;
use std::path::{Path, PathBuf};

const FOLDER: &str = "My circuits";
const BIGGEST: usize = 100_000;
const MOST: usize = 500;

/// The folder, or an error if something else has its name. It may not be there yet.
fn folder(p: &Paths) -> Res<PathBuf> {
    let dir = p.projects.join(FOLDER);
    match fs::symlink_metadata(&dir) {
        Ok(m) if !m.is_dir() || m.file_type().is_symlink() => Err("\"My circuits\" is not an ordinary folder.".into()),
        _ => Ok(dir),
    }
}
fn file(p: &Paths, slug: &str) -> Res<PathBuf> {
    Ok(folder(p)?.join(format!("{}.json", check_slug(slug).map_err(|_| "That is not a valid circuit.")?)))
}
fn slugs(dir: &Path) -> Vec<String> {
    let names = fs::read_dir(dir).into_iter().flatten().flatten().map(|e| e.file_name().to_string_lossy().into_owned());
    names.filter_map(|n| n.strip_suffix(".json").filter(|s| check_slug(s).is_ok()).map(str::to_string)).take(MOST).collect()
}

/// Every circuit, newest first. The screen checks what is in them. A file that can't be read is left out.
pub fn list(p: &Paths) -> Res<Vec<Value>> {
    let dir = folder(p)?;
    let mut all: Vec<(u64, Value)> = vec![];
    for slug in slugs(&dir) {
        let path = file(p, &slug)?;
        let Some(circuit) = paths::read(&path, BIGGEST).ok().and_then(|b| serde_json::from_slice::<Value>(&b).ok()) else { continue };
        let when = fs::metadata(&path).and_then(|m| m.modified()).ok().and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok());
        let ms = when.map_or(0, |d| d.as_millis() as u64);
        all.push((ms, json!({ "slug": slug, "circuit": circuit, "changed": ms })));
    }
    all.sort_by(|a, b| b.0.cmp(&a.0));
    Ok(all.into_iter().map(|x| x.1).collect())
}

/// Saves over a circuit, or makes a new one. Gives its short name.
pub fn save(p: &Paths, slug: Option<String>, circuit: &Value) -> Res<String> {
    let name = circuit["name"].as_str().unwrap_or_default();
    let len = name.chars().count();
    if name.trim().is_empty() || len > 60 || name.chars().any(char::is_control) {
        return Err("Give the circuit a name of up to 60 letters.".into());
    }
    let bytes = serde_json::to_vec_pretty(circuit).map_err(|e| e.to_string())?;
    if bytes.len() > BIGGEST {
        return Err("The circuit is too big.".into());
    }
    let slug = match slug {
        Some(s) => s,
        None => {
            if slugs(&folder(p)?).len() >= MOST {
                return Err(format!("You can keep up to {MOST} circuits. Delete some first."));
            }
            let base = slug_from(name);
            let mut slug = base.clone();
            let mut n = 2;
            while fs::symlink_metadata(file(p, &slug)?).is_ok() {
                slug = format!("{base}-{n}");
                n += 1;
            }
            slug
        }
    };
    paths::write(&file(p, &slug)?, &bytes)?;
    Ok(slug)
}

/// Sends the file to the Recycle Bin, so a slip can be put right.
pub fn delete(p: &Paths, slug: &str) -> Res<()> {
    let path = file(p, slug)?;
    if fs::symlink_metadata(&path).is_err() {
        return Err("That circuit is not there any more.".into());
    }
    #[cfg(windows)]
    trash::delete(&path).map_err(|e| format!("Could not move the circuit to the Recycle Bin: {e}"))?;
    #[cfg(not(windows))]
    fs::rename(&path, p.data.join(format!("deleted-{slug}.json"))).map_err(|e| e.to_string())?;
    Ok(())
}

/// Copies every circuit to another projects folder. One that is there already stays as it is.
pub fn copy_all(p: &Paths, to: &Path) -> Res<()> {
    let there = Paths { projects: to.into(), ..p.clone() };
    for slug in slugs(&folder(p)?) {
        let end = file(&there, &slug)?;
        if fs::symlink_metadata(&end).is_err() {
            let fail = |e| format!("The circuit \"{slug}\" could not be copied, so your projects folder has not changed. It is safe where it was. {e}");
            paths::read(&file(p, &slug)?, BIGGEST).and_then(|b| paths::write(&end, &b)).map_err(fail)?;
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::projects::tests::{sample, sandbox};

    #[test]
    fn saves_lists_copies_and_deletes() {
        let (d, p) = sandbox();
        assert!(list(&p).unwrap().is_empty());
        let c = json!({ "name": "Two lights", "snap": false, "items": [] });
        assert_eq!(save(&p, None, &c).unwrap(), "two-lights");
        assert_eq!(save(&p, None, &c).unwrap(), "two-lights-2");
        assert_eq!(save(&p, Some("two-lights".into()), &json!({ "name": "Changed" })).unwrap(), "two-lights");
        assert_eq!(list(&p).unwrap().len(), 2);
        // The folder never shows up as a project, or gets in the way of one.
        sample(&p);
        assert_eq!(crate::projects::list(&p).unwrap().len(), 1);
        let to = d.path().join("new");
        fs::create_dir_all(to.join(FOLDER)).unwrap();
        fs::write(to.join(FOLDER).join("two-lights.json"), b"{\"name\":\"mine\"}").unwrap();
        crate::projects::copy_all(&p, &to).unwrap();
        let there = Paths { projects: to, ..p.clone() };
        let names: Vec<_> = list(&there).unwrap().iter().map(|x| x["circuit"]["name"].as_str().unwrap().to_string()).collect();
        assert!(names.len() == 2 && names.contains(&"mine".to_string()) && names.contains(&"Two lights".to_string()), "{names:?}");
        delete(&p, "two-lights").unwrap();
        assert!(delete(&p, "two-lights").is_err());
        assert_eq!(list(&p).unwrap().len(), 1);
    }

    #[test]
    fn names_cannot_leave_the_folder() {
        let (_d, p) = sandbox();
        for bad in ["../x", "..", "a/b", "C:x", ""] {
            assert!(save(&p, Some(bad.into()), &json!({ "name": "x" })).is_err());
            assert!(delete(&p, bad).is_err());
        }
        for bad in [json!({}), json!({ "name": " " }), json!({ "name": "x".repeat(61) }), json!({ "name": "x", "more": "y".repeat(BIGGEST) })] {
            assert!(save(&p, None, &bad).is_err());
        }
    }
}
