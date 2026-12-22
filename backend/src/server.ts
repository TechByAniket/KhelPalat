import http from "node:http";
import app from "./app";
import { env } from "./config/env";
import { prisma } from "./config/prisma";

const server = http.createServer(app);

server.listen(env.PORT, () => {
  console.log(`KhelPalat backend server running on port ${env.PORT} (${env.NODE_ENV})`);
});

async function shutdown(signal: string): Promise<void> {
  console.log(`Received ${signal}. Shutting down server...`);
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
