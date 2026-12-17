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
  ArrowUpDown
} from "lucide-react";
import { ReadingTheme, SavedDocument } from "../types";
import { READING_THEMES } from "../themes";
import { PRESET_REGISTRY_LINKS, RegistryLink } from "../data/notionRegistry";
import CyberneticSheets from "./CyberneticSheets";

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
}

export type SettingsCategory = 
  | "general"
  | "appearance"
  | "editor"
  | "reading"
  | "import-sources"
  | "connections"
  | "slate-os"
  | "ai-companion"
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
  setLinkStatuses
}: SettingsModalProps) {
  const [activeCategory, setActiveCategory] = useState<SettingsCategory>(initialCategory || "connections");
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    if (initialCategory) {
      setActiveCategory(initialCategory);
    }
  }, [initialCategory, isOpen]);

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

  const categories = [
    { id: "general", label: "General", icon: Sliders },
    { id: "appearance", label: "Appearance", icon: Palette },
    { id: "editor", label: "Editor", icon: Type },
    { id: "reading", label: "Reading", icon: BookOpen },
    { id: "import-sources", label: "Import & Sources", icon: Download },
    { id: "connections", label: "Connections", icon: Link2 },
    { id: "slate-os", label: "Slate OS", icon: Cpu },
    { id: "ai-companion", label: "AI Companion", icon: Sparkles },
    { id: "story-vault", label: "Story Vault", icon: Bookmark },
    { id: "knowledge-graph", label: "Knowledge Graph", icon: Share2 },
    { id: "data-storage", label: "Data & Storage", icon: Database },
    { id: "keyboard-shortcuts", label: "Keyboard Shortcuts", icon: Keyboard },
    { id: "advanced", label: "Advanced", icon: Shield },
    { id: "about", label: "About", icon: Info },
  ];

  const filteredCategories = categories.filter(c => 
    c.label.toLowerCase().includes(searchQuery.toLowerCase())
  );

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
      >
        {/* Top Header Bar */}
        <div className="px-6 py-4 bg-[#18191B] border-b border-white/[0.07] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-[#FF8C32]/15 text-[#FF8C32] border border-[#FF8C32]/30">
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
                className="w-full text-xs pl-9 pr-3 py-2 rounded-lg bg-[#151618] border border-white/[0.09] text-[#F1F1F1] placeholder-[#585A60] focus:outline-none focus:ring-1 focus:ring-[#FF8C32]"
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
          {/* Left-side Category Navigation (Fixed) */}
          <div className="w-72 bg-[#18191B] border-r border-white/[0.07] flex flex-col overflow-y-auto p-3 space-y-1 shrink-0 scrollbar-thin">
            {filteredCategories.map((cat) => {
              const Icon = cat.icon;
              const isActive = activeCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  onClick={() => setActiveCategory(cat.id as SettingsCategory)}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-mono font-medium transition-all text-left cursor-pointer ${
                    isActive
                      ? "bg-[#FF8C32] text-[#101112] font-bold shadow-lg shadow-[#FF8C32]/15"
                      : "text-[#A0A0A0] hover:text-[#F1F1F1] hover:bg-[#292B2E]"
                  }`}
                  id={`settings-cat-${cat.id}`}
                >
                  <Icon className="w-4 h-4 flex-shrink-0" />
                  <span className="truncate">{cat.label}</span>
                </button>
              );
            })}
          </div>

          {/* Right Scrollable Content Area (Uses entire right area with independent scrolling) */}
          <div className="flex-1 overflow-y-auto p-6 md:p-8 bg-[#1A1B1E] scrollbar-thin" id="settings-content-area">
            
            {/* 1. GENERAL */}
            {activeCategory === "general" && (
              <div className="space-y-6 max-w-4xl animate-fade-in">
                <div>
                  <h3 className="text-xl font-bold text-[#F1F1F1] font-sans">General Preferences</h3>
                  <p className="text-xs text-[#A0A0A0] mt-0.5">Configure default launch state, window behavior, and session telemetry.</p>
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
                      className="w-4 h-4 accent-[#FF8C32] rounded cursor-pointer"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* 2. APPEARANCE */}
            {activeCategory === "appearance" && (
              <div className="space-y-6 max-w-4xl animate-fade-in">
                <div>
                  <h3 className="text-xl font-bold text-[#F1F1F1] font-sans">Appearance & Themes</h3>
                  <p className="text-xs text-[#A0A0A0] mt-0.5">Customize visual aesthetics, color palettes, and frosted glass effects.</p>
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
                              ? "bg-[#FF8C32]/12 border-[#FF8C32] shadow-md shadow-[#FF8C32]/10"
                              : "bg-[#202124] border-white/[0.07] hover:bg-[#292B2E]"
                          }`}
                        >
                          <div>
                            <div className="text-sm font-bold text-[#F1F1F1]">{t.name}</div>
                            <div className="text-[11px] text-[#A0A0A0] font-mono mt-0.5">Graphite glass & ambient warmth</div>
                          </div>
                          {isSelected && <Check className="w-4 h-4 text-[#FF8C32]" />}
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
                <div>
                  <h3 className="text-xl font-bold text-[#F1F1F1] font-sans">Editor & Typography</h3>
                  <p className="text-xs text-[#A0A0A0] mt-0.5">Tune font sizes, line spacing, document width, and editorial margins.</p>
                </div>

                <div className="p-6 rounded-xl bg-[#202124] border border-white/[0.07] space-y-5">
                  <div className="space-y-2">
                    <div className="flex justify-between text-xs font-mono">
                      <span className="text-[#A0A0A0]">Font Size</span>
                      <span className="text-[#FF8C32] font-bold">{fontSize}px</span>
                    </div>
                    <input
                      type="range"
                      min="14"
                      max="28"
                      value={fontSize}
                      onChange={(e) => setFontSize(Number(e.target.value))}
                      className="w-full accent-[#FF8C32] h-1 bg-white/[0.09] rounded cursor-pointer"
                    />
                  </div>

                  <div className="space-y-2">
                    <div className="flex justify-between text-xs font-mono">
                      <span className="text-[#A0A0A0]">Line Height</span>
                      <span className="text-[#FF8C32] font-bold">{lineHeight}</span>
                    </div>
                    <input
                      type="range"
                      min="1.2"
                      max="2.4"
                      step="0.1"
                      value={lineHeight}
                      onChange={(e) => setLineHeight(Number(e.target.value))}
                      className="w-full accent-[#FF8C32] h-1 bg-white/[0.09] rounded cursor-pointer"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* 4. READING */}
            {activeCategory === "reading" && (
              <div className="space-y-6 max-w-4xl animate-fade-in">
                <div>
                  <h3 className="text-xl font-bold text-[#F1F1F1] font-sans">Reading Sanctuaries (RSVP & Bionic)</h3>
                  <p className="text-xs text-[#A0A0A0] mt-0.5">Customize rapid serial visual presentation and bionic reading fixation thresholds.</p>
                </div>

                <div className="p-6 rounded-xl bg-[#202124] border border-white/[0.07] space-y-5">
                  <div className="space-y-2">
                    <div className="flex justify-between text-xs font-mono">
                      <span className="text-[#A0A0A0]">RSVP Default WPM</span>
                      <span className="text-[#FF8C32] font-bold">{rsvpDefaultWpm} WPM</span>
                    </div>
                    <input
                      type="range"
                      min="150"
                      max="900"
                      step="25"
                      value={rsvpDefaultWpm}
                      onChange={(e) => setRsvpDefaultWpm(Number(e.target.value))}
                      className="w-full accent-[#FF8C32] h-1 bg-white/[0.09] rounded cursor-pointer"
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
                          ? "bg-[#FF8C32] text-[#101112] font-bold"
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
                          className="w-full text-xs pl-10 pr-4 py-2.5 rounded-xl bg-[#202124] border border-white/[0.09] text-[#F1F1F1] placeholder-[#585A60] focus:outline-none focus:ring-1 focus:ring-[#FF8C32]"
                        />
                      </div>
                      <select
                        value={selectedCategory}
                        onChange={(e) => setSelectedCategory(e.target.value)}
                        className="text-xs bg-[#202124] border border-white/[0.09] text-[#F1F1F1] px-3 py-2.5 rounded-xl focus:ring-1 focus:ring-[#FF8C32]"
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
                            <div className="col-span-2 text-[10px] font-mono text-[#FF8C32]">{link.type}</div>
                            <div className="col-span-1 text-right">
                              <button
                                onClick={() => handleLoadRegistryLink(link)}
                                disabled={loadingSpecificId === link.id}
                                className="px-3 py-1.5 bg-[#FF8C32] hover:bg-[#FF8C32]/90 text-[#101112] font-bold rounded-lg text-xs transition-all cursor-pointer inline-flex items-center gap-1"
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
                          alert(`Error: ${err.message}`);
                        } finally {
                          setIsLoadingUrl(false);
                        }
                      }}
                      className="px-5 py-2.5 bg-[#FF8C32] text-[#101112] font-bold font-mono text-xs rounded-xl cursor-pointer flex items-center gap-2"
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
                      className="px-5 py-2.5 bg-[#FF8C32] text-[#101112] font-bold font-mono text-xs rounded-xl cursor-pointer"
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
                              className="px-3 py-1.5 bg-[#292B2E] text-[#F1F1F1] font-bold rounded-lg hover:bg-[#FF8C32] hover:text-[#101112] transition-all cursor-pointer"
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

                {/* Token Configuration Card */}
                <div className="p-6 rounded-xl bg-[#202124] border border-white/[0.07] space-y-4">
                  <form onSubmit={handleSaveNotionToken} className="space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-[#FF8C32] font-bold">
                        <Database className="w-4 h-4" />
                        <span>Notion Internal Integration Secret Token</span>
                      </div>
                      <div className="flex items-center gap-2">
                        {connectionStatus === "connected" && (
                          <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 text-[10px] font-mono font-bold flex items-center gap-1">
                            <Check className="w-3 h-3" /> Connected
                          </span>
                        )}
                        {connectionStatus === "testing" && (
                          <span className="px-2.5 py-1 rounded-full bg-blue-500/15 text-blue-400 border border-blue-500/30 text-[10px] font-mono font-bold flex items-center gap-1">
                            <RefreshCw className="w-3 h-3 animate-spin" /> Verifying...
                          </span>
                        )}
                        {connectionStatus === "invalid_credentials" && (
                          <span className="px-2.5 py-1 rounded-full bg-red-500/15 text-red-400 border border-red-500/30 text-[10px] font-mono font-bold">
                            Invalid Token
                          </span>
                        )}
                        {connectionStatus === "missing_credentials" && (
                          <span className="px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-400 border border-amber-500/30 text-[10px] font-mono font-bold">
                            Token Required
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
                        className="flex-1 text-xs p-3 rounded-xl bg-[#151618] border border-white/[0.09] text-[#F1F1F1] font-mono focus:outline-none focus:ring-1 focus:ring-[#FF8C32]"
                      />
                      <button
                        type="submit"
                        disabled={isTestingConnection}
                        className="px-5 py-3 bg-[#FF8C32] hover:bg-[#FF8C32]/90 text-[#101112] font-bold font-mono text-xs rounded-xl cursor-pointer transition-all flex items-center gap-2 disabled:opacity-50"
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
                      connectionStatus === "connected" ? "bg-emerald-500/10 border-emerald-500/25 text-emerald-300" : "bg-amber-500/10 border-amber-500/25 text-amber-300"
                    }`}>
                      <div className="font-bold uppercase tracking-wider text-[10px] flex items-center justify-between">
                        <span>Diagnostics Summary</span>
                        <span className="text-[9px] uppercase px-2 py-0.5 rounded bg-black/40 border border-white/10">
                          {connectionStatus}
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
                                <Database className="w-3.5 h-3.5 text-[#FF8C32]" />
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
                        className="text-[10px] font-mono text-[#FF8C32] hover:underline flex items-center gap-1 cursor-pointer"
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
                              className="px-3 py-1.5 bg-[#FF8C32] text-[#101112] font-bold rounded-lg text-xs hover:bg-[#FF8C32]/90 transition-all cursor-pointer inline-flex items-center gap-1"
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
                    <input type="checkbox" defaultChecked className="accent-[#FF8C32] w-4 h-4 cursor-pointer" />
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
                    className="px-4 py-2 bg-[#FF8C32] text-[#101112] font-bold font-mono text-xs rounded-xl cursor-pointer"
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
                      <kbd className="px-2 py-1 bg-[#151618] border border-white/[0.09] text-[#FF8C32] rounded">{sc.keys}</kbd>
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
                    <h4 className="text-sm font-semibold text-red-400">Reset All Local Storage Data</h4>
                    <p className="text-xs text-[#A0A0A0]">Clear all saved notes, tokens, and preferences.</p>
                  </div>
                  <button
                    onClick={() => {
                      if (confirm("Are you sure you want to reset all data?")) {
                        localStorage.clear();
                        window.location.reload();
                      }
                    }}
                    className="px-4 py-2 bg-red-500/10 text-red-400 border border-red-500/20 font-bold font-mono text-xs rounded-xl cursor-pointer hover:bg-red-500/20"
                  >
                    Purge Data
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
