// Conquest: { action: "pledge", side: "ALLIANCE" | "HORDE" } | { action: "send", capital, characterIds }

import { NextResponse } from "next/server";
import { currentUser } from "../../../../lib/auth/currentUser";
import { prisma } from "../../../../lib/db";
import { commitCards, pledge } from "../../../../lib/game/conquest";
import { GameError } from "../../../../lib/game/economy";
import { loadTops } from "../../../../lib/game/pveServer";

export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  try {
    if (body.action === "pledge") {
      return NextResponse.json({ ok: true, side: await pledge(prisma, user.id, body.side as "ALLIANCE" | "HORDE") });
    }
    if (body.action === "send" && typeof body.capital === "string" && Array.isArray(body.characterIds)) {
      const tops = await loadTops(prisma);
      return NextResponse.json({ ok: true, ...(await commitCards(prisma, user.id, body.capital, body.characterIds.map(Number), tops)) });
    }
    return NextResponse.json({ error: "Bad request." }, { status: 400 });
  } catch (e) {
    if (e instanceof GameError) return NextResponse.json({ error: e.message }, { status: 409 });
    throw e;
  }
}
