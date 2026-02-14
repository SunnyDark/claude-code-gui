# Claude Code GUI — Agent Reference

## Overview

Desktop GUI for Claude Code CLI. **Tauri 2** backend (Rust) + **React 19** frontend (TypeScript). The app spawns Claude Code as a subprocess, communicates via stream-json over stdin/stdout, and renders a multi-tab chat interface with live streaming, tool call visualization, file browsing, and session persistence.

- **App identifier**: `com.claudecode.gui`
- **Window**: 1200×800 default, 800×600 minimum

---

## Tech Stack

| Layer | Technology | Version |
|-------|-----------|---------|
| Frontend framework | React + TypeScript | 19.2 / 5.9 |
| Build tool | Vite | 7.3 |
| State management | Zustand | 5.0 |
| Styling | Tailwind CSS | 4.1 |
| Icons | lucide-react | 0.564 |
| Markdown | react-markdown + remark-gfm + rehype-highlight | 10.1 |
| Backend framework | Tauri | 2.10 |
| Async runtime | Tokio (full) | 1.x |
| File watching | notify | 7 |
| Serialization | serde + serde_json | 1.0 |

---

## Directory Structure

```
claude-code-gui/
├── src/                           # React frontend
│   ├── main.tsx                   # Entry point — mounts <App />
│   ├── App.tsx                    # Root component: tabs, events, message dispatch
│   ├── App.css                    # Syntax highlighting theme (github-dark)
│   ├── index.css                  # Tailwind base + CSS custom properties (light/dark)
│   ├── components/
│   │   ├── ChatInput.tsx          # Auto-resizing textarea + send/stop
│   │   ├── MessageList.tsx        # Scrollable message container + live stream
│   │   ├── MessageBubble.tsx      # Individual message with role-based styling
│   │   ├── ToolCallBlock.tsx      # Collapsible tool execution display
│   │   ├── MarkdownRenderer.tsx   # GFM markdown with syntax highlighting
│   │   ├── TabBar.tsx             # Tab strip with processing indicator
│   │   ├── Sidebar.tsx            # Files / Sessions panel
│   │   ├── FileTree.tsx           # Recursive directory tree
│   │   ├── NewTabDialog.tsx       # Modal for creating new tabs
│   │   └── QuestionPrompt.tsx     # Interactive question from Claude (AskUserQuestion)
│   ├── hooks/
│   │   ├── useClaudeEvents.ts     # Listens to "claude-event" Tauri events
│   │   └── useFileTreeWatcher.ts  # Watches file tree changes per tab
│   ├── stores/
│   │   └── appStore.ts            # Zustand store — tabs, messages, stream handling
│   ├── types/
│   │   └── claude.ts              # TypeScript interfaces for all data models
│   └── lib/
│       └── utils.ts               # cn() — clsx + tailwind-merge utility
│
├── src-tauri/                     # Rust backend
│   ├── src/
│   │   ├── main.rs                # Entry point (Windows subsystem config)
│   │   ├── lib.rs                 # AppState, Tauri builder, command registration
│   │   ├── claude.rs              # Claude CLI process management (spawn, stdin, stdout)
│   │   ├── filetree.rs            # File tree building + directory watching
│   │   └── sessions.rs            # Session persistence (JSON file storage)
│   ├── Cargo.toml                 # Rust dependencies
│   ├── tauri.conf.json            # Tauri app config (window, plugins, build)
│   └── build.rs                   # Tauri build script
│
├── package.json                   # Frontend deps + scripts
├── vite.config.ts                 # Vite config (port 5173, @ alias, HMR)
├── tsconfig.json                  # TS project references
├── tsconfig.app.json              # Frontend TS config (ES2022, strict)
├── tsconfig.node.json             # Build tools TS config
├── eslint.config.js               # Flat config ESLint
└── index.html                     # HTML shell
```

---

## Architecture

### Core Concept: Tab = Session = Process

Each tab is an isolated Claude Code session:
- Its own subprocess (`claude --print --output-format stream-json ...`)
- Its own stdin writer, stdout reader, kill signal channel
- Its own file watcher, file tree, message history
- Identified everywhere by `tab_id` (UUID v4)

### Data Flow

```
User types message
    ↓
App.tsx → addUserMessage() → appStore
App.tsx → invoke("start_session")  [if no active process]
App.tsx → invoke("write_to_stdin", { tab_id, message: JSON })
    ↓
claude.rs → writes JSON line to subprocess stdin
    ↓
Claude CLI subprocess (stdout = stream-json lines)
    ↓
claude.rs → reads lines → emits "claude-event" Tauri event
    ↓
useClaudeEvents hook → appStore.handleClaudeEvent()
    ↓
appStore → parses stream-json → updates:
  - currentStreamText (live text accumulator)
  - currentToolCalls (partial tool tracking)
  - messages[] (finalized on assistant/result events)
    ↓
React re-renders MessageList, ToolCallBlock, etc.
```

