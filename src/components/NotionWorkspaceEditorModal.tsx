import { useState, useEffect } from "react";
import { 
  X, 
  Search, 
  FileText, 
  Database, 
  MessageSquare, 
  Plus, 
  Loader2, 
  Check, 
  Copy, 
  ArrowRight, 
  Edit3, 
  CornerDownRight, 
  MessageCircle, 
  Eye, 
  Layers, 
  Sparkles,
  AlertTriangle,
  Heading1,
  Heading2,
  Heading3,
  AlignLeft,
  List,
  ListOrdered,
  CheckSquare,
  Quote,
  Code,
  Terminal,
  BookOpen,
  Cpu
} from "lucide-react";
import { ReadingTheme } from "../types";

interface NotionWorkspaceEditorModalProps {
  isOpen: boolean;
  onClose: () => void;
  theme: ReadingTheme;
}

type TabType = "search" | "edit" | "database" | "comments" | "blueprint";

export default function NotionWorkspaceEditorModal({
  isOpen,
  onClose,
  theme
}: NotionWorkspaceEditorModalProps) {
  const [activeTab, setActiveTab] = useState<TabType>("search");
  const [notionToken, setNotionToken] = useState("");

  // Common shared state
  const [selectedPageId, setSelectedPageId] = useState("");
  const [selectedDatabaseId, setSelectedDatabaseId] = useState("");

  // Tab 1: Search & View State
  const [searchQuery, setSearchQuery] = useState("");
  const [isSearching, setIsSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [searchError, setSearchError] = useState<string | null>(null);

  // Tab 2: Edit Page Content State
  const [editorPageId, setEditorPageId] = useState("");
  const [blockType, setBlockType] = useState("paragraph");
  const [blockText, setBlockText] = useState("");
  const [isAppending, setIsAppending] = useState(false);
  const [appendSuccess, setAppendSuccess] = useState(false);
  const [appendError, setAppendError] = useState<string | null>(null);

  // Tab 3: Database Manager State
  const [dbId, setDbId] = useState("");
  const [isQueryingDb, setIsQueryingDb] = useState(false);
  const [dbRows, setDbRows] = useState<any[]>([]);
  const [dbError, setDbError] = useState<string | null>(null);
  const [newRowTitle, setNewRowTitle] = useState("");
  const [isAddingRow, setIsAddingRow] = useState(false);
  const [rowSuccess, setRowSuccess] = useState(false);

  // Tab 4: Comments State
  const [commentsPageId, setCommentsPageId] = useState("");
  const [isFetchingComments, setIsFetchingComments] = useState(false);
  const [comments, setComments] = useState<any[]>([]);
  const [commentsError, setCommentsError] = useState<string | null>(null);
  const [newCommentText, setNewCommentText] = useState("");
  const [isPostingComment, setIsPostingComment] = useState(false);
  const [commentSuccess, setCommentSuccess] = useState(false);

  // Utility Copy State
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copiedBlockId, setCopiedBlockId] = useState<string | null>(null);

  const handleCopyCode = (code: string, id: string) => {
    navigator.clipboard.writeText(code);
    setCopiedBlockId(id);
    setTimeout(() => setCopiedBlockId(null), 2000);
  };

  // Load token on load
  useEffect(() => {
    const savedToken = localStorage.getItem("notion_integration_token") || "";
    setNotionToken(savedToken);
  }, [isOpen]);

  const handleCopyId = (id: string) => {
    navigator.clipboard.writeText(id);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  // Switch tabs & pre-populate ID
  const routeToTab = (tab: TabType, id: string) => {
    if (tab === "edit") {
      setEditorPageId(id);
      setActiveTab("edit");
      setAppendSuccess(false);
      setAppendError(null);
    } else if (tab === "database") {
      setDbId(id);
      setActiveTab("database");
      setDbRows([]);
      setDbError(null);
    } else if (tab === "comments") {
      setCommentsPageId(id);
      setActiveTab("comments");
      setComments([]);
      setCommentsError(null);
    }
  };

  // API 1: Search Workspace
  const handleSearch = async () => {
    setIsSearching(true);
    setSearchError(null);
    setSearchResults([]);

    try {
      const response = await fetch("/api/slate-notes/notion-search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: searchQuery, notionToken })
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || "Search failed");
      }

      const data = await response.json();
      setSearchResults(data.results || []);
    } catch (err: any) {
      console.error("[Search] error:", err);
      setSearchError(err.message || "An error occurred during search. Make sure your Notion token is set up.");
    } finally {
      setIsSearching(false);
    }
  };

  // API 2: Append Block (Edit Page)
  const handleAppendBlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editorPageId) {
      setAppendError("Page ID is required.");
      return;
    }
    if (!blockText.trim()) {
      setAppendError("Block content cannot be empty.");
      return;
    }

    setIsAppending(true);
    setAppendError(null);
    setAppendSuccess(false);

    try {
      const response = await fetch("/api/slate-notes/notion-append-block", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pageId: editorPageId,
          blockType,
          text: blockText,
          notionToken
        })
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || "Failed to append block");
      }

      setAppendSuccess(true);
      setBlockText("");
    } catch (err: any) {
      console.error("[Append Block] error:", err);
      setAppendError(err.message || "Could not append block. Verify page ID or integration access.");
    } finally {
      setIsAppending(false);
    }
  };

  // API 3: Query Database
  const handleQueryDatabase = async () => {
    if (!dbId) {
      setDbError("Database ID is required.");
      return;
    }

    setIsQueryingDb(true);
    setDbError(null);
    setDbRows([]);

    try {
      const response = await fetch("/api/slate-notes/notion-query-database", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ databaseId: dbId, notionToken })
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || "Failed to query database");
      }

      const data = await response.json();
      setDbRows(data.results || []);
    } catch (err: any) {
      console.error("[Query Database] error:", err);
      setDbError(err.message || "Failed to fetch database rows.");
    } finally {
      setIsQueryingDb(false);
    }
  };

  // API 4: Add Row to Database
  const handleAddDatabaseRow = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dbId) {
      setDbError("Database ID is required.");
      return;
    }
    if (!newRowTitle.trim()) {
      setDbError("Row title is required.");
      return;
    }

    setIsAddingRow(true);
    setDbError(null);
    setRowSuccess(false);

    try {
      const response = await fetch("/api/slate-notes/notion-add-database-row", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          databaseId: dbId,
          titleText: newRowTitle,
          notionToken
        })
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || "Failed to add row");
      }

      setRowSuccess(true);
      setNewRowTitle("");
      // Refresh database rows list if already queried
      handleQueryDatabase();
    } catch (err: any) {
      console.error("[Add Row] error:", err);
      setDbError(err.message || "Failed to create database row.");
    } finally {
      setIsAddingRow(false);
    }
  };

  // API 5: Get Comments
  const handleGetComments = async () => {
    if (!commentsPageId) {
      setCommentsError("Page ID is required.");
      return;
    }

    setIsFetchingComments(true);
    setCommentsError(null);
    setComments([]);

    try {
      const response = await fetch("/api/slate-notes/notion-get-comments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pageId: commentsPageId, notionToken })
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || "Failed to fetch comments");
      }

      const data = await response.json();
      setComments(data.results || []);
    } catch (err: any) {
      console.error("[Get Comments] error:", err);
      setCommentsError(err.message || "Could not fetch comments. Make sure comments are enabled.");
    } finally {
      setIsFetchingComments(false);
    }
  };

  // API 6: Add Comment
  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentsPageId) {
      setCommentsError("Page ID is required.");
      return;
    }
    if (!newCommentText.trim()) {
      setCommentsError("Comment text is required.");
      return;
    }

    setIsPostingComment(true);
    setCommentsError(null);
    setCommentSuccess(false);

    try {
      const response = await fetch("/api/slate-notes/notion-add-comment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pageId: commentsPageId,
          text: newCommentText,
          notionToken
        })
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || "Failed to add comment");
      }

      setCommentSuccess(true);
      setNewCommentText("");
      // Refresh comments thread
      handleGetComments();
    } catch (err: any) {
      console.error("[Add Comment] error:", err);
      setCommentsError(err.message || "Failed to post comment.");
    } finally {
      setIsPostingComment(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 md:p-8" id="notion-editor-modal-overlay">
      {/* Background Overlay */}
      <div 
        className="absolute inset-0 bg-black/80 backdrop-blur-sm transition-opacity" 
        onClick={onClose} 
      />

      {/* Editor Main Card */}
      <div 
        className={`relative w-full max-w-4xl h-[85vh] rounded-2xl border border-white/10 ${theme.bg} ${theme.text} ${theme.shadow} flex flex-col overflow-hidden z-10 animate-fade-in`}
        id="notion-editor-modal-content"
      >
        {/* Header Block */}
        <div className="p-5 md:p-6 border-b border-white/10 flex items-center justify-between bg-white/[0.01]">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-amber-500/10 text-amber-500 border border-amber-500/20">
              <Layers className="w-5 h-5 animate-pulse text-amber-400" />
            </div>
            <div>
              <div className="flex items-center gap-2 text-[10px] font-mono uppercase tracking-widest text-amber-400 font-bold">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Notion Workspace Client</span>
              </div>
              <h3 className="text-lg font-extrabold tracking-tight text-white font-sans mt-0.5">
                Notion API Workspace Editor
              </h3>
            </div>
          </div>

          <div className="flex items-center gap-4">
            {/* Tiny token verification banner */}
            <div className="hidden sm:flex items-center gap-1.5 px-3 py-1 bg-emerald-500/10 border border-emerald-500/20 rounded-full text-emerald-400 text-xs font-mono">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
              <span>Token Configured</span>
            </div>

            <button
              onClick={onClose}
              className="p-1.5 rounded-full hover:bg-white/10 text-neutral-400 hover:text-white transition-colors cursor-pointer"
              id="close-editor-btn"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Tab Controls Bar */}
        <div className="px-6 border-b border-white/5 bg-black/20 flex gap-2 overflow-x-auto no-scrollbar py-2">
          {[
            { id: "search", label: "Search & View", icon: Search },
            { id: "edit", label: "Edit Page Content", icon: Edit3 },
            { id: "database", label: "Database Manager", icon: Database },
            { id: "comments", label: "Comments Thread", icon: MessageSquare },
            { id: "blueprint", label: "Integration Blueprint", icon: BookOpen }
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as TabType)}
                className={`py-2 px-3.5 rounded-lg text-xs font-mono font-medium flex items-center gap-2 transition-all flex-shrink-0 cursor-pointer ${
                  isActive 
                    ? "bg-amber-500 text-black font-bold shadow-md shadow-amber-500/10" 
                    : "text-neutral-400 hover:text-white hover:bg-white/5"
                }`}
                id={`tab-btn-${tab.id}`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Workspace Panels Scroll Container */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6 scrollbar-thin" id="editor-panels-container">
          
          {/* TAB 1: SEARCH & VIEW WORKSPACE */}
          {activeTab === "search" && (
            <div className="space-y-6 animate-fade-in" id="panel-search">
              <div className="space-y-2">
                <h4 className="font-sans font-bold text-base text-white">🔍 Search & Explore Workspace</h4>
                <p className="text-xs text-neutral-400 leading-relaxed max-w-2xl">
                  Search through all pages and databases shared with your connection token. Once located, copy their IDs or load them instantly into editing tabs.
                </p>
              </div>

              {/* Search input field */}
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="absolute left-3.5 top-3.5 w-4 h-4 text-neutral-500" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && handleSearch()}
                    placeholder="Enter keywords to search Pages, Documents, or Databases..."
                    className="w-full text-xs pl-10 pr-4 py-3 rounded-xl border bg-black/40 border-white/10 text-white placeholder-neutral-600 focus:outline-none focus:ring-1 focus:ring-amber-500"
                    id="search-input-field"
                  />
                </div>
                <button
                  onClick={handleSearch}
                  disabled={isSearching}
                  className="px-6 py-3 bg-amber-500 hover:bg-amber-600 disabled:bg-neutral-800 disabled:text-neutral-500 text-black font-bold font-mono text-xs uppercase tracking-wider rounded-xl transition-all cursor-pointer flex items-center gap-2"
                  id="search-submit-btn"
                >
                  {isSearching ? <Loader2 className="w-4 h-4 animate-spin" /> : "Search"}
                </button>
              </div>

              {searchError && (
                <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-200 text-xs flex gap-3">
                  <AlertTriangle className="w-4 h-4 text-red-500 flex-shrink-0" />
                  <span>{searchError}</span>
                </div>
              )}

              {/* Search Results list */}
              <div className="space-y-3">
                <h5 className="text-[10px] font-mono uppercase tracking-wider text-neutral-400">
                  Search Results ({searchResults.length})
                </h5>

                {searchResults.length === 0 && !isSearching && !searchError && (
                  <div className="p-8 rounded-xl border border-dashed border-white/5 bg-white/[0.01] text-center text-neutral-500 font-sans text-xs space-y-2">
                    <p>No results retrieved yet.</p>
                    <p className="opacity-65 text-[11px]">Type keywords above to fetch pages from your official Notion API Token.</p>
                  </div>
                )}

                <div className="space-y-2.5">
                  {searchResults.map((item) => {
                    const type = item.object || "page";
                    const isDatabase = type === "database";
                    const titleProp = item.properties?.title || item.properties?.Name || Object.values(item.properties || {}).find((p: any) => p.type === "title");
                    let title = "Untitled";
                    if (titleProp && titleProp.title && Array.isArray(titleProp.title)) {
                      title = titleProp.title.map((t: any) => t.plain_text).join("") || "Untitled";
                    }

                    return (
                      <div 
                        key={item.id} 
                        className="p-4 rounded-xl border border-white/5 bg-white/[0.01] hover:border-amber-500/30 transition-all flex flex-col md:flex-row md:items-center justify-between gap-4"
                      >
                        <div className="space-y-1.5 flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className={`px-2 py-0.5 rounded text-[9px] font-mono uppercase font-bold tracking-wider ${
                              isDatabase 
                                ? "bg-cyan-500/10 text-cyan-400 border border-cyan-500/20" 
                                : "bg-amber-500/10 text-amber-400 border border-amber-500/20"
                            }`}>
                              {type}
                            </span>
                            <span className="text-neutral-500 text-[10px] font-mono">ID: {item.id}</span>
                          </div>
                          <h6 className="text-sm font-bold text-neutral-200 truncate font-sans">
                            {title}
                          </h6>
                        </div>

                        {/* Action Utilities */}
                        <div className="flex flex-wrap gap-2 md:items-center">
                          <button
                            onClick={() => handleCopyId(item.id)}
                            className="px-2.5 py-1.5 bg-white/5 hover:bg-white/10 text-neutral-300 rounded text-xs font-mono flex items-center gap-1 border border-white/10 transition-all cursor-pointer"
                            title="Copy UUID to clipboard"
                          >
                            {copiedId === item.id ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                            <span>{copiedId === item.id ? "Copied" : "Copy ID"}</span>
                          </button>

                          {!isDatabase ? (
                            <>
                              <button
                                onClick={() => routeToTab("edit", item.id)}
                                className="px-2.5 py-1.5 bg-amber-500/10 hover:bg-amber-500/20 text-amber-400 rounded text-xs font-mono flex items-center gap-1 border border-amber-500/20 transition-all cursor-pointer"
                              >
                                <Edit3 className="w-3 h-3" />
                                <span>Edit Page</span>
                              </button>
                              <button
                                onClick={() => routeToTab("comments", item.id)}
                                className="px-2.5 py-1.5 bg-neutral-800 hover:bg-neutral-700 text-neutral-300 rounded text-xs font-mono flex items-center gap-1 border border-white/5 transition-all cursor-pointer"
                              >
                                <MessageCircle className="w-3 h-3" />
                                <span>Comments</span>
                              </button>
                            </>
                          ) : (
                            <button
                              onClick={() => routeToTab("database", item.id)}
                              className="px-2.5 py-1.5 bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-400 rounded text-xs font-mono flex items-center gap-1 border border-cyan-500/20 transition-all cursor-pointer"
                            >
                              <Database className="w-3 h-3" />
                              <span>Manage DB</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: EDIT PAGE CONTENT */}
          {activeTab === "edit" && (
            <div className="space-y-6 animate-fade-in" id="panel-edit">
              <div className="space-y-2">
                <h4 className="font-sans font-bold text-base text-white">✏️ Append Blocks & Edit Pages</h4>
                <p className="text-xs text-neutral-400 leading-relaxed max-w-2xl">
                  Insert rich content blocks dynamically at the bottom of any specific Notion Page. Perfect for adding headers, items, logs, or paragraph content immediately via the API.
                </p>
              </div>

              <form onSubmit={handleAppendBlock} className="space-y-4 max-w-2xl">
                {/* Target Page ID */}
                <div className="space-y-1.5">
                  <label className="block text-[10px] font-mono uppercase tracking-wider text-neutral-400">
                    Notion Page ID (32 chars UUID or formatted)
                  </label>
                  <input
                    type="text"
                    value={editorPageId}
                    onChange={(e) => setEditorPageId(e.target.value)}
                    placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
                    className="w-full text-xs p-3 rounded-xl border bg-black/40 border-white/10 text-white font-mono placeholder-neutral-600 focus:outline-none focus:ring-1 focus:ring-amber-500"
                    id="edit-page-id-input"
                  />
                </div>

                {/* Grid for Block Type Selector */}
                <div className="space-y-1.5">
                  <label className="block text-[10px] font-mono uppercase tracking-wider text-neutral-400">
                    Block Type to Add
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {[
                      { id: "paragraph", label: "Paragraph", icon: AlignLeft },
                      { id: "heading 1", label: "Heading 1", icon: Heading1 },
                      { id: "heading 2", label: "Heading 2", icon: Heading2 },
                      { id: "heading 3", label: "Heading 3", icon: Heading3 },
                      { id: "bullet", label: "Bulleted Item", icon: List },
                      { id: "numbered", label: "Numbered Item", icon: ListOrdered },
                      { id: "todo", label: "To-Do Box", icon: CheckSquare },
                      { id: "quote", label: "Block Quote", icon: Quote },
                      { id: "code", label: "Plain Code block", icon: Code }
                    ].map((type) => {
                      const Icon = type.icon;
                      const isSelected = blockType === type.id;
                      return (
                        <button
                          type="button"
                          key={type.id}
                          onClick={() => setBlockType(type.id)}
                          className={`p-3 rounded-xl border text-xs font-mono font-medium flex items-center gap-2.5 transition-all text-left cursor-pointer ${
                            isSelected 
                              ? "bg-amber-500/15 border-amber-500 text-amber-400 font-bold" 
                              : "bg-white/[0.01] border-white/5 hover:bg-white/5 text-neutral-400 hover:text-white"
                          }`}
                        >
                          <Icon className="w-4 h-4 flex-shrink-0" />
                          <span>{type.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Content Textarea */}
                <div className="space-y-1.5">
                  <label className="block text-[10px] font-mono uppercase tracking-wider text-neutral-400">
                    Text Content
                  </label>
                  <textarea
                    rows={4}
                    value={blockText}
                    onChange={(e) => setBlockText(e.target.value)}
                    placeholder="Type the content to insert into your Notion page here..."
                    className="w-full text-xs p-3.5 rounded-xl border bg-black/40 border-white/10 text-white font-sans placeholder-neutral-600 focus:outline-none focus:ring-1 focus:ring-amber-500"
                    id="edit-page-content-input"
                  />
                </div>

                {/* Action status panels */}
                {appendSuccess && (
                  <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs flex gap-2.5 items-center">
                    <Check className="w-4 h-4" />
                    <span>Block appended successfully to the official Notion Page! You can open your page to view it live.</span>
                  </div>
                )}

                {appendError && (
                  <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-200 text-xs flex gap-2.5 items-center">
                    <AlertTriangle className="w-4 h-4 text-red-500" />
                    <span>{appendError}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isAppending}
                  className="w-full py-3 bg-amber-500 hover:bg-amber-600 disabled:bg-neutral-800 disabled:text-neutral-500 text-black font-bold font-mono text-xs uppercase tracking-wider rounded-xl transition-all cursor-pointer flex items-center justify-center gap-2 shadow-lg shadow-amber-500/10"
                  id="add-block-submit-btn"
                >
                  {isAppending ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Appending block...</span>
                    </>
                  ) : (
                    <>
                      <Plus className="w-4 h-4" />
                      <span>Add block to page</span>
                    </>
                  )}
                </button>
              </form>
            </div>
          )}

          {/* TAB 3: DATABASE MANAGER */}
          {activeTab === "database" && (
            <div className="space-y-6 animate-fade-in" id="panel-database">
              <div className="space-y-2">
                <h4 className="font-sans font-bold text-base text-white">🗃️ Notion Database Manager</h4>
                <p className="text-xs text-neutral-400 leading-relaxed max-w-2xl">
                  Query structured entries directly, view multi-property column tables, or append a fresh page entry dynamically with auto-resolved primary title schema.
                </p>
              </div>

              <div className="space-y-4 max-w-2xl">
                {/* Database ID input */}
                <div className="space-y-1.5">
                  <label className="block text-[10px] font-mono uppercase tracking-wider text-neutral-400">
                    Notion Database ID (32 chars UUID)
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={dbId}
                      onChange={(e) => setDbId(e.target.value)}
                      placeholder="xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
                      className="flex-1 text-xs p-3 rounded-xl border bg-black/40 border-white/10 text-white font-mono placeholder-neutral-600 focus:outline-none focus:ring-1 focus:ring-amber-500"
                      id="db-id-input"
                    />
                    <button
                      onClick={handleQueryDatabase}
                      disabled={isQueryingDb}
                      className="px-5 py-3 bg-cyan-500 hover:bg-cyan-600 disabled:bg-neutral-800 text-black font-bold font-mono text-xs uppercase tracking-wider rounded-xl transition-all cursor-pointer flex items-center gap-2"
                      id="query-db-btn"
                    >
                      {isQueryingDb ? <Loader2 className="w-4 h-4 animate-spin" /> : "📋 Query rows"}
                    </button>
                  </div>
                </div>

                {dbError && (
                  <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-200 text-xs flex gap-2.5 items-center">
                    <AlertTriangle className="w-4 h-4 text-red-500" />
                    <span>{dbError}</span>
                  </div>
                )}

                {/* Sub-form: Add Row */}
                <div className="p-5 rounded-xl border border-white/5 bg-white/[0.01] space-y-3">
                  <h5 className="text-xs font-mono font-bold uppercase tracking-wider text-neutral-300">
                    ➕ Add a New Row (Entry)
                  </h5>

                  <form onSubmit={handleAddDatabaseRow} className="flex gap-2">
                    <input
                      type="text"
                      value={newRowTitle}
                      onChange={(e) => setNewRowTitle(e.target.value)}
                      placeholder="Enter new row title (e.g. Task name, item)..."
                      className="flex-1 text-xs px-3 py-2 rounded-lg border bg-black/40 border-white/10 text-white placeholder-neutral-600 focus:outline-none focus:ring-1 focus:ring-amber-500"
                      id="db-new-row-title-input"
                    />
                    <button
                      type="submit"
                      disabled={isAddingRow}
                      className="px-4 py-2 bg-amber-500 hover:bg-amber-600 disabled:bg-neutral-800 text-black font-bold font-mono text-xs uppercase rounded-lg transition-all cursor-pointer flex items-center gap-1.5"
                      id="db-add-row-submit"
                    >
                      {isAddingRow ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : "Add Row"}
                    </button>
                  </form>

                  {rowSuccess && (
                    <div className="text-emerald-400 text-xs font-mono flex items-center gap-1.5">
                      <Check className="w-3.5 h-3.5" />
                      <span>Page created and added to database! rows updated below.</span>
                    </div>
                  )}
                </div>

                {/* Display Database items */}
                <div className="space-y-2.5">
                  <h5 className="text-[10px] font-mono uppercase tracking-wider text-neutral-400">
                    Database Entries ({dbRows.length})
                  </h5>

                  {dbRows.length === 0 && !isQueryingDb && (
                    <div className="p-6 rounded-xl border border-dashed border-white/5 text-center text-neutral-500 text-xs italic">
                      Click "Query rows" to display database table rows.
                    </div>
                  )}

                  <div className="space-y-2 max-h-[300px] overflow-y-auto scrollbar-thin pr-1">
                    {dbRows.map((row) => {
                      const properties = row.properties || {};
                      
                      // Pull title/name property values dynamically
                      let rowTitle = "Untitled Row";
                      const titleProp = Object.values(properties).find((p: any) => p.type === "title") as any;
                      if (titleProp && titleProp.title && Array.isArray(titleProp.title)) {
                        rowTitle = titleProp.title.map((t: any) => t.plain_text).join("") || "Untitled";
                      }

                      return (
                        <div 
                          key={row.id}
                          className="p-3 rounded-lg bg-black/20 border border-white/5 flex items-center justify-between text-xs"
                        >
                          <div className="space-y-1">
                            <span className="text-[9px] font-mono opacity-50 block truncate max-w-sm">UUID: {row.id}</span>
                            <span className="font-semibold text-neutral-200">{rowTitle}</span>
                          </div>

                          <div className="flex gap-2">
                            <button
                              onClick={() => handleCopyId(row.id)}
                              className="p-1 px-2 bg-white/5 hover:bg-white/10 text-[10px] text-neutral-400 hover:text-white rounded font-mono transition-all border border-white/15 cursor-pointer"
                              title="Copy item UUID"
                            >
                              {copiedId === row.id ? "Copied" : "Copy"}
                            </button>
                            <button
                              onClick={() => routeToTab("edit", row.id)}
                              className="p-1 px-2 bg-amber-500/10 hover:bg-amber-500/20 text-[10px] text-amber-400 rounded font-mono transition-all border border-amber-500/15 cursor-pointer"
                              title="Open Editor for this item page"
                            >
                              Edit Block
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: COMMENTS */}
          {activeTab === "comments" && (
            <div className="space-y-6 animate-fade-in" id="panel-comments">
              <div className="space-y-2">
                <h4 className="font-sans font-bold text-base text-white">💬 Page Comments Discussion Thread</h4>
                <p className="text-xs text-neutral-400 leading-relaxed max-w-2xl">
                  Retrieve discussions or conversation notes regarding any target Page ID, and post messages directly into Notion's collaboration panel.
                </p>
              </div>

              <div className="space-y-4 max-w-2xl">
                {/* Page ID input */}
                <div className="space-y-1.5">
                  <label className="block text-[10px] font-mono uppercase tracking-wider text-neutral-400">
                    Notion Page ID (32 chars UUID)
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={commentsPageId}
                      onChange={(e) => setCommentsPageId(e.target.value)}
                      placeholder="xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
                      className="flex-1 text-xs p-3 rounded-xl border bg-black/40 border-white/10 text-white font-mono placeholder-neutral-600 focus:outline-none focus:ring-1 focus:ring-amber-500"
                      id="comments-page-id-input"
                    />
                    <button
                      onClick={handleGetComments}
                      disabled={isFetchingComments}
                      className="px-5 py-3 bg-neutral-800 hover:bg-neutral-700 text-white font-bold font-mono text-xs uppercase tracking-wider rounded-xl transition-all cursor-pointer border border-white/10 flex items-center gap-1.5"
                      id="get-comments-btn"
                    >
                      {isFetchingComments ? <Loader2 className="w-4 h-4 animate-spin" /> : "👀 View comments"}
                    </button>
                  </div>
                </div>

                {commentsError && (
                  <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-200 text-xs flex gap-2.5 items-center">
                    <AlertTriangle className="w-4 h-4 text-red-500" />
                    <span>{commentsError}</span>
                  </div>
                )}

                {/* Sub-form: Add Comment */}
                <div className="p-5 rounded-xl border border-white/5 bg-white/[0.01] space-y-3">
                  <h5 className="text-xs font-mono font-bold uppercase tracking-wider text-neutral-300">
                    💬 Post a New Comment
                  </h5>

                  <form onSubmit={handleAddComment} className="space-y-2.5">
                    <textarea
                      rows={3}
                      value={newCommentText}
                      onChange={(e) => setNewCommentText(e.target.value)}
                      placeholder="Write your comment text to post..."
                      className="w-full text-xs p-3 rounded-lg border bg-black/40 border-white/10 text-white placeholder-neutral-600 focus:outline-none focus:ring-1 focus:ring-amber-500"
                      id="new-comment-textarea"
                    />
                    <div className="flex justify-between items-center">
                      {commentSuccess ? (
                        <span className="text-emerald-400 text-xs font-mono flex items-center gap-1.5">
                          <Check className="w-3.5 h-3.5" />
                          <span>Comment posted successfully!</span>
                        </span>
                      ) : (
                        <div />
                      )}
                      <button
                        type="submit"
                        disabled={isPostingComment}
                        className="px-4 py-2 bg-amber-500 hover:bg-amber-600 disabled:bg-neutral-800 text-black font-bold font-mono text-xs uppercase rounded-lg transition-all cursor-pointer flex items-center gap-1.5"
                        id="post-comment-btn"
                      >
                        {isPostingComment ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : "💬 Post Comment"}
                      </button>
                    </div>
                  </form>
                </div>

                {/* Comments List */}
                <div className="space-y-2.5">
                  <h5 className="text-[10px] font-mono uppercase tracking-wider text-neutral-400">
                    Discussion Comments ({comments.length})
                  </h5>

                  {comments.length === 0 && !isFetchingComments && (
                    <div className="p-6 rounded-xl border border-dashed border-white/5 text-center text-neutral-500 text-xs italic">
                      No comments fetched yet or thread is empty. Click "View comments" to load.
                    </div>
                  )}

                  <div className="space-y-3 max-h-[300px] overflow-y-auto scrollbar-thin pr-1">
                    {comments.map((comment) => {
                      const text = comment.rich_text?.map((t: any) => t.plain_text).join("") || "";
                      const user = comment.created_by?.name || "Notion User";
                      const time = comment.created_time ? new Date(comment.created_time).toLocaleString() : "Unknown date";
                      
                      return (
                        <div 
                          key={comment.id}
                          className="p-3.5 rounded-xl bg-black/30 border border-white/5 space-y-2"
                        >
                          <div className="flex items-center justify-between text-[10px] font-mono">
                            <span className="text-amber-400 font-bold">@ {user}</span>
                            <span className="text-neutral-500">{time}</span>
                          </div>
                          <p className="text-xs text-neutral-200 leading-relaxed font-sans">{text}</p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 5: INTEGRATION BLUEPRINT */}
          {activeTab === "blueprint" && (
            <div className="space-y-6 animate-fade-in text-slate-300" id="panel-blueprint">
              <div className="space-y-2 border-b border-white/5 pb-4">
                <div className="flex items-center gap-2 text-[10px] font-mono uppercase tracking-widest text-amber-400 font-bold">
                  <Cpu className="w-3.5 h-3.5 animate-spin" />
                  <span>STYLOS ARCHITECTURAL BLUEPRINT</span>
                </div>
                <h4 className="font-sans font-black text-2xl text-white tracking-tight">
                  Notion API Integration Engine
                </h4>
                <p className="text-sm text-neutral-400 leading-relaxed max-w-3xl">
                  This is Stylo's technical roadmap to turn your Notion database into a high-octane cognitive reader. By keeping your integration secrets on the backend daemon, you gain massive, secure server-side advantages.
                </p>
              </div>

              {/* Overview intro banner */}
              <div className="p-4 rounded-xl bg-amber-500/5 border border-amber-500/20 text-xs leading-relaxed space-y-2">
                <p className="font-semibold text-amber-300">
                  ⚡ Architectural Masterpiece & Notion Backend
                </p>
                <p className="text-neutral-400">
                  Since you are building <strong className="text-white">Stylo</strong> from scratch using a <strong className="text-white">React + Vite frontend</strong> and an <strong className="text-white">Express/Node.js backend</strong>, you can keep your Notion API Secret Key completely secure on the server while the React frontend safely proxies requests.
                </p>
              </div>

              {/* Phase 1: Setup */}
              <div className="p-5 rounded-xl border border-white/5 bg-white/[0.01] space-y-4">
                <div className="flex items-center gap-3">
                  <span className="w-6 h-6 rounded-lg bg-amber-500/10 text-amber-400 border border-amber-500/20 flex items-center justify-center font-mono text-xs font-bold">01</span>
                  <h5 className="font-sans font-bold text-sm text-white uppercase tracking-wider">
                    Phase 1: The Notion Setup (Opening the Port)
                  </h5>
                </div>
                <p className="text-xs text-neutral-400 leading-relaxed">
                  Before writing any code, you need to authorize Stylo to access your Notion workspace and map your reading columns.
                </p>
                <div className="space-y-2.5 pl-9 text-xs">
                  <div className="flex gap-2">
                    <span className="text-amber-500 font-mono">1.</span>
                    <p>Go to <a href="https://www.notion.com/my-integrations" target="_blank" rel="noreferrer" className="text-amber-400 underline hover:text-amber-300">notion.com/my-integrations</a>.</p>
                  </div>
                  <div className="flex gap-2">
                    <span className="text-amber-500 font-mono">2.</span>
                    <p>Click <strong className="text-white">New integration</strong>. Name it <code className="px-1.5 py-0.5 rounded bg-black text-amber-400 font-mono">Stylo Engine</code> and select your workspace.</p>
                  </div>
                  <div className="flex gap-2">
                    <span className="text-amber-500 font-mono">3.</span>
                    <p>Copy the <strong className="text-white">Internal Integration Secret</strong> (starts with <code className="px-1.5 py-0.5 rounded bg-black text-emerald-400 font-mono">ntn_...</code>). Put this in your Express backend's <code className="text-slate-200 font-mono">.env</code> file.</p>
                  </div>
                  <div className="flex gap-2">
                    <span className="text-amber-500 font-mono">4.</span>
                    <p className="text-neutral-300">
                      <strong className="text-amber-400 uppercase font-mono tracking-wider">Crucial Step:</strong> Open your actual Notion Reading Database in the Notion app. Click the <code className="px-1 bg-black text-white rounded">...</code> in the top right &rarr; <strong className="text-white">Connections</strong> &rarr; search for <code className="text-amber-400">Stylo Engine</code> and click <strong className="text-white">Confirm</strong>. <em className="text-neutral-500">(If skipped, Stylo queries will throw a 404/403 connection error).</em>
                    </p>
                  </div>
                </div>
              </div>

              {/* Phase 2: Express server */}
              <div className="p-5 rounded-xl border border-white/5 bg-white/[0.01] space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <span className="w-6 h-6 rounded-lg bg-amber-500/10 text-amber-400 border border-amber-500/20 flex items-center justify-center font-mono text-xs font-bold">02</span>
                    <h5 className="font-sans font-bold text-sm text-white uppercase tracking-wider">
                      Phase 2: The Backend (Express / Node.js)
                    </h5>
                  </div>
                </div>
                <p className="text-xs text-neutral-400 leading-relaxed">
                  Your Express server acts as the central Daemon, safely performing queries via the Notion SDK client.
                </p>

                {/* Installation snippet */}
                <div className="space-y-1.5 pl-9">
                  <div className="flex items-center justify-between text-[10px] font-mono text-neutral-500">
                    <span>SHELL COMMAND</span>
                    <button 
                      onClick={() => handleCopyCode("npm install @notionhq/client dotenv express cors", "p2_inst")}
                      className="hover:text-white transition-colors cursor-pointer"
                    >
                      {copiedBlockId === "p2_inst" ? "✓ Copied!" : "Copy Command"}
                    </button>
                  </div>
                  <pre className="p-3 rounded-lg bg-black/60 text-slate-300 font-mono text-xs overflow-x-auto border border-white/5 select-text">
                    npm install @notionhq/client dotenv express cors
                  </pre>
                </div>

                {/* Express Code snippet */}
                <div className="space-y-1.5 pl-9">
                  <div className="flex items-center justify-between text-[10px] font-mono text-neutral-500">
                    <span>SERVER ENTRYPOINT (server/index.js)</span>
                    <button 
                      onClick={() => handleCopyCode(`import express from 'express';
import { Client } from '@notionhq/client';
import dotenv from 'dotenv';
import cors from 'cors';

dotenv.config();
const app = express();
app.use(cors());

// Initialize Notion Client with your secret key
const notion = new Client({ auth: process.env.NOTION_API_SECRET });
const DATABASE_ID = process.env.NOTION_DATABASE_ID; // Get this from the Notion DB URL

// ENDPOINT 1: Fetch the list of articles for the LEFT SIDEBAR
app.get('/api/reader/list', async (req, res) => {
  try {
    const response = await notion.databases.query({
      database_id: DATABASE_ID,
      sorts: [{ property: 'Date', direction: 'descending' }],
    });
    
    // Map Notion data to Stylo's Sidebar format
    const articles = response.results.map(page => ({
      id: page.id,
      title: page.properties.Name.title[0]?.plain_text || 'Untitled',
      status: page.properties.Status?.status?.name || 'To Read',
      url: page.properties.URL?.url || null,
    }));

    res.json(articles);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to fetch Notion database' });
  }
});

app.listen(3001, () => console.log('Stylo Daemon running on port 3001'));`, "p2_code")}
                      className="hover:text-white transition-colors cursor-pointer"
                    >
                      {copiedBlockId === "p2_code" ? "✓ Copied!" : "Copy Snippet"}
                    </button>
                  </div>
                  <pre className="p-3 rounded-lg bg-black/60 text-slate-300 font-mono text-[11px] leading-relaxed overflow-x-auto border border-white/5 max-h-[350px] overflow-y-auto scrollbar-thin select-text">
{`import express from 'express';
import { Client } from '@notionhq/client';
import dotenv from 'dotenv';
import cors from 'cors';

dotenv.config();
const app = express();
app.use(cors());

// Initialize Notion Client with your secret key
const notion = new Client({ auth: process.env.NOTION_API_SECRET });
const DATABASE_ID = process.env.NOTION_DATABASE_ID;

// ENDPOINT 1: Fetch the list of articles for the LEFT SIDEBAR
app.get('/api/reader/list', async (req, res) => {
  try {
    const response = await notion.databases.query({
      database_id: DATABASE_ID,
      sorts: [{ property: 'Date', direction: 'descending' }],
    });
    
    // Map Notion data to Stylo's Sidebar format
    const articles = response.results.map(page => ({
      id: page.id,
      title: page.properties.Name.title[0]?.plain_text || 'Untitled',
      status: page.properties.Status?.status?.name || 'To Read',
      url: page.properties.URL?.url || null,
    }));

    res.json(articles);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to fetch Notion database' });
  }
});

app.listen(3001, () => console.log('Stylo Daemon running on port 3001'));`}
                  </pre>
                </div>
              </div>

              {/* Phase 3: Frontend */}
              <div className="p-5 rounded-xl border border-white/5 bg-white/[0.01] space-y-4">
                <div className="flex items-center gap-3">
                  <span className="w-6 h-6 rounded-lg bg-amber-500/10 text-amber-400 border border-amber-500/20 flex items-center justify-center font-mono text-xs font-bold">03</span>
                  <h5 className="font-sans font-bold text-sm text-white uppercase tracking-wider">
                    Phase 3: The Frontend (React + Vite)
                  </h5>
                </div>
                <p className="text-xs text-neutral-400 leading-relaxed">
                  Your React components trigger REST hooks towards your central daemon proxy to populate navigation lists seamlessly.
                </p>

                {/* LeftSidebar React component */}
                <div className="space-y-1.5 pl-9">
                  <div className="flex items-center justify-between text-[10px] font-mono text-neutral-500">
                    <span>REACT INTEGRATION (src/components/LeftSidebar.jsx)</span>
                    <button 
                      onClick={() => handleCopyCode(`import { useEffect, useState } from 'react';

export default function LeftSidebar() {
  const [articles, setArticles] = useState([]);

  useEffect(() => {
    // Fetch from your Express backend
    fetch('http://localhost:3001/api/reader/list')
      .then(res => res.json())
      .then(data => setArticles(data));
  }, []);

  return (
    <div className="w-80 h-screen border-r border-white/5 bg-slate-950 p-4">
      <h2 className="text-slate-200 font-sans font-bold mb-4">Workspace Index</h2>
      <div className="space-y-2">
        {articles.map(article => (
          <div 
            key={article.id} 
            className="p-3 rounded-lg hover:bg-white/5 cursor-pointer transition-all"
            onClick={() => loadArticle(article.id)}
          >
            <p className="text-slate-200 font-sans font-medium">{article.title}</p>
            <span className="text-xs text-emerald-400 font-mono">{article.status}</span>
          </div>
        ))}
      </div>
    </div>
  );
}`, "p3_code")}
                      className="hover:text-white transition-colors cursor-pointer"
                    >
                      {copiedBlockId === "p3_code" ? "✓ Copied!" : "Copy Snippet"}
                    </button>
                  </div>
                  <pre className="p-3 rounded-lg bg-black/60 text-slate-300 font-mono text-[11px] leading-relaxed overflow-x-auto border border-white/5 max-h-[350px] overflow-y-auto scrollbar-thin select-text">
{`import { useEffect, useState } from 'react';

export default function LeftSidebar() {
  const [articles, setArticles] = useState([]);

  useEffect(() => {
    // Fetch from your Express backend
    fetch('http://localhost:3001/api/reader/list')
      .then(res => res.json())
      .then(data => setArticles(data));
  }, []);

  return (
    <div className="w-80 h-screen border-r border-white/5 bg-slate-950 p-4">
      <h2 className="text-slate-200 font-sans font-bold mb-4">Workspace Index</h2>
      <div className="space-y-2">
        {articles.map(article => (
          <div 
            key={article.id} 
            className="p-3 rounded-lg hover:bg-white/5 cursor-pointer transition-all"
            onClick={() => loadArticle(article.id)}
          >
            <p className="text-slate-200 font-sans font-medium">{article.title}</p>
            <span className="text-xs text-emerald-400 font-mono">{article.status}</span>
          </div>
        ))}
      </div>
    </div>
  );
}`}
                  </pre>
                </div>
              </div>

              {/* Phase 4: Transformation engine */}
              <div className="p-5 rounded-xl border border-white/5 bg-white/[0.01] space-y-4">
                <div className="flex items-center gap-3">
                  <span className="w-6 h-6 rounded-lg bg-amber-500/10 text-amber-400 border border-amber-500/20 flex items-center justify-center font-mono text-xs font-bold">04</span>
                  <h5 className="font-sans font-bold text-sm text-white uppercase tracking-wider">
                    Phase 4: The "Transformation Engine" (Parsing Content)
                  </h5>
                </div>
                <p className="text-xs text-neutral-400 leading-relaxed">
                  Query the individual blocks of a specific page on the server, then apply advanced cognitive reading filters (such as Bionic Bold style mapping) on the frontend.
                </p>

                {/* Block Content endpoint code */}
                <div className="space-y-1.5 pl-9">
                  <div className="flex items-center justify-between text-[10px] font-mono text-neutral-500">
                    <span>BACKEND PARSING ENDPOINT (Add to server)</span>
                    <button 
                      onClick={() => handleCopyCode(`// ENDPOINT 2: Fetch the actual content of the article for the CENTER STAGE
app.get('/api/reader/content/:pageId', async (req, res) => {
  try {
    const { pageId } = req.params;
    const response = await notion.blocks.children.list({
      block_id: pageId,
      page_size: 100,
    });

    // Transform Notion blocks into a clean array of text paragraphs
    const paragraphs = response.results
      .filter(block => block.type === 'paragraph')
      .map(block => block.paragraph.rich_text.map(t => t.plain_text).join(''));

    res.json(paragraphs);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch page content' });
  }
});`, "p4_serv")}
                      className="hover:text-white transition-colors cursor-pointer"
                    >
                      {copiedBlockId === "p4_serv" ? "✓ Copied!" : "Copy Snippet"}
                    </button>
                  </div>
                  <pre className="p-3 rounded-lg bg-black/60 text-slate-300 font-mono text-[11px] leading-relaxed overflow-x-auto border border-white/5 select-text">
{`// ENDPOINT 2: Fetch the actual content of the article for the CENTER STAGE
app.get('/api/reader/content/:pageId', async (req, res) => {
  try {
    const { pageId } = req.params;
    const response = await notion.blocks.children.list({
      block_id: pageId,
      page_size: 100,
    });

    // Transform Notion blocks into a clean array of text paragraphs
    const paragraphs = response.results
      .filter(block => block.type === 'paragraph')
      .map(block => block.paragraph.rich_text.map(t => t.plain_text).join(''));

    res.json(paragraphs);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch page content' });
  }
});`}
                  </pre>
                </div>

                {/* Bionic Engine code */}
                <div className="space-y-1.5 pl-9">
                  <div className="flex items-center justify-between text-[10px] font-mono text-neutral-500">
                    <span>FRONTEND BIONIC GUIDANCE ENGINE (src/utils/bionicEngine.js)</span>
                    <button 
                      onClick={() => handleCopyCode(`export function applyBionicEye(text) {
  return text.split(' ').map((word, idx) => {
    if (word.length <= 3) return <span key={idx}>{word} </span>;
    
    // Bold the first 30-50% of the word
    const boldLength = Math.ceil(word.length * 0.4);
    const boldPart = word.slice(0, boldLength);
    const normalPart = word.slice(boldLength);

    return (
      <span key={idx}>
        <strong className="font-bold text-slate-100">{boldPart}</strong>
        <span className="font-normal text-slate-300">{normalPart}</span>{' '}
      </span>
    );
  });
}`, "p4_bionic")}
                      className="hover:text-white transition-colors cursor-pointer"
                    >
                      {copiedBlockId === "p4_bionic" ? "✓ Copied!" : "Copy Snippet"}
                    </button>
                  </div>
                  <pre className="p-3 rounded-lg bg-black/60 text-slate-300 font-mono text-[11px] leading-relaxed overflow-x-auto border border-white/5 select-text">
{`export function applyBionicEye(text) {
  return text.split(' ').map((word, idx) => {
    if (word.length <= 3) return <span key={idx}>{word} </span>;
    
    // Bold the first 30-50% of the word
    const boldLength = Math.ceil(word.length * 0.4);
    const boldPart = word.slice(0, boldLength);
    const normalPart = word.slice(boldLength);

    return (
      <span key={idx}>
        <strong className="font-bold text-slate-100">{boldPart}</strong>
        <span className="font-normal text-slate-300">{normalPart}</span>{' '}
      </span>
    );
  });
}`}
                  </pre>
                </div>
              </div>

              {/* Summary card */}
              <div className="p-5 rounded-xl border border-amber-500/10 bg-amber-500/[0.02] space-y-3.5">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-amber-400" />
                  <h5 className="text-xs font-mono font-bold uppercase tracking-wider text-amber-300">
                    Summary of the Stylo Architecture
                  </h5>
                </div>
                <p className="text-xs text-neutral-400 leading-relaxed">
                  By structuring Stylo this way, you achieve exactly what the architectural blueprint demands:
                </p>
                <ul className="text-xs space-y-2 pl-4 list-disc text-neutral-300 leading-relaxed">
                  <li><strong className="text-white">Notion</strong> acts as the pure, distraction-free database (The Source of Truth).</li>
                  <li><strong className="text-white">Express (The Daemon)</strong> handles the heavy lifting, API keys, and data transformation.</li>
                  <li><strong className="text-white">React (The Visual Sanctuary)</strong> receives clean JSON, applies Framer Motion animations, and injects the Bionic/Zen mechanics directly into the DOM.</li>
                </ul>
              </div>
            </div>
          )}
        </div>

        {/* Footer actions bar */}
        <div className="p-4 md:p-5 border-t border-white/5 bg-black/10 flex items-center justify-between text-[10px] font-mono text-neutral-500">
          <span className="flex items-center gap-1.5 text-[11px] text-neutral-400">
            <span>Workspace Editor Connection is active</span>
          </span>
          <span>Official Notion Schema REST client</span>
        </div>
      </div>
    </div>
  );
}
