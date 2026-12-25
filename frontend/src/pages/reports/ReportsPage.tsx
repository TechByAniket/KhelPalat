import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { BarChart3, Download, Gavel, Trophy } from "lucide-react";
import { Link } from "react-router-dom";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import * as XLSX from "xlsx";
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
import { Tabs } from "@/components/ui/Tabs";
import { useLeague } from "@/context/LeagueContext";
import { formatCompactCurrency, formatCurrency } from "@/lib/utils";
import { api } from "@/services/api";
import type { Player, Team } from "@/types";

export function ReportsPage() {
  const [activeTab, setActiveTab] = useState("teams");
  const { activeLeague, activeLeagueId } = useLeague();

  const teamsQuery = useQuery({
    queryKey: ["teams", activeLeagueId],
    queryFn: () => api.get<{ teams: Team[] }>(`/leagues/${activeLeagueId}/teams`),
    enabled: Boolean(activeLeagueId),
  });

  const playersQuery = useQuery({
    queryKey: ["players", activeLeagueId],
    queryFn: () => api.get<{ players: Player[] }>(`/leagues/${activeLeagueId}/players`),
    enabled: Boolean(activeLeagueId),
  });

  const teams = useMemo(() => teamsQuery.data?.teams ?? [], [teamsQuery.data]);
  const players = useMemo(() => playersQuery.data?.players ?? [], [playersQuery.data]);

  const soldPlayers = useMemo(
    () =>
      players
        .filter((p) => p.status === "SOLD")
        .sort((a, b) => (b.soldPrice ?? 0) - (a.soldPrice ?? 0)),
    [players]
  );

  const unsoldPlayers = useMemo(
    () => players.filter((p) => p.status === "UNSOLD"),
    [players]
  );

  const totalSpend = useMemo(
    () =>
      soldPlayers.reduce((sum, p) => sum + (p.soldPrice ?? p.basePrice ?? 0), 0),
    [soldPlayers]
  );

  const highestPurchase = soldPlayers[0] ?? null;
  const averagePurchase =
    soldPlayers.length > 0 ? Math.round(totalSpend / soldPlayers.length) : 0;

  const teamChartData = useMemo(
    () =>
      teams.map((t) => ({
        name: t.shortName || t.name,
        fullName: t.name,
        spent: t.spentPurse ?? t.initialPurse - t.remainingPurse,
        remaining: t.remainingPurse,
      })),
    [teams]
  );

  const roleStats = useMemo(() => {
    const map = new Map<string, { sold: number; unsold: number; totalSpend: number }>();
    for (const p of players) {
      const entry = map.get(p.role) ?? { sold: 0, unsold: 0, totalSpend: 0 };
      if (p.status === "SOLD") {
        entry.sold += 1;
        entry.totalSpend += p.soldPrice ?? 0;
      } else if (p.status === "UNSOLD") {
        entry.unsold += 1;
      }
      map.set(p.role, entry);
    }
    return Array.from(map.entries());
  }, [players]);

  const handleExportWorkbook = () => {
    const wb = XLSX.utils.book_new();

    const teamSheetRows = teams.map((t) => ({
      Team: t.name,
      ShortCode: t.shortName || "",
      Owner: t.owner?.name || "",
      SquadSize: t.squadSize ?? 0,
      InitialPurse: t.initialPurse,
      SpentPurse: t.spentPurse ?? t.initialPurse - t.remainingPurse,
      RemainingPurse: t.remainingPurse,
    }));
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(teamSheetRows),
      "Team Standings"
    );

    const soldSheetRows = soldPlayers.map((p) => ({
      Player: p.name,
      Role: p.role,
      Category: p.category || "",
      BasePrice: p.basePrice,
      SoldPrice: p.soldPrice ?? 0,
      WinningTeam: p.soldToTeam?.name || "",
    }));
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(soldSheetRows),
      "Sold Players"
    );

    const unsoldSheetRows = unsoldPlayers.map((p) => ({
      Player: p.name,
      Role: p.role,
      Category: p.category || "",
      BasePrice: p.basePrice,
    }));
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(unsoldSheetRows),
      "Unsold Players"
    );

    const slug = (activeLeague?.name || "khelpalat")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-");
    XLSX.writeFile(wb, `${slug}-auction-report.xlsx`);
  };

  const isLoading = teamsQuery.isLoading || playersQuery.isLoading;

  return (
    <AppShell
      title="Reports & Results"
      subtitle={
        activeLeague
          ? `Auction financial & player acquisition analytics for ${activeLeague.name}`
          : "Select a league to inspect auction results"
      }
      actions={
        activeLeagueId ? (
          <Button
            variant="outline"
            onClick={handleExportWorkbook}
            disabled={teams.length === 0 && players.length === 0}
          >
            <Download className="h-4 w-4" />
            Export XLSX
          </Button>
        ) : undefined
      }
    >
      {!activeLeagueId ? (
        <EmptyState
          icon={<BarChart3 className="h-5 w-5" />}
          title="No active league selected"
          description="Select a league to view auction results, team spending, and exportable reports."
          action={
            <Link to="/leagues">
              <Button variant="secondary">Go to Leagues</Button>
            </Link>
          }
        />
      ) : isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
        </div>
      ) : (
        <div className="space-y-6">
          {/* 4 Summary KPIs */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <div className="text-xs font-medium text-kp-text-secondary">
                Sold vs Unsold
              </div>
              <div className="mt-1.5 text-2xl font-bold tabular-nums">
                <span className="text-kp-emerald">{soldPlayers.length}</span>
                <span className="mx-1.5 text-kp-text-muted">/</span>
                <span className="text-kp-red">{unsoldPlayers.length}</span>
              </div>
              <p className="mt-1 text-[11px] text-kp-text-muted tabular-nums">
                Out of {players.length} registered players
              </p>
            </Card>

            <Card>
              <div className="text-xs font-medium text-kp-text-secondary">
                Total Auction Spend
              </div>
              <div className="mt-1.5 text-2xl font-bold text-kp-text tabular-nums">
                <CurrencyAmount amount={totalSpend} compact />
              </div>
              <p className="mt-1 text-[11px] text-kp-text-muted">
                Across {teams.length} participating teams
              </p>
            </Card>

            <Card>
              <div className="text-xs font-medium text-kp-text-secondary">
                Highest Purchase
              </div>
              <div className="mt-1.5 text-2xl font-bold text-kp-emerald tabular-nums">
                <CurrencyAmount amount={highestPurchase?.soldPrice ?? 0} compact />
              </div>
              <p className="mt-1 truncate text-[11px] text-kp-text-muted">
                {highestPurchase
                  ? `${highestPurchase.name} → ${
                      highestPurchase.soldToTeam?.name ?? "Team"
                    }`
                  : "No completed sales yet"}
              </p>
            </Card>

            <Card>
              <div className="text-xs font-medium text-kp-text-secondary">
                Average Purchase Price
              </div>
              <div className="mt-1.5 text-2xl font-bold text-kp-text tabular-nums">
                <CurrencyAmount amount={averagePurchase} compact />
              </div>
              <p className="mt-1 text-[11px] text-kp-text-muted">
                Mean winning bid across sold lots
              </p>
            </Card>
          </div>

          {/* Team Spending Chart + Role Distribution */}
          <div className="grid gap-6 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader>
                <div>
                  <CardTitle>Team-Wise Spending vs Remaining Purse</CardTitle>
                  <CardDescription>
                    Purse allocation across franchises in {activeLeague?.name}.
                  </CardDescription>
                </div>
                <Trophy className="h-4 w-4 text-kp-text-muted" />
              </CardHeader>

              {teamChartData.length === 0 ? (
                <EmptyState
                  icon={<BarChart3 className="h-5 w-5" />}
                  title="No team data"
                  description="Create teams to visualize spending distributions."
                  className="py-10"
                />
              ) : (
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={teamChartData}
                      margin={{ top: 8, right: 12, left: 0, bottom: 8 }}
                    >
                      <CartesianGrid
                        strokeDasharray="3 3"
                        stroke="var(--kp-border)"
                        vertical={false}
                      />
                      <XAxis
                        dataKey="name"
                        tick={{ fill: "var(--kp-text-secondary)", fontSize: 11 }}
                        axisLine={{ stroke: "var(--kp-border)" }}
                        tickLine={false}
                      />
                      <YAxis
                        tickFormatter={(v) => formatCompactCurrency(Number(v))}
                        tick={{ fill: "var(--kp-text-muted)", fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                        width={68}
                      />
                      <Tooltip
                        formatter={(value, name) => [
                          formatCurrency(Number(value)),
                          name === "spent" ? "Spent" : "Remaining",
                        ]}
                        contentStyle={{
                          backgroundColor: "var(--kp-surface-elevated)",
                          border: "1px solid var(--kp-border-strong)",
                          borderRadius: "10px",
                          fontSize: "12px",
                          color: "var(--kp-text)",
                        }}
                      />
                      <Bar
                        dataKey="spent"
                        name="spent"
                        fill="#10b981"
                        radius={[4, 4, 0, 0]}
                      />
                      <Bar
                        dataKey="remaining"
                        name="remaining"
                        fill="#3f4652"
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Card>

            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Role-Wise Breakdown</CardTitle>
                  <CardDescription>Sold count and spend by role</CardDescription>
                </div>
                <Gavel className="h-4 w-4 text-kp-text-muted" />
              </CardHeader>
              {roleStats.length === 0 ? (
                <p className="text-[13px] text-kp-text-muted">
                  No player records yet.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {roleStats.map(([role, stat]) => (
                    <div
                      key={role}
                      className="rounded-lg border border-kp-border bg-kp-surface-muted p-3"
                    >
                      <div className="flex items-center justify-between text-[13px]">
                        <span className="font-semibold text-kp-text">{role}</span>
                        <CurrencyAmount
                          amount={stat.totalSpend}
                          compact
                          className="font-bold text-kp-emerald"
                        />
                      </div>
                      <div className="mt-1 flex gap-3 text-[11px] text-kp-text-muted tabular-nums">
                        <span>Sold: {stat.sold}</span>
                        <span>Unsold: {stat.unsold}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>

          {/* Detailed Tables */}
          <Tabs
            activeTab={activeTab}
            onChange={setActiveTab}
            tabs={[
              { id: "teams", label: "Team Spending", count: teams.length },
              { id: "sold", label: "Sold Players", count: soldPlayers.length },
              { id: "unsold", label: "Unsold Players", count: unsoldPlayers.length },
            ]}
          />

          {activeTab === "teams" && (
            <TableContainer>
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead>Team</TableHead>
                    <TableHead>Owner</TableHead>
                    <TableHead align="right">Squad</TableHead>
                    <TableHead align="right">Initial Purse</TableHead>
                    <TableHead align="right">Total Spent</TableHead>
                    <TableHead align="right">Remaining Purse</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {teams.map((team) => {
                    const spent =
                      team.spentPurse ?? team.initialPurse - team.remainingPurse;
                    return (
                      <TableRow key={team.id}>
                        <TableCell className="font-semibold">{team.name}</TableCell>
                        <TableCell className="text-kp-text-secondary">
                          {team.owner?.name || "—"}
                        </TableCell>
                        <TableCell numeric>{team.squadSize ?? 0}</TableCell>
                        <TableCell numeric>
                          <CurrencyAmount amount={team.initialPurse} />
                        </TableCell>
                        <TableCell numeric className="text-kp-amber font-medium">
                          <CurrencyAmount amount={spent} />
                        </TableCell>
                        <TableCell numeric className="text-kp-emerald font-semibold">
                          <CurrencyAmount amount={team.remainingPurse} />
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </TableContainer>
          )}

          {activeTab === "sold" &&
            (soldPlayers.length === 0 ? (
              <EmptyState
                icon={<Trophy className="h-5 w-5" />}
                title="No sold players yet"
                description="Completed player acquisitions will appear here."
              />
            ) : (
              <TableContainer>
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead>Player</TableHead>
                      <TableHead>Role</TableHead>
                      <TableHead>Winning Team</TableHead>
                      <TableHead align="right">Base Price</TableHead>
                      <TableHead align="right">Final Price</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {soldPlayers.map((p) => (
                      <TableRow key={p.id}>
                        <TableCell className="font-semibold">{p.name}</TableCell>
                        <TableCell className="text-kp-text-secondary">
                          {p.role}
                        </TableCell>
                        <TableCell>
                          <Badge variant="sold">
                            {p.soldToTeam?.name ?? "Team"}
                          </Badge>
                        </TableCell>
                        <TableCell numeric>
                          <CurrencyAmount amount={p.basePrice} />
                        </TableCell>
                        <TableCell numeric className="font-bold text-kp-emerald">
                          <CurrencyAmount amount={p.soldPrice} />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            ))}

          {activeTab === "unsold" &&
            (unsoldPlayers.length === 0 ? (
              <EmptyState
                icon={<Gavel className="h-5 w-5" />}
                title="No unsold players"
                description="Any players not acquired during auction rounds will be listed here."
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
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {unsoldPlayers.map((p) => (
                      <TableRow key={p.id}>
                        <TableCell className="font-semibold">{p.name}</TableCell>
                        <TableCell className="text-kp-text-secondary">
                          {p.role}
                        </TableCell>
                        <TableCell className="text-kp-text-muted">
                          {p.category || "—"}
                        </TableCell>
                        <TableCell numeric>
                          <CurrencyAmount amount={p.basePrice} />
                        </TableCell>
                        <TableCell>
                          <Badge variant="unsold">UNSOLD</Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            ))}
        </div>
      )}
    </AppShell>
  );
}
