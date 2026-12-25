import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Crown, Gavel, Play, Shield, Users } from "lucide-react";
import { Link } from "react-router-dom";
import { AppShell } from "@/components/layout/AppShell";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { CurrencyAmount } from "@/components/ui/CurrencyAmount";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/Table";
import { useLeague } from "@/context/LeagueContext";
import { getInitials } from "@/lib/utils";
import { api } from "@/services/api";
import type { Auction, Team } from "@/types";

interface MyTeamItem extends Team {
  league?: {
    id: string;
    name: string;
    season?: string | null;
    status: string;
  };
}

export function TeamOwnerDashboardPage() {
  const [selectedTeamId, setSelectedTeamId] = useState<string>("");
  const { setActiveLeagueId } = useLeague();

  const myTeamsQuery = useQuery({
    queryKey: ["my-teams"],
    queryFn: () => api.get<{ teams: MyTeamItem[] }>("/teams/my-teams"),
  });

  const teams = useMemo(() => myTeamsQuery.data?.teams ?? [], [myTeamsQuery.data]);

  const activeTeam = useMemo(() => {
    if (teams.length === 0) return null;
    if (selectedTeamId) {
      const found = teams.find((t) => t.id === selectedTeamId);
      if (found) return found;
    }
    return teams[0];
  }, [teams, selectedTeamId]);

  const activeTeamLeagueId = activeTeam?.leagueId ?? null;

  const auctionsQuery = useQuery({
    queryKey: ["auctions", activeTeamLeagueId],
    queryFn: () =>
      api.get<{ auctions: Auction[] }>(
        `/leagues/${activeTeamLeagueId}/auctions`
      ),
    enabled: Boolean(activeTeamLeagueId),
  });

  const auctions = auctionsQuery.data?.auctions ?? [];
  const liveOrUpcomingAuction =
    auctions.find((a) => a.status === "LIVE") ??
    auctions.find((a) => a.status === "PAUSED") ??
    auctions.find((a) => a.status === "DRAFT") ??
    auctions[0] ??
    null;

  const roleCounts = useMemo(() => {
    const map = new Map<string, number>();
    if (activeTeam?.captain) {
      map.set(activeTeam.captain.role, (map.get(activeTeam.captain.role) ?? 0) + 1);
    }
    for (const p of activeTeam?.acquiredPlayers ?? []) {
      map.set(p.role, (map.get(p.role) ?? 0) + 1);
    }
    return Array.from(map.entries());
  }, [activeTeam]);

  const spentPurse = activeTeam
    ? activeTeam.spentPurse ?? activeTeam.initialPurse - activeTeam.remainingPurse
    : 0;
  const pctRemaining =
    activeTeam && activeTeam.initialPurse > 0
      ? Math.round((activeTeam.remainingPurse / activeTeam.initialPurse) * 100)
      : 0;

  return (
    <AppShell
      title="My Team"
      subtitle={
        activeTeam
          ? `${activeTeam.name} · ${activeTeam.league?.name ?? "League"}`
          : "Team owner purse, acquired squad, and live auction access"
      }
      actions={
        <div className="flex items-center gap-2">
          {teams.length > 1 && (
            <select
              aria-label="Select team"
              value={activeTeam?.id ?? ""}
              onChange={(e) => {
                const nextId = e.target.value;
                setSelectedTeamId(nextId);
                const nextTeam = teams.find((t) => t.id === nextId);
                if (nextTeam) setActiveLeagueId(nextTeam.leagueId);
              }}
              className="h-9 rounded-lg border border-kp-border-strong bg-kp-surface px-3 text-xs font-medium text-kp-text"
            >
              {teams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.league?.name ?? "League"})
                </option>
              ))}
            </select>
          )}
          {liveOrUpcomingAuction && (
            <Link
              to={`/auctions/${liveOrUpcomingAuction.id}/live`}
              onClick={() => {
                if (activeTeam) setActiveLeagueId(activeTeam.leagueId);
              }}
            >
              <Button
                variant={
                  liveOrUpcomingAuction.status === "LIVE" ? "success" : "primary"
                }
              >
                <Play className="h-4 w-4" />
                {liveOrUpcomingAuction.status === "LIVE"
                  ? "Join Live Auction"
                  : "Open Auction Room"}
              </Button>
            </Link>
          )}
        </div>
      }
    >
      {myTeamsQuery.isLoading ? (
        <div className="grid gap-4 md:grid-cols-3">
          <Skeleton className="h-36 w-full" />
          <Skeleton className="h-36 w-full" />
          <Skeleton className="h-36 w-full" />
        </div>
      ) : !activeTeam ? (
        <EmptyState
          icon={<Shield className="h-5 w-5" />}
          title="No team assigned yet"
          description="Ask your league organizer to assign you as a team owner in a league."
        />
      ) : (
        <div className="space-y-6">
          {/* Top KPI + Purse Bar */}
          <div className="grid gap-4 sm:grid-cols-3">
            <Card>
              <div className="text-xs font-medium text-kp-text-secondary">
                Remaining Purse
              </div>
              <div className="mt-1.5 text-2xl font-bold text-kp-emerald tabular-nums">
                <CurrencyAmount amount={activeTeam.remainingPurse} />
              </div>
              <p className="mt-1 flex items-center gap-1 text-[11px] text-kp-text-muted tabular-nums">
                <span>{pctRemaining}% of</span>
                <CurrencyAmount amount={activeTeam.initialPurse} compact />
                <span>left</span>
              </p>
            </Card>

            <Card>
              <div className="text-xs font-medium text-kp-text-secondary">
                Total Spent
              </div>
              <div className="mt-1.5 text-2xl font-bold text-kp-amber tabular-nums">
                <CurrencyAmount amount={spentPurse} />
              </div>
              <p className="mt-1 text-[11px] text-kp-text-muted">
                Across {activeTeam.squadSize ?? 0} player acquisitions
              </p>
            </Card>

            <Card>
              <div className="text-xs font-medium text-kp-text-secondary">
                Squad Size
              </div>
              <div className="mt-1.5 text-2xl font-bold text-kp-text tabular-nums">
                {activeTeam.squadSize ?? 0}
              </div>
              <p className="mt-1 text-[11px] text-kp-text-muted">
                {activeTeam.league?.name}
              </p>
            </Card>
          </div>

          {/* Team Identity + Role Breakdown */}
          <div className="grid gap-6 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader>
                <div className="flex items-center gap-3">
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-kp-border-strong bg-kp-surface-elevated text-sm font-bold">
                    {activeTeam.shortName || getInitials(activeTeam.name)}
                  </div>
                  <div>
                    <CardTitle>{activeTeam.name}</CardTitle>
                    <CardDescription>
                      {activeTeam.league?.name}
                      {activeTeam.league?.season
                        ? ` · Season ${activeTeam.league.season}`
                        : ""}
                    </CardDescription>
                  </div>
                </div>
                <Link
                  to={`/teams/${activeTeam.id}`}
                  onClick={() => setActiveLeagueId(activeTeam.leagueId)}
                >
                  <Button size="sm" variant="outline">
                    Full Ledger <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                </Link>
              </CardHeader>

              <div className="space-y-2">
                <div className="flex justify-between text-xs text-kp-text-secondary tabular-nums">
                  <span>Budget Progress</span>
                  <span className="inline-flex items-center gap-1">
                    <CurrencyAmount amount={activeTeam.remainingPurse} compact />
                    <span>/</span>
                    <CurrencyAmount amount={activeTeam.initialPurse} compact />
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-kp-surface-muted">
                  <div
                    className="h-full rounded-full bg-kp-emerald transition-all duration-200"
                    style={{
                      width: `${Math.max(0, Math.min(100, pctRemaining))}%`,
                    }}
                  />
                </div>
              </div>

              {liveOrUpcomingAuction && (
                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-kp-border bg-kp-surface-muted p-4">
                  <div className="flex items-center gap-3">
                    <Gavel className="h-5 w-5 text-kp-emerald" />
                    <div>
                      <div className="text-[13px] font-semibold text-kp-text">
                        {liveOrUpcomingAuction.name}
                      </div>
                      <div className="text-xs text-kp-text-secondary">
                        {liveOrUpcomingAuction.biddingMode === "TEAM_OWNER"
                          ? "Direct Team Owner Bidding"
                          : "Auctioneer-Controlled Bidding"}
                      </div>
                    </div>
                  </div>
                  <Badge
                    variant={
                      liveOrUpcomingAuction.status === "LIVE"
                        ? "live"
                        : liveOrUpcomingAuction.status === "PAUSED"
                        ? "paused"
                        : "upcoming"
                    }
                    dot={liveOrUpcomingAuction.status === "LIVE"}
                  >
                    {liveOrUpcomingAuction.status}
                  </Badge>
                </div>
              )}
            </Card>

            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Squad Balance</CardTitle>
                  <CardDescription>Acquired players by role</CardDescription>
                </div>
                <Users className="h-4 w-4 text-kp-text-muted" />
              </CardHeader>
              {roleCounts.length === 0 ? (
                <p className="text-[13px] text-kp-text-muted">
                  No players acquired yet.
                </p>
              ) : (
                <div className="space-y-2">
                  {roleCounts.map(([role, count]) => (
                    <div
                      key={role}
                      className="flex items-center justify-between rounded-lg border border-kp-border bg-kp-surface-muted px-3 py-2 text-[13px]"
                    >
                      <span className="font-medium">{role}</span>
                      <Badge variant="neutral" className="tabular-nums">
                        {count}
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>

          {/* Squad Roster */}
          <div className="space-y-3">
            <h2 className="text-[16px] font-semibold tracking-tight text-kp-text">
              Squad Roster (
              {(activeTeam.acquiredPlayers?.length ?? 0) +
                (activeTeam.captain ? 1 : 0)}
              )
            </h2>
            {!activeTeam.captain && (activeTeam.acquiredPlayers?.length ?? 0) === 0 ? (
              <EmptyState
                icon={<Users className="h-5 w-5" />}
                title="Squad is empty"
                description="Players won during live auctions or assigned as captain will appear here immediately."
              />
            ) : (
              <TableContainer>
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead>Player</TableHead>
                      <TableHead>Role</TableHead>
                      <TableHead>Category</TableHead>
                      <TableHead align="right">Base Price</TableHead>
                      <TableHead align="right">Purchase Price</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {activeTeam.captain && (
                      <TableRow key={`captain-${activeTeam.captain.id}`}>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-kp-text">
                              {activeTeam.captain.name}
                            </span>
                            <Badge variant="paused">
                              <Crown className="h-3 w-3" />
                              CAPTAIN
                            </Badge>
                          </div>
                        </TableCell>
                        <TableCell className="text-kp-text-secondary">
                          {activeTeam.captain.role}
                        </TableCell>
                        <TableCell className="text-kp-text-muted">
                          {activeTeam.captain.category || "—"}
                        </TableCell>
                        <TableCell numeric>
                          <CurrencyAmount amount={activeTeam.captain.basePrice} compact />
                        </TableCell>
                        <TableCell numeric className="font-medium text-kp-amber">
                          Direct Captain
                        </TableCell>
                      </TableRow>
                    )}
                    {activeTeam.acquiredPlayers?.map((player) => (
                      <TableRow key={player.id}>
                        <TableCell className="font-semibold">{player.name}</TableCell>
                        <TableCell className="text-kp-text-secondary">
                          {player.role}
                        </TableCell>
                        <TableCell className="text-kp-text-muted">
                          {player.category || "—"}
                        </TableCell>
                        <TableCell numeric>
                          <CurrencyAmount amount={player.basePrice} compact />
                        </TableCell>
                        <TableCell numeric className="font-semibold text-kp-emerald">
                          <CurrencyAmount amount={player.soldPrice} compact />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </div>
        </div>
      )}
    </AppShell>
  );
}
