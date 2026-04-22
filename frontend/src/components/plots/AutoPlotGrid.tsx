import Plot from 'react-plotly.js';
import type { ParsedLog, LogSeries } from '@/types/run';

/**
 * Auto-plot: given a ParsedLog, renders the standard set of panels a REGBOT
 * lab session cares about. No config needed — drop in a log, get plots.
 *
 * Panels (when the relevant series are present):
 *   1. Wheel velocity — ref L/R vs actual L/R
 *   2. Motor voltage — u_L, u_R
 *   3. X-Y trajectory (top-down)
 *   4. Heading (rad) vs time
 *   5. Tilt (rad) vs time — key for balance tests
 *   6. Battery (V) vs time
 *   7. State (step) vs time
 */
export function AutoPlotGrid({ log }: { log: ParsedLog }) {
  const s: Record<string, LogSeries | undefined> = Object.fromEntries(
    log.series.map((x) => [x.key, x]),
  );
  const t = log.time;

  return (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
      {s.vel_ref_left && s.wheel_vel_left && (
        <Panel title="Wheel velocity — reference vs actual" unit="m/s">
          <LinePlot
            t={t}
            traces={[
              { name: 'ref L', values: s.vel_ref_left.values, color: '#2f3eea', dash: 'dash' },
              { name: 'ref R', values: s.vel_ref_right?.values, color: '#030f4f', dash: 'dash' },
              { name: 'actual L', values: s.wheel_vel_left.values, color: '#1fd082' },
              { name: 'actual R', values: s.wheel_vel_right?.values, color: '#fc7634' },
            ]}
            yLabel="m/s"
          />
        </Panel>
      )}

      {s.voltage_left && (
        <Panel title="Motor voltage" unit="V">
          <LinePlot
            t={t}
            traces={[
              { name: 'u_L', values: s.voltage_left.values, color: '#990000' },
              { name: 'u_R', values: s.voltage_right?.values, color: '#79238e' },
            ]}
            yLabel="V"
          />
        </Panel>
      )}

      {s.pose_x && s.pose_y && (
        <Panel title="Trajectory (top-down)" unit="m">
          <TrajectoryPlot x={s.pose_x.values} y={s.pose_y.values} />
        </Panel>
      )}

      {s.pose_heading && (
        <Panel title="Heading" unit="rad">
          <LinePlot
            t={t}
            traces={[{ name: 'θ', values: s.pose_heading.values, color: '#2f3eea' }]}
            yLabel="rad"
          />
        </Panel>
      )}

      {s.tilt && (
        <Panel title="Tilt (balance)" unit="rad">
          <LinePlot
            t={t}
            traces={[{ name: 'tilt', values: s.tilt.values, color: '#fc7634' }]}
            yLabel="rad"
          />
        </Panel>
      )}

      {s.battery && (
        <Panel title="Battery" unit="V">
          <LinePlot
            t={t}
            traces={[{ name: 'V_bat', values: s.battery.values, color: '#1fd082' }]}
            yLabel="V"
          />
        </Panel>
      )}

      {s.state && (
        <Panel title="State" unit="">
          <LinePlot
            t={t}
            traces={[{ name: 'state', values: s.state.values, color: '#f6d04d', shape: 'hv' }]}
            yLabel="code"
          />
        </Panel>
      )}
    </div>
  );
}

function Panel({
  title,
  unit,
  children,
}: {
  title: string;
  unit: string;
  children: React.ReactNode;
}) {
  return (
    <div className="border border-border rounded-lg bg-card overflow-hidden">
      <div className="px-3 py-2 border-b border-border flex items-center justify-between">
        <span className="text-xs font-mono uppercase tracking-wider text-muted-foreground">
          {title}
        </span>
        {unit && <span className="text-[10px] font-mono text-muted-foreground">[{unit}]</span>}
      </div>
      <div className="p-2">{children}</div>
    </div>
  );
}

type Trace = {
  name: string;
  values?: number[];
  color: string;
  dash?: 'solid' | 'dash' | 'dot';
  shape?: 'linear' | 'hv' | 'spline';
};

function LinePlot({
  t,
  traces,
  yLabel,
}: {
  t: number[];
  traces: Trace[];
  yLabel: string;
}) {
  const data = traces
    .filter((tr) => tr.values && tr.values.length)
    .map((tr) => ({
      x: t,
      y: tr.values,
      type: 'scatter' as const,
      mode: 'lines' as const,
      name: tr.name,
      line: { color: tr.color, width: 1.4, dash: tr.dash ?? 'solid', shape: tr.shape ?? 'linear' },
    }));

  return (
    <Plot
      data={data}
      layout={{
        paper_bgcolor: 'rgba(0,0,0,0)',
        plot_bgcolor: 'rgba(0,0,0,0)',
        font: { color: '#cbd5e1', family: 'JetBrains Mono, monospace', size: 10 },
        xaxis: { title: { text: 't [s]', font: { size: 10 } }, gridcolor: '#1e293b' },
        yaxis: { title: { text: yLabel, font: { size: 10 } }, gridcolor: '#1e293b', zerolinecolor: '#475569' },
        margin: { l: 48, r: 10, t: 8, b: 32 },
        height: 220,
        showlegend: traces.length > 1,
        legend: { orientation: 'h', y: -0.25, font: { size: 9 } },
      }}
      config={{ displayModeBar: false, responsive: true }}
      style={{ width: '100%' }}
    />
  );
}

function TrajectoryPlot({ x, y }: { x: number[]; y: number[] }) {
  return (
    <Plot
      data={[
        {
          x,
          y,
          type: 'scatter',
          mode: 'lines',
          line: { color: '#fc7634', width: 2 },
          name: 'path',
        },
        // start and end markers
        {
          x: [x[0]],
          y: [y[0]],
          type: 'scatter',
          mode: 'markers',
          marker: { color: '#1fd082', size: 10 },
          name: 'start',
        },
        {
          x: [x[x.length - 1]],
          y: [y[y.length - 1]],
          type: 'scatter',
          mode: 'markers',
          marker: { color: '#990000', size: 10, symbol: 'x' },
          name: 'end',
        },
      ]}
      layout={{
        paper_bgcolor: 'rgba(0,0,0,0)',
        plot_bgcolor: 'rgba(0,0,0,0)',
        font: { color: '#cbd5e1', family: 'JetBrains Mono, monospace', size: 10 },
        xaxis: { title: { text: 'x [m]', font: { size: 10 } }, gridcolor: '#1e293b', scaleanchor: 'y' },
        yaxis: { title: { text: 'y [m]', font: { size: 10 } }, gridcolor: '#1e293b', zerolinecolor: '#475569' },
        margin: { l: 48, r: 10, t: 8, b: 32 },
        height: 240,
        showlegend: true,
        legend: { orientation: 'h', y: -0.18, font: { size: 9 } },
      }}
      config={{ displayModeBar: false, responsive: true }}
      style={{ width: '100%' }}
    />
  );
}
