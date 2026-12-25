import { useEffect, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Gavel,
  Settings,
  Shield,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import { useForm } from "react-hook-form";
import { Link, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { z } from "zod";
import { AppShell } from "@/components/layout/AppShell";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { CurrencyAmount } from "@/components/ui/CurrencyAmount";
import { Dialog } from "@/components/ui/Dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { ImageUploadField } from "@/components/ui/ImageUploadField";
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
import { Tabs } from "@/components/ui/Tabs";
import { useAuth } from "@/context/AuthContext";
import { useLeague } from "@/context/LeagueContext";
import { api, ApiError } from "@/services/api";
import type {
  Auction,
  League,
  LeagueMember,
  LeagueRole,
  LeagueStatus,
  Player,
  Team,
} from "@/types";

const addMemberSchema = z.object({
  email: z.string().trim().email("Enter a valid user email"),
  role: z.enum(["ADMIN", "AUCTIONEER", "TEAM_OWNER", "VIEWER"]),
});

const updateLeagueSchema = z.object({
  name: z.string().trim().min(2).max(120),
  season: z.string().trim().max(60).optional(),
  description: z.string().trim().max(1000).optional(),
  logoUrl: z
    .string()
    .trim()
    .url("Must be a valid URL")
    .optional()
    .or(z.literal("")),
  status: z.enum(["DRAFT", "ACTIVE", "COMPLETED", "ARCHIVED"]),
});

type AddMemberValues = z.infer<typeof addMemberSchema>;
type UpdateLeagueValues = z.infer<typeof updateLeagueSchema>;

export function LeagueDetailPage() {
  const { leagueId = "" } = useParams<{ leagueId: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { setActiveLeagueId } = useLeague();

  const [activeTab, setActiveTab] = useState("overview");
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [isUploadingLogo, setIsUploadingLogo] = useState(false);

  useEffect(() => {
    if (leagueId) {
      setActiveLeagueId(leagueId);
    }
  }, [leagueId, setActiveLeagueId]);

  const leagueQuery = useQuery({
    queryKey: ["league", leagueId],
    queryFn: () => api.get<{ league: League }>(`/leagues/${leagueId}`),
    enabled: Boolean(leagueId),
  });

  const membersQuery = useQuery({
    queryKey: ["league-members", leagueId],
    queryFn: () =>
      api.get<{ members: LeagueMember[] }>(`/leagues/${leagueId}/members`),
    enabled: Boolean(leagueId),
  });

  const teamsQuery = useQuery({
    queryKey: ["teams", leagueId],
    queryFn: () => api.get<{ teams: Team[] }>(`/leagues/${leagueId}/teams`),
    enabled: Boolean(leagueId),
  });

  const playersQuery = useQuery({
    queryKey: ["players", leagueId],
    queryFn: () => api.get<{ players: Player[] }>(`/leagues/${leagueId}/players`),
    enabled: Boolean(leagueId),
  });

  const auctionsQuery = useQuery({
    queryKey: ["auctions", leagueId],
    queryFn: () =>
      api.get<{ auctions: Auction[] }>(`/leagues/${leagueId}/auctions`),
    enabled: Boolean(leagueId),
  });

  const league = leagueQuery.data?.league;
  const members = membersQuery.data?.members ?? [];
  const teams = teamsQuery.data?.teams ?? [];
  const players = playersQuery.data?.players ?? [];
  const auctions = auctionsQuery.data?.auctions ?? [];

  const isLeagueAdmin =
    user?.role === "ADMIN" ||
    league?.createdBy === user?.id ||
    members.some((m) => m.userId === user?.id && m.role === "ADMIN");

  const memberForm = useForm<AddMemberValues>({
    resolver: zodResolver(addMemberSchema),
    defaultValues: { email: "", role: "AUCTIONEER" },
  });

  const settingsForm = useForm<UpdateLeagueValues>({
    resolver: zodResolver(updateLeagueSchema),
    values: {
      name: league?.name ?? "",
      season: league?.season ?? "",
      description: league?.description ?? "",
      logoUrl: league?.logoUrl ?? "",
      status: (league?.status ?? "DRAFT") as LeagueStatus,
    },
  });

  const addMemberMutation = useMutation({
    mutationFn: (values: AddMemberValues) =>
      api.post<{ member: LeagueMember }>(`/leagues/${leagueId}/members`, values),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["league-members", leagueId] });
      await queryClient.invalidateQueries({ queryKey: ["league", leagueId] });
      toast.success("Member added to league");
      memberForm.reset({ email: "", role: "AUCTIONEER" });
    },
    onError: (err) => {
      toast.error(err instanceof ApiError ? err.message : "Failed to add member");
    },
  });

  const updateMemberMutation = useMutation({
    mutationFn: ({ memberId, role }: { memberId: string; role: LeagueRole }) =>
      api.patch(`/leagues/${leagueId}/members/${memberId}`, { role }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["league-members", leagueId] });
      toast.success("Member role updated");
    },
    onError: (err) => {
      toast.error(err instanceof ApiError ? err.message : "Failed to update role");
    },
  });

  const removeMemberMutation = useMutation({
    mutationFn: (memberId: string) =>
      api.delete(`/leagues/${leagueId}/members/${memberId}`),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["league-members", leagueId] });
      await queryClient.invalidateQueries({ queryKey: ["league", leagueId] });
      toast.success("Member removed");
    },
    onError: (err) => {
      toast.error(err instanceof ApiError ? err.message : "Failed to remove member");
    },
  });

  const updateLeagueMutation = useMutation({
    mutationFn: (values: UpdateLeagueValues) =>
      api.patch<{ league: League }>(`/leagues/${leagueId}`, {
        name: values.name,
        season: values.season || null,
        description: values.description || null,
        logoUrl: values.logoUrl || null,
        status: values.status,
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["league", leagueId] });
      await queryClient.invalidateQueries({ queryKey: ["leagues"] });
      toast.success("League settings updated");
    },
    onError: (err) => {
      toast.error(err instanceof ApiError ? err.message : "Failed to update league");
    },
  });

  const deleteLeagueMutation = useMutation({
    mutationFn: () => api.delete(`/leagues/${leagueId}`),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["leagues"] });
      setActiveLeagueId(null);
      toast.success("League deleted");
      navigate("/leagues", { replace: true });
    },
    onError: (err) => {
      toast.error(err instanceof ApiError ? err.message : "Failed to delete league");
    },
  });

  return (
    <AppShell
      title={league?.name ?? "League Details"}
      subtitle={league?.season ? `Season ${league.season}` : "League workspace"}
      actions={
        <Link to="/leagues">
          <Button variant="outline" size="sm">
            <ArrowLeft className="h-3.5 w-3.5" />
            All Leagues
          </Button>
        </Link>
      }
    >
      {leagueQuery.isLoading ? (
        <div className="space-y-4">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-48 w-full" />
        </div>
      ) : !league ? (
        <EmptyState
          icon={<Shield className="h-5 w-5" />}
          title="League not found"
          description="This league may have been deleted or you do not have access to it."
          action={
            <Link to="/leagues">
              <Button variant="secondary">Return to Leagues</Button>
            </Link>
          }
        />
      ) : (
        <>
          <Tabs
            activeTab={activeTab}
            onChange={setActiveTab}
            tabs={[
              { id: "overview", label: "Overview" },
              { id: "teams", label: "Teams", count: teams.length },
              { id: "players", label: "Players", count: players.length },
              { id: "auctions", label: "Auctions", count: auctions.length },
              { id: "members", label: "Members", count: members.length },
              ...(isLeagueAdmin
                ? [
                    {
                      id: "settings",
                      label: "Settings",
                      icon: <Settings className="h-3.5 w-3.5" />,
                    },
                  ]
                : []),
            ]}
          />

          {activeTab === "overview" && (
            <div className="grid gap-6 lg:grid-cols-3">
              <Card className="lg:col-span-2">
                <CardHeader>
                  <div>
                    <CardTitle>{league.name}</CardTitle>
                    <CardDescription className="mt-1">
                      {league.description || "No league description provided."}
                    </CardDescription>
                  </div>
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
                </CardHeader>

                <div className="grid gap-4 sm:grid-cols-3">
                  <div className="rounded-lg border border-kp-border bg-kp-surface-muted p-4">
                    <div className="text-xs text-kp-text-muted">Teams</div>
                    <div className="mt-1 text-2xl font-bold tabular-nums">
                      {teams.length}
                    </div>
                  </div>
                  <div className="rounded-lg border border-kp-border bg-kp-surface-muted p-4">
                    <div className="text-xs text-kp-text-muted">Players</div>
                    <div className="mt-1 text-2xl font-bold tabular-nums">
                      {players.length}
                    </div>
                  </div>
                  <div className="rounded-lg border border-kp-border bg-kp-surface-muted p-4">
                    <div className="text-xs text-kp-text-muted">Auctions</div>
                    <div className="mt-1 text-2xl font-bold tabular-nums">
                      {auctions.length}
                    </div>
                  </div>
                </div>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>League Info</CardTitle>
                </CardHeader>
                <div className="space-y-3 text-[13px]">
                  <div className="flex justify-between gap-2 border-b border-kp-border pb-2">
                    <span className="text-kp-text-secondary">Season</span>
                    <span className="font-medium">{league.season || "—"}</span>
                  </div>
                  <div className="flex justify-between gap-2 border-b border-kp-border pb-2">
                    <span className="text-kp-text-secondary">Created by</span>
                    <span className="font-medium">{league.creator?.name || "—"}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-kp-text-secondary">Members</span>
                    <span className="font-medium tabular-nums">{members.length}</span>
                  </div>
                </div>
              </Card>
            </div>
          )}

          {activeTab === "teams" && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <p className="text-[13px] text-kp-text-secondary">
                  Participating teams in {league.name}.
                </p>
                <Link to="/teams">
                  <Button size="sm" variant="outline">
                    Open Team Manager
                  </Button>
                </Link>
              </div>
              {teams.length === 0 ? (
                <EmptyState
                  icon={<Shield className="h-5 w-5" />}
                  title="No teams yet"
                  description="Create teams in Team Management to assign owners and purses."
                />
              ) : (
                <TableContainer>
                  <Table>
                    <TableHeader>
                      <TableRow className="hover:bg-transparent">
                        <TableHead>Team</TableHead>
                        <TableHead>Owner</TableHead>
                        <TableHead align="right">Initial Purse</TableHead>
                        <TableHead align="right">Remaining Purse</TableHead>
                        <TableHead align="right">Squad</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {teams.map((team) => (
                        <TableRow key={team.id}>
                          <TableCell className="font-semibold">{team.name}</TableCell>
                          <TableCell className="text-kp-text-secondary">
                            {team.owner?.name || "Unassigned"}
                          </TableCell>
                          <TableCell numeric>
                            <CurrencyAmount amount={team.initialPurse} compact />
                          </TableCell>
                          <TableCell numeric className="font-semibold text-kp-emerald">
                            <CurrencyAmount amount={team.remainingPurse} compact />
                          </TableCell>
                          <TableCell numeric>{team.squadSize ?? 0}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
              )}
            </div>
          )}

          {activeTab === "players" && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <p className="text-[13px] text-kp-text-secondary">
                  Registered player pool for {league.name}.
                </p>
                <Link to="/players">
                  <Button size="sm" variant="outline">
                    Open Player Roster
                  </Button>
                </Link>
              </div>
              {players.length === 0 ? (
                <EmptyState
                  icon={<Users className="h-5 w-5" />}
                  title="No players registered"
                  description="Add players individually or in bulk from Player Management."
                />
              ) : (
                <TableContainer>
                  <Table>
                    <TableHeader>
                      <TableRow className="hover:bg-transparent">
                        <TableHead>Name</TableHead>
                        <TableHead>Role</TableHead>
                        <TableHead>Category</TableHead>
                        <TableHead align="right">Base Price</TableHead>
                        <TableHead>Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {players.map((p) => (
                        <TableRow key={p.id}>
                          <TableCell className="font-semibold">{p.name}</TableCell>
                          <TableCell className="text-kp-text-secondary">{p.role}</TableCell>
                          <TableCell className="text-kp-text-muted">
                            {p.category || "—"}
                          </TableCell>
                          <TableCell numeric>
                            <CurrencyAmount amount={p.basePrice} compact />
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant={
                                p.status === "SOLD"
                                  ? "sold"
                                  : p.status === "UNSOLD"
                                  ? "unsold"
                                  : p.status === "IN_AUCTION"
                                  ? "active"
                                  : "neutral"
                              }
                            >
                              {p.status}
                            </Badge>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
              )}
            </div>
          )}

          {activeTab === "auctions" && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <p className="text-[13px] text-kp-text-secondary">
                  Configured auctions for {league.name}.
                </p>
                <Link to="/auctions">
                  <Button size="sm" variant="outline">
                    Open Auction Hub
                  </Button>
                </Link>
              </div>
              {auctions.length === 0 ? (
                <EmptyState
                  icon={<Gavel className="h-5 w-5" />}
                  title="No auctions yet"
                  description="Configure an auction with Team Owner or Auctioneer bidding mode."
                />
              ) : (
                <TableContainer>
                  <Table>
                    <TableHeader>
                      <TableRow className="hover:bg-transparent">
                        <TableHead>Auction</TableHead>
                        <TableHead>Bidding Mode</TableHead>
                        <TableHead align="right">Increment</TableHead>
                        <TableHead align="right">Lots</TableHead>
                        <TableHead>Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {auctions.map((a) => (
                        <TableRow key={a.id}>
                          <TableCell className="font-semibold">{a.name}</TableCell>
                          <TableCell className="text-kp-text-secondary">
                            {a.biddingMode === "TEAM_OWNER"
                              ? "Team Owner"
                              : "Auctioneer"}
                          </TableCell>
                          <TableCell numeric>
                            <CurrencyAmount amount={a.bidIncrement} compact />
                          </TableCell>
                          <TableCell numeric>{a._count?.lots ?? 0}</TableCell>
                          <TableCell>
                            <Badge
                              variant={
                                a.status === "LIVE"
                                  ? "live"
                                  : a.status === "PAUSED"
                                  ? "paused"
                                  : a.status === "COMPLETED"
                                  ? "completed"
                                  : "upcoming"
                              }
                            >
                              {a.status}
                            </Badge>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
              )}
            </div>
          )}

          {activeTab === "members" && (
            <div className="space-y-6">
              {isLeagueAdmin && (
                <Card>
                  <CardHeader>
                    <div>
                      <CardTitle>Add League Member</CardTitle>
                      <CardDescription className="mt-0.5">
                        Enroll an existing registered user by email and assign their
                        league role.
                      </CardDescription>
                    </div>
                  </CardHeader>
                  <form
                    onSubmit={memberForm.handleSubmit((vals) =>
                      addMemberMutation.mutate(vals)
                    )}
                    className="grid gap-3 sm:grid-cols-[1fr_180px_auto] sm:items-end"
                    noValidate
                  >
                    <Input
                      label="User email"
                      type="email"
                      placeholder="auctioneer@league.com"
                      error={memberForm.formState.errors.email?.message}
                      {...memberForm.register("email")}
                    />
                    <div className="space-y-1.5">
                      <label
                        htmlFor="member-role-select"
                        className="block text-xs font-medium text-kp-text-secondary"
                      >
                        League role
                      </label>
                      <select
                        id="member-role-select"
                        className="h-10 w-full rounded-lg border border-kp-border bg-kp-surface-muted px-3 text-[13px] text-kp-text"
                        {...memberForm.register("role")}
                      >
                        <option value="ADMIN">ADMIN</option>
                        <option value="AUCTIONEER">AUCTIONEER</option>
                        <option value="TEAM_OWNER">TEAM_OWNER</option>
                        <option value="VIEWER">VIEWER</option>
                      </select>
                    </div>
                    <Button type="submit" loading={addMemberMutation.isPending}>
                      <UserPlus className="h-4 w-4" />
                      Add Member
                    </Button>
                  </form>
                </Card>
              )}

              <TableContainer>
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead>Member</TableHead>
                      <TableHead>Email</TableHead>
                      <TableHead>League Role</TableHead>
                      {isLeagueAdmin && <TableHead align="right">Actions</TableHead>}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {members.map((member) => {
                      const isCreator = member.userId === league.createdBy;
                      return (
                        <TableRow key={member.id}>
                          <TableCell className="font-semibold">
                            {member.user.name}
                            {isCreator && (
                              <span className="ml-2 text-[11px] font-medium text-kp-text-muted">
                                (Creator)
                              </span>
                            )}
                          </TableCell>
                          <TableCell className="text-kp-text-secondary">
                            {member.user.email}
                          </TableCell>
                          <TableCell>
                            {isLeagueAdmin && !isCreator ? (
                              <select
                                aria-label={`Role for ${member.user.name}`}
                                value={member.role}
                                onChange={(e) =>
                                  updateMemberMutation.mutate({
                                    memberId: member.id,
                                    role: e.target.value as LeagueRole,
                                  })
                                }
                                className="h-8 rounded-md border border-kp-border bg-kp-surface-muted px-2 text-xs text-kp-text"
                              >
                                <option value="ADMIN">ADMIN</option>
                                <option value="AUCTIONEER">AUCTIONEER</option>
                                <option value="TEAM_OWNER">TEAM_OWNER</option>
                                <option value="VIEWER">VIEWER</option>
                              </select>
                            ) : (
                              <Badge variant="neutral">{member.role}</Badge>
                            )}
                          </TableCell>
                          {isLeagueAdmin && (
                            <TableCell numeric>
                              {!isCreator && (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() =>
                                    removeMemberMutation.mutate(member.id)
                                  }
                                >
                                  <Trash2 className="h-3.5 w-3.5 text-kp-red" />
                                </Button>
                              )}
                            </TableCell>
                          )}
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </TableContainer>
            </div>
          )}

          {activeTab === "settings" && isLeagueAdmin && (
            <div className="grid gap-6 lg:grid-cols-2">
              <Card>
                <CardHeader>
                  <div>
                    <CardTitle>League Settings</CardTitle>
                    <CardDescription className="mt-0.5">
                      Update tournament metadata and lifecycle status.
                    </CardDescription>
                  </div>
                </CardHeader>
                <form
                  onSubmit={settingsForm.handleSubmit((vals) =>
                    updateLeagueMutation.mutate(vals)
                  )}
                  className="space-y-4"
                >
                  <Input
                    label="League name"
                    error={settingsForm.formState.errors.name?.message}
                    {...settingsForm.register("name")}
                  />
                  <Input
                    label="Season"
                    error={settingsForm.formState.errors.season?.message}
                    {...settingsForm.register("season")}
                  />
                  <div className="space-y-1.5">
                    <label
                      htmlFor="settings-status"
                      className="block text-xs font-medium text-kp-text-secondary"
                    >
                      Status
                    </label>
                    <select
                      id="settings-status"
                      className="h-10 w-full rounded-lg border border-kp-border bg-kp-surface-muted px-3 text-[13px] text-kp-text"
                      {...settingsForm.register("status")}
                    >
                      <option value="DRAFT">DRAFT</option>
                      <option value="ACTIVE">ACTIVE</option>
                      <option value="COMPLETED">COMPLETED</option>
                      <option value="ARCHIVED">ARCHIVED</option>
                    </select>
                  </div>
                  <ImageUploadField
                    label="League Logo"
                    value={settingsForm.watch("logoUrl")}
                    onChange={(url) =>
                      settingsForm.setValue("logoUrl", url, {
                        shouldValidate: true,
                        shouldDirty: true,
                      })
                    }
                    uploadPath="/leagues/logo"
                    onUploadingChange={setIsUploadingLogo}
                    successMessage="League logo uploaded"
                    error={settingsForm.formState.errors.logoUrl?.message}
                  />
                  <div className="space-y-1.5">
                    <label
                      htmlFor="settings-description"
                      className="block text-xs font-medium text-kp-text-secondary"
                    >
                      Description
                    </label>
                    <textarea
                      id="settings-description"
                      rows={3}
                      className="w-full rounded-lg border border-kp-border bg-kp-surface-muted px-3 py-2 text-[13px] text-kp-text"
                      {...settingsForm.register("description")}
                    />
                  </div>
                  <Button
                    type="submit"
                    disabled={isUploadingLogo}
                    loading={updateLeagueMutation.isPending}
                  >
                    Save changes
                  </Button>
                </form>
              </Card>

              <Card className="border-kp-red/25">
                <CardHeader>
                  <div>
                    <CardTitle className="text-kp-red">Danger Zone</CardTitle>
                    <CardDescription className="mt-0.5">
                      Permanently remove this league and all associated teams, players,
                      and auction history.
                    </CardDescription>
                  </div>
                </CardHeader>
                <Button
                  variant="destructive"
                  onClick={() => setDeleteDialogOpen(true)}
                >
                  <Trash2 className="h-4 w-4" />
                  Delete League
                </Button>
              </Card>
            </div>
          )}

          <Dialog
            open={deleteDialogOpen}
            onClose={() => setDeleteDialogOpen(false)}
            title="Delete league?"
            description={`This will permanently delete "${league.name}" and cannot be undone.`}
          >
            <div className="flex justify-end gap-2.5">
              <Button variant="outline" onClick={() => setDeleteDialogOpen(false)}>
                Cancel
              </Button>
              <Button
                variant="destructive"
                loading={deleteLeagueMutation.isPending}
                onClick={() => deleteLeagueMutation.mutate()}
              >
                Confirm Delete
              </Button>
            </div>
          </Dialog>
        </>
      )}
    </AppShell>
  );
}
