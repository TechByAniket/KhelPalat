import { AuctionStatus, LotStatus, PlayerStatus, Prisma } from "@prisma/client";
import { prisma } from "../../config/prisma";
import { AppError } from "../../utils/errors";
import { serializeJson } from "../../utils/serialize";

export const liveLotInclude = {
  player: {
    select: {
      id: true,
      name: true,
      category: true,
      role: true,
      basePrice: true,
      statistics: true,
      imageUrl: true,
      status: true,
    },
  },
  highestBidTeam: {
    select: {
      id: true,
      name: true,
      shortName: true,
    },
  },
  winningTeam: {
    select: {
      id: true,
      name: true,
      shortName: true,
    },
  },
  bids: {
    take: 15,
    orderBy: { createdAt: "desc" },
    include: {
      team: {
        select: { id: true, name: true, shortName: true },
      },
      placedByUser: {
        select: { id: true, name: true, role: true },
      },
    },
  },
} satisfies Prisma.AuctionLotInclude;

export async function getLiveAuctionState(leagueId: string, auctionId: string) {
  const auction = await prisma.auction.findFirst({
    where: { id: auctionId, leagueId },
    include: {
      currentLot: {
        include: liveLotInclude,
      },
      lots: {
        include: {
          player: {
            select: {
              id: true,
              name: true,
              category: true,
              role: true,
              basePrice: true,
              status: true,
            },
          },
          highestBidTeam: {
            select: { id: true, name: true, shortName: true },
          },
          winningTeam: {
            select: { id: true, name: true, shortName: true },
          },
        },
        orderBy: { lotNumber: "asc" },
      },
    },
  });

  if (!auction) {
    throw new AppError("Auction not found in this league", 404, "AUCTION_NOT_FOUND");
  }

  const teams = await prisma.team.findMany({
    where: { leagueId },
    include: {
      owner: {
        select: { id: true, name: true, email: true },
      },
      _count: {
        select: { acquiredPlayers: true },
      },
    },
    orderBy: { name: "asc" },
  });

  const serverTime = new Date().toISOString();

  return serializeJson({
    serverTime,
    auction,
    teams: teams.map((t) => ({
      ...t,
      squadSize: t._count.acquiredPlayers,
      spentPurse: t.initialPurse - t.remainingPurse,
    })),
  });
}

export async function startAuction(leagueId: string, auctionId: string) {
  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`
      SELECT id FROM auctions WHERE id = ${auctionId}::uuid AND league_id = ${leagueId}::uuid FOR UPDATE
    `;

    const auction = await tx.auction.findFirst({
      where: { id: auctionId, leagueId },
    });

    if (!auction) {
      throw new AppError("Auction not found in this league", 404, "AUCTION_NOT_FOUND");
    }

    if (auction.status === AuctionStatus.LIVE) {
      throw new AppError("Auction is already live", 400, "AUCTION_ALREADY_LIVE");
    }

    if (auction.status === AuctionStatus.COMPLETED) {
      throw new AppError("Auction is already completed", 400, "AUCTION_COMPLETED");
    }

    if (auction.status === AuctionStatus.PAUSED) {
      throw new AppError(
        "Auction is paused; use resume instead",
        400,
        "AUCTION_PAUSED"
      );
    }

    const firstLot = await tx.auctionLot.findFirst({
      where: { auctionId, status: LotStatus.PENDING },
      orderBy: { lotNumber: "asc" },
    });

    if (!firstLot) {
      throw new AppError(
        "Cannot start auction without at least one pending player lot",
        400,
        "NO_PENDING_LOTS"
      );
    }

    const deadlineAt = new Date(Date.now() + auction.timerSeconds * 1000);

    await tx.auctionLot.update({
      where: { id: firstLot.id },
      data: {
        status: LotStatus.ACTIVE,
        currentBid: 0n,
        highestBidTeamId: null,
        deadlineAt,
        pausedRemainingMs: null,
      },
    });

    await tx.player.update({
      where: { id: firstLot.playerId },
      data: { status: PlayerStatus.IN_AUCTION },
    });

    await tx.auction.update({
      where: { id: auction.id },
      data: {
        status: AuctionStatus.LIVE,
        currentLotId: firstLot.id,
        startedAt: auction.startedAt ?? new Date(),
      },
    });
  });

  return getLiveAuctionState(leagueId, auctionId);
}

