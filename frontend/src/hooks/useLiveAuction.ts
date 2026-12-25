import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuth } from "@/context/AuthContext";
import { api, ApiError } from "@/services/api";
import { createAuctionSocket } from "@/services/socket";
import type { BidPlacedResult, ConnectionStatus, LiveAuctionState } from "@/types";

interface FinalizedPayload {
  auctionId: string;
  lotId: string;
  playerId: string;
  winningTeamId?: string | null;
  finalPrice?: number | null;
}

export interface LotOutcomeBanner {
  lotId?: string;
  outcome: "SOLD" | "UNSOLD";
  playerName: string;
  playerRole?: string;
  playerImageUrl?: string | null;
  teamName?: string;
  teamShortName?: string | null;
  teamLogoUrl?: string | null;
  finalPrice?: number | null;
}

export function useLiveAuction(leagueId: string | null, auctionId: string) {
  const { token } = useAuth();
  const queryClient = useQueryClient();

  const [liveState, setLiveState] = useState<LiveAuctionState | null>(null);
  const [connectionStatus, setConnectionStatus] =
    useState<ConnectionStatus>("CONNECTING");
  const [serverOffsetMs, setServerOffsetMs] = useState(0);
  const [remainingSeconds, setRemainingSeconds] = useState<number>(0);
  const [bidPulseKey, setBidPulseKey] = useState(0);
  const [outcomeBanner, setOutcomeBanner] = useState<LotOutcomeBanner | null>(null);
  const [isMutating, setIsMutating] = useState(false);
  const [pendingAction, setPendingAction] = useState<string | null>(null);

  const socketRef = useRef<ReturnType<typeof createAuctionSocket> | null>(null);
  const latestStateRef = useRef<LiveAuctionState | null>(null);
  const mutatingRef = useRef(false);

  const applyServerState = useCallback((next: LiveAuctionState) => {
    const prev = latestStateRef.current;
    if (
      prev &&
      prev.serverTime === next.serverTime &&
      prev.auction.status === next.auction.status &&
      prev.auction.currentLotId === next.auction.currentLotId &&
      prev.auction.currentLot?.currentBid === next.auction.currentLot?.currentBid &&
      prev.auction.currentLot?.highestBidTeamId ===
        next.auction.currentLot?.highestBidTeamId
    ) {
      return;
    }

    latestStateRef.current = next;
    setLiveState(next);
    if (next.serverTime) {
      const parsedServer = Date.parse(next.serverTime);
      if (!Number.isNaN(parsedServer)) {
        setServerOffsetMs(parsedServer - Date.now());
      }
    }
  }, []);

  const applyBidDelta = useCallback((delta: BidPlacedResult) => {
    if (delta.serverTime) {
      const parsedServer = Date.parse(delta.serverTime);
      if (!Number.isNaN(parsedServer)) {
        setServerOffsetMs(parsedServer - Date.now());
      }
    }

    setLiveState((prev) => {
      if (!prev || prev.auction.id !== delta.auctionId) {
        return prev;
      }

      const patchLot = <T extends NonNullable<LiveAuctionState["auction"]["currentLot"]>>(
        lot: T
      ): T => {
        if (lot.id !== delta.lotId) return lot;
        const existingBids = lot.bids ?? [];
        return {
          ...lot,
          currentBid: delta.currentBid,
          highestBidTeamId: delta.highestBidTeamId,
          highestBidTeam: delta.highestBidTeam,
          deadlineAt: delta.deadlineAt ?? lot.deadlineAt,
          bids: [delta.bid, ...existingBids.filter((b) => b.id !== delta.bid.id)].slice(
            0,
            15
          ),
        };
      };

      const nextCurrentLot = prev.auction.currentLot
        ? patchLot(prev.auction.currentLot)
        : prev.auction.currentLot;
      const nextLots = prev.auction.lots?.map((l) =>
        l.id === delta.lotId ? patchLot(l) : l
      );

      const nextState: LiveAuctionState = {
        ...prev,
        serverTime: delta.serverTime || prev.serverTime,
        auction: {
          ...prev.auction,
          currentLot: nextCurrentLot,
          lots: nextLots,
        },
      };

      latestStateRef.current = nextState;
      return nextState;
    });

    setBidPulseKey((k) => k + 1);
  }, []);

  const initialQuery = useQuery({
    queryKey: ["live-auction-state", auctionId],
    queryFn: () => api.get<LiveAuctionState>(`/auctions/${auctionId}/state`),
    enabled: Boolean(auctionId),
  });

  const effectiveLeagueId = useMemo(
    () => liveState?.auction.leagueId ?? leagueId,
    [liveState?.auction.leagueId, leagueId]
  );

  useEffect(() => {
    if (initialQuery.data) {
      applyServerState(initialQuery.data);
    }
  }, [initialQuery.data, applyServerState]);

  // Countdown tick based on server-adjusted clock
  useEffect(() => {
    const lot = liveState?.auction.currentLot;
    const status = liveState?.auction.status;

    if (!lot || status === "COMPLETED" || status === "DRAFT") {
      setRemainingSeconds(0);
      return;
    }

    if (status === "PAUSED") {
      const pausedMs = lot.pausedRemainingMs ?? 0;
      setRemainingSeconds(Math.max(0, Math.ceil(pausedMs / 1000)));
      return;
    }

    const computeRemaining = () => {
      if (!lot.deadlineAt) return 0;
      const deadlineMs = Date.parse(lot.deadlineAt);
      if (Number.isNaN(deadlineMs)) return 0;
      const diffMs = deadlineMs - (Date.now() + serverOffsetMs);
      return Math.max(0, Math.ceil(diffMs / 1000));
    };

    setRemainingSeconds(computeRemaining());
    const interval = setInterval(() => {
      setRemainingSeconds(computeRemaining());
    }, 200);

    return () => clearInterval(interval);
  }, [
    liveState?.auction.status,
    liveState?.auction.currentLot,
    serverOffsetMs,
  ]);

  // Auto-clear outcome banner after 4.5s
  useEffect(() => {
    if (!outcomeBanner) return;
    const timer = setTimeout(() => setOutcomeBanner(null), 4500);
    return () => clearTimeout(timer);
  }, [outcomeBanner]);

  // Socket.IO lifecycle & room sync
  useEffect(() => {
    if (!auctionId || !token) {
      setConnectionStatus("OFFLINE");
      return;
    }

    setConnectionStatus("CONNECTING");
    const socket = createAuctionSocket(token);
    socketRef.current = socket;

    const joinRoom = () => {
      socket.emit(
        "auction:join",
        { auctionId, leagueId: leagueId ?? undefined },
        (ack: { success: boolean; data?: LiveAuctionState; error?: string }) => {
          if (ack?.success && ack.data) {
            applyServerState(ack.data);
          }
        }
      );
    };

    socket.on("connect", () => {
      setConnectionStatus("LIVE");
      joinRoom();
    });

    socket.on("disconnect", () => {
      setConnectionStatus("RECONNECTING");
    });

    socket.io.on("reconnect_attempt", () => {
      setConnectionStatus("RECONNECTING");
    });

    socket.io.on("reconnect_failed", () => {
      setConnectionStatus("OFFLINE");
    });

    socket.on("connect_error", () => {
      setConnectionStatus("OFFLINE");
    });

    socket.on("auction:state", (state: LiveAuctionState) => {
      applyServerState(state);
    });

    socket.on("auction:started", (state: LiveAuctionState) => {
      applyServerState(state);
      toast.success("Auction is now LIVE");
    });

    socket.on("auction:paused", (state: LiveAuctionState) => {
      applyServerState(state);
      toast.info("Auction paused");
    });

    socket.on("auction:resumed", (state: LiveAuctionState) => {
      applyServerState(state);
      toast.success("Auction resumed");
    });

    socket.on("bid:placed", (delta: BidPlacedResult) => {
      if (delta?.lotId && delta?.bid) {
        applyBidDelta(delta);
      } else {
        setBidPulseKey((k) => k + 1);
      }
    });

    socket.on(
      "auction:timer_updated",
      (payload: {
        auctionId: string;
        lotId?: string;
        deadlineAt?: string;
        serverTime?: string;
      }) => {
        if (payload.serverTime) {
          const parsedServer = Date.parse(payload.serverTime);
          if (!Number.isNaN(parsedServer)) {
            setServerOffsetMs(parsedServer - Date.now());
          }
        }
        if (payload.deadlineAt) {
          setLiveState((prev) => {
            if (!prev || prev.auction.id !== payload.auctionId) return prev;
            const currentLot = prev.auction.currentLot;
            if (!currentLot || (payload.lotId && currentLot.id !== payload.lotId)) {
              return prev;
            }
            const nextState: LiveAuctionState = {
              ...prev,
              auction: {
                ...prev.auction,
                currentLot: {
                  ...currentLot,
                  deadlineAt: payload.deadlineAt,
                },
              },
            };
            latestStateRef.current = nextState;
            return nextState;
          });
        }
      }
    );

    socket.on(
      "bid:rejected",
      (payload: { code?: string; message?: string }) => {
        if (payload?.message) {
          toast.error(payload.message);
        }
      }
    );

    socket.on("auction:player_sold", (payload: FinalizedPayload) => {
      const current = latestStateRef.current;
      const matchedCurrentLot =
        current?.auction.currentLot?.id === payload.lotId
          ? current.auction.currentLot
          : undefined;
      const lot =
        matchedCurrentLot ??
        current?.auction.lots?.find((l) => l.id === payload.lotId);
      const team = current?.teams.find((t) => t.id === payload.winningTeamId);
      setOutcomeBanner({
        lotId: payload.lotId,
        outcome: "SOLD",
        playerName: lot?.player.name ?? "Player",
        playerRole: lot?.player.role,
        playerImageUrl: matchedCurrentLot?.player.imageUrl ?? null,
        teamName: team?.name ?? "Winning Team",
        teamShortName: team?.shortName ?? null,
        teamLogoUrl: team?.logoUrl ?? null,
        finalPrice: payload.finalPrice,
      });
    });

    socket.on("auction:player_unsold", (payload: FinalizedPayload) => {
      const current = latestStateRef.current;
      const matchedCurrentLot =
        current?.auction.currentLot?.id === payload.lotId
          ? current.auction.currentLot
          : undefined;
      const lot =
        matchedCurrentLot ??
        current?.auction.lots?.find((l) => l.id === payload.lotId);
      setOutcomeBanner({
        lotId: payload.lotId,
        outcome: "UNSOLD",
        playerName: lot?.player.name ?? "Player",
        playerRole: lot?.player.role,
        playerImageUrl: matchedCurrentLot?.player.imageUrl ?? null,
        finalPrice: matchedCurrentLot?.basePrice ?? lot?.basePrice ?? null,
      });
    });

    socket.on("auction:completed", () => {
      toast.success("Auction completed");
    });

    return () => {
      socket.emit("auction:leave", { auctionId });
      socket.disconnect();
      socketRef.current = null;
    };
  }, [auctionId, leagueId, token, applyServerState, applyBidDelta]);

  const placeBid = useCallback(
    async (payload: {
      teamId?: string;
      lotId?: string;
      expectedCurrentBid?: number;
      amount?: number;
    }) => {
      const socket = socketRef.current;
      setIsMutating(true);
      try {
        if (socket && socket.connected) {
          const response = await new Promise<{
            success: boolean;
            data?: BidPlacedResult;
            error?: { message: string };
          }>((resolve) => {
            socket.emit("bid:place", { auctionId, ...payload }, resolve);
          });

          if (!response.success) {
            throw new Error(response.error?.message || "Bid rejected");
          }

          if (response.data) {
            applyBidDelta(response.data);
          }
          return;
        }

        if (!effectiveLeagueId) {
          throw new Error("Active league context is required");
        }
        const res = await api.post<BidPlacedResult>(
          `/leagues/${effectiveLeagueId}/auctions/${auctionId}/bids`,
          payload
        );
        applyBidDelta(res);
      } catch (err) {
        const message =
          err instanceof ApiError
            ? err.message
            : err instanceof Error
            ? err.message
            : "Failed to place bid";
        toast.error(message);
        throw err;
      } finally {
        setIsMutating(false);
      }
    },
    [auctionId, effectiveLeagueId, applyBidDelta]
  );

  const runLifecycleAction = useCallback(
    async (
      endpoint:
        | "start"
        | "pause"
        | "resume"
        | "next-lot"
        | "sold"
        | "unsold"
        | "complete"
        | "override-bid"
        | "undo-bid"
        | "reset",
      body?: unknown
    ) => {
      if (!effectiveLeagueId || mutatingRef.current) return;
      mutatingRef.current = true;
      setIsMutating(true);
      setPendingAction(endpoint);
      try {
        const res = await api.post<
          LiveAuctionState & { state?: LiveAuctionState }
        >(`/leagues/${effectiveLeagueId}/auctions/${auctionId}/${endpoint}`, body);
        const nextState = res.state ?? res;
        if (nextState?.auction) {
          applyServerState(nextState);
        }

        // Background invalidation for active queries so next-player controls unlock immediately
        void queryClient.invalidateQueries({
          queryKey: ["auctions", effectiveLeagueId],
          refetchType: "active",
        });
        if (
          endpoint === "reset" ||
          endpoint === "sold" ||
          endpoint === "unsold" ||
          endpoint === "complete"
        ) {
          void queryClient.invalidateQueries({
            queryKey: ["teams", effectiveLeagueId],
            refetchType: "active",
          });
          void queryClient.invalidateQueries({
            queryKey: ["players", effectiveLeagueId],
            refetchType: "active",
          });
        }

        if (endpoint === "override-bid") {
          toast.success("Manual bid correction applied");
        } else if (endpoint === "undo-bid") {
          toast.success("Last bid reverted");
        } else if (endpoint === "reset") {
          toast.success("Auction reset: players are available and team purses restored");
        }
      } catch (err) {
        toast.error(
          err instanceof ApiError ? err.message : "Action could not be completed"
        );
      } finally {
        mutatingRef.current = false;
        setPendingAction(null);
        setIsMutating(false);
      }
    },
    [effectiveLeagueId, auctionId, applyServerState, queryClient]
  );

  return {
    liveState,
    effectiveLeagueId,
    isLoading: initialQuery.isLoading && !liveState,
    connectionStatus,
    remainingSeconds,
    bidPulseKey,
    outcomeBanner,
    isMutating,
    pendingAction,
    placeBid,
    runLifecycleAction,
  };
}
