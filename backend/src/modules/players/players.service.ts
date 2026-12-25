import { PlayerStatus, Prisma } from "@prisma/client";
import { prisma } from "../../config/prisma";
import { AppError } from "../../utils/errors";
import { serializeJson } from "../../utils/serialize";
import {
  CreatePlayerInput,
  ListPlayersQuery,
  UpdatePlayerInput,
} from "./players.validation";

export async function createPlayer(leagueId: string, input: CreatePlayerInput) {
  const player = await prisma.player.create({
    data: {
      leagueId,
      name: input.name,
      category: input.category,
      role: input.role,
      basePrice: BigInt(input.basePrice),
      statistics: input.statistics as Prisma.InputJsonValue | undefined,
      imageUrl: input.imageUrl ? input.imageUrl : null,
      status: PlayerStatus.AVAILABLE,
    },
  });

  return serializeJson(player);
}

export async function bulkCreatePlayers(
  leagueId: string,
  players: CreatePlayerInput[]
) {
  const created = await prisma.player.createManyAndReturn({
    data: players.map((p) => ({
      leagueId,
      name: p.name,
      category: p.category,
      role: p.role,
      basePrice: BigInt(p.basePrice),
      statistics: p.statistics as Prisma.InputJsonValue | undefined,
      imageUrl: p.imageUrl ? p.imageUrl : null,
      status: PlayerStatus.AVAILABLE,
    })),
  });

  return {
    count: created.length,
    players: serializeJson(created),
  };
}

export async function listPlayers(leagueId: string, query: ListPlayersQuery) {
  const where: Prisma.PlayerWhereInput = { leagueId };

  if (query.status) {
    where.status = query.status;
  }
  if (query.role) {
    where.role = { equals: query.role, mode: "insensitive" };
  }
  if (query.category) {
    where.category = { equals: query.category, mode: "insensitive" };
  }
  if (query.soldToTeamId) {
    where.soldToTeamId = query.soldToTeamId;
  }
  if (query.search) {
    where.OR = [
      { name: { contains: query.search, mode: "insensitive" } },
      { role: { contains: query.search, mode: "insensitive" } },
      { category: { contains: query.search, mode: "insensitive" } },
    ];
  }

  const [players, groupedCounts, captainCount] = await Promise.all([
    prisma.player.findMany({
      where,
      include: {
        soldToTeam: {
          select: {
            id: true,
            name: true,
            shortName: true,
            logoUrl: true,
          },
        },
        captainOfTeam: {
          select: {
            id: true,
            name: true,
            shortName: true,
            logoUrl: true,
          },
        },
      },
      orderBy: [{ status: "asc" }, { name: "asc" }],
    }),
    prisma.player.groupBy({
      by: ["status"],
      where: {
        leagueId,
        captainOfTeam: { is: null },
      },
      _count: { _all: true },
    }),
    prisma.player.count({
      where: {
        leagueId,
        captainOfTeam: { isNot: null },
      },
    }),
  ]);

  const statusCounts: Record<PlayerStatus, number> = {
    AVAILABLE: 0,
    IN_AUCTION: 0,
    SOLD: 0,
    UNSOLD: 0,
  };

  for (const row of groupedCounts) {
    statusCounts[row.status] = row._count._all;
  }

  return {
    players: serializeJson(players),
    summary: {
      total:
        statusCounts.AVAILABLE +
        statusCounts.IN_AUCTION +
        statusCounts.SOLD +
        statusCounts.UNSOLD +
        captainCount,
      captains: captainCount,
      ...statusCounts,
    },
  };
}

export async function getPlayerById(leagueId: string, playerId: string) {
  const player = await prisma.player.findFirst({
    where: { id: playerId, leagueId },
    include: {
      soldToTeam: {
        select: {
          id: true,
          name: true,
          shortName: true,
          logoUrl: true,
        },
      },
      captainOfTeam: {
        select: {
          id: true,
          name: true,
          shortName: true,
          logoUrl: true,
        },
      },
      auctionLots: {
        select: {
          id: true,
          auctionId: true,
          lotNumber: true,
          status: true,
          basePrice: true,
          currentBid: true,
          finalPrice: true,
        },
        orderBy: { createdAt: "desc" },
      },
    },
  });

  if (!player) {
    throw new AppError("Player not found in this league", 404, "PLAYER_NOT_FOUND");
  }

  return serializeJson(player);
}

export async function updatePlayer(
  leagueId: string,
  playerId: string,
  input: UpdatePlayerInput
) {
  const existing = await prisma.player.findFirst({
    where: { id: playerId, leagueId },
  });

  if (!existing) {
    throw new AppError("Player not found in this league", 404, "PLAYER_NOT_FOUND");
  }

  if (
    input.basePrice !== undefined &&
    (existing.status === PlayerStatus.SOLD || existing.status === PlayerStatus.IN_AUCTION)
  ) {
    throw new AppError(
      "Cannot change base price while player is active in auction or already sold",
      400,
      "PLAYER_LOCKED"
    );
  }

  const data: Prisma.PlayerUpdateInput = {};
  if (input.name !== undefined) data.name = input.name;
  if (input.category !== undefined) data.category = input.category;
  if (input.role !== undefined) data.role = input.role;
  if (input.basePrice !== undefined) data.basePrice = BigInt(input.basePrice);
  if (input.statistics !== undefined) {
    data.statistics =
      input.statistics === null
        ? Prisma.JsonNull
        : (input.statistics as Prisma.InputJsonValue);
  }
  if (input.imageUrl !== undefined) {
    data.imageUrl = input.imageUrl ? input.imageUrl : null;
  }
  if (input.status !== undefined) data.status = input.status;

  const updated = await prisma.player.update({
    where: { id: existing.id },
    data,
    include: {
      soldToTeam: {
        select: {
          id: true,
          name: true,
          shortName: true,
        },
      },
    },
  });

  return serializeJson(updated);
}

export async function deletePlayer(leagueId: string, playerId: string) {
  const existing = await prisma.player.findFirst({
    where: { id: playerId, leagueId },
    select: {
      id: true,
      status: true,
      captainOfTeam: { select: { id: true, name: true } },
    },
  });

  if (!existing) {
    throw new AppError("Player not found in this league", 404, "PLAYER_NOT_FOUND");
  }

  if (existing.captainOfTeam) {
    throw new AppError(
      `Cannot delete a player assigned as captain of ${existing.captainOfTeam.name}`,
      400,
      "PLAYER_IS_CAPTAIN"
    );
  }

  if (
    existing.status === PlayerStatus.SOLD ||
    existing.status === PlayerStatus.IN_AUCTION
  ) {
    throw new AppError(
      "Cannot delete a player who is currently in auction or already sold",
      400,
      "PLAYER_LOCKED"
    );
  }

  await prisma.player.delete({
    where: { id: existing.id },
  });
}
