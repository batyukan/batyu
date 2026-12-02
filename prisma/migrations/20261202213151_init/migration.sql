-- CreateEnum
CREATE TYPE "public"."Region" AS ENUM ('us', 'eu', 'kr', 'tw');

-- CreateEnum
CREATE TYPE "public"."Faction" AS ENUM ('ALLIANCE', 'HORDE');

-- CreateEnum
CREATE TYPE "public"."Role" AS ENUM ('TANK', 'HEALER', 'DPS');

-- CreateEnum
CREATE TYPE "public"."Ruleset" AS ENUM ('PVE', 'PVP', 'RP_PVE', 'RP_PVP');

-- CreateTable
CREATE TABLE "public"."Character" (
    "id" SERIAL NOT NULL,
    "region" "public"."Region" NOT NULL,
    "blizzardId" INTEGER,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "surname" TEXT,
    "ruleset" "public"."Ruleset" NOT NULL,
    "guild" TEXT,
    "guildSlug" TEXT,
    "faction" "public"."Faction" NOT NULL,
    "race" TEXT NOT NULL,
    "className" TEXT NOT NULL,
    "spec" TEXT,
    "role" "public"."Role",
    "level" INTEGER NOT NULL,
    "itemLevel" INTEGER NOT NULL,
    "gearScore" INTEGER NOT NULL,
    "honorableKills" INTEGER NOT NULL,
    "portraitUrl" TEXT,
    "lastLoginAt" TIMESTAMP(3),
    "gearFetchedAt" TIMESTAMP(3),
    "mediaFetchedAt" TIMESTAMP(3),
    "missingSince" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "ownerId" INTEGER,

    CONSTRAINT "Character_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."CharacterSnapshot" (
    "id" SERIAL NOT NULL,
    "characterId" INTEGER NOT NULL,
    "day" DATE NOT NULL,
    "level" INTEGER NOT NULL,
    "itemLevel" INTEGER NOT NULL,
    "gearScore" INTEGER NOT NULL,
    "honorableKills" INTEGER NOT NULL,

    CONSTRAINT "CharacterSnapshot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Setting" (
    "key" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Setting_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "public"."User" (
    "id" SERIAL NOT NULL,
    "battlenetId" TEXT NOT NULL,
    "battletag" TEXT NOT NULL,
    "region" "public"."Region" NOT NULL,
    "silver" INTEGER NOT NULL DEFAULT 0,
    "lastClaimDay" DATE,
    "packsOpened" INTEGER NOT NULL DEFAULT 0,
    "referralCode" TEXT NOT NULL,
    "referredById" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastLoginAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."CollectedCard" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "characterId" INTEGER NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 1,
    "firstObtainedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CollectedCard_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."PackOpening" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "characterId" INTEGER NOT NULL,
    "cost" INTEGER NOT NULL,
    "openedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PackOpening_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Character_level_idx" ON "public"."Character"("level");

-- CreateIndex
CREATE UNIQUE INDEX "Character_region_slug_key" ON "public"."Character"("region", "slug");

-- CreateIndex
CREATE INDEX "CharacterSnapshot_day_idx" ON "public"."CharacterSnapshot"("day");

-- CreateIndex
CREATE UNIQUE INDEX "CharacterSnapshot_characterId_day_key" ON "public"."CharacterSnapshot"("characterId", "day");

-- CreateIndex
CREATE UNIQUE INDEX "User_battlenetId_key" ON "public"."User"("battlenetId");

-- CreateIndex
CREATE UNIQUE INDEX "User_referralCode_key" ON "public"."User"("referralCode");

-- CreateIndex
CREATE UNIQUE INDEX "CollectedCard_userId_characterId_key" ON "public"."CollectedCard"("userId", "characterId");

-- CreateIndex
CREATE INDEX "PackOpening_userId_idx" ON "public"."PackOpening"("userId");

-- AddForeignKey
ALTER TABLE "public"."Character" ADD CONSTRAINT "Character_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "public"."User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."CharacterSnapshot" ADD CONSTRAINT "CharacterSnapshot_characterId_fkey" FOREIGN KEY ("characterId") REFERENCES "public"."Character"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."User" ADD CONSTRAINT "User_referredById_fkey" FOREIGN KEY ("referredById") REFERENCES "public"."User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."CollectedCard" ADD CONSTRAINT "CollectedCard_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."CollectedCard" ADD CONSTRAINT "CollectedCard_characterId_fkey" FOREIGN KEY ("characterId") REFERENCES "public"."Character"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."PackOpening" ADD CONSTRAINT "PackOpening_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."PackOpening" ADD CONSTRAINT "PackOpening_characterId_fkey" FOREIGN KEY ("characterId") REFERENCES "public"."Character"("id") ON DELETE CASCADE ON UPDATE CASCADE;
