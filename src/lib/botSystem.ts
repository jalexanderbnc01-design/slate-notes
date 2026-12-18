/* Slate Notes — Section 1.8 Bot System Registry, Approval Queue & Safe Execution Engine.
 *
 * Design invariants:
 * - Reuses existing aiGate approval boundary and existing Slate AI backend routes.
 * - All 11 built-in bot templates start inactive (enabled: false) by default.
 * - Manual execution is default; scheduled/event-driven modes remain locked until verified.
 * - Zero autonomous document mutations or Notion writes: modifications queue Before/After
 *   diffs in the Approval Queue for explicit user confirmation.
 */

import { useEffect, useState } from "react";
import { aiGate } from "./aiGate";

export type BotTemplateId =
  | "notion-manager"
  | "reading-assistant"
  | "document-editor"
  | "data-organizer"
  | "research-bot"
  | "story-assistant"
  | "knowledge-graph-bot"
  | "database-assistant"
  | "document-auditor"
  | "synchronization-bot"
  | "workflow-bot"
  | "custom";

export type BotExecutionMode =
  | "manual"
  | "assisted"
  | "scheduled"
  | "event_driven"
  | "paused"
  | "disabled";

export type BotExecutionStatus =
  | "Idle"
  | "Queued"
  | "Awaiting approval"
  | "Running"
  | "Reviewing results"
  | "Awaiting modification approval"
  | "Completed"
  | "Failed"
  | "Rejected"
  | "Cancelled"
  | "Paused";

export type BotPermissionPreset =
  | "Read-only"
  | "Suggest only"
  | "Approved sources"
  | "Restricted";

export type BotDataScopeKey =
  | "selected_text"
  | "current_document"
  | "selected_documents"
  | "custom_group"
  | "story_project"
  | "workspace"
  | "notion"
  | "obsidian"
  | "google_drive"
  | "slate_local";

export type BotCapabilityKey =
  | "read_documents"
  | "search_documents"
  | "analyze_ai"
  | "generate_suggestions"
  | "create_documents"
  | "edit_documents"
  | "modify_tags"
  | "reorganize_documents"
  | "write_notion"
  | "delete_documents"
  | "export_external"
  | "execute_other_bots";

export type BotCapabilityMode = "allowed" | "approval_required" | "disabled";

export interface BotDefinition {
  id: string;
  templateId: BotTemplateId;
  name: string;
  description: string;
  responsibility: string;
  defaultPermissionLabel: BotPermissionPreset;
  isBuiltIn: boolean;
  enabled: boolean;
  workspace: string;
  storyOrProject: string;
  executionMode: BotExecutionMode;
  status: BotExecutionStatus;
  provider: string;
  model: string;
  executionLocation: "local" | "remote";
  contextLimitTokens: number;
  maxResponseLength: number;
  executionTimeoutSec: number;
  dataAccess: Record<BotDataScopeKey, boolean>;
  capabilities: Record<BotCapabilityKey, BotCapabilityMode>;
  customInstructions?: string;
  lastRunAt?: string | null;
}

export interface BotApprovalRequest {
  requestId: string;
  executionId: string;
  botId: string;
  botName: string;
  operation: string;
  reason: string;
  targetDocuments: Array<{ id: string; title: string; source: string; revision?: string }>;
  sourceProvider: string;
  model: string;
  contextAccessed: string;
  beforePreview: string;
  afterPreview: string;
  riskLevel: "Low" | "Medium" | "High";
  externalDataExposure: string;
  requestedPermissions: string[];
  createdAt: string;
  expiresAt: string;
  status: "pending" | "approved" | "rejected" | "expired";
  resolvedAt?: string;
}

export interface BotWorkflowStep {
  id: string;
  label: string;
  description: string;
}

export interface BotWorkflowDefinition {
  id: string;
  name: string;
  description: string;
  botId: string;
  trigger: "manual" | "scheduled" | "event_driven";
  scopeLabel: string;
  enabled: boolean;
  exampleOperation: string;
  lastRunAt?: string | null;
}

export interface BotExecutionRecord {
  executionId: string;
  botId: string;
  botName: string;
  workflowName: string;
  trigger: BotExecutionMode;
  documents: string[];
  provider: string;
  model: string;
  status: BotExecutionStatus;
  startedAt: string;
  completedAt?: string;
  durationMs?: number;
  approvalSummary: string;
  changesSummary: string;
  errorMessage?: string;
  revisionRef?: string;
  outputPreview?: string;
  targetDocId?: string;
  targetDocTitle?: string;
  targetDocSource?: string;
}

export interface BotGlobalSettings {
  globalPaused: boolean;
  defaultExecutionMode: BotExecutionMode;
  defaultProvider: string;
  defaultModel: string;
  maxContextTokens: number;
  maxResponseLength: number;
  executionTimeoutSec: number;
  requireModificationApproval: boolean;
  allowScheduledExecution: boolean;
}

