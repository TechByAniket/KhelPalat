import {
  AuctionStatus,
  BidStatus,
  LeagueStatus,
  LotStatus,
  PlayerAuctionStatus,
  Prisma,
  PurseTxType,
} from '@prisma/client';
import { prisma } from '../../config/prisma';
import { AppError, ForbiddenError, NotFoundError } from '../../utils/errors';
import {
  calculateMaxAffordableBid,
  getBidSuggestions,
  getNextMinimumBid,
  parseIncrementTiers,
} from '../../utils/bidCalculator';
import { formatPlayerStats } from '../../utils/statsFormatter';

export interface AuctionLiveStats {
  totalPlayersRegistered: number;
  totalPlayersAuctioned: number;
  totalPlayersSold: number;
  totalPlayersUnsold: number;
  remainingPlayers: number;
  totalAuctionSpending: number;
  highestPlayerPurchase: { playerName: string; price: number; teamName: string } | null;
  lowestPlayerPurchase: { playerName: string; price: number; teamName: string } | null;
  averagePlayerPurchasePrice: number;
  highestSpendingTeam: { teamName: string; spent: number } | null;
  lowestSpendingTeam: { teamName: string; spent: number } | null;
  teamWithMostPlayers: { teamName: string; count: number } | null;
  teamWithFewestPlayers: { teamName: string; count: number } | null;
}

