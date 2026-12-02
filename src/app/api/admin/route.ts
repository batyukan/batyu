// The admin page's buttons. Only accounts listed as admins (see isAdmin in rules.ts) get past the check,
// and every action only touches the admin's own account.

import { NextResponse, type NextRequest } from "next/server";
import { currentUser } from "../../../lib/auth/currentUser";
import { prisma } from "../../../lib/db";
import { adjustCoins, GameError, resetCollection, resetDailyClaim, resetPve } from "../../../lib/game/economy";
import { formatCoins, isAdmin, SILVER_PER_GOLD } from "../../../lib/game/rules";

const back = (req: NextRequest, message: string) =>
  NextResponse.redirect(new URL(`/admin?done=${encodeURIComponent(message)}`, req.url), 303);

export async function POST(req: NextRequest) {
  const user = await currentUser();
  if (!user || !isAdmin(user.battletag)) return NextResponse.json({ error: "Not allowed." }, { status: 403 });

  const form = await req.formData();
  const action = form.get("action");
  try {
    if (action === "coins") {
      const sign = form.get("direction") === "remove" ? -1 : 1;
      const gold = Number(form.get("gold") || 0);
      const silver = Number(form.get("silver") || 0);
      if (!Number.isInteger(gold) || !Number.isInteger(silver) || gold < 0 || silver < 0 || gold > 1_000_000) {
        return back(req, "Enter whole numbers of 0 or more.");
      }
      const amount = sign * (gold * SILVER_PER_GOLD + silver);
      const balance = await adjustCoins(prisma, user.id, amount);
      return back(req, `Done. You now have ${formatCoins(balance)}.`);
    }
    if (action === "reset-cards") {
      const starters = await resetCollection(prisma, user.id);
      return back(req, `Your collection was reset. You have ${starters} starter ${starters === 1 ? "card" : "cards"} back.`);
    }
    if (action === "reset-pve") {
      await resetPve(prisma, user.id);
      return back(req, "Your PvE progress was reset.");
    }
    if (action === "reset-claim") {
      await resetDailyClaim(prisma, user.id);
      return back(req, "You can claim the daily coins again.");
    }
  } catch (e) {
    if (e instanceof GameError) return back(req, e.message);
    throw e;
  }
  return back(req, "Unknown action.");
}
