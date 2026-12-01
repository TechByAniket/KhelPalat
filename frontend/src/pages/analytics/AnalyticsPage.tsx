import { useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  LineChart,
  Line,
  Legend,
} from 'recharts';
import { AppShell } from '@/components/layout/AppShell';
import { apiRequest } from '@/lib/api';
import { getSocket } from '@/lib/socket';
import { formatINR } from '@/lib/formatters';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Skeleton } from '@/components/ui/Skeleton';

interface AnalyticsPayload {
  overview: {
    totalPlayers: number;
    playersSold: number;
    playersUnsold: number;
    playersRemaining: number;
    totalBudget: number;
    totalMoneySpent: number;
    averagePlayerPrice: number;
    highestPurchase: { playerName: string; teamName: string; price: number } | null;
    lowestPurchase: { playerName: string; teamName: string; price: number } | null;
  };
  leaderboards: {
    highestSpendingTeam: { name: string; value: number } | null;
    lowestSpendingTeam: { name: string; value: number } | null;
    mostPlayersAcquired: { name: string; value: number } | null;
    highestIndividualPurchase: { playerName: string; teamName: string; price: number } | null;
    mostExpensiveBatsman: { playerName: string; teamName: string; price: number } | null;
    mostExpensiveBowler: { playerName: string; teamName: string; price: number } | null;
    mostExpensiveAllRounder: { playerName: string; teamName: string; price: number } | null;
    mostExpensiveWicketkeeper: { playerName: string; teamName: string; price: number } | null;
    highestAveragePurchaseTeam: { name: string; value: number } | null;
  };
  charts: {
    teamSpending: { teamName: string; spent: number; remaining: number }[];
    squadComposition: {
      teamName: string;
      BATSMAN: number;
      BOWLER: number;
      ALL_ROUNDER: number;
      WICKETKEEPER: number;
    }[];
    soldVsUnsold: { name: string; value: number }[];
    categoryDistribution: { category: string; total: number; sold: number }[];
    spendingProgression: { step: number; playerName: string; cumulativeSpent: number }[];
    roleAcquisition: { role: string; count: number; totalSpent: number }[];
  };
}

const PIE_COLORS = ['#10B981', '#EF4444', '#94A3B8'];

