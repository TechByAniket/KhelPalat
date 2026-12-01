import { Server as SocketIOServer } from 'socket.io';
import { prisma } from '../config/prisma';
import * as engine from '../modules/bids/auctionEngine.service';

class AuctionTimerManager {
  private timers = new Map<string, NodeJS.Timeout>();
  private io: SocketIOServer | null = null;

  attachIO(io: SocketIOServer) {
    this.io = io;
  }

  scheduleLotExpiration(auctionId: string, lotId: string, endsAt: Date) {
    this.clearAuctionTimer(auctionId);

    const delayMs = Math.max(50, endsAt.getTime() - Date.now());
    const handle = setTimeout(async () => {
      this.timers.delete(auctionId);
      try {
        const result = await engine.resolveLot(auctionId, lotId, 'TIMER_EXPIRED');
        if (!result.alreadyResolved && this.io) {
          const slug = result.snapshot.auction.league.slug;
          this.io.to(`auction:${auctionId}`).emit('auction:lotResolved', {
            lotId,
            resultStatus: result.resultStatus,
            player: result.player,
            winningTeam: result.winningTeam,
            price: result.price,
          });
          this.io.to(`auction:${auctionId}`).emit('auction:state', result.snapshot);
          if (result.snapshot.auction.settings?.enablePublicDisplay) {
            this.io.to(`public:${slug}`).emit('auction:lotResolved', {
              lotId,
              resultStatus: result.resultStatus,
              player: result.player,
              winningTeam: result.winningTeam,
              price: result.price,
            });
            this.io.to(`public:${slug}`).emit('auction:state', result.snapshot);
          }
        }
      } catch (err) {
        console.error('[TimerManager] Failed to resolve expired lot:', err);
      }
    }, delayMs);

    this.timers.set(auctionId, handle);
  }

  clearAuctionTimer(auctionId: string) {
    const existing = this.timers.get(auctionId);
    if (existing) {
      clearTimeout(existing);
      this.timers.delete(auctionId);
    }
  }

  async recoverActiveTimers() {
    const liveAuctions = await prisma.auction.findMany({
      where: { status: 'LIVE', currentLotId: { not: null } },
      select: { id: true, currentLotId: true },
    });

    for (const a of liveAuctions) {
      if (!a.currentLotId) continue;
      const lot = await prisma.auctionLot.findUnique({
        where: { id: a.currentLotId },
        select: { id: true, status: true, biddingEndsAt: true },
      });
      if (lot && lot.status === 'LIVE' && lot.biddingEndsAt) {
        this.scheduleLotExpiration(a.id, lot.id, lot.biddingEndsAt);
      }
    }
  }
}

export const timerManager = new AuctionTimerManager();
