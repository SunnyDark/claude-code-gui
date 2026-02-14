import type { Message } from "@/types/claude";
import { ToolCallBlock } from "./ToolCallBlock";
import { MarkdownRenderer } from "./MarkdownRenderer";
import { cn } from "@/lib/utils";
import { User, Bot, AlertCircle } from "lucide-react";

interface MessageBubbleProps {
  message: Message;
}

export function MessageBubble({ message }: MessageBubbleProps) {
  const isUser = message.role === "user";
  const isSystem = message.role === "system";

  return (
    <div
      className={cn("flex gap-3 max-w-4xl mx-auto", isUser && "flex-row-reverse")}
    >
      <div
        className={cn(
          "flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center",
          isUser
            ? "bg-primary text-primary-foreground"
            : isSystem
            ? "bg-destructive text-destructive-foreground"
            : "bg-muted text-muted-foreground"
        )}
      >
        {isUser ? (
          <User className="w-4 h-4" />
        ) : isSystem ? (
          <AlertCircle className="w-4 h-4" />
        ) : (
          <Bot className="w-4 h-4" />
        )}
      </div>

      <div
        className={cn(
          "flex-1 min-w-0",
          isUser && "flex flex-col items-end"
        )}
      >
        <div
          className={cn(
            "rounded-lg px-4 py-2 max-w-full",
            isUser
              ? "bg-primary text-primary-foreground"
              : isSystem
              ? "bg-destructive/10 text-destructive border border-destructive/20"
              : "bg-muted/50"
          )}
        >
          {message.toolCalls && message.toolCalls.length > 0 && (
            <div className="space-y-2 mb-2">
              {message.toolCalls.map((tc) => (
                <ToolCallBlock key={tc.id} toolCall={tc} />
              ))}
            </div>
          )}

          {message.content && (
            <div className="prose prose-sm dark:prose-invert max-w-none break-words">
              {isUser ? (
                <p className="m-0 whitespace-pre-wrap">{message.content}</p>
              ) : (
                <MarkdownRenderer content={message.content} />
              )}
            </div>
          )}

          {message.isStreaming && (
            <span className="inline-block w-2 h-4 bg-foreground/50 animate-pulse ml-0.5" />
          )}
        </div>

        {message.costUsd !== undefined && (
          <span className="text-xs text-muted-foreground mt-1">
            Cost: ${message.costUsd.toFixed(4)}
          </span>
        )}
      </div>
    </div>
  );
}
