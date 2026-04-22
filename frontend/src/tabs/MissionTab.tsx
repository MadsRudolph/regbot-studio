import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Plus,
  Trash2,
  Save,
  Upload as UploadIcon,
  Play,
  StopCircle,
  FileText,
  AlertCircle,
  ArrowRight,
  RotateCw,
  Timer,
  Hand,
  Sliders,
  GripVertical,
  Scale,
} from 'lucide-react';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { useRobotStore } from '@/stores/robotStore';
import type { Mission } from '@/types/mission';
import {
  linesToSteps,
  makeStep,
  stepToLine,
  type ForwardStep,
  type MissionStep,
  type ServoStep,
  type StopStep,
  type TurnStep,
  type WaitStep,
} from '@/types/missionStep';
import { TrajectoryPreview } from '@/components/mission/TrajectoryPreview';

/**
 * Mission tab — visual route builder.
 *
 *   ┌─ Saved missions ─┐  ┌─ Palette ─┐  ┌─ Route timeline ──────┐  ┌─ Preview ──┐
 *   │ mission_1        │  │ Forward   │  │ (1) Forward 0.5m      │  │  .───.    │
 *   │ mission_2        │  │ Turn      │  │     balance: off      │  │ ( path )  │
 *   │ …                │  │ Wait      │  │ (2) Turn 90°          │  │  '───'    │
 *   │                  │  │ Stop      │  │ (3) Forward 1.0m, bal │  │           │
 *   │                  │  │ Servo     │  │     …                 │  │           │
 *   └──────────────────┘  └───────────┘  └───────────────────────┘  └───────────┘
 *
 * Drag a palette chip onto the timeline to add a step. Drag step cards within
 * the timeline to reorder. Each card has an inline "balance" toggle + delete.
 * The preview on the right integrates forward kinematics to show what the
 * route should look like.
 */

const TYPE_ICONS = {
  forward: ArrowRight,
  turn: RotateCw,
  wait: Timer,
  stop: Hand,
  servo: Sliders,
  custom: FileText,
};

type Kind = MissionStep['kind'];

