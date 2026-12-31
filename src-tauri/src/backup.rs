//! Encrypted backups. A random key locks every backup. The passphrase and the paper recovery key
//! each unlock that key. Nobody else, Voltwren's makers included, can open a backup.
use crate::paths::{self, Paths};
use crate::{hash, secrets, share, Res};
use argon2::Argon2;
use base64::{engine::general_purpose::STANDARD as B64, Engine};
use chacha20poly1305::{aead::{Aead, Payload}, KeyInit, XChaCha20Poly1305, XNonce};
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};

const MAGIC: &[u8] = b"VOLTWREN-BACKUP-1\n";
const KEEP: usize = 10;
const MAX_BACKUP: usize = 200_000_000;
const ALPHABET: &[u8; 32] = b"ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

type Key = [u8; 32];

/// Kept beside the settings and at the front of every backup. Useless without the passphrase or recovery key.
#[derive(Serialize, Deserialize, Clone)]
pub struct Lock {
    salt: String,
    memory_kib: u32,
    passes: u32,
    by_passphrase: String,
    by_recovery: String,
}

fn random<const N: usize>() -> Res<[u8; N]> {
    let mut b = [0; N];
    getrandom::fill(&mut b).map_err(|e| format!("Windows could not make a random key: {e}"))?;
    Ok(b)
}

fn seal(key: &Key, plain: &[u8], about: &[u8]) -> Res<Vec<u8>> {
    let nonce: [u8; 24] = random()?;
    let body = XChaCha20Poly1305::new(key.into())
        .encrypt(XNonce::from_slice(&nonce), Payload { msg: plain, aad: about })
        .map_err(|_| "Encryption failed.")?;
    Ok([&nonce[..], &body].concat())
}

fn unseal(key: &Key, sealed: &[u8], about: &[u8]) -> Option<Vec<u8>> {
    let (nonce, body) = sealed.split_at_checked(24)?;
    XChaCha20Poly1305::new(key.into()).decrypt(XNonce::from_slice(nonce), Payload { msg: body, aad: about }).ok()
}

fn stretch(passphrase: &str, salt: &[u8], memory_kib: u32, passes: u32) -> Res<Key> {
    // A tampered backup must not be able to ask for silly amounts of memory or time.
    if !(19_456..=262_144).contains(&memory_kib) || !(1..=10).contains(&passes) || salt.len() != 16 {
        return Err("That backup is damaged.".into());
    }
    let params = argon2::Params::new(memory_kib, passes, 1, Some(32)).map_err(|e| e.to_string())?;
    let mut key = [0; 32];
    Argon2::new(argon2::Algorithm::Argon2id, argon2::Version::V0x13, params)
        .hash_password_into(passphrase.as_bytes(), salt, &mut key)
        .map_err(|e| e.to_string())?;
    Ok(key)
}

/// 160 random bits, in groups that are easy to copy from paper. No I, O, 0 or 1.
fn new_recovery() -> Res<String> {
    let b: [u8; 32] = random()?;
    let letters: String = b.iter().map(|x| ALPHABET[(x % 32) as usize] as char).collect();
    Ok(letters.as_bytes().chunks(4).map(|c| String::from_utf8_lossy(c).into_owned()).collect::<Vec<_>>().join("-"))
}

fn recovery_key(typed: &str) -> Option<Key> {
    let clean: String = typed.to_uppercase().chars().filter(|c| c.is_ascii_alphanumeric()).collect();
    if clean.len() != 32 || !clean.bytes().all(|b| ALPHABET.contains(&b)) {
        return None;
    }
    use sha2::Digest;
    Some(sha2::Sha256::digest([b"voltwren recovery ", clean.as_bytes()].concat()).into())
}

fn make_lock(key: &Key, passphrase: &str) -> Res<(Lock, String)> {
    let salt: [u8; 16] = random()?;
    let (memory_kib, passes) = (65_536, 3);
    let recovery = new_recovery()?;
    let lock = Lock {
        salt: B64.encode(salt),
        memory_kib,
        passes,
        by_passphrase: B64.encode(seal(&stretch(passphrase, &salt, memory_kib, passes)?, key, b"passphrase")?),
        by_recovery: B64.encode(seal(&recovery_key(&recovery).ok_or("bad recovery key")?, key, b"recovery")?),
    };
    Ok((lock, recovery))
}

