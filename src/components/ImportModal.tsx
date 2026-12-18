/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect } from "react";
import { 
  Link2, 
  FileText, 
  BookOpen, 
  AlertCircle, 
  RefreshCw, 
  X, 
  ChevronRight, 
  History,
  Search,
  Lock,
  Unlock,
  Globe,
  Database,
  Check,
  CheckCircle,
  Loader2,
  Play,
  Filter,
  ArrowUpDown,
  Copy,
  ExternalLink,
  Table,
  CheckSquare,
  Square
} from "lucide-react";
import { ReadingTheme, SavedDocument } from "../types";
import { STARTER_NOTION_DOCS } from "../themes";
import { PRESET_REGISTRY_LINKS, RegistryLink } from "../data/notionRegistry";
import { appDialog } from "../lib/appDialog";

interface ImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImport: (title: string, markdown: string, url?: string) => void;
  savedDocuments: SavedDocument[];
  onDeleteSaved: (id: string) => void;
  theme: ReadingTheme;
  linkStatuses: Record<string, { status: 'idle' | 'checking' | 'public' | 'private' | 'error'; details?: string }>;
  setLinkStatuses: React.Dispatch<React.SetStateAction<Record<string, { status: 'idle' | 'checking' | 'public' | 'private' | 'error'; details?: string }>>>;
}

