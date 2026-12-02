import { io } from 'socket.io-client';
import { API_BASE_URL } from './api';

let socketInstance = null;

export function getSocketUrl() {
  if (API_BASE_URL.startsWith('/')) {
    return typeof window !== 'undefined' ? window.location.origin : 'http://localhost:5000';
  }
  return API_BASE_URL.replace(/\/api\/?$/, '');
}

export function getSocket() {
  if (typeof window === 'undefined') return null;
  if (!socketInstance) {
    socketInstance = io(getSocketUrl(), {
      transports: ['websocket', 'polling'],
      autoConnect: true,
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 2000
    });
  }
  return socketInstance;
}

export function joinSocketRoom(payload) {
  const socket = getSocket();
  if (!socket) return;
  if (socket.connected) {
    socket.emit('join_room', payload);
  }
  socket.off('connect.__vride_join');
  const onConnect = () => socket.emit('join_room', payload);
  socket.on('connect', onConnect);
}

export function disconnectSocket() {
  if (socketInstance) {
    socketInstance.disconnect();
    socketInstance = null;
  }
}