export async function getLiveAuctionSnapshot(auctionId: string) {
  const auction = await prisma.auction.findUnique({
    where: { id: auctionId },
    include: {
      league: {
        select: {
          id: true,
          name: true,
          slug: true,
          city: true,
          season: true,
          logoUrl: true,
          status: true,
        },
      },
      settings: true,
    },
  });

  if (!auction) {
    throw new NotFoundError('Auction not found');
  }

  const settings = auction.settings;
  const tiers = parseIncrementTiers(settings?.bidIncrements);
  const reservePerSlot = settings?.purseReservePerSlot ?? settings?.minBasePrice ?? 500;

  const [currentLot, upcomingLots, recentResults, teams, allPlayers, acquisitions, events] =
    await Promise.all([
      auction.currentLotId
        ? prisma.auctionLot.findUnique({
            where: { id: auction.currentLotId },
            include: {
              player: { include: { category: true, statistics: true } },
              highestTeam: {
                select: { id: true, name: true, shortCode: true, primaryColor: true, secondaryColor: true },
              },
              winningTeam: {
                select: { id: true, name: true, shortCode: true, primaryColor: true, secondaryColor: true },
              },
              bids: {
                where: { status: BidStatus.ACCEPTED },
                include: {
                  team: { select: { id: true, name: true, shortCode: true, primaryColor: true } },
                },
                orderBy: { sequenceNumber: 'desc' },
                take: 12,
              },
            },
          })
        : Promise.resolve(null),
      prisma.auctionLot.findMany({
        where: { auctionId, status: LotStatus.PENDING },
        include: {
          player: {
            select: {
              id: true,
              name: true,
              role: true,
              basePrice: true,
              category: { select: { name: true, color: true } },
            },
          },
        },
        orderBy: [{ roundNumber: 'asc' }, { lotOrder: 'asc' }],
        take: 10,
      }),
      prisma.auctionLot.findMany({
        where: { auctionId, status: { in: [LotStatus.SOLD, LotStatus.UNSOLD] } },
        include: {
          player: { select: { id: true, name: true, role: true } },
          winningTeam: { select: { id: true, name: true, shortCode: true, primaryColor: true } },
        },
        orderBy: { updatedAt: 'desc' },
        take: 10,
      }),
      prisma.team.findMany({
        where: { leagueId: auction.leagueId },
        include: {
          players: {
            select: { id: true, name: true, role: true, soldPrice: true },
          },
          _count: { select: { players: true } },
        },
        orderBy: { name: 'asc' },
      }),
      prisma.player.findMany({
        where: { leagueId: auction.leagueId },
        select: { id: true, auctionStatus: true },
      }),
      prisma.playerAcquisition.findMany({
        where: { leagueId: auction.leagueId },
        include: {
          player: { select: { name: true } },
          team: { select: { name: true } },
        },
        orderBy: { purchasePrice: 'desc' },
      }),
      prisma.auctionEvent.findMany({
        where: { auctionId },
        orderBy: { createdAt: 'desc' },
        take: 30,
      }),
    ]);

  const enrichedTeams = teams.map((t) => {
    const acquiredCount = t._count.players;
    const spent = t.initialPurse - t.remainingPurse;
    return {
      id: t.id,
      name: t.name,
      shortCode: t.shortCode,
      logoUrl: t.logoUrl,
      primaryColor: t.primaryColor,
      secondaryColor: t.secondaryColor,
      initialPurse: t.initialPurse,
      remainingPurse: t.remainingPurse,
      amountSpent: spent,
      acquiredCount,
      minSquadSize: t.minSquadSize,
      maxSquadSize: t.maxSquadSize,
      remainingSlots: Math.max(0, t.maxSquadSize - acquiredCount),
      maxAffordableBid: calculateMaxAffordableBid({
        remainingPurse: t.remainingPurse,
        acquiredCount,
        minSquadSize: t.minSquadSize,
        reservePerSlot,
      }),
      players: settings?.showOtherTeamSquads ? t.players : undefined,
    };
  });

  // Compute all 13 live statistics
  const totalPlayersRegistered = allPlayers.length;
  const totalPlayersSold = allPlayers.filter((p) => p.auctionStatus === 'SOLD').length;
  const totalPlayersUnsold = allPlayers.filter((p) => p.auctionStatus === 'UNSOLD').length;
  const totalPlayersAuctioned = totalPlayersSold + totalPlayersUnsold;
  const remainingPlayers = allPlayers.filter(
    (p) => p.auctionStatus === 'AVAILABLE' || p.auctionStatus === 'UPCOMING' || p.auctionStatus === 'LIVE'
  ).length;

  const totalAuctionSpending = acquisitions.reduce((sum, a) => sum + a.purchasePrice, 0);
  const highestAcq = acquisitions[0] ?? null;
  const lowestAcq = acquisitions.length > 0 ? acquisitions[acquisitions.length - 1] : null;
  const averagePlayerPurchasePrice =
    acquisitions.length > 0 ? Math.round(totalAuctionSpending / acquisitions.length) : 0;

  const sortedBySpend = [...enrichedTeams].sort((a, b) => b.amountSpent - a.amountSpent);
  const sortedByCount = [...enrichedTeams].sort((a, b) => b.acquiredCount - a.acquiredCount);

  const stats: AuctionLiveStats = {
    totalPlayersRegistered,
    totalPlayersAuctioned,
    totalPlayersSold,
    totalPlayersUnsold,
    remainingPlayers,
    totalAuctionSpending,
    highestPlayerPurchase: highestAcq
      ? {
          playerName: highestAcq.player.name,
          price: highestAcq.purchasePrice,
          teamName: highestAcq.team.name,
        }
      : null,
    lowestPlayerPurchase: lowestAcq
      ? {
          playerName: lowestAcq.player.name,
          price: lowestAcq.purchasePrice,
          teamName: lowestAcq.team.name,
        }
      : null,
    averagePlayerPurchasePrice,
    highestSpendingTeam:
      sortedBySpend.length > 0
        ? { teamName: sortedBySpend[0].name, spent: sortedBySpend[0].amountSpent }
        : null,
    lowestSpendingTeam:
      sortedBySpend.length > 0
        ? {
            teamName: sortedBySpend[sortedBySpend.length - 1].name,
            spent: sortedBySpend[sortedBySpend.length - 1].amountSpent,
          }
        : null,
    teamWithMostPlayers:
      sortedByCount.length > 0
        ? { teamName: sortedByCount[0].name, count: sortedByCount[0].acquiredCount }
        : null,
    teamWithFewestPlayers:
      sortedByCount.length > 0
        ? {
            teamName: sortedByCount[sortedByCount.length - 1].name,
            count: sortedByCount[sortedByCount.length - 1].acquiredCount,
          }
        : null,
  };

  const formattedLot = currentLot
    ? {
        ...currentLot,
        player: {
          ...currentLot.player,
          formattedStats: formatPlayerStats(currentLot.player.statistics),
        },
        nextValidBids: getBidSuggestions(
          currentLot.currentBid,
          currentLot.basePrice,
          tiers,
          3
        ),
        nextMinimumBid: getNextMinimumBid(
          currentLot.currentBid,
          currentLot.basePrice,
          tiers
        ),
      }
    : null;

  return {
    serverTime: Date.now(),
    auction: {
      id: auction.id,
      leagueId: auction.leagueId,
      name: auction.name,
      status: auction.status,
      currentRound: auction.currentRound,
      publishedResults: auction.publishedResults,
      league: auction.league,
      settings,
    },
    currentLot: formattedLot,
    upcomingLots,
    recentResults,
    teams: enrichedTeams,
    events,
    stats,
  };
}

