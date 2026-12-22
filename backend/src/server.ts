import "dotenv/config";
import http from "node:http";

const PORT = Number(process.env.PORT) || 4000;

const server = http.createServer((_req, res) => {
  res.writeHead(200, { "Content-Type": "text/plain" });
  res.end("KhelPalat backend is running\n");
});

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
