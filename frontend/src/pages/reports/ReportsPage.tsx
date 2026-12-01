import { useParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Download, CheckCircle2, FileSpreadsheet, ShieldCheck } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { useAuth } from '@/context/AuthContext';
import { apiRequest, getAuthToken } from '@/lib/api';
import { formatINR } from '@/lib/formatters';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Skeleton } from '@/components/ui/Skeleton';

interface ReportSummary {
  league: {
    id: string;
    name: string;
    slug: string;
    city: string;
    season: string;
    status: string;
    publishedResults: boolean;
    auctionStatus: string;
  };
  analytics: {
    overview: {
      totalPlayers: number;
      playersSold: number;
      playersUnsold: number;
      totalMoneySpent: number;
      averagePlayerPrice: number;
    };
  };
  teams: {
    id: string;
    name: string;
    shortCode: string;
    initialPurse: number;
    remainingPurse: number;
    amountSpent: number;
    playersCount: number;
    squad: { id: string; name: string; role: string; soldPrice: number | null }[];
  }[];
  unsoldPlayers: { id: string; name: string; role: string; basePrice: number }[];
  auditLogs: { id: string; action: string; reason: string; createdAt: string; user: { name: string } }[];
}

export function ReportsPage() {
  const { leagueId } = useParams<{ leagueId: string }>();
  const { getMembership } = useAuth();
  const queryClient = useQueryClient();
  const membership = leagueId ? getMembership(leagueId) : undefined;

  const { data, isLoading } = useQuery({
    queryKey: ['reports', leagueId],
    queryFn: () =>
      apiRequest<{ success: boolean; data: ReportSummary }>(
        `/leagues/${leagueId}/reports/summary`
      ),
    enabled: Boolean(leagueId),
  });

  const publishMutation = useMutation({
    mutationFn: () =>
      apiRequest(`/leagues/${leagueId}/reports/publish`, { method: 'POST', json: {} }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['reports', leagueId] });
      toast.success('Official league auction results published!');
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Publish failed'),
  });

  const downloadExport = async (
    format: 'xlsx' | 'csv',
    type: 'all' | 'squads' | 'purchases' | 'teams' | 'unsold' | 'events' | 'stats'
  ) => {
    const base = import.meta.env.VITE_API_URL || '/api';
    const token = getAuthToken();
    const res = await fetch(
      `${base}/leagues/${leagueId}/reports/export?format=${format}&type=${type}`,
      { headers: token ? { Authorization: `Bearer ${token}` } : {} }
    );
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `khelpalat-${type}.${format}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (isLoading || !data?.data) {
    return (
      <AppShell>
        <div className="space-y-4">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      </AppShell>
    );
  }

  const { league, analytics, teams, unsoldPlayers, auditLogs } = data.data;

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-display text-2xl font-bold text-slate-900">
                Final Squads &amp; Auction Reports
              </h1>
              {league.publishedResults && <Badge variant="emerald">PUBLISHED</Badge>}
            </div>
            <p className="text-sm text-slate-500">
              Download complete Excel workbooks, CSV sheets, and review final team rosters.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => downloadExport('xlsx', 'all')}>
              <FileSpreadsheet className="h-4 w-4" /> Full Excel Workbook (.xlsx)
            </Button>
            {membership?.role === 'ORGANIZER' && !league.publishedResults && (
              <Button
                variant="emerald"
                disabled={publishMutation.isPending}
                onClick={() => {
                  if (window.confirm('Finalize and publish official tournament auction results?')) {
                    publishMutation.mutate();
                  }
                }}
              >
                <CheckCircle2 className="h-4 w-4" /> Publish Results
              </Button>
            )}
          </div>
        </div>

        {/* Individual CSV Downloads */}
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Quick CSV Exports</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            {(
              [
                ['squads', 'Final Squads CSV'],
                ['purchases', 'Purchase List CSV'],
                ['teams', 'Team Spending CSV'],
                ['unsold', 'Unsold Players CSV'],
                ['events', 'Auction History CSV'],
                ['stats', 'League Stats CSV'],
              ] as const
            ).map(([type, label]) => (
              <Button
                key={type}
                size="sm"
                variant="outline"
                onClick={() => downloadExport('csv', type)}
              >
                <Download className="h-3.5 w-3.5" /> {label}
              </Button>
            ))}
          </CardContent>
        </Card>

        {/* Summary Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          {[
            { label: 'Total Players', val: analytics.overview.totalPlayers },
            { label: 'Sold', val: analytics.overview.playersSold },
            { label: 'Unsold', val: analytics.overview.playersUnsold },
            { label: 'Total Spent', val: formatINR(analytics.overview.totalMoneySpent) },
            { label: 'Average Price', val: formatINR(analytics.overview.averagePlayerPrice) },
          ].map((k) => (
            <Card key={k.label}>
              <CardContent className="pt-4">
                <p className="text-xs text-slate-500">{k.label}</p>
                <p className="font-mono text-lg font-bold mt-1">{k.val}</p>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Final Team Squads */}
        <div className="grid md:grid-cols-2 gap-5">
          {teams.map((t) => (
            <Card key={t.id}>
              <CardHeader className="flex flex-row items-center justify-between">
                <div>
                  <CardTitle>{t.name}</CardTitle>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Spent: {formatINR(t.amountSpent)} • Left: {formatINR(t.remainingPurse)}
                  </p>
                </div>
                <Badge variant="navy">{t.playersCount} Players</Badge>
              </CardHeader>
              <CardContent>
                {t.squad.length === 0 ? (
                  <p className="text-xs text-slate-500">No players acquired.</p>
                ) : (
                  <div className="divide-y divide-slate-100 text-xs">
                    {t.squad.map((p) => (
                      <div key={p.id} className="py-2 flex justify-between">
                        <span>
                          <strong className="text-slate-900">{p.name}</strong> ({p.role})
                        </span>
                        <span className="font-mono font-bold text-emerald-700">
                          {formatINR(p.soldPrice)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Unsold Pool */}
        <Card>
          <CardHeader>
            <CardTitle>Unsold Players ({unsoldPlayers.length})</CardTitle>
          </CardHeader>
          <CardContent>
            {unsoldPlayers.length === 0 ? (
              <p className="text-sm text-slate-500">No unsold players.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {unsoldPlayers.map((p) => (
                  <Badge key={p.id} variant="red">
                    {p.name} • {p.role} ({formatINR(p.basePrice)})
                  </Badge>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Audit Logs */}
        {auditLogs.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-sm">
                <ShieldCheck className="h-4 w-4 text-brand-orange" /> Audited Manual Overrides
              </CardTitle>
            </CardHeader>
            <CardContent className="divide-y divide-slate-100 text-xs">
              {auditLogs.map((log) => (
                <div key={log.id} className="py-2 flex justify-between gap-4">
                  <div>
                    <span className="font-semibold">{log.action}</span> by {log.user.name}:{' '}
                    <span className="text-slate-600">{log.reason}</span>
                  </div>
                  <span className="font-mono text-slate-400 shrink-0">
                    {new Date(log.createdAt).toLocaleString()}
                  </span>
                </div>
              ))}
            </CardContent>
          </Card>
        )}
      </div>
    </AppShell>
  );
}
