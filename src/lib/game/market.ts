// The market: list a copy of a card for silver, cancel it, or buy someone else's.
// Every step is one transaction with guarded updates, so a card or a coin can't be spent twice.

import type { PrismaClient } from "@prisma/client";
import { GameError } from "./economy";
import { plainCopies } from "./numbered";
import { formatCoins, MAX_ACTIVE_LISTINGS, MAX_LISTING_PRICE, sellerPayout } from "./rules";

const checkId = (id: number) => {
  if (!Number.isSafeInteger(id) || id <= 0) throw new GameError("That card or listing doesn't exist.");
};

type Tx = Parameters<Parameters<PrismaClient["$transaction"]>[0]>[0];

// Takes one plain (unnumbered) copy out of a collection: numbered copies only leave when listed on their own.
async function takePlainCopy(tx: Tx, userId: number, characterId: number) {
  if ((await plainCopies(tx, userId, characterId)) < 1) {
    throw new GameError("You don't have a spare plain copy of that card. Numbered copies are sold on their own.");
  }
  const numbered = await tx.numberedCard.count({ where: { userId, characterId } });
  const taken = await tx.collectedCard.updateMany({
    where: { userId, characterId, count: { gte: numbered + 1 } },
    data: { count: { decrement: 1 } },
  });
  if (!taken.count) throw new GameError("You don't have a copy of that card.");
  await tx.collectedCard.deleteMany({ where: { userId, characterId, count: { lte: 0 } } });
}

// Lists a copy for sale: a plain copy, or with serial, that numbered copy.
export async function listCard(db: PrismaClient, userId: number, characterId: number, price: number, serial?: number) {
  checkId(characterId);
  if (serial !== undefined) checkId(serial);
  if (!Number.isInteger(price) || price < 1 || price > MAX_LISTING_PRICE) {
    throw new GameError(`Set a price between 1 silver and ${formatCoins(MAX_LISTING_PRICE)}.`);
  }
  return db.$transaction(async (tx) => {
    const active = await tx.listing.count({ where: { sellerId: userId, status: "ACTIVE" } });
    if (active >= MAX_ACTIVE_LISTINGS) throw new GameError(`You can have at most ${MAX_ACTIVE_LISTINGS} cards listed at once.`);

    if (serial === undefined) {
      await takePlainCopy(tx, userId, characterId);
    } else {
      // The numbered copy goes onto the market (no holder while listed), and leaves the collection count.
      const moved = await tx.numberedCard.updateMany({ where: { characterId, serial, userId }, data: { userId: null } });
      if (!moved.count) throw new GameError(`You don't have copy #${serial} of that card.`);
      await tx.collectedCard.updateMany({ where: { userId, characterId, count: { gte: 1 } }, data: { count: { decrement: 1 } } });
      await tx.collectedCard.deleteMany({ where: { userId, characterId, count: { lte: 0 } } });
    }

    return tx.listing.create({ data: { sellerId: userId, characterId, price, serial: serial ?? null } });
  });
}

// Puts a copy back into a collection, recreating the slot if the last copy had been listed.
// A numbered copy on the market also gets its new holder.
async function giveCard(tx: Tx, userId: number, characterId: number, serial: number | null = null) {
  await tx.collectedCard.upsert({
    where: { userId_characterId: { userId, characterId } },
    create: { userId, characterId },
    update: { count: { increment: 1 } },
  });
  if (serial !== null) {
    await tx.numberedCard.updateMany({ where: { characterId, serial, userId: null }, data: { userId, obtainedAt: new Date() } });
  }
}

export async function cancelListing(db: PrismaClient, userId: number, listingId: number) {
  checkId(listingId);
  return db.$transaction(async (tx) => {
    const closed = await tx.listing.updateMany({
      where: { id: listingId, sellerId: userId, status: "ACTIVE" },
      data: { status: "CANCELLED", closedAt: new Date() },
    });
    if (!closed.count) throw new GameError("That listing isn't active any more.");
    const listing = await tx.listing.findUniqueOrThrow({ where: { id: listingId } });
    await giveCard(tx, userId, listing.characterId, listing.serial);
  });
}

