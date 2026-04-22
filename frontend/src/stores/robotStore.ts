import { create } from 'zustand';
import type { HeartbeatEvent, NameEvent, WsEvent } from '@/types/events';

type ConnectionStatus = 'disconnected' | 'connecting' | 'connected';

export type RobotStoreState = {
  status: ConnectionStatus;
  heartbeat: HeartbeatEvent | null;
  name: NameEvent | null;
  lastEventAt: number | null;

  ingest: (ev: WsEvent) => void;
  setStatus: (status: ConnectionStatus) => void;
};

export const useRobotStore = create<RobotStoreState>((set) => ({
  status: 'disconnected',
  heartbeat: null,
  name: null,
  lastEventAt: null,

  ingest: (ev) => {
    const now = performance.now();
    if (ev.type === 'heartbeat') {
      set({ heartbeat: ev, lastEventAt: now, status: 'connected' });
    } else if (ev.type === 'name') {
      set({ name: ev, lastEventAt: now });
    } else if (ev.type === 'hello' || ev.type === 'keepalive') {
      // system events — ignore for store state
    } else {
      set({ lastEventAt: now });
    }
  },

  setStatus: (status) => set({ status }),
}));
