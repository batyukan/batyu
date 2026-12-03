// PvE on the server: loading a player's zones and fighting a zone's next fight.

import type { PrismaClient } from "@prisma/client";
import type { ScaleTops } from "../scoring/cardScore";
import { GameError } from "./economy";
import {
  eligible,
  FIGHTS_PER_ZONE,
  fightFor,
  fightReward,
  type TeamCard,
  TEAM_SIZE,
  teamScore,
  ZONE_CLEAR_BONUS,
  zoneById,
} from "./pve";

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
  role: c.role,
  faction: c.faction,
  ruleset: c.ruleset,
  region: c.region,
  ghost: !!c.missingSince,
});

export async function fightZone(db: PrismaClient, userId: number, zoneId: string, characterIds: number[]) {
  const zone = zoneById(zoneId);
  if (!zone) throw new GameError("That zone doesn't exist.");
  const ids = [...new Set(characterIds)].filter((n) => Number.isInteger(n));
  if (ids.length !== TEAM_SIZE) throw new GameError(`Pick ${TEAM_SIZE} different cards.`);

  const tops = await loadTops(db);
  return db.$transaction(async (tx) => {
    const progress = await tx.pveProgress.upsert({
      where: { userId_zone: { userId, zone: zone.id } },
      create: { userId, zone: zone.id },
      update: {},
    });
    if (progress.wins >= FIGHTS_PER_ZONE) throw new GameError(`You've already cleared ${zone.name}.`);
    const fight = fightFor(zone, progress.wins + 1);

    const owned = await tx.collectedCard.findMany({
      where: { userId, characterId: { in: ids } },
      include: { character: true },
    });
    if (owned.length !== TEAM_SIZE) throw new GameError("You can only send cards from your collection.");
    if (owned.some((c) => !eligible(zone, c.character)))
      throw new GameError(`Every card must be level ${zone.min} to ${zone.max} for ${zone.name}.`);

    const result = teamScore(owned.map((c) => toTeamCard(c.character)), fight, tops);
    const won = result.missing.length === 0 && result.total >= fight.target;
    let reward = 0;
    if (won) {
      // Only counts if nobody else won this same fight in the meantime (a double click).
      const moved = await tx.pveProgress.updateMany({
        where: { id: progress.id, wins: progress.wins },
        data: { wins: { increment: 1 } },
      });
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
