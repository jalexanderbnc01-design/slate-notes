/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { motion, AnimatePresence } from "motion/react";
import Markdown from "react-markdown";
import { X, Sparkles, MessageSquare, CornerDownRight, Loader2, Check } from "lucide-react";
import { ReadingTheme } from "../types";
import { useState } from "react";

interface AIContextResultCardProps {
  isOpen: boolean;
  onClose: () => void;
  action: string | null;
  originalText: string | null;
  result: string | null;
  isLoading: boolean;
  theme: ReadingTheme;
  onSendToChat: () => void;
}

export default function AIContextResultCard({
  isOpen,
  onClose,
  action,
  originalText,
  result,
  isLoading,
  theme,
  onSendToChat,
}: AIContextResultCardProps) {
  const [hasSentToChat, setHasSentToChat] = useState(false);

  if (!isOpen) return null;

  const actionLabels: Record<string, string> = {
    explain: "AI Explanation",
    simplify: "AI Simplified Version",
    translate: "AI Translation",
    summarize: "AI Executive Summary",
  };

  const getActionGradient = () => {
    switch (action) {
      case "explain":
        return "from-[#FF8C32]/15 to-[#202124]/90 border-[#FF8C32]/30";
      case "simplify":
        return "from-emerald-500/15 to-[#202124]/90 border-emerald-500/30";
      case "translate":
        return "from-[#FF8C32]/15 to-[#202124]/90 border-[#FF8C32]/30";
      case "summarize":
        return "from-rose-500/15 to-[#202124]/90 border-rose-500/30";
      default:
        return "from-[#FF8C32]/15 to-[#202124]/90 border-[#FF8C32]/30";
    }
  };

  const getActionBadgeColor = () => {
    switch (action) {
      case "explain":
        return "bg-[#FF8C32]/15 text-[#FF8C32] border-[#FF8C32]/25";
      case "simplify":
        return "bg-emerald-500/15 text-emerald-300 border-emerald-500/20";
      case "translate":
        return "bg-[#FF8C32]/15 text-[#FF8C32] border-[#FF8C32]/25";
      case "summarize":
        return "bg-rose-500/15 text-rose-300 border-rose-500/20";
      default:
        return "bg-[#FF8C32]/15 text-[#FF8C32] border-[#FF8C32]/25";
    }
  };

  const handleSendToChatClick = () => {
    onSendToChat();
    setHasSentToChat(true);
    setTimeout(() => setHasSentToChat(false), 2500);
  };

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, y: 30, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 30, scale: 0.98 }}
        className="w-full max-w-3xl mx-auto my-8 no-print select-none"
        id="ai-context-result-card"
      >
        <div
          className={`relative overflow-hidden rounded-2xl border bg-[#202124]/90 bg-gradient-to-br ${getActionGradient()} p-5 sm:p-6 backdrop-blur-xl shadow-2xl transition-all duration-300 ${theme.shadow}`}
        >
          {/* Subtle ambient tint */}
          <div className="absolute top-0 right-0 w-64 h-64 bg-[#FF8C32]/5 rounded-full blur-3xl pointer-events-none" />

          {/* Card Header */}
          <div className="flex items-center justify-between mb-4 pb-3 border-b border-white/[0.07] relative z-10">
            <div className="flex items-center gap-2.5">
              <Sparkles className="w-4 h-4 text-[#FF8C32]" />
              <span className={`px-2 py-0.5 rounded-full border text-[10px] font-mono uppercase tracking-wider font-bold ${getActionBadgeColor()}`}>
                {actionLabels[action || ""] || "AI Insight"}
              </span>
            </div>
            
            <button
              onClick={onClose}
              className="p-1 rounded-full bg-[#18191B] hover:bg-[#292B2E] text-[#A0A0A0] hover:text-[#F1F1F1] transition-all cursor-pointer"
              title="Dismiss Insight"
              id="btn-close-context-card"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Content Section */}
          <div className="space-y-4 relative z-10 text-[#F1F1F1]">
            {/* Original highlighted phrase */}
            {originalText && (
              <div className="flex items-start gap-2 bg-[#18191B] p-3 rounded-lg border border-white/[0.07]">
                <CornerDownRight className="w-3.5 h-3.5 text-[#FF8C32]/85 mt-0.5 flex-shrink-0" />
                <p className="text-[11px] font-mono italic text-[#A0A0A0] line-clamp-2 leading-relaxed">
                  "{originalText.trim()}"
                </p>
              </div>
            )}

            {/* AI Response Block */}
            <div className="min-h-[60px] text-xs sm:text-sm leading-relaxed font-sans text-[#F1F1F1]">
              {isLoading ? (
                <div className="flex flex-col items-center justify-center py-6 gap-3">
                  <Loader2 className="w-6 h-6 text-[#FF8C32] animate-spin" />
                  <span className="font-mono text-[10px] uppercase tracking-widest text-[#FF8C32]/85">
                    Analyzing highlighted terms...
                  </span>
                </div>
              ) : result ? (
                <div className="markdown-body font-normal text-[#F1F1F1] text-sm prose dark:prose-invert max-w-none">
                  <Markdown>{result}</Markdown>
                </div>
              ) : (
                <p className="text-rose-400 font-mono text-xs">
                  Error: Could not retrieve AI analysis. Please retry or verify your network.
                </p>
              )}
            </div>
          </div>

          {/* Card Actions Footer */}
          {!isLoading && result && (
            <div className="mt-5 pt-4 border-t border-white/[0.07] flex items-center justify-end gap-2.5 relative z-10">
              <button
                onClick={handleSendToChatClick}
                className={`flex items-center gap-1.5 px-4 py-2 rounded-xl font-mono text-[10px] font-bold uppercase tracking-wider transition-all duration-200 border cursor-pointer ${
                  hasSentToChat
                    ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-400"
                    : "bg-[#292B2E] border-white/[0.09] text-[#F1F1F1] hover:bg-[#FF8C32] hover:text-[#101112] hover:border-[#FF8C32] active:scale-95"
                }`}
                disabled={hasSentToChat}
                id="btn-context-card-send-to-chat"
              >
                {hasSentToChat ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Sent to Sidebar Chat!</span>
                  </>
                ) : (
                  <>
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>Continue in Companion Chat</span>
                  </>
                )}
              </button>

              <button
                onClick={onClose}
                className="px-4 py-2 rounded-xl bg-[#18191B] hover:bg-[#292B2E] text-[#A0A0A0] hover:text-[#F1F1F1] border border-white/[0.07] text-[10px] font-mono font-bold uppercase tracking-wider transition-all cursor-pointer"
                id="btn-context-card-dismiss"
              >
                Dismiss
              </button>
            </div>
          )}
        </div>
      </motion.div>
    </AnimatePresence>
  );
}
