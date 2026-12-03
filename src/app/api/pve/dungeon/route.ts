import { NextResponse } from "next/server";
import { currentUser } from "../../../../lib/auth/currentUser";
import { prisma } from "../../../../lib/db";
import { GameError } from "../../../../lib/game/economy";
import { fightDungeon } from "../../../../lib/game/pveServer";

export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  const body = (await req.json().catch(() => ({}))) as { dungeon?: unknown; characterIds?: unknown };
  if (typeof body.dungeon !== "string" || !Array.isArray(body.characterIds)) {
    return NextResponse.json({ error: "Bad request." }, { status: 400 });
  }
  try {
    return NextResponse.json(await fightDungeon(prisma, user.id, body.dungeon, body.characterIds.map(Number)));
  } catch (e) {
    if (e instanceof GameError) return NextResponse.json({ error: e.message }, { status: 409 });
    throw e;
  }
}
