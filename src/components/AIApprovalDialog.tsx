import { useEffect, useState } from "react";
import { X, ShieldCheck, Cpu, FileText, Info, Globe, HardDrive } from "lucide-react";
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

  useEffect(() => {
    if (!pending) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        settleAIRequest(pending.id, "deny");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [pending]);

  if (!pending) return null;

  const decide = (decision: ApprovalDecision) => {
    settleAIRequest(pending.id, decision);
  };

  return (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center p-4"
      onClick={() => decide("deny")}
      role="dialog"
      aria-modal="true"
      aria-labelledby="ai-approval-title"
    >
      <div className="absolute inset-0 bg-black/75 backdrop-blur-sm" />
      <div
        className="relative bg-[#18181A]/95 backdrop-blur-xl border border-white/[0.12] rounded-xl shadow-[0_25px_70px_rgba(0,0,0,0.7)] w-full max-w-md p-5 space-y-4 text-[#F2F2F3]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#FF9038]/15 border border-[#FF9038]/30 flex items-center justify-center flex-shrink-0">
              <ShieldCheck className="w-4 h-4 text-[#FF9038]" />
            </div>
            <div>
              <h3 id="ai-approval-title" className="text-sm font-semibold text-[#F2F2F3]">
                AI Request Approval
              </h3>
              <p className="text-xs text-[#8A8D94]">Review model access & context</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => decide("deny")}
            className="p-1.5 rounded-lg hover:bg-[#303033] text-[#8A8D94] hover:text-[#F2F2F3] transition-colors cursor-pointer"
            title="Deny and close (Esc)"
            aria-label="Deny and close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Request details */}
        <div className="bg-[#111214]/90 border border-white/[0.08] rounded-lg p-3.5 space-y-3">
          <div>
            <p className="text-sm font-medium text-[#F2F2F3]">{pending.operation}</p>
            <p className="text-xs text-[#A1A1A6] mt-0.5">{pending.reason}</p>
          </div>

          <div className="border-t border-white/[0.07] pt-3 grid grid-cols-2 gap-x-4 gap-y-2.5 text-xs">
            <div>
              <p className="text-[#8A8D94] text-[11px]">Provider</p>
              <p className="text-[#F2F2F3] mt-0.5 flex items-center gap-1.5">
                <Cpu className="w-3.5 h-3.5 text-[#A1A1A6] flex-shrink-0" />
                <span className="truncate">{pending.provider}</span>
              </p>
            </div>
            <div>
              <p className="text-[#8A8D94] text-[11px]">Execution</p>
              <p className="text-[#F2F2F3] mt-0.5 flex items-center gap-1.5">
                {pending.isLocal ? (
                  <>
                    <HardDrive className="w-3.5 h-3.5 text-[#A1A1A6] flex-shrink-0" />
                    <span>Local</span>
                  </>
                ) : (
                  <>
                    <Globe className="w-3.5 h-3.5 text-[#FF9038] flex-shrink-0" />
                    <span>Cloud</span>
                  </>
                )}
              </p>
            </div>

            {pending.documentsUsed.length > 0 && (
              <div className="col-span-2">
                <p className="text-[#8A8D94] text-[11px]">Context Documents</p>
                <p className="text-[#F2F2F3] mt-0.5 flex items-center gap-1.5 truncate">
                  <FileText className="w-3.5 h-3.5 text-[#A1A1A6] flex-shrink-0" />
                  <span className="truncate">{pending.documentsUsed.join(", ")}</span>
                </p>
              </div>
            )}

            {pending.estimatedTokens !== undefined && (
              <div>
                <p className="text-[#8A8D94] text-[11px]">Est. Tokens</p>
                <p className="text-[#F2F2F3] mt-0.5 font-mono tabular-nums">
                  ~{pending.estimatedTokens.toLocaleString()}
                </p>
              </div>
            )}
            {pending.estimatedCost !== undefined && (
              <div>
                <p className="text-[#8A8D94] text-[11px]">Est. Cost</p>
                <p className="text-[#F2F2F3] mt-0.5 font-mono tabular-nums">{pending.estimatedCost}</p>
              </div>
            )}
          </div>
        </div>

        {/* Hint */}
        <p className="text-[11px] text-[#8A8D94] flex items-start gap-1.5 leading-relaxed">
          <Info className="w-3.5 h-3.5 flex-shrink-0 mt-0.5 text-[#A1A1A6]" />
          <span>
            Closing this dialog denies the request. Change approval rules in Settings → AI &amp; Context → AI Usage Control.
          </span>
        </p>

        {/* Actions */}
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => decide("deny")}
            className="flex-1 py-2 px-3 text-xs font-medium bg-[#262628] hover:bg-[#303033] text-[#A1A1A6] hover:text-[#F2F2F3] border border-white/[0.08] rounded-lg transition-colors cursor-pointer"
          >
            Deny
          </button>
          <button
            type="button"
            onClick={() => decide("allow_once")}
            className="flex-1 py-2 px-3 text-xs font-medium bg-[#262628] hover:bg-[#303033] text-[#F2F2F3] border border-white/[0.12] hover:border-[#FF9038]/40 rounded-lg transition-colors cursor-pointer"
          >
            Allow Once
          </button>
          <button
            type="button"
            onClick={() => decide("allow_session")}
            className="flex-1 py-2 px-3 text-xs font-semibold bg-[#FF9038] hover:bg-[#FF9038]/90 text-[#101012] border border-[#FF9038] rounded-lg transition-colors cursor-pointer"
          >
            Allow Session
          </button>
        </div>
      </div>
    </div>
  );
}
