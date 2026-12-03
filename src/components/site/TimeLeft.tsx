"use client";

// How long until an auction or listing ends ("3h 12m left"), ticking every 30 seconds.

import { useEffect, useState } from "react";

export function formatLeft(ms: number) {
  if (ms <= 0) return "Ending…";
  const m = Math.ceil(ms / 60000);
  const d = Math.floor(m / 1440);
  const h = Math.floor((m % 1440) / 60);
  const min = m % 60;
  if (d > 0) return `${d}d ${h}h left`;
  if (h > 0) return `${h}h ${min}m left`;
  return `${min}m left`;
}

export function TimeLeft({ iso, now }: { iso: string; now: number }) {
  const end = new Date(iso).getTime();
  const [text, setText] = useState(() => formatLeft(end - now));
  useEffect(() => {
    const tick = () => setText(formatLeft(end - Date.now()));
    tick();
    const t = setInterval(tick, 30000);
    return () => clearInterval(t);
  }, [end]);
  return (
    <time dateTime={iso} suppressHydrationWarning>
      {text}
    </time>
  );
}
