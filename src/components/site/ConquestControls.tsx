"use client";

// Conquest controls: pledging a side for the week, and sending ready cards to a capital.

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { CLASS_COLOR } from "../card/card";
import styles from "./site.module.css";

async function post(body: object) {
  const res = await fetch("/api/pve/conquest", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  }).catch(() => null);
  const data = ((await res?.json().catch(() => null)) ?? {}) as { error?: string; points?: number; cards?: number; attack?: boolean };
  return res?.ok ? { ok: true as const, ...data } : { ok: false as const, error: data.error ?? "Something went wrong." };
}

export function PledgeButtons() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const choose = async (side: "ALLIANCE" | "HORDE") => {
    setBusy(true);
    const r = await post({ action: "pledge", side });
    setBusy(false);
    if (!r.ok) setError(r.error);
    router.refresh();
  };
  return (
    <div className={styles.packActions}>
      <button className={`${styles.button} ${styles.allianceButton}`} disabled={busy} onClick={() => choose("ALLIANCE")}>
        Fight for the Alliance
      </button>
      <button className={`${styles.button} ${styles.hordeButton}`} disabled={busy} onClick={() => choose("HORDE")}>
        Fight for the Horde
      </button>
      {error && <small role="alert">{error}</small>}
    </div>
  );
}

export type SendCard = { id: number; name: string; level: number; className: string; points: number };
export type SendTarget = { id: string; name: string; attack: boolean };

export function SendCards({ targets, cards }: { targets: SendTarget[]; cards: SendCard[] }) {
  const router = useRouter();
  const [capital, setCapital] = useState(targets[0]?.id ?? "");
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const total = useMemo(() => cards.filter((c) => picked.has(c.id)).reduce((n, c) => n + c.points, 0), [cards, picked]);
  const target = targets.find((t) => t.id === capital);

  const toggle = (id: number) =>
    setPicked((p) => {
      const n = new Set(p);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  async function send() {
    setBusy(true);
    const r = await post({ action: "send", capital, characterIds: [...picked] });
    setBusy(false);
    if (!r.ok) setMessage({ text: r.error, error: true });
    else {
      setMessage({ text: `Sent ${r.cards} ${r.cards === 1 ? "card" : "cards"} to ${r.attack ? "attack" : "defend"} ${target?.name}: +${Math.round(r.points ?? 0).toLocaleString("en-US")} points.` });
      setPicked(new Set());
      router.refresh();
    }
  }

  if (!cards.length) return <p className={styles.muted}>All your cards have fought today. Come back after 00:00 UTC.</p>;

  return (
    <div>
      <div className={styles.sendBar}>
        <label className={styles.field}>
          Send to
          <select className={styles.input} value={capital} onChange={(e) => setCapital(e.target.value)}>
            {targets.map((t) => (
              <option key={t.id} value={t.id}>
                {t.attack ? "Attack" : "Defend"} {t.name}
              </option>
            ))}
          </select>
        </label>
        <div className={styles.packActions}>
          <button className={`${styles.button} ${styles.secondary}`} onClick={() => setPicked(new Set(cards.map((c) => c.id)))}>
            Select all ({cards.length})
          </button>
          <button className={`${styles.button} ${styles.secondary}`} onClick={() => setPicked(new Set())} disabled={!picked.size}>
            Clear
          </button>
          <button className={styles.button} onClick={send} disabled={!picked.size || busy}>
            {busy ? "Sending…" : `${target?.attack ? "Attack" : "Defend"} with ${picked.size} (${Math.round(total).toLocaleString("en-US")} pts)`}
          </button>
        </div>
      </div>
      {message && (
        <div className={`${styles.notice} ${message.error ? styles.error : ""}`} role="status">
          {message.text}
        </div>
      )}
      <ul className={styles.sendList}>
        {cards.map((c) => (
          <li key={c.id}>
            <label>
              <input type="checkbox" checked={picked.has(c.id)} onChange={() => toggle(c.id)} />
              <span style={{ color: CLASS_COLOR[c.className] }}>{c.name}</span>
              <small className={styles.muted}>
                {c.level} {c.className}
              </small>
              <b>{Math.round(c.points)}</b>
            </label>
          </li>
        ))}
      </ul>
    </div>
  );
}