export interface BotRunInput {
  botId: string;
  operation?: string;
  workflowName?: string;
  reason?: string;
  documentId?: string;
  documentTitle?: string;
  documentSource?: string;
  documentContent?: string;
  selectedText?: string;
  workspace?: string;
  storyOrProject?: string;
  revisionRef?: string;
}

export interface BotSystemState {
  bots: BotDefinition[];
  approvals: BotApprovalRequest[];
  history: BotExecutionRecord[];
  workflows: BotWorkflowDefinition[];
  settings: BotGlobalSettings;
}

// ── Storage Keys (Registered in src/lib/notesStorage.ts) ────────────────────

const BOTS_KEY = "slate_notes_bots_v1";
const APPROVALS_KEY = "slate_notes_bot_approvals_v1";
const HISTORY_KEY = "slate_notes_bot_history_v1";
const WORKFLOWS_KEY = "slate_notes_bot_workflows_v1";
const SETTINGS_KEY = "slate_notes_bot_settings_v1";

// ── Canonical Capabilities & Scope Labels ───────────────────────────────────

export const BOT_CAPABILITY_LABELS: ReadonlyArray<{
  key: BotCapabilityKey;
  label: string;
  defaultMode: BotCapabilityMode;
}> = [
  { key: "read_documents", label: "Read documents", defaultMode: "allowed" },
  { key: "search_documents", label: "Search documents", defaultMode: "allowed" },
  { key: "analyze_ai", label: "Analyze content using AI", defaultMode: "approval_required" },
  { key: "generate_suggestions", label: "Generate suggestions", defaultMode: "approval_required" },
  { key: "create_documents", label: "Create documents", defaultMode: "approval_required" },
  { key: "edit_documents", label: "Edit documents", defaultMode: "approval_required" },
  { key: "modify_tags", label: "Modify tags", defaultMode: "approval_required" },
  { key: "reorganize_documents", label: "Move or reorganize documents", defaultMode: "approval_required" },
  { key: "write_notion", label: "Write to Notion", defaultMode: "approval_required" },
  { key: "delete_documents", label: "Delete documents", defaultMode: "disabled" },
  { key: "export_external", label: "Export external data", defaultMode: "approval_required" },
  { key: "execute_other_bots", label: "Execute other bots", defaultMode: "approval_required" },
];

export const BOT_DATA_SCOPE_LABELS: ReadonlyArray<{ key: BotDataScopeKey; label: string }> = [
  { key: "selected_text", label: "Selected text" },
  { key: "current_document", label: "Current document" },
  { key: "selected_documents", label: "Selected documents" },
  { key: "custom_group", label: "Custom group" },
  { key: "story_project", label: "Story project" },
  { key: "workspace", label: "Workspace" },
  { key: "notion", label: "Notion pages or databases" },
  { key: "obsidian", label: "Obsidian vault" },
  { key: "google_drive", label: "Google Drive" },
  { key: "slate_local", label: "Slate local documents" },
];

export const BOT_WORKFLOW_PIPELINE_STAGES: ReadonlyArray<BotWorkflowStep> = [
  { id: "trigger", label: "Trigger", description: "Explicit manual invocation or verified workflow start" },
  { id: "select", label: "Select documents", description: "Resolve target scope without cross-document leakage" },
  { id: "perms", label: "Check permissions", description: "Verify bot enabled state, capabilities, and global pause" },
  { id: "ai-approval", label: "Request AI approval", description: "Route through Slate aiGate approval boundary" },
  { id: "analyze", label: "Analyze or process", description: "Execute inference with configured provider and limits" },
  { id: "propose", label: "Generate proposed changes", description: "Produce structured Before/After diff preview" },
  { id: "mod-approval", label: "Request modification approval", description: "Queue diff in Approval Queue for user inspection" },
  { id: "execute", label: "Execute approved changes", description: "Apply approved edits only after explicit consent" },
  { id: "verify", label: "Verify results", description: "Confirm target document state and revision match" },
  { id: "record", label: "Record activity", description: "Log execution record, approvals, and revision ref" },
];

function createDefaultCapabilities(preset: BotPermissionPreset): Record<BotCapabilityKey, BotCapabilityMode> {
  const base: Record<BotCapabilityKey, BotCapabilityMode> = {
    read_documents: "allowed",
    search_documents: "allowed",
    analyze_ai: "approval_required",
    generate_suggestions: "approval_required",
    create_documents: "approval_required",
    edit_documents: "approval_required",
    modify_tags: "approval_required",
    reorganize_documents: "approval_required",
    write_notion: "approval_required",
    delete_documents: "disabled",
    export_external: "approval_required",
    execute_other_bots: "approval_required",
  };
  if (preset === "Read-only") {
    base.create_documents = "disabled";
    base.edit_documents = "disabled";
    base.write_notion = "disabled";
  }
  return base;
}

