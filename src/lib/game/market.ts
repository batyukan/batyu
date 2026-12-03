// The market: list a copy of a card at a set price or by auction, cancel it, buy or bid on someone
// else's, and make or fill offers. Every step is one transaction with guarded updates, so a card or a
// coin can't be spent twice. Listings and auctions that run out of time are settled by settleEnded.

import type { PrismaClient } from "@prisma/client";
import { GameError } from "./economy";
import { plainCopies } from "./numbered";
import {
  AUCTION_EXTEND_MINUTES,
  AUCTION_HOURS,
  formatCoins,
  LISTING_DAYS,
  MAX_ACTIVE_AUCTIONS,
  MAX_ACTIVE_LISTINGS,
  MAX_LISTING_PRICE,
  MIN_LISTING_PRICE,
  MIN_PACKS_TO_SELL,
  minNextBid,
  sellerPayout,
} from "./rules";

const HOUR = 60 * 60 * 1000;

function checkPrice(price: number, what = "a price") {
  if (!Number.isInteger(price) || price < MIN_LISTING_PRICE || price > MAX_LISTING_PRICE) {
    throw new GameError(`Set ${what} between ${formatCoins(MIN_LISTING_PRICE)} and ${formatCoins(MAX_LISTING_PRICE)}.`);
  }
}

// New accounts must open some packs before selling, so extra accounts can't just pass on their daily coins.
async function checkCanSell(tx: Tx, userId: number) {
  const user = await tx.user.findUniqueOrThrow({ where: { id: userId }, select: { packsOpened: true } });
  if (user.packsOpened < MIN_PACKS_TO_SELL) {
    throw new GameError(
      `Open ${MIN_PACKS_TO_SELL} packs before selling (you've opened ${user.packsOpened}). Buying and offers work right away.`,
    );
  }
}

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