export async function buyListing(db: PrismaClient, buyerId: number, listingId: number) {
  checkId(listingId);
  return db.$transaction(async (tx) => {
    const listing = await tx.listing.findUnique({ where: { id: listingId } });
    if (!listing || listing.status !== "ACTIVE") throw new GameError("Someone else bought it first, or it was taken down.");
    if (listing.sellerId === buyerId) throw new GameError("That's your own listing. Cancel it instead.");

    const paid = await tx.user.updateMany({
      where: { id: buyerId, silver: { gte: listing.price } },
      data: { silver: { decrement: listing.price } },
    });
    if (!paid.count) throw new GameError(`You need ${formatCoins(listing.price)} to buy this card.`);

    const payout = sellerPayout(listing.price);
    const closed = await tx.listing.updateMany({
      where: { id: listing.id, status: "ACTIVE" },
      data: { status: "SOLD", buyerId, payout, closedAt: new Date() },
    });
    // Lost a race with another buyer: throwing rolls the payment back.
    if (!closed.count) throw new GameError("Someone else bought it first.");

    await tx.user.update({ where: { id: listing.sellerId }, data: { silver: { increment: payout } } });
    await giveCard(tx, buyerId, listing.characterId, listing.serial);
    const { silver } = await tx.user.findUniqueOrThrow({ where: { id: buyerId }, select: { silver: true } });
    return { silver, characterId: listing.characterId };
  });
}

// ---- Offers (bids) ----

export async function makeOffer(db: PrismaClient, userId: number, characterId: number, price: number) {
  checkId(characterId);
  if (!Number.isInteger(price) || price < 1 || price > MAX_LISTING_PRICE) {
    throw new GameError(`Offer between 1 silver and ${formatCoins(MAX_LISTING_PRICE)}.`);
  }
  return db.$transaction(async (tx) => {
    const active = await tx.offer.count({ where: { bidderId: userId, status: "ACTIVE" } });
    if (active >= MAX_ACTIVE_LISTINGS) throw new GameError(`You can have at most ${MAX_ACTIVE_LISTINGS} offers open at once.`);
    if (!(await tx.character.findUnique({ where: { id: characterId }, select: { id: true } }))) {
      throw new GameError("That character doesn't exist.");
    }
    // The silver is held until the offer is filled or cancelled.
    const paid = await tx.user.updateMany({
      where: { id: userId, silver: { gte: price } },
      data: { silver: { decrement: price } },
    });
    if (!paid.count) throw new GameError(`You need ${formatCoins(price)} to make this offer.`);
    return tx.offer.create({ data: { bidderId: userId, characterId, price } });
  });
}

export async function cancelOffer(db: PrismaClient, userId: number, offerId: number) {
  checkId(offerId);
  return db.$transaction(async (tx) => {
    const closed = await tx.offer.updateMany({
      where: { id: offerId, bidderId: userId, status: "ACTIVE" },
      data: { status: "CANCELLED", closedAt: new Date() },
    });
    if (!closed.count) throw new GameError("That offer isn't open any more.");
    const offer = await tx.offer.findUniqueOrThrow({ where: { id: offerId } });
    await tx.user.update({ where: { id: userId }, data: { silver: { increment: offer.price } } });
  });
}

// Sells one of your copies to an open offer.
export async function fillOffer(db: PrismaClient, sellerId: number, offerId: number) {
  checkId(offerId);
  return db.$transaction(async (tx) => {
    const offer = await tx.offer.findUnique({ where: { id: offerId } });
    if (!offer || offer.status !== "ACTIVE") throw new GameError("Someone else filled that offer first, or it was cancelled.");
    if (offer.bidderId === sellerId) throw new GameError("That's your own offer.");

    await takePlainCopy(tx, sellerId, offer.characterId);

    const payout = sellerPayout(offer.price);
    const closed = await tx.offer.updateMany({
      where: { id: offer.id, status: "ACTIVE" },
      data: { status: "SOLD", sellerId, payout, closedAt: new Date() },
    });
    if (!closed.count) throw new GameError("Someone else filled that offer first.");

    await tx.user.update({ where: { id: sellerId }, data: { silver: { increment: payout } } });
    await giveCard(tx, offer.bidderId, offer.characterId);
    return { payout };
  });
}
