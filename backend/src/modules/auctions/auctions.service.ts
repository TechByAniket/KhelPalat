import { LotStatus, PlayerAuctionStatus, Prisma } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { AppError, NotFoundError } from '../../utils/errors';
import { BidIncrementTier, parseIncrementTiers } from '../../utils/bidCalculator';

export async function getPrimaryAuction(leagueId: string) {
  let auction = await prisma.auction.findFirst({
    where: { leagueId },
    include: {
      settings: true,
      lots: {
        include: {
          player: {
            include: { category: true, statistics: true },
          },
          highestTeam: { select: { id: true, name: true, shortCode: true, primaryColor: true } },
          winningTeam: { select: { id: true, name: true, shortCode: true, primaryColor: true } },
        },
        orderBy: [{ roundNumber: 'desc' }, { lotOrder: 'asc' }],
      },
    },
    orderBy: { createdAt: 'desc' },
  });

  if (!auction) {
    const league = await prisma.league.findUniqueOrThrow({ where: { id: leagueId } });
    auction = await prisma.auction.create({
      data: {
        leagueId,
        name: `${league.name} Main Auction`,
        status: 'SCHEDULED',
        settings: { create: {} },
      },
      include: {
        settings: true,
        lots: {
          include: {
            player: { include: { category: true, statistics: true } },
            highestTeam: { select: { id: true, name: true, shortCode: true, primaryColor: true } },
            winningTeam: { select: { id: true, name: true, shortCode: true, primaryColor: true } },
          },
        },
      },
    });
  }

  return auction;
}

export interface UpdateAuctionSettingsInput {
  defaultPurse?: number;
  minBasePrice?: number;
  minSquadSize?: number;
  maxSquadSize?: number;
  timerDurationSec?: number;
  antiSnipeThresholdSec?: number;
  antiSnipeExtensionSec?: number;
  bidIncrements?: BidIncrementTier[];
  allowUnsoldReauction?: boolean;
  allowManualOverride?: boolean;
  allowOwnerBidding?: boolean;
  enablePublicDisplay?: boolean;
  showOtherTeamSquads?: boolean;
  purseReservePerSlot?: number | null;
}

export async function updateAuctionSettings(
  leagueId: string,
  auctionId: string,
  input: UpdateAuctionSettingsInput
) {
  const auction = await prisma.auction.findFirst({
    where: { id: auctionId, leagueId },
    include: { settings: true },
  });
  if (!auction) {
    throw new NotFoundError('Auction not found');
  }

  if (
    input.minSquadSize !== undefined &&
    input.maxSquadSize !== undefined &&
    input.minSquadSize > input.maxSquadSize
  ) {
    throw new AppError('Minimum squad size cannot exceed maximum squad size', 400, 'INVALID_SQUAD_BOUNDS');
  }

  const tiers =
    input.bidIncrements !== undefined ? parseIncrementTiers(input.bidIncrements) : undefined;

  return prisma.auctionSettings.upsert({
    where: { auctionId: auction.id },
    create: {
      auctionId: auction.id,
      ...input,
      bidIncrements: (tiers ?? parseIncrementTiers(null)) as unknown as Prisma.InputJsonValue,
    },
    update: {
      ...(input.defaultPurse !== undefined ? { defaultPurse: input.defaultPurse } : {}),
      ...(input.minBasePrice !== undefined ? { minBasePrice: input.minBasePrice } : {}),
      ...(input.minSquadSize !== undefined ? { minSquadSize: input.minSquadSize } : {}),
      ...(input.maxSquadSize !== undefined ? { maxSquadSize: input.maxSquadSize } : {}),
      ...(input.timerDurationSec !== undefined ? { timerDurationSec: input.timerDurationSec } : {}),
      ...(input.antiSnipeThresholdSec !== undefined
        ? { antiSnipeThresholdSec: input.antiSnipeThresholdSec }
        : {}),
      ...(input.antiSnipeExtensionSec !== undefined
        ? { antiSnipeExtensionSec: input.antiSnipeExtensionSec }
        : {}),
      ...(tiers !== undefined ? { bidIncrements: tiers as unknown as Prisma.InputJsonValue } : {}),
      ...(input.allowUnsoldReauction !== undefined
        ? { allowUnsoldReauction: input.allowUnsoldReauction }
        : {}),
      ...(input.allowManualOverride !== undefined
        ? { allowManualOverride: input.allowManualOverride }
        : {}),
      ...(input.allowOwnerBidding !== undefined
        ? { allowOwnerBidding: input.allowOwnerBidding }
        : {}),
      ...(input.enablePublicDisplay !== undefined
        ? { enablePublicDisplay: input.enablePublicDisplay }
        : {}),
      ...(input.showOtherTeamSquads !== undefined
        ? { showOtherTeamSquads: input.showOtherTeamSquads }
        : {}),
      ...(input.purseReservePerSlot !== undefined
        ? { purseReservePerSlot: input.purseReservePerSlot }
        : {}),
    },
  });
}

