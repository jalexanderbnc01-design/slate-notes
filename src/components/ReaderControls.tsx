/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { 
  Type, 
  Sparkles, 
  Printer, 
  Copy, 
  FilePlus, 
  Sliders, 
  Compass, 
  Info, 
  Volume2, 
  Play, 
  Pause,
  Maximize2,
  Minimize2,
  Check,
  Layers,
  ChevronDown,
  Palette,
  Eye
} from "lucide-react";
import { ReadingTheme, TypographySettings } from "../types";
import { READING_THEMES } from "../themes";

interface ControlSectionProps {
  title: string;
  icon: any;
  children: React.ReactNode;
  defaultOpen?: boolean;
}

function ControlSection({ title, icon: Icon, children, defaultOpen = false }: ControlSectionProps) {
  const [isOpen, setIsOpen] = useState(defaultOpen);

  return (
    <div className="border-b border-white/[0.07] last:border-b-0">
      <button 
        onClick={() => setIsOpen(!isOpen)}
        className="w-full flex items-center justify-between py-3 px-1 text-[11px] font-mono font-bold uppercase tracking-wider text-[#A0A0A0] hover:text-[#F1F1F1] transition-colors cursor-pointer group"
      >
        <div className="flex items-center gap-2">
          <Icon className="w-4 h-4 text-[#FF8C32] group-hover:scale-110 transition-all duration-200" />
          <span>{title}</span>
        </div>
        <ChevronDown size={14} className={`text-[#585A60] transition-transform duration-200 ${isOpen ? 'rotate-180 text-[#FF8C32]' : ''}`} />
      </button>
      
      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ type: "spring", stiffness: 120, damping: 18 }}
            className="overflow-hidden"
          >
            <div className="pb-4 pt-1 space-y-4">
              {children}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

interface ReaderControlsProps {
  theme: ReadingTheme;
  setTheme: (t: ReadingTheme) => void;
  typography: TypographySettings;
  setTypography: (settings: TypographySettings) => void;
  
  // Zen Mode & Reading Speed
  focusMode: boolean;
  setFocusMode: (val: boolean) => void;
  autoScroll: boolean;
  setAutoScroll: (val: boolean) => void;
  autoScrollWpm: number;
  setAutoScrollWpm: (val: number) => void;

  bionicMode?: boolean;
  setBionicMode?: (val: boolean) => void;

  // Layout states
  isSidebarOpen: boolean;
  setIsSidebarOpen: (val: boolean) => void;
  
  // Document action triggers
  onCopyMarkdown: () => void;
  onPrint: () => void;
  onOpenImport: () => void;
  onSummarize: () => void;
  onOpenEditor: () => void;

  // Statistics
  wordCount: number;
  readingTime: number;

  // Zoom controls
  zoomFactor?: number;
  setZoomFactor?: (val: number | ((prev: number) => number)) => void;
}

const FONT_PAIRINGS = [
  { id: "sans", name: "Modern Sans (Outfit)", style: "font-sans" },
  { id: "serif", name: "Classic Serif (Merriweather)", style: "font-serif" },
  { id: "mono", name: "Technical Mono (JetBrains)", style: "font-mono" }
];

const FONT_SIZES = [
  { id: "sm", label: "A- (Small)" },
  { id: "md", label: "A (Medium)" },
  { id: "lg", label: "A+ (Large)" },
  { id: "xl", label: "A++ (Extra)" }
];

const LINE_HEIGHTS = [
  { id: "compact", label: "Compact" },
  { id: "cozy", label: "Cozy" },
  { id: "spacious", label: "Spacious" }
];

const MAX_WIDTHS = [
  { id: "narrow", label: "Narrow (Zen)" },
  { id: "medium", label: "Medium" },
  { id: "wide", label: "Full" }
];

