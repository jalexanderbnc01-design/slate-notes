import { useState, useEffect, useRef } from "react";
import { aiGate } from "../lib/aiGate";
import { motion, AnimatePresence } from "motion/react";
import SyncCountdown from "./SyncCountdown";
import { 
  Zap, 
  Plus, 
  CheckSquare, 
  StickyNote, 
  Globe, 
  Brain, 
  Sparkles, 
  Clock, 
  ShieldCheck, 
  TrendingUp, 
  Bookmark, 
  ChevronRight, 
  ChevronDown, 
  CheckCircle2, 
  FileText,
  Trash2,
  RefreshCw,
  PlusCircle,
  FolderHeart
} from "lucide-react";
import { SavedDocument, ReadingTheme } from "../types";

interface MasterDashboardProps {
  allPages: SavedDocument[];
  setActiveDoc: (doc: SavedDocument) => void;
  onOpenImport: () => void;
  onOpenCommandPalette: () => void;
  theme: ReadingTheme;
  isAutoChecking: boolean;
  /** R7.7: bumped after each background check; the countdown display ticks locally. */
  checkEpoch: number;
  autoCheckProgress: number;
}

export default function MasterDashboard({
  allPages,
  setActiveDoc,
  onOpenImport,
  onOpenCommandPalette,
  theme,
  isAutoChecking,
  checkEpoch,
  autoCheckProgress
}: MasterDashboardProps) {
  // 1. Live Editable Hero Header States
  const [dashboardTitle, setDashboardTitle] = useState(() => {
    return localStorage.getItem("stylo_dash_title") || "Story Vault";
  });
  const [dashboardSubtitle, setDashboardSubtitle] = useState(() => {
    return localStorage.getItem("stylo_dash_subtitle") || "SLATE 003";
  });
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [isEditingSubtitle, setIsEditingSubtitle] = useState(false);

  const saveTitle = (val: string) => {
    const trimmed = val.trim() || "Story Vault";
    setDashboardTitle(trimmed);
    localStorage.setItem("stylo_dash_title", trimmed);
    setIsEditingTitle(false);
  };

  const saveSubtitle = (val: string) => {
    const trimmed = val.trim() || "SLATE 003";
    setDashboardSubtitle(trimmed);
    localStorage.setItem("stylo_dash_subtitle", trimmed);
    setIsEditingSubtitle(false);
  };

  // 2. Today Focus Inline Notepad States
  const [todayFocusText, setTodayFocusText] = useState(() => {
    return localStorage.getItem("stylo_today_focus") || 
      "- [ ] Review current active project\n- [ ] Focus on the Story Vault today\n- [ ] Draft next chapter roadmap";
  });
  const [isFocusPreview, setIsFocusPreview] = useState(false);
  const [showSmartMenu, setShowSmartMenu] = useState(false);
  const [smartMenuType, setSmartMenuType] = useState<"slash" | "mention" | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Auto-save notepad every 2 seconds
  useEffect(() => {
    const timer = setTimeout(() => {
      localStorage.setItem("stylo_today_focus", todayFocusText);
    }, 2000);
    return () => clearTimeout(timer);
  }, [todayFocusText]);

  // Handle trigger characters in notepad
  const handleNotepadChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    setTodayFocusText(val);

    const selectionStart = e.target.selectionStart;
    const textBeforeCursor = val.slice(0, selectionStart);

    // Detect trigger character '/'
    if (textBeforeCursor.endsWith("/")) {
      setSmartMenuType("slash");
      setShowSmartMenu(true);
      setSearchTerm("");
    } 
    // Detect trigger character '@'
    else if (textBeforeCursor.endsWith("@")) {
      setSmartMenuType("mention");
      setShowSmartMenu(true);
      setSearchTerm("");
    } 
    // Filter mentions or slash commands
    else if (showSmartMenu) {
      const lastTriggerIndex = Math.max(
        textBeforeCursor.lastIndexOf("/"),
        textBeforeCursor.lastIndexOf("@")
      );
      if (lastTriggerIndex !== -1) {
        const query = textBeforeCursor.slice(lastTriggerIndex + 1);
        if (query.includes(" ") || query.includes("\n")) {
          setShowSmartMenu(false);
        } else {
          setSearchTerm(query);
        }
      } else {
        setShowSmartMenu(false);
      }
    }
  };

  // Insert command or page mention into notepad
  const insertContent = (replacement: string) => {
    if (!textareaRef.current) return;
    const selectionStart = textareaRef.current.selectionStart;
    const textBefore = todayFocusText.slice(0, selectionStart);
    const textAfter = todayFocusText.slice(selectionStart);

    const triggerChar = smartMenuType === "slash" ? "/" : "@";
    const lastTriggerIndex = textBefore.lastIndexOf(triggerChar);

    if (lastTriggerIndex !== -1) {
      const newText = textBefore.slice(0, lastTriggerIndex) + replacement + textAfter;
      setTodayFocusText(newText);
      localStorage.setItem("stylo_today_focus", newText);

      // Restore focus & set selection index after insertion
      setTimeout(() => {
        if (textareaRef.current) {
          textareaRef.current.focus();
          const newPos = lastTriggerIndex + replacement.length;
          textareaRef.current.setSelectionRange(newPos, newPos);
        }
      }, 50);
    }
    setShowSmartMenu(false);
  };

  // 3. AI Daily Briefing States
  const [aiBriefing, setAiBriefing] = useState<string>("Generate an optional daily briefing summarizing your recent notes and active workspace documents.");
  const [isLoadingBriefing, setIsLoadingBriefing] = useState(false);
  const [briefingModel, setBriefingModel] = useState("local-first");
  const briefingAttemptedRef = useRef(false);

  const generateBriefing = async (force: boolean = false) => {
    setIsLoadingBriefing(true);
    try {
      const response = await fetch("/api/slate-notes/local/ai/daily-briefing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ force })
      });
      const data = await response.json();
      if (data.briefing) {
        setAiBriefing(data.briefing);
        if (data.model) {
          setBriefingModel(data.model);
        }
      } else {
        setAiBriefing("Focus on your active workspace notes today and review highlighted passages when ready.");
      }
    } catch (e) {
      setAiBriefing("Local-first workspace ready. Select any note from the Navigator or generate a briefing when needed.");
    } finally {
      setIsLoadingBriefing(false);
    }
  };

  const requestBriefing = () => {
    aiGate.request({
      operation: "Daily Workspace Briefing",
      operationKey: "daily-briefing",
      reason: "User requested workspace briefing",
      provider: "Local AI (Ollama)",
      model: "llama",
      documentsUsed: [],
      estimatedTokens: 1500,
      estimatedCost: "Free (local)",
      isLocal: true,
    }).then((allowed) => {
      if (allowed) generateBriefing(true);
    });
  };

  useEffect(() => {
    if (briefingAttemptedRef.current || allPages.length === 0) return;
    if (aiGate.getMode() !== "automatic") return;
    briefingAttemptedRef.current = true;
    aiGate.request({
      operation: "Daily Workspace Briefing",
      operationKey: "daily-briefing",
      reason: "Workspace loaded (automatic mode)",
      provider: "Local AI (Ollama)",
      model: "llama",
      documentsUsed: [],
      estimatedTokens: 1500,
      estimatedCost: "Free (local)",
      isLocal: true,
    }).then((allowed) => {
      if (allowed) generateBriefing(false);
    });
  }, [allPages.length]);

  // 4. Pinned Pages States
  const [pinnedPageIds, setPinnedPageIds] = useState<string[]>(() => {
    try {
      const cached = localStorage.getItem("stylo_pinned_pages");
      return cached ? JSON.parse(cached) : ["welcome-guide", "meditation-journal"];
    } catch (e) {
      return ["welcome-guide", "meditation-journal"];
    }
  });

  const togglePinPage = (id: string) => {
    const updated = pinnedPageIds.includes(id) 
      ? pinnedPageIds.filter(pId => pId !== id)
      : [...pinnedPageIds, id];
    setPinnedPageIds(updated);
    localStorage.setItem("stylo_pinned_pages", JSON.stringify(updated));
  };

  const pinnedPages = allPages.filter(p => pinnedPageIds.includes(p.id));

  // 5. Master Hub Categorization (Collapsible Accordions)
  const categories = [
    { name: "🚀 Core System", keywords: ["control", "roadmap", "system", "index", "home", "launch"] },
    { name: "🎨 Slate System", keywords: ["slate", "skin", "theme", "design", "style", "ambient"] },
    { name: "💡 Creation", keywords: ["vault", "story", "idea", "creative", "draft", "journal"] },
    { name: "💼 Career", keywords: ["deck", "finance", "financial", "standards", "career", "work", "resume"] },
    { name: "🌱 Personal", keywords: ["personal", "fitness", "habit", "tracker", "meditation", "daily"] }
  ];

  const getPageCategory = (doc: SavedDocument) => {
    const titleLower = doc.title.toLowerCase();
    for (const cat of categories) {
      if (cat.keywords.some(keyword => titleLower.includes(keyword))) {
        return cat.name;
      }
    }
    return "💡 Creation"; // fallback default
  };

  // Group pages by category
  const categorizedPages = categories.reduce((acc, cat) => {
    acc[cat.name] = allPages.filter(p => getPageCategory(p) === cat.name);
    return acc;
  }, {} as Record<string, SavedDocument[]>);

  const [expandedCategories, setExpandedCategories] = useState<Record<string, boolean>>({
    "🚀 Core System": true,
    "🎨 Slate System": true,
    "💡 Creation": true,
    "💼 Career": false,
    "🌱 Personal": false
  });

  const toggleCategory = (catName: string) => {
    setExpandedCategories(prev => ({
      ...prev,
      [catName]: !prev[catName]
    }));
  };

  // 6. Gamified Stats
  const [readingStreak, setReadingStreak] = useState(4);
  const [pagesReadThisWeek, setPagesReadThisWeek] = useState(12);
  const [minsReadToday, setMinsReadToday] = useState(45);

  // Quick Action Utilities
  const handleQuickAction = (action: string) => {
    if (action === "Idea") {
      setTodayFocusText(prev => `- [ ] 💡 [New Idea] [Describe your vision here]\n${prev}`);
      setIsFocusPreview(false);
      setTimeout(() => textareaRef.current?.focus(), 100);
    } else if (action === "Project") {
      onOpenImport();
    } else if (action === "Task") {
      setTodayFocusText(prev => `- [ ] \n${prev}`);
      setIsFocusPreview(false);
      setTimeout(() => textareaRef.current?.focus(), 100);
    } else if (action === "Note") {
      onOpenCommandPalette();
    }
  };

  return (
    <div className="h-full w-full p-4 sm:p-6 lg:p-8 overflow-y-auto bg-[#1A1B1E] text-[#F1F1F1] select-none scrollbar-thin">
      
      {/* 1. HERO HEADER AREA */}
      <motion.div 
        initial={{ opacity: 0, y: 15 }} 
        animate={{ opacity: 1, y: 0 }}
        className="mb-8 flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-white/[0.07] pb-6 text-left"
        id="dashboard-hero-header"
      >
        <div className="space-y-1.5 flex-1">
          <div className="flex items-center gap-3">
            {isEditingSubtitle ? (
              <input
                type="text"
                defaultValue={dashboardSubtitle}
                autoFocus
                onBlur={(e) => saveSubtitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") saveSubtitle(e.currentTarget.value);
                  if (e.key === "Escape") setIsEditingSubtitle(false);
                }}
                className="px-2 py-0.5 text-xs font-bold tracking-widest text-[#FF8C32] bg-[rgba(255,140,50,0.12)] rounded border border-[#FF8C32]/40 focus:outline-none"
              />
            ) : (
              <span 
                onClick={() => setIsEditingSubtitle(true)}
                className="px-2.5 py-1 text-[10px] font-bold tracking-widest text-[#FF8C32] bg-[rgba(255,140,50,0.12)] rounded border border-[#FF8C32]/25 hover:border-[#FF8C32]/45 transition-all cursor-pointer select-none"
                title="Click to edit subtitle"
              >
                {dashboardSubtitle}
              </span>
            )}
            <span className="text-[#585A60] text-xs font-mono uppercase tracking-widest">Workspace Hub</span>
          </div>

          {isEditingTitle ? (
            <input
              type="text"
              defaultValue={dashboardTitle}
              autoFocus
              onBlur={(e) => saveTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") saveTitle(e.currentTarget.value);
                if (e.key === "Escape") setIsEditingTitle(false);
              }}
              className="text-4xl font-extrabold tracking-tight text-[#F1F1F1] bg-[#151618] border border-white/[0.09] px-3 py-1 rounded focus:outline-none w-full max-w-xl"
            />
          ) : (
            <h1 
              onClick={() => setIsEditingTitle(true)}
              className="text-4xl sm:text-5xl font-black tracking-tight text-[#F1F1F1] hover:text-[#FF8C32] transition-colors cursor-pointer select-none"
              title="Click to edit title inline"
            >
              {dashboardTitle}
            </h1>
          )}
        </div>

        {/* Refresh Briefing Action */}
        <div className="flex items-center gap-2.5">
          <button 
            onClick={() => generateBriefing(true)}
            disabled={isLoadingBriefing}
            className="px-3 py-2 rounded-xl bg-[#202124] hover:bg-[#292B2E] border border-white/[0.09] transition-all text-[#A0A0A0] hover:text-[#F1F1F1] flex items-center gap-2 text-xs font-medium whitespace-nowrap cursor-pointer"
            title="Refresh AI Briefing"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoadingBriefing ? "animate-spin text-[#FF8C32]" : ""}`} />
            <span>Refresh Briefing</span>
          </button>
        </div>
      </motion.div>

      {/* 2. BENTO GRID MATRIX */}
      <div className="grid grid-cols-12 gap-4 sm:gap-6 text-left">
        
        {/* ROW 1: AI DAILY BRIEFING (WIDE) */}
        <div className="col-span-12 lg:col-span-8">
          <motion.div
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.1 }}
            className="glass-companion-card relative p-6 rounded-2xl bg-[#202124]/85 backdrop-blur-xl border border-white/[0.08] hover:border-[#FF8C32]/30 transition-all group overflow-hidden h-full flex flex-col justify-between min-h-[160px]"
          >
            <div className="absolute top-0 right-0 w-36 h-36 bg-[#FF8C32]/5 rounded-full blur-2xl group-hover:bg-[#FF8C32]/10 transition-all pointer-events-none" />
            
            <div className="space-y-3 relative z-10 flex-1 flex flex-col">
              <div className="flex items-center gap-2 mb-2">
                <Brain className="w-4 h-4 text-[#FF8C32]" />
                <span className="text-[10px] font-mono font-bold text-[#FF8C32] uppercase tracking-widest">
                  Daily Workspace Briefing
                </span>
                <span className="text-[9px] font-mono text-[#A0A0A0] font-semibold bg-white/[0.04] border border-white/[0.07] px-2 py-0.5 rounded ml-auto uppercase">
                  {briefingModel}
                </span>
              </div>
              <div className="text-xs sm:text-sm text-[#F1F1F1]/90 leading-relaxed font-sans whitespace-pre-wrap max-h-[180px] overflow-y-auto pr-1 scrollbar-thin">
                {aiBriefing}
              </div>
            </div>

            <div className="flex items-center justify-between border-t border-white/[0.07] pt-4 mt-4 text-[10px] text-[#A1A1A6] font-mono">
              <span className="flex items-center gap-1.5 text-[#FF9038]">
                <Sparkles className="w-3.5 h-3.5" />
                Tailored to your active pages & Today Focus.
              </span>
              <button
                type="button"
                onClick={requestBriefing}
                disabled={isLoadingBriefing}
                className="px-2.5 py-1 rounded-md border border-white/[0.1] bg-white/[0.04] hover:border-[#FF9038]/50 hover:text-[#F2F2F3] text-[#A1A1A6] transition-colors cursor-pointer disabled:opacity-50"
              >
                {isLoadingBriefing ? "Generating..." : "Generate Briefing"}
              </button>
            </div>
          </motion.div>
        </div>

        {/* ROW 1 SIDE: READING STATS */}
        <div className="col-span-12 lg:col-span-4">
          <motion.div
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.15 }}
            className="glass-companion-card p-6 rounded-2xl bg-[#202124]/85 backdrop-blur-xl border border-white/[0.08] flex flex-col justify-between h-full min-h-[160px]"
          >
            <div className="flex items-center gap-2 mb-4">
              <TrendingUp className="w-4 h-4 text-emerald-400" />
              <span className="text-[10px] font-mono font-bold text-[#A0A0A0] uppercase tracking-widest">
                Reading Activity
              </span>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="py-3 px-1.5 rounded-xl bg-white/[0.02] border border-white/[0.07] text-center">
                <span className="block text-2xl font-black text-[#FF8C32] tracking-tight font-mono tabular-nums">{minsReadToday}</span>
                <span className="text-[9px] font-mono text-[#A0A0A0] uppercase tracking-wider block mt-1">Mins Today</span>
              </div>
              <div className="py-3 px-1.5 rounded-xl bg-white/[0.02] border border-white/[0.07] text-center">
                <span className="block text-2xl font-black text-emerald-400 tracking-tight font-mono tabular-nums">+{readingStreak}</span>
                <span className="text-[9px] font-mono text-[#A0A0A0] uppercase tracking-wider block mt-1">Day Streak</span>
              </div>
              <div className="py-3 px-1.5 rounded-xl bg-white/[0.02] border border-white/[0.07] text-center">
                <span className="block text-2xl font-black text-[#F1F1F1] tracking-tight font-mono tabular-nums">{pagesReadThisWeek}</span>
                <span className="text-[9px] font-mono text-[#A0A0A0] uppercase tracking-wider block mt-1">Pages / Wk</span>
              </div>
            </div>

            <div className="text-[10px] font-mono text-center text-emerald-400/90 bg-emerald-500/10 py-1.5 rounded-lg border border-emerald-500/20 mt-4">
              Next streak milestone is 1 day away.
            </div>
          </motion.div>
        </div>

        {/* ROW 2 LEFT: QUICK ACTIONS (2x2 Glass Grid) */}
        <div className="col-span-12 md:col-span-4 lg:col-span-3 space-y-4">
          <motion.div
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ type: "spring", stiffness: 100, damping: 15, delay: 0.2 }}
            className="glass-companion-card p-6 rounded-2xl bg-[#202124]/85 backdrop-blur-xl border border-white/[0.08] h-full flex flex-col justify-between"
          >
            <div>
              <div className="flex items-center justify-between mb-4">
                <span className="text-[10px] font-mono font-bold text-[#A0A0A0] uppercase tracking-widest flex items-center gap-1.5">
                  <Zap className="w-3.5 h-3.5 text-[#FF8C32]" />
                  Quick Actions
                </span>
                <span className="text-[9px] font-mono text-[#585A60] uppercase">Shortcuts</span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <button
                  onClick={() => handleQuickAction("Idea")}
                  className="flex flex-col items-center justify-center py-5 px-2 rounded-xl bg-white/[0.02] hover:bg-[rgba(255,140,50,0.12)] hover:text-[#FF8C32] border border-white/[0.07] hover:border-[#FF8C32]/30 transition-all active:scale-[0.96] text-center cursor-pointer group"
                  title="Create a quick notepad entry"
                >
                  <PlusCircle className="w-5 h-5 text-[#A0A0A0] group-hover:text-[#FF8C32] mb-1.5 transition-all" />
                  <span className="text-[11px] font-mono uppercase tracking-wider font-semibold">Idea</span>
                </button>

                <button
                  onClick={() => handleQuickAction("Project")}
                  className="flex flex-col items-center justify-center py-5 px-2 rounded-xl bg-white/[0.02] hover:bg-emerald-500/10 hover:text-emerald-300 border border-white/[0.07] hover:border-emerald-500/25 transition-all active:scale-[0.96] text-center cursor-pointer group"
                  title="Load a custom Notion page URL"
                >
                  <Globe className="w-5 h-5 text-[#A0A0A0] group-hover:text-emerald-400 mb-1.5 transition-all" />
                  <span className="text-[11px] font-mono uppercase tracking-wider font-semibold">Import</span>
                </button>

                <button
                  onClick={() => handleQuickAction("Task")}
                  className="flex flex-col items-center justify-center py-5 px-2 rounded-xl bg-white/[0.02] hover:bg-[rgba(255,140,50,0.12)] hover:text-[#FF8C32] border border-white/[0.07] hover:border-[#FF8C32]/30 transition-all active:scale-[0.96] text-center cursor-pointer group"
                  title="Insert a checkbox task"
                >
                  <CheckSquare className="w-5 h-5 text-[#A0A0A0] group-hover:text-[#FF8C32] mb-1.5 transition-all" />
                  <span className="text-[11px] font-mono uppercase tracking-wider font-semibold">Task</span>
                </button>

                <button
                  onClick={() => handleQuickAction("Note")}
                  className="flex flex-col items-center justify-center py-5 px-2 rounded-xl bg-white/[0.02] hover:bg-[#292B2E] hover:text-[#F1F1F1] border border-white/[0.07] hover:border-white/[0.15] transition-all active:scale-[0.96] text-center cursor-pointer group"
                  title="Open Cmd+K command launcher"
                >
                  <StickyNote className="w-5 h-5 text-[#A0A0A0] group-hover:text-[#F1F1F1] mb-1.5 transition-all" />
                  <span className="text-[11px] font-mono uppercase tracking-wider font-semibold">Launch</span>
                </button>
              </div>
            </div>

            <div className="text-[10px] font-mono text-[#585A60] leading-tight mt-4 text-center">
              Press Cmd+K anywhere for command palette.
            </div>
          </motion.div>
        </div>

        {/* ROW 2 CENTER: TODAY FOCUS INLINE NOTEPAD with '/' and '@' triggers */}
        <div className="col-span-12 md:col-span-8 lg:col-span-5">
          <motion.div
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ type: "spring", stiffness: 100, damping: 15, delay: 0.25 }}
            className="glass-companion-card p-6 rounded-2xl bg-[#202124]/85 backdrop-blur-xl border border-white/[0.08] hover:border-[#FF8C32]/25 transition-all flex flex-col justify-between h-full min-h-[300px] relative"
          >
            <div>
              <div className="flex items-center justify-between mb-3 border-b border-white/[0.07] pb-2">
                <span className="text-[10px] font-mono font-bold text-[#FF8C32] uppercase tracking-widest flex items-center gap-1.5">
                  <StickyNote className="w-3.5 h-3.5 text-[#FF8C32]" />
                  Today Focus Notepad
                </span>
                
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => setIsFocusPreview(false)}
                    className={`px-2 py-0.5 rounded font-mono text-[9px] font-bold ${!isFocusPreview ? "bg-[#FF8C32] text-[#101112]" : "text-[#A0A0A0] hover:text-[#F1F1F1]"}`}
                  >
                    Write
                  </button>
                  <button
                    onClick={() => setIsFocusPreview(true)}
                    className={`px-2 py-0.5 rounded font-mono text-[9px] font-bold ${isFocusPreview ? "bg-[#FF8C32] text-[#101112]" : "text-[#A0A0A0] hover:text-[#F1F1F1]"}`}
                  >
                    Preview
                  </button>
                </div>
              </div>

              {/* Rich interactive write/preview engine */}
              <div className="relative mt-2 min-h-[180px]">
                {!isFocusPreview ? (
                  <div className="relative">
                    <textarea
                      ref={textareaRef}
                      value={todayFocusText}
                      onChange={handleNotepadChange}
                      placeholder="Add your daily tasks here... (Use / for commands, @ to link pages)"
                      className="w-full bg-transparent text-[#F1F1F1] placeholder-[#585A60] resize-none outline-none text-sm leading-relaxed font-sans min-h-[180px] scrollbar-thin"
                    />

                    {/* Popover Menu inside Card */}
                    <AnimatePresence>
                      {showSmartMenu && (
                        <motion.div 
                          initial={{ opacity: 0, y: 5 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0 }}
                          className="absolute bottom-full left-0 mb-2 w-64 bg-[#202124]/95 backdrop-blur-md border border-white/10 rounded-xl shadow-2xl overflow-hidden z-50 text-left"
                        >
                          <div className="p-2 border-b border-white/[0.07] text-[9px] font-mono text-[#A0A0A0] uppercase font-bold tracking-wider">
                            {smartMenuType === "slash" ? "Quick Actions & Commands" : "Insert Page Reference"}
                          </div>
                          
                          <div className="max-h-48 overflow-y-auto scrollbar-thin">
                            {smartMenuType === "slash" ? (
                              <>
                                <button 
                                  onClick={() => insertContent("- [ ] ")}
                                  className="w-full text-left px-3.5 py-2 text-xs text-[#F1F1F1] hover:bg-[rgba(255,140,50,0.12)] hover:text-[#FF8C32] transition-colors flex items-center gap-2"
                                >
                                  <CheckSquare className="w-3.5 h-3.5 text-[#FF8C32]" />
                                  <span>Task Checkbox</span>
                                </button>
                                <button 
                                  onClick={() => insertContent("💡 **Idea:** ")}
                                  className="w-full text-left px-3.5 py-2 text-xs text-[#F1F1F1] hover:bg-[rgba(255,140,50,0.12)] hover:text-[#FF8C32] transition-colors flex items-center gap-2"
                                >
                                  <Brain className="w-3.5 h-3.5 text-[#FF8C32]" />
                                  <span>Idea Accent template</span>
                                </button>
                                <button 
                                  onClick={() => insertContent("## ")}
                                  className="w-full text-left px-3.5 py-2 text-xs text-[#F1F1F1] hover:bg-[rgba(255,140,50,0.12)] hover:text-[#FF8C32] transition-colors flex items-center gap-2"
                                >
                                  <FileText className="w-3.5 h-3.5 text-[#A0A0A0]" />
                                  <span>Heading tag</span>
                                </button>
                              </>
                            ) : (
                              <>
                                {allPages
                                  .filter(p => !searchTerm || p.title.toLowerCase().includes(searchTerm.toLowerCase()))
                                  .map(p => (
                                    <button
                                      key={p.id}
                                      onClick={() => insertContent(`@${p.title}`)}
                                      className="w-full text-left px-3.5 py-2 text-xs text-[#F1F1F1] hover:bg-[rgba(255,140,50,0.12)] hover:text-[#FF8C32] transition-colors flex items-center gap-2 truncate"
                                    >
                                      <FileText className="w-3.5 h-3.5 text-[#A0A0A0]" />
                                      <span>{p.title}</span>
                                    </button>
                                  ))}
                                {allPages.filter(p => !searchTerm || p.title.toLowerCase().includes(searchTerm.toLowerCase())).length === 0 && (
                                  <div className="p-3 text-[10px] italic text-[#585A60] font-mono text-center">No matching pages</div>
                                )}
                              </>
                            )}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                ) : (
                  <div className="text-sm leading-relaxed text-[#F1F1F1]/90 prose prose-invert font-sans max-h-[180px] overflow-y-auto pr-1 scrollbar-thin select-text">
                    {todayFocusText.split("\n").map((line, idx) => {
                      // Render checkboxes interactively
                      if (line.trim().startsWith("- [ ]") || line.trim().startsWith("- [x]")) {
                        const checked = line.includes("- [x]");
                        const content = line.replace(/- \[[ x]\]/, "").trim();
                        
                        return (
                          <div key={idx} className="flex items-start gap-2.5 my-1.5">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => {
                                const newLine = checked 
                                  ? line.replace("- [x]", "- [ ]")
                                  : line.replace("- [ ]", "- [x]");
                                const updatedLines = todayFocusText.split("\n");
                                updatedLines[idx] = newLine;
                                const updatedText = updatedLines.join("\n");
                                setTodayFocusText(updatedText);
                                localStorage.setItem("stylo_today_focus", updatedText);
                              }}
                              className="w-3.5 h-3.5 rounded border-white/20 bg-[#151618] text-[#FF8C32] focus:ring-0 focus:ring-offset-0 mt-0.5 cursor-pointer accent-[#FF8C32]"
                            />
                            <span className={checked ? "line-through text-[#585A60] font-medium" : "text-[#F1F1F1]"}>
                              {renderMentions(content, allPages, setActiveDoc)}
                            </span>
                          </div>
                        );
                      }
                      
                      // Render other markdown simple details
                      return (
                        <p key={idx} className="my-1 text-[#F1F1F1]">
                          {renderMentions(line, allPages, setActiveDoc)}
                        </p>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between border-t border-white/[0.07] pt-3.5 mt-4 text-[10px] font-mono text-[#A0A0A0]">
              <span className="flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full" />
                Auto-saved
              </span>
              <span className="text-[#585A60]">Use / commands or @ mentions</span>
            </div>
          </motion.div>
        </div>

        {/* ROW 2 RIGHT: WORKSPACE SYNC MONITOR */}
        <div className="col-span-12 md:col-span-12 lg:col-span-4">
          <motion.div
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ type: "spring", stiffness: 100, damping: 15, delay: 0.3 }}
            className="glass-companion-card p-6 rounded-2xl bg-[#202124]/85 backdrop-blur-xl border border-white/[0.08] flex flex-col justify-between h-full min-h-[300px]"
          >
            <div>
              <div className="flex items-center gap-2 mb-4">
                <ShieldCheck className={`w-4 h-4 ${isAutoChecking ? 'text-[#FF8C32]' : 'text-emerald-400'}`} />
                <span className="text-[10px] font-mono font-bold text-[#A0A0A0] uppercase tracking-widest">
                  Workspace Sync Monitor
                </span>
              </div>

              <div className="space-y-4">
                {/* Health indicator */}
                <div className="flex items-center justify-between bg-white/[0.02] border border-white/[0.07] rounded-xl p-3 gap-3">
                  <span className="text-xs text-[#A0A0A0] truncate">Sync State</span>
                  <span className={`text-[10px] font-mono font-extrabold px-2 py-0.5 rounded shrink-0 whitespace-nowrap ${
                    isAutoChecking 
                      ? 'bg-[rgba(255,140,50,0.12)] text-[#FF8C32] border border-[#FF8C32]/25' 
                      : 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                  }`}>
                    {isAutoChecking ? 'Checking' : 'Active'}
                  </span>
                </div>

                {/* Scanned statistics */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs font-mono text-[#A0A0A0] gap-3">
                    <span className="truncate">Indexed Pages</span>
                    <span className="text-[#F1F1F1] font-bold shrink-0 whitespace-nowrap tabular-nums">{allPages.length}</span>
                  </div>
                  <div className="flex items-center justify-between text-xs font-mono text-[#A0A0A0] gap-3">
                    <span className="truncate">Coverage</span>
                    <span className="text-emerald-400 font-bold shrink-0 whitespace-nowrap">100%</span>
                  </div>
                  <div className="flex items-center justify-between text-xs font-mono text-[#A0A0A0] gap-3">
                    <span className="truncate">Sync Errors</span>
                    <span className="text-[#585A60] font-bold shrink-0 whitespace-nowrap tabular-nums">0</span>
                  </div>
                </div>

                {/* Progress bar info */}
                {isAutoChecking && (
                  <div className="space-y-1.5 pt-2">
                    <div className="flex justify-between text-[10px] font-mono text-[#A0A0A0]">
                      <span>Verifying workspace...</span>
                      <span className="tabular-nums">{autoCheckProgress}%</span>
                    </div>
                    <div className="w-full h-1 bg-white/10 rounded-full overflow-hidden">
                      <div 
                        className="h-full bg-[#FF8C32] transition-all duration-150 rounded-full"
                        style={{ width: `${autoCheckProgress}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="border-t border-white/[0.07] pt-3.5 mt-6 space-y-1 text-[#A0A0A0] font-mono text-[10px]">
              <div className="flex items-center justify-between gap-2">
                <span className="truncate">Next check</span>
                <span className="text-[#F1F1F1] font-bold shrink-0 whitespace-nowrap tabular-nums"><SyncCountdown isAutoChecking={isAutoChecking} checkEpoch={checkEpoch} /></span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="truncate">Storage</span>
                <span className="text-[#A0A0A0] font-semibold shrink-0 whitespace-nowrap">Local Workspace</span>
              </div>
            </div>
          </motion.div>
        </div>

        {/* ROW 3 LEFT: PINNED PAGES (NARROW) */}
        <div className="col-span-12 lg:col-span-4">
          <motion.div
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ type: "spring", stiffness: 100, damping: 15, delay: 0.35 }}
            className="glass-companion-card p-6 rounded-2xl bg-[#202124]/85 backdrop-blur-xl border border-white/[0.08] h-full min-h-[320px] flex flex-col justify-between"
          >
            <div>
              <div className="flex items-center justify-between mb-4 border-b border-white/[0.07] pb-2">
                <span className="text-[10px] font-mono font-bold text-[#A0A0A0] uppercase tracking-widest flex items-center gap-1.5">
                  <Bookmark className="w-3.5 h-3.5 text-[#FF8C32]" />
                  Pinned Pages
                </span>
                <span className="text-[10px] font-mono text-[#585A60] tabular-nums">Pinned ({pinnedPages.length})</span>
              </div>

              {pinnedPages.length === 0 ? (
                <div className="p-8 text-center text-xs italic text-[#585A60] font-mono">
                  No pinned pages yet. Select a page from the Master Hub and click the star icon to bookmark it.
                </div>
              ) : (
                <div className="space-y-2 max-h-[220px] overflow-y-auto pr-1 scrollbar-thin">
                  {pinnedPages.map((page) => (
                    <div 
                      key={page.id}
                      className="flex items-center justify-between p-2.5 rounded-xl bg-white/[0.02] hover:bg-[#292B2E] border border-white/[0.07] hover:border-white/[0.12] transition-all cursor-pointer"
                      onClick={() => setActiveDoc(page)}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <FileText className="w-3.5 h-3.5 text-[#FF8C32] flex-shrink-0" />
                        <span className="text-xs font-semibold text-[#F1F1F1] truncate">
                          {page.title}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 flex-shrink-0">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            togglePinPage(page.id);
                          }}
                          className="p-1 rounded text-[#FF8C32] hover:text-[#A0A0A0] transition-colors"
                          title="Unpin page"
                        >
                          ★
                        </button>
                        <ChevronRight className="w-3.5 h-3.5 text-[#585A60]" />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="text-[10px] font-mono text-[#585A60] text-center leading-tight mt-4">
              Click any pinned page to open in Reader mode.
            </div>
          </motion.div>
        </div>

        {/* ROW 3 RIGHT: THE MASTER HUB ACCORDIONS (WIDE) */}
        <div className="col-span-12 lg:col-span-8">
          <motion.div
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ type: "spring", stiffness: 100, damping: 15, delay: 0.4 }}
            className="glass-companion-card p-6 rounded-2xl bg-[#202124]/85 backdrop-blur-xl border border-white/[0.08] h-full min-h-[320px] flex flex-col justify-between"
          >
            <div>
              <div className="flex items-center justify-between mb-4 border-b border-white/[0.07] pb-2">
                <span className="text-[10px] font-mono font-bold text-[#A0A0A0] uppercase tracking-widest flex items-center gap-1.5">
                  <FolderHeart className="w-3.5 h-3.5 text-[#FF8C32]" />
                  Master Hub Directory
                </span>
                <span className="text-[10px] font-mono text-[#585A60] tabular-nums">All Pages ({allPages.length})</span>
              </div>

              {/* Grid of categories inside master hub */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 overflow-y-auto max-h-[320px] pr-1 scrollbar-thin">
                {categories.map((cat) => {
                  const catPages = categorizedPages[cat.name] || [];
                  const isExpanded = expandedCategories[cat.name];
                  
                  return (
                    <div 
                      key={cat.name} 
                      className="border border-white/[0.07] rounded-xl bg-white/[0.02] hover:bg-white/[0.03] p-3 transition-all flex flex-col justify-between"
                    >
                      <div>
                        {/* Category Toggle Header */}
                        <div 
                          className="flex items-center justify-between pb-1.5 border-b border-white/5 cursor-pointer mb-2.5"
                          onClick={() => toggleCategory(cat.name)}
                        >
                          <span className="text-xs font-bold text-neutral-300 font-sans">
                            {cat.name}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <span className="text-[9px] font-mono bg-white/5 px-1.5 py-0.2 rounded text-neutral-500">
                              {catPages.length}
                            </span>
                            {isExpanded ? (
                              <ChevronDown className="w-3 h-3 text-neutral-500" />
                            ) : (
                              <ChevronRight className="w-3 h-3 text-neutral-500" />
                            )}
                          </div>
                        </div>

                        {/* Collapsible content */}
                        <AnimatePresence initial={false}>
                          {isExpanded && (
                            <motion.div
                              initial={{ opacity: 0, height: 0 }}
                              animate={{ opacity: 1, height: "auto" }}
                              exit={{ opacity: 0, height: 0 }}
                              className="space-y-1.5 overflow-hidden"
                            >
                              {catPages.length === 0 ? (
                                <div className="text-[10px] italic text-neutral-600 p-2 font-mono">
                                  Empty section
                                </div>
                              ) : (
                                catPages.map((page) => {
                                  const isPinned = pinnedPageIds.includes(page.id);
                                  return (
                                    <div 
                                      key={page.id}
                                      onClick={() => setActiveDoc(page)}
                                      className="group/item flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-white/[0.01] hover:bg-white/5 border border-transparent hover:border-white/5 transition-all text-left cursor-pointer"
                                    >
                                      <span className="text-xs text-[#A0A0A0] group-hover/item:text-[#FF8C32] font-medium truncate flex-1 pr-2">
                                        {page.title}
                                      </span>
                                      
                                      <div className="flex items-center gap-1">
                                        <button
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            togglePinPage(page.id);
                                          }}
                                          className={`opacity-0 group-hover/item:opacity-100 p-1 text-xs hover:scale-115 transition-all ${
                                            isPinned ? "text-[#FF8C32] opacity-100" : "text-[#585A60] hover:text-[#FF8C32]"
                                          }`}
                                          title={isPinned ? "Unpin Page" : "Pin Page"}
                                        >
                                          ★
                                        </button>
                                        <ChevronRight className="w-3 h-3 text-[#585A60] group-hover/item:translate-x-0.5 transition-transform" />
                                      </div>
                                    </div>
                                  );
                                })
                              )}
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="text-[10px] font-mono text-[#585A60] text-center mt-4 pt-2 border-t border-white/[0.07]">
              Select any page to open it in Reader mode.
            </div>
          </motion.div>
        </div>

      </div>

    </div>
  );
}

// Inline custom renderer to parse and hyper-link @Mentions dynamically in Today Focus Preview!
function renderMentions(text: string, pages: SavedDocument[], setActiveDoc: (doc: SavedDocument) => void) {
  if (!text) return "";
  
  const words = text.split(/(\s+)/);
  return words.map((word, index) => {
    if (word.startsWith("@")) {
      const pageTitle = word.slice(1).replace(/[.,\/#!$%\^&\*;:{}=\-_`~()]/g,"");
      const matchedPage = pages.find(p => p.title.toLowerCase().replace(/[.,\/#!$%\^&\*;:{}=\-_`~()]/g,"") === pageTitle.toLowerCase());
      
      if (matchedPage) {
        return (
          <span
            key={index}
            onClick={() => setActiveDoc(matchedPage)}
            className="text-[#FF8C32] hover:text-[#ffa55c] underline font-semibold cursor-pointer px-1 py-0.5 rounded bg-[rgba(255,140,50,0.12)] hover:bg-[rgba(255,140,50,0.2)] transition-all select-none"
            title={`Navigate to: ${matchedPage.title}`}
          >
            {word}
          </span>
        );
      }
    }
    return word;
  });
}
