import {
  LeagueRole,
  LotStatus,
  PlayerStatus,
  Prisma,
  TransactionType,
} from "@prisma/client";
import { prisma } from "../../config/prisma";
import { AppError } from "../../utils/errors";
import { serializeJson } from "../../utils/serialize";
import { CreateTeamInput, UpdateTeamInput } from "./teams.validation";

const teamBaseInclude = {
  owner: {
    select: {
      id: true,
      name: true,
      email: true,
    },
  },
  captain: {
    select: {
      id: true,
      name: true,
      category: true,
      role: true,
      basePrice: true,
      imageUrl: true,
      statistics: true,
      status: true,
    },
  },
  _count: {
    select: {
      acquiredPlayers: true,
      members: true,
    },
  },
} satisfies Prisma.TeamInclude;

async function ensureOwnerMemberships(
  tx: Prisma.TransactionClient,
  leagueId: string,
  teamId: string,
  ownerId: string
) {
  await tx.teamMember.upsert({
    where: {
      teamId_userId: { teamId, userId: ownerId },
    },
    create: { teamId, userId: ownerId },
    update: {},
  });

  const existingLeagueMember = await tx.leagueMember.findUnique({
    where: {
      leagueId_userId: { leagueId, userId: ownerId },
    },
    select: { id: true },
  });

  if (!existingLeagueMember) {
    await tx.leagueMember.create({
      data: {
        leagueId,
        userId: ownerId,
        role: LeagueRole.TEAM_OWNER,
      },
    });
  }
}

export async function createTeam(leagueId: string, input: CreateTeamInput) {
  const existingTeam = await prisma.team.findUnique({
    where: {
      leagueId_name: {
        leagueId,
        name: input.name,
      },
    },
    select: { id: true },
  });

  if (existingTeam) {
    throw new AppError(
      "A team with this name already exists in the league",
      409,
      "TEAM_ALREADY_EXISTS"
    );
  }

  let resolvedOwnerId: string | null = null;
  if (input.ownerId || input.ownerEmail) {
    const owner = await prisma.user.findUnique({
      where: input.ownerId ? { id: input.ownerId } : { email: input.ownerEmail },
      select: { id: true },
    });

    if (!owner) {
      throw new AppError("Assigned team owner user not found", 404, "OWNER_NOT_FOUND");
    }

    resolvedOwnerId = owner.id;
  }

  const initialPurse = BigInt(input.initialPurse);

  const created = await prisma.$transaction(async (tx) => {
    const team = await tx.team.create({
      data: {
        leagueId,
        name: input.name,
        shortName: input.shortName,
        logoUrl: input.logoUrl || null,
        ownerId: resolvedOwnerId,
        initialPurse,
        remainingPurse: initialPurse,
      },
    });

    await tx.teamTransaction.create({
      data: {
        teamId: team.id,
        amount: initialPurse,
        transactionType: TransactionType.INITIAL_PURSE,
        description: "Initial team purse allocation",
      },
    });

    if (resolvedOwnerId) {
      await ensureOwnerMemberships(tx, leagueId, team.id, resolvedOwnerId);
    }

    return tx.team.findUniqueOrThrow({
      where: { id: team.id },
      include: teamBaseInclude,
    });
  });

  return serializeJson(created);
}

