import { useState, useEffect, useRef } from "react";
import { Play, Pause, Square, Volume2, Sliders, Info, VolumeX } from "lucide-react";
import { ReadingTheme } from "../types";

interface AudioReaderProps {
  text: string;
  theme: ReadingTheme;
  onParagraphHighlight: (index: number | null) => void;
}

export default function AudioReader({ text, theme, onParagraphHighlight }: AudioReaderProps) {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedVoice, setSelectedVoice] = useState<string>("");
  const [isPlaying, setIsPlaying] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [rate, setRate] = useState(1.0); // speaking speed
  const [paragraphs, setParagraphs] = useState<string[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);

  const synthRef = useRef<SpeechSynthesis | null>(null);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);

  // Initialize synthesis & parse paragraphs on load
  useEffect(() => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      synthRef.current = window.speechSynthesis;
      
      const loadVoices = () => {
        const availableVoices = window.speechSynthesis.getVoices();
        setVoices(availableVoices);
        
        // Prefer Google US English or standard English voice as default
        const defaultVoice = availableVoices.find(v => v.lang.startsWith("en-US") && v.name.includes("Google")) || 
                             availableVoices.find(v => v.lang.startsWith("en")) || 
                             availableVoices[0];
        if (defaultVoice) {
          setSelectedVoice(defaultVoice.name);
        }
      };

      loadVoices();
      if (window.speechSynthesis.onvoiceschanged !== undefined) {
        window.speechSynthesis.onvoiceschanged = loadVoices;
      }
    }

    return () => {
      if (synthRef.current) {
        synthRef.current.cancel();
      }
    };
  }, []);

  // Parse text into readable paragraphs whenever text updates
  useEffect(() => {
    if (text) {
      // split by empty lines, filtering out titles or dividers roughly
      const parts = text
        .split(/\n\s*\n/)
        .map(p => p.trim())
        .filter(p => p.length > 0 && !p.startsWith("#") && !p.startsWith("---") && !p.startsWith("!"))
        .map(p => p.replace(/\[([^\]]+)\]\([^\)]+\)/g, "$1").replace(/[*_`]/g, "")); // strip links, bold, italics, code

      setParagraphs(parts);
      setCurrentIndex(0);
      setIsPlaying(false);
      setIsPaused(false);
      if (synthRef.current) {
        synthRef.current.cancel();
      }
    }
  }, [text]);

  // Clean-up on unmount
  useEffect(() => {
    return () => {
      if (synthRef.current) {
        synthRef.current.cancel();
      }
    };
  }, []);

  const handleSpeakParagraph = (index: number) => {
    if (!synthRef.current || paragraphs.length === 0) return;

    synthRef.current.cancel(); // cancel any active speaking

    const cleanParagraph = paragraphs[index];
    if (!cleanParagraph) return;

    const utterance = new SpeechSynthesisUtterance(cleanParagraph);
    
    // Assign selected voice
    if (selectedVoice) {
      const voice = voices.find(v => v.name === selectedVoice);
      if (voice) utterance.voice = voice;
    }

    utterance.rate = rate;
    utterance.pitch = 1.0;

    // Track active highlights
    utterance.onstart = () => {
      onParagraphHighlight(index);
    };

    utterance.onend = () => {
      onParagraphHighlight(null);
      if (index < paragraphs.length - 1) {
        const nextIdx = index + 1;
        setCurrentIndex(nextIdx);
        handleSpeakParagraph(nextIdx);
      } else {
        setIsPlaying(false);
        setIsPaused(false);
        setCurrentIndex(0);
      }
    };

    utterance.onerror = (e) => {
      console.error("Speech utterance error:", e);
      setIsPlaying(false);
      setIsPaused(false);
      onParagraphHighlight(null);
    };

    utteranceRef.current = utterance;
    synthRef.current.speak(utterance);
  };

  const handlePlay = () => {
    if (!synthRef.current || paragraphs.length === 0) return;

    if (isPaused) {
      synthRef.current.resume();
      setIsPlaying(true);
      setIsPaused(false);
      onParagraphHighlight(currentIndex);
    } else {
      setIsPlaying(true);
      setIsPaused(false);
      handleSpeakParagraph(currentIndex);
    }
  };

  const handlePause = () => {
    if (synthRef.current && isPlaying) {
      synthRef.current.pause();
      setIsPlaying(false);
      setIsPaused(true);
      onParagraphHighlight(null);
    }
  };

  const handleStop = () => {
    if (synthRef.current) {
      synthRef.current.cancel();
      setIsPlaying(false);
      setIsPaused(false);
      setCurrentIndex(0);
      onParagraphHighlight(null);
    }
  };

  if (paragraphs.length === 0) return null;

  return (
    <div className={`p-4 rounded-xl border border-white/10 bg-white/[0.03] backdrop-blur-md text-white ${theme.shadow} space-y-4 font-sans select-none`} id="audio-reader-controls">
      
      {/* Header */}
      <div className="flex items-center justify-between border-b border-white/5 pb-2.5">
        <div className="flex items-center gap-1.5 font-mono text-xs uppercase tracking-wider font-semibold text-amber-500">
          <Volume2 className="w-4 h-4 animate-pulse" />
          <span>Audio Reader (TTS)</span>
        </div>
        {isPlaying && (
          <span className="flex h-2 w-2 relative shrink-0">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-500"></span>
          </span>
        )}
      </div>

      {/* Controller Buttons */}
      <div className="flex items-center justify-center gap-3">
        <button
          onClick={handleStop}
          disabled={!isPlaying && !isPaused}
          className="p-2.5 rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 text-white disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer"
          title="Stop reading"
          id="btn-tts-stop"
        >
          <Square className="w-4 h-4 fill-white" />
        </button>

        {!isPlaying ? (
          <button
            onClick={handlePlay}
            className="p-3.5 rounded-full bg-amber-500 hover:bg-amber-600 hover:scale-105 text-black transition-all flex items-center justify-center shadow-lg shadow-amber-500/10 cursor-pointer"
            title="Start reading aloud"
            id="btn-tts-play"
          >
            <Play className="w-5 h-5 fill-black" />
          </button>
        ) : (
          <button
            onClick={handlePause}
            className="p-3.5 rounded-full bg-amber-500 hover:bg-amber-600 hover:scale-105 text-black transition-all flex items-center justify-center shadow-lg shadow-amber-500/10 cursor-pointer"
            title="Pause reading aloud"
            id="btn-tts-pause"
          >
            <Pause className="w-5 h-5 fill-black" />
          </button>
        )}
      </div>

      {/* Voice Selection & Speed slider */}
      <div className="space-y-3 pt-1">
        {/* Voice Select */}
        <div className="space-y-1">
          <label className="block font-mono text-[10px] uppercase tracking-wider opacity-60 font-semibold">🔊 Audio Voice Character</label>
          <select
            value={selectedVoice}
            onChange={(e) => {
              setSelectedVoice(e.target.value);
              if (isPlaying) {
                // restart with new voice
                setTimeout(() => handleSpeakParagraph(currentIndex), 100);
              }
            }}
            className="w-full text-xs py-1 px-1.5 rounded border bg-[#121212] border-white/10 text-white focus:outline-none focus:ring-1 focus:ring-amber-500"
            id="select-speech-voice"
          >
            {voices.length === 0 ? (
              <option value="">Loading system voices...</option>
            ) : (
              voices
                .filter(v => v.lang.startsWith("en") || v.lang.startsWith("es")) // English or Spanish
                .map((voice) => (
                  <option key={voice.name} value={voice.name} className="bg-[#121212]">
                    {voice.name} ({voice.lang})
                  </option>
                ))
            )}
          </select>
        </div>

        {/* Speed rate slider */}
        <div className="space-y-1">
          <div className="flex justify-between font-mono text-[10px] uppercase tracking-wider opacity-60 font-semibold">
            <span>🐢 Pace Speed</span>
            <span className="text-amber-500 font-bold">{rate.toFixed(1)}x</span>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="range"
              min="0.5"
              max="2.0"
              step="0.1"
              value={rate}
              onChange={(e) => {
                setRate(parseFloat(e.target.value));
                if (isPlaying) {
                  // restart with new rate
                  setTimeout(() => handleSpeakParagraph(currentIndex), 100);
                }
              }}
              className="w-full accent-amber-500 h-1 bg-white/10 rounded cursor-pointer"
              id="tts-speed-slider"
            />
          </div>
        </div>

        {/* Visual status indicators */}
        {isPlaying && (
          <div className="p-2 rounded bg-amber-500/5 border border-amber-500/10 text-[10px] leading-relaxed text-neutral-300">
            📖 Reading paragraph <span className="font-bold text-amber-400 font-mono">{currentIndex + 1}</span> of {paragraphs.length}.
          </div>
        )}
      </div>

    </div>
  );
}