function createDefaultDataAccess(overrides: Partial<Record<BotDataScopeKey, boolean>> = {}): Record<BotDataScopeKey, boolean> {
  return {
    selected_text: true,
    current_document: true,
    selected_documents: false,
    custom_group: false,
    story_project: false,
    workspace: false,
    notion: false,
    obsidian: false,
    google_drive: false,
    slate_local: true,
    ...overrides,
  };
}

export function createDefaultSettings(): BotGlobalSettings {
  return {
    globalPaused: false,
    defaultExecutionMode: "manual",
    defaultProvider: "Local AI (Ollama)",
    defaultModel: "Configured local model",
    maxContextTokens: 4096,
    maxResponseLength: 1200,
    executionTimeoutSec: 30,
    requireModificationApproval: true,
    allowScheduledExecution: false,
  };
}

export function createCanonicalBots(): BotDefinition[] {
  const specs: Array<{
    id: BotTemplateId;
    name: string;
    responsibility: string;
    preset: BotPermissionPreset;
    workspace?: string;
    story?: string;
    dataAccess?: Partial<Record<BotDataScopeKey, boolean>>;
  }> = [
    {
      id: "notion-manager",
      name: "Notion Manager",
      responsibility: "Search, read, classify, and propose Notion changes",
      preset: "Read-only",
      dataAccess: { notion: true, slate_local: false },
    },
    {
      id: "reading-assistant",
      name: "Reading Assistant",
      responsibility: "Summaries, explanations, bookmarks, and reading assistance",
      preset: "Read-only",
      dataAccess: { current_document: true, selected_text: true, notion: true },
    },
    {
      id: "document-editor",
      name: "Document Editor",
      responsibility: "Grammar, formatting, rewriting, and structural suggestions",
      preset: "Suggest only",
      dataAccess: { selected_text: true, current_document: true, slate_local: true },
    },
    {
      id: "data-organizer",
      name: "Data Organizer",
      responsibility: "Classification, tagging, grouping, and duplicate detection",
      preset: "Suggest only",
      dataAccess: { workspace: true, custom_group: true, slate_local: true },
    },
    {
      id: "research-bot",
      name: "Research Bot",
      responsibility: "Research organization, source comparison, and synthesis",
      preset: "Approved sources",
      dataAccess: { selected_documents: true, notion: true, slate_local: true },
    },
    {
      id: "story-assistant",
      name: "Story Assistant",
      responsibility: "Plot, characters, continuity, and chapter development",
      preset: "Suggest only",
      workspace: "Osiris Story Vault",
      story: "Osiris: Signal from Sector 4",
      dataAccess: { story_project: true, current_document: true, slate_local: true },
    },
    {
      id: "knowledge-graph-bot",
      name: "Knowledge Graph Bot",
      responsibility: "Discover relationships, backlinks, and related documents",
      preset: "Suggest only",
      dataAccess: { workspace: true, story_project: true, slate_local: true },
    },
    {
      id: "database-assistant",
      name: "Database Assistant",
      responsibility: "Analyze tables, records, properties, and database structures",
      preset: "Read-only",
      dataAccess: { notion: true, current_document: true },
    },
    {
      id: "document-auditor",
      name: "Document Auditor",
      responsibility: "Identify missing information, broken links, and inconsistencies",
      preset: "Read-only",
      dataAccess: { workspace: true, current_document: true, slate_local: true },
    },
    {
      id: "synchronization-bot",
      name: "Synchronization Bot",
      responsibility: "Monitor provider availability and synchronization problems",
      preset: "Read-only",
      dataAccess: { notion: true, google_drive: true, obsidian: true },
    },
    {
      id: "workflow-bot",
      name: "Workflow Bot",
      responsibility: "Coordinate approved multi-step document workflows",
      preset: "Restricted",
      dataAccess: { current_document: true, selected_documents: true, slate_local: true },
    },
  ];

  return specs.map((spec) => ({
    id: `bot-${spec.id}`,
    templateId: spec.id,
    name: spec.name,
    description: spec.responsibility,
    responsibility: spec.responsibility,
    defaultPermissionLabel: spec.preset,
    isBuiltIn: true,
    enabled: false, // Inactive by default until explicitly configured and enabled
    workspace: spec.workspace || "Personal",
    storyOrProject: spec.story || "None",
    executionMode: "manual",
    status: "Idle",
    provider: "Local AI (Ollama)",
    model: "Configured local model",
    executionLocation: "local",
    contextLimitTokens: 4096,
    maxResponseLength: 1200,
    executionTimeoutSec: 30,
    dataAccess: createDefaultDataAccess(spec.dataAccess),
    capabilities: createDefaultCapabilities(spec.preset),
    lastRunAt: null,
  }));
}

