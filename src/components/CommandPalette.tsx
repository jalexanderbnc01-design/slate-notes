import { useState, useEffect, useRef } from "react";
import { Search, Compass, BookOpen, Layers, Zap, Sliders, Volume2, Maximize2, Palette } from "lucide-react";
import { ReadingTheme, SavedDocument } from "../types";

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
  onOpenRSVP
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

  // Command items definitions
  const commands = [
    // Theme triggers
    ...themes.map(t => ({
      id: `theme-${t.id}`,
      title: `Apply Theme: ${t.name}`,
      category: "Theme skins",
      icon: <Palette className="w-4 h-4 text-purple-400" />,
      action: () => setTheme(t)
    })),
    // Toggle focus
    {
      id: "toggle-focus",
      title: focusMode ? "Disable Zen Block Highlighting" : "Enable Zen Block Highlighting",
      category: "Reading tools",
      icon: <Maximize2 className="w-4 h-4 text-emerald-400" />,
      action: () => setFocusMode(!focusMode)
    },
    // Toggle bionic reading
    {
      id: "toggle-bionic",
      title: bionicMode ? "Disable Bionic Reading (Eye-guider)" : "Enable Bionic Reading (Eye-guider)",
      category: "Reading tools",
      icon: <Sliders className="w-4 h-4 text-amber-400" />,
      action: () => setBionicMode(!bionicMode)
    },
    // RSVP mode
    {
      id: "open-rsvp",
      title: "Launch RSVP Speed Reader",
      category: "Reading tools",
      icon: <Zap className="w-4 h-4 text-amber-500" />,
      action: () => onOpenRSVP()
    },
    // Documents
    ...pages.map(p => ({
      id: `page-${p.id}`,
      title: `Open Page: ${p.title}`,
      category: "Pages",
      icon: <BookOpen className="w-4 h-4 text-blue-400" />,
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
    <div className="fixed inset-0 z-50 flex items-start justify-center p-4 pt-[15vh] bg-black/75 backdrop-blur-md animate-fade-in" id="cmd-palette-overlay">
      <div 
        className={`w-full max-w-xl rounded-2xl border border-white/[0.09] bg-[#202124] text-[#F1F1F1] ${theme.shadow} overflow-hidden flex flex-col`}
        id="cmd-palette-box"
      >
        {/* Search input field */}
        <div className="flex items-center border-b border-white/[0.07] p-3.5 gap-2.5 bg-[#18191B]/70">
          <Search className="w-5 h-5 text-[#A0A0A0] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setSelectedIndex(0);
            }}
            placeholder="Type a command or page title..."
            className="w-full bg-transparent text-sm text-[#F1F1F1] focus:outline-none placeholder-[#585A60] font-sans"
            id="cmd-palette-input"
          />
          <span className="text-[10px] font-mono text-[#A0A0A0] bg-white/[0.08] px-2 py-0.5 rounded shrink-0">ESC</span>
        </div>

        {/* Action Results list */}
        <div className="max-h-[350px] overflow-y-auto p-2 space-y-1.5 scrollbar-thin">
          {filtered.length === 0 ? (
            <div className="text-center py-8 font-mono text-xs text-[#585A60]">
              No matching commands or pages found.
            </div>
          ) : (
            filtered.map((cmd, idx) => {
              const isSelected = selectedIndex === idx;
              return (
                <button
                  key={cmd.id}
                  onClick={() => {
                    cmd.action();
                    onClose();
                  }}
                  className={`w-full p-2.5 rounded-lg text-left text-xs transition-all flex items-center justify-between gap-3 cursor-pointer ${
                    isSelected 
                      ? "bg-[rgba(255,140,50,0.14)] border border-[#FF8C32]/35 text-[#F1F1F1] font-medium" 
                      : "border border-transparent text-[#A0A0A0] hover:bg-[#292B2E] hover:text-[#F1F1F1]"
                  }`}
                  id={`cmd-item-${cmd.id}`}
                >
                  <div className="flex items-center gap-2.5 truncate">
                    {cmd.icon}
                    <span className="truncate">{cmd.title}</span>
                  </div>
                  <span className="text-[9px] font-mono uppercase tracking-wider text-[#A0A0A0] bg-[#151618] px-1.5 py-0.5 rounded shrink-0 border border-white/[0.07]">
                    {cmd.category}
                  </span>
                </button>
              );
            })
          )}
        </div>

        {/* Palette Footer */}
        <div className="p-3 border-t border-white/[0.07] bg-[#18191B] flex justify-between items-center text-[10px] font-mono text-[#585A60] select-none">
          <span>Use ↑↓ to navigate, ↵ to execute</span>
          <span>Slate Notes</span>
        </div>
      </div>
    </div>
  );
}
