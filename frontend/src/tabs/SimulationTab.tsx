import { useEffect, useState } from 'react';
import Plot from 'react-plotly.js';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import {
  CONTROLLER_KEYS,
  defaultController,
  type BodeResult,
  type Controller,
  type NyquistResult,
  type StepResult,
} from '@/types/controller';

/**
 * Simulation tab — dry-run a controller against its plant model BEFORE sending
 * to the robot. Uses the committed gains from regbot_mg.m by default, or loads
 * a saved preset.
 *
 * Shows three plots at once for the chosen controller:
 *   - Open-loop Bode (with GM/PM)
 *   - Closed-loop step response
 *   - Nyquist
 */
export function SimulationTab() {
  const [selected, setSelected] = useState('cvel');
  const [controller, setController] = useState<Controller>(() => seed('cvel'));
  const [duration, setDuration] = useState(5);

  useEffect(() => {
    setController(seed(selected));
  }, [selected]);

  const presetList = useQuery({ queryKey: ['presets'], queryFn: api.presets.list });

  const bode = useQuery<BodeResult>({
    queryKey: ['sim-bode', controller],
    queryFn: () => api.sim.bode(controller, 'open'),
  });
  const step = useQuery<StepResult>({
    queryKey: ['sim-step', controller, duration],
    queryFn: () => api.sim.step(controller, duration),
  });
  const nyq = useQuery<NyquistResult>({
    queryKey: ['sim-nyquist', controller],
    queryFn: () => api.sim.nyquist(controller),
  });

  return (
    <div className="h-full grid grid-cols-12 gap-4 min-h-0">
      <aside className="col-span-3 flex flex-col gap-3 overflow-y-auto">
        <Card title="Controller">
          <div className="p-1">
            {Object.entries(CONTROLLER_KEYS).map(([k, name]) => (
              <button
                key={k}
                onClick={() => setSelected(k)}
                className={cn(
                  'w-full text-left px-2 py-1.5 rounded-md text-sm mb-0.5',
                  selected === k ? 'bg-primary/15 border border-primary/40' : 'hover:bg-accent',
                )}
              >
                <span className="font-mono text-xs text-muted-foreground">{k}</span>
                <span className="ml-2">{name}</span>
              </button>
            ))}
          </div>
        </Card>

        <Card title="Simulation params">
          <div className="p-3 space-y-3">
            <label className="flex flex-col gap-1 text-sm">
              <span className="text-muted-foreground text-xs font-mono">Step duration [s]</span>
              <input
                type="number"
                min={0.1}
                max={60}
                step={0.5}
                value={duration}
                onChange={(e) => setDuration(Number(e.target.value) || 5)}
                className="rounded-md border border-input bg-background px-2 py-1.5 text-sm font-mono"
              />
            </label>
          </div>
        </Card>

        <Card title="Load from preset">
          <div className="p-2 space-y-1">
            {(presetList.data ?? []).length === 0 && (
              <div className="text-xs text-muted-foreground px-2 py-2">
                No presets yet. Save one from the Control tab.
              </div>
            )}
            {(presetList.data ?? []).map((name) => (
              <button
                key={name}
                onClick={async () => {
                  const p = await api.presets.get(name);
                  const c = p.controllers[selected];
                  if (c) setController(c);
                }}
                className="w-full text-left text-xs font-mono px-2 py-1 rounded hover:bg-accent"
              >
                {name}
              </button>
            ))}
          </div>
        </Card>
      </aside>

      <section className="col-span-9 grid grid-rows-2 grid-cols-2 gap-3 min-h-0">
        <Card title={`Bode — open loop (${selected})`}>
          <BodeMini data={bode.data} />
        </Card>
        <Card title="Step response — closed loop">
          <StepMini data={step.data} />
        </Card>
        <Card title="Nyquist">
          <NyquistMini data={nyq.data} />
        </Card>
        <Card title="Current controller summary">
          <Summary c={controller} />
        </Card>
      </section>
    </div>
  );
}

function seed(key: string): Controller {
  const d = defaultController(key);
  // Committed gains from regbot_mg.m so the sim shows something on first load
  if (key === 'cvel')
    return {
      ...d,
      enabled: true,
      kp: 13.2037,
      integrator: { ...d.integrator, enabled: true, tau: 0.1 },
    };
  if (key === 'cbal')
    return {
      ...d,
      enabled: true,
      kp: 1.1999,
      integrator: { ...d.integrator, enabled: true, tau: 0.2 },
      lead_fwd: { enabled: true, tau_zero: 0.0442, tau_pole: 0.0442 / 4 },
    };
  if (key === 'cbav')
    return {
      ...d,
      enabled: true,
      kp: 0.1581,
      integrator: { ...d.integrator, enabled: true, tau: 3.0 },
    };
  if (key === 'cbap') return { ...d, enabled: true, kp: 0.5411 };
  return d;
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="border border-border rounded-lg bg-card overflow-hidden flex flex-col min-h-0">
      <div className="px-3 py-2 border-b border-border text-xs font-mono uppercase tracking-wider text-muted-foreground">
        {title}
      </div>
      <div className="flex-1 min-h-0 overflow-auto">{children}</div>
    </div>
  );
}

