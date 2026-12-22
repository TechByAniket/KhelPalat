import http from "node:http";
import app from "./app";
import { env } from "./config/env";
import { prisma } from "./config/prisma";
import {
  clearAllAuctionTimers,
  reconcileActiveAuctionTimers,
} from "./modules/auctions/timerManager";
import { closeSocketServer, initSocketServer } from "./sockets/socketServer";

const server = http.createServer(app);
initSocketServer(server);

server.listen(env.PORT, () => {
  console.log(`KhelPalat backend server running on port ${env.PORT} (${env.NODE_ENV})`);
  void reconcileActiveAuctionTimers().catch((err) => {
    console.error("Failed to reconcile active auction timers:", err);
  });
});

async function shutdown(signal: string): Promise<void> {
  console.log(`Received ${signal}. Shutting down server...`);
  clearAllAuctionTimers();
  await closeSocketServer();
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
