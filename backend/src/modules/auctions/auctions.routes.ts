import { Router } from 'express';
import { LeagueRole } from '@prisma/client';
import { z } from 'zod';
import { requireAuth } from '../../middleware/auth.middleware';
import { requireLeagueRole } from '../../middleware/rbac.middleware';
import { validateBody } from '../../middleware/validate.middleware';
import * as auctionsController from './auctions.controller';

const router = Router({ mergeParams: true });

const incrementTierSchema = z.object({
  upToAmount: z.number().int().positive().nullable(),
  increment: z.number().int().positive(),
});

const settingsSchema = z.object({
  defaultPurse: z.coerce.number().int().min(1000).optional(),
  minBasePrice: z.coerce.number().int().min(100).optional(),
  minSquadSize: z.coerce.number().int().min(1).max(25).optional(),
  maxSquadSize: z.coerce.number().int().min(1).max(30).optional(),
  timerDurationSec: z.coerce.number().int().min(5).max(300).optional(),
  antiSnipeThresholdSec: z.coerce.number().int().min(0).max(60).optional(),
  antiSnipeExtensionSec: z.coerce.number().int().min(0).max(60).optional(),
  bidIncrements: z.array(incrementTierSchema).min(1).optional(),
  allowUnsoldReauction: z.boolean().optional(),
  allowManualOverride: z.boolean().optional(),
  allowOwnerBidding: z.boolean().optional(),
  enablePublicDisplay: z.boolean().optional(),
  showOtherTeamSquads: z.boolean().optional(),
  purseReservePerSlot: z.coerce.number().int().min(0).nullable().optional(),
});

router.use(requireAuth, requireLeagueRole());

router.get('/primary', auctionsController.getPrimaryAuction);

router.patch(
  '/:auctionId/settings',
  requireLeagueRole([LeagueRole.ORGANIZER]),
  validateBody(settingsSchema),
  auctionsController.updateSettings
);

router.post(
  '/:auctionId/lots/generate',
  requireLeagueRole([LeagueRole.ORGANIZER, LeagueRole.AUCTIONEER]),
  validateBody(z.object({ strategy: z.enum(['CATEGORY', 'RANDOM', 'LOT_NUMBER']).default('CATEGORY') })),
  auctionsController.generateLots
);

router.patch(
  '/:auctionId/lots/reorder',
  requireLeagueRole([LeagueRole.ORGANIZER, LeagueRole.AUCTIONEER]),
  validateBody(z.object({ orderedLotIds: z.array(z.string()).min(1) })),
  auctionsController.reorderLots
);

router.post(
  '/:auctionId/lots/reopen-unsold',
  requireLeagueRole([LeagueRole.ORGANIZER, LeagueRole.AUCTIONEER]),
  validateBody(z.object({ playerIds: z.array(z.string()).optional() })),
  auctionsController.reopenUnsold
);

export const auctionRoutes = router;
