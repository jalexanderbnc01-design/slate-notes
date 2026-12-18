import { useState, useEffect, useRef } from "react";
import { Search, Compass, BookOpen, Layers, Zap, Sliders, Volume2, Maximize2, Palette, Bot, Settings, Columns, Folder } from "lucide-react";
import { ReadingTheme, SavedDocument } from "../types";
import { botSystem } from "../lib/botSystem";
import { openUnifiedSettings, setUIDensity, getUIDensity, UIDensity } from "../lib/studioPrefs";

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  pages: SavedDocument[];
  onSelectPage: (page: SavedDocument) => void;
  theme: ReadingTheme;
  setTheme: (t: ReadingTheme) => void;
  themes: ReadingTheme[];
  focusMode: boolean;
  setFocusMode: (val: boolean) => void;
  bionicMode: boolean;
  setBionicMode: (val: boolean) => void;
  onOpenRSVP: () => void;
  onOpenBotCenter?: (tab?: string, botId?: string) => void;
}

export default function CommandPalette({
  isOpen,
  onClose,
  pages,
  onSelectPage,
  theme,
  setTheme,
  themes,
  focusMode,
  setFocusMode,
  bionicMode,
  setBionicMode,
  onOpenRSVP,
  onOpenBotCenter
}: CommandPaletteProps) {
  const [search, setSearch] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  // Focus input when opened
  useEffect(() => {
    if (isOpen) {
      setSearch("");
      setSelectedIndex(0);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [isOpen]);

  const customGroups: Array<{ id: string; name: string }> = (() => {
    try {
      const raw = JSON.parse(localStorage.getItem("slate_notes_custom_groups_v1") || "[]");
      return Array.isArray(raw) ? raw.filter((g) => g && g.name) : [];
    } catch {
      return [];
    }
  })();

  const botState = botSystem.getState();
  const pendingApprovalCount = botState.approvals.filter((a) => a.status === "pending").length;
  const activeDensity = getUIDensity();

  // Command items definitions
  const commands = [
    // Interface density
    ...(
      [
        ["compact", "Compact (26px rows)"],
        ["standard", "Standard (30px rows · Default)"],
        ["comfortable", "Comfortable (36px rows)"],
      ] as Array<[UIDensity, string]>
    ).map(([id, label]) => ({
      id: `density-${id}`,
      title: `Interface Density: ${label}${activeDensity === id ? " ✓" : ""}`,
      category: "Appearance",
      icon: Sliders,
      action: () => setUIDensity(id),
    })),
    // Workspace & Layout modes
    {
      id: "workspace-split",
      title: "Workspace: Toggle Split Pane",
      category: "Workspace",
      icon: Columns,
      action: () => (document as any).__slateNotesPhase9?.toggleSplit?.(),
    },
    {
      id: "workspace-compare",
      title: "Workspace: Toggle Side-by-Side Compare View",
      category: "Workspace",
      icon: Columns,
      action: () => (document as any).__slateNotesPhase9?.toggleCompareMode?.(),
    },
    {
      id: "workspace-swap",
      title: "Workspace: Swap Left & Right Panes",
      category: "Workspace",
      icon: Columns,
      action: () => (document as any).__slateNotesPhase9?.swapPanes?.(),
    },
    {
      id: "workspace-reveal",
      title: "Navigator: Reveal Active Document in Tree",
      category: "Workspace",
      icon: Compass,
      action: () => (document as any).__slateNotesNavigator?.revealActive?.(),
    },
    {
      id: "workspace-pageview",
      title: "View Mode: Switch to Page View",
      category: "Workspace",
      icon: Layers,
      action: () => (document as any).__slatePhase4?.setPageMode?.("page"),
    },
    {
      id: "workspace-readview",
      title: "View Mode: Switch to Read View",
      category: "Workspace",
      icon: BookOpen,
      action: () => (document as any).__slatePhase4?.setPageMode?.("read"),
    },
    // Theme triggers
    ...themes.map(t => ({
      id: `theme-${t.id}`,
      title: `Apply Theme: ${t.name}`,
      category: "Theme skins",
      icon: Palette,
      action: () => setTheme(t)
    })),
    // Toggle focus
    {
      id: "toggle-focus",
      title: focusMode ? "Disable Zen Block Highlighting" : "Enable Zen Block Highlighting",
      category: "Reading tools",
      icon: Maximize2,
      action: () => setFocusMode(!focusMode)
    },
    // Toggle bionic reading
    {
      id: "toggle-bionic",
      title: bionicMode ? "Disable Bionic Reading (Eye-guider)" : "Enable Bionic Reading (Eye-guider)",
      category: "Reading tools",
      icon: Sliders,
      action: () => setBionicMode(!bionicMode)
    },
    // RSVP mode
    {
      id: "open-rsvp",
      title: "Launch RSVP Speed Reader",
      category: "Reading tools",
      icon: Zap,
      action: () => onOpenRSVP()
    },
    // Unified Settings deep-links
    ...(
      [
        ["appearance", "Appearance & Density"],
        ["pageview", "Page View Defaults"],
        ["navigator", "Navigator & Tree"],
        ["connections", "Notion & Connections"],
        ["ai-usage-control", "AI Usage Control"],
        ["bot-system", "Bot System Defaults"],
        ["keyboard-shortcuts", "Keyboard Shortcuts"],
        ["data-storage", "Data & Storage"],
      ] as const
    ).map(([cat, label]) => ({
      id: `settings-${cat}`,
      title: `Settings: ${label}`,
      category: "Settings",
      icon: Settings,
      action: () => openUnifiedSettings(cat),
    })),
    // Bot Center commands
    {
      id: "open-bot-center",
      title: "Bots: Open Bot Management Center",
      category: "Bots",
      icon: Bot,
      action: () => onOpenBotCenter?.("overview")
    },
    {
      id: "open-bot-approvals",
      title: `Bots: Review Approval Queue${pendingApprovalCount > 0 ? ` (${pendingApprovalCount} pending)` : ""}`,
      category: "Bots",
      icon: Bot,
      action: () => onOpenBotCenter?.("approvals")
    },
    {
      id: "toggle-bot-pause",
      title: botState.settings.globalPaused ? "Bots: Resume All Bots" : "Bots: Pause All Bots",
      category: "Bots",
      icon: Bot,
      action: () => botSystem.pauseAllBots(!botState.settings.globalPaused)
    },
    ...botState.bots.map(b => ({
      id: `bot-open-${b.id}`,
      title: `Bot: ${b.name} (${b.enabled ? "Enabled" : "Configure"})`,
      category: "Bots",
      icon: Bot,
      action: () => onOpenBotCenter?.("overview", b.id)
    })),
    // Custom Groups
    ...customGroups.map(g => ({
      id: `group-${g.id}`,
      title: `Custom Group: ${g.name}`,
      category: "Groups",
      icon: Folder,
      action: () => (document as any).__slateNotesNavigator?.focusGroup?.(g.id),
    })),
    // Documents
    ...pages.map(p => ({
      id: `page-${p.id}`,
      title: `Open Page: ${p.title}`,
      category: p.url ? "Notion / Cached" : "Pages",
      icon: BookOpen,
      action: () => onSelectPage(p)
    }))
  ];

  // Filter commands by search
  const filtered = commands.filter(cmd =>
    cmd.title.toLowerCase().includes(search.toLowerCase()) ||
    cmd.category.toLowerCase().includes(search.toLowerCase())
  );

  // Handle keyboard navigation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isOpen) return;

      if (e.key === "ArrowDown") {
        e.preventDefault();
        setSelectedIndex(prev => (prev + 1) % filtered.length);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setSelectedIndex(prev => (prev - 1 + filtered.length) % filtered.length);
      } else if (e.key === "Enter") {
        e.preventDefault();
        if (filtered[selectedIndex]) {
          filtered[selectedIndex].action();
          onClose();
        }
      } else if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, filtered, selectedIndex]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center p-4 pt-[15vh] bg-black/75 backdrop-blur-md animate-fade-in"
      id="cmd-palette-overlay"
      onClick={onClose}
    >
      <div 
        className={`w-full max-w-xl rounded-2xl border border-white/[0.11] bg-[#18181A]/94 backdrop-blur-xl text-[#F2F2F3] ${theme.shadow} overflow-hidden flex flex-col`}
        id="cmd-palette-box"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Search input field */}
        <div className="flex items-center border-b border-white/[0.07] p-3.5 gap-2.5 bg-[#141416]/80">
          <Search className="w-4 h-4 text-[#A1A1A6] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setSelectedIndex(0);
            }}
            placeholder="Type a command or page title..."
            className="w-full bg-transparent text-sm text-[#F2F2F3] focus:outline-none placeholder-[#8A8D94] font-sans"
            id="cmd-palette-input"
          />
          <span className="text-[10px] font-mono text-[#A1A1A6] bg-white/[0.07] px-2 py-0.5 rounded shrink-0">ESC</span>
        </div>

        {/* Action Results list */}
        <div className="max-h-[350px] overflow-y-auto p-2 space-y-1 scrollbar-thin">
          {filtered.length === 0 ? (
            <div className="text-center py-8 font-mono text-xs text-[#8A8D94]">
              No matching commands or pages found.
            </div>
          ) : (
            filtered.map((cmd, idx) => {
              const isSelected = selectedIndex === idx;
              const Icon = cmd.icon;
              return (
                <button
                  key={cmd.id}
                  onClick={() => {
                    cmd.action();
                    onClose();
                  }}
                  className={`w-full px-3 py-2 rounded-lg text-left text-xs transition-colors flex items-center justify-between gap-3 cursor-pointer ${
                    isSelected 
                      ? "bg-[rgba(255,144,56,0.14)] border border-[#FF9038]/35 text-[#F2F2F3] font-medium" 
                      : "border border-transparent text-[#A1A1A6] hover:bg-[#303033] hover:text-[#F2F2F3]"
                  }`}
                  id={`cmd-item-${cmd.id}`}
                >
                  <div className="flex items-center gap-2.5 truncate">
                    <Icon className={`w-4 h-4 shrink-0 ${isSelected ? "text-[#FF9038]" : "text-[#A1A1A6]"}`} />
                    <span className="truncate">{cmd.title}</span>
                  </div>
                  <span className="text-[9px] font-mono uppercase tracking-wider text-[#8A8D94] bg-[#101012] px-1.5 py-0.5 rounded shrink-0 border border-white/[0.07]">
                    {cmd.category}
                  </span>
                </button>
              );
            })
          )}
        </div>

        {/* Palette Footer */}
        <div className="px-3.5 py-2.5 border-t border-white/[0.07] bg-[#141416] flex justify-between items-center text-[10px] font-mono text-[#8A8D94] select-none">
          <span>Use ↑↓ to navigate, ↵ to execute</span>
          <span>Slate Notes</span>
        </div>
      </div>
    </div>
  );
}
