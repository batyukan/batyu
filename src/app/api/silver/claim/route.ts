import { NextResponse } from "next/server";
import { currentUser } from "../../../../lib/auth/currentUser";
import { prisma } from "../../../../lib/db";
import { claimDailySilver, GameError } from "../../../../lib/game/economy";

export async function POST() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Please log in." }, { status: 401 });
  try {
    return NextResponse.json({ silver: await claimDailySilver(prisma, user.id) });
  } catch (e) {
    if (e instanceof GameError) return NextResponse.json({ error: e.message }, { status: 409 });
    throw e;
  }
}
