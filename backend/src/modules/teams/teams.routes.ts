import { LeagueRole } from "@prisma/client";
import { Router } from "express";
import { authenticate } from "../../middleware/auth.middleware";
import { requireLeagueRole } from "../../middleware/rbac.middleware";
import { validateBody, validateParams } from "../../middleware/validate.middleware";
import { leagueIdParamSchema } from "../leagues/leagues.validation";
import { uploadImageSchema } from "../../utils/supabaseStorage";
import {
  assignTeamCaptainHandler,
  createTeamHandler,
  deleteTeamHandler,
  getMyTeamsHandler,
  getTeamDetailsHandler,
  listLeagueTeamsHandler,
  updateTeamHandler,
  uploadTeamLogoHandler,
} from "./teams.controller";
import {
  assignCaptainSchema,
  createTeamSchema,
  leagueTeamParamsSchema,
  updateTeamSchema,
} from "./teams.validation";

const teamsRouter = Router({ mergeParams: true });

teamsRouter.use(authenticate);

teamsRouter.get(
  "/",
  validateParams(leagueIdParamSchema),
  requireLeagueRole([
    LeagueRole.ADMIN,
    LeagueRole.AUCTIONEER,
    LeagueRole.TEAM_OWNER,
    LeagueRole.VIEWER,
  ]),
  listLeagueTeamsHandler
);

teamsRouter.get(
  "/:teamId",
  validateParams(leagueTeamParamsSchema),
  requireLeagueRole([
    LeagueRole.ADMIN,
    LeagueRole.AUCTIONEER,
    LeagueRole.TEAM_OWNER,
    LeagueRole.VIEWER,
  ]),
  getTeamDetailsHandler
);

teamsRouter.post(
  "/logo",
  validateParams(leagueIdParamSchema),
  requireLeagueRole([LeagueRole.ADMIN]),
  validateBody(uploadImageSchema),
  uploadTeamLogoHandler
);

teamsRouter.post(
  "/",
  validateParams(leagueIdParamSchema),
  requireLeagueRole([LeagueRole.ADMIN]),
  validateBody(createTeamSchema),
  createTeamHandler
);

teamsRouter.patch(
  "/:teamId",
  validateParams(leagueTeamParamsSchema),
  requireLeagueRole([LeagueRole.ADMIN]),
  validateBody(updateTeamSchema),
  updateTeamHandler
);

teamsRouter.put(
  "/:teamId/captain",
  validateParams(leagueTeamParamsSchema),
  requireLeagueRole([LeagueRole.ADMIN]),
  validateBody(assignCaptainSchema),
  assignTeamCaptainHandler
);

teamsRouter.delete(
  "/:teamId",
  validateParams(leagueTeamParamsSchema),
  requireLeagueRole([LeagueRole.ADMIN]),
  deleteTeamHandler
);

export const myTeamsRouter = Router();
myTeamsRouter.use(authenticate);
myTeamsRouter.get("/my-teams", getMyTeamsHandler);

export default teamsRouter;