export async function placeBidTransactional(params: {
  auctionId: string;
  lotId: string;
  teamId: string;
  userId: string;
  amount: number;
  idempotencyKey: string;
  isAuctioneerOverride?: boolean;
}) {
  const result = await prisma.$transaction(async (tx) => {
    // 1. Idempotency check
    const existingBid = await tx.bid.findUnique({
      where: {
        lotId_idempotencyKey: {
          lotId: params.lotId,
          idempotencyKey: params.idempotencyKey,
        },
      },
    });
    if (existingBid) {
      return {
        idempotent: true,
        bid: existingBid,
        previousHighestTeamId: null as string | null,
        biddingEndsAt: null as Date | null,
        extended: false,
      };
    }

    // 2. Lock lot and team rows in deterministic order to avoid deadlocks
    const lotRows = await tx.$queryRaw<
      {
        id: string;
        auctionId: string;
        playerId: string;
        status: LotStatus;
        basePrice: number;
        currentBid: number | null;
        highestTeamId: string | null;
        biddingEndsAt: Date | null;
      }[]
    >`
      SELECT id, "auctionId", "playerId", status, "basePrice", "currentBid", "highestTeamId", "biddingEndsAt"
      FROM "AuctionLot"
      WHERE id = ${params.lotId}
      FOR UPDATE
    `;

    const lot = lotRows[0];
    if (!lot || lot.auctionId !== params.auctionId) {
      throw new NotFoundError('Auction lot not found');
    }

    const auction = await tx.auction.findUnique({
      where: { id: params.auctionId },
      include: { settings: true },
    });
    if (!auction) {
      throw new NotFoundError('Auction not found');
    }
    if (auction.status !== AuctionStatus.LIVE) {
      throw new AppError('Auction is not currently live', 400, 'AUCTION_NOT_LIVE');
    }
    if (lot.status !== LotStatus.LIVE) {
      throw new AppError('This player lot is no longer open for bidding', 400, 'LOT_NOT_LIVE');
    }

    const now = new Date();
    if (!lot.biddingEndsAt || now.getTime() > lot.biddingEndsAt.getTime()) {
      throw new AppError('Auction countdown timer has expired', 400, 'TIMER_EXPIRED');
    }

    const settings = auction.settings;
    if (!params.isAuctioneerOverride && settings && !settings.allowOwnerBidding) {
      throw new ForbiddenError('Team owner bidding is disabled for this auction');
    }

    const teamRows = await tx.$queryRaw<
      {
        id: string;
        leagueId: string;
        name: string;
        shortCode: string;
        remainingPurse: number;
        maxSquadSize: number;
        minSquadSize: number;
        maxOverseas: number | null;
      }[]
    >`
      SELECT id, "leagueId", name, "shortCode", "remainingPurse", "maxSquadSize", "minSquadSize", "maxOverseas"
      FROM "Team"
      WHERE id = ${params.teamId}
      FOR UPDATE
    `;

    const team = teamRows[0];
    if (!team || team.leagueId !== auction.leagueId) {
      throw new NotFoundError('Team not found in this league');
    }

    if (lot.highestTeamId === team.id) {
      throw new AppError('Your team already holds the highest bid', 400, 'CANNOT_OUTBID_SELF');
    }

    const tiers = parseIncrementTiers(settings?.bidIncrements);
    const minValidBid = getNextMinimumBid(lot.currentBid, lot.basePrice, tiers);
    if (params.amount < minValidBid) {
      throw new AppError(
        `Bid must be at least ₹${minValidBid}`,
        400,
        'BID_TOO_LOW',
        { minValidBid }
      );
    }

    const player = await tx.player.findUniqueOrThrow({
      where: { id: lot.playerId },
      include: { category: true },
    });

    const acquiredPlayers = await tx.player.findMany({
      where: { teamId: team.id },
      select: { id: true, isOverseas: true, categoryId: true },
    });

    if (acquiredPlayers.length >= team.maxSquadSize) {
      throw new AppError('Team squad limit reached', 400, 'SQUAD_FULL');
    }

    if (player.isOverseas && team.maxOverseas !== null) {
      const overseasCount = acquiredPlayers.filter((p) => p.isOverseas).length;
      if (overseasCount >= team.maxOverseas) {
        throw new AppError('Maximum overseas player limit reached', 400, 'MAX_OVERSEAS_REACHED');
      }
    }

    if (player.category?.maxPerTeam !== null && player.category?.maxPerTeam !== undefined) {
      const catCount = acquiredPlayers.filter((p) => p.categoryId === player.categoryId).length;
      if (catCount >= player.category.maxPerTeam) {
        throw new AppError(
          `Maximum ${player.category.name} player limit reached for your squad`,
          400,
          'MAX_CATEGORY_REACHED'
        );
      }
    }

    const reservePerSlot = settings?.purseReservePerSlot ?? settings?.minBasePrice ?? 500;
    const maxAffordable = calculateMaxAffordableBid({
      remainingPurse: team.remainingPurse,
      acquiredCount: acquiredPlayers.length,
      minSquadSize: team.minSquadSize,
      reservePerSlot,
    });

    if (params.amount > team.remainingPurse) {
      throw new AppError('Insufficient remaining purse for this bid', 400, 'INSUFFICIENT_PURSE');
    }
    if (params.amount > maxAffordable) {
      throw new AppError(
        `Bid exceeds purse protection limit (max allowed ₹${maxAffordable} to preserve minimum squad)`,
        400,
        'PURSE_PROTECTION_VIOLATION',
        { maxAffordable }
      );
    }

    const seqAgg = await tx.bid.aggregate({
      where: { lotId: lot.id },
      _max: { sequenceNumber: true },
    });
    const nextSeq = (seqAgg._max.sequenceNumber ?? 0) + 1;

    const bid = await tx.bid.create({
      data: {
        auctionId: auction.id,
        lotId: lot.id,
        teamId: team.id,
        userId: params.userId,
        amount: params.amount,
        sequenceNumber: nextSeq,
        idempotencyKey: params.idempotencyKey,
        status: BidStatus.ACCEPTED,
      },
    });

    // Anti-sniping timer extension
    let nextEndsAt = lot.biddingEndsAt;
    let extended = false;
    const thresholdMs = (settings?.antiSnipeThresholdSec ?? 5) * 1000;
    const extensionMs = (settings?.antiSnipeExtensionSec ?? 10) * 1000;

    if (extensionMs > 0 && lot.biddingEndsAt.getTime() - now.getTime() <= thresholdMs) {
      nextEndsAt = new Date(now.getTime() + extensionMs);
      extended = true;
    }

    await tx.auctionLot.update({
      where: { id: lot.id },
      data: {
        currentBid: params.amount,
        highestTeamId: team.id,
        highestUserId: params.userId,
        biddingEndsAt: nextEndsAt,
      },
    });

    await tx.auctionEvent.create({
      data: {
        leagueId: auction.leagueId,
        auctionId: auction.id,
        lotId: lot.id,
        teamId: team.id,
        userId: params.userId,
        type: extended ? 'BID_EXTENDED' : 'BID_PLACED',
        message: `${team.name} bid ₹${params.amount.toLocaleString('en-IN')} for ${player.name}${
          extended ? ' (Timer Extended)' : ''
        }`,
        payload: { amount: params.amount, teamId: team.id, teamName: team.name, extended },
      },
    });

    if (lot.highestTeamId) {
      const prevOwners = await tx.leagueMember.findMany({
        where: { leagueId: auction.leagueId, teamId: lot.highestTeamId, status: 'ACTIVE' },
        select: { userId: true },
      });
      if (prevOwners.length > 0) {
        await tx.notification.createMany({
          data: prevOwners.map((o) => ({
            leagueId: auction.leagueId,
            userId: o.userId,
            teamId: lot.highestTeamId!,
            type: 'OUTBID',
            title: 'Outbid Alert',
            message: `${team.name} outbid you with ₹${params.amount.toLocaleString('en-IN')} for ${player.name}`,
          })),
        });
      }
    }

    return {
      idempotent: false,
      bid,
      previousHighestTeamId: lot.highestTeamId,
      biddingEndsAt: nextEndsAt,
      extended,
      leagueId: auction.leagueId,
    };
  });

  const snapshot = await getLiveAuctionSnapshot(params.auctionId);
  return { ...result, snapshot };
}

