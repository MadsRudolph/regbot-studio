import Plot from 'react-plotly.js';
import type { BodeResult } from '@/types/controller';

type Props = { data: BodeResult | null; loading?: boolean };

export function BodePlot({ data, loading }: Props) {
  if (loading) {
    return (
      <div className="flex items-center justify-center h-72 border border-border rounded-lg bg-card text-muted-foreground text-sm">
        computing…
      </div>
    );
  }
  if (!data) {
    return (
      <div className="flex items-center justify-center h-72 border border-border rounded-lg bg-card text-muted-foreground text-sm">
        Edit a controller parameter to preview its frequency response.
      </div>
    );
  }

  const common = {
    paper_bgcolor: 'rgba(0,0,0,0)',
    plot_bgcolor: 'rgba(0,0,0,0)',
    font: { color: '#cbd5e1', family: 'JetBrains Mono, monospace', size: 11 },
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
      <Plot
        data={[
          {
            x: data.omega,
            y: data.magnitudeDb,
            type: 'scatter',
            mode: 'lines',
            line: { color: '#2f3eea', width: 2 },
            name: '|L|',
          },
        ]}
        layout={{
          ...common,
          title: { text: 'Magnitude (dB)', font: { size: 13 } },
          xaxis: { type: 'log', title: 'ω [rad/s]', gridcolor: '#1e293b' },
          yaxis: { title: 'dB', gridcolor: '#1e293b', zerolinecolor: '#475569' },
          margin: { l: 50, r: 10, t: 30, b: 40 },
          height: 260,
        }}
        config={{ displayModeBar: false, responsive: true }}
        style={{ width: '100%' }}
      />
      <Plot
        data={[
          {
            x: data.omega,
            y: data.phaseDeg,
            type: 'scatter',
            mode: 'lines',
            line: { color: '#1fd082', width: 2 },
            name: '∠L',
          },
        ]}
        layout={{
          ...common,
          title: { text: 'Phase (deg)', font: { size: 13 } },
          xaxis: { type: 'log', title: 'ω [rad/s]', gridcolor: '#1e293b' },
          yaxis: { title: 'deg', gridcolor: '#1e293b', zerolinecolor: '#475569' },
          shapes: [
            {
              type: 'line',
              x0: Math.min(...data.omega),
              x1: Math.max(...data.omega),
              y0: -180,
              y1: -180,
              line: { color: '#990000', dash: 'dash', width: 1 },
            },
          ],
          margin: { l: 50, r: 10, t: 30, b: 40 },
          height: 260,
        }}
        config={{ displayModeBar: false, responsive: true }}
        style={{ width: '100%' }}
      />

      <div className="md:col-span-2 flex flex-wrap gap-4 text-xs font-mono text-muted-foreground px-2">
        <Stat label="GM" value={fmtDb(data.gainMarginDb)} />
        <Stat label="PM" value={fmtDeg(data.phaseMarginDeg)} />
        <Stat label="ωc" value={fmtRad(data.gainCrossover)} />
        <Stat label="ω₁₈₀" value={fmtRad(data.phaseCrossover)} />
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <span className="text-dtu-blue">{label}</span> = <span className="text-foreground">{value}</span>
    </div>
  );
}

const fmtDb = (v: number | null) => (v == null ? '∞' : `${v.toFixed(1)} dB`);
const fmtDeg = (v: number | null) => (v == null ? '—' : `${v.toFixed(1)}°`);
const fmtRad = (v: number | null) => (v == null ? '—' : `${v.toFixed(2)} rad/s`);
