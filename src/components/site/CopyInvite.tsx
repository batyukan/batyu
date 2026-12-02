"use client";

import { useState } from "react";
import styles from "./site.module.css";

export function CopyInvite({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className={styles.inviteRow}>
      <input className={styles.inviteInput} value={url} readOnly onFocus={(e) => e.currentTarget.select()} aria-label="Your invite link" />
      <button
        className={`${styles.button} ${styles.secondary}`}
        onClick={async () => {
          await navigator.clipboard?.writeText(url).catch(() => {});
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        }}
      >
        {copied ? "Copied" : "Copy"}
      </button>
    </div>
  );
}
