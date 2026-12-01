import { Router, Request } from 'express';
import { requireAuth } from '../../middleware/auth.middleware';
import { requireLeagueRole } from '../../middleware/rbac.middleware';
import { getLeagueAnalytics } from './analytics.service';

const router = Router({ mergeParams: true });

router.use(requireAuth, requireLeagueRole());

router.get('/', async (req: Request<{ leagueId: string }>, res, next) => {
  try {
    const data = await getLeagueAnalytics(req.params.leagueId);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

export const analyticsRoutes = router;