export function createCanonicalWorkflows(): BotWorkflowDefinition[] {
  return [
    {
      id: "wf-notion-org",
      name: "Notion Organization",
      description: "Review unorganized pages and suggest groups",
      botId: "bot-notion-manager",
      trigger: "manual",
      scopeLabel: "Notion Workspace",
      enabled: true,
      exampleOperation: "Review unorganized pages and suggest groups",
    },
    {
      id: "wf-doc-review",
      name: "Document Review",
      description: "Identify formatting and writing improvements",
      botId: "bot-document-editor",
      trigger: "manual",
      scopeLabel: "Current Document",
      enabled: true,
      exampleOperation: "Identify formatting and writing improvements",
    },
    {
      id: "wf-story-continuity",
      name: "Story Continuity",
      description: "Compare chapters against established story information",
      botId: "bot-story-assistant",
      trigger: "manual",
      scopeLabel: "Osiris Story Vault",
      enabled: true,
      exampleOperation: "Compare chapters against established story information",
    },
    {
      id: "wf-duplicate-detection",
      name: "Duplicate Detection",
      description: "Identify potentially repeated records for manual review",
      botId: "bot-data-organizer",
      trigger: "manual",
      scopeLabel: "Workspace Records",
      enabled: true,
      exampleOperation: "Identify potentially repeated records",
    },
    {
      id: "wf-research-mgmt",
      name: "Research Management",
      description: "Compare documents and generate a synthesis",
      botId: "bot-research-bot",
      trigger: "manual",
      scopeLabel: "Selected Documents",
      enabled: true,
      exampleOperation: "Compare documents and generate a synthesis",
    },
    {
      id: "wf-db-review",
      name: "Database Review",
      description: "Identify missing properties or inconsistent records",
      botId: "bot-database-assistant",
      trigger: "manual",
      scopeLabel: "Notion Databases",
      enabled: true,
      exampleOperation: "Identify missing properties or inconsistent records",
    },
    {
      id: "wf-knowledge-mapping",
      name: "Knowledge Mapping",
      description: "Suggest relationships between related notes",
      botId: "bot-knowledge-graph-bot",
      trigger: "manual",
      scopeLabel: "Workspace Graph",
      enabled: true,
      exampleOperation: "Suggest relationships between related notes",
    },
    {
      id: "wf-weekly-review",
      name: "Weekly Review",
      description: "Prepare a summary of selected workspace activity",
      botId: "bot-workflow-bot",
      trigger: "manual",
      scopeLabel: "Workspace Activity",
      enabled: true,
      exampleOperation: "Prepare a summary of selected workspace activity",
    },
  ];
}

// ── Persistence Helpers ─────────────────────────────────────────────────────

function safeReadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

function safeWriteJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* ignore storage quota failures */
  }
}

function mergeWithCanonicalBots(stored: BotDefinition[]): BotDefinition[] {
  const canonical = createCanonicalBots();
  if (!Array.isArray(stored) || stored.length === 0) return canonical;
  const byId = new Map(stored.map((b) => [b.id, b]));
  const merged = canonical.map((def) => {
    const existing = byId.get(def.id);
    if (!existing) return def;
    return {
      ...def,
      ...existing,
      dataAccess: { ...def.dataAccess, ...(existing.dataAccess || {}) },
      capabilities: { ...def.capabilities, ...(existing.capabilities || {}) },
    };
  });
  const custom = stored.filter((b) => !b.isBuiltIn);
  return [...merged, ...custom];
}

function loadInitialState(): BotSystemState {
  const bots = mergeWithCanonicalBots(safeReadJson<BotDefinition[]>(BOTS_KEY, []));
  const approvals = safeReadJson<BotApprovalRequest[]>(APPROVALS_KEY, []);
  const history = safeReadJson<BotExecutionRecord[]>(HISTORY_KEY, []);
  const storedWorkflows = safeReadJson<BotWorkflowDefinition[]>(WORKFLOWS_KEY, []);
  const workflows =
    Array.isArray(storedWorkflows) && storedWorkflows.length > 0
      ? storedWorkflows
      : createCanonicalWorkflows();
  const settings = {
    ...createDefaultSettings(),
    ...safeReadJson<Partial<BotGlobalSettings>>(SETTINGS_KEY, {}),
  };
  return { bots, approvals, history, workflows, settings };
}

// ── Reactive Store & Status Broadcast ───────────────────────────────────────

type BotListener = (state: BotSystemState) => void;
let _state: BotSystemState = loadInitialState();
const _listeners = new Set<BotListener>();
const _cancelledExecutions = new Set<string>();

