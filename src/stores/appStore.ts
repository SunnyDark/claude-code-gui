import { create } from "zustand";
import type {
  Tab,
  Message,
  ToolCall,
  ClaudeEvent,
  FileEntry,
  PendingQuestion,
} from "@/types/claude";

interface AppState {
  tabs: Tab[];
  activeTabId: string | null;
  sidebarOpen: boolean;
  fileTree: FileEntry[];
  darkMode: boolean;

  // Tab actions
  addTab: (workingDir: string, title?: string) => string;
  removeTab: (tabId: string) => void;
  setActiveTab: (tabId: string) => void;
  updateTabTitle: (tabId: string, title: string) => void;

  // Message actions
  addUserMessage: (tabId: string, content: string) => void;
  setProcessing: (tabId: string, processing: boolean) => void;
  handleClaudeEvent: (event: ClaudeEvent) => void;

  // Sidebar
  toggleSidebar: () => void;
  setFileTree: (tree: FileEntry[]) => void;

  // Theme
  toggleDarkMode: () => void;

  // Session
  setSessionId: (tabId: string, sessionId: string) => void;

  // Process
  setHasProcess: (tabId: string, hasProcess: boolean) => void;

  // Questions
  clearPendingQuestion: (tabId: string) => void;
}

let tabCounter = 0;

function generateId(): string {
  return `tab-${Date.now()}-${tabCounter++}`;
}

