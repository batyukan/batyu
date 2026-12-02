"use client";

// Opens a pack: the pack shakes and bursts, then the card flips in.

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { CardData } from "../card/card";
import { CharacterCard } from "../card/CharacterCard";
import styles from "./site.module.css";

type Result = { card: CardData; copies: number; silver: number };
type Phase = { name: "idle" } | { name: "opening" } | { name: "revealed"; result: Result };

const SHAKE_MS = 900;

export function PackOpener({ silver, cost }: { silver: number; cost: number }) {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>({ name: "idle" });
  const [balance, setBalance] = useState(silver);
  const [error, setError] = useState<string | null>(null);
  const affordable = balance >= cost;

  async function open() {
    if (phase.name === "opening" || !affordable) return;
    setError(null);
    setPhase({ name: "opening" });
    const started = Date.now();
    const res = await fetch("/api/packs/open", { method: "POST" });
    const body = (await res.json().catch(() => ({}))) as Partial<Result> & { error?: string };
    // Let the shake finish before the reveal.
    await new Promise((r) => setTimeout(r, Math.max(0, SHAKE_MS - (Date.now() - started))));
    if (!res.ok || !body.card) {
      setError(body.error ?? "Something went wrong.");
      setPhase({ name: "idle" });
      return;
    }
    setBalance(body.silver!);
    setPhase({ name: "revealed", result: body as Result });
    router.refresh();
  }

  if (phase.name === "revealed") {
    const { card, copies } = phase.result;
    return (
      <div className={styles.packStage}>
        <div className={styles.packResult}>
          <div className={styles.reveal}>
            <CharacterCard card={card} />
          </div>
          <p className={styles.muted} aria-live="polite">
            {copies > 1 ? `Duplicate · you now have ${copies} copies` : "New card for your collection"}
          </p>
          <div className={styles.packActions}>
            <button className={styles.button} onClick={() => setPhase({ name: "idle" })} disabled={!affordable}>
              {affordable ? `Open another (${cost} silver)` : `Not enough silver`}
            </button>
            <Link href="/collection" className={`${styles.button} ${styles.secondary}`}>
              View collection
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.packStage}>
      <div className={styles.packResult}>
        <button
          className={`${styles.pack} ${phase.name === "opening" ? styles.shaking : ""}`}
          onClick={open}
          disabled={!affordable && phase.name === "idle"}
          aria-label={`Open a pack for ${cost} silver`}
        >
          <span className={styles.packSeal} aria-hidden="true" />
          Card Pack
          <span className={styles.packCost}>{cost} silver · 1 card</span>
        </button>
        {phase.name === "idle" && (
          <p className={styles.muted}>{affordable ? "Click the pack to open it." : `You need ${cost} silver to open a pack.`}</p>
        )}
        {error && <p className={styles.muted} role="alert">{error}</p>}
      </div>
    </div>
  );
}
