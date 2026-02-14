import { useState } from "react";
import type { FileEntry } from "@/types/claude";
import { cn } from "@/lib/utils";
import {
  ChevronRight,
  ChevronDown,
  File,
  Folder,
  FolderOpen,
} from "lucide-react";

interface FileTreeProps {
  entries: FileEntry[];
  onFileClick?: (path: string) => void;
}

export function FileTree({ entries, onFileClick }: FileTreeProps) {
  if (entries.length === 0) {
    return (
      <div className="text-xs text-muted-foreground p-2">
        No files to display
      </div>
    );
  }

  return (
    <div className="text-sm">
      {entries.map((entry) => (
        <FileTreeNode
          key={entry.path}
          entry={entry}
          depth={0}
          onFileClick={onFileClick}
        />
      ))}
    </div>
  );
}

interface FileTreeNodeProps {
  entry: FileEntry;
  depth: number;
  onFileClick?: (path: string) => void;
}

function FileTreeNode({ entry, depth, onFileClick }: FileTreeNodeProps) {
  const [expanded, setExpanded] = useState(depth < 1);

  const handleClick = () => {
    if (entry.is_dir) {
      setExpanded(!expanded);
    } else if (onFileClick) {
      onFileClick(entry.path);
    }
  };

  return (
    <div>
      <button
        className={cn(
          "flex items-center gap-1 w-full text-left py-0.5 px-1 text-xs hover:bg-muted/50 rounded"
        )}
        style={{ paddingLeft: `${depth * 12 + 4}px` }}
        onClick={handleClick}
      >
        {entry.is_dir ? (
          <>
            {expanded ? (
              <ChevronDown className="w-3 h-3 flex-shrink-0 text-muted-foreground" />
            ) : (
              <ChevronRight className="w-3 h-3 flex-shrink-0 text-muted-foreground" />
            )}
            {expanded ? (
              <FolderOpen className="w-3.5 h-3.5 flex-shrink-0 text-yellow-500" />
            ) : (
              <Folder className="w-3.5 h-3.5 flex-shrink-0 text-yellow-500" />
            )}
          </>
        ) : (
          <>
            <span className="w-3" />
            <File className="w-3.5 h-3.5 flex-shrink-0 text-muted-foreground" />
          </>
        )}
        <span className="truncate">{entry.name}</span>
      </button>

      {entry.is_dir && expanded && entry.children && (
        <div>
          {entry.children.map((child) => (
            <FileTreeNode
              key={child.path}
              entry={child}
              depth={depth + 1}
              onFileClick={onFileClick}
            />
          ))}
        </div>
      )}
    </div>
  );
}
