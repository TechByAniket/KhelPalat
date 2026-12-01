import { Router } from 'express';
import { LeagueRole } from '@prisma/client';
import { z } from 'zod';
import { requireAuth } from '../../middleware/auth.middleware';
import { requireLeagueRole } from '../../middleware/rbac.middleware';
import { validateBody } from '../../middleware/validate.middleware';
import * as teamsController from './teams.controller';

const router = Router({ mergeParams: true });

const createTeamSchema = z.object({
  name: z.string().min(2).max(80),
  shortCode: z.string().min(2).max(6),
  logoUrl: z.string().url().nullable().optional().or(z.literal('')),
  primaryColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
  secondaryColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
  ownerName: z.string().min(2).max(80),
  ownerEmail: z.string().email(),
  contactNumber: z.string().max(25).nullable().optional(),
  ownerPassword: z.string().min(6).optional(),
  initialPurse: z.coerce.number().int().min(1000),
  maxSquadSize: z.coerce.number().int().min(1).max(30),
  minSquadSize: z.coerce.number().int().min(1).max(25),
  maxOverseas: z.coerce.number().int().min(0).max(15).nullable().optional(),
});

router.use(requireAuth, requireLeagueRole());

router.get('/', teamsController.listTeams);
router.get('/:teamId/dashboard', teamsController.getTeamDashboard);

router.post(
  '/',
  requireLeagueRole([LeagueRole.ORGANIZER]),
  validateBody(createTeamSchema),
  teamsController.createTeam
);
router.patch(
  '/:teamId',
  requireLeagueRole([LeagueRole.ORGANIZER]),
  validateBody(createTeamSchema.partial()),
  teamsController.updateTeam
);
router.delete(
  '/:teamId',
  requireLeagueRole([LeagueRole.ORGANIZER]),
  teamsController.deleteTeam
);

export const teamRoutes = router;
