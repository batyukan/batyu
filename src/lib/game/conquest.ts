// Conquest: each week a player pledges to the Alliance or the Horde. Every day they can send any
// number of their cards to any capital: to attack it if it belongs to the other side, or to defend
// it if it's their side's. Battles are decided once a day, after the UTC day ends: if the attack beats
// the city's own defense plus its defenders, every attacker earns ATTACK_REWARD and the attackers
// hold the city for (attack - defense) / 100 seconds, which goes on the leaderboard. If the defense
// holds, every defender earns DEFENSE_REWARD. Sending a card uses its one fight for the day.

import type { Faction, PrismaClient } from "@prisma/client";
import { cardScore, type ScaleTops } from "../scoring/cardScore";
import { GameError } from "./economy";
import { SYNERGY } from "./pve";
import { ownedCharacters, restCards } from "./pveServer";
import { utcDay, weekStart } from "./rules";

export type Capital = { id: string; name: string; faction: Faction; defense: number };

// defense: the city's own flat defense points, before any defenders.
export const CAPITALS: Capital[] = [
  { id: "stormwind", name: "Stormwind", faction: "ALLIANCE", defense: 20000 },
  { id: "ironforge", name: "Ironforge", faction: "ALLIANCE", defense: 18000 },
  { id: "darnassus", name: "Darnassus", faction: "ALLIANCE", defense: 15000 },
  { id: "orgrimmar", name: "Orgrimmar", faction: "HORDE", defense: 20000 },
  { id: "undercity", name: "Undercity", faction: "HORDE", defense: 18000 },
  { id: "thunder-bluff", name: "Thunder Bluff", faction: "HORDE", defense: 15000 },
];

export const capitalById = (id: string) => CAPITALS.find((c) => c.id === id);

export const ATTACK_REWARD = 1000;
export const DEFENSE_REWARD = 100;
// Each 100 points the attack wins by holds the city for one second.
export const POINTS_PER_SECOND = 100;

export const holdSeconds = (attack: number, defense: number) =>
  attack > defense ? Math.floor((attack - defense) / POINTS_PER_SECOND) : 0;

// What one card adds to a battle: its card score, a bit less for ghosts.
export const conquestPoints = (
  c: Parameters<typeof cardScore>[0] & { missingSince?: Date | null },
  tops: ScaleTops,
) => cardScore(c, tops) * (c.missingSince ? SYNERGY.ghostCard : 1);

export const sideLabel = (f: Faction) => (f === "ALLIANCE" ? "Alliance" : "Horde");

export function formatHold(seconds: number) {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (h) return `${h} ${h === 1 ? "hour" : "hours"} ${m} min`;
  if (m) return `${m} ${m === 1 ? "minute" : "minutes"}`;
  return `${s} ${s === 1 ? "second" : "seconds"}`;
}

export async function currentPledge(db: PrismaClient, userId: number, now = new Date()) {
  const p = await db.pledge.findUnique({ where: { userId_week: { userId, week: weekStart(now) } } });
  return p?.side ?? null;
}

// Pledges to a side for this week. Once chosen, it holds until Monday.
export async function pledge(db: PrismaClient, userId: number, side: Faction, now = new Date()) {
  if (side !== "ALLIANCE" && side !== "HORDE") throw new GameError("Pick the Alliance or the Horde.");
  const week = weekStart(now);
  const { count } = await db.pledge.createMany({ data: [{ userId, week, side }], skipDuplicates: true });
  if (!count) {
    const existing = await currentPledge(db, userId, now);
    if (existing !== side) throw new GameError(`You fight for the ${sideLabel(existing!)} this week. You can switch on Monday.`);
  }
  return side;
}

