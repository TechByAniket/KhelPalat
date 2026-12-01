import { io, Socket } from 'socket.io-client';
import { getAuthToken } from './api';

export type ConnectionState = 'connected' | 'reconnecting' | 'disconnected';

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || window.location.origin;

let socketInstance: Socket | null = null;

export function getSocket(): Socket {
  if (!socketInstance) {
    socketInstance = io(SOCKET_URL, {
      autoConnect: false,
      transports: ['websocket', 'polling'],
      auth: () => ({
        token: getAuthToken(),
      }),
    });
  }
  return socketInstance;
}

export function reconnectSocketWithAuth(): void {
  const socket = getSocket();
  socket.auth = { token: getAuthToken() };
  if (socket.connected) {
    socket.disconnect();
  }
  socket.connect();
}

export function disconnectSocket(): void {
  if (socketInstance?.connected) {
    socketInstance.disconnect();
  }
}