function BodeMini({ data }: { data?: BodeResult }) {
  if (!data) return <Loading />;
  return (
    <div className="p-2">
      <Plot
        data={[
          {
            x: data.omega,
            y: data.magnitudeDb,
            name: '|L|',
            type: 'scatter',
            mode: 'lines',
            line: { color: '#2f3eea', width: 2 },
          },
        ]}
        layout={commonLayout('ω [rad/s]', 'dB', true)}
        config={{ displayModeBar: false, responsive: true }}
        style={{ width: '100%' }}
      />
      <div className="flex gap-3 text-[10px] font-mono text-muted-foreground px-2">
        <span>GM={data.gainMarginDb?.toFixed(1) ?? '∞'} dB</span>
        <span>PM={data.phaseMarginDeg?.toFixed(1) ?? '—'}°</span>
        <span>ωc={data.gainCrossover?.toFixed(2) ?? '—'} rad/s</span>
      </div>
    </div>
  );
}

function StepMini({ data }: { data?: StepResult }) {
  if (!data) return <Loading />;
  return (
    <div className="p-2">
      <Plot
        data={[
          {
            x: data.time,
            y: data.output,
            name: 'y',
            type: 'scatter',
            mode: 'lines',
            line: { color: '#fc7634', width: 2 },
          },
        ]}
        layout={commonLayout('t [s]', 'y')}
        config={{ displayModeBar: false, responsive: true }}
        style={{ width: '100%' }}
      />
      <div className="flex gap-3 text-[10px] font-mono text-muted-foreground px-2">
        <span>rise={data.riseTime?.toFixed(3) ?? '—'} s</span>
        <span>settling={data.settlingTime?.toFixed(3) ?? '—'} s</span>
        <span>OS={data.overshootPct?.toFixed(1) ?? '—'}%</span>
      </div>
    </div>
  );
}

function NyquistMini({ data }: { data?: NyquistResult }) {
  if (!data) return <Loading />;
  return (
    <div className="p-2">
      <Plot
        data={[
          {
            x: data.real,
            y: data.imag,
            name: 'L(jω)',
            type: 'scatter',
            mode: 'lines',
            line: { color: '#79238e', width: 1.6 },
          },
          {
            x: [-1],
            y: [0],
            name: '(−1,0)',
            type: 'scatter',
            mode: 'markers',
            marker: { color: '#990000', size: 10, symbol: 'x' },
          },
        ]}
        layout={{
          ...commonLayout('Re', 'Im'),
          xaxis: {
            ...commonLayout('Re', 'Im').xaxis,
            scaleanchor: 'y',
          },
        }}
        config={{ displayModeBar: false, responsive: true }}
        style={{ width: '100%' }}
      />
    </div>
  );
}

function Loading() {
  return (
    <div className="flex items-center justify-center h-full text-xs text-muted-foreground p-6">
      computing…
    </div>
  );
}

function Summary({ c }: { c: Controller }) {
  return (
    <div className="p-4 space-y-1.5 text-sm font-mono">
      <Row k="Kp" v={c.kp.toFixed(4)} />
      {c.integrator.enabled && (
        <>
          <Row k="τᵢ" v={`${c.integrator.tau.toFixed(3)} s`} />
          <Row k="I lim" v={c.integrator.limit.toFixed(2)} />
        </>
      )}
      {c.lead_fwd.enabled && (
        <>
          <Row k="lead τz" v={`${c.lead_fwd.tau_zero.toFixed(3)} s`} />
          <Row k="lead τp" v={`${c.lead_fwd.tau_pole.toFixed(3)} s`} />
        </>
      )}
      {c.feedforward.enabled && <Row k="Kff" v={c.feedforward.kp.toFixed(3)} />}
      {c.output_limit.enabled && <Row k="|u| ≤" v={c.output_limit.value.toFixed(2)} />}
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between">
      <span className="text-muted-foreground">{k}</span>
      <span>{v}</span>
    </div>
  );
}

function commonLayout(xLabel: string, yLabel: string, logX = false): Record<string, unknown> {
  return {
    paper_bgcolor: 'rgba(0,0,0,0)',
    plot_bgcolor: 'rgba(0,0,0,0)',
    font: { color: '#cbd5e1', family: 'JetBrains Mono, monospace', size: 10 },
    xaxis: {
      title: { text: xLabel, font: { size: 10 } },
      gridcolor: '#1e293b',
      type: logX ? 'log' : 'linear',
    },
    yaxis: { title: { text: yLabel, font: { size: 10 } }, gridcolor: '#1e293b', zerolinecolor: '#475569' },
    margin: { l: 48, r: 10, t: 10, b: 34 },
    height: 180,
    showlegend: false,
  };
}
