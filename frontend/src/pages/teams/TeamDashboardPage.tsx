import { useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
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
} from 'recharts';
import { AppShell } from '@/components/layout/AppShell';
import { apiRequest } from '@/lib/api';
import { formatINR } from '@/lib/formatters';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Skeleton } from '@/components/ui/Skeleton';

const ROLE_COLORS = ['#F97316', '#0EA5E9', '#10B981', '#8B5CF6'];

interface TeamDashboardResponse {
  team: {
    id: string;
    name: string;
    shortCode: string;
    primaryColor: string;
    secondaryColor: string;
    ownerName: string;
    initialPurse: number;
    remainingPurse: number;
    maxSquadSize: number;
    minSquadSize: number;
  };
  metrics: {
    totalPurse: number;
    remainingPurse: number;
    amountSpent: number;
    playersAcquired: number;
    remainingSlots: number;
    highestAcquisition: { id: string; name: string; price: number } | null;
    averagePrice: number;
  };
  composition: { role: string; count: number }[];
  squad: {
    id: string;
    name: string;
    role: string;
    soldPrice: number | null;
    category: { name: string } | null;
  }[];
  transactions: {
    id: string;
    type: string;
    amount: number;
    balanceAfter: number;
    description: string;
    createdAt: string;
  }[];
}

export function TeamDashboardPage() {
  const { leagueId, teamId } = useParams<{ leagueId: string; teamId: string }>();

  const { data, isLoading, error } = useQuery({
    queryKey: ['team-dashboard', leagueId, teamId],
    queryFn: () =>
      apiRequest<{ success: boolean; data: TeamDashboardResponse }>(
        `/leagues/${leagueId}/teams/${teamId}/dashboard`
      ),
    enabled: Boolean(leagueId && teamId),
  });

  if (isLoading) {
    return (
      <AppShell>
        <div className="space-y-4">
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      </AppShell>
    );
  }

  if (error || !data?.data) {
    return (
      <AppShell>
        <Card className="border-red-200 bg-red-50">
          <CardContent className="pt-6 text-sm text-red-700">
            {error instanceof Error ? error.message : 'Unable to load team dashboard'}
          </CardContent>
        </Card>
      </AppShell>
    );
  }

  const { team, metrics, composition, squad, transactions } = data.data;
  const purseChartData = [
    { name: 'Spent', value: metrics.amountSpent },
    { name: 'Remaining', value: metrics.remainingPurse },
  ];

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Banner */}
        <div
          className="rounded-2xl p-6 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          style={{
            background: `linear-gradient(135deg, ${team.primaryColor}, #0B1220)`,
          }}
        >
          <div className="flex items-center gap-4">
            <div
              className="h-14 w-14 rounded-2xl flex items-center justify-center font-display text-xl font-extrabold border border-white/20"
              style={{ backgroundColor: team.secondaryColor }}
            >
              {team.shortCode}
            </div>
            <div>
              <h1 className="font-display text-2xl sm:text-3xl font-bold">{team.name}</h1>
              <p className="text-sm text-slate-300">
                Owner: {team.ownerName} • Min Squad: {team.minSquadSize} / Max: {team.maxSquadSize}
              </p>
            </div>
          </div>
          <div className="text-left sm:text-right">
            <p className="text-xs uppercase tracking-wider text-slate-300">Remaining Purse</p>
            <p className="font-mono text-3xl font-bold text-emerald-400 tabular-nums">
              {formatINR(metrics.remainingPurse)}
            </p>
          </div>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
          {[
            { label: 'Total Purse', value: formatINR(metrics.totalPurse) },
            { label: 'Amount Spent', value: formatINR(metrics.amountSpent) },
            { label: 'Players Acquired', value: String(metrics.playersAcquired) },
            { label: 'Slots Left', value: String(metrics.remainingSlots) },
            {
              label: 'Highest Buy',
              value: metrics.highestAcquisition
                ? `${formatINR(metrics.highestAcquisition.price)}`
                : '₹0',
            },
            { label: 'Avg Price', value: formatINR(metrics.averagePrice) },
          ].map((k) => (
            <Card key={k.label}>
              <CardContent className="pt-5">
                <p className="text-xs text-slate-500">{k.label}</p>
                <p className="font-mono text-lg font-bold text-slate-900 mt-1 tabular-nums">
                  {k.value}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Charts */}
        <div className="grid lg:grid-cols-2 gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Squad Composition by Role</CardTitle>
            </CardHeader>
            <CardContent className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={composition}>
                  <XAxis dataKey="role" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} />
                  <Tooltip />
                  <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                    {composition.map((_entry, idx) => (
                      <Cell key={idx} fill={ROLE_COLORS[idx % ROLE_COLORS.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Purse Utilization</CardTitle>
            </CardHeader>
            <CardContent className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={purseChartData}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={55}
                    outerRadius={85}
                    paddingAngle={4}
                  >
                    <Cell fill="#F97316" />
                    <Cell fill="#10B981" />
                  </Pie>
                  <Tooltip formatter={(val: number) => formatINR(val)} />
                </PieChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </div>

        {/* Squad Table */}
        <Card>
          <CardHeader>
            <CardTitle>Acquired Squad ({squad.length})</CardTitle>
          </CardHeader>
          <CardContent>
            {squad.length === 0 ? (
              <p className="text-sm text-slate-500">No players acquired yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="py-2 pr-4">Player</th>
                      <th className="py-2 pr-4">Role</th>
                      <th className="py-2 pr-4">Category</th>
                      <th className="py-2 text-right">Purchase Price</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {squad.map((p) => (
                      <tr key={p.id}>
                        <td className="py-2.5 pr-4 font-semibold">{p.name}</td>
                        <td className="py-2.5 pr-4 text-xs">{p.role.replace('_', ' ')}</td>
                        <td className="py-2.5 pr-4">
                          <Badge variant="neutral">{p.category?.name ?? 'General'}</Badge>
                        </td>
                        <td className="py-2.5 text-right font-mono font-bold text-emerald-700 tabular-nums">
                          {formatINR(p.soldPrice)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Purse Ledger */}
        <Card>
          <CardHeader>
            <CardTitle>Purse Transaction Ledger</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="divide-y divide-slate-100 text-sm">
              {transactions.map((tx) => (
                <div key={tx.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div>
                    <p className="font-medium text-slate-900">{tx.description}</p>
                    <p className="text-xs text-slate-400">
                      {new Date(tx.createdAt).toLocaleString()} • {tx.type}
                    </p>
                  </div>
                  <div className="text-right font-mono tabular-nums">
                    <p className={tx.amount >= 0 ? 'text-emerald-600 font-bold' : 'text-red-600 font-bold'}>
                      {tx.amount >= 0 ? `+${formatINR(tx.amount)}` : formatINR(tx.amount)}
                    </p>
                    <p className="text-xs text-slate-500">Bal: {formatINR(tx.balanceAfter)}</p>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
