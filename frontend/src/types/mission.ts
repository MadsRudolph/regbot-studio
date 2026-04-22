// Mirrors regbot.domain.mission.MissionLine / Mission.

export type MissionLine = {
  index: number;
  comment: string;

  // Actions
  velocity: number | null;
  acceleration: number | null;
  turn_rate: number | null;
  balance: boolean;

  // Continuation conditions
  distance: number | null;
  time: number | null;
  turn: number | null;
  velocity_abs: number | null;
  line_crossed: boolean;
  ir_distance: number | null;

  // Actuators
  servo_channel: number | null;
  servo_position: number | null;

  // Analysis
  chirp_amplitude: number | null;
  chirp_start_freq: number | null;
  chirp_end_freq: number | null;
  chirp_duration: number | null;
};

export type Mission = {
  name: string;
  description: string;
  lines: MissionLine[];
};

export function emptyMissionLine(index = 0): MissionLine {
  return {
    index,
    comment: '',
    velocity: null,
    acceleration: null,
    turn_rate: null,
    balance: false,
    distance: null,
    time: null,
    turn: null,
    velocity_abs: null,
    line_crossed: false,
    ir_distance: null,
    servo_channel: null,
    servo_position: null,
    chirp_amplitude: null,
    chirp_start_freq: null,
    chirp_end_freq: null,
    chirp_duration: null,
  };
}