export async function generateAuctionLots(
  leagueId: string,
  auctionId: string,
  strategy: 'CATEGORY' | 'RANDOM' | 'LOT_NUMBER' = 'CATEGORY'
) {
  const auction = await prisma.auction.findFirst({
    where: { id: auctionId, leagueId },
  });
  if (!auction) {
    throw new NotFoundError('Auction not found');
  }

  // Only include AVAILABLE or UPCOMING players without an existing PENDING/LIVE lot in current round
  const eligiblePlayers = await prisma.player.findMany({
    where: {
      leagueId,
      auctionStatus: { in: [PlayerAuctionStatus.AVAILABLE, PlayerAuctionStatus.UPCOMING] },
    },
    include: { category: true },
  });

  const existingLots = await prisma.auctionLot.findMany({
    where: { auctionId: auction.id, roundNumber: auction.currentRound },
    select: { playerId: true, lotOrder: true },
  });
  const alreadyQueued = new Set(existingLots.map((l) => l.playerId));
  const pendingPlayers = eligiblePlayers.filter((p) => !alreadyQueued.has(p.id));

  if (pendingPlayers.length === 0) {
    return getPrimaryAuction(leagueId);
  }

  if (strategy === 'CATEGORY') {
    pendingPlayers.sort((a, b) => {
      const catDiff = (a.category?.sortOrder ?? 999) - (b.category?.sortOrder ?? 999);
      if (catDiff !== 0) return catDiff;
      return b.basePrice - a.basePrice;
    });
  } else if (strategy === 'RANDOM') {
    for (let i = pendingPlayers.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pendingPlayers[i], pendingPlayers[j]] = [pendingPlayers[j], pendingPlayers[i]];
    }
  } else {
    pendingPlayers.sort((a, b) => (a.lotNumber ?? 99999) - (b.lotNumber ?? 99999));
  }

  let nextOrder =
    existingLots.length > 0 ? Math.max(...existingLots.map((l) => l.lotOrder)) + 1 : 1;

  await prisma.$transaction(async (tx) => {
    for (const player of pendingPlayers) {
      const lotOrder = nextOrder++;
      await tx.auctionLot.create({
        data: {
          auctionId: auction.id,
          playerId: player.id,
          roundNumber: auction.currentRound,
          lotOrder,
          status: LotStatus.PENDING,
          basePrice: player.basePrice,
        },
      });
      await tx.player.update({
        where: { id: player.id },
        data: {
          auctionStatus: PlayerAuctionStatus.UPCOMING,
          lotNumber: lotOrder,
        },
      });
    }
  });

  return getPrimaryAuction(leagueId);
}

export async function reorderPendingLots(
  leagueId: string,
  auctionId: string,
  orderedLotIds: string[]
) {
  const auction = await prisma.auction.findFirst({ where: { id: auctionId, leagueId } });
  if (!auction) {
    throw new NotFoundError('Auction not found');
  }

  const pendingLots = await prisma.auctionLot.findMany({
    where: { auctionId: auction.id, status: LotStatus.PENDING },
  });
  const pendingById = new Map(pendingLots.map((l) => [l.id, l]));

  await prisma.$transaction(async (tx) => {
    let order = 1;
    const seen = new Set<string>();
    for (const lotId of orderedLotIds) {
      const lot = pendingById.get(lotId);
      if (lot && !seen.has(lotId)) {
        seen.add(lotId);
        await tx.auctionLot.update({
          where: { id: lot.id },
          data: { lotOrder: order },
        });
        await tx.player.update({
          where: { id: lot.playerId },
          data: { lotNumber: order },
        });
        order++;
      }
    }
    for (const lot of pendingLots) {
      if (!seen.has(lot.id)) {
        await tx.auctionLot.update({
          where: { id: lot.id },
          data: { lotOrder: order++ },
        });
      }
    }
  });

  return getPrimaryAuction(leagueId);
}

export async function reopenUnsoldPlayers(
  leagueId: string,
  auctionId: string,
  playerIds?: string[]
) {
  const auction = await prisma.auction.findFirst({
    where: { id: auctionId, leagueId },
    include: { settings: true },
  });
  if (!auction) {
    throw new NotFoundError('Auction not found');
  }
  if (auction.settings && !auction.settings.allowUnsoldReauction) {
    throw new AppError('Unsold player re-auction is disabled in league settings', 400, 'REAUCTION_DISABLED');
  }

  const unsoldPlayers = await prisma.player.findMany({
    where: {
      leagueId,
      auctionStatus: PlayerAuctionStatus.UNSOLD,
      ...(playerIds && playerIds.length > 0 ? { id: { in: playerIds } } : {}),
    },
    orderBy: { lotNumber: 'asc' },
  });

  if (unsoldPlayers.length === 0) {
    throw new AppError('No unsold players available to reopen', 400, 'NO_UNSOLD_PLAYERS');
  }

  const nextRound = auction.currentRound + 1;

  await prisma.$transaction(async (tx) => {
    await tx.auction.update({
      where: { id: auction.id },
      data: { currentRound: nextRound },
    });

    let lotOrder = 1;
    for (const player of unsoldPlayers) {
      await tx.auctionLot.create({
        data: {
          auctionId: auction.id,
          playerId: player.id,
          roundNumber: nextRound,
          lotOrder: lotOrder++,
          status: LotStatus.PENDING,
          basePrice: player.basePrice,
          reopenCount: 1,
        },
      });
      await tx.player.update({
        where: { id: player.id },
        data: { auctionStatus: PlayerAuctionStatus.UPCOMING },
      });
    }
  });

  return getPrimaryAuction(leagueId);
}
