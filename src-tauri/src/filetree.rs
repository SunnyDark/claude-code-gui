use crate::AppState;
use notify::{Config, Event, RecommendedWatcher, RecursiveMode, Watcher};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::path::Path;
use std::sync::mpsc as std_mpsc;
use tauri::{AppHandle, Emitter, State};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FileEntry {
    pub name: String,
    pub path: String,
    pub is_dir: bool,
    pub children: Option<Vec<FileEntry>>,
}

pub struct FileTreeManager {
    watchers: HashMap<String, RecommendedWatcher>,
}

impl FileTreeManager {
    pub fn new() -> Self {
        Self {
            watchers: HashMap::new(),
        }
    }
}

const IGNORED_DIRS: &[&str] = &[
    "node_modules",
    ".git",
    "target",
    "dist",
    "build",
    ".next",
    "__pycache__",
    ".venv",
    "venv",
    ".idea",
    ".vscode",
];

fn build_file_tree(path: &Path, depth: u32, max_depth: u32) -> Option<Vec<FileEntry>> {
    if depth > max_depth {
        return None;
    }

    let entries = match fs::read_dir(path) {
        Ok(entries) => entries,
        Err(_) => return None,
    };

    let mut result: Vec<FileEntry> = Vec::new();

    for entry in entries.flatten() {
        let file_name = entry.file_name().to_string_lossy().to_string();

        // Skip hidden files and ignored directories
        if file_name.starts_with('.') && file_name != ".env" {
            continue;
        }

        let file_path = entry.path();
        let is_dir = file_path.is_dir();

        if is_dir && IGNORED_DIRS.contains(&file_name.as_str()) {
            continue;
        }

        let children = if is_dir {
            build_file_tree(&file_path, depth + 1, max_depth)
        } else {
            None
        };

        result.push(FileEntry {
            name: file_name,
            path: file_path.to_string_lossy().to_string(),
            is_dir,
            children,
        });
    }

    // Sort: directories first, then alphabetically
    result.sort_by(|a, b| {
        if a.is_dir == b.is_dir {
            a.name.to_lowercase().cmp(&b.name.to_lowercase())
        } else if a.is_dir {
            std::cmp::Ordering::Less
        } else {
            std::cmp::Ordering::Greater
        }
    });

    Some(result)
}

#[tauri::command]
pub async fn get_file_tree(directory: String) -> Result<Vec<FileEntry>, String> {
    let path = Path::new(&directory);
    if !path.exists() {
        return Err(format!("Directory does not exist: {}", directory));
    }
    if !path.is_dir() {
        return Err(format!("Path is not a directory: {}", directory));
    }

    build_file_tree(path, 0, 4).ok_or_else(|| "Failed to read directory".to_string())
}

#[tauri::command]
pub async fn watch_directory(
    app_handle: AppHandle,
    state: State<'_, AppState>,
    tab_id: String,
    directory: String,
) -> Result<(), String> {
    let path = Path::new(&directory);
    if !path.exists() || !path.is_dir() {
        return Err(format!("Invalid directory: {}", directory));
    }

    let tab_id_clone = tab_id.clone();
    let dir_clone = directory.clone();
    let app_clone = app_handle.clone();

    let (tx, rx) = std_mpsc::channel::<Result<Event, notify::Error>>();

    let mut watcher = RecommendedWatcher::new(tx, Config::default())
        .map_err(|e| format!("Failed to create watcher: {}", e))?;

    watcher
        .watch(path, RecursiveMode::Recursive)
        .map_err(|e| format!("Failed to watch directory: {}", e))?;

    // Spawn a thread to handle file system events
    std::thread::spawn(move || {
        while let Ok(event) = rx.recv() {
            if let Ok(_event) = event {
                // Debounce by just sending a refresh signal
                let _ = app_clone.emit(
                    "file-tree-changed",
                    serde_json::json!({
                        "tab_id": tab_id_clone,
                        "directory": dir_clone,
                    }),
                );
            }
        }
    });

    let mut manager = state.file_tree_manager.lock().await;
    manager.watchers.insert(tab_id, watcher);

    Ok(())
}

#[tauri::command]
pub async fn unwatch_directory(
    state: State<'_, AppState>,
    tab_id: String,
) -> Result<(), String> {
    let mut manager = state.file_tree_manager.lock().await;
    manager.watchers.remove(&tab_id);
    Ok(())
}
