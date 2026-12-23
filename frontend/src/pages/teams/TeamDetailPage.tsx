import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Receipt, Shield, Users } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { AppShell } from "@/components/layout/AppShell";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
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
import {
  formatCompactCurrency,
  formatCurrency,
  formatTime,
  getInitials,
} from "@/lib/utils";
import { api } from "@/services/api";
import type { Team } from "@/types";

export function TeamDetailPage() {
  const { teamId = "" } = useParams<{ teamId: string }>();
  const { activeLeagueId } = useLeague();

  const teamQuery = useQuery({
    queryKey: ["team-detail", activeLeagueId, teamId],
    queryFn: () =>
      api.get<{ team: Team }>(`/leagues/${activeLeagueId}/teams/${teamId}`),
    enabled: Boolean(activeLeagueId && teamId),
  });

  const team = teamQuery.data?.team;

  const roleBreakdown = useMemo(() => {
    const counts = new Map<string, number>();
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
              <CardHeader>
                <div className="flex items-center gap-3">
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
                  <div>
                    <CardTitle className="text-lg">{team.name}</CardTitle>
                    <CardDescription>
                      {team.owner
                        ? `${team.owner.name} (${team.owner.email})`
                        : "Owner not assigned"}
                    </CardDescription>
                  </div>
                </div>
                <Badge variant="sold">{team.squadSize ?? 0} Players Acquired</Badge>
              </CardHeader>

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
                <div className="grid grid-cols-3 gap-3 pt-2">
                  <div>
                    <div className="text-[11px] text-kp-text-muted">Initial Purse</div>
                    <div className="text-base font-bold tabular-nums">
                      {formatCurrency(team.initialPurse)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-kp-text-muted">Spent</div>
                    <div className="text-base font-bold text-kp-amber tabular-nums">
                      {formatCurrency(spentPurse)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-kp-text-muted">Remaining</div>
                    <div className="text-base font-bold text-kp-emerald tabular-nums">
                      {formatCurrency(team.remainingPurse)}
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

          {/* Acquired Players Table */}
          <div className="space-y-3">
            <h2 className="text-[16px] font-semibold tracking-tight text-kp-text">
              Acquired Players
            </h2>
            {(team.acquiredPlayers?.length ?? 0) === 0 ? (
              <EmptyState
                icon={<Users className="h-5 w-5" />}
                title="No players acquired yet"
                description="Players won during live auctions will appear in this squad roster."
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
                      <TableHead align="right">Sold Price</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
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
                          {formatCompactCurrency(player.basePrice)}
                        </TableCell>
                        <TableCell numeric className="font-semibold text-kp-emerald">
                          {formatCompactCurrency(player.soldPrice)}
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
                          {formatCurrency(tx.amount)}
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
