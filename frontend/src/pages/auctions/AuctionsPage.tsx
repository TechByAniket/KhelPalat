import { useMemo, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Gavel,
  Monitor,
  Play,
  Plus,
  Settings2,
  Trash2,
} from "lucide-react";
import { useForm } from "react-hook-form";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { z } from "zod";
import { BidIncrementConfigSection } from "@/components/auctions/BidIncrementConfigSection";
import { BiddingModeCards } from "@/components/auctions/BiddingModeCards";
import { AppShell } from "@/components/layout/AppShell";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { CurrencyAmount } from "@/components/ui/CurrencyAmount";
import { Dialog } from "@/components/ui/Dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input } from "@/components/ui/Input";
import { Skeleton } from "@/components/ui/Skeleton";
import { useAuth } from "@/context/AuthContext";
import { useLeague } from "@/context/LeagueContext";
import { DEFAULT_SLAB_MAX_BID_AMOUNT } from "@/lib/bidSlabs";
import { api, ApiError } from "@/services/api";
import type { Auction, BiddingMode } from "@/types";

const createAuctionSchema = z
  .object({
    name: z.string().trim().min(2, "Auction name must be at least 2 characters").max(120),
    biddingMode: z.enum(["TEAM_OWNER", "AUCTIONEER"]),
    bidIncrement: z.coerce
      .number()
      .int("Bid increment must be a whole number")
      .positive("Bid increment must be greater than 0"),
    useBidSlabs: z.boolean().default(false),
    maxBidAmount: z
      .union([z.coerce.number().int().positive(), z.literal("")])
      .optional(),
    timerSeconds: z.coerce.number().int().min(0).max(300),
    extensionSeconds: z.coerce.number().int().min(0).max(120),
    minSquadSize: z
      .union([z.coerce.number().int().min(1).max(50), z.literal("")])
      .optional(),
    maxSquadSize: z
      .union([z.coerce.number().int().min(1).max(50), z.literal("")])
      .optional(),
  })
  .refine(
    (d) =>
      !d.minSquadSize ||
      !d.maxSquadSize ||
      Number(d.maxSquadSize) >= Number(d.minSquadSize),
    {
      message: "Max squad size must be >= min squad size",
      path: ["maxSquadSize"],
    }
  );

type CreateAuctionValues = z.infer<typeof createAuctionSchema>;

