import React, { useEffect, useMemo, useState } from "react";
import {
  Bot,
  X,
  Plus,
  Play,
  Pause,
  Check,
  ShieldCheck,
  Sliders,
  Activity,
  GitBranch,
  AlertTriangle,
  Clock,
  Lock,
  Trash2,
  RotateCcw,
  ChevronRight,
  Eye,
} from "lucide-react";
import {
  botSystem,
  useBotSystem,
  BOT_CAPABILITY_LABELS,
  BOT_DATA_SCOPE_LABELS,
  BOT_WORKFLOW_PIPELINE_STAGES,
  BotApprovalRequest,
  BotCapabilityMode,
  BotDefinition,
  BotExecutionMode,
  BotExecutionRecord,
  BotPermissionPreset,
} from "../lib/botSystem";

export type BotCenterTab =
  | "overview"
  | "my-bots"
  | "approvals"
  | "workflows"
  | "activity"
  | "settings";

export interface BotActiveDocContext {
  id: string;
  title: string;
  source: string;
  content: string;
  selectedText?: string;
  workspace?: string;
  storyOrProject?: string;
}

interface BotCenterModalProps {
  isOpen: boolean;
  initialTab?: BotCenterTab;
  initialBotId?: string;
  onClose: () => void;
  activeDocument: BotActiveDocContext;
  onNotify?: (msg: string) => void;
}

const EXECUTION_MODE_OPTIONS: Array<{
  mode: BotExecutionMode;
  label: string;
  desc: string;
  locked?: boolean;
}> = [
  { mode: "manual", label: "Manual", desc: "Runs only after explicit user request (Default)." },
  { mode: "assisted", label: "Assisted", desc: "Proposes actions during an explicitly initiated workflow." },
  {
    mode: "scheduled",
    label: "Scheduled",
    desc: "Locked in Phase 1 until background scheduling verification completes.",
    locked: true,
  },
  {
    mode: "event_driven",
    label: "Event-driven",
    desc: "Locked in Phase 1 until background event verification completes.",
    locked: true,
  },
  { mode: "paused", label: "Paused", desc: "Prevents any new executions for this bot." },
  { mode: "disabled", label: "Disabled", desc: "Bot cannot execute." },
];

const STATUS_STYLE: Record<string, string> = {
  Idle: "bg-white/[0.06] text-[#A1A1A6] border-white/[0.08]",
  Queued: "bg-sky-500/15 text-sky-300 border-sky-500/30",
  "Awaiting approval": "bg-[#FF9038]/15 text-[#FF9038] border-[#FF9038]/35",
  Running: "bg-emerald-500/15 text-emerald-300 border-emerald-500/35",
  "Reviewing results": "bg-sky-500/15 text-sky-300 border-sky-500/30",
  "Awaiting modification approval": "bg-[#FF9038]/15 text-[#FF9038] border-[#FF9038]/35",
  Completed: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  Failed: "bg-red-500/15 text-red-300 border-red-500/30",
  Rejected: "bg-red-500/15 text-red-300 border-red-500/30",
  Cancelled: "bg-white/[0.06] text-[#8A8D94] border-white/[0.08]",
  Paused: "bg-amber-500/15 text-amber-300 border-amber-500/30",
};

