/* AI usage gate — enforcement layer for all AI inference in Slate Notes.
 *
 * Follows the same subscription/queue pattern as appDialog.ts so that
 * React components can subscribe and render the approval UI without prop-
 * drilling or context.  Requests queue and show one at a time.
 *
 * Usage:
 *   const allowed = await aiGate.request({ operation, operationKey, ... });
 *   if (!allowed) return; // blocked or denied
 */

export type AIUsageMode = "manual_only" | "ask_before_using" | "automatic";
export type ApprovalDecision = "allow_once" | "allow_session" | "deny";

export interface AIRequestInfo {
  /** Human-readable label shown in the dialog, e.g. "Document Summary". */
  operation: string;
  /** Stable key used for session-approval dedup, e.g. "summarize". */
  operationKey: string;
  /** Why AI was triggered, e.g. "Document opened", "User request". */
  reason: string;
  /** Provider name, e.g. "Local AI (Ollama)". */
  provider: string;
  /** Model name, e.g. "llama3.2:3b". */
  model: string;
  /** Document titles / ids used as context. */
  documentsUsed: string[];
  estimatedTokens?: number;
  estimatedCost?: string;
  isLocal: boolean;
}

export interface AIHistoryEntry extends AIRequestInfo {
  id: string;
  timestamp: string;
  decision: ApprovalDecision | "auto_allowed" | "blocked";
}

export interface AIPendingRequest extends AIRequestInfo {
  id: number;
  resolve: (decision: ApprovalDecision) => void;
}

type Listener = (queue: readonly AIPendingRequest[]) => void;

// ── Persistent state ────────────────────────────────────────────────────────

const SETTINGS_KEY = "slate_notes_ai_usage_mode";
const HISTORY_KEY  = "slate_notes_ai_usage_history";
const MAX_HISTORY  = 100;

function loadMode(): AIUsageMode {
  try {
    const v = localStorage.getItem(SETTINGS_KEY) as AIUsageMode | null;
    return v && ["manual_only", "ask_before_using", "automatic"].includes(v)
      ? v : "ask_before_using";
  } catch { return "ask_before_using"; }
}

// ── Module-level state (singleton) ──────────────────────────────────────────

let _mode: AIUsageMode = loadMode();
const _sessionApprovals = new Set<string>();
let _queue: AIPendingRequest[] = [];
let _nextId = 1;
const _listeners = new Set<Listener>();

function emit() {
  for (const l of _listeners) l(_queue);
}

function recordHistory(entry: Omit<AIHistoryEntry, "id" | "timestamp">): void {
  try {
    const history: AIHistoryEntry[] = JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]");
    history.unshift({ ...entry, id: String(_nextId++), timestamp: new Date().toISOString() });
    if (history.length > MAX_HISTORY) history.length = MAX_HISTORY;
    localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
  } catch { /* storage unavailable */ }
}

// ── Public API ───────────────────────────────────────────────────────────────

export const aiGate = {
  getMode(): AIUsageMode { return _mode; },

  setMode(newMode: AIUsageMode): void {
    _mode = newMode;
    _sessionApprovals.clear();
    try { localStorage.setItem(SETTINGS_KEY, newMode); } catch { /* noop */ }
    try {
      window.dispatchEvent(new CustomEvent("slate-notes:ai-mode-changed", { detail: { mode: newMode } }));
    } catch { /* noop */ }
  },

  clearSessionApprovals(): void { _sessionApprovals.clear(); },

  /** Returns true (proceed) or false (blocked / denied). */
  async request(info: AIRequestInfo): Promise<boolean> {
    if (_mode === "automatic") {
      recordHistory({ ...info, decision: "auto_allowed" });
      return true;
    }
    if (_mode === "manual_only") {
      recordHistory({ ...info, decision: "blocked" });
      return false;
    }
    // ask_before_using
    if (_sessionApprovals.has(info.operationKey)) {
      recordHistory({ ...info, decision: "allow_session" });
      return true;
    }

    return new Promise<boolean>((outerResolve) => {
      _queue = [
        ..._queue,
        {
          ...info,
          id: _nextId++,
          resolve: (decision: ApprovalDecision) => {
            if (decision === "allow_session") _sessionApprovals.add(info.operationKey);
            recordHistory({ ...info, decision });
            outerResolve(decision !== "deny");
          },
        },
      ];
      emit();
    });
  },

  getHistory(): AIHistoryEntry[] {
    try { return JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]"); } catch { return []; }
  },

  clearHistory(): void { try { localStorage.removeItem(HISTORY_KEY); } catch { /* noop */ } },
};

/** Called by the dialog UI when the user clicks a button. */
export function settleAIRequest(id: number, decision: ApprovalDecision): void {
  const item = _queue.find(i => i.id === id);
  if (!item) return;
  _queue = _queue.filter(i => i.id !== id);
  emit();
  item.resolve(decision);
}

/** Subscribe to changes in the pending-request queue.  Fires immediately with
 *  the current queue, returns an unsubscribe function. */
export function subscribeAIGate(listener: Listener): () => void {
  _listeners.add(listener);
  listener(_queue);
  return () => _listeners.delete(listener);
}
