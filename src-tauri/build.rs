fn main() {
    // Every command is listed here, and each window gets only the ones in capabilities/.
    let source = std::fs::read_to_string("src/commands.rs").expect("commands");
    let names: Vec<&'static str> = source
        .split("#[tauri::command")
        .skip(1)
        .filter_map(|s| s.split("fn ").nth(1)?.split(['(', '<']).next())
        .map(|n| &*Box::leak(n.to_owned().into_boxed_str()))
        .collect();
    let names: &'static [&'static str] = Box::leak(names.into_boxed_slice());
    tauri_build::try_build(
        tauri_build::Attributes::new().app_manifest(tauri_build::AppManifest::new().commands(names)),
    )
    .expect("could not prepare the app");
}
