"use client";

// The pack table: a row of packs, each opened with its own click (or all at once).
// A pack shakes and bursts, then its card flips in where the pack was.

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { formatCoins } from "../../lib/game/rules";
import type { CardData } from "../card/card";
import { CharacterCard } from "../card/CharacterCard";
import styles from "./site.module.css";

type Result = { card: CardData; characterId: number; copies: number; silver: number };
type Slot = { state: "closed" } | { state: "opening" } | { state: "revealed"; result: Result } | { state: "failed"; error: string };

const SHAKE_MS = 900;
const OPEN_ALL_GAP_MS = 150;

const freshRow = (n: number): Slot[] => Array.from({ length: n }, () => ({ state: "closed" }));

export function PackOpener({ silver, cost, perRow }: { silver: number; cost: number; perRow: number }) {
  const router = useRouter();
  const [slots, setSlots] = useState<Slot[]>(() => freshRow(perRow));
  const [balance, setBalance] = useState(silver);
  // Packs paid for but not answered yet; their cost is held back from the balance.
  const pending = useRef(0);
  // Packs already clicked, so a fast double click can't open the same pack twice.
  const started = useRef(new Set<number>());
  const [inFlight, setInFlight] = useState(0);

  // The balance also changes outside this table (the daily claim in the header).
  useEffect(() => {
    if (pending.current === 0) setBalance(silver);
  }, [silver]);

  const spendable = balance - inFlight * cost;
  const closed = slots.filter((s) => s.state === "closed").length;
  const done = slots.every((s) => s.state === "revealed" || s.state === "failed");
  const canOpenAll = closed > 0 && spendable >= cost;

  const setSlot = (i: number, slot: Slot) => setSlots((all) => all.map((s, j) => (j === i ? slot : s)));

  async function open(i: number) {
    if (started.current.has(i) || balance - pending.current * cost < cost) return;
    started.current.add(i);
    pending.current++;
    setInFlight(pending.current);
    setSlot(i, { state: "opening" });
    const t0 = Date.now();
    const res = await fetch("/api/packs/open", { method: "POST" }).catch(() => null);
    const body = ((await res?.json().catch(() => ({}))) ?? {}) as Partial<Result> & { error?: string };
    // Let the shake finish before the reveal.
    await new Promise((r) => setTimeout(r, Math.max(0, SHAKE_MS - (Date.now() - t0))));
    pending.current--;
    setInFlight(pending.current);
    if (!res?.ok || !body.card) {
      setSlot(i, { state: "failed", error: body.error ?? "Something went wrong." });
    } else {
      setBalance((b) => Math.min(b, body.silver!));
      setSlot(i, { state: "revealed", result: body as Result });
    }
    // Update the header's balance once the last pack in flight has landed.
    if (pending.current === 0) router.refresh();
  }

  function openAll() {
    let budget = Math.floor(spendable / cost);
    let delay = 0;
    slots.forEach((s, i) => {
      if (s.state !== "closed" || budget <= 0) return;
      budget--;
      setTimeout(() => open(i), delay);
      delay += OPEN_ALL_GAP_MS;
    });
  }

  return (
    <div>
      <div className={styles.packBar}>
        <span className={styles.muted}>
          {spendable >= cost
            ? `You can open ${Math.floor(spendable / cost)} more ${Math.floor(spendable / cost) === 1 ? "pack" : "packs"}.`
            : `A pack costs ${formatCoins(cost)}. Claim your daily coins at the top.`}
        </span>
        <div className={styles.packActions}>
          {done ? (
            <button className={styles.button} onClick={() => {
                started.current.clear();
                setSlots(freshRow(perRow));
              }} disabled={spendable < cost}>
              Next {perRow} packs
            </button>
          ) : (
            <button className={styles.button} onClick={openAll} disabled={!canOpenAll}>
              Open all
            </button>
          )}
          <Link href="/collection" className={`${styles.button} ${styles.secondary}`}>
            View collection
          </Link>
        </div>
      </div>

      <div className={styles.packRow}>
        {slots.map((slot, i) => (
          <div key={i} className={styles.packSlot}>
            <PackSlot slot={slot} cost={cost} affordable={spendable >= cost} onOpen={() => open(i)} />
          </div>
        ))}
      </div>
    </div>
  );
}

function PackSlot({ slot, cost, affordable, onOpen }: { slot: Slot; cost: number; affordable: boolean; onOpen: () => void }) {
  if (slot.state === "revealed") {
    const { card, copies, characterId } = slot.result;
    return (
      <>
        <Link href={`/characters/${characterId}`} scroll={false} className={styles.reveal} title="See stats and market">
          <CharacterCard card={card} />
        </Link>
        <span className={`${styles.packNote} ${copies === 1 ? styles.packNew : ""}`} aria-live="polite">
          {copies > 1 ? `Duplicate · ×${copies}` : "New card!"}
        </span>
      </>
    );
  }
  if (slot.state === "failed") {
    return (
      <>
        <div className={styles.emptySlot}>{slot.error}</div>
        <span className={styles.packNote} />
      </>
    );
  }
  const opening = slot.state === "opening";
  return (
    <>
      <button
        className={`${styles.pack} ${opening ? styles.shaking : ""}`}
        onClick={onOpen}
        disabled={!opening && !affordable}
        aria-label={`Open a pack for ${formatCoins(cost)}`}
      >
        <span className={styles.packSeal} aria-hidden="true" />
        Card Pack
        <span className={styles.packCost}>{formatCoins(cost)}</span>
      </button>
      <span className={styles.packNote}>{opening ? "Opening…" : affordable ? "Click to open" : "Not enough coins"}</span>
    </>
  );
}
