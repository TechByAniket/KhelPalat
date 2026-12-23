import { useMemo, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Camera,
  Download,
  Eye,
  Loader2,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
  Users,
  X,
} from "lucide-react";
import { useForm } from "react-hook-form";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import * as XLSX from "xlsx";
import { z } from "zod";
import { AppShell } from "@/components/layout/AppShell";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Dialog } from "@/components/ui/Dialog";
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
import { formatCompactCurrency, formatCurrency, getInitials } from "@/lib/utils";
import { api, ApiError } from "@/services/api";
import type { Player, PlayerStatus } from "@/types";

const playerFormSchema = z.object({
  name: z.string().trim().min(2, "Player name must be at least 2 characters").max(120),
  role: z.string().trim().min(2, "Playing role is required").max(60),
  category: z.string().trim().max(60).optional(),
  basePrice: z.coerce
    .number()
    .int("Base price must be a whole number")
    .nonnegative("Base price must be 0 or greater"),
  imageUrl: z
    .string()
    .trim()
    .url("Must be a valid URL")
    .optional()
    .or(z.literal("")),
  matches: z.string().trim().optional(),
  runs: z.string().trim().optional(),
  battingAvg: z.string().trim().optional(),
  strikeRate: z.string().trim().optional(),
  wickets: z.string().trim().optional(),
  economy: z.string().trim().optional(),
});

type PlayerFormValues = z.infer<typeof playerFormSchema>;

interface PlayerDetailResponse {
  player: Player & {
    auctionLots?: Array<{
      id: string;
      auctionId: string;
      lotNumber: number;
      status: string;
      basePrice: number;
      currentBid: number;
      finalPrice?: number | null;
    }>;
  };
}

interface BulkPlayerRow {
  name: string;
  role: string;
  category?: string;
  basePrice: number;
  statistics?: Record<string, string | number>;
}

function formatStat(
  stats: Record<string, string | number | boolean | null> | null | undefined,
  keys: string[]
): string {
  if (!stats) return "000";
  for (const key of keys) {
    const val = stats[key];
    if (val !== undefined && val !== null && String(val).trim() !== "") {
      return String(val);
    }
  }
  return "000";
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Failed to read image file"));
    reader.readAsDataURL(file);
  });
}

async function prepareImagePayload(file: File): Promise<{
  fileName: string;
  contentType: "image/jpeg" | "image/png" | "image/webp" | "image/gif";
  dataUrl: string;
}> {
  if (file.type === "image/gif" || file.size <= 250 * 1024) {
    const contentType =
      file.type === "image/png" ||
      file.type === "image/webp" ||
      file.type === "image/gif"
        ? file.type
        : "image/jpeg";
    return {
      fileName: file.name,
      contentType,
      dataUrl: await readFileAsDataUrl(file),
    };
  }

  const rawUrl = await readFileAsDataUrl(file);
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 900;
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const width = Math.max(1, Math.round(img.width * scale));
      const height = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve({
          fileName: file.name,
          contentType: file.type === "image/png" ? "image/png" : "image/jpeg",
          dataUrl: rawUrl,
        });
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      const outputType = file.type === "image/png" ? "image/png" : "image/jpeg";
      const dataUrl = canvas.toDataURL(
        outputType,
        outputType === "image/jpeg" ? 0.85 : undefined
      );
      resolve({
        fileName: file.name,
        contentType: outputType,
        dataUrl,
      });
    };
    img.onerror = () => reject(new Error("Invalid image file"));
    img.src = rawUrl;
  });
}

function statusBadgeVariant(status: PlayerStatus) {
  switch (status) {
    case "SOLD":
      return "sold" as const;
    case "UNSOLD":
      return "unsold" as const;
    case "IN_AUCTION":
      return "active" as const;
    case "AVAILABLE":
    default:
      return "neutral" as const;
  }
}

