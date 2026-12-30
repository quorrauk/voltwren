//! The invention log. Each entry carries the fingerprint of the one before, so later changes show.
//! It records work. It does not prove who invented what.
use crate::paths::{self, Paths};
use crate::{hash, now, projects, Res};
use serde::{Deserialize, Serialize};
use std::fs;
use std::io::Write;
use std::path::Path;

const MAX_PHOTO: usize = 25_000_000;

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct Photo {
    pub file: String,
    pub sha256: String,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct Entry {
    pub n: u64,
    pub time: String,
    pub who: String,
    pub text: String,
    pub photos: Vec<Photo>,
    /// Fingerprint of the project's code and wiring at that moment.
    pub project: String,
    pub previous: String,
    pub fingerprint: String,
}

impl Entry {
    fn compute(&self) -> String {
        // Every part is length-marked by JSON, so no two different entries give the same text.
        let photos: Vec<_> = self.photos.iter().map(|p| (&p.file, &p.sha256)).collect();
        let all = (self.n, &self.time, &self.who, &self.text, photos, &self.project, &self.previous);
        hash(serde_json::to_string(&all).unwrap_or_default().as_bytes())
    }
}

#[derive(Serialize)]
pub struct Log {
    pub entries: Vec<Entry>,
    /// What does not match, in plain words. Empty when all is well.
    pub problems: Vec<String>,
}

pub fn read(p: &Paths, slug: &str) -> Res<Log> {
    let dir = p.project(slug)?.join("log");
    let (mut entries, mut problems, mut previous) = (vec![], vec![], String::new());
    if !dir.join("entries.jsonl").exists() {
        return Ok(Log { entries, problems });
    }
    for (i, l) in paths::read_text(&dir.join("entries.jsonl"), 20_000_000)?.lines().enumerate() {
        let Ok(e) = serde_json::from_str::<Entry>(l) else {
            problems.push(format!("Entry {} can't be read.", i + 1));
            continue;
        };
        if e.n != i as u64 + 1 || e.previous != previous || e.compute() != e.fingerprint {
            problems.push(format!("Entry {} was changed, moved or removed after it was written.", i + 1));
        }
        for ph in &e.photos {
            let ok = check_photo_name(&ph.file).is_ok()
                && paths::read(&dir.join(&ph.file), MAX_PHOTO).is_ok_and(|b| hash(&b) == ph.sha256);
            if !ok {
                problems.push(format!("A photo in entry {} is missing or was changed.", i + 1));
            }
        }
        previous = e.fingerprint.clone();
        entries.push(e);
    }
    Ok(Log { entries, problems })
}

fn check_photo_name(name: &str) -> Res<()> {
    let (stem, ext) = name.split_once('.').ok_or("bad photo name")?;
    let ok = stem.len() == 64 && stem.bytes().all(|b| b.is_ascii_hexdigit()) && ["png", "jpg", "webp"].contains(&ext);
    ok.then_some(()).ok_or_else(|| "bad photo name".into())
}

/// Tells a picture by its first bytes, not its name.
fn picture_kind(b: &[u8]) -> Res<&'static str> {
    if b.starts_with(b"\x89PNG\r\n\x1a\n") {
        Ok("png")
    } else if b.starts_with(&[0xff, 0xd8, 0xff]) {
        Ok("jpg")
    } else if b.len() > 12 && &b[..4] == b"RIFF" && &b[8..12] == b"WEBP" {
        Ok("webp")
    } else {
        Err("That file is not a JPG, PNG or WebP picture.".into())
    }
}

pub fn add(p: &Paths, slug: &str, who: &str, text: &str, photos: &[&Path]) -> Res<Log> {
    if text.trim().is_empty() && photos.is_empty() {
        return Err("Write a note or add a photo first.".into());
    }
    if text.len() > 50_000 || who.len() > 200 || photos.len() > 20 {
        return Err("That entry is too big. Split it into two.".into());
    }
    let dir = p.project(slug)?.join("log");
    let mut kept = vec![];
    for photo in photos {
        let bytes = paths::read(photo, MAX_PHOTO)?;
        let sha256 = hash(&bytes);
        let file = format!("{sha256}.{}", picture_kind(&bytes)?);
        paths::write(&dir.join(&file), &bytes)?;
        kept.push(Photo { file, sha256 });
    }
    let last = read(p, slug)?.entries.pop();
    let project = projects::open(p, slug)?;
    let mut e = Entry {
        n: last.as_ref().map_or(1, |l| l.n + 1),
        time: now(),
        who: who.trim().into(),
        text: text.trim().into(),
        photos: kept,
        project: hash(&serde_json::to_vec(&(&project.files, &project.wiring)).map_err(|e| e.to_string())?),
        previous: last.map(|l| l.fingerprint).unwrap_or_default(),
        fingerprint: String::new(),
    };
    e.fingerprint = e.compute();
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let mut line = serde_json::to_vec(&e).map_err(|e| e.to_string())?;
    line.push(b'\n');
    fs::OpenOptions::new()
        .create(true)
        .append(true)
        .open(dir.join("entries.jsonl"))
        .and_then(|mut f| f.write_all(&line).and_then(|_| f.sync_all()))
        .map_err(|e| format!("The entry was NOT saved: {e}"))?;
    read(p, slug)
}

pub fn photo(p: &Paths, slug: &str, file: &str) -> Res<String> {
    use base64::Engine;
    check_photo_name(file)?;
    let bytes = paths::read(&p.project(slug)?.join("log").join(file), MAX_PHOTO)?;
    let kind = if picture_kind(&bytes)? == "jpg" { "jpeg" } else { picture_kind(&bytes)? };
    Ok(format!("data:image/{kind};base64,{}", base64::engine::general_purpose::STANDARD.encode(bytes)))
}

