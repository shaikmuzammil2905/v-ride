import { io } from 'socket.io-client';
import { API_BASE_URL } from './api';

let socketInstance = null;
let activeJoinHandler = null;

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
      reconnectionDelay: 2000,
      auth: (cb) => {
        cb({ token: localStorage.getItem('vride_auth_token') || '' });
      }
    });
  }
  return socketInstance;
}

export function joinSocketRoom(payload) {
  const socket = getSocket();
  if (!socket) return;
  const currentToken = localStorage.getItem('vride_auth_token') || '';
  if (socket.connected) {
    if (socket._lastAuthToken !== currentToken) {
      socket._lastAuthToken = currentToken;
      socket.disconnect().connect();
    } else {
      socket.emit('join_room', payload);
    }
  } else {
    socket._lastAuthToken = currentToken;
  }
  if (activeJoinHandler) {
    socket.off('connect', activeJoinHandler);
  }
  activeJoinHandler = () => socket.emit('join_room', payload);
  socket.on('connect', activeJoinHandler);
}

export function disconnectSocket() {
  if (socketInstance) {
    if (activeJoinHandler) {
      socketInstance.off('connect', activeJoinHandler);
      activeJoinHandler = null;
    }
    socketInstance.disconnect();
    socketInstance = null;
  }
}
