/**
 * Modern card-based REGBOT control architecture.
 *
 * No SVG arrows. No Qt-era block diagram. Just three logical groups of
 * controllers, with a small chevron between cascaded loops to show flow, and
 * a clear "→ Velocity → Motors" inner path that every mode converges on.
 *
 * Groups:
 *   1. Balance cascade — cbap → cbav → cbal (position / velocity / tilt stack)
 *   2. Driving        — cpos, ctrn
 *   3. Sensor-guided  — cedg, cwve, cwth
 *
 * All routes feed into the single cvel (wheel velocity) inner loop, which
 * drives the motors. Visual state:
 *   - enabled  → emerald tint + dot
 *   - selected → primary ring + stronger shadow
 *   - muted    → low-contrast, outline only
 */
import { ChevronRight, Cpu, Settings2 } from 'lucide-react';
import { cn } from '@/lib/cn';
import type { Controller } from '@/types/controller';

type Props = {
  controllers: Record<string, Controller>;
  selected: string;
  onSelect: (key: string) => void;
};

type Group = {
  title: string;
  hint: string;
  keys: string[];
  cascade?: boolean; // true → render chevrons between cards
};

const GROUPS: Group[] = [
  {
    title: 'Balance cascade',
    hint: 'Position → velocity → tilt (for self-balancing mode)',
    keys: ['cbap', 'cbav', 'cbal'],
    cascade: true,
  },
  {
    title: 'Driving',
    hint: 'Distance + heading (rolling mode, no balance)',
    keys: ['cpos', 'ctrn'],
  },
  {
    title: 'Sensor-guided',
    hint: 'Mission-selectable line, wall, and IR-distance followers',
    keys: ['cedg', 'cwve', 'cwth'],
  },
];

const LABEL: Record<string, { name: string; sub: string }> = {
  cbap: { name: 'Position', sub: 'balance' },
  cbav: { name: 'Velocity', sub: 'balance' },
  cbal: { name: 'Tilt', sub: 'balance' },
  cpos: { name: 'Position', sub: 'distance' },
  ctrn: { name: 'Heading', sub: '' },
  cedg: { name: 'Line edge', sub: '' },
  cwve: { name: 'Forward dist.', sub: 'IR' },
  cwth: { name: 'Wall dist.', sub: 'IR' },
  cvel: { name: 'Wheel velocity', sub: 'inner loop' },
};

export function ArchitectureDiagram({ controllers, selected, onSelect }: Props) {
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        {GROUPS.map((g) => (
          <GroupCard
            key={g.title}
            group={g}
            controllers={controllers}
            selected={selected}
            onSelect={onSelect}
          />
        ))}
      </div>

      {/* Convergence indicator — pure CSS */}
      <div className="flex justify-center">
        <div className="flex flex-col items-center gap-1">
          <div className="w-px h-5 bg-gradient-to-b from-transparent to-border" />
          <span className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">
            mix & select
          </span>
          <div className="w-px h-4 bg-border" />
        </div>
      </div>

      {/* Inner loop + motors row */}
      <div className="flex items-center justify-center gap-3 flex-wrap">
        <Chip
          controller={controllers.cvel}
          ckey="cvel"
          selected={selected === 'cvel'}
          onSelect={onSelect}
          accent="primary"
        />
        <ChevronRight className="w-5 h-5 text-muted-foreground shrink-0" />
        <TerminalBlock label="Motors" icon={<Cpu className="w-4 h-4" />} />
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------

function GroupCard({
  group,
  controllers,
  selected,
  onSelect,
}: {
  group: Group;
  controllers: Record<string, Controller>;
  selected: string;
  onSelect: (k: string) => void;
}) {
  return (
    <div className="rounded-xl border border-border bg-card/70 p-3 flex flex-col gap-2 min-w-0">
      <div className="px-1">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          <Settings2 className="w-3.5 h-3.5" />
          {group.title}
        </div>
        <div className="text-[11px] text-muted-foreground/80 mt-0.5 leading-snug">
          {group.hint}
        </div>
      </div>

      <div className="flex items-center gap-1.5 flex-wrap">
        {group.keys.map((k, i) => (
          <div key={k} className="flex items-center gap-1.5 min-w-0">
            <Chip
              controller={controllers[k]}
              ckey={k}
              selected={selected === k}
              onSelect={onSelect}
            />
            {group.cascade && i < group.keys.length - 1 && (
              <ChevronRight className="w-4 h-4 text-muted-foreground/70 shrink-0" />
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function Chip({
  controller,
  ckey,
  selected,
  onSelect,
  accent,
}: {
  controller: Controller | undefined;
  ckey: string;
  selected: boolean;
  onSelect: (k: string) => void;
  accent?: 'primary';
}) {
  const enabled = controller?.enabled ?? false;
  const kp = controller?.kp ?? 0;
  const hasI = controller?.integrator.enabled ?? false;
  const hasLead = controller?.lead_fwd.enabled ?? false;

  const structureTag =
    !controller
      ? ''
      : hasI && hasLead
      ? 'PI+Lead'
      : hasI
      ? 'PI'
      : hasLead
      ? 'P+Lead'
      : 'P';

  const label = LABEL[ckey];

  return (
    <button
      type="button"
      onClick={() => onSelect(ckey)}
      className={cn(
        'group relative text-left rounded-lg px-3 py-2 border transition-all',
        'min-w-[124px] flex flex-col gap-0.5',
        selected
          ? 'border-primary bg-primary/10 shadow-sm ring-1 ring-primary/40'
          : enabled
          ? 'border-dtu-green/50 bg-dtu-green/5 hover:bg-dtu-green/10'
          : 'border-border bg-card/50 hover:bg-accent/40',
        accent === 'primary' && !selected && 'border-primary/40',
      )}
    >
      {/* status dot */}
      <span
        className={cn(
          'absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full',
          enabled ? 'bg-dtu-green' : 'bg-muted-foreground/40',
        )}
      />

      <div className="flex items-baseline justify-between gap-2 pr-3">
        <span className="text-[13px] font-semibold truncate">{label?.name ?? ckey}</span>
        <span className="text-[9px] font-mono uppercase tracking-wide text-muted-foreground">
          {ckey}
        </span>
      </div>
      {label?.sub && (
        <span className="text-[10px] text-muted-foreground truncate">{label.sub}</span>
      )}

      <div className="flex items-center gap-2 mt-1">
        <span
          className={cn(
            'text-[9px] font-mono px-1.5 py-0.5 rounded',
            enabled ? 'bg-dtu-green/20 text-dtu-green' : 'bg-muted text-muted-foreground',
          )}
        >
          {structureTag}
        </span>
        {enabled && (
          <span className="text-[10px] font-mono text-muted-foreground">
            Kp={formatKp(kp)}
          </span>
        )}
      </div>
    </button>
  );
}

function TerminalBlock({ label, icon }: { label: string; icon: React.ReactNode }) {
  return (
    <div className="rounded-lg border-2 border-border bg-foreground text-background px-4 py-2 flex items-center gap-2">
      {icon}
      <span className="text-sm font-semibold">{label}</span>
    </div>
  );
}

function formatKp(v: number): string {
  if (v === 0) return '0';
  if (Math.abs(v) >= 100) return v.toFixed(0);
  if (Math.abs(v) >= 10) return v.toFixed(1);
  return v.toFixed(2);
}
