use crate::AppState;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::process::Stdio;
use std::sync::Arc;
use tauri::{AppHandle, Emitter, Manager, State};
use tokio::io::{AsyncBufReadExt, AsyncWriteExt, BufReader};
use tokio::process::{Child, Command};
use tokio::sync::{mpsc, Mutex};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ClaudeEvent {
    pub tab_id: String,
    pub event_type: String,
    pub data: serde_json::Value,
}

pub struct ClaudeManager {
    kill_senders: HashMap<String, mpsc::Sender<()>>,
    stdin_writers: HashMap<String, Arc<Mutex<tokio::process::ChildStdin>>>,
    active: HashMap<String, bool>,
}

impl ClaudeManager {
    pub fn new() -> Self {
        Self {
            kill_senders: HashMap::new(),
            stdin_writers: HashMap::new(),
            active: HashMap::new(),
        }
    }

    pub fn has_process(&self, tab_id: &str) -> bool {
        self.active.contains_key(tab_id)
    }

    pub fn remove_process(&mut self, tab_id: &str) {
        self.active.remove(tab_id);
        self.kill_senders.remove(tab_id);
        self.stdin_writers.remove(tab_id);
    }

    pub fn register_process(
        &mut self,
        tab_id: String,
        kill_tx: mpsc::Sender<()>,
        stdin: tokio::process::ChildStdin,
    ) {
        self.active.insert(tab_id.clone(), true);
        self.kill_senders.insert(tab_id.clone(), kill_tx);
        self.stdin_writers.insert(tab_id, Arc::new(Mutex::new(stdin)));
    }

    pub async fn kill_process(&mut self, tab_id: &str) -> Result<(), String> {
        if let Some(kill_tx) = self.kill_senders.get(tab_id) {
            let _ = kill_tx.send(()).await;
        }
        self.remove_process(tab_id);
        Ok(())
    }
}

fn spawn_claude_process(
    working_dir: &str,
    resume_session_id: Option<&str>,
) -> Result<Child, String> {
    let mut cmd = Command::new("claude");
    cmd.arg("--print")
        .arg("--output-format")
        .arg("stream-json")
        .arg("--input-format")
        .arg("stream-json")
        .arg("--verbose")
        .arg("--include-partial-messages")
        .arg("--dangerously-skip-permissions")
        .current_dir(working_dir)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .env_remove("CLAUDECODE");

    // On windows, prevent console window from appearing
    #[cfg(target_os = "windows")]
    cmd.creation_flags(0x08000000); // CREATE_NO_WINDOW

    if let Some(session_id) = resume_session_id {
        cmd.arg("--resume").arg(session_id);
    }

    cmd.spawn()
        .map_err(|e| format!("Failed to spawn claude: {}", e))
}