export function AnalyticsPage() {
  const { leagueId } = useParams<{ leagueId: string }>();
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ['analytics', leagueId],
    queryFn: () =>
      apiRequest<{ success: boolean; data: AnalyticsPayload }>(
        `/leagues/${leagueId}/analytics`
      ),
    enabled: Boolean(leagueId),
  });

  useEffect(() => {
    const socket = getSocket();
    const onStatsUpdated = () => {
      queryClient.invalidateQueries({ queryKey: ['analytics', leagueId] });
    };
    socket.on('league:statsUpdated', onStatsUpdated);
    return () => {
      socket.off('league:statsUpdated', onStatsUpdated);
    };
  }, [leagueId, queryClient]);

  if (isLoading || !data?.data) {
    return (
      <AppShell>
        <div className="space-y-4">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-72 w-full" />
        </div>
      </AppShell>
    );
  }

  const { overview, leaderboards, charts } = data.data;

  const leaderboardCards = [
    {
      label: 'Highest Spending Team',
      main: leaderboards.highestSpendingTeam?.name ?? '000',
      sub: leaderboards.highestSpendingTeam
        ? formatINR(leaderboards.highestSpendingTeam.value)
        : '₹0',
    },
    {
      label: 'Lowest Spending Team',
      main: leaderboards.lowestSpendingTeam?.name ?? '000',
      sub: leaderboards.lowestSpendingTeam
        ? formatINR(leaderboards.lowestSpendingTeam.value)
        : '₹0',
    },
    {
      label: 'Most Players Acquired',
      main: leaderboards.mostPlayersAcquired?.name ?? '000',
      sub: `${leaderboards.mostPlayersAcquired?.value ?? 0} players`,
    },
    {
      label: 'Highest Individual Buy',
      main: leaderboards.highestIndividualPurchase?.playerName ?? '000',
      sub: leaderboards.highestIndividualPurchase
        ? `${formatINR(leaderboards.highestIndividualPurchase.price)} (${leaderboards.highestIndividualPurchase.teamName})`
        : '₹0',
    },
    {
      label: 'Top Batsman',
      main: leaderboards.mostExpensiveBatsman?.playerName ?? '000',
      sub: leaderboards.mostExpensiveBatsman
        ? formatINR(leaderboards.mostExpensiveBatsman.price)
        : '₹0',
    },
    {
      label: 'Top Bowler',
      main: leaderboards.mostExpensiveBowler?.playerName ?? '000',
      sub: leaderboards.mostExpensiveBowler
        ? formatINR(leaderboards.mostExpensiveBowler.price)
        : '₹0',
    },
    {
      label: 'Top All-Rounder',
      main: leaderboards.mostExpensiveAllRounder?.playerName ?? '000',
      sub: leaderboards.mostExpensiveAllRounder
        ? formatINR(leaderboards.mostExpensiveAllRounder.price)
        : '₹0',
    },
    {
      label: 'Top Wicketkeeper',
      main: leaderboards.mostExpensiveWicketkeeper?.playerName ?? '000',
      sub: leaderboards.mostExpensiveWicketkeeper
        ? formatINR(leaderboards.mostExpensiveWicketkeeper.price)
        : '₹0',
    },
    {
      label: 'Highest Avg Price Team',
      main: leaderboards.highestAveragePurchaseTeam?.name ?? '000',
      sub: leaderboards.highestAveragePurchaseTeam
        ? formatINR(leaderboards.highestAveragePurchaseTeam.value)
        : '₹0',
    },
  ];

  return (
    <AppShell>
      <div className="space-y-6">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Auction Analytics &amp; Leaderboards
          </h1>
          <p className="text-sm text-slate-500">
            Live league telemetry, spending trends, and role breakdowns.
          </p>
        </div>

        {/* Overview KPIs */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
          {[
            { label: 'Total Players', val: overview.totalPlayers },
            { label: 'Sold', val: overview.playersSold },
            { label: 'Unsold', val: overview.playersUnsold },
            { label: 'Remaining', val: overview.playersRemaining },
            { label: 'Total Budget', val: formatINR(overview.totalBudget) },
            { label: 'Money Spent', val: formatINR(overview.totalMoneySpent) },
            { label: 'Avg Price', val: formatINR(overview.averagePlayerPrice) },
          ].map((item) => (
            <Card key={item.label}>
              <CardContent className="pt-4">
                <p className="text-xs text-slate-500">{item.label}</p>
                <p className="font-mono text-lg font-bold text-slate-900 mt-1 tabular-nums">
                  {item.val}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* 9 Leaderboards */}
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {leaderboardCards.map((lb) => (
            <Card key={lb.label}>
              <CardContent className="pt-5">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  {lb.label}
                </p>
                <p className="font-display text-lg font-bold text-slate-900 mt-1">{lb.main}</p>
                <p className="font-mono text-sm font-semibold text-brand-orange mt-0.5">{lb.sub}</p>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* 6 Charts */}
        <div className="grid lg:grid-cols-2 gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Team-Wise Spending vs Remaining Purse</CardTitle>
            </CardHeader>
            <CardContent className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={charts.teamSpending}>
                  <XAxis dataKey="teamName" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(val: number) => formatINR(val)} />
                  <Legend />
                  <Bar dataKey="spent" name="Spent" stackId="a" fill="#F97316" />
                  <Bar dataKey="remaining" name="Remaining" stackId="a" fill="#10B981" />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Team Squad Composition</CardTitle>
            </CardHeader>
            <CardContent className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={charts.squadComposition}>
                  <XAxis dataKey="teamName" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="BATSMAN" stackId="r" fill="#F97316" />
                  <Bar dataKey="BOWLER" stackId="r" fill="#0EA5E9" />
                  <Bar dataKey="ALL_ROUNDER" stackId="r" fill="#10B981" />
                  <Bar dataKey="WICKETKEEPER" stackId="r" fill="#8B5CF6" />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Sold vs Unsold Distribution</CardTitle>
            </CardHeader>
            <CardContent className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={charts.soldVsUnsold}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={50}
                    outerRadius={80}
                  >
                    {charts.soldVsUnsold.map((_e, idx) => (
                      <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Category Distribution (Total vs Sold)</CardTitle>
            </CardHeader>
            <CardContent className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={charts.categoryDistribution}>
                  <XAxis dataKey="category" tick={{ fontSize: 10 }} />
                  <YAxis allowDecimals={false} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="total" name="Registered" fill="#64748B" />
                  <Bar dataKey="sold" name="Sold" fill="#10B981" />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Auction Spending Progression</CardTitle>
            </CardHeader>
            <CardContent className="h-64">
              {charts.spendingProgression.length === 0 ? (
                <div className="h-full flex items-center justify-center font-mono text-sm text-slate-400">
                  000 — No sales recorded yet
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={charts.spendingProgression}>
                    <XAxis dataKey="step" />
                    <YAxis />
                    <Tooltip formatter={(val: number) => formatINR(val)} />
                    <Line
                      type="monotone"
                      dataKey="cumulativeSpent"
                      name="Cumulative Spent"
                      stroke="#F97316"
                      strokeWidth={2.5}
                    />
                  </LineChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Role-Wise Player Acquisition</CardTitle>
            </CardHeader>
            <CardContent className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={charts.roleAcquisition}>
                  <XAxis dataKey="role" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} />
                  <Tooltip />
                  <Bar dataKey="count" name="Players Sold" fill="#F59E0B" />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
