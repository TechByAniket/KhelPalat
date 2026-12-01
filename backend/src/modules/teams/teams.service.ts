import bcrypt from 'bcryptjs';
import { LeagueRole, PlatformRole, PlayerRole, PurseTxType } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { AppError, ConflictError, ForbiddenError, NotFoundError } from '../../utils/errors';
import { formatPlayerStats } from '../../utils/statsFormatter';

export interface CreateTeamInput {
  name: string;
  shortCode: string;
  logoUrl?: string | null;
  primaryColor?: string;
  secondaryColor?: string;
  ownerName: string;
  ownerEmail: string;
  contactNumber?: string | null;
  ownerPassword?: string;
  initialPurse: number;
  maxSquadSize: number;
  minSquadSize: number;
  maxOverseas?: number | null;
}

export async function listTeams(leagueId: string) {
  const teams = await prisma.team.findMany({
    where: { leagueId },
    include: {
      players: {
        select: { id: true, role: true, soldPrice: true, name: true },
      },
      _count: { select: { players: true } },
    },
    orderBy: { name: 'asc' },
  });

  return teams.map((t) => ({
    ...t,
    acquiredCount: t._count.players,
    amountSpent: t.initialPurse - t.remainingPurse,
    remainingSlots: Math.max(0, t.maxSquadSize - t._count.players),
  }));
}

export async function createTeam(leagueId: string, input: CreateTeamInput) {
  const league = await prisma.league.findUniqueOrThrow({
    where: { id: leagueId },
    select: { maxTeams: true },
  });
  const count = await prisma.team.count({ where: { leagueId } });
  if (count >= league.maxTeams) {
    throw new AppError(`Maximum team limit (${league.maxTeams}) reached`, 400, 'MAX_TEAMS_REACHED');
  }

  const name = input.name.trim();
  const shortCode = input.shortCode.trim().toUpperCase();
  const ownerEmail = input.ownerEmail.trim().toLowerCase();

  const existingName = await prisma.team.findUnique({
    where: { leagueId_name: { leagueId, name } },
  });
  if (existingName) {
    throw new ConflictError(`Team "${name}" already exists in this league`);
  }

  const existingCode = await prisma.team.findUnique({
    where: { leagueId_shortCode: { leagueId, shortCode } },
  });
  if (existingCode) {
    throw new ConflictError(`Team code "${shortCode}" is already used in this league`);
  }

  return prisma.$transaction(async (tx) => {
    const team = await tx.team.create({
      data: {
        leagueId,
        name,
        shortCode,
        logoUrl: input.logoUrl || null,
        primaryColor: input.primaryColor || '#0F172A',
        secondaryColor: input.secondaryColor || '#F97316',
        ownerName: input.ownerName.trim(),
        ownerEmail,
        contactNumber: input.contactNumber?.trim() || null,
        initialPurse: input.initialPurse,
        remainingPurse: input.initialPurse,
        maxSquadSize: input.maxSquadSize,
        minSquadSize: input.minSquadSize,
        maxOverseas: input.maxOverseas ?? null,
      },
    });

    await tx.teamPurseTransaction.create({
      data: {
        leagueId,
        teamId: team.id,
        type: PurseTxType.INITIAL_CREDIT,
        amount: input.initialPurse,
        balanceAfter: input.initialPurse,
        description: 'Initial team auction purse allocation',
      },
    });

    let ownerUser = await tx.user.findUnique({ where: { email: ownerEmail } });
    let generatedPassword: string | null = null;
    if (!ownerUser) {
      const rawPw = input.ownerPassword || `KP@${Math.random().toString(36).slice(2, 8)}`;
      const passwordHash = await bcrypt.hash(rawPw, 12);
      ownerUser = await tx.user.create({
        data: {
          email: ownerEmail,
          name: input.ownerName.trim(),
          phone: input.contactNumber?.trim() || null,
          passwordHash,
          platformRole: PlatformRole.USER,
        },
      });
      generatedPassword = rawPw;
    }

    await tx.leagueMember.upsert({
      where: { leagueId_userId: { leagueId, userId: ownerUser.id } },
      update: {
        role: LeagueRole.TEAM_OWNER,
        teamId: team.id,
        status: 'ACTIVE',
      },
      create: {
        leagueId,
        userId: ownerUser.id,
        role: LeagueRole.TEAM_OWNER,
        teamId: team.id,
        status: 'ACTIVE',
      },
    });

    return {
      team,
      ownerCredentials: {
        email: ownerEmail,
        temporaryPassword: generatedPassword,
        existingAccount: generatedPassword === null,
      },
    };
  });
}