fn html(s: &str) -> String {
    s.replace('&', "&amp;").replace('<', "&lt;").replace('>', "&gt;").replace('"', "&quot;")
}

/// A page and its files for a patent attorney. The page holds no scripts and loads nothing from the internet.
pub fn evidence(p: &Paths, slug: &str, out: &Path) -> Res<()> {
    let project = projects::open(p, slug)?;
    let log = read(p, slug)?;
    if log.entries.is_empty() {
        return Err("The invention log is empty. Add an entry first.".into());
    }
    let mut page = format!(
        "<!doctype html><meta charset=utf-8><title>{0}</title><style>body{{font:16px/1.5 sans-serif;max-width:46rem;margin:2rem auto;padding:0 1rem}}\
         img{{max-width:100%}}code{{font-size:12px;overflow-wrap:anywhere}}article{{border-top:1px solid #999;padding:1rem 0}}pre{{white-space:pre-wrap}}</style>\
         <h1>{0}: invention log</h1><p>Exported {1} (UTC). {2} entries.</p>\
         <p>This is a record of work, kept by Voltwren on one computer using that computer's clock. It does not prove who invented what, or that anything can be patented.</p>",
        html(&project.meta.name), now(), log.entries.len()
    );
    if log.problems.is_empty() {
        page.push_str("<p>Every entry matches its fingerprint.</p>");
    } else {
        page.push_str("<p><b>Some entries do not match their fingerprints:</b></p><ul>");
        log.problems.iter().for_each(|x| page.push_str(&format!("<li>{}</li>", html(x))));
        page.push_str("</ul>");
    }
    for e in &log.entries {
        page.push_str(&format!("<article><h2>Entry {}: {} (UTC)</h2><p>By: {}</p><pre>{}</pre>", e.n, html(&e.time), html(&e.who), html(&e.text)));
        for ph in &e.photos {
            page.push_str(&format!("<p><img src=\"log/{0}\" alt=\"Photo in entry {1}\"></p>", html(&ph.file), e.n));
        }
        page.push_str(&format!("<p><code>Project fingerprint {}<br>Entry fingerprint {}</code></p></article>", html(&e.project), html(&e.fingerprint)));
    }
    let mut files: Vec<(String, Vec<u8>)> = vec![("invention-log.html".into(), page.into_bytes())];
    let dir = p.project(slug)?;
    files.push(("log/entries.jsonl".into(), paths::read(&dir.join("log/entries.jsonl"), 20_000_000)?));
    for ph in log.entries.iter().flat_map(|e| &e.photos) {
        let name = format!("log/{}", ph.file);
        if check_photo_name(&ph.file).is_ok() && !files.iter().any(|f| f.0 == name) {
            if let Ok(b) = paths::read(&dir.join(&name), MAX_PHOTO) {
                files.push((name, b));
            }
        }
    }
    files.extend(project.files.iter().map(|(n, t)| (format!("code/{n}"), t.clone().into_bytes())));
    files.push(("wiring.json".into(), serde_json::to_vec_pretty(&project.wiring).map_err(|e| e.to_string())?));
    paths::write(out, &crate::share::zip(&files)?)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::projects::tests::{sample, sandbox};

    #[test]
    fn tampering_shows() {
        let (d, p) = sandbox();
        let s = sample(&p).slug;
        let pic = d.path().join("a.png");
        fs::write(&pic, b"\x89PNG\r\n\x1a\nrest").unwrap();
        add(&p, &s, "Me", "First <b>idea</b>", &[&pic]).unwrap();
        add(&p, &s, "Me", "Second", &[]).unwrap();
        let log = add(&p, &s, "Me", "Third", &[]).unwrap();
        assert!(log.problems.is_empty() && log.entries.len() == 3);

        let file = p.project(&s).unwrap().join("log/entries.jsonl");
        let good = fs::read_to_string(&file).unwrap();
        for bad in [
            good.replace("Second", "Sekond"),
            good.lines().enumerate().filter(|(i, _)| *i != 1).map(|(_, l)| format!("{l}\n")).collect(),
            good.replace("\"who\":\"Me\"", "\"who\":\"You\""),
        ] {
            fs::write(&file, bad).unwrap();
            assert!(!read(&p, &s).unwrap().problems.is_empty());
        }
        fs::write(&file, &good).unwrap();
        let photo = p.project(&s).unwrap().join("log").join(&log.entries[0].photos[0].file);
        fs::write(photo, b"\x89PNG\r\n\x1a\nswapped").unwrap();
        assert_eq!(read(&p, &s).unwrap().problems.len(), 1);
    }

    #[test]
    fn only_pictures_and_no_live_html() {
        let (d, p) = sandbox();
        let s = sample(&p).slug;
        let f = d.path().join("x.png");
        fs::write(&f, b"MZ not a picture").unwrap();
        assert!(add(&p, &s, "", "x", &[&f]).is_err());
        assert!(photo(&p, &s, "../../voltwren.json").is_err());
        add(&p, &s, "<script>1</script>", "<img src=x onerror=1>", &[]).unwrap();
        let out = d.path().join("e.zip");
        evidence(&p, &s, &out).unwrap();
        let files = crate::share::unzip(&fs::read(out).unwrap()).unwrap();
        let page = String::from_utf8(files.into_iter().find(|f| f.0.ends_with("html")).unwrap().1).unwrap();
        assert!(!page.contains("<script") && !page.contains("<img src=x"));
    }
}