function persistAndEmit(): void {
  safeWriteJson(BOTS_KEY, _state.bots);
  safeWriteJson(APPROVALS_KEY, _state.approvals);
  safeWriteJson(HISTORY_KEY, _state.history);
  safeWriteJson(WORKFLOWS_KEY, _state.workflows);
  safeWriteJson(SETTINGS_KEY, _state.settings);
  for (const l of _listeners) l(_state);
  try {
    window.dispatchEvent(
      new CustomEvent("slate-notes:bots-updated", {
        detail: {
          runningCount: _state.bots.filter((b) => b.status === "Running").length,
          pendingApprovals: _state.approvals.filter((a) => a.status === "pending").length,
          globalPaused: _state.settings.globalPaused,
        },
      })
    );
  } catch {
    /* ignore */
  }
}

export function subscribeBotSystem(listener: BotListener): () => void {
  _listeners.add(listener);
  listener(_state);
  return () => _listeners.delete(listener);
}

export function useBotSystem(): BotSystemState {
  const [snapshot, setSnapshot] = useState<BotSystemState>(() => _state);
  useEffect(() => subscribeBotSystem(setSnapshot), []);
  return snapshot;
}

export function getBotSystemState(): BotSystemState {
  return _state;
}

// ── Action Helpers ──────────────────────────────────────────────────────────

function updateHistoryRecord(executionId: string, patch: Partial<BotExecutionRecord>): void {
  _state = {
    ..._state,
    history: _state.history.map((h) => (h.executionId === executionId ? { ...h, ...patch } : h)),
  };
  persistAndEmit();
}

function setBotRuntimeStatus(botId: string, status: BotExecutionStatus, lastRunAt?: string): void {
  _state = {
    ..._state,
    bots: _state.bots.map((b) =>
      b.id === botId
        ? { ...b, status, ...(lastRunAt !== undefined ? { lastRunAt } : {}) }
        : b
    ),
  };
  persistAndEmit();
}

function canBotModifyDocuments(bot: BotDefinition): boolean {
  return (
    bot.capabilities.generate_suggestions !== "disabled" ||
    bot.capabilities.edit_documents !== "disabled"
  );
}

function buildBotPrompt(bot: BotDefinition, input: BotRunInput, scopedText: string): string {
  const op = input.operation || bot.responsibility;
  const docLabel = input.documentTitle || "Untitled Document";
  return [
    `Role: ${bot.name} (${bot.responsibility}).`,
    `Operation: ${op}.`,
    bot.customInstructions?.trim() ? `Custom Instructions: ${bot.customInstructions.trim()}` : null,
    `Target Document: "${docLabel}" (${input.documentSource || "local"}, workspace: ${input.workspace || bot.workspace}).`,
    `Rule: Do not invent external facts or modify unrelated documents. Provide concise, actionable output.`,
    scopedText ? `\nScoped Document Content:\n${scopedText.slice(0, 4500)}` : "\n(No document body provided; describe exact review steps for the target scope.)",
  ].filter(Boolean).join("\n");
}

