/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect } from "react";
import { motion } from "motion/react";
import { 
  BookOpen, 
  FileText, 
  Trash2, 
  ChevronDown, 
  ChevronRight, 
  Hash, 
  Search,
  Database,
  Loader2,
  Globe,
  CheckCircle,
  ExternalLink,
  BookMarked,
  Bookmark,
  X,
  Plus,
  RefreshCw,
  Settings,
  Lock,
  Unlock,
  Check,
  Wifi,
  Home,
  Pin
} from "lucide-react";
import { ReadingTheme, SavedDocument } from "../types";
import { extractHeadings } from "./TableOfContents";
import { PRESET_REGISTRY_LINKS, RegistryLink } from "../data/notionRegistry";

interface ToCItem {
  id: string;
  text: string;
  level: number;
}

interface PagesMenuProps {
  allPages: SavedDocument[];
  activeDoc: SavedDocument;
  setActiveDoc: (doc: SavedDocument) => void;
  activeHeadingId: string;
  onToCItemClick: (id: string) => void;
  onDeletePage: (id: string) => void;
  onOpenImport: () => void;
  onOpenSettings?: (category?: string) => void;
  theme: ReadingTheme;
  isSyncing?: boolean;
  loadingRegistryId?: string | null;
  onLoadRegistryLink?: (link: RegistryLink) => void;
  linkStatuses?: Record<string, { status: 'idle' | 'checking' | 'public' | 'private' | 'error'; details?: string }>;
  scanningIds?: string[];
  filterOnlyNotionAPI?: boolean;
  onToggleFilterOnlyNotionAPI?: (val: boolean) => void;
  showDashboard?: boolean;
  setShowDashboard?: (show: boolean) => void;
  onToggleReadLater?: (doc: SavedDocument) => void;
}

