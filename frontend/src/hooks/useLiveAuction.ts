import { useEffect, useState, useCallback, useRef } from 'react';
import { toast } from 'sonner';
import { apiRequest } from '@/lib/api';
import { ConnectionState, getSocket } from '@/lib/socket';
import type { PlayerDto } from '@/components/players/PlayerAuctionCard';

export interface LiveTeamDto {
  id: string;
  name: string;
  shortCode: string;
  primaryColor: string;
  secondaryColor: string;
  initialPurse: number;
  remainingPurse: number;
  amountSpent: number;
  acquiredCount: number;
  minSquadSize: number;
  maxSquadSize: number;
  remainingSlots: number;
  maxAffordableBid: number;
  players?: { id: string; name: string; role: string; soldPrice: number | null }[];
}

export interface LiveLotDto {
  id: string;
  roundNumber: number;
  lotOrder: number;
  status: string;
  basePrice: number;
  currentBid: number | null;
  highestTeamId: string | null;
  biddingEndsAt: string | null;
  pausedRemainingMs: number | null;
  player: PlayerDto;
  highestTeam: {
    id: string;
    name: string;
    shortCode: string;
    primaryColor: string;
    secondaryColor: string;
  } | null;
  winningTeam: {
    id: string;
    name: string;
    shortCode: string;
    primaryColor: string;
    secondaryColor: string;
  } | null;
  bids: {
    id: string;
    amount: number;
    sequenceNumber: number;
    createdAt: string;
    team: { id: string; name: string; shortCode: string; primaryColor: string };
  }[];
  nextValidBids: number[];
  nextMinimumBid: number;
}

export interface AuctionSnapshotDto {
  serverTime: number;
  auction: {
    id: string;
    leagueId: string;
    name: string;
    status: 'SCHEDULED' | 'LIVE' | 'PAUSED' | 'COMPLETED';
    currentRound: number;
    publishedResults: boolean;
    league: { id: string; name: string; slug: string; city: string; season: string };
    settings: {
      timerDurationSec: number;
      allowOwnerBidding: boolean;
      enablePublicDisplay: boolean;
      showOtherTeamSquads: boolean;
      allowManualOverride: boolean;
      allowUnsoldReauction: boolean;
    } | null;
  };
  currentLot: LiveLotDto | null;
  upcomingLots: {
    id: string;
    lotOrder: number;
    basePrice: number;
    player: { id: string; name: string; role: string; category: { name: string } | null };
  }[];
  recentResults: {
    id: string;
    status: string;
    finalPrice: number | null;
    player: { id: string; name: string; role: string };
    winningTeam: { id: string; name: string; shortCode: string } | null;
  }[];
  teams: LiveTeamDto[];
  events: { id: string; type: string; message: string; createdAt: string }[];
  stats: {
    totalPlayersRegistered: number;
    totalPlayersAuctioned: number;
    totalPlayersSold: number;
    totalPlayersUnsold: number;
    remainingPlayers: number;
    totalAuctionSpending: number;
    highestPlayerPurchase: { playerName: string; price: number; teamName: string } | null;
    lowestPlayerPurchase: { playerName: string; price: number; teamName: string } | null;
    averagePlayerPurchasePrice: number;
    highestSpendingTeam: { teamName: string; spent: number } | null;
    lowestSpendingTeam: { teamName: string; spent: number } | null;
    teamWithMostPlayers: { teamName: string; count: number } | null;
    teamWithFewestPlayers: { teamName: string; count: number } | null;
  };
}

