import React, { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "motion/react";
import { 
  Cpu, 
  Brain,
  Search, 
  Trash2, 
  Layers, 
  Activity, 
  Sparkles, 
  X, 
  Plus, 
  AlertTriangle, 
  ShieldCheck, 
  TrendingUp, 
  Info, 
  Eye, 
  RefreshCw, 
  LayoutGrid, 
  Network, 
  ExternalLink, 
  Play, 
  Sliders, 
  ChevronDown, 
  ChevronRight, 
  Check, 
  Settings, 
  Flame, 
  Zap, 
  Terminal, 
  Calendar, 
  HelpCircle, 
  Clock, 
  List,
  ArrowRight,
  Download,
  Send,
  HelpCircle as QuestionIcon
} from "lucide-react";
import { VaultEntry, Faction, LinkedClip } from "../types";

const INITIAL_TASK_ENTRIES: VaultEntry[] = [];

interface CyberneticSheetsProps {
  onBackToStylo: () => void;
  embedded?: boolean;
}

const INITIAL_FACTIONS: Faction[] = [];

const INITIAL_CLIPS: LinkedClip[] = [];

export default function CyberneticSheets({ onBackToStylo }: CyberneticSheetsProps) {
  // Navigation Tabs: vault (OMINE ARCHIVE), mesh (SPATIAL MESH), triage (TRIAGE PLANS), factions (WORLD FACTIONS), gallery (SOCIAL GALLERY), command, upgrades, help, notion
  const [activeTab, setActiveTab] = useState<"vault" | "mesh" | "triage" | "factions" | "gallery" | "command" | "upgrades" | "help" | "notion">("vault");

  const [savedDocs, setSavedDocs] = useState<any[]>([]);
  const [isLoadingDocs, setIsLoadingDocs] = useState(false);
  const [isSyncingDocId, setIsSyncingDocId] = useState<string | null>(null);

  // State Management with disk caching
  const [tasks, setTasks] = useState<VaultEntry[]>(() => {
    const saved = localStorage.getItem("slate_cyber_tasks");
    return saved ? JSON.parse(saved) : INITIAL_TASK_ENTRIES;
  });

  const [factions, setFactions] = useState<Faction[]>(() => {
    const saved = localStorage.getItem("slate_cyber_factions");
    return saved ? JSON.parse(saved) : INITIAL_FACTIONS;
  });

  const [clips, setClips] = useState<LinkedClip[]>(() => {
    const saved = localStorage.getItem("slate_cyber_clips");
    return saved ? JSON.parse(saved) : INITIAL_CLIPS;
  });

  // Sync factions to disk
  useEffect(() => {
    localStorage.setItem("slate_cyber_factions", JSON.stringify(factions));
  }, [factions]);

  // Sync clips to disk
  useEffect(() => {
    localStorage.setItem("slate_cyber_clips", JSON.stringify(clips));
  }, [clips]);

  const [selectedTaskId, setSelectedTaskId] = useState<string>("ARC-01");
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<"all" | "apparel" | "hardware" | "membrane">("all");
  const [showAIQueue, setShowAIQueue] = useState(false);
  const [systemEntropy, setSystemEntropy] = useState<number>(14); // risk slider

  // Terminal Console State
  const [terminalCommand, setTerminalCommand] = useState("");
  const [terminalLogs, setTerminalLogs] = useState<string[]>(() => [
    "=========================================================================",
    "  SLATE SMART SHEETS // CORE CYBERNETIC PROTOCOL OPERATING SYSTEM v2.1.0 ",
    "  CYBERNETIC COGNITIVE PLANNING MATRIX SECURELY ONLINE                   ",
    "  Type /help to review the technical command manual.                      ",
    "========================================================================="
  ]);

  // Concentric Orbit Auto-Rotation State
  const [isOrbitRotating, setIsOrbitRotating] = useState(true);
  const [orbitRotationAngle, setOrbitRotationAngle] = useState(0);

  // AI Behavior Recommendations State
  const [isGeneratingRecommendation, setIsGeneratingRecommendation] = useState(false);
  const [recommendations, setRecommendations] = useState<any[]>([
    {
      type: "TEMPORAL BOTTLENECK",
      targetNode: "ARC-04",
      severity: "CRITICAL",
      text: "Temporal critical path overlap detected on Vanguard Armored Cybernetic Hood. Recommended buffer allocation: +1.5d effort spacing."
    },
    {
      type: "PROBABILITY DECAY",
      targetNode: "ARC-03",
      severity: "WARNING",
      text: "Average success coefficient for Dynamic Hydrophobic Air-Mesh has drifted below 75%. AI suggests activating Predictive Neural Schedulers."
    }
  ]);

  // Optimization toggles
  const [optimizations, setOptimizations] = useState<Record<string, boolean>>({
    neural_schedulers: false,
    quantum_buffer: true,
    celestial_drift: false
  });

  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [timelineCriticalOnly, setTimelineCriticalOnly] = useState(false);

  // Gallery clip creation states
  const [newTitle, setNewTitle] = useState("");
  const [newUrl, setNewUrl] = useState("");
  const [newPlatform, setNewPlatform] = useState<'pinterest' | 'tiktok' | 'instagram' | 'other'>("pinterest");
  const [newNotes, setNewNotes] = useState("");
  const [newTags, setNewTags] = useState("");
  const [targetTaskLink, setTargetTaskLink] = useState("");

  const terminalEndRef = useRef<HTMLDivElement>(null);

  // Auto scroll terminal output
  useEffect(() => {
    terminalEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [terminalLogs]);

  // Sync state to disk
  useEffect(() => {
    localStorage.setItem("slate_cyber_tasks", JSON.stringify(tasks));
  }, [tasks]);

  // Load initial slate workspace state if saved on the server
  useEffect(() => {
    const fetchWorkspaceState = async () => {
      try {
        const res = await fetch("/app_state.json");
        if (res.ok) {
          const data = await res.json();
          if (data && data.vault && Array.isArray(data.vault)) {
            setTasks(data.vault);
            if (data.factions && Array.isArray(data.factions)) setFactions(data.factions);
            if (data.gallery && Array.isArray(data.gallery)) setClips(data.gallery);
            console.log("Slate Smart Sheets: Successfully synchronized workspace state from /app_state.json.");
            return;
          }
        }
      } catch (err) {
        console.warn("Slate Smart Sheets: Did not retrieve workspace from /app_state.json, trying API backup:", err);
      }

      try {
        const res = await fetch("/api/slate/app-state");
        if (res.ok) {
          const data = await res.json();
          if (data && data.vault && Array.isArray(data.vault)) {
            setTasks(data.vault);
            if (data.factions && Array.isArray(data.factions)) setFactions(data.factions);
            if (data.gallery && Array.isArray(data.gallery)) setClips(data.gallery);
            console.log("Slate Smart Sheets: Successfully synchronized workspace state from backup API.");
          }
        }
      } catch (err) {
        console.warn("Slate Smart Sheets: Did not retrieve workspace state from API, using local-only cache.", err);
      }
    };

    const fetchSavedNotionDocs = async () => {
      setIsLoadingDocs(true);
      try {
        const res = await fetch("/api/slate-notes/local/articles");
        if (res.ok) {
          const data = await res.json();
          if (data && Array.isArray(data.articles)) {
            setSavedDocs(data.articles);
          }
        }
      } catch (err) {
        console.error("Failed to load saved Notion documents:", err);
      } finally {
        setIsLoadingDocs(false);
      }
    };

    fetchWorkspaceState();
    fetchSavedNotionDocs();
  }, []);

  // Orbit rotation timer
  useEffect(() => {
    if (!isOrbitRotating) return;
    const interval = setInterval(() => {
      setOrbitRotationAngle(prev => (prev + 0.3) % 360);
    }, 40);
    return () => clearInterval(interval);
  }, [isOrbitRotating]);

  // Toast Helper
  const triggerToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(null);
    }, 3000);
  };

  // Helper formula calculations
  const calculateNodeVelocity = (effort: number, probability: number) => {
    return (effort * (probability / 100)).toFixed(2);
  };

  const getExpectedTotalVelocity = () => {
    return tasks.reduce((sum, t) => {
      const eff = t.effort ?? 5;
      const prob = t.probability ?? 80;
      return sum + (eff * (prob / 100));
    }, 0).toFixed(1);
  };

  const getAverageProbability = () => {
    if (tasks.length === 0) return 0;
    const totalProb = tasks.reduce((sum, t) => sum + (t.probability ?? 80), 0);
    return Math.round(totalProb / tasks.length);
  };

  const getCriticalPathCount = () => {
    return tasks.filter(t => t.status === "critical_path").length;
  };

  // Create new task node
  const handleCreateNode = () => {
    const nextNum = tasks.length + 1;
    const newId = `ARC-0${nextNum}`;
    const newNode: VaultEntry = {
      id: newId,
      title: `Tactical Spec Mesh Component ${newId}`,
      type: "apparel",
      status: "stable",
      priority: "medium",
      tags: ["SPEC", "NEW-NODE"],
      description: "Custom formulated design spec for high-performance cybernetic apparel layout pipelines.",
      dependencies: [],
      linkedClips: [],
      effort: 5,
      probability: 80,
      startDate: 5,
      duration: 4
    };
    setTasks([...tasks, newNode]);
    setSelectedTaskId(newId);
    triggerToast(`Initialized planning node ${newId}.`);
  };

  // Delete planning node
  const handleDeleteNode = (id: string) => {
    if (tasks.length <= 1) {
      triggerToast("Cannot purge the absolute base ledger record.");
      return;
    }
    const updated = tasks.filter(t => t.id !== id).map(t => ({
      ...t,
      dependencies: t.dependencies.filter(dep => dep !== id)
    }));
    setTasks(updated);
    if (selectedTaskId === id) {
      setSelectedTaskId(updated[0].id);
    }
    triggerToast(`Purged node ${id} from planning network.`);
  };

  // Approve AI-proposed task (ghost task to active)
  const approveAITask = (taskId: string) => {
    setTasks(prev => {
      const updated = prev.map(t => {
        if (t.id === taskId) {
          // Change status from proposed to stable
          return { 
            ...t, 
            status: 'stable' as const,
            startDate: 5
          };
        }
        return t;
      });
      localStorage.setItem("slate_cyber_tasks", JSON.stringify(updated));
      return updated;
    });

    // Also link it to Factions based on category specialty
    const targetTask = tasks.find(t => t.id === taskId);
    if (targetTask) {
      const type = targetTask.type;
      let factionId = "FAC-01";
      if (type === "hardware") factionId = "FAC-02";
      else if (type === "membrane") factionId = "FAC-03";

      setFactions(prev => {
        const updated = prev.map(f => {
          if (f.id === factionId) {
            const blueprints = f.blueprints || [];
            if (!blueprints.includes(taskId)) {
              return { ...f, blueprints: [...blueprints, taskId] };
            }
          }
          return f;
        });
        localStorage.setItem("slate_cyber_factions", JSON.stringify(updated));
        return updated;
      });
    }

    setTerminalLogs(prev => [
      ...prev,
      `[SUCCESS] AI Spec ${taskId} approved and successfully injected into active TRIAGE Timeline.`
    ]);
    triggerToast(`AI Spec ${taskId} approved and synchronized!`);
  };

  // Reject AI-proposed task
  const rejectAITask = (taskId: string) => {
    setTasks(prev => {
      const updated = prev.filter(t => t.id !== taskId);
      localStorage.setItem("slate_cyber_tasks", JSON.stringify(updated));
      return updated;
    });
    setTerminalLogs(prev => [
      ...prev,
      `[SYSTEM] AI Spec ${taskId} rejected and purged.`
    ]);
    triggerToast(`AI Proposed Spec ${taskId} rejected.`);
  };

  // Run AI Recommendations via server-side Gemini
  const fetchAIRecommendations = async () => {
    setIsGeneratingRecommendation(true);
    triggerToast("Decrypting cognitive behavior vectors...");

    try {
      const response = await fetch("/api/slate/recommendation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tasks, systemEntropy })
      });

      if (!response.ok) throw new Error("API rate-limit threshold crossed.");
      const data = await response.json();

      if (data.success && data.recommendations) {
        setRecommendations(data.recommendations);
        triggerToast("AI Cognitive Recommendations parsed successfully.");
      } else {
        throw new Error("Failed validation schema.");
      }
    } catch (err) {
      // Fallback heuristics
      setTimeout(() => {
        const fallbacks = [
          {
            type: "TEMPORAL CLASH",
            targetNode: tasks[0]?.id || "ARC-01",
            severity: "CRITICAL",
            text: `Critical temporal path overlap calculated under ${systemEntropy}% risk coefficients. Prompt calibration of dependency pipelines suggested.`
          },
          {
            type: "ENTROPY ABSORB",
            targetNode: "ALL",
            severity: "OPTIMIZATION",
            text: `System risk coefficient is currently elevated. Recommending activation of 'Quantum Buffer Absorber' to hedge spec variances.`
          }
        ];
        setRecommendations(fallbacks);
        triggerToast("Heuristic recommendations generated offline.");
      }, 1000);
    } finally {
      setIsGeneratingRecommendation(false);
    }
  };

  // Terminal CLI submission handler
  const handleTerminalSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cmd = terminalCommand.trim();
    if (!cmd) return;

    const newLogs = [...terminalLogs, `slate-os@root:~$ ${cmd}`];
    const parts = cmd.split(" ");
    const primary = parts[0].toLowerCase();

    if (primary === "/help") {
      newLogs.push(
        "Available Commands:",
        "  /help                           Display command reference manual",
        "  /list                           List active planning nodes & calculated expected velocities",
        "  /add <title>                    Add a new tactical task node into ledger",
        "  /set <id> <property> <value>    Set cell value (e.g. /set ARC-01 effort 9 or status completed)",
        "  /critical                       Scan topology networks and map critical sequences",
        "  /simulate                       Execute 1000-trial Monte Carlo sprint execution simulation",
        "  /sync-notion <url> [token]      Sync dynamic workspace structure from Notion via Slate AI",
        "  /plan <goal>                    Generate automated cybernetic specs plan using AI",
        "  /discover                       Mine reading highlights & clips to propose new specs",
        "  /clear                          Reset terminal screen outputs"
      );
    } else if (primary === "/list") {
      newLogs.push("ACTIVE PLAN LEDGER:");
      newLogs.push("-------------------------------------------------------------------------");
      newLogs.push("ID       | EXPECTED VELOCITY | STATUS         | PRIORITY | TITLE");
      newLogs.push("-------------------------------------------------------------------------");
      tasks.forEach(t => {
        const ev = calculateNodeVelocity(t.effort ?? 5, t.probability ?? 80);
        newLogs.push(`${t.id.padEnd(8)} | ${ev.padEnd(17)} | ${(t.status).padEnd(14)} | ${(t.priority).padEnd(8)} | ${t.title}`);
      });
      newLogs.push("-------------------------------------------------------------------------");
    } else if (primary === "/add") {
      const title = parts.slice(1).join(" ") || "Manual Terminal Node";
      const nextNum = tasks.length + 1;
      const newId = `ARC-0${nextNum}`;
      const newNode: VaultEntry = {
        id: newId,
        title,
        type: "apparel",
        status: "stable",
        priority: "medium",
        tags: ["TERMINAL", "MANUAL"],
        description: "Task node initialized via terminal prompt.",
        dependencies: [],
        linkedClips: [],
        effort: 5,
        probability: 80,
        startDate: 5,
        duration: 4
      };
      setTasks(prev => [...prev, newNode]);
      newLogs.push(`[OK] Successfully injected planning node ${newId} into system state.`);
    } else if (primary === "/clear") {
      setTerminalLogs([
        "=========================================================================",
        "  SLATE OPERATING SYSTEM CONSOLE READY                                   ",
        "========================================================================="
      ]);
      setTerminalCommand("");
      return;
    } else if (primary === "/critical") {
      const crits = tasks.filter(t => t.status === "critical_path");
      newLogs.push(`Scanning planning topology... Detected ${crits.length} nodes on critical path:`);
      crits.forEach(c => {
        newLogs.push(`  ● ${c.id}: "${c.title}" [Effort: ${c.effort ?? 5}d, Probability: ${c.probability ?? 80}%]`);
      });
    } else if (primary === "/set") {
      if (parts.length < 4) {
        newLogs.push("Usage error. Syntax: /set <node-id> <property> <value>");
      } else {
        const targetId = parts[1].toUpperCase();
        const prop = parts[2].toLowerCase();
        const value = parts.slice(3).join(" ");

        let success = false;
        const updated = tasks.map(t => {
          if (t.id === targetId) {
            success = true;
            if (prop === "effort") return { ...t, effort: Math.max(1, Math.min(10, parseInt(value) || 5)) };
            if (prop === "probability") return { ...t, probability: Math.max(0, Math.min(100, parseInt(value) || 80)) };
            if (prop === "status") return { ...t, status: value as any };
            if (prop === "priority") return { ...t, priority: value as any };
            if (prop === "title") return { ...t, title: value };
            success = false;
          }
          return t;
        });

        if (success) {
          setTasks(updated);
          newLogs.push(`[OK] Cell modified. Target ${targetId} property '${prop}' updated to: ${value}`);
        } else {
          newLogs.push(`[ERROR] Cell modification failed. Node ${targetId} or property '${prop}' invalid.`);
        }
      }
    } else if (primary === "/simulate") {
      newLogs.push("INITIALIZING 1000-RUN MONTE CARLO PROBABILITY SPRINT SIMULATION...");
      
      const trials = 1000;
      let totalSimulatedVelocity = 0;
      const frequencyMap: Record<number, number> = {};

      for (let i = 0; i < trials; i++) {
        let trialVelocity = 0;
        tasks.forEach(t => {
          const eff = t.effort ?? 5;
          const prob = t.probability ?? 80;
          const roll = Math.random() * 100;
          if (roll <= prob) {
            trialVelocity += eff;
          }
        });
        const roundedTrialVal = Math.round(trialVelocity);
        totalSimulatedVelocity += trialVelocity;
        frequencyMap[roundedTrialVal] = (frequencyMap[roundedTrialVal] || 0) + 1;
      }

      const meanVelocity = (totalSimulatedVelocity / trials).toFixed(1);
      newLogs.push(`Simulation Completed. Mean Expected Velocity: ${meanVelocity} pts`);
      newLogs.push("VELOCITY DISTRIBUTION CHART:");
      newLogs.push("-------------------------------------------------------------------------");
      
      const sortedBuckets = Object.keys(frequencyMap).map(Number).sort((a, b) => a - b);
      sortedBuckets.forEach(bVal => {
        const count = frequencyMap[bVal];
        const pct = (count / trials) * 100;
        const barCharCount = Math.round(pct / 2);
        const bar = "█".repeat(barCharCount) + "░".repeat(Math.max(0, 15 - barCharCount));
        newLogs.push(`${String(bVal).padStart(3)} pts | ${bar} ${pct.toFixed(1)}% (${count} trials)`);
      });
      newLogs.push("-------------------------------------------------------------------------");
    } else if (primary === "/sync-notion") {
      const url = parts[1];
      const token = parts[2];
      
      if (!url) {
        newLogs.push(
          "[ERROR] Missing Notion URL parameter.",
          "Usage: /sync-notion <notion-url> [integration-token]"
        );
      } else {
        newLogs.push(`Connecting to Slate AI Workspace Organizer...`);
        newLogs.push(`Fetching & structuralizing Notion node network: ${url}`);
        
        // Asynchronously fetch from endpoint
        (async () => {
          try {
            const response = await fetch("/api/sync-notion-state", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ url, notionToken: token })
            });
            const result = await response.json();
            if (result.success && result.state) {
              const state = result.state;
              if (state.vault && Array.isArray(state.vault)) setTasks(state.vault);
              if (state.factions && Array.isArray(state.factions)) setFactions(state.factions);
              if (state.gallery && Array.isArray(state.gallery)) setClips(state.gallery);
              
              setTerminalLogs(prev => [
                ...prev,
                "-------------------------------------------------------------------------",
                `🌸 [SUCCESS] Notion workspace synced and structuralized successfully!`,
                `  ● Active Planning Nodes Loaded: ${state.vault?.length || 0}`,
                `  ● Active Syndicate Factions Bound: ${state.factions?.length || 0}`,
                `  ● Social Visual Clips Connected: ${state.gallery?.length || 0}`,
                "-------------------------------------------------------------------------",
                "Slate Smart Sheets state refreshed. Visual workspaces are now live!"
              ]);
              triggerToast("Workspace synced successfully from Notion!");
            } else {
              setTerminalLogs(prev => [
                ...prev,
                `[ERROR] Organization pipeline failed: ${result.error || "Unknown response structure"}`
              ]);
            }
          } catch (err: any) {
            setTerminalLogs(prev => [
              ...prev,
              `[ERROR] Network sync failed: ${err.message}`
            ]);
          }
        })();
      }
    } else if (primary === "/plan") {
      const goal = parts.slice(1).join(" ");
      if (!goal) {
        newLogs.push(
          "[ERROR] Missing plan goal parameter.",
          "Usage: /plan <goal_description>"
        );
      } else {
        newLogs.push("[AI] Initializing neural planning sequence...");
        
        // Asynchronously fetch from planner endpoint
        (async () => {
          try {
            const response = await fetch("/api/generate-plan", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                goal: goal,
                currentState: {
                  tasks: tasks,
                  factions: factions
                }
              })
            });
            const result = await response.json();
            if (response.ok && result) {
              const aiPlan = result;
              let newTasksCount = 0;
              
              if (aiPlan.newTasks && Array.isArray(aiPlan.newTasks)) {
                newTasksCount = aiPlan.newTasks.length;
                setTasks(prev => {
                  const updated = [...prev, ...aiPlan.newTasks];
                  localStorage.setItem("slate_cyber_tasks", JSON.stringify(updated));
                  return updated;
                });
              }

              if (aiPlan.factionUpdates && Array.isArray(aiPlan.factionUpdates)) {
                setFactions(prev => {
                  const updated = prev.map(faction => {
                    const update = aiPlan.factionUpdates.find((u: any) => u.factionId === faction.id);
                    if (update) {
                      return {
                        ...faction,
                        blueprints: [...(faction.blueprints || []), ...update.newBlueprints]
                      };
                    }
                    return faction;
                  });
                  localStorage.setItem("slate_cyber_factions", JSON.stringify(updated));
                  return updated;
                });
              }

              setTerminalLogs(prev => [
                ...prev,
                "-------------------------------------------------------------------------",
                `[SUCCESS] Plan generated. ${newTasksCount} new specs added to OMINE ARCHIVE.`,
                `[SUCCESS] TRIAGE Timeline updated. WORLD FACTIONS realigned.`,
                "-------------------------------------------------------------------------"
              ]);
              triggerToast("AI Planning sequence completed successfully!");
            } else {
              setTerminalLogs(prev => [
                ...prev,
                `[ERROR] AI Planning Matrix Failed: ${result.error || "Unknown response structure"}`
              ]);
            }
          } catch (err: any) {
            setTerminalLogs(prev => [
              ...prev,
              `[ERROR] AI planning network link failed: ${err.message}`
            ]);
          }
        })();
      }
    } else if (primary === "/discover" || primary === "/scan") {
      newLogs.push("[AI] Initializing Discovery Engine vector scan...");
      newLogs.push("[AI] Harvesting active Stylo highlights, Pinterest/TikTok clips, and current task dependencies...");
      
      const rawHighlights = localStorage.getItem("stylo_highlights") || "[]";
      const rawClips = localStorage.getItem("slate_cyber_clips") || "[]";
      
      let highlightsParsed = [];
      let clipsParsed = [];
      try {
        highlightsParsed = JSON.parse(rawHighlights);
      } catch (e) {
        highlightsParsed = [];
      }
      try {
        clipsParsed = JSON.parse(rawClips);
      } catch (e) {
        clipsParsed = [];
      }
      
      (async () => {
        try {
          const response = await fetch("/api/discover-plans", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              styloHighlights: highlightsParsed,
              galleryNotes: clipsParsed,
              currentTasks: tasks
            })
          });
          const result = await response.json();
          if (response.ok && result && Array.isArray(result.proposedTasks)) {
            const proposals = result.proposedTasks;
            
            setTasks(prev => {
              // Ensure we don't duplicate existing proposed tasks
              const filteredProposals = proposals.filter((p: any) => !prev.some(t => t.id === p.id));
              const updated = [...prev, ...filteredProposals];
              localStorage.setItem("slate_cyber_tasks", JSON.stringify(updated));
              
              setTerminalLogs(prevLogs => [
                ...prevLogs,
                "-------------------------------------------------------------------------",
                `[SUCCESS] AI Discovery Engine completed. Mined ${filteredProposals.length} new cybernetic specs!`,
                `[INFO] Proposed specs have been loaded as 'Ghost Nodes' in the AI Triage Display.`,
                `[INFO] Activating AI Ghost Queue view mode...`,
                "-------------------------------------------------------------------------"
              ]);
              return updated;
            });
            
            setShowAIQueue(true);
            triggerToast(`Mined ${proposals.length} new AI proposed specs!`);
          } else {
            setTerminalLogs(prev => [
              ...prev,
              `[ERROR] Discovery Pipeline Failed: ${result.error || "Unknown response structure"}`
            ]);
          }
        } catch (err: any) {
          setTerminalLogs(prev => [
            ...prev,
            `[ERROR] Discovery Network Link Failed: ${err.message}`
          ]);
        }
      })();
    } else {
      newLogs.push(`[ERROR] Unknown command: "${primary}". Type /help for assistance.`);
    }

    setTerminalLogs(newLogs);
    setTerminalCommand("");
  };

  // Selected task helper
  const fallbackTask: VaultEntry = {
    id: "PENDING",
    title: "No Task Selected / Loading State",
    type: "apparel",
    status: "stable",
    priority: "medium",
    tags: ["LOADING"],
    description: "System initializing or fetching dynamic workspace specs.",
    dependencies: [],
    linkedClips: [],
    effort: 5,
    probability: 100,
    startDate: 1,
    duration: 4
  };
  const selectedTask = (tasks && tasks.length > 0)
    ? (tasks.find(t => t.id === selectedTaskId) || tasks[0])
    : fallbackTask;

  // --- RENDER 1: GRID VIEW ---
  const renderGrid = () => {
    const filtered = tasks.filter(t => {
      const matchSearch = t.title.toLowerCase().includes(searchQuery.toLowerCase()) || 
                          t.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          t.tags.some(tg => tg.toLowerCase().includes(searchQuery.toLowerCase()));
      const matchCat = categoryFilter === "all" || t.type === categoryFilter;
      const matchProposed = showAIQueue ? t.status === "proposed" : t.status !== "proposed";
      return matchSearch && matchCat && matchProposed;
    });

    return (
      <div className="flex-1 flex flex-col lg:flex-row overflow-hidden" id="workspace-grid-module">
        {/* Ledger Table Section */}
        <div className="flex-1 p-6 overflow-y-auto border-r border-white/5 space-y-6">
          
          {/* Dashboard Summary Metrics Bar */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="p-4 rounded-xl border border-white/5 bg-[#0D0D11]/60 flex flex-col justify-between">
              <span className="text-[10px] font-mono text-neutral-500 uppercase font-bold tracking-wider">EXPECTED VELOCITY</span>
              <div className="flex items-baseline gap-2 mt-2">
                <span className="text-2xl font-mono font-bold text-emerald-400">{getExpectedTotalVelocity()}</span>
                <span className="text-[10px] font-mono text-neutral-500">pts</span>
              </div>
            </div>
            <div className="p-4 rounded-xl border border-white/5 bg-[#0D0D11]/60 flex flex-col justify-between">
              <span className="text-[10px] font-mono text-neutral-500 uppercase font-bold tracking-wider">AVG PROBABILITY</span>
              <div className="flex items-baseline gap-2 mt-2">
                <span className="text-2xl font-mono font-bold text-sky-400">{getAverageProbability()}%</span>
                <span className="text-[10px] font-mono text-emerald-400">Stable</span>
              </div>
            </div>
            <div className="p-4 rounded-xl border border-white/5 bg-[#0D0D11]/60 flex flex-col justify-between">
              <span className="text-[10px] font-mono text-neutral-500 uppercase font-bold tracking-wider">CRITICAL PATH CORES</span>
              <div className="flex items-baseline gap-2 mt-2">
                <span className="text-2xl font-mono font-bold text-red-500">{getCriticalPathCount()}</span>
                <span className="text-[10px] font-mono text-neutral-500">Active</span>
              </div>
            </div>
            <div className="p-4 rounded-xl border border-white/5 bg-[#0D0D11]/60 flex flex-col justify-between">
              <span className="text-[10px] font-mono text-neutral-500 uppercase font-bold tracking-wider">LEDGER ENTRIES</span>
              <div className="flex items-baseline gap-2 mt-2">
                <span className="text-2xl font-mono font-bold text-white">{tasks.length}</span>
                <span className="text-[10px] font-mono text-neutral-500">Nodes</span>
              </div>
            </div>
          </div>

          {/* Table Filters Header */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pt-2">
            <div className="flex items-center gap-2 flex-1 max-w-md">
              <div className="relative w-full">
                <Search className="w-3.5 h-3.5 text-neutral-500 absolute left-3 top-2.5" />
                <input
                  type="text"
                  placeholder="Filter nodes, codes, or hashtags..."
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 border border-white/5 rounded-lg bg-[#050507] text-xs focus:outline-none focus:border-emerald-500/50 text-neutral-200"
                />
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setShowAIQueue(!showAIQueue)}
                className={`py-2 px-3 font-mono font-bold text-xs rounded-lg flex items-center gap-1.5 transition-all cursor-pointer border ${
                  showAIQueue
                    ? "bg-cyan-950/40 text-cyan-400 border-cyan-500/50 shadow-[0_0_10px_rgba(6,182,212,0.3)] animate-pulse"
                    : "bg-transparent border-white/5 text-neutral-400 hover:bg-white/5"
                }`}
              >
                <Brain className="w-3.5 h-3.5" />
                {showAIQueue ? "GHOST ACTIVE" : "AI GHOST QUEUE"}
              </button>

              <select
                value={categoryFilter}
                onChange={e => setCategoryFilter(e.target.value as any)}
                className="p-2 border border-white/5 rounded-lg bg-[#050507] text-xs font-mono text-neutral-400 focus:outline-none focus:border-emerald-500/50 cursor-pointer"
              >
                <option value="all">CATEGORY: ALL</option>
                <option value="apparel">APPAREL</option>
                <option value="hardware">HARDWARE</option>
                <option value="membrane">MEMBRANE</option>
              </select>

              {!showAIQueue && (
                <button
                  onClick={handleCreateNode}
                  className="py-2 px-3 bg-emerald-600 hover:bg-emerald-500 text-white font-mono font-bold text-xs rounded-lg flex items-center gap-1.5 transition-all cursor-pointer shadow-lg"
                >
                  <Plus className="w-3.5 h-3.5" />
                  NEW NODE
                </button>
              )}
            </div>
          </div>

          {/* Ledger Content Renderer */}
          {showAIQueue ? (
            <div className="grid grid-cols-12 gap-4">
              {filtered.length === 0 ? (
                <div className="col-span-12 py-16 text-center text-neutral-500 font-mono text-xs border border-dashed border-white/5 rounded-xl bg-[#030304]/60">
                  <Cpu className="w-8 h-8 text-cyan-500/60 mx-auto mb-2 animate-pulse" />
                  NO GHOST PROPOSALS ACTIVE IN QUEUE
                  <p className="text-[10px] text-neutral-600 mt-1">Run /discover or /scan in the terminal console to mine highlights from Stylo!</p>
                </div>
              ) : (
                filtered.map(task => {
                  const isSelected = selectedTaskId === task.id;
                  return (
                    <div 
                      key={task.id}
                      onClick={() => setSelectedTaskId(task.id)}
                      className={`col-span-12 md:col-span-6 p-5 rounded-xl border transition-all cursor-pointer relative flex flex-col justify-between ${
                        isSelected 
                          ? 'border-cyan-400 bg-cyan-950/20 shadow-[0_0_20px_rgba(6,182,212,0.3)]' 
                          : 'border-cyan-500/30 bg-[#070e14]/60 hover:border-cyan-400/50 hover:bg-[#09151e]/80 shadow-[0_0_10px_rgba(6,182,212,0.1)]'
                      }`}
                    >
                      <div>
                        {/* Header with AI Badge */}
                        <div className="flex justify-between items-center mb-3">
                          <span className="font-mono text-xs font-bold text-cyan-400">{task.id}</span>
                          <span className="text-[9px] uppercase tracking-widest text-cyan-300 bg-cyan-950/60 border border-cyan-500/40 px-2 py-0.5 rounded font-mono font-bold animate-pulse">
                            AI Proposed
                          </span>
                        </div>

                        <h3 className="text-sm font-bold text-white mb-1">{task.title}</h3>
                        <p className="text-xs text-neutral-400 mb-4 leading-relaxed line-clamp-3">{task.description}</p>

                        {/* Metadata Tags */}
                        <div className="flex gap-2 mb-4 flex-wrap">
                          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-cyan-900/30 border border-cyan-500/20 text-cyan-300 uppercase">{task.type}</span>
                          <span className={`text-[10px] font-mono px-2 py-0.5 rounded ${
                            task.priority === 'high' ? 'bg-rose-950/30 border border-rose-500/20 text-rose-300' : 'bg-sky-950/30 border border-sky-500/20 text-sky-300'
                          }`}>
                            {task.priority.toUpperCase()}
                          </span>
                        </div>
                      </div>

                      {/* Action Buttons */}
                      <div className="flex gap-2 mt-4 border-t border-cyan-500/10 pt-3" onClick={e => e.stopPropagation()}>
                        <button 
                          onClick={() => approveAITask(task.id)}
                          className="flex-1 py-2 text-xs font-mono font-bold uppercase tracking-wider bg-cyan-500 hover:bg-cyan-400 text-black rounded-lg transition-all cursor-pointer shadow-lg hover:shadow-cyan-500/20"
                        >
                          Approve & Sync
                        </button>
                        <button 
                          onClick={() => rejectAITask(task.id)}
                          className="px-3 py-2 text-xs font-mono font-bold uppercase tracking-wider border border-rose-950 text-rose-400 hover:bg-rose-900/20 rounded-lg transition-all cursor-pointer"
                        >
                          Reject
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          ) : (
            <div className="border border-white/5 rounded-xl bg-[#030304]/60 overflow-hidden shadow-2xl">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-white/5 bg-[#0C0C10] text-neutral-500 uppercase font-mono tracking-wider text-[10px]">
                      <th className="py-3.5 px-4 font-bold">Node ID</th>
                      <th className="py-3.5 px-4 font-bold">Design Specifications</th>
                      <th className="py-3.5 px-4 font-bold">Category</th>
                      <th className="py-3.5 px-4 font-bold">Status Stage</th>
                      <th className="py-3.5 px-4 font-bold text-center">Effort (d)</th>
                      <th className="py-3.5 px-4 text-center font-bold">Probability</th>
                      <th className="py-3.5 px-4 text-right font-bold">Exp Velocity ($V_E$)</th>
                      <th className="py-3.5 px-4 text-center font-bold">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.03]">
                    {filtered.map(t => {
                      const isSelected = selectedTaskId === t.id;
                      const ev = calculateNodeVelocity(t.effort ?? 5, t.probability ?? 80);

                      return (
                        <tr 
                          key={t.id} 
                          onClick={() => setSelectedTaskId(t.id)}
                          className={`hover:bg-white/[0.01] transition-all cursor-pointer ${isSelected ? "bg-emerald-500/[0.03]" : ""}`}
                        >
                          <td className="py-3 px-4 font-mono font-bold text-emerald-400">
                            {t.id}
                          </td>
                          <td className="py-3 px-4 font-medium text-neutral-200">
                            <input
                              type="text"
                              value={t.title}
                              onChange={e => {
                                const updatedVal = e.target.value;
                                setTasks(tasks.map(orig => orig.id === t.id ? { ...orig, title: updatedVal } : orig));
                              }}
                              className="bg-transparent focus:bg-[#070709] focus:outline-none border-b border-transparent focus:border-emerald-500/30 w-full transition-all text-xs p-1 rounded text-neutral-100"
                              onClick={e => e.stopPropagation()}
                            />
                          </td>
                          <td className="py-3 px-4">
                            <select
                              value={t.type}
                              onChange={e => {
                                const updatedVal = e.target.value as any;
                                setTasks(tasks.map(orig => orig.id === t.id ? { ...orig, type: updatedVal } : orig));
                              }}
                              className="bg-transparent focus:bg-[#070709] focus:outline-none focus:border-emerald-500/30 border border-transparent font-mono rounded cursor-pointer text-neutral-400 text-[11px]"
                              onClick={e => e.stopPropagation()}
                            >
                              <option value="apparel">APPAREL</option>
                              <option value="hardware">HARDWARE</option>
                              <option value="membrane">MEMBRANE</option>
                            </select>
                          </td>
                          <td className="py-3 px-4">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono uppercase font-bold inline-block border ${
                              t.status === "completed" 
                                ? "bg-emerald-950/40 text-emerald-400 border-emerald-500/30" 
                                : t.status === "critical_path" 
                                ? "bg-rose-950/40 text-rose-400 border-rose-500/30 animate-pulse" 
                                : t.status === "surcharge" 
                                ? "bg-amber-950/40 text-amber-400 border-amber-500/30" 
                                : "bg-blue-950/40 text-blue-400 border-blue-500/30"
                            }`}>
                              {t.status}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-center">
                            <div className="flex items-center justify-center gap-1.5" onClick={e => e.stopPropagation()}>
                              <span className="font-mono text-neutral-400 w-4 text-right">{t.effort ?? 5}</span>
                              <input
                                type="range"
                                min={1}
                                max={10}
                                value={t.effort ?? 5}
                                onChange={e => {
                                  const val = parseInt(e.target.value);
                                  setTasks(tasks.map(orig => orig.id === t.id ? { ...orig, effort: val } : orig));
                                }}
                                className="w-16 accent-emerald-500 h-1 rounded bg-neutral-800"
                              />
                            </div>
                          </td>
                          <td className="py-3 px-4 text-center">
                            <div className="flex items-center justify-center gap-1.5" onClick={e => e.stopPropagation()}>
                              <span className="font-mono text-sky-400 w-8 text-right">{t.probability ?? 80}%</span>
                              <input
                                type="range"
                                min={10}
                                max={100}
                                value={t.probability ?? 80}
                                onChange={e => {
                                  const val = parseInt(e.target.value);
                                  setTasks(tasks.map(orig => orig.id === t.id ? { ...orig, probability: val } : orig));
                                }}
                                className="w-16 accent-sky-500 h-1 rounded bg-neutral-800"
                              />
                            </div>
                          </td>
                          <td className="py-3 px-4 text-right font-mono font-bold text-emerald-400">
                            {ev}
                          </td>
                          <td className="py-3 px-4 text-center">
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeleteNode(t.id);
                              }}
                              className="p-1 rounded hover:bg-rose-950/50 text-neutral-500 hover:text-rose-400 transition-all cursor-pointer"
                              title="Delete Node"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Selected Node Calibration Panel */}
        <div className="w-full lg:w-80 bg-[#030304]/60 p-6 border-t lg:border-t-0 lg:border-l border-white/5 space-y-6 overflow-y-auto shrink-0 select-none">
          <div className="flex items-center justify-between border-b border-white/5 pb-4">
            <div className="flex items-center gap-2">
              <Sliders className="w-4 h-4 text-emerald-400" />
              <h2 className="font-mono text-xs font-bold uppercase tracking-wider text-white">CALIBRATION PROTOCOLS</h2>
            </div>
            <span className="text-[10px] font-mono text-neutral-500">{selectedTask.id}</span>
          </div>

          <div className="space-y-4">
            <div>
              <label className="text-[9px] font-mono text-neutral-500 uppercase block mb-1">Title Specification</label>
              <textarea
                value={selectedTask.title}
                onChange={e => {
                  const val = e.target.value;
                  setTasks(tasks.map(t => t.id === selectedTask.id ? { ...t, title: val } : t));
                }}
                className="w-full p-2.5 bg-[#050507] border border-white/5 rounded-lg text-xs focus:outline-none focus:border-emerald-500/40 text-neutral-200"
                rows={2}
              />
            </div>

            <div>
              <label className="text-[9px] font-mono text-neutral-500 uppercase block mb-1">Priority Level</label>
              <div className="grid grid-cols-3 gap-1.5">
                {(["low", "medium", "high"] as const).map(p => {
                  const active = selectedTask.priority === p;
                  return (
                    <button
                      key={`btn-prio-${p}`}
                      onClick={() => setTasks(tasks.map(t => t.id === selectedTask.id ? { ...t, priority: p } : t))}
                      className={`py-1.5 rounded text-[10px] font-mono font-bold uppercase transition-all border cursor-pointer ${
                        active 
                          ? "bg-emerald-600/10 border-emerald-500/40 text-emerald-400" 
                          : "border-white/5 hover:border-white/10 text-neutral-500 bg-transparent"
                      }`}
                    >
                      {p}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="text-[9px] font-mono text-neutral-500 uppercase block mb-1">Status Stage</label>
              <select
                value={selectedTask.status}
                onChange={e => {
                  const val = e.target.value as any;
                  setTasks(tasks.map(t => t.id === selectedTask.id ? { ...t, status: val } : t));
                }}
                className="w-full p-2 bg-[#050507] border border-white/5 rounded-lg text-xs font-mono text-neutral-300 focus:outline-none focus:border-emerald-500/40 cursor-pointer"
              >
                <option value="stable">STABLE</option>
                <option value="critical_path">CRITICAL PATH</option>
                <option value="surcharge">SURCHARGE</option>
                <option value="completed">COMPLETED</option>
              </select>
            </div>

            <div>
              <label className="text-[9px] font-mono text-neutral-500 uppercase block mb-1">Timeline Parameters</label>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <span className="text-[9px] font-mono text-neutral-400 block mb-1">Start Day</span>
                  <div className="flex items-center gap-1.5">
                    <button 
                      onClick={() => setTasks(tasks.map(t => t.id === selectedTask.id ? { ...t, startDate: Math.max(1, (t.startDate ?? 1) - 1) } : t))}
                      className="w-6 h-6 border border-white/5 hover:border-white/10 rounded flex items-center justify-center text-xs font-mono font-bold bg-[#050507]"
                    >-</button>
                    <span className="font-mono text-xs text-center flex-1">{selectedTask.startDate ?? 1}</span>
                    <button 
                      onClick={() => setTasks(tasks.map(t => t.id === selectedTask.id ? { ...t, startDate: Math.min(20, (t.startDate ?? 1) + 1) } : t))}
                      className="w-6 h-6 border border-white/5 hover:border-white/10 rounded flex items-center justify-center text-xs font-mono font-bold bg-[#050507]"
                    >+</button>
                  </div>
                </div>
                <div>
                  <span className="text-[9px] font-mono text-neutral-400 block mb-1">Duration (days)</span>
                  <div className="flex items-center gap-1.5">
                    <button 
                      onClick={() => setTasks(tasks.map(t => t.id === selectedTask.id ? { ...t, duration: Math.max(1, (t.duration ?? 4) - 1) } : t))}
                      className="w-6 h-6 border border-white/5 hover:border-white/10 rounded flex items-center justify-center text-xs font-mono font-bold bg-[#050507]"
                    >-</button>
                    <span className="font-mono text-xs text-center flex-1">{selectedTask.duration ?? 4}</span>
                    <button 
                      onClick={() => setTasks(tasks.map(t => t.id === selectedTask.id ? { ...t, duration: Math.min(14, (t.duration ?? 4) + 1) } : t))}
                      className="w-6 h-6 border border-white/5 hover:border-white/10 rounded flex items-center justify-center text-xs font-mono font-bold bg-[#050507]"
                    >+</button>
                  </div>
                </div>
              </div>
            </div>

            <div>
              <label className="text-[9px] font-mono text-neutral-500 uppercase block mb-1">Specification description</label>
              <textarea
                value={selectedTask.description}
                onChange={e => {
                  const val = e.target.value;
                  setTasks(tasks.map(t => t.id === selectedTask.id ? { ...t, description: val } : t));
                }}
                className="w-full p-2.5 bg-[#050507] border border-white/5 rounded-lg text-[11px] leading-relaxed focus:outline-none focus:border-emerald-500/40 text-neutral-400"
                rows={3}
              />
            </div>
          </div>
        </div>
      </div>
    );
  };

  // --- RENDER 2: TIMELINE VIEW ---
  const renderTimeline = () => {
    const daysArray = Array.from({ length: 20 }, (_, i) => i + 1);
    
    const filteredTasks = tasks.filter(t => {
      if (timelineCriticalOnly) return t.status === "critical_path";
      return true;
    });

    return (
      <div className="flex-1 p-6 space-y-6 overflow-y-auto select-none" id="workspace-timeline-module">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/5 pb-4">
          <div>
            <h2 className="font-mono text-sm font-bold text-white uppercase tracking-wider flex items-center gap-1.5">
              <Calendar className="w-4 h-4 text-emerald-400" />
              TEMPORAL CRITICAL SPRINT SCHEDULE
            </h2>
            <p className="text-[10px] text-neutral-500 mt-1 font-mono">
              Visualizes task lanes across SPRINT CYCLE ALPHA. Use calibration knobs on active entries.
            </p>
          </div>

          <div className="flex items-center gap-4">
            <label className="flex items-center gap-2 text-xs font-mono cursor-pointer">
              <input
                type="checkbox"
                checked={timelineCriticalOnly}
                onChange={e => setTimelineCriticalOnly(e.target.checked)}
                className="accent-emerald-500 rounded bg-[#050507] border border-white/5"
              />
              <span className={timelineCriticalOnly ? "text-red-400" : "text-neutral-400"}>HIGHLIGHT CRITICAL PATHS ONLY</span>
            </label>
          </div>
        </div>

        {/* Gantt Grid Panel */}
        <div className="border border-white/5 rounded-xl bg-[#030304]/60 p-4 shadow-2xl overflow-x-auto">
          <div className="min-w-[800px] space-y-2">
            
            {/* Days Horizontal Headers */}
            <div className="grid grid-cols-[160px_1fr] border-b border-white/5 pb-2">
              <span className="font-mono text-[9px] text-neutral-500 uppercase tracking-widest pl-2">SPEC NODES</span>
              <div className="grid grid-cols-20 text-center text-[10px] font-mono text-neutral-500">
                {daysArray.map(d => (
                  <span key={`day-h-${d}`} className="border-l border-white/[0.03] py-1">{d}</span>
                ))}
              </div>
            </div>

            {/* Lane Rows */}
            {filteredTasks.map(t => {
              const start = t.startDate ?? 1;
              const duration = t.duration ?? 4;
              const ev = calculateNodeVelocity(t.effort ?? 5, t.probability ?? 80);
              
              const isSelected = selectedTaskId === t.id;
              const isCritical = t.status === "critical_path";

              return (
                <div 
                  key={`lane-${t.id}`}
                  onClick={() => setSelectedTaskId(t.id)}
                  className={`grid grid-cols-[160px_1fr] py-3 items-center border-b border-white/[0.02] cursor-pointer rounded transition-all hover:bg-white/[0.01] ${
                    isSelected ? "bg-emerald-500/[0.03]" : ""
                  }`}
                >
                  {/* Lane Label */}
                  <div className="pl-2 pr-4 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-[10px] font-bold text-emerald-400 shrink-0">{t.id}</span>
                      <span className="text-[11px] font-medium text-neutral-300 truncate">{t.title}</span>
                    </div>
                    <div className="text-[9px] font-mono text-neutral-500 leading-none mt-1">
                      Effort: {t.effort}d | ExpV: {ev}
                    </div>
                  </div>

                  {/* Gantt Lane Cells */}
                  <div className="grid grid-cols-20 h-7 relative">
                    {/* Background grid indicators */}
                    {daysArray.map(d => (
                      <div key={`grid-line-${t.id}-${d}`} className="border-l border-white/[0.03] h-full" />
                    ))}

                    {/* Timeline Bar Overlay */}
                    <div 
                      style={{
                        gridColumnStart: start,
                        gridColumnEnd: start + duration
                      }}
                      className={`absolute top-0.5 bottom-0.5 rounded-md flex items-center px-2 shadow-lg border relative group transition-all ${
                        isCritical 
                          ? "bg-rose-950/40 border-rose-500/50 text-rose-400 font-bold" 
                          : isSelected 
                          ? "bg-emerald-950/50 border-emerald-500/60 text-emerald-400" 
                          : "bg-blue-950/30 border-blue-500/30 text-blue-400"
                      }`}
                    >
                      <div className="text-[9px] font-mono truncate select-none tracking-tight">
                        {t.title}
                      </div>

                      {/* Micro interaction adjustment handles inside bar for visual realism */}
                      <div className="absolute right-1 top-1 bottom-1 w-1 rounded bg-white/20 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none" />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Lane Manual Controls */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4">
          <div className="p-5 border border-white/5 rounded-xl bg-[#0D0D11]/60 space-y-4">
            <h3 className="font-mono text-xs font-bold text-neutral-300 uppercase tracking-wider flex items-center gap-1.5">
              <Sliders className="w-3.5 h-3.5 text-sky-400" />
              TIMELINE REAL-TIME COGNITION
            </h3>
            <p className="text-[11px] text-neutral-400 leading-relaxed">
              When scheduling is modified, Slate automatically recalculates dynamic constraints. If a dependent task is scheduled BEFORE its parent task finishes, system entropy levels spike dynamically.
            </p>
          </div>

          <div className="p-5 border border-white/5 rounded-xl bg-[#0D0D11]/60 space-y-3">
            <h4 className="font-mono text-[10px] text-neutral-400 uppercase font-bold tracking-wider">CALIBRATOR DIALS // {selectedTask.id}</h4>
            <p className="text-[11px] text-neutral-500 font-medium">Quickly adjust calendar variables for the highlighted spec.</p>
            
            <div className="flex items-center gap-6 pt-1">
              <div>
                <span className="text-[9px] font-mono text-neutral-500 uppercase block mb-1">Start offset</span>
                <div className="flex items-center gap-1.5">
                  <button 
                    onClick={() => setTasks(tasks.map(t => t.id === selectedTaskId ? { ...t, startDate: Math.max(1, (t.startDate ?? 1) - 1) } : t))}
                    className="py-1 px-3 border border-white/10 rounded font-mono font-bold bg-[#050507]"
                  >-</button>
                  <span className="font-mono text-xs text-white px-2">{selectedTask.startDate ?? 1}</span>
                  <button 
                    onClick={() => setTasks(tasks.map(t => t.id === selectedTaskId ? { ...t, startDate: Math.min(20, (t.startDate ?? 1) + 1) } : t))}
                    className="py-1 px-3 border border-white/10 rounded font-mono font-bold bg-[#050507]"
                  >+</button>
                </div>
              </div>

              <div>
                <span className="text-[9px] font-mono text-neutral-500 uppercase block mb-1">Lane span (days)</span>
                <div className="flex items-center gap-1.5">
                  <button 
                    onClick={() => setTasks(tasks.map(t => t.id === selectedTaskId ? { ...t, duration: Math.max(1, (t.duration ?? 4) - 1) } : t))}
                    className="py-1 px-3 border border-white/10 rounded font-mono font-bold bg-[#050507]"
                  >-</button>
                  <span className="font-mono text-xs text-white px-2">{selectedTask.duration ?? 4}</span>
                  <button 
                    onClick={() => setTasks(tasks.map(t => t.id === selectedTaskId ? { ...t, duration: Math.min(14, (t.duration ?? 4) + 1) } : t))}
                    className="py-1 px-3 border border-white/10 rounded font-mono font-bold bg-[#050507]"
                  >+</button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  };

  // --- RENDER 3: NODE ORBIT VIEW ---
  const renderOrbit = () => {
    // We render concentric orbits: High Priority (inner), Medium Priority (mid), Low Priority (outer)
    const centerX = 250;
    const centerY = 250;

    const highPrioTasks = tasks.filter(t => t.priority === "high");
    const medPrioTasks = tasks.filter(t => t.priority === "medium");
    const lowPrioTasks = tasks.filter(t => t.priority === "low");

    const getCoord = (radius: number, index: number, total: number, angleOffset: number) => {
      if (total === 0) return { x: centerX, y: centerY };
      const angle = (index * (2 * Math.PI) / total) + (angleOffset * Math.PI / 180);
      return {
        x: centerX + radius * Math.cos(angle),
        y: centerY + radius * Math.sin(angle)
      };
    };

    return (
      <div className="flex-1 flex flex-col lg:flex-row overflow-hidden" id="workspace-orbit-module">
        
        {/* Orbital SVG Canvas Grid */}
        <div className="flex-1 p-6 flex flex-col items-center justify-center border-r border-white/5 relative bg-[#030304]/40 overflow-y-auto">
          
          <div className="absolute top-6 left-6">
            <h2 className="font-mono text-sm font-bold text-white uppercase tracking-wider flex items-center gap-1.5">
              <Activity className="w-4 h-4 text-emerald-400" />
              CELESTIAL RADIAL ORBIT MODELER
            </h2>
            <p className="text-[10px] text-neutral-500 font-mono mt-1">Concentric project orbits map to priorities (Inner = High, Mid = Med, Outer = Low).</p>
          </div>

          <div className="absolute top-6 right-6">
            <button
              onClick={() => setIsOrbitRotating(!isOrbitRotating)}
              className={`py-1.5 px-3 border font-mono text-[9px] font-bold rounded-lg flex items-center gap-1.5 cursor-pointer transition-all ${
                isOrbitRotating 
                  ? "border-emerald-500/40 text-emerald-400 bg-emerald-500/[0.05]" 
                  : "border-white/10 text-neutral-400 bg-transparent"
              }`}
            >
              <RefreshCw className={`w-3 h-3 ${isOrbitRotating ? "animate-spin" : ""}`} />
              CELESTIAL ROTATION: {isOrbitRotating ? "ACTIVE" : "STATIONARY"}
            </button>
          </div>

          {/* SVG Canvas Area */}
          <div className="w-full max-w-[500px] aspect-square relative my-8">
            <svg viewBox="0 0 500 500" className="w-full h-full">
              
              {/* Outer Glow filter */}
              <defs>
                <filter id="glow" x="-20%" y="-20%" width="140%" height="140%">
                  <feGaussianBlur stdDeviation="4" result="blur" />
                  <feComposite in="SourceGraphic" in2="blur" operator="over" />
                </filter>
              </defs>

              {/* Central Gravity Hub */}
              <circle cx={centerX} cy={centerY} r="18" className="fill-[#09090b] stroke-emerald-500/80 stroke-2" filter="url(#glow)" />
              <circle cx={centerX} cy={centerY} r="8" className="fill-emerald-400 animate-pulse" />
              
              {/* Concentric Orbit Paths */}
              {/* High Orbit (Radius 75) */}
              <circle cx={centerX} cy={centerY} r="75" className="fill-none stroke-emerald-500/10 stroke-1 stroke-dasharray-[4_4]" />
              <text x={centerX} y={centerY - 80} className="fill-neutral-600 font-mono text-[8px] text-center uppercase tracking-widest font-bold">High Orbit</text>

              {/* Mid Orbit (Radius 145) */}
              <circle cx={centerX} cy={centerY} r="145" className="fill-none stroke-blue-500/10 stroke-1 stroke-dasharray-[6_4]" />
              <text x={centerX} y={centerY - 150} className="fill-neutral-600 font-mono text-[8px] text-center uppercase tracking-widest font-bold">Mid Orbit</text>

              {/* Low Orbit (Radius 215) */}
              <circle cx={centerX} cy={centerY} r="215" className="fill-none stroke-neutral-500/10 stroke-1 stroke-dasharray-[8_4]" />
              <text x={centerX} y={centerY - 220} className="fill-neutral-600 font-mono text-[8px] text-center uppercase tracking-widest font-bold">Low Orbit</text>

              {/* SVG Bezier Vector Connections (Dependencies) */}
              {tasks.map(t => {
                const isHigh = t.priority === "high";
                const isMed = t.priority === "medium";
                
                const idx = tasks.indexOf(t);
                const r = isHigh ? 75 : isMed ? 145 : 215;
                const offset = isHigh ? orbitRotationAngle : isMed ? -orbitRotationAngle * 0.7 : orbitRotationAngle * 0.4;
                const totalCount = isHigh ? highPrioTasks.length : isMed ? medPrioTasks.length : lowPrioTasks.length;
                const filterIdx = (isHigh ? highPrioTasks : isMed ? medPrioTasks : lowPrioTasks).indexOf(t);

                const cTarget = getCoord(r, filterIdx, totalCount, offset);

                return t.dependencies.map(depId => {
                  const depNode = tasks.find(d => d.id === depId);
                  if (!depNode) return null;

                  const depHigh = depNode.priority === "high";
                  const depMed = depNode.priority === "medium";
                  const depTotal = depHigh ? highPrioTasks.length : depMed ? medPrioTasks.length : lowPrioTasks.length;
                  const depFilterIdx = (depHigh ? highPrioTasks : depMed ? medPrioTasks : lowPrioTasks).indexOf(depNode);
                  const depR = depHigh ? 75 : depMed ? 145 : 215;
                  const depOffset = depHigh ? orbitRotationAngle : depMed ? -orbitRotationAngle * 0.7 : orbitRotationAngle * 0.4;

                  const cDep = getCoord(depR, depFilterIdx, depTotal, depOffset);

                  return (
                    <path
                      key={`dep-line-${t.id}-${depId}`}
                      d={`M ${cDep.x} ${cDep.y} Q 250 250 ${cTarget.x} ${cTarget.y}`}
                      className="stroke-emerald-400/20 fill-none stroke-1 stroke-dasharray-[3_3]"
                    />
                  );
                });
              })}

              {/* High Priority Orbiting Nodes */}
              {highPrioTasks.map((t, index) => {
                const c = getCoord(75, index, highPrioTasks.length, orbitRotationAngle);
                const isSelected = selectedTaskId === t.id;
                
                return (
                  <g 
                    key={`high-node-${t.id}`} 
                    className="cursor-pointer"
                    onClick={() => setSelectedTaskId(t.id)}
                  >
                    <circle 
                      cx={c.x} 
                      cy={c.y} 
                      r={isSelected ? "11" : "8"} 
                      className={`fill-[#050507] stroke-2 ${isSelected ? "stroke-emerald-400" : "stroke-emerald-600/60"}`}
                      filter={isSelected ? "url(#glow)" : ""}
                    />
                    <circle cx={c.x} cy={c.y} r="3" className="fill-emerald-400" />
                    <text x={c.x + 12} y={c.y + 4} className="fill-neutral-300 font-mono text-[9px] font-bold">{t.id}</text>
                  </g>
                );
              })}

              {/* Medium Priority Orbiting Nodes */}
              {medPrioTasks.map((t, index) => {
                const c = getCoord(145, index, medPrioTasks.length, -orbitRotationAngle * 0.7);
                const isSelected = selectedTaskId === t.id;

                return (
                  <g 
                    key={`med-node-${t.id}`} 
                    className="cursor-pointer"
                    onClick={() => setSelectedTaskId(t.id)}
                  >
                    <circle 
                      cx={c.x} 
                      cy={c.y} 
                      r={isSelected ? "11" : "8"} 
                      className={`fill-[#050507] stroke-2 ${isSelected ? "stroke-sky-400" : "stroke-sky-600/60"}`}
                      filter={isSelected ? "url(#glow)" : ""}
                    />
                    <circle cx={c.x} cy={c.y} r="3" className="fill-sky-400" />
                    <text x={c.x + 12} y={c.y + 4} className="fill-neutral-300 font-mono text-[9px] font-bold">{t.id}</text>
                  </g>
                );
              })}

              {/* Low Priority Orbiting Nodes */}
              {lowPrioTasks.map((t, index) => {
                const c = getCoord(215, index, lowPrioTasks.length, orbitRotationAngle * 0.4);
                const isSelected = selectedTaskId === t.id;

                return (
                  <g 
                    key={`low-node-${t.id}`} 
                    className="cursor-pointer"
                    onClick={() => setSelectedTaskId(t.id)}
                  >
                    <circle 
                      cx={c.x} 
                      cy={c.y} 
                      r={isSelected ? "11" : "8"} 
                      className={`fill-[#050507] stroke-2 ${isSelected ? "stroke-neutral-500" : "stroke-neutral-600/50"}`}
                      filter={isSelected ? "url(#glow)" : ""}
                    />
                    <circle cx={c.x} cy={c.y} r="3" className="fill-neutral-400" />
                    <text x={c.x + 12} y={c.y + 4} className="fill-neutral-300 font-mono text-[9px] font-bold">{t.id}</text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>

        {/* Orbit Detail Inspector Panel */}
        <div className="w-full lg:w-80 p-6 bg-[#030304]/60 border-t lg:border-t-0 lg:border-l border-white/5 space-y-6 overflow-y-auto shrink-0 select-none">
          <div className="flex items-center gap-2 border-b border-white/5 pb-4">
            <Layers className="w-4 h-4 text-emerald-400" />
            <h2 className="font-mono text-xs font-bold uppercase tracking-wider text-white">ORBIT TRANSIT PROTOCOLS</h2>
          </div>

          <div className="p-4 rounded-xl border border-white/5 bg-[#0D0D11]/60 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-mono font-bold text-emerald-400">{selectedTask.id}</span>
              <span className="text-[10px] text-neutral-500 uppercase font-mono">{selectedTask.type}</span>
            </div>
            <h3 className="text-xs font-bold text-neutral-200">{selectedTask.title}</h3>
            <p className="text-[11px] text-neutral-400 leading-relaxed">{selectedTask.description}</p>
          </div>

          <div className="space-y-4">
            <div>
              <label className="text-[9px] font-mono text-neutral-500 uppercase block mb-1.5">ORBIT RANGE TRANSFER</label>
              <div className="space-y-1.5">
                {(["low", "medium", "high"] as const).map(prio => {
                  const isCurrent = selectedTask.priority === prio;
                  return (
                    <button
                      key={`orbit-btn-${prio}`}
                      onClick={() => {
                        setTasks(tasks.map(t => t.id === selectedTask.id ? { ...t, priority: prio } : t));
                        triggerToast(`Node ${selectedTask.id} transition path initiated: ${prio} orbit.`);
                      }}
                      className={`w-full py-2.5 px-3 border rounded-lg text-xs font-mono font-bold uppercase flex items-center justify-between transition-all cursor-pointer ${
                        isCurrent 
                          ? "bg-emerald-600/10 border-emerald-500/50 text-emerald-400" 
                          : "border-white/5 hover:border-white/10 text-neutral-500 bg-transparent"
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <span className={`w-1.5 h-1.5 rounded-full ${prio === "high" ? "bg-emerald-400 animate-ping" : prio === "medium" ? "bg-sky-400" : "bg-neutral-500"}`} />
                        {prio === "high" ? "High Orbit (Prio: High)" : prio === "medium" ? "Mid Orbit (Prio: Mid)" : "Low Orbit (Prio: Low)"}
                      </span>
                      {isCurrent && <Check className="w-3.5 h-3.5" />}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="p-4 border border-white/5 rounded-xl bg-neutral-950/40 text-[11px] text-neutral-400 leading-relaxed space-y-2">
              <div className="flex items-center gap-1 font-mono text-[9px] text-emerald-400 font-bold">
                <Info className="w-3 h-3" />
                ORBIT STABILITY COEFFICIENT
              </div>
              <p>Dragging gravity parameters dynamically aligns downstream dependencies, preventing planning drift cycles.</p>
            </div>
          </div>
        </div>
      </div>
    );
  };

  // --- RENDER 4: INTERACTIVE TERMINAL COMMAND CONSOLE ---
  const renderCommandConsole = () => {
    return (
      <div className="flex-1 p-6 flex flex-col overflow-hidden" id="workspace-command-module">
        <div className="border-b border-white/5 pb-4 mb-4">
          <h2 className="font-mono text-sm font-bold text-white uppercase tracking-wider flex items-center gap-1.5">
            <Terminal className="w-4 h-4 text-emerald-400 animate-pulse" />
            CYBERNETIC PLAN COMMAND-PROMPT CONSOLE
          </h2>
          <p className="text-[10px] text-neutral-500 font-mono mt-1">Immersive monospace command line interfaces matching fully procedural network ledger simulations.</p>
        </div>

        {/* Console Box */}
        <div className="flex-1 border border-white/5 bg-[#030304] rounded-xl p-4 flex flex-col font-mono text-xs text-neutral-300 overflow-hidden shadow-2xl relative">
          
          {/* Scanline CRT overlay effect */}
          <div className="absolute inset-0 bg-gradient-to-b from-transparent via-emerald-500/[0.005] to-transparent pointer-events-none select-none z-10" />

          {/* Logs Area */}
          <div className="flex-1 overflow-y-auto space-y-2.5 pr-2 select-text font-mono">
            {terminalLogs.map((log, index) => (
              <div key={`term-log-${index}`} className="whitespace-pre-wrap leading-relaxed">
                {log.startsWith("slate-os") ? (
                  <span className="text-emerald-500">{log}</span>
                ) : log.includes("[ERROR]") ? (
                  <span className="text-rose-400 font-bold">{log}</span>
                ) : log.includes("[OK]") ? (
                  <span className="text-emerald-400 font-bold">{log}</span>
                ) : (
                  log
                )}
              </div>
            ))}
            <div ref={terminalEndRef} />
          </div>

          {/* Form Command Prompt */}
          <form onSubmit={handleTerminalSubmit} className="mt-4 border-t border-white/5 pt-3 flex items-center gap-2 select-none">
            <span className="text-emerald-400 font-bold font-mono">slate-os@root:~$</span>
            <input
              type="text"
              value={terminalCommand}
              onChange={e => setTerminalCommand(e.target.value)}
              className="flex-1 bg-transparent border-none focus:outline-none focus:ring-0 text-emerald-300 text-xs font-mono"
              placeholder="Enter command... (e.g. /help, /list, /simulate)"
              autoComplete="off"
              autoFocus
            />
            <button
              type="submit"
              className="p-1 rounded hover:bg-white/5 text-neutral-400 hover:text-white transition-all cursor-pointer"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      </div>
    );
  };

  // --- RENDER 5: UPGRADES & AI RECS ---
  const renderUpgrades = () => {
    return (
      <div className="flex-1 p-6 space-y-6 overflow-y-auto select-none" id="workspace-upgrades-module">
        <div className="border-b border-white/5 pb-4">
          <h2 className="font-mono text-sm font-bold text-white uppercase tracking-wider flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 text-emerald-400" />
            COGNITIVE OPTIMIZATION & AI recommendation
          </h2>
          <p className="text-[10px] text-neutral-500 font-mono mt-1">
            Activate advanced schedulers or prompt integrated Gemini model logic to optimize task networks under risky settings.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          
          {/* Optimization Controls Core */}
          <div className="lg:col-span-1 space-y-6">
            
            {/* Risk Coefficient Entropy Dial */}
            <div className="p-5 border border-white/5 rounded-xl bg-[#0D0D11]/60 space-y-4">
              <div className="flex items-center justify-between font-mono text-[10px] uppercase font-bold tracking-wider">
                <span className="text-neutral-400 flex items-center gap-1.5">
                  <Flame className="w-4 h-4 text-amber-500" />
                  WORKSPACE RISK ENTROPY
                </span>
                <span className="text-amber-400">{systemEntropy}%</span>
              </div>
              
              <input
                type="range"
                min={0}
                max={100}
                value={systemEntropy}
                onChange={e => {
                  const val = parseInt(e.target.value);
                  setSystemEntropy(val);
                  
                  // Dynamically reduce success probabilities as entropy increases representing realistic friction!
                  const updatedTasks = tasks.map(t => {
                    const decay = Math.round(val * 0.3);
                    const baseProb = t.id === "ARC-02" ? 95 : t.id === "ARC-05" ? 90 : 80;
                    return {
                      ...t,
                      probability: Math.max(10, Math.min(100, baseProb - decay))
                    };
                  });
                  setTasks(updatedTasks);
                }}
                className="w-full h-1 bg-neutral-800 accent-amber-500 rounded"
              />
              <p className="text-[10px] text-neutral-500 font-mono leading-relaxed">
                Increasing system entropy spikes probability decays across the active task ledger in real time, shifting Expected Velocity calculations.
              </p>
            </div>

            {/* Optimization Protocols */}
            <div className="p-5 border border-white/5 rounded-xl bg-[#0D0D11]/60 space-y-4">
              <h3 className="font-mono text-xs font-bold text-white uppercase tracking-wider flex items-center gap-1.5">
                <Sliders className="w-4 h-4 text-sky-400" />
                DIVERGENT ALGORITHMS
              </h3>

              <div className="space-y-3">
                <button
                  onClick={() => setOptimizations(prev => ({ ...prev, neural_schedulers: !prev.neural_schedulers }))}
                  className={`w-full p-3 border rounded-lg text-left flex items-start gap-3 transition-all cursor-pointer ${
                    optimizations.neural_schedulers 
                      ? "bg-emerald-600/10 border-emerald-500/50 text-white" 
                      : "border-white/5 text-neutral-400 hover:border-white/10"
                  }`}
                >
                  <div className={`w-1.5 h-1.5 rounded-full mt-1.5 ${optimizations.neural_schedulers ? "bg-emerald-400" : "bg-neutral-600"}`} />
                  <div>
                    <span className="font-mono text-[11px] font-bold block uppercase leading-none">PREDICTIVE NEURAL SCHEDULERS</span>
                    <span className="text-[10px] text-neutral-500 leading-snug mt-1 block">Uses historical latency logs to estimate timeline buffers.</span>
                  </div>
                </button>

                <button
                  onClick={() => setOptimizations(prev => ({ ...prev, quantum_buffer: !prev.quantum_buffer }))}
                  className={`w-full p-3 border rounded-lg text-left flex items-start gap-3 transition-all cursor-pointer ${
                    optimizations.quantum_buffer 
                      ? "bg-emerald-600/10 border-emerald-500/50 text-white" 
                      : "border-white/5 text-neutral-400 hover:border-white/10"
                  }`}
                >
                  <div className={`w-1.5 h-1.5 rounded-full mt-1.5 ${optimizations.quantum_buffer ? "bg-emerald-400" : "bg-neutral-600"}`} />
                  <div>
                    <span className="font-mono text-[11px] font-bold block uppercase leading-none">QUANTUM BUFFER ABSORBER</span>
                    <span className="text-[10px] text-neutral-500 leading-snug mt-1 block">Automatically injects safety spacing into the critical path.</span>
                  </div>
                </button>

                <button
                  onClick={() => setOptimizations(prev => ({ ...prev, celestial_drift: !prev.celestial_drift }))}
                  className={`w-full p-3 border rounded-lg text-left flex items-start gap-3 transition-all cursor-pointer ${
                    optimizations.celestial_drift 
                      ? "bg-emerald-600/10 border-emerald-500/50 text-white" 
                      : "border-white/5 text-neutral-400 hover:border-white/10"
                  }`}
                >
                  <div className={`w-1.5 h-1.5 rounded-full mt-1.5 ${optimizations.celestial_drift ? "bg-emerald-400" : "bg-neutral-600"}`} />
                  <div>
                    <span className="font-mono text-[11px] font-bold block uppercase leading-none">CELESTIAL DRIFT COMPACTOR</span>
                    <span className="text-[10px] text-neutral-500 leading-snug mt-1 block">Compacts scheduling density relative to orbital positions.</span>
                  </div>
                </button>
              </div>
            </div>

          </div>

          {/* AI recommendations Center */}
          <div className="lg:col-span-2 space-y-6">
            <div className="p-6 border border-white/5 rounded-xl bg-[#030304]/60 space-y-6 shadow-2xl relative overflow-hidden">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/5 pb-4">
                <div>
                  <h3 className="font-mono text-xs font-bold text-white uppercase tracking-wider flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-emerald-400 animate-pulse" />
                    INTEGRATED COGNITIVE BEHAVIOR RECOMMENDATIONS
                  </h3>
                  <p className="text-[10px] text-neutral-500 font-mono mt-1">
                    Powered by server-side Gemini LLM evaluation routines mapping direct project network structures.
                  </p>
                </div>

                <button
                  onClick={fetchAIRecommendations}
                  disabled={isGeneratingRecommendation}
                  className="py-2 px-4 bg-emerald-600 hover:bg-emerald-500 text-white font-mono font-bold text-xs rounded-lg flex items-center gap-2 transition-all cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isGeneratingRecommendation ? "animate-spin" : ""}`} />
                  {isGeneratingRecommendation ? "DECIPHERING..." : "DECIPHER AI RECS"}
                </button>
              </div>

              {/* Recommendations Feed */}
              <div className="space-y-4">
                <AnimatePresence mode="popLayout">
                  {isGeneratingRecommendation ? (
                    <motion.div 
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      className="py-12 flex flex-col items-center justify-center space-y-3"
                    >
                      <Cpu className="w-8 h-8 text-emerald-400 animate-spin" />
                      <span className="font-mono text-xs text-neutral-400 animate-pulse">Running simulation trials & decrypting response...</span>
                    </motion.div>
                  ) : (
                    recommendations.map((rec, idx) => {
                      const isCritical = rec.severity === "CRITICAL";
                      return (
                        <motion.div
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: idx * 0.1 }}
                          key={`rec-item-${idx}`}
                          className={`p-4 border rounded-xl flex items-start gap-4 transition-all ${
                            isCritical 
                              ? "bg-rose-950/20 border-rose-500/20 text-neutral-200" 
                              : "bg-neutral-900/40 border-white/5 text-neutral-200"
                          }`}
                        >
                          <div className={`p-1.5 rounded-lg shrink-0 ${isCritical ? "bg-rose-950/40 border border-rose-500/30 text-rose-400" : "bg-neutral-800 text-sky-400"}`}>
                            {isCritical ? <AlertTriangle className="w-4 h-4" /> : <Sparkles className="w-4 h-4" />}
                          </div>

                          <div className="space-y-1.5">
                            <div className="flex items-center gap-2">
                              <span className={`font-mono text-[9px] font-bold px-1.5 py-0.5 rounded uppercase border ${
                                isCritical ? "border-rose-500/40 text-rose-400 bg-rose-950/40" : "border-sky-500/40 text-sky-400 bg-sky-950/40"
                              }`}>
                                {rec.type}
                              </span>
                              <span className="text-[10px] font-mono text-neutral-500">TARGET: {rec.targetNode}</span>
                            </div>

                            <p className="text-xs leading-relaxed text-neutral-300 font-medium">
                              {rec.text}
                            </p>
                          </div>
                        </motion.div>
                      );
                    })
                  )}
                </AnimatePresence>
              </div>
            </div>
          </div>

        </div>
      </div>
    );
  };

  // --- RENDER 7: WORLD FACTIONS ALIGNMENT MATRIX ---
  const renderFactions = () => {
    return (
      <div className="flex-1 p-6 space-y-6 overflow-y-auto select-none" id="workspace-factions-module">
        <div className="border-b border-white/5 pb-4">
          <h2 className="font-mono text-sm font-bold text-white uppercase tracking-wider flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            WORLD FACTIONS ALIGNMENT MATRIX
          </h2>
          <p className="text-[10px] text-neutral-500 font-mono mt-1">
            04 group alignment matrices: Monitor structural integrity, allocate material distribution, and check active blueprints.
          </p>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          {factions.map(fac => {
            const totalDist = (fac.materialDistribution.apparel || 0) + (fac.materialDistribution.hardware || 0) + (fac.materialDistribution.membrane || 0) || 1;
            const appPct = Math.round(((fac.materialDistribution.apparel || 0) / totalDist) * 100);
            const hwdPct = Math.round(((fac.materialDistribution.hardware || 0) / totalDist) * 100);
            const memPct = Math.round(((fac.materialDistribution.membrane || 0) / totalDist) * 100);

            // Determine sync status based on structural integrity
            const isHigh = fac.structuralIntegrity >= 80;
            const isCritical = fac.structuralIntegrity < 50;
            const statusColor = isHigh ? "text-emerald-400 border-emerald-500/30 bg-emerald-950/20" : isCritical ? "text-rose-400 border-rose-500/30 bg-rose-950/20" : "text-amber-400 border-amber-500/30 bg-amber-950/20";
            const statusLabel = isHigh ? "HIGH SYNC" : isCritical ? "DE-SYNCHRONIZED" : "STABLE";

            return (
              <div 
                key={fac.id}
                className="p-5 border border-white/5 rounded-xl bg-[#0D0D11]/80 hover:bg-[#0F0F14] transition-all flex flex-col justify-between space-y-4 shadow-xl"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[9px] font-bold text-neutral-500">{fac.id}</span>
                    <span className={`font-mono text-[9px] font-bold px-2 py-0.5 rounded border ${statusColor}`}>
                      {statusLabel}
                    </span>
                  </div>

                  <h3 className="font-mono text-xs font-bold text-white uppercase tracking-wider">{fac.name}</h3>
                  <p className="text-[11px] text-neutral-400 leading-relaxed min-h-[36px]">{fac.description}</p>
                </div>

                {/* STRUCTURAL INTEGRITY */}
                <div className="space-y-1.5 border-t border-white/5 pt-3">
                  <div className="flex items-center justify-between text-[10px] font-mono">
                    <span className="text-neutral-500 uppercase font-bold">STRUCTURAL INTEGRITY</span>
                    <span className={fac.structuralIntegrity >= 80 ? "text-emerald-400 font-bold" : fac.structuralIntegrity < 50 ? "text-rose-400 font-bold" : "text-amber-400 font-bold"}>
                      {fac.structuralIntegrity}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={fac.structuralIntegrity}
                    onChange={e => {
                      const val = parseInt(e.target.value);
                      setFactions(factions.map(f => f.id === fac.id ? { ...f, structuralIntegrity: val } : f));
                    }}
                    className={`w-full h-1 bg-neutral-800 rounded accent-emerald-500`}
                  />
                </div>

                {/* MATERIAL DISTRIBUTION */}
                <div className="space-y-3 border-t border-white/5 pt-3">
                  <div className="text-[10px] font-mono text-neutral-500 font-bold uppercase">MATERIAL DISTRIBUTION MIX</div>
                  
                  {/* Visual segment progress bar */}
                  <div className="h-2 w-full rounded overflow-hidden flex font-mono text-[8px] text-black font-bold">
                    <div style={{ width: `${appPct}%` }} className="bg-emerald-400 transition-all" title={`Apparel: ${appPct}%`} />
                    <div style={{ width: `${hwdPct}%` }} className="bg-sky-400 transition-all" title={`Hardware: ${hwdPct}%`} />
                    <div style={{ width: `${memPct}%` }} className="bg-amber-400 transition-all" title={`Membrane: ${memPct}%`} />
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-[9px] font-mono">
                    <div className="space-y-1">
                      <span className="text-neutral-500 block">APPAREL</span>
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => handleDistChange(fac.id, 'apparel', Math.max(0, fac.materialDistribution.apparel - 5))}
                          className="px-1 bg-white/5 rounded hover:bg-white/10 text-white font-bold"
                        >-</button>
                        <span className="text-emerald-400 font-bold">{appPct}%</span>
                        <button
                          onClick={() => handleDistChange(fac.id, 'apparel', Math.min(100, fac.materialDistribution.apparel + 5))}
                          className="px-1 bg-white/5 rounded hover:bg-white/10 text-white font-bold"
                        >+</button>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <span className="text-neutral-500 block">HARDWARE</span>
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => handleDistChange(fac.id, 'hardware', Math.max(0, fac.materialDistribution.hardware - 5))}
                          className="px-1 bg-white/5 rounded hover:bg-white/10 text-white font-bold"
                        >-</button>
                        <span className="text-sky-400 font-bold">{hwdPct}%</span>
                        <button
                          onClick={() => handleDistChange(fac.id, 'hardware', Math.min(100, fac.materialDistribution.hardware + 5))}
                          className="px-1 bg-white/5 rounded hover:bg-white/10 text-white font-bold"
                        >+</button>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <span className="text-neutral-500 block">MEMBRANE</span>
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => handleDistChange(fac.id, 'membrane', Math.max(0, fac.materialDistribution.membrane - 5))}
                          className="px-1 bg-white/5 rounded hover:bg-white/10 text-white font-bold"
                        >-</button>
                        <span className="text-amber-400 font-bold">{memPct}%</span>
                        <button
                          onClick={() => handleDistChange(fac.id, 'membrane', Math.min(100, fac.materialDistribution.membrane + 5))}
                          className="px-1 bg-white/5 rounded hover:bg-white/10 text-white font-bold"
                        >+</button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* ASSOCIATED BLUEPRINTS */}
                <div className="space-y-2 border-t border-white/5 pt-3">
                  <div className="text-[10px] font-mono text-neutral-500 font-bold uppercase">ALIGNED ARCHIVE SPEC NODES</div>
                  <div className="grid grid-cols-2 gap-1.5 max-h-[100px] overflow-y-auto pr-1">
                    {tasks.map(t => {
                      const isLinked = fac.blueprints.includes(t.id);
                      return (
                        <button
                          key={`${fac.id}-bp-${t.id}`}
                          onClick={() => toggleBlueprintLink(fac.id, t.id)}
                          className={`py-1 px-2 border rounded-md text-[9px] font-mono text-left truncate flex items-center justify-between transition-colors ${
                            isLinked 
                              ? "bg-emerald-950/20 border-emerald-500/40 text-emerald-400 font-bold" 
                              : "border-white/5 bg-neutral-950/40 text-neutral-500 hover:text-neutral-400 hover:border-white/10"
                          }`}
                        >
                          <span className="truncate">{t.id}: {t.title}</span>
                          {isLinked && <Check className="w-2.5 h-2.5 shrink-0 ml-1" />}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* ACTIONS */}
                <div className="pt-2">
                  <button
                    onClick={() => {
                      const syncCoeff = Math.min(100, Math.round(fac.structuralIntegrity * 0.85 + (appPct * 0.15)));
                      triggerToast(`Faction [${fac.name}] alignment check: Neural sync rating at ${syncCoeff}%.`);
                    }}
                    className="w-full py-2 bg-emerald-600/10 hover:bg-emerald-600 text-emerald-400 hover:text-white border border-emerald-500/25 hover:border-emerald-500 rounded-lg text-xs font-mono font-bold uppercase tracking-wider transition-all cursor-pointer flex items-center justify-center gap-1.5"
                  >
                    <Activity className="w-3.5 h-3.5" />
                    RUN ALIGNMENT TEST
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  // Helper handler for distribution sliders
  const handleDistChange = (factionId: string, key: 'apparel' | 'hardware' | 'membrane', value: number) => {
    setFactions(factions.map(f => {
      if (f.id === factionId) {
        const updatedDist = { ...f.materialDistribution, [key]: value };
        return { ...f, materialDistribution: updatedDist };
      }
      return f;
    }));
  };

  // Helper toggle for blueprint linkage
  const toggleBlueprintLink = (factionId: string, taskId: string) => {
    setFactions(factions.map(f => {
      if (f.id === factionId) {
        const blueprints = f.blueprints.includes(taskId)
          ? f.blueprints.filter(id => id !== taskId)
          : [...f.blueprints, taskId];
        return { ...f, blueprints };
      }
      return f;
    }));
    triggerToast(`Aligned task ${taskId} association status updated.`);
  };

  // --- RENDER 8: SOCIAL GALLERY ---
  const renderSocialGallery = () => {
    const handleAddClip = (e: React.FormEvent) => {
      e.preventDefault();
      if (!newTitle || !newUrl) {
        triggerToast("Title and URL are required to incorporate design clip.");
        return;
      }

      const clipId = `CLIP-${Math.floor(10 + Math.random() * 90)}`;
      const clipTags = newTags ? newTags.split(",").map(t => t.trim().toUpperCase()) : ["TACTICAL"];
      
      const newClip: LinkedClip = {
        id: clipId,
        title: newTitle,
        platform: newPlatform,
        url: newUrl,
        addedAt: new Date().toISOString(),
        notes: newNotes || "An inspiring structural reference clip mapping tactical clothing geometry and hydrophobic paneling lines.",
        tags: clipTags
      };

      setClips([newClip, ...clips]);

      // If user linked this to a specific task:
      if (targetTaskLink) {
        setTasks(tasks.map(t => {
          if (t.id === targetTaskLink) {
            const currentClips = t.linkedClips || [];
            return { ...t, linkedClips: [...currentClips, newClip] };
          }
          return t;
        }));
      }

      // Reset form
      setNewTitle("");
      setNewUrl("");
      setNewNotes("");
      setNewTags("");
      setTargetTaskLink("");
      triggerToast(`Incorporated inspiration clip [${clipId}] to gallery!`);
    };

    const linkClipToTask = (clipId: string, taskId: string) => {
      const clipToLink = clips.find(c => c.id === clipId);
      if (!clipToLink) return;

      const updatedTasks = tasks.map(t => {
        const filteredClips = t.linkedClips ? t.linkedClips.filter(c => c.id !== clipId) : [];
        if (t.id === taskId && taskId !== "") {
          return { ...t, linkedClips: [...filteredClips, clipToLink] };
        }
        return { ...t, linkedClips: filteredClips };
      });
      setTasks(updatedTasks);
      triggerToast(`Inspiration ${clipId} mapped to archive node ${taskId || 'none'}.`);
    };

    const deleteClip = (clipId: string) => {
      setClips(clips.filter(c => c.id !== clipId));
      // Remove association from tasks as well
      setTasks(tasks.map(t => {
        const filteredClips = t.linkedClips ? t.linkedClips.filter(c => c.id !== clipId) : [];
        return { ...t, linkedClips: filteredClips };
      }));
      triggerToast(`Purged inspiration clip ${clipId} from gallery.`);
    };

    return (
      <div className="flex-1 p-6 flex flex-col lg:flex-row gap-6 overflow-hidden select-none" id="workspace-gallery-module">
        
        {/* Gallery Feed Container */}
        <div className="flex-1 flex flex-col overflow-hidden space-y-4">
          <div className="border-b border-white/5 pb-4 shrink-0">
            <h2 className="font-mono text-sm font-bold text-white uppercase tracking-wider flex items-center gap-1.5">
              <Eye className="w-4 h-4 text-emerald-400" />
              SOCIAL DESIGN GALLERY & MOOD BOARD
            </h2>
            <p className="text-[10px] text-neutral-500 font-mono mt-1">
              Social gallery: Curate tactical clothing inspiration feeds, link Pinterest/TikTok resources to specific spec ledger cards.
            </p>
          </div>

          {/* Grid list of design clips */}
          <div className="flex-1 overflow-y-auto pr-2 pb-6">
            {clips.length === 0 ? (
              <div className="py-24 text-center space-y-3">
                <Info className="w-8 h-8 text-neutral-600 mx-auto" />
                <p className="text-xs font-mono text-neutral-500">No active design reference clips. Use the panel to corporate new ones.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {clips.map(clip => {
                  // Find associated ledger task
                  const associatedTask = tasks.find(t => t.linkedClips?.some(c => c.id === clip.id));
                  
                  const platformColor = 
                    clip.platform === "pinterest" ? "border-rose-500/25 text-rose-400 bg-rose-950/20" :
                    clip.platform === "tiktok" ? "border-cyan-500/25 text-cyan-400 bg-cyan-950/20" :
                    clip.platform === "instagram" ? "border-amber-500/25 text-amber-400 bg-amber-950/20" :
                    "border-neutral-500/25 text-neutral-400 bg-neutral-950/20";

                  return (
                    <div 
                      key={clip.id}
                      className="p-4 border border-white/5 bg-[#0D0D11]/60 hover:bg-[#0F0F14] rounded-xl flex flex-col justify-between space-y-4 shadow-lg transition-all"
                    >
                      <div className="space-y-3">
                        <div className="flex items-center justify-between">
                          <span className={`font-mono text-[8px] font-bold px-2 py-0.5 rounded border uppercase ${platformColor}`}>
                            {clip.platform}
                          </span>
                          <span className="font-mono text-[9px] text-neutral-600">{clip.id}</span>
                        </div>

                        <div className="space-y-1">
                          <h4 className="text-xs font-bold text-neutral-200">{clip.title}</h4>
                          <a 
                            href={clip.url} 
                            target="_blank" 
                            rel="noreferrer noopener"
                            className="text-[9px] font-mono text-emerald-400 hover:underline flex items-center gap-1"
                          >
                            <ExternalLink className="w-2.5 h-2.5" />
                            {clip.url.replace(/^https?:\/\/(www\.)?/, '').slice(0, 30)}...
                          </a>
                        </div>

                        {/* Summary */}
                        <div className="p-3 bg-[#030304]/60 border border-white/5 rounded-lg font-mono text-[10px] text-neutral-400 leading-relaxed italic">
                          "{clip.notes}"
                        </div>

                        {/* Tags */}
                        <div className="flex flex-wrap gap-1">
                          {clip.tags?.map(t => (
                            <span key={t} className="text-[8px] font-mono font-bold px-1.5 py-0.5 bg-neutral-950 rounded text-neutral-500">
                              #{t}
                            </span>
                          ))}
                        </div>
                      </div>

                      {/* Interaction Linkage Selection */}
                      <div className="border-t border-white/5 pt-3 space-y-3">
                        <div className="space-y-1">
                          <label className="text-[8px] font-mono font-bold text-neutral-500 uppercase block">ALIGN TO SPECIFICATION CARD</label>
                          <select
                            value={associatedTask?.id || ""}
                            onChange={e => linkClipToTask(clip.id, e.target.value)}
                            className="w-full bg-[#050507] border border-white/5 rounded px-2 py-1 text-[10px] text-neutral-300 font-mono focus:outline-none focus:border-emerald-500/50"
                          >
                            <option value="">-- UNLINKED --</option>
                            {tasks.map(t => (
                              <option key={t.id} value={t.id}>{t.id}: {t.title}</option>
                            ))}
                          </select>
                        </div>

                        {associatedTask && (
                          <div className="p-2 rounded bg-emerald-950/20 border border-emerald-500/25 flex items-center justify-between text-[9px] font-mono text-emerald-400">
                            <span className="truncate font-bold">Linked: {associatedTask.id} ({associatedTask.title})</span>
                          </div>
                        )}

                        <div className="flex justify-end">
                          <button
                            onClick={() => deleteClip(clip.id)}
                            className="text-neutral-500 hover:text-rose-400 transition-colors p-1"
                            title="Delete reference clip"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Form panel to add new clips */}
        <div className="w-full lg:w-80 p-5 bg-[#030304]/60 border-t lg:border-t-0 lg:border-l border-white/5 space-y-5 overflow-y-auto shrink-0">
          <div className="flex items-center gap-2 border-b border-white/5 pb-3">
            <Plus className="w-4 h-4 text-emerald-400" />
            <h3 className="font-mono text-xs font-bold uppercase tracking-wider text-white">INCORPORATE INSPIRATION</h3>
          </div>

          <form onSubmit={handleAddClip} className="space-y-4 text-xs">
            <div className="space-y-1.5">
              <label className="text-[9px] font-mono text-neutral-500 uppercase font-bold block">Inspiration Title</label>
              <input
                type="text"
                value={newTitle}
                onChange={e => setNewTitle(e.target.value)}
                placeholder="e.g. Liquid-Shell Layer Study"
                className="w-full p-2.5 rounded-lg border border-white/5 bg-[#050507] text-white font-mono focus:outline-none focus:border-emerald-500/50 text-[11px]"
                required
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[9px] font-mono text-neutral-500 uppercase font-bold block">Source URL</label>
              <input
                type="url"
                value={newUrl}
                onChange={e => setNewUrl(e.target.value)}
                placeholder="e.g. https://pinterest.com/pin/..."
                className="w-full p-2.5 rounded-lg border border-white/5 bg-[#050507] text-white font-mono focus:outline-none focus:border-emerald-500/50 text-[11px]"
                required
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[9px] font-mono text-neutral-500 uppercase font-bold block">Platform Hub</label>
              <select
                value={newPlatform}
                onChange={e => setNewPlatform(e.target.value as any)}
                className="w-full p-2.5 rounded-lg border border-white/5 bg-[#050507] text-white font-mono focus:outline-none focus:border-emerald-500/50 text-[11px]"
              >
                <option value="pinterest">Pinterest</option>
                <option value="tiktok">TikTok</option>
                <option value="instagram">Instagram</option>
                <option value="other">Web Reference</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-[9px] font-mono text-neutral-500 uppercase font-bold block">Design Notes (30-word limit)</label>
              <textarea
                value={newNotes}
                onChange={e => setNewNotes(e.target.value)}
                placeholder="Describe key panels, hardware lock placement, seam lines or technical textile geometry..."
                className="w-full p-2.5 h-20 rounded-lg border border-white/5 bg-[#050507] text-white font-mono focus:outline-none focus:border-emerald-500/50 text-[11px] resize-none"
                maxLength={200}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[9px] font-mono text-neutral-500 uppercase font-bold block">Custom Tags (Comma separated)</label>
              <input
                type="text"
                value={newTags}
                onChange={e => setNewTags(e.target.value)}
                placeholder="e.g. SHELL, REFLECTIVE, GORETEX"
                className="w-full p-2.5 rounded-lg border border-white/5 bg-[#050507] text-white font-mono focus:outline-none focus:border-emerald-500/50 text-[11px]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[9px] font-mono text-neutral-500 uppercase font-bold block">Link to Active Spec Card</label>
              <select
                value={targetTaskLink}
                onChange={e => setTargetTaskLink(e.target.value)}
                className="w-full p-2.5 rounded-lg border border-white/5 bg-[#050507] text-white font-mono focus:outline-none focus:border-emerald-500/50 text-[11px]"
              >
                <option value="">-- No Association --</option>
                {tasks.map(t => (
                  <option key={t.id} value={t.id}>{t.id}: {t.title}</option>
                ))}
              </select>
            </div>

            <button
              type="submit"
              className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-mono font-bold rounded-lg text-xs tracking-wider uppercase transition-all cursor-pointer shadow-lg hover:scale-[1.02] active:scale-[0.98] flex items-center justify-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              INCORPORATE CLIP
            </button>
          </form>
        </div>

      </div>
    );
  };

  // --- RENDER 6: HELP VIEW ---
  const renderHelp = () => {
    return (
      <div className="flex-1 p-6 space-y-6 overflow-y-auto select-none max-w-4xl" id="workspace-help-module">
        <div className="border-b border-white/5 pb-4">
          <h2 className="font-mono text-sm font-bold text-white uppercase tracking-wider flex items-center gap-1.5">
            <HelpCircle className="w-4 h-4 text-emerald-400" />
            OPERATIONAL USER MANUAL & DIAGNOSTICS GUIDE
          </h2>
          <p className="text-[10px] text-neutral-500 font-mono mt-1">
            Documentation on equations, orbits, and command syntaxes.
          </p>
        </div>

        <div className="space-y-6 text-xs text-neutral-400 leading-relaxed">
          
          <section className="space-y-2">
            <h3 className="font-mono text-sm font-bold text-white uppercase tracking-wider">1. Dynamic Velocity Formulas</h3>
            <p>
              In traditional spreadsheets, deadlines are binary dates. In Slate Smart Sheets, tasks exist as probability-weighted nodes. Dynamic expected velocity is calculated as:
            </p>
            <div className="p-4 border border-white/5 rounded-xl bg-[#030304] text-center font-mono text-emerald-400 text-sm">
              VE = Effort * (Probability / 100)
            </div>
            <p>
              By updating individual coefficients (such as effort slider dials or adding risk entropy friction), planners can witness expected sprint outputs update organically.
            </p>
          </section>

          <section className="space-y-2">
            <h3 className="font-mono text-sm font-bold text-white uppercase tracking-wider">2. Celestial Orbiting Mechanics</h3>
            <p>
              The celestial orbit mapping groups nodes according to high-priority inner circles, mid-priority middle circles, and low-priority outer boundaries. 
              Trigonometric placements rotate nodes seamlessly. To shift priority orbits, select a node and alter its range transfer state inside the side inspector.
            </p>
          </section>

          <section className="space-y-2">
            <h3 className="font-mono text-sm font-bold text-white uppercase tracking-wider">3. Monospace Console Command Reference</h3>
            <div className="border border-white/5 rounded-xl overflow-hidden bg-[#030304] font-mono p-3 space-y-1.5">
              <div><span className="text-emerald-400">/help</span> - Prints detailed manual</div>
              <div><span className="text-emerald-400">/list</span> - Renders ASCII table of tasks and values</div>
              <div><span className="text-emerald-400">/add &lt;title&gt;</span> - Injects a node directly into state</div>
              <div><span className="text-emerald-400">/set &lt;node&gt; &lt;property&gt; &lt;value&gt;</span> - Modifies values dynamically</div>
              <div><span className="text-emerald-400">/critical</span> - Prints active critical path sequences</div>
              <div><span className="text-emerald-400">/simulate</span> - Runs 1000 trials of Monte Carlo math modeling with distribution bars</div>
            </div>
          </section>

        </div>
      </div>
    );
  };

  // --- RENDER 7: NOTION VAULT VIEW ---
  const renderNotionVault = () => {
    return (
      <div className="flex-1 p-6 space-y-6 overflow-y-auto select-none" id="workspace-notion-module">
        <div className="border-b border-white/5 pb-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="font-mono text-sm font-bold text-white uppercase tracking-wider flex items-center gap-1.5">
              <Cpu className="w-4 h-4 text-emerald-400" />
              NOTION MATRIX & DATA HARVESTER
            </h2>
            <p className="text-[10px] text-neutral-500 font-mono mt-1">
              Read and map Stylo-ingested Notion page specs directly into active Vault entries and syndicate factions.
            </p>
          </div>
          
          <button
            onClick={async () => {
              setIsLoadingDocs(true);
              try {
                const res = await fetch("/api/slate-notes/local/articles");
                if (res.ok) {
                  const data = await res.json();
                  if (data && Array.isArray(data.articles)) {
                    setSavedDocs(data.articles);
                    triggerToast("Notion repository refreshed.");
                  }
                }
              } catch (e) {
                console.error(e);
              } finally {
                setIsLoadingDocs(false);
              }
            }}
            className="px-3 py-1.5 border border-white/10 rounded-lg hover:bg-white/5 text-[10px] font-mono text-neutral-300 flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3 h-3 ${isLoadingDocs ? "animate-spin" : ""}`} />
            REFRESH REPOSITORY
          </button>
        </div>

        {/* Custom Quick-Add URL Panel */}
        <div className="p-5 border border-white/5 rounded-xl bg-[#0D0D11]/60 space-y-4">
          <h3 className="font-mono text-xs font-bold text-neutral-200 uppercase tracking-wide">
            Direct Page Ingest Pipeline
          </h3>
          <div className="flex gap-3">
            <input
              id="direct-notion-url-input"
              type="text"
              placeholder="Paste public Notion URL or 32-character Page ID..."
              className="flex-1 p-2.5 rounded-lg border border-white/5 bg-[#050507] text-white font-mono focus:outline-none focus:border-emerald-500/50 text-xs"
            />
            <button
              onClick={async () => {
                const input = document.getElementById("direct-notion-url-input") as HTMLInputElement;
                if (!input || !input.value) {
                  triggerToast("Please input a valid URL.");
                  return;
                }
                const url = input.value.trim();
                setIsSyncingDocId("direct-add");
                try {
                  const res = await fetch("/api/sync-notion-state", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ url })
                  });
                  const result = await res.json();
                  if (result.success && result.state) {
                    const state = result.state;
                    if (state.vault) setTasks(state.vault);
                    if (state.factions) setFactions(state.factions);
                    if (state.gallery) setClips(state.gallery);
                    triggerToast("Direct Notion import & mapping successful!");
                    input.value = "";
                  } else {
                    triggerToast(`Failed: ${result.error || "Unknown error"}`);
                  }
                } catch (err: any) {
                  triggerToast(`Network error: ${err.message}`);
                } finally {
                  setIsSyncingDocId(null);
                }
              }}
              disabled={isSyncingDocId !== null}
              className="px-4 bg-emerald-600 hover:bg-emerald-500 text-white font-mono text-xs rounded-lg flex items-center gap-1.5 font-bold cursor-pointer disabled:opacity-50 h-10"
            >
              {isSyncingDocId === "direct-add" ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <>
                  <Plus className="w-4 h-4" />
                  HARVEST NODE
                </>
              )}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="md:col-span-1 space-y-4">
            <h3 className="font-mono text-xs font-bold text-neutral-300 uppercase tracking-wide flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
              Saved Ingestion Repository ({savedDocs.length})
            </h3>

            {isLoadingDocs ? (
              <div className="p-8 text-center text-neutral-500 font-mono text-xs">
                Scanning local storage and SQLite layers...
              </div>
            ) : savedDocs.length === 0 ? (
              <div className="p-8 border border-dashed border-white/5 rounded-xl text-center text-neutral-500 font-mono text-xs space-y-3 bg-[#030304]/40">
                <p>No Notion pages ingested in Stylo yet.</p>
                <p className="text-[10px] text-neutral-600">
                  Go to the Stylo Dashboard Reader and use the Notion import to save pages, then they will appear here!
                </p>
              </div>
            ) : (
              <div className="space-y-3 max-h-[450px] overflow-y-auto pr-1">
                {savedDocs.map((doc: any) => {
                  const isSyncing = isSyncingDocId === doc.id;
                  return (
                    <div 
                      key={doc.id}
                      className="p-4 border border-white/5 rounded-xl bg-[#09090b]/80 hover:bg-[#0E121E]/60 transition-all flex flex-col justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <h4 className="font-bold text-white text-xs font-sans tracking-tight">
                            {doc.title || "Untitled Page"}
                          </h4>
                          <span className="text-[9px] font-mono text-neutral-500 bg-white/5 px-2 py-0.5 rounded-full">
                            SAVED
                          </span>
                        </div>
                        <p className="text-[9px] font-mono text-neutral-500 mt-1 truncate max-w-full">
                          {doc.url}
                        </p>
                        <p className="text-[9px] font-mono text-neutral-600 mt-0.5">
                          Detected: {new Date(doc.savedAt).toLocaleString()}
                        </p>
                      </div>

                      <div className="flex items-center justify-between gap-2 border-t border-white/5 pt-3">
                        <a 
                          href={doc.url} 
                          target="_blank" 
                          rel="noreferrer"
                          className="text-[9px] font-mono text-neutral-400 hover:text-emerald-400 flex items-center gap-1"
                        >
                          OPEN LINK <ExternalLink className="w-3 h-3" />
                        </a>

                        <button
                          onClick={async () => {
                            setIsSyncingDocId(doc.id);
                            try {
                              const res = await fetch("/api/sync-notion-state", {
                                method: "POST",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({ url: doc.url })
                              });
                              const result = await res.json();
                              if (result.success && result.state) {
                                const state = result.state;
                                if (state.vault) setTasks(state.vault);
                                if (state.factions) setFactions(state.factions);
                                if (state.gallery) setClips(state.gallery);
                                triggerToast(`Successfully parsed and mapped "${doc.title || 'document'}" into Slate OS!`);
                              } else {
                                triggerToast(`Failed: ${result.error || "Unknown error"}`);
                              }
                            } catch (err: any) {
                              triggerToast(`Sync failed: ${err.message}`);
                            } finally {
                              setIsSyncingDocId(null);
                            }
                          }}
                          disabled={isSyncingDocId !== null}
                          className="px-2.5 py-1.5 bg-emerald-600/10 hover:bg-emerald-600 border border-emerald-500/20 text-emerald-400 hover:text-white font-mono text-[9px] font-bold rounded transition-all cursor-pointer flex items-center gap-1 disabled:opacity-50"
                        >
                          {isSyncing ? (
                            <RefreshCw className="w-3 h-3 animate-spin" />
                          ) : (
                            <Cpu className="w-3 h-3" />
                          )}
                          MAP TO WORKSPACE
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="md:col-span-1 space-y-4">
            <h3 className="font-mono text-xs font-bold text-neutral-300 uppercase tracking-wide">
              How the Ingestion Protocol Works
            </h3>
            
            <div className="p-5 border border-white/5 rounded-xl bg-[#07070a] space-y-4 text-xs text-neutral-400 leading-relaxed">
              <p>
                The Slate OS workspace state files can be populated automatically using
                advanced cognitive LLM mapping models:
              </p>
              
              <ul className="space-y-2 font-mono text-[10px] text-neutral-500">
                <li className="flex items-start gap-2">
                  <span className="text-emerald-400">1.</span>
                  <span><strong>SCRAPE & EXTRACT:</strong> Cleans raw HTML/Notion blocks to maximize LLM context efficiency.</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-emerald-400">2.</span>
                  <span><strong>COGNITIVE MAPPING:</strong> Gemini organizes topics into planning nodes (VaultEntries) and syndicates (Factions).</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-emerald-400">3.</span>
                  <span><strong>COEFFICIENT TRANSLATION:</strong> Estimates startDate, durations, efforts, and probabilities from mentions.</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-emerald-400">4.</span>
                  <span><strong>PRESERVATION MERGING:</strong> Merges new structures on disk to guarantee zero data loss.</span>
                </li>
              </ul>

              <div className="p-3 border border-emerald-500/10 rounded-lg bg-emerald-500/5 font-mono text-[9px] text-emerald-400">
                🚀 TIP: Ingest new specification docs inside the main Stylo tab first, then return here to instantly map them as live system planning nodes!
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen flex bg-[#030304] text-neutral-100 font-sans relative overflow-hidden selection:bg-emerald-500/20" id="slate-terminal-root">
      
      {/* HUD Diagonal Backdrop Line */}
      <div className="absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.01)_1px,transparent_1px)] pointer-events-none z-0" />

      {/* Toast Alert pop-up overlay */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="fixed top-6 left-1/2 -translate-x-1/2 py-2 px-4 rounded-xl border border-emerald-500/30 bg-[#0E121E] text-emerald-400 font-mono text-[10px] font-bold shadow-2xl z-50 flex items-center gap-2"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            {toastMessage}
          </motion.div>
        )}
      </AnimatePresence>

      {/* LEFT COMPACT HUD NAVIGATION RAIL */}
      <aside className="w-64 border-r border-white/5 bg-[#030304] flex flex-col justify-between relative z-10 shrink-0 select-none">
        <div>
          {/* Logo Brand Frame */}
          <div className="p-6 border-b border-white/5 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-emerald-600/10 border border-emerald-500/30 flex items-center justify-center shadow-lg">
                <Cpu className="w-4 h-4 text-emerald-400 animate-pulse" />
              </div>
              <div>
                <h1 className="text-xs font-mono font-bold tracking-widest text-emerald-400 uppercase leading-none">
                  SLATE OS
                </h1>
                <span className="text-[8px] font-mono text-neutral-500 block leading-none mt-1">
                  CYBERNETIC v2.1.0
                </span>
              </div>
            </div>

            <button 
              onClick={onBackToStylo}
              className="p-1 rounded hover:bg-white/5 text-neutral-500 hover:text-neutral-300 transition-colors cursor-pointer"
              title="Return to Stylo document reader"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Navigation Links */}
          <nav className="p-4 space-y-1 text-xs">
            <span className="font-mono text-[8px] text-neutral-500 uppercase tracking-widest px-3 block mb-2 font-bold">
              Workspace Modes
            </span>

            {[
              { id: "vault", name: "OMINE ARCHIVE", icon: LayoutGrid, desc: "Interactive spreadsheet ledgers" },
              { id: "mesh", name: "02 SPATIAL MESH", icon: Network, desc: "Celestial priority models" },
              { id: "triage", name: "TRIAGE PLANS", icon: Calendar, desc: "Critical path Gantt charts" },
              { id: "factions", name: "04 WORLD FACTIONS", icon: ShieldCheck, desc: "Group alignment matrices" },
              { id: "gallery", name: "SOCIAL GALLERY", icon: Eye, desc: "Tactical clips & design feeds" },
              { id: "notion", name: "09 NOTION VAULT", icon: Cpu, desc: "Map Stylo pages to Slate OS" },
              { id: "command", name: "COMMAND CONSOLE", icon: Terminal, desc: "Monospace CLI prompt console" },
              { id: "upgrades", name: "UPGRADES", icon: Sparkles, desc: "AI recommenders & optimization" },
              { id: "help", name: "HELP MANUAL", icon: QuestionIcon, desc: "Formula guides & command manuals" }
            ].map(item => {
              const active = activeTab === item.id;
              const Icon = item.icon;

              return (
                <button
                  key={`tab-btn-${item.id}`}
                  onClick={() => {
                    setActiveTab(item.id as any);
                  }}
                  className={`w-full text-left p-3 rounded-lg flex items-start gap-3 transition-all relative cursor-pointer group ${
                    active 
                      ? "bg-[#0E121E] text-white border-l-2 border-emerald-500" 
                      : "text-neutral-400 hover:text-white hover:bg-[#09090b]"
                  }`}
                >
                  <Icon className={`w-4 h-4 shrink-0 mt-0.5 transition-colors ${active ? "text-emerald-400" : "text-neutral-500 group-hover:text-emerald-400"}`} />
                  <div>
                    <span className="font-mono text-xs font-bold leading-none block uppercase">
                      {item.name}
                    </span>
                    <span className="text-[9px] text-neutral-500 leading-snug mt-1 block truncate max-w-[150px]">
                      {item.desc}
                    </span>
                  </div>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Workspace Footer HUD Diagnostics */}
        <div className="p-4 border-t border-white/5 space-y-3 shrink-0">
          <div className="flex items-center justify-between text-[10px] font-mono text-neutral-500">
            <span>CORE COEF:</span>
            <span className="text-emerald-400 font-bold">STABLE</span>
          </div>

          <div className="flex items-center justify-between text-[10px] font-mono text-neutral-500">
            <span>ENTROPY:</span>
            <span className="text-amber-400 font-bold">{systemEntropy}%</span>
          </div>

          <div className="grid grid-cols-2 gap-1.5 pt-1">
            <button
              onClick={() => setActiveTab("upgrades")}
              className="py-1 px-2 border border-white/5 hover:border-white/10 rounded-lg bg-[#050507] hover:bg-neutral-950 font-mono text-[9px] font-bold text-neutral-400 hover:text-white transition-all flex items-center justify-center gap-1 cursor-pointer"
            >
              <Sliders className="w-3 h-3" />
              UPGRADE
            </button>
            <button
              onClick={onBackToStylo}
              className="py-1 px-2 border border-white/5 hover:border-white/10 rounded-lg bg-[#050507] hover:bg-neutral-950 font-mono text-[9px] font-bold text-neutral-400 hover:text-white transition-all flex items-center justify-center gap-1 cursor-pointer"
            >
              <X className="w-3 h-3 text-rose-400" />
              CLOSE OS
            </button>
          </div>
        </div>
      </aside>

      {/* CORE WORKSPACE MAIN WINDOW PANE */}
      <main className="flex-1 flex flex-col min-w-0 bg-[#09090b] relative z-10 overflow-hidden">
        
        {/* HUD OS Horizontal Top-bar */}
        <header className="h-14 border-b border-white/5 bg-[#030304] px-6 flex items-center justify-between select-none shrink-0 relative z-10">
          <div className="flex items-center gap-4">
            <span className="text-emerald-400 font-mono text-xs font-bold tracking-widest hidden md:inline animate-pulse">
              ● SLATE COGNITIVE WORKSPACE: SYNCHRONIZED
            </span>
            <span className="text-neutral-500 font-mono text-[10px] uppercase hidden lg:inline">
              GATEWAY PROTOCOL // TRG-3000
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button 
              onClick={() => {
                const refreshed = [...tasks];
                setTasks(refreshed);
                triggerToast("Decoded catalog planning schema refreshed.");
              }}
              className="p-1.5 rounded hover:bg-white/5 text-neutral-400 hover:text-white transition-colors cursor-pointer"
              title="Force database catalog synchronization check"
            >
              <RefreshCw className="w-4 h-4" />
            </button>

            <span className="h-4 w-[1px] bg-white/10 hidden sm:inline" />

            {/* Quick telemetry indicators */}
            <div className="hidden sm:flex items-center gap-3 font-mono text-[9px] text-neutral-400">
              <span className="flex items-center gap-1">
                <span className="w-1.5 h-1.5 bg-emerald-400 rounded-full" />
                ACTIVE LEDGERS: {tasks.length} NODES
              </span>
              <span className="flex items-center gap-1">
                <span className="w-1.5 h-1.5 bg-sky-400 rounded-full" />
                TOTAL EV: {getExpectedTotalVelocity()} pts
              </span>
            </div>
          </div>
        </header>

        {/* ACTIVE MODULE VIEW CONTAINER */}
        <div className="flex-1 flex flex-col overflow-hidden relative z-0">
          {activeTab === "vault" && renderGrid()}
          {activeTab === "mesh" && renderOrbit()}
          {activeTab === "triage" && renderTimeline()}
          {activeTab === "factions" && renderFactions()}
          {activeTab === "gallery" && renderSocialGallery()}
          {activeTab === "command" && renderCommandConsole()}
          {activeTab === "upgrades" && renderUpgrades()}
          {activeTab === "help" && renderHelp()}
          {activeTab === "notion" && renderNotionVault()}
        </div>
      </main>

    </div>
  );
}
