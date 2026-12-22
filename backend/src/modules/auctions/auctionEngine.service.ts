import {
  AuctionStatus,
  BiddingMode,
  LeagueRole,
  LotStatus,
  PlayerStatus,
  Prisma,
  UserRole,
} from "@prisma/client";
import { prisma } from "../../config/prisma";
import { AppError } from "../../utils/errors";
import { serializeJson } from "../../utils/serialize";
import { PlaceBidInput } from "./auctions.validation";
import {
  clearAuctionTimer,
  registerTimerExpirationHandler,
  scheduleLotTimer,
} from "./timerManager";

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

  return serializeJson({
    serverTime: new Date().toISOString(),
    auction,
    teams: teams.map((t) => ({
      ...t,
      squadSize: t._count.acquiredPlayers,
      spentPurse: t.initialPurse - t.remainingPurse,
    })),
  });
}

export async function startAuction(leagueId: string, auctionId: string) {
  const scheduled = await prisma.$transaction(async (tx) => {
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

    return { lotId: firstLot.id, deadlineAt };
  });

  scheduleLotTimer(auctionId, scheduled.lotId, scheduled.deadlineAt);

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

  clearAuctionTimer(auctionId);

  return getLiveAuctionState(leagueId, auctionId);
}

export async function resumeAuction(leagueId: string, auctionId: string) {
  const scheduled = await prisma.$transaction(async (tx) => {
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

    let resumedTimer: { lotId: string; deadlineAt: Date } | null = null;

    if (auction.currentLotId) {
      const activeLot = await tx.auctionLot.findUnique({
        where: { id: auction.currentLotId },
      });

      if (activeLot && activeLot.status === LotStatus.ACTIVE) {
        const remainingMs =
          activeLot.pausedRemainingMs && activeLot.pausedRemainingMs > 0
            ? activeLot.pausedRemainingMs
            : auction.timerSeconds * 1000;

        const deadlineAt = new Date(Date.now() + remainingMs);

        await tx.auctionLot.update({
          where: { id: activeLot.id },
          data: {
            deadlineAt,
            pausedRemainingMs: null,
          },
        });

        resumedTimer = { lotId: activeLot.id, deadlineAt };
      }
    }

    await tx.auction.update({
      where: { id: auction.id },
      data: { status: AuctionStatus.LIVE },
    });

    return resumedTimer;
  });

  if (scheduled) {
    scheduleLotTimer(auctionId, scheduled.lotId, scheduled.deadlineAt);
  }

  return getLiveAuctionState(leagueId, auctionId);
}

export async function activateNextLot(leagueId: string, auctionId: string) {
  const scheduled = await prisma.$transaction(async (tx) => {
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
      return null;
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

    return { lotId: nextLot.id, deadlineAt };
  });

  if (scheduled) {
    scheduleLotTimer(auctionId, scheduled.lotId, scheduled.deadlineAt);
  } else {
    clearAuctionTimer(auctionId);
  }

  return getLiveAuctionState(leagueId, auctionId);
}

async function resolveBiddingTeam(
  tx: Prisma.TransactionClient,
  params: {
    leagueId: string;
    biddingMode: BiddingMode;
    user: { userId: string; role: UserRole };
    leagueRole?: LeagueRole;
    requestedTeamId?: string;
  }
) {
  const { leagueId, biddingMode, user, leagueRole, requestedTeamId } = params;

  if (biddingMode === BiddingMode.AUCTIONEER) {
    const canActAsAuctioneer =
      user.role === UserRole.ADMIN ||
      leagueRole === LeagueRole.ADMIN ||
      leagueRole === LeagueRole.AUCTIONEER;

    if (!canActAsAuctioneer) {
      throw new AppError(
        "Only an auctioneer or league admin can submit bids in AUCTIONEER mode",
        403,
        "AUCTIONEER_ONLY"
      );
    }

    if (!requestedTeamId) {
      throw new AppError(
        "teamId is required in AUCTIONEER bidding mode",
        400,
        "TEAM_ID_REQUIRED"
      );
    }

    const team = await tx.team.findFirst({
      where: { id: requestedTeamId, leagueId },
    });

    if (!team) {
      throw new AppError("Team not found in this league", 404, "TEAM_NOT_FOUND");
    }

    return team;
  }

  const ownedTeams = await tx.team.findMany({
    where: {
      leagueId,
      OR: [
        { ownerId: user.userId },
        { members: { some: { userId: user.userId } } },
      ],
    },
  });

  if (ownedTeams.length === 0) {
    throw new AppError(
      "Only assigned team owners can place bids in TEAM_OWNER mode",
      403,
      "TEAM_OWNER_REQUIRED"
    );
  }

  if (requestedTeamId) {
    const matched = ownedTeams.find((t) => t.id === requestedTeamId);
    if (!matched) {
      throw new AppError(
        "You can only place bids for your own team",
        403,
        "FORBIDDEN_TEAM"
      );
    }
    return matched;
  }

  if (ownedTeams.length > 1) {
    throw new AppError(
      "Specify teamId because you belong to multiple teams in this league",
      400,
      "TEAM_ID_REQUIRED"
    );
  }

  return ownedTeams[0];
}

