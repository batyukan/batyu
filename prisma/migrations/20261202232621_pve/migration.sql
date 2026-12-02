-- CreateTable
CREATE TABLE "public"."PveProgress" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "zone" TEXT NOT NULL,
    "wins" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PveProgress_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."PveAttempt" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "zone" TEXT NOT NULL,
    "fight" INTEGER NOT NULL,
    "characterIds" INTEGER[],
    "score" DOUBLE PRECISION NOT NULL,
    "target" INTEGER NOT NULL,
    "won" BOOLEAN NOT NULL,
    "reward" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PveAttempt_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PveProgress_userId_zone_key" ON "public"."PveProgress"("userId", "zone");

-- CreateIndex
CREATE INDEX "PveAttempt_userId_zone_idx" ON "public"."PveAttempt"("userId", "zone");

-- AddForeignKey
ALTER TABLE "public"."PveProgress" ADD CONSTRAINT "PveProgress_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."PveAttempt" ADD CONSTRAINT "PveAttempt_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
