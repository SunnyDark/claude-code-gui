import { useAppStore } from "@/stores/appStore";
import { Plus, X } from "lucide-react";
import { cn } from "@/lib/utils";

export function TabBar() {
  const { tabs, activeTabId, setActiveTab, removeTab } = useAppStore();

  const handleNewTab = () => {
    // Dispatch custom event to open directory picker
    window.dispatchEvent(new CustomEvent("new-tab-request"));
  };

  return (
    <div className="flex items-center bg-muted/50 border-b border-border h-10 overflow-x-auto">
      {tabs.map((tab) => (
        <div
          key={tab.id}
          className={cn(
            "flex items-center gap-1 px-3 py-1.5 text-sm cursor-pointer border-r border-border min-w-[120px] max-w-[200px] group",
            activeTabId === tab.id
              ? "bg-background text-foreground"
              : "text-muted-foreground hover:bg-background/50"
          )}
          onClick={() => setActiveTab(tab.id)}
        >
          <span className="truncate flex-1">{tab.title}</span>
          {tab.isProcessing && (
            <span className="w-2 h-2 rounded-full bg-orange-400 animate-pulse flex-shrink-0" />
          )}
          <button
            className="opacity-0 group-hover:opacity-100 hover:bg-muted rounded p-0.5 flex-shrink-0"
            onClick={(e) => {
              e.stopPropagation();
              removeTab(tab.id);
            }}
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      ))}
      <button
        className="flex items-center justify-center w-8 h-8 text-muted-foreground hover:text-foreground hover:bg-background/50 mx-1 rounded"
        onClick={handleNewTab}
        title="New tab"
      >
        <Plus className="w-4 h-4" />
      </button>
    </div>
  );
}