export async function placeBid(params: {
  leagueId: string;
  auctionId: string;
  user: { userId: string; role: UserRole };
  leagueRole?: LeagueRole;
  input: PlaceBidInput;
}) {
  const { leagueId, auctionId, user, leagueRole, input } = params;

  const bidResult = await prisma.$transaction(
    async (tx) => {
      // Lock auction row first to serialize bid placement against pause/finalization/lot transitions
      const lockedAuctions = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM auctions WHERE id = ${auctionId}::uuid AND league_id = ${leagueId}::uuid FOR UPDATE
      `;

      if (lockedAuctions.length === 0) {
        throw new AppError("Auction not found in this league", 404, "AUCTION_NOT_FOUND");
      }

      const auction = await tx.auction.findFirstOrThrow({
        where: { id: auctionId, leagueId },
      });

      if (auction.status !== AuctionStatus.LIVE) {
        throw new AppError(
          "Bids can only be placed while the auction is live",
          400,
          "AUCTION_NOT_LIVE"
        );
      }

      if (!auction.currentLotId) {
        throw new AppError("No active player lot to bid on", 400, "NO_ACTIVE_LOT");
      }

      if (input.lotId && input.lotId !== auction.currentLotId) {
        throw new AppError("Active player lot has changed", 409, "STALE_LOT");
      }

      // Lock active lot row before evaluating currentBid, highestBidTeamId, and deadlineAt
      await tx.$queryRaw`
        SELECT id FROM auction_lots WHERE id = ${auction.currentLotId}::uuid FOR UPDATE
      `;

      const lot = await tx.auctionLot.findUnique({
        where: { id: auction.currentLotId },
      });

      if (!lot || lot.status !== LotStatus.ACTIVE) {
        throw new AppError("Active lot is not open for bidding", 400, "LOT_NOT_ACTIVE");
      }

      if (
        input.expectedCurrentBid !== undefined &&
        lot.currentBid !== BigInt(input.expectedCurrentBid)
      ) {
        throw new AppError(
          "Current bid changed before your request arrived",
          409,
          "BID_CONFLICT"
        );
      }

      if (lot.deadlineAt && lot.deadlineAt.getTime() <= Date.now()) {
        throw new AppError(
          "Bidding timer has expired for the current lot",
          400,
          "BID_DEADLINE_EXPIRED"
        );
      }

      const candidateTeam = await resolveBiddingTeam(tx, {
        leagueId,
        biddingMode: auction.biddingMode,
        user,
        leagueRole,
        requestedTeamId: input.teamId,
      });

      // Lock team row before reading authoritative purse & squad count
      await tx.$queryRaw`
        SELECT id FROM teams WHERE id = ${candidateTeam.id}::uuid FOR UPDATE
      `;

      const team = await tx.team.findUniqueOrThrow({
        where: { id: candidateTeam.id },
      });

      if (lot.highestBidTeamId === team.id) {
        throw new AppError(
          "This team already holds the highest bid",
          400,
          "ALREADY_HIGHEST_BIDDER"
        );
      }

      const minRequiredBid =
        lot.currentBid === 0n
          ? lot.basePrice
          : lot.currentBid + auction.bidIncrement;

      const bidAmount =
        input.amount !== undefined ? BigInt(input.amount) : minRequiredBid;

      if (bidAmount < minRequiredBid) {
        throw new AppError(
          `Bid must be at least ${minRequiredBid.toString()}`,
          400,
          "BID_TOO_LOW"
        );
      }

      if (bidAmount > team.remainingPurse) {
        throw new AppError(
          "Bid exceeds team's remaining purse",
          400,
          "INSUFFICIENT_PURSE"
        );
      }

      if (auction.maxSquadSize !== null) {
        const currentSquadSize = await tx.player.count({
          where: { soldToTeamId: team.id },
        });
        if (currentSquadSize >= auction.maxSquadSize) {
          throw new AppError(
            "Team has reached the maximum squad size",
            400,
            "MAX_SQUAD_SIZE_REACHED"
          );
        }
      }

      const bid = await tx.bid.create({
        data: {
          auctionLotId: lot.id,
          teamId: team.id,
          amount: bidAmount,
          placedBy: user.userId,
        },
        include: {
          team: {
            select: { id: true, name: true, shortName: true },
          },
          placedByUser: {
            select: { id: true, name: true, role: true },
          },
        },
      });

      let nextDeadlineAt = lot.deadlineAt;
      let timerExtended = false;

      if (auction.extensionSeconds > 0 && lot.deadlineAt) {
        const remainingMs = lot.deadlineAt.getTime() - Date.now();
        const extensionMs = auction.extensionSeconds * 1000;
        if (remainingMs < extensionMs) {
          nextDeadlineAt = new Date(Date.now() + extensionMs);
          timerExtended = true;
        }
      }

      await tx.auctionLot.update({
        where: { id: lot.id },
        data: {
          currentBid: bidAmount,
          highestBidTeamId: team.id,
          ...(timerExtended ? { deadlineAt: nextDeadlineAt } : {}),
        },
      });

      return {
        bid,
        lotId: lot.id,
        deadlineAt: nextDeadlineAt,
        timerExtended,
      };
    },
    {
      isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
      timeout: 10000,
    }
  );

  if (bidResult.timerExtended && bidResult.deadlineAt) {
    scheduleLotTimer(auctionId, bidResult.lotId, bidResult.deadlineAt);
  }

  const state = await getLiveAuctionState(leagueId, auctionId);

  return serializeJson({
    bid: bidResult.bid,
    timerExtended: bidResult.timerExtended,
    ...state,
  });
}

export async function listAuctionBids(leagueId: string, auctionId: string) {
  const auction = await prisma.auction.findFirst({
    where: { id: auctionId, leagueId },
    select: { id: true },
  });

  if (!auction) {
    throw new AppError("Auction not found in this league", 404, "AUCTION_NOT_FOUND");
  }

  const bids = await prisma.bid.findMany({
    where: {
      auctionLot: { auctionId },
    },
    include: {
      team: { select: { id: true, name: true, shortName: true } },
      placedByUser: { select: { id: true, name: true, role: true } },
      auctionLot: {
        select: {
          id: true,
          lotNumber: true,
          player: { select: { id: true, name: true, role: true } },
        },
      },
    },
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  return serializeJson(bids);
}

registerTimerExpirationHandler(async (auctionId, lotId) => {
  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`
      SELECT id FROM auctions WHERE id = ${auctionId}::uuid FOR UPDATE
    `;

    const auction = await tx.auction.findUnique({
      where: { id: auctionId },
    });

    if (!auction || auction.status !== AuctionStatus.LIVE || auction.currentLotId !== lotId) {
      return;
    }

    await tx.$queryRaw`
      SELECT id FROM auction_lots WHERE id = ${lotId}::uuid FOR UPDATE
    `;

    const lot = await tx.auctionLot.findUnique({
      where: { id: lotId },
    });

    if (!lot || lot.status !== LotStatus.ACTIVE || !lot.deadlineAt) {
      return;
    }

    if (lot.deadlineAt.getTime() > Date.now()) {
      scheduleLotTimer(auctionId, lot.id, lot.deadlineAt);
      return;
    }
  });
});
