import { AuctionStatus, Prisma } from "@prisma/client";
import { prisma } from "../../config/prisma";
import { AppError } from "../../utils/errors";
import { serializeJson } from "../../utils/serialize";
import { CreateAuctionInput, UpdateAuctionInput } from "./auctions.validation";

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
  const auction = await prisma.auction.create({
    data: {
      leagueId,
      name: input.name,
      biddingMode: input.biddingMode,
      status: AuctionStatus.DRAFT,
      bidIncrement: BigInt(input.bidIncrement),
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
  if (input.timerSeconds !== undefined) data.timerSeconds = input.timerSeconds;
  if (input.extensionSeconds !== undefined) {
    data.extensionSeconds = input.extensionSeconds;
  }
  if (input.minSquadSize !== undefined) data.minSquadSize = input.minSquadSize;
  if (input.maxSquadSize !== undefined) data.maxSquadSize = input.maxSquadSize;

  const updated = await prisma.auction.update({
    where: { id: existing.id },
    data,
    include: {
      _count: { select: { lots: true } },
    },
  });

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
