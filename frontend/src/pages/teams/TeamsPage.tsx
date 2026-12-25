import { useMemo, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Crown, Eye, Pencil, Plus, Search, Shield, Trash2 } from "lucide-react";
import { useForm } from "react-hook-form";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { z } from "zod";
import { AppShell } from "@/components/layout/AppShell";
import { AssignCaptainDialog } from "@/components/teams/AssignCaptainDialog";
import { TeamSquadRevealModal } from "@/components/teams/TeamSquadRevealModal";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { CurrencyAmount, GoldenCoinIcon } from "@/components/ui/CurrencyAmount";
import { Dialog } from "@/components/ui/Dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { ImageUploadField } from "@/components/ui/ImageUploadField";
import { Input } from "@/components/ui/Input";
import { Skeleton } from "@/components/ui/Skeleton";
import { useAuth } from "@/context/AuthContext";
import { useLeague } from "@/context/LeagueContext";
import { getInitials } from "@/lib/utils";
import { api, ApiError } from "@/services/api";
import type { Team } from "@/types";

const teamFormSchema = z.object({
  name: z.string().trim().min(2, "Team name must be at least 2 characters").max(100),
  shortName: z.string().trim().max(12).optional(),
  logoUrl: z
    .string()
    .trim()
    .url("Must be a valid URL")
    .optional()
    .or(z.literal("")),
  ownerEmail: z
    .string()
    .trim()
    .email("Enter a valid owner email")
    .optional()
    .or(z.literal("")),
  initialPurse: z.coerce
    .number()
    .int("Initial purse must be a whole number")
    .positive("Initial purse must be greater than 0"),
});

type TeamFormValues = z.infer<typeof teamFormSchema>;

