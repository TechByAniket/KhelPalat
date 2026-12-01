import bcrypt from 'bcryptjs';
import { LeagueRole, LeagueStatus, PlatformRole } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { AppError, ConflictError, NotFoundError } from '../../utils/errors';

function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

async function generateUniqueSlug(baseName: string, requestedSlug?: string): Promise<string> {
  const base = slugify(requestedSlug || baseName) || 'cricket-league';
  const existing = await prisma.league.findUnique({ where: { slug: base } });
  if (!existing) return base;

  for (let i = 2; i <= 50; i++) {
    const candidate = `${base}-${i}`;
    const check = await prisma.league.findUnique({ where: { slug: candidate } });
    if (!check) return candidate;
  }
  return `${base}-${Date.now().toString().slice(-5)}`;
}

export async function listUserLeagues(userId: string, platformRole: PlatformRole) {
  if (platformRole === PlatformRole.SUPER_ADMIN) {
    const leagues = await prisma.league.findMany({
      include: {
        _count: { select: { teams: true, players: true, auctions: true } },
        auctions: {
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: { id: true, name: true, status: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
    return leagues.map((l) => ({
      ...l,
      myRole: LeagueRole.ORGANIZER,
      myTeamId: null,
    }));
  }

  const memberships = await prisma.leagueMember.findMany({
    where: { userId, status: 'ACTIVE', league: { isActive: true } },
    include: {
      league: {
        include: {
          _count: { select: { teams: true, players: true, auctions: true } },
          auctions: {
            orderBy: { createdAt: 'desc' },
            take: 1,
            select: { id: true, name: true, status: true },
          },
        },
      },
    },
    orderBy: { createdAt: 'desc' },
  });

  return memberships.map((m) => ({
    ...m.league,
    myRole: m.role,
    myTeamId: m.teamId,
  }));
}

export interface CreateLeagueInput {
  name: string;
  slug?: string;
  logoUrl?: string | null;
  bannerUrl?: string | null;
  organizerName: string;
  contactEmail: string;
  contactPhone?: string | null;
  city: string;
  season: string;
  description?: string | null;
  auctionDate?: string | null;
  auctionTime?: string | null;
  maxTeams?: number;
  maxPlayers?: number;
  defaultPurse?: number;
  minBasePrice?: number;
  minSquadSize?: number;
  maxSquadSize?: number;
  timerDurationSec?: number;
  enablePublicDisplay?: boolean;
}

export async function createLeague(userId: string, input: CreateLeagueInput) {
  const slug = await generateUniqueSlug(input.name, input.slug);

  const existingSlug = await prisma.league.findUnique({ where: { slug } });
  if (existingSlug) {
    throw new ConflictError('League slug already exists');
  }

  return prisma.$transaction(async (tx) => {
    const league = await tx.league.create({
      data: {
        name: input.name.trim(),
        slug,
        logoUrl: input.logoUrl || null,
        bannerUrl: input.bannerUrl || null,
        organizerName: input.organizerName.trim(),
        contactEmail: input.contactEmail.trim().toLowerCase(),
        contactPhone: input.contactPhone?.trim() || null,
        city: input.city.trim(),
        season: input.season.trim(),
        description: input.description?.trim() || null,
        auctionDate: input.auctionDate ? new Date(input.auctionDate) : null,
        auctionTime: input.auctionTime?.trim() || null,
        maxTeams: input.maxTeams ?? 8,
        maxPlayers: input.maxPlayers ?? 160,
        status: LeagueStatus.DRAFT,
        createdById: userId,
      },
    });

    await tx.leagueMember.create({
      data: {
        leagueId: league.id,
        userId,
        role: LeagueRole.ORGANIZER,
        status: 'ACTIVE',
      },
    });

    // Seed starter configurable categories
    await tx.playerCategory.createMany({
      data: [
        { leagueId: league.id, name: 'Marquee Players', color: '#F97316', basePrice: 2000, sortOrder: 1 },
        { leagueId: league.id, name: 'Platinum', color: '#8B5CF6', basePrice: 1500, sortOrder: 2 },
        { leagueId: league.id, name: 'Gold', color: '#F59E0B', basePrice: 1000, sortOrder: 3 },
        { leagueId: league.id, name: 'Silver', color: '#64748B', basePrice: 500, sortOrder: 4 },
        { leagueId: league.id, name: 'Uncapped Players', color: '#10B981', basePrice: 500, sortOrder: 5 },
      ],
    });

    // Create default primary Auction + Settings so league is immediately configurable
    const auction = await tx.auction.create({
      data: {
        leagueId: league.id,
        name: `${league.name} Main Auction`,
        status: 'SCHEDULED',
      },
    });

    await tx.auctionSettings.create({
      data: {
        auctionId: auction.id,
        defaultPurse: input.defaultPurse ?? 100000,
        minBasePrice: input.minBasePrice ?? 500,
        minSquadSize: input.minSquadSize ?? 11,
        maxSquadSize: input.maxSquadSize ?? 15,
        timerDurationSec: input.timerDurationSec ?? 30,
        enablePublicDisplay: input.enablePublicDisplay ?? true,
      },
    });

    return tx.league.findUniqueOrThrow({
      where: { id: league.id },
      include: {
        categories: { orderBy: { sortOrder: 'asc' } },
        auctions: { include: { settings: true } },
        _count: { select: { teams: true, players: true, members: true } },
      },
    });
  });
}

export async function getLeagueDetails(leagueId: string, requesterRole: LeagueRole, requesterTeamId: string | null) {
  const league = await prisma.league.findUnique({
    where: { id: leagueId },
    include: {
      categories: { orderBy: { sortOrder: 'asc' } },
      auctions: {
        include: { settings: true },
        orderBy: { createdAt: 'desc' },
      },
      _count: { select: { teams: true, players: true, members: true } },
    },
  });

  if (!league) {
    throw new NotFoundError('League not found');
  }

  const members =
    requesterRole === LeagueRole.ORGANIZER || requesterRole === LeagueRole.AUCTIONEER
      ? await prisma.leagueMember.findMany({
          where: { leagueId },
          include: {
            user: { select: { id: true, name: true, email: true, phone: true } },
            team: { select: { id: true, name: true, shortCode: true } },
          },
          orderBy: { createdAt: 'asc' },
        })
      : [];

  return {
    ...league,
    myRole: requesterRole,
    myTeamId: requesterTeamId,
    members,
  };
}

export async function getPublicLeagueBySlug(slug: string) {
  const league = await prisma.league.findUnique({
    where: { slug },
    select: {
      id: true,
      name: true,
      slug: true,
      logoUrl: true,
      bannerUrl: true,
      city: true,
      season: true,
      description: true,
      auctionDate: true,
      auctionTime: true,
      status: true,
      isActive: true,
      auctions: {
        orderBy: { createdAt: 'desc' },
        take: 1,
        select: {
          id: true,
          name: true,
          status: true,
          settings: { select: { enablePublicDisplay: true } },
        },
      },
      _count: { select: { teams: true, players: true } },
    },
  });

  if (!league || !league.isActive) {
    throw new NotFoundError('League not found');
  }
  return league;
}

export async function updateLeague(leagueId: string, input: Partial<CreateLeagueInput>) {
  return prisma.league.update({
    where: { id: leagueId },
    data: {
      ...(input.name !== undefined ? { name: input.name.trim() } : {}),
      ...(input.logoUrl !== undefined ? { logoUrl: input.logoUrl || null } : {}),
      ...(input.bannerUrl !== undefined ? { bannerUrl: input.bannerUrl || null } : {}),
      ...(input.organizerName !== undefined ? { organizerName: input.organizerName.trim() } : {}),
      ...(input.contactEmail !== undefined ? { contactEmail: input.contactEmail.trim().toLowerCase() } : {}),
      ...(input.contactPhone !== undefined ? { contactPhone: input.contactPhone?.trim() || null } : {}),
      ...(input.city !== undefined ? { city: input.city.trim() } : {}),
      ...(input.season !== undefined ? { season: input.season.trim() } : {}),
      ...(input.description !== undefined ? { description: input.description?.trim() || null } : {}),
      ...(input.auctionDate !== undefined
        ? { auctionDate: input.auctionDate ? new Date(input.auctionDate) : null }
        : {}),
      ...(input.auctionTime !== undefined ? { auctionTime: input.auctionTime?.trim() || null } : {}),
      ...(input.maxTeams !== undefined ? { maxTeams: input.maxTeams } : {}),
      ...(input.maxPlayers !== undefined ? { maxPlayers: input.maxPlayers } : {}),
    },
  });
}

export async function updateLeagueStatus(leagueId: string, status: LeagueStatus) {
  return prisma.league.update({
    where: { id: leagueId },
    data: { status },
  });
}

export async function addOrUpdateLeagueMember(
  leagueId: string,
  input: {
    name: string;
    email: string;
    role: LeagueRole;
    password?: string;
    teamId?: string | null;
  }
) {
  const email = input.email.trim().toLowerCase();

  let user = await prisma.user.findUnique({ where: { email } });
  let createdPassword: string | null = null;

  if (!user) {
    const rawPassword = input.password || `KP@${Math.random().toString(36).slice(2, 8)}`;
    const passwordHash = await bcrypt.hash(rawPassword, 12);
    user = await prisma.user.create({
      data: {
        email,
        name: input.name.trim(),
        passwordHash,
        platformRole: PlatformRole.USER,
      },
    });
    createdPassword = rawPassword;
  }

  const member = await prisma.leagueMember.upsert({
    where: { leagueId_userId: { leagueId, userId: user.id } },
    update: {
      role: input.role,
      teamId: input.role === LeagueRole.TEAM_OWNER ? input.teamId ?? null : null,
      status: 'ACTIVE',
    },
    create: {
      leagueId,
      userId: user.id,
      role: input.role,
      teamId: input.role === LeagueRole.TEAM_OWNER ? input.teamId ?? null : null,
      status: 'ACTIVE',
    },
    include: {
      user: { select: { id: true, name: true, email: true, phone: true } },
      team: { select: { id: true, name: true, shortCode: true } },
    },
  });

  return { member, temporaryPassword: createdPassword };
}

export async function removeLeagueMember(leagueId: string, memberId: string) {
  const member = await prisma.leagueMember.findFirst({
    where: { id: memberId, leagueId },
  });
  if (!member) {
    throw new NotFoundError('League member not found');
  }

  if (member.role === LeagueRole.ORGANIZER) {
    const organizerCount = await prisma.leagueMember.count({
      where: { leagueId, role: LeagueRole.ORGANIZER, status: 'ACTIVE' },
    });
    if (organizerCount <= 1) {
      throw new AppError('Cannot remove the last active organizer of a league', 400, 'LAST_ORGANIZER');
    }
  }

  await prisma.leagueMember.delete({ where: { id: memberId } });
}
