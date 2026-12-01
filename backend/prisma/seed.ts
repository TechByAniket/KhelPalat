import bcrypt from 'bcryptjs';
import { LeagueRole, LeagueStatus, PlatformRole, PlayerRole, PurseTxType } from '@prisma/client';
import { prisma } from '../src/config/prisma';

async function main() {
  const pwHash = await bcrypt.hash('KhelPalat@123', 12);

  await prisma.user.upsert({
    where: { email: 'superadmin@khelpalat.in' },
    update: {},
    create: {
      email: 'superadmin@khelpalat.in',
      name: 'KhelPalat Super Admin',
      passwordHash: pwHash,
      platformRole: PlatformRole.SUPER_ADMIN,
    },
  });

  const organizer = await prisma.user.upsert({
    where: { email: 'organizer@mumbaiturf.in' },
    update: {},
    create: {
      email: 'organizer@mumbaiturf.in',
      name: 'Rohan Kulkarni',
      phone: '+91 98200 11223',
      passwordHash: pwHash,
      platformRole: PlatformRole.USER,
    },
  });

  const auctioneer = await prisma.user.upsert({
    where: { email: 'auctioneer@mumbaiturf.in' },
    update: {},
    create: {
      email: 'auctioneer@mumbaiturf.in',
      name: 'Vikram Joshi',
      passwordHash: pwHash,
      platformRole: PlatformRole.USER,
    },
  });

  const existingLeague = await prisma.league.findUnique({
    where: { slug: 'andheri-turf-premier-2026' },
  });

  if (existingLeague) {
    console.log('Demo league already seeded.');
    return;
  }

  const league = await prisma.league.create({
    data: {
      name: 'Andheri Turf Premier League',
      slug: 'andheri-turf-premier-2026',
      organizerName: 'Rohan Kulkarni',
      contactEmail: 'organizer@mumbaiturf.in',
      contactPhone: '+91 98200 11223',
      city: 'Mumbai',
      season: 'Season 4 (2026)',
      description: 'Floodlit 8-over turf cricket league with IPL-style live digital auction.',
      maxTeams: 8,
      maxPlayers: 120,
      status: LeagueStatus.AUCTION_SCHEDULED,
      createdById: organizer.id,
    },
  });

  await prisma.leagueMember.createMany({
    data: [
      { leagueId: league.id, userId: organizer.id, role: LeagueRole.ORGANIZER },
      { leagueId: league.id, userId: auctioneer.id, role: LeagueRole.AUCTIONEER },
    ],
  });

  const marquee = await prisma.playerCategory.create({
    data: { leagueId: league.id, name: 'Marquee Players', color: '#F97316', basePrice: 2000, sortOrder: 1 },
  });
  const gold = await prisma.playerCategory.create({
    data: { leagueId: league.id, name: 'Gold', color: '#F59E0B', basePrice: 1000, sortOrder: 2 },
  });
  const local = await prisma.playerCategory.create({
    data: { leagueId: league.id, name: 'Local Stars', color: '#10B981', basePrice: 500, sortOrder: 3 },
  });

  const teamConfigs = [
    { name: 'Andheri Strikers', code: 'AST', p: '#0F172A', s: '#F97316', email: 'owner.ast@mumbaiturf.in', owner: 'Siddharth Rao' },
    { name: 'Bandra Blazers', code: 'BBL', p: '#1E3A8A', s: '#38BDF8', email: 'owner.bbl@mumbaiturf.in', owner: 'Kabir Mehta' },
    { name: 'Dadar Chargers', code: 'DCH', p: '#7C2D12', s: '#F59E0B', email: 'owner.dch@mumbaiturf.in', owner: 'Omkar Sawant' },
    { name: 'Juhu Royals', code: 'JRY', p: '#064E3B', s: '#10B981', email: 'owner.jry@mumbaiturf.in', owner: 'Nikhil Desai' },
  ];

  for (const tc of teamConfigs) {
    const team = await prisma.team.create({
      data: {
        leagueId: league.id,
        name: tc.name,
        shortCode: tc.code,
        primaryColor: tc.p,
        secondaryColor: tc.s,
        ownerName: tc.owner,
        ownerEmail: tc.email,
        initialPurse: 50000,
        remainingPurse: 50000,
        minSquadSize: 5,
        maxSquadSize: 12,
      },
    });
    await prisma.teamPurseTransaction.create({
      data: {
        leagueId: league.id,
        teamId: team.id,
        type: PurseTxType.INITIAL_CREDIT,
        amount: 50000,
        balanceAfter: 50000,
        description: 'Initial season purse',
      },
    });
    const ownerUser = await prisma.user.upsert({
      where: { email: tc.email },
      update: {},
      create: {
        email: tc.email,
        name: tc.owner,
        passwordHash: pwHash,
        platformRole: PlatformRole.USER,
      },
    });
    await prisma.leagueMember.create({
      data: {
        leagueId: league.id,
        userId: ownerUser.id,
        role: LeagueRole.TEAM_OWNER,
        teamId: team.id,
      },
    });
  }

  const auction = await prisma.auction.create({
    data: {
      leagueId: league.id,
      name: 'ATPL Season 4 Mega Auction',
      status: 'SCHEDULED',
      settings: {
        create: {
          defaultPurse: 50000,
          minBasePrice: 500,
          minSquadSize: 5,
          maxSquadSize: 12,
          timerDurationSec: 30,
          antiSnipeThresholdSec: 5,
          antiSnipeExtensionSec: 10,
        },
      },
    },
  });

  const samplePlayers = [
    { name: 'Aarav Rathod', role: PlayerRole.ALL_ROUNDER, cat: marquee.id, price: 2000, matches: 42, runs: 1180, wkts: 38, sr: 158.4 },
    { name: 'Pranav Chavan', role: PlayerRole.BATSMAN, cat: marquee.id, price: 2000, matches: 35, runs: 1320, wkts: 4, sr: 164.2 },
    { name: 'Sameer Sheikh', role: PlayerRole.BOWLER, cat: gold.id, price: 1000, matches: 29, runs: 210, wkts: 44, sr: 118.0 },
    { name: 'Yashwant Kale', role: PlayerRole.WICKETKEEPER, cat: gold.id, price: 1000, matches: 31, runs: 890, wkts: 0, sr: 141.5 },
    { name: 'Tanmay More', role: PlayerRole.BATSMAN, cat: local.id, price: 500, matches: null, runs: null, wkts: null, sr: null },
    { name: 'Harshal Pawar', role: PlayerRole.BOWLER, cat: local.id, price: 500, matches: null, runs: null, wkts: null, sr: null },
  ];

  let lotOrder = 1;
  for (const sp of samplePlayers) {
    const hasStats = sp.matches !== null;
    const player = await prisma.player.create({
      data: {
        leagueId: league.id,
        categoryId: sp.cat,
        name: sp.name,
        normalizedName: sp.name.toLowerCase(),
        role: sp.role,
        city: 'Mumbai',
        battingStyle: 'Right-Hand Bat',
        basePrice: sp.price,
        auctionStatus: 'UPCOMING',
        lotNumber: lotOrder,
        statistics: {
          create: {
            hasStats,
            matches: sp.matches,
            runs: sp.runs,
            wickets: sp.wkts,
            strikeRate: sp.sr,
          },
        },
      },
    });
    await prisma.auctionLot.create({
      data: {
        auctionId: auction.id,
        playerId: player.id,
        roundNumber: 1,
        lotOrder: lotOrder++,
        status: 'PENDING',
        basePrice: sp.price,
      },
    });
  }

  console.log('Seeded KhelPalat demo tournament (password for all demo accounts: KhelPalat@123)');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
