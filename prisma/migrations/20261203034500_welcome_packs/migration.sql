-- AlterTable
ALTER TABLE "User" ADD COLUMN     "welcomePacks" INTEGER[] DEFAULT ARRAY[]::INTEGER[];
