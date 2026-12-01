import { LeagueStatus } from '@prisma/client';
import * as XLSX from 'xlsx';
import { prisma } from '../../config/prisma';
import { getLeagueAnalytics } from '../analytics/analytics.service';

export async function getFinalAuctionReport(leagueId: string) {
  const [league, teams, acquisitions, unsoldPlayers, events, auditLogs, analytics] =
    await Promise.all([
      prisma.league.findUniqueOrThrow({
        where: { id: leagueId },
        include: {
          auctions: { orderBy: { createdAt: 'desc' }, take: 1 },
        },
      }),
      prisma.team.findMany({
        where: { leagueId },
        include: {
          players: {
            include: { category: true },
            orderBy: [{ soldPrice: 'desc' }, { name: 'asc' }],
          },
        },
        orderBy: { name: 'asc' },
      }),
      prisma.playerAcquisition.findMany({
        where: { leagueId },
        include: {
          player: { include: { category: true } },
          team: { select: { name: true, shortCode: true } },
        },
        orderBy: { purchasePrice: 'desc' },
      }),
      prisma.player.findMany({
        where: { leagueId, auctionStatus: 'UNSOLD' },
        include: { category: true },
        orderBy: { name: 'asc' },
      }),
      prisma.auctionEvent.findMany({
        where: { leagueId },
        orderBy: { createdAt: 'desc' },
        take: 200,
      }),
      prisma.auditLog.findMany({
        where: { leagueId },
        include: { user: { select: { name: true, email: true } } },
        orderBy: { createdAt: 'desc' },
      }),
      getLeagueAnalytics(leagueId),
    ]);

  return {
    league: {
      id: league.id,
      name: league.name,
      slug: league.slug,
      city: league.city,
      season: league.season,
      status: league.status,
      publishedResults: league.auctions[0]?.publishedResults ?? false,
      auctionStatus: league.auctions[0]?.status ?? 'SCHEDULED',
    },
    analytics,
    teams: teams.map((t) => ({
      id: t.id,
      name: t.name,
      shortCode: t.shortCode,
      primaryColor: t.primaryColor,
      initialPurse: t.initialPurse,
      remainingPurse: t.remainingPurse,
      amountSpent: t.initialPurse - t.remainingPurse,
      playersCount: t.players.length,
      squad: t.players,
    })),
    purchases: acquisitions,
    unsoldPlayers,
    events,
    auditLogs,
  };
}

export async function publishLeagueResults(leagueId: string) {
  const auction = await prisma.auction.findFirst({
    where: { leagueId },
    orderBy: { createdAt: 'desc' },
  });

  await prisma.$transaction(async (tx) => {
    if (auction) {
      await tx.auction.update({
        where: { id: auction.id },
        data: { publishedResults: true, status: 'COMPLETED', endedAt: auction.endedAt ?? new Date() },
      });
    }
    await tx.league.update({
      where: { id: leagueId },
      data: { status: LeagueStatus.COMPLETED },
    });
  });

  return getFinalAuctionReport(leagueId);
}

export async function exportReportFile(
  leagueId: string,
  format: 'xlsx' | 'csv',
  sheetType: 'all' | 'squads' | 'purchases' | 'teams' | 'unsold' | 'events' | 'stats' = 'all'
) {
  const report = await getFinalAuctionReport(leagueId);

  const squadsRows = report.teams.flatMap((t) =>
    t.squad.map((p) => ({
      Team: t.name,
      Code: t.shortCode,
      Player: p.name,
      Role: p.role,
      Category: p.category?.name ?? '',
      BasePrice: p.basePrice,
      PurchasePrice: p.soldPrice ?? 0,
    }))
  );

  const purchasesRows = report.purchases.map((a, idx) => ({
    Rank: idx + 1,
    Player: a.player.name,
    Role: a.player.role,
    Category: a.player.category?.name ?? '',
    Team: a.team.name,
    PurchasePrice: a.purchasePrice,
    AcquiredAt: a.acquiredAt.toISOString(),
  }));

  const teamsRows = report.teams.map((t) => ({
    Team: t.name,
    ShortCode: t.shortCode,
    InitialPurse: t.initialPurse,
    TotalSpent: t.amountSpent,
    RemainingPurse: t.remainingPurse,
    PlayersAcquired: t.playersCount,
  }));

  const unsoldRows = report.unsoldPlayers.map((p) => ({
    Player: p.name,
    Role: p.role,
    Category: p.category?.name ?? '',
    BasePrice: p.basePrice,
    City: p.city ?? '',
  }));

  const eventsRows = report.events.map((ev) => ({
    Timestamp: ev.createdAt.toISOString(),
    Type: ev.type,
    Message: ev.message,
  }));

  const statsRows = [
    { Metric: 'Total Players', Value: report.analytics.overview.totalPlayers },
    { Metric: 'Players Sold', Value: report.analytics.overview.playersSold },
    { Metric: 'Players Unsold', Value: report.analytics.overview.playersUnsold },
    { Metric: 'Players Remaining', Value: report.analytics.overview.playersRemaining },
    { Metric: 'Total Budget', Value: report.analytics.overview.totalBudget },
    { Metric: 'Total Money Spent', Value: report.analytics.overview.totalMoneySpent },
    { Metric: 'Average Player Price', Value: report.analytics.overview.averagePlayerPrice },
  ];

  const wb = XLSX.utils.book_new();
  const sheets: Record<string, Record<string, unknown>[]> = {
    FinalSquads: squadsRows,
    Purchases: purchasesRows,
    TeamSpending: teamsRows,
    UnsoldPlayers: unsoldRows,
    AuctionHistory: eventsRows,
    LeagueStats: statsRows,
  };

  if (format === 'csv') {
    const keyMap: Record<string, Record<string, unknown>[]> = {
      squads: squadsRows,
      purchases: purchasesRows,
      teams: teamsRows,
      unsold: unsoldRows,
      events: eventsRows,
      stats: statsRows,
      all: purchasesRows.length ? purchasesRows : teamsRows,
    };
    const ws = XLSX.utils.json_to_sheet(keyMap[sheetType] || teamsRows);
    const csv = XLSX.utils.sheet_to_csv(ws);
    return {
      buffer: Buffer.from(csv, 'utf-8'),
      contentType: 'text/csv',
      filename: `${report.league.slug}-${sheetType}.csv`,
    };
  }

  for (const [name, rows] of Object.entries(sheets)) {
    const ws = XLSX.utils.json_to_sheet(rows.length > 0 ? rows : [{ Info: 'No records' }]);
    XLSX.utils.book_append_sheet(wb, ws, name);
  }

  const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
  return {
    buffer,
    contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    filename: `${report.league.slug}-auction-report.xlsx`,
  };
}
