import { Router, Request } from 'express';
import { LeagueRole } from '@prisma/client';
import { requireAuth } from '../../middleware/auth.middleware';
import { requireLeagueRole } from '../../middleware/rbac.middleware';
import * as reportsService from './reports.service';

const router = Router({ mergeParams: true });

router.use(requireAuth, requireLeagueRole());

router.get('/summary', async (req: Request<{ leagueId: string }>, res, next) => {
  try {
    const data = await reportsService.getFinalAuctionReport(req.params.leagueId);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/publish',
  requireLeagueRole([LeagueRole.ORGANIZER]),
  async (req: Request<{ leagueId: string }>, res, next) => {
    try {
      const data = await reportsService.publishLeagueResults(req.params.leagueId);
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

router.get('/export', async (req: Request<{ leagueId: string }>, res, next) => {
  try {
    const format = req.query.format === 'csv' ? 'csv' : 'xlsx';
    const type = (typeof req.query.type === 'string' ? req.query.type : 'all') as
      | 'all'
      | 'squads'
      | 'purchases'
      | 'teams'
      | 'unsold'
      | 'events'
      | 'stats';

    const file = await reportsService.exportReportFile(req.params.leagueId, format, type);
    res.setHeader('Content-Type', file.contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${file.filename}"`);
    res.send(file.buffer);
  } catch (err) {
    next(err);
  }
});

export const reportRoutes = router;
