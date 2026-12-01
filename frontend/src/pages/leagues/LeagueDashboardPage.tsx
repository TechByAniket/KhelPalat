import React, { useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  Users,
  Shield,
  Gavel,
  Settings,
  BarChart3,
  Tv,
  Sliders,
  FileSpreadsheet,
  UserPlus,
  Trash2,
} from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { apiRequest } from '@/lib/api';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Skeleton } from '@/components/ui/Skeleton';

const LEAGUE_STATUSES = [
  'DRAFT',
  'REGISTRATION_OPEN',
  'REGISTRATION_CLOSED',
  'AUCTION_SCHEDULED',
  'AUCTION_LIVE',
  'AUCTION_PAUSED',
  'AUCTION_COMPLETED',
  'COMPLETED',
];

interface LeagueDetail {
  id: string;
  name: string;
  slug: string;
  city: string;
  season: string;
  description: string | null;
  organizerName: string;
  contactEmail: string;
  status: string;
  maxTeams: number;
  maxPlayers: number;
  myRole: 'ORGANIZER' | 'AUCTIONEER' | 'TEAM_OWNER';
  myTeamId: string | null;
  _count: { teams: number; players: number; members: number };
  auctions: { id: string; name: string; status: string }[];
  members: {
    id: string;
    role: string;
    user: { id: string; name: string; email: string };
    team: { id: string; name: string; shortCode: string } | null;
  }[];
}

