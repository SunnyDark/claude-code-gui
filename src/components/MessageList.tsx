import { useEffect, useRef } from "react";
import type { Message } from "@/types/claude";
import { MessageBubble } from "./MessageBubble";
import { cn } from "@/lib/utils";

interface MessageListProps {
  messages: Message[];
  currentStreamText: string;
  currentToolCalls: import("@/types/claude").ToolCall[];
  isProcessing: boolean;
}

export function MessageList({
  messages,
  currentStreamText,
  currentToolCalls,
  isProcessing,
}: MessageListProps) {
  const bottomRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, currentStreamText]);

  const hasStreamContent =
    isProcessing && (currentStreamText || currentToolCalls.length > 0);

  return (
    <div
      ref={containerRef}
      className="flex-1 overflow-y-auto px-4 py-4 space-y-4"
    >
      {messages.length === 0 && !hasStreamContent && (
        <div className="flex items-center justify-center h-full text-muted-foreground">
          <div className="text-center space-y-2">
            <p className="text-lg font-medium">Start a conversation</p>
            <p className="text-sm">
              Type a message below to begin chatting with Claude.
            </p>
          </div>
        </div>
      )}

      {messages.map((msg) => (
        <MessageBubble key={msg.id} message={msg} />
      ))}

      {hasStreamContent && (
        <MessageBubble
          message={{
            id: "streaming",
            role: "assistant",
            content: currentStreamText,
            timestamp: new Date(),
            toolCalls: currentToolCalls.length > 0 ? currentToolCalls : undefined,
            isStreaming: true,
          }}
        />
      )}

      {isProcessing && !currentStreamText && currentToolCalls.length === 0 && (
        <div className="flex items-center gap-2 text-muted-foreground text-sm">
          <div className="flex gap-1">
            <span
              className={cn(
                "w-2 h-2 rounded-full bg-muted-foreground animate-bounce"
              )}
              style={{ animationDelay: "0ms" }}
            />
            <span
              className="w-2 h-2 rounded-full bg-muted-foreground animate-bounce"
              style={{ animationDelay: "150ms" }}
            />
            <span
              className="w-2 h-2 rounded-full bg-muted-foreground animate-bounce"
              style={{ animationDelay: "300ms" }}
            />
          </div>
          <span>Claude is thinking...</span>
        </div>
      )}

      <div ref={bottomRef} />
    </div>
  );
}
