// Thin REST client for the FastAPI backend. Uses fetch directly; React Query is
// the preferred caller so we stay declarative.

import type {
  BodeResult,
  Controller,
  NyquistResult,
  Preset,
  StepResult,
} from '@/types/controller';
import type { Mission } from '@/types/mission';
import type { ParsedRun, RunMeta } from '@/types/run';

const BASE = '/api';

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(BASE + path, {
    headers: { 'content-type': 'application/json' },
    ...init,
  });
  if (!res.ok) {
    throw new Error(`API ${path}: ${res.status} ${await res.text()}`);
  }
  return (await res.json()) as T;
}

// ---- connection ----

export const api = {
  connection: {
    open: (body: { transport: 'usb' | 'wifi'; device?: string; port?: number; baud?: number }) =>
      request<{ connected: boolean; transport: string | null }>('/connection/open', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    close: () => request('/connection/close', { method: 'POST' }),
    status: () => request('/connection/status'),
  },

  commands: {
    start: () => request('/commands/start', { method: 'POST' }),
    stop: () => request('/commands/stop', { method: 'POST' }),
    saveFlash: () => request('/commands/save-flash', { method: 'POST' }),
  },

  presets: {
    list: () => request<string[]>('/presets'),
    get: (name: string) => request<Preset>(`/presets/${encodeURIComponent(name)}`),
    save: (preset: Preset) =>
      request<Preset>('/presets', { method: 'POST', body: JSON.stringify(preset) }),
    delete: (name: string) =>
      request(`/presets/${encodeURIComponent(name)}`, { method: 'DELETE' }),
    importIni: (iniContent: string, presetName: string) =>
      request<Preset>('/presets/import-ini', {
        method: 'POST',
        body: JSON.stringify({ ini_content: iniContent, preset_name: presetName }),
      }),
  },

  sim: {
    bode: (controller: Controller, which: 'open' | 'closed' = 'open') =>
      request<BodeResult>('/sim/bode', {
        method: 'POST',
        body: JSON.stringify({ controller, which }),
      }),
    step: (controller: Controller, duration = 5) =>
      request<StepResult>('/sim/step', {
        method: 'POST',
        body: JSON.stringify({ controller, duration }),
      }),
    nyquist: (controller: Controller) =>
      request<NyquistResult>('/sim/nyquist', {
        method: 'POST',
        body: JSON.stringify({ controller }),
      }),
  },

  runs: {
    list: () => request<RunMeta[]>('/runs'),
    get: (id: string) => request<ParsedRun>(`/runs/${encodeURIComponent(id)}`),
    delete: (id: string) =>
      request(`/runs/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    import: async (file: File, name?: string, description?: string): Promise<RunMeta> => {
      const form = new FormData();
      form.append('file', file);
      if (name) form.append('name', name);
      if (description) form.append('description', description);
      const res = await fetch('/api/runs/import', { method: 'POST', body: form });
      if (!res.ok) throw new Error(`Upload failed: ${res.status} ${await res.text()}`);
      return (await res.json()) as RunMeta;
    },
    fetchFromRobot: (name?: string, description?: string) =>
      request<RunMeta>('/runs/fetch-from-robot', {
        method: 'POST',
        body: JSON.stringify({ name: name ?? null, description: description ?? '' }),
      }),
  },

  missions: {
    list: () => request<string[]>('/missions'),
    get: (name: string) => request<Mission>(`/missions/${encodeURIComponent(name)}`),
    save: (name: string, mission: Mission) =>
      request<Mission>(`/missions/${encodeURIComponent(name)}`, {
        method: 'PUT',
        body: JSON.stringify(mission),
      }),
    delete: (name: string) =>
      request(`/missions/${encodeURIComponent(name)}`, { method: 'DELETE' }),
    upload: (name: string) =>
      request<{ lines_sent: number }>(`/missions/${encodeURIComponent(name)}/upload`, {
        method: 'POST',
      }),
  },

  cal: {
    raw: (command: string) =>
      request('/cal/raw', { method: 'POST', body: JSON.stringify({ command }) }),
    imuZero: () => request('/cal/imu/zero', { method: 'POST' }),
    edgeWhite: () => request('/cal/edge/calibrate-white', { method: 'POST' }),
    edgeBlack: () => request('/cal/edge/calibrate-black', { method: 'POST' }),
    ir: (sensor: 1 | 2, distance_cm: number) =>
      request('/cal/ir', {
        method: 'POST',
        body: JSON.stringify({ sensor, distance_cm }),
      }),
    servo: (channel: number, position: number, speed: number = 0) =>
      request('/cal/servo', {
        method: 'POST',
        body: JSON.stringify({ channel, position, speed }),
      }),
    motorTest: (leftV: number, rightV: number) =>
      request('/motor-test', {
        method: 'POST',
        body: JSON.stringify({ left_voltage: leftV, right_voltage: rightV }),
      }),
  },
};
