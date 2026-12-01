import { PlayerRole } from '@prisma/client';
import { prisma } from '../../config/prisma';

export async function getLeagueAnalytics(leagueId: string) {
  const [players, teams, categories, acquisitions] = await Promise.all([
    prisma.player.findMany({
      where: { leagueId },
      include: { category: true, team: true },
    }),
    prisma.team.findMany({
      where: { leagueId },
      include: { players: true },
      orderBy: { name: 'asc' },
    }),
    prisma.playerCategory.findMany({
      where: { leagueId },
      orderBy: { sortOrder: 'asc' },
    }),
    prisma.playerAcquisition.findMany({
      where: { leagueId },
      include: {
        player: { include: { category: true } },
        team: true,
        lot: true,
      },
      orderBy: { acquiredAt: 'asc' },
    }),
  ]);

  const totalPlayers = players.length;
  const playersSold = players.filter((p) => p.auctionStatus === 'SOLD').length;
  const playersUnsold = players.filter((p) => p.auctionStatus === 'UNSOLD').length;
  const playersRemaining = totalPlayers - playersSold - playersUnsold;

  const totalBudget = teams.reduce((s, t) => s + t.initialPurse, 0);
  const totalMoneySpent = teams.reduce((s, t) => s + (t.initialPurse - t.remainingPurse), 0);
  const averagePlayerPrice =
    acquisitions.length > 0 ? Math.round(totalMoneySpent / acquisitions.length) : 0;

  const sortedAcq = [...acquisitions].sort((a, b) => b.purchasePrice - a.purchasePrice);
  const highestPurchase = sortedAcq[0]
    ? {
        playerName: sortedAcq[0].player.name,
        role: sortedAcq[0].player.role,
        teamName: sortedAcq[0].team.name,
        price: sortedAcq[0].purchasePrice,
      }
    : null;
  const lowestPurchase =
    sortedAcq.length > 0
      ? {
          playerName: sortedAcq[sortedAcq.length - 1].player.name,
          role: sortedAcq[sortedAcq.length - 1].player.role,
          teamName: sortedAcq[sortedAcq.length - 1].team.name,
          price: sortedAcq[sortedAcq.length - 1].purchasePrice,
        }
      : null;

  const teamStats = teams.map((t) => {
    const spent = t.initialPurse - t.remainingPurse;
    const count = t.players.length;
    return {
      teamId: t.id,
      teamName: t.name,
      shortCode: t.shortCode,
      primaryColor: t.primaryColor,
      spent,
      remaining: t.remainingPurse,
      count,
      avgPrice: count > 0 ? Math.round(spent / count) : 0,
      BATSMAN: t.players.filter((p) => p.role === PlayerRole.BATSMAN).length,
      BOWLER: t.players.filter((p) => p.role === PlayerRole.BOWLER).length,
      ALL_ROUNDER: t.players.filter((p) => p.role === PlayerRole.ALL_ROUNDER).length,
      WICKETKEEPER: t.players.filter((p) => p.role === PlayerRole.WICKETKEEPER).length,
    };
  });

  const bySpend = [...teamStats].sort((a, b) => b.spent - a.spent);
  const byCount = [...teamStats].sort((a, b) => b.count - a.count);
  const byAvg = [...teamStats].sort((a, b) => b.avgPrice - a.avgPrice);

  const topByRole = (role: PlayerRole) => {
    const match = sortedAcq.find((a) => a.player.role === role);
    return match
      ? { playerName: match.player.name, teamName: match.team.name, price: match.purchasePrice }
      : null;
  };

  // 9 Leaderboards
  const leaderboards = {
    highestSpendingTeam: bySpend[0] ? { name: bySpend[0].teamName, value: bySpend[0].spent } : null,
    lowestSpendingTeam:
      bySpend.length > 0
        ? { name: bySpend[bySpend.length - 1].teamName, value: bySpend[bySpend.length - 1].spent }
        : null,
    mostPlayersAcquired: byCount[0] ? { name: byCount[0].teamName, value: byCount[0].count } : null,
    highestIndividualPurchase: highestPurchase,
    mostExpensiveBatsman: topByRole(PlayerRole.BATSMAN),
    mostExpensiveBowler: topByRole(PlayerRole.BOWLER),
    mostExpensiveAllRounder: topByRole(PlayerRole.ALL_ROUNDER),
    mostExpensiveWicketkeeper: topByRole(PlayerRole.WICKETKEEPER),
    highestAveragePurchaseTeam: byAvg[0]
      ? { name: byAvg[0].teamName, value: byAvg[0].avgPrice }
      : null,
  };

  // 6 Charts
  let runningTotal = 0;
  const spendingProgression = acquisitions.map((a, idx) => {
    runningTotal += a.purchasePrice;
    return {
      step: idx + 1,
      playerName: a.player.name,
      price: a.purchasePrice,
      cumulativeSpent: runningTotal,
    };
  });

  const categoryDistribution = categories.map((c) => {
    const catPlayers = players.filter((p) => p.categoryId === c.id);
    return {
      category: c.name,
      total: catPlayers.length,
      sold: catPlayers.filter((p) => p.auctionStatus === 'SOLD').length,
    };
  });

  const roleAcquisition = Object.values(PlayerRole).map((role) => {
    const roleAcqs = acquisitions.filter((a) => a.player.role === role);
    return {
      role: role.replace('_', ' '),
      count: roleAcqs.length,
      totalSpent: roleAcqs.reduce((s, a) => s + a.purchasePrice, 0),
    };
  });

  return {
    overview: {
      totalPlayers,
      playersSold,
      playersUnsold,
      playersRemaining,
      totalBudget,
      totalMoneySpent,
      averagePlayerPrice,
      highestPurchase,
      lowestPurchase,
    },
    leaderboards,
    charts: {
      teamSpending: teamStats.map((t) => ({
        teamName: t.shortCode,
        fullName: t.teamName,
        spent: t.spent,
        remaining: t.remaining,
      })),
      squadComposition: teamStats.map((t) => ({
        teamName: t.shortCode,
        BATSMAN: t.BATSMAN,
        BOWLER: t.BOWLER,
        ALL_ROUNDER: t.ALL_ROUNDER,
        WICKETKEEPER: t.WICKETKEEPER,
      })),
      soldVsUnsold: [
        { name: 'Sold', value: playersSold },
        { name: 'Unsold', value: playersUnsold },
        { name: 'Remaining', value: playersRemaining },
      ],
      categoryDistribution,
      spendingProgression,
      roleAcquisition,
    },
  };
}
