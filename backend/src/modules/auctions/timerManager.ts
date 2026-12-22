import { AuctionStatus, LotStatus } from "@prisma/client";
import { prisma } from "../../config/prisma";

type ExpirationHandler = (auctionId: string, lotId: string) => Promise<void>;

const activeTimers = new Map<string, NodeJS.Timeout>();
let onLotExpired: ExpirationHandler | null = null;

export function registerTimerExpirationHandler(handler: ExpirationHandler): void {
  onLotExpired = handler;
}

export function clearAuctionTimer(auctionId: string): void {
  const existing = activeTimers.get(auctionId);
  if (existing) {
    clearTimeout(existing);
    activeTimers.delete(auctionId);
  }
}

export function clearAllAuctionTimers(): void {
  for (const timer of activeTimers.values()) {
    clearTimeout(timer);
  }
  activeTimers.clear();
}

export function scheduleLotTimer(
  auctionId: string,
  lotId: string,
  deadlineAt: Date | null | undefined
): void {
  clearAuctionTimer(auctionId);

  if (!deadlineAt) {
    return;
  }

  const delayMs = Math.max(0, deadlineAt.getTime() - Date.now());

  const timeout = setTimeout(() => {
    activeTimers.delete(auctionId);
    if (onLotExpired) {
      void onLotExpired(auctionId, lotId).catch((err) => {
        console.error(`Timer expiration handler failed for auction ${auctionId}:`, err);
      });
    }
  }, delayMs);

  timeout.unref();
  activeTimers.set(auctionId, timeout);
}

export async function reconcileActiveAuctionTimers(): Promise<void> {
  const liveAuctions = await prisma.auction.findMany({
    where: {
      status: AuctionStatus.LIVE,
      currentLotId: { not: null },
    },
    include: {
      currentLot: {
        select: {
          id: true,
          status: true,
          deadlineAt: true,
        },
      },
    },
  });

  for (const auction of liveAuctions) {
    if (
      auction.currentLot &&
      auction.currentLot.status === LotStatus.ACTIVE &&
      auction.currentLot.deadlineAt
    ) {
      scheduleLotTimer(
        auction.id,
        auction.currentLot.id,
        auction.currentLot.deadlineAt
      );
    }
  }
}
