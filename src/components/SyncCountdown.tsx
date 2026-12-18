import { useEffect, useState } from "react";

/* R7.7: per-second countdown isolated from App state. Ticking here re-renders
 * only this label instead of the whole workspace tree every second; the
 * actual background check cadence stays in App (30 s interval). */
interface SyncCountdownProps {
  isAutoChecking: boolean;
  /** Bumped by App whenever a background check completes, resetting the display. */
  checkEpoch: number;
  intervalSeconds?: number;
}

export default function SyncCountdown({ isAutoChecking, checkEpoch, intervalSeconds = 30 }: SyncCountdownProps) {
  const [secondsLeft, setSecondsLeft] = useState(intervalSeconds);

  useEffect(() => {
    setSecondsLeft(intervalSeconds);
  }, [checkEpoch, intervalSeconds]);

  useEffect(() => {
    if (isAutoChecking) return;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => (prev <= 1 ? intervalSeconds : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [isAutoChecking, intervalSeconds]);

  return (
    <span className="tabular-nums" data-sync-countdown>
      {secondsLeft}s
    </span>
  );
}
