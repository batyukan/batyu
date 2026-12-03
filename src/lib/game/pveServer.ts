// PvE on the server: card rest (each card fights once a day), leveling zone fights and dungeon bosses.

import { Prisma, type PrismaClient } from "@prisma/client";
import type { ScaleTops } from "../scoring/cardScore";
import { bossFight, bossReward, dungeonById } from "./dungeons";
import { GameError, grantRandomCard } from "./economy";
import {
  eligible,
  type Fight,
  FIGHTS_PER_ZONE,
  fightFor,
  fightReward,
  type TeamCard,
  TEAM_SIZE,
  teamScore,
  ZONE_CLEAR_BONUS,
  zoneById,
} from "./pve";
import { utcDay, weekStart } from "./rules";

type Tx = Prisma.TransactionClient;

// The top values card scores scale against, saved by the daily refresh. Falls back to the
// current maximums if the refresh hasn't run yet.
export async function loadTops(db: PrismaClient): Promise<ScaleTops> {
  const rows = await db.setting.findMany({ where: { key: { startsWith: "top." } } });
  const saved = Object.fromEntries(rows.map((r) => [r.key.slice(4), Number(r.value)]));
  if (saved.gearScore && saved.honorableKills) {
    return { gearScore: saved.gearScore, itemLevel: saved.itemLevel ?? 0, honorableKills: saved.honorableKills };
  }
  const top = await db.character.aggregate({ _max: { gearScore: true, itemLevel: true, honorableKills: true } });
  return {
    gearScore: top._max.gearScore ?? 0,
    itemLevel: top._max.itemLevel ?? 0,
    honorableKills: top._max.honorableKills ?? 0,
  };
}

export const toTeamCard = (c: {
  id: number;
  level: number;
  itemLevel: number;
  gearScore: number;
  honorableKills: number;
  className: string;
  race: string;
  role: "TANK" | "HEALER" | "DPS" | null;
  faction: "ALLIANCE" | "HORDE";
  ruleset: string;
  region: string;
  missingSince?: Date | null;
}): TeamCard => ({
  id: c.id,
  level: c.level,
  itemLevel: c.itemLevel,
  gearScore: c.gearScore,
  honorableKills: c.honorableKills,
  className: c.className,
  race: c.race,
  role: c.role,
  faction: c.faction,
  ruleset: c.ruleset,
  region: c.region,
  ghost: !!c.missingSince,
});

// ---- Rest: each card fights once per UTC day ----

// The player's cards (character ids) that already fought today.
export async function restingToday(db: PrismaClient | Tx, userId: number, now = new Date()) {
  const rows = await db.cardRest.findMany({ where: { userId, day: utcDay(now) }, select: { characterId: true } });
  return new Set(rows.map((r) => r.characterId));
}

// Marks cards as having fought today. Fails, rolling the fight back, if any of them already did.
export async function restCards(tx: Tx, userId: number, ids: number[], activity: string, now = new Date()) {
  const day = utcDay(now);
  const tired = await tx.cardRest.count({ where: { userId, day, characterId: { in: ids } } });
  if (tired) throw new GameError("Some of those cards already fought today. Each card fights once a day.");
  try {
    await tx.cardRest.createMany({ data: ids.map((characterId) => ({ userId, characterId, day, activity })) });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      throw new GameError("Some of those cards already fought today. Each card fights once a day.");
    }
    throw e;
  }
}

// The player's own copies of these characters, with their data. Every id must be in the collection.
export async function ownedCharacters(tx: Tx, userId: number, ids: number[]) {
  const owned = await tx.collectedCard.findMany({ where: { userId, characterId: { in: ids } }, include: { character: true } });
  if (owned.length !== ids.length) throw new GameError("You can only send cards from your collection.");
  return owned.map((c) => c.character);
}

const cleanIds = (ids: number[]) => [...new Set(ids)].filter((n) => Number.isSafeInteger(n) && n > 0);

// Checks a 5-card team, rests it, and scores it against the fight.
async function fightWithTeam(
  tx: Tx,
  userId: number,
  characterIds: number[],
  fight: Fight,
  range: { min: number; max: number; name: string },
  activity: string,
  tops: ScaleTops,
) {
  const ids = cleanIds(characterIds);
  if (ids.length !== TEAM_SIZE) throw new GameError(`Pick ${TEAM_SIZE} different cards.`);
  const characters = await ownedCharacters(tx, userId, ids);
  if (characters.some((c) => !eligible(range, c))) {
    throw new GameError(`Every card must be level ${range.min} to ${range.max} for ${range.name}.`);
  }
  await restCards(tx, userId, ids, activity);
  const result = teamScore(characters.map(toTeamCard), fight, tops);
  const won = result.missing.length === 0 && result.total >= fight.target;
  return { ids, result, won };
}

