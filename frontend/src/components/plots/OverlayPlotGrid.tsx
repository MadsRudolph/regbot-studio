import Plot from 'react-plotly.js';
import type { ParsedLog } from '@/types/run';

/**
 * Overlay multiple runs on the same plots. Each run gets a colour; series with
 * the same key across runs get plotted together with the run name in the legend.
 */

type Named = { name: string; log: ParsedLog };
type Props = { runs: Named[] };

// Palette — picked to be visually distinct in dark mode and colour-blind friendly
const PALETTE = ['#2f3eea', '#1fd082', '#fc7634', '#79238e', '#f6d04d', '#990000', '#4fc3f7', '#ba68c8'];

export function OverlayPlotGrid({ runs }: Props) {
  if (runs.length === 0) {
    return (
      <div className="text-sm text-muted-foreground text-center p-10 border border-dashed border-border rounded-lg">
        Select 2+ runs on the left to overlay them here.
      </div>
    );
  }

  const panels: { title: string; keys: string[]; yUnit: string }[] = [
    { title: 'Wheel velocity (L)', keys: ['wheel_vel_left', 'vel_ref_left'], yUnit: 'm/s' },
    { title: 'Wheel velocity (R)', keys: ['wheel_vel_right', 'vel_ref_right'], yUnit: 'm/s' },
    { title: 'Motor voltage', keys: ['voltage_left', 'voltage_right'], yUnit: 'V' },
    { title: 'Heading', keys: ['pose_heading'], yUnit: 'rad' },
    { title: 'Tilt', keys: ['tilt'], yUnit: 'rad' },
    { title: 'Battery', keys: ['battery'], yUnit: 'V' },
  ];

  return (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
      {panels.map((p) => (
        <Panel key={p.title} title={p.title} unit={p.yUnit}>
          <OverlayLine runs={runs} keys={p.keys} yUnit={p.yUnit} />
        </Panel>
      ))}
      <Panel title="Trajectory (X–Y)" unit="m">
        <OverlayXY runs={runs} />
      </Panel>
    </div>
  );
}

function Panel({ title, unit, children }: { title: string; unit: string; children: React.ReactNode }) {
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

function OverlayLine({
  runs,
  keys,
  yUnit,
}: {
  runs: Named[];
  keys: string[];
  yUnit: string;
}) {
  const traces: Record<string, unknown>[] = [];
  runs.forEach((r, i) => {
    const color = PALETTE[i % PALETTE.length];
    keys.forEach((k, ki) => {
      const s = r.log.series.find((x) => x.key === k);
      if (!s || s.values.length === 0) return;
      traces.push({
        x: r.log.time,
        y: s.values,
        name: keys.length === 1 ? r.name : `${r.name} · ${s.label ?? k}`,
        type: 'scatter',
        mode: 'lines',
        line: { color, width: 1.4, dash: ki === 0 ? 'solid' : 'dash' },
      });
    });
  });

  return (
    <Plot
      data={traces}
      layout={{
        paper_bgcolor: 'rgba(0,0,0,0)',
        plot_bgcolor: 'rgba(0,0,0,0)',
        font: { color: '#cbd5e1', family: 'JetBrains Mono, monospace', size: 10 },
        xaxis: { title: { text: 't [s]', font: { size: 10 } }, gridcolor: '#1e293b' },
        yaxis: { title: { text: yUnit, font: { size: 10 } }, gridcolor: '#1e293b', zerolinecolor: '#475569' },
        margin: { l: 48, r: 10, t: 8, b: 32 },
        height: 220,
        showlegend: true,
        legend: { orientation: 'h', y: -0.25, font: { size: 9 } },
      }}
      config={{ displayModeBar: false, responsive: true }}
      style={{ width: '100%' }}
    />
  );
}

function OverlayXY({ runs }: { runs: Named[] }) {
  const traces: Record<string, unknown>[] = [];
  runs.forEach((r, i) => {
    const color = PALETTE[i % PALETTE.length];
    const x = r.log.series.find((s) => s.key === 'pose_x')?.values ?? [];
    const y = r.log.series.find((s) => s.key === 'pose_y')?.values ?? [];
    if (x.length === 0) return;
    traces.push({
      x,
      y,
      name: r.name,
      type: 'scatter',
      mode: 'lines',
      line: { color, width: 2 },
    });
    traces.push({
      x: [x[0]],
      y: [y[0]],
      type: 'scatter',
      mode: 'markers',
      showlegend: false,
      marker: { color, size: 6, symbol: 'circle' },
    });
    traces.push({
      x: [x[x.length - 1]],
      y: [y[y.length - 1]],
      type: 'scatter',
      mode: 'markers',
      showlegend: false,
      marker: { color, size: 8, symbol: 'x' },
    });
  });

  return (
    <Plot
      data={traces}
      layout={{
        paper_bgcolor: 'rgba(0,0,0,0)',
        plot_bgcolor: 'rgba(0,0,0,0)',
        font: { color: '#cbd5e1', family: 'JetBrains Mono, monospace', size: 10 },
        xaxis: {
          title: { text: 'x [m]', font: { size: 10 } },
          gridcolor: '#1e293b',
          scaleanchor: 'y',
        },
        yaxis: { title: { text: 'y [m]', font: { size: 10 } }, gridcolor: '#1e293b', zerolinecolor: '#475569' },
        margin: { l: 48, r: 10, t: 8, b: 32 },
        height: 260,
        showlegend: true,
        legend: { orientation: 'h', y: -0.15, font: { size: 9 } },
      }}
      config={{ displayModeBar: false, responsive: true }}
      style={{ width: '100%' }}
    />
  );
}
