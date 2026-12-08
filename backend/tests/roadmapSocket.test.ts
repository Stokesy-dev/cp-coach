import { createServer, type Server } from 'node:http';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import jwt from 'jsonwebtoken';
import { WebSocket, type WebSocketServer } from 'ws';

process.env.JWT_SECRET = 'roadmap-socket-test-secret';

jest.mock('../src/lib/prisma', () => ({
  __esModule: true,
  default: {
    roadmapProgress: {
      findUnique: jest.fn(async () => ({
        id: 'progress-1', targetRating: 1200, attemptedCount: 8, solvedCount: 2
      })),
      update: jest.fn(async () => ({})),
    },
  },
}));

const { default: app, frontendOrigin } = require('../src/app') as typeof import('../src/app');
const { attachRoadmapSocket } = require('../src/services/roadmapSocket') as typeof import('../src/services/roadmapSocket');

let server: Server;
let sockets: WebSocketServer;
let host: string;
const clients: WebSocket[] = [];

beforeAll(async () => {
  server = createServer(app);
  sockets = attachRoadmapSocket(server, frontendOrigin);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  host = `127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  for (const client of clients) client.terminate();
  for (const socket of sockets.clients) socket.terminate();
  await Promise.all([
    new Promise<void>(resolve => sockets.close(() => resolve())),
    new Promise<void>(resolve => server.close(() => resolve())),
  ]);
});

function token(userId: string) {
  return jwt.sign({ id: userId, email: `${userId}@example.test` }, process.env.JWT_SECRET!, { expiresIn: '1h' });
}

async function connect(origin = frontendOrigin) {
  const socket = new WebSocket(`ws://${host}/api/roadmap/live`, { origin });
  clients.push(socket);
  await once(socket, 'open');
  return socket;
}

async function subscribe(userId: string) {
  const socket = await connect();
  const ready = once(socket, 'message');
  socket.send(JSON.stringify({ type: 'authenticate', token: token(userId) }));
  const [data] = await ready;
  expect(JSON.parse(data.toString())).toEqual({ type: 'roadmap.ready' });
  return socket;
}

it('notifies both tabs of the account that saved feedback and isolates other accounts', async () => {
  const [firstTab, secondTab, anotherAccount] = await Promise.all([
    subscribe('alice'), subscribe('alice'), subscribe('bob'),
  ]);
  const otherUpdates = jest.fn();
  anotherAccount.on('message', otherUpdates);
  const updates = Promise.all([once(firstTab, 'message'), once(secondTab, 'message')]);

  const response = await fetch(`http://${host}/api/feedback`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token('alice')}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ topic: 'Graphs', result: 'pass', problemId: '123A' }),
  });
  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({ newTargetRating: 1300 });
  for (const [data] of await updates) {
    expect(JSON.parse(data.toString())).toEqual({ type: 'roadmap.updated' });
  }

  // A pong confirms that messages already sent to Bob have reached his connection.
  const pong = once(anotherAccount, 'pong');
  anotherAccount.ping();
  await pong;
  expect(otherUpdates).not.toHaveBeenCalled();
});

it('closes a connection with an invalid token', async () => {
  const socket = await connect();
  const closed = once(socket, 'close');
  socket.send(JSON.stringify({ type: 'authenticate', token: 'invalid' }));
  const [code] = await closed;
  expect(code).toBe(1008);
});

it('rejects WebSocket upgrades from another origin', async () => {
  await expect(connect('https://other-origin.example.test')).rejects.toThrow('403');
});
