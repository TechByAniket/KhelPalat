import { Router, Request } from 'express';
import { LeagueRole } from '@prisma/client';
import { z } from 'zod';
import { requireAuth } from '../../middleware/auth.middleware';
import { requireLeagueRole } from '../../middleware/rbac.middleware';
import { validateBody } from '../../middleware/validate.middleware';
import { bidRateLimiter } from '../../middleware/rateLimit.middleware';
import { AppError, ForbiddenError } from '../../utils/errors';
import * as engine from './auctionEngine.service';
import { broadcastAuctionSnapshot, getConnectedTeamIds } from '../../socket/socketServer';
import { timerManager } from '../../socket/timerManager';

const router = Router({ mergeParams: true });

router.use(requireAuth, requireLeagueRole());

router.get('/:auctionId/state', async (req: Request<{ leagueId: string; auctionId: string }>, res, next) => {
  try {
    const snapshot = await engine.getLiveAuctionSnapshot(req.params.auctionId);
    if (snapshot.auction.leagueId !== req.params.leagueId) {
      throw new ForbiddenError('Auction does not belong to this league');
    }
    res.json({
      success: true,
      data: {
        ...snapshot,
        connectedTeamIds: getConnectedTeamIds(req.params.auctionId),
      },
    });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/:auctionId/bid',
  bidRateLimiter,
  validateBody(
    z.object({
      lotId: z.string().min(1),
      amount: z.coerce.number().int().positive(),
      idempotencyKey: z.string().min(4).max(120),
      teamId: z.string().optional(),
    })
  ),
  async (req: Request<{ leagueId: string; auctionId: string }>, res, next) => {
    try {
      const member = req.leagueMember!;
      let effectiveTeamId: string | null = null;
      let isAuctioneerOverride = false;

      if (member.role === LeagueRole.TEAM_OWNER) {
        effectiveTeamId = member.teamId;
      } else if (
        (member.role === LeagueRole.AUCTIONEER || member.role === LeagueRole.ORGANIZER) &&
        req.body.teamId
      ) {
        effectiveTeamId = req.body.teamId;
        isAuctioneerOverride = true;
      }

      if (!effectiveTeamId) {
        throw new ForbiddenError('No authorized team assigned for bidding');
      }

      const result = await engine.placeBidTransactional({
        auctionId: req.params.auctionId,
        lotId: req.body.lotId,
        teamId: effectiveTeamId,
        userId: req.user!.id,
        amount: req.body.amount,
        idempotencyKey: req.body.idempotencyKey,
        isAuctioneerOverride,
      });

      if (!result.idempotent && result.biddingEndsAt) {
        timerManager.scheduleLotExpiration(req.params.auctionId, req.body.lotId, result.biddingEndsAt);
      }

      broadcastAuctionSnapshot(req.params.auctionId, result.snapshot);
      res.status(201).json({ success: true, data: result.bid, snapshot: result.snapshot });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/:auctionId/start',
  requireLeagueRole([LeagueRole.ORGANIZER, LeagueRole.AUCTIONEER]),
  async (req: Request<{ leagueId: string; auctionId: string }>, res, next) => {
    try {
      const snapshot = await engine.startAuction(
        req.params.leagueId,
        req.params.auctionId,
        req.user!.id
      );
      broadcastAuctionSnapshot(req.params.auctionId, snapshot);
      res.json({ success: true, data: snapshot });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/:auctionId/pause',
  requireLeagueRole([LeagueRole.ORGANIZER, LeagueRole.AUCTIONEER]),
  async (req: Request<{ leagueId: string; auctionId: string }>, res, next) => {
    try {
      timerManager.clearAuctionTimer(req.params.auctionId);
      const snapshot = await engine.pauseAuction(
        req.params.leagueId,
        req.params.auctionId,
        req.user!.id
      );
      broadcastAuctionSnapshot(req.params.auctionId, snapshot);
      res.json({ success: true, data: snapshot });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/:auctionId/resume',
  requireLeagueRole([LeagueRole.ORGANIZER, LeagueRole.AUCTIONEER]),
  async (req: Request<{ leagueId: string; auctionId: string }>, res, next) => {
    try {
      const { snapshot, restoredEndsAt } = await engine.resumeAuction(
        req.params.leagueId,
        req.params.auctionId,
        req.user!.id
      );
      if (restoredEndsAt && snapshot.currentLot) {
        timerManager.scheduleLotExpiration(
          req.params.auctionId,
          snapshot.currentLot.id,
          restoredEndsAt
        );
      }
      broadcastAuctionSnapshot(req.params.auctionId, snapshot);
      res.json({ success: true, data: snapshot });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/:auctionId/next-lot',
  requireLeagueRole([LeagueRole.ORGANIZER, LeagueRole.AUCTIONEER]),
  validateBody(z.object({ lotId: z.string().optional() })),
  async (req: Request<{ leagueId: string; auctionId: string }>, res, next) => {
    try {
      const { snapshot, endsAt } = await engine.loadNextLot(
        req.params.leagueId,
        req.params.auctionId,
        req.user!.id,
        req.body.lotId
      );
      if (snapshot.currentLot) {
        timerManager.scheduleLotExpiration(req.params.auctionId, snapshot.currentLot.id, endsAt);
      }
      broadcastAuctionSnapshot(req.params.auctionId, snapshot);
      res.json({ success: true, data: snapshot });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/:auctionId/extend-timer',
  requireLeagueRole([LeagueRole.ORGANIZER, LeagueRole.AUCTIONEER]),
  validateBody(z.object({ seconds: z.coerce.number().int().min(5).max(120).default(10) })),
  async (req: Request<{ leagueId: string; auctionId: string }>, res, next) => {
    try {
      const { snapshot, endsAt } = await engine.extendLotTimer(
        req.params.leagueId,
        req.params.auctionId,
        req.body.seconds,
        req.user!.id
      );
      if (snapshot.currentLot) {
        timerManager.scheduleLotExpiration(req.params.auctionId, snapshot.currentLot.id, endsAt);
      }
      broadcastAuctionSnapshot(req.params.auctionId, snapshot);
      res.json({ success: true, data: snapshot });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/:auctionId/resolve-lot',
  requireLeagueRole([LeagueRole.ORGANIZER, LeagueRole.AUCTIONEER]),
  validateBody(
    z.object({
      lotId: z.string().min(1),
      action: z.enum(['SOLD', 'UNSOLD', 'SKIP']),
    })
  ),
  async (req: Request<{ leagueId: string; auctionId: string }>, res, next) => {
    try {
      timerManager.clearAuctionTimer(req.params.auctionId);
      const mode =
        req.body.action === 'SOLD'
          ? 'MANUAL_SOLD'
          : req.body.action === 'UNSOLD'
          ? 'MANUAL_UNSOLD'
          : 'SKIP';

      const result = await engine.resolveLot(
        req.params.auctionId,
        req.body.lotId,
        mode,
        req.user!.id
      );
      if (result.alreadyResolved) {
        throw new AppError('Lot was already resolved', 409, 'ALREADY_RESOLVED');
      }
      broadcastAuctionSnapshot(req.params.auctionId, result.snapshot);
      res.json({ success: true, data: result.snapshot, resultStatus: result.resultStatus });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/:auctionId/lots/:lotId/override',
  requireLeagueRole([LeagueRole.ORGANIZER, LeagueRole.AUCTIONEER]),
  validateBody(
    z.object({
      action: z.enum(['REVERT_TO_UNSOLD', 'REASSIGN_SOLD']),
      teamId: z.string().optional(),
      price: z.coerce.number().int().positive().optional(),
      reason: z.string().min(3),
    })
  ),
  async (req: Request<{ leagueId: string; auctionId: string; lotId: string }>, res, next) => {
    try {
      const snapshot = await engine.manualOverrideLot(
        req.params.leagueId,
        req.params.auctionId,
        req.params.lotId,
        req.body,
        req.user!.id
      );
      broadcastAuctionSnapshot(req.params.auctionId, snapshot);
      res.json({ success: true, data: snapshot });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/:auctionId/complete',
  requireLeagueRole([LeagueRole.ORGANIZER]),
  async (req: Request<{ leagueId: string; auctionId: string }>, res, next) => {
    try {
      timerManager.clearAuctionTimer(req.params.auctionId);
      const snapshot = await engine.completeAuction(
        req.params.leagueId,
        req.params.auctionId,
        req.user!.id
      );
      broadcastAuctionSnapshot(req.params.auctionId, snapshot);
      res.json({ success: true, data: snapshot });
    } catch (err) {
      next(err);
    }
  }
);

export const liveAuctionRoutes = router;
