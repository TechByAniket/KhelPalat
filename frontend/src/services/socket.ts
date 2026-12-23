import { io, Socket } from "socket.io-client";
import { getStoredToken } from "./api";

function resolveSocketUrl(): string {
  const configured =
    import.meta.env.VITE_SOCKET_URL?.replace(/\/$/, "") || "http://localhost:4000";

  if (typeof window !== "undefined") {
    const isRemoteHost =
      window.location.hostname !== "localhost" &&
      window.location.hostname !== "127.0.0.1";
    const pointsToLocalhost = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?/i.test(
      configured
    );
    if (isRemoteHost && pointsToLocalhost) {
      return window.location.origin;
    }
  }

  return configured;
}

const SOCKET_URL = resolveSocketUrl();

let socketInstance: Socket | null = null;

export function createAuctionSocket(tokenOverride?: string): Socket {
  if (socketInstance) {
    socketInstance.disconnect();
  }

  const token = tokenOverride ?? getStoredToken();

  socketInstance = io(SOCKET_URL, {
    auth: { token },
    transports: ["websocket", "polling"],
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 5000,
  });

  return socketInstance;
}

export function getAuctionSocket(): Socket | null {
  return socketInstance;
}

export function disconnectAuctionSocket(): void {
  if (socketInstance) {
    socketInstance.disconnect();
    socketInstance = null;
  }
}
