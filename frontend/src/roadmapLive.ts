import { API_URL } from './api';

export type RoadmapConnection = 'connecting' | 'connected' | 'offline';

export function subscribeToRoadmap(
  onUpdate: () => void,
  onConnection: (state: RoadmapConnection) => void,
) {
  const url = new URL('/api/roadmap/live', new URL(API_URL, window.location.origin));
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';

  let socket: WebSocket | undefined;
  let stopped = false;
  let retryDelay = 1000;
  let retryTimer = window.setTimeout(connect, 0);

  function connect() {
    const token = localStorage.getItem('token');
    if (!token) {
      onConnection('offline');
      return;
    }

    onConnection('connecting');
    const connection = new WebSocket(url);
    socket = connection;
    connection.addEventListener('open', () => {
      connection.send(JSON.stringify({ type: 'authenticate', token }));
    });
    connection.addEventListener('message', event => {
      if (stopped) return;

      let message;
      try {
        message = JSON.parse(event.data);
      } catch {
        return;
      }

      if (message?.type === 'roadmap.ready') {
        retryDelay = 1000;
        onConnection('connected');
        // Fetch the latest state after reconnecting in case an update was missed.
        onUpdate();
      } else if (message?.type === 'roadmap.updated') {
        onUpdate();
      }
    });
    connection.addEventListener('close', event => {
      if (stopped) return;

      onConnection('offline');
      if (event.code !== 1008) {
        retryTimer = window.setTimeout(connect, retryDelay);
        retryDelay = Math.min(retryDelay * 2, 15000);
      }
    });
  }

  return () => {
    stopped = true;
    window.clearTimeout(retryTimer);
    socket?.close();
  };
}
