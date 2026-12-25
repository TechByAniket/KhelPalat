import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Crown, Receipt, Shield, Users } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { AppShell } from "@/components/layout/AppShell";
import { AssignCaptainDialog } from "@/components/teams/AssignCaptainDialog";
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
import { useAuth } from "@/context/AuthContext";
import { useLeague } from "@/context/LeagueContext";
import {
  formatTime,
  getInitials,
} from "@/lib/utils";
import { api } from "@/services/api";
import type { Team } from "@/types";

export function TeamDetailPage() {
  const { teamId = "" } = useParams<{ teamId: string }>();
  const { user } = useAuth();
  const { activeLeague, activeLeagueId, leagues } = useLeague();
  const [captainDialogOpen, setCaptainDialogOpen] = useState(false);

  const isAdmin =
    user?.role === "ADMIN" ||
    activeLeague?.createdBy === user?.id ||
    leagues.some((l) => l.createdBy === user?.id);

  const teamQuery = useQuery({
    queryKey: ["team-detail", activeLeagueId, teamId],
    queryFn: () =>
      api.get<{ team: Team }>(`/leagues/${activeLeagueId}/teams/${teamId}`),
    enabled: Boolean(activeLeagueId && teamId),
  });

  const team = teamQuery.data?.team;

  const roleBreakdown = useMemo(() => {
    const counts = new Map<string, number>();
    if (team?.captain) {
      counts.set(team.captain.role, (counts.get(team.captain.role) ?? 0) + 1);
    }
    for (const player of team?.acquiredPlayers ?? []) {
      counts.set(player.role, (counts.get(player.role) ?? 0) + 1);
    }
    return Array.from(counts.entries());
  }, [team]);

  const spentPurse = team
    ? team.spentPurse ?? team.initialPurse - team.remainingPurse
    : 0;
  const pctRemaining =
    team && team.initialPurse > 0
      ? Math.round((team.remainingPurse / team.initialPurse) * 100)
      : 0;

  return (
    <AppShell
      title={team?.name ?? "Team Details"}
      subtitle={team?.owner ? `Owner: ${team.owner.name}` : "Team squad & purse overview"}
      actions={
        <Link to="/teams">
          <Button variant="outline" size="sm">
            <ArrowLeft className="h-3.5 w-3.5" />
            All Teams
          </Button>
        </Link>
      }
    >
      {teamQuery.isLoading ? (
        <div className="space-y-4">
          <Skeleton className="h-36 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      ) : !team ? (
        <EmptyState
          icon={<Shield className="h-5 w-5" />}
          title="Team not found"
          description="Select the matching league or return to the teams listing."
          action={
            <Link to="/teams">
              <Button variant="secondary">Back to Teams</Button>
            </Link>
          }
        />
      ) : (
        <div className="space-y-6">
          {/* Identity + Purse Overview */}
          <div className="grid gap-6 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader className="flex-col items-start gap-3 sm:flex-row sm:items-center">
                <div className="flex min-w-0 items-center gap-3">
                  {team.logoUrl ? (
                    <img
                      src={team.logoUrl}
                      alt={team.name}
                      className="h-12 w-12 shrink-0 rounded-xl border border-kp-border-strong bg-kp-surface object-cover"
                    />
                  ) : (
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-kp-border-strong bg-kp-surface-elevated text-sm font-bold">
                      {team.shortName || getInitials(team.name)}
                    </div>
                  )}
                  <div className="min-w-0">
                    <CardTitle className="truncate text-lg">{team.name}</CardTitle>
                    <CardDescription className="break-all sm:break-normal">
                      {team.owner
                        ? `${team.owner.name} (${team.owner.email})`
                        : "Owner not assigned"}
                    </CardDescription>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="sold">{team.squadSize ?? 0} Players in Squad</Badge>
                  {isAdmin && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setCaptainDialogOpen(true)}
                    >
                      <Crown className="h-3.5 w-3.5 text-kp-amber" />
                      {team.captain ? "Change Captain" : "Assign Captain"}
                    </Button>
                  )}
                </div>
              </CardHeader>

              {team.captain && (
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-kp-amber/30 bg-kp-amber-bg p-3.5">
                  <div className="flex items-center gap-3">
                    {team.captain.imageUrl ? (
                      <img
                        src={team.captain.imageUrl}
                        alt={team.captain.name}
                        className="h-11 w-11 shrink-0 rounded-full border border-kp-amber/40 object-cover"
                      />
                    ) : (
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-kp-amber/40 bg-kp-surface-elevated text-xs font-bold text-kp-amber">
                        {getInitials(team.captain.name)}
                      </div>
                    )}
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-kp-text">
                          {team.captain.name}
                        </span>
                        <Badge variant="paused">
                          <Crown className="h-3 w-3" />
                          CAPTAIN
                        </Badge>
                      </div>
                      <p className="text-xs text-kp-text-secondary">
                        {team.captain.role}
                        {team.captain.category ? ` · ${team.captain.category}` : ""} ·
                        Direct Pre-Auction Assignment (No purse deducted)
                      </p>
                    </div>
                  </div>
                </div>
              )}

              <div className="space-y-3 rounded-xl border border-kp-border bg-kp-surface-muted p-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="text-xs font-medium uppercase tracking-[0.06em] text-kp-text-muted">
                    Purse Utilization
                  </span>
                  <span className="text-xs text-kp-text-secondary tabular-nums">
                    {pctRemaining}% remaining
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-kp-surface-elevated">
                  <div
                    className="h-full rounded-full bg-kp-emerald transition-all duration-200"
                    style={{
                      width: `${Math.max(0, Math.min(100, pctRemaining))}%`,
                    }}
                  />
                </div>
                <div className="grid grid-cols-1 gap-2.5 pt-2 sm:grid-cols-3 sm:gap-3">
                  <div className="flex items-center justify-between gap-2 sm:block">
                    <div className="text-[11px] text-kp-text-muted">Initial Purse</div>
                    <div className="text-sm font-bold tabular-nums sm:text-base">
                      <CurrencyAmount amount={team.initialPurse} />
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2 sm:block">
                    <div className="text-[11px] text-kp-text-muted">Spent</div>
                    <div className="text-sm font-bold text-kp-amber tabular-nums sm:text-base">
                      <CurrencyAmount amount={spentPurse} />
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2 sm:block">
                    <div className="text-[11px] text-kp-text-muted">Remaining</div>
                    <div className="text-sm font-bold text-kp-emerald tabular-nums sm:text-base">
                      <CurrencyAmount amount={team.remainingPurse} />
                    </div>
                  </div>
                </div>
              </div>
            </Card>

            {/* Role Breakdown */}
            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Squad Role Breakdown</CardTitle>
                  <CardDescription className="mt-0.5">
                    Distribution of acquired players.
                  </CardDescription>
                </div>
                <Users className="h-4 w-4 text-kp-text-muted" />
              </CardHeader>
              {roleBreakdown.length === 0 ? (
                <p className="text-[13px] text-kp-text-muted">
                  No players acquired yet.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {roleBreakdown.map(([role, count]) => (
                    <div
                      key={role}
                      className="flex items-center justify-between rounded-lg border border-kp-border bg-kp-surface-muted px-3 py-2 text-[13px]"
                    >
                      <span className="font-medium text-kp-text">{role}</span>
                      <Badge variant="neutral" className="tabular-nums">
                        {count}
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>

          {/* Squad Roster Table */}
          <div className="space-y-3">
            <h2 className="text-[16px] font-semibold tracking-tight text-kp-text">
              Team Squad Roster
            </h2>
            {!team.captain && (team.acquiredPlayers?.length ?? 0) === 0 ? (
              <EmptyState
                icon={<Users className="h-5 w-5" />}
                title="No players in squad yet"
                description="Assign a team captain or win players during live auctions to build this squad roster."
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
                      <TableHead align="right">Acquisition</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {team.captain && (
                      <TableRow key={`captain-${team.captain.id}`}>
                        <TableCell>
                          <div className="flex items-center gap-2.5">
                            {team.captain.imageUrl ? (
                              <img
                                src={team.captain.imageUrl}
                                alt={team.captain.name}
                                className="h-8 w-8 shrink-0 rounded-full border border-kp-amber/40 object-cover"
                              />
                            ) : (
                              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-kp-amber/40 bg-kp-amber-bg text-[11px] font-bold text-kp-amber">
                                {getInitials(team.captain.name)}
                              </div>
                            )}
                            <span className="font-semibold text-kp-text">
                              {team.captain.name}
                            </span>
                            <Badge variant="paused">
                              <Crown className="h-3 w-3" />
                              CAPTAIN
                            </Badge>
                          </div>
                        </TableCell>
                        <TableCell className="text-kp-text-secondary">
                          {team.captain.role}
                        </TableCell>
                        <TableCell className="text-kp-text-muted">
                          {team.captain.category || "—"}
                        </TableCell>
                        <TableCell numeric>
                          <CurrencyAmount amount={team.captain.basePrice} compact />
                        </TableCell>
                        <TableCell numeric className="font-medium text-kp-amber">
                          Direct Captain
                        </TableCell>
                      </TableRow>
                    )}
                    {team.acquiredPlayers?.map((player) => (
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

          {/* Transaction Ledger */}
          <div className="space-y-3">
            <h2 className="text-[16px] font-semibold tracking-tight text-kp-text">
              Purse Transactions
            </h2>
            {(team.transactions?.length ?? 0) === 0 ? (
              <EmptyState
                icon={<Receipt className="h-5 w-5" />}
                title="No transactions recorded"
                description="Initial purse allocations and player purchases are logged here."
              />
            ) : (
              <TableContainer>
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead>Type</TableHead>
                      <TableHead>Description</TableHead>
                      <TableHead>Time</TableHead>
                      <TableHead align="right">Amount</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {team.transactions?.map((tx) => (
                      <TableRow key={tx.id}>
                        <TableCell>
                          <Badge
                            variant={
                              tx.transactionType === "PLAYER_PURCHASE"
                                ? "active"
                                : tx.transactionType === "INITIAL_PURSE"
                                ? "sold"
                                : "neutral"
                            }
                          >
                            {tx.transactionType}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-kp-text-secondary">
                          {tx.description || "—"}
                        </TableCell>
                        <TableCell className="text-kp-text-muted tabular-nums">
                          {formatTime(tx.createdAt)}
                        </TableCell>
                        <TableCell numeric className="font-semibold">
                          <CurrencyAmount amount={tx.amount} />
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
      {activeLeagueId && team && (
        <AssignCaptainDialog
          leagueId={activeLeagueId}
          team={team}
          open={captainDialogOpen}
          onClose={() => setCaptainDialogOpen(false)}
        />
      )}
    </AppShell>
  );
}