export async function startAuction(leagueId: string, auctionId: string, userId: string) {
  const auction = await prisma.auction.findFirst({ where: { id: auctionId, leagueId } });
  if (!auction) throw new NotFoundError('Auction not found');
  if (auction.status === AuctionStatus.COMPLETED) {
    throw new AppError('Completed auction cannot be restarted', 400, 'AUCTION_COMPLETED');
  }

  await prisma.$transaction(async (tx) => {
    await tx.auction.update({
      where: { id: auction.id },
      data: {
        status: AuctionStatus.LIVE,
        startedAt: auction.startedAt ?? new Date(),
      },
    });
    await tx.league.update({
      where: { id: leagueId },
      data: { status: LeagueStatus.AUCTION_LIVE },
    });
    await tx.auctionEvent.create({
      data: {
        leagueId,
        auctionId: auction.id,
        userId,
        type: 'AUCTION_STARTED',
        message: 'Live auction started',
      },
    });
  });

  return getLiveAuctionSnapshot(auctionId);
}

export async function pauseAuction(leagueId: string, auctionId: string, userId: string) {
  const auction = await prisma.auction.findFirst({ where: { id: auctionId, leagueId } });
  if (!auction) throw new NotFoundError('Auction not found');
  if (auction.status !== AuctionStatus.LIVE) {
    throw new AppError('Only a live auction can be paused', 400, 'AUCTION_NOT_LIVE');
  }

  await prisma.$transaction(async (tx) => {
    if (auction.currentLotId) {
      const lot = await tx.auctionLot.findUnique({ where: { id: auction.currentLotId } });
      if (lot && lot.status === LotStatus.LIVE && lot.biddingEndsAt) {
        const remainingMs = Math.max(0, lot.biddingEndsAt.getTime() - Date.now());
        await tx.auctionLot.update({
          where: { id: lot.id },
          data: { pausedRemainingMs: remainingMs },
        });
      }
    }
    await tx.auction.update({
      where: { id: auction.id },
      data: { status: AuctionStatus.PAUSED },
    });
    await tx.league.update({
      where: { id: leagueId },
      data: { status: LeagueStatus.AUCTION_PAUSED },
    });
    await tx.auctionEvent.create({
      data: {
        leagueId,
        auctionId: auction.id,
        userId,
        type: 'AUCTION_PAUSED',
        message: 'Auction paused by auctioneer',
      },
    });
  });

  return getLiveAuctionSnapshot(auctionId);
}

