// Numbered foil copies: the first NUMBERED_COPIES copies of each character carry a number.
// #1 is kept for the character's own player; #2 and up go to whoever pulls them from a pack first.
// A numbered copy is one of its holder's copies, so a plain sale or trade always takes an
// unnumbered copy, and a numbered one only moves when it is listed on its own.

import type { Prisma } from "@prisma/client";
import { NUMBERED_COPIES } from "./rules";

type Tx = Prisma.TransactionClient;

// The smallest free number from 2 up, or null when they're all taken.
export function nextPackSerial(taken: number[]): number | null {
  for (let n = 2; n <= NUMBERED_COPIES; n++) if (!taken.includes(n)) return n;
  return null;
}

// Called when a pack gives this character: makes the copy numbered if a number is still free.
export async function claimPackSerial(tx: Tx, userId: number, characterId: number): Promise<number | null> {
  const taken = (await tx.numberedCard.findMany({ where: { characterId }, select: { serial: true } })).map((n) => n.serial);
  const serial = nextPackSerial(taken);
  if (serial === null) return null;
  // Two packs at once can race for the same number; the loser simply gets a plain copy.
  const { count } = await tx.numberedCard.createMany({ data: [{ characterId, serial, userId }], skipDuplicates: true });
  return count ? serial : null;
}

// Gives #1 to the character's own player, unless it was already given out.
export async function grantOwnerSerial(tx: Tx, userId: number, characterId: number) {
  await tx.numberedCard.createMany({ data: [{ characterId, serial: 1, userId }], skipDuplicates: true });
}

// How many of the player's copies of a character are plain (not numbered).
export async function plainCopies(tx: Tx, userId: number, characterId: number) {
  const [card, numbered] = await Promise.all([
    tx.collectedCard.findUnique({ where: { userId_characterId: { userId, characterId } }, select: { count: true } }),
    tx.numberedCard.count({ where: { userId, characterId } }),
  ]);
  return (card?.count ?? 0) - numbered;
}
