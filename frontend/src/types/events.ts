// Mirrors regbot.protocol.events (backend pydantic).
// Hand-kept in sync; if backend events change, update here too.

export type HeartbeatEvent = {
  type: 'heartbeat';
  teensy_time: number;
  device_id: number;
  revision: number;
  battery_voltage: number;
  state: number;
  hw_type: number;
  cpu_load: number;
};

export type NameEvent = {
  type: 'name';
  device_type: string;
  name: string;
};

export type VersionEvent = { type: 'version'; version: string };
export type TemperatureEvent = { type: 'temperature'; celsius: number };

export type PoseEvent = {
  type: 'pose';
  t: number;
  x: number;
  y: number;
  theta: number;
  v_left: number;
  v_right: number;
};

export type IMUEvent = {
  type: 'imu';
  t: number;
  gyro: [number, number, number];
  accel: [number, number, number];
  tilt: number | null;
};

export type LogSampleEvent = { type: 'log_sample'; t: number; values: number[] };
export type MessageEvent = { type: 'message'; text: string };
export type UnknownEvent = { type: 'unknown'; command: string };

export type WsSystemEvent =
  | { type: 'hello'; subscribers: number }
  | { type: 'keepalive' };

export type WsEvent =
  | HeartbeatEvent
  | NameEvent
  | VersionEvent
  | TemperatureEvent
  | PoseEvent
  | IMUEvent
  | LogSampleEvent
  | MessageEvent
  | UnknownEvent
  | WsSystemEvent;

export function stateLabel(state: number): string {
  if (state < 0) return 'Emergency';
  if (state === 0) return 'Stopped';
  if (state === 1 || state === 2) return 'RC';
  if (state === 10) return 'Mission';
  if (state > 10) return `Test run (${state - 10})`;
  return 'Running';
}
