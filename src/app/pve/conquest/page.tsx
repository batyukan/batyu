// Conquest: pledge a side for the week, send cards to attack or defend capitals, and see the battles.

import { redirect } from "next/navigation";
import { PledgeButtons, SendCards } from "../../../components/site/ConquestControls";
import { LocalTime } from "../../../components/site/LocalTime";
import { PveTabs } from "../../../components/site/PveTabs";
import styles from "../../../components/site/site.module.css";
import { currentUser } from "../../../lib/auth/currentUser";
import { prisma } from "../../../lib/db";
import {
  ATTACK_REWARD,
  battleFront,
  CAPITALS,
  capitalById,
  conquestPoints,
  currentPledge,
  DEFENSE_REWARD,
  formatHold,
  POINTS_PER_SECOND,
  sideLabel,
} from "../../../lib/game/conquest";
import { loadTops, restingToday } from "../../../lib/game/pveServer";
import { formatCoins, utcDay, weekStart } from "../../../lib/game/rules";

export const metadata = { title: "Conquest · WoW Forever Cards" };
export const dynamic = "force-dynamic";

const fmt = (n: number) => Math.round(n).toLocaleString("en-US");

export default async function Conquest() {
  const user = await currentUser();
  if (!user) redirect("/");
  const now = new Date();
  const [side, front, cards, resting, tops, mine, recent, best, pledges] = await Promise.all([
    currentPledge(prisma, user.id, now),
    battleFront(prisma, now),
    prisma.collectedCard.findMany({ where: { userId: user.id }, include: { character: true } }),
    restingToday(prisma, user.id, now),
    loadTops(prisma),
    prisma.siegeCommit.findMany({ where: { userId: user.id, day: utcDay(now) }, orderBy: { id: "asc" } }),
    prisma.siegeResult.findMany({ orderBy: [{ day: "desc" }, { holdSeconds: "desc" }], take: 12 }),
    prisma.siegeResult.findMany({ where: { won: true }, orderBy: [{ holdSeconds: "desc" }, { day: "asc" }], take: 10 }),
    prisma.pledge.groupBy({ by: ["side"], where: { week: weekStart(now) }, _count: true }),
  ]);
  const ready = cards
    .filter((c) => !resting.has(c.characterId))
    .map((c) => ({
      id: c.characterId,
      name: `${c.character.name}${c.character.surname ? ` ${c.character.surname}` : ""}`,
      level: c.character.level,
      className: c.character.className,
      points: conquestPoints(c.character, tops),
    }))
    .sort((a, b) => b.points - a.points);
  const sideCount = (f: "ALLIANCE" | "HORDE") => pledges.find((p) => p.side === f)?._count ?? 0;

  return (
    <main className={`${styles.main} ${styles.wide}`}>
      <h1 className={styles.title}>PvE</h1>
      <PveTabs active="/pve/conquest" ready={ready.length} total={cards.length} />
      <p className={styles.lead}>
        Pledge to the Alliance or the Horde for the week, then send any number of your cards to attack the other side's
        capitals or defend your own. Every card adds its card score. Battles are decided each night at 00:00 UTC: if the
        attack beats the city's defense, every attacker earns {formatCoins(ATTACK_REWARD)} and the city is held for one
        second per {POINTS_PER_SECOND} points of difference. If the defense holds, every defender earns{" "}
        {formatCoins(DEFENSE_REWARD)}. This week: {sideCount("ALLIANCE")} for the Alliance, {sideCount("HORDE")} for the Horde.
      </p>

      <section className={styles.panel}>
        {side ? (
          <>
            <h2 className={styles.panelTitle}>You fight for the {sideLabel(side)} this week</h2>
            <p className={styles.muted} style={{ marginTop: -4 }}>
              You can switch sides on Monday. Cards you send use their one fight for today.
            </p>
            <SendCards
              targets={CAPITALS.map((c) => ({ id: c.id, name: c.name, attack: c.faction !== side })).sort(
                (a, b) => Number(b.attack) - Number(a.attack),
              )}
              cards={ready}
            />
            {mine.length > 0 && (
              <p className={styles.muted} style={{ marginTop: 12 }}>
                Sent today:{" "}
                {mine
                  .map((m) => `${m.characterIds.length} to ${m.attack ? "attack" : "defend"} ${capitalById(m.capital)?.name} (${fmt(m.points)} pts)`)
                  .join(", ")}
                .
              </p>
            )}
          </>
        ) : (
          <>
            <h2 className={styles.panelTitle}>Choose your side for this week</h2>
            <p className={styles.muted} style={{ marginTop: -4 }}>
              Any of your cards can fight for either side. The choice holds until Monday 00:00 UTC.
            </p>
            <PledgeButtons />
          </>
        )}
      </section>

      <h2 className={styles.sectionTitle} style={{ marginTop: 24 }}>Today's battles</h2>
      <div className={styles.capitalGrid}>
        {front.map((f) => {
          const sum = f.attack + f.defense;
          return (
            <div key={f.capital.id} className={styles.capital} data-faction={f.capital.faction}>
              <strong className={styles.zoneName}>{f.capital.name}</strong>
              <span className={styles.muted}>
                {sideLabel(f.capital.faction)} capital · own defense {fmt(f.capital.defense)}
              </span>
              <div className={styles.siegeBar} aria-hidden="true">
                <span style={{ width: `${(f.attack / sum) * 100}%` }} />
                <span style={{ width: `${(f.defense / sum) * 100}%` }} />
              </div>
              <span className={styles.zoneMeta}>
                <span>
                  Attack {fmt(f.attack)} ({f.attackers} {f.attackers === 1 ? "player" : "players"})
                </span>
                <span>
                  Defense {fmt(f.defense)} ({f.defenders})
                </span>
              </span>
              <span className={styles.muted}>
                {f.attack > f.defense
                  ? `Falling: would be held for ${formatHold(Math.floor((f.attack - f.defense) / POINTS_PER_SECOND))}`
                  : `Holding: attackers need ${fmt(f.defense - f.attack + 1)} more`}
              </span>
            </div>
          );
        })}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 24 }}>
        <section>
          <h2 className={styles.sectionTitle}>Longest holds</h2>
          <ul className={styles.board}>
            {best.length === 0 && <li className={styles.boardEmpty}>No capital has fallen yet.</li>}
            {best.map((r, i) => (
              <li key={r.id} className={styles.boardRow}>
                <span className={`${styles.rank} ${i < 3 ? styles.rankTop : ""}`}>{i + 1}</span>
                <span className={styles.boardName}>
                  {sideLabel(r.attackers)} held {capitalById(r.capital)?.name} for {formatHold(r.holdSeconds)}
                  <small>
                    <LocalTime iso={r.day.toISOString()} /> · {r.attackerCount} attackers, {fmt(r.attack)} vs {fmt(r.defense)}
                  </small>
                </span>
              </li>
            ))}
          </ul>
        </section>
        <section>
          <h2 className={styles.sectionTitle}>Recent battles</h2>
          <ul className={styles.board}>
            {recent.length === 0 && <li className={styles.boardEmpty}>The first battles are decided tonight at 00:00 UTC.</li>}
            {recent.map((r) => (
              <li key={r.id} className={styles.boardRow}>
                <span className={styles.boardName}>
                  {r.won
                    ? `${sideLabel(r.attackers)} held ${capitalById(r.capital)?.name} for ${formatHold(r.holdSeconds)}`
                    : `${capitalById(r.capital)?.name} held against the ${sideLabel(r.attackers)}`}
                  <small>
                    <LocalTime iso={r.day.toISOString()} /> · attack {fmt(r.attack)} vs defense {fmt(r.defense)}
                  </small>
                </span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </main>
  );
}
