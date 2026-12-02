// The logged-in player for the current request, for pages and API routes.

import { cookies } from "next/headers";
import { prisma } from "../db";
import { readSessionValue, SESSION_COOKIE } from "./session";

export async function currentUser() {
  const jar = await cookies();
  const id = readSessionValue(jar.get(SESSION_COOKIE)?.value);
  if (!id) return null;
  return prisma.user.findUnique({ where: { id } });
}
