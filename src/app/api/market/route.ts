// Market actions:
//   listings: { action: "list", characterId, price, serial?, auction? } | { action: "bid", listingId, price } | { action: "cancel", listingId } | { action: "buy", listingId }
//   offers:   { action: "offer", characterId, price } | { action: "cancel-offer", offerId } | { action: "fill", offerId }

import { NextResponse } from "next/server";
import { currentUser } from "../../../lib/auth/currentUser";
import { prisma } from "../../../lib/db";
import { GameError } from "../../../lib/game/economy";
import { buyListing, cancelListing, cancelOffer, fillOffer, listCard, makeOffer, placeBid } from "../../../lib/game/market";

export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const num = (v: unknown) => (typeof v === "number" || typeof v === "string" ? Number(v) : NaN);
  try {
    if (body.action === "list") {
      const serial = body.serial === undefined || body.serial === null || body.serial === "" ? undefined : num(body.serial);
      const listing = await listCard(prisma, user.id, num(body.characterId), num(body.price), serial, {
        auction: body.auction === true,
      });
      return NextResponse.json({ ok: true, listingId: listing.id });
    }
    if (body.action === "cancel") {
      await cancelListing(prisma, user.id, num(body.listingId));
      return NextResponse.json({ ok: true });
    }
    if (body.action === "buy") {
      return NextResponse.json({ ok: true, ...(await buyListing(prisma, user.id, num(body.listingId))) });
    }
    if (body.action === "bid") {
      return NextResponse.json({ ok: true, ...(await placeBid(prisma, user.id, num(body.listingId), num(body.price))) });
    }
    if (body.action === "offer") {
      const offer = await makeOffer(prisma, user.id, num(body.characterId), num(body.price));
      return NextResponse.json({ ok: true, offerId: offer.id });
    }
    if (body.action === "cancel-offer") {
      await cancelOffer(prisma, user.id, num(body.offerId));
      return NextResponse.json({ ok: true });
    }
    if (body.action === "fill") {
      return NextResponse.json({ ok: true, ...(await fillOffer(prisma, user.id, num(body.offerId))) });
    }
    return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  } catch (e) {
    if (e instanceof GameError) return NextResponse.json({ error: e.message }, { status: 409 });
    throw e;
  }
}
