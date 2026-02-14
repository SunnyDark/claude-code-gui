import { useState, useEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import { FolderOpen, X } from "lucide-react";

interface NewTabDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: (workingDir: string) => void;
}

export function NewTabDialog({ open, onClose, onConfirm }: NewTabDialogProps) {
  const [directory, setDirectory] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      // Set a reasonable default
      setDirectory("C:\\Users\\alexh");
      setTimeout(() => inputRef.current?.focus(), 100);
    }
  }, [open]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (directory.trim()) {
      onConfirm(directory.trim());
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      onClose();
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 bg-black/50 flex items-center justify-center z-50"
      onClick={onClose}
    >
      <div
        className="bg-background border border-border rounded-lg shadow-lg p-6 w-[480px] max-w-[90vw]"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold">New Tab</h2>
          <button
            className="p-1 rounded hover:bg-muted"
            onClick={onClose}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <label className="block text-sm font-medium mb-2">
            Working Directory
          </label>
          <div className="flex gap-2 mb-4">
            <div className="relative flex-1">
              <FolderOpen className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <input
                ref={inputRef}
                type="text"
                value={directory}
                onChange={(e) => setDirectory(e.target.value)}
                placeholder="Enter directory path..."
                className={cn(
                  "w-full pl-9 pr-3 py-2 rounded-md border border-input bg-muted/50 text-sm",
                  "focus:outline-none focus:ring-2 focus:ring-ring"
                )}
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              className="px-4 py-2 text-sm rounded-md hover:bg-muted"
              onClick={onClose}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!directory.trim()}
              className={cn(
                "px-4 py-2 text-sm rounded-md bg-primary text-primary-foreground",
                "hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed"
              )}
            >
              Open
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
