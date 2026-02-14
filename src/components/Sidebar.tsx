import { useAppStore, useActiveTab } from "@/stores/appStore";
import { FileTree } from "./FileTree";
import { cn } from "@/lib/utils";
import {
  PanelLeftClose,
  PanelLeftOpen,
  FolderTree,
  History,
} from "lucide-react";
import { useState, useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import type { FileEntry, SavedSession } from "@/types/claude";

type SidebarView = "files" | "sessions";

export function Sidebar() {
  const sidebarOpen = useAppStore((s) => s.sidebarOpen);
  const toggleSidebar = useAppStore((s) => s.toggleSidebar);
  const fileTree = useAppStore((s) => s.fileTree);
  const setFileTree = useAppStore((s) => s.setFileTree);
  const addTab = useAppStore((s) => s.addTab);

  const activeTab = useActiveTab();

  const [view, setView] = useState<SidebarView>("files");
  const [sessions, setSessions] = useState<SavedSession[]>([]);

  // Load file tree when active tab changes
  useEffect(() => {
    if (activeTab?.workingDir) {
      invoke<FileEntry[]>("get_file_tree", {
        directory: activeTab.workingDir,
      })
        .then(setFileTree)
        .catch((err) => console.error("Failed to load file tree:", err));
    }
  }, [activeTab?.workingDir, activeTab?.id, setFileTree]);

  // Load sessions when session view is opened
  useEffect(() => {
    if (view === "sessions") {
      invoke<SavedSession[]>("list_sessions")
        .then(setSessions)
        .catch((err) => console.error("Failed to load sessions:", err));
    }
  }, [view]);

  const handleResumeSession = (session: SavedSession) => {
    const tabId = addTab(session.working_dir, session.title);
    if (session.claude_session_id) {
      useAppStore.getState().setSessionId(tabId, session.claude_session_id);
    }
  };

  if (!sidebarOpen) {
    return (
      <button
        className="fixed left-2 top-12 z-10 p-1.5 rounded bg-muted hover:bg-muted/80 text-muted-foreground"
        onClick={toggleSidebar}
        title="Open sidebar"
      >
        <PanelLeftOpen className="w-4 h-4" />
      </button>
    );
  }

  return (
    <div className="w-64 border-r border-border bg-sidebar-background flex flex-col h-full">
      <div className="flex items-center justify-between p-2 border-b border-border">
        <div className="flex gap-1">
          <button
            className={cn(
              "p-1.5 rounded text-xs flex items-center gap-1",
              view === "files"
                ? "bg-sidebar-accent text-sidebar-accent-foreground"
                : "text-sidebar-foreground hover:bg-sidebar-accent/50"
            )}
            onClick={() => setView("files")}
          >
            <FolderTree className="w-3.5 h-3.5" />
            Files
          </button>
          <button
            className={cn(
              "p-1.5 rounded text-xs flex items-center gap-1",
              view === "sessions"
                ? "bg-sidebar-accent text-sidebar-accent-foreground"
                : "text-sidebar-foreground hover:bg-sidebar-accent/50"
            )}
            onClick={() => setView("sessions")}
          >
            <History className="w-3.5 h-3.5" />
            Sessions
          </button>
        </div>
        <button
          className="p-1 rounded hover:bg-sidebar-accent text-sidebar-foreground"
          onClick={toggleSidebar}
          title="Close sidebar"
        >
          <PanelLeftClose className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-1">
        {view === "files" ? (
          activeTab ? (
            <>
              <div className="text-xs text-muted-foreground px-2 py-1 truncate">
                {activeTab.workingDir}
              </div>
              <FileTree entries={fileTree} />
            </>
          ) : (
            <div className="text-xs text-muted-foreground p-2">
              Open a tab to view files
            </div>
          )
        ) : (
          <div className="space-y-1">
            {sessions.length === 0 ? (
              <div className="text-xs text-muted-foreground p-2">
                No previous sessions
              </div>
            ) : (
              sessions.map((session) => (
                <button
                  key={session.id}
                  className="w-full text-left p-2 rounded hover:bg-sidebar-accent text-xs space-y-0.5"
                  onClick={() => handleResumeSession(session)}
                >
                  <div className="font-medium truncate">
                    {session.title}
                  </div>
                  <div className="text-muted-foreground truncate">
                    {session.working_dir}
                  </div>
                  <div className="text-muted-foreground">
                    {new Date(session.updated_at).toLocaleDateString()}
                  </div>
                </button>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}
