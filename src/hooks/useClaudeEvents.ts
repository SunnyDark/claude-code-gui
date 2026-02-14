import { useEffect } from "react";
import { listen } from "@tauri-apps/api/event";
import { useAppStore } from "@/stores/appStore";
import type { ClaudeEvent } from "@/types/claude";

export function useClaudeEvents() {
  const handleClaudeEvent = useAppStore((state) => state.handleClaudeEvent);

  useEffect(() => {
    const unlisten = listen<ClaudeEvent>("claude-event", (event) => {
      handleClaudeEvent(event.payload);
    });

    return () => {
      unlisten.then((fn) => fn());
    };
  }, [handleClaudeEvent]);
}