export async function updateTeam(
  leagueId: string,
  teamId: string,
  input: UpdateTeamInput
) {
  const existing = await prisma.team.findFirst({
    where: { id: teamId, leagueId },
  });

  if (!existing) {
    throw new AppError("Team not found in this league", 404, "TEAM_NOT_FOUND");
  }

  if (input.name && input.name !== existing.name) {
    const duplicate = await prisma.team.findUnique({
      where: {
        leagueId_name: {
          leagueId,
          name: input.name,
        },
      },
      select: { id: true },
    });

    if (duplicate) {
      throw new AppError(
        "A team with this name already exists in the league",
        409,
        "TEAM_ALREADY_EXISTS"
      );
    }
  }

  if (input.ownerId) {
    const owner = await prisma.user.findUnique({
      where: { id: input.ownerId },
      select: { id: true },
    });

    if (!owner) {
      throw new AppError("Assigned team owner user not found", 404, "OWNER_NOT_FOUND");
    }
  }

  const updated = await prisma.$transaction(async (tx) => {
    const data: Prisma.TeamUpdateInput = {};

    if (input.name !== undefined) data.name = input.name;
    if (input.shortName !== undefined) data.shortName = input.shortName;
    if (input.logoUrl !== undefined) data.logoUrl = input.logoUrl || null;
    if (input.ownerId !== undefined) {
      data.owner = input.ownerId
        ? { connect: { id: input.ownerId } }
        : { disconnect: true };
    }

    if (input.initialPurse !== undefined) {
      const nextInitial = BigInt(input.initialPurse);
      const delta = nextInitial - existing.initialPurse;
      const nextRemaining = existing.remainingPurse + delta;

      if (nextRemaining < 0n) {
        throw new AppError(
          "New initial purse is below the amount already spent by this team",
          400,
          "INVALID_PURSE_ADJUSTMENT"
        );
      }

      data.initialPurse = nextInitial;
      data.remainingPurse = nextRemaining;

      if (delta !== 0n) {
        await tx.teamTransaction.create({
          data: {
            teamId: existing.id,
            amount: delta,
            transactionType: TransactionType.ADJUSTMENT,
            description: "Team initial purse updated",
          },
        });
      }
    }

    const team = await tx.team.update({
      where: { id: existing.id },
      data,
      include: teamBaseInclude,
    });

    if (input.ownerId) {
      await ensureOwnerMemberships(tx, leagueId, existing.id, input.ownerId);
    }

    return team;
  });

  return serializeJson(updated);
}

export async function deleteTeam(leagueId: string, teamId: string) {
  const existing = await prisma.team.findFirst({
    where: { id: teamId, leagueId },
    include: {
      _count: {
        select: {
          acquiredPlayers: true,
          wonLots: true,
        },
      },
    },
  });

  if (!existing) {
    throw new AppError("Team not found in this league", 404, "TEAM_NOT_FOUND");
  }

  if (existing._count.acquiredPlayers > 0 || existing._count.wonLots > 0) {
    throw new AppError(
      "Cannot delete a team that has already acquired players",
      400,
      "TEAM_HAS_PLAYERS"
    );
  }

  await prisma.team.delete({
    where: { id: existing.id },
  });
}

export async function listLeagueTeams(leagueId: string) {
  const teams = await prisma.team.findMany({
    where: { leagueId },
    include: {
      ...teamBaseInclude,
      acquiredPlayers: {
        select: {
          id: true,
          name: true,
          role: true,
          category: true,
          imageUrl: true,
          basePrice: true,
          soldPrice: true,
        },
        orderBy: { name: "asc" },
      },
    },
    orderBy: { name: "asc" },
  });

  return serializeJson(
    teams.map((team) => ({
      ...team,
      squadSize: team._count.acquiredPlayers + (team.captainId ? 1 : 0),
      spentPurse: team.initialPurse - team.remainingPurse,
    }))
  );
}

export async function getTeamDetails(leagueId: string, teamId: string) {
  const team = await prisma.team.findFirst({
    where: { id: teamId, leagueId },
    include: {
      league: {
        select: {
          id: true,
          name: true,
          season: true,
          status: true,
        },
      },
      owner: {
        select: {
          id: true,
          name: true,
          email: true,
        },
      },
      captain: {
        select: {
          id: true,
          name: true,
          category: true,
          role: true,
          basePrice: true,
          imageUrl: true,
          statistics: true,
          status: true,
        },
      },
      members: {
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
        },
      },
      acquiredPlayers: {
        select: {
          id: true,
          name: true,
          category: true,
          role: true,
          basePrice: true,
          soldPrice: true,
          imageUrl: true,
          statistics: true,
          status: true,
        },
        orderBy: [{ soldPrice: "desc" }, { name: "asc" }],
      },
      transactions: {
        orderBy: { createdAt: "desc" },
      },
      _count: {
        select: {
          acquiredPlayers: true,
          members: true,
        },
      },
    },
  });

  if (!team) {
    throw new AppError("Team not found in this league", 404, "TEAM_NOT_FOUND");
  }

  return serializeJson({
    ...team,
    squadSize: team._count.acquiredPlayers + (team.captainId ? 1 : 0),
    spentPurse: team.initialPurse - team.remainingPurse,
  });
}

