import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Gavel,
  Plus,
  Shield,
  Trophy,
  Users,
} from "lucide-react";
import { Link } from "react-router-dom";
import { AppShell } from "@/components/layout/AppShell";
import { CreateLeagueDialog } from "@/components/leagues/CreateLeagueDialog";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { CurrencyAmount } from "@/components/ui/CurrencyAmount";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import { useAuth } from "@/context/AuthContext";
import { useLeague } from "@/context/LeagueContext";
import { formatTime } from "@/lib/utils";
import { api } from "@/services/api";
import type { Auction, Player, PlayerStatus, Team } from "@/types";

export function AdminDashboardPage() {
  const [createOpen, setCreateOpen] = useState(false);
  const { user } = useAuth();
  const { leagues, activeLeague, activeLeagueId, setActiveLeagueId, isLoading: leaguesLoading } =
    useLeague();

  const teamsQuery = useQuery({
    queryKey: ["teams", activeLeagueId],
    queryFn: () => api.get<{ teams: Team[] }>(`/leagues/${activeLeagueId}/teams`),
    enabled: Boolean(activeLeagueId),
  });

  const playersQuery = useQuery({
    queryKey: ["players", activeLeagueId],
    queryFn: () =>
      api.get<{
        players: Player[];
        summary: { total: number } & Record<PlayerStatus, number>;
      }>(`/leagues/${activeLeagueId}/players`),
    enabled: Boolean(activeLeagueId),
  });

  const auctionsQuery = useQuery({
    queryKey: ["auctions", activeLeagueId],
    queryFn: () =>
      api.get<{ auctions: Auction[] }>(`/leagues/${activeLeagueId}/auctions`),
    enabled: Boolean(activeLeagueId),
  });

  const teams = teamsQuery.data?.teams ?? [];
  const playerSummary = playersQuery.data?.summary;
  const auctions = auctionsQuery.data?.auctions ?? [];

  const activeAuctions = auctions.filter(
    (a) => a.status === "LIVE" || a.status === "PAUSED" || a.status === "DRAFT"
  );
  const completedAuctions = auctions.filter((a) => a.status === "COMPLETED");

  const isDataLoading =
    leaguesLoading ||
    (Boolean(activeLeagueId) &&
      (teamsQuery.isLoading || playersQuery.isLoading || auctionsQuery.isLoading));

  return (
    <AppShell
      title="Overview"
      subtitle={`Welcome back, ${user?.name ?? "Organizer"}`}
      actions={
        <div className="flex items-center gap-2">
          {leagues.length > 0 && (
            <select
              aria-label="Select active league"
              value={activeLeagueId ?? ""}
              onChange={(e) => setActiveLeagueId(e.target.value || null)}
              className="hidden h-9 max-w-[200px] rounded-lg border border-kp-border-strong bg-kp-surface px-3 text-xs font-medium text-kp-text focus:outline-none focus:ring-2 focus:ring-kp-border-hover sm:block"
            >
              {leagues.map((league) => (
                <option key={league.id} value={league.id}>
                  {league.name}
                  {league.season ? ` (${league.season})` : ""}
                </option>
              ))}
            </select>
          )}
          {user?.role === "ADMIN" && (
            <Button size="md" onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" />
              <span className="hidden sm:inline">Create League</span>
            </Button>
          )}
        </div>
      }
    >
      {leagues.length > 0 && (
        <div className="sm:hidden">
          <select
            aria-label="Select active league"
            value={activeLeagueId ?? ""}
            onChange={(e) => setActiveLeagueId(e.target.value || null)}
            className="h-10 w-full rounded-lg border border-kp-border-strong bg-kp-surface px-3 text-[13px] font-medium text-kp-text"
          >
            {leagues.map((league) => (
              <option key={league.id} value={league.id}>
                {league.name}
                {league.season ? ` (${league.season})` : ""}
              </option>
            ))}
          </select>
        </div>
      )}

      {!leaguesLoading && !activeLeague ? (
        <EmptyState
          icon={<Trophy className="h-5 w-5" />}
          title="No leagues yet"
          description="Create your first cricket league to start adding teams, players, and configuring live auctions."
          action={
            user?.role === "ADMIN" ? (
              <Button onClick={() => setCreateOpen(true)}>
                <Plus className="h-4 w-4" />
                Create League
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
          {/* 4 KPI Cards */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardHeader className="mb-2">
                <span className="text-xs font-medium text-kp-text-secondary">
                  Total Teams
                </span>
                <Shield className="h-4 w-4 text-kp-text-muted" />
              </CardHeader>
              {isDataLoading ? (
                <Skeleton className="h-8 w-16" />
              ) : (
                <div className="text-[28px] font-bold leading-tight tracking-tight text-kp-text tabular-nums">
                  {teams.length}
                </div>
              )}
              <p className="mt-1 text-[11px] text-kp-text-muted">
                Participating franchises in {activeLeague?.name}
              </p>
            </Card>

            <Card>
              <CardHeader className="mb-2">
                <span className="text-xs font-medium text-kp-text-secondary">
                  Registered Players
                </span>
                <Users className="h-4 w-4 text-kp-text-muted" />
              </CardHeader>
              {isDataLoading ? (
                <Skeleton className="h-8 w-16" />
              ) : (
                <div className="text-[28px] font-bold leading-tight tracking-tight text-kp-text tabular-nums">
                  {playerSummary?.total ?? 0}
                </div>
              )}
              <p className="mt-1 text-[11px] text-kp-text-muted tabular-nums">
                {playerSummary?.AVAILABLE ?? 0} available · {playerSummary?.SOLD ?? 0} sold
              </p>
            </Card>

            <Card>
              <CardHeader className="mb-2">
                <span className="text-xs font-medium text-kp-text-secondary">
                  Active Auctions
                </span>
                <Gavel className="h-4 w-4 text-kp-emerald" />
              </CardHeader>
              {isDataLoading ? (
                <Skeleton className="h-8 w-16" />
              ) : (
                <div className="text-[28px] font-bold leading-tight tracking-tight text-kp-text tabular-nums">
                  {activeAuctions.length}
                </div>
              )}
              <p className="mt-1 text-[11px] text-kp-text-muted tabular-nums">
                {auctions.filter((a) => a.status === "LIVE").length} live now
              </p>
            </Card>

            <Card>
              <CardHeader className="mb-2">
                <span className="text-xs font-medium text-kp-text-secondary">
                  Completed Auctions
                </span>
                <CheckCircle2 className="h-4 w-4 text-kp-text-muted" />
              </CardHeader>
              {isDataLoading ? (
                <Skeleton className="h-8 w-16" />
              ) : (
                <div className="text-[28px] font-bold leading-tight tracking-tight text-kp-text tabular-nums">
                  {completedAuctions.length}
                </div>
              )}
              <p className="mt-1 text-[11px] text-kp-text-muted">
                Season {activeLeague?.season || "Current"}
              </p>
            </Card>
          </div>

          {/* Two-Column Operations Grid */}
          <div className="grid gap-6 lg:grid-cols-2">
            {/* Upcoming & Live Auctions */}
            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Auctions</CardTitle>
                  <CardDescription className="mt-0.5">
                    Live, scheduled, and completed auction sessions.
                  </CardDescription>
                </div>
                <Link
                  to="/auctions"
                  className="inline-flex items-center gap-1 text-xs font-medium text-kp-text-secondary hover:text-kp-text"
                >
                  View all <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </CardHeader>

              {isDataLoading ? (
                <div className="space-y-3">
                  <Skeleton className="h-14 w-full" />
                  <Skeleton className="h-14 w-full" />
                </div>
              ) : auctions.length === 0 ? (
                <EmptyState
                  icon={<Gavel className="h-5 w-5" />}
                  title="No auctions configured"
                  description="Create an auction for this league and add registered players to the lot queue."
                  className="py-8"
                />
              ) : (
                <div className="divide-y divide-kp-border">
                  {auctions.slice(0, 5).map((auction) => (
                    <div
                      key={auction.id}
                      className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-[13px] font-semibold text-kp-text">
                          {auction.name}
                        </p>
                        <p className="flex flex-wrap items-center gap-1 text-[11px] text-kp-text-muted tabular-nums">
                          <span>
                            {auction.biddingMode === "TEAM_OWNER"
                              ? "Team Owner Mode"
                              : "Auctioneer Mode"}{" "}
                            · {auction._count?.lots ?? 0} lots ·
                          </span>
                          <CurrencyAmount amount={auction.bidIncrement} compact />
                          <span>inc</span>
                        </p>
                      </div>
                      <Badge
                        variant={
                          auction.status === "LIVE"
                            ? "live"
                            : auction.status === "PAUSED"
                            ? "paused"
                            : auction.status === "COMPLETED"
                            ? "completed"
                            : "upcoming"
                        }
                        dot={auction.status === "LIVE"}
                      >
                        {auction.status}
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            {/* Team Overview */}
            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Team Purse Overview</CardTitle>
                  <CardDescription className="mt-0.5">
                    Remaining budgets and squad counts across participating teams.
                  </CardDescription>
                </div>
                <Link
                  to="/teams"
                  className="inline-flex items-center gap-1 text-xs font-medium text-kp-text-secondary hover:text-kp-text"
                >
                  Manage <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </CardHeader>

              {isDataLoading ? (
                <div className="space-y-3">
                  <Skeleton className="h-14 w-full" />
                  <Skeleton className="h-14 w-full" />
                </div>
              ) : teams.length === 0 ? (
                <EmptyState
                  icon={<Shield className="h-5 w-5" />}
                  title="No teams created"
                  description="Register franchise teams and assign owners with an initial purse."
                  className="py-8"
                />
              ) : (
                <div className="space-y-3.5">
                  {teams.slice(0, 5).map((team) => {
                    const pctRemaining =
                      team.initialPurse > 0
                        ? Math.round((team.remainingPurse / team.initialPurse) * 100)
                        : 0;
                    return (
                      <div key={team.id} className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-[13px]">
                          <div className="flex min-w-0 items-center gap-2">
                            <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-kp-border-strong bg-kp-surface-elevated text-[10px] font-bold">
                              {team.shortName || team.name.slice(0, 2).toUpperCase()}
                            </span>
                            <span className="truncate font-medium text-kp-text">
                              {team.name}
                            </span>
                          </div>
                          <div className="shrink-0 text-right tabular-nums">
                            <CurrencyAmount
                              amount={team.remainingPurse}
                              compact
                              className="font-semibold text-kp-text"
                            />
                            <span className="ml-2 text-[11px] text-kp-text-muted">
                              {team.squadSize ?? 0} players
                            </span>
                          </div>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-kp-surface-muted">
                          <div
                            className="h-full rounded-full bg-kp-emerald transition-all duration-200"
                            style={{ width: `${Math.max(0, Math.min(100, pctRemaining))}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>

            {/* Player Pool Summary */}
            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Player Registration Pool</CardTitle>
                  <CardDescription className="mt-0.5">
                    Breakdown of player availability in {activeLeague?.name}.
                  </CardDescription>
                </div>
                <Link
                  to="/players"
                  className="inline-flex items-center gap-1 text-xs font-medium text-kp-text-secondary hover:text-kp-text"
                >
                  Roster <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </CardHeader>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {(
                  [
                    { label: "Available", key: "AVAILABLE", variant: "neutral" },
                    { label: "In Auction", key: "IN_AUCTION", variant: "active" },
                    { label: "Sold", key: "SOLD", variant: "sold" },
                    { label: "Unsold", key: "UNSOLD", variant: "unsold" },
                  ] as const
                ).map((item) => (
                  <div
                    key={item.key}
                    className="rounded-lg border border-kp-border bg-kp-surface-muted p-3"
                  >
                    <Badge variant={item.variant}>{item.label}</Badge>
                    <div className="mt-2 text-xl font-bold text-kp-text tabular-nums">
                      {playerSummary?.[item.key] ?? 0}
                    </div>
                  </div>
                ))}
              </div>
            </Card>

            {/* Compact Activity / League Context */}
            <Card>
              <CardHeader>
                <div>
                  <CardTitle>League Activity</CardTitle>
                  <CardDescription className="mt-0.5">
                    Recent configuration and auction milestones.
                  </CardDescription>
                </div>
                <Activity className="h-4 w-4 text-kp-text-muted" />
              </CardHeader>

              <div className="space-y-3 text-[13px]">
                <div className="flex items-center justify-between border-b border-kp-border pb-2.5">
                  <span className="text-kp-text-secondary">League status</span>
                  <Badge
                    variant={
                      activeLeague?.status === "ACTIVE"
                        ? "live"
                        : activeLeague?.status === "COMPLETED"
                        ? "completed"
                        : "neutral"
                    }
                  >
                    {activeLeague?.status ?? "DRAFT"}
                  </Badge>
                </div>
                <div className="flex items-center justify-between border-b border-kp-border pb-2.5">
                  <span className="text-kp-text-secondary">Members enrolled</span>
                  <span className="font-semibold text-kp-text tabular-nums">
                    {activeLeague?._count?.members ?? 0}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-kp-text-secondary">Last updated</span>
                  <span className="text-xs text-kp-text-muted tabular-nums">
                    {formatTime(activeLeague?.updatedAt)}
                  </span>
                </div>
              </div>
            </Card>
          </div>
        </>
      )}

      <CreateLeagueDialog open={createOpen} onClose={() => setCreateOpen(false)} />
    </AppShell>
  );
}
