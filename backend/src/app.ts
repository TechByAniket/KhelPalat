import cors from "cors";
import express, { Request, Response } from "express";
import helmet from "helmet";
import { corsOriginDelegate } from "./config/env";
import { checkDatabaseConnection } from "./config/prisma";
import { errorHandler, notFoundHandler } from "./middleware/error.middleware";
import authRouter from "./modules/auth/auth.routes";
import auctionsRouter from "./modules/auctions/auctions.routes";
import { directAuctionRouter } from "./modules/auctions/directAuction.routes";
import leaguesRouter from "./modules/leagues/leagues.routes";
import playersRouter from "./modules/players/players.routes";
import teamsRouter, { myTeamsRouter } from "./modules/teams/teams.routes";

const app = express();

const corsOptions: cors.CorsOptions = {
  origin: corsOriginDelegate,
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
  optionsSuccessStatus: 204,
};

app.use(cors(corsOptions));
app.options("*", cors(corsOptions));
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" },
  })
);
app.use(express.json({ limit: "8mb" }));
app.use(express.urlencoded({ extended: true }));

app.get("/health", async (_req: Request, res: Response) => {
  const dbConnected = await checkDatabaseConnection();

  res.status(dbConnected ? 200 : 503).json({
    success: dbConnected,
    status: dbConnected ? "ok" : "degraded",
    service: "khelpalat-backend",
    database: dbConnected ? "connected" : "disconnected",
    timestamp: new Date().toISOString(),
  });
});

app.use("/api/auth", authRouter);
app.use("/api/leagues", leaguesRouter);
app.use("/api/leagues/:leagueId/teams", teamsRouter);
app.use("/api/leagues/:leagueId/players", playersRouter);
app.use("/api/leagues/:leagueId/auctions", auctionsRouter);
app.use("/api/auctions", directAuctionRouter);
app.use("/api/teams", myTeamsRouter);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
