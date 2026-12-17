/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect } from "react";
import { List, ChevronDown, ChevronRight, Hash } from "lucide-react";

interface ToCItem {
  id: string;
  text: string;
  level: number;
}

interface TableOfContentsProps {
  markdown: string;
  activeId: string;
  onItemClick: (id: string) => void;
}

export function extractHeadings(markdown: string): ToCItem[] {
  const lines = markdown.split("\n");
  const headings: ToCItem[] = [];
  let codeBlock = false;

  for (const line of lines) {
    if (line.trim().startsWith("```")) {
      codeBlock = !codeBlock;
      continue;
    }
    if (codeBlock) continue;

    const match = line.match(/^(#{1,3})\s+(.+)$/);
    if (match) {
      const level = match[1].length;
      // Clean up common markdown from headers
      const text = match[2]
        .replace(/[*_`~#]/g, "")
        .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1") // clean links
        .trim();
      
      const id = text
        .toLowerCase()
        .replace(/[^\w\s-]/g, "")
        .replace(/\s+/g, "-");
      
      // Prevent duplicates
      const exists = headings.some(h => h.id === id);
      const finalId = exists ? `${id}-${headings.length}` : id;
      
      headings.push({ id: finalId, text, level });
    }
  }
  return headings;
}

export default function TableOfContents({ markdown, activeId, onItemClick }: TableOfContentsProps) {
  const [headings, setHeadings] = useState<ToCItem[]>([]);
  const [isExpanded, setIsExpanded] = useState(true);

  useEffect(() => {
    setHeadings(extractHeadings(markdown));
  }, [markdown]);

  if (headings.length === 0) {
    return (
      <div className="p-4 text-xs italic opacity-40 font-mono">
        No headings detected in this document.
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      <div 
        className="flex items-center justify-between p-3 border-b border-inherit cursor-pointer hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
        onClick={() => setIsExpanded(!isExpanded)}
        id="toc-header"
      >
        <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-wider font-semibold">
          <List className="w-3.5 h-3.5" />
          <span>Table of Contents</span>
        </div>
        {isExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
      </div>

      {isExpanded && (
        <div className="flex-1 overflow-y-auto py-3 px-2 space-y-1 select-none max-h-[60vh] lg:max-h-[calc(100vh-280px)] scrollbar-thin">
          {headings.map((heading) => {
            const isActive = activeId === heading.id;
            const paddingLeft = 
              heading.level === 1 ? "pl-2" : 
              heading.level === 2 ? "pl-5" : "pl-8";
            
            return (
              <button
                key={heading.id}
                onClick={() => onItemClick(heading.id)}
                className={`w-full text-left py-1.5 px-3 rounded text-xs transition-all duration-150 flex items-start gap-1.5 group ${paddingLeft} ${
                  isActive
                    ? "bg-black/5 dark:bg-white/10 font-medium translate-x-1"
                    : "hover:bg-black/[0.02] dark:hover:bg-white/[0.03] opacity-60 hover:opacity-100"
                }`}
                style={{
                  textIndent: heading.level > 1 ? "-4px" : "0px"
                }}
                id={`toc-item-${heading.id}`}
              >
                <Hash className={`w-3 h-3 mt-0.5 flex-shrink-0 transition-opacity ${
                  isActive ? "opacity-100" : "opacity-0 group-hover:opacity-40"
                }`} />
                <span className="truncate leading-relaxed">{heading.text}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
