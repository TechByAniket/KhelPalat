import { useMemo, useState } from "react";
import { ArrowRight, Check, Plus, Search, Trophy } from "lucide-react";
import { Link } from "react-router-dom";
import { AppShell } from "@/components/layout/AppShell";
import { CreateLeagueDialog } from "@/components/leagues/CreateLeagueDialog";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input } from "@/components/ui/Input";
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
import { getInitials } from "@/lib/utils";
import type { LeagueStatus } from "@/types";

export function LeaguesPage() {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | LeagueStatus>("ALL");
  const [createOpen, setCreateOpen] = useState(false);

  const { user } = useAuth();
  const { leagues, activeLeagueId, setActiveLeagueId, isLoading } = useLeague();

  const filteredLeagues = useMemo(() => {
    const q = search.trim().toLowerCase();
    return leagues.filter((league) => {
      if (statusFilter !== "ALL" && league.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        league.name.toLowerCase().includes(q) ||
        (league.season ?? "").toLowerCase().includes(q)
      );
    });
  }, [leagues, search, statusFilter]);

  return (
    <AppShell
      title="Leagues"
      subtitle="Manage cricket tournaments, memberships, and auction workspaces."
      actions={
        user?.role === "ADMIN" ? (
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" />
            Create League
          </Button>
        ) : undefined
      }
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="w-full sm:max-w-xs">
          <Input
            placeholder="Search leagues or season..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            leftIcon={<Search className="h-4 w-4" />}
          />
        </div>
        <div className="flex items-center gap-2 overflow-x-auto">
          {(["ALL", "DRAFT", "ACTIVE", "COMPLETED", "ARCHIVED"] as const).map(
            (status) => (
              <Button
                key={status}
                size="sm"
                variant={statusFilter === status ? "primary" : "outline"}
                onClick={() => setStatusFilter(status)}
              >
                {status === "ALL" ? "All" : status}
              </Button>
            )
          )}
        </div>
      </div>

      {isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
        </div>
      ) : filteredLeagues.length === 0 ? (
        <EmptyState
          icon={<Trophy className="h-5 w-5" />}
          title={leagues.length === 0 ? "No leagues found" : "No matching leagues"}
          description={
            leagues.length === 0
              ? "Create your first league or ask a league administrator to add you as a member."
              : "Adjust your search or status filter to view other leagues."
          }
          action={
            leagues.length === 0 && user?.role === "ADMIN" ? (
              <Button onClick={() => setCreateOpen(true)}>
                <Plus className="h-4 w-4" />
                Create League
              </Button>
            ) : undefined
          }
        />
      ) : (
        <TableContainer>
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>League</TableHead>
                <TableHead>Season</TableHead>
                <TableHead>Status</TableHead>
                <TableHead align="right">Teams</TableHead>
                <TableHead align="right">Players</TableHead>
                <TableHead align="right">Auctions</TableHead>
                <TableHead align="right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredLeagues.map((league) => {
                const isActive = league.id === activeLeagueId;
                return (
                  <TableRow key={league.id}>
                    <TableCell>
                      <div className="flex min-w-[200px] items-center gap-3">
                        {league.logoUrl ? (
                          <img
                            src={league.logoUrl}
                            alt={league.name}
                            className="h-9 w-9 shrink-0 rounded-lg border border-kp-border-strong bg-kp-surface object-cover"
                          />
                        ) : (
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-kp-border bg-kp-surface-elevated text-[11px] font-bold text-kp-text-secondary">
                            {getInitials(league.name)}
                          </div>
                        )}
                        <div className="min-w-0">
                          <Link
                            to={`/leagues/${league.id}`}
                            className="font-semibold text-kp-text hover:underline underline-offset-4"
                          >
                            {league.name}
                          </Link>
                          {league.description && (
                            <p className="mt-0.5 line-clamp-1 text-xs text-kp-text-muted">
                              {league.description}
                            </p>
                          )}
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="text-kp-text-secondary">
                      {league.season || "—"}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          league.status === "ACTIVE"
                            ? "live"
                            : league.status === "COMPLETED"
                            ? "completed"
                            : "neutral"
                        }
                        dot={league.status === "ACTIVE"}
                      >
                        {league.status}
                      </Badge>
                    </TableCell>
                    <TableCell numeric>{league._count?.teams ?? 0}</TableCell>
                    <TableCell numeric>{league._count?.players ?? 0}</TableCell>
                    <TableCell numeric>{league._count?.auctions ?? 0}</TableCell>
                    <TableCell numeric>
                      <div className="inline-flex items-center justify-end gap-2">
                        <Button
                          size="sm"
                          variant={isActive ? "secondary" : "ghost"}
                          onClick={() => setActiveLeagueId(league.id)}
                        >
                          {isActive && <Check className="h-3.5 w-3.5 text-kp-emerald" />}
                          {isActive ? "Selected" : "Select"}
                        </Button>
                        <Link to={`/leagues/${league.id}`}>
                          <Button size="sm" variant="outline">
                            Manage
                            <ArrowRight className="h-3.5 w-3.5" />
                          </Button>
                        </Link>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>
      )}

      <CreateLeagueDialog open={createOpen} onClose={() => setCreateOpen(false)} />
    </AppShell>
  );
}
