"use client";

// Picks 5 cards for the next PvE fight, shows the team score live, and sends the team in.

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { cardPoints, type Fight, fightBonuses, type TeamCard, TEAM_SIZE, teamScore } from "../../lib/game/pve";
import { formatCoins } from "../../lib/game/rules";
import type { ScaleTops } from "../../lib/scoring/cardScore";
import { type CardData, CLASS_COLOR } from "../card/card";
import { CharacterCard } from "../card/CharacterCard";
import styles from "./site.module.css";

// resting: the card already fought today.
type Entry = { card: CardData; team: TeamCard; resting?: boolean };
type Outcome =
  | { won: boolean; reward: number; score: number; target: number; loot?: { name: string; serial: number | null } | null }
  | { error: string };

const ROLE_LABEL = { TANK: "Tank", HEALER: "Healer", DPS: "DPS" } as const;

// target: where the team is sent, such as { url: "/api/pve/fight", body: { zone: "westfall" } }.
export function TeamPicker({
  target,
  fight,
  tops,
  cards,
}: {
  target: { url: string; body: Record<string, string> };
  fight: Fight;
  tops: ScaleTops;
  cards: Entry[];
}) {
  const router = useRouter();
  const [picked, setPicked] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);

  const points = useMemo(
    () => new Map(cards.map((e) => [e.team.id, Math.round(cardPoints(e.team, fight, tops) * 10) / 10])),
    [cards, fight, tops],
  );
  // Rested cards last; the rest best first.
  const sorted = useMemo(
    () => [...cards].sort((a, b) => Number(!!a.resting) - Number(!!b.resting) || points.get(b.team.id)! - points.get(a.team.id)!),
    [cards, points],
  );
  const ready = sorted.filter((e) => !e.resting);
  const team = picked.map((id) => cards.find((e) => e.team.id === id)!).filter(Boolean);
  const result = teamScore(
    team.map((e) => e.team),
    fight,
    tops,
  );
  const complete = team.length === TEAM_SIZE && result.missing.length === 0;
  const winning = complete && result.total >= fight.target;

  function toggle(id: number) {
    setOutcome(null);
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length < TEAM_SIZE ? [...p, id] : p));
  }

  // A quick suggestion: the highest-scoring cards, tried with all cards, each faction alone and ghosts alone,
  // making room for a tank and healer when the fight needs them. Keeps whichever scores best.
  function suggest() {
    setOutcome(null);
    const candidates = [
      ready,
      ...(["ALLIANCE", "HORDE"] as const).map((f) => ready.filter((e) => e.team.faction === f)),
      ready.filter((e) => e.team.ghost),
      ...(["ALLIANCE", "HORDE"] as const).map((f) => ready.filter((e) => e.team.ghost && e.team.faction === f)),
    ];
    let best: { ids: number[]; total: number } | null = null;
    for (const pool of candidates) {
      if (pool.length < TEAM_SIZE) continue;
      const ids: number[] = [];
      for (const role of fight.needs) {
        const e = pool.find((x) => x.team.role === role && !ids.includes(x.team.id));
        if (e) ids.push(e.team.id);
      }
      for (const e of pool) if (ids.length < TEAM_SIZE && !ids.includes(e.team.id)) ids.push(e.team.id);
      const total = teamScore(
        ids.map((id) => pool.find((e) => e.team.id === id)!.team),
        fight,
        tops,
      ).total;
      if (!best || total > best.total) best = { ids, total };
    }
    if (best) setPicked(best.ids);
  }

  async function go() {
    setBusy(true);
    setOutcome(null);
    const res = await fetch(target.url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...target.body, characterIds: picked }),
    }).catch(() => null);
    const body = ((await res?.json().catch(() => null)) ?? {}) as Outcome & { error?: string };
    setOutcome(!res?.ok || body.error ? { error: body.error ?? "Something went wrong." } : body);
    setBusy(false);
    if (res?.ok) {
      setPicked([]);
      router.refresh();
    }
  }

  if (cards.length < TEAM_SIZE) {
    return (
      <div className={styles.notice}>
        You have {cards.length} {cards.length === 1 ? "card" : "cards"} in this level range and need {TEAM_SIZE}. Open more
        packs, or try somewhere else.
      </div>
    );
  }
  const bonuses = fightBonuses(fight);

  const pct = Math.min(100, (result.total / fight.target) * 100);

  return (
    <section className={styles.panel}>
      <div className={styles.teamHead}>
        <div>
          <h2 className={styles.panelTitle}>
            {fight.name}: reach {fight.target}
          </h2>
          <div className={styles.bonusList}>
            {bonuses.length ? bonuses.map((b) => <span key={b} className={styles.bonus}>{b}</span>) : <span className={styles.muted}>No special rules</span>}
          </div>
        </div>
        <div className={styles.packActions}>
          <button className={`${styles.button} ${styles.secondary}`} onClick={suggest}>
            Suggest a team
          </button>
          <button className={`${styles.button} ${styles.secondary}`} onClick={() => setPicked([])} disabled={!picked.length}>
            Clear
          </button>
          <button className={styles.button} onClick={go} disabled={!complete || busy}>
            {busy ? "Fighting…" : "Fight!"}
          </button>
        </div>
      </div>

      <div className={styles.teamSlots}>
        {Array.from({ length: TEAM_SIZE }, (_, i) => {
          const e = team[i];
          return e ? (
            <button key={i} className={styles.teamSlot} onClick={() => toggle(e.team.id)} title="Remove from team">
              <span style={{ color: CLASS_COLOR[e.card.className] }}>{e.card.name}</span>
              <small>
                {e.card.level} {e.card.className} · {ROLE_LABEL[e.team.role ?? "DPS"]}
              </small>
              <b>{points.get(e.team.id)}</b>
            </button>
          ) : (
            <span key={i} className={`${styles.teamSlot} ${styles.teamSlotEmpty}`}>
              Empty slot
            </span>
          );
        })}
      </div>

      <div className={styles.scoreBar} aria-hidden="true">
        <span className={winning ? styles.scoreWin : ""} style={{ width: `${pct}%` }} />
      </div>
      <p className={styles.muted}>
        Cards {result.base}
        {result.synergies.map((s) => (
          <span key={s.label} className={s.times < 1 ? styles.synergyBad : styles.synergyGood}>
            {" "}
            × {s.times} {s.label}
          </span>
        ))}{" "}
        = <strong style={{ color: "#f3ebe1" }}>{result.total}</strong> of {fight.target}
        {result.missing.length > 0 && <> · Needs {result.missing.join(" and ")}</>}
      </p>

      {outcome && (
        <div
          className={`${styles.notice} ${"error" in outcome || !outcome.won ? styles.error : ""} ${styles.outcome}`}
          role="status"
        >
          {"error" in outcome
            ? outcome.error
            : outcome.won
              ? `Victory! ${outcome.score} beat ${outcome.target}. You earned ${formatCoins(outcome.reward)}.${
                  outcome.loot ? ` Loot: a card of ${outcome.loot.name}${outcome.loot.serial ? `, numbered foil #${outcome.loot.serial}!` : "!"}` : ""
                }`
              : `Defeat. ${outcome.score} of ${outcome.target}. Those cards rest until tomorrow; try others or better synergies.`}
        </div>
      )}

      <p className={styles.muted}>
        Your cards in this level range, best first. The number is what each card adds under this fight's rules. Each card
        fights once a day, win or lose; {sorted.length - ready.length} of yours are resting until tomorrow (00:00 UTC).
      </p>
      <div className={styles.collectionBox}>
        <div className={styles.cards}>
          {sorted.map((e) => {
            const on = picked.includes(e.team.id);
            return (
              <button
                key={e.team.id}
                className={`${styles.pickCard} ${styles.fluidSlot} ${on ? styles.picked : ""} ${e.resting ? styles.resting : ""}`}
                onClick={() => toggle(e.team.id)}
                aria-pressed={on}
                disabled={e.resting}
                title={e.resting ? "Already fought today" : undefined}
              >
                <span className={styles.count}>{e.resting ? "Resting" : points.get(e.team.id)}</span>
                <CharacterCard card={e.card} />
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
