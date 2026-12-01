import http from 'http';
import { createApp } from './app';
import { env } from './config/env';
import { prisma } from './config/prisma';
import { initSocketServer } from './socket/socketServer';
import { timerManager } from './socket/timerManager';

export function createRealtimeServer() {
  const app = createApp();
  const server = http.createServer(app);
  const io = initSocketServer(server);
  return { app, server, io };
}

async function bootstrap() {
  const { server } = createRealtimeServer();
  await timerManager.recoverActiveTimers();

  server.listen(env.PORT, () => {
    console.log(`KhelPalat API + Socket.IO listening on http://localhost:${env.PORT}`);
  });

  const shutdown = async () => {
    server.close();
    await prisma.$disconnect();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

if (require.main === module) {
  bootstrap().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}
