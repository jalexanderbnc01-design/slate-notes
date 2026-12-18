/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect } from "react";
import { 
  Settings, 
  Sliders, 
  Palette, 
  Type, 
  BookOpen, 
  Download, 
  Link2, 
  Cpu, 
  Sparkles, 
  Bookmark, 
  Share2, 
  Database, 
  Keyboard, 
  Shield, 
  Info, 
  X, 
  Search, 
  Check, 
  Trash2, 
  ExternalLink, 
  Copy, 
  Plus, 
  RefreshCw, 
  Globe, 
  FileText, 
  Layers, 
  Terminal, 
  Award,
  CheckSquare,
  Square,
  AlertTriangle,
  Play,
  Filter,
  ArrowUpDown,
  ChevronDown,
  ListTree,
  LayoutTemplate
} from "lucide-react";
import { ReadingTheme, SavedDocument } from "../types";
import { READING_THEMES } from "../themes";
import { PRESET_REGISTRY_LINKS, RegistryLink } from "../data/notionRegistry";
import CyberneticSheets from "./CyberneticSheets";
import { appDialog } from "../lib/appDialog";
import { clearNotesStorage } from "../lib/notesStorage";
import { aiGate, AIUsageMode, AIHistoryEntry } from "../lib/aiGate";
import { botSystem, useBotSystem } from "../lib/botSystem";
import { useStudioPrefs, DENSITY_ROW_HEIGHTS, UIDensity } from "../lib/studioPrefs";

/* R7.3: single connection-state vocabulary. In Slate the state comes from the
 * Slate OS authority (/api/notion/health, relayed by notion-sync-guard.js);
 * the Navigator reads the same endpoint, so both surfaces agree. Legacy
 * standalone states (invalid/missing credentials) are kept for that build. */