export async function resumeAuction(leagueId: string, auctionId: string, userId: string) {
  const auction = await prisma.auction.findFirst({
    where: { id: auctionId, leagueId },
    include: { settings: true },
  });
  if (!auction) throw new NotFoundError('Auction not found');
  if (auction.status !== AuctionStatus.PAUSED) {
    throw new AppError('Auction is not paused', 400, 'AUCTION_NOT_PAUSED');
  }

  let restoredEndsAt: Date | null = null;

  await prisma.$transaction(async (tx) => {
    if (auction.currentLotId) {
      const lot = await tx.auctionLot.findUnique({ where: { id: auction.currentLotId } });
      if (lot && lot.status === LotStatus.LIVE) {
        const ms =
          lot.pausedRemainingMs && lot.pausedRemainingMs > 1000
            ? lot.pausedRemainingMs
            : (auction.settings?.timerDurationSec ?? 30) * 1000;
        restoredEndsAt = new Date(Date.now() + ms);
        await tx.auctionLot.update({
          where: { id: lot.id },
          data: { biddingEndsAt: restoredEndsAt, pausedRemainingMs: null },
        });
      }
    }
    await tx.auction.update({
      where: { id: auction.id },
      data: { status: AuctionStatus.LIVE },
    });
    await tx.league.update({
      where: { id: leagueId },
      data: { status: LeagueStatus.AUCTION_LIVE },
    });
    await tx.auctionEvent.create({
      data: {
        leagueId,
        auctionId: auction.id,
        userId,
        type: 'AUCTION_RESUMED',
        message: 'Auction resumed',
      },
    });
  });

  const snapshot = await getLiveAuctionSnapshot(auctionId);
  return { snapshot, restoredEndsAt };
}

export async function loadNextLot(
  leagueId: string,
  auctionId: string,
  userId: string,
  specificLotId?: string
) {
  const auction = await prisma.auction.findFirst({
    where: { id: auctionId, leagueId },
    include: { settings: true },
  });
  if (!auction) throw new NotFoundError('Auction not found');
  if (auction.status === AuctionStatus.COMPLETED) {
    throw new AppError('Auction is already completed', 400, 'AUCTION_COMPLETED');
  }

  if (auction.currentLotId) {
    const activeLot = await prisma.auctionLot.findUnique({ where: { id: auction.currentLotId } });
    if (activeLot && activeLot.status === LotStatus.LIVE) {
      throw new AppError(
        'Close or skip the current live lot before loading the next player',
        400,
        'LOT_ALREADY_LIVE'
      );
    }
  }

  const nextLot = specificLotId
    ? await prisma.auctionLot.findFirst({
        where: { id: specificLotId, auctionId, status: LotStatus.PENDING },
        include: { player: true },
      })
    : await prisma.auctionLot.findFirst({
        where: { auctionId, status: LotStatus.PENDING },
        include: { player: true },
        orderBy: [{ roundNumber: 'asc' }, { lotOrder: 'asc' }],
      });

  if (!nextLot) {
    throw new AppError('No pending player lots remaining in the queue', 400, 'NO_PENDING_LOTS');
  }

  const timerSec = auction.settings?.timerDurationSec ?? 30;
  const now = new Date();
  const endsAt = new Date(now.getTime() + timerSec * 1000);

  await prisma.$transaction(async (tx) => {
    if (auction.status === AuctionStatus.SCHEDULED) {
      await tx.auction.update({
        where: { id: auction.id },
        data: { status: AuctionStatus.LIVE, startedAt: auction.startedAt ?? now, currentLotId: nextLot.id },
      });
      await tx.league.update({
        where: { id: leagueId },
        data: { status: LeagueStatus.AUCTION_LIVE },
      });
    } else {
      await tx.auction.update({
        where: { id: auction.id },
        data: { currentLotId: nextLot.id },
      });
    }

    await tx.auctionLot.update({
      where: { id: nextLot.id },
      data: {
        status: LotStatus.LIVE,
        biddingStartedAt: now,
        biddingEndsAt: endsAt,
        pausedRemainingMs: null,
      },
    });

    await tx.player.update({
      where: { id: nextLot.playerId },
      data: { auctionStatus: PlayerAuctionStatus.LIVE },
    });

    await tx.auctionEvent.create({
      data: {
        leagueId,
        auctionId: auction.id,
        lotId: nextLot.id,
        userId,
        type: 'LOT_STARTED',
        message: `Lot #${nextLot.lotOrder}: ${nextLot.player.name} on the block (Base ₹${nextLot.basePrice.toLocaleString('en-IN')})`,
      },
    });
  });

  const snapshot = await getLiveAuctionSnapshot(auctionId);
  return { snapshot, endsAt };
}

