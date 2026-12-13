import { io, type Socket } from 'socket.io-client';
import { getInMemoryAuthToken, resolveApiOrigin } from '../services/api';

function resolveSocketUrl(): string | undefined {
  const configured = (import.meta.env.VITE_SOCKET_URL || '').trim().replace(/\/$/, '');
  if (!configured) {
    const apiOrigin = resolveApiOrigin();
    return apiOrigin || undefined;
  }

  if (typeof window !== 'undefined') {
    try {
      const parsed = new URL(configured);
      const isLocalTarget =
        parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
      const isLocalPage =
        window.location.hostname === 'localhost' ||
        window.location.hostname === '127.0.0.1';
      if (isLocalTarget && (!isLocalPage || parsed.port !== window.location.port)) {
        return undefined;
      }
    } catch {
      return undefined;
    }
  }

  return configured;
}

let socketInstance: Socket | null = null;

export function getSocket(): Socket {
  if (!socketInstance) {
    socketInstance = io(resolveSocketUrl(), {
      autoConnect: false,
      withCredentials: true,
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 800,
      reconnectionDelayMax: 5000,
    });
  }
  return socketInstance;
}

export function connectSocket(token?: string | null): Socket {
  const socket = getSocket();
  const authToken = token ?? getInMemoryAuthToken();
  socket.auth = authToken ? { token: authToken } : {};
  if (!socket.connected) {
    socket.connect();
  }
  return socket;
}

export function disconnectSocket(): void {
  if (socketInstance) {
    socketInstance.disconnect();
    socketInstance.removeAllListeners();
    socketInstance = null;
  }
}