// ---- Leveling zones ----

export async function fightZone(db: PrismaClient, userId: number, zoneId: string, characterIds: number[]) {
  const zone = zoneById(zoneId);
  if (!zone) throw new GameError("That zone doesn't exist.");
  const tops = await loadTops(db);
  return db.$transaction(async (tx) => {
    const progress = await tx.pveProgress.upsert({
      where: { userId_zone: { userId, zone: zone.id } },
      create: { userId, zone: zone.id },
      update: {},
    });
    if (progress.wins >= FIGHTS_PER_ZONE) throw new GameError(`You've already cleared ${zone.name}.`);
    const fight = fightFor(zone, progress.wins + 1);
    const { ids, result, won } = await fightWithTeam(tx, userId, characterIds, fight, zone, `zone:${zone.id}`, tops);

    let reward = 0;
    if (won) {
      // Only counts if nobody else won this same fight in the meantime (a double click).
      const moved = await tx.pveProgress.updateMany({ where: { id: progress.id, wins: progress.wins }, data: { wins: { increment: 1 } } });
      if (!moved.count) throw new GameError("That fight was just fought. Refresh the page.");
      reward = fightReward(zone) + (fight.number === FIGHTS_PER_ZONE ? ZONE_CLEAR_BONUS : 0);
      await tx.user.update({ where: { id: userId }, data: { silver: { increment: reward } } });
    }
    await tx.pveAttempt.create({
      data: { userId, zone: zone.id, fight: fight.number, characterIds: ids, score: result.total, target: fight.target, won, reward },
    });
    return { won, reward, fight: fight.number, score: result.total, target: fight.target, result };
  });
}

// ---- Dungeons ----

export async function dungeonKills(db: PrismaClient, userId: number, now = new Date()) {
  const runs = await db.dungeonRun.findMany({ where: { userId, week: weekStart(now) } });
  return new Map(runs.map((r) => [r.dungeon, r.kills]));
}

export async function fightDungeon(db: PrismaClient, userId: number, dungeonId: string, characterIds: number[], now = new Date()) {
  const dungeon = dungeonById(dungeonId);
  if (!dungeon) throw new GameError("That dungeon doesn't exist.");
  const tops = await loadTops(db);
  const week = weekStart(now);
  return db.$transaction(async (tx) => {
    const run = await tx.dungeonRun.upsert({
      where: { userId_dungeon_week: { userId, dungeon: dungeon.id, week } },
      create: { userId, dungeon: dungeon.id, week },
      update: {},
    });
    if (run.kills >= dungeon.bosses.length) throw new GameError(`You've cleared ${dungeon.name} this week. It resets on Monday.`);
    const fight = bossFight(dungeon, run.kills + 1);
    const { ids, result, won } = await fightWithTeam(tx, userId, characterIds, fight, dungeon, `dungeon:${dungeon.id}`, tops);

    let reward = 0;
    let loot: Awaited<ReturnType<typeof grantRandomCard>> | null = null;
    if (won) {
      const moved = await tx.dungeonRun.updateMany({
        where: { userId, dungeon: dungeon.id, week, kills: run.kills },
        data: { kills: { increment: 1 } },
      });
      if (!moved.count) throw new GameError("That boss was just fought. Refresh the page.");
      reward = bossReward(dungeon);
      await tx.user.update({ where: { id: userId }, data: { silver: { increment: reward } } });
      if (fight.number === dungeon.bosses.length) loot = await grantRandomCard(tx, userId);
    }
    await tx.pveAttempt.create({
      data: { userId, zone: `dungeon:${dungeon.id}`, fight: fight.number, characterIds: ids, score: result.total, target: fight.target, won, reward },
    });
    return {
      won,
      reward,
      fight: fight.number,
      score: result.total,
      target: fight.target,
      result,
      loot: loot && { name: `${loot.character.name}${loot.character.surname ? ` ${loot.character.surname}` : ""}`, serial: loot.serial },
    };
  });
}