export async function extendLotTimer(
  leagueId: string,
  auctionId: string,
  seconds: number,
  userId: string
) {
  const auction = await prisma.auction.findFirst({ where: { id: auctionId, leagueId } });
  if (!auction || !auction.currentLotId) {
    throw new AppError('No active lot to extend', 400, 'NO_ACTIVE_LOT');
  }

  const lot = await prisma.auctionLot.findUnique({
    where: { id: auction.currentLotId },
    include: { player: true },
  });
  if (!lot || lot.status !== LotStatus.LIVE) {
    throw new AppError('Current lot is not live', 400, 'LOT_NOT_LIVE');
  }

  const baseTime = Math.max(Date.now(), lot.biddingEndsAt?.getTime() ?? Date.now());
  const nextEndsAt = new Date(baseTime + seconds * 1000);

  await prisma.$transaction(async (tx) => {
    await tx.auctionLot.update({
      where: { id: lot.id },
      data: { biddingEndsAt: nextEndsAt },
    });
    await tx.auctionEvent.create({
      data: {
        leagueId,
        auctionId,
        lotId: lot.id,
        userId,
        type: 'TIMER_EXTENDED',
        message: `Auctioneer extended timer by +${seconds}s for ${lot.player.name}`,
      },
    });
  });

  const snapshot = await getLiveAuctionSnapshot(auctionId);
  return { snapshot, endsAt: nextEndsAt };
}

