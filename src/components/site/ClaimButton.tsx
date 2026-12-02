"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import styles from "./site.module.css";

export function ClaimButton({ canClaim, amount, nextClaimAt }: { canClaim: boolean; amount: number; nextClaimAt: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function claim() {
    setBusy(true);
    setError(null);
    const res = await fetch("/api/silver/claim", { method: "POST" });
    if (!res.ok) setError(((await res.json().catch(() => ({}))) as { error?: string }).error ?? "Something went wrong.");
    setBusy(false);
    router.refresh();
  }

  if (!canClaim) {
    const hours = Math.max(1, Math.ceil((new Date(nextClaimAt).getTime() - Date.now()) / 3_600_000));
    return (
      <button className={`${styles.button} ${styles.secondary}`} disabled>
        Claimed today · next in {hours} {hours === 1 ? "hour" : "hours"}
      </button>
    );
  }
  return (
    <>
      <button className={styles.button} onClick={claim} disabled={busy}>
        {busy ? "Claiming…" : `Claim ${amount} silver`}
      </button>
      {error && <p className={styles.muted}>{error}</p>}
    </>
  );
}
