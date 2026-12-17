fn main() {
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(
        tauri_build::AppManifest::new().commands(&[
            "detect_local_accounts",
            "detect_multiple_local_accounts",
            "send_quota_alert",
            "open_external_url",
        ]),
    ))
    .expect("could not build Tauri capabilities");
}
