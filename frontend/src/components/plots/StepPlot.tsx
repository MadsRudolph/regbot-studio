import Plot from 'react-plotly.js';
import type { StepResult } from '@/types/controller';

type Props = { data: StepResult | null; loading?: boolean };

export function StepPlot({ data, loading }: Props) {
  if (loading) {
    return (
      <div className="flex items-center justify-center h-64 border border-border rounded-lg bg-card text-muted-foreground text-sm">
        computing…
      </div>
    );
  }
  if (!data) {
    return (
      <div className="flex items-center justify-center h-64 border border-border rounded-lg bg-card text-muted-foreground text-sm">
        No step response yet.
      </div>
    );
  }

  return (
    <div>
      <Plot
        data={[
          {
            x: data.time,
            y: data.output,
            type: 'scatter',
            mode: 'lines',
            line: { color: '#fc7634', width: 2 },
            name: 'y(t)',
          },
        ]}
        layout={{
          paper_bgcolor: 'rgba(0,0,0,0)',
          plot_bgcolor: 'rgba(0,0,0,0)',
          font: { color: '#cbd5e1', family: 'JetBrains Mono, monospace', size: 11 },
          title: { text: 'Step response — closed loop', font: { size: 13 } },
          xaxis: { title: 't [s]', gridcolor: '#1e293b' },
          yaxis: { title: 'y', gridcolor: '#1e293b', zerolinecolor: '#475569' },
          margin: { l: 50, r: 10, t: 30, b: 40 },
          height: 260,
          shapes:
            data.steadyState != null
              ? [
                  {
                    type: 'line',
                    x0: 0,
                    x1: Math.max(...data.time),
                    y0: data.steadyState,
                    y1: data.steadyState,
                    line: { color: '#1fd082', dash: 'dot', width: 1 },
                  },
                ]
              : undefined,
        }}
        config={{ displayModeBar: false, responsive: true }}
        style={{ width: '100%' }}
      />
      <div className="flex flex-wrap gap-4 text-xs font-mono text-muted-foreground px-2">
        <Stat label="rise" value={fmtS(data.riseTime)} />
        <Stat label="settling" value={fmtS(data.settlingTime)} />
        <Stat label="overshoot" value={fmtPct(data.overshootPct)} />
        <Stat label="ss" value={fmtVal(data.steadyState)} />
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
const fmtS = (v: number | null) => (v == null ? '—' : `${v.toFixed(3)} s`);
const fmtPct = (v: number | null) => (v == null ? '—' : `${v.toFixed(1)} %`);
const fmtVal = (v: number | null) => (v == null ? '—' : v.toFixed(3));
