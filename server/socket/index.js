const { Server } = require('socket.io');
const mongoose = require('mongoose');
const { env } = require('../config/env');

const getEventRoom = (eventId) => `event:${eventId}`;

const initSocketServer = (httpServer, app) => {
  const io = new Server(httpServer, {
    cors: {
      origin: env.clientOrigin,
      methods: ['GET', 'POST'],
      credentials: true,
    },
  });

  if (app) {
    app.set('io', io);
  }

  io.on('connection', (socket) => {
    socket.on('join-event', (eventId, ack) => {
      if (!eventId || !mongoose.isValidObjectId(eventId)) {
        if (typeof ack === 'function') {
          ack({ ok: false, message: 'Invalid event ID for room subscription' });
        }
        return;
      }

      const room = getEventRoom(eventId.toString());
      socket.join(room);

      if (typeof ack === 'function') {
        ack({ ok: true, room });
      }
    });

    socket.on('leave-event', (eventId) => {
      if (!eventId) return;
      socket.leave(getEventRoom(eventId.toString()));
    });

    socket.on('disconnect', () => {
      // Socket.IO automatically removes disconnected sockets from all rooms
    });
  });

  return io;
};

module.exports = { initSocketServer, getEventRoom };