export async function resolveLot(
  auctionId: string,
  lotId: string,
  mode: 'TIMER_EXPIRED' | 'MANUAL_SOLD' | 'MANUAL_UNSOLD' | 'SKIP',
  actorUserId?: string
) {
  const outcome = await prisma.$transaction(async (tx) => {
    const lotRows = await tx.$queryRaw<
      {
        id: string;
        auctionId: string;
        playerId: string;
        status: LotStatus;
        currentBid: number | null;
        highestTeamId: string | null;
      }[]
    >`
      SELECT id, "auctionId", "playerId", status, "currentBid", "highestTeamId"
      FROM "AuctionLot"
      WHERE id = ${lotId}
      FOR UPDATE
    `;

    const lot = lotRows[0];
    if (!lot || lot.auctionId !== auctionId) {
      return { alreadyResolved: true as const, resultStatus: null };
    }

    if (lot.status !== LotStatus.LIVE) {
      return { alreadyResolved: true as const, resultStatus: lot.status };
    }

    const auction = await tx.auction.findUniqueOrThrow({ where: { id: auctionId } });
    const player = await tx.player.findUniqueOrThrow({ where: { id: lot.playerId } });

    if (mode === 'SKIP') {
      await tx.auctionLot.update({
        where: { id: lot.id },
        data: { status: LotStatus.SKIPPED, biddingEndsAt: null, pausedRemainingMs: null },
      });
      await tx.player.update({
        where: { id: player.id },
        data: { auctionStatus: PlayerAuctionStatus.AVAILABLE },
      });
      await tx.auctionEvent.create({
        data: {
          leagueId: auction.leagueId,
          auctionId,
          lotId: lot.id,
          userId: actorUserId ?? null,
          type: 'PLAYER_SKIPPED',
          message: `${player.name} was skipped by auctioneer`,
        },
      });
      return { alreadyResolved: false as const, resultStatus: LotStatus.SKIPPED, player, winningTeam: null, price: null };
    }

    const hasValidBid = Boolean(lot.highestTeamId && lot.currentBid !== null);

    if (mode === 'MANUAL_SOLD' && !hasValidBid) {
      throw new AppError('Cannot mark SOLD without any bid', 400, 'NO_BID_TO_SELL');
    }

    if (hasValidBid && mode !== 'MANUAL_UNSOLD') {
      const teamRows = await tx.$queryRaw<
        { id: string; name: string; initialPurse: number; remainingPurse: number }[]
      >`
        SELECT id, name, "initialPurse", "remainingPurse"
        FROM "Team"
        WHERE id = ${lot.highestTeamId!}
        FOR UPDATE
      `;
      const team = teamRows[0];
      const finalPrice = lot.currentBid!;

      if (!team || team.remainingPurse < finalPrice) {
        throw new AppError('Winning team purse is insufficient', 400, 'INSUFFICIENT_PURSE');
      }

      const newBalance = team.remainingPurse - finalPrice;

      await tx.team.update({
        where: { id: team.id },
        data: { remainingPurse: newBalance },
      });

      await tx.playerAcquisition.create({
        data: {
          leagueId: auction.leagueId,
          auctionId,
          lotId: lot.id,
          playerId: player.id,
          teamId: team.id,
          purchasePrice: finalPrice,
        },
      });

      await tx.teamPurseTransaction.create({
        data: {
          leagueId: auction.leagueId,
          teamId: team.id,
          auctionId,
          playerId: player.id,
          type: PurseTxType.PLAYER_PURCHASE,
          amount: -finalPrice,
          balanceAfter: newBalance,
          description: `Acquired ${player.name} for ₹${finalPrice.toLocaleString('en-IN')}`,
        },
      });

      await tx.player.update({
        where: { id: player.id },
        data: {
          auctionStatus: PlayerAuctionStatus.SOLD,
          teamId: team.id,
          soldPrice: finalPrice,
        },
      });

      await tx.auctionLot.update({
        where: { id: lot.id },
        data: {
          status: LotStatus.SOLD,
          finalPrice,
          winningTeamId: team.id,
          biddingEndsAt: null,
          pausedRemainingMs: null,
        },
      });

      await tx.auctionEvent.create({
        data: {
          leagueId: auction.leagueId,
          auctionId,
          lotId: lot.id,
          teamId: team.id,
          userId: actorUserId ?? null,
          type: 'PLAYER_SOLD',
          message: `${player.name} SOLD to ${team.name} for ₹${finalPrice.toLocaleString('en-IN')}`,
          payload: { playerId: player.id, teamId: team.id, price: finalPrice },
        },
      });

      // Notify winning team + low purse warning if < 20%
      const owners = await tx.leagueMember.findMany({
        where: { leagueId: auction.leagueId, teamId: team.id, status: 'ACTIVE' },
        select: { userId: true },
      });
      if (owners.length > 0) {
        await tx.notification.createMany({
          data: owners.map((o) => ({
            leagueId: auction.leagueId,
            userId: o.userId,
            teamId: team.id,
            type: 'PLAYER_SOLD',
            title: 'Player Acquired!',
            message: `${player.name} joined ${team.name} for ₹${finalPrice.toLocaleString('en-IN')}`,
          })),
        });
        if (newBalance < team.initialPurse * 0.2) {
          await tx.notification.createMany({
            data: owners.map((o) => ({
              leagueId: auction.leagueId,
              userId: o.userId,
              teamId: team.id,
              type: 'LOW_PURSE',
              title: 'Low Purse Warning',
              message: `${team.name} has ₹${newBalance.toLocaleString('en-IN')} remaining (<20% purse)`,
            })),
          });
        }
      }

      return {
        alreadyResolved: false as const,
        resultStatus: LotStatus.SOLD,
        player,
        winningTeam: team,
        price: finalPrice,
      };
    }

    // Mark UNSOLD
    await tx.auctionLot.update({
      where: { id: lot.id },
      data: { status: LotStatus.UNSOLD, biddingEndsAt: null, pausedRemainingMs: null },
    });
    await tx.player.update({
      where: { id: player.id },
      data: { auctionStatus: PlayerAuctionStatus.UNSOLD },
    });
    await tx.auctionEvent.create({
      data: {
        leagueId: auction.leagueId,
        auctionId,
        lotId: lot.id,
        userId: actorUserId ?? null,
        type: 'PLAYER_UNSOLD',
        message: `${player.name} went UNSOLD`,
      },
    });

    return {
      alreadyResolved: false as const,
      resultStatus: LotStatus.UNSOLD,
      player,
      winningTeam: null,
      price: null,
    };
  });

  const snapshot = await getLiveAuctionSnapshot(auctionId);
  return { ...outcome, snapshot };
}

