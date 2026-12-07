import http from 'node:http';
import { config } from './config.js';
import { createApp } from './app.js';
import { attachRealtime, disconnectDatabase } from './realtime.js';

const realtimeHub = {};
const app = createApp({ realtime: realtimeHub });
const server = http.createServer(app);
// The app sends notifications through realtimeHub; fill it once Socket.IO is attached.
Object.assign(realtimeHub, attachRealtime(server));

server.listen(config.port, () => {
  console.log(`ProjectSync API listening on port ${config.port}`);
});

// Finish in-flight requests and close the database cleanly when the host stops the app.
let closing = false;
for (const signal of ['SIGTERM', 'SIGINT']) {
  process.on(signal, () => {
    if (closing) return;
    closing = true;
    console.log(`${signal} received, shutting down…`);
    // Closes the sockets and the HTTP server, letting in-flight requests finish.
    realtimeHub.io.close(async () => {
      await disconnectDatabase();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  });
}
