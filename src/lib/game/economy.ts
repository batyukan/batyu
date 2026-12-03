// Silver, packs, invites and starter cards. Every change to silver or cards happens in a
// single database statement or transaction, so double clicks can't claim twice or overspend.

import { randomInt } from "node:crypto";
import type { Prisma, PrismaClient, Region } from "@prisma/client";
import { NotFoundError } from "../blizzard/client";
import { claimPackSerial, grantOwnerSerial } from "./numbered";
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
  const granted: number[] = [];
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
    const characterId = character.id;
    await db.$transaction(async (tx) => {
      await tx.character.update({ where: { id: characterId }, data: { ownerId: userId } });
      await tx.collectedCard.upsert({
        where: { userId_characterId: { userId, characterId } },
        create: { userId, characterId },
        update: { count: { increment: 1 } },
      });
      // The starter card is copy #1 of their own character.
      await grantOwnerSerial(tx, userId, characterId);
    });
    granted.push(characterId);
  }
  // The cards are theirs already; welcome packs let them reveal them like a pack opening.
  if (granted.length) await db.user.update({ where: { id: userId }, data: { welcomePacks: { push: granted } } });
  return granted.length;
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

// Gives one random tracked character from the pack pool (and a numbered copy if one is still free).
// Duplicates stack. Used by packs and by dungeon loot.
export async function grantRandomCard(tx: Prisma.TransactionClient, userId: number) {
  const size = await tx.character.count({ where: packPool });
  if (!size) throw new GameError("There are no characters to draw yet.");
  const character = await tx.character.findFirstOrThrow({ where: packPool, orderBy: { id: "asc" }, skip: randomInt(size) });
  const card = await tx.collectedCard.upsert({
    where: { userId_characterId: { userId, characterId: character.id } },
    create: { userId, characterId: character.id },
    update: { count: { increment: 1 } },
  });
  const serial = await claimPackSerial(tx, userId, character.id);
  return { character, copies: card.count, serial };
}

// Takes PACK_COST silver and gives one random tracked character.
export async function openPack(db: PrismaClient, userId: number) {
  return db.$transaction(async (tx) => {
    const paid = await tx.user.updateMany({
      where: { id: userId, silver: { gte: PACK_COST } },
      data: { silver: { decrement: PACK_COST }, packsOpened: { increment: 1 } },
    });
    if (!paid.count) throw new GameError(`A pack costs ${PACK_COST} silver.`);
    const { character, copies, serial } = await grantRandomCard(tx, userId);
    await tx.packOpening.create({ data: { userId, characterId: character.id, cost: PACK_COST } });
    const { silver } = await tx.user.findUniqueOrThrow({ where: { id: userId }, select: { silver: true } });
    return { character, copies, serial, silver };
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
    // Their numbered copies, listed ones included, are freed for others to pull.
    const listedNumbered = await tx.listing.findMany({
      where: { sellerId: userId, status: "ACTIVE", serial: { not: null } },
      select: { characterId: true, serial: true },
    });
    await tx.numberedCard.deleteMany({
      where: { OR: [{ userId }, ...listedNumbered.map((l) => ({ characterId: l.characterId, serial: l.serial!, userId: null }))] },
    });
    // Listed copies are part of the collection too. Bids held on their auctions go back to the bidders.
    const bidOn = await tx.listing.findMany({
      where: { sellerId: userId, status: "ACTIVE", highBidderId: { not: null } },
      select: { highBidderId: true, highBid: true },
    });
    for (const b of bidOn) {
      await tx.user.update({ where: { id: b.highBidderId! }, data: { silver: { increment: b.highBid ?? 0 } } });
    }
    await tx.listing.updateMany({ where: { sellerId: userId, status: "ACTIVE" }, data: { status: "CANCELLED", closedAt: new Date() } });
    // Open offers keep their held silver; they stay open.
    const own = await tx.character.findMany({ where: { ownerId: userId }, select: { id: true }, orderBy: { level: "desc" } });
    await tx.user.update({ where: { id: userId }, data: { packsOpened: 0, welcomePacks: own.map((c) => c.id) } });
    if (own.length) await tx.collectedCard.createMany({ data: own.map((c) => ({ userId, characterId: c.id })) });
    for (const c of own) await grantOwnerSerial(tx, userId, c.id);
    return own.length;
  });
}

// Reveals the next welcome pack: one of the player's own characters, already in their collection.
export async function openWelcomePack(db: PrismaClient, userId: number) {
  return db.$transaction(async (tx) => {
    const user = await tx.user.findUniqueOrThrow({ where: { id: userId }, select: { welcomePacks: true, silver: true } });
    const [characterId, ...rest] = user.welcomePacks;
    if (characterId === undefined) throw new GameError("You've opened all your welcome packs.");
    // Only if nothing else opened one meanwhile, so a double click can't reveal the same pack twice.
    const { count } = await tx.user.updateMany({
      where: { id: userId, welcomePacks: { equals: user.welcomePacks } },
      data: { welcomePacks: rest },
    });
    if (!count) throw new GameError("That pack was just opened. Try the next one.");
    const character = await tx.character.findUniqueOrThrow({ where: { id: characterId } });
    const [card, numbered] = await Promise.all([
      tx.collectedCard.findUnique({ where: { userId_characterId: { userId, characterId } } }),
      tx.numberedCard.findFirst({ where: { userId, characterId }, orderBy: { serial: "asc" } }),
    ]);
    return { character, copies: card?.count ?? 1, serial: numbered?.serial ?? null, silver: user.silver };
  });
}

// Admin tools: starts every PvE zone over.
export async function resetPve(db: PrismaClient, userId: number) {
  await db.$transaction([
    db.pveProgress.deleteMany({ where: { userId } }),
    db.pveAttempt.deleteMany({ where: { userId } }),
    db.dungeonRun.deleteMany({ where: { userId } }),
    db.cardRest.deleteMany({ where: { userId } }),
    db.pledge.deleteMany({ where: { userId } }),
    db.siegeCommit.deleteMany({ where: { userId } }),
  ]);
}

// Admin tools: lets the daily claim be used again today.
export async function resetDailyClaim(db: PrismaClient, userId: number) {
  await db.user.update({ where: { id: userId }, data: { lastClaimDay: null } });
}
