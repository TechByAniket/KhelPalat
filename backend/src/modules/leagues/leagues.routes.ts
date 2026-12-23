import { LeagueRole, UserRole } from "@prisma/client";
import { Router } from "express";
import { authenticate } from "../../middleware/auth.middleware";
import { requireLeagueRole, requireRoles } from "../../middleware/rbac.middleware";
import {
  validateBody,
  validateParams,
  validateQuery,
} from "../../middleware/validate.middleware";
import { uploadImageSchema } from "../../utils/supabaseStorage";
import {
  addLeagueMemberHandler,
  createLeagueHandler,
  deleteLeagueHandler,
  getLeagueByIdHandler,
  listLeagueMembersHandler,
  listLeaguesHandler,
  removeLeagueMemberHandler,
  updateLeagueHandler,
  updateLeagueMemberHandler,
  uploadLeagueLogoHandler,
} from "./leagues.controller";
import {
  addLeagueMemberSchema,
  createLeagueSchema,
  leagueIdParamSchema,
  leagueMemberParamSchema,
  listLeagueMembersQuerySchema,
  listLeaguesQuerySchema,
  updateLeagueMemberSchema,
  updateLeagueSchema,
} from "./leagues.validation";

const leaguesRouter = Router();

leaguesRouter.use(authenticate);

leaguesRouter.post(
  "/logo",
  requireRoles(UserRole.ADMIN),
  validateBody(uploadImageSchema),
  uploadLeagueLogoHandler
);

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

leaguesRouter.get(
  "/:leagueId/members",
  validateParams(leagueIdParamSchema),
  requireLeagueRole([
    LeagueRole.ADMIN,
    LeagueRole.AUCTIONEER,
    LeagueRole.TEAM_OWNER,
    LeagueRole.VIEWER,
  ]),
  validateQuery(listLeagueMembersQuerySchema),
  listLeagueMembersHandler
);

leaguesRouter.post(
  "/:leagueId/members",
  validateParams(leagueIdParamSchema),
  requireLeagueRole([LeagueRole.ADMIN]),
  validateBody(addLeagueMemberSchema),
  addLeagueMemberHandler
);

leaguesRouter.patch(
  "/:leagueId/members/:memberId",
  validateParams(leagueMemberParamSchema),
  requireLeagueRole([LeagueRole.ADMIN]),
  validateBody(updateLeagueMemberSchema),
  updateLeagueMemberHandler
);

leaguesRouter.delete(
  "/:leagueId/members/:memberId",
  validateParams(leagueMemberParamSchema),
  requireLeagueRole([LeagueRole.ADMIN]),
  removeLeagueMemberHandler
);

export default leaguesRouter;
