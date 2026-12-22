import "dotenv/config";
import http from "node:http";
import app from "./app";

const PORT = Number(process.env.PORT) || 4000;

const server = http.createServer(app);

server.listen(PORT, () => {
  console.log(`KhelPalat backend server running on port ${PORT}`);
});

function shutdown(signal: string): void {
  console.log(`Received ${signal}. Shutting down server...`);
  server.close(() => {
    process.exit(0);
  });
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
