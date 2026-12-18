/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect, useCallback, useRef } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Sparkles, BookOpen, Languages, Wand2, Bot } from "lucide-react";

interface SelectionState {
  text: string;
  rect: DOMRect | null;
  isVisible: boolean;
}

export const useTextSelection = () => {
  const [state, setState] = useState<SelectionState>({
    text: "",
    rect: null,
    isVisible: false,
  });

  const handleSelectionChange = useCallback(() => {
    const selection = window.getSelection();
    
    if (selection && selection.toString().trim().length > 0) {
      // Ensure selection is inside the reading body canvas to keep it focused
      const anchorNode = selection.anchorNode;
      if (anchorNode) {
        const parentElement = anchorNode.parentElement;
        const readerBody = document.getElementById("reader-article-body");
        if (readerBody && !readerBody.contains(parentElement)) {
          // Selection is outside the reader container, ignore
          return;
        }
      }

      try {
        const range = selection.getRangeAt(0);
        const rect = range.getBoundingClientRect();
        
        setState({
          text: selection.toString(),
          rect,
          isVisible: true,
        });
      } catch (e) {
        // Range selection error safe-guard
      }
    } else {
      setState((prev) => ({ ...prev, isVisible: false }));
    }
  }, []);

  useEffect(() => {
    document.addEventListener("selectionchange", handleSelectionChange);
    
    // Hide popup when user scrolls
    const handleScroll = () => {
      setState((prev) => (prev.isVisible ? { ...prev, isVisible: false } : prev));
    };
    window.addEventListener("scroll", handleScroll, { passive: true });

    return () => {
      document.removeEventListener("selectionchange", handleSelectionChange);
      window.removeEventListener("scroll", handleScroll);
    };
  }, [handleSelectionChange]);

  const dismiss = () => {
    window.getSelection()?.removeAllRanges();
    setState({ text: "", rect: null, isVisible: false });
  };

  return { ...state, dismiss, setState };
};

interface AIContextMenuProps {
  onAction: (actionId: string, text: string) => void;
}

export default function AIContextMenu({ onAction }: AIContextMenuProps) {
  const { text, rect, isVisible, dismiss } = useTextSelection();
  const menuRef = useRef<HTMLDivElement>(null);

  // Keyboard shortcut: Cmd/Ctrl + J triggers "explain" on active selection
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "j") {
        if (isVisible && text.trim().length > 0) {
          e.preventDefault();
          onAction("explain", text);
          dismiss();
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isVisible, text, onAction, dismiss]);

  // Click outside to dismiss selection
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        // Ensure we're not clicking on the menu itself
        dismiss();
      }
    };
    if (isVisible) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isVisible, dismiss]);

  if (!rect || !isVisible) return null;

  // Edge detection: if the text selection is too close to the top, render below the selection
  const isTooCloseToTop = rect.top < 85;
  const topPosition = isTooCloseToTop 
    ? rect.bottom + 12 
    : rect.top - 54;

  const style = {
    top: `${topPosition}px`,
    left: `${rect.left + (rect.width / 2)}px`,
    transform: "translateX(-50%)",
  };

  const actions = [
    { id: "explain", label: "Explain", icon: BookOpen, color: "text-[#FF9038]" },
    { id: "simplify", label: "Simplify", icon: Wand2, color: "text-[#A1A1A6]" },
    { id: "translate", label: "Translate", icon: Languages, color: "text-[#A1A1A6]" },
    { id: "summarize", label: "Summarize", icon: Sparkles, color: "text-[#FF9038]" },
    { id: "run-bot", label: "Run Bot", icon: Bot, color: "text-[#FF9038]" },
  ];

  return (
    <AnimatePresence>
      <motion.div
        ref={menuRef}
        initial={{ opacity: 0, y: isTooCloseToTop ? -8 : 8, scale: 0.95 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: isTooCloseToTop ? -8 : 8, scale: 0.95 }}
        transition={{ type: "spring", stiffness: 450, damping: 28 }}
        style={style}
        className="fixed z-50 flex items-center gap-1 p-1.5 rounded-xl bg-[#262628]/90 backdrop-blur-xl border border-white/[0.10] shadow-[0_20px_50px_rgba(0,0,0,0.65)] select-none"
        onMouseDown={(e) => {
          // Prevent the browser selection from clearing when clicking the floating menu buttons
          e.preventDefault();
          e.stopPropagation();
        }}
      >
        {actions.map((action) => {
          const Icon = action.icon;
          return (
            <button
              key={action.id}
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onAction(action.id, text);
                dismiss();
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-mono uppercase tracking-wider text-[#A1A1A6] hover:text-[#F2F2F3] hover:bg-[#303033] active:scale-95 transition-all duration-150 cursor-pointer"
            >
              <Icon className={`w-3.5 h-3.5 ${action.color}`} />
              <span>{action.label}</span>
            </button>
          );
        })}
      </motion.div>
    </AnimatePresence>
  );
}
