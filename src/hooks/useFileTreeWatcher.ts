import { useEffect, useRef } from "react";
import { listen } from "@tauri-apps/api/event";
import { invoke } from "@tauri-apps/api/core";
import { useAppStore, useActiveTab } from "@/stores/appStore";
import type { FileEntry } from "@/types/claude";

export function useFileTreeWatcher() {
  const setFileTree = useAppStore((state) => state.setFileTree);
  const activeTab = useActiveTab();
  const lastWatchedDir = useRef<string | null>(null);
  const lastTabId = useRef<string | null>(null);
  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const tabId = activeTab?.id;
    const workingDir = activeTab?.workingDir;

    if (tabId && workingDir && workingDir !== lastWatchedDir.current) {
      // Unwatch previous
      if (lastTabId.current) {
        invoke("unwatch_directory", { tabId: lastTabId.current }).catch(
          () => {}
        );
      }

      // Watch new directory
      invoke("watch_directory", { tabId, directory: workingDir }).catch(
        (err) => console.error("Failed to watch directory:", err)
      );

      lastWatchedDir.current = workingDir;
      lastTabId.current = tabId;
    }

    return () => {
      if (lastTabId.current) {
        invoke("unwatch_directory", { tabId: lastTabId.current }).catch(
          () => {}
        );
      }
    };
  }, [activeTab?.id, activeTab?.workingDir]);

  useEffect(() => {
    const unlisten = listen<{ tab_id: string; directory: string }>(
      "file-tree-changed",
      (event) => {
        if (debounceTimer.current) {
          clearTimeout(debounceTimer.current);
        }
        debounceTimer.current = setTimeout(() => {
          invoke<FileEntry[]>("get_file_tree", {
            directory: event.payload.directory,
          })
            .then(setFileTree)
            .catch((err) =>
              console.error("Failed to refresh file tree:", err)
            );
        }, 500);
      }
    );

    return () => {
      unlisten.then((fn) => fn());
      if (debounceTimer.current) {
        clearTimeout(debounceTimer.current);
      }
    };
  }, [setFileTree]);
}