const NOTION_STATE_PILL: Record<string, { label: string; cls: string }> = {
  connected: { label: "Connected", cls: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30" },
  cached: { label: "Cached", cls: "bg-sky-500/15 text-sky-300 border-sky-500/30" },
  testing: { label: "Checking…", cls: "bg-sky-500/15 text-sky-300 border-sky-500/30" },
  disconnected: { label: "Disconnected", cls: "bg-white/[0.06] text-[#A0A0A0] border-white/10" },
  unauthorized: { label: "Unauthorized", cls: "bg-red-500/15 text-red-300 border-red-500/30" },
  service_unavailable: { label: "Service unavailable", cls: "bg-amber-500/15 text-amber-300 border-amber-500/30" },
  network_error: { label: "Service unavailable", cls: "bg-amber-500/15 text-amber-300 border-amber-500/30" },
  invalid_credentials: { label: "Unauthorized", cls: "bg-red-500/15 text-red-300 border-red-500/30" },
  missing_credentials: { label: "Disconnected", cls: "bg-white/[0.06] text-[#A0A0A0] border-white/10" },
};

interface SettingsModalProps {
  isOpen: boolean;
  initialCategory?: SettingsCategory;
  onClose: () => void;
  theme: ReadingTheme;
  setTheme: (theme: ReadingTheme) => void;
  savedDocuments: SavedDocument[];
  onImport: (title: string, markdown: string, url?: string) => void;
  onDeleteSaved: (id: string) => void;
  linkStatuses: Record<string, { status: 'idle' | 'checking' | 'public' | 'private' | 'error'; details?: string }>;
  setLinkStatuses: React.Dispatch<React.SetStateAction<Record<string, { status: 'idle' | 'checking' | 'public' | 'private' | 'error'; details?: string }>>>;
  onOpenBotCenter?: (tab?: string) => void;
}

export type SettingsCategory =
  | "general"
  | "appearance"
  | "editor"
  | "reading"
  | "pageview"
  | "navigator"
  | "import-sources"
  | "connections"
  | "slate-os"
  | "ai-companion"
  | "ai-usage-control"
  | "bot-system"
  | "story-vault"
  | "knowledge-graph"
  | "data-storage"
  | "keyboard-shortcuts"
  | "advanced"
  | "about";

export default function SettingsModal({
  isOpen,
  initialCategory,
  onClose,
  theme,
  setTheme,
  savedDocuments,
  onImport,
  onDeleteSaved,
  linkStatuses,
  setLinkStatuses,
  onOpenBotCenter
}: SettingsModalProps) {
  const botSystemState = useBotSystem();
  const { density, setDensity, glassBlur, setGlassBlur } = useStudioPrefs();
  const [activeCategory, setActiveCategory] = useState<SettingsCategory>(initialCategory || "connections");
  const [searchQuery, setSearchQuery] = useState("");
  /* R6.2: collapsed-group state, persisted so the nav remembers itself. */
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>(() => {
    try {
      const raw = JSON.parse(localStorage.getItem("stylo_settings_groups_v1") || "");
      return raw && typeof raw === "object" && !Array.isArray(raw) ? raw : { "general-group": true, "appearance-group": true, "pageview-group": true, "navigator-group": true };
    } catch {
      return { "general-group": true, "appearance-group": true, "pageview-group": true, "navigator-group": true };
    }
  });
  useEffect(() => {
    try { localStorage.setItem("stylo_settings_groups_v1", JSON.stringify(expandedGroups)); } catch { /* storage unavailable */ }
  }, [expandedGroups]);

  useEffect(() => {
    if (initialCategory) {
      setActiveCategory(initialCategory);
    }
  }, [initialCategory, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const bridgeP5 = (document as any).__slatePhase5;
    if (activeCategory === "pageview" || activeCategory === "navigator") {
      const timer = setTimeout(() => {
        bridgeP5?.openCategory?.(activeCategory);
      }, 40);
      return () => clearTimeout(timer);
    } else {
      bridgeP5?.restoreReact?.();
    }
  }, [isOpen, activeCategory]);

  // Persistent preferences state
  const [fontSize, setFontSize] = useState<number>(() => Number(localStorage.getItem("stylo_font_size") || 18));
  const [lineHeight, setLineHeight] = useState<number>(() => Number(localStorage.getItem("stylo_line_height") || 1.7));
  const [marginWidth, setMarginWidth] = useState<string>(() => localStorage.getItem("stylo_margin_width") || "max-w-3xl");
  const [bionicIntensity, setBionicIntensity] = useState<number>(() => Number(localStorage.getItem("stylo_bionic_intensity") || 0.4));
  const [rsvpDefaultWpm, setRsvpDefaultWpm] = useState<number>(() => Number(localStorage.getItem("stylo_rsvp_wpm") || 350));
  const [autosaveEnabled, setAutosaveEnabled] = useState<boolean>(true);

  // Notion API Key state & Diagnostics
  const [notionToken, setNotionToken] = useState<string>(() => localStorage.getItem("notion_integration_token") || "");
  const [tokenSavedMsg, setTokenSavedMsg] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<string>("idle");
  const [connectionDetails, setConnectionDetails] = useState<string>("");
  const [workspaceInfo, setWorkspaceInfo] = useState<any>(null);
  const [accessiblePages, setAccessiblePages] = useState<any[]>([]);
  const [accessibleDatabases, setAccessibleDatabases] = useState<any[]>([]);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(() => localStorage.getItem("notion_last_synced_at"));
  const [isTestingConnection, setIsTestingConnection] = useState(false);

  // --- Embedded Import & Sources State (migrated from ImportModal) ---
  const [importTab, setImportTab] = useState<'registry' | 'url' | 'paste' | 'history' | 'integration'>('registry');
  const [registrySearch, setRegistrySearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [sortField, setSortField] = useState<"title" | "category" | "type">("title");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("asc");
  const [loadingSpecificId, setLoadingSpecificId] = useState<string | null>(null);

  // URL States
  const [notionUrl, setNotionUrl] = useState("");
  const [isLoadingUrl, setIsLoadingUrl] = useState(false);

  // Paste States
  const [pastedTitle, setPastedTitle] = useState("");
  const [pastedText, setPastedText] = useState("");

  // Registry filter/sort
  const categoriesList = ["All", ...Array.from(new Set(PRESET_REGISTRY_LINKS.map(l => l.category)))];
  const filteredLinks = PRESET_REGISTRY_LINKS.filter(link => {
    const matchesSearch = link.title.toLowerCase().includes(registrySearch.toLowerCase()) || 
                          link.url.toLowerCase().includes(registrySearch.toLowerCase());
    const matchesCategory = selectedCategory === "All" || link.category === selectedCategory;
    return matchesSearch && matchesCategory;
  });

  const sortedLinks = [...filteredLinks].sort((a, b) => {
    const statusA = linkStatuses[a.id]?.status === 'public' ? 1 : 0;
    const statusB = linkStatuses[b.id]?.status === 'public' ? 1 : 0;
    if (statusA !== statusB) return statusB - statusA;

    let comparison = 0;
    if (sortField === "title") comparison = a.title.localeCompare(b.title);
    else if (sortField === "category") comparison = a.category.localeCompare(b.category);
    else if (sortField === "type") comparison = a.type.localeCompare(b.type);
    return sortOrder === "asc" ? comparison : -comparison;
  });

  const [botInfo, setBotInfo] = useState<any>(null);
  /* R6.4: embedded connection status for the non-Notion sources. Obsidian and
   * Google Drive are configured server-side in Slate OS (credentials never
   * enter the reader); this card surfaces live status and a re-check action. */
  const [providerStatus, setProviderStatus] = useState<Record<string, string>>({});
  const [providerChecking, setProviderChecking] = useState(false);
  const refreshProviderStatus = async () => {
    setProviderChecking(true);
    const out: Record<string, string> = {};
    try {
      const r = await fetch("/api/obsidian/status");
      const j = await r.json().catch(() => null);
      out.obsidian = j && (j.connected === true || j.status === "ok" || j.available === true) ? "connected" : r.ok ? "ready" : "unavailable";
    } catch { out.obsidian = "unavailable"; }
    try {
      const r = await fetch("/api/workspace/providers");
      const j = await r.json().catch(() => null);
      const provs: any[] = Array.isArray(j?.providers) ? j.providers : Array.isArray(j) ? j : [];
      const drive = provs.find((p) => /drive|google/i.test(String(p?.id || p?.name || "")));
      out.drive = drive ? (drive.connected === true || drive.status === "connected" ? "connected" : "disconnected") : "not-configured";
    } catch { out.drive = "unavailable"; }
    setProviderStatus(out);
    setProviderChecking(false);
  };
  useEffect(() => {
    if (isOpen && activeCategory === "connections") refreshProviderStatus();
  }, [isOpen, activeCategory]);
  /* R6.1: this control previously rendered defaultChecked with no state and
   * no persistence — a dead toggle. Now backed by stylo_ai_context_menu. */
  const [aiContextMenuEnabled, setAiContextMenuEnabled] = useState<boolean>(() => localStorage.getItem("stylo_ai_context_menu") !== "false");
  const [aiUsageMode, setAiUsageModeState] = useState<AIUsageMode>(() => aiGate.getMode());
  const [aiHistory, setAiHistory] = useState<AIHistoryEntry[]>(() => aiGate.getHistory());

  const handleSetAiMode = (mode: AIUsageMode) => {
    aiGate.setMode(mode);
    setAiUsageModeState(mode);
  };
  const [hasServerKey, setHasServerKey] = useState<boolean>(false);

  const handleTestConnection = async () => {
    setIsTestingConnection(true);
    setConnectionStatus("testing");
    try {
      const res = await fetch("/api/notion-verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notionToken })
      });
      const data = await res.json();
      setConnectionStatus(data.status);
      setConnectionDetails(data.details);
      setWorkspaceInfo(data.workspace);
      setBotInfo(data.bot);
      setHasServerKey(!!data.hasServerKey);
      setAccessiblePages(data.pages || []);
      setAccessibleDatabases(data.databases || []);
      if (data.status === "connected") {
        const timeNow = new Date().toISOString();
        setLastSyncedAt(timeNow);
        localStorage.setItem("notion_last_synced_at", timeNow);
      }
    } catch (err: any) {
      setConnectionStatus("network_error");
      setConnectionDetails(err.message || "Failed to connect to backend server.");
    } finally {
      setIsTestingConnection(false);
    }
  };

  const handleDisconnect = () => {
    setNotionToken("");
    localStorage.removeItem("notion_integration_token");
    localStorage.removeItem("stylo_api_connections_cache");
    setAccessiblePages([]);
    setAccessibleDatabases([]);
    setWorkspaceInfo(null);
    setBotInfo(null);
    setHasServerKey(false);
    setConnectionStatus("disconnected");
    setConnectionDetails("Custom token cleared. Server-level Notion credentials (if configured) may still be tested.");
    window.dispatchEvent(new Event("notion-token-updated"));
  };

  // Auto-check connection when opening settings or navigating to connections
  useEffect(() => {
    if (isOpen && activeCategory === "connections" && connectionStatus === "idle") {
      handleTestConnection();
    }
  }, [isOpen, activeCategory, connectionStatus]);

  const handleLoadRegistryLink = async (link: RegistryLink) => {
    setLoadingSpecificId(link.id);
    try {
      const response = await fetch("/api/slate-notes/fetch-notion", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: link.url, notionToken })
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || `Failed with HTTP ${response.status}`);
      }
      let title = link.title;
      const firstHeading = data.markdown?.split("\n").find((l: string) => l.startsWith("# "));
      if (firstHeading) title = firstHeading.replace("# ", "").trim();
      onImport(title, data.markdown, link.url);
      onClose();
    } catch (err: any) {
      setConnectionDetails(`Error loading page: ${err.message}`);
    } finally {
      setLoadingSpecificId(null);
    }
  };

  const handleLoadApiPage = async (page: any) => {
    setLoadingSpecificId(page.id);
    try {
      const response = await fetch("/api/slate-notes/fetch-notion", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: page.url, notionToken })
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || `Failed with HTTP ${response.status}`);
      }
      onImport(page.title || "Untitled Notion Page", data.markdown, page.url);
      onClose();
    } catch (err: any) {
      setConnectionDetails(`Error loading API page: ${err.message}`);
    } finally {
      setLoadingSpecificId(null);
    }
  };

  // Sync preferences to localStorage
  useEffect(() => {
    localStorage.setItem("stylo_font_size", fontSize.toString());
  }, [fontSize]);

  useEffect(() => {
    localStorage.setItem("stylo_line_height", lineHeight.toString());
  }, [lineHeight]);

  useEffect(() => {
    localStorage.setItem("stylo_margin_width", marginWidth);
  }, [marginWidth]);

  useEffect(() => {
    localStorage.setItem("stylo_bionic_intensity", bionicIntensity.toString());
  }, [bionicIntensity]);

  useEffect(() => {
    localStorage.setItem("stylo_rsvp_wpm", rsvpDefaultWpm.toString());
  }, [rsvpDefaultWpm]);

  // Keyboard shortcut: Escape to close
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSaveNotionToken = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = notionToken.trim();
    if (trimmed) {
      localStorage.setItem("notion_integration_token", trimmed);
    } else {
      localStorage.removeItem("notion_integration_token");
    }
    setTokenSavedMsg(true);
    setTimeout(() => setTokenSavedMsg(false), 3000);
    window.dispatchEvent(new Event("notion-token-updated"));
    // Auto test connection after saving
    handleTestConnection();
  };

  /* R6.2: nine collapsible groups. Sub ids map 1:1 onto the existing
   * content branches (activeCategory), so no branch logic changed.
   * "pageview" and "navigator" are rendered by the Slate bridge
   * (setupPhase5Settings) into the matching [data-settings-subs] slot. */
  const settingsGroups: { id: string; label: string; icon: typeof Sliders; subs: { id: string; label: string; bridge?: boolean; keywords?: string }[] }[] = [
    { id: "general-group", label: "General", icon: Sliders, subs: [{ id: "general", label: "Preferences", keywords: "autosave session startup workspace" }] },
    { id: "appearance-group", label: "Appearance", icon: Palette, subs: [{ id: "appearance", label: "Themes, Density & Glass", keywords: "density compact standard comfortable 26px 30px 36px frosted glass blur palette" }] },
    { id: "editor-reading", label: "Editor & Reading", icon: Type, subs: [{ id: "editor", label: "Editor", keywords: "font size line height typography" }, { id: "reading", label: "Reading Modes", keywords: "rsvp speed bionic reading fixation wpm" }] },
    { id: "pageview-group", label: "Page View", icon: LayoutTemplate, subs: [{ id: "pageview", label: "Page View", bridge: true, keywords: "paper letter a4 legal tabloid orientation portrait landscape margin ruler grid guide minimap width" }] },
    { id: "navigator-group", label: "Navigator", icon: ListTree, subs: [{ id: "navigator", label: "Navigator", bridge: true, keywords: "tree notion branch custom group export import reset width panel" }] },
    { id: "connections-group", label: "Connections & Import", icon: Download, subs: [{ id: "import-sources", label: "Import & Sources", keywords: "url paste registry spreadsheet" }, { id: "connections", label: "Notion & Connections", keywords: "token api notion obsidian google drive sync test" }] },
    { id: "ai-context", label: "AI & Context", icon: Sparkles, subs: [{ id: "ai-companion", label: "AI Companion", keywords: "context menu explain gemini ollama" }, { id: "ai-usage-control", label: "AI Usage Control", keywords: "manual ask before automatic approval history session" }, { id: "bot-system", label: "Bot System", keywords: "bot pause template workflow agent" }, { id: "knowledge-graph", label: "Knowledge Graph", keywords: "links citations clusters" }] },
    { id: "workspaces", label: "Workspaces", icon: Bookmark, subs: [{ id: "story-vault", label: "Story Vault", keywords: "story chapters scenes bible characters locations" }, { id: "slate-os", label: "Slate OS Management", keywords: "cybernetic sheets workspace host" }] },
    { id: "advanced-group", label: "Advanced", icon: Shield, subs: [{ id: "data-storage", label: "Data & Storage", keywords: "export backup json local storage" }, { id: "keyboard-shortcuts", label: "Keyboard Shortcuts", keywords: "cmd ctrl escape f11 hotkey" }, { id: "advanced", label: "Advanced", keywords: "reset clear cache diagnostics" }, { id: "about", label: "About", keywords: "version license" }] },
  ];

  const q = searchQuery.trim().toLowerCase();
  const filteredGroups = settingsGroups
    .map((g) => ({
      ...g,
      subs: g.subs.filter((s) =>
        !q ||
        s.label.toLowerCase().includes(q) ||
        g.label.toLowerCase().includes(q) ||
        (s.keywords || "").includes(q)
      ),
    }))
    .filter((g) => g.subs.length > 0);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 md:p-6 select-none" id="unified-settings-overlay">
      {/* Blurred application backdrop */}
      <div 
        className="absolute inset-0 bg-black/85 backdrop-blur-md transition-opacity" 
        onClick={onClose} 
      />

      {/* Settings Window ~90% width, ~90% height */}
      <div 
        className="relative w-[92vw] h-[92vh] max-w-[1700px] max-h-[1100px] rounded-2xl border border-white/[0.09] bg-[#202124] text-[#F1F1F1] shadow-[0_30px_70px_rgba(0,0,0,0.85)] flex flex-col overflow-hidden z-10"
        id="unified-settings-window"
        data-slate-settings-hub="true"
      >
        {/* Top Header Bar */}
        <div className="px-6 py-4 bg-[#18191B] border-b border-white/[0.07] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-[#FF9038]/15 text-[#FF9038] border border-[#FF9038]/30">
              <Settings className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#F1F1F1] tracking-tight font-sans">Settings & Workspace Control Hub</h2>
              <p className="text-[11px] font-mono text-[#A0A0A0]">Centralized configuration and functional management center</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Search settings input */}
            <div className="relative hidden sm:block w-64">
              <Search className="absolute left-3 top-2.5 w-3.5 h-3.5 text-[#585A60]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search settings..."
                className="w-full text-xs pl-9 pr-3 py-2 rounded-lg bg-[#151618] border border-white/[0.09] text-[#F1F1F1] placeholder-[#585A60] focus:outline-none focus:ring-1 focus:ring-[#FF9038]"
              />
            </div>

            <button
              onClick={onClose}
              className="p-2 rounded-full hover:bg-[#292B2E] text-[#A0A0A0] hover:text-[#F1F1F1] transition-colors cursor-pointer"
              title="Close Settings (Esc)"
              id="btn-close-settings"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Main Split Layout: Left Sidebar + Right Content Area */}
        <div className="flex-1 flex overflow-hidden">
          {/* Left-side Category Navigation (Fixed) — R6.2 collapsible groups */}
          <div className="w-60 bg-[#18191B] border-r border-white/[0.07] flex flex-col overflow-y-auto px-2.5 py-3 space-y-1 shrink-0 scrollbar-thin" data-settings-nav="">
            {filteredGroups.map((group) => {
              const GIcon = group.icon;
              const searching = searchQuery.trim().length > 0;
              const expanded = searching ? true : !!expandedGroups[group.id];
              const groupActive = group.subs.some((s) => s.id === activeCategory);
              const toggle = () => setExpandedGroups((prev) => ({ ...prev, [group.id]: !prev[group.id] }));
              return (
                <div key={group.id} data-settings-group={group.id} className="space-y-0.5">
                  <button
                    type="button"
                    aria-expanded={expanded}
                    onClick={() => {
                      if (group.subs.length === 1 && !searching) { setExpandedGroups((prev) => ({ ...prev, [group.id]: true })); setActiveCategory(group.subs[0].id as SettingsCategory); return; }
                      toggle();
                    }}
                    className={`w-full h-9 flex items-center gap-2.5 px-3 rounded-lg text-[13px] font-sans font-medium transition-colors text-left cursor-pointer ${
                      groupActive
                        ? "text-[#FF9038]"
                        : "text-[#A0A0A0] hover:text-[#F1F1F1] hover:bg-[#292B2E]"
                    }`}
                  >
                    <GIcon className="w-4 h-4 flex-shrink-0" />
                    <span className="truncate flex-1">{group.label}</span>
                    <ChevronDown className={`w-3.5 h-3.5 flex-shrink-0 transition-transform ${expanded ? "" : "-rotate-90"}`} />
                  </button>
                  {expanded && (
                    <div className="pl-2.5 ml-[19px] my-0.5 space-y-0.5 border-l border-white/[0.07]" data-settings-subs={group.id}>
                      {group.subs.map((sub) => {
                        const isActive = activeCategory === sub.id;
                        return (
                          <button
                            key={sub.id}
                            type="button"
                            /* R6.2: Page View / Navigator content is rendered by
                             * the Slate bridge. Rendering these entries here
                             * (with data-p5-cat) keeps them stable across React
                             * re-renders; the bridge's delegated nav listener
                             * picks up the click and shows its panel. */
                            data-p5-cat={sub.bridge ? sub.id : undefined}
                            onClick={() => setActiveCategory(sub.id as SettingsCategory)}
                            className={`w-full h-8 flex items-center gap-2 px-3 rounded-lg text-[12.5px] font-sans transition-colors text-left cursor-pointer ${
                              isActive
                                ? "bg-[#FF9038]/15 text-[#FFB47A] font-semibold"
                                : "text-[#A0A0A0] hover:text-[#F1F1F1] hover:bg-[#292B2E]"
                            }`}
                            id={`settings-cat-${sub.id}`}
                          >
                            <span className="truncate">{sub.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Right Scrollable Content Area (Uses entire right area with independent scrolling) */}
          <div className="flex-1 overflow-y-auto p-6 bg-[#1A1B1E] scrollbar-thin" id="settings-content-area">
            
            {/* 1. GENERAL */}
            {activeCategory === "general" && (
              <div className="space-y-6 max-w-4xl animate-fade-in">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h3 className="text-xl font-bold text-[#F1F1F1] font-sans">General Preferences</h3>
                    <p className="text-xs text-[#A0A0A0] mt-0.5">Configure default launch state, window behavior, and workspace session saving.</p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await appDialog.confirm({
                        title: "Reset General preferences?",
                        message: "Restore Autosave Workspace Session to enabled.",
                        confirmLabel: "Reset",
                      });
                      if (ok) setAutosaveEnabled(true);
                    }}
                    className="h-7 px-3 rounded-md bg-[#262628] hover:bg-[#303033] border border-white/[0.08] text-xs text-[#A1A1A6] hover:text-[#F2F2F3] cursor-pointer shrink-0"
                  >
                    Reset to Defaults
                  </button>
                </div>

                <div className="space-y-4 p-6 rounded-xl bg-[#202124] border border-white/[0.07]">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="text-sm font-semibold text-[#F1F1F1]">Autosave Workspace Session</h4>
                      <p className="text-xs text-[#A0A0A0]">Automatically save active document drafts and reading positions.</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={autosaveEnabled}
                      onChange={(e) => setAutosaveEnabled(e.target.checked)}
                      className="w-4 h-4 accent-[#FF9038] rounded cursor-pointer"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* 2. APPEARANCE */}
            {activeCategory === "appearance" && (
              <div className="space-y-6 max-w-4xl animate-fade-in">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h3 className="text-xl font-bold text-[#F1F1F1] font-sans">Appearance, Density & Materials</h3>
                    <p className="text-xs text-[#A0A0A0] mt-0.5">Customize interface row density, frosted glass surfaces, and reading color palettes.</p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await appDialog.confirm({
                        title: "Reset Appearance defaults?",
                        message: "Restore Standard (30px) density, frosted glass materials, and default Graphite theme.",
                        confirmLabel: "Reset",
                      });
                      if (ok) {
                        setDensity("standard");
                        setGlassBlur(true);
                        setTheme(READING_THEMES[0]);
                      }
                    }}
                    className="h-7 px-3 rounded-md bg-[#262628] hover:bg-[#303033] border border-white/[0.08] text-xs text-[#A1A1A6] hover:text-[#F2F2F3] cursor-pointer shrink-0"
                  >
                    Reset to Defaults
                  </button>
                </div>

                {/* Interface Density Selector (26px / 30px / 36px) */}
                <div className="space-y-3">
                  <h4 className="text-xs font-mono uppercase tracking-wider text-[#A0A0A0] font-semibold">Interface Density</h4>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3" data-settings-density="">
                    {(
                      [
                        { id: "compact", title: "Compact", purpose: "Large libraries & deep research" },
                        { id: "standard", title: "Standard (Default)", purpose: "Balanced default studio" },
                        { id: "comfortable", title: "Comfortable", purpose: "Spacious reading & focus" },
                      ] as Array<{ id: UIDensity; title: string; purpose: string }>
                    ).map((opt) => {
                      const selected = density === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          data-density-option={opt.id}
                          onClick={() => setDensity(opt.id)}
                          className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                            selected
                              ? "bg-[#FF9038]/12 border-[#FF9038]"
                              : "bg-[#202124] border-white/[0.07] hover:bg-[#292B2E]"
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-sm font-semibold text-[#F1F1F1]">{opt.title}</span>
                            <span className="text-[11px] font-mono text-[#FF9038]">{DENSITY_ROW_HEIGHTS[opt.id]}px</span>
                          </div>
                          <div className="text-[11px] text-[#A0A0A0] mt-1">{opt.purpose}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Frosted Glass Materials */}
                <div className="p-4 rounded-xl bg-[#202124] border border-white/[0.07] flex items-center justify-between">
                  <div>
                    <h4 className="text-sm font-semibold text-[#F1F1F1]">Frosted Glass Materials</h4>
                    <p className="text-xs text-[#A0A0A0]">Apply subtle backdrop blur to floating menus, command palette, and contextual popovers.</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={glassBlur}
                    onChange={(e) => setGlassBlur(e.target.checked)}
                    className="w-4 h-4 accent-[#FF9038] rounded cursor-pointer"
                  />
                </div>

                <div className="space-y-3">
                  <h4 className="text-xs font-mono uppercase tracking-wider text-[#A0A0A0] font-semibold">Reading Sanctuaries & Themes</h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {READING_THEMES.map((t) => {
                      const isSelected = theme.id === t.id;
                      return (
                        <button
                          key={t.id}
                          onClick={() => setTheme(t)}
                          className={`p-4 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between ${
                            isSelected
                              ? "bg-[#FF9038]/12 border-[#FF9038] shadow-md shadow-[#FF9038]/10"
                              : "bg-[#202124] border-white/[0.07] hover:bg-[#292B2E]"
                          }`}
                        >
                          <div>
                            <div className="text-sm font-bold text-[#F1F1F1]">{t.name}</div>
                            <div className="text-[11px] text-[#A0A0A0] font-mono mt-0.5">Graphite glass & ambient warmth</div>
                          </div>
                          {isSelected && <Check className="w-4 h-4 text-[#FF9038]" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* 3. EDITOR */}
            {activeCategory === "editor" && (
              <div className="space-y-6 max-w-4xl animate-fade-in">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h3 className="text-xl font-bold text-[#F1F1F1] font-sans">Editor & Typography</h3>
                    <p className="text-xs text-[#A0A0A0] mt-0.5">Tune font sizes, line spacing, document width, and editorial margins.</p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await appDialog.confirm({
                        title: "Reset Editor typography?",
                        message: "Restore default 18px font size and 1.7 line height.",
                        confirmLabel: "Reset",
                      });
                      if (ok) {
                        setFontSize(18);
                        setLineHeight(1.7);
                      }
                    }}
                    className="h-7 px-3 rounded-md bg-[#262628] hover:bg-[#303033] border border-white/[0.08] text-xs text-[#A1A1A6] hover:text-[#F2F2F3] cursor-pointer shrink-0"
                  >
                    Reset to Defaults
                  </button>
                </div>

                <div className="p-6 rounded-xl bg-[#202124] border border-white/[0.07] space-y-5">
                  <div className="space-y-2">
                    <div className="flex justify-between text-xs font-mono">
                      <span className="text-[#A0A0A0]">Font Size</span>
                      <span className="text-[#FF9038] font-bold">{fontSize}px</span>
                    </div>
                    <input
                      type="range"
                      min="14"
                      max="28"
                      value={fontSize}
                      onChange={(e) => setFontSize(Number(e.target.value))}
                      className="w-full accent-[#FF9038] h-1 bg-white/[0.09] rounded cursor-pointer"
                    />
                  </div>

                  <div className="space-y-2">
                    <div className="flex justify-between text-xs font-mono">
                      <span className="text-[#A0A0A0]">Line Height</span>
                      <span className="text-[#FF9038] font-bold">{lineHeight}</span>
                    </div>
                    <input
                      type="range"
                      min="1.2"
                      max="2.4"
                      step="0.1"
                      value={lineHeight}
                      onChange={(e) => setLineHeight(Number(e.target.value))}
                      className="w-full accent-[#FF9038] h-1 bg-white/[0.09] rounded cursor-pointer"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* 4. READING */}
            {activeCategory === "reading" && (
              <div className="space-y-6 max-w-4xl animate-fade-in">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h3 className="text-xl font-bold text-[#F1F1F1] font-sans">Reading Sanctuaries (RSVP & Bionic)</h3>
                    <p className="text-xs text-[#A0A0A0] mt-0.5">Customize rapid serial visual presentation and bionic reading fixation thresholds.</p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await appDialog.confirm({
                        title: "Reset Reading defaults?",
                        message: "Restore RSVP WPM to 350.",
                        confirmLabel: "Reset",
                      });
                      if (ok) setRsvpDefaultWpm(350);
                    }}
                    className="h-7 px-3 rounded-md bg-[#262628] hover:bg-[#303033] border border-white/[0.08] text-xs text-[#A1A1A6] hover:text-[#F2F2F3] cursor-pointer shrink-0"
                  >
                    Reset to Defaults
                  </button>
                </div>

                <div className="p-6 rounded-xl bg-[#202124] border border-white/[0.07] space-y-5">
                  <div className="space-y-2">
                    <div className="flex justify-between text-xs font-mono">
                      <span className="text-[#A0A0A0]">RSVP Default WPM</span>
                      <span className="text-[#FF9038] font-bold">{rsvpDefaultWpm} WPM</span>
                    </div>
                    <input
                      type="range"
                      min="150"
                      max="900"
                      step="25"
                      value={rsvpDefaultWpm}
                      onChange={(e) => setRsvpDefaultWpm(Number(e.target.value))}
                      className="w-full accent-[#FF9038] h-1 bg-white/[0.09] rounded cursor-pointer"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* 5. IMPORT & SOURCES */}
            {activeCategory === "import-sources" && (
              <div className="space-y-6 animate-fade-in">
                <div>
                  <h3 className="text-xl font-bold text-[#F1F1F1] font-sans">Import & Sources</h3>
                  <p className="text-xs text-[#A0A0A0] mt-0.5">Manage spreadsheet registries, custom web URLs, pasted text, and saved library documents.</p>
                </div>

                <div className="flex gap-2 border-b border-white/[0.07] pb-3">
                  {[
                    { id: "registry", label: "Link Spreadsheet" },
                    { id: "url", label: "Custom Web URL" },
                    { id: "paste", label: "Copy & Paste Text" },
                    { id: "history", label: "Library & Presets" }
                  ].map(tab => (
                    <button
                      key={tab.id}
                      onClick={() => setImportTab(tab.id as any)}
                      className={`px-4 py-2 rounded-lg text-xs font-mono transition-all cursor-pointer ${
                        importTab === tab.id
                          ? "bg-[#FF9038] text-[#101012] font-bold"
                          : "bg-[#202124] text-[#A0A0A0] hover:text-[#F1F1F1]"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {importTab === "registry" && (
                  <div className="space-y-4">
                    <div className="flex flex-col sm:flex-row gap-3 items-center justify-between">
                      <div className="relative flex-1 w-full">
                        <Search className="absolute left-3.5 top-3 w-4 h-4 text-[#585A60]" />
                        <input
                          type="text"
                          value={registrySearch}
                          onChange={(e) => setRegistrySearch(e.target.value)}
                          placeholder="Search documents by title or URL..."
                          className="w-full text-xs pl-10 pr-4 py-2.5 rounded-xl bg-[#202124] border border-white/[0.09] text-[#F1F1F1] placeholder-[#585A60] focus:outline-none focus:ring-1 focus:ring-[#FF9038]"
                        />
                      </div>
                      <select
                        value={selectedCategory}
                        onChange={(e) => setSelectedCategory(e.target.value)}
                        className="text-xs bg-[#202124] border border-white/[0.09] text-[#F1F1F1] px-3 py-2.5 rounded-xl focus:ring-1 focus:ring-[#FF9038]"
                      >
                        {categoriesList.map(cat => (
                          <option key={cat} value={cat}>{cat}</option>
                        ))}
                      </select>
                    </div>

                    <div className="rounded-xl border border-white/[0.07] bg-[#202124] overflow-hidden">
                      <div className="grid grid-cols-12 gap-2 px-4 py-3 bg-[#18191B] border-b border-white/[0.07] font-mono text-[10px] uppercase tracking-wider text-[#A0A0A0]">
                        <div className="col-span-6">Document Name</div>
                        <div className="col-span-3">Category</div>
                        <div className="col-span-2">Type</div>
                        <div className="col-span-1 text-right">Action</div>
                      </div>
                      <div className="divide-y divide-white/[0.05] max-h-[420px] overflow-y-auto scrollbar-thin">
                        {sortedLinks.map(link => (
                          <div key={link.id} className="grid grid-cols-12 gap-2 px-4 py-3 items-center text-xs hover:bg-[#292B2E]/50 transition-colors">
                            <div className="col-span-6 font-medium text-[#F1F1F1] truncate">
                              {link.title}
                              <div className="text-[10px] font-mono text-[#A0A0A0] truncate">{link.url}</div>
                            </div>
                            <div className="col-span-3">
                              <span className="px-2 py-0.5 rounded bg-white/[0.05] text-[#A0A0A0] text-[10px] font-mono">{link.category}</span>
                            </div>
                            <div className="col-span-2 text-[10px] font-mono text-[#FF9038]">{link.type}</div>
                            <div className="col-span-1 text-right">
                              <button
                                onClick={() => handleLoadRegistryLink(link)}
                                disabled={loadingSpecificId === link.id}
                                className="px-3 py-1.5 bg-[#FF9038] hover:bg-[#FF9038]/90 text-[#101012] font-bold rounded-lg text-xs transition-all cursor-pointer inline-flex items-center gap-1"
                              >
                                {loadingSpecificId === link.id ? <RefreshCw className="w-3 h-3 animate-spin" /> : <Play className="w-3 h-3 fill-current" />}
                                <span>Load</span>
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {importTab === "url" && (
                  <div className="space-y-4 max-w-xl">
                    <div className="space-y-1.5">
                      <label className="block text-xs font-mono text-[#A0A0A0]">Public Notion or Web Page URL</label>
                      <input
                        type="url"
                        value={notionUrl}
                        onChange={(e) => setNotionUrl(e.target.value)}
                        placeholder="https://www.notion.so/..."
                        className="w-full text-xs p-3 rounded-xl bg-[#202124] border border-white/[0.09] text-[#F1F1F1] font-mono"
                      />
                    </div>
                    <button
                      onClick={async () => {
                        if (!notionUrl.trim()) return;
                        setIsLoadingUrl(true);
                        try {
                          const res = await fetch("/api/slate-notes/fetch-notion", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ url: notionUrl.trim(), notionToken })
                          });
                          const data = await res.json();
                          onImport("Custom Page", data.markdown, notionUrl);
                          onClose();
                        } catch (err: any) {
                          void appDialog.alert({ title: "Couldn't import this page", message: err.message });
                        } finally {
                          setIsLoadingUrl(false);
                        }
                      }}
                      className="px-5 py-2.5 bg-[#FF9038] text-[#101012] font-bold font-mono text-xs rounded-xl cursor-pointer flex items-center gap-2"
                    >
                      {isLoadingUrl && <RefreshCw className="w-4 h-4 animate-spin" />}
                      <span>Fetch & Open Notion Page</span>
                    </button>
                  </div>
                )}

                {importTab === "paste" && (
                  <div className="space-y-4 max-w-xl">
                    <div className="space-y-1.5">
                      <label className="block text-xs font-mono text-[#A0A0A0]">Document Title</label>
                      <input
                        type="text"
                        value={pastedTitle}
                        onChange={(e) => setPastedTitle(e.target.value)}
                        placeholder="Research Notes..."
                        className="w-full text-xs p-3 rounded-xl bg-[#202124] border border-white/[0.09] text-[#F1F1F1]"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="block text-xs font-mono text-[#A0A0A0]">Markdown Content</label>
                      <textarea
                        rows={6}
                        value={pastedText}
                        onChange={(e) => setPastedText(e.target.value)}
                        placeholder="# Heading&#10;&#10;Write or paste your notes here..."
                        className="w-full text-xs p-3 rounded-xl bg-[#202124] border border-white/[0.09] text-[#F1F1F1] font-mono"
                      />
                    </div>
                    <button
                      onClick={() => {
                        if (pastedTitle.trim() && pastedText.trim()) {
                          onImport(pastedTitle.trim(), pastedText.trim());
                          onClose();
                        }
                      }}
                      className="px-5 py-2.5 bg-[#FF9038] text-[#101012] font-bold font-mono text-xs rounded-xl cursor-pointer"
                    >
                      Import Pasted Text
                    </button>
                  </div>
                )}

                {importTab === "history" && (
                  <div className="space-y-3">
                    <h4 className="text-xs font-mono text-[#A0A0A0] uppercase tracking-wider">Saved Library Documents ({savedDocuments.length})</h4>
                    <div className="space-y-2 max-h-[400px] overflow-y-auto scrollbar-thin">
                      {savedDocuments.map(doc => (
                        <div key={doc.id} className="p-3.5 rounded-xl bg-[#202124] border border-white/[0.07] flex items-center justify-between text-xs">
                          <div>
                            <div className="font-bold text-[#F1F1F1]">{doc.title}</div>
                            <div className="text-[10px] font-mono text-[#A0A0A0]">Saved: {new Date(doc.savedAt).toLocaleDateString()}</div>
                          </div>
                          <div className="flex gap-2">
                            <button
                              onClick={() => {
                                onImport(doc.title, doc.markdown, doc.url);
                                onClose();
                              }}
                              className="px-3 py-1.5 bg-[#292B2E] text-[#F1F1F1] font-bold rounded-lg hover:bg-[#FF9038] hover:text-[#101012] transition-all cursor-pointer"
                            >
                              Open
                            </button>
                            <button
                              onClick={() => onDeleteSaved(doc.id)}
                              className="p-1.5 bg-red-500/10 text-red-400 rounded-lg hover:bg-red-500/20"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* 6. CONNECTIONS (Full Notion Integration Management & Diagnostics) */}
            {activeCategory === "connections" && (
              <div className="space-y-6 max-w-4xl animate-fade-in">
                <div>
                  <h3 className="text-xl font-bold text-[#F1F1F1] font-sans">Notion Connection & API Diagnostics</h3>
                  <p className="text-xs text-[#A0A0A0] mt-0.5">Manage your official Notion integration secret key, test connection status, and explore accessible workspace pages.</p>
                </div>

                {/* Other Connections: live status, embedded (R6.4) */}
                <div className="p-6 rounded-xl bg-[#202124] border border-white/[0.07] space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-[#FF9038] font-bold">
                      <Link2 className="w-4 h-4" />
                      <span>Other Connections</span>
                    </div>
                    <button type="button" onClick={refreshProviderStatus} disabled={providerChecking} className="px-3 py-1.5 bg-[#292B2E] text-[#F1F1F1] font-bold rounded-lg text-xs hover:bg-[#35383C] transition-all disabled:opacity-50 cursor-pointer">
                      {providerChecking ? "Checking…" : "Recheck"}
                    </button>
                  </div>
                  {[
                    { id: "obsidian", label: "Obsidian", note: "Vault access is read through the Slate OS host." },
                    { id: "drive", label: "Google Drive", note: "Drive authorization is managed server-side in Slate OS." },
                    { id: "local", label: "Slate Local Documents", note: "Stored locally in this browser profile.", fixed: "connected" },
                  ].map((row) => {
                    const state = row.fixed || providerStatus[row.id] || "checking";
                    const pill = state === "connected"
                      ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/30"
                      : state === "ready"
                        ? "bg-[#FF9038]/15 text-[#FF9038] border-[#FF9038]/30"
                        : state === "checking"
                          ? "bg-white/5 text-[#A1A1A6] border-white/10"
                          : "bg-white/5 text-[#A1A1A6] border-white/10";
                    return (
                      <div key={row.id} className="flex items-center justify-between gap-3 py-1.5">
                        <div>
                          <div className="text-xs font-semibold text-[#F1F1F1]">{row.label}</div>
                          <div className="text-[10px] text-[#A0A0A0]">{row.note}</div>
                        </div>
                        <span className={`px-2.5 py-1 rounded-full border text-[10px] font-mono font-bold capitalize whitespace-nowrap ${pill}`}>{state}</span>
                      </div>
                    );
                  })}
                </div>

                {/* Token Configuration Card */}
                <div className="p-6 rounded-xl bg-[#202124] border border-white/[0.07] space-y-4">
                  <form onSubmit={handleSaveNotionToken} className="space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-[#FF9038] font-bold">
                        <Database className="w-4 h-4" />
                        <span>Notion Internal Integration Secret Token</span>
                      </div>
                      <div className="flex items-center gap-2" data-notion-connection-state={connectionStatus}>
                        {/* R7.3: one pill for every authoritative state (see NOTION_STATE_PILL). */}
                        {NOTION_STATE_PILL[connectionStatus] && (
                          <span className={`px-2.5 py-1 rounded-full border text-[10px] font-semibold flex items-center gap-1 ${NOTION_STATE_PILL[connectionStatus].cls}`}>
                            {connectionStatus === "testing" && <RefreshCw className="w-3 h-3 animate-spin" />}
                            {connectionStatus === "connected" && <Check className="w-3 h-3" />}
                            {NOTION_STATE_PILL[connectionStatus].label}
                          </span>
                        )}
                      </div>
                    </div>

                    <p className="text-xs text-[#A0A0A0] leading-relaxed">
                      Enter your official Notion integration token (`secret_...` or `ntn_...`) to connect your workspace, query private pages, and test permissions.
                    </p>

                    <div className="flex gap-2">
                      <input
                        type="password"
                        value={notionToken}
                        onChange={(e) => setNotionToken(e.target.value)}
                        placeholder="secret_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
                        className="flex-1 text-xs p-3 rounded-xl bg-[#151618] border border-white/[0.09] text-[#F1F1F1] font-mono focus:outline-none focus:ring-1 focus:ring-[#FF9038]"
                      />
                      <button
                        type="submit"
                        disabled={isTestingConnection}
                        className="px-5 py-3 bg-[#FF9038] hover:bg-[#FF9038]/90 text-[#101012] font-bold font-mono text-xs rounded-xl cursor-pointer transition-all flex items-center gap-2 disabled:opacity-50"
                      >
                        {isTestingConnection ? <RefreshCw className="w-4 h-4 animate-spin" /> : "Save & Test"}
                      </button>
                      <button
                        type="button"
                        onClick={handleTestConnection}
                        disabled={isTestingConnection}
                        className="px-4 py-3 bg-[#292B2E] hover:bg-[#35383C] text-[#F1F1F1] font-bold font-mono text-xs rounded-xl cursor-pointer transition-all disabled:opacity-50"
                      >
                        Test Connection
                      </button>
                      {notionToken && (
                        <button
                          type="button"
                          onClick={handleDisconnect}
                          className="px-3 py-3 bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-500/20 font-bold font-mono text-xs rounded-xl cursor-pointer transition-all"
                          title="Disconnect and clear token"
                        >
                          Disconnect
                        </button>
                      )}
                    </div>

                    {tokenSavedMsg && (
                      <div className="text-emerald-400 text-xs font-mono flex items-center gap-1.5">
                        <Check className="w-3.5 h-3.5" />
                        <span>Notion API token successfully secured in local storage!</span>
                      </div>
                    )}
                  </form>

                  {/* Diagnostic Details */}
                  {connectionDetails && (
                    <div className={`p-4 rounded-xl border text-xs font-mono space-y-1.5 ${
                      connectionStatus === "connected" ? "bg-emerald-500/10 border-emerald-500/25 text-emerald-300"
                        : connectionStatus === "cached" || connectionStatus === "testing" ? "bg-sky-500/10 border-sky-500/25 text-sky-200"
                        : "bg-amber-500/10 border-amber-500/25 text-amber-300"
                    }`}>
                      <div className="font-bold uppercase tracking-wider text-[10px] flex items-center justify-between">
                        <span>Diagnostics Summary</span>
                        <span className="text-[9px] uppercase px-2 py-0.5 rounded bg-black/40 border border-white/10">
                          {NOTION_STATE_PILL[connectionStatus]?.label || connectionStatus}
                        </span>
                      </div>
                      <div className="leading-relaxed">{connectionDetails}</div>
                      {workspaceInfo && (
                        <div className="text-[11px] text-[#F1F1F1] mt-1 pt-1.5 border-t border-white/10 flex flex-wrap gap-2 items-center">
                          <span>Workspace: <strong>{typeof workspaceInfo === "object" ? (workspaceInfo.name || workspaceInfo.id) : String(workspaceInfo)}</strong></span>
                          {typeof workspaceInfo === "object" && workspaceInfo.id && (
                            <span className="text-[10px] text-[#A0A0A0] font-mono">({workspaceInfo.id})</span>
                          )}
                        </div>
                      )}
                      {botInfo && (
                        <div className="text-[10px] text-[#A0A0A0] font-mono">
                          Integration Bot: <span className="text-[#F1F1F1]">{typeof botInfo === "object" ? (botInfo.name || botInfo.id) : String(botInfo)}</span>
                        </div>
                      )}
                      {hasServerKey && !notionToken && (
                        <div className="text-[10px] text-emerald-300/90 font-mono">
                          Credential Source: <span className="font-bold">Environment Key (NOTION_API_KEY)</span>
                        </div>
                      )}
                      {lastSyncedAt && <div className="text-[10px] text-[#A0A0A0]">Last successful sync: {new Date(lastSyncedAt).toLocaleString()}</div>}
                    </div>
                  )}
                </div>

                {/* Accessible Pages & Databases Viewer */}
                {accessibleDatabases.length > 0 && (
                  <div className="space-y-3">
                    <h4 className="text-xs font-mono uppercase tracking-wider text-[#A0A0A0] font-semibold">Accessible Notion Databases ({accessibleDatabases.length})</h4>
                    <div className="rounded-xl border border-white/[0.07] bg-[#202124] overflow-hidden max-h-[220px] overflow-y-auto scrollbar-thin">
                      <div className="divide-y divide-white/[0.05]">
                        {accessibleDatabases.map(db => (
                          <div key={db.id} className="p-3.5 flex items-center justify-between text-xs hover:bg-[#292B2E]/50 transition-colors">
                            <div>
                              <div className="font-bold text-[#F1F1F1] flex items-center gap-1.5">
                                <Database className="w-3.5 h-3.5 text-[#FF9038]" />
                                <span>{db.title}</span>
                              </div>
                              <div className="text-[10px] font-mono text-[#A0A0A0]">ID: {db.id} • Last edited: {new Date(db.lastEdited).toLocaleDateString()}</div>
                            </div>
                            <a
                              href={db.url}
                              target="_blank"
                              rel="noreferrer"
                              className="px-3 py-1.5 bg-[#292B2E] text-[#F1F1F1] font-bold rounded-lg text-xs hover:bg-[#35383C] transition-all inline-flex items-center gap-1"
                            >
                              <ExternalLink className="w-3 h-3" />
                              <span>Open in Notion</span>
                            </a>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {accessiblePages.length > 0 && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-mono uppercase tracking-wider text-[#A0A0A0] font-semibold">Accessible Notion Pages ({accessiblePages.length})</h4>
                      <button
                        type="button"
                        onClick={handleTestConnection}
                        disabled={isTestingConnection}
                        className="text-[10px] font-mono text-[#FF9038] hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        <RefreshCw className={`w-3 h-3 ${isTestingConnection ? "animate-spin" : ""}`} />
                        <span>Refresh List</span>
                      </button>
                    </div>
                    <div className="rounded-xl border border-white/[0.07] bg-[#202124] overflow-hidden max-h-[350px] overflow-y-auto scrollbar-thin">
                      <div className="divide-y divide-white/[0.05]">
                        {accessiblePages.map(page => (
                          <div key={page.id} className="p-3.5 flex items-center justify-between text-xs hover:bg-[#292B2E]/50 transition-colors">
                            <div>
                              <div className="font-bold text-[#F1F1F1]">{page.title}</div>
                              <div className="text-[10px] font-mono text-[#A0A0A0]">ID: {page.id} • Last edited: {new Date(page.lastEdited).toLocaleDateString()}</div>
                            </div>
                            <button
                              onClick={() => handleLoadApiPage(page)}
                              disabled={loadingSpecificId === page.id}
                              className="px-3 py-1.5 bg-[#FF9038] text-[#101012] font-bold rounded-lg text-xs hover:bg-[#FF9038]/90 transition-all cursor-pointer inline-flex items-center gap-1"
                            >
                              {loadingSpecificId === page.id ? <RefreshCw className="w-3 h-3 animate-spin" /> : <Play className="w-3 h-3 fill-current" />}
                              <span>Open Page</span>
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* 7. SLATE OS (Physically Embedded CyberneticSheets Interface) */}
            {activeCategory === "slate-os" && (
              <div className="h-full flex flex-col animate-fade-in -m-6 md:-m-8">
                <CyberneticSheets onBackToStylo={() => setActiveCategory("appearance")} embedded={true} />
              </div>
            )}

            {/* 8. AI COMPANION */}
            {activeCategory === "ai-companion" && (
              <div className="space-y-6 max-w-4xl animate-fade-in">
                <div>
                  <h3 className="text-xl font-bold text-[#F1F1F1] font-sans">AI Companion & Models</h3>
                  <p className="text-xs text-[#A0A0A0] mt-0.5">Configure Gemini intelligent model assistants, system summaries, and text extraction.</p>
                </div>
                <div className="p-6 rounded-xl bg-[#202124] border border-white/[0.07] space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="text-sm font-semibold text-[#F1F1F1]">AI Context Menu Explanations</h4>
                      <p className="text-xs text-[#A0A0A0]">Enable floating AI menu when selecting text inside reading canvas.</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={aiContextMenuEnabled}
                      onChange={(e) => {
                        setAiContextMenuEnabled(e.target.checked);
                        try { localStorage.setItem("stylo_ai_context_menu", e.target.checked ? "true" : "false"); } catch { /* storage unavailable */ }
                      }}
                      className="accent-[#FF9038] w-4 h-4 cursor-pointer"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* 8b. AI USAGE CONTROL */}
            {activeCategory === "ai-usage-control" && (
              <div className="space-y-6 max-w-4xl animate-fade-in">
                <div>
                  <h3 className="text-xl font-bold text-[#F1F1F1] font-sans">AI Usage Control</h3>
                  <p className="text-xs text-[#A0A0A0] mt-0.5">
                    Control when AI is allowed to run. Prevents automatic token usage on startup, document opens, and background operations.
                  </p>
                </div>

                {/* Mode selector */}
                <div className="p-5 rounded-xl bg-[#202124] border border-white/[0.07] space-y-3">
                  <h4 className="text-sm font-semibold text-[#F2F2F3]">AI Usage Mode</h4>
                  {(
                    [
                      { id: "manual_only",       label: "Manual Only",       desc: "Block all automatic AI usage. AI is never invoked in the background." },
                      { id: "ask_before_using",  label: "Ask Before Using",  desc: "Show an approval dialog before each AI operation. Use Allow Session to auto-approve for the rest of the session. (Default)" },
                      { id: "automatic",         label: "Automatic",         desc: "Use AI without asking — original behavior." },
                    ] as { id: AIUsageMode; label: string; desc: string }[]
                  ).map(({ id, label, desc }) => (
                    <label
                      key={id}
                      className={`flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${
                        aiUsageMode === id
                          ? "border-[#FF9038]/45 bg-[#FF9038]/10"
                          : "border-white/[0.06] hover:bg-white/[0.03]"
                      }`}
                    >
                      <input
                        type="radio"
                        name="ai-usage-mode"
                        value={id}
                        checked={aiUsageMode === id}
                        onChange={() => handleSetAiMode(id)}
                        className="mt-0.5 accent-[#FF9038] flex-shrink-0"
                      />
                      <div>
                        <p className="text-sm font-medium text-[#F2F2F3]">{label}</p>
                        <p className="text-xs text-[#A1A1A6] mt-0.5">{desc}</p>
                      </div>
                    </label>
                  ))}
                </div>

                {/* Session approvals */}
                <div className="p-5 rounded-xl bg-[#202124] border border-white/[0.07] flex items-center justify-between">
                  <div>
                    <h4 className="text-sm font-semibold text-[#F2F2F3]">Session Approvals</h4>
                    <p className="text-xs text-[#A1A1A6] mt-0.5">
                      Operations approved with "Allow Session" are remembered until the page is reloaded.
                    </p>
                  </div>
                  <button
                    onClick={() => { aiGate.clearSessionApprovals(); }}
                    className="px-3 py-1.5 text-xs font-medium bg-[#262628] hover:bg-[#303033] text-[#F2F2F3] border border-white/[0.08] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Clear Session
                  </button>
                </div>

                {/* AI Usage History */}
                <div className="p-5 rounded-xl bg-[#202124] border border-white/[0.07] space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="text-sm font-semibold text-[#F2F2F3]">AI Usage History</h4>
                      <p className="text-xs text-[#A1A1A6] mt-0.5">Last {aiHistory.length} AI request decisions.</p>
                    </div>
                    <button
                      onClick={() => { aiGate.clearHistory(); setAiHistory([]); }}
                      className="px-3 py-1.5 text-xs font-medium bg-[#262628] hover:bg-red-500/20 text-[#F2F2F3] hover:text-red-300 border border-white/[0.08] rounded-lg transition-colors cursor-pointer"
                    >
                      Clear History
                    </button>
                  </div>
                  {aiHistory.length === 0 ? (
                    <p className="text-xs text-[#8A8D94] text-center py-4">No AI usage recorded yet.</p>
                  ) : (
                    <div className="space-y-1 max-h-72 overflow-y-auto scrollbar-thin pr-1">
                      {aiHistory.map((entry) => (
                        <div
                          key={entry.id}
                          className="flex items-center gap-3 px-3 py-2 rounded-lg bg-[#18181A] border border-white/[0.05] text-xs"
                        >
                          <span className={`w-2 h-2 rounded-full flex-shrink-0 ${
                            entry.decision === "allow_session" || entry.decision === "allow_once" || entry.decision === "auto_allowed"
                              ? "bg-emerald-500"
                              : "bg-red-500"
                          }`} />
                          <span className="text-[#F2F2F3] flex-1 truncate">{entry.operation}</span>
                          <span className="text-[#A1A1A6] flex-shrink-0 capitalize">
                            {entry.decision.replace(/_/g, " ")}
                          </span>
                          <span className="text-[#8A8D94] flex-shrink-0 text-[10px] font-mono tabular-nums">
                            {new Date(entry.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* 8b. BOT SYSTEM */}
            {activeCategory === "bot-system" && (
              <div className="space-y-6 max-w-4xl animate-fade-in">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <h3 className="text-xl font-bold text-[#F1F1F1] font-sans">Slate Notes Bot System</h3>
                    <p className="text-xs text-[#A0A0A0] mt-0.5">
                      Configure bot permissions, global pause state, approval defaults, and resource limits.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenBotCenter?.("overview")}
                    className="h-8 px-3.5 rounded-lg bg-[#FF9038] hover:bg-[#ff9f52] text-[#101012] text-xs font-semibold cursor-pointer"
                  >
                    Open Bot Center
                  </button>
                </div>

                <div className="p-5 rounded-xl bg-[#202124] border border-white/[0.07] space-y-4 text-xs">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="text-sm font-semibold text-[#F1F1F1]">Pause All Bots</h4>
                      <p className="text-[#A0A0A0] mt-0.5">Emergency safety halt blocking all bot executions.</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={botSystemState.settings.globalPaused}
                      onChange={(e) => botSystem.pauseAllBots(e.target.checked)}
                      className="w-4 h-4 accent-[#FF9038] cursor-pointer"
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-3 pt-2 border-t border-white/[0.06]">
                    <div className="p-3 rounded-lg bg-[#161618] border border-white/[0.06]">
                      <div className="text-[#8A8D94]">Registered Bots</div>
                      <div className="text-base font-semibold text-[#F2F2F3] mt-0.5">{botSystemState.bots.length}</div>
                    </div>
                    <div className="p-3 rounded-lg bg-[#161618] border border-white/[0.06]">
                      <div className="text-[#8A8D94]">Enabled Bots</div>
                      <div className="text-base font-semibold text-emerald-300 mt-0.5">
                        {botSystemState.bots.filter((b) => b.enabled).length}
                      </div>
                    </div>
                    <div className="p-3 rounded-lg bg-[#161618] border border-white/[0.06]">
                      <div className="text-[#8A8D94]">Pending Approvals</div>
                      <div className="text-base font-semibold text-[#FF9038] mt-0.5">
                        {botSystemState.approvals.filter((a) => a.status === "pending").length}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* 9. STORY VAULT */}
            {activeCategory === "story-vault" && (
              <div className="space-y-6 max-w-4xl animate-fade-in">
                <div>
                  <h3 className="text-xl font-bold text-[#F1F1F1] font-sans">Story Vault & Chapters</h3>
                  <p className="text-xs text-[#A0A0A0] mt-0.5">Manage serialized story chapters, narrative branches, and character lexicons.</p>
                </div>
                <div className="p-6 rounded-xl bg-[#202124] border border-white/[0.07] text-xs text-[#A0A0A0]">
                  Story Vault storage is synchronized with active workspace sessions. All chapters are persisted in local storage.
                </div>
              </div>
            )}

            {/* 10. KNOWLEDGE GRAPH */}
            {activeCategory === "knowledge-graph" && (
              <div className="space-y-6 max-w-4xl animate-fade-in">
                <div>
                  <h3 className="text-xl font-bold text-[#F1F1F1] font-sans">Knowledge Graph & Links</h3>
                  <p className="text-xs text-[#A0A0A0] mt-0.5">Visualize document connections, citations, and semantic link clusters.</p>
                </div>
                <div className="p-6 rounded-xl bg-[#202124] border border-white/[0.07] text-xs text-[#A0A0A0]">
                  Semantic clustering is active across all loaded Notion workspaces and saved documents.
                </div>
              </div>
            )}

            {/* 11. DATA & STORAGE */}
            {activeCategory === "data-storage" && (
              <div className="space-y-6 max-w-4xl animate-fade-in">
                <div>
                  <h3 className="text-xl font-bold text-[#F1F1F1] font-sans">Data & Storage Management</h3>
                  <p className="text-xs text-[#A0A0A0] mt-0.5">Export workspace backups, clear cache, or manage local storage quota.</p>
                </div>
                <div className="p-6 rounded-xl bg-[#202124] border border-white/[0.07] flex items-center justify-between">
                  <div>
                    <h4 className="text-sm font-semibold text-[#F1F1F1]">Export All Workspace Data</h4>
                    <p className="text-xs text-[#A0A0A0]">Download all saved documents and settings as a JSON archive.</p>
                  </div>
                  <button
                    onClick={() => {
                      const data = JSON.stringify(savedDocuments, null, 2);
                      const blob = new Blob([data], { type: "application/json" });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement("a");
                      a.href = url;
                      a.download = "slate-notes-backup.json";
                      a.click();
                    }}
                    className="px-4 py-2 bg-[#FF9038] text-[#101012] font-bold font-mono text-xs rounded-xl cursor-pointer"
                  >
                    Export JSON
                  </button>
                </div>
              </div>
            )}

            {/* 12. KEYBOARD SHORTCUTS */}
            {activeCategory === "keyboard-shortcuts" && (
              <div className="space-y-6 max-w-4xl animate-fade-in">
                <div>
                  <h3 className="text-xl font-bold text-[#F1F1F1] font-sans">Keyboard Shortcuts Reference</h3>
                  <p className="text-xs text-[#A0A0A0] mt-0.5">Master quick navigation and editing shortcuts in Slate Notes.</p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {[
                    { keys: "Cmd / Ctrl + J", desc: "Explain active text selection with AI" },
                    { keys: "Cmd / Ctrl + K", desc: "Open Command Palette" },
                    { keys: "Escape", desc: "Close Settings or active modal" },
                    { keys: "F11", desc: "Toggle Focus Mode" },
                  ].map((sc, i) => (
                    <div key={i} className="p-4 rounded-xl bg-[#202124] border border-white/[0.07] flex items-center justify-between text-xs font-mono">
                      <span className="text-[#A0A0A0]">{sc.desc}</span>
                      <kbd className="px-2 py-1 bg-[#151618] border border-white/[0.09] text-[#FF9038] rounded">{sc.keys}</kbd>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 13. ADVANCED */}
            {activeCategory === "advanced" && (
              <div className="space-y-6 max-w-4xl animate-fade-in">
                <div>
                  <h3 className="text-xl font-bold text-[#F1F1F1] font-sans">Advanced Configuration</h3>
                  <p className="text-xs text-[#A0A0A0] mt-0.5">Developer diagnostics, cache purge, and experimental features.</p>
                </div>
                <div className="p-6 rounded-xl bg-[#202124] border border-white/[0.07] flex items-center justify-between">
                  <div>
                    <h4 className="text-sm font-semibold text-red-400">Reset Slate Notes Data</h4>
                    <p className="text-xs text-[#A0A0A0]">Delete notes, groups, tabs and preferences saved by Slate Notes in this browser. Other Slate apps are not affected.</p>
                  </div>
                  <button
                    onClick={async () => {
                      const ok = await appDialog.confirm({
                        title: "Reset all Slate Notes data?",
                        message:
                          "This deletes Slate Notes data stored in this browser: local notes, custom groups, open tabs, highlights, AI chats, layout and reading preferences, and the Notion token saved in Notes. Other Slate apps and Slate OS settings are not affected. Pages in Notion are not changed. Notes then reloads. This can't be undone.",
                        confirmLabel: "Reset Notes data",
                        tone: "danger",
                      });
                      if (ok) {
                        /* R7.6: Notes-owned keys only; the bridge skips its
                         * unload save so nothing is written back. */
                        (document as Document & { __slateNotesResetting?: boolean }).__slateNotesResetting = true;
                        clearNotesStorage();
                        window.location.reload();
                      }
                    }}
                    className="px-4 py-2 bg-red-500/10 text-red-400 border border-red-500/20 font-bold font-mono text-xs rounded-xl cursor-pointer hover:bg-red-500/20"
                  >
                    Reset Notes Data
                  </button>
                </div>
              </div>
            )}

            {/* 14. ABOUT */}
            {activeCategory === "about" && (
              <div className="space-y-6 max-w-4xl animate-fade-in">
                <div>
                  <h3 className="text-xl font-bold text-[#F1F1F1] font-sans">About Slate Notes</h3>
                  <p className="text-xs text-[#A0A0A0] mt-0.5">Minimalist reading sanctuary and Notion workspace reader.</p>
                </div>
                <div className="p-6 rounded-xl bg-[#202124] border border-white/[0.07] space-y-4 font-mono text-xs text-[#A0A0A0]">
                  <div className="flex justify-between border-b border-white/[0.07] pb-2">
                    <span>Application Version</span>
                    <span className="text-[#F1F1F1]">Slate Notes v2.2.0 (Graphite Glass Edition)</span>
                  </div>
                  <div className="flex justify-between border-b border-white/[0.07] pb-2">
                    <span>License</span>
                    <span className="text-[#F1F1F1]">Apache 2.0</span>
                  </div>
                  <p className="text-[11px] text-[#A0A0A0] leading-relaxed pt-2">
                    Designed for high-octane cognitive reading, RSVP pacing, bionic typography, and seamless Notion workspace synchronization.
                  </p>
                </div>
              </div>
            )}

          </div>
        </div>
      </div>
    </div>
  );
}
