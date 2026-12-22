import { LeagueRole } from "@prisma/client";
import { Router } from "express";
import { authenticate } from "../../middleware/auth.middleware";
import { requireLeagueRole } from "../../middleware/rbac.middleware";
import { validateBody, validateParams } from "../../middleware/validate.middleware";
import { leagueIdParamSchema } from "../leagues/leagues.validation";
import {
  createTeamHandler,
  deleteTeamHandler,
  updateTeamHandler,
} from "./teams.controller";
import {
  createTeamSchema,
  leagueTeamParamsSchema,
  updateTeamSchema,
} from "./teams.validation";

const teamsRouter = Router({ mergeParams: true });

teamsRouter.use(authenticate);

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

teamsRouter.delete(
  "/:teamId",
  validateParams(leagueTeamParamsSchema),
  requireLeagueRole([LeagueRole.ADMIN]),
  deleteTeamHandler
);

export default teamsRouter;
