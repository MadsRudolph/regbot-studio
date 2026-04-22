// Mirrors regbot.domain.controller (backend pydantic).

export const CONTROLLER_KEYS: Record<string, string> = {
  cvel: 'Wheel velocity (left & right)',
  ctrn: 'Heading',
  cwve: 'IR forward distance',
  cwth: 'Wall distance',
  cpos: 'Position (drive distance)',
  cedg: 'Line edge',
  cbal: 'Balance',
  cbav: 'Balance velocity',
  cbap: 'Balance position',
};

export type IntegratorConfig = {
  enabled: boolean;
  tau: number;
  limit: number;
  and_zero: boolean;
};

export type LeadLagConfig = {
  enabled: boolean;
  tau_zero: number;
  tau_pole: number;
};

export type FeedforwardConfig = {
  enabled: boolean;
  kp: number;
  filter: LeadLagConfig;
};

export type OutputLimit = { enabled: boolean; value: number };

export type Controller = {
  key: string;
  name: string;
  enabled: boolean;
  kp: number;
  integrator: IntegratorConfig;
  lead_fwd: LeadLagConfig;
  lead_back: LeadLagConfig;
  pre_filter: LeadLagConfig;
  post_integrator: IntegratorConfig;
  feedforward: FeedforwardConfig;
  output_limit: OutputLimit;
};

export type Preset = {
  name: string;
  description: string;
  created_at: string;
  controllers: Record<string, Controller>;
};

export function defaultController(key: string): Controller {
  return {
    key,
    name: CONTROLLER_KEYS[key] ?? key,
    enabled: false,
    kp: 0,
    integrator: { enabled: false, tau: 0.1, limit: 1, and_zero: false },
    lead_fwd:   { enabled: false, tau_zero: 0, tau_pole: 0 },
    lead_back:  { enabled: false, tau_zero: 0, tau_pole: 0 },
    pre_filter: { enabled: false, tau_zero: 0, tau_pole: 0 },
    post_integrator: { enabled: false, tau: 0.1, limit: 1, and_zero: false },
    feedforward: {
      enabled: false,
      kp: 0,
      filter: { enabled: false, tau_zero: 0, tau_pole: 0 },
    },
    output_limit: { enabled: false, value: 1 },
  };
}

export type BodeResult = {
  omega: number[];
  magnitudeDb: number[];
  phaseDeg: number[];
  gainCrossover: number | null;
  phaseCrossover: number | null;
  gainMarginDb: number | null;
  phaseMarginDeg: number | null;
};

export type StepResult = {
  time: number[];
  output: number[];
  riseTime: number | null;
  settlingTime: number | null;
  overshootPct: number | null;
  steadyState: number | null;
};

export type NyquistResult = { real: number[]; imag: number[] };