// Lists a copy for sale: a plain copy, or with serial, that numbered copy. With auction set, the price is
// the starting bid and it runs for AUCTION_HOURS; otherwise it's a set price for LISTING_DAYS.
export async function listCard(
  db: PrismaClient,
  userId: number,
  characterId: number,
  price: number,
  serial?: number,
  { auction = false, now = new Date() }: { auction?: boolean; now?: Date } = {},
) {
  checkId(characterId);
  if (serial !== undefined) checkId(serial);
  checkPrice(price, auction ? "a starting bid" : "a price");
  return db.$transaction(async (tx) => {
    await checkCanSell(tx, userId);
    const active = await tx.listing.count({ where: { sellerId: userId, status: "ACTIVE" } });
    if (active >= MAX_ACTIVE_LISTINGS) throw new GameError(`You can have at most ${MAX_ACTIVE_LISTINGS} cards listed at once.`);
    if (auction) {
      const auctions = await tx.listing.count({ where: { sellerId: userId, status: "ACTIVE", kind: "AUCTION" } });
      if (auctions >= MAX_ACTIVE_AUCTIONS) throw new GameError(`You can run at most ${MAX_ACTIVE_AUCTIONS} auctions at once.`);
    }

    if (serial === undefined) {
      await takePlainCopy(tx, userId, characterId);
    } else {
      // The numbered copy goes onto the market (no holder while listed), and leaves the collection count.
      const moved = await tx.numberedCard.updateMany({ where: { characterId, serial, userId }, data: { userId: null } });
      if (!moved.count) throw new GameError(`You don't have copy #${serial} of that card.`);
      await tx.collectedCard.updateMany({ where: { userId, characterId, count: { gte: 1 } }, data: { count: { decrement: 1 } } });
      await tx.collectedCard.deleteMany({ where: { userId, characterId, count: { lte: 0 } } });
    }

    const endsAt = new Date(now.getTime() + (auction ? AUCTION_HOURS * HOUR : LISTING_DAYS * 24 * HOUR));
    return tx.listing.create({
      data: { sellerId: userId, characterId, price, serial: serial ?? null, kind: auction ? "AUCTION" : "FIXED", endsAt },
    });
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

// An auction can be taken down only until the first bid.
export async function cancelListing(db: PrismaClient, userId: number, listingId: number) {
  checkId(listingId);
  return db.$transaction(async (tx) => {
    const closed = await tx.listing.updateMany({
      where: { id: listingId, sellerId: userId, status: "ACTIVE", highBidderId: null },
      data: { status: "CANCELLED", closedAt: new Date() },
    });
    if (!closed.count) throw new GameError("That listing isn't active any more, or the auction already has a bid.");
    const listing = await tx.listing.findUniqueOrThrow({ where: { id: listingId } });
    await giveCard(tx, userId, listing.characterId, listing.serial);
  });
}

export async function buyListing(db: PrismaClient, buyerId: number, listingId: number) {
  checkId(listingId);
  return db.$transaction(async (tx) => {
    const listing = await tx.listing.findUnique({ where: { id: listingId } });
    if (!listing || listing.status !== "ACTIVE") throw new GameError("Someone else bought it first, or it was taken down.");
    if (listing.kind === "AUCTION") throw new GameError("That's an auction. Place a bid instead.");
    if (listing.endsAt && listing.endsAt <= new Date()) throw new GameError("That listing has expired.");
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

// ---- Auctions ----

// Bids on an auction. The bid's silver is held; the bidder it beats gets theirs back at once.
// A bid in the last minutes pushes the end out, so there's always time to answer it.
export async function placeBid(db: PrismaClient, userId: number, listingId: number, amount: number, now = new Date()) {
  checkId(listingId);
  checkPrice(amount, "a bid");
  return db.$transaction(async (tx) => {
    const a = await tx.listing.findUnique({ where: { id: listingId } });
    if (!a || a.kind !== "AUCTION" || a.status !== "ACTIVE" || !a.endsAt || a.endsAt <= now) {
      throw new GameError("That auction has ended.");
    }
    if (a.sellerId === userId) throw new GameError("You can't bid on your own auction.");
    if (a.highBidderId === userId) throw new GameError("You already have the highest bid.");
    const min = minNextBid(a.highBid, a.price);
    if (amount < min) throw new GameError(`Bid at least ${formatCoins(min)}.`);

    const paid = await tx.user.updateMany({ where: { id: userId, silver: { gte: amount } }, data: { silver: { decrement: amount } } });
    if (!paid.count) throw new GameError(`You need ${formatCoins(amount)} to bid that much.`);

    const extended = new Date(Math.max(a.endsAt.getTime(), now.getTime() + AUCTION_EXTEND_MINUTES * 60 * 1000));
    // Only if nobody else bid in between; otherwise this rolls back and the bidder tries again.
    const placed = await tx.listing.updateMany({
      where: { id: a.id, status: "ACTIVE", highBid: a.highBid, highBidderId: a.highBidderId },
      data: { highBid: amount, highBidderId: userId, bids: { increment: 1 }, endsAt: extended },
    });
    if (!placed.count) throw new GameError("Someone else just bid. Have another look and try again.");
    if (a.highBidderId !== null && a.highBid !== null) {
      await tx.user.update({ where: { id: a.highBidderId }, data: { silver: { increment: a.highBid } } });
    }
    const { silver } = await tx.user.findUniqueOrThrow({ where: { id: userId }, select: { silver: true } });
    return { silver, endsAt: extended };
  });
}

// Closes everything that has run out of time: auctions with a bid go to the highest bidder, and the
// rest (unsold set-price listings and auctions without bids) go back to the seller. Safe to call from
// many places at once: each listing is closed by one guarded update.
export async function settleEnded(db: PrismaClient, now = new Date(), limit = 50) {
  const ended = await db.listing.findMany({
    where: { status: "ACTIVE", endsAt: { lte: now } },
    select: { id: true },
    orderBy: { endsAt: "asc" },
    take: limit,
  });
  for (const { id } of ended) {
    await db.$transaction(async (tx) => {
      const l = await tx.listing.findUniqueOrThrow({ where: { id } });
      const won = l.kind === "AUCTION" && l.highBidderId !== null && l.highBid !== null;
      const payout = won ? sellerPayout(l.highBid!) : null;
      const closed = await tx.listing.updateMany({
        where: { id, status: "ACTIVE", endsAt: { lte: now } },
        data: won
          ? { status: "SOLD", buyerId: l.highBidderId, price: l.highBid!, payout, closedAt: now }
          : { status: "EXPIRED", closedAt: now },
      });
      if (!closed.count) return;
      if (won) {
        // The winning bid was already held from the winner.
        await tx.user.update({ where: { id: l.sellerId }, data: { silver: { increment: payout! } } });
        await giveCard(tx, l.highBidderId!, l.characterId, l.serial);
      } else {
        await giveCard(tx, l.sellerId, l.characterId, l.serial);
      }
    });
  }
  return ended.length;
}

// ---- Offers ----

export async function makeOffer(db: PrismaClient, userId: number, characterId: number, price: number) {
  checkId(characterId);
  checkPrice(price, "an offer");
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
    await checkCanSell(tx, sellerId);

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