export default function ImportModal({ 
  isOpen, 
  onClose, 
  onImport, 
  savedDocuments, 
  onDeleteSaved,
  theme,
  linkStatuses,
  setLinkStatuses
}: ImportModalProps) {
  const [activeTab, setActiveTab] = useState<'registry' | 'url' | 'paste' | 'history' | 'integration'>('registry');
  
  // Notion Official API Token State
  const [notionToken, setNotionToken] = useState<string>(() => {
    return localStorage.getItem("notion_integration_token") || "";
  });

  const handleSaveToken = (val: string) => {
    const trimmed = val.trim();
    setNotionToken(trimmed);
    if (trimmed) {
      localStorage.setItem("notion_integration_token", trimmed);
    } else {
      localStorage.removeItem("notion_integration_token");
    }
  };

  // Notion Link Spreadsheet Registry States
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [sortField, setSortField] = useState<"title" | "category" | "type">("title");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("asc");
  const [selectedRowIds, setSelectedRowIds] = useState<string[]>([]);
  const [bulkCheckInProgress, setBulkCheckInProgress] = useState(false);
  const [loadingSpecificId, setLoadingSpecificId] = useState<string | null>(null);

  // URL States
  const [notionUrl, setNotionUrl] = useState("");
  const [isLoadingUrl, setIsLoadingUrl] = useState(false);
  const [urlError, setUrlError] = useState<string | null>(null);

  // Paste States
  const [pastedTitle, setPastedTitle] = useState("");
  const [pastedText, setPastedText] = useState("");
  const [enhanceWithAI, setEnhanceWithAI] = useState(true);
  const [isLoadingPaste, setIsLoadingPaste] = useState(false);
  const [pasteError, setPasteError] = useState<string | null>(null);

  // --- Notion Link Spreadsheet Handlers ---
  const categories = ["All", ...Array.from(new Set(PRESET_REGISTRY_LINKS.map(l => l.category)))];

  const filteredLinks = PRESET_REGISTRY_LINKS.filter(link => {
    const matchesSearch = link.title.toLowerCase().includes(searchTerm.toLowerCase()) || 
                          link.url.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesCategory = selectedCategory === "All" || link.category === selectedCategory;
    return matchesSearch && matchesCategory;
  });

  const sortedLinks = [...filteredLinks].sort((a, b) => {
    const statusA = linkStatuses[a.id]?.status === 'public' ? 1 : 0;
    const statusB = linkStatuses[b.id]?.status === 'public' ? 1 : 0;

    if (statusA !== statusB) {
      return statusB - statusA; // public/accessible pages first
    }

    let comparison = 0;
    if (sortField === "title") {
      comparison = a.title.localeCompare(b.title);
    } else if (sortField === "category") {
      comparison = a.category.localeCompare(b.category);
    } else if (sortField === "type") {
      comparison = a.type.localeCompare(b.type);
    }
    return sortOrder === "asc" ? comparison : -comparison;
  });

  const checkLinkStatus = async (id: string, url: string) => {
    setLinkStatuses(prev => ({
      ...prev,
      [id]: { status: 'checking', details: "Connecting to Notion..." }
    }));

    try {
      const response = await fetch("/api/slate-notes/check-notion-status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url, notionToken })
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const data = await response.json();
      setLinkStatuses(prev => ({
        ...prev,
        [id]: { status: data.status, details: data.details }
      }));
    } catch (err: any) {
      setLinkStatuses(prev => ({
        ...prev,
        [id]: { status: 'error', details: err.message || "Failed to check status" }
      }));
    }
  };

  const handleBulkCheck = async () => {
    const targets = selectedRowIds.length > 0 
      ? sortedLinks.filter(l => selectedRowIds.includes(l.id))
      : sortedLinks;

    if (targets.length === 0) return;
    setBulkCheckInProgress(true);

    for (const target of targets) {
      // Check sequentially with small pause to respect rate limits
      await checkLinkStatus(target.id, target.url);
      await new Promise(r => setTimeout(r, 100));
    }

    setBulkCheckInProgress(false);
  };

  // Auto-verify status loop for visible rows
  useEffect(() => {
    if (!isOpen || activeTab !== 'registry' || bulkCheckInProgress) return;

    // Find the first visible link that hasn't been verified or is marked idle
    const nextToVerify = sortedLinks.find(link => !linkStatuses[link.id] || linkStatuses[link.id].status === 'idle');

    if (nextToVerify) {
      const timer = setTimeout(() => {
        checkLinkStatus(nextToVerify.id, nextToVerify.url);
      }, 350); // elegant paced timing to avoid congestion
      return () => clearTimeout(timer);
    }
  }, [isOpen, activeTab, sortedLinks, linkStatuses, bulkCheckInProgress]);

  const handleLoadRegistryLink = async (link: RegistryLink) => {
    setLoadingSpecificId(link.id);
    try {
      const response = await fetch("/api/slate-notes/fetch-notion", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: link.url, notionToken })
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || "Failed to fetch Notion content.");
      }

      const data = await response.json();
      
      let title = link.title;
      const lines = data.markdown.split("\n");
      const firstHeading = lines.find((line: string) => line.startsWith("# "));
      if (firstHeading) {
        title = firstHeading.replace("# ", "").trim();
      }

      onImport(title, data.markdown, link.url);
      onClose();
    } catch (err: any) {
      void appDialog.alert({
        title: "Couldn't load this page",
        message: `${err.message}\n\nMake sure the page is published to the web in Notion.`,
      });
    } finally {
      setLoadingSpecificId(null);
    }
  };

  const toggleSelectRow = (id: string) => {
    setSelectedRowIds(prev => 
      prev.includes(id) ? prev.filter(rowId => rowId !== id) : [...prev, id]
    );
  };

  const toggleSelectAll = () => {
    if (selectedRowIds.length === sortedLinks.length) {
      setSelectedRowIds([]);
    } else {
      setSelectedRowIds(sortedLinks.map(l => l.id));
    }
  };

  if (!isOpen) return null;

  const handleFetchUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!notionUrl.trim()) return;

    setIsLoadingUrl(true);
    setUrlError(null);

    try {
      const response = await fetch("/api/slate-notes/fetch-notion", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: notionUrl.trim(), notionToken })
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || "Failed to fetch Notion page content.");
      }

      const data = await response.json();
      
      // Attempt to extract title from the first markdown line starting with '# '
      let title = "Re-skinned Notion Page";
      const lines = data.markdown.split("\n");
      const firstHeading = lines.find((line: string) => line.startsWith("# "));
      if (firstHeading) {
        title = firstHeading.replace("# ", "").trim();
      }

      onImport(title, data.markdown, notionUrl.trim());
      setNotionUrl("");
      onClose();
    } catch (err: any) {
      console.error("Fetch URL error:", err);
      setUrlError(err.message || "Failed to retrieve Notion page. Make sure the page is published to the web.");
    } finally {
      setIsLoadingUrl(false);
    }
  };

  const handleImportPaste = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pastedText.trim()) return;

    setIsLoadingPaste(true);
    setPasteError(null);

    try {
      let finalMarkdown = pastedText;
      let finalTitle = pastedTitle.trim() || "Pasted Notion Document";

      if (enhanceWithAI) {
        const response = await fetch("/api/slate-notes/enhance-pasted", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ content: pastedText })
        });

        if (!response.ok) {
          throw new Error("AI enhancing failed. Falling back to raw text.");
        }

        const data = await response.json();
        finalMarkdown = data.markdown;

        // Extract title from enhanced output
        const lines = finalMarkdown.split("\n");
        const firstHeading = lines.find((line: string) => line.startsWith("# "));
        if (firstHeading) {
          finalTitle = firstHeading.replace("# ", "").trim();
        }
      } else {
        // If no AI enhancement, add a title H1 header if it's not present
        if (!finalMarkdown.trim().startsWith("# ")) {
          finalMarkdown = `# ${finalTitle}\n\n${finalMarkdown}`;
        }
      }

      onImport(finalTitle, finalMarkdown);
      setPastedTitle("");
      setPastedText("");
      onClose();
    } catch (err: any) {
      console.error("Paste import error:", err);
      setPasteError(err.message || "Failed to process pasted content.");
    } finally {
      setIsLoadingPaste(false);
    }
  };

  const loadPreset = (doc: typeof STARTER_NOTION_DOCS[0]) => {
    onImport(doc.title, doc.markdown, doc.url);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md animate-fade-in" id="import-modal-overlay">
      <div 
        className={`w-full max-w-5xl rounded-2xl border border-white/[0.09] bg-[#202124] text-[#F1F1F1] ${theme.shadow} flex flex-col overflow-hidden max-h-[95vh] transition-all`}
        id="import-modal-container"
      >
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-white/[0.07] bg-[#18191B]/70 select-none">
          <div className="flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-[#FF8C32]" />
            <h3 className="font-sans font-semibold text-base tracking-tight text-[#F1F1F1]">Import Notion Page</h3>
          </div>
          <button 
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-white/10 text-[#A0A0A0] hover:text-[#F1F1F1] transition-colors cursor-pointer"
            id="btn-close-modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex border-b border-white/[0.07] bg-[#18191B]/50 text-xs font-mono select-none">
          <button
            onClick={() => setActiveTab('registry')}
            className={`flex-1 py-3 text-center border-b-2 transition-all cursor-pointer ${
              activeTab === 'registry' 
                ? 'border-[#FF8C32] text-[#FF8C32] font-bold bg-[rgba(255,140,50,0.06)]' 
                : 'border-transparent text-[#A0A0A0] hover:text-[#F1F1F1]'
            }`}
            id="tab-import-registry"
          >
            <div className="flex items-center justify-center gap-1.5">
              <Table className="w-3.5 h-3.5" />
              <span>Link Spreadsheet</span>
            </div>
          </button>
          <button
            onClick={() => setActiveTab('url')}
            className={`flex-1 py-3 text-center border-b-2 transition-all cursor-pointer ${
              activeTab === 'url' 
                ? 'border-[#FF8C32] text-[#FF8C32] font-bold bg-[rgba(255,140,50,0.06)]' 
                : 'border-transparent text-[#A0A0A0] hover:text-[#F1F1F1]'
            }`}
            id="tab-import-url"
          >
            <div className="flex items-center justify-center gap-1.5">
              <Link2 className="w-3.5 h-3.5" />
              <span>Custom Web URL</span>
            </div>
          </button>
          <button
            onClick={() => setActiveTab('paste')}
            className={`flex-1 py-3 text-center border-b-2 transition-all cursor-pointer ${
              activeTab === 'paste' 
                ? 'border-[#FF8C32] text-[#FF8C32] font-bold bg-[rgba(255,140,50,0.06)]' 
                : 'border-transparent text-[#A0A0A0] hover:text-[#F1F1F1]'
            }`}
            id="tab-import-paste"
          >
            <div className="flex items-center justify-center gap-1.5">
              <FileText className="w-3.5 h-3.5" />
              <span>Copy & Paste Text</span>
            </div>
          </button>
          <button
            onClick={() => setActiveTab('history')}
            className={`flex-1 py-3 text-center border-b-2 transition-all cursor-pointer ${
              activeTab === 'history' 
                ? 'border-[#FF8C32] text-[#FF8C32] font-bold bg-[rgba(255,140,50,0.06)]' 
                : 'border-transparent text-[#A0A0A0] hover:text-[#F1F1F1]'
            }`}
            id="tab-import-history"
          >
            <div className="flex items-center justify-center gap-1.5">
              <History className="w-3.5 h-3.5" />
              <span>Library & Presets</span>
            </div>
          </button>
          <button
            onClick={() => setActiveTab('integration')}
            className={`flex-1 py-3 text-center border-b-2 transition-all cursor-pointer ${
              activeTab === 'integration' 
                ? 'border-[#FF8C32] text-[#FF8C32] font-bold bg-[rgba(255,140,50,0.06)]' 
                : 'border-transparent text-[#A0A0A0] hover:text-[#F1F1F1]'
            }`}
            id="tab-import-integration"
          >
            <div className="flex items-center justify-center gap-1.5">
              <Lock className={`w-3.5 h-3.5 ${notionToken ? 'text-emerald-400' : 'text-[#A0A0A0]'}`} />
              <span>Notion API Key</span>
            </div>
          </button>
        </div>

        {/* Content Body */}
        <div className="p-5 flex-1 overflow-y-auto space-y-4 max-h-[78vh] scrollbar-thin">
          
          {/* TAB 0: NOTION SPREADSHEET REGISTRY */}
          {activeTab === 'registry' && (
            <div className="space-y-4 animate-fade-in flex flex-col">
              
              {/* Top Summary & Actions Panel */}
              <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 p-3 bg-[#18191B] border border-white/[0.08] rounded-xl text-xs font-mono select-none">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 tabular-nums">
                  <div className="flex items-center gap-1.5">
                    <Table className="w-4 h-4 text-[#FF8C32]" />
                    <span>Total Links: <strong className="text-[#F1F1F1]">{PRESET_REGISTRY_LINKS.length}</strong></span>
                  </div>
                  <div className="h-3 w-[1px] bg-white/15 hidden sm:block" />
                  <div className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                    <span>Ready: <strong className="text-emerald-400">{Object.values(linkStatuses).filter(s => s.status === 'public').length}</strong></span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-rose-500"></span>
                    <span>Private: <strong className="text-rose-400">{Object.values(linkStatuses).filter(s => s.status === 'private').length}</strong></span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-[#585A60]"></span>
                    <span>Unchecked: <strong className="text-[#A0A0A0]">{PRESET_REGISTRY_LINKS.length - Object.keys(linkStatuses).length}</strong></span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleBulkCheck}
                    disabled={bulkCheckInProgress || sortedLinks.length === 0}
                    className="px-3 py-1.5 bg-[#FF8C32] hover:bg-[#ff9a4a] disabled:opacity-50 text-[#101112] rounded-lg font-bold flex items-center gap-1.5 transition-all active:scale-95 text-xs cursor-pointer whitespace-nowrap"
                    id="btn-bulk-check"
                  >
                    {bulkCheckInProgress ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Play className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {bulkCheckInProgress 
                        ? "Checking Statuses..." 
                        : selectedRowIds.length > 0 
                          ? `Check Selected (${selectedRowIds.length})` 
                          : "Check All Statuses"
                      }
                    </span>
                  </button>
                  {Object.keys(linkStatuses).length > 0 && (
                    <button
                      type="button"
                      onClick={() => { setLinkStatuses({}); setSelectedRowIds([]); }}
                      className="px-2.5 py-1.5 bg-white/5 hover:bg-white/10 text-[#A0A0A0] rounded-lg hover:text-[#F1F1F1] transition-all text-xs cursor-pointer"
                      id="btn-reset-statuses"
                    >
                      Clear Checks
                    </button>
                  )}
                </div>
              </div>

              {/* Spreadsheet Filter Control Bar */}
              <div className="flex flex-col sm:flex-row gap-3">
                {/* Search input */}
                <div className="relative flex-1">
                  <Search className="absolute left-2.5 top-2.5 w-4 h-4 text-[#585A60]" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Search documents by title or part of URL..."
                    className="w-full text-xs pl-9 pr-3 py-2 rounded-lg border bg-[#151618] border-white/[0.09] text-[#F1F1F1] placeholder-[#585A60] focus:outline-none focus:ring-1 focus:ring-[#FF8C32]"
                    id="search-registry-input"
                  />
                  {searchTerm && (
                    <button 
                      type="button"
                      onClick={() => setSearchTerm("")}
                      className="absolute right-2.5 top-2.5 text-[#A0A0A0] hover:text-[#F1F1F1] text-xs font-bold"
                    >
                      Clear
                    </button>
                  )}
                </div>

                {/* Category selector */}
                <div className="flex items-center gap-2">
                  <Filter className="w-3.5 h-3.5 text-[#FF8C32] flex-shrink-0" />
                  <select
                    value={selectedCategory}
                    onChange={(e) => setSelectedCategory(e.target.value)}
                    className="text-xs py-2 px-3 rounded-lg border bg-[#151618] border-white/[0.09] text-[#F1F1F1] focus:outline-none focus:ring-1 focus:ring-[#FF8C32] max-w-[180px] sm:max-w-xs"
                    id="select-registry-category"
                  >
                    {categories.map(cat => (
                      <option key={cat} value={cat} className="bg-[#151618] text-[#F1F1F1]">{cat}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Interactive Spreadsheet Table Viewport */}
              <div className="overflow-x-auto border border-white/[0.08] rounded-xl bg-[#18191B] min-h-[300px] max-h-[420px] relative select-none scrollbar-thin">
                <table className="w-full text-left border-collapse text-xs min-w-[700px]">
                  <thead>
                    <tr className="sticky top-0 z-10 bg-[#202124] border-b border-white/[0.09] text-[#A0A0A0] font-mono text-[10px] uppercase tracking-wider select-none h-9">
                      <th className="p-2 w-12 text-center border-r border-white/[0.07]">
                        <button 
                          type="button"
                          onClick={toggleSelectAll} 
                          className="hover:text-[#F1F1F1] inline-flex items-center justify-center"
                        >
                          {selectedRowIds.length === sortedLinks.length && sortedLinks.length > 0 ? (
                            <CheckSquare className="w-4 h-4 text-[#FF8C32]" />
                          ) : (
                            <Square className="w-4 h-4" />
                          )}
                        </button>
                      </th>
                      <th className="p-2 w-1/3 border-r border-white/[0.07] cursor-pointer hover:bg-white/5 hover:text-[#F1F1F1] transition-all" onClick={() => { setSortField("title"); setSortOrder(sortOrder === "asc" ? "desc" : "asc"); }}>
                        <div className="flex items-center gap-1">
                          <span>Document Name</span>
                          <ArrowUpDown className="w-3 h-3 opacity-60" />
                        </div>
                      </th>
                      <th className="p-2 w-1/5 border-r border-white/[0.07] cursor-pointer hover:bg-white/5 hover:text-[#F1F1F1] transition-all" onClick={() => { setSortField("category"); setSortOrder(sortOrder === "asc" ? "desc" : "asc"); }}>
                        <div className="flex items-center gap-1">
                          <span>Category</span>
                          <ArrowUpDown className="w-3 h-3 opacity-60" />
                        </div>
                      </th>
                      <th className="p-2 w-28 border-r border-white/[0.07] cursor-pointer hover:bg-white/5 hover:text-[#F1F1F1] transition-all" onClick={() => { setSortField("type"); setSortOrder(sortOrder === "asc" ? "desc" : "asc"); }}>
                        <div className="flex items-center gap-1">
                          <span>Type</span>
                          <ArrowUpDown className="w-3 h-3 opacity-60" />
                        </div>
                      </th>
                      <th className="p-2 w-36 border-r border-white/[0.07] text-center">Publish Status</th>
                      <th className="p-2 w-44 text-center">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.05] font-sans">
                    {sortedLinks.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="p-10 text-center text-[#585A60] italic">
                          No preloaded links found matching your filters.
                        </td>
                      </tr>
                    ) : (
                      sortedLinks.map(link => {
                        const isSelected = selectedRowIds.includes(link.id);
                        const statusObj = linkStatuses[link.id];
                        const status = statusObj?.status || 'idle';
                        const details = statusObj?.details || 'Not verified yet.';
                        
                        return (
                          <tr 
                            key={link.id}
                            className={`hover:bg-white/[0.02] border-b border-white/[0.05] h-10 transition-colors ${
                              isSelected ? 'bg-[rgba(255,140,50,0.06)] hover:bg-[rgba(255,140,50,0.09)]' : ''
                            }`}
                          >
                            {/* Checkbox */}
                            <td className="p-2 text-center border-r border-white/[0.05]">
                              <button 
                                type="button"
                                onClick={() => toggleSelectRow(link.id)}
                                className="inline-flex items-center justify-center text-[#A0A0A0] hover:text-[#FF8C32]"
                              >
                                {isSelected ? (
                                  <CheckSquare className="w-4 h-4 text-[#FF8C32]" />
                                ) : (
                                  <Square className="w-4 h-4 opacity-55 hover:opacity-100" />
                                )}
                              </button>
                            </td>

                            {/* Title / Name */}
                            <td className="p-2 font-medium border-r border-white/[0.05] pr-4 max-w-[280px]" title={link.title}>
                              <div className="flex flex-col">
                                <span className="text-[#F1F1F1] font-semibold truncate leading-tight">{link.title}</span>
                                <span className="text-[10px] text-[#585A60] font-mono truncate select-all">{link.url}</span>
                              </div>
                            </td>

                            {/* Category Tag */}
                            <td className="p-2 border-r border-white/[0.05] max-w-[150px]">
                              <span className="inline-block px-1.5 py-0.5 rounded-sm bg-white/5 border border-white/[0.08] text-[10px] font-mono text-[#FF8C32] truncate max-w-full">
                                {link.category}
                              </span>
                            </td>

                            {/* Type */}
                            <td className="p-2 border-r border-white/[0.05] font-mono text-[10px]">
                              <div className="flex items-center gap-1.5 text-[#A0A0A0]">
                                {link.type === 'database' ? (
                                  <>
                                    <Database className="w-3.5 h-3.5 text-[#FF8C32] flex-shrink-0" />
                                    <span>Database</span>
                                  </>
                                ) : (
                                  <>
                                    <FileText className="w-3.5 h-3.5 text-[#FF8C32] flex-shrink-0" />
                                    <span>Document</span>
                                  </>
                                )}
                              </div>
                            </td>

                            {/* Status */}
                            <td className="p-2 border-r border-white/[0.05] text-center">
                              <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full select-none max-w-full">
                                {status === 'idle' && (
                                  <>
                                    <span className="w-1.5 h-1.5 rounded-full bg-[#585A60]"></span>
                                    <span className="text-[10px] font-mono text-[#A0A0A0]">Unchecked</span>
                                  </>
                                )}
                                {status === 'checking' && (
                                  <>
                                    <Loader2 className="w-3 h-3 text-[#FF8C32] animate-spin" />
                                    <span className="text-[10px] font-mono text-[#FF8C32]">Verifying...</span>
                                  </>
                                )}
                                {status === 'public' && (
                                  <>
                                    <Globe className="w-3.5 h-3.5 text-emerald-400" />
                                    <span className="text-[10px] font-mono text-emerald-400 font-bold" title={details}>Accessible</span>
                                  </>
                                )}
                                {status === 'private' && (
                                  <>
                                    <Lock className="w-3.5 h-3.5 text-rose-400" />
                                    <span className="text-[10px] font-mono text-rose-400 font-bold" title={details}>Private</span>
                                  </>
                                )}
                                {status === 'error' && (
                                  <>
                                    <AlertCircle className="w-3.5 h-3.5 text-amber-500" />
                                    <span className="text-[10px] font-mono text-amber-400" title={details}>Check Failed</span>
                                  </>
                                )}
                              </div>
                            </td>

                            {/* Actions */}
                            <td className="p-2 text-center">
                              <div className="flex items-center justify-center gap-2">
                                {status === 'public' ? (
                                  <button
                                    type="button"
                                    onClick={() => handleLoadRegistryLink(link)}
                                    disabled={loadingSpecificId !== null}
                                    className="px-2 py-1 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded text-[10px] font-mono font-bold uppercase tracking-wider flex items-center gap-1 transition-all active:scale-95 cursor-pointer"
                                    id={`btn-load-registry-${link.id}`}
                                  >
                                    {loadingSpecificId === link.id ? (
                                      <Loader2 className="w-3 h-3 animate-spin" />
                                    ) : (
                                      <Check className="w-3 h-3" />
                                    )}
                                    <span>{loadingSpecificId === link.id ? "Loading..." : "Load Page"}</span>
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => checkLinkStatus(link.id, link.url)}
                                    disabled={status === 'checking' || bulkCheckInProgress}
                                    className="px-2 py-1 bg-white/5 hover:bg-white/10 disabled:opacity-50 text-neutral-300 rounded text-[10px] font-mono uppercase transition-all cursor-pointer"
                                    id={`btn-verify-${link.id}`}
                                  >
                                    {status === 'checking' ? "Verifying..." : "Verify Status"}
                                  </button>
                                )}

                                <button
                                  type="button"
                                  onClick={() => {
                                    navigator.clipboard.writeText(link.url);
                                  }}
                                  className="p-1 rounded bg-white/5 hover:bg-white/10 text-neutral-400 hover:text-white transition-all"
                                  title="Copy original Notion URL"
                                  id={`btn-copy-${link.id}`}
                                >
                                  <Copy className="w-3 h-3" />
                                </button>

                                <a
                                  href={`${link.url}?source=copy_link`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="p-1 rounded bg-white/5 hover:bg-white/10 text-neutral-400 hover:text-white transition-all inline-flex items-center"
                                  title="Open in Notion App/Web"
                                  id={`link-external-${link.id}`}
                                >
                                  <ExternalLink className="w-3 h-3" />
                                </a>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {/* Lower Publishing Guide Drawer & Info */}
              <div className="p-3.5 rounded-lg border border-white/10 bg-white/[0.01] flex flex-col md:flex-row items-start md:items-center justify-between gap-3 text-xs select-none">
                <div className="space-y-1">
                  <h4 className="font-mono text-[10px] uppercase tracking-wider font-semibold text-amber-500">🔒 Publishing Notion Pages to Web</h4>
                  <p className="opacity-70 leading-relaxed text-[11px]">
                    To load private pages, open the page in **Notion** &rarr; click **Share** &rarr; click **Publish** &rarr; and click **Publish to Web**. Then, clicking <strong className="text-white">Verify Status</strong> will show it as <span className="text-emerald-400 font-bold">Accessible</span>!
                  </p>
                </div>
                <div className="flex-shrink-0 text-[10px] italic opacity-50">
                  Tip: Copy any link with the copy icon to share it.
                </div>
              </div>

            </div>
          )}

          {/* TAB 1: PUBLIC URL IMPORT */}
          {activeTab === 'url' && (
            <form onSubmit={handleFetchUrl} className="space-y-4">
              <div className="space-y-2">
                <label className="block text-xs font-mono uppercase opacity-70">Notion Public Link</label>
                <div className="flex gap-2">
                  <input
                    type="url"
                    required
                    value={notionUrl}
                    onChange={(e) => setNotionUrl(e.target.value)}
                    placeholder="e.g. https://notion.so/my-workspace/My-Page-ID"
                    disabled={isLoadingUrl}
                    className="flex-1 text-xs px-3 py-2.5 rounded-lg border focus:outline-none focus:ring-1 focus:ring-[#FF8C32] bg-[#151618] border-white/[0.09] text-[#F1F1F1] placeholder-[#585A60]"
                    id="input-notion-url"
                  />
                  <button
                    type="submit"
                    disabled={isLoadingUrl || !notionUrl.trim()}
                    className={`px-4 rounded-lg text-xs font-mono font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                      isLoadingUrl || !notionUrl.trim()
                        ? 'bg-[#292B2E] text-[#A0A0A0] opacity-50 cursor-not-allowed'
                        : 'bg-[#FF8C32] hover:bg-[#ff9a4a] text-[#101112] shadow-md hover:scale-[1.02] active:scale-95'
                    }`}
                    id="btn-submit-url"
                  >
                    {isLoadingUrl ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <ChevronRight className="w-3.5 h-3.5" />}
                    <span>{isLoadingUrl ? "Fetching..." : "Re-skin Page"}</span>
                  </button>
                </div>
              </div>

              {urlError && (
                <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-400 flex items-start gap-2 animate-fade-in">
                  <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
                  <span>{urlError}</span>
                </div>
              )}

              {/* Steps Guide */}
              <div className="p-4 rounded-xl border border-white/[0.08] bg-[#18191B] space-y-2.5">
                <h4 className="font-mono text-[10px] uppercase tracking-wider font-semibold text-[#FF8C32]">How to publish a Notion Page to the Web</h4>
                <ol className="text-xs space-y-2 list-decimal list-inside text-[#A0A0A0] leading-relaxed">
                  <li>Open your document inside your **Notion** application.</li>
                  <li>Click the **Share** button in the top right corner.</li>
                  <li>Select the **Publish** tab and click **Publish to Web**.</li>
                  <li>Copy the resulting **Public Link** and paste it here!</li>
                </ol>
                <div className="text-[10px] italic text-[#585A60] mt-1 border-t border-white/[0.07] pt-2">
                  Tip: Rest assured, our server only reads published static text. No personal workspace credentials or private tokens are accessed.
                </div>
              </div>
            </form>
          )}

          {/* TAB 2: COPY-PASTE CONTENT */}
          {activeTab === 'paste' && (
            <form onSubmit={handleImportPaste} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5 sm:col-span-2">
                  <label className="block text-xs font-mono uppercase text-[#A0A0A0]">Document Title (Optional)</label>
                  <input
                    type="text"
                    value={pastedTitle}
                    onChange={(e) => setPastedTitle(e.target.value)}
                    placeholder="e.g. Project Plan, Book Summary"
                    disabled={isLoadingPaste}
                    className="w-full text-xs px-3 py-2 rounded-lg border focus:outline-none focus:ring-1 focus:ring-[#FF8C32] bg-[#151618] border-white/[0.09] text-[#F1F1F1] placeholder-[#585A60]"
                    id="input-pasted-title"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-mono uppercase text-[#A0A0A0]">Raw Content / Copied Text</label>
                <textarea
                  required
                  rows={8}
                  value={pastedText}
                  onChange={(e) => setPastedText(e.target.value)}
                  placeholder="Paste text copied from Notion here..."
                  disabled={isLoadingPaste}
                  className="w-full text-xs px-3 py-2.5 rounded-lg border focus:outline-none focus:ring-1 focus:ring-[#FF8C32] font-sans leading-relaxed bg-[#151618] border-white/[0.09] text-[#F1F1F1] placeholder-[#585A60]"
                  id="textarea-pasted-content"
                />
              </div>

              <div className="flex items-center justify-between">
                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={enhanceWithAI}
                    onChange={(e) => setEnhanceWithAI(e.target.checked)}
                    disabled={isLoadingPaste}
                    className="accent-[#FF8C32] rounded cursor-pointer"
                    id="checkbox-enhance"
                  />
                  <span className="text-xs text-[#A0A0A0]">Enhance Structure & Typo-check with AI</span>
                </label>

                <button
                  type="submit"
                  disabled={isLoadingPaste || !pastedText.trim()}
                  className={`px-4 py-2 rounded-lg text-xs font-mono font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                    isLoadingPaste || !pastedText.trim()
                      ? 'bg-[#292B2E] text-[#A0A0A0] opacity-50 cursor-not-allowed'
                      : 'bg-[#FF8C32] hover:bg-[#ff9a4a] text-[#101112] shadow-md hover:scale-[1.02] active:scale-95'
                  }`}
                  id="btn-submit-paste"
                >
                  {isLoadingPaste ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : null}
                  <span>{isLoadingPaste ? "AI is processing..." : "Format & Load Page"}</span>
                </button>
              </div>

              {pasteError && (
                <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-500 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
                  <span>{pasteError}</span>
                </div>
              )}
            </form>
          )}

          {/* TAB 3: LIBRARY & PRESETS */}
          {activeTab === 'history' && (
            <div className="space-y-4 select-none">
              {/* Preset Starter Docs */}
              <div className="space-y-2">
                <h4 className="font-mono text-xs uppercase tracking-wider font-semibold opacity-70">🌱 Quick Test Presets</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {STARTER_NOTION_DOCS.map((doc) => (
                    <div 
                      key={doc.id}
                      onClick={() => loadPreset(doc)}
                      className={`p-3.5 rounded-xl border border-white/[0.08] bg-[#18191B] hover:border-[#FF8C32] cursor-pointer transition-all hover:shadow-md flex flex-col justify-between h-28`}
                      id={`preset-card-${doc.id}`}
                    >
                      <div>
                        <h5 className="font-sans font-semibold text-xs leading-snug line-clamp-2 text-[#F1F1F1]">{doc.title}</h5>
                        <p className="text-[10px] text-[#585A60] mt-1 truncate">{doc.url}</p>
                      </div>
                      <span className="text-[10px] font-mono text-[#FF8C32] font-semibold mt-2 self-end flex items-center gap-1">
                        Read Preset <ChevronRight className="w-3 h-3" />
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Saved Document Library */}
              <div className="space-y-2 pt-2 border-t border-white/[0.07]">
                <h4 className="font-mono text-xs uppercase tracking-wider font-semibold text-[#A0A0A0]">Your Saved Pages</h4>
                {savedDocuments.length === 0 ? (
                  <div className="p-6 text-center border border-dashed border-white/[0.08] rounded-xl text-[#585A60] text-xs italic font-mono">
                    Your reading history is empty. Re-skin pages to populate your local library!
                  </div>
                ) : (
                  <div className="space-y-2 max-h-[25vh] overflow-y-auto pr-1">
                    {savedDocuments.map((doc) => (
                      <div 
                        key={doc.id}
                        className="flex items-center justify-between p-2.5 rounded-xl border border-white/[0.08] bg-[#18191B] hover:border-[#FF8C32] transition-all"
                        id={`saved-card-${doc.id}`}
                      >
                        <div 
                          onClick={() => { onImport(doc.title, doc.markdown, doc.url); onClose(); }}
                          className="flex-1 cursor-pointer"
                        >
                          <h5 className="font-sans font-semibold text-xs truncate text-[#F1F1F1]">{doc.title}</h5>
                          <span className="text-[10px] font-mono text-[#585A60]">
                            Saved on {new Date(doc.savedAt).toLocaleDateString()}
                          </span>
                        </div>
                        <button
                          onClick={() => onDeleteSaved(doc.id)}
                          className="p-1 rounded text-red-500 hover:bg-red-500/10 transition-colors ml-2 cursor-pointer"
                          title="Delete Saved Page"
                          id={`btn-delete-saved-${doc.id}`}
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 5: NOTION API INTEGRATION SETTINGS */}
          {activeTab === 'integration' && (
            <div className="space-y-6 animate-fade-in text-sm p-2" id="integration-panel">
              <div className="p-4 rounded-xl bg-[rgba(255,140,50,0.08)] border border-[#FF8C32]/25 flex gap-3 text-[#F1F1F1]">
                <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5 text-[#FF8C32]" />
                <div className="space-y-1">
                  <h4 className="font-bold text-[#FF8C32]">Official Notion API Workspace Integration</h4>
                  <p className="text-xs text-[#A0A0A0] leading-relaxed">
                    By default, Stylo reads public "Publish to Web" Notion links. To import <strong>private</strong> pages directly from your workspace without publishing them publicly, you can hook up an official Notion Integration Token.
                  </p>
                </div>
              </div>

              <div className="space-y-3">
                <label className="block text-xs font-mono uppercase tracking-wider text-[#A0A0A0]">
                  Internal Integration Token / Access Token
                </label>
                <div className="flex gap-2">
                  <input
                    type="password"
                    value={notionToken}
                    onChange={(e) => handleSaveToken(e.target.value)}
                    placeholder="secret_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
                    className="flex-1 font-mono text-xs p-3 rounded-lg border bg-[#151618] border-white/[0.09] text-[#F1F1F1] placeholder-[#585A60] focus:outline-none focus:ring-1 focus:ring-[#FF8C32]"
                    id="integration-token-input"
                  />
                  {notionToken && (
                    <button
                      type="button"
                      onClick={() => handleSaveToken("")}
                      className="px-4 py-2 bg-red-500/10 hover:bg-red-500/20 text-red-400 rounded text-xs font-mono transition-all border border-red-500/20 cursor-pointer"
                    >
                      Clear Key
                    </button>
                  )}
                </div>
                {notionToken ? (
                  <div className="text-xs text-emerald-400 flex items-center gap-1.5 font-mono">
                    <CheckCircle className="w-3.5 h-3.5" />
                    <span>Token saved locally in browser. Stylo will now attempt to load secure blocks via the official Notion API.</span>
                  </div>
                ) : (
                  <div className="text-xs text-neutral-500 italic">
                    Your key is saved locally in your browser's LocalStorage and is never stored on our servers.
                  </div>
                )}
              </div>

              {/* Step by Step Guide with Screenshot alignment */}
              <div className="pt-4 border-t border-white/10 space-y-4">
                <h4 className="font-sans font-semibold text-neutral-200 tracking-tight flex items-center gap-2">
                  <span>How to connect your private pages (3 steps)</span>
                </h4>
                
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="p-3.5 rounded-lg bg-white/[0.02] border border-white/5 space-y-2">
                    <div className="w-6 h-6 rounded-full bg-amber-500/20 text-amber-400 text-xs flex items-center justify-center font-bold font-mono">
                      1
                    </div>
                    <div className="space-y-1">
                      <h5 className="font-bold text-neutral-200 text-xs">Create Connection</h5>
                      <p className="text-[11px] text-neutral-400 leading-relaxed">
                        Go to <a href="https://www.notion.so/my-integrations" target="_blank" rel="noopener noreferrer" className="text-amber-400 underline">notion.so/my-integrations</a>, click <strong>+ New integration</strong>, name it <strong>Slate Notion Connector</strong>, select your workspace, and save.
                      </p>
                    </div>
                  </div>

                  <div className="p-3.5 rounded-lg bg-white/[0.02] border border-white/5 space-y-2">
                    <div className="w-6 h-6 rounded-full bg-amber-500/20 text-amber-400 text-xs flex items-center justify-center font-bold font-mono">
                      2
                    </div>
                    <div className="space-y-1">
                      <h5 className="font-bold text-neutral-200 text-xs">Configure Capabilities</h5>
                      <p className="text-[11px] text-neutral-400 leading-relaxed">
                        Ensure <strong>Read content</strong> and <strong>Read user information</strong> are checked (matching your connection settings). Copy the generated <strong>Internal Integration Token</strong> and paste it above.
                      </p>
                    </div>
                  </div>

                  <div className="p-3.5 rounded-lg bg-white/[0.02] border border-white/5 space-y-2">
                    <div className="w-6 h-6 rounded-full bg-amber-500/20 text-amber-400 text-xs flex items-center justify-center font-bold font-mono">
                      3
                    </div>
                    <div className="space-y-1">
                      <h5 className="font-bold text-neutral-200 text-xs">Share With Connection</h5>
                      <p className="text-[11px] text-neutral-400 leading-relaxed">
                        Open your page in Notion, click the <strong>•••</strong> icon at the top-right, choose <strong>Add Connections</strong>, and select your <strong>Slate Notion Connector</strong>!
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

        </div>
      </div>
    </div>
  );
}
