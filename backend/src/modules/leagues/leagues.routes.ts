import { Router } from 'express';
import { LeagueRole, LeagueStatus } from '@prisma/client';
import { z } from 'zod';
import { requireAuth } from '../../middleware/auth.middleware';
import { requireLeagueRole } from '../../middleware/rbac.middleware';
import { validateBody } from '../../middleware/validate.middleware';
import * as leaguesController from './leagues.controller';

const router = Router();

const createLeagueSchema = z.object({
  name: z.string().min(3, 'League name must be at least 3 characters').max(120),
  slug: z.string().max(60).optional(),
  logoUrl: z.string().url().nullable().optional().or(z.literal('')),
  bannerUrl: z.string().url().nullable().optional().or(z.literal('')),
  organizerName: z.string().min(2).max(80),
  contactEmail: z.string().email(),
  contactPhone: z.string().max(25).nullable().optional(),
  city: z.string().min(2).max(80),
  season: z.string().min(2).max(40),
  description: z.string().max(1000).nullable().optional(),
  auctionDate: z.string().nullable().optional(),
  auctionTime: z.string().max(20).nullable().optional(),
  maxTeams: z.coerce.number().int().min(2).max(32).optional(),
  maxPlayers: z.coerce.number().int().min(10).max(1000).optional(),
  defaultPurse: z.coerce.number().int().min(1000).optional(),
  minBasePrice: z.coerce.number().int().min(100).optional(),
  minSquadSize: z.coerce.number().int().min(1).max(25).optional(),
  maxSquadSize: z.coerce.number().int().min(1).max(30).optional(),
  timerDurationSec: z.coerce.number().int().min(5).max(300).optional(),
  enablePublicDisplay: z.boolean().optional(),
});

const updateLeagueSchema = createLeagueSchema.partial();

const statusSchema = z.object({
  status: z.nativeEnum(LeagueStatus),
});

const memberSchema = z.object({
  name: z.string().min(2).max(80),
  email: z.string().email(),
  role: z.nativeEnum(LeagueRole),
  password: z.string().min(6).optional(),
  teamId: z.string().nullable().optional(),
});

// Public league summary by slug
router.get('/slug/:slug/public', leaguesController.getPublicLeague);

// Authenticated league routes
router.use(requireAuth);

router.get('/', leaguesController.listMyLeagues);
router.post('/', validateBody(createLeagueSchema), leaguesController.createLeague);

router.get('/:leagueId', requireLeagueRole(), leaguesController.getLeague);
router.patch(
  '/:leagueId',
  requireLeagueRole([LeagueRole.ORGANIZER]),
  validateBody(updateLeagueSchema),
  leaguesController.updateLeague
);
router.patch(
  '/:leagueId/status',
  requireLeagueRole([LeagueRole.ORGANIZER]),
  validateBody(statusSchema),
  leaguesController.updateLeagueStatus
);
router.post(
  '/:leagueId/members',
  requireLeagueRole([LeagueRole.ORGANIZER]),
  validateBody(memberSchema),
  leaguesController.addMember
);
router.delete(
  '/:leagueId/members/:memberId',
  requireLeagueRole([LeagueRole.ORGANIZER]),
  leaguesController.removeMember
);

export const leagueRoutes = router;
