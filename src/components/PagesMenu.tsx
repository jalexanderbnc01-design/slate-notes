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
  ExternalLink,
  Bookmark,
  X,
  Plus,
  RefreshCw,
  Settings,
  Clock,
  ChevronsLeft,
} from "lucide-react";
import { ReadingTheme, SavedDocument } from "../types";
import { extractHeadings } from "./TableOfContents";
import { PRESET_REGISTRY_LINKS, RegistryLink } from "../data/notionRegistry";
import { appDialog } from "../lib/appDialog";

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
  onCollapse?: () => void;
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

export default function PagesMenu({
  allPages,
  activeDoc,
  setActiveDoc,
  activeHeadingId,
  onToCItemClick,
  onDeletePage,
  onOpenImport,
  onOpenSettings,
  onCollapse,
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

  // Section expand/collapse state
  const [isNotionExpanded, setIsNotionExpanded] = useState(true);
  const [isPagesExpanded, setIsPagesExpanded] = useState(true);
  const [isDatabasesExpanded, setIsDatabasesExpanded] = useState(true);
  const [isFavoritesExpanded, setIsFavoritesExpanded] = useState(true);
  const [isRecentExpanded, setIsRecentExpanded] = useState(false);
  const [isGroupsExpanded, setIsGroupsExpanded] = useState(false);
  const [isLocalExpanded, setIsLocalExpanded] = useState(true);

  // Recent docs tracking (persisted to localStorage)
  const [recentDocIds, setRecentDocIds] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem("slate_recent_docs") || "[]"); }
    catch { return []; }
  });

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
          title,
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
      if (token) setConnectionError(err.message || "Failed to sync connections.");
    } finally {
      setIsFetchingConnections(false);
    }
  };

  // Sync token changes from localStorage or same-tab Settings updates
  useEffect(() => {
    const handleStorageChange = () => {
      const currentToken = localStorage.getItem("notion_integration_token") || "";
      if (currentToken !== notionToken) setNotionToken(currentToken);
      fetchConnections(currentToken);
    };
    window.addEventListener("storage", handleStorageChange);
    window.addEventListener("notion-token-updated", handleStorageChange);
    return () => {
      window.removeEventListener("storage", handleStorageChange);
      window.removeEventListener("notion-token-updated", handleStorageChange);
    };
  }, [notionToken]);

  // Initial load & 60-second background polling
  useEffect(() => {
    fetchConnections();
    const interval = setInterval(() => fetchConnections(), 60000);
    return () => clearInterval(interval);
  }, [notionToken]);

  // Extract headings whenever the active document changes
  useEffect(() => {
    setHeadings(extractHeadings(activeDoc.markdown));
  }, [activeDoc.markdown]);

  // Track recently viewed docs
  useEffect(() => {
    setRecentDocIds(prev => {
      const next = [activeDoc.id, ...prev.filter(id => id !== activeDoc.id)].slice(0, 8);
      localStorage.setItem("slate_recent_docs", JSON.stringify(next));
      return next;
    });
  }, [activeDoc.id]);

  const hasLiveApi = apiConnections && apiConnections.length > 0;
  const activeLinksSource = hasLiveApi ? apiConnections : PRESET_REGISTRY_LINKS;

  const getCustomPages = () => {
    return allPages.filter(doc => {
      const isPreset = activeLinksSource.some(link => link.url === doc.url);
      const isStarter = doc.id === "welcome-guide" || doc.id === "meditation-journal";
      return !isPreset && !isStarter;
    });
  };
  const customPages = getCustomPages();

  const filteredRegistry = activeLinksSource.filter(link => {
    if (!registrySearchTerm) return true;
    const term = registrySearchTerm.toLowerCase();
    return link.title.toLowerCase().includes(term) ||
      link.category.toLowerCase().includes(term) ||
      link.url.toLowerCase().includes(term);
  });

  const sortedRegistry = [...filteredRegistry].sort((a, b) => {
    const statusA = linkStatuses[a.id]?.status === "public" ? 1 : 0;
    const statusB = linkStatuses[b.id]?.status === "public" ? 1 : 0;
    if (statusA !== statusB) return statusB - statusA;
    return a.title.localeCompare(b.title);
  });

  const filteredCustomPages = customPages.filter(doc => {
    if (!registrySearchTerm) return true;
    const term = registrySearchTerm.toLowerCase();
    return doc.title.toLowerCase().includes(term) ||
      (doc.url && doc.url.toLowerCase().includes(term));
  });

  const readLaterPages = allPages.filter(p => {
    if (p.status !== 'read_later') return false;
    if (!registrySearchTerm) return true;
    const term = registrySearchTerm.toLowerCase();
    return p.title.toLowerCase().includes(term) || (p.url && p.url.toLowerCase().includes(term));
  });

  const recentPages = recentDocIds
    .map(id => allPages.find(p => p.id === id))
    .filter((p): p is SavedDocument => !!p && p.id !== activeDoc.id)
    .slice(0, 5);

  const isPresetActive = (link: RegistryLink) =>
    activeDoc.url === link.url || activeDoc.title === link.title;

  // Shared page row helper: renders action buttons on hover
  const renderPageActions = (actions: React.ReactNode) => (
    <div className="flex items-center gap-0.5 opacity-0 group-hover/link:opacity-100 transition-opacity flex-shrink-0">
      {actions}
    </div>
  );

  // Orange left accent for active doc
  const activeAccent = (
    <div className="absolute left-0 top-1 bottom-1 w-0.5 bg-[#FF9038] rounded-full" />
  );

  const notionPages = sortedRegistry.filter(l => l.type !== 'database');
  const notionDatabases = sortedRegistry.filter(l => l.type === 'database');

  return (
    <div className="flex flex-col h-full text-[#F2F2F3]" id="pages-navigation-menu">

      {/* ── 1. WORKSPACE HEADER ROW ── */}
      <div className="flex items-center h-[36px] px-3 border-b border-white/[0.06] shrink-0 select-none">
        <button
          onClick={() => onOpenSettings?.("connections")}
          className="flex-1 flex items-center gap-1.5 text-sm font-medium text-[#F2F2F3] hover:text-[#FF9038] transition-colors text-left min-w-0"
          title="Workspace settings"
        >
          <span className="truncate">Personal</span>
          <ChevronDown className="w-3 h-3 text-[#A1A1A6] flex-shrink-0" />
        </button>
        {onCollapse && (
          <button
            onClick={onCollapse}
            className="p-1 hover:bg-white/[0.08] rounded text-[#A1A1A6] hover:text-[#F2F2F3] transition-colors"
            title="Collapse Navigator"
            id="btn-navigator-collapse"
          >
            <ChevronsLeft className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* ── 2. SEARCH + ADD ROW ── */}
      <div className="flex items-center h-[36px] px-3 gap-2 border-b border-white/[0.06] shrink-0">
        <Search className="w-3.5 h-3.5 text-[#585A60] flex-shrink-0" />
        <input
          type="text"
          value={registrySearchTerm}
          onChange={e => setRegistrySearchTerm(e.target.value)}
          placeholder="Search documents..."
          className="flex-1 bg-transparent text-xs text-[#F2F2F3] placeholder-[#585A60] focus:outline-none min-w-0"
          id="sidebar-registry-search"
        />
        {registrySearchTerm && (
          <button
            onClick={() => setRegistrySearchTerm("")}
            className="text-[#A1A1A6] hover:text-[#F2F2F3] flex-shrink-0 transition-colors"
          >
            <X className="w-3 h-3" />
          </button>
        )}
        <button
          onClick={onOpenImport}
          className="text-[#A1A1A6] hover:text-[#FF9038] transition-colors flex-shrink-0"
          title="Import or add document"
          id="pages-menu-btn-import"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* ── 3. SCROLLABLE TREE ── */}
      <div
        className="flex-1 overflow-y-auto py-1 scrollbar-thin select-none"
        id="workspace-links-list"
      >

        {/* ── NOTION SECTION ── */}
        <div className="mb-0.5">
          <div className="flex items-center h-[28px] px-2 group/notion rounded-md hover:bg-[#262628] mx-1 cursor-pointer">
            <button
              onClick={() => setIsNotionExpanded(!isNotionExpanded)}
              className="flex-1 flex items-center gap-1 text-xs text-[#A1A1A6] hover:text-[#F2F2F3] transition-colors text-left min-w-0"
            >
              {isNotionExpanded
                ? <ChevronDown className="w-3 h-3 flex-shrink-0" />
                : <ChevronRight className="w-3 h-3 flex-shrink-0" />
              }
              <span className="font-medium truncate">Notion</span>
              <div className={`w-1.5 h-1.5 rounded-full ml-1.5 flex-shrink-0 transition-colors ${
                isFetchingConnections ? 'bg-amber-400 animate-pulse' :
                hasLiveApi ? 'bg-emerald-400' : 'bg-[#484A50]'
              }`} title={hasLiveApi ? 'Connected' : 'Offline'} />
            </button>
            <div className="flex items-center gap-0.5 opacity-0 group-hover/notion:opacity-100 transition-opacity">
              <button
                onClick={e => { e.stopPropagation(); fetchConnections(); }}
                disabled={isFetchingConnections}
                className="p-1 hover:bg-white/[0.08] rounded text-[#A1A1A6] hover:text-[#F2F2F3] transition-colors disabled:opacity-40"
                title="Refresh Notion"
                id="pages-menu-btn-sync-connections"
              >
                <RefreshCw className={`w-3 h-3 ${isFetchingConnections ? 'animate-spin text-amber-400' : ''}`} />
              </button>
              <button
                onClick={e => { e.stopPropagation(); onOpenSettings?.("connections"); }}
                className="p-1 hover:bg-white/[0.08] rounded text-[#A1A1A6] hover:text-[#F2F2F3] transition-colors"
                title="Manage Notion connection"
                id="pages-menu-btn-manage-connection"
              >
                <Settings className="w-3 h-3" />
              </button>
            </div>
          </div>

          {isNotionExpanded && (
            <>
              {connectionError && (
                <div className="mx-3 my-1 px-2 py-1 rounded text-[10px] text-rose-400 bg-rose-500/5 border border-rose-500/10 leading-tight">
                  {connectionError}
                </div>
              )}

              {/* Pages sub-section */}
              {notionPages.length > 0 && (
                <div>
                  <div
                    onClick={() => setIsPagesExpanded(!isPagesExpanded)}
                    className="flex items-center h-[28px] px-2 cursor-pointer hover:bg-[#262628] rounded-md mx-1 group/pages"
                    style={{ paddingLeft: 20 }}
                  >
                    <button className="flex-1 flex items-center gap-1 text-xs text-[#A1A1A6] hover:text-[#F2F2F3] text-left transition-colors">
                      {isPagesExpanded
                        ? <ChevronDown className="w-3 h-3 flex-shrink-0" />
                        : <ChevronRight className="w-3 h-3 flex-shrink-0" />
                      }
                      <span>Pages</span>
                      <span className="text-[#484A50] ml-1 text-[10px] tabular-nums">{notionPages.length}</span>
                    </button>
                  </div>

                  {isPagesExpanded && notionPages.map(link => {
                    const isActive = isPresetActive(link);
                    const isLoading = loadingRegistryId === link.id;
                    const isScanning = scanningIds.includes(link.id);

                    return (
                      <div key={link.id} id={`page-node-${link.id}`}>
                        <div
                          className={`relative flex items-center h-[28px] pr-2 rounded-md mx-1 group/link transition-colors cursor-pointer ${
                            isActive
                              ? 'bg-[#262628] text-[#F2F2F3]'
                              : 'text-[#A1A1A6] hover:bg-[#262628] hover:text-[#F2F2F3]'
                          }`}
                          style={{ paddingLeft: 34 }}
                        >
                          {isActive && activeAccent}
                          {isScanning && (
                            <motion.div
                              className="absolute inset-0 bg-gradient-to-r from-transparent via-[#FF9038]/10 to-transparent pointer-events-none rounded-md"
                              animate={{ x: ['-100%', '100%'] }}
                              transition={{ repeat: Infinity, duration: 1.5, ease: "linear" }}
                            />
                          )}
                          <button
                            onClick={() => onLoadRegistryLink?.(link)}
                            disabled={isLoading}
                            className="flex-1 flex items-center gap-1.5 text-left truncate text-xs disabled:opacity-50 min-w-0"
                            id={`btn-select-preset-${link.id}`}
                            title={link.title}
                          >
                            {isLoading ? (
                              <Loader2 className="w-3.5 h-3.5 text-[#FF9038] animate-spin flex-shrink-0" />
                            ) : isActive ? (
                              isSyncing
                                ? <Loader2 className="w-3.5 h-3.5 text-[#FF9038] animate-spin flex-shrink-0" />
                                : <BookOpen className="w-3.5 h-3.5 text-[#FF9038] flex-shrink-0" />
                            ) : (
                              <FileText className="w-3.5 h-3.5 flex-shrink-0" />
                            )}
                            <span className="truncate">{link.title}</span>
                          </button>
                          {renderPageActions(
                            <a
                              href={link.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={e => e.stopPropagation()}
                              className="p-1 text-[#484A50] hover:text-[#F2F2F3] rounded transition-colors"
                              title="Open in Notion"
                            >
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        </div>

                        {/* ToC under active preset page */}
                        {isActive && headings.length > 0 && (
                          <div
                            className="pb-1 border-l border-white/[0.06] ml-[42px] pl-2"
                            id={`toc-submenu-${link.id}`}
                          >
                            {headings.map(heading => {
                              const isHeadingActive = activeHeadingId === heading.id;
                              return (
                                <button
                                  key={heading.id}
                                  onClick={() => onToCItemClick(heading.id)}
                                  style={{ paddingLeft: (heading.level - 1) * 10 }}
                                  className={`w-full flex items-center gap-1 h-[22px] pr-2 text-left text-[11px] rounded transition-colors ${
                                    isHeadingActive ? 'text-[#FF9038]' : 'text-[#484A50] hover:text-[#A1A1A6]'
                                  }`}
                                  id={`toc-submenu-item-${heading.id}`}
                                  title={heading.text}
                                >
                                  <Hash className="w-2.5 h-2.5 flex-shrink-0 opacity-50" />
                                  <span className="truncate">{heading.text}</span>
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

              {/* Databases sub-section */}
              {notionDatabases.length > 0 && (
                <div>
                  <div
                    onClick={() => setIsDatabasesExpanded(!isDatabasesExpanded)}
                    className="flex items-center h-[28px] px-2 cursor-pointer hover:bg-[#262628] rounded-md mx-1"
                    style={{ paddingLeft: 20 }}
                  >
                    <button className="flex-1 flex items-center gap-1 text-xs text-[#A1A1A6] hover:text-[#F2F2F3] text-left transition-colors">
                      {isDatabasesExpanded
                        ? <ChevronDown className="w-3 h-3 flex-shrink-0" />
                        : <ChevronRight className="w-3 h-3 flex-shrink-0" />
                      }
                      <span>Databases</span>
                      <span className="text-[#484A50] ml-1 text-[10px] tabular-nums">{notionDatabases.length}</span>
                    </button>
                  </div>

                  {isDatabasesExpanded && notionDatabases.map(link => {
                    const isActive = isPresetActive(link);
                    const isLoading = loadingRegistryId === link.id;
                    const isScanning = scanningIds.includes(link.id);

                    return (
                      <div key={link.id} id={`page-node-db-${link.id}`}>
                        <div
                          className={`relative flex items-center h-[28px] pr-2 rounded-md mx-1 group/link transition-colors cursor-pointer ${
                            isActive
                              ? 'bg-[#262628] text-[#F2F2F3]'
                              : 'text-[#A1A1A6] hover:bg-[#262628] hover:text-[#F2F2F3]'
                          }`}
                          style={{ paddingLeft: 34 }}
                        >
                          {isActive && activeAccent}
                          {isScanning && (
                            <motion.div
                              className="absolute inset-0 bg-gradient-to-r from-transparent via-[#FF9038]/10 to-transparent pointer-events-none rounded-md"
                              animate={{ x: ['-100%', '100%'] }}
                              transition={{ repeat: Infinity, duration: 1.5, ease: "linear" }}
                            />
                          )}
                          <button
                            onClick={() => onLoadRegistryLink?.(link)}
                            disabled={isLoading}
                            className="flex-1 flex items-center gap-1.5 text-left truncate text-xs disabled:opacity-50 min-w-0"
                            id={`btn-select-preset-${link.id}`}
                            title={link.title}
                          >
                            {isLoading
                              ? <Loader2 className="w-3.5 h-3.5 text-[#FF9038] animate-spin flex-shrink-0" />
                              : isActive
                                ? <BookOpen className="w-3.5 h-3.5 text-[#FF9038] flex-shrink-0" />
                                : <Database className="w-3.5 h-3.5 flex-shrink-0" />
                            }
                            <span className="truncate">{link.title}</span>
                          </button>
                          {renderPageActions(
                            <a
                              href={link.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={e => e.stopPropagation()}
                              className="p-1 text-[#484A50] hover:text-[#F2F2F3] rounded transition-colors"
                              title="Open database in Notion"
                            >
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Empty Notion state */}
              {notionPages.length === 0 && notionDatabases.length === 0 && (
                <div style={{ paddingLeft: 32 }} className="py-1">
                  <button
                    onClick={() => onOpenSettings?.("connections")}
                    className="text-[10px] text-[#484A50] hover:text-[#A1A1A6] transition-colors"
                  >
                    Connect Notion workspace
                  </button>
                </div>
              )}
            </>
          )}
        </div>

        {/* ── CUSTOM GROUPS SECTION ── */}
        <div className="mb-0.5">
          <div className="flex items-center h-[28px] px-2 group/groups rounded-md hover:bg-[#262628] mx-1">
            <button
              onClick={() => setIsGroupsExpanded(!isGroupsExpanded)}
              className="flex-1 flex items-center gap-1 text-xs text-[#A1A1A6] hover:text-[#F2F2F3] transition-colors text-left min-w-0"
            >
              {isGroupsExpanded
                ? <ChevronDown className="w-3 h-3 flex-shrink-0" />
                : <ChevronRight className="w-3 h-3 flex-shrink-0" />
              }
              <span className="font-medium">Custom Groups</span>
            </button>
            <button
              onClick={e => { e.stopPropagation(); onOpenImport(); }}
              className="opacity-0 group-hover/groups:opacity-100 p-1 hover:bg-white/[0.08] rounded text-[#A1A1A6] hover:text-[#FF9038] transition-all"
              title="Create group"
            >
              <Plus className="w-3 h-3" />
            </button>
          </div>
          {/* Groups are empty — no explanatory text */}
        </div>

        {/* ── FAVORITES SECTION ── */}
        <div className="mb-0.5">
          <div className="flex items-center h-[28px] px-2 group/fav rounded-md hover:bg-[#262628] mx-1">
            <button
              onClick={() => setIsFavoritesExpanded(!isFavoritesExpanded)}
              className="flex-1 flex items-center gap-1 text-xs text-[#A1A1A6] hover:text-[#F2F2F3] transition-colors text-left min-w-0"
            >
              {isFavoritesExpanded
                ? <ChevronDown className="w-3 h-3 flex-shrink-0" />
                : <ChevronRight className="w-3 h-3 flex-shrink-0" />
              }
              <span className="font-medium">Favorites</span>
              {readLaterPages.length > 0 && (
                <span className="text-[#484A50] ml-1 text-[10px] tabular-nums">{readLaterPages.length}</span>
              )}
            </button>
          </div>

          {isFavoritesExpanded && readLaterPages.map(doc => {
            const isActive = activeDoc.id === doc.id;
            const isScanning = scanningIds.includes(doc.id);
            return (
              <div key={`fav-${doc.id}`} style={{ paddingLeft: 14 }} id={`read-later-node-${doc.id}`}>
                <div
                  className={`relative flex items-center h-[28px] pr-2 rounded-md mx-1 group/link cursor-pointer transition-colors ${
                    isActive
                      ? 'bg-[#262628] text-[#F2F2F3]'
                      : 'text-[#A1A1A6] hover:bg-[#262628] hover:text-[#F2F2F3]'
                  }`}
                >
                  {isActive && activeAccent}
                  {isScanning && (
                    <motion.div
                      className="absolute inset-0 bg-gradient-to-r from-transparent via-[#FF9038]/10 to-transparent pointer-events-none rounded-md"
                      animate={{ x: ['-100%', '100%'] }}
                      transition={{ repeat: Infinity, duration: 1.5, ease: "linear" }}
                    />
                  )}
                  <button
                    onClick={() => { setActiveDoc(doc); if (setShowDashboard) setShowDashboard(false); }}
                    className="flex-1 flex items-center gap-1.5 text-left truncate text-xs pl-2 min-w-0"
                    id={`btn-select-readlater-${doc.id}`}
                    title={doc.title}
                  >
                    <Bookmark className={`w-3.5 h-3.5 flex-shrink-0 ${isActive ? 'text-[#FF9038] fill-current' : ''}`} />
                    <span className="truncate">{doc.title}</span>
                  </button>
                  {renderPageActions(
                    <button
                      onClick={e => { e.stopPropagation(); onToggleReadLater?.(doc); }}
                      className="p-1 text-[#484A50] hover:text-[#F2F2F3] rounded transition-colors"
                      title="Remove from Favorites"
                      id={`btn-remove-readlater-${doc.id}`}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* ── RECENT SECTION ── */}
        <div className="mb-0.5">
          <div
            onClick={() => setIsRecentExpanded(!isRecentExpanded)}
            className="flex items-center h-[28px] px-2 rounded-md hover:bg-[#262628] mx-1 cursor-pointer"
          >
            <button className="flex-1 flex items-center gap-1 text-xs text-[#A1A1A6] hover:text-[#F2F2F3] transition-colors text-left min-w-0">
              {isRecentExpanded
                ? <ChevronDown className="w-3 h-3 flex-shrink-0" />
                : <ChevronRight className="w-3 h-3 flex-shrink-0" />
              }
              <span className="font-medium">Recent</span>
            </button>
          </div>

          {isRecentExpanded && (
            <>
              {recentPages.length === 0 && (
                <div style={{ paddingLeft: 28 }} className="py-1 text-[10px] text-[#484A50]">
                  No recent documents
                </div>
              )}
              {recentPages.map(doc => {
                const isActive = activeDoc.id === doc.id;
                return (
                  <div key={`recent-${doc.id}`} style={{ paddingLeft: 14 }}>
                    <div
                      className={`relative flex items-center h-[28px] pr-2 rounded-md mx-1 group/link cursor-pointer transition-colors ${
                        isActive
                          ? 'bg-[#262628] text-[#F2F2F3]'
                          : 'text-[#A1A1A6] hover:bg-[#262628] hover:text-[#F2F2F3]'
                      }`}
                    >
                      {isActive && activeAccent}
                      <button
                        onClick={() => { setActiveDoc(doc); if (setShowDashboard) setShowDashboard(false); }}
                        className="flex-1 flex items-center gap-1.5 text-left truncate text-xs pl-2 min-w-0"
                        title={doc.title}
                      >
                        <Clock className="w-3.5 h-3.5 flex-shrink-0" />
                        <span className="truncate">{doc.title}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </>
          )}
        </div>

        {/* ── LOCAL DOCUMENTS SECTION ── */}
        {(filteredCustomPages.length > 0 || registrySearchTerm) && (
          <div className="mb-0.5">
            <div className="flex items-center h-[28px] px-2 group/local rounded-md hover:bg-[#262628] mx-1">
              <button
                onClick={() => setIsLocalExpanded(!isLocalExpanded)}
                className="flex-1 flex items-center gap-1 text-xs text-[#A1A1A6] hover:text-[#F2F2F3] transition-colors text-left min-w-0"
              >
                {isLocalExpanded
                  ? <ChevronDown className="w-3 h-3 flex-shrink-0" />
                  : <ChevronRight className="w-3 h-3 flex-shrink-0" />
                }
                <span className="font-medium">Local Documents</span>
                {filteredCustomPages.length > 0 && (
                  <span className="text-[#484A50] ml-1 text-[10px] tabular-nums">{filteredCustomPages.length}</span>
                )}
              </button>
              <button
                onClick={e => { e.stopPropagation(); onOpenImport(); }}
                className="opacity-0 group-hover/local:opacity-100 p-1 hover:bg-white/[0.08] rounded text-[#A1A1A6] hover:text-[#FF9038] transition-all"
                title="Import document"
              >
                <Plus className="w-3 h-3" />
              </button>
            </div>

            {isLocalExpanded && filteredCustomPages.map(doc => {
              const isActive = activeDoc.id === doc.id;
              const isScanning = scanningIds.includes(doc.id);

              return (
                <div key={doc.id} style={{ paddingLeft: 14 }} id={`page-node-${doc.id}`}>
                  <div
                    className={`relative flex items-center h-[28px] pr-2 rounded-md mx-1 group/link cursor-pointer transition-colors ${
                      isActive
                        ? 'bg-[#262628] text-[#F2F2F3]'
                        : 'text-[#A1A1A6] hover:bg-[#262628] hover:text-[#F2F2F3]'
                    }`}
                  >
                    {isActive && activeAccent}
                    {isScanning && (
                      <motion.div
                        className="absolute inset-0 bg-gradient-to-r from-transparent via-[#FF9038]/10 to-transparent pointer-events-none rounded-md"
                        animate={{ x: ['-100%', '100%'] }}
                        transition={{ repeat: Infinity, duration: 1.5, ease: "linear" }}
                      />
                    )}
                    <button
                      onClick={() => { setActiveDoc(doc); if (setShowDashboard) setShowDashboard(false); }}
                      className="flex-1 flex items-center gap-1.5 text-left truncate text-xs pl-2 min-w-0"
                      id={`btn-select-custom-${doc.id}`}
                      title={doc.title}
                    >
                      {isActive
                        ? isSyncing
                          ? <Loader2 className="w-3.5 h-3.5 text-[#FF9038] animate-spin flex-shrink-0" />
                          : <BookOpen className="w-3.5 h-3.5 text-[#FF9038] flex-shrink-0" />
                        : <FileText className="w-3.5 h-3.5 flex-shrink-0" />
                      }
                      <span className="truncate">{doc.title}</span>
                    </button>
                    {renderPageActions(
                      <>
                        {doc.url && (
                          <a
                            href={doc.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-1 text-[#484A50] hover:text-[#F2F2F3] rounded transition-colors"
                            title="Open in Notion"
                          >
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                        <button
                          onClick={e => {
                            e.stopPropagation();
                            void appDialog
                              .confirm({
                                title: `Remove "${doc.title}" from the library?`,
                                message: "This removes the saved link only. The original page is not changed.",
                                confirmLabel: "Remove",
                                tone: "danger",
                              })
                              .then(ok => { if (ok) onDeletePage(doc.id); });
                          }}
                          className="p-1 text-[#484A50] hover:text-rose-400 rounded transition-colors"
                          title="Remove document"
                          id={`btn-delete-custom-${doc.id}`}
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </>
                    )}
                  </div>

                  {/* ToC under active custom page */}
                  {isActive && headings.length > 0 && (
                    <div
                      className="pb-1 border-l border-white/[0.06] ml-[28px] pl-2"
                      id={`toc-submenu-${doc.id}`}
                    >
                      {headings.map(heading => {
                        const isHeadingActive = activeHeadingId === heading.id;
                        return (
                          <button
                            key={heading.id}
                            onClick={() => onToCItemClick(heading.id)}
                            style={{ paddingLeft: (heading.level - 1) * 10 }}
                            className={`w-full flex items-center gap-1 h-[22px] pr-2 text-left text-[11px] rounded transition-colors ${
                              isHeadingActive ? 'text-[#FF9038]' : 'text-[#484A50] hover:text-[#A1A1A6]'
                            }`}
                            id={`toc-submenu-item-${heading.id}`}
                            title={heading.text}
                          >
                            <Hash className="w-2.5 h-2.5 flex-shrink-0 opacity-50" />
                            <span className="truncate">{heading.text}</span>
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

        {/* Search: no results */}
        {registrySearchTerm && notionPages.length === 0 && notionDatabases.length === 0 && filteredCustomPages.length === 0 && readLaterPages.length === 0 && (
          <div className="px-4 py-6 text-center text-xs text-[#484A50]">
            No results for &ldquo;{registrySearchTerm}&rdquo;
          </div>
        )}

      </div>
    </div>
  );
}
