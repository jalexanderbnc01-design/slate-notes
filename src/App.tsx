/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect, useRef } from "react";
import Markdown from "react-markdown";
import rehypeRaw from "rehype-raw";
import remarkGfm from "remark-gfm";
import { 
  Sliders, 
  Sparkles, 
  BookOpen, 
  Menu, 
  ChevronLeft, 
  ChevronRight, 
  Copy, 
  Check, 
  Printer, 
  X, 
  ExternalLink,
  BookMarked,
  Bookmark,
  Layers,
  MousePointerClick,
  Info,
  RefreshCw,
  ShieldCheck,
  Zap,
  Clock,
  Cpu,
  Settings,
  ChevronsRight,
  Bot
} from "lucide-react";

import { ReadingTheme, TypographySettings, SavedDocument, HighlightNote } from "./types";
import { READING_THEMES, STARTER_NOTION_DOCS } from "./themes";
import { PRESET_REGISTRY_LINKS } from "./data/notionRegistry";
import PagesMenu from "./components/PagesMenu";
import AIAssistant from "./components/AIAssistant";
import ReaderControls from "./components/ReaderControls";
import ImportModal from "./components/ImportModal";
import SettingsModal from "./components/SettingsModal";
import SummaryModal from "./components/SummaryModal";
import NotionWorkspaceEditorModal from "./components/NotionWorkspaceEditorModal";
import AISummaryWidget from "./components/AISummaryWidget";
import MasterDashboard from "./components/MasterDashboard";
import SyncCountdown from "./components/SyncCountdown";
import AIContextMenu from "./components/AIContextMenu";
import AIContextResultCard from "./components/AIContextResultCard";
import { ChatMessage } from "./types";

// Cognitive Upgrades
import RSVPReader from "./components/RSVPReader";
import ReadingAnalyticsWidget from "./components/ReadingAnalyticsWidget";
import InteractiveQuiz from "./components/InteractiveQuiz";
import AudioReader from "./components/AudioReader";
import HighlightsList from "./components/HighlightsList";
import CommandPalette from "./components/CommandPalette";
import { BionicWrapper } from "./components/BionicText";
import CyberneticSheets from "./components/CyberneticSheets";
import AppDialogHost from "./components/AppDialogHost";
import AIApprovalDialog from "./components/AIApprovalDialog";
import { aiGate } from "./lib/aiGate";
import BotCenterModal, { BotCenterTab } from "./components/BotCenterModal";
import { botSystem, useBotSystem } from "./lib/botSystem";
import { useStudioPrefs } from "./lib/studioPrefs";