export function useLiveAuction(options: {
  leagueId?: string;
  publicSlug?: string;
}) {
  const [snapshot, setSnapshot] = useState<AuctionSnapshotDto | null>(null);
  const [connectionState, setConnectionState] = useState<ConnectionState>('reconnecting');
  const [connectedTeamIds, setConnectedTeamIds] = useState<string[]>([]);
  const [remainingMs, setRemainingMs] = useState<number>(0);
  const [lastResolution, setLastResolution] = useState<{
    resultStatus: string;
    playerName: string;
    teamName?: string;
    price?: number;
  } | null>(null);

  const serverOffsetRef = useRef<number>(0);

  const applySnapshot = useCallback((next: AuctionSnapshotDto) => {
    serverOffsetRef.current = next.serverTime - Date.now();
    setSnapshot(next);
  }, []);

  useEffect(() => {
    let active = true;
    const socket = getSocket();

    const joinRoom = async () => {
      if (options.publicSlug) {
        socket.emit(
          'public:join',
          { slug: options.publicSlug },
          (res: { success: boolean; snapshot?: AuctionSnapshotDto; message?: string }) => {
            if (active && res?.success && res.snapshot) {
              applySnapshot(res.snapshot);
            }
          }
        );
        return;
      }

      if (options.leagueId) {
        try {
          const primary = await apiRequest<{ success: boolean; data: { id: string } }>(
            `/leagues/${options.leagueId}/auctions/primary`
          );
          const auctionId = primary.data.id;
          socket.emit(
            'auction:join',
            { auctionId },
            (res: {
              success: boolean;
              snapshot?: AuctionSnapshotDto;
              connectedTeamIds?: string[];
            }) => {
              if (!active) return;
              if (res?.success && res.snapshot) {
                applySnapshot(res.snapshot);
                setConnectedTeamIds(res.connectedTeamIds ?? []);
              }
            }
          );
        } catch {
          // Handled by query/API fallback
        }
      }
    };

    const onConnect = () => {
      if (!active) return;
      setConnectionState('connected');
      joinRoom();
    };
    const onDisconnect = () => {
      if (active) setConnectionState('disconnected');
    };
    const onReconnectAttempt = () => {
      if (active) setConnectionState('reconnecting');
    };
    const onState = (next: AuctionSnapshotDto) => {
      if (active) applySnapshot(next);
    };
    const onPresence = (data: { connectedTeamIds: string[] }) => {
      if (active) setConnectedTeamIds(data.connectedTeamIds);
    };
    const onLotResolved = (data: {
      resultStatus: string;
      player: { name: string };
      winningTeam: { name: string } | null;
      price: number | null;
    }) => {
      if (!active) return;
      setLastResolution({
        resultStatus: data.resultStatus,
        playerName: data.player?.name ?? 'Player',
        teamName: data.winningTeam?.name,
        price: data.price ?? undefined,
      });
      setTimeout(() => {
        if (active) setLastResolution(null);
      }, 4000);
    };
    const onOutbid = (data: { newAmount: number }) => {
      toast.warning(`Outbid! Current bid is now ₹${data.newAmount.toLocaleString('en-IN')}`);
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.io.on('reconnect_attempt', onReconnectAttempt);
    socket.on('auction:state', onState);
    socket.on('auction:presence', onPresence);
    socket.on('auction:lotResolved', onLotResolved);
    socket.on('team:outbid', onOutbid);

    if (!socket.connected) {
      socket.connect();
    } else {
      setConnectionState('connected');
      joinRoom();
    }

    return () => {
      active = false;
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.io.off('reconnect_attempt', onReconnectAttempt);
      socket.off('auction:state', onState);
      socket.off('auction:presence', onPresence);
      socket.off('auction:lotResolved', onLotResolved);
      socket.off('team:outbid', onOutbid);
    };
  }, [options.leagueId, options.publicSlug, applySnapshot]);

  // Smooth local display ticker driven strictly by server biddingEndsAt + serverOffset
  useEffect(() => {
    const updateTimer = () => {
      const lot = snapshot?.currentLot;
      if (!lot) {
        setRemainingMs(0);
        return;
      }
      if (snapshot?.auction.status === 'PAUSED') {
        setRemainingMs(lot.pausedRemainingMs ?? 0);
        return;
      }
      if (lot.status !== 'LIVE' || !lot.biddingEndsAt) {
        setRemainingMs(0);
        return;
      }
      const serverNow = Date.now() + serverOffsetRef.current;
      setRemainingMs(Math.max(0, new Date(lot.biddingEndsAt).getTime() - serverNow));
    };

    updateTimer();
    const id = setInterval(updateTimer, 200);
    return () => clearInterval(id);
  }, [snapshot]);

  const placeBid = useCallback(
    (amount: number, teamId?: string) =>
      new Promise<void>((resolve, reject) => {
        if (!snapshot?.currentLot) {
          reject(new Error('No live player lot'));
          return;
        }
        const socket = getSocket();
        const idempotencyKey = `${snapshot.currentLot.id}-${Date.now()}-${Math.random()
          .toString(36)
          .slice(2, 7)}`;

        socket.emit(
          'bid:place',
          {
            auctionId: snapshot.auction.id,
            lotId: snapshot.currentLot.id,
            amount,
            idempotencyKey,
            teamId,
          },
          (res: { success: boolean; message?: string; snapshot?: AuctionSnapshotDto }) => {
            if (res?.success) {
              if (res.snapshot) applySnapshot(res.snapshot);
              resolve();
            } else {
              reject(new Error(res?.message || 'Bid rejected'));
            }
          }
        );
      }),
    [snapshot, applySnapshot]
  );

  return {
    snapshot,
    connectionState,
    connectedTeamIds,
    remainingMs,
    lastResolution,
    placeBid,
    applySnapshot,
  };
}
