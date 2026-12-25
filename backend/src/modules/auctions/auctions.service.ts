import crypto from "node:crypto";
import { AuctionStatus, LotStatus, PlayerStatus, Prisma } from "@prisma/client";
import { prisma } from "../../config/prisma";
import { AppError } from "../../utils/errors";
import { serializeJson } from "../../utils/serialize";
import { DEFAULT_SLAB_MAX_BID_AMOUNT } from "./bidSlabs";
import { clearAuctionTimer } from "./timerManager";
import {
  AddAuctionLotsInput,
  CreateAuctionInput,
  UpdateAuctionInput,
} from "./auctions.validation";

const lotDetailInclude = {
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
} satisfies Prisma.AuctionLotInclude;

export async function createAuction(leagueId: string, input: CreateAuctionInput) {
  const useBidSlabs = Boolean(input.useBidSlabs);
  const maxBidAmount =
    input.maxBidAmount !== undefined
      ? input.maxBidAmount !== null
        ? BigInt(input.maxBidAmount)
        : null
      : useBidSlabs
      ? DEFAULT_SLAB_MAX_BID_AMOUNT
      : null;

  const auction = await prisma.auction.create({
    data: {
      leagueId,
      name: input.name,
      biddingMode: input.biddingMode,
      status: AuctionStatus.DRAFT,
      bidIncrement: BigInt(input.bidIncrement),
      useBidSlabs,
      maxBidAmount,
      timerSeconds: input.timerSeconds,
      extensionSeconds: input.extensionSeconds,
      minSquadSize: input.minSquadSize ?? null,
      maxSquadSize: input.maxSquadSize ?? null,
    },
    include: {
      _count: { select: { lots: true } },
    },
  });

  return serializeJson(auction);
}

