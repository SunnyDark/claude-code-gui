import { useState, useEffect, useCallback, useRef } from "react";
import { invoke } from "@tauri-apps/api/core";
import { useAppStore, useActiveTab } from "@/stores/appStore";
import { useClaudeEvents } from "@/hooks/useClaudeEvents";
import { useFileTreeWatcher } from "@/hooks/useFileTreeWatcher";
import { TabBar } from "@/components/TabBar";
import { ChatInput } from "@/components/ChatInput";
import { MessageList } from "@/components/MessageList";
import { Sidebar } from "@/components/Sidebar";
import { NewTabDialog } from "@/components/NewTabDialog";
import { QuestionPrompt } from "@/components/QuestionPrompt";
import { Moon, Sun } from "lucide-react";
import "./App.css";

function App() {
  const tabs = useAppStore((s) => s.tabs);
  const darkMode = useAppStore((s) => s.darkMode);
  const toggleDarkMode = useAppStore((s) => s.toggleDarkMode);
  const addTab = useAppStore((s) => s.addTab);
  const addUserMessage = useAppStore((s) => s.addUserMessage);
  const setProcessing = useAppStore((s) => s.setProcessing);
  const clearPendingQuestion = useAppStore((s) => s.clearPendingQuestion);

  const activeTab = useActiveTab();

  const [newTabOpen, setNewTabOpen] = useState(false);

  // Track previous tab IDs to detect removals and kill orphaned processes
  const prevTabIdsRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    const currentIds = new Set(tabs.map((t) => t.id));
    for (const prevId of prevTabIdsRef.current) {
      if (!currentIds.has(prevId)) {
        // Tab was removed — kill its process
        invoke("stop_session", { tabId: prevId }).catch(() => {});
      }
    }
    prevTabIdsRef.current = currentIds;
  }, [tabs]);

  // Set up event listeners
  useClaudeEvents();
  useFileTreeWatcher();

  // Initialize dark mode
  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add("dark");
    }
  }, []);

  // Listen for new tab requests from TabBar
  useEffect(() => {
    const handler = () => setNewTabOpen(true);
    window.addEventListener("new-tab-request", handler);
    return () => window.removeEventListener("new-tab-request", handler);
  }, []);

  // Open first tab if none exist
  useEffect(() => {
    if (tabs.length === 0) {
      setNewTabOpen(true);
    }
  }, []);

  const handleSendMessage = useCallback(
    async (message: string) => {
      if (!activeTab) return;

      addUserMessage(activeTab.id, message);
      setProcessing(activeTab.id, true);

      try {
        // Start process if not already running
        if (!activeTab.hasProcess) {
          await invoke("start_session", {
            tabId: activeTab.id,
            workingDir: activeTab.workingDir,
            sessionId: activeTab.sessionId || null,
          });
        }

        // Send user message via stdin
        const msg = JSON.stringify({
          type: "user",
          message: { role: "user", content: message },
          parent_tool_use_id: null,
          session_id: "",
        });
        await invoke("write_to_stdin", { tabId: activeTab.id, message: msg });
      } catch (err) {
        console.error("Failed to send message:", err);
        setProcessing(activeTab.id, false);
        useAppStore.getState().handleClaudeEvent({
          tab_id: activeTab.id,
          event_type: "error",
          data: { text: String(err) },
        });
      }
    },
    [activeTab, addUserMessage, setProcessing]
  );

  const handleStopSession = useCallback(async () => {
    if (!activeTab) return;
    try {
      if (activeTab.hasProcess) {
        // Try interrupt via stdin first
        const msg = JSON.stringify({
          type: "control_request",
          request_id: crypto.randomUUID(),
          request: { subtype: "interrupt" },
        });
        try {
          await invoke("write_to_stdin", { tabId: activeTab.id, message: msg });
        } catch {
          // stdin write failed, fall back to kill
          await invoke("stop_session", { tabId: activeTab.id });
        }
      } else {
        await invoke("stop_session", { tabId: activeTab.id });
      }
    } catch (err) {
      console.error("Failed to stop session:", err);
    }
  }, [activeTab]);

  const handleQuestionSubmit = useCallback(
    async (answers: { question: string; label: string; description: string }[]) => {
      if (!activeTab) return;
      clearPendingQuestion(activeTab.id);
      const lines = answers.map(
        (a) => `- ${a.question}\n  The user chose: ${a.label} - ${a.description}`
      );
      const message = lines.join("\n");
      await handleSendMessage(message);
    },
    [activeTab, clearPendingQuestion, handleSendMessage]
  );

  const handleNewTab = useCallback(
    async (workingDir: string) => {
      try {
        await invoke("ensure_directory", { path: workingDir });
      } catch (err) {
        console.error("Failed to ensure directory:", err);
      }
      addTab(workingDir);
      setNewTabOpen(false);
    },
    [addTab]
  );

  return (
    <div className="h-screen flex flex-col bg-background text-foreground">
      {/* Title bar area */}
      <div className="flex items-center justify-between bg-muted/30 border-b border-border px-3 h-8">
        <span className="text-xs font-medium text-muted-foreground">
          Claude Code GUI
        </span>
        <button
          onClick={toggleDarkMode}
          className="p-1 rounded hover:bg-muted text-muted-foreground"
          title={darkMode ? "Light mode" : "Dark mode"}
        >
          {darkMode ? (
            <Sun className="w-3.5 h-3.5" />
          ) : (
            <Moon className="w-3.5 h-3.5" />
          )}
        </button>
      </div>

      {/* Tab bar */}
      <TabBar />

      {/* Main content area */}
      <div className="flex-1 flex overflow-hidden">
        {/* Sidebar */}
        <Sidebar />

        {/* Chat area */}
        <div className="flex-1 flex flex-col min-w-0">
          {activeTab ? (
            <>
              {/* Working directory indicator */}
              <div className="px-4 py-1.5 bg-muted/30 text-xs text-muted-foreground border-b border-border flex items-center gap-2">
                <span className="font-medium">Dir:</span>
                <span className="truncate">{activeTab.workingDir}</span>
                {activeTab.sessionId && (
                  <>
                    <span className="text-border">|</span>
                    <span className="font-medium">Session:</span>
                    <span className="truncate font-mono">
                      {activeTab.sessionId.substring(0, 8)}...
                    </span>
                  </>
                )}
              </div>

              {/* Messages */}
              <MessageList
                messages={activeTab.messages}
                currentStreamText={activeTab.currentStreamText}
                currentToolCalls={activeTab.currentToolCalls}
                isProcessing={activeTab.isProcessing}
              />

              {/* Question prompt */}
              {activeTab.pendingQuestion && (
                <QuestionPrompt
                  pendingQuestion={activeTab.pendingQuestion}
                  onSubmit={handleQuestionSubmit}
                />
              )}

              {/* Input */}
              <ChatInput
                onSend={handleSendMessage}
                onStop={handleStopSession}
                isProcessing={activeTab.isProcessing}
              />
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center text-muted-foreground">
              <div className="text-center space-y-3">
                <p className="text-lg">No tabs open</p>
                <button
                  className="px-4 py-2 rounded-md bg-primary text-primary-foreground text-sm hover:bg-primary/90"
                  onClick={() => setNewTabOpen(true)}
                >
                  Open New Tab
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* New Tab Dialog */}
      <NewTabDialog
        open={newTabOpen}
        onClose={() => setNewTabOpen(false)}
        onConfirm={handleNewTab}
      />
    </div>
  );
}

export default App;
