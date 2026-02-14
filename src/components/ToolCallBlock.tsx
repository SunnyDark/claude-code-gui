import { useState } from "react";
import type { ToolCall } from "@/types/claude";
import { cn } from "@/lib/utils";
import {
  ChevronRight,
  ChevronDown,
  FileText,
  Terminal,
  Edit3,
  Search,
  FolderOpen,
  Wrench,
} from "lucide-react";

interface ToolCallBlockProps {
  toolCall: ToolCall;
}

const TOOL_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  Read: FileText,
  Bash: Terminal,
  Edit: Edit3,
  Write: Edit3,
  Grep: Search,
  Glob: FolderOpen,
};

function getToolIcon(name: string) {
  return TOOL_ICONS[name] || Wrench;
}

function formatToolInput(input: Record<string, unknown>): string {
  const entries = Object.entries(input).filter(([key]) => key !== "_partial");
  if (entries.length === 0) return "";

  return entries
    .map(([key, value]) => {
      const strValue =
        typeof value === "string"
          ? value.length > 200
            ? value.substring(0, 200) + "..."
            : value
          : JSON.stringify(value, null, 2);
      return `${key}: ${strValue}`;
    })
    .join("\n");
}

export function ToolCallBlock({ toolCall }: ToolCallBlockProps) {
  const [collapsed, setCollapsed] = useState(toolCall.isCollapsed);
  const Icon = getToolIcon(toolCall.name);

  // Build a summary line
  const summary = buildSummary(toolCall);

  return (
    <div
      className={cn(
        "border rounded-md text-sm",
        toolCall.isError
          ? "border-destructive/50 bg-destructive/5"
          : "border-border bg-muted/30"
      )}
    >
      <button
        className="flex items-center gap-2 w-full px-3 py-1.5 text-left hover:bg-muted/50 rounded-t-md"
        onClick={() => setCollapsed(!collapsed)}
      >
        {collapsed ? (
          <ChevronRight className="w-3.5 h-3.5 flex-shrink-0" />
        ) : (
          <ChevronDown className="w-3.5 h-3.5 flex-shrink-0" />
        )}
        <Icon className="w-3.5 h-3.5 flex-shrink-0 text-muted-foreground" />
        <span className="font-medium text-xs">{toolCall.name}</span>
        <span className="text-xs text-muted-foreground truncate flex-1">
          {summary}
        </span>
      </button>

      {!collapsed && (
        <div className="px-3 py-2 border-t border-border space-y-2">
          {Object.keys(toolCall.input).length > 0 && (
            <div>
              <span className="text-xs font-medium text-muted-foreground">
                Input:
              </span>
              <pre className="text-xs bg-background rounded p-2 mt-1 overflow-x-auto whitespace-pre-wrap">
                {formatToolInput(toolCall.input)}
              </pre>
            </div>
          )}
          {toolCall.output && (
            <div>
              <span className="text-xs font-medium text-muted-foreground">
                Output:
              </span>
              <pre className="text-xs bg-background rounded p-2 mt-1 overflow-x-auto whitespace-pre-wrap max-h-[300px] overflow-y-auto">
                {toolCall.output}
              </pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function buildSummary(toolCall: ToolCall): string {
  const input = toolCall.input;
  switch (toolCall.name) {
    case "Read":
      return String(input.file_path || "");
    case "Edit":
      return String(input.file_path || "");
    case "Write":
      return String(input.file_path || "");
    case "Bash":
      return String(input.command || "").substring(0, 80);
    case "Grep":
      return `"${input.pattern || ""}" ${input.path || ""}`;
    case "Glob":
      return String(input.pattern || "");
    default:
      return "";
  }
}