fn open_lock(lock: &Lock, typed: &str) -> Res<Key> {
    let bytes = |s: &str| B64.decode(s).map_err(|_| "That backup is damaged.".to_string());
    if let Some(k) = recovery_key(typed) {
        if let Some(key) = unseal(&k, &bytes(&lock.by_recovery)?, b"recovery") {
            return key.try_into().map_err(|_| "That backup is damaged.".into());
        }
    }
    let k = stretch(typed, &bytes(&lock.salt)?, lock.memory_kib, lock.passes)?;
    unseal(&k, &bytes(&lock.by_passphrase)?, b"passphrase")
        .and_then(|key| key.try_into().ok())
        .ok_or_else(|| "That passphrase or recovery key doesn't open this backup.".into())
}

/// Sets up backups and returns the recovery key to show once.
pub fn set_up(p: &Paths, passphrase: &str) -> Res<String> {
    if passphrase.chars().count() < 12 {
        return Err("Use at least 12 characters. Four random words work well.".into());
    }
    let key: Key = random()?;
    let (lock, recovery) = make_lock(&key, passphrase)?;
    secrets::set("backup", "key", &B64.encode(key))?;
    paths::write(&p.data.join("backup-lock.json"), &serde_json::to_vec(&lock).map_err(|e| e.to_string())?)?;
    Ok(recovery)
}

pub fn is_set_up(p: &Paths) -> bool {
    p.data.join("backup-lock.json").exists() && matches!(secrets::get("backup", "key"), Ok(Some(_)))
}

fn everything_in(dir: &Path, base: &Path, out: &mut Vec<(String, Vec<u8>)>, left: &mut usize) -> Res<()> {
    for e in fs::read_dir(dir).map_err(|e| e.to_string())?.flatten() {
        let kind = e.file_type().map_err(|e| e.to_string())?;
        let path = e.path();
        if kind.is_symlink() || e.file_name() == ".pio" {
            continue;
        }
        if kind.is_dir() {
            everything_in(&path, base, out, left)?;
        } else {
            let b = paths::read(&path, *left).map_err(|_| "This project is too big to back up.")?;
            *left -= b.len();
            let name = path.strip_prefix(base).map_err(|e| e.to_string())?.to_string_lossy().replace('\\', "/");
            out.push((name, b));
        }
    }
    Ok(())
}

/// Encrypts the whole project folder, history and log included, into `folder`.
pub fn back_up(p: &Paths, slug: &str, folder: &Path) -> Res<PathBuf> {
    let key: Key = secrets::get("backup", "key")?
        .and_then(|k| B64.decode(k).ok())
        .and_then(|k| k.try_into().ok())
        .ok_or("Set up backups first.")?;
    let lock = paths::read(&p.data.join("backup-lock.json"), 10_000)?;
    let dir = p.project(slug)?;
    let mut files = vec![("slug".to_string(), slug.as_bytes().to_vec())];
    everything_in(&dir, &dir, &mut files, &mut { 80_000_000 })?;
    let head = [MAGIC, &(lock.len() as u32).to_le_bytes(), &lock].concat();
    let body = seal(&key, &share::zip(&files)?, &head)?;
    // The file name must not give the project's name away.
    let tag = &hash(&[&key[..], slug.as_bytes()].concat())[..16];
    let stamp: String = crate::now().chars().filter(char::is_ascii_digit).collect();
    let out = folder.join(format!("vw-{tag}-{stamp}.vwbackup"));
    paths::write(&out, &[head, body].concat())?;
    let mut mine: Vec<PathBuf> = fs::read_dir(folder)
        .map_err(|e| e.to_string())?
        .flatten()
        .filter(|e| {
            let n = e.file_name().to_string_lossy().into_owned();
            n.starts_with(&format!("vw-{tag}-")) && n.ends_with(".vwbackup")
        })
        .map(|e| e.path())
        .collect();
    mine.sort();
    for old in mine.iter().take(mine.len().saturating_sub(KEEP)) {
        let _ = fs::remove_file(old);
    }
    Ok(out)
}

/// The time of the newest change anywhere in a folder, in milliseconds.
fn changed(dir: &Path) -> u64 {
    let Ok(all) = fs::read_dir(dir) else { return 0 };
    all.flatten()
        .filter(|e| e.file_name() != ".pio")
        .filter_map(|e| {
            let m = e.metadata().ok()?;
            let own = m.modified().ok()?.duration_since(std::time::UNIX_EPOCH).ok()?.as_millis() as u64;
            Some(if m.is_dir() { own.max(changed(&e.path())) } else { own })
        })
        .max()
        .unwrap_or(0)
}

