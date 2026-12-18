import { useEffect, useState } from "react";
import { X, Sparkles, Cpu, FileText, Info } from "lucide-react";
import {
  subscribeAIGate,
  settleAIRequest,
  AIPendingRequest,
  ApprovalDecision,
} from "../lib/aiGate";

export default function AIApprovalDialog() {
  const [pending, setPending] = useState<AIPendingRequest | null>(null);

  useEffect(() => {
    return subscribeAIGate((queue) => {
      setPending(queue[0] ?? null);
    });
  }, []);

  if (!pending) return null;

  const decide = (decision: ApprovalDecision) => {
    settleAIRequest(pending.id, decision);
  };

  return (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center p-4"
      onClick={() => decide("deny")}
    >
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" />
      <div
        className="relative bg-zinc-900 border border-zinc-700 rounded-xl shadow-2xl w-full max-w-md p-5 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-indigo-500/20 border border-indigo-500/30 flex items-center justify-center flex-shrink-0">
              <Sparkles className="w-4 h-4 text-indigo-400" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-zinc-100">AI Request</h3>
              <p className="text-xs text-zinc-500">Approval required</p>
            </div>
          </div>
          <button
            onClick={() => decide("deny")}
            className="p-1.5 rounded-lg hover:bg-zinc-800 text-zinc-500 hover:text-zinc-300 transition-colors cursor-pointer"
            title="Deny (close)"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Request details */}
        <div className="bg-zinc-800/60 border border-zinc-700/50 rounded-lg p-3.5 space-y-3">
          <div>
            <p className="text-sm font-medium text-zinc-200">{pending.operation}</p>
            <p className="text-xs text-zinc-500 mt-0.5">{pending.reason}</p>
          </div>

          <div className="border-t border-zinc-700/50 pt-3 grid grid-cols-2 gap-x-4 gap-y-2.5 text-xs">
            <div>
              <p className="text-zinc-500">Provider</p>
              <p className="text-zinc-300 mt-0.5 flex items-center gap-1">
                <Cpu className="w-3 h-3 flex-shrink-0" />
                {pending.provider}
              </p>
            </div>
            <div>
              <p className="text-zinc-500">Type</p>
              <p className="text-zinc-300 mt-0.5">
                {pending.isLocal ? "🏠 Local" : "☁️ Cloud"}
              </p>
            </div>

            {pending.documentsUsed.length > 0 && (
              <div className="col-span-2">
                <p className="text-zinc-500">Context</p>
                <p className="text-zinc-300 mt-0.5 flex items-center gap-1 truncate">
                  <FileText className="w-3 h-3 flex-shrink-0" />
                  <span className="truncate">{pending.documentsUsed.join(", ")}</span>
                </p>
              </div>
            )}

            {pending.estimatedTokens !== undefined && (
              <div>
                <p className="text-zinc-500">Est. Tokens</p>
                <p className="text-zinc-300 mt-0.5">~{pending.estimatedTokens.toLocaleString()}</p>
              </div>
            )}
            {pending.estimatedCost !== undefined && (
              <div>
                <p className="text-zinc-500">Est. Cost</p>
                <p className="text-zinc-300 mt-0.5">{pending.estimatedCost}</p>
              </div>
            )}
          </div>
        </div>

        {/* Hint */}
        <p className="text-xs text-zinc-500 flex items-start gap-1.5">
          <Info className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />
          Closing this dialog denies the request. Change behavior in Settings → AI &amp; Context → AI Usage Control.
        </p>

        {/* Buttons */}
        <div className="flex gap-2">
          <button
            onClick={() => decide("deny")}
            className="flex-1 py-2 px-3 text-xs font-medium bg-zinc-800 hover:bg-zinc-700 text-zinc-400 hover:text-zinc-200 border border-zinc-700 rounded-lg transition-colors cursor-pointer"
          >
            Deny
          </button>
          <button
            onClick={() => decide("allow_once")}
            className="flex-1 py-2 px-3 text-xs font-medium bg-zinc-800 hover:bg-indigo-500/20 text-zinc-200 border border-zinc-600 hover:border-indigo-500/50 rounded-lg transition-colors cursor-pointer"
          >
            Allow Once
          </button>
          <button
            onClick={() => decide("allow_session")}
            className="flex-1 py-2 px-3 text-xs font-medium bg-indigo-600 hover:bg-indigo-500 text-white border border-indigo-500 rounded-lg transition-colors cursor-pointer"
          >
            Allow Session
          </button>
        </div>
      </div>
    </div>
  );
}