export async function assignTeamCaptain(
  leagueId: string,
  teamId: string,
  playerId: string | null
) {
  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`
      SELECT id FROM teams WHERE id = ${teamId}::uuid AND league_id = ${leagueId}::uuid FOR UPDATE
    `;

    const team = await tx.team.findFirst({
      where: { id: teamId, leagueId },
      select: { id: true, captainId: true },
    });

    if (!team) {
      throw new AppError("Team not found in this league", 404, "TEAM_NOT_FOUND");
    }

    if (playerId === null) {
      await tx.team.update({
        where: { id: team.id },
        data: { captainId: null },
      });
      return;
    }

    await tx.$queryRaw`
      SELECT id FROM players WHERE id = ${playerId}::uuid AND league_id = ${leagueId}::uuid FOR UPDATE
    `;

    const player = await tx.player.findFirst({
      where: { id: playerId, leagueId },
      include: {
        captainOfTeam: { select: { id: true, name: true } },
      },
    });

    if (!player) {
      throw new AppError(
        "Player not found in this league",
        404,
        "PLAYER_NOT_FOUND"
      );
    }

    if (player.status === PlayerStatus.SOLD) {
      throw new AppError(
        `${player.name} was already sold in an auction and cannot be assigned as captain`,
        400,
        "PLAYER_ALREADY_SOLD"
      );
    }

    if (player.status === PlayerStatus.IN_AUCTION) {
      throw new AppError(
        `${player.name} is currently active in an auction lot`,
        400,
        "PLAYER_IN_AUCTION"
      );
    }

    if (player.captainOfTeam && player.captainOfTeam.id !== team.id) {
      throw new AppError(
        `${player.name} is already assigned as captain of ${player.captainOfTeam.name}`,
        409,
        "PLAYER_ALREADY_CAPTAIN"
      );
    }

    // Ensure assigned captain is removed from any pending DRAFT/upcoming auction queues in this league
    await tx.auctionLot.deleteMany({
      where: {
        playerId: player.id,
        status: LotStatus.PENDING,
        auction: { leagueId },
      },
    });

    await tx.team.update({
      where: { id: team.id },
      data: { captainId: player.id },
    });
  });

  return getTeamDetails(leagueId, teamId);
}

export async function getMyTeams(userId: string) {
  const teams = await prisma.team.findMany({
    where: {
      OR: [
        { ownerId: userId },
        { members: { some: { userId } } },
      ],
    },
    include: {
      league: {
        select: {
          id: true,
          name: true,
          season: true,
          status: true,
        },
      },
      captain: {
        select: {
          id: true,
          name: true,
          category: true,
          role: true,
          basePrice: true,
          imageUrl: true,
          statistics: true,
          status: true,
        },
      },
      acquiredPlayers: {
        select: {
          id: true,
          name: true,
          role: true,
          category: true,
          basePrice: true,
          soldPrice: true,
          imageUrl: true,
        },
        orderBy: { name: "asc" },
      },
      _count: {
        select: {
          acquiredPlayers: true,
          members: true,
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  return serializeJson(
    teams.map((team) => ({
      ...team,
      squadSize: team._count.acquiredPlayers + (team.captainId ? 1 : 0),
      spentPurse: team.initialPurse - team.remainingPurse,
    }))
  );
}