export function AuctionsPage() {
  const [createOpen, setCreateOpen] = useState(false);
  const [deletingAuction, setDeletingAuction] = useState<Auction | null>(null);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { activeLeague, activeLeagueId } = useLeague();

  const isAdmin = user?.role === "ADMIN" || activeLeague?.createdBy === user?.id;

  const auctionsQuery = useQuery({
    queryKey: ["auctions", activeLeagueId],
    queryFn: () =>
      api.get<{ auctions: Auction[] }>(`/leagues/${activeLeagueId}/auctions`),
    enabled: Boolean(activeLeagueId),
  });

  const auctions = useMemo(
    () => auctionsQuery.data?.auctions ?? [],
    [auctionsQuery.data]
  );

  const form = useForm<CreateAuctionValues>({
    resolver: zodResolver(createAuctionSchema),
    defaultValues: {
      name: "",
      biddingMode: "TEAM_OWNER",
      bidIncrement: 100000,
      useBidSlabs: false,
      maxBidAmount: DEFAULT_SLAB_MAX_BID_AMOUNT,
      timerSeconds: 0,
      extensionSeconds: 0,
      minSquadSize: "",
      maxSquadSize: 15,
    },
  });

  const selectedMode = form.watch("biddingMode") as BiddingMode;
  const useBidSlabs = form.watch("useBidSlabs");

  const createMutation = useMutation({
    mutationFn: (values: CreateAuctionValues) =>
      api.post<{ auction: Auction }>(`/leagues/${activeLeagueId}/auctions`, {
        name: values.name,
        biddingMode: values.biddingMode,
        bidIncrement: values.bidIncrement,
        useBidSlabs: values.useBidSlabs,
        maxBidAmount: values.useBidSlabs
          ? values.maxBidAmount
            ? Number(values.maxBidAmount)
            : DEFAULT_SLAB_MAX_BID_AMOUNT
          : null,
        timerSeconds: values.timerSeconds,
        extensionSeconds: values.extensionSeconds,
        minSquadSize: values.minSquadSize ? Number(values.minSquadSize) : undefined,
        maxSquadSize: values.maxSquadSize ? Number(values.maxSquadSize) : undefined,
      }),
    onSuccess: async (data) => {
      await queryClient.invalidateQueries({ queryKey: ["auctions", activeLeagueId] });
      toast.success(`Auction "${data.auction.name}" created`);
      setCreateOpen(false);
      form.reset();
      navigate(`/auctions/${data.auction.id}/config`);
    },
    onError: (err) => {
      toast.error(err instanceof ApiError ? err.message : "Failed to create auction");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (auctionId: string) =>
      api.delete(`/leagues/${activeLeagueId}/auctions/${auctionId}`),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["auctions", activeLeagueId] });
      toast.success("Auction deleted");
      setDeletingAuction(null);
    },
    onError: (err) => {
      toast.error(err instanceof ApiError ? err.message : "Failed to delete auction");
    },
  });

  return (
    <AppShell
      title="Auctions"
      subtitle={
        activeLeague
          ? `Configure auctions and launch live rooms for ${activeLeague.name}`
          : "Select a league to manage auctions"
      }
      actions={
        isAdmin && activeLeagueId ? (
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" />
            Create Auction
          </Button>
        ) : undefined
      }
    >
      {!activeLeagueId ? (
        <EmptyState
          icon={<Gavel className="h-5 w-5" />}
          title="No active league selected"
          description="Create or select a league first to configure and run auctions."
          action={
            <Link to="/leagues">
              <Button variant="secondary">Go to Leagues</Button>
            </Link>
          }
        />
      ) : auctionsQuery.isLoading ? (
        <div className="grid gap-4 md:grid-cols-2">
          <Skeleton className="h-48 w-full" />
          <Skeleton className="h-48 w-full" />
        </div>
      ) : auctions.length === 0 ? (
        <EmptyState
          icon={<Gavel className="h-5 w-5" />}
          title="No auctions configured"
          description="Create an auction, choose Team Owner or Auctioneer bidding mode, and queue your players."
          action={
            isAdmin ? (
              <Button onClick={() => setCreateOpen(true)}>
                <Plus className="h-4 w-4" />
                Create Auction
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {auctions.map((auction) => (
            <Card key={auction.id} className="flex flex-col justify-between gap-4">
              <div>
                <CardHeader className="mb-3">
                  <div>
                    <CardTitle className="text-[16px]">{auction.name}</CardTitle>
                    <CardDescription className="mt-1">
                      {auction.biddingMode === "TEAM_OWNER"
                        ? "Option A · Team Owner Bidding"
                        : "Option B · Auctioneer-Controlled Bidding"}
                    </CardDescription>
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
                </CardHeader>

                <div className="grid grid-cols-3 gap-2.5 rounded-xl border border-kp-border bg-kp-surface-muted p-3 text-xs">
                  <div>
                    <div className="text-[11px] text-kp-text-muted">Increment</div>
                    <div className="mt-0.5 font-semibold tabular-nums">
                      {auction.useBidSlabs ? (
                        <span className="inline-flex items-center gap-1">
                          <span>Slabs · Max</span>
                          <CurrencyAmount
                            amount={auction.maxBidAmount ?? DEFAULT_SLAB_MAX_BID_AMOUNT}
                            compact
                          />
                        </span>
                      ) : (
                        <CurrencyAmount amount={auction.bidIncrement} compact />
                      )}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-kp-text-muted">Timer / Ext</div>
                    <div className="mt-0.5 font-semibold tabular-nums">
                      {auction.timerSeconds === 0
                        ? "Unlimited"
                        : `${auction.timerSeconds}s / +${auction.extensionSeconds}s`}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-kp-text-muted">Queued Lots</div>
                    <div className="mt-0.5 font-semibold tabular-nums">
                      {auction._count?.lots ?? 0}
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-kp-border pt-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Link to={`/auctions/${auction.id}/live`}>
                    <Button size="sm" variant={auction.status === "LIVE" ? "success" : "primary"}>
                      <Play className="h-3.5 w-3.5" />
                      Live Room
                    </Button>
                  </Link>
                  <Link to={`/auctions/${auction.id}/display`}>
                    <Button size="sm" variant="outline">
                      <Monitor className="h-3.5 w-3.5" />
                      Display
                    </Button>
                  </Link>
                  {isAdmin && (
                    <Link to={`/auctions/${auction.id}/config`}>
                      <Button size="sm" variant="secondary">
                        <Settings2 className="h-3.5 w-3.5" />
                        Configure
                      </Button>
                    </Link>
                  )}
                </div>

                {isAdmin && auction.status !== "LIVE" && (
                  <Button
                    size="icon"
                    variant="ghost"
                    onClick={() => setDeletingAuction(auction)}
                    aria-label={`Delete ${auction.name}`}
                  >
                    <Trash2 className="h-3.5 w-3.5 text-kp-red" />
                  </Button>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Create Auction Modal */}
      <Dialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create & configure auction"
        description={`League: ${activeLeague?.name ?? ""}`}
        maxWidthClass="max-w-2xl"
      >
        <form
          onSubmit={form.handleSubmit((vals) => createMutation.mutate(vals))}
          className="space-y-5"
          noValidate
        >
          <Input
            label="Auction name"
            placeholder="e.g., Season 2026 Mega Auction"
            error={form.formState.errors.name?.message}
            {...form.register("name")}
          />

          <BiddingModeCards
            value={selectedMode}
            onChange={(mode) =>
              form.setValue("biddingMode", mode, { shouldValidate: true })
            }
          />

          <BidIncrementConfigSection
            useBidSlabs={useBidSlabs}
            onToggleSlabs={(enabled) => {
              form.setValue("useBidSlabs", enabled, { shouldValidate: true });
              if (enabled) {
                form.setValue("bidIncrement", 100000, { shouldValidate: true });
                if (!form.getValues("maxBidAmount")) {
                  form.setValue("maxBidAmount", DEFAULT_SLAB_MAX_BID_AMOUNT, {
                    shouldValidate: true,
                  });
                }
              }
            }}
            bidIncrementProps={form.register("bidIncrement")}
            maxBidProps={form.register("maxBidAmount")}
            maxBidValue={Number(form.watch("maxBidAmount")) || DEFAULT_SLAB_MAX_BID_AMOUNT}
            bidIncrementError={form.formState.errors.bidIncrement?.message}
            maxBidError={form.formState.errors.maxBidAmount?.message}
          />

          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Countdown (s, 0 = unlimited)"
              type="number"
              error={form.formState.errors.timerSeconds?.message}
              {...form.register("timerSeconds")}
            />
            <Input
              label="Extension (seconds)"
              type="number"
              error={form.formState.errors.extensionSeconds?.message}
              {...form.register("extensionSeconds")}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Min squad size (optional)"
              type="number"
              placeholder="e.g., 11"
              error={form.formState.errors.minSquadSize?.message}
              {...form.register("minSquadSize")}
            />
            <Input
              label="Max squad size (optional)"
              type="number"
              placeholder="e.g., 15"
              error={form.formState.errors.maxSquadSize?.message}
              {...form.register("maxSquadSize")}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-kp-border bg-kp-surface-muted px-3.5 py-2.5 text-xs">
            <span className="text-kp-text-secondary">Selected Mode:</span>
            <Badge variant={selectedMode === "TEAM_OWNER" ? "live" : "active"}>
              {selectedMode === "TEAM_OWNER"
                ? "Option A – Team Owner Bidding"
                : "Option B – Auctioneer-Controlled Bidding"}
            </Badge>
          </div>

          <div className="flex justify-end gap-2.5">
            <Button
              type="button"
              variant="outline"
              onClick={() => setCreateOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" loading={createMutation.isPending}>
              Create & Configure Queue
            </Button>
          </div>
        </form>
      </Dialog>

      <Dialog
        open={Boolean(deletingAuction)}
        onClose={() => setDeletingAuction(null)}
        title="Delete auction?"
        description={`Delete "${deletingAuction?.name ?? ""}" and its queued lots?`}
      >
        <div className="flex justify-end gap-2.5">
          <Button variant="outline" onClick={() => setDeletingAuction(null)}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            loading={deleteMutation.isPending}
            onClick={() =>
              deletingAuction && deleteMutation.mutate(deletingAuction.id)
            }
          >
            Delete Auction
          </Button>
        </div>
      </Dialog>
    </AppShell>
  );
}