export default function App() {
  // Themes and Typography State
  const [theme, setTheme] = useState<ReadingTheme>(READING_THEMES[0]); // defaults to Classic Editorial
  const [typography, setTypography] = useState<TypographySettings>({
    fontFamily: "serif",
    fontPairing: "Classic Editorial",
    fontSize: "lg",
    lineHeight: "cozy",
    maxWidth: "narrow",
    align: "left",
    density: "comfortable"
  });

  // Active Document State
  const [activeDoc, setActiveDoc] = useState<SavedDocument>(STARTER_NOTION_DOCS[0]);
  const [showDashboard, setShowDashboard] = useState<boolean>(true);
  const [savedDocs, setSavedDocs] = useState<SavedDocument[]>([]);
  const [isSyncing, setIsSyncing] = useState(false);
  const [loadingRegistryId, setLoadingRegistryId] = useState<string | null>(null);

  const [filterOnlyNotionAPI, setFilterOnlyNotionAPI] = useState<boolean>(() => {
    return localStorage.getItem("stylo_filter_only_notion_api") === "true";
  });

  const handleToggleFilterOnlyNotionAPI = (val: boolean) => {
    setFilterOnlyNotionAPI(val);
    localStorage.setItem("stylo_filter_only_notion_api", val ? "true" : "false");
  };

  // Combined list of all preloaded and custom imported pages
  const allPages = (() => {
    const basePages = [
      ...STARTER_NOTION_DOCS,
      ...savedDocs.filter(doc => !STARTER_NOTION_DOCS.some(starter => starter.id === doc.id || starter.title === doc.title))
    ].map(doc => {
      const saved = savedDocs.find(s => s.id === doc.id || s.title === doc.title);
      return saved ? { ...doc, status: saved.status } : doc;
    });
    if (filterOnlyNotionAPI) {
      return basePages.filter(doc => {
        const isStarter = STARTER_NOTION_DOCS.some(starter => starter.id === doc.id);
        const hasUrl = !!doc.url;
        return !isStarter && hasUrl;
      });
    }
    return basePages;
  })();

  // Interactivity and Layout States
  const [focusMode, setFocusMode] = useState(false);
  const [autoScroll, setAutoScroll] = useState(false);
  const [autoScrollWpm, setAutoScrollWpm] = useState(250);
  const [activeHeadingId, setActiveHeadingId] = useState("");
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [settingsInitialCategory, setSettingsInitialCategory] = useState<any>("connections");
  const [isSummaryOpen, setIsSummaryOpen] = useState(false);
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [isBotCenterOpen, setIsBotCenterOpen] = useState(false);
  const [botCenterTab, setBotCenterTab] = useState<BotCenterTab>("overview");
  const [botCenterBotId, setBotCenterBotId] = useState<string | undefined>(undefined);
  const [botSelectedSnippet, setBotSelectedSnippet] = useState<string>("");
  const [botDocOverride, setBotDocOverride] = useState<{
    id?: string;
    title?: string;
    source?: string;
    content?: string;
    workspace?: string;
  } | null>(null);
  const botState = useBotSystem();
  const { density } = useStudioPrefs();
  
  // Cognitive Reading & Interactive States
  const [bionicMode, setBionicMode] = useState(false);
  const [isRSVPOpen, setIsRSVPOpen] = useState(false);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);
  const [activeRightTab, setActiveRightTab] = useState<'controls' | 'companion' | 'highlights' | 'quiz' | 'stats'>('controls');
  const [highlights, setHighlights] = useState<HighlightNote[]>(() => {
    const saved = localStorage.getItem("stylo_highlights");
    return saved ? JSON.parse(saved) : [];
  });
  const [activeTTSParagraphIndex, setActiveTTSParagraphIndex] = useState<number | null>(null);

  // Contextual AI floating action and inline result card state
  const [contextAIResult, setContextAIResult] = useState<{
    isOpen: boolean;
    action: string | null;
    originalText: string | null;
    result: string | null;
    isLoading: boolean;
  }>({
    isOpen: false,
    action: null,
    originalText: null,
    result: null,
    isLoading: false,
  });

  // Message queue to pass select actions straight into the AIAssistant Chat state
  const [injectedChatQueue, setInjectedChatQueue] = useState<ChatMessage[]>([]);

  // Sidebar Toggles
  const [isLeftSidebarOpen, setIsLeftSidebarOpen] = useState(true);
  const [isRightSidebarOpen, setIsRightSidebarOpen] = useState(true);

  // Sidebar custom widths and resize references
  const leftSidebarRef = useRef<HTMLDivElement | null>(null);
  const rightSidebarRef = useRef<HTMLDivElement | null>(null);
  const [leftSidebarWidth, setLeftSidebarWidth] = useState<number>(280); // R4.2: 280px default
  const [isResizingLeft, setIsResizingLeft] = useState<boolean>(false);
  const [rightSidebarWidth, setRightSidebarWidth] = useState<number>(320); // 320px default
  const [isResizingRight, setIsResizingRight] = useState<boolean>(false);
  const [workspaceWidth, setWorkspaceWidth] = useState(() => window.innerWidth);
  const [workspaceFocus, setWorkspaceFocus] = useState(false);
  const [compactPanel, setCompactPanel] = useState<'left' | 'right' | null>(null);
  const isCompactWorkspace = workspaceWidth < 920;
  const showLeftSidebar = !workspaceFocus && (isCompactWorkspace ? compactPanel === 'left' : isLeftSidebarOpen);
  const showRightSidebar = !workspaceFocus && (isCompactWorkspace ? compactPanel === 'right' : isRightSidebarOpen);
  // Keep requested widths intact when a smaller host temporarily constrains them.
  const sideBudget = Math.max(0, workspaceWidth - 340);
  const requestedSides = (showLeftSidebar ? leftSidebarWidth : 0) + (showRightSidebar ? rightSidebarWidth : 0);
  const sideScale = requestedSides > sideBudget ? sideBudget / requestedSides : 1;
  const visibleLeftWidth = Math.floor(leftSidebarWidth * sideScale);
  const visibleRightWidth = Math.floor(rightSidebarWidth * sideScale);
  const toggleLeftSidebar = () => {
    if (isCompactWorkspace) setCompactPanel(value => value === 'left' ? null : 'left');
    else setIsLeftSidebarOpen(value => !value);
  };
  const toggleRightSidebar = () => {
    if (isCompactWorkspace) setCompactPanel(value => value === 'right' ? null : 'right');
    else setIsRightSidebarOpen(value => !value);
  };


  useEffect(() => {
    const handleResize = () => {
      setWorkspaceWidth(window.innerWidth);
    };
    handleResize();
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  // Resize handlers for sidebars
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (isResizingLeft && leftSidebarRef.current) {
        const rect = leftSidebarRef.current.getBoundingClientRect();
        const newWidth = Math.max(220, Math.min(480, workspaceWidth - 340 - (showRightSidebar ? visibleRightWidth : 0), e.clientX - rect.left));
        setLeftSidebarWidth(newWidth);
      }
      if (isResizingRight && rightSidebarRef.current) {
        const rect = rightSidebarRef.current.getBoundingClientRect();
        const newWidth = Math.max(240, Math.min(440, workspaceWidth - 340 - (showLeftSidebar ? visibleLeftWidth : 0), rect.right - e.clientX));
        setRightSidebarWidth(newWidth);
      }
    };

    const handleMouseUp = () => {
      setIsResizingLeft(false);
      setIsResizingRight(false);
    };

    if (isResizingLeft || isResizingRight) {
      window.addEventListener("mousemove", handleMouseMove);
      window.addEventListener("mouseup", handleMouseUp);
      document.body.style.userSelect = "none";
    } else {
      document.body.style.userSelect = "";
    }

    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
      document.body.style.userSelect = "";
    };
  }, [isResizingLeft, isResizingRight, workspaceWidth, showLeftSidebar, showRightSidebar, visibleLeftWidth, visibleRightWidth]);

  // Floating notifications/toasts
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [scrollProgress, setScrollProgress] = useState(0);
  const [zoomFactor, setZoomFactor] = useState(100);
  const [aiModeLabel, setAiModeLabel] = useState(() => aiGate.getMode());
  const [bridgeStatus, setBridgeStatus] = useState<{
    activePane?: string;
    splitActive?: boolean;
    mode?: string;
    wordCount?: number;
    readTime?: number;
    saveStatus?: string;
    workspace?: string;
    notionStatus?: string;
    pageViewActive?: boolean;
    pageViewZoom?: number;
  } | null>(null);

  useEffect(() => {
    const onStatusUpdate = (ev: Event) => {
      const detail = (ev as CustomEvent).detail;
      if (detail && typeof detail === "object") {
        setBridgeStatus(detail);
      }
    };
    const onAiModeChanged = () => {
      setAiModeLabel(aiGate.getMode());
    };
    const onOpenBotCenter = (ev: Event) => {
      const d = (ev as CustomEvent).detail || {};
      if (d.tab) setBotCenterTab(d.tab as BotCenterTab);
      if (d.botId) setBotCenterBotId(d.botId);
      if (d.selectedText) setBotSelectedSnippet(String(d.selectedText));
      if (d.documentId || d.documentTitle || d.documentContent) {
        setBotDocOverride({
          id: d.documentId,
          title: d.documentTitle,
          source: d.documentSource,
          content: d.documentContent,
          workspace: d.workspace,
        });
      }
      setIsBotCenterOpen(true);
    };
    const onBotApplyProposal = (ev: Event) => {
      const d = (ev as CustomEvent).detail || {};
      if (!d.documentId || !d.afterContent) return;
      setSavedDocs((prev) => {
        const exists = prev.some((docItem) => docItem.id === d.documentId);
        if (!exists) return prev;
        const updated = prev.map((docItem) =>
          docItem.id === d.documentId && !docItem.url
            ? { ...docItem, markdown: String(d.afterContent) }
            : docItem
        );
        localStorage.setItem("notion_reskinner_library", JSON.stringify(updated));
        return updated;
      });
      setActiveDoc((current) =>
        current.id === d.documentId && !current.url
          ? { ...current, markdown: String(d.afterContent) }
          : current
      );
      showToast(`Applied approved suggestion from ${d.botName || "Bot"} to "${d.documentTitle || "document"}".`);
    };
    const onRunBotEvent = (ev: Event) => {
      const d = (ev as CustomEvent).detail || {};
      if (!d.botId) {
        setBotCenterTab("overview");
        setIsBotCenterOpen(true);
        return;
      }
      const targetBot = botSystem.getState().bots.find((b) => b.id === d.botId);
      if (targetBot && !targetBot.enabled) {
        botSystem.updateBot(targetBot.id, { enabled: true });
      }
      const canvas = document.getElementById("reading-article-canvas");
      void botSystem.runBot({
        botId: d.botId,
        operation: d.operation,
        reason: d.reason || "Triggered from Slate workspace",
        documentId: d.documentId || canvas?.dataset?.documentId || activeDoc.id,
        documentTitle: d.documentTitle || bridgeStatus?.workspace ? (document.querySelector("#reading-article-canvas h1")?.textContent?.trim() || activeDoc.title) : activeDoc.title,
        documentSource: d.documentSource || canvas?.dataset?.source || (activeDoc.url ? "notion" : "local"),
        documentContent: d.documentContent || canvas?.innerText || activeDoc.markdown,
        selectedText: d.selectedText,
        workspace: d.workspace || bridgeStatus?.workspace || "Personal",
      });
    };
    (window as any).__slateNotesBots = {
      open: (tab: BotCenterTab = "overview", botId?: string, context?: { documentId?: string; documentTitle?: string; documentSource?: string; documentContent?: string; selectedText?: string; workspace?: string }) => {
        setBotCenterTab(tab);
        if (botId) setBotCenterBotId(botId);
        if (context?.selectedText) setBotSelectedSnippet(context.selectedText);
        if (context && (context.documentId || context.documentTitle || context.documentContent)) {
          setBotDocOverride({
            id: context.documentId,
            title: context.documentTitle,
            source: context.documentSource,
            content: context.documentContent,
            workspace: context.workspace,
          });
        }
        setIsBotCenterOpen(true);
      },
      run: (botId: string, ctx?: any) => onRunBotEvent(new CustomEvent("slate-notes:run-bot", { detail: { botId, ...(ctx || {}) } })),
      getState: () => botSystem.getState(),
      pauseAll: (paused: boolean) => botSystem.pauseAllBots(paused),
    };
    const onOpenSettings = (ev: Event) => {
      const d = (ev as CustomEvent).detail || {};
      const cat = String(d.category || "general");
      setSettingsInitialCategory(cat);
      setIsSettingsOpen(true);
      if (cat === "pageview" || cat === "navigator") {
        setTimeout(() => {
          (document as any).__slatePhase5?.openCategory?.(cat);
        }, 60);
      }
    };
    window.addEventListener("slate-notes:status-update", onStatusUpdate);
    document.addEventListener("slate-notes:status-update", onStatusUpdate);
    window.addEventListener("slate-notes:ai-mode-changed", onAiModeChanged);
    window.addEventListener("slate-notes:open-bot-center", onOpenBotCenter);
    window.addEventListener("slate-notes:run-bot", onRunBotEvent);
    window.addEventListener("slate-notes:bot-apply-proposal", onBotApplyProposal);
    window.addEventListener("slate-notes:open-settings", onOpenSettings);
    document.addEventListener("slate-notes:open-settings", onOpenSettings);
    return () => {
      window.removeEventListener("slate-notes:status-update", onStatusUpdate);
      document.removeEventListener("slate-notes:status-update", onStatusUpdate);
      window.removeEventListener("slate-notes:ai-mode-changed", onAiModeChanged);
      window.removeEventListener("slate-notes:open-bot-center", onOpenBotCenter);
      window.removeEventListener("slate-notes:run-bot", onRunBotEvent);
      window.removeEventListener("slate-notes:bot-apply-proposal", onBotApplyProposal);
      window.removeEventListener("slate-notes:open-settings", onOpenSettings);
      document.removeEventListener("slate-notes:open-settings", onOpenSettings);
    };
  }, [activeDoc, bridgeStatus?.workspace]);

  // Track scanning page IDs and last checked times
  const [scanningIds, setScanningIds] = useState<string[]>([]);
  const [lastCheckedTimes, setLastCheckedTimes] = useState<Record<string, number>>(() => {
    const saved = localStorage.getItem("notion_last_checked_times");
    return saved ? JSON.parse(saved) : {};
  });

  useEffect(() => {
    localStorage.setItem("notion_last_checked_times", JSON.stringify(lastCheckedTimes));
  }, [lastCheckedTimes]);

  // Link statuses for registry links (shared between sidebar and import modals)
  const [linkStatuses, setLinkStatuses] = useState<Record<string, { status: 'idle' | 'checking' | 'public' | 'private' | 'error'; details?: string }>>(() => {
    const saved = localStorage.getItem("notion_link_statuses");
    return saved ? JSON.parse(saved) : {};
  });

  useEffect(() => {
    localStorage.setItem("notion_link_statuses", JSON.stringify(linkStatuses));
  }, [linkStatuses]);

  // Background Auto-check Loop (every 30 seconds)
  /* R7.7: the 1 Hz countdown was moved into <SyncCountdown> so the tick no
   * longer re-renders the whole workspace tree every second. App only holds
   * the 30 s check trigger and a checkEpoch that resets countdown displays. */
  const [checkEpoch, setCheckEpoch] = useState(0);
  const [isAutoChecking, setIsAutoChecking] = useState(false);
  const [autoCheckProgress, setAutoCheckProgress] = useState(0); // percentage 0 - 100

  const getPageTierAndInterval = (id: string, savedAtStr?: string) => {
    const now = Date.now();
    // Presets or items without savedAt are treated as stable (check every 24h)
    if (!savedAtStr) {
      return { tier: 3, interval: 24 * 60 * 60 * 1000, label: "Dormant (Preset)" };
    }
    const savedAt = new Date(savedAtStr).getTime();
    const ageMs = now - savedAt;

    if (ageMs <= 24 * 60 * 60 * 1000) {
      return { tier: 1, interval: 5 * 60 * 1000, label: "Fresh (checks every 5m)" };
    } else if (ageMs <= 7 * 24 * 60 * 60 * 1000) {
      return { tier: 2, interval: 60 * 60 * 1000, label: "Stable (checks every 1h)" };
    } else {
      return { tier: 3, interval: 24 * 60 * 60 * 1000, label: "Dormant (checks every 24h)" };
    }
  };

  const performBackgroundStatusCheck = async (forceAll = false) => {
    if (isAutoChecking) return;
    setIsAutoChecking(true);
    setAutoCheckProgress(0);

    const notionToken = localStorage.getItem("notion_integration_token") || "";
    
    // Build unified target list: static presets + any custom saved documents that have a URL
    const checkTargets: { id: string; url: string; savedAt?: string }[] = [];
    
    // 1. Add all presets
    PRESET_REGISTRY_LINKS.forEach(l => {
      checkTargets.push({ id: l.id, url: l.url });
    });

    // 2. Add any custom saved documents that have a URL and aren't already in presets
    savedDocs.forEach(doc => {
      if (doc.url && !checkTargets.some(t => t.url === doc.url)) {
        checkTargets.push({ id: doc.id, url: doc.url, savedAt: doc.savedAt });
      }
    });

    const now = Date.now();
    const targetsToScan = checkTargets.filter(target => {
      if (forceAll) return true;
      const lastChecked = lastCheckedTimes[target.id] || 0;
      const { interval } = getPageTierAndInterval(target.id, target.savedAt);
      return (now - lastChecked) >= interval;
    });

    const total = targetsToScan.length;
    if (total === 0) {
      setIsAutoChecking(false);
      setCheckEpoch((e) => e + 1);
      return;
    }

    for (let i = 0; i < total; i++) {
      const target = targetsToScan[i];
      
      setScanningIds(prev => [...prev, target.id]);
      setLinkStatuses(prev => ({
        ...prev,
        [target.id]: { status: 'checking', details: "Checking via background thread..." }
      }));

      try {
        const response = await fetch("/api/slate-notes/check-notion-status", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url: target.url, notionToken })
        });

        if (response.ok) {
          const data = await response.json();
          setLinkStatuses(prev => ({
            ...prev,
            [target.id]: { status: data.status, details: data.details }
          }));
          setLastCheckedTimes(prev => ({
            ...prev,
            [target.id]: Date.now()
          }));

          // Automatically refresh the metadata and content of matching saved/imported documents
          const matchedDoc = savedDocs.find(d => d.id === target.id || (d.url && d.url === target.url));
          if (matchedDoc && matchedDoc.url) {
            try {
              const fetchRes = await fetch("/api/slate-notes/fetch-notion", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ url: matchedDoc.url, notionToken })
              });

              if (fetchRes.ok) {
                const fetchData = await fetchRes.json();
                if (fetchData.markdown) {
                  let updatedTitle = matchedDoc.title;
                  const lines = fetchData.markdown.split("\n");
                  const firstHeading = lines.find((line: string) => line.startsWith("# "));
                  if (firstHeading) {
                    updatedTitle = firstHeading.replace("# ", "").trim();
                  }

                  const updatedDoc: SavedDocument = {
                    ...matchedDoc,
                    title: updatedTitle,
                    markdown: fetchData.markdown
                  };

                  // Update in library state
                  setSavedDocs(prev => {
                    const updated = prev.map(d => d.id === matchedDoc.id ? updatedDoc : d);
                    localStorage.setItem("notion_reskinner_library", JSON.stringify(updated));
                    return updated;
                  });

                  // If it's the active reader document, update it dynamically in real time
                  setActiveDoc(currentActive => {
                    if (currentActive.id === matchedDoc.id) {
                      return updatedDoc;
                    }
                    return currentActive;
                  });

                  showToast(`🔄 Auto-synchronized content: "${updatedTitle.substring(0, 20)}..."`);
                }
              }
            } catch (fetchErr) {
              console.error(`Failed to auto-sync content for page ${target.id}:`, fetchErr);
            }
          }
        } else {
          setLinkStatuses(prev => ({
            ...prev,
            [target.id]: { status: 'error', details: `HTTP ${response.status}` }
          }));
        }
      } catch (err: any) {
        setLinkStatuses(prev => ({
          ...prev,
          [target.id]: { status: 'error', details: err.message || "Network error" }
        }));
      }

      setScanningIds(prev => prev.filter(id => id !== target.id));
      setAutoCheckProgress(Math.round(((i + 1) / total) * 100));

      // Small sequential gap (75ms) to prevent server/Notion request pileup and stay rate-limit compliant
      await new Promise(resolve => setTimeout(resolve, 75));
    }

    setIsAutoChecking(false);
    setAutoCheckProgress(0);
    setCheckEpoch((e) => e + 1);
  };

  useEffect(() => {
    /* R7.7: trigger-only cadence. The visible per-second countdown lives in
     * <SyncCountdown>; this interval just fires the background check. */
    const timer = setInterval(() => {
      if (!isAutoChecking) performBackgroundStatusCheck(false);
    }, 30000);
    return () => clearInterval(timer);
  }, [isAutoChecking, savedDocs, lastCheckedTimes]);

  // Load Saved Documents, Highlights, and Stats from the local database backend on startup
  useEffect(() => {
    const loadLocalDb = async () => {
      try {
        const resArticles = await fetch("/api/slate-notes/local/articles");
        if (resArticles.ok) {
          const data = await resArticles.json();
          if (data.articles && data.articles.length > 0) {
            setSavedDocs(data.articles);
            localStorage.setItem("notion_reskinner_library", JSON.stringify(data.articles));
          }
        }

        const resHighlights = await fetch("/api/slate-notes/local/highlights");
        if (resHighlights.ok) {
          const data = await resHighlights.json();
          if (data.highlights) {
            setHighlights(data.highlights);
            localStorage.setItem("stylo_highlights", JSON.stringify(data.highlights));
          }
        }
      } catch (err) {
        console.error("Failed to load local DB state, falling back to localStorage cache", err);
        const saved = localStorage.getItem("notion_reskinner_library");
        if (saved) {
          try {
            setSavedDocs(JSON.parse(saved));
          } catch (e) {
            setSavedDocs([]);
          }
        } else {
          setSavedDocs([STARTER_NOTION_DOCS[1]]);
        }

        const savedHl = localStorage.getItem("stylo_highlights");
        if (savedHl) {
          try {
            setHighlights(JSON.parse(savedHl));
          } catch (e) {
            setHighlights([]);
          }
        }
      }
    };

    loadLocalDb();
  }, []);

  // Update Reading Scroll Progress and active heading intersection
  useEffect(() => {
    const handleScroll = () => {
      const totalHeight = document.documentElement.scrollHeight - window.innerHeight;
      if (totalHeight > 0) {
        const progress = (window.scrollY / totalHeight) * 100;
        setScrollProgress(Math.min(100, Math.max(0, Math.round(progress))));
      } else {
        setScrollProgress(0);
      }
    };

    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, [activeDoc.markdown]);

  // Butter-smooth auto-scrolling engine using RequestAnimationFrame
  useEffect(() => {
    if (!autoScroll) return;

    let lastTime = performance.now();
    let animationFrameId: number;

    const scrollSpeedFactor = autoScrollWpm / 1500; // calibrated for linear smooth reading speed

    const step = (time: number) => {
      const elapsed = time - lastTime;
      lastTime = time;

      // Scroll fractional amount
      const scrollAmount = elapsed * scrollSpeedFactor * 0.15;
      window.scrollBy(0, scrollAmount);

      const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
      if (window.scrollY >= maxScroll - 1) {
        setAutoScroll(false);
        showToast("✨ Finished reading document!");
      } else {
        animationFrameId = requestAnimationFrame(step);
      }
    };

    animationFrameId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(animationFrameId);
  }, [autoScroll, autoScrollWpm]);

  // Monitor visible headings using Intersection Observer
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting);
        if (visible.length > 0) {
          // Choose the topmost intersecting element
          const topElement = visible.reduce((prev, current) => {
            return prev.boundingClientRect.top < current.boundingClientRect.top ? prev : current;
          });
          setActiveHeadingId(topElement.target.id);
        }
      },
      { rootMargin: "-10% 0px -70% 0px" } // trigger as heading reaches top third of screen
    );

    const headingNodes = document.querySelectorAll(".h2-heading-node, .h3-heading-node, h1");
    headingNodes.forEach((node) => observer.observe(node));

    return () => {
      headingNodes.forEach((node) => observer.unobserve(node));
    };
  }, [activeDoc.markdown]);

  // Utility toast dispatcher
  const showToast = (message: string) => {
    setToastMessage(message);
    setTimeout(() => setToastMessage(null), 3000);
  };

  // Keyboard listening event hook for Command Palette and Zoom Controls
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setIsCommandPaletteOpen(prev => !prev);
      } else if ((e.metaKey || e.ctrlKey) && (e.key === "=" || e.key === "+")) {
        e.preventDefault();
        setZoomFactor(prev => Math.min(180, prev + 10));
      } else if ((e.metaKey || e.ctrlKey) && e.key === "-") {
        e.preventDefault();
        setZoomFactor(prev => Math.max(50, prev - 10));
      } else if ((e.metaKey || e.ctrlKey) && e.key === "0") {
        e.preventDefault();
        setZoomFactor(100);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // Dispatch visual toast when zoom changes
  useEffect(() => {
    if (zoomFactor !== 100) {
      showToast(`🔍 Canvas Scale: ${zoomFactor}%`);
    }
  }, [zoomFactor]);

  // Handler for all floating context toolbar actions (Explain, Simplify, Translate, Summarize, Highlight)
  const handleContextAIAction = async (action: string, text: string) => {
    if (action === "highlight") {
      handleSaveHighlight(text, "#F59E0B"); // Save as amber highlight
      return;
    }
    if (action === "run-bot") {
      setBotSelectedSnippet(text);
      setBotDocOverride(null);
      setBotCenterTab("overview");
      setBotCenterBotId("bot-document-editor");
      setIsBotCenterOpen(true);
      return;
    }

    const allowed = await aiGate.request({
      operation: `AI: ${action.charAt(0).toUpperCase() + action.slice(1)}`,
      operationKey: "context-action",
      reason: "Text selection",
      provider: "Local AI (Ollama)",
      model: "llama",
      documentsUsed: [activeDoc?.title || "Current document"],
      estimatedTokens: 200,
      estimatedCost: "Free (local)",
      isLocal: true,
    });
    if (!allowed) return;

    // Initialize state to loading
    setContextAIResult({
      isOpen: true,
      action,
      originalText: text,
      result: null,
      isLoading: true,
    });

    try {
      const response = await fetch("/api/slate-notes/context-action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, text }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || "Failed to process AI action.");
      }

      const data = await response.json();
      setContextAIResult((prev) => ({
        ...prev,
        result: data.result,
        isLoading: false,
      }));
    } catch (err: any) {
      console.error("Context AI action failed:", err);
      setContextAIResult((prev) => ({
        ...prev,
        result: null,
        isLoading: false,
      }));
      showToast(`❌ AI Error: ${err.message || "Failed to analyze"}`);
    }
  };

  // Push contextual AI response directly into the main sidebar AI Companion Chat state
  const handleSendContextResultToChat = () => {
    if (!contextAIResult.originalText || !contextAIResult.result || !contextAIResult.action) return;

    const actionNames: Record<string, string> = {
      explain: "Explain",
      simplify: "Simplify",
      translate: "Translate",
      summarize: "Summarize",
    };

    const actionName = actionNames[contextAIResult.action] || "AI Action";
    
    const userMessage: ChatMessage = {
      id: `user-${Date.now()}`,
      role: "user",
      content: `Please perform a contextual *${actionName}* action on this text:\n\n"${contextAIResult.originalText}"`,
      timestamp: new Date().toISOString()
    };

    const assistantMessage: ChatMessage = {
      id: `assistant-${Date.now() + 1}`,
      role: "assistant",
      content: `Here is the contextual *${actionName}* analysis you requested:\n\n${contextAIResult.result}`,
      timestamp: new Date().toISOString()
    };

    // Open right sidebar and navigate to Companion chat tab
    setIsRightSidebarOpen(true);
    setActiveRightTab("companion");
    
    // Enqueue messages
    setInjectedChatQueue((prev) => [...prev, userMessage, assistantMessage]);
    showToast("💬 Content appended to your AI Companion sidebar!");
  };

  // Annotation Managers
  const handleSaveHighlight = async (selectedText: string, color: string) => {
    const newHighlight: HighlightNote = {
      id: `hl-${Date.now()}`,
      docId: activeDoc.id,
      text: selectedText,
      color,
      createdAt: new Date().toISOString()
    };
    const updated = [newHighlight, ...highlights];
    setHighlights(updated);
    localStorage.setItem("stylo_highlights", JSON.stringify(updated));

    // Persist to local database
    try {
      await fetch("/api/slate-notes/local/highlights", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ highlight: newHighlight })
      });
    } catch (err) {
      console.error("Failed to save highlight to local database", err);
    }

    showToast("🌟 Highlight saved to your notes!");
  };

  const handleDeleteHighlight = async (id: string) => {
    const updated = highlights.filter(h => h.id !== id);
    setHighlights(updated);
    localStorage.setItem("stylo_highlights", JSON.stringify(updated));

    // Delete from local database
    try {
      await fetch(`/api/slate-notes/local/highlights/${id}`, { method: "DELETE" });
    } catch (err) {
      console.error("Failed to delete highlight from local database", err);
    }

    showToast("Highlight deleted.");
  };

  const handleUpdateHighlightNote = async (id: string, note: string) => {
    const original = highlights.find(h => h.id === id);
    if (!original) return;

    const updatedHighlight = { ...original, note };
    const updated = highlights.map(h => h.id === id ? updatedHighlight : h);
    setHighlights(updated);
    localStorage.setItem("stylo_highlights", JSON.stringify(updated));

    // Update in local database
    try {
      await fetch("/api/slate-notes/local/highlights", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ highlight: updatedHighlight })
      });
    } catch (err) {
      console.error("Failed to update highlight note in local database", err);
    }

    showToast("📝 Annotation updated.");
  };

  const handlePushHighlightToNotion = async (highlight: HighlightNote) => {
    try {
      const notionToken = localStorage.getItem("notion_integration_token") || "";
      if (!notionToken) {
        showToast("❌ Connect Notion token in Editor first!");
        return;
      }

      const pageId = activeDoc.id;
      if (pageId.startsWith("welcome")) {
        showToast("⚠️ Connect your own Notion workspace to sync!");
        return;
      }

      showToast("Syncing highlight to Notion...");

      const res = await fetch("/api/slate-notes/notion-append-block", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pageId,
          blockType: "quote",
          text: `Highlight: "${highlight.text}"${highlight.note ? `\nNote: ${highlight.note}` : ""}`,
          notionToken
        })
      });

      if (res.ok) {
        showToast("✅ Successfully synced block quote to Notion!");
      } else {
        const data = await res.json();
        throw new Error(data.error || "Failed to append block to Notion");
      }
    } catch (err: any) {
      console.error("Failed to sync highlight:", err);
      showToast(`❌ Error: ${err.message || "Failed to sync"}`);
    }
  };

  // Background Live Sync/Auto-Update engine for active Notion pages
  useEffect(() => {
    if (!activeDoc.url) return;

    let active = true;
    const autoSyncNotion = async () => {
      setIsSyncing(true);
      try {
        const notionToken = localStorage.getItem("notion_integration_token") || "";
        const response = await fetch("/api/slate-notes/local/sync-notion", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url: activeDoc.url, notionToken })
        });

        if (!active) return;

        if (response.ok) {
          const data = await response.json();
          if (data.article && data.article.markdown !== activeDoc.markdown) {
            // Document has live updates on Notion! Auto-update state in-place.
            setActiveDoc(data.article);
            
            // Sync inside savedDocs library
            setSavedDocs((prev) => {
              const updated = prev.map((d) => d.id === activeDoc.id ? data.article : d);
              localStorage.setItem("notion_reskinner_library", JSON.stringify(updated));
              return updated;
            });

            showToast("🔄 Live page content auto-updated!");
          }
        }
      } catch (err) {
        console.error("Notion live sync failed:", err);
      } finally {
        if (active) {
          setIsSyncing(false);
        }
      }
    };

    // Auto-update after a tiny delay to allow page rendering to finish
    const timer = setTimeout(() => {
      autoSyncNotion();
    }, 800);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [activeDoc.id, activeDoc.url]);

  // Load a Notion Registry document directly from the sidebar
  const handleLoadRegistryLink = async (link: any) => {
    // Check if it's already in our saved / allPages collection
    const existing = allPages.find((p) => p.url === link.url);
    if (existing) {
      setActiveDoc(existing);
      showToast(`📖 Reading saved library page: "${existing.title}"`);
      return;
    }

    setLoadingRegistryId(link.id);
    try {
      const notionToken = localStorage.getItem("notion_integration_token") || "";
      let docTitle = link.title || "Notion Page";
      let docMarkdown = "";

      // 1. Try fast official Notion block fetch (<1s)
      try {
        const response = await fetch("/api/slate-notes/fetch-notion", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url: link.url, notionToken })
        });
        if (response.ok) {
          const data = await response.json();
          if (data.markdown) {
            docMarkdown = data.markdown;
            if (data.title) docTitle = data.title;
          }
        }
      } catch (e) {
        console.warn("Direct fetch-notion failed, trying local sync-notion:", e);
      }

      // 2. Fallback to sync-notion
      if (!docMarkdown) {
        const syncResponse = await fetch("/api/slate-notes/local/sync-notion", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url: link.url, notionToken })
        });
        if (syncResponse.ok) {
          const syncData = await syncResponse.json();
          if (syncData.article?.markdown) {
            docMarkdown = syncData.article.markdown;
            docTitle = syncData.article.title || docTitle;
          }
        }
      }

      if (!docMarkdown) {
        throw new Error("Page not accessible. Ensure page has been shared with your Notion integration.");
      }

      const newDoc: SavedDocument = {
        id: link.id || `notion-${Date.now()}`,
        title: docTitle,
        markdown: docMarkdown,
        url: link.url,
        savedAt: new Date().toISOString()
      };

      setActiveDoc(newDoc);
      setSavedDocs(prev => [newDoc, ...prev.filter(d => d.id !== newDoc.id)]);
      showToast(`📝 Loaded Notion page: "${docTitle.substring(0, 24)}"`);
    } catch (err: any) {
      showToast(`❌ Could not load Notion page: ${err.message || 'Make sure it is shared with your integration.'}`);
    } finally {
      setLoadingRegistryId(null);
    }
  };

  // Import a document
  const handleImportDocument = async (title: string, markdown: string, url?: string) => {
    const newDoc: SavedDocument = {
      id: `doc-${Date.now()}`,
      title,
      markdown,
      url,
      savedAt: new Date().toISOString()
    };

    setActiveDoc(newDoc);
    
    // Save to local state and localStorage backup
    const updated = [newDoc, ...savedDocs.filter(d => d.title !== title)];
    setSavedDocs(updated);
    localStorage.setItem("notion_reskinner_library", JSON.stringify(updated));

    // Save to backend Local DB
    try {
      await fetch("/api/slate-notes/local/articles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ article: newDoc })
      });
    } catch (err) {
      console.error("Failed to save imported document to local server DB", err);
    }

    showToast(`📝 Loaded and skinned: "${title.substring(0, 20)}..."`);
  };

  // Synchronize activeDoc state with savedDocs changes (like status updates)
  useEffect(() => {
    const currentSaved = savedDocs.find(d => d.id === activeDoc.id);
    if (currentSaved && currentSaved.status !== activeDoc.status) {
      setActiveDoc(currentSaved);
    }
  }, [savedDocs, activeDoc.id, activeDoc.status]);

  // Toggle Read Later status
  const handleToggleReadLater = async (docToToggle: SavedDocument) => {
    const isCurrentlyReadLater = docToToggle.status === "read_later";
    const nextStatus = isCurrentlyReadLater ? "default" : "read_later";
    
    const updatedDoc: SavedDocument = {
      ...docToToggle,
      status: nextStatus
    };

    const existsInSavedDocs = savedDocs.some(d => d.id === docToToggle.id);
    let updatedSavedDocs: SavedDocument[];
    if (existsInSavedDocs) {
      updatedSavedDocs = savedDocs.map(d => d.id === docToToggle.id ? updatedDoc : d);
    } else {
      updatedSavedDocs = [updatedDoc, ...savedDocs];
    }

    setSavedDocs(updatedSavedDocs);
    localStorage.setItem("notion_reskinner_library", JSON.stringify(updatedSavedDocs));
    
    if (activeDoc.id === docToToggle.id) {
      setActiveDoc(updatedDoc);
    }

    // Save/update in backend Local DB
    try {
      await fetch("/api/slate-notes/local/articles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ article: updatedDoc })
      });
    } catch (err) {
      console.error("Failed to update status in local server DB", err);
    }

    showToast(isCurrentlyReadLater ? "Removed from Read Later queue" : "📌 Added to Read Later queue");
  };

  // Delete document from library
  const handleDeleteSaved = async (id: string) => {
    const updated = savedDocs.filter(d => d.id !== id);
    setSavedDocs(updated);
    localStorage.setItem("notion_reskinner_library", JSON.stringify(updated));
    if (activeDoc.id === id) {
      setActiveDoc(STARTER_NOTION_DOCS[0]);
    }

    // Delete from backend Local DB
    try {
      await fetch(`/api/slate-notes/local/articles/${id}`, { method: "DELETE" });
    } catch (err) {
      console.error("Failed to delete document from local server DB", err);
    }

    showToast("🗑️ Document removed from library");
  };

  // Copy raw Markdown content to clipboard
  const handleCopyMarkdown = async () => {
    try {
      await navigator.clipboard.writeText(activeDoc.markdown);
      showToast("📋 Clean Markdown copied to clipboard!");
    } catch (e) {
      showToast("❌ Failed to copy markdown");
    }
  };

  // Trigger system styled print dialog
  const handlePrint = () => {
    window.print();
  };

  // Scroll to Table of Contents Item
  const handleToCItemClick = (id: string) => {
    const element = document.getElementById(id);
    if (element) {
      element.scrollIntoView({ behavior: "smooth", block: "start" });
      setActiveHeadingId(id);
    }
  };

  // Typography state parsing mapping classes
  const fontClass = 
    typography.fontFamily === 'serif' ? 'font-serif' : 
    typography.fontFamily === 'mono' ? 'font-mono' : 'font-sans';
  
  const sizeClass = 
    typography.fontSize === 'sm' ? 'text-scale-sm' : 
    typography.fontSize === 'md' ? 'text-scale-md' : 
    typography.fontSize === 'lg' ? 'text-scale-lg' : 'text-scale-xl';
  
  const lineHeightClass = 
    typography.lineHeight === 'compact' ? 'space-y-3.5 leading-normal' : 
    typography.lineHeight === 'cozy' ? 'space-y-6 leading-relaxed' : 'space-y-8.5 leading-loose';

  // Reading margins are proportional; the document surface always fills its workspace.
  const readingMargin = typography.maxWidth === 'narrow' ? '6%' : typography.maxWidth === 'medium' ? '3%' : '0%';

  const densityPaddingClass = 
    typography.density === 'comfortable' ? 'px-6 sm:px-12 md:px-20 py-12 sm:py-20 md:py-24' :
    typography.density === 'compact' ? 'px-4 sm:px-8 md:px-12 py-8 sm:py-12 md:py-14' :
    'px-2 sm:px-4 md:px-6 py-4 sm:py-6 md:py-8';

  const alignClass = 
    typography.align === 'justify' ? 'text-justify' : 'text-left';

  const headerFontClass = typography.fontFamily === 'serif' ? 'font-serif font-black tracking-tighter' : 'font-sans font-black tracking-tight';

  // Statistics counters
  const wordCount = activeDoc.markdown.split(/\s+/).filter(Boolean).length;
  const readingTime = Math.max(1, Math.ceil(wordCount / 225));

  // Dynamic markdown preprocessing to inject contextual AI text selection amber highlights
  const getProcessedMarkdown = () => {
    let md = activeDoc.markdown;
    if (contextAIResult.isOpen && contextAIResult.originalText) {
      const textToHighlight = contextAIResult.originalText;
      // Escape special characters to construct regex safely
      const escapedText = textToHighlight.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&');
      try {
        const regex = new RegExp(`(${escapedText})`, 'gi');
        // Wrap the match with a beautiful styled raw HTML tag
        md = md.replace(regex, `<mark class="bg-amber-500/25 dark:bg-amber-500/35 border-b border-amber-500/50 px-1 py-0.5 rounded text-inherit shadow-sm">$1</mark>`);
      } catch (e) {
        md = md.replace(textToHighlight, `<mark class="bg-amber-500/25 dark:bg-amber-500/35 border-b border-amber-500/50 px-1 py-0.5 rounded text-inherit shadow-sm">${textToHighlight}</mark>`);
      }
    }
    return md;
  };

  const processedMarkdown = getProcessedMarkdown();

  return (
    <div className={`h-screen overflow-hidden flex flex-col transition-all duration-300 bg-[#101012] text-[#F2F2F3]`} id="app-viewport">
      
      {/* TOP WORKSPACE TITLEBAR */}
      <header className="sticky top-0 z-40 w-full h-11 min-h-11 border-b border-white/[0.07] border-b-[rgba(255,255,255,0.07)] bg-[#18181A] select-none text-[#F2F2F3] no-print">
        <div className="notes-workspace-header w-full px-2.5 h-[42px] min-h-[42px] flex items-center justify-between gap-2.5">

          {/* Left: Sidebar Toggle + Workspace Breadcrumb (R3.1: brand lockup
              removed — the Slate OS window title already identifies the app) */}
          <div className="flex items-center gap-2 shrink-0 min-w-0">
            <button
              onClick={toggleLeftSidebar}
              disabled={workspaceFocus}
              aria-expanded={showLeftSidebar}
              aria-controls="left-sidebar"
              className="p-1.5 rounded-md hover:bg-[#303033] text-[#A1A1A6] hover:text-[#F2F2F3] transition-colors cursor-pointer"
              title="Toggle Navigator"
              aria-label="Toggle Navigator"
              id="header-btn-toggle-left"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="hidden xl:flex items-center gap-1.5 text-xs text-[#A1A1A6] pl-2 border-l border-white/[0.07] max-w-[300px] min-w-0">
              <span className="text-[#8A8D94] shrink-0">Slate Vault</span>
              <span className="text-[#8A8D94] shrink-0">/</span>
              <span className="text-[#F2F2F3] font-medium truncate">
                {showDashboard ? "Workspace Hub" : activeDoc.title}
              </span>
            </div>
          </div>

          {/* Center/Right: Liquid Glass Island Controls */}
          <div className="flex items-center gap-2.5 shrink-0">
            <nav className="reading-toolbar-island gap-0.5" aria-label="Reading Controls">
              <button
                id="header-btn-workspace"
                onClick={() => setShowDashboard(true)}
                className={`px-2.5 py-1 rounded-full text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  showDashboard ? "bg-[#FF9038] text-[#101012] font-semibold" : "text-[#A1A1A6] hover:text-[#F2F2F3]"
                }`}
              >
                Workspace
              </button>
              <button
                id="header-btn-rsvp"
                onClick={() => setIsRSVPOpen(true)}
                className="px-2.5 py-1 rounded-full text-xs font-medium text-[#A1A1A6] hover:text-[#F2F2F3] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                title="Open RSVP Speed Reader"
              >
                RSVP
              </button>
              <button
                id="header-btn-bionic"
                onClick={() => setBionicMode(prev => !prev)}
                aria-pressed={bionicMode}
                className={`px-2.5 py-1 rounded-full text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  bionicMode ? "bg-[#FF9038] text-[#101012] font-semibold" : "text-[#A1A1A6] hover:text-[#F2F2F3]"
                }`}
                title="Toggle Bionic Reading"
              >
                Bionic
              </button>
              <button
                id="header-btn-workspace-focus"
                onClick={() => setWorkspaceFocus(value => !value)}
                aria-pressed={workspaceFocus}
                className={`px-2.5 py-1 rounded-full text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  workspaceFocus ? "bg-[#FF9038] text-[#101012] font-semibold" : "text-[#A1A1A6] hover:text-[#F2F2F3]"
                }`}
              >
                {workspaceFocus ? 'Exit Focus' : 'Focus'}
              </button>
            </nav>

            <span className="slate-header-divider hidden sm:inline-block" aria-hidden="true" />

            <button
              onClick={() => setIsCommandPaletteOpen(true)}
              className="notes-header-compact h-7 min-h-7 py-0 px-2 rounded-md hover:bg-[#303033] text-xs font-medium flex items-center gap-1.5 transition-colors text-[#A1A1A6] hover:text-[#F2F2F3] whitespace-nowrap shrink-0 cursor-pointer"
              title="Open Command Palette (Cmd+K)"
              id="header-btn-palette"
            >
              <Zap className="w-4 h-4 text-[#FF9038]" />
              <span className="hidden sm:inline">Commands</span>
              <kbd className="hidden lg:inline bg-white/[0.06] px-1 py-0.5 rounded text-[10px] font-mono text-[#A1A1A6]">⌘K</kbd>
            </button>

            <button
              onClick={() => {
                setBotCenterTab("overview");
                setIsBotCenterOpen(true);
              }}
              className="notes-header-compact h-7 min-h-7 py-0 px-2 rounded-md hover:bg-[#303033] text-xs font-medium flex items-center gap-1.5 transition-colors text-[#A1A1A6] hover:text-[#F2F2F3] whitespace-nowrap shrink-0 cursor-pointer relative"
              title="Open Slate Notes Bot Center"
              id="header-btn-bots"
            >
              <Bot className="w-4 h-4 text-[#FF9038]" />
              <span className="hidden sm:inline">Bots</span>
              {botState.approvals.filter((a) => a.status === "pending").length > 0 && (
                <span className="px-1 rounded bg-[#FF9038] text-[#101012] text-[10px] font-bold font-mono leading-tight">
                  {botState.approvals.filter((a) => a.status === "pending").length}
                </span>
              )}
            </button>

            <span className="slate-header-divider hidden sm:inline-block" aria-hidden="true" />

            <button
              onClick={toggleRightSidebar}
              disabled={workspaceFocus}
              aria-expanded={showRightSidebar}
              aria-controls="right-sidebar"
              className={`h-7 min-h-7 py-0 px-2.5 rounded-md border transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                showRightSidebar
                  ? "border-[#FF9038]/30 bg-[#FF9038]/10 text-[#FF9038]"
                  : "border-white/[0.07] bg-white/[0.03] hover:bg-[#303033] text-[#A1A1A6] hover:text-[#F2F2F3]"
              }`}
              title="Toggle Inspector"
              aria-label="Toggle Inspector"
              id="header-btn-toggle-right"
            >
              <Sparkles className="w-4 h-4" />
              <span className="text-xs font-medium hidden lg:inline">Inspector</span>
            </button>

            <span className="slate-header-divider hidden lg:inline-block" aria-hidden="true" />

            <button
              onClick={() => setIsSettingsOpen(true)}
              className="py-1.5 px-2 rounded-md hover:bg-[#303033] text-xs font-medium flex items-center gap-1.5 transition-colors text-[#A1A1A6] hover:text-[#F2F2F3] whitespace-nowrap shrink-0 cursor-pointer"
              title="Open Settings & Unified Hub"
              id="header-btn-settings"
            >
              <Settings className="w-4 h-4 text-[#FF9038]" />
              <span className="text-xs font-medium hidden lg:inline">Settings</span>
            </button>
          </div>

        </div>
        {/* R7.5: the header progress bar was always hidden by the bridge; reading
            progress is shown as "% read" in the document footer instead. */}
      </header>

      {/* THREE-COLUMN WORKSPACE CANVAS */}
      <div className="notes-workspace flex-1 min-h-0 overflow-hidden w-full flex relative bg-[#1C1C1E]" data-focus-mode={workspaceFocus}>
        
        {/* COLUMN 1: LEFT OUTLINE / HISTORY SIDEBAR */}
        {( 
          <aside 
            ref={leftSidebarRef}
            hidden={!showLeftSidebar}
            style={{ width: `var(--slate-left-width, ${visibleLeftWidth}px)` }}
            aria-label="Navigator"
            className="notes-workspace-sidebar flex-shrink-0 border-r border-white/[0.07] no-print bg-[#18181A] select-none flex flex-col relative overflow-hidden"
            id="left-sidebar"
          >
            {/* Navigator tree — fills the sidebar from top to bottom */}
            <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
              <PagesMenu
                allPages={allPages}
                activeDoc={activeDoc}
                setActiveDoc={(doc) => {
                  setActiveDoc(doc);
                  setShowDashboard(false);
                }}
                activeHeadingId={activeHeadingId}
                onToCItemClick={handleToCItemClick}
                onDeletePage={handleDeleteSaved}
                onOpenImport={() => {
                  setSettingsInitialCategory("import-sources");
                  setIsSettingsOpen(true);
                }}
                onOpenSettings={(cat) => {
                  setSettingsInitialCategory(cat || "connections");
                  setIsSettingsOpen(true);
                }}
                onCollapse={toggleLeftSidebar}
                theme={theme}
                isSyncing={isSyncing}
                loadingRegistryId={loadingRegistryId}
                onLoadRegistryLink={(link) => {
                  handleLoadRegistryLink(link);
                  setShowDashboard(false);
                }}
                linkStatuses={linkStatuses}
                scanningIds={scanningIds}
                filterOnlyNotionAPI={filterOnlyNotionAPI}
                onToggleFilterOnlyNotionAPI={handleToggleFilterOnlyNotionAPI}
                showDashboard={showDashboard}
                setShowDashboard={setShowDashboard}
                onToggleReadLater={handleToggleReadLater}
              />
            </div>

            {/* Document Source */}
            <div className="p-3.5 rounded-lg border border-white/[0.07] bg-[#202124]/60 text-[#F2F2F3] space-y-2">
              <h4 className="font-mono text-[10px] uppercase tracking-wider font-semibold text-[#585A60]">Document Source</h4>
              <div className="text-xs space-y-1.5">
                <p className="font-medium text-[#F2F2F3] truncate">{activeDoc.title}</p>
                {activeDoc.url ? (
                  <a 
                    href={activeDoc.url} 
                    target="_blank" 
                    rel="noreferrer" 
                    className="text-[#FF9038] hover:underline flex items-center gap-1 text-[11px]"
                    id="doc-source-link"
                  >
                    <ExternalLink className="w-3 h-3" />
                    <span>View original page</span>
                  </a>
                ) : (
                  <span className="text-[11px] font-mono text-[#A1A1A6] flex items-center gap-1">
                    <MousePointerClick className="w-3 h-3" />
                    Local / Pasted Page
                  </span>
                )}
              </div>
            </div>

            {/* Background Sync Monitor */}
            <div className={`p-3.5 rounded-lg border ${isAutoChecking ? 'border-[#FF9038]/30 bg-[#FF9038]/[0.05]' : 'border-white/[0.07] bg-[#202124]/60'} text-[#F2F2F3] space-y-2.5 transition-colors duration-200`}>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <ShieldCheck className={`w-3.5 h-3.5 ${isAutoChecking ? 'text-[#FF9038]' : 'text-emerald-400'}`} />
                  <h4 className="font-mono text-[10px] uppercase tracking-wider font-semibold text-[#A1A1A6]">
                    Sync Monitor
                  </h4>
                </div>
                <span className={`text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded ${
                  isAutoChecking
                    ? 'text-[#FF9038] bg-[#FF9038]/15'
                    : 'text-emerald-400 bg-emerald-500/10'
                }`}>
                  {isAutoChecking ? 'Syncing' : 'Ready'}
                </span>
              </div>

              <div className="text-xs space-y-2">
                {isAutoChecking ? (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] text-[#A1A1A6]">
                      <span className="flex items-center gap-1">
                        <RefreshCw className="w-3 h-3 animate-spin text-[#FF9038]" />
                        <span>Checking pages...</span>
                      </span>
                      <span className="font-semibold text-[#FF9038] font-mono tabular-nums">{autoCheckProgress}%</span>
                    </div>
                    <div className="w-full h-1 bg-white/[0.08] rounded-full overflow-hidden">
                      <div 
                        className="h-full bg-[#FF9038] transition-all duration-150 rounded-full"
                        style={{ width: `${autoCheckProgress}%` }}
                      />
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2 text-[11px] text-[#A1A1A6]">
                    <div className="grid grid-cols-3 gap-1.5 text-[10px] font-mono text-center">
                      <div className="bg-white/[0.02] border border-white/[0.06] rounded p-1.5">
                        <div className="text-[#FF9038] font-semibold">Fresh</div>
                        <div className="text-xs text-[#F2F2F3] mt-0.5 font-semibold tabular-nums">
                          {(() => {
                            let count = 0;
                            savedDocs.forEach(d => {
                              if (d.url && getPageTierAndInterval(d.id, d.savedAt).tier === 1) count++;
                            });
                            PRESET_REGISTRY_LINKS.forEach(p => {
                              if (getPageTierAndInterval(p.id).tier === 1) count++;
                            });
                            return count;
                          })()}
                        </div>
                      </div>
                      <div className="bg-white/[0.02] border border-white/[0.06] rounded p-1.5">
                        <div className="text-emerald-400 font-semibold">Stable</div>
                        <div className="text-xs text-[#F2F2F3] mt-0.5 font-semibold tabular-nums">
                          {(() => {
                            let count = 0;
                            savedDocs.forEach(d => {
                              if (d.url && getPageTierAndInterval(d.id, d.savedAt).tier === 2) count++;
                            });
                            PRESET_REGISTRY_LINKS.forEach(p => {
                              if (getPageTierAndInterval(p.id).tier === 2) count++;
                            });
                            return count;
                          })()}
                        </div>
                      </div>
                      <div className="bg-white/[0.02] border border-white/[0.06] rounded p-1.5">
                        <div className="text-[#A1A1A6] font-semibold">Static</div>
                        <div className="text-xs text-[#F2F2F3] mt-0.5 font-semibold tabular-nums">
                          {(() => {
                            let count = 0;
                            savedDocs.forEach(d => {
                              if (d.url && getPageTierAndInterval(d.id, d.savedAt).tier === 3) count++;
                            });
                            PRESET_REGISTRY_LINKS.forEach(p => {
                              if (getPageTierAndInterval(p.id).tier === 3) count++;
                            });
                            return count;
                          })()}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 text-[10px] text-[#A1A1A6] font-mono pt-1.5 border-t border-white/[0.06] tabular-nums">
                      <Clock className="w-3 h-3 text-[#FF9038]" />
                      <span>Next check in <strong className="text-[#F2F2F3]"><SyncCountdown isAutoChecking={isAutoChecking} checkEpoch={checkEpoch} /></strong></span>
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  disabled={isAutoChecking}
                  onClick={() => performBackgroundStatusCheck(true)}
                  className={`w-full py-1.5 px-2.5 rounded-md font-sans text-xs font-medium flex items-center justify-center gap-1.5 transition-colors border ${
                    isAutoChecking 
                      ? 'bg-white/[0.03] border-white/[0.07] text-[#585A60] cursor-not-allowed' 
                      : 'bg-[#FF9038]/10 border-[#FF9038]/30 text-[#FF9038] hover:bg-[#FF9038]/20 cursor-pointer'
                  }`}
                  id="daemon-scan-now-btn"
                >
                  <RefreshCw className={`w-3 h-3 ${isAutoChecking ? 'animate-spin' : ''}`} />
                  <span>{isAutoChecking ? 'Checking...' : 'Check All Pages'}</span>
                </button>
              </div>
            </div>

            {/* Left Sidebar Resize Handle */}
            {(
              <div 
                onMouseDown={() => setIsResizingLeft(true)}
                className={`absolute top-0 right-0 w-1.5 h-full cursor-col-resize z-50 group flex items-center justify-center transition-all ${
                  isResizingLeft ? "bg-[#FF9038]/20" : "hover:bg-[#FF9038]/10"
                }`}
                title="Resize Navigator"
                role="separator"
                aria-label="Resize Navigator"
                aria-orientation="vertical"
              >
                <div className={`w-[2px] h-10 rounded bg-white/15 group-hover:bg-[#FF9038] transition-all ${
                  isResizingLeft ? "bg-[#FF9038] h-16" : ""
                }`} />
              </div>
            )}
          </aside>
        )}

        {/* COLUMN 2: CENTER READER STAGE */}
        <main id="notes-document-workspace" className="notes-workspace-center flex-1 p-4 sm:p-6 flex flex-col transition-colors duration-300 relative bg-[#1C1C1E] overflow-y-auto scrollbar-thin" aria-label="Document Workspace">
          
          {showDashboard ? (
            <MasterDashboard
              allPages={allPages}
              setActiveDoc={(doc) => {
                setActiveDoc(doc);
                setShowDashboard(false);
              }}
              onOpenImport={() => setIsImportOpen(true)}
              onOpenCommandPalette={() => setIsCommandPaletteOpen(true)}
              theme={theme}
              isAutoChecking={isAutoChecking}
              checkEpoch={checkEpoch}
              autoCheckProgress={autoCheckProgress}
            />
          ) : (
            <>
              {/* Automatic Top-Right AI Smart Summary Widget */}
              <AISummaryWidget 
                documentId={activeDoc.id}
                documentContent={activeDoc.markdown}
                documentTitle={activeDoc.title}
                theme={theme}
                focusMode={focusMode}
              />

              <article 
                className={`w-full max-w-[820px] mx-auto min-w-0 print-container transition-all duration-300 ${focusMode ? "zen-active" : ""} ${theme.cardBg} ${theme.shadow} rounded-lg overflow-hidden border border-white/[0.07]`}
                style={{ fontSize: `${zoomFactor}%` }}
                id="reading-article-canvas"
              >
                {/* Notion-style Cover Strip */}
                <div className="h-24 w-full bg-gradient-to-br from-[#202227] to-[#151619] border-b border-white/[0.07] relative no-print">
                  <div className="absolute bottom-3 right-5 flex items-center gap-3 text-[11px] font-mono text-[#A1A1A6] tabular-nums">
                    <span>{scrollProgress}% read</span>
                    <span aria-hidden="true">·</span>
                    <span>{readingTime} min</span>
                  </div>
                </div>

                {/* Content Wrap */}
                <div className={densityPaddingClass} style={{ paddingInline: `clamp(20px, ${readingMargin}, 56px)` }}>
                  {/* Semantic Header Block */}
                  <div className="border-b border-white/[0.07] pb-6 mb-8">
                    <div className="mb-4 flex items-center justify-between select-none no-print gap-4">
                      <span className="text-xs font-mono text-[#FF9038] font-medium">
                        {theme.name}
                      </span>
                      <button
                        onClick={() => handleToggleReadLater(activeDoc)}
                        className={`flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium border transition-colors cursor-pointer ${
                          activeDoc.status === 'read_later'
                            ? "bg-[#FF9038]/15 border-[#FF9038]/40 text-[#FF9038]"
                            : "bg-white/[0.03] hover:bg-[#303033] border-white/[0.08] text-[#A1A1A6] hover:text-[#F2F2F3]"
                        }`}
                        title={activeDoc.status === 'read_later' ? "Remove from Read Later" : "Mark as Read Later"}
                        id="btn-article-read-later-toggle"
                      >
                        <Bookmark className={`w-3 h-3 ${activeDoc.status === 'read_later' ? "fill-current" : ""}`} />
                        <span>{activeDoc.status === 'read_later' ? 'Saved' : 'Read Later'}</span>
                      </button>
                    </div>
                    <h1 className={`${headerFontClass} heading-scale-title leading-[1.12] mb-5 text-balance`}>
                      {activeDoc.title}
                    </h1>
                    {/* Notion Property Meta Rows */}
                    <div className="flex flex-col gap-2 pt-3 border-t border-white/[0.07] text-xs select-none">
                      <div className="grid grid-cols-[130px_1fr] items-center">
                        <span className="text-[#585A60] font-medium">Origin</span>
                        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-[#FF9038]/10 text-[#FF9038] border border-[#FF9038]/25 w-fit text-[11px] font-medium">
                          {activeDoc.url ? "Notion Workspace" : "Local Sanctuary"}
                        </span>
                      </div>
                      <div className="grid grid-cols-[130px_1fr] items-center">
                        <span className="text-[#585A60] font-medium">Reading Metrics</span>
                        <span className="text-[#A1A1A6] font-mono text-[11px] tabular-nums">
                          {readingTime} min read · {wordCount} words
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Markdown rendered body with custom elements tied to layout settings */}
                  <div id="reader-article-body" className={`markdown-body ${fontClass} ${sizeClass} ${lineHeightClass} ${alignClass}`}>
                    <Markdown
                      rehypePlugins={[rehypeRaw]}
                      remarkPlugins={[remarkGfm]}
                      components={{
                        h1: ({ children }) => (
                          <h1 className={`${headerFontClass} heading-scale-1 mt-12 mb-5 border-b border-white/[0.07] pb-3 text-balance`}>
                            {children}
                          </h1>
                        ),
                        h2: ({ children }) => {
                          const id = String(children)
                            .toLowerCase()
                            .replace(/[^\w\s-]/g, "")
                            .replace(/\s+/g, "-");
                          return (
                            <h2 
                              id={id} 
                              className={`${headerFontClass} heading-scale-2 mt-10 mb-4 pb-2 border-b border-white/[0.07] scroll-mt-20 h2-heading-node`}
                            >
                              {children}
                            </h2>
                          );
                        },
                        h3: ({ children }) => {
                          const id = String(children)
                            .toLowerCase()
                            .replace(/[^\w\s-]/g, "")
                            .replace(/\s+/g, "-");
                          return (
                            <h3 
                              id={id} 
                              className={`${headerFontClass} heading-scale-3 mt-8 mb-3 scroll-mt-20 h3-heading-node`}
                            >
                              {children}
                            </h3>
                          );
                        },
                        p: ({ children }) => {
                          const content = bionicMode ? <BionicWrapper>{children}</BionicWrapper> : children;
                          return (
                            <p className="mb-5 leading-relaxed paragraph-focus-block">
                              {content}
                            </p>
                          );
                        },
                        blockquote: ({ children }) => (
                          <blockquote className={`my-6 p-4 rounded-md ${theme.calloutBg} text-base font-serif italic`}>
                            {children}
                          </blockquote>
                        ),
                        ul: ({ children }) => <ul className="list-disc pl-6 mb-5 space-y-2">{children}</ul>,
                        ol: ({ children }) => <ol className="list-decimal pl-6 mb-5 space-y-2">{children}</ol>,
                        li: ({ children }) => {
                          const content = bionicMode ? <BionicWrapper>{children}</BionicWrapper> : children;
                          return <li className="leading-relaxed">{content}</li>;
                        },
                        pre: ({ children }) => (
                          <pre className={`p-4 rounded-md overflow-x-auto my-6 border border-white/[0.07] ${theme.codeBg} font-mono text-xs scrollbar-thin leading-normal`}>
                            {children}
                          </pre>
                        ),
                        code: ({ children }) => (
                          <code className="px-1.5 py-0.5 rounded bg-white/[0.06] font-mono text-xs font-medium text-[#FF9038]">
                            {children}
                          </code>
                        ),
                        table: ({ children }) => (
                          <div className="sn-doc-table-wrap overflow-x-auto my-6 rounded-md border border-white/[0.07]">
                            <table className="w-full text-left text-xs sm:text-sm border-collapse">{children}</table>
                          </div>
                        ),
                        thead: ({ children }) => <thead className="bg-white/[0.04] font-semibold font-mono uppercase tracking-wider text-xs">{children}</thead>,
                        th: ({ children }) => <th className="p-3.5 border-b border-white/[0.08]">{children}</th>,
                        td: ({ children }) => <td className="p-3.5 border-b border-white/[0.06] opacity-90">{children}</td>,
                        hr: () => <hr className="my-10 border-t border-white/[0.07]" />,
                        a: ({ href, children }) => (
                          <a href={href} target="_blank" rel="noreferrer" className="underline font-medium text-[#FF9038] hover:text-[#FF9C4D] transition-colors">
                            {children}
                          </a>
                        )
                      }}
                    >
                      {processedMarkdown}
                    </Markdown>
                  </div>

                  {/* Finished footer signpost */}
                  <div className="mt-16 pt-6 border-t border-white/[0.07] text-center text-[#585A60] font-mono text-xs select-none">
                    End of document · Slate Notes
                  </div>
                </div>
              </article>
            </>
          )}

          {/* Inline AI Contextual Analysis Insight Card */}
          <AIContextResultCard
            isOpen={contextAIResult.isOpen}
            onClose={() => setContextAIResult((prev) => ({ ...prev, isOpen: false }))}
            action={contextAIResult.action}
            originalText={contextAIResult.originalText}
            result={contextAIResult.result}
            isLoading={contextAIResult.isLoading}
            theme={theme}
            onSendToChat={handleSendContextResultToChat}
          />
        </main>

        {/* COLUMN 3: RIGHT PANEL CONTROLS & AI ASSISTANT */}
        {(
          <aside 
            ref={rightSidebarRef}
            hidden={!showRightSidebar}
            style={{ width: `var(--slate-right-width, ${visibleRightWidth}px)` }}
            aria-label="Inspector"
            className="notes-workspace-sidebar flex-shrink-0 border-l border-white/[0.07] bg-[#18181A] no-print select-none relative overflow-hidden flex flex-col"
            id="right-sidebar"
          >
            {/* Inspector header row — mirrors Navigator workspace row */}
            <div className="flex items-center h-[36px] px-3 border-b border-white/[0.06] shrink-0 select-none">
              <Sparkles className="w-3.5 h-3.5 text-[#A1A1A6] mr-1.5 flex-shrink-0" />
              <span className="flex-1 text-sm font-medium text-[#F2F2F3] truncate">Inspector</span>
              <button
                onClick={toggleRightSidebar}
                className="p-1 hover:bg-white/[0.08] rounded text-[#A1A1A6] hover:text-[#F2F2F3] transition-colors"
                title="Collapse Inspector"
                id="btn-inspector-collapse"
              >
                <ChevronsRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Scrollable inspector content */}
            <div className="flex-1 overflow-y-auto scrollbar-thin p-3 space-y-3">

            {/* Right Sidebar Segmented Tabs */}
            <div className="flex bg-[#151618] p-1 rounded-lg border border-white/[0.07] select-none text-[#F2F2F3] overflow-x-auto scrollbar-none gap-0.5" id="sidebar-tabs-bar">
              <button
                onClick={() => setActiveRightTab('controls')}
                className={`flex-1 py-1.5 text-center rounded-md text-[11px] font-medium transition-colors flex items-center justify-center shrink-0 px-2 cursor-pointer whitespace-nowrap ${
                  activeRightTab === 'controls' ? 'bg-[#FF9038] text-[#101012] font-semibold' : 'text-[#A1A1A6] hover:bg-[#303033] hover:text-[#F2F2F3]'
                }`}
                title="Theme & Type Controls"
              >
                Control
              </button>
              <button
                onClick={() => setActiveRightTab('companion')}
                className={`flex-1 py-1.5 text-center rounded-md text-[11px] font-medium transition-colors flex items-center justify-center shrink-0 px-2 cursor-pointer whitespace-nowrap ${
                  activeRightTab === 'companion' ? 'bg-[#FF9038] text-[#101012] font-semibold' : 'text-[#A1A1A6] hover:bg-[#303033] hover:text-[#F2F2F3]'
                }`}
                title="AI RAG Chat Assistant"
              >
                Chat
              </button>
              <button
                onClick={() => setActiveRightTab('highlights')}
                className={`flex-1 py-1.5 text-center rounded-md text-[11px] font-medium transition-colors flex items-center justify-center shrink-0 px-2 cursor-pointer whitespace-nowrap ${
                  activeRightTab === 'highlights' ? 'bg-[#FF9038] text-[#101012] font-semibold' : 'text-[#A1A1A6] hover:bg-[#303033] hover:text-[#F2F2F3]'
                }`}
                title="My Margin Notes"
              >
                Notes
              </button>
              <button
                onClick={() => setActiveRightTab('quiz')}
                className={`flex-1 py-1.5 text-center rounded-md text-[11px] font-medium transition-colors flex items-center justify-center shrink-0 px-2 cursor-pointer whitespace-nowrap ${
                  activeRightTab === 'quiz' ? 'bg-[#FF9038] text-[#101012] font-semibold' : 'text-[#A1A1A6] hover:bg-[#303033] hover:text-[#F2F2F3]'
                }`}
                title="Active Recall Quiz"
              >
                Quiz
              </button>
              <button
                onClick={() => setActiveRightTab('stats')}
                className={`flex-1 py-1.5 text-center rounded-md text-[11px] font-medium transition-colors flex items-center justify-center shrink-0 px-2 cursor-pointer whitespace-nowrap ${
                  activeRightTab === 'stats' ? 'bg-[#FF9038] text-[#101012] font-semibold' : 'text-[#A1A1A6] hover:bg-[#303033] hover:text-[#F2F2F3]'
                }`}
                title="Stats & Speech-to-Text"
              >
                Stats
              </button>
            </div>

            {/* Conditionally Render Content based on Active Tab */}
            {activeRightTab === 'controls' && (
              <ReaderControls 
                theme={theme}
                setTheme={setTheme}
                typography={typography}
                setTypography={setTypography}
                focusMode={focusMode}
                setFocusMode={setFocusMode}
                autoScroll={autoScroll}
                setAutoScroll={setAutoScroll}
                autoScrollWpm={autoScrollWpm}
                setAutoScrollWpm={setAutoScrollWpm}
                bionicMode={bionicMode}
                setBionicMode={setBionicMode}
                isSidebarOpen={isRightSidebarOpen}
                setIsSidebarOpen={setIsRightSidebarOpen}
                onCopyMarkdown={handleCopyMarkdown}
                onPrint={handlePrint}
                onOpenImport={() => setIsImportOpen(true)}
                onSummarize={() => setIsSummaryOpen(true)}
                onOpenEditor={() => setIsEditorOpen(true)}
                wordCount={wordCount}
                readingTime={readingTime}
                zoomFactor={zoomFactor}
                setZoomFactor={setZoomFactor}
              />
            )}

            {activeRightTab === 'companion' && (
              <div className="glass-companion-card text-[#F2F2F3] overflow-hidden">
                <AIAssistant 
                  key={activeDoc.id}
                  conversationKey={String(activeDoc.id)}
                  documentContent={activeDoc.markdown}
                  theme={theme}
                  injectedMessages={injectedChatQueue}
                  onClearInjectedMessages={() => setInjectedChatQueue([])}
                />
              </div>
            )}

            {activeRightTab === 'highlights' && (
              <HighlightsList
                theme={theme}
                docId={activeDoc.id}
                highlights={highlights}
                onDeleteHighlight={handleDeleteHighlight}
                onUpdateHighlightNote={handleUpdateHighlightNote}
                onPushHighlightToNotion={handlePushHighlightToNotion}
                isNotionConnected={true}
              />
            )}

            {activeRightTab === 'quiz' && (
              <InteractiveQuiz
                documentContent={activeDoc.markdown}
                theme={theme}
              />
            )}

            {activeRightTab === 'stats' && (
              <div className="space-y-4 animate-fade-in">
                <AudioReader
                  text={activeDoc.markdown}
                  theme={theme}
                  onParagraphHighlight={setActiveTTSParagraphIndex}
                />
                <ReadingAnalyticsWidget
                  theme={theme}
                  wordCount={wordCount}
                />
              </div>
            )}

            </div>{/* end scrollable inspector content */}

            {/* Right Sidebar Resize Handle */}
            {(
              <div
                onMouseDown={() => setIsResizingRight(true)}
                className={`absolute top-0 left-0 w-1.5 h-full cursor-col-resize z-50 group flex items-center justify-center transition-all ${
                  isResizingRight ? "bg-[#FF9038]/20" : "hover:bg-[#FF9038]/10"
                }`}
                title="Resize Inspector"
                role="separator"
                aria-label="Resize Inspector"
                aria-orientation="vertical"
              >
                <div className={`w-[2px] h-10 rounded bg-white/15 group-hover:bg-[#FF9038] transition-all ${
                  isResizingRight ? "bg-[#FF9038] h-16" : ""
                }`} />
              </div>
            )}
          </aside>
        )}

      </div>

      {/* UNIFIED SETTINGS WINDOW & CONTROL CENTER */}
      <SettingsModal
        isOpen={isSettingsOpen}
        initialCategory={settingsInitialCategory}
        onClose={() => setIsSettingsOpen(false)}
        theme={theme}
        setTheme={setTheme}
        savedDocuments={savedDocs}
        onImport={handleImportDocument}
        onDeleteSaved={handleDeleteSaved}
        linkStatuses={linkStatuses}
        setLinkStatuses={setLinkStatuses}
        onOpenBotCenter={(tab?: any) => {
          setIsSettingsOpen(false);
          if (tab) setBotCenterTab(tab as BotCenterTab);
          setIsBotCenterOpen(true);
        }}
      />

      <BotCenterModal
        isOpen={isBotCenterOpen}
        initialTab={botCenterTab}
        initialBotId={botCenterBotId}
        onClose={() => {
          setIsBotCenterOpen(false);
          setBotSelectedSnippet("");
          setBotDocOverride(null);
        }}
        activeDocument={{
          id: botDocOverride?.id || document.getElementById("reading-article-canvas")?.dataset?.documentId || activeDoc.id,
          title: botDocOverride?.title || document.querySelector("#reading-article-canvas h1")?.textContent?.trim() || activeDoc.title,
          source: botDocOverride?.source || document.getElementById("reading-article-canvas")?.dataset?.source || (activeDoc.url ? "notion" : "local"),
          content: botDocOverride?.content || document.getElementById("reading-article-canvas")?.innerText || activeDoc.markdown,
          selectedText: botSelectedSnippet || undefined,
          workspace: botDocOverride?.workspace || bridgeStatus?.workspace || "Personal",
        }}
        onNotify={showToast}
      />

      {/* AI INSIGHTS & DOCUMENT SUMMARY MODAL */}
      <SummaryModal 
        isOpen={isSummaryOpen}
        onClose={() => setIsSummaryOpen(false)}
        documentContent={activeDoc.markdown}
        documentTitle={activeDoc.title}
        theme={theme}
      />

      {/* OFFICIAL NOTION WORKSPACE EDITOR CLIENT */}
      <NotionWorkspaceEditorModal 
        isOpen={isEditorOpen}
        onClose={() => setIsEditorOpen(false)}
        theme={theme}
      />

      {/* FLOATING NOTIFICATION TOAST */}
      {toastMessage && (
        <div className="fixed bottom-9 right-6 z-50 bg-[#262628]/95 text-[#F2F2F3] border border-white/[0.10] rounded-lg py-2 px-3.5 text-xs font-medium shadow-xl flex items-center gap-2 backdrop-blur-md">
          <Check className="w-4 h-4 text-[#FF9038]" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* COMPACT 24PX APPLICATION STATUS BAR */}
      <footer
        id="app-bottom-statusbar"
        className="sn-statusbar no-print"
        role="status"
        aria-label="Workspace Status Bar"
      >
        <div className="sn-statusbar-group min-w-0">
          <span className="sn-statusbar-item" data-statusbar-pane="">
            <span className="sn-statusbar-dot is-accent" />
            <span>{bridgeStatus?.splitActive ? (bridgeStatus.activePane || "Pane A") : "Single Pane"}</span>
          </span>
          <button
            type="button"
            onClick={() => {
              setSettingsInitialCategory("appearance");
              setIsSettingsOpen(true);
            }}
            className="sn-statusbar-btn sn-statusbar-hide-sm capitalize"
            title="Change Interface Density"
            data-statusbar-density=""
          >
            <span>{density}</span>
          </button>

          <span className="sn-statusbar-sep" aria-hidden="true" />
          <span className="sn-statusbar-item" data-statusbar-mode="">
            {bridgeStatus?.mode || (activeDoc.url ? "Read-Only" : "Read")}
          </span>
          <span className="sn-statusbar-sep sn-statusbar-hide-sm" aria-hidden="true" />
          <span className="sn-statusbar-item sn-statusbar-hide-sm" data-statusbar-save="">
            {bridgeStatus?.saveStatus || "Saved"}
          </span>
        </div>

        <div className="sn-statusbar-group">
          <span className="sn-statusbar-item" data-statusbar-words="">
            {(bridgeStatus?.wordCount ?? wordCount).toLocaleString()} words · {bridgeStatus?.readTime ?? readingTime} min
          </span>
          <span className="sn-statusbar-sep sn-statusbar-hide-sm" aria-hidden="true" />
          <span className="sn-statusbar-item sn-statusbar-hide-sm" data-statusbar-workspace="">
            {bridgeStatus?.workspace || "Personal"}
          </span>
          <span className="sn-statusbar-sep sn-statusbar-hide-sm" aria-hidden="true" />
          <button
            type="button"
            onClick={() => {
              setSettingsInitialCategory("connections");
              setIsSettingsOpen(true);
            }}
            className="sn-statusbar-btn sn-statusbar-hide-sm"
            title="Manage Notion & Connections"
            data-statusbar-notion=""
          >
            <span
              className={`sn-statusbar-dot ${
                bridgeStatus?.notionStatus === "Connected" || bridgeStatus?.notionStatus === "Live"
                  ? "is-live"
                  : bridgeStatus?.notionStatus === "Cached" || bridgeStatus?.notionStatus === "Degraded"
                    ? "is-warn"
                    : ""
              }`}
            />
            <span>Notion: {bridgeStatus?.notionStatus || "Ready"}</span>
          </button>
        </div>

        <div className="sn-statusbar-group">
          <button
            type="button"
            onClick={() => {
              setSettingsInitialCategory("ai-usage-control");
              setIsSettingsOpen(true);
            }}
            className="sn-statusbar-btn"
            title="Configure AI Usage Control"
            data-statusbar-ai=""
          >
            <ShieldCheck className="w-3 h-3 text-[#FF9038]" />
            <span>
              AI: {aiModeLabel === "manual_only" ? "Manual" : aiModeLabel === "automatic" ? "Auto" : "Ask"}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              const pendingCount = botState.approvals.filter((a) => a.status === "pending").length;
              setBotCenterTab(pendingCount > 0 ? "approvals" : "overview");
              setIsBotCenterOpen(true);
            }}
            className="sn-statusbar-btn sn-statusbar-hide-sm"
            title="Open Slate Notes Bot Center"
            data-statusbar-bots=""
          >
            <Bot className="w-3 h-3 text-[#FF9038]" />
            <span>
              {(() => {
                const running = botState.bots.filter((b) => b.status === "Running").length;
                const pending = botState.approvals.filter((a) => a.status === "pending").length;
                if (botState.settings.globalPaused) return "Bots: Paused";
                if (running > 0) return `Bots: ${running} running`;
                if (pending > 0) return `Bots: ${pending} pending`;
                return "Bots: Idle";
              })()}
            </span>
          </button>

          <span className="sn-statusbar-sep" aria-hidden="true" />

          <div className="flex items-center gap-0.5" data-statusbar-zoom="">
            <button
              type="button"
              onClick={() => {
                if (bridgeStatus?.pageViewActive) {
                  window.dispatchEvent(new CustomEvent("slate-notes:status-zoom", { detail: { delta: -10 } }));
                } else {
                  setZoomFactor((prev) => Math.max(50, prev - 10));
                }
              }}
              className="sn-statusbar-btn px-1.5"
              title="Zoom Out"
              aria-label="Zoom Out"
            >
              -
            </button>
            <button
              type="button"
              onClick={() => {
                if (bridgeStatus?.pageViewActive) {
                  window.dispatchEvent(new CustomEvent("slate-notes:status-zoom", { detail: { reset: true } }));
                } else {
                  setZoomFactor(100);
                }
              }}
              className="sn-statusbar-btn is-accent tabular-nums min-w-[40px] justify-center"
              title="Reset Zoom to 100%"
            >
              {bridgeStatus?.pageViewActive && bridgeStatus.pageViewZoom
                ? `${Math.round(bridgeStatus.pageViewZoom)}%`
                : `${zoomFactor}%`}
            </button>
            <button
              type="button"
              onClick={() => {
                if (bridgeStatus?.pageViewActive) {
                  window.dispatchEvent(new CustomEvent("slate-notes:status-zoom", { detail: { delta: 10 } }));
                } else {
                  setZoomFactor((prev) => Math.min(180, prev + 10));
                }
              }}
              className="sn-statusbar-btn px-1.5"
              title="Zoom In"
              aria-label="Zoom In"
            >
              +
            </button>
          </div>
        </div>
      </footer>

      {/* 🌟 FLOATING CONTEXTUAL AI SELECTION MENU */}
      <AIContextMenu onAction={handleContextAIAction} />

      {/* 🚀 RSVP SPEED READER MODAL */}
      <RSVPReader
        isOpen={isRSVPOpen}
        onClose={() => setIsRSVPOpen(false)}
        text={activeDoc.markdown}
        theme={theme}
      />

      {/* ⚡ INSTANT COMMAND PALETTE */}
      <CommandPalette
        isOpen={isCommandPaletteOpen}
        onClose={() => setIsCommandPaletteOpen(false)}
        pages={allPages}
        onSelectPage={(page) => setActiveDoc(page)}
        theme={theme}
        setTheme={setTheme}
        themes={READING_THEMES}
        focusMode={focusMode}
        setFocusMode={setFocusMode}
        bionicMode={bionicMode}
        setBionicMode={setBionicMode}
        onOpenRSVP={() => setIsRSVPOpen(true)}
        onOpenBotCenter={(tab, botId) => {
          if (tab) setBotCenterTab(tab as BotCenterTab);
          if (botId) setBotCenterBotId(botId);
          setIsBotCenterOpen(true);
        }}
      />

      {/* R7.6: styled replacement for alert/confirm/prompt (also used by the bridge) */}
      <AppDialogHost />

      {/* AI usage gate — approval dialog shown before any gated AI call */}
      <AIApprovalDialog />
    </div>
  );
}
