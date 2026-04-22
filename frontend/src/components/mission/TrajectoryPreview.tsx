import Plot from 'react-plotly.js';
import type { MissionStep } from '@/types/missionStep';

/**
 * Client-side kinematic preview of a mission.
 *
 * Simple integration:
 *   - Forward steps advance (x, y) along the current heading by `distance`
 *     (or `velocity · time` if distance isn't set).
 *   - Turn steps rotate the heading by `turn_angle` (no translation).
 *   - Wait / Stop / Servo — no motion.
 *
 * Not a full nonlinear sim (no turn-rate arcs, no slip), just a visual aid so
 * the user can see what the route *should* do before uploading to the robot.
 * Markers denote where balance mode is active.
 */

type SimPoint = { x: number; y: number; stepIndex: number; balance: boolean };

export function TrajectoryPreview({ steps }: { steps: MissionStep[] }) {
  const points = simulate(steps);

  const x = points.map((p) => p.x);
  const y = points.map((p) => p.y);
  const balanceX = points.filter((p) => p.balance).map((p) => p.x);
  const balanceY = points.filter((p) => p.balance).map((p) => p.y);

  const haveMotion = points.length > 1 && (Math.max(...x) - Math.min(...x) > 1e-6 || Math.max(...y) - Math.min(...y) > 1e-6);

  return (
    <div>
      <Plot
        data={[
          {
            x,
            y,
            name: 'path',
            type: 'scatter',
            mode: 'lines+markers',
            line: { color: '#fc7634', width: 2 },
            marker: { size: 4, color: '#fc7634' },
          },
          {
            x: [x[0] ?? 0],
            y: [y[0] ?? 0],
            name: 'start',
            type: 'scatter',
            mode: 'markers',
            marker: { color: '#1fd082', size: 14, symbol: 'circle' },
          },
          {
            x: [x[x.length - 1] ?? 0],
            y: [y[y.length - 1] ?? 0],
            name: 'end',
            type: 'scatter',
            mode: 'markers',
            marker: { color: '#990000', size: 14, symbol: 'x' },
          },
          ...(balanceX.length > 0
            ? [
                {
                  x: balanceX,
                  y: balanceY,
                  name: 'balance',
                  type: 'scatter',
                  mode: 'markers',
                  marker: { color: '#f6d04d', size: 12, symbol: 'diamond-open', line: { width: 2 } },
                },
              ]
            : []),
        ]}
        layout={{
          paper_bgcolor: 'rgba(0,0,0,0)',
          plot_bgcolor: 'rgba(0,0,0,0)',
          font: { color: '#cbd5e1', family: 'JetBrains Mono, monospace', size: 10 },
          xaxis: {
            title: { text: 'x [m]', font: { size: 10 } },
            gridcolor: '#1e293b',
            zerolinecolor: '#475569',
            scaleanchor: 'y',
            zeroline: true,
          },
          yaxis: {
            title: { text: 'y [m]', font: { size: 10 } },
            gridcolor: '#1e293b',
            zerolinecolor: '#475569',
            zeroline: true,
          },
          margin: { l: 48, r: 10, t: 10, b: 34 },
          height: 360,
          showlegend: true,
          legend: { orientation: 'h', y: -0.12, font: { size: 9 } },
        }}
        config={{ displayModeBar: false, responsive: true }}
        style={{ width: '100%' }}
      />

      {!haveMotion && (
        <div className="text-[11px] text-muted-foreground text-center -mt-2">
          Add a Forward or Turn step to see the route.
        </div>
      )}
    </div>
  );
}

function simulate(steps: MissionStep[]): SimPoint[] {
  let x = 0,
    y = 0,
    theta = 0;
  const out: SimPoint[] = [{ x, y, stepIndex: -1, balance: false }];

  steps.forEach((step, i) => {
    if (step.kind === 'forward') {
      const dist =
        step.distance !== null
          ? step.distance
          : step.time !== null
          ? step.velocity * step.time
          : 0;
      x += dist * Math.cos(theta);
      y += dist * Math.sin(theta);
      out.push({ x, y, stepIndex: i, balance: step.balance });
    } else if (step.kind === 'turn') {
      theta += step.turn_angle;
      // A turn in place — keep position, mark the pivot so the user can see it
      out.push({ x, y, stepIndex: i, balance: step.balance });
    }
    // wait / stop / servo / custom — no translation
  });

  return out;
}
