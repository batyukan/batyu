"use client";

// The "Invite" button in the header: opens a small panel with the player's invite link.

import { useEffect, useRef, useState } from "react";
import { CopyInvite } from "./CopyInvite";
import styles from "./site.module.css";

export function HeaderInvite({ url, reward, invited }: { url: string; reward: string; invited: number }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  return (
    <div className={styles.inviteMenu} ref={box}>
      <button className={`${styles.navLink} ${styles.navButton}`} onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        Invite friends
      </button>
      {open && (
        <div className={styles.invitePopover} role="dialog" aria-label="Invite friends">
          <strong className={styles.panelTitle} style={{ fontSize: 16 }}>Invite friends</strong>
          <p className={styles.muted}>
            You get {reward} for each friend who joins with your link.
            {invited > 0 && ` ${invited} ${invited === 1 ? "friend has" : "friends have"} joined so far.`}
          </p>
          <CopyInvite url={url} />
        </div>
      )}
    </div>
  );
}
