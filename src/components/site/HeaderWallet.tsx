"use client";

// The wallet in the header: gold and silver, plus the daily claim button,
// or a live countdown to the next claim once today's is taken.

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Coins } from "./Coins";
import styles from "./site.module.css";

const pad = (n: number) => String(n).padStart(2, "0");

function countdown(ms: number) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
}

export function HeaderWallet({
  silver,
  canClaim,
  amount,
  nextClaimAt,
}: {
  silver: number;
  canClaim: boolean;
  amount: number;
  nextClaimAt: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState<number | null>(null);
  const target = new Date(nextClaimAt).getTime();

  useEffect(() => {
    if (canClaim) return;
    setNow(Date.now());
    const timer = setInterval(() => {
      const t = Date.now();
      setNow(t);
      // A new day: ask the server again, which brings the claim button back.
      if (t >= target) {
        clearInterval(timer);
        router.refresh();
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [canClaim, target, router]);

  async function claim() {
    setBusy(true);
    setError(null);
    const res = await fetch("/api/silver/claim", { method: "POST" });
    if (!res.ok) setError(((await res.json().catch(() => ({}))) as { error?: string }).error ?? "Something went wrong.");
    setBusy(false);
    router.refresh();
  }

  return (
    <div className={styles.wallet}>
      <span className={styles.balance}>
        <Coins silver={silver} />
      </span>
      {canClaim ? (
        <button className={styles.claim} onClick={claim} disabled={busy} title={error ?? "Claim your daily coins"}>
          {busy ? (
            "Claiming…"
          ) : (
            <>
              Claim <Coins silver={amount} />
            </>
          )}
        </button>
      ) : (
        <span className={styles.timer} title="Daily coins reset at midnight UTC" suppressHydrationWarning>
          <span className={styles.timerLabel}>Next claim in </span>
          {now === null ? "--:--:--" : countdown(target - now)}
        </span>
      )}
    </div>
  );
}
