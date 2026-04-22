// High-level "step" type — what the user drags around in the mission builder.
// Each step maps to exactly one low-level MissionLine on the wire (what the
// Teensy actually consumes). Loading a saved mission reverses the mapping
// best-effort; anything exotic falls through as `custom`.

import { emptyMissionLine, type MissionLine } from '@/types/mission';

export type ForwardStep = {
  id: string;
  kind: 'forward';
  velocity: number;            // m/s
  distance: number | null;     // m — preferred condition
  time: number | null;         // s — fallback condition if distance is null
  balance: boolean;
  comment: string;
};

export type TurnStep = {
  id: string;
  kind: 'turn';
  turn_rate: number;           // rad/s (sign = direction)
  turn_angle: number;          // rad — condition
  balance: boolean;
  comment: string;
};

export type WaitStep = {
  id: string;
  kind: 'wait';
  time: number;                // s
  balance: boolean;
  comment: string;
};

export type StopStep = {
  id: string;
  kind: 'stop';
  time: number;
  comment: string;
};

export type ServoStep = {
  id: string;
  kind: 'servo';
  channel: number;
  position: number;
  time: number;
  comment: string;
};

export type CustomStep = {
  id: string;
  kind: 'custom';
  line: MissionLine;
  comment: string;
};

export type MissionStep =
  | ForwardStep
  | TurnStep
  | WaitStep
  | StopStep
  | ServoStep
  | CustomStep;

export const STEP_META: Record<MissionStep['kind'], { label: string; color: string; dtuColor: string }> = {
  forward: { label: 'Forward', color: '#1fd082', dtuColor: 'dtu-green' },
  turn:    { label: 'Turn',    color: '#2f3eea', dtuColor: 'dtu-blue' },
  wait:    { label: 'Wait',    color: '#f6d04d', dtuColor: 'dtu-yellow' },
  stop:    { label: 'Stop',    color: '#990000', dtuColor: 'dtu-red' },
  servo:   { label: 'Servo',   color: '#79238e', dtuColor: 'dtu-purple' },
  custom:  { label: 'Custom',  color: '#fc7634', dtuColor: 'dtu-orange' },
};

let idCounter = 0;
function newId(): string {
  idCounter += 1;
  return `s${Date.now().toString(36)}${idCounter}`;
}

export function makeStep(kind: MissionStep['kind']): MissionStep {
  const base = { id: newId(), comment: '' };
  switch (kind) {
    case 'forward':
      return { ...base, kind, velocity: 0.3, distance: 0.5, time: null, balance: false };
    case 'turn':
      return { ...base, kind, turn_rate: 1.0, turn_angle: Math.PI / 2, balance: false };
    case 'wait':
      return { ...base, kind, time: 1.0, balance: false };
    case 'stop':
      return { ...base, kind, time: 0.2 };
    case 'servo':
      return { ...base, kind, channel: 1, position: 0, time: 0.5 };
    case 'custom':
      return { ...base, kind, line: emptyMissionLine(0) };
  }
}

export function stepToLine(step: MissionStep, index: number): MissionLine {
  const base = emptyMissionLine(index);
  switch (step.kind) {
    case 'forward':
      return {
        ...base,
        comment: step.comment,
        velocity: step.velocity,
        balance: step.balance,
        distance: step.distance,
        time: step.distance === null ? step.time : null,
      };
    case 'turn':
      return {
        ...base,
        comment: step.comment,
        turn_rate: step.turn_rate,
        turn: step.turn_angle,
        balance: step.balance,
      };
    case 'wait':
      return {
        ...base,
        comment: step.comment,
        velocity: 0,
        time: step.time,
        balance: step.balance,
      };
    case 'stop':
      return {
        ...base,
        comment: step.comment,
        velocity: 0,
        time: step.time,
      };
    case 'servo':
      return {
        ...base,
        comment: step.comment,
        servo_channel: step.channel,
        servo_position: step.position,
        time: step.time,
      };
    case 'custom':
      return { ...step.line, index, comment: step.comment || step.line.comment };
  }
}

export function linesToSteps(lines: MissionLine[]): MissionStep[] {
  return lines.map((l) => lineToStep(l));
}

function lineToStep(l: MissionLine): MissionStep {
  const base = { id: newId(), comment: l.comment };
  // Order matters — more specific shapes first
  if (l.turn_rate !== null && l.turn !== null) {
    return { ...base, kind: 'turn', turn_rate: l.turn_rate, turn_angle: l.turn, balance: l.balance };
  }
  if (l.servo_channel !== null && l.servo_position !== null) {
    return {
      ...base,
      kind: 'servo',
      channel: l.servo_channel,
      position: l.servo_position,
      time: l.time ?? 0.5,
    };
  }
  const isStationary = l.velocity === 0 || l.velocity === null;
  if (isStationary && l.time !== null && l.distance === null && !l.line_crossed) {
    return l.balance
      ? { ...base, kind: 'wait', time: l.time, balance: true }
      : { ...base, kind: 'stop', time: l.time };
  }
  if (l.velocity !== null && (l.distance !== null || l.time !== null)) {
    return {
      ...base,
      kind: 'forward',
      velocity: l.velocity,
      distance: l.distance,
      time: l.time,
      balance: l.balance,
    };
  }
  return { ...base, kind: 'custom', line: l };
}