/// When each project was last backed up, and what its newest change was then.
#[derive(Serialize, Deserialize, Default)]
#[serde(default)]
pub struct Done {
    pub last: Option<String>,
    folder: PathBuf,
    projects: std::collections::BTreeMap<String, u64>,
}
pub fn done(p: &Paths) -> Done {
    paths::read(&p.data.join("backups.json"), 1_000_000).ok().and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or_default()
}

/// Backs up every project that changed since its last backup. Gives how many, and the first problem if there was one.
pub fn back_up_changed(p: &Paths, folder: &Path) -> Res<(usize, Option<String>)> {
    let mut d = done(p);
    if d.folder != folder {
        d = Done { folder: folder.into(), ..Done::default() };
    }
    let (mut n, mut bad) = (0, None);
    for e in fs::read_dir(&p.projects).map_err(|e| e.to_string())?.flatten() {
        let slug = e.file_name().to_string_lossy().into_owned();
        // Look at the time first, so a change made during the backup counts for the next one.
        let at = changed(&e.path());
        if !e.path().join("voltwren.json").is_file() || p.project(&slug).is_err() || d.projects.get(&slug) == Some(&at) {
            continue;
        }
        match back_up(p, &slug, folder) {
            Ok(_) => {
                n += 1;
                d.projects.insert(slug, at);
                d.last = Some(crate::now());
            }
            Err(e) => bad = bad.or(Some(format!("{slug}: {e}"))),
        }
    }
    if n > 0 {
        paths::write(&p.data.join("backups.json"), &serde_json::to_vec(&d).map_err(|e| e.to_string())?)?;
    }
    Ok((n, bad))
}

const BAD: &str = "That is not a Voltwren backup, or it is damaged.";
/// Splits a backup into its lock, everything before the locked part, and the locked part.
fn split(all: &[u8]) -> Res<(&[u8], &[u8], &[u8])> {
    let rest = all.strip_prefix(MAGIC).ok_or(BAD)?;
    let (n, rest) = rest.split_at_checked(4).ok_or(BAD)?;
    let n = u32::from_le_bytes(n.try_into().map_err(|_| BAD)?) as usize;
    let (lock, body) = rest.split_at_checked(n).ok_or(BAD)?;
    Ok((lock, &all[..all.len() - body.len()], body))
}

/// Opens a backup as a new project. Never writes over one that exists.
pub fn restore(p: &Paths, file: &Path, typed: &str) -> Res<String> {
    let all = paths::read(file, MAX_BACKUP)?;
    let key = open_lock(&serde_json::from_slice(split(&all)?.0).map_err(|_| BAD)?, typed)?;
    unpack(p, &all, &key)
}

/// Opens the newest backup of every project in a folder, for a new computer. Gives how many, and how many could not be opened.
pub fn restore_all(p: &Paths, folder: &Path, typed: &str) -> Res<(usize, usize)> {
    let mut newest = std::collections::BTreeMap::new();
    for e in fs::read_dir(folder).map_err(|e| e.to_string())?.flatten() {
        let name = e.file_name().to_string_lossy().into_owned();
        // vw-<project>-<time>.vwbackup
        let Some((tag, time)) = name.strip_prefix("vw-").and_then(|n| n.strip_suffix(".vwbackup")).and_then(|n| n.split_once('-')) else { continue };
        let best = newest.entry(tag.to_owned()).or_insert_with(|| (time.to_owned(), e.path()));
        if time > best.0.as_str() {
            *best = (time.to_owned(), e.path());
        }
    }
    if newest.is_empty() {
        return Err("There are no Voltwren backups in that folder.".into());
    }
    // Working out a key is slow on purpose, and most files share one lock.
    let mut keys: Vec<(Vec<u8>, Key)> = vec![];
    let (mut n, mut bad, mut why) = (0, 0, String::new());
    for (_, file) in newest.values() {
        let one = (|| {
            let all = paths::read(file, MAX_BACKUP)?;
            let lock = split(&all)?.0;
            let key = match keys.iter().find(|k| k.0 == lock) {
                Some(k) => k.1,
                None => {
                    let k = open_lock(&serde_json::from_slice(lock).map_err(|_| BAD)?, typed)?;
                    keys.push((lock.to_vec(), k));
                    k
                }
            };
            unpack(p, &all, &key)
        })();
        match one {
            Ok(_) => n += 1,
            Err(e) => (bad, why) = (bad + 1, e),
        }
    }
    if n == 0 { Err(why) } else { Ok((n, bad)) }
}

