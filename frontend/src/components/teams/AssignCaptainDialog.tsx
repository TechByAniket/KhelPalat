import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Crown, Search, X } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Input } from "@/components/ui/Input";
import { CurrencyAmount } from "@/components/ui/CurrencyAmount";
import { getInitials } from "@/lib/utils";
import { api, ApiError } from "@/services/api";
import type { Player, Team } from "@/types";

interface AssignCaptainDialogProps {
  leagueId: string;
  team: Team | null;
  open: boolean;
  onClose: () => void;
}

export function AssignCaptainDialog({
  leagueId,
  team,
  open,
  onClose,
}: AssignCaptainDialogProps) {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [selectedPlayerId, setSelectedPlayerId] = useState<string | null>(null);

  useEffect(() => {
    if (open && team) {
      setSelectedPlayerId(team.captainId ?? team.captain?.id ?? null);
      setSearch("");
    }
  }, [open, team]);

  const playersQuery = useQuery({
    queryKey: ["players", leagueId],
    queryFn: () => api.get<{ players: Player[] }>(`/leagues/${leagueId}/players`),
    enabled: Boolean(open && leagueId),
  });

  const eligiblePlayers = useMemo(() => {
    const allPlayers = playersQuery.data?.players ?? [];
    const term = search.trim().toLowerCase();
    return allPlayers.filter((player) => {
      const isCurrentTeamCaptain =
        Boolean(team) &&
        (player.id === team?.captainId ||
          player.id === team?.captain?.id ||
          player.captainOfTeam?.id === team?.id);

      const isEligible =
        isCurrentTeamCaptain ||
        (!player.captainOfTeam &&
          player.status !== "SOLD" &&
          player.status !== "IN_AUCTION");

      if (!isEligible) return false;
      if (!term) return true;
      return (
        player.name.toLowerCase().includes(term) ||
        player.role.toLowerCase().includes(term) ||
        (player.category ?? "").toLowerCase().includes(term)
      );
    });
  }, [playersQuery.data, search, team]);

  const assignMutation = useMutation({
    mutationFn: (playerId: string | null) =>
      api.put<{ team: Team }>(`/leagues/${leagueId}/teams/${team?.id}/captain`, {
        playerId,
      }),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["teams", leagueId] });
      if (team?.id) {
        queryClient.invalidateQueries({
          queryKey: ["team-detail", leagueId, team.id],
        });
      }
      queryClient.invalidateQueries({ queryKey: ["players", leagueId] });
      queryClient.invalidateQueries({ queryKey: ["my-teams"] });
      queryClient.invalidateQueries({ queryKey: ["auction-detail"] });

      toast.success(
        data.team.captain
          ? `${data.team.captain.name} assigned as ${data.team.name} captain`
          : `Captain removed from ${data.team.name}`
      );
      onClose();
    },
    onError: (err) => {
      toast.error(err instanceof ApiError ? err.message : "Failed to update captain");
    },
  });

  const currentCaptainId = team?.captainId ?? team?.captain?.id ?? null;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={team ? `Assign Captain — ${team.name}` : "Assign Captain"}
      description="Select one unassigned player from the league pool to lead this team. Captains bypass the auction without affecting the team purse."
      maxWidthClass="max-w-lg"
    >
      <div className="space-y-4">
        <Input
          placeholder="Search available players by name, role, or category..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          leftIcon={<Search className="h-4 w-4" />}
        />

        {playersQuery.isLoading ? (
          <div className="py-8 text-center text-xs text-kp-text-muted">
            Loading league players...
          </div>
        ) : eligiblePlayers.length === 0 ? (
          <div className="rounded-xl border border-kp-border bg-kp-surface-muted p-6 text-center text-xs text-kp-text-muted">
            No eligible unassigned players found in this league pool.
          </div>
        ) : (
          <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
            {eligiblePlayers.map((player) => {
              const isSelected = selectedPlayerId === player.id;
              const isCurrent = currentCaptainId === player.id;
              return (
                <button
                  key={player.id}
                  type="button"
                  onClick={() => setSelectedPlayerId(player.id)}
                  className={`flex w-full items-center justify-between gap-3 rounded-xl border p-3 text-left transition ${
                    isSelected
                      ? "border-kp-amber bg-kp-amber-bg"
                      : "border-kp-border bg-kp-surface-muted hover:border-kp-border-hover"
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    {player.imageUrl ? (
                      <img
                        src={player.imageUrl}
                        alt={player.name}
                        className="h-10 w-10 shrink-0 rounded-full border border-kp-border object-cover"
                      />
                    ) : (
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-kp-border-strong bg-kp-surface-elevated text-xs font-bold text-kp-text">
                        {getInitials(player.name)}
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-[13px] font-semibold text-kp-text">
                          {player.name}
                        </span>
                        {isCurrent && (
                          <Badge variant="paused">CURRENT CAPTAIN</Badge>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-1 text-[11px] text-kp-text-secondary">
                        <span>
                          {player.role}
                          {player.category ? ` · ${player.category}` : ""} · Base
                        </span>
                        <CurrencyAmount amount={player.basePrice} compact />
                      </div>
                    </div>
                  </div>
                  <div
                    className={`h-4 w-4 shrink-0 rounded-full border ${
                      isSelected
                        ? "border-kp-amber bg-kp-amber"
                        : "border-kp-border-strong bg-transparent"
                    }`}
                  />
                </button>
              );
            })}
          </div>
        )}

        <div className="flex w-full flex-wrap items-center justify-between gap-2 border-t border-kp-border pt-4">
          <div>
            {currentCaptainId && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                loading={assignMutation.isPending}
                onClick={() => assignMutation.mutate(null)}
              >
                <X className="h-3.5 w-3.5" />
                Clear Captain
              </Button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="button"
              loading={assignMutation.isPending}
              disabled={!selectedPlayerId || selectedPlayerId === currentCaptainId}
              onClick={() => assignMutation.mutate(selectedPlayerId)}
            >
              <Crown className="h-4 w-4" />
              {currentCaptainId ? "Replace Captain" : "Assign Captain"}
            </Button>
          </div>
        </div>
      </div>
    </Dialog>
  );
}