### Stream-JSON Event Types

The store's `handleClaudeEvent()` processes these event types from the backend:

| Event Type | Source | Action |
|-----------|--------|--------|
| `session_started` | Process spawn | Set `hasProcess = true` |
| `stream` (parsed JSON) | Claude stdout | Route to `handleStreamEvent()` |
| `raw_output` | Claude stdout (non-JSON) | Append to stream text |
| `error` | Claude stderr | Show as system error message |
| `session_ended` | Process exit | Flush stream → messages, cleanup |

Inside `handleStreamEvent()`, the stream-json subtypes are:

| Stream Type | Subtype | Action |
|------------|---------|--------|
| `system` | `init` | Capture `session_id` |
| `stream_event` | `content_block_start` | Begin new tool call or text block |
| `stream_event` | `content_block_delta` | Append text or partial tool JSON |
| `stream_event` | `content_block_stop` | Finalize partial JSON for tool input |
| `assistant` | — | Finalize message, extract tool calls, detect `AskUserQuestion` |
| `tool_result` | — | Attach output to matching tool call by ID |
| `result` | `success` | Flush to messages, record cost, end processing |

---

## Tauri Commands (IPC)

All commands are invoked from the frontend via `invoke()` from `@tauri-apps/api/core`.

### Session Management

| Command | Parameters | Returns | Defined In |
|---------|-----------|---------|------------|
| `start_session` | `tab_id: string, working_dir: string, session_id?: string` | `()` | `claude.rs` |
| `write_to_stdin` | `tab_id: string, message: string` | `()` | `claude.rs` |
| `stop_session` | `tab_id: string` | `()` | `claude.rs` |
| `ensure_directory` | `path: string` | `()` | `claude.rs` |

### File System

| Command | Parameters | Returns | Defined In |
|---------|-----------|---------|------------|
| `get_file_tree` | `directory: string` | `FileEntry[]` | `filetree.rs` |
| `watch_directory` | `tab_id: string, directory: string` | `()` | `filetree.rs` |
| `unwatch_directory` | `tab_id: string` | `()` | `filetree.rs` |

### Session Persistence

| Command | Parameters | Returns | Defined In |
|---------|-----------|---------|------------|
| `list_sessions` | — | `SavedSession[]` | `sessions.rs` |
| `delete_session` | `session_id: string` | `()` | `sessions.rs` |
| `get_session_history` | `session_id: string` | `SavedSession` | `sessions.rs` |

### Tauri Events (Backend → Frontend)

| Event Name | Payload | Emitted By |
|-----------|---------|------------|
| `claude-event` | `{ tab_id, event_type, data }` | `claude.rs` |
| `file-tree-changed` | `{ tab_id, directory }` | `filetree.rs` |

---

## Key Data Models

### Frontend (TypeScript) — `src/types/claude.ts`

```typescript
interface Tab {
  id: string
  title: string
  workingDir: string
  messages: Message[]
  isProcessing: boolean
  hasProcess: boolean
  sessionId?: string
  currentStreamText: string
  currentToolCalls: ToolCall[]
  pendingQuestion?: PendingQuestion
}

interface Message {
  id: string
  role: "user" | "assistant" | "system"
  content: string
  timestamp: Date
  toolCalls?: ToolCall[]
  isStreaming?: boolean
  costUsd?: number
}

interface ToolCall {
  id: string
  name: string
  input: Record<string, unknown>
  output?: string
  isError?: boolean
  isCollapsed: boolean
}

interface PendingQuestion {
  questions: Array<{
    question: string
    header: string
    options: Array<{ label: string; description: string }>
    multiSelect: boolean
  }>
}

interface FileEntry {
  name: string
  path: string
  is_dir: boolean
  children?: FileEntry[]
}

interface SavedSession {
  id: string
  tab_id: string
  working_dir: string
  title: string
  created_at: string
  updated_at: string
  claude_session_id?: string
  messages: SavedMessage[]
}
```

### Backend (Rust)

**`claude.rs`** — `ClaudeEvent { tab_id, event_type, data }`, `ClaudeManager { kill_senders, stdin_writers, active }`

**`filetree.rs`** — `FileEntry { name, path, is_dir, children }`, `FileTreeManager { watchers: HashMap }`

**`sessions.rs`** — `SessionInfo`, `SessionMessage { role, content, timestamp, message_type, tool_calls }`, `SessionStore { sessions: HashMap, data_dir }`

---

## Backend AppState

Defined in `lib.rs`:

