//! Wi-Fi passwords and keys. They live in Windows Credential Manager, never in the project folder.
use crate::Res;

pub fn check_name(name: &str) -> Res<()> {
    let ok = (1..=32).contains(&name.len())
        && name.bytes().all(|b| b.is_ascii_uppercase() || b.is_ascii_digit() || b == b'_')
        && name.as_bytes()[0].is_ascii_uppercase();
    ok.then_some(()).ok_or_else(|| "Use capital letters, numbers and _ for the name, such as WIFI_PASSWORD.".into())
}

pub fn check_value(value: &str) -> Res<()> {
    if value.is_empty() || value.len() > 500 || value.chars().any(char::is_control) {
        return Err("The value must be 1 to 500 ordinary characters.".into());
    }
    Ok(())
}

/// Writes text as a C or Python string that means exactly the same text.
fn quote(value: &str) -> String {
    let mut s = String::from("\"");
    for c in value.chars() {
        if c == '"' || c == '\\' {
            s.push('\\');
        }
        s.push(c);
    }
    s.push('"');
    s
}

/// `simulate` tells the code that it is going into the simulator, which has no Wi-Fi.
pub fn header(all: &[(String, String)], simulate: bool) -> String {
    let mut s = String::from("// Filled in by Voltwren while it builds.\n#pragma once\n");
    if simulate {
        s.push_str("#define VOLTWREN_SIMULATOR 1\n");
    }
    for (n, v) in all {
        s.push_str(&format!("#define {n} {}\n", quote(v)));
    }
    s
}

pub fn python(all: &[(String, String)]) -> String {
    all.iter().map(|(n, v)| format!("{n} = {}\n", quote(v))).collect()
}

#[cfg(windows)]
mod store {
    fn entry(service: &str, name: &str) -> crate::Res<keyring::Entry> {
        keyring::Entry::new(&format!("Voltwren/{service}"), name).map_err(|e| e.to_string())
    }
    pub fn set(service: &str, name: &str, value: &str) -> crate::Res<()> {
        entry(service, name)?.set_password(value).map_err(|e| format!("Windows could not store it: {e}"))
    }
    pub fn get(service: &str, name: &str) -> crate::Res<Option<String>> {
        match entry(service, name)?.get_password() {
            Ok(v) => Ok(Some(v)),
            Err(keyring::Error::NoEntry) => Ok(None),
            Err(e) => Err(format!("Windows could not read it: {e}")),
        }
    }
    pub fn delete(service: &str, name: &str) -> crate::Res<()> {
        match entry(service, name)?.delete_credential() {
            Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
            Err(e) => Err(e.to_string()),
        }
    }
}

/// Development on Linux keeps secrets in memory only.
#[cfg(not(windows))]
mod store {
    use std::{collections::HashMap, sync::Mutex};
    static ALL: Mutex<Option<HashMap<String, String>>> = Mutex::new(None);
    pub fn set(service: &str, name: &str, value: &str) -> crate::Res<()> {
        ALL.lock().unwrap().get_or_insert_default().insert(format!("{service}/{name}"), value.into());
        Ok(())
    }
    pub fn get(service: &str, name: &str) -> crate::Res<Option<String>> {
        Ok(ALL.lock().unwrap().get_or_insert_default().get(&format!("{service}/{name}")).cloned())
    }
    pub fn delete(service: &str, name: &str) -> crate::Res<()> {
        ALL.lock().unwrap().get_or_insert_default().remove(&format!("{service}/{name}"));
        Ok(())
    }
}
pub use store::{delete, get, set};

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_value_cannot_break_out_of_its_quotes() {
        assert_eq!(quote(r#"a"; system("x"#), r#""a\"; system(\"x""#);
        assert_eq!(quote(r"end\"), r#""end\\""#);
        assert!(check_value("a\nb").is_err());
        assert!(check_name("a b").is_err());
        assert!(check_name("X=1").is_err());
        assert!(check_name("WIFI_PASSWORD").is_ok());
    }
}
