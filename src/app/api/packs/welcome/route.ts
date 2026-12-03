import { NextResponse } from "next/server";
import { toCardData } from "../../../../components/card/card";
import { currentUser } from "../../../../lib/auth/currentUser";
import { prisma } from "../../../../lib/db";
import { GameError, openWelcomePack } from "../../../../lib/game/economy";

export async function POST() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  try {
    const { character, copies, serial, silver } = await openWelcomePack(prisma, user.id);
    return NextResponse.json({ card: toCardData(character, serial), characterId: character.id, copies, serial, silver });
  } catch (e) {
    if (e instanceof GameError) return NextResponse.json({ error: e.message }, { status: 409 });
    throw e;
  }
}
