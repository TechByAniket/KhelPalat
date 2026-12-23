import type {
  BidPlacedResult,
  FinalizeLotResult,
  getLiveAuctionState,
} from "../modules/auctions/auctionEngine.service";
import { getAuctionRoom, getIO } from "./socketServer";

type LiveState = Awaited<ReturnType<typeof getLiveAuctionState>>;

function emitToAuctionRoom(auctionId: string, event: string, payload: unknown): void {
  const io = getIO();
  if (!io) return;
  io.to(getAuctionRoom(auctionId)).emit(event, payload);
}

export function broadcastAuctionStarted(auctionId: string, state: LiveState): void {
  emitToAuctionRoom(auctionId, "auction:started", state);
  if (state.auction.currentLot) {
    emitToAuctionRoom(auctionId, "auction:player_changed", {
      auctionId,
      currentLot: state.auction.currentLot,
    });
    emitToAuctionRoom(auctionId, "auction:timer_updated", {
      auctionId,
      lotId: state.auction.currentLot.id,
      deadlineAt: state.auction.currentLot.deadlineAt,
      serverTime: state.serverTime,
    });
  }
  emitToAuctionRoom(auctionId, "auction:state", state);
}

export function broadcastAuctionPaused(auctionId: string, state: LiveState): void {
  emitToAuctionRoom(auctionId, "auction:paused", state);
  emitToAuctionRoom(auctionId, "auction:timer_updated", {
    auctionId,
    lotId: state.auction.currentLotId,
    deadlineAt: null,
    pausedRemainingMs: state.auction.currentLot?.pausedRemainingMs ?? null,
    serverTime: state.serverTime,
  });
  emitToAuctionRoom(auctionId, "auction:state", state);
}

export function broadcastAuctionResumed(auctionId: string, state: LiveState): void {
  emitToAuctionRoom(auctionId, "auction:resumed", state);
  if (state.auction.currentLot) {
    emitToAuctionRoom(auctionId, "auction:timer_updated", {
      auctionId,
      lotId: state.auction.currentLot.id,
      deadlineAt: state.auction.currentLot.deadlineAt,
      serverTime: state.serverTime,
    });
  }
  emitToAuctionRoom(auctionId, "auction:state", state);
}

export function broadcastBidPlaced(
  auctionId: string,
  result: BidPlacedResult
): void {
  emitToAuctionRoom(auctionId, "bid:placed", result);

  if (result.timerExtended) {
    emitToAuctionRoom(auctionId, "auction:timer_updated", {
      auctionId,
      lotId: result.lotId,
      deadlineAt: result.deadlineAt,
      extended: true,
      serverTime: result.serverTime,
    });
  }
}

export function broadcastLotFinalized(
  auctionId: string,
  result: FinalizeLotResult
): void {
  if (result.outcome === "SOLD") {
    emitToAuctionRoom(auctionId, "auction:player_sold", {
      auctionId,
      lotId: result.lotId,
      playerId: result.playerId,
      winningTeamId: result.winningTeamId,
      finalPrice: result.finalPrice,
      serverTime: result.state.serverTime,
    });
  } else {
    emitToAuctionRoom(auctionId, "auction:player_unsold", {
      auctionId,
      lotId: result.lotId,
      playerId: result.playerId,
      serverTime: result.state.serverTime,
    });
  }

  if (result.nextLotId && result.state.auction.currentLot) {
    emitToAuctionRoom(auctionId, "auction:player_changed", {
      auctionId,
      currentLot: result.state.auction.currentLot,
    });
    emitToAuctionRoom(auctionId, "auction:timer_updated", {
      auctionId,
      lotId: result.state.auction.currentLot.id,
      deadlineAt: result.state.auction.currentLot.deadlineAt,
      serverTime: result.state.serverTime,
    });
  }

  if (result.auctionCompleted) {
    emitToAuctionRoom(auctionId, "auction:completed", {
      auctionId,
      serverTime: result.state.serverTime,
    });
  }

  emitToAuctionRoom(auctionId, "auction:state", result.state);
}

export function broadcastNextLot(auctionId: string, state: LiveState): void {
  if (state.auction.status === "COMPLETED") {
    emitToAuctionRoom(auctionId, "auction:completed", {
      auctionId,
      serverTime: state.serverTime,
    });
  } else if (state.auction.currentLot) {
    emitToAuctionRoom(auctionId, "auction:player_changed", {
      auctionId,
      currentLot: state.auction.currentLot,
    });
    emitToAuctionRoom(auctionId, "auction:timer_updated", {
      auctionId,
      lotId: state.auction.currentLot.id,
      deadlineAt: state.auction.currentLot.deadlineAt,
      serverTime: state.serverTime,
    });
  }

  emitToAuctionRoom(auctionId, "auction:state", state);
}

export function broadcastAuctionCompleted(auctionId: string, state: LiveState): void {
  emitToAuctionRoom(auctionId, "auction:completed", {
    auctionId,
    serverTime: state.serverTime,
  });
  emitToAuctionRoom(auctionId, "auction:state", state);
}

export function broadcastAuctionStateSynced(
  auctionId: string,
  state: LiveState
): void {
  if (state.auction.currentLot) {
    emitToAuctionRoom(auctionId, "auction:timer_updated", {
      auctionId,
      lotId: state.auction.currentLot.id,
      deadlineAt: state.auction.currentLot.deadlineAt,
      pausedRemainingMs: state.auction.currentLot.pausedRemainingMs ?? null,
      serverTime: state.serverTime,
    });
  }
  emitToAuctionRoom(auctionId, "auction:state", state);
}
