import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { AppShell } from '@/components/layout/AppShell';
import { apiRequest } from '@/lib/api';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';

interface AdminStats {
  totalUsers: number;
  totalLeagues: number;
  activeLeagues: number;
  liveAuctions: number;
  totalPlayers: number;
  totalTeams: number;
}

interface AdminLeague {
  id: string;
  name: string;
  city: string;
  season: string;
  status: string;
  isActive: boolean;
  createdBy: { name: string; email: string };
  _count: { teams: number; players: number; auctions: number };
}

interface AdminUser {
  id: string;
  name: string;
  email: string;
  platformRole: string;
  isActive: boolean;
  _count: { leagueMemberships: number };
}

export function SuperAdminPage() {
  const queryClient = useQueryClient();

  const statsQuery = useQuery({
    queryKey: ['admin-stats'],
    queryFn: () => apiRequest<{ success: boolean; data: AdminStats }>('/admin/stats'),
  });

  const leaguesQuery = useQuery({
    queryKey: ['admin-leagues'],
    queryFn: () => apiRequest<{ success: boolean; data: AdminLeague[] }>('/admin/leagues'),
  });

  const usersQuery = useQuery({
    queryKey: ['admin-users'],
    queryFn: () => apiRequest<{ success: boolean; data: AdminUser[] }>('/admin/users'),
  });

  const toggleLeague = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      apiRequest(`/admin/leagues/${id}/activation`, {
        method: 'PATCH',
        json: { isActive },
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-leagues'] });
      queryClient.invalidateQueries({ queryKey: ['admin-stats'] });
      toast.success('League activation updated');
    },
  });

  const toggleUser = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      apiRequest(`/admin/users/${id}/status`, {
        method: 'PATCH',
        json: { isActive },
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      toast.success('User status updated');
    },
  });

  const stats = statsQuery.data?.data;

  return (
    <AppShell>
      <div className="space-y-6">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Super Admin Platform Console
          </h1>
          <p className="text-sm text-slate-500">
            Monitor platform usage, activate/deactivate leagues, and manage global users.
          </p>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
          {[
            { label: 'Users', value: stats?.totalUsers ?? 0 },
            { label: 'Leagues', value: stats?.totalLeagues ?? 0 },
            { label: 'Active Leagues', value: stats?.activeLeagues ?? 0 },
            { label: 'Live Auctions', value: stats?.liveAuctions ?? 0 },
            { label: 'Teams', value: stats?.totalTeams ?? 0 },
            { label: 'Players', value: stats?.totalPlayers ?? 0 },
          ].map((item) => (
            <Card key={item.label}>
              <CardContent className="pt-5">
                <p className="text-xs font-medium text-slate-500">{item.label}</p>
                <p className="font-mono text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                  {item.value}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Registered Leagues</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="py-2 pr-4">League</th>
                    <th className="py-2 pr-4">Organizer</th>
                    <th className="py-2 pr-4">Status</th>
                    <th className="py-2 pr-4">Teams / Players</th>
                    <th className="py-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(leaguesQuery.data?.data ?? []).map((league) => (
                    <tr key={league.id}>
                      <td className="py-3 pr-4">
                        <p className="font-medium text-slate-900">{league.name}</p>
                        <p className="text-xs text-slate-500">
                          {league.city} • {league.season}
                        </p>
                      </td>
                      <td className="py-3 pr-4 text-slate-600">{league.createdBy.name}</td>
                      <td className="py-3 pr-4">
                        <Badge variant={league.isActive ? 'emerald' : 'red'}>
                          {league.isActive ? league.status : 'DEACTIVATED'}
                        </Badge>
                      </td>
                      <td className="py-3 pr-4 font-mono text-xs">
                        {league._count.teams} / {league._count.players}
                      </td>
                      <td className="py-3 text-right">
                        <Button
                          size="sm"
                          variant={league.isActive ? 'outline' : 'emerald'}
                          onClick={() =>
                            toggleLeague.mutate({ id: league.id, isActive: !league.isActive })
                          }
                        >
                          {league.isActive ? 'Deactivate' : 'Activate'}
                        </Button>
                      </td>
                    </tr>
                  ))}
                  {leaguesQuery.data?.data?.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-slate-500">
                        No leagues registered yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Platform Users</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="py-2 pr-4">Name</th>
                    <th className="py-2 pr-4">Email</th>
                    <th className="py-2 pr-4">Role</th>
                    <th className="py-2 pr-4">Leagues</th>
                    <th className="py-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(usersQuery.data?.data ?? []).map((u) => (
                    <tr key={u.id}>
                      <td className="py-3 pr-4 font-medium">{u.name}</td>
                      <td className="py-3 pr-4 text-slate-600">{u.email}</td>
                      <td className="py-3 pr-4">
                        <Badge variant={u.platformRole === 'SUPER_ADMIN' ? 'orange' : 'neutral'}>
                          {u.platformRole}
                        </Badge>
                      </td>
                      <td className="py-3 pr-4 font-mono text-xs">{u._count.leagueMemberships}</td>
                      <td className="py-3 text-right">
                        {u.platformRole !== 'SUPER_ADMIN' && (
                          <Button
                            size="sm"
                            variant={u.isActive ? 'outline' : 'emerald'}
                            onClick={() => toggleUser.mutate({ id: u.id, isActive: !u.isActive })}
                          >
                            {u.isActive ? 'Suspend' : 'Activate'}
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