export async function pauseAuction(leagueId: string, auctionId: string) {
  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`
      SELECT id FROM auctions WHERE id = ${auctionId}::uuid AND league_id = ${leagueId}::uuid FOR UPDATE
    `;

    const auction = await tx.auction.findFirst({
      where: { id: auctionId, leagueId },
    });

    if (!auction) {
      throw new AppError("Auction not found in this league", 404, "AUCTION_NOT_FOUND");
    }

    if (auction.status !== AuctionStatus.LIVE) {
      throw new AppError("Only live auctions can be paused", 400, "AUCTION_NOT_LIVE");
    }

    if (auction.currentLotId) {
      const activeLot = await tx.auctionLot.findUnique({
        where: { id: auction.currentLotId },
      });

      if (activeLot && activeLot.status === LotStatus.ACTIVE) {
        const remainingMs = activeLot.deadlineAt
          ? Math.max(0, activeLot.deadlineAt.getTime() - Date.now())
          : auction.timerSeconds * 1000;

        await tx.auctionLot.update({
          where: { id: activeLot.id },
          data: {
            pausedRemainingMs: remainingMs,
            deadlineAt: null,
          },
        });
      }
    }

    await tx.auction.update({
      where: { id: auction.id },
      data: { status: AuctionStatus.PAUSED },
    });
  });

  return getLiveAuctionState(leagueId, auctionId);
}

export async function resumeAuction(leagueId: string, auctionId: string) {
  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`
      SELECT id FROM auctions WHERE id = ${auctionId}::uuid AND league_id = ${leagueId}::uuid FOR UPDATE
    `;

    const auction = await tx.auction.findFirst({
      where: { id: auctionId, leagueId },
    });

    if (!auction) {
      throw new AppError("Auction not found in this league", 404, "AUCTION_NOT_FOUND");
    }

    if (auction.status !== AuctionStatus.PAUSED) {
      throw new AppError("Only paused auctions can be resumed", 400, "AUCTION_NOT_PAUSED");
    }

    if (auction.currentLotId) {
      const activeLot = await tx.auctionLot.findUnique({
        where: { id: auction.currentLotId },
      });

      if (activeLot && activeLot.status === LotStatus.ACTIVE) {
        const remainingMs =
          activeLot.pausedRemainingMs && activeLot.pausedRemainingMs > 0
            ? activeLot.pausedRemainingMs
            : auction.timerSeconds * 1000;

        await tx.auctionLot.update({
          where: { id: activeLot.id },
          data: {
            deadlineAt: new Date(Date.now() + remainingMs),
            pausedRemainingMs: null,
          },
        });
      }
    }

    await tx.auction.update({
      where: { id: auction.id },
      data: { status: AuctionStatus.LIVE },
    });
  });

  return getLiveAuctionState(leagueId, auctionId);
}

export async function activateNextLot(leagueId: string, auctionId: string) {
  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`
      SELECT id FROM auctions WHERE id = ${auctionId}::uuid AND league_id = ${leagueId}::uuid FOR UPDATE
    `;

    const auction = await tx.auction.findFirst({
      where: { id: auctionId, leagueId },
    });

    if (!auction) {
      throw new AppError("Auction not found in this league", 404, "AUCTION_NOT_FOUND");
    }

    if (auction.status !== AuctionStatus.LIVE) {
      throw new AppError(
        "Auction must be live to activate the next lot",
        400,
        "AUCTION_NOT_LIVE"
      );
    }

    if (auction.currentLotId) {
      const current = await tx.auctionLot.findUnique({
        where: { id: auction.currentLotId },
        select: { status: true },
      });
      if (current?.status === LotStatus.ACTIVE) {
        throw new AppError(
          "Current lot is still active; finalize it before advancing",
          400,
          "ACTIVE_LOT_EXISTS"
        );
      }
    }

    const nextLot = await tx.auctionLot.findFirst({
      where: { auctionId, status: LotStatus.PENDING },
      orderBy: { lotNumber: "asc" },
    });

    if (!nextLot) {
      await tx.auction.update({
        where: { id: auction.id },
        data: {
          status: AuctionStatus.COMPLETED,
          currentLotId: null,
          endedAt: new Date(),
        },
      });
      return;
    }

    const deadlineAt = new Date(Date.now() + auction.timerSeconds * 1000);

    await tx.auctionLot.update({
      where: { id: nextLot.id },
      data: {
        status: LotStatus.ACTIVE,
        currentBid: 0n,
        highestBidTeamId: null,
        deadlineAt,
        pausedRemainingMs: null,
      },
    });

    await tx.player.update({
      where: { id: nextLot.playerId },
      data: { status: PlayerStatus.IN_AUCTION },
    });

    await tx.auction.update({
      where: { id: auction.id },
      data: { currentLotId: nextLot.id },
    });
  });

  return getLiveAuctionState(leagueId, auctionId);
}