fn unpack(p: &Paths, all: &[u8], key: &Key) -> Res<String> {
    let (_, head, body) = split(all)?;
    let files = share::unzip(&unseal(key, body, head).ok_or(BAD)?)?;
    let slug = files.iter().find(|f| f.0 == "slug").map(|f| String::from_utf8_lossy(&f.1).into_owned()).ok_or(BAD)?;
    let safe = |name: &str| name.split('/').all(|s| !s.is_empty() && s != "." && s != ".." && !s.contains(['\\', ':']));
    if !files.iter().all(|f| safe(&f.0)) {
        return Err(BAD.into());
    }
    let base = paths::slug_from(&slug);
    let mut to = base.clone();
    let mut i = 2;
    while p.projects.join(&to).exists() {
        to = format!("{base}-{i}");
        i += 1;
    }
    let dir = p.projects.join(&to);
    for (name, bytes) in files.iter().filter(|f| f.0 != "slug") {
        paths::write(&dir.join(name), bytes)?;
    }
    Ok(to)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::projects::tests::{sample, sandbox};

    /// This computer has one backup key, so tests that set up backups take turns.
    static TURN: std::sync::Mutex<()> = std::sync::Mutex::new(());

    #[test]
    fn full_round_trip() {
        let _turn = TURN.lock().unwrap_or_else(|e| e.into_inner());
        let (d, p) = sandbox();
        let mut a = sample(&p);
        a.files.insert("main.ino".into(), "// very secret invention".into());
        crate::projects::save(&p, &a).unwrap();
        crate::history::keep(&p, &a.slug, "x").unwrap();
        assert!(set_up(&p, "short").is_err());
        let recovery = set_up(&p, "four random words here").unwrap();
        let to = d.path().join("cloud");
        fs::create_dir_all(&to).unwrap();
        let f = back_up(&p, &a.slug, &to).unwrap();

        let raw = fs::read(&f).unwrap();
        for leak in ["secret", "my-lamp", "My Lamp", "main.ino"] {
            assert!(!raw.windows(leak.len()).any(|w| w == leak.as_bytes()), "{leak} can be read");
        }
        assert!(!f.to_string_lossy().contains("lamp"));

        assert!(restore(&p, &f, "wrong passphrase").is_err());
        for typed in ["four random words here", &recovery, &recovery.to_lowercase().replace('-', " ")] {
            let slug = restore(&p, &f, typed).unwrap();
            assert_ne!(slug, a.slug);
            assert_eq!(crate::projects::open(&p, &slug).unwrap().files["main.ino"], "// very secret invention");
        }
        // One changed byte anywhere is caught.
        for i in [20, 60, raw.len() / 2, raw.len() - 1] {
            let mut broken = raw.clone();
            broken[i] ^= 1;
            fs::write(&f, broken).unwrap();
            assert!(restore(&p, &f, "four random words here").is_err(), "byte {i}");
        }
    }

    #[test]
    fn only_changed_projects_and_a_whole_new_computer() {
        let _turn = TURN.lock().unwrap_or_else(|e| e.into_inner());
        let (d, p) = sandbox();
        let mut a = sample(&p);
        set_up(&p, "four random words here").unwrap();
        let to = d.path().join("cloud");
        fs::create_dir_all(&to).unwrap();
        fs::create_dir_all(p.projects.join("not a project")).unwrap();
        assert_eq!(back_up_changed(&p, &to).unwrap(), (1, None));
        assert_eq!(back_up_changed(&p, &to).unwrap().0, 0, "nothing changed");
        std::thread::sleep(std::time::Duration::from_millis(1100));
        a.files.insert("main.ino".into(), "// newer".into());
        crate::projects::save(&p, &a).unwrap();
        assert_eq!(back_up_changed(&p, &to).unwrap().0, 1);
        assert!(done(&p).last.is_some());

        let (_e, q) = sandbox();
        assert!(restore_all(&q, &to, "wrong passphrase").is_err());
        fs::write(to.join("vw-broken-20260101000000.vwbackup"), "x").unwrap();
        assert_eq!(restore_all(&q, &to, "four random words here").unwrap(), (1, 1));
        assert_eq!(crate::projects::open(&q, &a.slug).unwrap().files["main.ino"], "// newer");
        assert!(restore_all(&q, &q.data, "x").unwrap_err().contains("no Voltwren backups"));
    }
}
