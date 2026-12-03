"use client";

// A date shown in the viewer's own time zone. The server renders the UTC date until the browser takes over.

import { useEffect, useState } from "react";

export function LocalTime({ iso, withTime = false }: { iso: string; withTime?: boolean }) {
  const date = new Date(iso);
  const options: Intl.DateTimeFormatOptions = withTime
    ? { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }
    : { day: "numeric", month: "short", year: "numeric" };
  const [text, setText] = useState(() => date.toLocaleString("en-GB", { ...options, timeZone: "UTC" }) + (withTime ? " UTC" : ""));
  useEffect(() => setText(date.toLocaleString("en-GB", options)), [iso]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <time dateTime={iso} suppressHydrationWarning>
      {text}
    </time>
  );
}
