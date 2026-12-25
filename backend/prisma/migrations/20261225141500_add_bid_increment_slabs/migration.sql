-- AlterTable
ALTER TABLE "auctions"
ADD COLUMN "use_bid_slabs" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "max_bid_amount" BIGINT;