export async function listLeagueAuctions(leagueId: string) {
  const auctions = await prisma.auction.findMany({
    where: { leagueId },
    include: {
      currentLot: {
        include: lotDetailInclude,
      },
      _count: {
        select: { lots: true },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  return serializeJson(auctions);
}

export async function getAuctionById(leagueId: string, auctionId: string) {
  const auction = await prisma.auction.findFirst({
    where: { id: auctionId, leagueId },
    include: {
      league: {
        select: {
          id: true,
          name: true,
          season: true,
          status: true,
        },
      },
      currentLot: {
        include: lotDetailInclude,
      },
      lots: {
        include: lotDetailInclude,
        orderBy: { lotNumber: "asc" },
      },
      _count: {
        select: { lots: true },
      },
    },
  });

  if (!auction) {
    throw new AppError("Auction not found in this league", 404, "AUCTION_NOT_FOUND");
  }

  return serializeJson(auction);
}

export async function updateAuctionConfig(
  leagueId: string,
  auctionId: string,
  input: UpdateAuctionInput
) {
  const existing = await prisma.auction.findFirst({
    where: { id: auctionId, leagueId },
  });

  if (!existing) {
    throw new AppError("Auction not found in this league", 404, "AUCTION_NOT_FOUND");
  }

  if (existing.status === AuctionStatus.COMPLETED) {
    throw new AppError(
      "Cannot modify configuration of a completed auction",
      400,
      "AUCTION_COMPLETED"
    );
  }

  if (
    input.biddingMode !== undefined &&
    input.biddingMode !== existing.biddingMode &&
    existing.status === AuctionStatus.LIVE
  ) {
    throw new AppError(
      "Pause the auction before changing the bidding mode",
      400,
      "AUCTION_CONFIG_LOCKED"
    );
  }

  const nextMin =
    input.minSquadSize !== undefined ? input.minSquadSize : existing.minSquadSize;
  const nextMax =
    input.maxSquadSize !== undefined ? input.maxSquadSize : existing.maxSquadSize;

  if (nextMin !== null && nextMax !== null && nextMax < nextMin) {
    throw new AppError(
      "maxSquadSize must be greater than or equal to minSquadSize",
      400,
      "INVALID_SQUAD_RULES"
    );
  }

  const data: Prisma.AuctionUpdateInput = {};
  if (input.name !== undefined) data.name = input.name;
  if (input.biddingMode !== undefined) data.biddingMode = input.biddingMode;
  if (input.bidIncrement !== undefined) data.bidIncrement = BigInt(input.bidIncrement);
  if (input.useBidSlabs !== undefined) {
    data.useBidSlabs = input.useBidSlabs;
    if (input.maxBidAmount === undefined) {
      data.maxBidAmount = input.useBidSlabs
        ? existing.maxBidAmount ?? DEFAULT_SLAB_MAX_BID_AMOUNT
        : null;
    }
  }
  if (input.maxBidAmount !== undefined) {
    data.maxBidAmount =
      input.maxBidAmount !== null ? BigInt(input.maxBidAmount) : null;
  }
  if (input.timerSeconds !== undefined) data.timerSeconds = input.timerSeconds;
  if (input.extensionSeconds !== undefined) {
    data.extensionSeconds = input.extensionSeconds;
  }
  if (input.minSquadSize !== undefined) data.minSquadSize = input.minSquadSize;
  if (input.maxSquadSize !== undefined) data.maxSquadSize = input.maxSquadSize;

  const updated = await prisma.$transaction(async (tx) => {
    if (input.timerSeconds === 0 && existing.currentLotId) {
      await tx.auctionLot.update({
        where: { id: existing.currentLotId },
        data: {
          deadlineAt: null,
          pausedRemainingMs: null,
        },
      });
    }

    return tx.auction.update({
      where: { id: existing.id },
      data,
      include: {
        _count: { select: { lots: true } },
      },
    });
  });

  if (input.timerSeconds === 0) {
    clearAuctionTimer(existing.id);
  }

  return serializeJson(updated);
}

export async function deleteAuction(leagueId: string, auctionId: string) {
  const existing = await prisma.auction.findFirst({
    where: { id: auctionId, leagueId },
    select: { id: true, status: true },
  });

  if (!existing) {
    throw new AppError("Auction not found in this league", 404, "AUCTION_NOT_FOUND");
  }

  if (existing.status === AuctionStatus.LIVE) {
    throw new AppError("Cannot delete a live auction", 400, "AUCTION_LIVE");
  }

  await prisma.auction.delete({
    where: { id: existing.id },
  });
}

export function shufflePlayersCrypto<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = crypto.randomInt(0, i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export async function listAuctionLots(leagueId: string, auctionId: string) {
  const auction = await prisma.auction.findFirst({
    where: { id: auctionId, leagueId },
    select: { id: true },
  });

  if (!auction) {
    throw new AppError("Auction not found in this league", 404, "AUCTION_NOT_FOUND");
  }

  const lots = await prisma.auctionLot.findMany({
    where: { auctionId },
    include: lotDetailInclude,
    orderBy: { lotNumber: "asc" },
  });

  return serializeJson(lots);
}

export async function addPlayersToAuction(
  leagueId: string,
  auctionId: string,
  input: AddAuctionLotsInput
) {
  const auction = await prisma.auction.findFirst({
    where: { id: auctionId, leagueId },
    select: { id: true, status: true },
  });

  if (!auction) {
    throw new AppError("Auction not found in this league", 404, "AUCTION_NOT_FOUND");
  }

  if (auction.status === AuctionStatus.COMPLETED) {
    throw new AppError(
      "Cannot add players to a completed auction",
      400,
      "AUCTION_COMPLETED"
    );
  }

  const existingActiveOrPendingLots = await prisma.auctionLot.findMany({
    where: {
      auctionId,
      status: { in: [LotStatus.PENDING, LotStatus.ACTIVE] },
    },
    select: { playerId: true },
  });
  const queuedPlayerIds = new Set(existingActiveOrPendingLots.map((l) => l.playerId));

  let playersToAdd;
  if (input.addAllAvailable) {
    const found = await prisma.player.findMany({
      where: {
        leagueId,
        status: { in: [PlayerStatus.AVAILABLE, PlayerStatus.UNSOLD] },
        captainOfTeam: { is: null },
        id: { notIn: Array.from(queuedPlayerIds) },
      },
    });
    playersToAdd = input.randomize !== false ? shufflePlayersCrypto(found) : found;
  } else {
    const requestedIds = Array.from(new Set(input.playerIds ?? []));
    const foundPlayers = await prisma.player.findMany({
      where: {
        leagueId,
        id: { in: requestedIds },
      },
      include: {
        captainOfTeam: {
          select: { id: true, name: true },
        },
      },
    });

    if (foundPlayers.length !== requestedIds.length) {
      throw new AppError(
        "One or more players were not found in this league",
        404,
        "PLAYER_NOT_FOUND"
      );
    }

    const byId = new Map(foundPlayers.map((p) => [p.id, p]));
    playersToAdd = [];
    for (const id of requestedIds) {
      const player = byId.get(id)!;
      if (player.captainOfTeam) {
        throw new AppError(
          `Player ${player.name} is directly assigned as captain of ${player.captainOfTeam.name} and excluded from the auction`,
          400,
          "PLAYER_IS_CAPTAIN"
        );
      }
      if (player.status === PlayerStatus.SOLD) {
        throw new AppError(
          `Player ${player.name} is already sold`,
          400,
          "PLAYER_ALREADY_SOLD"
        );
      }
      if (queuedPlayerIds.has(player.id)) {
        throw new AppError(
          `Player ${player.name} is already queued in this auction`,
          409,
          "PLAYER_ALREADY_QUEUED"
        );
      }
      playersToAdd.push(player);
    }
    if (input.randomize !== false && playersToAdd.length > 1) {
      playersToAdd = shufflePlayersCrypto(playersToAdd);
    }
  }

  if (playersToAdd.length === 0) {
    return [];
  }

  const createdLots = await prisma.$transaction(
    async (tx) => {
      const maxAgg = await tx.auctionLot.aggregate({
        where: { auctionId },
        _max: { lotNumber: true },
      });
      let nextLotNumber = (maxAgg._max.lotNumber ?? 0) + 1;

      const lotNumbers = playersToAdd.map(() => nextLotNumber++);

      await tx.auctionLot.createMany({
        data: playersToAdd.map((player, index) => ({
          auctionId,
          playerId: player.id,
          lotNumber: lotNumbers[index],
          status: LotStatus.PENDING,
          basePrice: player.basePrice,
          currentBid: 0n,
        })),
      });

      return tx.auctionLot.findMany({
        where: {
          auctionId,
          lotNumber: { in: lotNumbers },
        },
        include: lotDetailInclude,
        orderBy: { lotNumber: "asc" },
      });
    },
    { timeout: 15000 }
  );

  return serializeJson(createdLots);
}

export async function generateRandomizedAuctionOrder(
  leagueId: string,
  auctionId: string
) {
  const result = await prisma.$transaction(
    async (tx) => {
      await tx.$queryRaw`
        SELECT id FROM auctions
        WHERE id = ${auctionId}::uuid AND league_id = ${leagueId}::uuid
        FOR UPDATE
      `;

      const auction = await tx.auction.findFirst({
        where: { id: auctionId, leagueId },
        select: { id: true, status: true, startedAt: true },
      });

      if (!auction) {
        throw new AppError("Auction not found in this league", 404, "AUCTION_NOT_FOUND");
      }

      if (auction.status !== AuctionStatus.DRAFT || auction.startedAt !== null) {
        throw new AppError(
          "Auction order is locked once the auction has started",
          400,
          "AUCTION_ORDER_LOCKED"
        );
      }

      const nonPendingCount = await tx.auctionLot.count({
        where: {
          auctionId,
          status: { not: LotStatus.PENDING },
        },
      });

      if (nonPendingCount > 0) {
        throw new AppError(
          "Auction order is locked after the first player has been nominated",
          400,
          "AUCTION_ORDER_LOCKED"
        );
      }

      await tx.auctionLot.deleteMany({
        where: { auctionId, status: LotStatus.PENDING },
      });

      const eligiblePlayers = await tx.player.findMany({
        where: {
          leagueId,
          status: PlayerStatus.AVAILABLE,
          captainOfTeam: { is: null },
        },
      });

      if (eligiblePlayers.length === 0) {
        throw new AppError(
          "No eligible unassigned players available to generate an auction order",
          400,
          "NO_ELIGIBLE_PLAYERS"
        );
      }

      const shuffled = shufflePlayersCrypto(eligiblePlayers);

      await tx.auctionLot.createMany({
        data: shuffled.map((player, index) => ({
          auctionId,
          playerId: player.id,
          lotNumber: index + 1,
          status: LotStatus.PENDING,
          basePrice: player.basePrice,
          currentBid: 0n,
        })),
      });

      const createdLots = await tx.auctionLot.findMany({
        where: { auctionId },
        include: lotDetailInclude,
        orderBy: { lotNumber: "asc" },
      });

      return {
        lots: createdLots,
        count: createdLots.length,
        orderLocked: false,
      };
    },
    { timeout: 15000 }
  );

  return serializeJson(result);
}

export async function reorderAuctionLots(
  leagueId: string,
  auctionId: string,
  lotIds: string[]
) {
  const auction = await prisma.auction.findFirst({
    where: { id: auctionId, leagueId },
    select: { id: true, status: true, startedAt: true },
  });

  if (!auction) {
    throw new AppError("Auction not found in this league", 404, "AUCTION_NOT_FOUND");
  }

  if (auction.status !== AuctionStatus.DRAFT || auction.startedAt !== null) {
    throw new AppError(
      "Auction order is locked once the auction has started",
      400,
      "AUCTION_ORDER_LOCKED"
    );
  }

  const uniqueLotIds = new Set(lotIds);
  if (uniqueLotIds.size !== lotIds.length) {
    throw new AppError("Duplicate lot IDs provided", 400, "DUPLICATE_LOT_IDS");
  }

  const allLots = await prisma.auctionLot.findMany({
    where: { auctionId },
    orderBy: { lotNumber: "asc" },
  });

  if (allLots.some((l) => l.status !== LotStatus.PENDING)) {
    throw new AppError(
      "Auction order is locked after the first player has been nominated",
      400,
      "AUCTION_ORDER_LOCKED"
    );
  }

  const pendingLots = allLots.filter((l) => l.status === LotStatus.PENDING);
  if (pendingLots.length !== lotIds.length) {
    throw new AppError(
      "lotIds must include every pending lot in the auction",
      400,
      "LOT_SET_MISMATCH"
    );
  }

  const pendingSet = new Set(pendingLots.map((l) => l.id));
  for (const id of lotIds) {
    if (!pendingSet.has(id)) {
      throw new AppError(
        `Lot ${id} is not a pending lot in this auction`,
        400,
        "INVALID_PENDING_LOT"
      );
    }
  }

  const nonPendingMaxLot = allLots
    .filter((l) => l.status !== LotStatus.PENDING)
    .reduce((max, l) => (l.lotNumber > max ? l.lotNumber : max), 0);

  await prisma.$transaction(
    async (tx) => {
      const tempValues = Prisma.join(
        lotIds.map((id, i) => Prisma.sql`(${id}::uuid, ${-(i + 1)}::int)`)
      );
      await tx.$executeRaw`
        UPDATE auction_lots AS al
        SET lot_number = v.lot_number, updated_at = NOW()
        FROM (VALUES ${tempValues}) AS v(id, lot_number)
        WHERE al.id = v.id AND al.auction_id = ${auctionId}::uuid
      `;

      const finalValues = Prisma.join(
        lotIds.map(
          (id, i) => Prisma.sql`(${id}::uuid, ${nonPendingMaxLot + i + 1}::int)`
        )
      );
      await tx.$executeRaw`
        UPDATE auction_lots AS al
        SET lot_number = v.lot_number, updated_at = NOW()
        FROM (VALUES ${finalValues}) AS v(id, lot_number)
        WHERE al.id = v.id AND al.auction_id = ${auctionId}::uuid
      `;
    },
    { timeout: 15000 }
  );

  return listAuctionLots(leagueId, auctionId);
}

export async function removeAuctionLot(
  leagueId: string,
  auctionId: string,
  lotId: string
) {
  const lot = await prisma.auctionLot.findFirst({
    where: {
      id: lotId,
      auctionId,
      auction: { leagueId },
    },
    select: {
      id: true,
      status: true,
      auction: { select: { status: true, startedAt: true } },
    },
  });

  if (!lot) {
    throw new AppError("Auction lot not found", 404, "LOT_NOT_FOUND");
  }

  if (lot.auction.status !== AuctionStatus.DRAFT || lot.auction.startedAt !== null) {
    throw new AppError(
      "Auction order is locked once the auction has started",
      400,
      "AUCTION_ORDER_LOCKED"
    );
  }

  if (lot.status !== LotStatus.PENDING) {
    throw new AppError(
      "Only pending lots can be removed from the queue",
      400,
      "LOT_NOT_PENDING"
    );
  }

  await prisma.auctionLot.delete({
    where: { id: lot.id },
  });
}
