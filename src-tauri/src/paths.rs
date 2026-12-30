//! Every file the app touches goes through here. Nothing outside the project folder is reachable by name.
use crate::Res;
use std::fs;
use std::path::{Path, PathBuf};

#[derive(Clone)]
pub struct Paths {
    /// Documents\Voltwren: the person's projects.
    pub projects: PathBuf,
    /// The app's own data: settings, downloaded tools, build folders.
    pub data: PathBuf,
    /// Read-only files shipped inside the app.
    pub kit: PathBuf,
}

const RESERVED: [&str; 10] = ["con", "prn", "aux", "nul", "com1", "com2", "com3", "lpt1", "lpt2", "lpt3"];
pub const MAX_SOURCE: usize = 1_000_000;
pub const MAX_FILES: usize = 60;

pub fn check_slug(slug: &str) -> Res<&str> {
    let ok = (1..=60).contains(&slug.len())
        && slug.bytes().all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-')
        && !slug.starts_with('-')
        && !RESERVED.contains(&slug);
    ok.then_some(slug).ok_or_else(|| "That is not a valid project.".into())
}

/// Makes a folder name out of what the person typed.
pub fn slug_from(name: &str) -> String {
    let mut s = String::new();
    for c in name.to_lowercase().chars() {
        if c.is_ascii_alphanumeric() {
            s.push(c);
        } else if !s.ends_with('-') && !s.is_empty() {
            s.push('-');
        }
        if s.len() >= 50 {
            break;
        }
    }
    let s = s.trim_matches('-').to_string();
    if check_slug(&s).is_ok() { s } else { format!("project-{s}").trim_end_matches('-').to_string() }
}

/// A source file is a plain name with a known ending. No folders.
pub fn check_source_name(name: &str) -> Res<&str> {
    let Some((stem, ext)) = name.rsplit_once('.') else { return Err(bad_file(name)) };
    let ok = (1..=40).contains(&stem.len())
        && stem.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'_' || b == b'-')
        && !stem.starts_with('-')
        && !RESERVED.contains(&stem.to_lowercase().as_str())
        && ["ino", "cpp", "c", "h", "hpp", "py", "txt"].contains(&ext);
    ok.then_some(name).ok_or_else(|| bad_file(name))
}

fn bad_file(name: &str) -> String {
    let short: String = name.chars().take(40).collect();
    format!("\"{short}\" can't be used as a file name. Use letters, numbers, _ and -, ending in .ino, .cpp, .h or .py.")
}

impl Paths {
    /// The folder of a project that exists. Refuses links that lead elsewhere.
    pub fn project(&self, slug: &str) -> Res<PathBuf> {
        let dir = self.projects.join(check_slug(slug)?);
        let meta = fs::symlink_metadata(&dir).map_err(|_| "That project is not there any more.")?;
        if !meta.is_dir() || meta.file_type().is_symlink() {
            return Err("That project is not an ordinary folder.".into());
        }
        Ok(dir)
    }

    pub fn build_dir(&self, slug: &str) -> Res<PathBuf> {
        Ok(self.data.join("build").join(check_slug(slug)?))
    }
}

/// Writes the whole file or leaves the old one alone. A failure is always reported.
pub fn write(path: &Path, bytes: &[u8]) -> Res<()> {
    let fail = |e: std::io::Error| format!("Your changes were NOT saved to {}: {e}", path.display());
    if let Some(dir) = path.parent() {
        fs::create_dir_all(dir).map_err(fail)?;
    }
    let mut name = path.file_name().ok_or("bad path")?.to_os_string();
    name.push(".saving");
    let part = path.with_file_name(name);
    let done = (|| {
        let mut f = fs::File::create(&part)?;
        std::io::Write::write_all(&mut f, bytes)?;
        f.sync_all()?;
        drop(f);
        fs::rename(&part, path)
    })();
    if done.is_err() {
        let _ = fs::remove_file(&part);
    }
    done.map_err(fail)
}

/// Reads a normal file up to a size limit. Links are refused.
pub fn read(path: &Path, limit: usize) -> Res<Vec<u8>> {
    let name = path.file_name().unwrap_or_default().to_string_lossy().into_owned();
    let meta = fs::symlink_metadata(path).map_err(|_| format!("{name} is missing."))?;
    if !meta.is_file() {
        return Err(format!("{name} is not an ordinary file."));
    }
    if meta.len() > limit as u64 {
        return Err(format!("{name} is too big."));
    }
    fs::read(path).map_err(|e| format!("Could not read {name}: {e}"))
}

pub fn read_text(path: &Path, limit: usize) -> Res<String> {
    Ok(String::from_utf8_lossy(&read(path, limit)?).into_owned())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn slugs_cannot_leave_the_folder() {
        for bad in ["", "..", "../x", "a/b", "a\\b", "C:", "con", "A", "a b", "-a", "a.b", "é"] {
            assert!(check_slug(bad).is_err(), "{bad}");
        }
        for name in ["Light Theremin!", "..", "", "CON", "/etc/passwd", "Søren's lamp", &"x".repeat(200)] {
            assert!(check_slug(&slug_from(name)).is_ok(), "{name} -> {}", slug_from(name));
        }
    }

    #[test]
    fn source_names_are_plain() {
        for bad in ["", "a", "../a.py", "a/b.py", "a\\b.py", ".py", "a.exe", "a.ini", "nul.py", "-a.py", "a.py:x", "platformio.ini"] {
            assert!(check_source_name(bad).is_err(), "{bad}");
        }
        for good in ["main.ino", "TextDisplay.h", "main.py", "my_file-2.cpp"] {
            assert!(check_source_name(good).is_ok(), "{good}");
        }
    }

    #[test]
    fn failed_save_is_reported_and_keeps_the_old_file() {
        let d = tempfile::tempdir().unwrap();
        let f = d.path().join("a.txt");
        write(&f, b"old").unwrap();
        fs::create_dir(d.path().join("a.txt.saving")).unwrap(); // stands in the way of the new copy
        assert!(write(&f, b"new").unwrap_err().contains("NOT saved"));
        assert_eq!(fs::read(&f).unwrap(), b"old");
    }

    #[cfg(unix)]
    #[test]
    fn links_are_refused() {
        let d = tempfile::tempdir().unwrap();
        std::os::unix::fs::symlink("/etc", d.path().join("evil")).unwrap();
        std::os::unix::fs::symlink("/etc/passwd", d.path().join("f")).unwrap();
        let p = Paths { projects: d.path().into(), data: d.path().into(), kit: d.path().into() };
        assert!(p.project("evil").is_err());
        assert!(read(&d.path().join("f"), 9999).is_err());
    }
}
