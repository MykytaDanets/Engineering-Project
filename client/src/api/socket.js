import { io } from 'socket.io-client';

let socket = null;

export function connectSocket() {
  disconnectSocket();
  socket = io(import.meta.env.VITE_API_URL || undefined, {
    auth: (send) => send({ token: localStorage.getItem('token') }),
  });
  return socket;
}

export function disconnectSocket() {
  socket?.disconnect();
  socket = null;
}

export const socketId = () => socket?.id;