function stripHtmlToPlain(raw: string): string {
  return String(raw || "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|h[1-6]|li|tr|blockquote)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export const botSystem = {
  getState: (): BotSystemState => _state,

  createBot(partial: {
    name: string;
    description: string;
    templateId?: BotTemplateId;
    workspace?: string;
    storyOrProject?: string;
    preset?: BotPermissionPreset;
  }): BotDefinition {
    const preset: BotPermissionPreset = partial.preset || "Suggest only";
    const id = `bot-custom-${Date.now()}`;
    const newBot: BotDefinition = {
      id,
      templateId: partial.templateId || "custom",
      name: partial.name.trim() || "Custom Bot",
      description: partial.description.trim() || "User-configured Slate Notes assistant",
      responsibility: partial.description.trim() || "Custom document workflow",
      defaultPermissionLabel: preset,
      isBuiltIn: false,
      enabled: false,
      workspace: partial.workspace || "Personal",
      storyOrProject: partial.storyOrProject || "None",
      executionMode: _state.settings.defaultExecutionMode || "manual",
      status: "Idle",
      provider: _state.settings.defaultProvider || "Local AI (Ollama)",
      model: _state.settings.defaultModel || "Configured local model",
      executionLocation: "local",
      contextLimitTokens: _state.settings.maxContextTokens || 4096,
      maxResponseLength: _state.settings.maxResponseLength || 1200,
      executionTimeoutSec: _state.settings.executionTimeoutSec || 30,
      dataAccess: createDefaultDataAccess(),
      capabilities: createDefaultCapabilities(preset),
      lastRunAt: null,
    };
    _state = { ..._state, bots: [..._state.bots, newBot] };
    persistAndEmit();
    return newBot;
  },

  updateBot(botId: string, patch: Partial<BotDefinition>): void {
    _state = {
      ..._state,
      bots: _state.bots.map((b) => (b.id === botId ? { ...b, ...patch } : b)),
    };
    persistAndEmit();
  },

  deleteCustomBot(botId: string): void {
    const target = _state.bots.find((b) => b.id === botId);
    if (!target || target.isBuiltIn) return;
    _state = {
      ..._state,
      bots: _state.bots.filter((b) => b.id !== botId),
    };
    persistAndEmit();
  },

  pauseAllBots(paused: boolean): void {
    _state = {
      ..._state,
      settings: { ..._state.settings, globalPaused: paused },
      bots: _state.bots.map((b) =>
        paused
          ? { ...b, status: b.status === "Running" ? "Paused" : b.status }
          : { ...b, status: b.status === "Paused" ? "Idle" : b.status }
      ),
    };
    persistAndEmit();
  },

  updateSettings(patch: Partial<BotGlobalSettings>): void {
    _state = {
      ..._state,
      settings: { ..._state.settings, ...patch },
    };
    persistAndEmit();
  },

  addWorkflow(workflow: Omit<BotWorkflowDefinition, "id">): BotWorkflowDefinition {
    const item: BotWorkflowDefinition = {
      ...workflow,
      id: `wf-custom-${Date.now()}`,
      trigger: workflow.trigger === "manual" ? "manual" : "manual",
    };
    _state = { ..._state, workflows: [item, ..._state.workflows] };
    persistAndEmit();
    return item;
  },

  updateWorkflow(workflowId: string, patch: Partial<BotWorkflowDefinition>): void {
    _state = {
      ..._state,
      workflows: _state.workflows.map((w) => (w.id === workflowId ? { ...w, ...patch } : w)),
    };
    persistAndEmit();
  },

  cancelExecution(executionId: string): void {
    _cancelledExecutions.add(executionId);
    updateHistoryRecord(executionId, {
      status: "Cancelled",
      completedAt: new Date().toISOString(),
      changesSummary: "Cancelled by user",
    });
  },

  pauseExecution(executionId: string): void {
    const rec = _state.history.find((h) => h.executionId === executionId);
    if (!rec) return;
    setBotRuntimeStatus(rec.botId, "Paused");
    updateHistoryRecord(executionId, { status: "Paused" });
  },

  clearHistory(): void {
    _state = { ..._state, history: [] };
    persistAndEmit();
  },

  resetBotDefaults(): void {
    _state = {
      bots: createCanonicalBots(),
      approvals: [],
      history: [],
      workflows: createCanonicalWorkflows(),
      settings: createDefaultSettings(),
    };
    persistAndEmit();
  },

  approveRequest(requestId: string): { ok: boolean; message: string } {
    const req = _state.approvals.find((a) => a.requestId === requestId);
    if (!req || req.status !== "pending") {
      return { ok: false, message: "Approval request is no longer pending." };
    }
    const target = req.targetDocuments[0];
    const resolvedAt = new Date().toISOString();
    _state = {
      ..._state,
      approvals: _state.approvals.map((a) =>
        a.requestId === requestId ? { ...a, status: "approved", resolvedAt } : a
      ),
    };
    updateHistoryRecord(req.executionId, {
      status: "Completed",
      completedAt: resolvedAt,
      approvalSummary: `Approved by user (${req.requestId})`,
      changesSummary: `Applied approved suggestion to ${target?.title || "target document"}`,
    });
    setBotRuntimeStatus(req.botId, "Idle");

    // Dispatch modification event to active Editor Bridge / React surface for verified local application
    if (target && target.source !== "notion") {
      try {
        window.dispatchEvent(
          new CustomEvent("slate-notes:bot-apply-proposal", {
            detail: {
              requestId: req.requestId,
              botId: req.botId,
              botName: req.botName,
              documentId: target.id,
              documentTitle: target.title,
              beforeContent: req.beforePreview,
              afterContent: req.afterPreview,
              revisionRef: target.revision,
            },
          })
        );
      } catch {
        /* ignore */
      }
    }
    return {
      ok: true,
      message:
        target?.source === "notion"
          ? "Notion proposal approved and logged (remote Notion write stays deferred in Phase 1)."
          : `Approved changes prepared for "${target?.title || "document"}".`,
    };
  },

  rejectRequest(requestId: string): void {
    const req = _state.approvals.find((a) => a.requestId === requestId);
    if (!req) return;
    const resolvedAt = new Date().toISOString();
    _state = {
      ..._state,
      approvals: _state.approvals.map((a) =>
        a.requestId === requestId ? { ...a, status: "rejected", resolvedAt } : a
      ),
    };
    updateHistoryRecord(req.executionId, {
      status: "Rejected",
      completedAt: resolvedAt,
      approvalSummary: `Rejected by user (${req.requestId})`,
      changesSummary: "Rejected — original document preserved unchanged",
    });
    setBotRuntimeStatus(req.botId, "Idle");
  },

  async runBot(input: BotRunInput): Promise<BotExecutionRecord> {
    const bot = _state.bots.find((b) => b.id === input.botId);
    const nowIso = new Date().toISOString();
    const executionId = `exec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const docTitle = input.documentTitle || "Active Document";

    const failEarly = (status: BotExecutionStatus, errorMessage: string): BotExecutionRecord => {
      const rec: BotExecutionRecord = {
        executionId,
        botId: input.botId,
        botName: bot?.name || input.botId,
        workflowName: input.workflowName || "Manual Execution",
        trigger: bot?.executionMode || "manual",
        documents: [docTitle],
        provider: bot?.provider || _state.settings.defaultProvider,
        model: bot?.model || _state.settings.defaultModel,
        status,
        startedAt: nowIso,
        completedAt: new Date().toISOString(),
        durationMs: 0,
        approvalSummary: status === "Rejected" ? "Blocked by policy / permission gate" : "Not executed",
        changesSummary: "No changes applied",
        errorMessage,
        revisionRef: input.revisionRef || "rev-current",
        targetDocId: input.documentId,
        targetDocTitle: docTitle,
        targetDocSource: input.documentSource || "local",
      };
      _state = { ..._state, history: [rec, ..._state.history].slice(0, 100) };
      persistAndEmit();
      return rec;
    };

    if (!bot) return failEarly("Failed", "Bot not found in canonical registry.");
    if (_state.settings.globalPaused) {
      return failEarly("Paused", "Global Pause All Bots is active. Resume bots to execute.");
    }
    if (!bot.enabled) {
      return failEarly("Failed", `${bot.name} is inactive. Enable it in Bot Center → My Bots first.`);
    }
    if (bot.executionMode === "paused" || bot.executionMode === "disabled") {
      return failEarly("Paused", `${bot.name} execution mode is ${bot.executionMode}.`);
    }
    if (
      (bot.executionMode === "scheduled" || bot.executionMode === "event_driven") &&
      !_state.settings.allowScheduledExecution
    ) {
      return failEarly(
        "Failed",
        "Scheduled and event-driven execution modes remain disabled until background verification completes."
      );
    }
    if (bot.capabilities.analyze_ai === "disabled") {
      return failEarly("Failed", `${bot.name} is not permitted to run AI analysis.`);
    }

    const startMs = Date.now();
    const initialRec: BotExecutionRecord = {
      executionId,
      botId: bot.id,
      botName: bot.name,
      workflowName: input.workflowName || "Manual Execution",
      trigger: bot.executionMode,
      documents: [docTitle],
      provider: bot.provider,
      model: bot.model,
      status: "Awaiting approval",
      startedAt: nowIso,
      approvalSummary: "Awaiting user approval via Slate AI Gate",
      changesSummary: "Pending analysis",
      revisionRef: input.revisionRef || "rev-current",
      targetDocId: input.documentId,
      targetDocTitle: docTitle,
      targetDocSource: input.documentSource || "local",
    };

    _state = {
      ..._state,
      history: [initialRec, ..._state.history].slice(0, 100),
    };
    setBotRuntimeStatus(bot.id, "Awaiting approval");

    const scopedPlain = stripHtmlToPlain(input.selectedText || input.documentContent || "");
    const estTokens = Math.min(
      bot.contextLimitTokens || 4096,
      Math.max(120, Math.ceil(scopedPlain.length / 4))
    );

    // Mandatory Slate AI approval gate check
    const allowed = await aiGate.request({
      operation: `${bot.name}: ${input.operation || bot.responsibility}`,
      operationKey: `bot:${bot.id}:${input.workflowName || "manual"}`,
      reason: input.reason || `Manual run requested for "${docTitle}"`,
      provider: bot.provider,
      model: bot.model,
      documentsUsed: [docTitle],
      estimatedTokens: estTokens,
      estimatedCost: bot.executionLocation === "local" ? "Free (local)" : "Configured provider",
      isLocal: bot.executionLocation === "local",
    });

    if (_cancelledExecutions.has(executionId)) {
      _cancelledExecutions.delete(executionId);
      setBotRuntimeStatus(bot.id, "Idle");
      return _state.history.find((h) => h.executionId === executionId) || initialRec;
    }

    if (!allowed) {
      setBotRuntimeStatus(bot.id, "Idle");
      updateHistoryRecord(executionId, {
        status: "Rejected",
        completedAt: new Date().toISOString(),
        durationMs: Date.now() - startMs,
        approvalSummary: "Denied at AI approval gate",
        changesSummary: "No inference performed",
      });
      return _state.history.find((h) => h.executionId === executionId) || initialRec;
    }

    setBotRuntimeStatus(bot.id, "Running", nowIso);
    updateHistoryRecord(executionId, {
      status: "Running",
      approvalSummary: "Inference approved via Slate AI Gate",
    });

    try {
      const controller = new AbortController();
      const timeoutHandle = setTimeout(
        () => controller.abort(),
        Math.max(5, bot.executionTimeoutSec || 30) * 1000
      );

      const prompt = buildBotPrompt(bot, input, scopedPlain);
      const res = await fetch("/api/slate-notes/ai-chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          message: prompt,
          history: [],
          pageTitle: docTitle,
          pageContent: scopedPlain.slice(0, 8000),
          botId: bot.id,
          maxTokens: bot.maxResponseLength,
        }),
      });
      clearTimeout(timeoutHandle);

      if (_cancelledExecutions.has(executionId)) {
        _cancelledExecutions.delete(executionId);
        setBotRuntimeStatus(bot.id, "Idle");
        return _state.history.find((h) => h.executionId === executionId) || initialRec;
      }

      if (!res.ok) {
        const errPayload = await res.json().catch(() => ({}));
        throw new Error(errPayload.error || `AI route returned HTTP ${res.status}`);
      }

      const payload = await res.json();
      const resultText = String(payload.reply || payload.result || payload.response || "").trim();
      if (!resultText) {
        throw new Error("Provider returned an empty response.");
      }

      const durationMs = Date.now() - startMs;
      const producesSuggestion =
        bot.defaultPermissionLabel === "Suggest only" && canBotModifyDocuments(bot);

      if (producesSuggestion) {
        const reqId = `req-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
        const created = new Date().toISOString();
        const expires = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
        const isNotion = (input.documentSource || "local") === "notion";
        const approvalItem: BotApprovalRequest = {
          requestId: reqId,
          executionId,
          botId: bot.id,
          botName: bot.name,
          operation: input.operation || `Suggest update for ${docTitle}`,
          reason: input.reason || `${bot.name} generated proposed changes for review`,
          targetDocuments: [
            {
              id: input.documentId || "active-doc",
              title: docTitle,
              source: input.documentSource || "local",
              revision: input.revisionRef || "rev-current",
            },
          ],
          sourceProvider: bot.provider,
          model: bot.model,
          contextAccessed: `${docTitle} (${estTokens} est. tokens)`,
          beforePreview: scopedPlain.slice(0, 1200) || "(Empty document)",
          afterPreview: resultText.slice(0, 1800),
          riskLevel: isNotion ? "High" : "Medium",
          externalDataExposure: isNotion ? "Notion workspace proposal (read-only guard)" : "Local document only",
          requestedPermissions: isNotion
            ? ["Suggest Notion proposal (no direct remote write)"]
            : ["Apply suggested edit to local document"],
          createdAt: created,
          expiresAt: expires,
          status: "pending",
        };
        _state = {
          ..._state,
          approvals: [approvalItem, ..._state.approvals].slice(0, 50),
        };
        setBotRuntimeStatus(bot.id, "Awaiting modification approval");
        updateHistoryRecord(executionId, {
          status: "Awaiting modification approval",
          completedAt: created,
          durationMs,
          approvalSummary: `Inference approved · Queued diff (${reqId})`,
          changesSummary: "Proposed diff awaiting explicit user approval",
          outputPreview: resultText,
        });
      } else {
        setBotRuntimeStatus(bot.id, "Idle");
        updateHistoryRecord(executionId, {
          status: "Completed",
          completedAt: new Date().toISOString(),
          durationMs,
          approvalSummary: "Inference approved · Read-only analysis completed",
          changesSummary: "Read-only output (no document modification requested)",
          outputPreview: resultText,
        });
      }

      return _state.history.find((h) => h.executionId === executionId) || initialRec;
    } catch (err: any) {
      const durationMs = Date.now() - startMs;
      setBotRuntimeStatus(bot.id, "Failed");
      updateHistoryRecord(executionId, {
        status: "Failed",
        completedAt: new Date().toISOString(),
        durationMs,
        errorMessage: err?.message || "Execution failed",
        changesSummary: "No changes applied",
      });
      return _state.history.find((h) => h.executionId === executionId) || initialRec;
    }
  },

  async runWorkflow(workflowId: string, contextDoc?: Partial<BotRunInput>): Promise<BotExecutionRecord> {
    const wf = _state.workflows.find((w) => w.id === workflowId);
    if (!wf) {
      return this.runBot({ botId: "bot-workflow-bot", operation: "Unknown workflow" });
    }
    _state = {
      ..._state,
      workflows: _state.workflows.map((w) =>
        w.id === workflowId ? { ...w, lastRunAt: new Date().toISOString() } : w
      ),
    };
    persistAndEmit();
    return this.runBot({
      botId: wf.botId,
      workflowName: wf.name,
      operation: wf.exampleOperation,
      reason: `Manual workflow run: ${wf.name}`,
      ...contextDoc,
    });
  },
};