function generateMessageId(): string {
  return `msg-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
}

export const useAppStore = create<AppState>((set) => ({
  tabs: [],
  activeTabId: null,
  sidebarOpen: true,
  fileTree: [],
  darkMode: true,

  addTab: (workingDir: string, title?: string) => {
    const id = generateId();
    const dirName = workingDir.split(/[/\\]/).pop() || workingDir;
    const newTab: Tab = {
      id,
      title: title || dirName,
      workingDir,
      messages: [],
      isProcessing: false,
      hasProcess: false,
      currentStreamText: "",
      currentToolCalls: [],
    };
    set((state) => ({
      tabs: [...state.tabs, newTab],
      activeTabId: id,
    }));
    return id;
  },

  removeTab: (tabId: string) => {
    set((state) => {
      const newTabs = state.tabs.filter((t) => t.id !== tabId);
      let newActiveId = state.activeTabId;
      if (state.activeTabId === tabId) {
        const idx = state.tabs.findIndex((t) => t.id === tabId);
        newActiveId =
          newTabs[Math.min(idx, newTabs.length - 1)]?.id || null;
      }
      return { tabs: newTabs, activeTabId: newActiveId };
    });
  },

  setActiveTab: (tabId: string) => {
    set({ activeTabId: tabId });
  },

  updateTabTitle: (tabId: string, title: string) => {
    set((state) => ({
      tabs: state.tabs.map((t) =>
        t.id === tabId ? { ...t, title } : t
      ),
    }));
  },

  addUserMessage: (tabId: string, content: string) => {
    const message: Message = {
      id: generateMessageId(),
      role: "user",
      content,
      timestamp: new Date(),
    };
    set((state) => ({
      tabs: state.tabs.map((t) =>
        t.id === tabId
          ? { ...t, messages: [...t.messages, message] }
          : t
      ),
    }));
  },

  setProcessing: (tabId: string, processing: boolean) => {
    set((state) => ({
      tabs: state.tabs.map((t) =>
        t.id === tabId ? { ...t, isProcessing: processing } : t
      ),
    }));
  },

  handleClaudeEvent: (event: ClaudeEvent) => {
    const { tab_id, event_type, data } = event;

    set((state) => {
      const tabIndex = state.tabs.findIndex((t) => t.id === tab_id);
      if (tabIndex === -1) return state;

      const tabs = [...state.tabs];
      const tab = { ...tabs[tabIndex] };

      switch (event_type) {
        case "session_started": {
          tab.hasProcess = true;
          break;
        }

        case "stream": {
          handleStreamEvent(tab, data as Record<string, unknown>);
          break;
        }

        case "raw_output": {
          const rawData = data as { text: string };
          tab.currentStreamText += rawData.text + "\n";
          break;
        }

        case "control_request": {
          // Future: handle interactive prompts (tool approval, etc.)
          console.log("[control_request]", data);
          break;
        }

        case "error": {
          const errorData = data as { text: string };
          const errorMsg: Message = {
            id: generateMessageId(),
            role: "system",
            content: `Error: ${errorData.text}`,
            timestamp: new Date(),
          };
          tab.messages = [...tab.messages, errorMsg];
          break;
        }

        case "session_ended": {
          // Process exited — finalize any in-progress streaming message
          if (tab.currentStreamText || tab.currentToolCalls.length > 0) {
            const assistantMsg: Message = {
              id: generateMessageId(),
              role: "assistant",
              content: tab.currentStreamText,
              timestamp: new Date(),
              toolCalls:
                tab.currentToolCalls.length > 0
                  ? [...tab.currentToolCalls]
                  : undefined,
            };
            tab.messages = [...tab.messages, assistantMsg];
            tab.currentStreamText = "";
            tab.currentToolCalls = [];
          }
          tab.isProcessing = false;
          tab.hasProcess = false;
          break;
        }
      }

      tabs[tabIndex] = tab;
      return { tabs };
    });
  },

  toggleSidebar: () => {
    set((state) => ({ sidebarOpen: !state.sidebarOpen }));
  },

  setFileTree: (tree: FileEntry[]) => {
    set({ fileTree: tree });
  },

  toggleDarkMode: () => {
    set((state) => {
      const newMode = !state.darkMode;
      if (newMode) {
        document.documentElement.classList.add("dark");
      } else {
        document.documentElement.classList.remove("dark");
      }
      return { darkMode: newMode };
    });
  },

  setSessionId: (tabId: string, sessionId: string) => {
    set((state) => ({
      tabs: state.tabs.map((t) =>
        t.id === tabId ? { ...t, sessionId } : t
      ),
    }));
  },

  setHasProcess: (tabId: string, hasProcess: boolean) => {
    set((state) => ({
      tabs: state.tabs.map((t) =>
        t.id === tabId ? { ...t, hasProcess } : t
      ),
    }));
  },

  clearPendingQuestion: (tabId: string) => {
    set((state) => ({
      tabs: state.tabs.map((t) =>
        t.id === tabId ? { ...t, pendingQuestion: undefined } : t
      ),
    }));
  },
}));

// Selector hooks for reactive access to derived state
export function useActiveTab(): Tab | undefined {
  return useAppStore((state) =>
    state.tabs.find((t) => t.id === state.activeTabId)
  );
}

// ---- Stream event handler ----
// Claude CLI stream-json format:
//   {"type":"system","subtype":"init","session_id":"...","tools":[...],...}
//   {"type":"assistant","message":{"role":"assistant","content":[{"type":"text","text":"..."},{"type":"tool_use",...}],...},"session_id":"..."}
//   {"type":"tool_result","tool_use_id":"...","content":"...","session_id":"..."}
//   {"type":"result","subtype":"success","result":"...","session_id":"...","total_cost_usd":...}

function handleStreamEvent(tab: Tab, event: Record<string, unknown>): void {
  const eventType = event.type as string;

  switch (eventType) {
    case "system": {
      // Init event - capture session_id
      if (event.session_id) {
        tab.sessionId = event.session_id as string;
      }
      break;
    }

    case "stream_event": {
      // Wrapper around API streaming events (content_block_delta, etc.)
      const inner = event.event as Record<string, unknown> | undefined;
      if (!inner) break;

      const innerType = inner.type as string;

      if (innerType === "content_block_delta") {
        const delta = inner.delta as Record<string, unknown> | undefined;
        if (delta?.type === "text_delta" && typeof delta.text === "string") {
          tab.currentStreamText += delta.text;
        } else if (
          delta?.type === "input_json_delta" &&
          typeof delta.partial_json === "string"
        ) {
          const lastTool = tab.currentToolCalls[tab.currentToolCalls.length - 1];
          if (lastTool) {
            const updated = { ...lastTool };
            updated.input = {
              ...updated.input,
              _partial: ((updated.input._partial as string) || "") + delta.partial_json,
            };
            tab.currentToolCalls = [
              ...tab.currentToolCalls.slice(0, -1),
              updated,
            ];
          }
        }
      } else if (innerType === "content_block_start") {
        const block = inner.content_block as Record<string, unknown> | undefined;
        if (block?.type === "tool_use") {
          tab.currentToolCalls = [
            ...tab.currentToolCalls,
            {
              id: (block.id as string) || generateMessageId(),
              name: (block.name as string) || "unknown",
              input: {},
              isCollapsed: true,
            },
          ];
        }
      } else if (innerType === "content_block_stop") {
        // Finalize partial JSON on the last tool call
        const lastTool = tab.currentToolCalls[tab.currentToolCalls.length - 1];
        if (lastTool?.input?._partial) {
          try {
            const parsed = JSON.parse(lastTool.input._partial as string);
            const updated = { ...lastTool, input: parsed };
            tab.currentToolCalls = [
              ...tab.currentToolCalls.slice(0, -1),
              updated,
            ];
          } catch {
            // keep partial as-is
          }
        }
      }
      // message_start, message_delta, message_stop are ignored here
      break;
    }

    case "assistant": {
      // Complete assistant message (arrives after all stream_events for a turn)
      const msg = event.message as Record<string, unknown> | undefined;
      if (!msg) break;

      const contentBlocks = msg.content as Array<Record<string, unknown>> | undefined;
      if (!contentBlocks || !Array.isArray(contentBlocks)) break;

      // Build final content from the complete message
      let textContent = "";
      const toolCalls: ToolCall[] = [];

      for (const block of contentBlocks) {
        if (block.type === "text" && typeof block.text === "string") {
          textContent += block.text;
        } else if (block.type === "tool_use") {
          const existingTool = tab.currentToolCalls.find(
            (tc) => tc.id === (block.id as string)
          );
          toolCalls.push({
            id: (block.id as string) || generateMessageId(),
            name: (block.name as string) || "unknown",
            input: (block.input as Record<string, unknown>) || {},
            output: existingTool?.output,
            isError: existingTool?.isError,
            isCollapsed: true,
          });
        }
      }

      // Replace with final complete content
      tab.currentStreamText = textContent;
      tab.currentToolCalls = toolCalls;

      // Check for AskUserQuestion tool use
      for (const block of contentBlocks) {
        if (block.type === "tool_use" && block.name === "AskUserQuestion") {
          const input = block.input as Record<string, unknown> | undefined;
          if (input?.questions && Array.isArray(input.questions)) {
            tab.pendingQuestion = { questions: input.questions as PendingQuestion["questions"] };
          }
        }
      }

      if (event.session_id) {
        tab.sessionId = event.session_id as string;
      }
      break;
    }

    case "tool_result": {
      // Tool result - attach output to the matching tool call
      const toolUseId = event.tool_use_id as string | undefined;
      const content = event.content as string | undefined;
      const isError = event.is_error as boolean | undefined;

      if (toolUseId) {
        const idx = tab.currentToolCalls.findIndex((tc) => tc.id === toolUseId);
        if (idx >= 0) {
          const updated = { ...tab.currentToolCalls[idx] };
          updated.output = typeof content === "string" ? content : JSON.stringify(content);
          updated.isError = isError || false;
          tab.currentToolCalls = [
            ...tab.currentToolCalls.slice(0, idx),
            updated,
            ...tab.currentToolCalls.slice(idx + 1),
          ];
        }
      }
      break;
    }

    case "result": {
      // Final result - flush everything and finalize
      const sessionId = event.session_id as string | undefined;
      const costUsd = event.total_cost_usd as number | undefined;

      if (sessionId) {
        tab.sessionId = sessionId;
      }

      if (tab.currentStreamText || tab.currentToolCalls.length > 0) {
        const finalMsg: Message = {
          id: generateMessageId(),
          role: "assistant",
          content: tab.currentStreamText,
          timestamp: new Date(),
          toolCalls:
            tab.currentToolCalls.length > 0
              ? [...tab.currentToolCalls]
              : undefined,
          costUsd,
        };
        tab.messages = [...tab.messages, finalMsg];
        tab.currentStreamText = "";
        tab.currentToolCalls = [];
      } else if (typeof event.result === "string" && event.result) {
        // Fallback: use the result text directly
        const finalMsg: Message = {
          id: generateMessageId(),
          role: "assistant",
          content: event.result as string,
          timestamp: new Date(),
          costUsd,
        };
        tab.messages = [...tab.messages, finalMsg];
      }
      tab.isProcessing = false;
      break;
    }

    default: {
      console.log("[unhandled stream event]", eventType, event);
      break;
    }
  }
}
