//! One-file projects to give to someone else, and opening ones you were given.
use crate::paths::{self, check_source_name, Paths, MAX_FILES};
use crate::projects::{self, Meta, Project};
use crate::Res;
use std::collections::BTreeMap;
use std::io::{Cursor, Read, Write};
use std::path::Path;

const MAX_UNPACKED: u64 = 80_000_000;

pub fn zip(files: &[(String, Vec<u8>)]) -> Res<Vec<u8>> {
    let mut z = zip::ZipWriter::new(Cursor::new(vec![]));
    for (name, bytes) in files {
        z.start_file(name.as_str(), zip::write::SimpleFileOptions::default()).map_err(|e| e.to_string())?;
        z.write_all(bytes).map_err(|e| e.to_string())?;
    }
    Ok(z.finish().map_err(|e| e.to_string())?.into_inner())
}

/// Reads a zip into memory, with a limit on files and on total size.
pub fn unzip(bytes: &[u8]) -> Res<Vec<(String, Vec<u8>)>> {
    let bad = |_| "That file is damaged or is not a Voltwren project.".to_string();
    let mut z = zip::ZipArchive::new(Cursor::new(bytes)).map_err(bad)?;
    if z.len() > 2000 {
        return Err("That file holds too many items.".into());
    }
    let (mut out, mut left) = (vec![], MAX_UNPACKED);
    for i in 0..z.len() {
        let f = z.by_index(i).map_err(bad)?;
        if f.is_dir() {
            continue;
        }
        let name = f.name().map_err(bad)?.into_owned();
        let mut b = vec![];
        // The size a zip claims can be a lie, so count what really comes out.
        f.take(left + 1).read_to_end(&mut b).map_err(|_| "That file is damaged.")?;
        if b.len() as u64 > left {
            return Err("That file unpacks to more than Voltwren allows.".into());
        }
        left -= b.len() as u64;
        out.push((name, b));
    }
    Ok(out)
}

/// Finds things that look like passwords or keys, so the person can be warned first.
pub fn find_secrets(project: &Project) -> Vec<String> {
    let mut found = vec![];
    for (name, text) in &project.files {
        for (i, line) in text.lines().enumerate() {
            let low = line.to_lowercase();
            let named = ["password", "passwd", "passphrase", "_pass", "wifi_pw", "api_key", "apikey", "secret", "token", "private key"]
                .iter()
                .any(|w| low.contains(w));
            let quoted = line.split('"').nth(1).is_some_and(|v| v.len() >= 6 && !v.contains(' ') && !v.contains(".h"));
            let known = ["ghp_", "github_pat_", "sk-ant-", "AKIA", "AIza", "xoxb-", "-----BEGIN"].iter().any(|k| line.contains(k));
            if (named && quoted && !low.contains("your_") && !low.contains("print")) || known {
                found.push(format!("{name}, line {}", i + 1));
            }
        }
    }
    found
}

/// Code, wiring and parts only. The invention log, readings and history stay behind.
pub fn export(p: &Paths, slug: &str, out: &Path) -> Res<()> {
    let mut project = projects::open(p, slug)?;
    project.meta.maybe_patent = false;
    let json = |v: &dyn erased::Json| v.pretty();
    let mut files = vec![
        ("voltwren.json".to_string(), json(&project.meta)?),
        ("wiring.json".to_string(), json(&project.wiring)?),
    ];
    files.extend(project.files.into_iter().map(|(n, t)| (format!("src/{n}"), t.into_bytes())));
    paths::write(out, &zip(&files)?)
}

mod erased {
    pub trait Json {
        fn pretty(&self) -> crate::Res<Vec<u8>>;
    }
    impl<T: serde::Serialize> Json for T {
        fn pretty(&self) -> crate::Res<Vec<u8>> {
            serde_json::to_vec_pretty(self).map_err(|e| e.to_string())
        }
    }
}

/// Opens a shared project as a new one. Anything unexpected inside is ignored.
pub fn import(p: &Paths, bytes: &[u8]) -> Res<Project> {
    let (mut meta, mut wiring, mut files) = (None, serde_json::json!({ "parts": [] }), BTreeMap::new());
    for (name, bytes) in unzip(bytes)? {
        match name.as_str() {
            "voltwren.json" => meta = Some(serde_json::from_slice::<Meta>(&bytes).map_err(|e| format!("The project's settings are damaged: {e}"))?),
            "wiring.json" => wiring = serde_json::from_slice(&bytes).map_err(|_| "The project's wiring list is damaged.")?,
            other => {
                if let Some(n) = other.strip_prefix("src/") {
                    if files.len() >= MAX_FILES {
                        return Err("That project has too many files.".into());
                    }
                    files.insert(check_source_name(n)?.to_owned(), String::from_utf8_lossy(&bytes).into_owned());
                }
            }
        }
    }
    projects::create(p, meta.ok_or("That is not a Voltwren project.")?, wiring, files)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::projects::tests::{sample, sandbox};

    #[test]
    fn shares_and_opens() {
        let (d, p) = sandbox();
        let s = sample(&p).slug;
        crate::journal::add(&p, &s, "Me", "private idea", &[]).unwrap();
        let out = d.path().join("x.voltwren");
        export(&p, &s, &out).unwrap();
        let bytes = std::fs::read(out).unwrap();
        assert!(unzip(&bytes).unwrap().iter().all(|f| !f.0.contains("log")));
        assert_eq!(import(&p, &bytes).unwrap().slug, "my-lamp-2");
    }

    #[test]
    fn hostile_files_are_refused() {
        let (_d, p) = sandbox();
        let meta = br#"{"name":"x","board":"uno","lang":"cpp"}"#.to_vec();
        for evil in ["src/../../evil.py", "src/a/b.py", "src/C:\\x.py", "src/run.exe"] {
            let z = zip(&[("voltwren.json".into(), meta.clone()), ("src/main.ino".into(), vec![]), (evil.into(), vec![1])]).unwrap();
            assert!(import(&p, &z).is_err(), "{evil}");
        }
        let z = zip(&[("voltwren.json".into(), br#"{"name":"x","board":"uno","lang":"cpp","build_flags":"-x"}"#.to_vec()), ("src/main.ino".into(), vec![])]).unwrap();
        assert!(import(&p, &z).is_err(), "unknown settings");
        // Extra files beside src are dropped, never written.
        let z = zip(&[("voltwren.json".into(), meta), ("src/main.ino".into(), vec![]), ("platformio.ini".into(), b"extra_scripts = evil.py".to_vec())]).unwrap();
        let made = import(&p, &z).unwrap();
        let ini = std::fs::read_to_string(p.project(&made.slug).unwrap().join("platformio.ini")).unwrap();
        assert!(!ini.contains("extra_scripts"));
        assert!(import(&p, b"not a zip").is_err());
    }

    #[test]
    fn zip_bombs_are_stopped() {
        let z = zip(&[("src/a.txt".into(), vec![0; MAX_UNPACKED as usize + 10])]).unwrap();
        assert!(z.len() < 1_000_000);
        assert!(unzip(&z).is_err());
    }

    #[test]
    fn spots_passwords() {
        let (_d, p) = sandbox();
        let mut a = sample(&p);
        a.files.insert("main.ino".into(), "#include \"secrets.h\"\nconst char* password = \"hunter22\";\nint x;\nSerial.println(\"password:\");\n// ghp_abc".into());
        assert_eq!(find_secrets(&a), ["main.ino, line 2", "main.ino, line 5"]);
    }
}