function StatusDot({ status, fallbackIcon }: { status?: string; fallbackIcon: React.ReactNode }) {
  if (!status || status === 'idle') {
    return <>{fallbackIcon}</>;
  }

  if (status === 'checking') {
    return <Loader2 className="w-3.5 h-3.5 text-[#FF8C32] animate-spin mt-0.5 flex-shrink-0" />;
  }

  let color = "bg-neutral-500";
  let glow = "shadow-neutral-500/50";

  if (status === 'public') {
    color = "bg-emerald-400";
    glow = "shadow-emerald-400/50";
  } else if (status === 'private') {
    color = "bg-rose-400";
    glow = "shadow-rose-400/50";
  } else if (status === 'error') {
    color = "bg-amber-400";
    glow = "shadow-amber-400/50";
  }

  return (
    <motion.div
      layout
      initial={{ scale: 0.8, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      className={`w-2.5 h-2.5 rounded-full ${color} shadow-[0_0_8px_rgba(0,0,0,0.5)] border border-white/20 mt-1 flex-shrink-0 self-start`}
      transition={{ type: "spring", stiffness: 400, damping: 25 }}
    />
  );
}

export default function PagesMenu({
  allPages,
  activeDoc,
  setActiveDoc,
  activeHeadingId,
  onToCItemClick,
  onDeletePage,
  onOpenImport,
  onOpenSettings,
  theme,
  isSyncing = false,
  loadingRegistryId = null,
  onLoadRegistryLink,
  linkStatuses = {},
  scanningIds = [],
  filterOnlyNotionAPI = false,
  onToggleFilterOnlyNotionAPI,
  showDashboard = false,
  setShowDashboard,
  onToggleReadLater
}: PagesMenuProps) {
  const [headings, setHeadings] = useState<ToCItem[]>([]);
  const [registrySearchTerm, setRegistrySearchTerm] = useState("");
  const [isReadLaterExpanded, setIsReadLaterExpanded] = useState<boolean>(true);
  const [isPagesExpanded, setIsPagesExpanded] = useState<boolean>(true);
  const [isDatabasesExpanded, setIsDatabasesExpanded] = useState<boolean>(true);
  const [isLocalVaultExpanded, setIsLocalVaultExpanded] = useState<boolean>(true);

  // Notion API Connections State
  const [notionToken, setNotionToken] = useState<string>(() => {
    return localStorage.getItem("notion_integration_token") || "";
  });
  const [apiConnections, setApiConnections] = useState<RegistryLink[]>(() => {
    try {
      const cached = localStorage.getItem("stylo_api_connections_cache");
      return cached ? JSON.parse(cached) : [];
    } catch (e) {
      return [];
    }
  });
  const [isFetchingConnections, setIsFetchingConnections] = useState(false);
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [showTokenInput, setShowTokenInput] = useState(false);
  const [tokenInputVal, setTokenInputVal] = useState("");

  // Helper to fetch Notion API connections
  const fetchConnections = async (tokenToUse?: string) => {
    const token = tokenToUse !== undefined ? tokenToUse : notionToken;

    setIsFetchingConnections(true);
    setConnectionError(null);

    try {
      const response = await fetch("/api/slate-notes/notion-search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: "", notionToken: token || "" })
      });

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData.error || `Failed with status ${response.status}`);
      }

      const data = await response.json();
      const results = data.results || [];

      const mappedConnections: RegistryLink[] = results.map((item: any) => {
        const type = item.object || "page";
        const isDatabase = type === "database";
        
        const titleProp = item.properties?.title || item.properties?.Name || Object.values(item.properties || {}).find((p: any) => p?.type === "title");
        let title = "Untitled";
        if (titleProp && titleProp.title && Array.isArray(titleProp.title)) {
          title = titleProp.title.map((t: any) => t.plain_text).join("") || "Untitled";
        } else if (titleProp && titleProp.type === "title" && Array.isArray(titleProp.title)) {
          title = titleProp.title.map((t: any) => t.plain_text).join("") || "Untitled";
        }

        return {
          id: item.id,
          title: title,
          url: item.url || `https://www.notion.so/${item.id.replace(/-/g, "")}`,
          category: isDatabase ? "Database" : "Page",
          type: isDatabase ? "database" : "document"
        };
      });

      if (mappedConnections.length > 0) {
        setApiConnections(mappedConnections);
        localStorage.setItem("stylo_api_connections_cache", JSON.stringify(mappedConnections));
      }
    } catch (err: any) {
      console.warn("[PagesMenu] Fetch connections warning:", err.message);
      if (token) {
        setConnectionError(err.message || "Failed to sync connections.");
      }
    } finally {
      setIsFetchingConnections(false);
    }
  };

  const handleSaveTokenInSidebar = async (tokenValue: string) => {
    const trimmed = tokenValue.trim();
    setNotionToken(trimmed);
    if (trimmed) {
      localStorage.setItem("notion_integration_token", trimmed);
      await fetchConnections(trimmed);
      setShowTokenInput(false);
    } else {
      localStorage.removeItem("notion_integration_token");
      localStorage.removeItem("stylo_api_connections_cache");
      setApiConnections([]);
      fetchConnections("");
    }
  };

  // Sync token changes from localStorage or same-tab Settings updates
  useEffect(() => {
    const handleStorageChange = () => {
      const currentToken = localStorage.getItem("notion_integration_token") || "";
      if (currentToken !== notionToken) {
        setNotionToken(currentToken);
        fetchConnections(currentToken);
      } else {
        fetchConnections(currentToken);
      }
    };
    window.addEventListener("storage", handleStorageChange);
    window.addEventListener("notion-token-updated", handleStorageChange);
    return () => {
      window.removeEventListener("storage", handleStorageChange);
      window.removeEventListener("notion-token-updated", handleStorageChange);
    };
  }, [notionToken]);

  // Initial load & 60-second background polling to keep API connections updated
  useEffect(() => {
    fetchConnections();
    const interval = setInterval(() => {
      fetchConnections();
    }, 60000); // 60 seconds
    return () => clearInterval(interval);
  }, [notionToken]);

  // Extract headings whenever the active document changes
  useEffect(() => {
    setHeadings(extractHeadings(activeDoc.markdown));
  }, [activeDoc.markdown]);

  const hasLiveApi = apiConnections && apiConnections.length > 0;

  // Is a document a custom imported page?
  const getCustomPages = () => {
    return allPages.filter(doc => {
      const activeSource = hasLiveApi ? apiConnections : PRESET_REGISTRY_LINKS;
      const isPreset = activeSource.some(link => link.url === doc.url);
      const isStarter = doc.id === "welcome-guide" || doc.id === "meditation-journal";
      return !isPreset && !isStarter;
    });
  };

  const customPages = getCustomPages();

  // Pick the source based on live API availability
  const activeLinksSource = hasLiveApi ? apiConnections : PRESET_REGISTRY_LINKS;

  // Filter links based on user sidebar search
  const filteredRegistry = activeLinksSource.filter(link => {
    if (!registrySearchTerm) return true;
    const term = registrySearchTerm.toLowerCase();
    return link.title.toLowerCase().includes(term) || 
           link.category.toLowerCase().includes(term) ||
           link.url.toLowerCase().includes(term);
  });

  // Sort registry links so that verified 'public' (accessible) pages are displayed at the very top!
  const sortedRegistry = [...filteredRegistry].sort((a, b) => {
    const statusA = linkStatuses[a.id]?.status === "public" ? 1 : 0;
    const statusB = linkStatuses[b.id]?.status === "public" ? 1 : 0;

    if (statusA !== statusB) {
      return statusB - statusA; // public/accessible pages first
    }

    // Default: sort alphabetically
    return a.title.localeCompare(b.title);
  });

  // Filter custom pages based on user sidebar search
  const filteredCustomPages = customPages.filter(doc => {
    if (!registrySearchTerm) return true;
    const term = registrySearchTerm.toLowerCase();
    return doc.title.toLowerCase().includes(term) || 
           (doc.url && doc.url.toLowerCase().includes(term));
  });

  // Filter and compute Read Later Queue pages
  const readLaterPages = allPages.filter(p => {
    const matchesStatus = p.status === 'read_later';
    if (!matchesStatus) return false;
    if (!registrySearchTerm) return true;
    const term = registrySearchTerm.toLowerCase();
    return p.title.toLowerCase().includes(term) || (p.url && p.url.toLowerCase().includes(term));
  });

  // Check if a preset registry link is active by matching URL or title
  const isPresetActive = (link: RegistryLink) => {
    return activeDoc.url === link.url || activeDoc.title === link.title;
  };

  return (
    <div className="flex flex-col h-full" id="pages-navigation-menu">
      
      {/* HEADER PANEL: WORKSPACE LINKS */}
      <div 
        className="flex items-center justify-between p-3 border-b border-white/[0.07] select-none bg-white/[0.02]"
        id="registry-menu-header"
      >
        <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-widest font-semibold opacity-95 text-[#F1F1F1] text-left">
          <BookMarked className="w-3.5 h-3.5 text-[#FF8C32]" />
          <span>{hasLiveApi ? "Notion Navigator" : "Workspace Links"}</span>
          {hasLiveApi && (
            <span className="text-[8px] bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 px-1.5 py-0.2 rounded font-mono font-bold flex items-center gap-1">
              <Check className="w-2.5 h-2.5" /> LIVE
            </span>
          )}
          <span className="text-[9px] bg-white/[0.08] px-1.5 py-0.2 rounded text-[#A0A0A0] font-mono tabular-nums">
            {filteredRegistry.length + customPages.length}
          </span>
        </div>

        <div className="flex items-center gap-1">
          {/* Sync / Refresh Connections - Always accessible */}
          <button
            type="button"
            onClick={() => fetchConnections()}
            disabled={isFetchingConnections}
            className="p-1.5 rounded bg-white/5 hover:bg-white/10 text-[#A0A0A0] hover:text-[#F1F1F1] transition-all cursor-pointer disabled:opacity-50"
            title="Sync and update Notion API connections"
            id="pages-menu-btn-sync-connections"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isFetchingConnections ? "animate-spin text-[#FF8C32]" : "text-[#A0A0A0]"}`} />
          </button>

          {/* Manage Connection settings toggle */}
          <button
            type="button"
            onClick={() => {
              if (onOpenSettings) {
                onOpenSettings("connections");
              } else {
                setTokenInputVal(notionToken);
                setShowTokenInput(!showTokenInput);
              }
            }}
            className="p-1.5 rounded bg-white/5 hover:bg-white/10 text-[#A0A0A0] hover:text-[#FF8C32] transition-all cursor-pointer"
            title="Manage Notion Connection in Settings"
            id="pages-menu-btn-manage-connection"
          >
            <Settings className="w-3.5 h-3.5" />
          </button>

          {/* Quick Add / Import Page trigger */}
          <button
            type="button"
            onClick={onOpenImport}
            className="p-1.5 rounded bg-white/5 hover:bg-white/10 text-[#A0A0A0] hover:text-[#FF8C32] transition-all cursor-pointer"
            title="Import or link Notion workspace page"
            id="pages-menu-btn-import"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="p-2.5 space-y-3 select-none flex flex-col">
        {/* Quick search filter */}
        <div className="relative">
          <Search className="absolute left-2.5 top-2.5 w-3 h-3 text-[#585A60]" />
          <input
            type="text"
            value={registrySearchTerm}
            onChange={(e) => setRegistrySearchTerm(e.target.value)}
            placeholder="Search workspace links..."
            className="w-full text-xs pl-8 pr-7 py-1.5 rounded-lg border bg-[#151618] border-white/[0.09] text-[#F1F1F1] placeholder-[#585A60] focus:outline-none focus:ring-1 focus:ring-[#FF8C32] transition-all"
            id="sidebar-registry-search"
          />
          {registrySearchTerm && (
            <button
              type="button"
              onClick={() => setRegistrySearchTerm("")}
              className="absolute right-2 top-2 text-xs text-[#A0A0A0] hover:text-[#F1F1F1]"
            >
              ×
            </button>
          )}
        </div>

        {/* Notion API Connected Pages Only Toggle */}
        {onToggleFilterOnlyNotionAPI && (
          <div className="flex items-center justify-between p-2 rounded-lg bg-[#202124]/60 hover:bg-[#202124] border border-white/[0.07] transition-all select-none" id="sidebar-filter-notion-toggle">
            <span className="text-[10px] font-mono text-[#A0A0A0] uppercase tracking-wide flex items-center gap-1.5">
              <Wifi className={`w-3 h-3 ${filterOnlyNotionAPI ? "text-[#FF8C32]" : "text-[#585A60]"}`} />
              <span>Notion API Only</span>
            </span>
            <button
              type="button"
              onClick={() => onToggleFilterOnlyNotionAPI(!filterOnlyNotionAPI)}
              className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                filterOnlyNotionAPI ? "bg-[#FF8C32]" : "bg-[#292B2E]"
              }`}
              id="btn-toggle-notion-filter"
              title="Filter sidebar to only show Notion API connected pages"
            >
              <span
                className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                  filterOnlyNotionAPI ? "translate-x-4" : "translate-x-0"
                }`}
              />
            </button>
          </div>
        )}

        {/* Master Dashboard Toggle Button */}
        {setShowDashboard && (
          <button
            type="button"
            onClick={() => setShowDashboard(true)}
            className={`w-full flex items-center gap-2.5 p-2 rounded-lg transition-all border text-left cursor-pointer ${
              showDashboard 
                ? "bg-[rgba(255,140,50,0.12)] border-[#FF8C32]/35 text-[#FF8C32] font-bold" 
                : "bg-[#202124]/50 border-white/[0.07] hover:bg-[#292B2E] text-[#A0A0A0] hover:text-[#F1F1F1]"
            }`}
            id="btn-sidebar-dashboard"
          >
            <Home className={`w-3.5 h-3.5 ${showDashboard ? "text-[#FF8C32]" : "text-[#A0A0A0]"}`} />
            <span className="text-xs tracking-wide">Master Dashboard</span>
            {showDashboard && (
              <span className="text-[8px] font-mono font-extrabold bg-[#FF8C32]/20 text-[#FF8C32] px-1.5 py-0.5 rounded uppercase ml-auto">
                Active
              </span>
            )}
          </button>
        )}

        {/* Token Management Inline Panel (toggled via button or shown when disconnected) */}
        {showTokenInput && (
          <div className="p-3 rounded-lg border border-white/[0.08] bg-[#202124]/80 space-y-2.5 animate-fade-in text-left">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-wider text-[#FF8C32] font-bold">
                <Lock className="w-3 h-3 text-[#FF8C32]" />
                <span>Notion Workspace Connection</span>
              </div>
              <button
                type="button"
                onClick={() => setShowTokenInput(false)}
                className="text-[#A0A0A0] hover:text-[#F1F1F1] text-[10px] uppercase font-mono"
              >
                Close
              </button>
            </div>
            <p className="text-[10px] text-[#A0A0A0] font-sans leading-relaxed">
              Connect your Notion workspace by saving your Integration Token. Real-time connections will automatically update.
            </p>
            <div className="space-y-1.5">
              <input
                type="password"
                placeholder="Enter Notion secret_..."
                value={tokenInputVal}
                onChange={(e) => setTokenInputVal(e.target.value)}
                className="w-full text-xs px-2.5 py-1.5 rounded border bg-[#151618] border-white/[0.09] text-[#F1F1F1] placeholder-[#585A60] focus:outline-none focus:ring-1 focus:ring-[#FF8C32] font-mono"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => handleSaveTokenInSidebar(tokenInputVal)}
                  disabled={isFetchingConnections}
                  className="flex-1 py-1.5 bg-[#FF8C32] hover:bg-[#ff9a4a] text-[#101112] font-bold font-mono text-[10px] uppercase tracking-wider rounded-md transition-all flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
                >
                  {isFetchingConnections ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    "Connect"
                  )}
                </button>
                {notionToken && (
                  <button
                    type="button"
                    onClick={() => {
                      handleSaveTokenInSidebar("");
                      setTokenInputVal("");
                      setShowTokenInput(false);
                    }}
                    className="px-2.5 py-1.5 bg-rose-950/40 hover:bg-rose-900/40 text-rose-300 border border-rose-900/30 font-bold font-mono text-[10px] uppercase tracking-wider rounded-md transition-all cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>
            {connectionError && (
              <p className="text-[9px] font-mono text-rose-400 leading-tight bg-rose-500/5 p-1.5 rounded border border-rose-500/10 mt-1">{connectionError}</p>
            )}
          </div>
        )}

        {/* Scrollable List Container */}
        <div 
          className="space-y-1.5 overflow-y-auto max-h-[70vh] lg:max-h-[calc(100vh-220px)] scrollbar-thin pr-1"
          id="workspace-links-list"
        >
          {filteredRegistry.length === 0 && filteredCustomPages.length === 0 && readLaterPages.length === 0 ? (
            <div className="p-6 text-xs text-center italic text-neutral-500 font-mono">
              No matching workspace links found.
            </div>
          ) : (
            <>
              {/* Read Later Queue Section */}
              <div className="space-y-1.5 pb-2 border-b border-white/[0.07]" id="read-later-queue-section">
                <button
                  type="button"
                  onClick={() => setIsReadLaterExpanded(!isReadLaterExpanded)}
                  className="w-full flex items-center justify-between p-2 rounded-lg bg-[#202124]/80 hover:bg-[#292B2E] border border-[#FF8C32]/20 transition-all text-left cursor-pointer"
                  id="btn-toggle-read-later-collapse"
                >
                  <span className="text-[10px] font-mono font-bold text-[#FF8C32] uppercase tracking-wider flex items-center gap-1.5">
                    <Bookmark className="w-3.5 h-3.5 fill-current text-[#FF8C32]" />
                    <span>Read Later Queue</span>
                    <span className="text-[9px] bg-[#FF8C32]/20 text-[#FF8C32] px-1.5 py-0.2 rounded font-mono tabular-nums">
                      {readLaterPages.length}
                    </span>
                  </span>
                  {isReadLaterExpanded ? (
                    <ChevronDown className="w-3 h-3 text-[#FF8C32]" />
                  ) : (
                    <ChevronRight className="w-3 h-3 text-[#FF8C32]" />
                  )}
                </button>

                {isReadLaterExpanded && (
                  <div className="pl-1 space-y-1 animate-fade-in" id="read-later-queue-list">
                    {readLaterPages.length === 0 ? (
                      <div className="p-4 text-center text-[10px] text-[#585A60] italic bg-[#202124]/30 border border-dashed border-white/[0.07] rounded-lg leading-relaxed">
                        No articles saved for later. Click the bookmark button on any article to add it here.
                      </div>
                    ) : (
                      readLaterPages.map((doc) => {
                        const isActive = activeDoc.id === doc.id;
                        const isScanning = scanningIds.includes(doc.id);
                        
                        return (
                          <div key={`read-later-${doc.id}`} className="flex flex-col space-y-1" id={`read-later-node-${doc.id}`}>
                            <div 
                              className={`group/link flex items-center justify-between p-2 rounded-lg transition-all border relative overflow-hidden ${
                                isActive 
                                  ? "bg-[rgba(255,140,50,0.12)] border-[#FF8C32]/30 shadow-md" 
                                  : "bg-white/[0.01] border-transparent hover:bg-[#292B2E]/60"
                              }`}
                            >
                              {isScanning && (
                                <motion.div 
                                  className="absolute inset-0 bg-gradient-to-r from-transparent via-[#FF8C32]/15 to-transparent pointer-events-none"
                                  animate={{ x: ['-100%', '100%'] }}
                                  transition={{ repeat: Infinity, duration: 1.5, ease: "linear" }}
                                />
                              )}

                              <button
                                type="button"
                                onClick={() => {
                                  setActiveDoc(doc);
                                  if (setShowDashboard) setShowDashboard(false);
                                }}
                                className="flex-1 flex items-start gap-2 text-left truncate cursor-pointer z-10"
                                id={`btn-select-readlater-${doc.id}`}
                              >
                                {isActive ? (
                                  <BookOpen className="w-3.5 h-3.5 text-[#FF8C32] mt-0.5 flex-shrink-0" />
                                ) : (
                                  <Bookmark className="w-3 h-3 text-[#FF8C32]/70 fill-current mt-1 flex-shrink-0 group-hover/link:text-[#FF8C32] transition-colors" />
                                )}

                                <div className="flex flex-col min-w-0 flex-1">
                                  <span className={`truncate text-xs leading-tight font-medium ${
                                    isActive ? "font-bold text-[#F1F1F1]" : "text-[#A0A0A0] hover:text-[#F1F1F1]"
                                  }`}>
                                    {doc.title}
                                  </span>
                                  <span className="text-[8px] font-mono text-[#FF8C32]/75 truncate">
                                    Queued Article
                                  </span>
                                </div>
                              </button>

                              <div className="flex items-center gap-0.5 opacity-0 group-hover/link:opacity-100 transition-opacity z-20">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onToggleReadLater?.(doc);
                                  }}
                                  className="p-1 rounded hover:bg-[#FF8C32]/15 text-[#A0A0A0] hover:text-[#FF8C32] transition-all cursor-pointer"
                                  title="Remove from Read Later Queue"
                                  id={`btn-remove-readlater-${doc.id}`}
                                >
                                  <X className="w-2.5 h-2.5" />
                                </button>
                              </div>

                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                )}
              </div>

              {/* Expandable Databases Section (if any databases exist) */}
              {sortedRegistry.filter(l => l.type === 'database').length > 0 && (
                <div className="space-y-1.5 pb-2 border-b border-white/[0.07]" id="databases-accordion-section">
                  <button
                    type="button"
                    onClick={() => setIsDatabasesExpanded(!isDatabasesExpanded)}
                    className="w-full flex items-center justify-between p-1.5 rounded-lg bg-white/[0.02] hover:bg-[#202124] border border-white/[0.05] transition-all text-left cursor-pointer"
                  >
                    <span className="text-[10px] font-mono font-bold text-[#FF8C32] uppercase tracking-wider flex items-center gap-1.5">
                      <Database className="w-3.5 h-3.5 text-[#FF8C32]" />
                      <span>Notion Databases</span>
                      <span className="text-[9px] bg-[#FF8C32]/20 text-[#FF8C32] px-1.5 py-0.2 rounded font-mono tabular-nums">
                        {sortedRegistry.filter(l => l.type === 'database').length}
                      </span>
                    </span>
                    {isDatabasesExpanded ? <ChevronDown className="w-3 h-3 text-[#FF8C32]" /> : <ChevronRight className="w-3 h-3 text-[#FF8C32]" />}
                  </button>
                  {isDatabasesExpanded && (
                    <div className="space-y-1 animate-fade-in">
                      {sortedRegistry.filter(l => l.type === 'database').map(link => {
                        const existingDoc = allPages.find(p => p.url === link.url);
                        const isActive = isPresetActive(link);
                        const isLoading = loadingRegistryId === link.id;
                        const isAccessible = hasLiveApi ? true : (notionToken ? true : linkStatuses?.[link.id]?.status === 'public');
                        const isScanning = scanningIds.includes(link.id);

                        return (
                          <div key={link.id} className="flex flex-col space-y-1" id={`page-node-${link.id}`}>
                            <div
                              className={`group/link flex items-center justify-between p-2 rounded-lg transition-all border relative overflow-hidden ${
                                isActive 
                                  ? "bg-[rgba(255,140,50,0.12)] border-[#FF8C32]/30 shadow-md" 
                                  : isAccessible
                                    ? "bg-emerald-500/5 border-emerald-500/15 hover:bg-emerald-500/10"
                                    : existingDoc 
                                      ? "bg-white/[0.01] border-transparent hover:bg-[#292B2E]/60"
                                      : "bg-transparent border-transparent hover:bg-[#292B2E]/40"
                              }`}
                            >
                              {isScanning && (
                                <motion.div 
                                  className="absolute inset-0 bg-gradient-to-r from-transparent via-[#FF8C32]/15 to-transparent pointer-events-none"
                                  animate={{ x: ['-100%', '100%'] }}
                                  transition={{ repeat: Infinity, duration: 1.5, ease: "linear" }}
                                />
                              )}

                              <button
                                type="button"
                                onClick={() => onLoadRegistryLink?.(link)}
                                disabled={isLoading}
                                className="flex-1 flex items-start gap-2 text-left truncate cursor-pointer disabled:opacity-50 z-10"
                                id={`btn-select-preset-${link.id}`}
                              >
                                {isLoading ? (
                                  <Loader2 className="w-3.5 h-3.5 text-[#FF8C32] animate-spin mt-0.5 flex-shrink-0" />
                                ) : isActive ? (
                                  isSyncing ? (
                                    <Loader2 className="w-3.5 h-3.5 text-[#FF8C32] animate-spin mt-0.5 flex-shrink-0" />
                                  ) : (
                                    <BookOpen className="w-3.5 h-3.5 text-[#FF8C32] mt-0.5 flex-shrink-0" />
                                  )
                                ) : (
                                  <Database className="w-3.5 h-3.5 text-[#FF8C32] mt-0.5 flex-shrink-0" />
                                )}

                                <div className="flex flex-col min-w-0 flex-1">
                                  <div className="flex items-center gap-1.5 min-w-0">
                                    <span className={`truncate text-xs leading-tight ${
                                      isActive ? "font-bold text-[#F1F1F1]" : isAccessible ? "font-medium text-emerald-300 hover:text-emerald-200" : existingDoc ? "text-[#F1F1F1]/90 hover:text-white" : "text-[#A0A0A0] hover:text-[#F1F1F1]"
                                    }`}>
                                      {link.title}
                                    </span>
                                    {isAccessible && (
                                      <span className="text-[8px] font-mono font-extrabold bg-emerald-500/15 text-emerald-400 px-1 py-0.2 rounded uppercase flex-shrink-0">
                                        {hasLiveApi ? "Synced" : (notionToken ? "Connected" : "Active")}
                                      </span>
                                    )}
                                  </div>
                                  <span className="text-[9px] font-mono text-[#585A60] group-hover/link:text-[#A0A0A0] transition-colors truncate">
                                    Database
                                  </span>
                                </div>
                              </button>

                              <a
                                href={link.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="opacity-0 group-hover/link:opacity-100 p-1.5 text-neutral-500 hover:text-white rounded transition-opacity"
                                title="Open database in Notion"
                              >
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Expandable Pages Section */}
              <div className="space-y-1.5 pb-2" id="pages-accordion-section">
                <button
                  type="button"
                  onClick={() => setIsPagesExpanded(!isPagesExpanded)}
                  className="w-full flex items-center justify-between p-1.5 rounded-lg bg-white/[0.02] hover:bg-[#202124] border border-white/[0.05] transition-all text-left cursor-pointer"
                >
                  <span className="text-[10px] font-mono font-bold text-[#F1F1F1] uppercase tracking-wider flex items-center gap-1.5">
                    <Globe className="w-3.5 h-3.5 text-[#FF8C32]" />
                    <span>{hasLiveApi ? "Notion Pages" : "Workspace Links"}</span>
                    <span className="text-[9px] bg-white/[0.08] text-[#A0A0A0] px-1.5 py-0.2 rounded font-mono tabular-nums">
                      {sortedRegistry.filter(l => l.type !== 'database').length}
                    </span>
                  </span>
                  {isPagesExpanded ? <ChevronDown className="w-3 h-3 text-[#A0A0A0]" /> : <ChevronRight className="w-3 h-3 text-[#A0A0A0]" />}
                </button>

                {isPagesExpanded && (
                  <div className="space-y-1 animate-fade-in">
                    {sortedRegistry.filter(l => l.type !== 'database').map(link => {
                      const existingDoc = allPages.find(p => p.url === link.url);
                      const isActive = isPresetActive(link);
                      const isLoading = loadingRegistryId === link.id;
                      const isAccessible = hasLiveApi ? true : (notionToken ? true : linkStatuses?.[link.id]?.status === 'public');
                      const isScanning = scanningIds.includes(link.id);

                      return (
                        <div key={link.id} className="flex flex-col space-y-1" id={`page-node-${link.id}`}>
                          <div
                            className={`group/link flex items-center justify-between p-2 rounded-lg transition-all border relative overflow-hidden ${
                              isActive 
                                ? "bg-[rgba(255,140,50,0.12)] border-[#FF8C32]/30 shadow-md" 
                                : isAccessible
                                  ? "bg-emerald-500/5 border-emerald-500/15 hover:bg-emerald-500/10"
                                  : existingDoc 
                                    ? "bg-white/[0.01] border-transparent hover:bg-[#292B2E]/60"
                                    : "bg-transparent border-transparent hover:bg-[#292B2E]/40"
                            }`}
                          >
                            {isScanning && (
                              <motion.div 
                                className="absolute inset-0 bg-gradient-to-r from-transparent via-[#FF8C32]/15 to-transparent pointer-events-none"
                                animate={{ x: ['-100%', '100%'] }}
                                transition={{ repeat: Infinity, duration: 1.5, ease: "linear" }}
                              />
                            )}

                            <button
                              type="button"
                              onClick={() => onLoadRegistryLink?.(link)}
                              disabled={isLoading}
                              className="flex-1 flex items-start gap-2 text-left truncate cursor-pointer disabled:opacity-50 z-10"
                              id={`btn-select-preset-${link.id}`}
                            >
                              {isLoading ? (
                                <Loader2 className="w-3.5 h-3.5 text-[#FF8C32] animate-spin mt-0.5 flex-shrink-0" />
                              ) : isActive ? (
                                isSyncing ? (
                                  <Loader2 className="w-3.5 h-3.5 text-[#FF8C32] animate-spin mt-0.5 flex-shrink-0" />
                                ) : (
                                  <BookOpen className="w-3.5 h-3.5 text-[#FF8C32] mt-0.5 flex-shrink-0" />
                                )
                              ) : (
                                <StatusDot 
                                  status={isScanning ? 'checking' : linkStatuses?.[link.id]?.status} 
                                  fallbackIcon={
                                    <Globe className="w-3.5 h-3.5 text-[#585A60] group-hover/link:text-[#FF8C32] transition-colors mt-0.5 flex-shrink-0" />
                                  }
                                />
                              )}

                              <div className="flex flex-col min-w-0 flex-1">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <span className={`truncate text-xs leading-tight ${
                                    isActive ? "font-bold text-[#F1F1F1]" : isAccessible ? "font-medium text-emerald-300 hover:text-emerald-200" : existingDoc ? "text-[#F1F1F1]/90 hover:text-white" : "text-[#A0A0A0] hover:text-[#F1F1F1]"
                                  }`}>
                                    {link.title}
                                  </span>
                                  {isAccessible && (
                                    <span className="text-[8px] font-mono font-extrabold bg-emerald-500/15 text-emerald-400 px-1 py-0.2 rounded uppercase flex-shrink-0">
                                      {hasLiveApi ? "Synced" : (notionToken ? "Connected" : "Active")}
                                    </span>
                                  )}
                                </div>
                                <span className="text-[9px] font-mono text-[#585A60] group-hover/link:text-[#A0A0A0] transition-colors truncate">
                                  {link.category}
                                </span>
                              </div>

                              {isActive && isSyncing && (
                                <span className="text-[8px] font-mono font-bold bg-[rgba(255,140,50,0.15)] text-[#FF8C32] px-1 py-0.5 rounded uppercase flex-shrink-0 mt-0.5">
                                  Syncing
                                </span>
                              )}
                            </button>

                            {/* Direct External Link to Notion */}
                            <a
                              href={link.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="opacity-0 group-hover/link:opacity-100 p-1.5 text-neutral-500 hover:text-white rounded transition-opacity"
                              title="Open page in Notion"
                            >
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          </div>

                          {/* Table of Contents headings nested directly beneath the active preset link */}
                          {isActive && headings.length > 0 && (
                            <div 
                              className="ml-3 pl-3.5 border-l border-white/10 border-dashed py-1.5 space-y-1 animate-fade-in"
                              id={`toc-submenu-${link.id}`}
                            >
                              <div className="text-[9px] font-mono uppercase tracking-wider text-neutral-500 select-none pb-1">
                                Table of Contents
                              </div>
                              
                              {headings.map((heading) => {
                                const isHeadingActive = activeHeadingId === heading.id;
                                const paddingLeft = 
                                  heading.level === 1 ? "pl-0" : 
                                  heading.level === 2 ? "pl-3" : "pl-5";

                                return (
                                  <button
                                    key={heading.id}
                                    onClick={() => onToCItemClick(heading.id)}
                                    className={`w-full text-left py-0.5 px-2 rounded text-[11px] transition-all duration-150 flex items-start gap-1 group/item ${paddingLeft} ${
                                      isHeadingActive
                                        ? "bg-white/5 text-[#FF8C32] font-medium translate-x-1"
                                        : "text-[#A0A0A0] hover:text-[#F1F1F1]"
                                    }`}
                                    id={`toc-submenu-item-${heading.id}`}
                                  >
                                    <Hash className={`w-2.5 h-2.5 mt-0.5 flex-shrink-0 transition-opacity ${
                                      isHeadingActive ? "opacity-100" : "opacity-0 group-hover/item:opacity-40"
                                    }`} />
                                    <span className="truncate leading-tight" title={heading.text}>
                                      {heading.text}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Render CUSTOM ADDED WORKSPACE LINKS */}
              {filteredCustomPages.map((doc) => {
                const isActive = activeDoc.id === doc.id;
                const statusObj = linkStatuses?.[doc.id];
                const isAccessible = statusObj?.status === 'public';
                const isPrivate = statusObj?.status === 'private';
                const isScanning = scanningIds.includes(doc.id);
                
                return (
                  <div key={doc.id} className="flex flex-col space-y-1" id={`page-node-${doc.id}`}>
                    <div 
                      className={`group/link flex items-center justify-between p-2 rounded-lg transition-all border relative overflow-hidden ${
                        isActive 
                          ? "bg-[rgba(255,140,50,0.12)] border-[#FF8C32]/30 shadow-md" 
                          : isAccessible
                            ? "bg-emerald-500/5 border-emerald-500/15 hover:bg-emerald-500/10"
                            : isPrivate
                              ? "bg-rose-500/5 border-rose-500/15 hover:bg-rose-500/10"
                              : "bg-transparent border-transparent hover:bg-[#292B2E]/40"
                      }`}
                    >
                      {/* Subtle sweeping gradient row-level loader if currently being checked */}
                      {isScanning && (
                        <motion.div 
                          className="absolute inset-0 bg-gradient-to-r from-transparent via-[#FF8C32]/15 to-transparent pointer-events-none"
                          animate={{ x: ['-100%', '100%'] }}
                          transition={{ repeat: Infinity, duration: 1.5, ease: "linear" }}
                        />
                      )}

                      <button
                        type="button"
                        onClick={() => setActiveDoc(doc)}
                        className="flex-1 flex items-start gap-2 text-left truncate cursor-pointer z-10"
                        id={`btn-select-custom-${doc.id}`}
                      >
                        {isActive ? (
                          isSyncing ? (
                            <Loader2 className="w-3.5 h-3.5 text-[#FF8C32] animate-spin mt-0.5 flex-shrink-0" />
                          ) : (
                            <BookOpen className="w-3.5 h-3.5 text-[#FF8C32] mt-0.5 flex-shrink-0" />
                          )
                        ) : (
                          <StatusDot 
                            status={isScanning ? 'checking' : statusObj?.status} 
                            fallbackIcon={
                              <Pin className="w-3 h-3 text-[#FF8C32]/75 -rotate-45 mt-1 flex-shrink-0 group-hover/link:text-[#FF8C32] transition-colors" />
                            } 
                          />
                        )}
                        
                        <div className="flex flex-col min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className={`truncate text-xs leading-tight ${
                              isActive 
                                ? "font-bold text-[#F1F1F1]" 
                                : isAccessible 
                                  ? "font-medium text-emerald-300 hover:text-emerald-200" 
                                  : isPrivate
                                    ? "text-rose-300/90 hover:text-rose-200"
                                    : "text-[#A0A0A0] hover:text-[#F1F1F1]"
                            }`}>
                              {doc.title}
                            </span>
                            {isAccessible && (
                              <span className="text-[8px] font-mono font-extrabold bg-emerald-500/15 text-emerald-400 px-1 py-0.2 rounded uppercase flex-shrink-0">
                                Active
                              </span>
                            )}
                            {isPrivate && (
                              <span className="text-[8px] font-mono font-extrabold bg-rose-500/15 text-rose-400 px-1 py-0.2 rounded uppercase flex-shrink-0">
                                Private
                              </span>
                            )}
                          </div>
                          <span className="text-[8px] font-mono text-[#585A60] group-hover/link:text-[#A0A0A0] truncate">
                            Custom Imported Link
                          </span>
                        </div>

                        {isActive && isSyncing && (
                          <span className="text-[8px] font-mono font-bold bg-[rgba(255,140,50,0.15)] text-[#FF8C32] px-1 py-0.5 rounded uppercase flex-shrink-0 mt-0.5">
                            Syncing
                          </span>
                        )}
                      </button>

                      {/* Delete Action and Link action */}
                      <div className="flex items-center gap-0.5 opacity-0 group-hover/link:opacity-100 transition-opacity">
                        {doc.url && (
                          <a
                            href={doc.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-1 text-neutral-500 hover:text-white rounded"
                            title="Open page in Notion"
                          >
                            <ExternalLink className="w-2.5 h-2.5" />
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (confirm(`Remove "${doc.title}" from library?`)) {
                              onDeletePage(doc.id);
                            }
                          }}
                          className="p-1 rounded hover:bg-red-500/10 text-neutral-500 hover:text-red-400 transition-all cursor-pointer"
                          title="Delete link"
                          id={`btn-delete-custom-${doc.id}`}
                        >
                          <Trash2 className="w-2.5 h-2.5" />
                        </button>
                      </div>
                    </div>

                    {/* Nested Table of Contents for Active Custom Page */}
                    {isActive && headings.length > 0 && (
                      <div 
                        className="ml-3 pl-3.5 border-l border-white/10 border-dashed py-1.5 space-y-1 animate-fade-in"
                        id={`toc-submenu-${doc.id}`}
                      >
                        <div className="text-[9px] font-mono uppercase tracking-wider text-neutral-500 select-none pb-1">
                          Table of Contents
                        </div>
                        
                        {headings.map((heading) => {
                          const isHeadingActive = activeHeadingId === heading.id;
                          const paddingLeft = 
                            heading.level === 1 ? "pl-0" : 
                            heading.level === 2 ? "pl-3" : "pl-5";

                          return (
                            <button
                              key={heading.id}
                              onClick={() => onToCItemClick(heading.id)}
                              className={`w-full text-left py-0.5 px-2 rounded text-[11px] transition-all duration-150 flex items-start gap-1 group/item ${paddingLeft} ${
                                isHeadingActive
                                  ? "bg-white/5 text-amber-400 font-medium translate-x-1"
                                  : "text-neutral-400 hover:text-neutral-200"
                              }`}
                              id={`toc-submenu-item-${heading.id}`}
                            >
                              <Hash className={`w-2.5 h-2.5 mt-0.5 flex-shrink-0 transition-opacity ${
                                isHeadingActive ? "opacity-100" : "opacity-0 group-hover/item:opacity-40"
                              }`} />
                              <span className="truncate leading-tight" title={heading.text}>
                                {heading.text}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </>
          )}
        </div>
      </div>

    </div>
  );
}
