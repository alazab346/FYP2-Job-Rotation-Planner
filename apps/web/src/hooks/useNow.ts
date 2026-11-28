import { useEffect, useState } from "react";

/** The current time, refreshed every `intervalMs` while `running` (for on-screen countdowns). */
export function useNow(running = true, intervalMs = 250) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(id);
  }, [running, intervalMs]);
  return now;
}