export default function BotCenterModal({
  isOpen,
  initialTab = "overview",
  initialBotId,
  onClose,
  activeDocument,
  onNotify,
}: BotCenterModalProps) {
  const { bots, approvals, history, workflows, settings } = useBotSystem();
  const [activeTab, setActiveTab] = useState<BotCenterTab>(initialTab);
  const [selectedBotId, setSelectedBotId] = useState<string>(initialBotId || bots[0]?.id || "");
  const [configSection, setConfigSection] = useState<
    "general" | "model" | "mode" | "permissions" | "access" | "capabilities" | "prompt"
  >("general");
  const [botSearch, setBotSearch] = useState("");
  const [botFilter, setBotFilter] = useState<"all" | "enabled" | "inactive" | "read_only" | "suggest_only">("all");
  const [approvalStatusFilter, setApprovalStatusFilter] = useState<"all" | "pending" | "approved" | "rejected">("all");
  const [approvalBotFilter, setApprovalBotFilter] = useState<string>("all");
  const [expandedApprovalIds, setExpandedApprovalIds] = useState<Record<string, boolean>>({});
  const [selectedExecutionId, setSelectedExecutionId] = useState<string | null>(null);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newBotName, setNewBotName] = useState("");
  const [newBotDesc, setNewBotDesc] = useState("");
  const [newBotPreset, setNewBotPreset] = useState<BotPermissionPreset>("Suggest only");
  const [showNewWorkflow, setShowNewWorkflow] = useState(false);
  const [newWfName, setNewWfName] = useState("");
  const [newWfBotId, setNewWfBotId] = useState(bots[0]?.id || "bot-document-editor");
  const [newWfOp, setNewWfOp] = useState("");

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab || "overview");
      if (initialBotId) setSelectedBotId(initialBotId);
    }
  }, [isOpen, initialTab, initialBotId]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [isOpen, onClose]);

  const selectedBot: BotDefinition | undefined = useMemo(
    () => bots.find((b) => b.id === selectedBotId) || bots[0],
    [bots, selectedBotId]
  );

  const filteredBots = useMemo(() => {
    const q = botSearch.trim().toLowerCase();
    return bots.filter((b) => {
      if (botFilter === "enabled" && !b.enabled) return false;
      if (botFilter === "inactive" && b.enabled) return false;
      if (botFilter === "read_only" && b.defaultPermissionLabel !== "Read-only") return false;
      if (botFilter === "suggest_only" && b.defaultPermissionLabel !== "Suggest only") return false;
      if (!q) return true;
      return (
        b.name.toLowerCase().includes(q) ||
        b.responsibility.toLowerCase().includes(q) ||
        b.defaultPermissionLabel.toLowerCase().includes(q)
      );
    });
  }, [bots, botSearch, botFilter]);

  const filteredApprovals = useMemo(() => {
    return approvals.filter((req) => {
      if (approvalStatusFilter !== "all" && req.status !== approvalStatusFilter) return false;
      if (approvalBotFilter !== "all" && req.botId !== approvalBotFilter) return false;
      return true;
    });
  }, [approvals, approvalStatusFilter, approvalBotFilter]);

  const pendingApprovals = useMemo(
    () => approvals.filter((a) => a.status === "pending"),
    [approvals]
  );

  const selectedExecution: BotExecutionRecord | undefined = useMemo(
    () => history.find((h) => h.executionId === selectedExecutionId) || history[0],
    [history, selectedExecutionId]
  );

  if (!isOpen) return null;

  const notify = (msg: string) => {
    if (onNotify) onNotify(msg);
  };

  const handleRunBot = async (bot: BotDefinition) => {
    if (!bot.enabled) {
      botSystem.updateBot(bot.id, { enabled: true });
      notify(`Enabled ${bot.name} before manual run.`);
    }
    const rec = await botSystem.runBot({
      botId: bot.id,
      documentId: activeDocument.id,
      documentTitle: activeDocument.title,
      documentSource: activeDocument.source,
      documentContent: activeDocument.content,
      selectedText: activeDocument.selectedText,
      workspace: activeDocument.workspace || bot.workspace,
      storyOrProject: activeDocument.storyOrProject || bot.storyOrProject,
    });
    if (rec.status === "Failed") {
      notify(`${bot.name}: ${rec.errorMessage || "Execution failed"}`);
    } else if (rec.status === "Awaiting modification approval") {
      notify(`${bot.name} queued a Before/After diff for review in Approvals.`);
    } else if (rec.status === "Completed") {
      notify(`${bot.name} completed analysis.`);
    }
  };

  const handleCreateBot = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBotName.trim()) return;
    const created = botSystem.createBot({
      name: newBotName.trim(),
      description: newBotDesc.trim() || "Custom document workflow assistant",
      preset: newBotPreset,
      workspace: activeDocument.workspace || "Personal",
    });
    setSelectedBotId(created.id);
    setNewBotName("");
    setNewBotDesc("");
    setShowCreateForm(false);
    setActiveTab("my-bots");
    notify(`Created "${created.name}" (inactive until enabled).`);
  };

  const handleCreateWorkflow = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newWfName.trim()) return;
    botSystem.addWorkflow({
      name: newWfName.trim(),
      description: newWfOp.trim() || "Custom multi-step document workflow",
      botId: newWfBotId,
      trigger: "manual",
      scopeLabel: activeDocument.workspace || "Current Document",
      enabled: true,
      exampleOperation: newWfOp.trim() || "Analyze selected document and suggest improvements",
    });
    setNewWfName("");
    setNewWfOp("");
    setShowNewWorkflow(false);
    notify("Manual workflow added.");
  };

  const tabs: Array<{ id: BotCenterTab; label: string; count?: number }> = [
    { id: "overview", label: "Overview" },
    { id: "my-bots", label: "My Bots", count: bots.filter((b) => b.enabled).length },
    { id: "approvals", label: "Approvals", count: pendingApprovals.length },
    { id: "workflows", label: "Workflows", count: workflows.length },
    { id: "activity", label: "Activity", count: history.length },
    { id: "settings", label: "Settings" },
  ];

  const activeScopeSummary = (bot: BotDefinition) => {
    const active = BOT_DATA_SCOPE_LABELS.filter((s) => bot.dataAccess[s.key]).map((s) => s.label);
    return active.length > 0 ? active.slice(0, 3).join(", ") + (active.length > 3 ? ` +${active.length - 3}` : "") : "None";
  };

  return (
    <div
      id="bot-center-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bot-center-title"
      className="fixed inset-0 z-[180] flex items-center justify-center p-4 sm:p-6"
    >
      <div
        className="absolute inset-0 bg-black/75 backdrop-blur-md"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-6xl h-[86vh] max-h-[820px] flex flex-col rounded-xl bg-[#18181A]/95 backdrop-blur-2xl border border-white/[0.1] shadow-[0_28px_70px_rgba(0,0,0,0.65)] text-[#F2F2F3] overflow-hidden">
        {/* Top Modal Bar */}
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-white/[0.08] bg-[#141416]/90 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-[#FF9038]/15 border border-[#FF9038]/35 flex items-center justify-center text-[#FF9038] shrink-0">
              <Bot className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 id="bot-center-title" className="text-sm font-semibold text-[#F2F2F3] truncate">
                Slate Notes — Bot Center
              </h2>
              <p className="text-[11px] text-[#8A8D94] truncate">
                Active target: {activeDocument.title || "Workspace"} · Mode: Manual &amp; Approval-Gated
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              id="btn-bot-global-pause"
              type="button"
              onClick={() => botSystem.pauseAllBots(!settings.globalPaused)}
              className={`h-8 px-3 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer ${
                settings.globalPaused
                  ? "bg-amber-500/15 border-amber-500/40 text-amber-300"
                  : "bg-[#262628] border-white/[0.08] text-[#A1A1A6] hover:text-[#F2F2F3]"
              }`}
              title="Global Pause All Bots safety switch"
            >
              {settings.globalPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
              <span>{settings.globalPaused ? "Resume All Bots" : "Pause All Bots"}</span>
            </button>

            <button
              id="btn-bot-create-new"
              type="button"
              onClick={() => {
                setActiveTab("my-bots");
                setShowCreateForm(true);
              }}
              className="h-8 px-3 rounded-lg bg-[#FF9038] hover:bg-[#ff9f52] text-[#101012] text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create Bot</span>
            </button>

            <button
              id="btn-bot-center-close"
              type="button"
              onClick={onClose}
              aria-label="Close Bot Center"
              className="w-8 h-8 rounded-lg border border-white/[0.08] bg-white/[0.03] hover:bg-white/[0.08] text-[#A1A1A6] hover:text-[#F2F2F3] flex items-center justify-center transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Six Navigation Tabs */}
        <div
          role="tablist"
          aria-label="Bot Center sections"
          className="flex items-center gap-1 px-4 py-2 border-b border-white/[0.07] bg-[#161618] overflow-x-auto shrink-0"
        >
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={active}
                data-bot-tab={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`h-8 px-3 rounded-md text-xs font-medium flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? "bg-[#FF9038]/15 text-[#FF9038] border border-[#FF9038]/35"
                    : "text-[#A1A1A6] hover:text-[#F2F2F3] hover:bg-white/[0.04] border border-transparent"
                }`}
              >
                <span>{tab.label}</span>
                {typeof tab.count === "number" && (
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-mono tabular-nums ${
                      tab.id === "approvals" && tab.count > 0
                        ? "bg-[#FF9038] text-[#101012] font-bold"
                        : "bg-white/[0.07] text-[#A1A1A6]"
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Global Paused Banner */}
        {settings.globalPaused && (
          <div className="px-4 py-2 bg-amber-500/10 border-b border-amber-500/25 text-amber-200 text-xs flex items-center justify-between shrink-0">
            <span className="flex items-center gap-2">
              <Pause className="w-3.5 h-3.5 text-amber-300" />
              Global Pause All Bots is enabled. No bot inference or workflow executions can start.
            </span>
            <button
              type="button"
              onClick={() => botSystem.pauseAllBots(false)}
              className="text-amber-300 underline hover:text-amber-200 cursor-pointer"
            >
              Resume
            </button>
          </div>
        )}

        {/* Tab Bodies */}
        <div className="flex-1 min-h-0 overflow-hidden flex flex-col">
          {/* 1. OVERVIEW TAB */}
          {activeTab === "overview" && (
            <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-white/[0.07] overflow-y-auto lg:overflow-hidden">
              {/* Left: Available Bots */}
              <div className="lg:col-span-4 flex flex-col min-h-0 bg-[#151517]">
                <div className="px-4 py-2.5 border-b border-white/[0.06] flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[#8A8D94]">
                    Available Bots ({bots.length})
                  </span>
                  <span className="text-[10px] font-mono text-[#8A8D94]">
                    {bots.filter((b) => b.enabled).length} enabled
                  </span>
                </div>
                <div className="flex-1 overflow-y-auto p-2 space-y-1">
                  {bots.map((bot) => {
                    const isSel = selectedBot?.id === bot.id;
                    return (
                      <button
                        key={bot.id}
                        type="button"
                        data-bot-select={bot.id}
                        onClick={() => setSelectedBotId(bot.id)}
                        className={`w-full text-left px-3 py-2 rounded-lg border flex items-center gap-2.5 transition-colors cursor-pointer ${
                          isSel
                            ? "bg-[#262628] border-[#FF9038]/40 text-[#F2F2F3]"
                            : "bg-transparent border-transparent hover:bg-white/[0.04] text-[#A1A1A6]"
                        }`}
                      >
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${
                            bot.status === "Running"
                              ? "bg-emerald-400"
                              : bot.status === "Awaiting modification approval" || bot.status === "Awaiting approval"
                              ? "bg-[#FF9038]"
                              : bot.enabled
                              ? "bg-emerald-400/80"
                              : "border border-[#8A8D94]/60 bg-transparent"
                          }`}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-medium text-[#F2F2F3] truncate">{bot.name}</div>
                          <div className="text-[10px] text-[#8A8D94] truncate">
                            {bot.enabled ? bot.status : "Inactive"} · {bot.defaultPermissionLabel}
                          </div>
                        </div>
                        <ChevronRight className="w-3.5 h-3.5 text-[#8A8D94] shrink-0" />
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Center: Bot Details */}
              <div className="lg:col-span-4 flex flex-col min-h-0 p-4 overflow-y-auto">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#8A8D94] mb-3">
                  Bot Details
                </div>
                {selectedBot ? (
                  <div className="space-y-4">
                    <div className="p-4 rounded-xl bg-[#202124] border border-white/[0.07] space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="text-base font-semibold text-[#F2F2F3]">{selectedBot.name}</h3>
                          <p className="text-xs text-[#A1A1A6] mt-0.5">{selectedBot.responsibility}</p>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-medium border ${
                            selectedBot.enabled
                              ? STATUS_STYLE[selectedBot.status] || STATUS_STYLE.Idle
                              : "bg-white/[0.04] text-[#8A8D94] border-white/[0.08]"
                          }`}
                        >
                          {selectedBot.enabled ? selectedBot.status : "Inactive"}
                        </span>
                      </div>

                      <dl className="grid grid-cols-2 gap-y-2 gap-x-3 pt-2 border-t border-white/[0.06] text-xs">
                        <dt className="text-[#8A8D94]">Provider</dt>
                        <dd className="text-[#F2F2F3] text-right truncate">{selectedBot.provider}</dd>
                        <dt className="text-[#8A8D94]">Model</dt>
                        <dd className="text-[#F2F2F3] text-right truncate">{selectedBot.model}</dd>
                        <dt className="text-[#8A8D94]">Scope</dt>
                        <dd className="text-[#F2F2F3] text-right truncate">{selectedBot.workspace}</dd>
                        <dt className="text-[#8A8D94]">Permissions</dt>
                        <dd className="text-[#F2F2F3] text-right">{selectedBot.defaultPermissionLabel}</dd>
                        <dt className="text-[#8A8D94]">Trigger</dt>
                        <dd className="text-[#F2F2F3] text-right capitalize">{selectedBot.executionMode.replace("_", " ")}</dd>
                        <dt className="text-[#8A8D94]">Data Access</dt>
                        <dd className="text-[#A1A1A6] text-right truncate">{activeScopeSummary(selectedBot)}</dd>
                      </dl>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveTab("my-bots")}
                        className="flex-1 min-w-[90px] h-8 px-3 rounded-lg bg-[#262628] hover:bg-[#303033] border border-white/[0.08] text-xs font-medium text-[#F2F2F3] flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Sliders className="w-3.5 h-3.5" />
                        <span>Configure</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          botSystem.updateBot(selectedBot.id, { enabled: !selectedBot.enabled })
                        }
                        className={`h-8 px-3 rounded-lg border text-xs font-medium cursor-pointer ${
                          selectedBot.enabled
                            ? "bg-emerald-500/15 border-emerald-500/35 text-emerald-300"
                            : "bg-[#262628] border-white/[0.08] text-[#A1A1A6] hover:text-[#F2F2F3]"
                        }`}
                      >
                        {selectedBot.enabled ? "Enabled" : "Enable"}
                      </button>

                      <button
                        type="button"
                        data-bot-run={selectedBot.id}
                        disabled={settings.globalPaused}
                        onClick={() => void handleRunBot(selectedBot)}
                        className="flex-1 min-w-[90px] h-8 px-3 rounded-lg bg-[#FF9038] hover:bg-[#ff9f52] disabled:opacity-40 text-[#101012] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5" />
                        <span>Run</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          botSystem.updateBot(selectedBot.id, {
                            executionMode: selectedBot.executionMode === "paused" ? "manual" : "paused",
                            status: selectedBot.executionMode === "paused" ? "Idle" : "Paused",
                          })
                        }
                        className="h-8 px-3 rounded-lg bg-[#262628] hover:bg-[#303033] border border-white/[0.08] text-xs font-medium text-[#A1A1A6] hover:text-[#F2F2F3] flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Pause className="w-3.5 h-3.5" />
                        <span>{selectedBot.executionMode === "paused" ? "Resume" : "Pause"}</span>
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>

              {/* Right: Activity & Pending Approvals */}
              <div className="lg:col-span-4 flex flex-col min-h-0 p-4 overflow-y-auto space-y-4">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#8A8D94]">
                  Activity &amp; Approvals
                </div>

                <div className="p-3.5 rounded-xl bg-[#202124] border border-white/[0.07] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-[#F2F2F3]">Pending approvals</span>
                    <span className="text-xs font-mono font-semibold text-[#FF9038]">
                      {pendingApprovals.length} request{pendingApprovals.length === 1 ? "" : "s"}
                    </span>
                  </div>
                  {pendingApprovals.length === 0 ? (
                    <p className="text-[11px] text-[#8A8D94]">No pending modification approvals.</p>
                  ) : (
                    <div className="space-y-1.5">
                      {pendingApprovals.slice(0, 3).map((req) => (
                        <div
                          key={req.requestId}
                          className="p-2 rounded-lg bg-[#18181A] border border-white/[0.06] text-[11px]"
                        >
                          <div className="font-medium text-[#F2F2F3] truncate">{req.botName}</div>
                          <div className="text-[#8A8D94] truncate">{req.operation}</div>
                        </div>
                      ))}
                      <button
                        type="button"
                        onClick={() => setActiveTab("approvals")}
                        className="w-full h-7 rounded-md bg-[#FF9038]/15 border border-[#FF9038]/35 text-[#FF9038] text-[11px] font-medium cursor-pointer"
                      >
                        Review Queue
                      </button>
                    </div>
                  )}
                </div>

                <div className="p-3.5 rounded-xl bg-[#202124] border border-white/[0.07] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-[#F2F2F3]">Recent executions</span>
                    <button
                      type="button"
                      onClick={() => setActiveTab("activity")}
                      className="text-[11px] text-[#FF9038] hover:underline cursor-pointer"
                    >
                      History
                    </button>
                  </div>
                  {history.length === 0 ? (
                    <p className="text-[11px] text-[#8A8D94]">
                      No bot runs recorded yet. All bots stay idle until manually triggered.
                    </p>
                  ) : (
                    <div className="space-y-1.5">
                      {history.slice(0, 5).map((item) => (
                        <div
                          key={item.executionId}
                          className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#18181A] border border-white/[0.05] text-[11px]"
                        >
                          <div className="min-w-0">
                            <div className="text-[#F2F2F3] truncate">{item.botName}</div>
                            <div className="text-[#8A8D94] truncate">{item.documents.join(", ")}</div>
                          </div>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] border shrink-0 ${
                              STATUS_STYLE[item.status] || STATUS_STYLE.Idle
                            }`}
                          >
                            {item.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* 2. MY BOTS TAB */}
          {activeTab === "my-bots" && (
            <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-white/[0.07] overflow-hidden">
              <div className="lg:col-span-4 flex flex-col min-h-0 bg-[#151517] overflow-y-auto p-3 space-y-2">
                {showCreateForm && (
                  <form
                    onSubmit={handleCreateBot}
                    className="p-3 rounded-xl bg-[#202124] border border-[#FF9038]/35 space-y-2.5 mb-2"
                  >
                    <div className="text-xs font-semibold text-[#F2F2F3]">New Custom Bot</div>
                    <input
                      type="text"
                      value={newBotName}
                      onChange={(e) => setNewBotName(e.target.value)}
                      placeholder="Bot name…"
                      className="w-full h-8 px-2.5 rounded-md bg-[#141416] border border-white/[0.1] text-xs text-[#F2F2F3] focus:outline-none focus:border-[#FF9038]"
                    />
                    <input
                      type="text"
                      value={newBotDesc}
                      onChange={(e) => setNewBotDesc(e.target.value)}
                      placeholder="Responsibility description…"
                      className="w-full h-8 px-2.5 rounded-md bg-[#141416] border border-white/[0.1] text-xs text-[#F2F2F3] focus:outline-none focus:border-[#FF9038]"
                    />
                    <select
                      value={newBotPreset}
                      onChange={(e) => setNewBotPreset(e.target.value as BotPermissionPreset)}
                      className="w-full h-8 px-2 rounded-md bg-[#141416] border border-white/[0.1] text-xs text-[#F2F2F3]"
                    >
                      <option value="Read-only">Read-only</option>
                      <option value="Suggest only">Suggest only</option>
                      <option value="Approved sources">Approved sources</option>
                      <option value="Restricted">Restricted</option>
                    </select>
                    <div className="flex gap-2">
                      <button
                        type="submit"
                        className="flex-1 h-7 rounded-md bg-[#FF9038] text-[#101012] text-xs font-semibold cursor-pointer"
                      >
                        Save Bot
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowCreateForm(false)}
                        className="px-2.5 h-7 rounded-md bg-[#262628] text-xs text-[#A1A1A6] cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                )}

                <div className="space-y-1.5 pb-1.5 border-b border-white/[0.07]">
                  <input
                    type="search"
                    value={botSearch}
                    onChange={(e) => setBotSearch(e.target.value)}
                    placeholder="Filter bots by name or role…"
                    aria-label="Filter bots"
                    className="w-full h-8 px-2.5 rounded-md bg-[#121214] border border-white/[0.08] text-xs text-[#F2F2F3] placeholder-[#8A8D94] focus:outline-none focus:border-[#FF9038]"
                  />
                  <div className="flex flex-wrap gap-1">
                    {(
                      [
                        ["all", "All"],
                        ["enabled", "On"],
                        ["inactive", "Off"],
                        ["read_only", "Read-only"],
                        ["suggest_only", "Suggest"],
                      ] as const
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setBotFilter(id)}
                        className={`px-2 py-0.5 rounded text-[10px] font-medium cursor-pointer border ${
                          botFilter === id
                            ? "bg-[#FF9038]/15 border-[#FF9038]/40 text-[#FF9038]"
                            : "bg-[#19191B] border-white/[0.07] text-[#A1A1A6] hover:text-[#F2F2F3]"
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {filteredBots.length === 0 ? (
                  <div className="p-4 text-center text-xs text-[#8A8D94]">No bots match the current filter.</div>
                ) : filteredBots.map((bot) => (
                  <div
                    key={bot.id}
                    onClick={() => setSelectedBotId(bot.id)}
                    className={`p-2.5 rounded-lg border flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                      selectedBot?.id === bot.id
                        ? "bg-[#262628] border-[#FF9038]/40"
                        : "bg-[#19191B] border-white/[0.06] hover:bg-white/[0.04]"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-[#F2F2F3] truncate">{bot.name}</div>
                      <div className="text-[10px] text-[#8A8D94] truncate">{bot.defaultPermissionLabel}</div>
                    </div>
                    <label
                      className="flex items-center gap-1.5 shrink-0 cursor-pointer"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <input
                        type="checkbox"
                        checked={bot.enabled}
                        onChange={(e) => botSystem.updateBot(bot.id, { enabled: e.target.checked })}
                        aria-label={`Enable ${bot.name}`}
                        className="accent-[#FF9038]"
                      />
                      <span className="text-[10px] text-[#A1A1A6]">
                        {bot.enabled ? "On" : "Off"}
                      </span>
                    </label>
                  </div>
                ))}
              </div>

              {/* Right Configuration Detail */}
              <div className="lg:col-span-8 flex flex-col min-h-0 overflow-hidden">
                {selectedBot && (
                  <>
                    <div className="px-4 py-2.5 border-b border-white/[0.07] bg-[#18181A] flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1">
                        {(
                          [
                            ["general", "Identity"],
                            ["model", "Provider & Model"],
                            ["mode", "Execution"],
                            ["permissions", "Permissions"],
                            ["access", "Data Scope"],
                            ["capabilities", "Capabilities"],
                            ["prompt", "Instructions"],
                          ] as const
                        ).map(([id, label]) => (
                          <button
                            key={id}
                            type="button"
                            onClick={() => setConfigSection(id)}
                            className={`h-7 px-2 rounded text-[11px] font-medium cursor-pointer ${
                              configSection === id
                                ? "bg-[#FF9038]/15 text-[#FF9038] border border-[#FF9038]/35"
                                : "text-[#A1A1A6] hover:text-[#F2F2F3]"
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                      <div className="flex items-center gap-2">
                        {!selectedBot.isBuiltIn && (
                          <button
                            type="button"
                            onClick={() => botSystem.deleteCustomBot(selectedBot.id)}
                            className="h-7 px-2.5 rounded bg-red-500/15 text-red-300 border border-red-500/30 text-xs flex items-center gap-1 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" /> Delete
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleRunBot(selectedBot)}
                          className="h-7 px-3 rounded bg-[#FF9038] text-[#101012] text-xs font-semibold flex items-center gap-1 cursor-pointer"
                        >
                          <Play className="w-3 h-3" /> Run Bot
                        </button>
                      </div>
                    </div>

                    <div className="flex-1 overflow-y-auto p-4 space-y-4">
                      {configSection === "general" && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <label className="space-y-1 block">
                            <span className="text-xs text-[#A1A1A6]">Bot Name</span>
                            <input
                              type="text"
                              value={selectedBot.name}
                              onChange={(e) =>
                                botSystem.updateBot(selectedBot.id, { name: e.target.value })
                              }
                              className="w-full h-8 px-2.5 rounded-md bg-[#141416] border border-white/[0.1] text-xs text-[#F2F2F3]"
                            />
                          </label>
                          <label className="space-y-1 block">
                            <span className="text-xs text-[#A1A1A6]">Bot Type</span>
                            <input
                              type="text"
                              readOnly
                              value={selectedBot.templateId}
                              className="w-full h-8 px-2.5 rounded-md bg-[#141416]/60 border border-white/[0.06] text-xs text-[#8A8D94]"
                            />
                          </label>
                          <label className="space-y-1 block sm:col-span-2">
                            <span className="text-xs text-[#A1A1A6]">Description</span>
                            <textarea
                              rows={2}
                              value={selectedBot.description}
                              onChange={(e) =>
                                botSystem.updateBot(selectedBot.id, { description: e.target.value })
                              }
                              className="w-full p-2.5 rounded-md bg-[#141416] border border-white/[0.1] text-xs text-[#F2F2F3]"
                            />
                          </label>
                          <label className="space-y-1 block">
                            <span className="text-xs text-[#A1A1A6]">Assigned Workspace</span>
                            <select
                              value={selectedBot.workspace}
                              onChange={(e) =>
                                botSystem.updateBot(selectedBot.id, { workspace: e.target.value })
                              }
                              className="w-full h-8 px-2 rounded-md bg-[#141416] border border-white/[0.1] text-xs text-[#F2F2F3]"
                            >
                              <option value="Personal">Personal</option>
                              <option value="Osiris Story Vault">Osiris Story Vault</option>
                              <option value="Aurora Story Vault">Aurora Story Vault</option>
                              <option value="Notion Workspace">Notion Workspace</option>
                            </select>
                          </label>
                          <label className="space-y-1 block">
                            <span className="text-xs text-[#A1A1A6]">Assigned Story or Project</span>
                            <input
                              type="text"
                              value={selectedBot.storyOrProject}
                              onChange={(e) =>
                                botSystem.updateBot(selectedBot.id, { storyOrProject: e.target.value })
                              }
                              className="w-full h-8 px-2.5 rounded-md bg-[#141416] border border-white/[0.1] text-xs text-[#F2F2F3]"
                            />
                          </label>
                        </div>
                      )}

                      {configSection === "model" && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <label className="space-y-1 block">
                            <span className="text-xs text-[#A1A1A6]">Slate AI Provider</span>
                            <select
                              value={selectedBot.provider}
                              onChange={(e) =>
                                botSystem.updateBot(selectedBot.id, { provider: e.target.value })
                              }
                              className="w-full h-8 px-2 rounded-md bg-[#141416] border border-white/[0.1] text-xs text-[#F2F2F3]"
                            >
                              <option value="Local AI (Ollama)">Local AI (Ollama)</option>
                              <option value="Slate Server AI Route">Slate Server AI Route</option>
                            </select>
                          </label>
                          <label className="space-y-1 block">
                            <span className="text-xs text-[#A1A1A6]">Model</span>
                            <input
                              type="text"
                              value={selectedBot.model}
                              onChange={(e) =>
                                botSystem.updateBot(selectedBot.id, { model: e.target.value })
                              }
                              className="w-full h-8 px-2.5 rounded-md bg-[#141416] border border-white/[0.1] text-xs text-[#F2F2F3]"
                            />
                          </label>
                          <label className="space-y-1 block">
                            <span className="text-xs text-[#A1A1A6]">Execution Location</span>
                            <select
                              value={selectedBot.executionLocation}
                              onChange={(e) =>
                                botSystem.updateBot(selectedBot.id, {
                                  executionLocation: e.target.value as "local" | "remote",
                                })
                              }
                              className="w-full h-8 px-2 rounded-md bg-[#141416] border border-white/[0.1] text-xs text-[#F2F2F3]"
                            >
                              <option value="local">Local execution</option>
                              <option value="remote">Remote provider</option>
                            </select>
                          </label>
                          <label className="space-y-1 block">
                            <span className="text-xs text-[#A1A1A6]">Context Token Limit</span>
                            <input
                              type="number"
                              min={512}
                              max={32768}
                              value={selectedBot.contextLimitTokens}
                              onChange={(e) =>
                                botSystem.updateBot(selectedBot.id, {
                                  contextLimitTokens: Number(e.target.value) || 4096,
                                })
                              }
                              className="w-full h-8 px-2.5 rounded-md bg-[#141416] border border-white/[0.1] text-xs text-[#F2F2F3]"
                            />
                          </label>
                          <label className="space-y-1 block">
                            <span className="text-xs text-[#A1A1A6]">Max Response Length (tokens)</span>
                            <input
                              type="number"
                              min={128}
                              max={8192}
                              value={selectedBot.maxResponseLength}
                              onChange={(e) =>
                                botSystem.updateBot(selectedBot.id, {
                                  maxResponseLength: Number(e.target.value) || 1200,
                                })
                              }
                              className="w-full h-8 px-2.5 rounded-md bg-[#141416] border border-white/[0.1] text-xs text-[#F2F2F3]"
                            />
                          </label>
                          <label className="space-y-1 block">
                            <span className="text-xs text-[#A1A1A6]">Execution Timeout (sec)</span>
                            <input
                              type="number"
                              min={5}
                              max={180}
                              value={selectedBot.executionTimeoutSec}
                              onChange={(e) =>
                                botSystem.updateBot(selectedBot.id, {
                                  executionTimeoutSec: Number(e.target.value) || 30,
                                })
                              }
                              className="w-full h-8 px-2.5 rounded-md bg-[#141416] border border-white/[0.1] text-xs text-[#F2F2F3]"
                            />
                          </label>
                        </div>
                      )}

                      {configSection === "access" && (
                        <div className="space-y-2">
                          <p className="text-xs text-[#A1A1A6]">
                            Restrict what content sources this bot is allowed to read when invoked:
                          </p>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {BOT_DATA_SCOPE_LABELS.map((item) => (
                              <label
                                key={item.key}
                                className="flex items-center justify-between px-3 py-2 rounded-lg bg-[#202124] border border-white/[0.07] text-xs cursor-pointer"
                              >
                                <span className="text-[#F2F2F3]">{item.label}</span>
                                <input
                                  type="checkbox"
                                  checked={!!selectedBot.dataAccess[item.key]}
                                  onChange={(e) =>
                                    botSystem.updateBot(selectedBot.id, {
                                      dataAccess: {
                                        ...selectedBot.dataAccess,
                                        [item.key]: e.target.checked,
                                      },
                                    })
                                  }
                                  className="accent-[#FF9038]"
                                />
                              </label>
                            ))}
                          </div>
                        </div>
                      )}

                      {configSection === "capabilities" && (
                        <div className="space-y-2">
                          <p className="text-xs text-[#A1A1A6]">
                            Granular permissions enforced before execution and modification queues:
                          </p>
                          <div className="space-y-1.5">
                            {BOT_CAPABILITY_LABELS.map((cap) => (
                              <div
                                key={cap.key}
                                className="flex items-center justify-between px-3 py-2 rounded-lg bg-[#202124] border border-white/[0.07] text-xs"
                              >
                                <span className="text-[#F2F2F3]">{cap.label}</span>
                                <select
                                  value={selectedBot.capabilities[cap.key] || cap.defaultMode}
                                  onChange={(e) =>
                                    botSystem.updateBot(selectedBot.id, {
                                      capabilities: {
                                        ...selectedBot.capabilities,
                                        [cap.key]: e.target.value as BotCapabilityMode,
                                      },
                                    })
                                  }
                                  className="h-7 px-2 rounded bg-[#141416] border border-white/[0.1] text-xs text-[#F2F2F3]"
                                >
                                  <option value="allowed">Allowed within scope</option>
                                  <option value="approval_required">Approval required</option>
                                  <option value="disabled">Disabled</option>
                                </select>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {configSection === "mode" && (
                        <div className="space-y-2">
                          {EXECUTION_MODE_OPTIONS.map((opt) => {
                            const disabledOpt = opt.locked && !settings.allowScheduledExecution;
                            return (
                              <label
                                key={opt.mode}
                                className={`flex items-start gap-3 p-3 rounded-lg border text-xs ${
                                  selectedBot.executionMode === opt.mode
                                    ? "bg-[#FF9038]/10 border-[#FF9038]/40"
                                    : "bg-[#202124] border-white/[0.07]"
                                } ${disabledOpt ? "opacity-60 cursor-not-allowed" : "cursor-pointer"}`}
                              >
                                <input
                                  type="radio"
                                  name={`exec-mode-${selectedBot.id}`}
                                  disabled={disabledOpt}
                                  checked={selectedBot.executionMode === opt.mode}
                                  onChange={() =>
                                    botSystem.updateBot(selectedBot.id, {
                                      executionMode: opt.mode,
                                    })
                                  }
                                  className="mt-0.5 accent-[#FF9038]"
                                />
                                <div className="flex-1">
                                  <div className="font-medium text-[#F2F2F3] flex items-center gap-1.5">
                                    <span>{opt.label}</span>
                                    {opt.locked && <Lock className="w-3 h-3 text-[#8A8D94]" />}
                                  </div>
                                  <p className="text-[#8A8D94] mt-0.5">{opt.desc}</p>
                                </div>
                              </label>
                            );
                          })}
                        </div>
                      )}
                      {configSection === "permissions" && (
                        <div className="space-y-3 text-xs">
                          <div className="p-3.5 rounded-lg bg-[#202124] border border-white/[0.07] space-y-2.5">
                            <div className="font-semibold text-[#F2F2F3]">Permission Preset</div>
                            <p className="text-[#8A8D94]">
                              Controls the safety posture enforced before this bot analyzes or proposes edits. Remote Notion writes remain locked read-only.
                            </p>
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                              {(["Read-only", "Suggest only", "Approved sources", "Restricted"] as BotPermissionPreset[]).map((preset) => (
                                <button
                                  key={preset}
                                  type="button"
                                  onClick={() => botSystem.updateBot(selectedBot.id, { defaultPermissionLabel: preset })}
                                  className={`h-8 px-2.5 rounded-md border text-xs font-medium cursor-pointer ${
                                    selectedBot.defaultPermissionLabel === preset
                                      ? "bg-[#FF9038]/15 border-[#FF9038]/40 text-[#FF9038]"
                                      : "bg-[#141416] border-white/[0.08] text-[#A1A1A6] hover:text-[#F2F2F3]"
                                  }`}
                                >
                                  {preset}
                                </button>
                              ))}
                            </div>
                          </div>
                          <div className="p-3.5 rounded-lg bg-[#161618] border border-white/[0.06] space-y-1 text-[#A1A1A6]">
                            <div className="font-medium text-[#F2F2F3]">Active Guardrails</div>
                            <div>• Document modifications queue Before/After diffs in Approvals before changing local files.</div>
                            <div>• Direct autonomous writes to Notion pages remain disabled.</div>
                          </div>
                        </div>
                      )}

                      {configSection === "prompt" && (
                        <div className="space-y-3 text-xs">
                          <label className="space-y-1.5 block">
                            <span className="text-xs font-medium text-[#F2F2F3]">Custom System Instructions</span>
                            <p className="text-[11px] text-[#8A8D94]">
                              Appended to this bot&apos;s prompt alongside its responsibility ({selectedBot.responsibility}).
                            </p>
                            <textarea
                              rows={5}
                              value={selectedBot.customInstructions || ""}
                              onChange={(e) =>
                                botSystem.updateBot(selectedBot.id, { customInstructions: e.target.value })
                              }
                              placeholder="Optional style, tone, formatting, or review checklist instructions…"
                              className="w-full p-2.5 rounded-md bg-[#141416] border border-white/[0.1] text-xs text-[#F2F2F3] placeholder-[#8A8D94] focus:outline-none focus:border-[#FF9038]"
                            />
                          </label>
                          <div className="p-3 rounded-lg bg-[#161618] border border-white/[0.06] space-y-1">
                            <div className="text-[10px] font-mono uppercase tracking-wider text-[#8A8D94]">Effective Prompt Preview</div>
                            <pre className="whitespace-pre-wrap text-[11px] text-[#A1A1A6] font-mono">
                              {`Role: ${selectedBot.name} (${selectedBot.responsibility})\nWorkspace: ${selectedBot.workspace}\nPreset: ${selectedBot.defaultPermissionLabel}${selectedBot.customInstructions?.trim() ? `\nCustom Instructions: ${selectedBot.customInstructions.trim()}` : ""}`}
                            </pre>
                          </div>
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>
            </div>
          )}

          {/* 3. APPROVALS TAB */}
          {activeTab === "approvals" && (
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-[#F2F2F3]">
                    Approvals Queue ({pendingApprovals.length} pending)
                  </h3>
                  <p className="text-xs text-[#8A8D94]">
                    Every approval applies only to its listed proposal and document revision.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1">
                    {(["all", "pending", "approved", "rejected"] as const).map((statusKey) => (
                      <button
                        key={statusKey}
                        type="button"
                        onClick={() => setApprovalStatusFilter(statusKey)}
                        className={`h-7 px-2.5 rounded text-xs capitalize cursor-pointer border ${
                          approvalStatusFilter === statusKey
                            ? "bg-[#FF9038]/15 border-[#FF9038]/40 text-[#FF9038] font-medium"
                            : "bg-[#202124] border-white/[0.07] text-[#A1A1A6] hover:text-[#F2F2F3]"
                        }`}
                      >
                        {statusKey}
                      </button>
                    ))}
                  </div>
                  <select
                    value={approvalBotFilter}
                    onChange={(e) => setApprovalBotFilter(e.target.value)}
                    aria-label="Filter approvals by bot"
                    className="h-7 px-2 rounded bg-[#202124] border border-white/[0.08] text-xs text-[#F2F2F3]"
                  >
                    <option value="all">All bots</option>
                    {bots.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {filteredApprovals.length === 0 ? (
                <div className="p-8 rounded-xl bg-[#202124] border border-white/[0.07] text-center text-xs text-[#8A8D94]">
                  {approvals.length === 0 ? "No bot modification approvals queued yet." : "No approvals match the selected filter."}
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredApprovals.map((req: BotApprovalRequest) => {
                    const showDiff = !!expandedApprovalIds[req.requestId];
                    const isPending = req.status === "pending";
                    return (
                      <div
                        key={req.requestId}
                        data-approval-card={req.requestId}
                        className="p-4 rounded-xl bg-[#202124] border border-white/[0.08] space-y-3"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-semibold text-[#F2F2F3]">{req.botName}</span>
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] border ${
                                  req.riskLevel === "High"
                                    ? "bg-red-500/15 border-red-500/35 text-red-300"
                                    : req.riskLevel === "Medium"
                                    ? "bg-[#FF9038]/15 border-[#FF9038]/35 text-[#FF9038]"
                                    : "bg-white/[0.06] border-white/[0.1] text-[#A1A1A6]"
                                }`}
                              >
                                Risk: {req.riskLevel}
                              </span>
                              <span className="px-2 py-0.5 rounded text-[10px] bg-white/[0.05] border border-white/[0.08] text-[#A1A1A6] capitalize">
                                {req.status}
                              </span>
                            </div>
                            <p className="text-xs text-[#F2F2F3] mt-1">{req.operation}</p>
                            <p className="text-[11px] text-[#8A8D94] mt-0.5">{req.reason}</p>
                          </div>

                          <div className="text-[10px] font-mono text-[#8A8D94] text-right">
                            <div>ID: {req.requestId}</div>
                            <div>Created: {new Date(req.createdAt).toLocaleTimeString()}</div>
                            <div>Expires: {new Date(req.expiresAt).toLocaleTimeString()}</div>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px] p-2.5 rounded-lg bg-[#161618] border border-white/[0.06]">
                          <div>
                            <span className="text-[#8A8D94]">Target: </span>
                            <span className="text-[#F2F2F3]">
                              {req.targetDocuments.map((d) => `${d.title} (${d.revision || "rev"})`).join(", ")}
                            </span>
                          </div>
                          <div>
                            <span className="text-[#8A8D94]">Provider: </span>
                            <span className="text-[#F2F2F3]">
                              {req.sourceProvider} / {req.model}
                            </span>
                          </div>
                          <div>
                            <span className="text-[#8A8D94]">Exposure: </span>
                            <span className="text-[#F2F2F3]">{req.externalDataExposure}</span>
                          </div>
                        </div>

                        {showDiff && (
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 p-3 rounded-lg bg-[#141416] border border-white/[0.08] text-xs">
                            <div>
                              <div className="text-[10px] font-mono uppercase text-red-300 mb-1">
                                Before (Current Scope)
                              </div>
                              <pre className="whitespace-pre-wrap text-[11px] text-[#A1A1A6] max-h-48 overflow-y-auto font-mono">
                                {req.beforePreview}
                              </pre>
                            </div>
                            <div>
                              <div className="text-[10px] font-mono uppercase text-emerald-300 mb-1">
                                After (Bot Proposal)
                              </div>
                              <pre className="whitespace-pre-wrap text-[11px] text-[#F2F2F3] max-h-48 overflow-y-auto font-mono">
                                {req.afterPreview}
                              </pre>
                            </div>
                          </div>
                        )}

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedApprovalIds((prev) => ({
                                ...prev,
                                [req.requestId]: !prev[req.requestId],
                              }))
                            }
                            className="h-7 px-3 rounded-md bg-[#262628] hover:bg-[#303033] border border-white/[0.08] text-xs text-[#F2F2F3] flex items-center gap-1.5 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>{showDiff ? "Hide Changes" : "Review Changes"}</span>
                          </button>

                          {isPending && (
                            <>
                              <button
                                type="button"
                                data-approval-approve={req.requestId}
                                onClick={() => {
                                  const res = botSystem.approveRequest(req.requestId);
                                  notify(res.message);
                                }}
                                className="h-7 px-3 rounded-md bg-[#FF9038] hover:bg-[#ff9f52] text-[#101012] text-xs font-semibold flex items-center gap-1 cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>Approve</span>
                              </button>
                              <button
                                type="button"
                                data-approval-reject={req.requestId}
                                onClick={() => {
                                  botSystem.rejectRequest(req.requestId);
                                  notify("Proposal rejected. Document unchanged.");
                                }}
                                className="h-7 px-3 rounded-md bg-red-500/15 hover:bg-red-500/25 border border-red-500/35 text-red-300 text-xs font-medium cursor-pointer"
                              >
                                Reject
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* 4. WORKFLOWS TAB */}
          {activeTab === "workflows" && (
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {/* 10-stage pipeline representation */}
              <div className="p-3.5 rounded-xl bg-[#202124] border border-white/[0.07] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#F2F2F3] flex items-center gap-1.5">
                    <GitBranch className="w-3.5 h-3.5 text-[#FF9038]" />
                    Standard Workflow Execution Pipeline
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowNewWorkflow((v) => !v)}
                    className="h-7 px-2.5 rounded-md bg-[#262628] border border-white/[0.08] text-xs text-[#F2F2F3] flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" /> New Workflow
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {BOT_WORKFLOW_PIPELINE_STAGES.map((st, idx) => (
                    <React.Fragment key={st.id}>
                      <span
                        title={st.description}
                        className="px-2 py-1 rounded bg-[#151517] border border-white/[0.07] text-[10px] text-[#A1A1A6]"
                      >
                        {idx + 1}. {st.label}
                      </span>
                      {idx < BOT_WORKFLOW_PIPELINE_STAGES.length - 1 && (
                        <span className="text-[10px] text-[#8A8D94]">→</span>
                      )}
                    </React.Fragment>
                  ))}
                </div>
              </div>

              {showNewWorkflow && (
                <form
                  onSubmit={handleCreateWorkflow}
                  className="p-3.5 rounded-xl bg-[#202124] border border-[#FF9038]/35 grid grid-cols-1 sm:grid-cols-3 gap-2.5"
                >
                  <input
                    type="text"
                    value={newWfName}
                    onChange={(e) => setNewWfName(e.target.value)}
                    placeholder="Workflow name…"
                    className="h-8 px-2.5 rounded bg-[#141416] border border-white/[0.1] text-xs text-[#F2F2F3]"
                  />
                  <select
                    value={newWfBotId}
                    onChange={(e) => setNewWfBotId(e.target.value)}
                    className="h-8 px-2 rounded bg-[#141416] border border-white/[0.1] text-xs text-[#F2F2F3]"
                  >
                    {bots.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newWfOp}
                      onChange={(e) => setNewWfOp(e.target.value)}
                      placeholder="Operation…"
                      className="flex-1 h-8 px-2.5 rounded bg-[#141416] border border-white/[0.1] text-xs text-[#F2F2F3]"
                    />
                    <button
                      type="submit"
                      className="h-8 px-3 rounded bg-[#FF9038] text-[#101012] text-xs font-semibold cursor-pointer"
                    >
                      Add
                    </button>
                  </div>
                </form>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {workflows.map((wf) => {
                  const bot = bots.find((b) => b.id === wf.botId);
                  return (
                    <div
                      key={wf.id}
                      className="p-3.5 rounded-xl bg-[#202124] border border-white/[0.07] flex flex-col justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <h4 className="text-xs font-semibold text-[#F2F2F3]">{wf.name}</h4>
                          <span className="px-2 py-0.5 rounded bg-white/[0.05] border border-white/[0.08] text-[10px] text-[#A1A1A6] capitalize">
                            {wf.trigger}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#8A8D94] mt-1">{wf.description}</p>
                        <div className="text-[10px] text-[#A1A1A6] mt-2">
                          Bot: <span className="text-[#F2F2F3]">{bot?.name || wf.botId}</span> · Scope:{" "}
                          {wf.scopeLabel}
                        </div>
                      </div>
                      <div className="flex items-center justify-between pt-2 border-t border-white/[0.06]">
                        <span className="text-[10px] text-[#8A8D94] font-mono">
                          {wf.lastRunAt ? `Last run ${new Date(wf.lastRunAt).toLocaleTimeString()}` : "Never run"}
                        </span>
                        <button
                          type="button"
                          disabled={settings.globalPaused}
                          onClick={async () => {
                            if (bot && !bot.enabled) {
                              botSystem.updateBot(bot.id, { enabled: true });
                            }
                            await botSystem.runWorkflow(wf.id, {
                              documentId: activeDocument.id,
                              documentTitle: activeDocument.title,
                              documentSource: activeDocument.source,
                              documentContent: activeDocument.content,
                              workspace: activeDocument.workspace,
                            });
                            notify(`Workflow "${wf.name}" processed.`);
                          }}
                          className="h-7 px-3 rounded bg-[#FF9038] hover:bg-[#ff9f52] disabled:opacity-40 text-[#101012] text-xs font-semibold flex items-center gap-1 cursor-pointer"
                        >
                          <Play className="w-3 h-3" /> Run Workflow
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* 5. ACTIVITY / EXECUTION INSPECTOR TAB */}
          {activeTab === "activity" && (
            <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-white/[0.07] overflow-hidden">
              <div className="lg:col-span-7 flex flex-col min-h-0 overflow-y-auto p-4 space-y-2">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-semibold text-[#F2F2F3] flex items-center gap-1.5">
                    <Activity className="w-3.5 h-3.5 text-[#FF9038]" />
                    Execution History ({history.length})
                  </span>
                  {history.length > 0 && (
                    <button
                      type="button"
                      onClick={() => botSystem.clearHistory()}
                      className="text-[11px] text-[#8A8D94] hover:text-red-300 cursor-pointer"
                    >
                      Clear History
                    </button>
                  )}
                </div>

                {history.length === 0 ? (
                  <div className="p-8 rounded-xl bg-[#202124] border border-white/[0.07] text-center text-xs text-[#8A8D94]">
                    No execution history recorded yet.
                  </div>
                ) : (
                  history.map((rec) => (
                    <button
                      key={rec.executionId}
                      type="button"
                      onClick={() => setSelectedExecutionId(rec.executionId)}
                      className={`w-full text-left p-3 rounded-xl border transition-colors cursor-pointer ${
                        selectedExecution?.executionId === rec.executionId
                          ? "bg-[#262628] border-[#FF9038]/40"
                          : "bg-[#202124] border-white/[0.07] hover:bg-white/[0.04]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-[#F2F2F3]">{rec.botName}</span>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] border ${
                            STATUS_STYLE[rec.status] || STATUS_STYLE.Idle
                          }`}
                        >
                          {rec.status}
                        </span>
                      </div>
                      <div className="text-[11px] text-[#A1A1A6] mt-0.5 truncate">
                        {rec.workflowName} · {rec.documents.join(", ")}
                      </div>
                      <div className="flex items-center justify-between text-[10px] font-mono text-[#8A8D94] mt-1">
                        <span>{rec.executionId}</span>
                        <span>
                          {typeof rec.durationMs === "number" ? `${rec.durationMs}ms` : ""} ·{" "}
                          {new Date(rec.startedAt).toLocaleTimeString()}
                        </span>
                      </div>
                    </button>
                  ))
                )}
              </div>

              {/* Execution Detail Inspector */}
              <div className="lg:col-span-5 overflow-y-auto p-4 space-y-3 bg-[#151517]">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#8A8D94]">
                  Execution Inspector
                </div>
                {selectedExecution ? (
                  <div className="space-y-3 text-xs">
                    <div className="p-3.5 rounded-xl bg-[#202124] border border-white/[0.07] space-y-2">
                      <dl className="grid grid-cols-2 gap-y-1.5 gap-x-2">
                        <dt className="text-[#8A8D94]">Execution ID</dt>
                        <dd className="text-[#F2F2F3] font-mono text-[11px] truncate text-right">
                          {selectedExecution.executionId}
                        </dd>
                        <dt className="text-[#8A8D94]">Bot</dt>
                        <dd className="text-[#F2F2F3] text-right">{selectedExecution.botName}</dd>
                        <dt className="text-[#8A8D94]">Workflow</dt>
                        <dd className="text-[#F2F2F3] text-right">{selectedExecution.workflowName}</dd>
                        <dt className="text-[#8A8D94]">Trigger</dt>
                        <dd className="text-[#F2F2F3] text-right capitalize">{selectedExecution.trigger}</dd>
                        <dt className="text-[#8A8D94]">Provider / Model</dt>
                        <dd className="text-[#F2F2F3] text-right truncate">
                          {selectedExecution.provider} / {selectedExecution.model}
                        </dd>
                        <dt className="text-[#8A8D94]">Revision</dt>
                        <dd className="text-[#F2F2F3] font-mono text-right">
                          {selectedExecution.revisionRef || "rev-current"}
                        </dd>
                        <dt className="text-[#8A8D94]">Approvals</dt>
                        <dd className="text-[#A1A1A6] text-right">{selectedExecution.approvalSummary}</dd>
                        <dt className="text-[#8A8D94]">Changes</dt>
                        <dd className="text-[#A1A1A6] text-right">{selectedExecution.changesSummary}</dd>
                      </dl>
                    </div>

                    {selectedExecution.errorMessage && (
                      <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-300 text-xs flex items-start gap-2">
                        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>{selectedExecution.errorMessage}</span>
                      </div>
                    )}

                    {selectedExecution.outputPreview && (
                      <div className="p-3 rounded-lg bg-[#202124] border border-white/[0.07]">
                        <div className="text-[10px] font-mono uppercase text-[#8A8D94] mb-1">
                          Output Preview
                        </div>
                        <pre className="whitespace-pre-wrap text-[11px] text-[#F2F2F3] max-h-48 overflow-y-auto">
                          {selectedExecution.outputPreview}
                        </pre>
                      </div>
                    )}

                    <div className="flex flex-wrap gap-2">
                      {(selectedExecution.status === "Running" ||
                        selectedExecution.status === "Awaiting approval" ||
                        selectedExecution.status === "Queued") && (
                        <>
                          <button
                            type="button"
                            onClick={() => botSystem.pauseExecution(selectedExecution.executionId)}
                            className="h-7 px-2.5 rounded bg-[#262628] border border-white/[0.08] text-xs text-[#F2F2F3] cursor-pointer"
                          >
                            Pause
                          </button>
                          <button
                            type="button"
                            onClick={() => botSystem.cancelExecution(selectedExecution.executionId)}
                            className="h-7 px-2.5 rounded bg-red-500/15 border border-red-500/30 text-xs text-red-300 cursor-pointer"
                          >
                            Cancel
                          </button>
                        </>
                      )}

                      {(selectedExecution.status === "Failed" ||
                        selectedExecution.status === "Cancelled" ||
                        selectedExecution.status === "Rejected") && (
                        <button
                          type="button"
                          onClick={() =>
                            void botSystem.runBot({
                              botId: selectedExecution.botId,
                              workflowName: selectedExecution.workflowName,
                              documentId: selectedExecution.targetDocId || activeDocument.id,
                              documentTitle: selectedExecution.targetDocTitle || activeDocument.title,
                              documentSource: selectedExecution.targetDocSource || activeDocument.source,
                              documentContent: activeDocument.content,
                            })
                          }
                          className="h-7 px-3 rounded bg-[#FF9038] text-[#101012] text-xs font-semibold flex items-center gap-1 cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" /> Retry
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-[#8A8D94]">Select an execution record to inspect details.</p>
                )}
              </div>
            </div>
          )}

          {/* 6. SETTINGS TAB */}
          {activeTab === "settings" && (
            <div className="flex-1 overflow-y-auto p-5 space-y-4 max-w-3xl">
              <div className="p-4 rounded-xl bg-[#202124] border border-white/[0.07] space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-sm font-semibold text-[#F2F2F3]">Global Safety &amp; Execution</h4>
                    <p className="text-xs text-[#8A8D94]">
                      Controls apply across all 11 built-in and custom Slate Notes bots.
                    </p>
                  </div>
                  <ShieldCheck className="w-4 h-4 text-[#FF9038]" />
                </div>

                <label className="flex items-center justify-between p-3 rounded-lg bg-[#161618] border border-white/[0.06] text-xs cursor-pointer">
                  <div>
                    <div className="font-medium text-[#F2F2F3]">Global Pause All Bots</div>
                    <div className="text-[#8A8D94]">Immediately block all bot and workflow executions.</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.globalPaused}
                    onChange={(e) => botSystem.pauseAllBots(e.target.checked)}
                    className="accent-[#FF9038]"
                  />
                </label>

                <label className="flex items-center justify-between p-3 rounded-lg bg-[#161618] border border-white/[0.06] text-xs cursor-pointer">
                  <div>
                    <div className="font-medium text-[#F2F2F3]">Require Before/After Diff Approval</div>
                    <div className="text-[#8A8D94]">Keep suggest-only modification queuing enforced.</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.requireModificationApproval}
                    onChange={(e) =>
                      botSystem.updateSettings({ requireModificationApproval: e.target.checked })
                    }
                    className="accent-[#FF9038]"
                  />
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                  <label className="space-y-1 block text-xs">
                    <span className="text-[#A1A1A6]">Default Context Tokens</span>
                    <input
                      type="number"
                      value={settings.maxContextTokens}
                      onChange={(e) =>
                        botSystem.updateSettings({ maxContextTokens: Number(e.target.value) || 4096 })
                      }
                      className="w-full h-8 px-2.5 rounded bg-[#141416] border border-white/[0.1] text-[#F2F2F3]"
                    />
                  </label>
                  <label className="space-y-1 block text-xs">
                    <span className="text-[#A1A1A6]">Default Max Response</span>
                    <input
                      type="number"
                      value={settings.maxResponseLength}
                      onChange={(e) =>
                        botSystem.updateSettings({ maxResponseLength: Number(e.target.value) || 1200 })
                      }
                      className="w-full h-8 px-2.5 rounded bg-[#141416] border border-white/[0.1] text-[#F2F2F3]"
                    />
                  </label>
                  <label className="space-y-1 block text-xs">
                    <span className="text-[#A1A1A6]">Default Timeout (sec)</span>
                    <input
                      type="number"
                      value={settings.executionTimeoutSec}
                      onChange={(e) =>
                        botSystem.updateSettings({ executionTimeoutSec: Number(e.target.value) || 30 })
                      }
                      className="w-full h-8 px-2.5 rounded bg-[#141416] border border-white/[0.1] text-[#F2F2F3]"
                    />
                  </label>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-[#202124] border border-white/[0.07] flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-semibold text-[#F2F2F3]">Reset Bot Configuration</h4>
                  <p className="text-[11px] text-[#8A8D94]">
                    Restores the 11 canonical bot templates to their default inactive read/suggest configuration.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    botSystem.resetBotDefaults();
                    notify("Bot registry restored to safe defaults.");
                  }}
                  className="h-8 px-3 rounded-lg bg-[#262628] hover:bg-red-500/20 border border-white/[0.08] text-xs text-[#F2F2F3] hover:text-red-300 cursor-pointer"
                >
                  Reset Defaults
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
