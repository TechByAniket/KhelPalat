import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Plus, Trophy, MapPin, Calendar, Users, Shield, ArrowRight } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { apiRequest } from '@/lib/api';
import { Button } from '@/components/ui/Button';
import { Card, CardContent } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Skeleton } from '@/components/ui/Skeleton';

export interface LeagueListItem {
  id: string;
  name: string;
  slug: string;
  city: string;
  season: string;
  status: string;
  auctionDate: string | null;
  myRole: string;
  myTeamId: string | null;
  _count: { teams: number; players: number; auctions: number };
  auctions: { id: string; name: string; status: string }[];
}

export function LeagueListPage() {
  const { data, isLoading, error } = useQuery({
    queryKey: ['my-leagues'],
    queryFn: () => apiRequest<{ success: boolean; data: LeagueListItem[] }>('/leagues'),
  });

  const leagues = data?.data ?? [];

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900">Your Cricket Leagues</h1>
            <p className="text-sm text-slate-500">
              Select a league workspace or register a new tournament.
            </p>
          </div>
          <Link to="/leagues/new">
            <Button className="gap-2">
              <Plus className="h-4 w-4" /> Register New League
            </Button>
          </Link>
        </div>

        {isLoading && (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1, 2, 3].map((n) => (
              <Skeleton key={n} className="h-48 w-full" />
            ))}
          </div>
        )}

        {error && (
          <Card className="border-red-200 bg-red-50">
            <CardContent className="pt-6 text-sm text-red-700">
              Failed to load leagues: {error instanceof Error ? error.message : 'Unknown error'}
            </CardContent>
          </Card>
        )}

        {!isLoading && leagues.length === 0 && (
          <Card>
            <CardContent className="py-12 text-center space-y-4">
              <div className="mx-auto h-12 w-12 rounded-2xl bg-orange-50 text-brand-orange flex items-center justify-center">
                <Trophy className="h-6 w-6" />
              </div>
              <div>
                <h3 className="font-display text-lg font-semibold text-slate-900">
                  No Leagues Yet
                </h3>
                <p className="text-sm text-slate-500 max-w-md mx-auto mt-1">
                  Create your first cricket league to set up teams, import players, and launch a live digital auction.
                </p>
              </div>
              <Link to="/leagues/new">
                <Button>Create First League</Button>
              </Link>
            </CardContent>
          </Card>
        )}

        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
          {leagues.map((league) => (
            <Card key={league.id} className="flex flex-col justify-between hover:border-slate-300 transition-colors">
              <CardContent className="pt-6 space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-display text-lg font-bold text-slate-900 leading-snug">
                      {league.name}
                    </h3>
                    <p className="text-xs text-slate-500 font-mono mt-0.5">/{league.slug}</p>
                  </div>
                  <Badge variant="orange">{league.myRole}</Badge>
                </div>

                <div className="space-y-1.5 text-xs text-slate-600">
                  <div className="flex items-center gap-2">
                    <MapPin className="h-3.5 w-3.5 text-slate-400" />
                    <span>
                      {league.city} • {league.season}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Calendar className="h-3.5 w-3.5 text-slate-400" />
                    <span>
                      Auction:{' '}
                      {league.auctionDate
                        ? new Date(league.auctionDate).toLocaleDateString()
                        : 'Date TBD'}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-4 pt-2 border-t border-slate-100 text-xs font-medium text-slate-700">
                  <span className="flex items-center gap-1">
                    <Shield className="h-3.5 w-3.5 text-slate-400" />
                    {league._count.teams} Teams
                  </span>
                  <span className="flex items-center gap-1">
                    <Users className="h-3.5 w-3.5 text-slate-400" />
                    {league._count.players} Players
                  </span>
                  <Badge
                    variant={
                      league.status === 'AUCTION_LIVE'
                        ? 'emerald'
                        : league.status === 'AUCTION_PAUSED'
                        ? 'amber'
                        : 'neutral'
                    }
                    className="ml-auto"
                  >
                    {league.status}
                  </Badge>
                </div>

                <Link to={`/leagues/${league.id}`} className="block pt-1">
                  <Button variant="outline" className="w-full justify-between">
                    Open Workspace <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </AppShell>
  );
}
