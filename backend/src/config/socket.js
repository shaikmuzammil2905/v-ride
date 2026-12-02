import { Server } from 'socket.io';

let ioInstance = null;

export function initSocket(httpServer) {
  ioInstance = new Server(httpServer, {
    cors: {
      origin: '*',
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE']
    },
    transports: ['websocket', 'polling']
  });

  ioInstance.on('connection', (socket) => {
    socket.on('join_room', (payload = {}) => {
      const { role, userId, riderId, restaurantId } = payload;
      if (role === 'rider') {
        socket.join('riders');
        if (riderId) socket.join(`rider:${riderId}`);
      } else if (role === 'vendor') {
        socket.join('vendors');
        if (restaurantId) socket.join(`vendor:${restaurantId}`);
      } else if (role === 'customer') {
        socket.join('customers');
        if (userId) socket.join(`customer:${userId}`);
      } else if (role === 'admin' || role === 'super_admin') {
        socket.join('admins');
      }
    });

    socket.on('rider:location', (data = {}) => {
      if (data.lat !== undefined && data.lng !== undefined) {
        ioInstance.emit('rider:location_update', {
          ...data,
          updatedAt: new Date().toISOString()
        });
      }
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