export async function getTeamDashboard(
  leagueId: string,
  teamId: string,
  requesterRole: LeagueRole,
  requesterTeamId: string | null
) {
  const team = await prisma.team.findFirst({
    where: { id: teamId, leagueId },
    include: {
      players: {
        include: { category: true, statistics: true },
        orderBy: [{ soldPrice: 'desc' }, { name: 'asc' }],
      },
      purseTransactions: {
        orderBy: { createdAt: 'desc' },
        take: 30,
      },
      events: {
        orderBy: { createdAt: 'desc' },
        take: 25,
      },
    },
  });

  if (!team) {
    throw new NotFoundError('Team not found');
  }

  // Enforce visibility if organizer disabled showOtherTeamSquads
  if (requesterRole === LeagueRole.TEAM_OWNER && requesterTeamId !== teamId) {
    const auction = await prisma.auction.findFirst({
      where: { leagueId },
      include: { settings: true },
      orderBy: { createdAt: 'desc' },
    });
    if (auction?.settings && !auction.settings.showOtherTeamSquads) {
      throw new ForbiddenError('Other teams squads are hidden by league settings');
    }
  }

  const totalSpent = team.initialPurse - team.remainingPurse;
  const acquiredCount = team.players.length;
  const prices = team.players.map((p) => p.soldPrice ?? 0).filter((v) => v > 0);
  const highestPurchase =
    team.players.length > 0
      ? team.players.reduce((best, cur) =>
          (cur.soldPrice ?? 0) > (best.soldPrice ?? 0) ? cur : best
        )
      : null;
  const averagePrice =
    prices.length > 0 ? Math.round(prices.reduce((a, b) => a + b, 0) / prices.length) : 0;

  const roleCounts: Record<PlayerRole, number> = {
    BATSMAN: 0,
    BOWLER: 0,
    ALL_ROUNDER: 0,
    WICKETKEEPER: 0,
  };
  for (const p of team.players) {
    roleCounts[p.role]++;
  }

  return {
    team: {
      id: team.id,
      leagueId: team.leagueId,
      name: team.name,
      shortCode: team.shortCode,
      logoUrl: team.logoUrl,
      primaryColor: team.primaryColor,
      secondaryColor: team.secondaryColor,
      ownerName: team.ownerName,
      ownerEmail: requesterRole === LeagueRole.ORGANIZER || requesterTeamId === teamId ? team.ownerEmail : undefined,
      initialPurse: team.initialPurse,
      remainingPurse: team.remainingPurse,
      maxSquadSize: team.maxSquadSize,
      minSquadSize: team.minSquadSize,
      maxOverseas: team.maxOverseas,
    },
    metrics: {
      totalPurse: team.initialPurse,
      remainingPurse: team.remainingPurse,
      amountSpent: totalSpent,
      playersAcquired: acquiredCount,
      remainingSlots: Math.max(0, team.maxSquadSize - acquiredCount),
      highestAcquisition: highestPurchase
        ? { id: highestPurchase.id, name: highestPurchase.name, price: highestPurchase.soldPrice ?? 0 }
        : null,
      averagePrice,
    },
    composition: Object.entries(roleCounts).map(([role, count]) => ({ role, count })),
    squad: team.players.map((p) => ({
      ...p,
      formattedStats: formatPlayerStats(p.statistics),
    })),
    transactions: team.purseTransactions,
    recentActivity: team.events,
  };
}

export async function updateTeam(
  leagueId: string,
  teamId: string,
  input: Partial<CreateTeamInput>
) {
  const existing = await prisma.team.findFirst({ where: { id: teamId, leagueId } });
  if (!existing) {
    throw new NotFoundError('Team not found');
  }

  return prisma.team.update({
    where: { id: existing.id },
    data: {
      ...(input.name !== undefined ? { name: input.name.trim() } : {}),
      ...(input.shortCode !== undefined ? { shortCode: input.shortCode.trim().toUpperCase() } : {}),
      ...(input.logoUrl !== undefined ? { logoUrl: input.logoUrl || null } : {}),
      ...(input.primaryColor !== undefined ? { primaryColor: input.primaryColor } : {}),
      ...(input.secondaryColor !== undefined ? { secondaryColor: input.secondaryColor } : {}),
      ...(input.ownerName !== undefined ? { ownerName: input.ownerName.trim() } : {}),
      ...(input.contactNumber !== undefined ? { contactNumber: input.contactNumber?.trim() || null } : {}),
      ...(input.maxSquadSize !== undefined ? { maxSquadSize: input.maxSquadSize } : {}),
      ...(input.minSquadSize !== undefined ? { minSquadSize: input.minSquadSize } : {}),
      ...(input.maxOverseas !== undefined ? { maxOverseas: input.maxOverseas } : {}),
    },
  });
}

export async function deleteTeam(leagueId: string, teamId: string) {
  const existing = await prisma.team.findFirst({
    where: { id: teamId, leagueId },
    include: { _count: { select: { acquisitions: true } } },
  });
  if (!existing) {
    throw new NotFoundError('Team not found');
  }
  if (existing._count.acquisitions > 0) {
    throw new AppError('Cannot delete a team that has already acquired players', 400, 'TEAM_HAS_PLAYERS');
  }
  await prisma.team.delete({ where: { id: existing.id } });
}
