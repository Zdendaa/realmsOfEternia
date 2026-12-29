import { useEffect, useState } from 'react';

/** Seconds left of a countdown that started at `since`, redrawn every second. */
export function useSecondsLeft(seconds: number, since: number) {
  const [now, setNow] = useState(since);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  return Math.max(0, Math.round(seconds - (now - since) / 1000));
}
