import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Gauge, Ruler, Activity, Settings2, Zap } from 'lucide-react';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { useRobotStore } from '@/stores/robotStore';

/**
 * Calibration tab — five sub-tools: IR distance, Line edge, IMU, Motor test, Servo.
 * Each one fires raw calibration commands to the Teensy. Live sensor values come
 * from the WebSocket stream (pose / imu / etc.) already ingested by the robot store.
 */

type SubKey = 'ir' | 'edge' | 'imu' | 'motor' | 'servo';

export function CalibrationTab() {
  const [active, setActive] = useState<SubKey>('motor');
  const connected = useRobotStore((s) => s.status === 'connected');

  const tabs: { key: SubKey; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { key: 'motor', label: 'Motor test', icon: Zap },
    { key: 'servo', label: 'Servos', icon: Settings2 },
    { key: 'imu',   label: 'IMU', icon: Activity },
    { key: 'edge',  label: 'Line edge', icon: Ruler },
    { key: 'ir',    label: 'IR distance', icon: Gauge },
  ];

  return (
    <div className="h-full flex flex-col gap-4">
      {!connected && (
        <div className="rounded-lg border border-dtu-yellow/50 bg-dtu-yellow/10 p-3 text-sm">
          Not connected — calibration commands are queued only and won't reach the robot.
        </div>
      )}

      <nav className="flex gap-1 border-b border-border">
        {tabs.map((t) => {
          const Icon = t.icon;
          const on = active === t.key;
          return (
            <button
              key={t.key}
              onClick={() => setActive(t.key)}
              className={cn(
                'inline-flex items-center gap-2 px-3 py-2 text-sm font-medium rounded-t-md border border-b-0 transition-colors',
                on
                  ? 'border-border bg-card text-foreground'
                  : 'border-transparent text-muted-foreground hover:text-foreground hover:bg-accent',
              )}
            >
              <Icon className="w-4 h-4" />
              {t.label}
            </button>
          );
        })}
      </nav>

      <div className="flex-1 min-h-0 overflow-y-auto">
        {active === 'motor' && <MotorSubtab />}
        {active === 'servo' && <ServoSubtab />}
        {active === 'imu' && <ImuSubtab />}
        {active === 'edge' && <EdgeSubtab />}
        {active === 'ir' && <IrSubtab />}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Motor test
// ---------------------------------------------------------------------------

function MotorSubtab() {
  const [left, setLeft] = useState(0);
  const [right, setRight] = useState(0);
  const send = useMutation({ mutationFn: () => api.cal.motorTest(left, right) });
  const allStop = useMutation({ mutationFn: () => api.cal.motorTest(0, 0) });

  return (
    <Section title="Motor test" blurb="Send direct voltages to each wheel. Use for friction / gear-ratio checks.">
      <div className="grid grid-cols-2 gap-6">
        <SliderInput
          label="Left motor [V]"
          value={left}
          onChange={setLeft}
          min={-9}
          max={9}
          step={0.1}
        />
        <SliderInput
          label="Right motor [V]"
          value={right}
          onChange={setRight}
          min={-9}
          max={9}
          step={0.1}
        />
      </div>
      <div className="flex gap-2 mt-4">
        <Action onClick={() => send.mutate()} kind="primary">Send voltages</Action>
        <Action
          onClick={() => {
            setLeft(0);
            setRight(0);
            allStop.mutate();
          }}
          kind="danger"
        >
          All stop
        </Action>
      </div>
    </Section>
  );
}

// ---------------------------------------------------------------------------
// Servos
// ---------------------------------------------------------------------------

function ServoSubtab() {
  const [channel, setChannel] = useState(1);
  const [position, setPosition] = useState(0);
  const [speed, setSpeed] = useState(0);
  const send = useMutation({ mutationFn: () => api.cal.servo(channel, position, speed) });

  return (
    <Section title="Servo" blurb="Drive a specific servo channel. Position range: −2000 to +2000 ≈ ±90°. Speed 0 = instant.">
      <div className="grid grid-cols-3 gap-6">
        <NumInput label="Channel" value={channel} onChange={setChannel} step={1} min={1} max={5} />
        <SliderInput
          label="Position"
          value={position}
          onChange={setPosition}
          min={-2000}
          max={2000}
          step={10}
        />
        <NumInput label="Speed (0=instant)" value={speed} onChange={setSpeed} step={10} min={0} />
      </div>
      <div className="flex gap-2 mt-4">
        <Action onClick={() => send.mutate()} kind="primary">Send</Action>
        <Action
          onClick={() => {
            setPosition(0);
            send.mutate();
          }}
        >
          Center
        </Action>
      </div>
    </Section>
  );
}

// ---------------------------------------------------------------------------
// IMU
// ---------------------------------------------------------------------------

function ImuSubtab() {
  const zero = useMutation({ mutationFn: () => api.cal.imuZero() });

  return (
    <Section
      title="IMU"
      blurb="Zero the gyro bias by holding the robot still and clicking the button. Raw gyro/accel readings stream on the Log tab when subscribed."
    >
      <div className="grid grid-cols-2 gap-4 max-w-2xl">
        <MetricCard label="Tilt" value="stream via /ws" unit="rad" />
        <MetricCard label="Gyro z" value="stream via /ws" unit="rad/s" />
      </div>
      <div className="mt-4">
        <Action onClick={() => zero.mutate()} kind="primary">
          Zero IMU bias
        </Action>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">
        The Teensy will sample gyro/accelerometer for ~1 second and update its internal
        bias estimate. Repeat any time the robot sits noticeably off-level.
      </p>
    </Section>
  );
}

// ---------------------------------------------------------------------------
// Line edge
// ---------------------------------------------------------------------------

function EdgeSubtab() {
  const white = useMutation({ mutationFn: () => api.cal.edgeWhite() });
  const black = useMutation({ mutationFn: () => api.cal.edgeBlack() });

  return (
    <Section
      title="Line edge"
      blurb="Two-point calibration for the line-follower sensor. Place the sensor over WHITE surface, hit the white button; repeat for BLACK."
    >
      <div className="grid grid-cols-2 gap-3 max-w-xl">
        <Action onClick={() => white.mutate()} kind="neutral">
          Calibrate WHITE
        </Action>
        <Action onClick={() => black.mutate()} kind="neutral">
          Calibrate BLACK
        </Action>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">
        The Teensy stores the reference values in EEPROM — use <b>Save to flash</b> on the
        connection toolbar to persist permanently.
      </p>
    </Section>
  );
}

// ---------------------------------------------------------------------------
// IR distance
// ---------------------------------------------------------------------------

function IrSubtab() {
  const [s1Short, setS1Short] = useState(20);
  const [s1Long, setS1Long] = useState(80);
  const [s2Short, setS2Short] = useState(20);
  const [s2Long, setS2Long] = useState(80);

  const cal = useMutation({
    mutationFn: (args: { sensor: 1 | 2; cm: number }) =>
      api.cal.ir(args.sensor, args.cm),
  });

  return (
    <Section
      title="IR distance"
      blurb="Two-point calibration per sensor. Place an object at the given distance, then click the corresponding button."
    >
      <div className="grid grid-cols-2 gap-6 max-w-4xl">
        <IrColumn
          title="Sensor 1"
          short={s1Short}
          long={s1Long}
          onShort={setS1Short}
          onLong={setS1Long}
          onCalShort={() => cal.mutate({ sensor: 1, cm: s1Short })}
          onCalLong={() => cal.mutate({ sensor: 1, cm: s1Long })}
        />
        <IrColumn
          title="Sensor 2"
          short={s2Short}
          long={s2Long}
          onShort={setS2Short}
          onLong={setS2Long}
          onCalShort={() => cal.mutate({ sensor: 2, cm: s2Short })}
          onCalLong={() => cal.mutate({ sensor: 2, cm: s2Long })}
        />
      </div>
    </Section>
  );
}

function IrColumn({
  title,
  short,
  long,
  onShort,
  onLong,
  onCalShort,
  onCalLong,
}: {
  title: string;
  short: number;
  long: number;
  onShort: (v: number) => void;
  onLong: (v: number) => void;
  onCalShort: () => void;
  onCalLong: () => void;
}) {
  return (
    <div className="border border-border rounded-lg bg-card p-4 space-y-3">
      <div className="text-sm font-semibold">{title}</div>
      <div className="flex items-center gap-3">
        <NumInput label="Short [cm]" value={short} onChange={onShort} step={1} min={5} max={300} />
        <Action onClick={onCalShort}>Cal short</Action>
      </div>
      <div className="flex items-center gap-3">
        <NumInput label="Long [cm]" value={long} onChange={onLong} step={1} min={5} max={300} />
        <Action onClick={onCalLong}>Cal long</Action>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Primitives
// ---------------------------------------------------------------------------

function Section({
  title,
  blurb,
  children,
}: {
  title: string;
  blurb?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="border border-border rounded-lg bg-card p-5">
      <div className="mb-4">
        <h3 className="text-lg font-semibold">{title}</h3>
        {blurb && <p className="text-sm text-muted-foreground mt-0.5">{blurb}</p>}
      </div>
      {children}
    </div>
  );
}

function NumInput({
  label,
  value,
  onChange,
  step,
  min,
  max,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  step?: number;
  min?: number;
  max?: number;
}) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      <span className="text-muted-foreground text-xs font-mono">{label}</span>
      <input
        type="number"
        value={value}
        min={min}
        max={max}
        step={step ?? 0.01}
        onChange={(e) => {
          const n = Number(e.target.value);
          if (Number.isFinite(n)) onChange(n);
        }}
        className="rounded-md border border-input bg-background px-2 py-1.5 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-primary"
      />
    </label>
  );
}

function SliderInput({
  label,
  value,
  onChange,
  min,
  max,
  step,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  min: number;
  max: number;
  step: number;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between">
        <span className="text-xs font-mono text-muted-foreground">{label}</span>
        <span className="text-sm font-mono">{value.toFixed(Math.abs(step) < 1 ? 2 : 0)}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-primary"
      />
      <div className="flex justify-between text-[10px] font-mono text-muted-foreground">
        <span>{min}</span>
        <span>0</span>
        <span>{max}</span>
      </div>
    </div>
  );
}

function MetricCard({ label, value, unit }: { label: string; value: string; unit: string }) {
  return (
    <div className="border border-border rounded-md bg-background p-3">
      <div className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</div>
      <div className="font-mono text-sm">{value}</div>
      <div className="text-[10px] text-muted-foreground">[{unit}]</div>
    </div>
  );
}

function Action({
  children,
  onClick,
  kind = 'neutral',
}: {
  children: React.ReactNode;
  onClick: () => void;
  kind?: 'neutral' | 'primary' | 'good' | 'danger';
}) {
  const styles: Record<string, string> = {
    neutral: 'bg-transparent border-border hover:bg-accent text-foreground',
    primary: 'bg-primary hover:bg-primary/90 text-primary-foreground border-primary',
    good: 'bg-dtu-green hover:bg-dtu-green/90 text-white border-dtu-green',
    danger: 'bg-dtu-red hover:bg-dtu-red/90 text-white border-dtu-red',
  };
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium rounded-md border transition-colors',
        styles[kind],
      )}
    >
      {children}
    </button>
  );
}
