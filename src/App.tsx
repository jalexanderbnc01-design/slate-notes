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
  Cpu
} from "lucide-react";

import { ReadingTheme, TypographySettings, SavedDocument, HighlightNote } from "./types";
import { READING_THEMES, STARTER_NOTION_DOCS } from "./themes";
import { PRESET_REGISTRY_LINKS } from "./data/notionRegistry";
import PagesMenu from "./components/PagesMenu";
import AIAssistant from "./components/AIAssistant";
import ReaderControls from "./components/ReaderControls";
import ImportModal from "./components/ImportModal";
import SummaryModal from "./components/SummaryModal";
import NotionWorkspaceEditorModal from "./components/NotionWorkspaceEditorModal";
import AISummaryWidget from "./components/AISummaryWidget";
import MasterDashboard from "./components/MasterDashboard";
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
  const [isSummaryOpen, setIsSummaryOpen] = useState(false);
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  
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
  const [leftSidebarWidth, setLeftSidebarWidth] = useState<number>(256); // 256px default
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
  const [isSlateActive, setIsSlateActive] = useState<boolean>(false);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const targetTag = (e.target as HTMLElement)?.tagName?.toLowerCase();
      if (targetTag === "input" || targetTag === "textarea") {
        return;
      }
      if (e.key === "Tab") {
        e.preventDefault();
        setIsSlateActive(prev => !prev);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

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
        const newWidth = Math.max(200, Math.min(400, workspaceWidth - 340 - (showRightSidebar ? visibleRightWidth : 0), e.clientX - rect.left));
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
  const [secondsUntilNextCheck, setSecondsUntilNextCheck] = useState(30);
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
      setSecondsUntilNextCheck(30);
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
    setSecondsUntilNextCheck(30);
  };

  useEffect(() => {
    const timer = setInterval(() => {
      if (isAutoChecking) return; // Wait if check is active
      
      setSecondsUntilNextCheck(prev => {
        if (prev <= 1) {
          performBackgroundStatusCheck(false); // pass false for tiered smart check
          return 30; // reset
        }
        return prev - 1;
      });
    }, 1000);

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
      const response = await fetch("/api/slate-notes/local/sync-notion", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: link.url, notionToken })
      });

      if (!response.ok) {
        throw new Error("Page not published or rate limit exceeded.");
      }

      const data = await response.json();
      if (data.article) {
        setActiveDoc(data.article);
        setSavedDocs(prev => [data.article, ...prev.filter(d => d.id !== data.article.id)]);
        showToast(`📝 Synced and skinned: "${data.article.title.substring(0, 20)}..."`);
      }
    } catch (err: any) {
      showToast(`❌ Cannot auto-update: page must be "Published to Web" in Notion.`);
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

  if (isSlateActive) {
    return <CyberneticSheets onBackToStylo={() => setIsSlateActive(false)} />;
  }

  return (
    <div className={`h-screen overflow-hidden flex flex-col transition-all duration-300 bg-[#0A0A0A] ${theme.text}`} id="app-viewport">
      
      {/* 🚀 STICKY READER TOP BAR */}
      <header className="sticky top-0 z-40 w-full border-b backdrop-blur-md bg-[#0F0F0F]/80 border-white/10 select-none text-white no-print">
        <div className="notes-workspace-header w-full px-3 min-h-14 flex items-center justify-between gap-2">
          
          {/* Left panel buttons */}
          <div className="flex items-center gap-3">
            <button
              onClick={toggleLeftSidebar}
              disabled={workspaceFocus}
              aria-expanded={showLeftSidebar}
              aria-controls="left-sidebar"
              className="p-2 rounded-lg border border-white/10 hover:bg-white/5 transition-all"
              title="Toggle Navigator"
              aria-label="Toggle Navigator"
              id="header-btn-toggle-left"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 bg-white text-black font-black flex items-center justify-center rounded-sm text-sm select-none">S</div>
              <div className="flex flex-col select-none">
                <span className="font-sans text-sm leading-none font-black tracking-tighter uppercase text-white">STYLO</span>
                <span className="text-[8px] font-extrabold tracking-widest text-neutral-400 uppercase leading-none mt-0.5">TRANSFORMATION ENGINE</span>
              </div>
            </div>
          </div>

          {/* Center page details */}
          <div className="flex-1 max-w-lg mx-4 truncate text-center hidden md:block select-none">
            <span className="text-xs font-mono font-bold uppercase tracking-wider opacity-60">
              Active Skin Preview // {activeDoc.title}
            </span>
          </div>

          {/* Right panel buttons */}
          <div className="flex items-center gap-2">
            <button
              id="header-btn-workspace-focus"
              onClick={() => setWorkspaceFocus(value => !value)}
              aria-pressed={workspaceFocus}
              className="py-1.5 px-2.5 rounded-lg border border-white/10 hover:bg-white/5 text-xs font-mono whitespace-nowrap"
            >{workspaceFocus ? 'Exit Focus Mode' : 'Focus Mode'}</button>
            <button
              onClick={() => setIsSlateActive(true)}
              className="py-1.5 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-mono font-bold tracking-wide flex items-center gap-1.5 transition-all shadow-md hover:scale-[1.02] cursor-pointer"
              title="Switch to Slate Smart Sheets (Press Tab)"
              id="header-btn-slate"
            >
              <Cpu className="w-3.5 h-3.5 text-indigo-200 animate-pulse" />
              <span>Slate OS</span>
              <kbd className="hidden lg:inline bg-indigo-500/30 px-1 py-0.5 rounded text-[9px] text-indigo-200 font-bold">Tab</kbd>
            </button>

            <button
              onClick={() => setIsCommandPaletteOpen(true)}
              className="py-1.5 px-2.5 rounded-lg border border-white/10 hover:bg-white/5 text-xs font-mono font-medium tracking-wide flex items-center gap-1.5 transition-all text-neutral-300 hover:text-white cursor-pointer"
              title="Open Command Palette (Cmd+K)"
              id="header-btn-palette"
            >
              <Zap className="w-3.5 h-3.5 text-amber-500" />
              <span className="hidden sm:inline">Commands</span>
              <kbd className="hidden lg:inline bg-white/10 px-1 py-0.5 rounded text-[9px] text-neutral-400">⌘K</kbd>
            </button>

            <button
              onClick={() => setIsImportOpen(true)}
              className="py-1.5 px-3 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-mono font-bold tracking-wide flex items-center gap-1.5 transition-all shadow-sm hover:scale-[1.02]"
              id="header-btn-import"
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Import Page</span>
            </button>

            <button
              onClick={toggleRightSidebar}
              disabled={workspaceFocus}
              aria-expanded={showRightSidebar}
              aria-controls="right-sidebar"
              className="p-2 rounded-lg border border-white/10 hover:bg-white/5 transition-all flex items-center gap-1.5"
              title="Toggle Inspector"
              aria-label="Toggle Inspector"
              id="header-btn-toggle-right"
            >
              <Sparkles className="w-4 h-4 text-amber-500" />
              <span className="text-xs font-mono font-medium hidden lg:inline">AI Companion</span>
            </button>
          </div>

        </div>

        {/* Dynamic Reading Progress Bar indicator */}
        <div className="w-full h-1 bg-white/5">
          <div 
            className="h-full bg-white transition-all duration-150" 
            style={{ width: `${scrollProgress}%` }}
            id="reading-progress-fill"
          />
        </div>
      </header>

      {/* 🔮 THREE-COLUMN GRID READING CANVAS */}
      <div className="notes-workspace flex-1 min-h-0 overflow-hidden w-full flex relative" data-focus-mode={workspaceFocus}>
        
        {/* COLUMN 1: LEFT OUTLINE / HISTORY SIDEBAR */}
        {( 
          <aside 
            ref={leftSidebarRef}
            hidden={!showLeftSidebar}
            style={{ width: visibleLeftWidth }}
            aria-label="Navigator"
            className={`notes-workspace-sidebar flex-shrink-0 border-r border-white/10 p-3 space-y-4 no-print ${theme.bg} select-none flex flex-col relative`} 
            id="left-sidebar"
          >
            {/* Pages and Outline Tree Menu */}
            <div className={`rounded-xl border border-white/10 bg-white/[0.03] backdrop-blur-md text-white ${theme.shadow} overflow-hidden lg:flex-1 lg:flex lg:flex-col lg:min-h-0`}>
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
                onOpenImport={() => setIsImportOpen(true)}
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

            {/* Quick stats & source link */}
            <div className={`p-4 rounded-xl border border-white/10 bg-white/[0.03] backdrop-blur-md text-white ${theme.shadow} space-y-2.5`}>
              <h4 className="font-mono text-[10px] uppercase tracking-wider font-semibold opacity-60">📄 Document Source</h4>
              <div className="text-xs space-y-1.5">
                <p className="font-semibold truncate">{activeDoc.title}</p>
                {activeDoc.url ? (
                  <a 
                    href={activeDoc.url} 
                    target="_blank" 
                    rel="noreferrer" 
                    className="text-amber-400 hover:underline flex items-center gap-1 text-[10px]"
                    id="doc-source-link"
                  >
                    <ExternalLink className="w-3 h-3" />
                    <span>View original page</span>
                  </a>
                ) : (
                  <span className="text-[10px] font-mono opacity-50 flex items-center gap-1">
                    <MousePointerClick className="w-3 h-3" />
                    Pasted / Offline Page
                  </span>
                )}
              </div>
            </div>

            {/* Background Status Daemon Indicator Widget */}
            <div className={`p-4 rounded-xl border ${isAutoChecking ? 'border-amber-500/30 bg-amber-500/5' : 'border-emerald-500/25 bg-emerald-500/5'} backdrop-blur-md text-white ${theme.shadow} space-y-2.5 transition-all duration-300`}>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <ShieldCheck className={`w-3.5 h-3.5 ${isAutoChecking ? 'text-amber-400 animate-pulse' : 'text-emerald-400'}`} />
                  <h4 className="font-mono text-[10px] uppercase tracking-wider font-semibold">
                    Smart Status Daemon
                  </h4>
                </div>
                {isAutoChecking ? (
                  <span className="text-[9px] font-mono font-bold text-amber-400 bg-amber-500/15 px-1.5 py-0.5 rounded animate-pulse">
                    ACTIVE
                  </span>
                ) : (
                  <span className="text-[9px] font-mono font-bold text-emerald-400 bg-emerald-500/15 px-1.5 py-0.5 rounded">
                    SLEEPING
                  </span>
                )}
              </div>

              <div className="text-xs space-y-2">
                {isAutoChecking ? (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[10px] text-neutral-400">
                      <span className="flex items-center gap-1">
                        <RefreshCw className="w-3 h-3 animate-spin text-amber-500" />
                        <span>Smarter Polling active...</span>
                      </span>
                      <span className="font-bold text-amber-300 font-mono">{autoCheckProgress}%</span>
                    </div>
                    {/* Beautiful background auto-checking progress line */}
                    <div className="w-full h-1 bg-white/10 rounded-full overflow-hidden">
                      <div 
                        className="h-full bg-amber-500 transition-all duration-150 rounded-full"
                        style={{ width: `${autoCheckProgress}%` }}
                      />
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2 text-[11px] text-neutral-300">
                    <p className="leading-tight text-neutral-400">
                      Smart rate-limited daemon verifies public status using a custom token queue.
                    </p>
                    
                    {/* Tier Counts */}
                    <div className="grid grid-cols-3 gap-1 text-[9px] font-mono text-center pt-1">
                      <div className="bg-amber-500/5 border border-amber-500/10 rounded p-1">
                        <div className="text-amber-400 font-bold">Tier 1</div>
                        <div className="text-[10px] text-white mt-0.5 font-bold">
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
                        <div className="text-[7px] text-neutral-500 uppercase">Fresh</div>
                      </div>
                      <div className="bg-emerald-500/5 border border-emerald-500/10 rounded p-1">
                        <div className="text-emerald-400 font-bold">Tier 2</div>
                        <div className="text-[10px] text-white mt-0.5 font-bold">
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
                        <div className="text-[7px] text-neutral-500 uppercase">Stable</div>
                      </div>
                      <div className="bg-indigo-500/5 border border-indigo-500/10 rounded p-1">
                        <div className="text-indigo-400 font-bold">Tier 3</div>
                        <div className="text-[10px] text-white mt-0.5 font-bold">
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
                        <div className="text-[7px] text-neutral-500 uppercase">Dormant</div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 text-[10px] text-neutral-400 font-mono mt-2 pt-2 border-t border-white/5">
                      <Clock className="w-3 h-3 text-emerald-400" />
                      <span>Next scan in <strong className="text-white">{secondsUntilNextCheck}s</strong></span>
                    </div>
                  </div>
                )}

                {/* Instant Scan trigger */}
                <button
                  type="button"
                  disabled={isAutoChecking}
                  onClick={() => performBackgroundStatusCheck(true)}
                  className={`w-full py-1.5 px-2 rounded font-mono text-[10px] font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all border ${
                    isAutoChecking 
                      ? 'bg-neutral-500/10 border-neutral-500/20 text-neutral-400 cursor-not-allowed' 
                      : 'bg-amber-600/10 border-amber-600/30 text-amber-400 hover:bg-amber-600/20 hover:border-amber-600/40 cursor-pointer active:scale-95'
                  }`}
                  id="daemon-scan-now-btn"
                >
                  <Zap className="w-3 h-3" />
                  <span>{isAutoChecking ? 'Scan in progress...' : 'Force Scan Now'}</span>
                </button>
              </div>
            </div>

            {/* Left Sidebar Resize Handle */}
            {(
              <div 
                onMouseDown={() => setIsResizingLeft(true)}
                className={`absolute top-0 right-0 w-1.5 h-full cursor-col-resize z-50 group flex items-center justify-center transition-all ${
                  isResizingLeft ? "bg-amber-500/20" : "hover:bg-amber-500/10"
                }`}
                title="Resize Navigator"
                role="separator"
                aria-label="Resize Navigator"
                aria-orientation="vertical"
              >
                {/* Visual handle dots/line */}
                <div className={`w-[2px] h-10 rounded bg-white/20 group-hover:bg-amber-400 transition-all ${
                  isResizingLeft ? "bg-amber-400 h-16" : ""
                }`} />
              </div>
            )}
          </aside>
        )}

        {/* COLUMN 2: CENTER READER STAGE */}
        <main id="notes-document-workspace" className={`notes-workspace-center flex-1 p-4 flex flex-col transition-colors duration-300 relative ${theme.bg}`} aria-label="Document Workspace">
          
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
              secondsUntilNextCheck={secondsUntilNextCheck}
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

              {/* Zen Highlight Overlay focus tracker helper */}
              <div className="w-full text-right mb-6 no-print max-w-3xl">
                <div className="inline-flex items-center gap-1.5 text-[10px] font-mono opacity-50 bg-white/5 py-1 px-2.5 rounded-full select-none text-white">
                  <Info className="w-3 h-3" />
                  <span>Scroll progress: {scrollProgress}%</span>
                </div>
              </div>

              <article 
                className={`w-full min-w-0 print-container transition-all duration-300 ${focusMode ? "zen-active" : ""} ${theme.cardBg} ${theme.shadow} rounded-sm overflow-hidden border border-black/5 dark:border-white/5`}
                style={{ fontSize: `${zoomFactor}%` }}
                id="reading-article-canvas"
              >
                {/* Top Mock Window Control Bar */}
                <div className="h-10 border-b border-black/[0.06] dark:border-white/[0.06] flex items-center px-6 gap-1.5 select-none opacity-60 no-print bg-black/[0.01] dark:bg-white/[0.01]">
                  <div className="w-2.5 h-2.5 rounded-full bg-red-400/80"></div>
                  <div className="w-2.5 h-2.5 rounded-full bg-yellow-400/80"></div>
                  <div className="w-2.5 h-2.5 rounded-full bg-green-400/80"></div>
                  <div className="mx-auto text-[9px] font-mono opacity-40 tracking-widest uppercase">NOTION_PREVIEW_BETA_V.2</div>
                </div>

                {/* Content Wrap */}
                <div className={densityPaddingClass} style={{ paddingInline: `clamp(16px, ${readingMargin}, 64px)` }}>
                  {/* Semantic Header Block */}
                  <div className="border-b border-black/[0.08] dark:border-white/[0.08] pb-8 mb-10">
                    <div className="mb-4 flex items-center justify-between select-none no-print gap-4">
                      <div className="flex items-center gap-2 flex-1">
                        <span className="bg-black text-white dark:bg-white dark:text-black px-2 py-0.5 text-[9px] font-mono font-bold uppercase tracking-wider">Reading Mode Active</span>
                        <div className="h-px flex-1 bg-black/10 dark:bg-white/10"></div>
                      </div>
                      <button
                        onClick={() => handleToggleReadLater(activeDoc)}
                        className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-mono border tracking-tight transition-all active:scale-95 cursor-pointer ${
                          activeDoc.status === 'read_later'
                            ? "bg-amber-500/15 border-amber-500/40 text-amber-500 font-semibold"
                            : "bg-black/5 hover:bg-black/10 dark:bg-white/5 dark:hover:bg-white/10 border-black/10 dark:border-white/10 text-black/60 dark:text-white/60 hover:text-black dark:hover:text-white"
                        }`}
                        title={activeDoc.status === 'read_later' ? "Remove from Read Later" : "Mark as Read Later"}
                        id="btn-article-read-later-toggle"
                      >
                        <Bookmark className={`w-3 h-3 ${activeDoc.status === 'read_later' ? "fill-current" : ""}`} />
                        <span>{activeDoc.status === 'read_later' ? 'Saved' : 'Read Later'}</span>
                      </button>
                    </div>
                    <h1 className={`${headerFontClass} heading-scale-title leading-[1.0] mb-6`}>
                      {activeDoc.title}
                    </h1>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-mono opacity-60 select-none">
                      <span>⚡ Notion Re-skin</span>
                      <span className="opacity-40">•</span>
                      <span>⏱️ {readingTime} min read</span>
                      <span className="opacity-40">•</span>
                      <span>✨ {wordCount} words</span>
                    </div>
                  </div>

                  {/* Markdown rendered body with custom elements tied to layout settings */}
                  <div id="reader-article-body" className={`markdown-body ${fontClass} ${sizeClass} ${lineHeightClass} ${alignClass}`}>
                    <Markdown
                      rehypePlugins={[rehypeRaw]}
                      remarkPlugins={[remarkGfm]}
                      components={{
                        h1: ({ children }) => (
                          <h1 className={`${headerFontClass} heading-scale-1 mt-14 mb-6 border-b border-black/5 dark:border-white/5 pb-3`}>
                            {children}
                          </h1>
                        ),
                        h2: ({ children }) => {
                          // Extract exact heading ID for ToC anchor scroll synchronization
                          const id = String(children)
                            .toLowerCase()
                            .replace(/[^\w\s-]/g, "")
                            .replace(/\s+/g, "-");
                          return (
                            <h2 
                              id={id} 
                              className={`${headerFontClass} heading-scale-2 mt-12 mb-5 pb-2 border-b border-black/5 dark:border-white/5 scroll-mt-20 h2-heading-node`}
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
                              className={`${headerFontClass} heading-scale-3 mt-10 mb-4 scroll-mt-20 h3-heading-node`}
                            >
                              {children}
                            </h3>
                          );
                        },
                        p: ({ children }) => {
                          const content = bionicMode ? <BionicWrapper>{children}</BionicWrapper> : children;
                          return (
                            <p className="mb-6 leading-relaxed paragraph-focus-block">
                              {content}
                            </p>
                          );
                        },
                        blockquote: ({ children }) => (
                          <blockquote className={`my-8 p-6 rounded-lg border-l-4 ${theme.calloutBg} ${theme.borderColor} text-lg font-serif italic shadow-sm`}>
                            {children}
                          </blockquote>
                        ),
                        ul: ({ children }) => <ul className="list-disc pl-6 mb-6 space-y-2.5">{children}</ul>,
                        ol: ({ children }) => <ol className="list-decimal pl-6 mb-6 space-y-2.5">{children}</ol>,
                        li: ({ children }) => {
                          const content = bionicMode ? <BionicWrapper>{children}</BionicWrapper> : children;
                          return <li className="leading-relaxed">{content}</li>;
                        },
                        pre: ({ children }) => (
                          <pre className={`p-5 rounded-lg overflow-x-auto my-8 border border-black/5 dark:border-white/5 ${theme.codeBg} font-mono text-xs shadow-inner scrollbar-thin leading-normal`}>
                            {children}
                          </pre>
                        ),
                        code: ({ children }) => (
                          <code className="px-1.5 py-0.5 rounded bg-black/5 dark:bg-white/10 font-mono text-xs font-semibold text-red-600 dark:text-amber-400">
                            {children}
                          </code>
                        ),
                        table: ({ children }) => (
                          <div className="overflow-x-auto my-8 rounded-lg border border-black/5 dark:border-white/5">
                            <table className="w-full text-left text-xs sm:text-sm border-collapse">{children}</table>
                          </div>
                        ),
                        thead: ({ children }) => <thead className="bg-black/5 dark:bg-white/5 font-semibold font-mono uppercase tracking-wider">{children}</thead>,
                        th: ({ children }) => <th className="p-4 border-b border-black/10 dark:border-white/10">{children}</th>,
                        td: ({ children }) => <td className="p-4 border-b border-black/5 dark:border-white/5 opacity-90">{children}</td>,
                        hr: () => <hr className="my-12 border-t border-dashed border-black/10 dark:border-white/10" />,
                        a: ({ href, children }) => (
                          <a href={href} target="_blank" rel="noreferrer" className="underline font-bold decoration-1 hover:text-amber-500 transition-colors">
                            {children}
                          </a>
                        )
                      }}
                    >
                      {processedMarkdown}
                    </Markdown>
                  </div>

                  {/* Finished footer signpost */}
                  <div className="mt-20 pt-8 border-t border-black/10 dark:border-white/10 text-center opacity-40 font-mono text-xs select-none">
                    🏁 End of document • Thank you for reading with Stylo
                  </div>
                </div>

                {/* Bottom Editorial Panel Bar */}
                <div className="h-16 border-t border-black/[0.06] dark:border-white/[0.06] bg-black/[0.01] dark:bg-white/[0.01] flex items-center px-8 sm:px-12 justify-between text-[11px] font-bold uppercase tracking-widest opacity-40 select-none no-print">
                  <span>{theme.name} Theme</span>
                  <span>Page 01 // 01</span>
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
            style={{ width: visibleRightWidth }}
            aria-label="Inspector"
            className="notes-workspace-sidebar flex-shrink-0 border-l border-inherit p-3 space-y-4 no-print select-none relative" 
            id="right-sidebar"
          >
            
            {/* Right Sidebar Segmented Tabs */}
            <div className="flex bg-neutral-950/70 p-1 rounded-xl border border-white/5 select-none text-white overflow-x-auto scrollbar-none gap-0.5" id="sidebar-tabs-bar">
              <button
                onClick={() => setActiveRightTab('controls')}
                className={`flex-1 py-1.5 text-center rounded-lg text-[9px] font-mono uppercase tracking-wider transition-all flex items-center justify-center gap-0.5 shrink-0 px-1 cursor-pointer ${
                  activeRightTab === 'controls' ? 'bg-amber-600 text-white font-bold shadow-md' : 'text-neutral-400 hover:bg-white/5 hover:text-white'
                }`}
                title="Theme & Type Controls"
              >
                <span>⚙️ Control</span>
              </button>
              <button
                onClick={() => setActiveRightTab('companion')}
                className={`flex-1 py-1.5 text-center rounded-lg text-[9px] font-mono uppercase tracking-wider transition-all flex items-center justify-center gap-0.5 shrink-0 px-1 cursor-pointer ${
                  activeRightTab === 'companion' ? 'bg-amber-600 text-white font-bold shadow-md' : 'text-neutral-400 hover:bg-white/5 hover:text-white'
                }`}
                title="AI RAG Chat Assistant"
              >
                <span>💬 Chat</span>
              </button>
              <button
                onClick={() => setActiveRightTab('highlights')}
                className={`flex-1 py-1.5 text-center rounded-lg text-[9px] font-mono uppercase tracking-wider transition-all flex items-center justify-center gap-0.5 shrink-0 px-1 cursor-pointer ${
                  activeRightTab === 'highlights' ? 'bg-amber-600 text-white font-bold shadow-md' : 'text-neutral-400 hover:bg-white/5 hover:text-white'
                }`}
                title="My Margin Notes"
              >
                <span>📝 Notes</span>
              </button>
              <button
                onClick={() => setActiveRightTab('quiz')}
                className={`flex-1 py-1.5 text-center rounded-lg text-[9px] font-mono uppercase tracking-wider transition-all flex items-center justify-center gap-0.5 shrink-0 px-1 cursor-pointer ${
                  activeRightTab === 'quiz' ? 'bg-amber-600 text-white font-bold shadow-md' : 'text-neutral-400 hover:bg-white/5 hover:text-white'
                }`}
                title="Active Recall Quiz"
              >
                <span>🧠 Quiz</span>
              </button>
              <button
                onClick={() => setActiveRightTab('stats')}
                className={`flex-1 py-1.5 text-center rounded-lg text-[9px] font-mono uppercase tracking-wider transition-all flex items-center justify-center gap-0.5 shrink-0 px-1 cursor-pointer ${
                  activeRightTab === 'stats' ? 'bg-amber-600 text-white font-bold shadow-md' : 'text-neutral-400 hover:bg-white/5 hover:text-white'
                }`}
                title="Stats & Speech-to-Text"
              >
                <span>📊 Stats</span>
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
              <div className={`rounded-xl border border-white/10 bg-white/[0.03] backdrop-blur-md text-white ${theme.shadow} overflow-hidden`}>
                <AIAssistant 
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

            {/* Right Sidebar Resize Handle */}
            {(
              <div 
                onMouseDown={() => setIsResizingRight(true)}
                className={`absolute top-0 left-0 w-1.5 h-full cursor-col-resize z-50 group flex items-center justify-center transition-all ${
                  isResizingRight ? "bg-amber-500/20" : "hover:bg-amber-500/10"
                }`}
                title="Resize Inspector"
                role="separator"
                aria-label="Resize Inspector"
                aria-orientation="vertical"
              >
                {/* Visual handle dots/line */}
                <div className={`w-[2px] h-10 rounded bg-white/20 group-hover:bg-amber-400 transition-all ${
                  isResizingRight ? "bg-amber-400 h-16" : ""
                }`} />
              </div>
            )}
          </aside>
        )}

      </div>

      {/* 🚀 NOTION DOCUMENT IMPORT & PRESET LOADING MODAL */}
      <ImportModal 
        isOpen={isImportOpen}
        onClose={() => setIsImportOpen(false)}
        onImport={handleImportDocument}
        savedDocuments={savedDocs}
        onDeleteSaved={handleDeleteSaved}
        theme={theme}
        linkStatuses={linkStatuses}
        setLinkStatuses={setLinkStatuses}
      />

      {/* 🔮 AI INSIGHTS & DOCUMENT SUMMARY MODAL */}
      <SummaryModal 
        isOpen={isSummaryOpen}
        onClose={() => setIsSummaryOpen(false)}
        documentContent={activeDoc.markdown}
        documentTitle={activeDoc.title}
        theme={theme}
      />

      {/* 🛠️ OFFICIAL NOTION WORKSPACE EDITOR CLIENT */}
      <NotionWorkspaceEditorModal 
        isOpen={isEditorOpen}
        onClose={() => setIsEditorOpen(false)}
        theme={theme}
      />

      {/* 🔔 FLOATING NOTIFICATION TOAST */}
      {toastMessage && (
        <div className="fixed bottom-20 right-6 z-50 bg-neutral-900 text-white border border-neutral-800 rounded-lg py-2.5 px-4 text-xs font-mono shadow-xl flex items-center gap-2 animate-bounce">
          <Check className="w-4 h-4 text-emerald-500" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* 🔍 FLOATING VIEWPORT ZOOM PILL */}
      {!showDashboard && setZoomFactor !== undefined && (
        <div 
          className="fixed bottom-6 right-6 z-40 bg-slate-900/90 backdrop-blur-md border border-white/10 rounded-full py-1.5 px-3 flex items-center gap-2 shadow-2xl font-mono text-xs select-none hover:border-amber-500/30 transition-all text-white no-print"
          id="floating-zoom-widget"
        >
          <button
            onClick={() => setZoomFactor && setZoomFactor((prev: number) => Math.max(50, prev - 10))}
            className="w-5 h-5 rounded-full flex items-center justify-center bg-white/5 hover:bg-white/10 active:scale-90 text-sm font-bold transition-all cursor-pointer"
            title="Zoom Out (Ctrl -)"
          >
            -
          </button>
          <span className="font-semibold text-amber-500 min-w-[34px] text-center">
            {zoomFactor}%
          </span>
          <button
            onClick={() => setZoomFactor && setZoomFactor((prev: number) => Math.min(180, prev + 10))}
            className="w-5 h-5 rounded-full flex items-center justify-center bg-white/5 hover:bg-white/10 active:scale-90 text-sm font-bold transition-all cursor-pointer"
            title="Zoom In (Ctrl +)"
          >
            +
          </button>
          <div className="h-3 w-px bg-white/10 mx-0.5" />
          <button
            onClick={() => setZoomFactor && setZoomFactor(100)}
            className="text-[9px] hover:text-white text-neutral-400 font-bold uppercase tracking-wider px-2 py-1 rounded bg-white/5 hover:bg-white/10 active:scale-95 transition-all cursor-pointer"
            title="Reset Zoom (Ctrl 0)"
          >
            Reset
          </button>
        </div>
      )}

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
      />

    </div>
  );
}
