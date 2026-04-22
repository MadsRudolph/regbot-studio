import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Save, FolderOpen, HardDriveDownload } from 'lucide-react';
import { api } from '@/lib/api';
import {
  CONTROLLER_KEYS,
  defaultController,
  type BodeResult,
  type Controller,
  type StepResult,
} from '@/types/controller';
import { BodePlot } from '@/components/plots/BodePlot';
import { StepPlot } from '@/components/plots/StepPlot';
import { ArchitectureDiagram } from '@/components/control/ArchitectureDiagram';
import { cn } from '@/lib/cn';
import { useRobotStore } from '@/stores/robotStore';

/**
 * Control tab.
 *
 * Layout:
 *   - Left:  Architecture diagram (click a controller to select) on top,
 *            functional form editor below. Two cards, vertical stack.
 *   - Right: Bode + step response, updated live as you edit.
 *
 * The editor is a plain form — grouped sections with on/off toggles + number
 * inputs. No clever SVG tricks; just clean controls you can actually use.
 */
export function ControlTab() {
  const qc = useQueryClient();
  const connected = useRobotStore((s) => s.status === 'connected');

  const [selected, setSelected] = useState<string>('cvel');
  const [controllers, setControllers] = useState<Record<string, Controller>>(seedControllers);
  const controller = controllers[selected];

  const [bode, setBode] = useState<BodeResult | null>(null);
  const [step, setStep] = useState<StepResult | null>(null);
  const [loading, setLoading] = useState(false);
  const debounceRef = useRef<number | null>(null);

  // Preset integration
  const presetList = useQuery({ queryKey: ['presets'], queryFn: api.presets.list });
  const [presetName, setPresetName] = useState('my_tuning');
  const savePreset = useMutation({
    mutationFn: () =>
      api.presets.save({
        name: presetName,
        description: '',
        created_at: new Date().toISOString(),
        controllers,
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['presets'] }),
  });
  const loadPreset = useMutation({
    mutationFn: (name: string) => api.presets.get(name),
    onSuccess: (p) => {
      setControllers(p.controllers);
      setPresetName(p.name);
    },
  });
  const saveFlash = useMutation({ mutationFn: () => api.commands.saveFlash() });

  useEffect(() => {
    if (debounceRef.current) window.clearTimeout(debounceRef.current);
    debounceRef.current = window.setTimeout(async () => {
      setLoading(true);
      try {
        const [b, s] = await Promise.all([
          api.sim.bode(controller, 'open'),
          api.sim.step(controller, 5),
        ]);
        setBode(b);
        setStep(s);
      } catch (err) {
        console.warn('sim failed', err);
        setBode(null);
        setStep(null);
      } finally {
        setLoading(false);
      }
    }, 250);
    return () => {
      if (debounceRef.current) window.clearTimeout(debounceRef.current);
    };
  }, [controller]);

  const update = (patch: Partial<Controller>) => {
    setControllers((prev) => ({ ...prev, [selected]: { ...prev[selected], ...patch } }));
  };

  return (
    <div className="h-full grid grid-cols-12 gap-4 min-h-0">
      {/* LEFT column: architecture (top) + editor (bottom) */}
      <div className="col-span-7 flex flex-col gap-4 min-h-0">
        {/* Preset toolbar */}
        <div className="border border-border rounded-lg bg-card p-3 flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-sm">
            <span className="text-muted-foreground font-mono text-xs">Preset</span>
            <input
              className="rounded-md border border-input bg-background px-2 py-1 text-sm font-mono w-48"
              value={presetName}
              onChange={(e) => setPresetName(e.target.value)}
              placeholder="name"
            />
          </label>
          <ToolbarBtn
            onClick={() => savePreset.mutate()}
            icon={<Save className="w-3.5 h-3.5" />}
            kind="primary"
          >
            {savePreset.isPending ? 'Saving…' : 'Save preset'}
          </ToolbarBtn>
          <div className="flex items-center gap-1.5">
            <FolderOpen className="w-3.5 h-3.5 text-muted-foreground" />
            <select
              className="rounded-md border border-input bg-background px-2 py-1.5 text-xs font-mono"
              value=""
              onChange={(e) => {
                if (e.target.value) loadPreset.mutate(e.target.value);
                e.currentTarget.value = '';
              }}
            >
              <option value="">Load preset…</option>
              {(presetList.data ?? []).map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </div>
          <div className="w-px h-6 bg-border" />
          <ToolbarBtn
            onClick={() => saveFlash.mutate()}
            icon={<HardDriveDownload className="w-3.5 h-3.5" />}
            disabled={!connected}
            kind="good"
          >
            Save to flash
          </ToolbarBtn>
          <div className="flex-1" />
          {savePreset.isSuccess && (
            <span className="text-xs text-dtu-green">Saved ✓</span>
          )}
          {loadPreset.isSuccess && (
            <span className="text-xs text-dtu-green">Loaded ✓</span>
          )}
        </div>

        <Card title="Control architecture" hint="Click a controller to select — enabled ones are green, selected has a primary ring">
          <div className="p-4">
            <ArchitectureDiagram
              controllers={controllers}
              selected={selected}
              onSelect={setSelected}
            />
          </div>
        </Card>

        <Card
          title={`${selected} — ${controller.name}`}
          action={
            <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={controller.enabled}
                onChange={(e) => update({ enabled: e.target.checked })}
                className="sr-only peer"
              />
              <span className="w-9 h-5 rounded-full bg-muted peer-checked:bg-dtu-green relative transition-colors">
                <span className="absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white transition-transform peer-checked:translate-x-4" />
              </span>
              <span className="text-muted-foreground">
                {controller.enabled ? 'ON' : 'OFF'}
              </span>
            </label>
          }
        >
          <div className="p-4">
            <Editor controller={controller} onChange={update} />
          </div>
        </Card>
      </div>

      {/* RIGHT column: Bode + step */}
      <div className="col-span-5 flex flex-col gap-4 min-h-0 overflow-y-auto">
        <Card title="Open-loop Bode (L = C·P)">
          <div className="p-3">
            <BodePlot data={bode} loading={loading} />
          </div>
        </Card>
        <Card title="Closed-loop step response">
          <div className="p-3">
            <StepPlot data={step} loading={loading} />
          </div>
        </Card>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Editor — clean form, grouped sections
// ---------------------------------------------------------------------------

function Editor({
  controller,
  onChange,
}: {
  controller: Controller;
  onChange: (patch: Partial<Controller>) => void;
}) {
  return (
    <div className="grid grid-cols-2 gap-4">
      <div className="col-span-2">
        <NumberField
          label="Kp (proportional gain)"
          value={controller.kp}
          onChange={(v) => onChange({ kp: v })}
          step={0.01}
          big
        />
      </div>

      <Section title="Integrator" subtitle="1/(τᵢ·s)" enabled={controller.integrator.enabled}
        onToggle={(v) => onChange({ integrator: { ...controller.integrator, enabled: v } })}
      >
        <NumberField
          label="τᵢ [s]"
          value={controller.integrator.tau}
          onChange={(v) => onChange({ integrator: { ...controller.integrator, tau: v } })}
          step={0.01}
        />
        <NumberField
          label="limit"
          value={controller.integrator.limit}
          onChange={(v) => onChange({ integrator: { ...controller.integrator, limit: v } })}
          step={0.1}
        />
      </Section>

      <Section title="Lead (forward)" subtitle="(τz·s+1) / (τp·s+1)"
        enabled={controller.lead_fwd.enabled}
        onToggle={(v) => onChange({ lead_fwd: { ...controller.lead_fwd, enabled: v } })}
      >
        <NumberField
          label="τz [s]"
          value={controller.lead_fwd.tau_zero}
          onChange={(v) => onChange({ lead_fwd: { ...controller.lead_fwd, tau_zero: v } })}
          step={0.001}
        />
        <NumberField
          label="τp [s]"
          value={controller.lead_fwd.tau_pole}
          onChange={(v) => onChange({ lead_fwd: { ...controller.lead_fwd, tau_pole: v } })}
          step={0.001}
        />
      </Section>

      <Section title="Feedforward" subtitle="Kff · ref → output" enabled={controller.feedforward.enabled}
        onToggle={(v) => onChange({ feedforward: { ...controller.feedforward, enabled: v } })}
      >
        <NumberField
          label="Kff"
          value={controller.feedforward.kp}
          onChange={(v) => onChange({ feedforward: { ...controller.feedforward, kp: v } })}
          step={0.01}
        />
      </Section>

      <Section title="Output limit" subtitle="|u| ≤ L" enabled={controller.output_limit.enabled}
        onToggle={(v) => onChange({ output_limit: { ...controller.output_limit, enabled: v } })}
      >
        <NumberField
          label="L"
          value={controller.output_limit.value}
          onChange={(v) => onChange({ output_limit: { ...controller.output_limit, value: v } })}
          step={0.1}
        />
      </Section>
    </div>
  );
}

function Section({
  title,
  subtitle,
  enabled,
  onToggle,
  children,
}: {
  title: string;
  subtitle?: string;
  enabled: boolean;
  onToggle: (v: boolean) => void;
  children: React.ReactNode;
}) {
  return (
    <div className={cn(
      'rounded-md border bg-card/60 p-3 transition-colors',
      enabled ? 'border-dtu-green/50' : 'border-border',
    )}>
      <div className="flex items-start justify-between mb-2">
        <div>
          <div className="text-sm font-semibold leading-tight">{title}</div>
          {subtitle && (
            <div className="text-[11px] text-muted-foreground font-mono">{subtitle}</div>
          )}
        </div>
        <label className="inline-flex items-center cursor-pointer">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(e) => onToggle(e.target.checked)}
            className="sr-only peer"
          />
          <span className="w-8 h-4 rounded-full bg-muted peer-checked:bg-dtu-green relative transition-colors">
            <span className="absolute top-0.5 left-0.5 w-3 h-3 rounded-full bg-white transition-transform peer-checked:translate-x-4" />
          </span>
        </label>
      </div>
      <div className={cn('space-y-2', !enabled && 'opacity-50')}>{children}</div>
    </div>
  );
}

function NumberField({
  label,
  value,
  onChange,
  step,
  big,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  step?: number;
  big?: boolean;
}) {
  return (
    <label className="flex items-center gap-2">
      <span className={cn('text-muted-foreground font-mono', big ? 'text-sm min-w-[180px]' : 'text-xs min-w-[72px]')}>
        {label}
      </span>
      <input
        type="number"
        step={step ?? 0.01}
        value={Number.isFinite(value) ? value : ''}
        onChange={(e) => {
          const n = Number(e.target.value);
          if (Number.isFinite(n)) onChange(n);
        }}
        className={cn(
          'flex-1 rounded-md border border-input bg-background px-2 py-1.5 font-mono text-right focus:outline-none focus:ring-2 focus:ring-primary',
          big ? 'text-base' : 'text-sm',
        )}
      />
    </label>
  );
}

// ---------------------------------------------------------------------------
// Seed with committed gains from regbot_mg.m so the Bode plot isn't empty
// ---------------------------------------------------------------------------

function seedControllers(): Record<string, Controller> {
  const seed: Record<string, Controller> = {};
  for (const k of Object.keys(CONTROLLER_KEYS)) seed[k] = defaultController(k);

  seed.cvel = {
    ...seed.cvel,
    enabled: true,
    kp: 13.2037,
    integrator: { ...seed.cvel.integrator, enabled: true, tau: 0.1, limit: 1 },
  };
  seed.cbal = {
    ...seed.cbal,
    enabled: true,
    kp: 1.1999,
    integrator: { ...seed.cbal.integrator, enabled: true, tau: 0.2, limit: 1 },
    lead_fwd: { enabled: true, tau_zero: 0.0442, tau_pole: 0.0442 / 4 },
  };
  seed.cbav = {
    ...seed.cbav,
    enabled: true,
    kp: 0.1581,
    integrator: { ...seed.cbav.integrator, enabled: true, tau: 3.0, limit: 1 },
  };
  seed.cbap = { ...seed.cbap, enabled: true, kp: 0.5411 };

  return seed;
}

// ---------------------------------------------------------------------------

function Card({
  title,
  hint,
  action,
  children,
}: {
  title: string;
  hint?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="border border-border rounded-lg bg-card overflow-hidden flex flex-col min-h-0">
      <div className="px-4 py-2.5 border-b border-border flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-sm font-semibold truncate">{title}</div>
          {hint && <div className="text-[11px] text-muted-foreground truncate">{hint}</div>}
        </div>
        {action}
      </div>
      <div className="flex-1 min-h-0 overflow-auto">{children}</div>
    </div>
  );
}

function ToolbarBtn({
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
  kind?: 'neutral' | 'primary' | 'good';
}) {
  const styles: Record<string, string> = {
    neutral: 'bg-transparent border-border hover:bg-accent text-foreground',
    primary: 'bg-primary hover:bg-primary/90 text-primary-foreground border-primary',
    good: 'bg-dtu-green hover:bg-dtu-green/90 text-white border-dtu-green',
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
