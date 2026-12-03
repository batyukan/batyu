-- AlterTable
ALTER TABLE "public"."Listing" ADD COLUMN     "serial" INTEGER;

-- CreateTable
CREATE TABLE "public"."NumberedCard" (
    "id" SERIAL NOT NULL,
    "characterId" INTEGER NOT NULL,
    "serial" INTEGER NOT NULL,
    "userId" INTEGER,
    "obtainedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NumberedCard_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "NumberedCard_userId_idx" ON "public"."NumberedCard"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "NumberedCard_characterId_serial_key" ON "public"."NumberedCard"("characterId", "serial");

-- AddForeignKey
ALTER TABLE "public"."NumberedCard" ADD CONSTRAINT "NumberedCard_characterId_fkey" FOREIGN KEY ("characterId") REFERENCES "public"."Character"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."NumberedCard" ADD CONSTRAINT "NumberedCard_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Number the copies already collected.
-- #1 goes to each character's own player, if they still hold a copy.
INSERT INTO "NumberedCard" ("characterId", "serial", "userId", "obtainedAt")
SELECT c.id, 1, c."ownerId", cc."firstObtainedAt"
FROM "Character" c
JOIN "CollectedCard" cc ON cc."characterId" = c.id AND cc."userId" = c."ownerId" AND cc.count >= 1;

-- #2 to #5 go to the first four other collectors of each character, one each.
INSERT INTO "NumberedCard" ("characterId", "serial", "userId", "obtainedAt")
SELECT "characterId", rn + 1, "userId", "firstObtainedAt"
FROM (
  SELECT cc."characterId", cc."userId", cc."firstObtainedAt",
    ROW_NUMBER() OVER (PARTITION BY cc."characterId" ORDER BY cc."firstObtainedAt", cc.id) AS rn
  FROM "CollectedCard" cc
  JOIN "Character" c ON c.id = cc."characterId"
  WHERE cc.count >= 1 AND cc."userId" IS DISTINCT FROM c."ownerId"
) ranked
WHERE rn <= 4;