// Sends cards to a capital for today's battle.
export async function commitCards(
  db: PrismaClient,
  userId: number,
  capitalId: string,
  characterIds: number[],
  tops: ScaleTops,
  now = new Date(),
) {
  const capital = capitalById(capitalId);
  if (!capital) throw new GameError("That capital doesn't exist.");
  const ids = [...new Set(characterIds)].filter((n) => Number.isSafeInteger(n) && n > 0);
  if (!ids.length) throw new GameError("Pick at least one card.");
  const side = await currentPledge(db, userId, now);
  if (!side) throw new GameError("Pledge to the Alliance or the Horde first.");
  const attack = side !== capital.faction;
  return db.$transaction(async (tx) => {
    const characters = await ownedCharacters(tx, userId, ids);
    await restCards(tx, userId, ids, `conquest:${capital.id}`, now);
    const points = Math.round(characters.reduce((n, c) => n + conquestPoints(c, tops), 0) * 10) / 10;
    await tx.siegeCommit.create({ data: { userId, day: utcDay(now), capital: capital.id, attack, side, characterIds: ids, points } });
    return { attack, points, cards: ids.length };
  });
}

export type Front = { capital: Capital; attack: number; defense: number; attackers: number; defenders: number };

// Today's battle at every capital so far.
export async function battleFront(db: PrismaClient, now = new Date()): Promise<Front[]> {
  const rows = await db.siegeCommit.groupBy({
    by: ["capital", "attack"],
    where: { day: utcDay(now) },
    _sum: { points: true },
  });
  const players = await db.siegeCommit.findMany({
    where: { day: utcDay(now) },
    distinct: ["capital", "attack", "userId"],
    select: { capital: true, attack: true },
  });
  return CAPITALS.map((capital) => {
    const sum = (attack: boolean) => rows.find((r) => r.capital === capital.id && r.attack === attack)?._sum.points ?? 0;
    const count = (attack: boolean) => players.filter((p) => p.capital === capital.id && p.attack === attack).length;
    return {
      capital,
      attack: Math.round(sum(true)),
      defense: Math.round(capital.defense + sum(false)),
      attackers: count(true),
      defenders: count(false),
    };
  });
}

// Decides every finished day's battles that aren't decided yet, and pays the winners. Safe to run
// from many requests at once: each battle's result is written once, and only that write pays.
export async function resolveBattles(db: PrismaClient, now = new Date()) {
  const today = utcDay(now);
  const pending = await db.siegeCommit.findMany({
    where: { day: { lt: today } },
    distinct: ["day", "capital"],
    select: { day: true, capital: true },
  });
  if (!pending.length) return 0;
  const done = await db.siegeResult.findMany({
    where: { OR: pending.map((p) => ({ day: p.day, capital: p.capital })) },
    select: { day: true, capital: true },
  });
  const key = (p: { day: Date; capital: string }) => `${p.day.toISOString()}|${p.capital}`;
  const decided = new Set(done.map(key));
  let resolved = 0;
  for (const p of pending) {
    if (decided.has(key(p))) continue;
    const capital = capitalById(p.capital);
    if (!capital) continue;
    await db.$transaction(async (tx) => {
      const commits = await tx.siegeCommit.findMany({ where: { day: p.day, capital: p.capital } });
      const attackers = [...new Set(commits.filter((c) => c.attack).map((c) => c.userId))];
      const defenders = [...new Set(commits.filter((c) => !c.attack).map((c) => c.userId))];
      const attack = commits.filter((c) => c.attack).reduce((n, c) => n + c.points, 0);
      const defense = capital.defense + commits.filter((c) => !c.attack).reduce((n, c) => n + c.points, 0);
      const won = attackers.length > 0 && attack > defense;
      const { count } = await tx.siegeResult.createMany({
        data: [
          {
            capital: capital.id,
            day: p.day,
            attackers: capital.faction === "ALLIANCE" ? "HORDE" : "ALLIANCE",
            attack,
            defense,
            won,
            holdSeconds: won ? holdSeconds(attack, defense) : 0,
            attackerCount: attackers.length,
            defenderCount: defenders.length,
          },
        ],
        skipDuplicates: true,
      });
      if (!count) return;
      // Defenders are only paid when there was an attack to hold off.
      const paid = won ? attackers : attackers.length ? defenders : [];
      if (paid.length) {
        await tx.user.updateMany({ where: { id: { in: paid } }, data: { silver: { increment: won ? ATTACK_REWARD : DEFENSE_REWARD } } });
      }
      resolved++;
    });
  }
  return resolved;
}
