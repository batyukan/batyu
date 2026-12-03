// Silver, packs, invites and starter cards. Every change to silver or cards happens in a
// single database statement or transaction, so double clicks can't claim twice or overspend.

import { randomInt } from "node:crypto";
import type { Prisma, PrismaClient, Region } from "@prisma/client";
import { NotFoundError } from "../blizzard/client";
import { syncCharacter } from "../characters";
import type { AccountCharacter } from "../auth/battlenet";
import {
  DAILY_SILVER,
  MAX_ACCOUNT_CHARACTERS,
  newReferralCode,
  PACK_COST,
  PACK_MIN_LEVEL,
  REFERRAL_REWARD,
  utcDay,
} from "./rules";

export class GameError extends Error {}

// Finds the player for a Battle.net account, creating them (and paying their inviter) on first login.
export async function findOrCreateUser(
  db: PrismaClient,
  account: { battlenetId: string; battletag: string; region: Region },
  referralCode: string | null,
) {
  const existing = await db.user.findUnique({ where: { battlenetId: account.battlenetId } });
  if (existing) {
    const user = await db.user.update({
      where: { id: existing.id },
      data: { battletag: account.battletag, region: account.region, lastLoginAt: new Date() },
    });
    return { user, isNew: false };
  }

  const inviter = referralCode ? await db.user.findUnique({ where: { referralCode } }) : null;
  for (let attempt = 0; ; attempt++) {
    try {
      const user = await db.$transaction(async (tx) => {
        const created = await tx.user.create({
          data: { ...account, referralCode: newReferralCode(), referredById: inviter?.id ?? null },
        });
        if (inviter) {
          await tx.user.update({ where: { id: inviter.id }, data: { silver: { increment: REFERRAL_REWARD } } });
        }
        return created;
      });
      return { user, isNew: true };
    } catch (e) {
      // A clashing invite code (very unlikely): try another one.
      if ((e as Prisma.PrismaClientKnownRequestError).code === "P2002" && attempt < 5) {
        const again = await db.user.findUnique({ where: { battlenetId: account.battlenetId } });
        if (again) return { user: again, isNew: false };
        continue;
      }
      throw e;
    }
  }
}

// Gives the player's own characters a starter card each, the first time we see they own them.
// Returns how many new starter cards they got.
export async function importAccountCharacters(
  db: PrismaClient,
  userId: number,
  region: Region,
  characters: AccountCharacter[],
): Promise<number> {
  let granted = 0;
  const list = [...characters].sort((a, b) => b.level - a.level).slice(0, MAX_ACCOUNT_CHARACTERS);
  for (const c of list) {
    let character = null;
    for (const slug of c.slugs) {
      try {
        character = (await syncCharacter(db, region, slug)).character ?? null;
        if (character) break;
      } catch (e) {
        if (!(e instanceof NotFoundError)) {
          console.error(`Couldn't import ${region}/${slug}:`, (e as Error).message);
          break;
        }
      }
    }
    if (!character) continue;
    if (character.ownerId === userId) continue;
    await db.$transaction([
      db.character.update({ where: { id: character.id }, data: { ownerId: userId } }),
      db.collectedCard.upsert({
        where: { userId_characterId: { userId, characterId: character.id } },
        create: { userId, characterId: character.id },
        update: { count: { increment: 1 } },
      }),
    ]);
    granted++;
  }
  return granted;
}

// Adds the daily silver if it hasn't been claimed today. Returns the new balance.
export async function claimDailySilver(db: PrismaClient, userId: number, now = new Date()) {
  const today = utcDay(now);
  const { count } = await db.user.updateMany({
    where: { id: userId, OR: [{ lastClaimDay: null }, { lastClaimDay: { lt: today } }] },
    data: { silver: { increment: DAILY_SILVER }, lastClaimDay: today },
  });
  if (!count) throw new GameError("You've already claimed today's silver.");
  const user = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { silver: true } });
  return user.silver;
}

const packPool: Prisma.CharacterWhereInput = { missingSince: null, level: { gte: PACK_MIN_LEVEL } };

// Takes PACK_COST silver and gives one random tracked character. Duplicates stack.
export async function openPack(db: PrismaClient, userId: number) {
  return db.$transaction(async (tx) => {
    const paid = await tx.user.updateMany({
      where: { id: userId, silver: { gte: PACK_COST } },
      data: { silver: { decrement: PACK_COST }, packsOpened: { increment: 1 } },
    });
    if (!paid.count) throw new GameError(`A pack costs ${PACK_COST} silver.`);

    const size = await tx.character.count({ where: packPool });
    if (!size) throw new GameError("There are no characters to draw yet.");
    const character = await tx.character.findFirstOrThrow({
      where: packPool,
      orderBy: { id: "asc" },
      skip: randomInt(size),
    });

    const card = await tx.collectedCard.upsert({
      where: { userId_characterId: { userId, characterId: character.id } },
      create: { userId, characterId: character.id },
      update: { count: { increment: 1 } },
    });
    await tx.packOpening.create({ data: { userId, characterId: character.id, cost: PACK_COST } });
    const { silver } = await tx.user.findUniqueOrThrow({ where: { id: userId }, select: { silver: true } });
    return { character, copies: card.count, silver };
  });
}

// Admin tools, for testing. Adds (or with a negative amount, takes away) silver; never below 0.
export async function adjustCoins(db: PrismaClient, userId: number, silver: number) {
  if (!Number.isSafeInteger(silver)) throw new GameError("That amount isn't a whole number.");
  return db.$transaction(async (tx) => {
    const user = await tx.user.findUniqueOrThrow({ where: { id: userId }, select: { silver: true } });
    const next = Math.max(0, user.silver + silver);
    await tx.user.update({ where: { id: userId }, data: { silver: next } });
    return next;
  });
}

// Admin tools: empties the player's collection and pack history, then gives back one starter
// card of each character they own, as on a first login.
export async function resetCollection(db: PrismaClient, userId: number) {
  return db.$transaction(async (tx) => {
    await tx.collectedCard.deleteMany({ where: { userId } });
    await tx.packOpening.deleteMany({ where: { userId } });
    // Listed copies are part of the collection too.
    await tx.listing.updateMany({ where: { sellerId: userId, status: "ACTIVE" }, data: { status: "CANCELLED", closedAt: new Date() } });
    // Open offers keep their held silver; they stay open.
    await tx.user.update({ where: { id: userId }, data: { packsOpened: 0 } });
    const own = await tx.character.findMany({ where: { ownerId: userId }, select: { id: true } });
    if (own.length) await tx.collectedCard.createMany({ data: own.map((c) => ({ userId, characterId: c.id })) });
    return own.length;
  });
}

// Admin tools: starts every PvE zone over.
export async function resetPve(db: PrismaClient, userId: number) {
  await db.$transaction([
    db.pveProgress.deleteMany({ where: { userId } }),
    db.pveAttempt.deleteMany({ where: { userId } }),
  ]);
}

// Admin tools: lets the daily claim be used again today.
export async function resetDailyClaim(db: PrismaClient, userId: number) {
  await db.user.update({ where: { id: userId }, data: { lastClaimDay: null } });
}
