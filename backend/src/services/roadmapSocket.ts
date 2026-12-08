import type { Server } from 'node:http';
import { WebSocket, WebSocketServer } from 'ws';
import { verifySession } from '../middleware/auth';

const subscribers = new Map<string, Set<WebSocket>>();
const roadmapChanged = JSON.stringify({ type: 'roadmap.updated' });

export function publishRoadmapUpdate(userId: string) {
  for (const socket of subscribers.get(userId) ?? []) {
    if (socket.readyState === WebSocket.OPEN) {
      socket.send(roadmapChanged);
    }
  }
}

export function attachRoadmapSocket(server: Server, frontendOrigin: string) {
  const sockets = new WebSocketServer({ noServer: true, maxPayload: 4096 });

  server.on('upgrade', (request, socket, head) => {
    if (request.url !== '/api/roadmap/live' || request.headers.origin !== frontendOrigin) {
      socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
      return;
    }
    sockets.handleUpgrade(request, socket, head, connection => {
      sockets.emit('connection', connection, request);
    });
  });

  sockets.on('connection', socket => {
    const authTimeout = setTimeout(() => socket.close(1008, 'Authentication required'), 5000);
    let expiryTimer: NodeJS.Timeout | undefined;
    let accountSockets: Set<WebSocket> | undefined;
    let userId: string | undefined;
    let awaitingPong = false;

    socket.on('error', () => socket.terminate());
    socket.on('pong', () => { awaitingPong = false; });
    socket.once('close', () => {
      clearTimeout(authTimeout);
      clearTimeout(expiryTimer);
      clearInterval(heartbeat);
      accountSockets?.delete(socket);
      if (userId && accountSockets?.size === 0) subscribers.delete(userId);
    });

    const heartbeat = setInterval(() => {
      if (awaitingPong) {
        socket.terminate();
      } else if (socket.readyState === WebSocket.OPEN) {
        awaitingPong = true;
        socket.ping();
      }
    }, 25000);
    heartbeat.unref();

    socket.once('message', (data, isBinary) => {
      let token: unknown;
      try {
        const message = JSON.parse(data.toString());
        if (!isBinary && message?.type === 'authenticate') token = message.token;
      } catch {
        socket.close(1008, 'Invalid authentication message');
        return;
      }

      const session = typeof token === 'string' ? verifySession(token) : null;
      if (!session) {
        socket.close(1008, 'Invalid session');
        return;
      }

      clearTimeout(authTimeout);
      userId = session.id;
      expiryTimer = setTimeout(() => {
        accountSockets?.delete(socket);
        socket.close(1008, 'Session expired');
      }, session.exp * 1000 - Date.now());
      expiryTimer.unref();
      accountSockets = subscribers.get(userId) ?? new Set<WebSocket>();
      subscribers.set(userId, accountSockets);
      accountSockets.add(socket);
      socket.send(JSON.stringify({ type: 'roadmap.ready' }));
    });
  });

  return sockets;
}
