import { prisma } from '../src/config/prisma';

export async function startTestDb(): Promise<void> {
  // Managed by vitest globalSetup; ensure connection is warm
  await prisma.$queryRaw`SELECT 1`;
}

export async function stopTestDb(): Promise<void> {
  await prisma.$disconnect();
}

export async function resetTestDb(): Promise<void> {
  await prisma.$executeRawUnsafe(`
    TRUNCATE TABLE
      "AuditLog",
      "Notification",
      "AuctionEvent",
      "TeamPurseTransaction",
      "PlayerAcquisition",
      "Bid",
      "AuctionLot",
      "AuctionSettings",
      "Auction",
      "PlayerStatistics",
      "Player",
      "Team",
      "PlayerCategory",
      "LeagueMember",
      "League",
      "User"
    RESTART IDENTITY CASCADE;
  `);
}
