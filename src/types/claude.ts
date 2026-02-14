export interface ClaudeEvent {
  tab_id: string;
  event_type:
    | "session_started"
    | "stream"
    | "raw_output"
    | "error"
    | "session_ended"
    | "control_request";
  data: Record<string, unknown>;
}

export interface StreamEvent {
  type: string;
  subtype?: string;
  // message_start
  message?: {
    id: string;
    type: string;
    role: string;
    content: ContentBlock[];
    model: string;
    stop_reason: string | null;
    stop_sequence: string | null;
    usage: Usage;
  };
  // content_block_start / content_block_stop
  index?: number;
  content_block?: ContentBlock;
  // content_block_delta
  delta?: {
    type: string;
    text?: string;
    partial_json?: string;
  };
  // message_delta
  usage?: Usage;
  // result
  result?: string;
  session_id?: string;
  cost_usd?: number;
  duration_ms?: number;
  duration_api_ms?: number;
  is_error?: boolean;
  num_turns?: number;
  total_cost_usd?: number;
}

export interface ContentBlock {
  type: "text" | "tool_use" | "tool_result";
  text?: string;
  id?: string;
  name?: string;
  input?: Record<string, unknown>;
  tool_use_id?: string;
  content?: string | ContentBlock[];
  is_error?: boolean;
}

export interface Usage {
  input_tokens: number;
  output_tokens: number;
  cache_creation_input_tokens?: number;
  cache_read_input_tokens?: number;
}

export interface RawOutput {
  text: string;
}

export interface SessionStarted {
  working_dir: string;
}

export interface SessionEnded {
  exit_code: number;
}

export interface Message {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  timestamp: Date;
  toolCalls?: ToolCall[];
  isStreaming?: boolean;
  costUsd?: number;
}

export interface ToolCall {
  id: string;
  name: string;
  input: Record<string, unknown>;
  output?: string;
  isError?: boolean;
  isCollapsed: boolean;
}

export interface PendingQuestion {
  questions: {
    question: string;
    header: string;
    options: { label: string; description: string }[];
    multiSelect: boolean;
  }[];
}

export interface Tab {
  id: string;
  title: string;
  workingDir: string;
  messages: Message[];
  isProcessing: boolean;
  hasProcess: boolean;
  sessionId?: string;
  currentStreamText: string;
  currentToolCalls: ToolCall[];
  pendingQuestion?: PendingQuestion;
}

export interface FileEntry {
  name: string;
  path: string;
  is_dir: boolean;
  children?: FileEntry[];
}

export interface SavedSession {
  id: string;
  tab_id: string;
  working_dir: string;
  title: string;
  created_at: string;
  updated_at: string;
  claude_session_id?: string;
  messages: SavedMessage[];
}

export interface SavedMessage {
  role: string;
  content: string;
  timestamp: string;
  message_type: string;
  tool_calls?: {
    tool_name: string;
    input: Record<string, unknown>;
    output?: string;
  }[];
}
