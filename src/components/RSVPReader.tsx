import { useState, useEffect, useRef } from "react";
import { Play, Pause, RotateCcw, X, ChevronLeft, ChevronRight, Sliders, Zap } from "lucide-react";
import { ReadingTheme } from "../types";

interface RSVPReaderProps {
  isOpen: boolean;
  onClose: () => void;
  text: string;
  theme: ReadingTheme;
}

export default function RSVPReader({ isOpen, onClose, text, theme }: RSVPReaderProps) {
  const [words, setWords] = useState<string[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [wpm, setWpm] = useState(300);
  const intervalRef = useRef<NodeJS.Timeout | null>(null);

  // Parse text into words when opened
  useEffect(() => {
    if (isOpen && text) {
      // Strip markdown syntax roughly
      const cleanText = text
        .replace(/#+\s+/g, "") // remove headers
        .replace(/\*\*|__/g, "") // remove bold
        .replace(/\*|_/g, "") // remove italics
        .replace(/`[^`]+`/g, "") // remove code
        .replace(/\[([^\]]+)\]\([^\)]+\)/g, "$1") // remove links
        .replace(/!\[[^\]]+\]\([^\)]+\)/g, "") // remove images
        .replace(/>\s+/g, "") // remove blockquotes
        .replace(/[-*+]\s+/g, "") // remove lists
        .replace(/\d+\.\s+/g, "");

      const parsedWords = cleanText
        .split(/\s+/)
        .map(w => w.trim())
        .filter(w => w.length > 0);

      setWords(parsedWords);
      setCurrentIndex(0);
      setIsPlaying(false);
    }
  }, [isOpen, text]);

  // Handle RSVP word tick loop
  useEffect(() => {
    if (isPlaying && words.length > 0) {
      const msPerWord = (60 * 1000) / wpm;
      
      intervalRef.current = setInterval(() => {
        setCurrentIndex(prev => {
          if (prev >= words.length - 1) {
            setIsPlaying(false);
            if (intervalRef.current) clearInterval(intervalRef.current);
            return prev;
          }
          return prev + 1;
        });
      }, msPerWord);
    } else {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
    }

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
    };
  }, [isPlaying, words, wpm]);

  if (!isOpen) return null;

  const currentWord = words[currentIndex] || "";
  const progressPercent = words.length > 0 ? (currentIndex / words.length) * 100 : 0;

  const handleStepForward = () => {
    setIsPlaying(false);
    setCurrentIndex(prev => Math.min(words.length - 1, prev + 10));
  };

  const handleStepBackward = () => {
    setIsPlaying(false);
    setCurrentIndex(prev => Math.max(0, prev - 10));
  };

  const handleReset = () => {
    setIsPlaying(false);
    setCurrentIndex(0);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fade-in" id="rsvp-modal-overlay">
      <div className={`w-full max-w-2xl p-8 rounded-2xl border border-white/[0.09] bg-[#202124] text-[#F1F1F1] ${theme.shadow} relative overflow-hidden`} id="rsvp-container">
        
        {/* Glow decorative accents */}
        <div className="absolute top-0 left-0 w-32 h-32 bg-[#FF8C32]/10 rounded-full blur-2xl pointer-events-none" />
        <div className="absolute bottom-0 right-0 w-32 h-32 bg-[#FF8C32]/10 rounded-full blur-2xl pointer-events-none" />

        {/* Header */}
        <div className="flex items-center justify-between pb-4 mb-8 border-b border-white/[0.07] select-none">
          <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-wider font-semibold text-[#FF8C32]">
            <Zap className="w-4 h-4" />
            <span>RSVP Speed Reader</span>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-white/10 text-[#A0A0A0] hover:text-[#F1F1F1] transition-all cursor-pointer"
            title="Exit Speed Reader"
            id="rsvp-close-btn"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Word Display Stage */}
        <div className="h-48 flex items-center justify-center bg-[#18191B] rounded-xl border border-white/[0.07] mb-8 relative px-4">
          {words.length === 0 ? (
            <span className="font-mono text-sm text-[#585A60]">Empty document or parsing error.</span>
          ) : (
            <div className="text-center font-sans text-4xl sm:text-5xl font-bold tracking-tight text-[#F1F1F1] select-none transition-all duration-75">
              {currentWord}
            </div>
          )}
        </div>

        {/* Word Progress Slider & Label */}
        {words.length > 0 && (
          <div className="space-y-2 mb-8 select-none">
            <div className="flex justify-between items-center text-xs font-mono text-[#A0A0A0] tabular-nums">
              <span>Progress: Word {currentIndex + 1} of {words.length}</span>
              <span>{Math.round(progressPercent)}%</span>
            </div>
            <input
              type="range"
              min="0"
              max={words.length - 1}
              value={currentIndex}
              onChange={(e) => {
                setIsPlaying(false);
                setCurrentIndex(Number(e.target.value));
              }}
              className="w-full accent-[#FF8C32] h-1 bg-[#292B2E] rounded-lg cursor-pointer"
              id="rsvp-progress-slider"
            />
          </div>
        )}

        {/* Playback Controls & Settings */}
        <div className="flex flex-col sm:flex-row items-center gap-6 justify-between border-t border-white/[0.07] pt-6">
          
          {/* Main Navigation Controls */}
          <div className="flex items-center gap-3">
            <button
              onClick={handleReset}
              className="p-2.5 rounded-lg bg-[#151618] hover:bg-[#292B2E] text-[#A0A0A0] hover:text-[#F1F1F1] transition-all border border-white/[0.08] cursor-pointer"
              title="Reset to beginning"
              id="rsvp-reset-btn"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
            <button
              onClick={handleStepBackward}
              className="p-2.5 rounded-lg bg-[#151618] hover:bg-[#292B2E] text-[#A0A0A0] hover:text-[#F1F1F1] transition-all border border-white/[0.08] flex items-center gap-1 cursor-pointer"
              title="Rewind 10 words"
              id="rsvp-back-10-btn"
            >
              <ChevronLeft className="w-4 h-4" />
              <span className="text-[10px] font-mono font-bold tabular-nums">-10</span>
            </button>
            <button
              onClick={() => setIsPlaying(!isPlaying)}
              className="p-4 rounded-full bg-[#FF8C32] hover:bg-[#ff9a4a] hover:scale-105 text-[#101112] transition-all flex items-center justify-center shadow-lg shadow-[#FF8C32]/20 active:scale-95 cursor-pointer"
              title={isPlaying ? "Pause" : "Play"}
              id="rsvp-play-pause-btn"
            >
              {isPlaying ? <Pause className="w-6 h-6 fill-[#101112]" /> : <Play className="w-6 h-6 fill-[#101112]" />}
            </button>
            <button
              onClick={handleStepForward}
              className="p-2.5 rounded-lg bg-[#151618] hover:bg-[#292B2E] text-[#A0A0A0] hover:text-[#F1F1F1] transition-all border border-white/[0.08] flex items-center gap-1 cursor-pointer"
              title="Fast Forward 10 words"
              id="rsvp-forward-10-btn"
            >
              <span className="text-[10px] font-mono font-bold tabular-nums">+10</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Speed settings (WPM) */}
          <div className="flex items-center gap-3 bg-[#18191B] px-4 py-2.5 rounded-xl border border-white/[0.07] w-full sm:w-auto">
            <Sliders className="w-4 h-4 text-[#FF8C32] shrink-0" />
            <div className="flex-1 sm:w-36 space-y-1">
              <div className="flex justify-between text-[10px] font-mono text-[#A0A0A0]">
                <span>Speed</span>
                <span className="font-bold text-[#FF8C32] tabular-nums">{wpm} WPM</span>
              </div>
              <input
                type="range"
                min="100"
                max="800"
                step="25"
                value={wpm}
                onChange={(e) => setWpm(Number(e.target.value))}
                className="w-full accent-[#FF8C32] h-1 bg-[#292B2E] rounded-lg cursor-pointer"
                id="rsvp-wpm-slider"
              />
            </div>
          </div>

        </div>

      </div>
    </div>
  );
}
