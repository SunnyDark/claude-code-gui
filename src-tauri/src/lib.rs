mod claude;
mod filetree;
mod sessions;

use claude::ClaudeManager;
use filetree::FileTreeManager;
use sessions::SessionStore;
use std::sync::Arc;
use tauri::Manager;
use tokio::sync::Mutex;

pub struct AppState {
    pub claude_manager: Arc<Mutex<ClaudeManager>>,
    pub file_tree_manager: Arc<Mutex<FileTreeManager>>,
    pub session_store: Arc<Mutex<SessionStore>>,
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let state = AppState {
        claude_manager: Arc::new(Mutex::new(ClaudeManager::new())),
        file_tree_manager: Arc::new(Mutex::new(FileTreeManager::new())),
        session_store: Arc::new(Mutex::new(SessionStore::new())),
    };

    tauri::Builder::default()
        .manage(state)
        .setup(|app| {
            if cfg!(debug_assertions) {
                app.handle().plugin(
                    tauri_plugin_log::Builder::default()
                        .level(log::LevelFilter::Info)
                        .build(),
                )?;
            }

            // Load saved sessions
            let handle = app.handle().clone();
            tauri::async_runtime::spawn(async move {
                let state: tauri::State<'_, AppState> = handle.state::<AppState>();
                let mut store: tokio::sync::MutexGuard<'_, SessionStore> =
                    state.session_store.lock().await;
                if let Err(e) = store.load() {
                    log::error!("Failed to load sessions: {}", e);
                }
            });

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            claude::start_session,
            claude::write_to_stdin,
            claude::stop_session,
            claude::ensure_directory,
            filetree::get_file_tree,
            filetree::watch_directory,
            filetree::unwatch_directory,
            sessions::list_sessions,
            sessions::delete_session,
            sessions::get_session_history,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