async fn run_claude_process(
    app_handle: AppHandle,
    tab_id: String,
    working_dir: String,
    resume_session_id: Option<String>,
) -> Result<(), String> {
    // Create the working directory if it doesn't exist
    if !std::path::Path::new(&working_dir).exists() {
        std::fs::create_dir_all(&working_dir)
            .map_err(|e| format!("Failed to create directory: {}", e))?;
    }

    let mut child = spawn_claude_process(&working_dir, resume_session_id.as_deref())?;

    let stdin = child.stdin.take().ok_or("Failed to capture stdin")?;
    let stdout = child.stdout.take().ok_or("Failed to capture stdout")?;
    let stderr = child.stderr.take().ok_or("Failed to capture stderr")?;

    let (kill_tx, mut kill_rx) = mpsc::channel::<()>(1);

    // Register process in manager (with stdin)
    {
        let state: State<'_, AppState> = app_handle.state::<AppState>();
        let mut manager = state.claude_manager.lock().await;
        manager.register_process(tab_id.clone(), kill_tx, stdin);
    }

    // Emit session started
    let _ = app_handle.emit(
        "claude-event",
        ClaudeEvent {
            tab_id: tab_id.clone(),
            event_type: "session_started".to_string(),
            data: serde_json::json!({
                "working_dir": working_dir,
            }),
        },
    );

    let tab_id_stdout = tab_id.clone();
    let app_handle_stdout = app_handle.clone();

    // Read stdout (stream-json lines)
    let stdout_handle = tokio::spawn(async move {
        let reader = BufReader::new(stdout);
        let mut lines = reader.lines();
        loop {
            match lines.next_line().await {
                Ok(Some(line)) => {
                    let line: String = line;
                    if line.trim().is_empty() {
                        continue;
                    }
                    match serde_json::from_str::<serde_json::Value>(&line) {
                        Ok(json) => {
                            let _ = app_handle_stdout.emit(
                                "claude-event",
                                ClaudeEvent {
                                    tab_id: tab_id_stdout.clone(),
                                    event_type: "stream".to_string(),
                                    data: json,
                                },
                            );
                        }
                        Err(_) => {
                            let _ = app_handle_stdout.emit(
                                "claude-event",
                                ClaudeEvent {
                                    tab_id: tab_id_stdout.clone(),
                                    event_type: "raw_output".to_string(),
                                    data: serde_json::json!({ "text": line }),
                                },
                            );
                        }
                    }
                }
                Ok(None) => break,
                Err(_) => break,
            }
        }
    });

    let tab_id_stderr = tab_id.clone();
    let app_handle_stderr = app_handle.clone();

    // Read stderr
    let stderr_handle = tokio::spawn(async move {
        let reader = BufReader::new(stderr);
        let mut lines = reader.lines();
        loop {
            match lines.next_line().await {
                Ok(Some(line)) => {
                    let line: String = line;
                    if !line.trim().is_empty() {
                        let _ = app_handle_stderr.emit(
                            "claude-event",
                            ClaudeEvent {
                                tab_id: tab_id_stderr.clone(),
                                event_type: "error".to_string(),
                                data: serde_json::json!({ "text": line }),
                            },
                        );
                    }
                }
                Ok(None) => break,
                Err(_) => break,
            }
        }
    });

    let tab_id_done = tab_id.clone();
    let app_handle_done = app_handle.clone();

    // Process lifecycle: wait for child to exit, then emit session_ended
    let lifecycle_handle = tokio::spawn(async move {
        let status = child.wait().await;
        let exit_code = status.map(|s| s.code().unwrap_or(-1)).unwrap_or(-1);

        // Wait for stdout/stderr to finish draining
        let _ = stdout_handle.await;
        let _ = stderr_handle.await;

        let _ = app_handle_done.emit(
            "claude-event",
            ClaudeEvent {
                tab_id: tab_id_done.clone(),
                event_type: "session_ended".to_string(),
                data: serde_json::json!({ "exit_code": exit_code }),
            },
        );

        // Clean up from manager
        let state: State<'_, AppState> = app_handle_done.state::<AppState>();
        let mut manager = state.claude_manager.lock().await;
        manager.remove_process(&tab_id_done);
    });

    // Handle kill signal
    tokio::spawn(async move {
        if kill_rx.recv().await.is_some() {
            lifecycle_handle.abort();
        }
    });

    Ok(())
}

#[tauri::command]
pub async fn start_session(
    app_handle: AppHandle,
    state: State<'_, AppState>,
    tab_id: String,
    working_dir: String,
    session_id: Option<String>,
) -> Result<(), String> {
    {
        let manager = state.claude_manager.lock().await;
        if manager.has_process(&tab_id) {
            return Err("Session already running for this tab".to_string());
        }
    }

    run_claude_process(app_handle, tab_id, working_dir, session_id).await
}

#[tauri::command]
pub async fn write_to_stdin(
    state: State<'_, AppState>,
    tab_id: String,
    message: String,
) -> Result<(), String> {
    let manager = state.claude_manager.lock().await;
    let stdin = manager
        .stdin_writers
        .get(&tab_id)
        .ok_or("No process running for this tab")?
        .clone();
    drop(manager); // Release the manager lock before writing

    let mut stdin = stdin.lock().await;
    stdin
        .write_all(format!("{}\n", message).as_bytes())
        .await
        .map_err(|e| format!("Failed to write to stdin: {}", e))?;
    stdin
        .flush()
        .await
        .map_err(|e| format!("Failed to flush stdin: {}", e))?;
    Ok(())
}

#[tauri::command]
pub async fn stop_session(
    state: State<'_, AppState>,
    tab_id: String,
) -> Result<(), String> {
    let mut manager = state.claude_manager.lock().await;
    manager.kill_process(&tab_id).await
}

#[tauri::command]
pub async fn ensure_directory(path: String) -> Result<(), String> {
    if !std::path::Path::new(&path).exists() {
        std::fs::create_dir_all(&path)
            .map_err(|e| format!("Failed to create directory: {}", e))?;
    }
    Ok(())
}