export async function manualOverrideLot(
  leagueId: string,
  auctionId: string,
  lotId: string,
  input: {
    action: 'REVERT_TO_UNSOLD' | 'REASSIGN_SOLD';
    teamId?: string;
    price?: number;
    reason: string;
  },
  actorUserId: string
) {
  if (!input.reason || input.reason.trim().length < 3) {
    throw new AppError('A clear reason is mandatory for manual overrides', 400, 'REASON_REQUIRED');
  }

  const auction = await prisma.auction.findFirst({
    where: { id: auctionId, leagueId },
    include: { settings: true },
  });
  if (!auction) throw new NotFoundError('Auction not found');
  if (auction.settings && !auction.settings.allowManualOverride) {
    throw new ForbiddenError('Manual overrides are disabled in auction settings');
  }

  await prisma.$transaction(async (tx) => {
    const lot = await tx.auctionLot.findFirst({
      where: { id: lotId, auctionId },
      include: { player: true, acquisition: true },
    });
    if (!lot) throw new NotFoundError('Lot not found');

    const beforeState = {
      lotStatus: lot.status,
      winningTeamId: lot.winningTeamId,
      finalPrice: lot.finalPrice,
      playerStatus: lot.player.auctionStatus,
    };

    // Refund previous acquisition if any
    if (lot.acquisition) {
      const prevTeam = await tx.team.findUniqueOrThrow({
        where: { id: lot.acquisition.teamId },
      });
      const refundedBalance = prevTeam.remainingPurse + lot.acquisition.purchasePrice;
      await tx.team.update({
        where: { id: prevTeam.id },
        data: { remainingPurse: refundedBalance },
      });
      await tx.teamPurseTransaction.create({
        data: {
          leagueId,
          teamId: prevTeam.id,
          auctionId,
          playerId: lot.playerId,
          type: PurseTxType.OVERRIDE_REFUND,
          amount: lot.acquisition.purchasePrice,
          balanceAfter: refundedBalance,
          description: `Override refund for ${lot.player.name}: ${input.reason.trim()}`,
        },
      });
      await tx.playerAcquisition.delete({ where: { id: lot.acquisition.id } });
    }

    let afterState: Record<string, unknown>;

    if (input.action === 'REVERT_TO_UNSOLD') {
      await tx.auctionLot.update({
        where: { id: lot.id },
        data: {
          status: LotStatus.UNSOLD,
          winningTeamId: null,
          finalPrice: null,
        },
      });
      await tx.player.update({
        where: { id: lot.playerId },
        data: {
          auctionStatus: PlayerAuctionStatus.UNSOLD,
          teamId: null,
          soldPrice: null,
        },
      });
      afterState = { lotStatus: 'UNSOLD', winningTeamId: null, finalPrice: null };
    } else {
      if (!input.teamId || !input.price || input.price <= 0) {
        throw new AppError('Team and positive price are required to reassign player', 400, 'INVALID_OVERRIDE');
      }
      const newTeam = await tx.team.findFirst({
        where: { id: input.teamId, leagueId },
      });
      if (!newTeam) throw new NotFoundError('Target team not found');
      if (newTeam.remainingPurse < input.price) {
        throw new AppError('Target team has insufficient purse', 400, 'INSUFFICIENT_PURSE');
      }

      const newBalance = newTeam.remainingPurse - input.price;
      await tx.team.update({
        where: { id: newTeam.id },
        data: { remainingPurse: newBalance },
      });
      await tx.playerAcquisition.create({
        data: {
          leagueId,
          auctionId,
          lotId: lot.id,
          playerId: lot.playerId,
          teamId: newTeam.id,
          purchasePrice: input.price,
        },
      });
      await tx.teamPurseTransaction.create({
        data: {
          leagueId,
          teamId: newTeam.id,
          auctionId,
          playerId: lot.playerId,
          type: PurseTxType.PLAYER_PURCHASE,
          amount: -input.price,
          balanceAfter: newBalance,
          description: `Manual override assignment of ${lot.player.name} (${input.reason.trim()})`,
        },
      });
      await tx.auctionLot.update({
        where: { id: lot.id },
        data: {
          status: LotStatus.SOLD,
          winningTeamId: newTeam.id,
          finalPrice: input.price,
        },
      });
      await tx.player.update({
        where: { id: lot.playerId },
        data: {
          auctionStatus: PlayerAuctionStatus.SOLD,
          teamId: newTeam.id,
          soldPrice: input.price,
        },
      });
      afterState = {
        lotStatus: 'SOLD',
        winningTeamId: newTeam.id,
        finalPrice: input.price,
      };
    }

    await tx.auditLog.create({
      data: {
        leagueId,
        userId: actorUserId,
        action: `AUCTION_OVERRIDE_${input.action}`,
        entityType: 'AuctionLot',
        entityId: lot.id,
        reason: input.reason.trim(),
        beforeState: beforeState as Prisma.InputJsonValue,
        afterState: afterState as Prisma.InputJsonValue,
      },
    });

    await tx.auctionEvent.create({
      data: {
        leagueId,
        auctionId,
        lotId: lot.id,
        userId: actorUserId,
        type: 'MANUAL_OVERRIDE',
        message: `Manual override on ${lot.player.name}: ${input.reason.trim()}`,
      },
    });
  });

  return getLiveAuctionSnapshot(auctionId);
}

export async function completeAuction(leagueId: string, auctionId: string, userId: string) {
  const auction = await prisma.auction.findFirst({ where: { id: auctionId, leagueId } });
  if (!auction) throw new NotFoundError('Auction not found');

  await prisma.$transaction(async (tx) => {
    await tx.auction.update({
      where: { id: auction.id },
      data: { status: AuctionStatus.COMPLETED, endedAt: new Date() },
    });
    await tx.league.update({
      where: { id: leagueId },
      data: { status: LeagueStatus.AUCTION_COMPLETED },
    });
    await tx.auctionEvent.create({
      data: {
        leagueId,
        auctionId: auction.id,
        userId,
        type: 'AUCTION_COMPLETED',
        message: 'Auction marked completed',
      },
    });
  });

  return getLiveAuctionSnapshot(auctionId);
}