export function LeagueDashboardPage() {
  const { leagueId } = useParams<{ leagueId: string }>();
  const queryClient = useQueryClient();

  const [inviteName, setInviteName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'AUCTIONEER' | 'ORGANIZER'>('AUCTIONEER');
  const [tempCreds, setTempCreds] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['league', leagueId],
    queryFn: () => apiRequest<{ success: boolean; data: LeagueDetail }>(`/leagues/${leagueId}`),
    enabled: Boolean(leagueId),
  });

  const statusMutation = useMutation({
    mutationFn: (status: string) =>
      apiRequest(`/leagues/${leagueId}/status`, { method: 'PATCH', json: { status } }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['league', leagueId] });
      toast.success('League status updated');
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Status update failed'),
  });

  const addMemberMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ success: boolean; data: { temporaryPassword: string | null } }>(
        `/leagues/${leagueId}/members`,
        {
          method: 'POST',
          json: { name: inviteName, email: inviteEmail, role: inviteRole },
        }
      ),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['league', leagueId] });
      if (res.data.temporaryPassword) {
        setTempCreds(`${inviteEmail} / ${res.data.temporaryPassword}`);
      }
      setInviteName('');
      setInviteEmail('');
      toast.success('Member added to league');
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Failed to add member'),
  });

  const removeMemberMutation = useMutation({
    mutationFn: (memberId: string) =>
      apiRequest(`/leagues/${leagueId}/members/${memberId}`, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['league', leagueId] });
      toast.success('Member removed');
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Cannot remove member'),
  });

  const league = data?.data;
  const primaryAuction = league?.auctions?.[0];

  if (isLoading) {
    return (
      <AppShell>
        <div className="space-y-4">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      </AppShell>
    );
  }

  if (!league) {
    return (
      <AppShell>
        <Card>
          <CardContent className="pt-6 text-sm text-slate-600">League not found.</CardContent>
        </Card>
      </AppShell>
    );
  }

  const isOrganizer = league.myRole === 'ORGANIZER';

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Header */}
        <div className="rounded-2xl bg-brand-navy text-white p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="orange">{league.myRole}</Badge>
              <Badge variant="emerald">{league.status}</Badge>
              <span className="text-xs font-mono text-slate-400">/{league.slug}</span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold">{league.name}</h1>
            <p className="text-sm text-slate-300">
              {league.city} • {league.season} • Organizer: {league.organizerName}
            </p>
          </div>
          {isOrganizer && (
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <select
                value={league.status}
                onChange={(e) => statusMutation.mutate(e.target.value)}
                className="rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-xs font-medium text-white focus:outline-none focus:ring-2 focus:ring-brand-orange"
              >
                {LEAGUE_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
              <Link to={`/leagues/${league.id}/settings`}>
                <Button variant="outline" className="border-slate-700 bg-slate-800 text-white hover:bg-slate-700">
                  <Settings className="h-4 w-4" /> Settings
                </Button>
              </Link>
            </div>
          )}
        </div>

        {/* Summary Counters */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <Card>
            <CardContent className="pt-5">
              <p className="text-xs text-slate-500">Teams Created</p>
              <p className="font-mono text-2xl font-bold mt-1 tabular-nums">
                {league._count.teams} / {league.maxTeams}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-5">
              <p className="text-xs text-slate-500">Registered Players</p>
              <p className="font-mono text-2xl font-bold mt-1 tabular-nums">
                {league._count.players} / {league.maxPlayers}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-5">
              <p className="text-xs text-slate-500">Primary Auction</p>
              <p className="font-display text-lg font-bold mt-1 text-brand-orange">
                {primaryAuction?.status || 'SCHEDULED'}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-5">
              <p className="text-xs text-slate-500">League Members</p>
              <p className="font-mono text-2xl font-bold mt-1 tabular-nums">
                {league._count.members}
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Module Navigation Cards */}
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[
            {
              title: 'Teams & Purses',
              desc: 'Create franchises, owner logins, and track squad composition.',
              to: `/leagues/${league.id}/teams`,
              icon: Shield,
            },
            {
              title: 'Player Registry & Import',
              desc: 'Manage players, stats, categories, and CSV/Excel bulk import.',
              to: `/leagues/${league.id}/players`,
              icon: Users,
            },
            {
              title: 'Auction Config & Lots',
              desc: 'Configure timer, anti-sniping, bid increments, and lot order.',
              to: `/leagues/${league.id}/auction-config`,
              icon: Sliders,
            },
            {
              title: 'Live Auction Room',
              desc: 'Real-time synchronized bidding room for teams & organizers.',
              to: `/leagues/${league.id}/live`,
              icon: Gavel,
            },
            {
              title: 'Auctioneer Console',
              desc: 'Dedicated single-screen auctioneer controls and overrides.',
              to: `/leagues/${league.id}/auctioneer`,
              icon: Gavel,
            },
            {
              title: 'Public Projector Display',
              desc: 'Full-screen venue broadcast mode without admin controls.',
              to: `/public/${league.slug}`,
              icon: Tv,
            },
            {
              title: 'Analytics & Leaderboards',
              desc: 'Live spending progression, top buys, and team comparisons.',
              to: `/leagues/${league.id}/analytics`,
              icon: BarChart3,
            },
            {
              title: 'Reports & Exports',
              desc: 'Download final squads, unsold lists, and CSV/Excel reports.',
              to: `/leagues/${league.id}/reports`,
              icon: FileSpreadsheet,
            },
          ].map((mod) => {
            const Icon = mod.icon;
            return (
              <Link key={mod.title} to={mod.to}>
                <Card className="h-full hover:border-brand-orange/60 transition-colors cursor-pointer">
                  <CardContent className="pt-5 flex items-start gap-3">
                    <div className="h-10 w-10 rounded-lg bg-orange-50 text-brand-orange flex items-center justify-center shrink-0">
                      <Icon className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="font-display text-sm font-bold text-slate-900">{mod.title}</h3>
                      <p className="text-xs text-slate-500 mt-1">{mod.desc}</p>
                    </div>
                  </CardContent>
                </Card>
              </Link>
            );
          })}
        </div>

        {/* Organizer / Auctioneer Member Management */}
        {isOrganizer && (
          <Card>
            <CardHeader>
              <CardTitle>League Staff &amp; Auctioneers</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  addMemberMutation.mutate();
                }}
                className="grid sm:grid-cols-4 gap-3 items-end"
              >
                <Input
                  label="Full Name"
                  required
                  value={inviteName}
                  onChange={(e) => setInviteName(e.target.value)}
                  placeholder="Auctioneer Name"
                />
                <Input
                  label="Email"
                  type="email"
                  required
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="auctioneer@league.in"
                />
                <div className="space-y-1.5">
                  <label className="block text-sm font-medium text-slate-700">Role</label>
                  <select
                    value={inviteRole}
                    onChange={(e) =>
                      setInviteRole(e.target.value as 'AUCTIONEER' | 'ORGANIZER')
                    }
                    className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
                  >
                    <option value="AUCTIONEER">AUCTIONEER</option>
                    <option value="ORGANIZER">ORGANIZER</option>
                  </select>
                </div>
                <Button type="submit" disabled={addMemberMutation.isPending}>
                  <UserPlus className="h-4 w-4" /> Assign Role
                </Button>
              </form>

              {tempCreds && (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">
                  New account created! Share credentials once: <span className="font-mono font-bold">{tempCreds}</span>
                </div>
              )}

              <div className="divide-y divide-slate-100">
                {league.members.map((m) => (
                  <div key={m.id} className="py-2.5 flex items-center justify-between gap-2 text-sm">
                    <div>
                      <span className="font-medium text-slate-900">{m.user.name}</span>
                      <span className="text-xs text-slate-500 ml-2">{m.user.email}</span>
                      {m.team && (
                        <span className="text-xs text-brand-orange ml-2">({m.team.name})</span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant="navy">{m.role}</Badge>
                      <button
                        type="button"
                        onClick={() => removeMemberMutation.mutate(m.id)}
                        className="p-1 text-slate-400 hover:text-red-600"
                        title="Remove member"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </AppShell>
  );
}
