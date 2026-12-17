import { useEffect, useState } from "react";
import { BookOpen, Clock, Flame, Award, BarChart2, CheckCircle2, Trophy } from "lucide-react";
import { ReadingTheme, ReadingStats } from "../types";

interface ReadingAnalyticsWidgetProps {
  theme: ReadingTheme;
  wordCount: number;
}

export default function ReadingAnalyticsWidget({ theme, wordCount }: ReadingAnalyticsWidgetProps) {
  const [stats, setStats] = useState<ReadingStats>({
    totalWordsRead: 0,
    focusSeconds: 0,
    streakDays: 0,
    lastReadDate: undefined,
  });

  // Load stats from localStorage
  useEffect(() => {
    const saved = localStorage.getItem("stylo_reading_analytics");
    if (saved) {
      try {
        const parsed = JSON.parse(saved) as ReadingStats;
        setStats(parsed);
      } catch (err) {
        console.error("Failed to parse reading stats:", err);
      }
    }
  }, []);

  // Update focus timer every 5 seconds while user is active on this page
  useEffect(() => {
    const timer = setInterval(() => {
      setStats(prev => {
        const updated = {
          ...prev,
          focusSeconds: prev.focusSeconds + 5,
        };
        localStorage.setItem("stylo_reading_analytics", JSON.stringify(updated));
        return updated;
      });
    }, 5000);

    return () => clearInterval(timer);
  }, []);

  // Trigger streak check on load
  useEffect(() => {
    setStats(prev => {
      const todayStr = new Date().toISOString().split("T")[0];
      let newStreak = prev.streakDays;

      if (!prev.lastReadDate) {
        newStreak = 1;
      } else {
        const lastRead = new Date(prev.lastReadDate);
        const today = new Date(todayStr);
        const diffTime = Math.abs(today.getTime() - lastRead.getTime());
        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

        if (diffDays === 1) {
          // Consecutive day
          newStreak = prev.streakDays + 1;
        } else if (diffDays > 1) {
          // Streak broken
          newStreak = 1;
        }
      }

      const updated = {
        ...prev,
        streakDays: newStreak,
        lastReadDate: todayStr,
      };
      localStorage.setItem("stylo_reading_analytics", JSON.stringify(updated));
      return updated;
    });
  }, []);

  // Format focus time
  const formatTime = (totalSeconds: number) => {
    if (totalSeconds < 60) return `${totalSeconds}s`;
    const mins = Math.floor(totalSeconds / 60);
    const hours = Math.floor(mins / 60);
    if (hours > 0) {
      return `${hours}h ${mins % 60}m`;
    }
    return `${mins}m`;
  };

  // Compute stats details
  const minutesRead = Math.round(stats.focusSeconds / 60);
  const wordsEstimated = stats.totalWordsRead || Math.round(minutesRead * 250); // Fallback: 250 WPM default

  // Daily target (e.g. 15 minutes of reading)
  const dailyTargetMinutes = 15;
  const progressPercent = Math.min(100, Math.round((minutesRead / dailyTargetMinutes) * 100));

  return (
    <div className={`glass-companion-card p-4 rounded-xl border border-white/[0.09] bg-[#202124]/80 text-[#F1F1F1] ${theme.shadow} space-y-4 font-sans select-none`} id="reading-analytics-panel">
      
      {/* Header */}
      <div className="flex items-center justify-between border-b border-white/[0.07] pb-2.5">
        <div className="flex items-center gap-1.5 font-mono text-xs uppercase tracking-wider font-semibold text-[#FF8C32]">
          <BarChart2 className="w-4 h-4" />
          <span>Cognitive Analytics</span>
        </div>
        <div className="flex items-center gap-1 text-[10px] font-mono text-[#A0A0A0]">
          <Clock className="w-3 h-3" />
          <span>Daily Stats</span>
        </div>
      </div>

      {/* Grid of Key Stats */}
      <div className="grid grid-cols-3 gap-2 text-center tabular-nums">
        {/* Streak */}
        <div className="bg-[#18191B] p-2 rounded-lg border border-white/[0.07] space-y-1">
          <div className="flex justify-center">
            <Flame className={`w-4 h-4 ${stats.streakDays > 0 ? "text-[#FF8C32]" : "text-[#585A60]"}`} />
          </div>
          <div className="text-sm font-bold font-mono text-[#FF8C32]">{stats.streakDays}</div>
          <div className="text-[9px] font-semibold text-[#A0A0A0] uppercase tracking-tight">Day Streak</div>
        </div>

        {/* Time Spent */}
        <div className="bg-[#18191B] p-2 rounded-lg border border-white/[0.07] space-y-1">
          <div className="flex justify-center">
            <Clock className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-sm font-bold font-mono text-emerald-300">{formatTime(stats.focusSeconds)}</div>
          <div className="text-[9px] font-semibold text-[#A0A0A0] uppercase tracking-tight">Time Read</div>
        </div>

        {/* Words Read */}
        <div className="bg-[#18191B] p-2 rounded-lg border border-white/[0.07] space-y-1">
          <div className="flex justify-center">
            <BookOpen className="w-4 h-4 text-[#F1F1F1]" />
          </div>
          <div className="text-sm font-bold font-mono text-[#F1F1F1]">{wordsEstimated.toLocaleString()}</div>
          <div className="text-[9px] font-semibold text-[#A0A0A0] uppercase tracking-tight">Words read</div>
        </div>
      </div>

      {/* Daily Progress Goal Ring/Bar */}
      <div className="space-y-2 p-3 bg-[#18191B] border border-white/[0.07] rounded-lg tabular-nums">
        <div className="flex justify-between items-center text-[10px] font-mono">
          <span className="text-[#A0A0A0] flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3 text-[#FF8C32]" />
            Daily Goal ({dailyTargetMinutes} mins)
          </span>
          <span className="font-semibold text-[#FF8C32]">{progressPercent}%</span>
        </div>
        <div className="w-full bg-white/[0.08] h-1.5 rounded-full overflow-hidden">
          <div 
            className="bg-[#FF8C32] h-full rounded-full transition-all duration-500"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
        <p className="text-[9px] text-[#A0A0A0] leading-relaxed italic">
          {progressPercent >= 100 
            ? "Daily focus target achieved! Fantastic reading habits." 
            : `Keep reading for ${Math.max(1, dailyTargetMinutes - minutesRead)} more minutes to complete your goal.`}
        </p>
      </div>

      {/* achievements list */}
      <div className="space-y-1.5">
        <div className="text-[10px] font-mono uppercase tracking-wider text-[#A0A0A0] flex items-center gap-1 font-semibold">
          <Award className="w-3 h-3" />
          <span>Active Badges</span>
        </div>
        <div className="space-y-1">
          <div className="flex items-center justify-between text-xs p-1.5 bg-[#18191B] border border-white/[0.07] rounded">
            <span className="text-[#F1F1F1] flex items-center gap-1.5"><Trophy className="w-3 h-3 text-[#FF8C32]" /> Deep Reader</span>
            <span className="text-[9px] font-mono text-[#A0A0A0]">Read 5,000+ words</span>
          </div>
          {stats.streakDays >= 3 && (
            <div className="flex items-center justify-between text-xs p-1.5 bg-[#18191B] border border-white/[0.07] rounded">
              <span className="text-[#F1F1F1] flex items-center gap-1.5"><Flame className="w-3 h-3 text-[#FF8C32]" /> Hyper Focus</span>
              <span className="text-[9px] font-mono text-[#A0A0A0]">3-Day reading streak</span>
            </div>
          )}
        </div>
      </div>

    </div>
  );
}
