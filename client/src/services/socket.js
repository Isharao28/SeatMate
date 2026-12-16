import { io } from 'socket.io-client';

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || undefined;

let socketInstance = null;

export const getSocket = () => {
  if (!socketInstance) {
    socketInstance = io(SOCKET_URL, {
      autoConnect: false,
      transports: ['websocket', 'polling'],
    });
  }
  return socketInstance;
};

export const joinEventRoom = (eventId) => {
  if (!eventId) return;
  const socket = getSocket();
  if (!socket.connected) {
    socket.connect();
  }
  socket.emit('join-event', eventId);
};

export const leaveEventRoom = (eventId) => {
  if (!eventId || !socketInstance) return;
  socketInstance.emit('leave-event', eventId);
};

