import { useState, useEffect } from "react";
import { X, Sparkles, Copy, Check, Loader2, AlertTriangle } from "lucide-react";
import { ReadingTheme } from "../types";
import { aiGate } from "../lib/aiGate";
import Markdown from "react-markdown";
import rehypeRaw from "rehype-raw";
import remarkGfm from "remark-gfm";

interface SummaryModalProps {
  isOpen: boolean;
  onClose: () => void;
  documentContent: string;
  documentTitle: string;
  theme: ReadingTheme;
}

export default function SummaryModal({
  isOpen,
  onClose,
  documentContent,
  documentTitle,
  theme
}: SummaryModalProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // Generate summary when modal is opened — gated
  useEffect(() => {
    if (!isOpen || !documentContent) return;
    aiGate.request({
      operation: "Document Summary",
      operationKey: "summarize",
      reason: "User opened Summary",
      provider: "Local AI (Ollama)",
      model: "llama",
      documentsUsed: [documentTitle],
      estimatedTokens: 800,
      estimatedCost: "Free (local)",
      isLocal: true,
    }).then((allowed) => {
      if (allowed) generateSummary();
    });
  }, [isOpen, documentContent]);

  const generateSummary = async () => {
    setLoading(true);
    setError(null);
    setSummary(null);
    setCopied(false);

    try {
      const response = await fetch("/api/slate-notes/summarize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ document: documentContent })
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || "Failed to generate summary");
      }

      const data = await response.json();
      setSummary(data.summary);
    } catch (err: any) {
      console.error("[SummaryModal] Error:", err);
      setError(err.message || "An error occurred while generating the summary. Please check your connection and try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = async () => {
    if (!summary) return;
    try {
      await navigator.clipboard.writeText(summary);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error("Failed to copy summary:", err);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" id="summary-modal-overlay">
      {/* Dark Overlay background */}
      <div 
        className="absolute inset-0 bg-black/75 backdrop-blur-md transition-opacity" 
        onClick={onClose} 
      />

      {/* Modal Container */}
      <div 
        className={`relative w-full max-w-xl rounded-2xl border border-white/[0.09] bg-[#202124] text-[#F1F1F1] ${theme.shadow} overflow-hidden p-6 md:p-8 space-y-6 z-10 animate-fade-in`}
        id="summary-modal-content"
      >
        {/* Header section */}
        <div className="flex items-start justify-between">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-[#FF8C32] font-mono text-xs uppercase tracking-widest font-bold">
              <Sparkles className="w-4 h-4 text-[#FF8C32]" />
              <span>AI Page Insights</span>
            </div>
            <h3 className="text-xl font-bold tracking-tight text-[#F1F1F1] font-sans mt-1">
              Document Summary
            </h3>
            <p className="text-xs text-[#A0A0A0] font-medium truncate max-w-sm sm:max-w-md">
              {documentTitle}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-white/10 text-[#A0A0A0] hover:text-[#F1F1F1] transition-colors cursor-pointer"
            id="close-summary-btn"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="min-h-[160px] flex flex-col justify-center py-2" id="summary-body-area">
          {loading && (
            <div className="flex flex-col items-center justify-center space-y-4 py-8 text-center">
              <Loader2 className="w-8 h-8 text-[#FF8C32] animate-spin" />
              <div className="space-y-1">
                <p className="text-sm font-semibold text-[#F1F1F1]">Reading and extracting insights...</p>
                <p className="text-xs text-[#A0A0A0]">Compiling a 3-bullet point overview.</p>
              </div>
            </div>
          )}

          {error && (
            <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-200 space-y-3 flex gap-3.5 items-start">
              <AlertTriangle className="w-5 h-5 text-red-500 flex-shrink-0 mt-0.5" />
              <div className="space-y-2">
                <p className="text-xs font-bold uppercase tracking-wider text-red-400 font-mono">Generation Failed</p>
                <p className="text-xs opacity-90 leading-relaxed">{error}</p>
                <button
                  onClick={generateSummary}
                  className="px-3 py-1.5 bg-red-500/20 hover:bg-red-500/30 text-red-200 border border-red-500/30 text-xs font-mono font-bold uppercase rounded transition-all cursor-pointer"
                >
                  Retry Summarization
                </button>
              </div>
            </div>
          )}

          {!loading && !error && summary && (
            <div className="space-y-4 animate-fade-in">
              <div className="p-5 rounded-xl border border-white/[0.07] bg-[#18191B] text-[#F1F1F1] font-sans leading-relaxed text-sm md:text-base space-y-3">
                <Markdown
                  rehypePlugins={[rehypeRaw]}
                  remarkPlugins={[remarkGfm]}
                  components={{
                    ul: ({ children }) => <ul className="space-y-3 list-none pl-0">{children}</ul>,
                    li: ({ children }) => (
                      <li className="flex gap-3 items-start text-[#F1F1F1] hover:text-white transition-colors duration-150">
                        <span className="select-none leading-relaxed text-lg" />
                        <div className="flex-1 text-sm md:text-[14.5px] font-sans leading-relaxed pt-0.5">
                          {children}
                        </div>
                      </li>
                    ),
                    p: ({ children }) => <span className="inline">{children}</span>
                  }}
                >
                  {summary}
                </Markdown>
              </div>

              {/* Copy actions bar */}
              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  onClick={handleCopy}
                  className="px-4 py-2 bg-[#151618] hover:bg-[#292B2E] text-[#F1F1F1] rounded-lg text-xs font-mono font-medium flex items-center gap-1.5 transition-all border border-white/[0.09] cursor-pointer"
                  id="copy-summary-btn"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      <span className="text-emerald-400">Copied!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-[#A0A0A0]" />
                      <span>Copy Summary</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer info */}
        <div className="pt-4 border-t border-white/[0.07] flex items-center justify-between text-[10px] font-mono text-[#585A60]">
          <span>Slate Notes Summary</span>
          <span>3 Bullet Points Max</span>
        </div>
      </div>
    </div>
  );
}