```rust
struct AppState {
    claude_manager: Arc<Mutex<ClaudeManager>>,
    file_tree_manager: Arc<Mutex<FileTreeManager>>,
    session_store: Arc<Mutex<SessionStore>>,
}
```

All three managers are wrapped in `Arc<Mutex<>>` for thread-safe shared access across Tauri command handlers.

---

## Claude CLI Subprocess

Spawned in `claude.rs::spawn_claude_process()` with these arguments:

```
claude --print
       --output-format stream-json
       --input-format stream-json
       --verbose
       --include-partial-messages
       --dangerously-skip-permissions
       [--resume <session_id>]
```

- **stdin**: JSON lines (user messages)
- **stdout**: stream-json lines (parsed and emitted as Tauri events)
- **stderr**: error lines (emitted as error events)
- **Windows**: `CREATE_NO_WINDOW` flag (`0x08000000`) to hide console

---

## State Management (Zustand)

Single store in `src/stores/appStore.ts` (~454 lines). Key actions:

| Action | Purpose |
|--------|---------|
| `addTab(workingDir)` | Create new tab with defaults |
| `removeTab(id)` | Remove tab, shift active if needed |
| `setActiveTab(id)` | Switch visible tab |
| `addUserMessage(tabId, content)` | Push user message to tab |
| `handleClaudeEvent(event)` | Main event dispatcher (routes by event_type) |
| `handleStreamEvent(tabId, data)` | Process stream-json subtypes |
| `setProcessing(tabId, val)` | Toggle processing indicator |
| `setHasProcess(tabId, val)` | Track process lifecycle |
| `setSessionId(tabId, id)` | Store Claude session ID |
| `toggleDarkMode()` | Theme switch |
| `setFileTree(tabId, tree)` | Update sidebar file tree |
| `answerQuestion(tabId, answers)` | Respond to AskUserQuestion prompt |

### Streaming Buffer Pattern

During streaming, text and tool calls accumulate in temporary fields (`currentStreamText`, `currentToolCalls`). On finalization (`session_ended` or `result` event), they are flushed into the `messages[]` array as a permanent `Message` object. This prevents partial state from polluting the message history.

### Partial JSON Handling

Tool inputs arrive as `input_json_delta` chunks. The store concatenates these into `toolCall.input._partial` (a string). On `content_block_stop`, the partial string is parsed into a proper object and `_partial` is removed. The `ToolCallBlock` component filters out `_partial` keys when rendering.

---

## Styling System

- **Tailwind CSS 4** with Vite plugin
- **Theme**: CSS custom properties in `index.css` for light/dark mode
- **Dark mode**: `.dark` class on `<html>`, toggled via Zustand store
- **Component styling**: `cn()` utility (clsx + tailwind-merge) for conditional classes
- **Code highlighting**: highlight.js github-dark theme in `App.css`

---

## File Tree

- Built recursively in Rust (`filetree.rs::build_file_tree`) up to depth 4
- **Ignored directories**: `node_modules`, `.git`, `target`, `dist`, `build`, `.next`, `__pycache__`, `.venv`, `venv`, `.idea`, `.vscode`
- Hidden files skipped except `.env`
- Sorted: directories first, then files, both alphabetical
- Watched per-tab via `notify` crate; changes debounced 500ms on frontend

---

## Session Persistence

- Stored at `%LOCALAPPDATA%/claude-code-gui/sessions.json` (Windows)
- Loaded into memory on app start
- Sessions contain full message history with tool calls
- Can be resumed by passing `session_id` to `start_session` (maps to `claude --resume`)

---

## Development

```bash
# Frontend dev server (port 5173)
npm run dev

# Full Tauri dev (compiles Rust + opens window with frontend from dev server)
npm run tauri dev

# Production build
npm run build          # TypeScript check + Vite build → dist/
npm run tauri build    # Full native app bundle

# Lint
npm run lint
```

**Path alias**: `@/` → `src/` (configured in vite.config.ts and tsconfig.app.json)

---

## Codebase Size

| Area | Approximate Lines |
|------|-------------------|
| Rust backend | ~666 |
| React components | ~970 |
| Zustand store | ~454 |
| Types | ~149 |
| Hooks | ~88 |
| Config files | ~200 |

---

## Current Gaps / Areas for Improvement

- **No tests** — no test framework configured for frontend or backend
- **No CI/CD** — no GitHub Actions or similar
- **No git repo** — project is not under version control yet
- **`--dangerously-skip-permissions`** — all Claude sessions bypass permission checks; should be configurable
- **Error handling** — stderr lines shown as system messages but no retry/recovery UX
- **Session save trigger** — not clear when sessions are persisted during active use (only on finalization)
- **No settings UI** — dark mode toggle exists but no general settings/preferences panel
- **No search** — no message search or file content search from the GUI
- **Single-machine** — sessions stored locally, no sync
