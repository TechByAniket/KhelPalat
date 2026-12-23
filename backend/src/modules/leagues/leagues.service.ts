import { LeagueRole, Prisma, UserRole } from "@prisma/client";
import { prisma } from "../../config/prisma";
import { AppError } from "../../utils/errors";
import {
  AddLeagueMemberInput,
  CreateLeagueInput,
  ListLeagueMembersQuery,
  ListLeaguesQuery,
  UpdateLeagueInput,
  UpdateLeagueMemberInput,
} from "./leagues.validation";

const leagueSummaryInclude = {
  creator: {
    select: {
      id: true,
      name: true,
      email: true,
    },
  },
  _count: {
    select: {
      members: true,
      teams: true,
      players: true,
      auctions: true,
    },
  },
} satisfies Prisma.LeagueInclude;

export async function createLeague(userId: string, input: CreateLeagueInput) {
  return prisma.$transaction(async (tx) => {
    const league = await tx.league.create({
      data: {
        name: input.name,
        season: input.season,
        description: input.description,
        logoUrl: input.logoUrl || null,
        createdBy: userId,
      },
    });

    await tx.leagueMember.create({
      data: {
        leagueId: league.id,
        userId,
        role: LeagueRole.ADMIN,
      },
    });

    return tx.league.findUniqueOrThrow({
      where: { id: league.id },
      include: leagueSummaryInclude,
    });
  });
}

export async function listLeagues(
  user: { userId: string; role: UserRole },
  query: ListLeaguesQuery
) {
  const where: Prisma.LeagueWhereInput = {};

  if (query.status) {
    where.status = query.status;
  }

  if (query.search) {
    where.OR = [
      { name: { contains: query.search, mode: "insensitive" } },
      { season: { contains: query.search, mode: "insensitive" } },
    ];
  }

  if (user.role !== UserRole.ADMIN) {
    where.AND = [
      {
        OR: [
          { createdBy: user.userId },
          { members: { some: { userId: user.userId } } },
        ],
      },
    ];
  }

  return prisma.league.findMany({
    where,
    include: {
      ...leagueSummaryInclude,
      members: {
        where: { userId: user.userId },
        select: { role: true },
      },
    },
    orderBy: { createdAt: "desc" },
  });
}

export async function getLeagueById(leagueId: string) {
  const league = await prisma.league.findUnique({
    where: { id: leagueId },
    include: leagueSummaryInclude,
  });

  if (!league) {
    throw new AppError("League not found", 404, "LEAGUE_NOT_FOUND");
  }

  return league;
}

export async function updateLeague(leagueId: string, input: UpdateLeagueInput) {
  const existing = await prisma.league.findUnique({
    where: { id: leagueId },
    select: { id: true },
  });

  if (!existing) {
    throw new AppError("League not found", 404, "LEAGUE_NOT_FOUND");
  }

  const data: Prisma.LeagueUpdateInput = {};
  if (input.name !== undefined) data.name = input.name;
  if (input.season !== undefined) data.season = input.season;
  if (input.description !== undefined) data.description = input.description;
  if (input.logoUrl !== undefined) data.logoUrl = input.logoUrl || null;
  if (input.status !== undefined) data.status = input.status;

  return prisma.league.update({
    where: { id: leagueId },
    data,
    include: leagueSummaryInclude,
  });
}

export async function deleteLeague(leagueId: string) {
  const existing = await prisma.league.findUnique({
    where: { id: leagueId },
    select: { id: true },
  });

  if (!existing) {
    throw new AppError("League not found", 404, "LEAGUE_NOT_FOUND");
  }

  await prisma.league.delete({
    where: { id: leagueId },
  });
}

const memberInclude = {
  user: {
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
    },
  },
} satisfies Prisma.LeagueMemberInclude;

export async function listLeagueMembers(
  leagueId: string,
  query: ListLeagueMembersQuery
) {
  const where: Prisma.LeagueMemberWhereInput = { leagueId };
  if (query.role) {
    where.role = query.role;
  }

  return prisma.leagueMember.findMany({
    where,
    include: memberInclude,
    orderBy: { createdAt: "asc" },
  });
}

export async function addLeagueMember(
  leagueId: string,
  input: AddLeagueMemberInput
) {
  const user = await prisma.user.findUnique({
    where: input.userId ? { id: input.userId } : { email: input.email },
    select: { id: true },
  });

  if (!user) {
    throw new AppError("Target user not found", 404, "USER_NOT_FOUND");
  }

  const existing = await prisma.leagueMember.findUnique({
    where: {
      leagueId_userId: {
        leagueId,
        userId: user.id,
      },
    },
    select: { id: true },
  });

  if (existing) {
    throw new AppError(
      "User is already a member of this league",
      409,
      "MEMBER_ALREADY_EXISTS"
    );
  }

  return prisma.leagueMember.create({
    data: {
      leagueId,
      userId: user.id,
      role: input.role,
    },
    include: memberInclude,
  });
}

export async function updateLeagueMemberRole(
  leagueId: string,
  memberId: string,
  input: UpdateLeagueMemberInput
) {
  const member = await prisma.leagueMember.findFirst({
    where: { id: memberId, leagueId },
    include: {
      league: { select: { createdBy: true } },
    },
  });

  if (!member) {
    throw new AppError("League member not found", 404, "MEMBER_NOT_FOUND");
  }

  if (member.userId === member.league.createdBy && input.role !== LeagueRole.ADMIN) {
    throw new AppError(
      "Cannot change the league creator's ADMIN role",
      400,
      "CANNOT_DEMOTE_CREATOR"
    );
  }

  return prisma.leagueMember.update({
    where: { id: memberId },
    data: { role: input.role },
    include: memberInclude,
  });
}

export async function removeLeagueMember(leagueId: string, memberId: string) {
  const member = await prisma.leagueMember.findFirst({
    where: { id: memberId, leagueId },
    include: {
      league: { select: { createdBy: true } },
    },
  });

  if (!member) {
    throw new AppError("League member not found", 404, "MEMBER_NOT_FOUND");
  }

  if (member.userId === member.league.createdBy) {
    throw new AppError(
      "Cannot remove the league creator from the league",
      400,
      "CANNOT_REMOVE_CREATOR"
    );
  }

  await prisma.leagueMember.delete({
    where: { id: memberId },
  });
}