export function MissionTab() {
  const qc = useQueryClient();
  const connected = useRobotStore((s) => s.status === 'connected');

  const { data: names = [] } = useQuery({
    queryKey: ['missions'],
    queryFn: api.missions.list,
  });

  const [activeName, setActiveName] = useState<string | null>(null);
  const [missionName, setMissionName] = useState('mission_1');
  const [missionDesc, setMissionDesc] = useState('');
  const [steps, setSteps] = useState<MissionStep[]>([]);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    if (!activeName && names.length > 0) setActiveName(names[0]);
  }, [names, activeName]);

  const loadQuery = useQuery({
    queryKey: ['mission', activeName],
    queryFn: () => (activeName ? api.missions.get(activeName) : Promise.resolve(null)),
    enabled: !!activeName,
  });

  useEffect(() => {
    const m = loadQuery.data;
    if (m) {
      setMissionName(m.name);
      setMissionDesc(m.description);
      setSteps(linesToSteps(m.lines));
      setDirty(false);
    }
  }, [loadQuery.data]);

  const buildMission = (): Mission => ({
    name: missionName,
    description: missionDesc,
    lines: steps.map((s, i) => stepToLine(s, i)),
  });

  const save = useMutation({
    mutationFn: () => api.missions.save(missionName, buildMission()),
    onSuccess: () => {
      setDirty(false);
      qc.invalidateQueries({ queryKey: ['missions'] });
      setActiveName(missionName);
    },
  });

  // Upload auto-saves first so a never-saved mission still works in one click.
  const upload = useMutation({
    mutationFn: async () => {
      await api.missions.save(missionName, buildMission());
      setDirty(false);
      setActiveName(missionName);
      qc.invalidateQueries({ queryKey: ['missions'] });
      return api.missions.upload(missionName);
    },
  });
  const del = useMutation({
    mutationFn: (name: string) => api.missions.delete(name),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['missions'] }),
  });
  const start = useMutation({ mutationFn: () => api.commands.start() });
  const stop = useMutation({ mutationFn: () => api.commands.stop() });

  // ---- step manipulation ----

  const addStep = (kind: Kind, atIndex?: number) => {
    const s = makeStep(kind);
    setSteps((prev) => {
      if (atIndex === undefined || atIndex >= prev.length) return [...prev, s];
      const copy = [...prev];
      copy.splice(atIndex, 0, s);
      return copy;
    });
    setDirty(true);
  };

  const updateStep = (id: string, patch: Partial<MissionStep>) => {
    setSteps((prev) =>
      prev.map((s) => (s.id === id ? ({ ...s, ...patch } as MissionStep) : s)),
    );
    setDirty(true);
  };

  const deleteStep = (id: string) => {
    setSteps((prev) => prev.filter((s) => s.id !== id));
    setDirty(true);
  };

  const reorderSteps = (fromIndex: number, toIndex: number) => {
    setSteps((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(fromIndex, 1);
      copy.splice(toIndex, 0, moved);
      return copy;
    });
    setDirty(true);
  };

  // ---- drag state ----

  const [dragFromTimeline, setDragFromTimeline] = useState<number | null>(null);
  const [dragFromPalette, setDragFromPalette] = useState<Kind | null>(null);
  const [dropIndex, setDropIndex] = useState<number | null>(null);

  const onDropAt = (idx: number) => {
    if (dragFromPalette) {
      addStep(dragFromPalette, idx);
    } else if (dragFromTimeline !== null && dragFromTimeline !== idx) {
      const adjustedTarget = dragFromTimeline < idx ? idx - 1 : idx;
      reorderSteps(dragFromTimeline, adjustedTarget);
    }
    setDragFromPalette(null);
    setDragFromTimeline(null);
    setDropIndex(null);
  };

  // -------------------------------------------------------------------------

  return (
    <div className="h-full grid grid-cols-12 gap-3 min-h-0">
      {/* Sidebar: saved missions + palette */}
      <aside className="col-span-3 flex flex-col gap-3 overflow-y-auto">
        <MissionList
          names={names}
          activeName={activeName}
          onSelect={setActiveName}
          onNew={() => {
            setActiveName(null);
            setMissionName(`mission_${Date.now().toString(36).slice(-4)}`);
            setMissionDesc('');
            setSteps([]);
            setDirty(true);
          }}
          onDelete={(n) => del.mutate(n)}
        />

        <Palette
          onDragStart={(k) => setDragFromPalette(k)}
          onDragEnd={() => setDragFromPalette(null)}
          onAdd={(k) => addStep(k)}
        />
      </aside>

      {/* Main: toolbar + timeline */}
      <section className="col-span-6 flex flex-col gap-3 min-h-0">
        <Toolbar
          name={missionName}
          desc={missionDesc}
          dirty={dirty}
          connected={connected}
          onName={(v) => {
            setMissionName(v);
            setDirty(true);
          }}
          onDesc={(v) => {
            setMissionDesc(v);
            setDirty(true);
          }}
          onSave={() => save.mutate()}
          onUpload={() => upload.mutate()}
          onStart={() => start.mutate()}
          onStop={() => stop.mutate()}
          saving={save.isPending}
          uploading={upload.isPending}
          stepCount={steps.length}
        />

        {upload.isError && (
          <Banner kind="error" icon={<AlertCircle className="w-4 h-4" />}>
            Upload failed: {(upload.error as Error)?.message}
          </Banner>
        )}
        {upload.isSuccess && (
          <Banner kind="ok">
            Uploaded {upload.data.lines_sent} lines to the robot.
          </Banner>
        )}

        <Timeline
          steps={steps}
          dropIndex={dropIndex}
          onDragOver={(idx) => setDropIndex(idx)}
          onDragLeave={() => setDropIndex(null)}
          onDrop={onDropAt}
          onDragStartStep={(idx) => setDragFromTimeline(idx)}
          onDragEndStep={() => {
            setDragFromTimeline(null);
            setDropIndex(null);
          }}
          onUpdate={updateStep}
          onDelete={deleteStep}
        />
      </section>

      {/* Preview */}
      <aside className="col-span-3 flex flex-col gap-3 overflow-y-auto">
        <div className="border border-border rounded-lg bg-card">
          <div className="px-3 py-2 border-b border-border text-xs font-mono uppercase tracking-wider text-muted-foreground">
            Route preview
          </div>
          <div className="p-2">
            <TrajectoryPreview steps={steps} />
          </div>
          <div className="px-3 pb-3 text-[11px] text-muted-foreground space-y-1">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-dtu-green" /> start
            </div>
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-dtu-red" /> end
            </div>
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full border border-dtu-yellow" /> balance on
            </div>
            <div className="pt-1 italic">
              Simple polyline forward-kinematics — no turn-rate arcs, no slip.
              Use the Simulation tab for a full dry-run.
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Saved-missions list
// ---------------------------------------------------------------------------

function MissionList({
  names,
  activeName,
  onSelect,
  onNew,
  onDelete,
}: {
  names: string[];
  activeName: string | null;
  onSelect: (n: string) => void;
  onNew: () => void;
  onDelete: (n: string) => void;
}) {
  return (
    <div className="border border-border rounded-lg bg-card">
      <div className="px-3 py-2 border-b border-border text-xs font-mono uppercase tracking-wider text-muted-foreground flex items-center justify-between">
        <span>Missions</span>
        <span>{names.length}</span>
      </div>
      <div className="p-1">
        <button
          onClick={onNew}
          className="w-full text-left px-2 py-1.5 rounded-md text-xs hover:bg-accent flex items-center gap-2"
        >
          <Plus className="w-3.5 h-3.5" /> New
        </button>
        {names.map((n) => (
          <div
            key={n}
            className={cn(
              'flex items-center gap-1 px-2 py-1.5 rounded-md cursor-pointer group',
              n === activeName
                ? 'bg-primary/15 border border-primary/40'
                : 'hover:bg-accent border border-transparent',
            )}
            onClick={() => onSelect(n)}
          >
            <FileText className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
            <span className="text-xs font-mono truncate flex-1">{n}</span>
            <button
              onClick={(e) => {
                e.stopPropagation();
                onDelete(n);
              }}
              className="text-muted-foreground hover:text-destructive opacity-0 group-hover:opacity-100"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Palette — draggable action chips
// ---------------------------------------------------------------------------

function Palette({
  onDragStart,
  onDragEnd,
  onAdd,
}: {
  onDragStart: (k: Kind) => void;
  onDragEnd: () => void;
  onAdd: (k: Kind) => void;
}) {
  const chips: { kind: Kind; label: string; blurb: string }[] = [
    { kind: 'forward', label: 'Forward', blurb: 'Drive a given distance' },
    { kind: 'turn',    label: 'Turn',    blurb: 'Pivot by an angle' },
    { kind: 'wait',    label: 'Wait',    blurb: 'Hold for a given time' },
    { kind: 'stop',    label: 'Stop',    blurb: 'Brief full stop' },
    { kind: 'servo',   label: 'Servo',   blurb: 'Move a servo arm' },
  ];

  return (
    <div className="border border-border rounded-lg bg-card">
      <div className="px-3 py-2 border-b border-border text-xs font-mono uppercase tracking-wider text-muted-foreground">
        Palette — drag to add
      </div>
      <div className="p-2 space-y-1.5">
        {chips.map((c) => {
          const Icon = TYPE_ICONS[c.kind];
          return (
            <div
              key={c.kind}
              draggable
              onDragStart={(e) => {
                onDragStart(c.kind);
                e.dataTransfer.effectAllowed = 'copy';
                e.dataTransfer.setData('text/plain', c.kind);
              }}
              onDragEnd={onDragEnd}
              onClick={() => onAdd(c.kind)}
              className="group flex items-center gap-2 px-2 py-1.5 rounded-md border border-border bg-card/60 hover:bg-accent cursor-grab active:cursor-grabbing"
            >
              <Icon className="w-4 h-4 text-muted-foreground group-hover:text-foreground" />
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium">{c.label}</div>
                <div className="text-[10px] text-muted-foreground truncate">{c.blurb}</div>
              </div>
              <GripVertical className="w-3.5 h-3.5 text-muted-foreground/60" />
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Toolbar
// ---------------------------------------------------------------------------

function Toolbar({
  name,
  desc,
  dirty,
  connected,
  onName,
  onDesc,
  onSave,
  onUpload,
  onStart,
  onStop,
  saving,
  uploading,
  stepCount,
}: {
  name: string;
  desc: string;
  dirty: boolean;
  connected: boolean;
  onName: (v: string) => void;
  onDesc: (v: string) => void;
  onSave: () => void;
  onUpload: () => void;
  onStart: () => void;
  onStop: () => void;
  saving: boolean;
  uploading: boolean;
  stepCount: number;
}) {
  return (
    <div className="border border-border rounded-lg bg-card p-3 flex flex-wrap items-center gap-2">
      <input
        className="rounded-md border border-input bg-background px-2 py-1.5 text-sm font-mono w-48"
        value={name}
        onChange={(e) => onName(e.target.value)}
        placeholder="mission name"
      />
      <input
        className="flex-1 min-w-[160px] rounded-md border border-input bg-background px-2 py-1.5 text-sm"
        value={desc}
        onChange={(e) => onDesc(e.target.value)}
        placeholder="(description)"
      />
      <Btn onClick={onSave} icon={<Save className="w-3.5 h-3.5" />} kind={dirty ? 'primary' : 'neutral'}>
        {saving ? 'Saving…' : dirty ? 'Save*' : 'Saved'}
      </Btn>
      <Btn
        onClick={onUpload}
        icon={<UploadIcon className="w-3.5 h-3.5" />}
        disabled={!connected || stepCount === 0 || uploading}
      >
        {uploading ? 'Uploading…' : 'Upload'}
      </Btn>
      <Btn onClick={onStart} icon={<Play className="w-3.5 h-3.5" />} disabled={!connected} kind="good">
        Start
      </Btn>
      <Btn onClick={onStop} icon={<StopCircle className="w-3.5 h-3.5" />} disabled={!connected} kind="danger">
        Stop
      </Btn>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Timeline + step cards
// ---------------------------------------------------------------------------

function Timeline({
  steps,
  dropIndex,
  onDragOver,
  onDragLeave,
  onDrop,
  onDragStartStep,
  onDragEndStep,
  onUpdate,
  onDelete,
}: {
  steps: MissionStep[];
  dropIndex: number | null;
  onDragOver: (idx: number) => void;
  onDragLeave: () => void;
  onDrop: (idx: number) => void;
  onDragStartStep: (idx: number) => void;
  onDragEndStep: () => void;
  onUpdate: (id: string, patch: Partial<MissionStep>) => void;
  onDelete: (id: string) => void;
}) {
  return (
    <div className="flex-1 min-h-0 border border-border rounded-lg bg-card p-3 overflow-y-auto">
      {steps.length === 0 && (
        <DropSlot
          active={dropIndex === 0}
          onDragOver={() => onDragOver(0)}
          onDrop={() => onDrop(0)}
          empty
        />
      )}

      {steps.length > 0 && (
        <>
          <DropSlot
            active={dropIndex === 0}
            onDragOver={() => onDragOver(0)}
            onDrop={() => onDrop(0)}
          />
          {steps.map((step, idx) => (
            <div key={step.id}>
              <StepCard
                step={step}
                index={idx}
                onDragStart={() => onDragStartStep(idx)}
                onDragEnd={onDragEndStep}
                onUpdate={(patch) => onUpdate(step.id, patch)}
                onDelete={() => onDelete(step.id)}
              />
              <DropSlot
                active={dropIndex === idx + 1}
                onDragOver={() => onDragOver(idx + 1)}
                onDrop={() => onDrop(idx + 1)}
              />
            </div>
          ))}
        </>
      )}

      {/* Clear drop indicator when leaving the timeline container */}
      <div onDragLeave={onDragLeave} />
    </div>
  );
}

function DropSlot({
  active,
  onDragOver,
  onDrop,
  empty,
}: {
  active: boolean;
  onDragOver: () => void;
  onDrop: () => void;
  empty?: boolean;
}) {
  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        onDragOver();
      }}
      onDrop={(e) => {
        e.preventDefault();
        onDrop();
      }}
      className={cn(
        'transition-all',
        empty
          ? 'flex items-center justify-center border-2 border-dashed border-border rounded-lg py-16 text-sm text-muted-foreground'
          : 'my-1 h-2 rounded',
        active && (empty ? 'border-primary bg-primary/5' : 'h-6 bg-primary/20 border border-primary/40'),
      )}
    >
      {empty && 'Drag steps here to build a route, or click a palette item to append.'}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Step card — per-type inline editor
// ---------------------------------------------------------------------------

function StepCard({
  step,
  index,
  onDragStart,
  onDragEnd,
  onUpdate,
  onDelete,
}: {
  step: MissionStep;
  index: number;
  onDragStart: () => void;
  onDragEnd: () => void;
  onUpdate: (patch: Partial<MissionStep>) => void;
  onDelete: () => void;
}) {
  const Icon = TYPE_ICONS[step.kind];

  const balanceCapable =
    step.kind === 'forward' || step.kind === 'turn' || step.kind === 'wait';

  return (
    <div
      draggable
      onDragStart={(e) => {
        onDragStart();
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', step.id);
      }}
      onDragEnd={onDragEnd}
      className={cn(
        'border rounded-lg bg-card/80 p-3 flex items-start gap-3 group transition-colors',
        'border-l-4',
        step.kind === 'forward' && 'border-l-dtu-green border-border',
        step.kind === 'turn' && 'border-l-dtu-blue border-border',
        step.kind === 'wait' && 'border-l-dtu-yellow border-border',
        step.kind === 'stop' && 'border-l-dtu-red border-border',
        step.kind === 'servo' && 'border-l-dtu-purple border-border',
        step.kind === 'custom' && 'border-l-dtu-orange border-border',
      )}
    >
      <div className="cursor-grab active:cursor-grabbing text-muted-foreground/60 pt-0.5" title="Drag to reorder">
        <GripVertical className="w-4 h-4" />
      </div>

      <div className="shrink-0 mt-0.5">
        <Icon className="w-4 h-4" />
      </div>

      <div className="flex-1 min-w-0 space-y-1.5">
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-mono text-muted-foreground">
            step {index + 1}
          </span>
          <span className="text-sm font-semibold capitalize">{step.kind}</span>

          {balanceCapable && (
            <label
              className={cn(
                'inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded cursor-pointer ml-2',
                (step as ForwardStep | TurnStep | WaitStep).balance
                  ? 'bg-dtu-yellow/20 text-dtu-yellow border border-dtu-yellow/40'
                  : 'bg-muted text-muted-foreground border border-transparent',
              )}
            >
              <Scale className="w-3 h-3" />
              <input
                type="checkbox"
                checked={(step as ForwardStep | TurnStep | WaitStep).balance}
                onChange={(e) =>
                  onUpdate({ balance: e.target.checked } as Partial<MissionStep>)
                }
                className="sr-only"
              />
              balance
            </label>
          )}
        </div>

        <StepFields step={step} onUpdate={onUpdate} />

        <input
          className="w-full rounded border border-input bg-background px-2 py-1 text-xs italic focus:outline-none focus:ring-1 focus:ring-primary"
          placeholder="(optional note)"
          value={step.comment}
          onChange={(e) => onUpdate({ comment: e.target.value } as Partial<MissionStep>)}
        />
      </div>

      <button
        onClick={onDelete}
        className="shrink-0 text-muted-foreground hover:text-destructive opacity-0 group-hover:opacity-100 transition-opacity"
        title="Delete"
      >
        <Trash2 className="w-4 h-4" />
      </button>
    </div>
  );
}

function StepFields({
  step,
  onUpdate,
}: {
  step: MissionStep;
  onUpdate: (patch: Partial<MissionStep>) => void;
}) {
  if (step.kind === 'forward') {
    return (
      <div className="flex flex-wrap items-center gap-3 text-xs font-mono">
        <Field label="velocity" unit="m/s">
          <NumIn value={step.velocity} onChange={(v) => onUpdate({ velocity: v } as Partial<ForwardStep>)} step={0.05} />
        </Field>
        <Field label="distance" unit="m">
          <NumIn
            value={step.distance}
            onChange={(v) =>
              onUpdate({ distance: v, time: v === null ? step.time : null } as Partial<ForwardStep>)
            }
            step={0.1}
            nullable
          />
        </Field>
        <Field label="or time" unit="s">
          <NumIn
            value={step.time}
            onChange={(v) =>
              onUpdate({ time: v, distance: v === null ? step.distance : null } as Partial<ForwardStep>)
            }
            step={0.1}
            nullable
          />
        </Field>
      </div>
    );
  }
  if (step.kind === 'turn') {
    const deg = ((step.turn_angle * 180) / Math.PI).toFixed(0);
    return (
      <div className="flex flex-wrap items-center gap-3 text-xs font-mono">
        <Field label="turn rate" unit="rad/s">
          <NumIn
            value={step.turn_rate}
            onChange={(v) => onUpdate({ turn_rate: v ?? 0 } as Partial<TurnStep>)}
            step={0.1}
          />
        </Field>
        <Field label={`angle (${deg}°)`} unit="rad">
          <NumIn
            value={step.turn_angle}
            onChange={(v) => onUpdate({ turn_angle: v ?? 0 } as Partial<TurnStep>)}
            step={0.05}
          />
        </Field>
        <div className="flex gap-1">
          <QuickBtn onClick={() => onUpdate({ turn_angle: Math.PI / 2 } as Partial<TurnStep>)}>+90°</QuickBtn>
          <QuickBtn onClick={() => onUpdate({ turn_angle: -Math.PI / 2 } as Partial<TurnStep>)}>−90°</QuickBtn>
          <QuickBtn onClick={() => onUpdate({ turn_angle: Math.PI } as Partial<TurnStep>)}>180°</QuickBtn>
        </div>
      </div>
    );
  }
  if (step.kind === 'wait') {
    return (
      <Field label="time" unit="s">
        <NumIn value={step.time} onChange={(v) => onUpdate({ time: v ?? 0 } as Partial<WaitStep>)} step={0.1} />
      </Field>
    );
  }
  if (step.kind === 'stop') {
    return (
      <Field label="duration" unit="s">
        <NumIn value={step.time} onChange={(v) => onUpdate({ time: v ?? 0 } as Partial<StopStep>)} step={0.1} />
      </Field>
    );
  }
  if (step.kind === 'servo') {
    return (
      <div className="flex flex-wrap items-center gap-3 text-xs font-mono">
        <Field label="channel">
          <NumIn
            value={step.channel}
            onChange={(v) => onUpdate({ channel: v ?? 1 } as Partial<ServoStep>)}
            step={1}
            integer
          />
        </Field>
        <Field label="position" unit="−2000..2000">
          <NumIn
            value={step.position}
            onChange={(v) => onUpdate({ position: v ?? 0 } as Partial<ServoStep>)}
            step={10}
            integer
          />
        </Field>
        <Field label="hold" unit="s">
          <NumIn value={step.time} onChange={(v) => onUpdate({ time: v ?? 0.5 } as Partial<ServoStep>)} step={0.1} />
        </Field>
      </div>
    );
  }
  return (
    <div className="text-[11px] text-muted-foreground italic">
      Custom mission line — edit on the advanced table view (future).
    </div>
  );
}

// ---------------------------------------------------------------------------
// Tiny form primitives
// ---------------------------------------------------------------------------

function Field({
  label,
  unit,
  children,
}: {
  label: string;
  unit?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="flex items-center gap-1.5">
      <span className="text-muted-foreground text-[11px]">{label}</span>
      {children}
      {unit && <span className="text-muted-foreground/70 text-[10px]">{unit}</span>}
    </label>
  );
}

function NumIn({
  value,
  onChange,
  step,
  integer,
  nullable,
}: {
  value: number | null;
  onChange: (v: number | null) => void;
  step?: number;
  integer?: boolean;
  nullable?: boolean;
}) {
  return (
    <input
      type="number"
      step={step ?? 0.01}
      value={value === null ? '' : value}
      placeholder={nullable ? '—' : '0'}
      onChange={(e) => {
        const s = e.target.value;
        if (s === '' && nullable) return onChange(null);
        if (s === '') return onChange(null);
        const n = Number(s);
        if (Number.isFinite(n)) onChange(integer ? Math.round(n) : n);
      }}
      className="w-20 rounded border border-input bg-background px-1.5 py-0.5 text-right text-xs font-mono focus:outline-none focus:ring-1 focus:ring-primary"
    />
  );
}

function QuickBtn({
  children,
  onClick,
}: {
  children: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="text-[10px] font-mono px-1.5 py-0.5 rounded border border-border hover:bg-accent"
    >
      {children}
    </button>
  );
}

function Btn({
  children,
  onClick,
  icon,
  disabled,
  kind = 'neutral',
}: {
  children: React.ReactNode;
  onClick?: () => void;
  icon?: React.ReactNode;
  disabled?: boolean;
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
      disabled={disabled}
      className={cn(
        'inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border transition-colors',
        'disabled:opacity-40 disabled:cursor-not-allowed',
        styles[kind],
      )}
    >
      {icon}
      {children}
    </button>
  );
}

function Banner({
  kind,
  icon,
  children,
}: {
  kind: 'error' | 'ok' | 'info';
  icon?: React.ReactNode;
  children: React.ReactNode;
}) {
  const base = 'rounded-md border p-2 flex items-start gap-2 text-sm';
  const tone =
    kind === 'error'
      ? 'border-destructive/50 bg-destructive/10'
      : kind === 'ok'
      ? 'border-dtu-green/40 bg-dtu-green/10'
      : 'border-border bg-card';
  return (
    <div className={cn(base, tone)}>
      {icon}
      <div className="flex-1 min-w-0">{children}</div>
    </div>
  );
}