export function PlayersPage() {
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | PlayerStatus>("ALL");
  const [minPrice, setMinPrice] = useState("");
  const [maxPrice, setMaxPrice] = useState("");

  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingPlayer, setEditingPlayer] = useState<Player | null>(null);
  const [detailPlayerId, setDetailPlayerId] = useState<string | null>(null);
  const [deletingPlayer, setDeletingPlayer] = useState<Player | null>(null);
  const [bulkModalOpen, setBulkModalOpen] = useState(false);
  const [bulkRows, setBulkRows] = useState<BulkPlayerRow[]>([]);
  const [formLeagueId, setFormLeagueId] = useState<string>("");
  const [bulkLeagueId, setBulkLeagueId] = useState<string>("");
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);

  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { activeLeague, activeLeagueId, leagues, setActiveLeagueId } = useLeague();

  const isAdmin =
    user?.role === "ADMIN" ||
    activeLeague?.createdBy === user?.id ||
    leagues.some((l) => l.createdBy === user?.id);

  const playersQuery = useQuery({
    queryKey: ["players", activeLeagueId],
    queryFn: () =>
      api.get<{
        players: Player[];
        summary: { total: number } & Record<PlayerStatus, number>;
      }>(`/leagues/${activeLeagueId}/players`),
    enabled: Boolean(activeLeagueId),
  });

  const detailQuery = useQuery({
    queryKey: ["player-detail", activeLeagueId, detailPlayerId],
    queryFn: () =>
      api.get<PlayerDetailResponse>(
        `/leagues/${activeLeagueId}/players/${detailPlayerId}`
      ),
    enabled: Boolean(activeLeagueId && detailPlayerId),
  });

  const players = useMemo(() => playersQuery.data?.players ?? [], [playersQuery.data]);
  const summary = playersQuery.data?.summary;

  const uniqueRoles = useMemo(() => {
    const set = new Set<string>(["Batsman", "Bowler", "All-Rounder", "Wicket-Keeper"]);
    for (const p of players) {
      if (p.role) set.add(p.role);
    }
    return Array.from(set);
  }, [players]);

  const filteredPlayers = useMemo(() => {
    const q = search.trim().toLowerCase();
    const minVal = minPrice.trim() ? Number(minPrice) : null;
    const maxVal = maxPrice.trim() ? Number(maxPrice) : null;

    return players.filter((p) => {
      if (statusFilter !== "ALL" && p.status !== statusFilter) return false;
      if (
        roleFilter !== "ALL" &&
        p.role.toLowerCase() !== roleFilter.toLowerCase()
      ) {
        return false;
      }
      if (minVal !== null && !Number.isNaN(minVal) && p.basePrice < minVal) {
        return false;
      }
      if (maxVal !== null && !Number.isNaN(maxVal) && p.basePrice > maxVal) {
        return false;
      }
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.role.toLowerCase().includes(q) ||
        (p.category ?? "").toLowerCase().includes(q)
      );
    });
  }, [players, search, roleFilter, statusFilter, minPrice, maxPrice]);

  const form = useForm<PlayerFormValues>({
    resolver: zodResolver(playerFormSchema),
    defaultValues: {
      name: "",
      role: "Batsman",
      category: "",
      basePrice: 50000,
      imageUrl: "",
      matches: "",
      runs: "",
      battingAvg: "",
      strikeRate: "",
      wickets: "",
      economy: "",
    },
  });

  const openCreateModal = () => {
    setEditingPlayer(null);
    setFormLeagueId(activeLeagueId ?? leagues[0]?.id ?? "");
    form.reset({
      name: "",
      role: "Batsman",
      category: "",
      basePrice: 50000,
      imageUrl: "",
      matches: "",
      runs: "",
      battingAvg: "",
      strikeRate: "",
      wickets: "",
      economy: "",
    });
    setFormModalOpen(true);
  };

  const openEditModal = (player: Player) => {
    setEditingPlayer(player);
    setFormLeagueId(player.leagueId || activeLeagueId || leagues[0]?.id || "");
    const stats = player.statistics ?? {};
    form.reset({
      name: player.name,
      role: player.role,
      category: player.category ?? "",
      basePrice: player.basePrice,
      imageUrl: player.imageUrl ?? "",
      matches: stats.matches !== undefined ? String(stats.matches) : "",
      runs: stats.runs !== undefined ? String(stats.runs) : "",
      battingAvg: stats.battingAvg !== undefined ? String(stats.battingAvg) : "",
      strikeRate: stats.strikeRate !== undefined ? String(stats.strikeRate) : "",
      wickets: stats.wickets !== undefined ? String(stats.wickets) : "",
      economy: stats.economy !== undefined ? String(stats.economy) : "",
    });
    setFormModalOpen(true);
  };

  const saveMutation = useMutation({
    mutationFn: async (values: PlayerFormValues) => {
      const targetLeagueId = editingPlayer
        ? editingPlayer.leagueId || activeLeagueId
        : formLeagueId || activeLeagueId;
      if (!targetLeagueId) {
        throw new Error("Please select a league");
      }
      const statsEntries = Object.entries({
        matches: values.matches,
        runs: values.runs,
        battingAvg: values.battingAvg,
        strikeRate: values.strikeRate,
        wickets: values.wickets,
        economy: values.economy,
      }).filter(([, val]) => val !== undefined && val !== "");

      const statistics =
        statsEntries.length > 0 ? Object.fromEntries(statsEntries) : undefined;

      const payload = {
        name: values.name,
        role: values.role,
        category: values.category || undefined,
        basePrice: values.basePrice,
        imageUrl: values.imageUrl || "",
        statistics,
      };

      if (editingPlayer) {
        return {
          targetLeagueId,
          result: await api.patch(
            `/leagues/${targetLeagueId}/players/${editingPlayer.id}`,
            payload
          ),
        };
      }
      return {
        targetLeagueId,
        result: await api.post(`/leagues/${targetLeagueId}/players`, payload),
      };
    },
    onSuccess: async ({ targetLeagueId }) => {
      if (targetLeagueId && targetLeagueId !== activeLeagueId) {
        setActiveLeagueId(targetLeagueId);
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["players", targetLeagueId] }),
        queryClient.invalidateQueries({ queryKey: ["leagues"] }),
      ]);
      const targetLeague = leagues.find((l) => l.id === targetLeagueId);
      toast.success(
        editingPlayer
          ? "Player updated"
          : `Player registered in ${targetLeague?.name ?? "league"}`
      );
      setFormModalOpen(false);
    },
    onError: (err) => {
      toast.error(err instanceof ApiError ? err.message : "Failed to save player");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (playerId: string) =>
      api.delete(`/leagues/${activeLeagueId}/players/${playerId}`),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["players", activeLeagueId] });
      toast.success("Player removed");
      setDeletingPlayer(null);
    },
    onError: (err) => {
      toast.error(err instanceof ApiError ? err.message : "Failed to delete player");
    },
  });

  const bulkMutation = useMutation({
    mutationFn: async (rows: BulkPlayerRow[]) => {
      const targetLeagueId = bulkLeagueId || activeLeagueId;
      if (!targetLeagueId) {
        throw new Error("Please select a league");
      }
      const res = await api.post(`/leagues/${targetLeagueId}/players/bulk`, {
        players: rows,
      });
      return { targetLeagueId, res };
    },
    onSuccess: async ({ targetLeagueId }) => {
      if (targetLeagueId && targetLeagueId !== activeLeagueId) {
        setActiveLeagueId(targetLeagueId);
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["players", targetLeagueId] }),
        queryClient.invalidateQueries({ queryKey: ["leagues"] }),
      ]);
      const targetLeague = leagues.find((l) => l.id === targetLeagueId);
      toast.success(
        `Imported ${bulkRows.length} players into ${targetLeague?.name ?? "league"}`
      );
      setBulkRows([]);
      setBulkModalOpen(false);
    },
    onError: (err) => {
      toast.error(err instanceof ApiError ? err.message : "Bulk import failed");
    },
  });

  const handlePhotoUpload = async (file: File) => {
    const targetLeagueId = editingPlayer
      ? editingPlayer.leagueId || activeLeagueId
      : formLeagueId || activeLeagueId;
    if (!targetLeagueId) {
      toast.error("Please select a league before uploading a photo");
      return;
    }
    setIsUploadingPhoto(true);
    try {
      const prepared = await prepareImagePayload(file);
      const res = await api.post<{ url: string; path: string }>(
        `/leagues/${targetLeagueId}/players/photo`,
        prepared
      );
      form.setValue("imageUrl", res.url, { shouldValidate: true, shouldDirty: true });
      toast.success("Player photo uploaded");
    } catch (err) {
      toast.error(
        err instanceof ApiError
          ? err.message
          : err instanceof Error
          ? err.message
          : "Photo upload failed"
      );
    } finally {
      setIsUploadingPhoto(false);
    }
  };

  const handleBulkFile = async (file: File) => {
    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: "array" });
      const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
      const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(firstSheet);

      const parsed: BulkPlayerRow[] = [];
      for (const row of rawRows) {
        const name = String(row.name ?? row.Name ?? "").trim();
        const role = String(row.role ?? row.Role ?? "Batsman").trim();
        const category = String(row.category ?? row.Category ?? "").trim();
        const basePrice = Number(row.basePrice ?? row.base_price ?? row.BasePrice ?? 0);

        if (!name || Number.isNaN(basePrice) || basePrice < 0) continue;

        const statistics: Record<string, string | number> = {};
        if (row.matches ?? row.Matches) statistics.matches = Number(row.matches ?? row.Matches);
        if (row.runs ?? row.Runs) statistics.runs = Number(row.runs ?? row.Runs);
        if (row.wickets ?? row.Wickets) statistics.wickets = Number(row.wickets ?? row.Wickets);

        parsed.push({
          name,
          role: role || "Batsman",
          category: category || undefined,
          basePrice: Math.round(basePrice),
          statistics: Object.keys(statistics).length > 0 ? statistics : undefined,
        });
      }

      if (parsed.length === 0) {
        toast.error("No valid player rows found in file");
        return;
      }

      setBulkRows(parsed);
    } catch {
      toast.error("Unable to parse spreadsheet file");
    }
  };

  const downloadSampleTemplate = () => {
    const csv =
      "name,role,category,basePrice,matches,runs,wickets\nVirat Kohli,Batsman,Marquee,200000,120,4500,4\nJasprit Bumrah,Bowler,Marquee,200000,95,80,145\n";
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "khelpalat-players-template.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  const detailPlayer = detailQuery.data?.player;

  return (
    <AppShell
      title="Players"
      subtitle={
        activeLeague
          ? `Player registration pool for ${activeLeague.name}`
          : "Select a league to manage players"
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
            <Button
              variant="outline"
              onClick={() => {
                setBulkLeagueId(activeLeagueId ?? leagues[0]?.id ?? "");
                setBulkModalOpen(true);
              }}
            >
              <Upload className="h-4 w-4" />
              <span className="hidden sm:inline">Bulk Import</span>
            </Button>
            <Button onClick={openCreateModal}>
              <Plus className="h-4 w-4" />
              Add Player
            </Button>
          </div>
        ) : undefined
      }
    >
      {!activeLeagueId ? (
        <EmptyState
          icon={<Users className="h-5 w-5" />}
          title="No active league selected"
          description="Create or select a league first to register and manage players."
          action={
            <Link to="/leagues">
              <Button variant="secondary">Go to Leagues</Button>
            </Link>
          }
        />
      ) : (
        <>
          {/* Summary Pills */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {(
              [
                { label: "Total", value: summary?.total ?? players.length },
                { label: "Available", value: summary?.AVAILABLE ?? 0 },
                { label: "In Auction", value: summary?.IN_AUCTION ?? 0 },
                { label: "Sold", value: summary?.SOLD ?? 0 },
                { label: "Unsold", value: summary?.UNSOLD ?? 0 },
              ] as const
            ).map((item) => (
              <Card key={item.label} padding="sm">
                <div className="text-[11px] font-medium uppercase tracking-[0.05em] text-kp-text-muted">
                  {item.label}
                </div>
                <div className="mt-1 text-xl font-bold text-kp-text tabular-nums">
                  {item.value}
                </div>
              </Card>
            ))}
          </div>

          {/* Filters */}
          <div className="grid gap-3 md:grid-cols-5">
            <div className="md:col-span-2">
              <Input
                placeholder="Search name, role, or category..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                leftIcon={<Search className="h-4 w-4" />}
              />
            </div>

            <select
              aria-label="Filter by role"
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="h-10 rounded-lg border border-kp-border bg-kp-surface-muted px-3 text-[13px] text-kp-text"
            >
              <option value="ALL">All Roles</option>
              {uniqueRoles.map((role) => (
                <option key={role} value={role}>
                  {role}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as "ALL" | PlayerStatus)
              }
              className="h-10 rounded-lg border border-kp-border bg-kp-surface-muted px-3 text-[13px] text-kp-text"
            >
              <option value="ALL">All Statuses</option>
              <option value="AVAILABLE">AVAILABLE</option>
              <option value="IN_AUCTION">IN_AUCTION</option>
              <option value="SOLD">SOLD</option>
              <option value="UNSOLD">UNSOLD</option>
            </select>

            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                placeholder="Min ₹"
                value={minPrice}
                onChange={(e) => setMinPrice(e.target.value)}
                className="h-10 w-full rounded-lg border border-kp-border bg-kp-surface-muted px-2.5 text-xs text-kp-text placeholder:text-kp-text-muted"
              />
              <input
                type="number"
                placeholder="Max ₹"
                value={maxPrice}
                onChange={(e) => setMaxPrice(e.target.value)}
                className="h-10 w-full rounded-lg border border-kp-border bg-kp-surface-muted px-2.5 text-xs text-kp-text placeholder:text-kp-text-muted"
              />
            </div>
          </div>

          {/* Player Table */}
          {playersQuery.isLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-14 w-full" />
            </div>
          ) : filteredPlayers.length === 0 ? (
            <EmptyState
              icon={<Users className="h-5 w-5" />}
              title={players.length === 0 ? "No players registered" : "No matching players"}
              description={
                players.length === 0
                  ? "Register players individually or import a spreadsheet to build your auction pool."
                  : "Adjust your search or filter criteria."
              }
              action={
                players.length === 0 && isAdmin ? (
                  <Button onClick={openCreateModal}>
                    <Plus className="h-4 w-4" />
                    Add Player
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <TableContainer>
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead>Player</TableHead>
                    <TableHead>Role</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead align="right">Matches</TableHead>
                    <TableHead align="right">Runs</TableHead>
                    <TableHead align="right">Wickets</TableHead>
                    <TableHead align="right">Base Price</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead align="right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredPlayers.map((player) => (
                    <TableRow key={player.id}>
                      <TableCell>
                        <div className="flex items-center gap-3">
                          {player.imageUrl ? (
                            <img
                              src={player.imageUrl}
                              alt={player.name}
                              className="h-8 w-8 rounded-full border border-kp-border object-cover"
                            />
                          ) : (
                            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-kp-border-strong bg-kp-surface-elevated text-[11px] font-bold">
                              {getInitials(player.name)}
                            </div>
                          )}
                          <div>
                            <button
                              type="button"
                              onClick={() => setDetailPlayerId(player.id)}
                              className="font-semibold text-kp-text hover:underline underline-offset-4 text-left"
                            >
                              {player.name}
                            </button>
                            {player.soldToTeam && (
                              <p className="text-[11px] text-kp-emerald">
                                Sold to {player.soldToTeam.name} (
                                {formatCompactCurrency(player.soldPrice)})
                              </p>
                            )}
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="text-kp-text-secondary">
                        {player.role}
                      </TableCell>
                      <TableCell className="text-kp-text-muted">
                        {player.category || "—"}
                      </TableCell>
                      <TableCell numeric>
                        {formatStat(player.statistics, ["matches"])}
                      </TableCell>
                      <TableCell numeric>
                        {formatStat(player.statistics, ["runs"])}
                      </TableCell>
                      <TableCell numeric>
                        {formatStat(player.statistics, ["wickets"])}
                      </TableCell>
                      <TableCell numeric className="font-medium">
                        {formatCompactCurrency(player.basePrice)}
                      </TableCell>
                      <TableCell>
                        <Badge variant={statusBadgeVariant(player.status)}>
                          {player.status}
                        </Badge>
                      </TableCell>
                      <TableCell numeric>
                        <div className="inline-flex items-center gap-1">
                          <Button
                            size="icon"
                            variant="ghost"
                            onClick={() => setDetailPlayerId(player.id)}
                            aria-label={`View ${player.name}`}
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </Button>
                          {isAdmin && (
                            <>
                              <Button
                                size="icon"
                                variant="ghost"
                                onClick={() => openEditModal(player)}
                                aria-label={`Edit ${player.name}`}
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                size="icon"
                                variant="ghost"
                                disabled={
                                  player.status === "SOLD" ||
                                  player.status === "IN_AUCTION"
                                }
                                onClick={() => setDeletingPlayer(player)}
                                aria-label={`Delete ${player.name}`}
                              >
                                <Trash2 className="h-3.5 w-3.5 text-kp-red" />
                              </Button>
                            </>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </>
      )}

      {/* Add / Edit Player Modal */}
      <Dialog
        open={formModalOpen}
        onClose={() => setFormModalOpen(false)}
        title={editingPlayer ? "Edit player" : "Register player"}
        description="Configure player profile, base price, and cricket statistics."
        maxWidthClass="max-w-xl"
      >
        <form
          onSubmit={form.handleSubmit((vals) => saveMutation.mutate(vals))}
          className="space-y-4"
          noValidate
        >
          {!editingPlayer ? (
            <div>
              <label
                htmlFor="player-league-select"
                className="mb-1.5 block text-xs font-medium text-kp-text-secondary"
              >
                League (player belongs to this league)
              </label>
              <select
                id="player-league-select"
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

          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Player name"
              placeholder="e.g., Rohit Sharma"
              error={form.formState.errors.name?.message}
              {...form.register("name")}
            />
            <Input
              label="Playing role"
              placeholder="Batsman / Bowler / All-Rounder"
              error={form.formState.errors.role?.message}
              {...form.register("role")}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Category (optional)"
              placeholder="Marquee / Tier A / Uncapped"
              error={form.formState.errors.category?.message}
              {...form.register("category")}
            />
            <Input
              label="Base price (₹)"
              type="number"
              error={form.formState.errors.basePrice?.message}
              {...form.register("basePrice")}
            />
          </div>

          <div className="rounded-xl border border-kp-border bg-kp-surface-muted p-3.5">
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-kp-text-secondary">
                Player Photo (uploads to Supabase Storage)
              </span>
              {form.watch("imageUrl") && (
                <button
                  type="button"
                  onClick={() =>
                    form.setValue("imageUrl", "", {
                      shouldValidate: true,
                      shouldDirty: true,
                    })
                  }
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-kp-red hover:underline"
                >
                  <X className="h-3 w-3" />
                  Remove
                </button>
              )}
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              {form.watch("imageUrl") ? (
                <img
                  src={form.watch("imageUrl")}
                  alt={form.watch("name") || "Player preview"}
                  className="h-16 w-16 shrink-0 rounded-xl border border-kp-border-strong object-cover"
                />
              ) : (
                <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl border border-dashed border-kp-border-strong bg-kp-surface text-xs font-bold text-kp-text-muted">
                  {form.watch("name") ? getInitials(form.watch("name")) : <Camera className="h-5 w-5" />}
                </div>
              )}

              <div className="flex-1 space-y-2">
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-kp-border-strong bg-kp-surface px-3 py-2 text-xs font-semibold text-kp-text transition-colors hover:bg-kp-surface-hover">
                  {isUploadingPhoto ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Uploading photo...
                    </>
                  ) : (
                    <>
                      <Camera className="h-3.5 w-3.5" />
                      {form.watch("imageUrl") ? "Change Photo" : "Choose Photo"}
                    </>
                  )}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    disabled={isUploadingPhoto}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = "";
                      if (file) void handlePhotoUpload(file);
                    }}
                    className="hidden"
                  />
                </label>
                <Input
                  placeholder="Or paste photo URL (https://...)"
                  error={form.formState.errors.imageUrl?.message}
                  {...form.register("imageUrl")}
                />
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-kp-border bg-kp-surface-muted p-3.5">
            <p className="mb-2.5 text-xs font-semibold uppercase tracking-[0.06em] text-kp-text-muted">
              Optional Statistics (blank displays 000)
            </p>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <Input label="Matches" placeholder="000" {...form.register("matches")} />
              <Input label="Runs" placeholder="000" {...form.register("runs")} />
              <Input label="Batting Avg" placeholder="000" {...form.register("battingAvg")} />
              <Input label="Strike Rate" placeholder="000" {...form.register("strikeRate")} />
              <Input label="Wickets" placeholder="000" {...form.register("wickets")} />
              <Input label="Economy" placeholder="000" {...form.register("economy")} />
            </div>
          </div>

          <div className="flex justify-end gap-2.5 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setFormModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isUploadingPhoto}
              loading={saveMutation.isPending}
            >
              {editingPlayer ? "Save changes" : "Register player"}
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Player Details Modal */}
      <Dialog
        open={Boolean(detailPlayerId)}
        onClose={() => setDetailPlayerId(null)}
        title={detailPlayer?.name ?? "Player Profile"}
        description={
          detailPlayer
            ? `${detailPlayer.role}${
                detailPlayer.category ? ` · ${detailPlayer.category}` : ""
              }`
            : undefined
        }
        maxWidthClass="max-w-xl"
      >
        {detailQuery.isLoading || !detailPlayer ? (
          <div className="space-y-3">
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-24 w-full" />
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center justify-between rounded-xl border border-kp-border bg-kp-surface-muted p-4">
              <div>
                <div className="text-xs text-kp-text-muted">Base Price</div>
                <div className="text-lg font-bold tabular-nums">
                  {formatCurrency(detailPlayer.basePrice)}
                </div>
              </div>
              {detailPlayer.soldToTeam ? (
                <div className="text-right">
                  <div className="text-xs text-kp-emerald">
                    Acquired by {detailPlayer.soldToTeam.name}
                  </div>
                  <div className="text-lg font-bold text-kp-emerald tabular-nums">
                    {formatCurrency(detailPlayer.soldPrice)}
                  </div>
                </div>
              ) : (
                <Badge variant={statusBadgeVariant(detailPlayer.status)}>
                  {detailPlayer.status}
                </Badge>
              )}
            </div>

            <div className="grid grid-cols-3 gap-3">
              {[
                { label: "Matches", keys: ["matches"] },
                { label: "Runs", keys: ["runs"] },
                { label: "Batting Avg", keys: ["battingAvg", "average"] },
                { label: "Strike Rate", keys: ["strikeRate"] },
                { label: "Wickets", keys: ["wickets"] },
                { label: "Economy", keys: ["economy"] },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-lg border border-kp-border bg-kp-surface p-3"
                >
                  <div className="text-[11px] text-kp-text-muted">{stat.label}</div>
                  <div className="mt-1 text-base font-bold tabular-nums">
                    {formatStat(detailPlayer.statistics, stat.keys)}
                  </div>
                </div>
              ))}
            </div>

            {detailPlayer.auctionLots && detailPlayer.auctionLots.length > 0 && (
              <div className="space-y-2">
                <h4 className="text-xs font-semibold uppercase tracking-[0.06em] text-kp-text-muted">
                  Auction History
                </h4>
                <div className="divide-y divide-kp-border rounded-lg border border-kp-border">
                  {detailPlayer.auctionLots.map((lot) => (
                    <div
                      key={lot.id}
                      className="flex items-center justify-between px-3 py-2 text-xs"
                    >
                      <span className="font-medium tabular-nums">
                        Lot #{lot.lotNumber}
                      </span>
                      <Badge variant="neutral">{lot.status}</Badge>
                      <span className="font-semibold tabular-nums">
                        {formatCurrency(lot.finalPrice ?? lot.currentBid)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </Dialog>

      {/* Bulk Import Modal */}
      <Dialog
        open={bulkModalOpen}
        onClose={() => setBulkModalOpen(false)}
        title="Bulk import players"
        description="Upload a CSV or XLSX spreadsheet with columns: name, role, category, basePrice, matches, runs, wickets."
        maxWidthClass="max-w-xl"
      >
        <div className="space-y-4">
          <div>
            <label
              htmlFor="bulk-player-league-select"
              className="mb-1.5 block text-xs font-medium text-kp-text-secondary"
            >
              Target League (imported players belong to this league)
            </label>
            <select
              id="bulk-player-league-select"
              value={bulkLeagueId}
              onChange={(e) => setBulkLeagueId(e.target.value)}
              className="h-10 w-full rounded-lg border border-kp-border-strong bg-kp-surface-muted px-3 text-[13px] font-medium text-kp-text"
            >
              {leagues.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                  {l.season ? ` · ${l.season}` : ""}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-kp-border bg-kp-surface-muted p-3">
            <input
              type="file"
              accept=".csv,.xlsx,.xls"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleBulkFile(file);
              }}
              className="text-xs text-kp-text-secondary file:mr-3 file:rounded-md file:border file:border-kp-border-strong file:bg-kp-surface-elevated file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-kp-text"
            />
            <Button size="sm" variant="outline" onClick={downloadSampleTemplate}>
              <Download className="h-3.5 w-3.5" />
              Sample CSV
            </Button>
          </div>

          {bulkRows.length > 0 && (
            <div className="max-h-56 overflow-y-auto rounded-lg border border-kp-border">
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead>Name</TableHead>
                    <TableHead>Role</TableHead>
                    <TableHead align="right">Base Price</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {bulkRows.slice(0, 20).map((row, idx) => (
                    <TableRow key={`${row.name}-${idx}`}>
                      <TableCell className="font-medium">{row.name}</TableCell>
                      <TableCell className="text-kp-text-secondary">
                        {row.role}
                      </TableCell>
                      <TableCell numeric>
                        {formatCompactCurrency(row.basePrice)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}

          <div className="flex justify-end gap-2.5">
            <Button variant="outline" onClick={() => setBulkModalOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={bulkRows.length === 0}
              loading={bulkMutation.isPending}
              onClick={() => bulkMutation.mutate(bulkRows)}
            >
              Import {bulkRows.length > 0 ? `${bulkRows.length} Players` : ""}
            </Button>
          </div>
        </div>
      </Dialog>

      {/* Delete Confirmation */}
      <Dialog
        open={Boolean(deletingPlayer)}
        onClose={() => setDeletingPlayer(null)}
        title="Delete player?"
        description={`Remove "${deletingPlayer?.name ?? ""}" from the league pool?`}
      >
        <div className="flex justify-end gap-2.5">
          <Button variant="outline" onClick={() => setDeletingPlayer(null)}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            loading={deleteMutation.isPending}
            onClick={() => deletingPlayer && deleteMutation.mutate(deletingPlayer.id)}
          >
            Delete Player
          </Button>
        </div>
      </Dialog>
    </AppShell>
  );
}
