fn main() {
    // Only commands named here can be granted to the screen, and only these exist.
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(
        tauri_build::AppManifest::new().commands(&["list_ports", "upload"]),
    ))
    .expect("could not prepare the app");
}
