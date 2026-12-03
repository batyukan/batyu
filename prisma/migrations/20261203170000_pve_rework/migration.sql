-- CreateTable
CREATE TABLE "CardRest" (
    "userId" INTEGER NOT NULL,
    "characterId" INTEGER NOT NULL,
    "day" DATE NOT NULL,
    "activity" TEXT NOT NULL,

    CONSTRAINT "CardRest_pkey" PRIMARY KEY ("userId","characterId","day")
);

-- CreateTable
CREATE TABLE "DungeonRun" (
    "userId" INTEGER NOT NULL,
    "dungeon" TEXT NOT NULL,
    "week" DATE NOT NULL,
    "kills" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "DungeonRun_pkey" PRIMARY KEY ("userId","dungeon","week")
);

-- CreateTable
CREATE TABLE "Pledge" (
    "userId" INTEGER NOT NULL,
    "week" DATE NOT NULL,
    "side" "Faction" NOT NULL,

    CONSTRAINT "Pledge_pkey" PRIMARY KEY ("userId","week")
);

-- CreateTable
CREATE TABLE "SiegeCommit" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "day" DATE NOT NULL,
    "capital" TEXT NOT NULL,
    "attack" BOOLEAN NOT NULL,
    "side" "Faction" NOT NULL,
    "characterIds" INTEGER[],
    "points" DOUBLE PRECISION NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SiegeCommit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SiegeResult" (
    "id" SERIAL NOT NULL,
    "capital" TEXT NOT NULL,
    "day" DATE NOT NULL,
    "attackers" "Faction" NOT NULL,
    "attack" DOUBLE PRECISION NOT NULL,
    "defense" DOUBLE PRECISION NOT NULL,
    "won" BOOLEAN NOT NULL,
    "holdSeconds" INTEGER NOT NULL,
    "attackerCount" INTEGER NOT NULL,
    "defenderCount" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SiegeResult_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SiegeCommit_day_capital_idx" ON "SiegeCommit"("day", "capital");

-- CreateIndex
CREATE INDEX "SiegeCommit_userId_day_idx" ON "SiegeCommit"("userId", "day");

-- CreateIndex
CREATE INDEX "SiegeResult_holdSeconds_idx" ON "SiegeResult"("holdSeconds");

-- CreateIndex
CREATE UNIQUE INDEX "SiegeResult_capital_day_key" ON "SiegeResult"("capital", "day");

-- AddForeignKey
ALTER TABLE "CardRest" ADD CONSTRAINT "CardRest_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DungeonRun" ADD CONSTRAINT "DungeonRun_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Pledge" ADD CONSTRAINT "Pledge_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SiegeCommit" ADD CONSTRAINT "SiegeCommit_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

