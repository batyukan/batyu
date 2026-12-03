"use client";

// A pop-up over the current page. Closing it (button, Escape, or a click outside) goes back.

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import styles from "./site.module.css";

export function Modal({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && router.back();
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    box.current?.focus();
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [router]);

  return (
    <div className={styles.overlay} onMouseDown={(e) => e.target === e.currentTarget && router.back()}>
      <div className={styles.modal} role="dialog" aria-modal="true" tabIndex={-1} ref={box}>
        <button className={styles.modalClose} onClick={() => router.back()} aria-label="Close">
          ×
        </button>
        {children}
      </div>
    </div>
  );
}
