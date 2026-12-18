import { useState, useEffect } from "react";
import { Sparkles, Minimize2, Maximize2, Copy, Check, Loader2, AlertTriangle, RefreshCw } from "lucide-react";
import { ReadingTheme } from "../types";
import { aiGate } from "../lib/aiGate";
import Markdown from "react-markdown";
import rehypeRaw from "rehype-raw";
import remarkGfm from "remark-gfm";
import { motion, AnimatePresence } from "motion/react";

interface AISummaryWidgetProps {
  documentId: string;
  documentContent: string;
  documentTitle: string;
  theme: ReadingTheme;
  focusMode: boolean;
}

export default function AISummaryWidget({
  documentId,
  documentContent,
  documentTitle,
  theme,
  focusMode
}: AISummaryWidgetProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [isCollapsed, setIsCollapsed] = useState(false);

  // Auto-load summary with localStorage caching
  useEffect(() => {
    if (!documentContent || !documentId) {
      setSummary(null);
      setError(null);
      return;
    }

    const cacheKey = `notion_reader_summary_cache_${documentId}`;
    const cachedSummary = localStorage.getItem(cacheKey);

    if (cachedSummary) {
      setSummary(cachedSummary);
      setError(null);
      setLoading(false);
    } else {
      aiGate.request({
        operation: "Document Summary",
        operationKey: "summarize",
        reason: "Document opened",
        provider: "Local AI (Ollama)",
        model: "llama",
        documentsUsed: [documentTitle || documentId],
        estimatedTokens: 800,
        estimatedCost: "Free (local)",
        isLocal: true,
      }).then((allowed) => {
        if (allowed) generateSummary();
      });
    }
  }, [documentId, documentContent]);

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
      if (data.summary) {
        setSummary(data.summary);
        const cacheKey = `notion_reader_summary_cache_${documentId}`;
        localStorage.setItem(cacheKey, data.summary);
      } else {
        throw new Error("Empty summary received");
      }
    } catch (err: any) {
      console.error("[AISummaryWidget] Error generating summary:", err);
      setError(err.message || "Could not load summary. Check server status.");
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

  // Do not print this floating helper widget, and hide it in print view
  const visibilityClass = focusMode ? "opacity-10 pointer-events-none hover:opacity-100 transition-opacity duration-500" : "opacity-100";

  return (
    <div 
      className={`no-print absolute top-6 right-6 z-35 max-w-sm w-full md:w-85 ${visibilityClass}`} 
      id="ai-summary-widget-root"
    >
      <motion.div
        layout
        className="glass-companion-card rounded-xl border border-white/[0.09] bg-[#202124]/85 backdrop-blur-xl text-[#F1F1F1] shadow-2xl overflow-hidden transition-all duration-300"
        animate={{ height: "auto" }}
      >
        {/* Header bar of the widget */}
        <div className="flex items-center justify-between p-3 border-b border-white/[0.07] bg-gradient-to-r from-[#FF8C32]/12 to-transparent">
          <div className="flex items-center gap-1.5 min-w-0">
            <Sparkles className="w-3.5 h-3.5 text-[#FF8C32] flex-shrink-0" />
            <h4 className="font-mono text-[10px] uppercase tracking-wider font-bold truncate text-[#F1F1F1]">
              Auto Summary
            </h4>
          </div>
          <div className="flex items-center gap-1.5 flex-shrink-0">
            <button
              onClick={() => setIsCollapsed(!isCollapsed)}
              className="p-1 rounded hover:bg-white/10 text-[#A0A0A0] hover:text-[#F1F1F1] transition-colors cursor-pointer"
              title={isCollapsed ? "Expand summary" : "Minimize summary"}
              id="summary-widget-collapse-btn"
            >
              {isCollapsed ? (
                <Maximize2 className="w-3 h-3" />
              ) : (
                <Minimize2 className="w-3 h-3" />
              )}
            </button>
          </div>
        </div>

        {/* Expandable/collapsible content drawer */}
        <AnimatePresence initial={false}>
          {!isCollapsed && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="overflow-hidden"
            >
              <div className="p-3.5 space-y-3">
                {loading && (
                  <div className="py-6 flex flex-col items-center justify-center space-y-3 text-center">
                    <Loader2 className="w-6 h-6 text-[#FF8C32] animate-spin" />
                    <div className="space-y-0.5">
                      <p className="text-[11px] font-semibold text-[#F1F1F1]">Summing up...</p>
                      <p className="text-[9px] text-[#A0A0A0]">Extracting 3 key points</p>
                    </div>
                  </div>
                )}

                {error && (
                  <div className="p-2.5 rounded-lg bg-red-500/10 border border-red-500/20 text-red-200 text-[11px] space-y-2">
                    <div className="flex gap-1.5 items-start">
                      <AlertTriangle className="w-3.5 h-3.5 text-red-400 flex-shrink-0 mt-0.5" />
                      <p className="leading-snug">{error}</p>
                    </div>
                    <button
                      onClick={generateSummary}
                      className="w-full py-1 bg-red-500/20 hover:bg-red-500/30 text-red-200 border border-red-500/30 text-[9px] font-mono font-bold uppercase rounded transition-all cursor-pointer flex items-center justify-center gap-1"
                    >
                      <RefreshCw className="w-2.5 h-2.5" />
                      <span>Retry</span>
                    </button>
                  </div>
                )}

                {!loading && !error && summary && (
                  <div className="space-y-2.5">
                    <div className="text-[11px] text-[#F1F1F1]/90 leading-normal font-sans border-l-2 border-[#FF8C32]/50 pl-2.5 py-0.5 space-y-2 max-h-56 overflow-y-auto scrollbar-thin">
                      <Markdown
                        rehypePlugins={[rehypeRaw]}
                        remarkPlugins={[remarkGfm]}
                        components={{
                          ul: ({ children }) => <ul className="space-y-2 pl-0 list-none">{children}</ul>,
                          li: ({ children }) => (
                            <li className="flex gap-2 items-start text-neutral-300 hover:text-white transition-colors duration-150">
                              <span className="select-none leading-normal text-xs" />
                              <div className="flex-1 text-[11px] font-sans leading-snug">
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

                    {/* Copy and Actions line */}
                    <div className="flex items-center justify-between pt-1.5 border-t border-white/5 text-[9px] text-neutral-500">
                      <span className="font-mono text-[8px] opacity-70">Gemini 3.5 Flash</span>
                      <button
                        onClick={handleCopy}
                        className="py-1 px-1.5 hover:bg-white/5 text-neutral-300 hover:text-white rounded text-[9px] font-mono flex items-center gap-1 transition-all cursor-pointer border border-white/5"
                        id="widget-copy-btn"
                      >
                        {copied ? (
                          <>
                            <Check className="w-2.5 h-2.5 text-emerald-400" />
                            <span className="text-emerald-400">Copied!</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-2.5 h-2.5" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  );
}
