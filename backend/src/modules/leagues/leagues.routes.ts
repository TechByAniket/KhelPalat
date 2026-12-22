import { LeagueRole, UserRole } from "@prisma/client";
import { Router } from "express";
import { authenticate } from "../../middleware/auth.middleware";
import { requireLeagueRole, requireRoles } from "../../middleware/rbac.middleware";
import {
  validateBody,
  validateParams,
  validateQuery,
} from "../../middleware/validate.middleware";
import {
  createLeagueHandler,
  deleteLeagueHandler,
  getLeagueByIdHandler,
  listLeaguesHandler,
  updateLeagueHandler,
} from "./leagues.controller";
import {
  createLeagueSchema,
  leagueIdParamSchema,
  listLeaguesQuerySchema,
  updateLeagueSchema,
} from "./leagues.validation";

const leaguesRouter = Router();

leaguesRouter.use(authenticate);

leaguesRouter.post(
  "/",
  requireRoles(UserRole.ADMIN),
  validateBody(createLeagueSchema),
  createLeagueHandler
);

leaguesRouter.get("/", validateQuery(listLeaguesQuerySchema), listLeaguesHandler);

leaguesRouter.get(
  "/:leagueId",
  validateParams(leagueIdParamSchema),
  requireLeagueRole([
    LeagueRole.ADMIN,
    LeagueRole.AUCTIONEER,
    LeagueRole.TEAM_OWNER,
    LeagueRole.VIEWER,
  ]),
  getLeagueByIdHandler
);

leaguesRouter.patch(
  "/:leagueId",
  validateParams(leagueIdParamSchema),
  requireLeagueRole([LeagueRole.ADMIN]),
  validateBody(updateLeagueSchema),
  updateLeagueHandler
);

leaguesRouter.delete(
  "/:leagueId",
  validateParams(leagueIdParamSchema),
  requireLeagueRole([LeagueRole.ADMIN]),
  deleteLeagueHandler
);

export default leaguesRouter;
