import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import { getJwtSecret } from '../controllers/authSystemController.js';
import { query } from './db.js';

let ioInstance = null;

const allowedSocketOrigins = (process.env.CORS_ORIGINS || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

const MOBILE_CAPACITOR_ORIGINS = [
  'https://localhost',
  'http://localhost',
  'capacitor://localhost',
  'ionic://localhost'
];

export function initSocket(httpServer) {
  ioInstance = new Server(httpServer, {
    cors: {
      origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        if (MOBILE_CAPACITOR_ORIGINS.includes(origin)) return callback(null, true);
        if (allowedSocketOrigins.length > 0) {
          return callback(null, allowedSocketOrigins.includes(origin));
        }
        return callback(null, process.env.NODE_ENV !== 'production' || origin.includes('localhost') || origin.includes('127.0.0.1'));
      },
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE']
    },
    transports: ['websocket', 'polling']
  });

  ioInstance.use((socket, next) => {
    const token = socket.handshake.auth?.token || socket.handshake.headers?.authorization?.replace(/^Bearer\s+/i, '');
    if (!token) {
      socket.data.user = null;
      return next();
    }
    try {
      socket.data.user = jwt.verify(token, getJwtSecret());
    } catch {
      socket.data.user = null;
    }
    return next();
  });

  ioInstance.on('connection', (socket) => {
    socket.on('join_room', (payload = {}) => {
      const user = socket.data.user;
      if (!user) return;
      const { role } = payload;
      if (role === 'rider' && user.role === 'rider') {
        socket.join('riders');
        const selfId = user.profileId || user.accountId;
        if (selfId) socket.join(`rider:${selfId}`);
      } else if (role === 'vendor' && user.role === 'vendor') {
        socket.join('vendors');
        const restId = user.restaurantId || user.profileId || user.accountId;
        if (restId) socket.join(`vendor:${restId}`);
      } else if (role === 'customer' && user.role === 'customer') {
        socket.join('customers');
        const userId = user.profileId || user.accountId;
        if (userId) socket.join(`customer:${userId}`);
      } else if ((role === 'admin' || role === 'super_admin') && ['admin', 'super_admin'].includes(user.role)) {
        socket.join('admins');
      }
    });

    socket.on('rider:location', (data = {}) => {
      const user = socket.data.user;
      if (!user || user.role !== 'rider') return;
      if (data.lat !== undefined && data.lng !== undefined) {
        ioInstance.emit('rider:location_update', {
          ...data,
          riderId: user.profileId || user.accountId,
          updatedAt: new Date().toISOString()
        });
      }
    });

    socket.on('ride:chat', (data = {}) => {
      if (!data?.jobId || !String(data?.text || '').trim()) return;
      socket.broadcast.emit('ride:chat', {
        id: data.id || `msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        jobId: data.jobId,
        jobType: data.jobType || 'ride',
        senderRole: data.senderRole || 'customer',
        senderName: data.senderName || 'User',
        text: String(data.text).trim().slice(0, 500),
        timestamp: data.timestamp || new Date().toISOString()
      });
    });

    socket.on('ride:call_alert', (data = {}) => {
      if (!data?.jobId) return;
      socket.broadcast.emit('ride:call_alert', {
        jobId: data.jobId,
        callerRole: data.callerRole || 'customer',
        callerName: data.callerName || 'User',
        callerPhone: data.callerPhone || '',
        timestamp: new Date().toISOString()
      });
    });

    socket.on('disconnect', () => {
      const user = socket.data.user;
      if (!user || user.role !== 'rider') return;
      const riderId = user.profileId || user.accountId;
      if (!riderId) return;
      setTimeout(async () => {
        try {
          const activeSockets = ioInstance?.sockets?.adapter?.rooms?.get(`rider:${riderId}`)?.size || 0;
          if (activeSockets > 0) return;
          const { rows } = await query(
            'UPDATE partners SET is_online = FALSE, updated_at = NOW() WHERE id = $1 AND is_online = TRUE RETURNING id',
            [riderId]
          );
          if (rows[0]) {
            ioInstance?.to('admins')?.emit('rider:duty_update', { riderId, isOnline: false });
          }
        } catch {
          // ignore disconnect cleanup errors
        }
      }, 2500);
    });
  });

  return ioInstance;
}

export function getIO() {
  return ioInstance;
}

export function emitSocketEvent(event, payload, room = null) {
  if (!ioInstance) return;
  if (room) {
    ioInstance.to(room).emit(event, payload);
  } else {
    ioInstance.emit(event, payload);
  }
}