export default function ReaderControls({
  theme,
  setTheme,
  typography,
  setTypography,
  focusMode,
  setFocusMode,
  autoScroll,
  setAutoScroll,
  autoScrollWpm,
  setAutoScrollWpm,
  bionicMode = false,
  setBionicMode,
  isSidebarOpen,
  setIsSidebarOpen,
  onCopyMarkdown,
  onPrint,
  onOpenImport,
  onSummarize,
  onOpenEditor,
  wordCount,
  readingTime,
  zoomFactor = 100,
  setZoomFactor
}: ReaderControlsProps) {

  const handleUpdateTypography = (key: keyof TypographySettings, value: any) => {
    setTypography({
      ...typography,
      [key]: value
    });
  };

  const handleUpdateDensity = (val: 'comfortable' | 'compact' | 'dense') => {
    let fontSize: 'sm' | 'md' | 'lg' | 'xl' = typography.fontSize;
    let lineHeight: 'compact' | 'cozy' | 'spacious' = typography.lineHeight;
    let maxWidth: 'narrow' | 'medium' | 'wide' = typography.maxWidth;

    if (val === 'comfortable') {
      fontSize = 'lg';
      lineHeight = 'spacious';
      maxWidth = 'narrow';
    } else if (val === 'compact') {
      fontSize = 'md';
      lineHeight = 'cozy';
      maxWidth = 'medium';
    } else if (val === 'dense') {
      fontSize = 'sm';
      lineHeight = 'compact';
      maxWidth = 'wide';
    }

    setTypography({
      ...typography,
      density: val,
      fontSize,
      lineHeight,
      maxWidth
    });
  };

  return (
    <div className={`glass-companion-card p-4 rounded-xl border border-white/[0.09] bg-[#202124]/80 backdrop-blur-xl text-[#F1F1F1] ${theme.shadow} space-y-4 font-sans select-none`} id="reader-controls-board">
      
      {/* Top section: Page operations */}
      <div className="flex items-center justify-between border-b border-white/[0.07] pb-3">
        <div className="flex items-center gap-1.5 font-mono text-xs uppercase tracking-wider font-semibold text-[#F1F1F1]">
          <Sliders className="w-3.5 h-3.5 text-[#FF8C32]" />
          <span>Control Panel</span>
        </div>
        <div className="flex gap-1.5">
          <button
            onClick={onOpenImport}
            className="px-2.5 py-1.5 rounded-lg bg-[#FF8C32] hover:bg-[#ff9a4a] text-[#101112] font-mono text-[10px] font-bold uppercase tracking-wider flex items-center gap-1 transition-all shadow-sm hover:scale-[1.02] active:scale-95 whitespace-nowrap cursor-pointer"
            title="Import or Load Notion Document"
            id="control-btn-import"
          >
            <FilePlus className="w-3 h-3" />
            <span>Load Doc</span>
          </button>
        </div>
      </div>

      {/* Group 1: Appearance */}
      <ControlSection title="Appearance" icon={Palette} defaultOpen={true}>
        {/* Themes Customization Selection */}
        <div className="space-y-2">
          <span className="block font-mono text-[10px] uppercase tracking-wider text-[#A0A0A0] font-semibold">Theme Skin</span>
          <div className="grid grid-cols-3 gap-1.5">
            {READING_THEMES.map((t) => {
              const isSelected = t.id === theme.id;
              return (
                <button
                  key={t.id}
                  onClick={() => setTheme(t)}
                  className={`py-2 px-2 rounded-lg text-center text-[10px] font-medium border transition-all duration-150 flex items-center justify-center gap-1 cursor-pointer ${
                    t.bg
                  } ${t.text} ${
                    isSelected 
                      ? `border-[#FF8C32] scale-[1.02] ring-1 ring-[#FF8C32]/50 shadow-md font-semibold` 
                      : `opacity-80 hover:opacity-100 border-white/[0.08]`
                  }`}
                  id={`theme-btn-${t.id}`}
                >
                  {isSelected && <Check className="w-3 h-3 text-[#FF8C32] flex-shrink-0" />}
                  <span className="truncate">{t.name}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* View Density Preset */}
        <div className="space-y-1.5">
          <span className="block font-mono text-[10px] uppercase tracking-wider text-[#A0A0A0] font-semibold">View Density</span>
          <div className="grid grid-cols-3 gap-1">
            {[
              { id: "comfortable", label: "Comfortable" },
              { id: "compact", label: "Compact" },
              { id: "dense", label: "Dense" }
            ].map((preset) => {
              const isSelected = typography.density === preset.id;
              return (
                <button
                  key={preset.id}
                  onClick={() => handleUpdateDensity(preset.id as any)}
                  className={`py-1.5 px-1 rounded-md border text-[10px] text-center transition-all truncate font-semibold cursor-pointer ${
                    isSelected 
                      ? 'border-[#FF8C32] bg-[rgba(255,140,50,0.12)] text-[#FF8C32] font-bold' 
                      : `text-[#A0A0A0] hover:text-[#F1F1F1] border-white/[0.07] bg-[#151618]/60`
                  }`}
                  id={`density-btn-${preset.id}`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Content Max Width */}
        <div className="space-y-1.5">
          <span className="block font-mono text-[10px] uppercase tracking-wider text-[#A0A0A0] font-semibold">Reading Width</span>
          <div className="grid grid-cols-3 gap-1">
            {MAX_WIDTHS.map((mw) => {
              const isSelected = typography.maxWidth === mw.id;
              return (
                <button
                  key={mw.id}
                  onClick={() => handleUpdateTypography("maxWidth", mw.id)}
                  className={`py-1.5 px-1.5 rounded-md border text-[10px] text-center transition-all truncate cursor-pointer ${
                    isSelected 
                      ? 'border-[#FF8C32] text-[#FF8C32] font-bold bg-[rgba(255,140,50,0.12)]' 
                      : `text-[#A0A0A0] hover:text-[#F1F1F1] border-white/[0.07] bg-[#151618]/60`
                  }`}
                  id={`width-btn-${mw.id}`}
                >
                  {mw.label}
                </button>
              );
            })}
          </div>
        </div>
      </ControlSection>

      {/* Group 2: Typography */}
      <ControlSection title="Typography" icon={Type}>
        {/* Font Pairings */}
        <div className="space-y-1.5">
          <span className="block font-mono text-[10px] uppercase tracking-wider text-[#A0A0A0] font-semibold">Typeface</span>
          <div className="grid grid-cols-3 gap-1">
            {FONT_PAIRINGS.map((fp) => {
              const isSelected = typography.fontFamily === fp.id;
              return (
                <button
                  key={fp.id}
                  onClick={() => handleUpdateTypography("fontFamily", fp.id)}
                  className={`py-1.5 px-2 rounded-md border text-[10px] text-center transition-all cursor-pointer ${fp.style} ${
                    isSelected 
                      ? 'border-[#FF8C32] text-[#FF8C32] font-bold bg-[rgba(255,140,50,0.12)]' 
                      : `text-[#A0A0A0] hover:text-[#F1F1F1] border-white/[0.07] bg-[#151618]/60`
                  }`}
                  id={`font-btn-${fp.id}`}
                >
                  {fp.id === 'sans' ? 'Sans' : fp.id === 'serif' ? 'Serif' : 'Mono'}
                </button>
              );
            })}
          </div>
        </div>

        {/* Font Sizes & Spacing */}
        <div className="grid grid-cols-2 gap-3">
          {/* Sizes */}
          <div className="space-y-1.5">
            <span className="block font-mono text-[10px] uppercase tracking-wider text-[#A0A0A0] font-semibold">Text Size</span>
            <select
              value={typography.fontSize}
              onChange={(e) => handleUpdateTypography("fontSize", e.target.value)}
              className="w-full text-xs py-1.5 px-2 rounded-md border bg-[#151618] border-white/[0.09] text-[#F1F1F1] focus:outline-none focus:ring-1 focus:ring-[#FF8C32]"
              id="select-font-size"
            >
              {FONT_SIZES.map(fs => (
                <option key={fs.id} value={fs.id} className="bg-[#151618] text-[#F1F1F1]">{fs.label}</option>
              ))}
            </select>
          </div>

          {/* Line Heights */}
          <div className="space-y-1.5">
            <span className="block font-mono text-[10px] uppercase tracking-wider text-[#A0A0A0] font-semibold">Line Spacing</span>
            <select
              value={typography.lineHeight}
              onChange={(e) => handleUpdateTypography("lineHeight", e.target.value)}
              className="w-full text-xs py-1.5 px-2 rounded-md border bg-[#151618] border-white/[0.09] text-[#F1F1F1] focus:outline-none focus:ring-1 focus:ring-[#FF8C32]"
              id="select-line-height"
            >
              {LINE_HEIGHTS.map(lh => (
                <option key={lh.id} value={lh.id} className="bg-[#151618] text-[#F1F1F1]">{lh.label}</option>
              ))}
            </select>
          </div>
        </div>
      </ControlSection>

      {/* Group 3: Focus Mechanics */}
      <ControlSection title="Focus Mechanics" icon={Eye}>
        {/* Focus Mode Toggle */}
        <div className="flex items-center justify-between">
          <div className="space-y-0.5">
            <span className="text-xs font-semibold block text-[#F1F1F1]">Zen Block Highlighting</span>
            <p className="text-[10px] text-[#A0A0A0] leading-normal">Dim surrounding reading lines</p>
          </div>
          <button
            onClick={() => setFocusMode(!focusMode)}
            className={`w-10 h-5 rounded-full p-0.5 transition-all duration-200 cursor-pointer ${
              focusMode ? 'bg-[#FF8C32]' : 'bg-[#292B2E]'
            }`}
            id="toggle-zen-mode"
          >
            <div className={`w-4 h-4 bg-white rounded-full shadow-md transition-all duration-200 ${
              focusMode ? 'translate-x-5' : 'translate-x-0'
            }`} />
          </button>
        </div>

        {/* Bionic Mode Toggle */}
        {setBionicMode !== undefined && (
          <div className="flex items-center justify-between border-t border-white/[0.07] pt-2.5">
            <div className="space-y-0.5">
              <span className="text-xs font-semibold block text-[#F1F1F1]">Bionic Eye Guidance</span>
              <p className="text-[10px] text-[#A0A0A0] leading-normal">Bold first characters of words</p>
            </div>
            <button
              onClick={() => setBionicMode(!bionicMode)}
              className={`w-10 h-5 rounded-full p-0.5 transition-all duration-200 cursor-pointer ${
                bionicMode ? 'bg-[#FF8C32]' : 'bg-[#292B2E]'
              }`}
              id="toggle-bionic-mode"
            >
              <div className={`w-4 h-4 bg-white rounded-full shadow-md transition-all duration-200 ${
                bionicMode ? 'translate-x-5' : 'translate-x-0'
              }`} />
            </button>
          </div>
        )}

        {/* Auto-Scroll Controller */}
        <div className="space-y-2 border-t border-white/[0.07] pt-2.5">
          <div className="flex items-center justify-between">
            <div className="space-y-0.5">
              <span className="text-xs font-semibold block text-[#F1F1F1]">Hands-free Auto Scroll</span>
              <p className="text-[10px] text-[#A0A0A0]">Slowly glides document upwards</p>
            </div>
            <button
              onClick={() => setAutoScroll(!autoScroll)}
              className={`p-1.5 rounded-full flex items-center justify-center transition-all cursor-pointer ${
                autoScroll 
                  ? 'bg-[rgba(255,140,50,0.16)] text-[#FF8C32] border border-[#FF8C32]/40' 
                  : `bg-[#151618] border border-white/[0.09] text-[#A0A0A0] hover:text-[#F1F1F1]`
              }`}
              id="btn-toggle-autoscroll"
            >
              {autoScroll ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            </button>
          </div>

          {autoScroll && (
            <div className="space-y-1.5 p-2.5 rounded-lg bg-[#151618] border border-white/[0.07] animate-fade-in">
              <div className="flex justify-between text-[10px] font-mono">
                <span className="text-[#A0A0A0]">Reading Pace WPM</span>
                <span className="font-semibold text-[#FF8C32] tabular-nums">{autoScrollWpm} WPM</span>
              </div>
              <input
                type="range"
                min="100"
                max="600"
                step="25"
                value={autoScrollWpm}
                onChange={(e) => setAutoScrollWpm(Number(e.target.value))}
                className="w-full accent-[#FF8C32] h-1 bg-[#292B2E] rounded-lg cursor-pointer"
                id="autoscroll-wpm-slider"
              />
            </div>
          )}
        </div>
      </ControlSection>

      {/* Page Actions: Export / Print */}
      <div className="space-y-2 pt-3 border-t border-white/[0.07]">
        <button
          onClick={onOpenEditor}
          className="w-full py-2.5 px-3 rounded-lg text-xs font-mono font-bold uppercase tracking-wider bg-[#151618] hover:bg-[#292B2E] text-[#F1F1F1] border border-white/[0.09] flex items-center justify-center gap-2 transition-all cursor-pointer"
          id="btn-workspace-editor"
          title="Open official Notion API workspace editing panel"
        >
          <Layers className="w-3.5 h-3.5 text-[#FF8C32]" />
          <span>Notion Editor</span>
        </button>

        <button
          onClick={onSummarize}
          className="w-full py-2.5 px-3 rounded-lg text-xs font-mono font-bold uppercase tracking-wider bg-[#FF8C32] hover:bg-[#ff9a4a] text-[#101112] flex items-center justify-center gap-2 transition-all shadow-md cursor-pointer"
          id="btn-summarize-gemini"
          title="Summarize document into 3 key bullet points with Gemini"
        >
          <Sparkles className="w-3.5 h-3.5 text-[#101112]" />
          <span>Summarize Page (AI)</span>
        </button>

        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={onCopyMarkdown}
            className="py-2 px-2.5 rounded-lg text-xs font-mono font-medium border border-white/[0.09] bg-[#151618] hover:bg-[#292B2E] text-[#A0A0A0] hover:text-[#F1F1F1] flex items-center justify-center gap-1.5 transition-all cursor-pointer"
            title="Copy clean formatted markdown output"
            id="btn-copy-markdown"
          >
            <Copy className="w-3.5 h-3.5" />
            <span>Copy MD</span>
          </button>

          <button
            onClick={onPrint}
            className="py-2 px-2.5 rounded-lg text-xs font-mono font-medium border border-white/[0.09] bg-[#151618] hover:bg-[#292B2E] text-[#A0A0A0] hover:text-[#F1F1F1] flex items-center justify-center gap-1.5 transition-all cursor-pointer"
            title="Print page styled perfectly to PDF"
            id="btn-print-pdf"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print / PDF</span>
          </button>
        </div>
      </div>

      {/* Document statistics footer */}
      <div className="pt-2 border-t border-white/[0.07] flex items-center justify-between text-[10px] font-mono text-[#A0A0A0] tabular-nums">
        <div className="flex items-center gap-1">
          <Info className="w-3 h-3 text-[#585A60]" />
          <span>{wordCount.toLocaleString()} words</span>
        </div>
        <span>~{readingTime} min read</span>
      </div>

    </div>
  );
}
