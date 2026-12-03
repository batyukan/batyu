-- CreateEnum
CREATE TYPE "ListingKind" AS ENUM ('FIXED', 'AUCTION');

-- AlterEnum
ALTER TYPE "ListingStatus" ADD VALUE 'EXPIRED';

-- AlterTable
ALTER TABLE "Listing" ADD COLUMN     "bids" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "endsAt" TIMESTAMP(3),
ADD COLUMN     "highBid" INTEGER,
ADD COLUMN     "highBidderId" INTEGER,
ADD COLUMN     "kind" "ListingKind" NOT NULL DEFAULT 'FIXED';

-- CreateIndex
CREATE INDEX "Listing_status_endsAt_idx" ON "Listing"("status", "endsAt");

-- CreateIndex
CREATE INDEX "Listing_highBidderId_status_idx" ON "Listing"("highBidderId", "status");

-- AddForeignKey
ALTER TABLE "Listing" ADD CONSTRAINT "Listing_highBidderId_fkey" FOREIGN KEY ("highBidderId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Listings already up get a week from now before they expire.
UPDATE "Listing" SET "endsAt" = NOW() + INTERVAL '7 days' WHERE status = 'ACTIVE';
