use crate::AppState;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;
use tauri::State;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SessionInfo {
    pub id: String,
    pub tab_id: String,
    pub working_dir: String,
    pub title: String,
    pub created_at: String,
    pub updated_at: String,
    pub claude_session_id: Option<String>,
    pub messages: Vec<SessionMessage>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SessionMessage {
    pub role: String,
    pub content: String,
    pub timestamp: String,
    pub message_type: String,
    pub tool_calls: Option<Vec<ToolCallInfo>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ToolCallInfo {
    pub tool_name: String,
    pub input: serde_json::Value,
    pub output: Option<String>,
}

pub struct SessionStore {
    sessions: HashMap<String, SessionInfo>,
    storage_path: PathBuf,
}

impl SessionStore {
    pub fn new() -> Self {
        let storage_path = dirs::data_local_dir()
            .unwrap_or_else(|| PathBuf::from("."))
            .join("claude-code-gui")
            .join("sessions.json");

        Self {
            sessions: HashMap::new(),
            storage_path,
        }
    }

    pub fn load(&mut self) -> Result<(), String> {
        if !self.storage_path.exists() {
            return Ok(());
        }

        let data = fs::read_to_string(&self.storage_path)
            .map_err(|e| format!("Failed to read sessions file: {}", e))?;

        self.sessions = serde_json::from_str(&data)
            .map_err(|e| format!("Failed to parse sessions: {}", e))?;

        Ok(())
    }

    pub fn save(&self) -> Result<(), String> {
        if let Some(parent) = self.storage_path.parent() {
            fs::create_dir_all(parent)
                .map_err(|e| format!("Failed to create sessions directory: {}", e))?;
        }

        let data = serde_json::to_string_pretty(&self.sessions)
            .map_err(|e| format!("Failed to serialize sessions: {}", e))?;

        fs::write(&self.storage_path, data)
            .map_err(|e| format!("Failed to write sessions file: {}", e))?;

        Ok(())
    }

    pub fn upsert_session(&mut self, session: SessionInfo) -> Result<(), String> {
        self.sessions.insert(session.id.clone(), session);
        self.save()
    }

    pub fn list(&self) -> Vec<SessionInfo> {
        let mut sessions: Vec<SessionInfo> = self.sessions.values().cloned().collect();
        sessions.sort_by(|a, b| b.updated_at.cmp(&a.updated_at));
        sessions
    }

    pub fn delete(&mut self, id: &str) -> Result<(), String> {
        self.sessions.remove(id);
        self.save()
    }

    pub fn get(&self, id: &str) -> Option<SessionInfo> {
        self.sessions.get(id).cloned()
    }
}

#[tauri::command]
pub async fn list_sessions(
    state: State<'_, AppState>,
) -> Result<Vec<SessionInfo>, String> {
    let store = state.session_store.lock().await;
    Ok(store.list())
}

#[tauri::command]
pub async fn delete_session(
    state: State<'_, AppState>,
    session_id: String,
) -> Result<(), String> {
    let mut store = state.session_store.lock().await;
    store.delete(&session_id)
}

#[tauri::command]
pub async fn get_session_history(
    state: State<'_, AppState>,
    session_id: String,
) -> Result<Option<SessionInfo>, String> {
    let store = state.session_store.lock().await;
    Ok(store.get(&session_id))
}
