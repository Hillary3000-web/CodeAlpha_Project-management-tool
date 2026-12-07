import { io } from 'socket.io-client';
import { API_ORIGIN, tokenStore } from './api';

let socket = null;

/** One live connection per signed-in session, created on first use. */
export function getSocket() {
  if (!socket) {
    socket = io(API_ORIGIN, {
      // Read the token on every (re)connect, so a new sign-in is picked up.
      auth: (cb) => cb({ token: tokenStore.get() }),
      transports: ['websocket', 'polling'],
    });
  }
  return socket;
}

export function closeSocket() {
  socket?.close();
  socket = null;
}