export function TeamsPage() {
  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTeam, setEditingTeam] = useState<Team | null>(null);
  const [deletingTeam, setDeletingTeam] = useState<Team | null>(null);
  const [captainTeam, setCaptainTeam] = useState<Team | null>(null);
  const [revealState, setRevealState] = useState<{
    team: Team;
    sessionKey: number;
  } | null>(null);
  const [formLeagueId, setFormLeagueId] = useState<string>("");
  const [isUploadingLogo, setIsUploadingLogo] = useState(false);

  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { activeLeague, activeLeagueId, leagues, setActiveLeagueId } = useLeague();

  const teamsQuery = useQuery({
    queryKey: ["teams", activeLeagueId],
    queryFn: () => api.get<{ teams: Team[] }>(`/leagues/${activeLeagueId}/teams`),
    enabled: Boolean(activeLeagueId),
  });

  const teams = useMemo(() => teamsQuery.data?.teams ?? [], [teamsQuery.data]);
  const isAdmin =
    user?.role === "ADMIN" ||
    activeLeague?.createdBy === user?.id ||
    leagues.some((l) => l.createdBy === user?.id);

  const filteredTeams = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return teams;
    return teams.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        (t.shortName ?? "").toLowerCase().includes(q) ||
        (t.owner?.name ?? "").toLowerCase().includes(q)
    );
  }, [teams, search]);

  const form = useForm<TeamFormValues>({
    resolver: zodResolver(teamFormSchema),
    defaultValues: {
      name: "",
      shortName: "",
      logoUrl: "",
      ownerEmail: "",
      initialPurse: 1000000,
    },
  });

  const openCreateModal = () => {
    setEditingTeam(null);
    setFormLeagueId(activeLeagueId ?? leagues[0]?.id ?? "");
    form.reset({
      name: "",
      shortName: "",
      logoUrl: "",
      ownerEmail: "",
      initialPurse: 1000000,
    });
    setModalOpen(true);
  };

  const openEditModal = (team: Team) => {
    setEditingTeam(team);
    setFormLeagueId(team.leagueId || activeLeagueId || leagues[0]?.id || "");
    form.reset({
      name: team.name,
      shortName: team.shortName ?? "",
      logoUrl: team.logoUrl ?? "",
      ownerEmail: team.owner?.email ?? "",
      initialPurse: team.initialPurse,
    });
    setModalOpen(true);
  };

  const saveMutation = useMutation({
    mutationFn: async (values: TeamFormValues) => {
      const targetLeagueId = editingTeam
        ? editingTeam.leagueId || activeLeagueId
        : formLeagueId || activeLeagueId;
      if (!targetLeagueId) {
        throw new Error("Please select a league");
      }
      if (editingTeam) {
        return {
          targetLeagueId,
          result: await api.patch(`/leagues/${targetLeagueId}/teams/${editingTeam.id}`, {
            name: values.name,
            shortName: values.shortName || null,
            logoUrl: values.logoUrl || null,
            initialPurse: values.initialPurse,
          }),
        };
      }
      return {
        targetLeagueId,
        result: await api.post(`/leagues/${targetLeagueId}/teams`, {
          name: values.name,
          shortName: values.shortName || undefined,
          logoUrl: values.logoUrl || undefined,
          ownerEmail: values.ownerEmail || undefined,
          initialPurse: values.initialPurse,
        }),
      };
    },
    onSuccess: async ({ targetLeagueId }) => {
      if (targetLeagueId && targetLeagueId !== activeLeagueId) {
        setActiveLeagueId(targetLeagueId);
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["teams", targetLeagueId] }),
        queryClient.invalidateQueries({ queryKey: ["leagues"] }),
      ]);
      const targetLeague = leagues.find((l) => l.id === targetLeagueId);
      toast.success(
        editingTeam
          ? "Team updated"
          : `Team created in ${targetLeague?.name ?? "league"}`
      );
      setModalOpen(false);
    },
    onError: (err) => {
      toast.error(err instanceof ApiError ? err.message : "Failed to save team");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (teamId: string) =>
      api.delete(`/leagues/${activeLeagueId}/teams/${teamId}`),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["teams", activeLeagueId] });
      toast.success("Team deleted");
      setDeletingTeam(null);
    },
    onError: (err) => {
      toast.error(err instanceof ApiError ? err.message : "Failed to delete team");
    },
  });

  return (
    <AppShell
      title="Teams"
      subtitle={
        activeLeague
          ? `Participating franchises in ${activeLeague.name}`
          : "Select a league to manage teams"
      }
      actions={
        isAdmin && leagues.length > 0 ? (
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Active league filter"
              value={activeLeagueId ?? ""}
              onChange={(e) => setActiveLeagueId(e.target.value || null)}
              className="h-9 rounded-lg border border-kp-border bg-kp-surface-muted px-3 text-xs font-medium text-kp-text"
            >
              {leagues.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                  {l.season ? ` (${l.season})` : ""}
                </option>
              ))}
            </select>
            <Button onClick={openCreateModal}>
              <Plus className="h-4 w-4" />
              Create Team
            </Button>
          </div>
        ) : undefined
      }
    >
      {!activeLeagueId ? (
        <EmptyState
          icon={<Shield className="h-5 w-5" />}
          title="No active league selected"
          description="Create or select a league first to view and manage teams."
          action={
            <Link to="/leagues">
              <Button variant="secondary">Go to Leagues</Button>
            </Link>
          }
        />
      ) : (
        <>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="w-full sm:max-w-xs">
              <Input
                placeholder="Search teams or owners..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                leftIcon={<Search className="h-4 w-4" />}
              />
            </div>
            <div className="text-xs text-kp-text-muted tabular-nums">
              {filteredTeams.length} of {teams.length} teams
            </div>
          </div>

          {teamsQuery.isLoading ? (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              <Skeleton className="h-48 w-full" />
              <Skeleton className="h-48 w-full" />
              <Skeleton className="h-48 w-full" />
            </div>
          ) : filteredTeams.length === 0 ? (
            <EmptyState
              icon={<Shield className="h-5 w-5" />}
              title={teams.length === 0 ? "No teams created" : "No matching teams"}
              description={
                teams.length === 0
                  ? "Add participating teams, assign team owners, and configure initial purses."
                  : "Try a different search term."
              }
              action={
                teams.length === 0 && isAdmin ? (
                  <Button onClick={openCreateModal}>
                    <Plus className="h-4 w-4" />
                    Create Team
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {filteredTeams.map((team) => {
                const squadSize = team.squadSize ?? 0;
                const spentPurse =
                  team.spentPurse ?? team.initialPurse - team.remainingPurse;
                const pctRemaining =
                  team.initialPurse > 0
                    ? Math.round((team.remainingPurse / team.initialPurse) * 100)
                    : 0;

                return (
                  <Card key={team.id} className="flex flex-col justify-between gap-4">
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-3">
                          {team.logoUrl ? (
                            <img
                              src={team.logoUrl}
                              alt={team.name}
                              className="h-10 w-10 shrink-0 rounded-xl border border-kp-border-strong bg-kp-surface object-cover"
                            />
                          ) : (
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-kp-border-strong bg-kp-surface-elevated text-xs font-bold text-kp-text">
                              {team.shortName || getInitials(team.name)}
                            </div>
                          )}
                          <div className="min-w-0">
                            <Link
                              to={`/teams/${team.id}`}
                              className="block truncate text-[15px] font-semibold text-kp-text hover:underline underline-offset-4"
                            >
                              {team.name}
                            </Link>
                            <p className="truncate text-xs text-kp-text-secondary">
                              {team.owner ? `Owner: ${team.owner.name}` : "No owner assigned"}
                            </p>
                          </div>
                        </div>

                        <Badge variant={squadSize > 0 ? "sold" : "neutral"}>
                          {squadSize} players
                        </Badge>
                      </div>

                      <div className="mt-4 flex items-center justify-between gap-2 rounded-lg border border-kp-border bg-kp-surface-muted px-3 py-2">
                        {team.captain ? (
                          <div className="flex min-w-0 items-center gap-2.5">
                            {team.captain.imageUrl ? (
                              <img
                                src={team.captain.imageUrl}
                                alt={team.captain.name}
                                className="h-7 w-7 shrink-0 rounded-full border border-kp-amber/40 object-cover"
                              />
                            ) : (
                              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-kp-amber/40 bg-kp-amber-bg text-[10px] font-bold text-kp-amber">
                                {getInitials(team.captain.name)}
                              </div>
                            )}
                            <div className="min-w-0">
                              <div className="truncate text-xs font-semibold text-kp-text">
                                {team.captain.name}
                              </div>
                              <div className="text-[10px] text-kp-text-muted">
                                {team.captain.role}
                              </div>
                            </div>
                          </div>
                        ) : (
                          <span className="text-xs text-kp-text-muted">
                            No captain assigned
                          </span>
                        )}
                        {team.captain && (
                          <Badge variant="paused" className="shrink-0">
                            <Crown className="h-3 w-3" />
                            CAPTAIN
                          </Badge>
                        )}
                      </div>

                      <div className="mt-3 space-y-2 rounded-lg border border-kp-border bg-kp-surface-muted p-3.5">
                        <div className="flex items-baseline justify-between">
                          <span className="text-[11px] font-medium uppercase tracking-[0.05em] text-kp-text-muted">
                            Remaining Purse
                          </span>
                          <span className="text-lg font-bold text-kp-emerald tabular-nums">
                            <CurrencyAmount amount={team.remainingPurse} compact />
                          </span>
                        </div>

                        <div className="h-2 w-full overflow-hidden rounded-full bg-kp-surface-elevated">
                          <div
                            className="h-full rounded-full bg-kp-emerald transition-all duration-200"
                            style={{
                              width: `${Math.max(0, Math.min(100, pctRemaining))}%`,
                            }}
                          />
                        </div>

                        <div className="flex items-center justify-between text-[11px] text-kp-text-muted tabular-nums">
                          <span className="inline-flex items-center gap-1">
                            <span>Spent:</span>
                            <CurrencyAmount amount={spentPurse} compact />
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <span>Initial:</span>
                            <CurrencyAmount amount={team.initialPurse} compact />
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 border-t border-kp-border pt-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          size="sm"
                          onClick={() =>
                            setRevealState((prev) => ({
                              team,
                              sessionKey: (prev?.sessionKey ?? 0) + 1,
                            }))
                          }
                        >
                          <Eye className="h-3.5 w-3.5" />
                          View Team
                        </Button>
                        <Link to={`/teams/${team.id}`}>
                          <Button size="sm" variant="outline">
                            Details <ArrowRight className="h-3.5 w-3.5" />
                          </Button>
                        </Link>
                        {isAdmin && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setCaptainTeam(team)}
                          >
                            <Crown className="h-3.5 w-3.5 text-kp-amber" />
                            {team.captain ? "Captain" : "Assign Captain"}
                          </Button>
                        )}
                      </div>
                      {isAdmin && (
                        <div className="flex items-center gap-1">
                          <Button
                            size="icon"
                            variant="ghost"
                            onClick={() => openEditModal(team)}
                            aria-label={`Edit ${team.name}`}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            onClick={() => setDeletingTeam(team)}
                            aria-label={`Delete ${team.name}`}
                          >
                            <Trash2 className="h-3.5 w-3.5 text-kp-red" />
                          </Button>
                        </div>
                      )}
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </>
      )}

      <Dialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingTeam ? "Edit team" : "Create team"}
        description={
          editingTeam
            ? "Update team details or adjust initial purse."
            : "Register a franchise team in the active league."
        }
      >
        <form
          onSubmit={form.handleSubmit((vals) => saveMutation.mutate(vals))}
          className="space-y-4"
          noValidate
        >
          {!editingTeam ? (
            <div>
              <label
                htmlFor="team-league-select"
                className="mb-1.5 block text-xs font-medium text-kp-text-secondary"
              >
                League (team belongs to this league)
              </label>
              <select
                id="team-league-select"
                value={formLeagueId}
                onChange={(e) => setFormLeagueId(e.target.value)}
                required
                className="h-10 w-full rounded-lg border border-kp-border-strong bg-kp-surface-muted px-3 text-[13px] font-medium text-kp-text"
              >
                <option value="" disabled>
                  Select a league
                </option>
                {leagues.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                    {l.season ? ` · ${l.season}` : ""}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="rounded-lg border border-kp-border bg-kp-surface-muted px-3 py-2 text-xs text-kp-text-secondary">
              League:{" "}
              <span className="font-semibold text-kp-text">
                {leagues.find((l) => l.id === formLeagueId)?.name ??
                  activeLeague?.name ??
                  "Selected League"}
              </span>
            </div>
          )}

          <Input
            label="Team name"
            placeholder="e.g., Royal Strikers"
            error={form.formState.errors.name?.message}
            {...form.register("name")}
          />
          <Input
            label="Short code"
            placeholder="e.g., RS"
            error={form.formState.errors.shortName?.message}
            {...form.register("shortName")}
          />
          <ImageUploadField
            label="Team Logo (optional)"
            value={form.watch("logoUrl")}
            onChange={(url) =>
              form.setValue("logoUrl", url, {
                shouldValidate: true,
                shouldDirty: true,
              })
            }
            uploadPath={
              (editingTeam ? editingTeam.leagueId || activeLeagueId : formLeagueId || activeLeagueId)
                ? `/leagues/${editingTeam ? editingTeam.leagueId || activeLeagueId : formLeagueId || activeLeagueId}/teams/logo`
                : ""
            }
            missingTargetMessage="Select a league before uploading a team logo"
            fallbackPreview={
              form.watch("shortName") ||
              (form.watch("name") ? getInitials(form.watch("name")) : undefined)
            }
            onUploadingChange={setIsUploadingLogo}
            successMessage="Team logo uploaded"
            error={form.formState.errors.logoUrl?.message}
          />
          {!editingTeam && (
            <Input
              label="Owner email (optional)"
              type="email"
              placeholder="owner@league.com"
              hint="Existing registered user to assign as team owner."
              error={form.formState.errors.ownerEmail?.message}
              {...form.register("ownerEmail")}
            />
          )}
          <Input
            label="Initial purse"
            type="number"
            leftIcon={<GoldenCoinIcon className="h-3.5 w-3.5" />}
            hint={`Formatted preview: ${(Number(form.watch("initialPurse")) || 0).toLocaleString("en-IN")}`}
            error={form.formState.errors.initialPurse?.message}
            {...form.register("initialPurse")}
          />

          <div className="flex justify-end gap-2.5 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isUploadingLogo}
              loading={saveMutation.isPending}
            >
              {editingTeam ? "Save changes" : "Create team"}
            </Button>
          </div>
        </form>
      </Dialog>

      <Dialog
        open={Boolean(deletingTeam)}
        onClose={() => setDeletingTeam(null)}
        title="Delete team?"
        description={`Remove "${deletingTeam?.name ?? ""}" from the league? Teams with acquired players cannot be deleted.`}
      >
        <div className="flex justify-end gap-2.5">
          <Button variant="outline" onClick={() => setDeletingTeam(null)}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            loading={deleteMutation.isPending}
            onClick={() => deletingTeam && deleteMutation.mutate(deletingTeam.id)}
          >
            Delete Team
          </Button>
        </div>
      </Dialog>

      {activeLeagueId && (
        <AssignCaptainDialog
          leagueId={activeLeagueId}
          team={captainTeam}
          open={Boolean(captainTeam)}
          onClose={() => setCaptainTeam(null)}
        />
      )}

      <TeamSquadRevealModal
        key={
          revealState
            ? `${revealState.team.id}-${revealState.sessionKey}`
            : "closed"
        }
        team={revealState?.team ?? null}
        open={Boolean(revealState)}
        onClose={() => setRevealState(null)}
      />
    </AppShell>
  );
}
