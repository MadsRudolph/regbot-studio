import { useEffect } from 'react';
import { useRobotStore } from '@/stores/robotStore';
import type { WsEvent } from '@/types/events';

/** Subscribe the robot store to the backend's /ws stream. Idempotent. */
export function useWebSocket(url: string = '/ws') {
  const ingest = useRobotStore((s) => s.ingest);

  useEffect(() => {
    const loc = window.location;
    const proto = loc.protocol === 'https:' ? 'wss:' : 'ws:';
    const fullUrl = url.startsWith('ws') ? url : `${proto}//${loc.host}${url}`;

    let ws: WebSocket | null = null;
    let closed = false;
    let retry = 0;

    const connect = () => {
      ws = new WebSocket(fullUrl);
      ws.onmessage = (ev) => {
        try {
          const data = JSON.parse(ev.data) as WsEvent;
          ingest(data);
        } catch {
          // ignore malformed frames
        }
      };
      ws.onopen = () => {
        retry = 0;
      };
      ws.onclose = () => {
        if (closed) return;
        retry = Math.min(retry + 1, 6);
        const delay = Math.min(1000 * 2 ** retry, 8000);
        setTimeout(connect, delay);
      };
      ws.onerror = () => {
        ws?.close();
      };
    };

    connect();
    return () => {
      closed = true;
      ws?.close();
    };
  }, [url, ingest]);
}
