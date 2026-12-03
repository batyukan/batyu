// The logged-in player for the current request, for pages and API routes.

import { cookies } from "next/headers";
import { prisma } from "../db";
import { resolveBattles } from "../game/conquest";
import { settleEnded } from "../game/market";
import { readSessionValue, SESSION_COOKIE } from "./session";

// Auctions and listings that ran out of time, and yesterday's conquest battles, are settled whenever
// someone uses the site, before their wallet is read, so winners see the result right away.
// At most once every few seconds.
let lastSettle = 0;
async function settleMarket() {
  if (Date.now() - lastSettle < 3000) return;
  lastSettle = Date.now();
  await settleEnded(prisma).catch((e) => console.error("Couldn't settle the market:", (e as Error).message));
  await resolveBattles(prisma).catch((e) => console.error("Couldn't resolve battles:", (e as Error).message));
}

export async function currentUser() {
  const jar = await cookies();
  const id = readSessionValue(jar.get(SESSION_COOKIE)?.value);
  if (!id) return null;
  await settleMarket();
  return prisma.user.findUnique({ where: { id } });
}
