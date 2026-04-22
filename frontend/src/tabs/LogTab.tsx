import { useCallback, useEffect, useRef, useState } from 'react';
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Upload,
  Trash2,
  FileText,
  Clock,
  Database,
  AlertCircle,
  CheckCircle2,
  Layers,
  Eye,
  DownloadCloud,
} from 'lucide-react';
import { useRobotStore } from '@/stores/robotStore';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { AutoPlotGrid } from '@/components/plots/AutoPlotGrid';
import { OverlayPlotGrid } from '@/components/plots/OverlayPlotGrid';
import type { RunMeta } from '@/types/run';

/**
 * Log tab — drop a REGBOT log file in, instantly get all the plots you'd otherwise
 * have made by hand in MATLAB. Panels: wheel velocity ref vs actual, motor voltage,
 * XY trajectory, heading, tilt, battery, state.
 */
export function LogTab() {
  const qc = useQueryClient();

  // Health check so the user knows when the backend is unreachable (most common
  // cause of "upload silently fails" — uvicorn not running or missing python-multipart).
  const health = useQuery({
    queryKey: ['health'],
    queryFn: async () => {
      const res = await fetch('/api/health');
      if (!res.ok) throw new Error(`health check ${res.status}`);
      return (await res.json()) as { ok: boolean; runs: number };
    },
    refetchInterval: 5_000,
    retry: false,
  });

  const { data: runs = [], isLoading } = useQuery({
    queryKey: ['runs'],
    queryFn: api.runs.list,
    refetchInterval: 10_000,
    enabled: health.isSuccess,
  });

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [overlayIds, setOverlayIds] = useState<string[]>([]);
  const [mode, setMode] = useState<'single' | 'overlay'>('single');
  const [lastUploadName, setLastUploadName] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedId && runs.length > 0) setSelectedId(runs[0].id);
  }, [runs, selectedId]);

  const selectedRun = useQuery({
    queryKey: ['run', selectedId],
    queryFn: () => (selectedId ? api.runs.get(selectedId) : Promise.resolve(null)),
    enabled: !!selectedId && mode === 'single',
  });

  // For overlay mode — fetch all selected runs in parallel
  const overlayQueries = useQueries({
    queries: overlayIds.map((id) => ({
      queryKey: ['run', id],
      queryFn: () => api.runs.get(id),
      enabled: mode === 'overlay',
    })),
  });
  const overlayRuns = overlayQueries
    .map((q) => q.data)
    .filter((x): x is NonNullable<typeof x> => !!x)
    .map((x) => ({ name: x.meta.name, log: x.parsed }));

  const toggleOverlay = (id: string) => {
    setOverlayIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const upload = useMutation({
    mutationFn: async (file: File) => {
      const name = file.name.replace(/\.[^.]+$/, '');
      setLastUploadName(file.name);
      return api.runs.import(file, name);
    },
    onSuccess: (meta) => {
      qc.invalidateQueries({ queryKey: ['runs'] });
      setSelectedId(meta.id);
      setMode('single');
    },
  });

  const fetchFromRobot = useMutation({
    mutationFn: () => api.runs.fetchFromRobot(),
    onSuccess: (meta) => {
      qc.invalidateQueries({ queryKey: ['runs'] });
      setSelectedId(meta.id);
      setMode('single');
      setLastUploadName(meta.filename);
    },
  });

  const remove = useMutation({
    mutationFn: (id: string) => api.runs.delete(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['runs'] });
      setSelectedId(null);
    },
  });

  const connected = useRobotStore((s) => s.status === 'connected');

  return (
    <div className="h-full grid grid-cols-12 gap-4">
      <aside className="col-span-3 flex flex-col gap-3 overflow-y-auto">
        {health.isError && (
          <Banner kind="error" icon={<AlertCircle className="w-4 h-4" />}>
            <div className="font-semibold">Backend not reachable at /api/health</div>
            <div className="text-xs mt-1 font-mono">
              Start it: <br />
              <code className="bg-black/30 px-1 py-0.5 rounded">
                cd backend && pip install -e . && uvicorn regbot.main:app --reload
              </code>
            </div>
          </Banner>
        )}
        {upload.isError && (
          <Banner kind="error" icon={<AlertCircle className="w-4 h-4" />}>
            <div className="font-semibold">Upload failed</div>
            <div className="text-xs mt-1 font-mono break-all">
              {(upload.error as Error)?.message ?? 'unknown error'}
            </div>
            <div className="text-xs mt-2 text-muted-foreground">
              If this mentions <code>python-multipart</code>, re-run{' '}
              <code className="bg-black/30 px-1 py-0.5 rounded">pip install -e .</code> in the
              backend folder (we added that dependency recently).
            </div>
          </Banner>
        )}
        {upload.isSuccess && lastUploadName && (
          <Banner kind="ok" icon={<CheckCircle2 className="w-4 h-4" />}>
            Imported <span className="font-mono">{lastUploadName}</span>
          </Banner>
        )}

        <FetchFromRobotButton
          onClick={() => fetchFromRobot.mutate()}
          busy={fetchFromRobot.isPending}
          disabled={!connected || health.isError}
        />

        {fetchFromRobot.isError && (
          <Banner kind="error" icon={<AlertCircle className="w-4 h-4" />}>
            <div className="font-semibold">Couldn't fetch log</div>
            <div className="text-xs mt-1 font-mono break-all">
              {(fetchFromRobot.error as Error)?.message}
            </div>
          </Banner>
        )}
        {fetchFromRobot.isSuccess && (
          <Banner kind="ok" icon={<CheckCircle2 className="w-4 h-4" />}>
            Got log ·{' '}
            <span className="font-mono">{fetchFromRobot.data.sample_count} samples</span>
          </Banner>
        )}

        <DropZone
          onFile={(f) => upload.mutate(f)}
          uploading={upload.isPending}
          disabled={health.isError}
        />

        {/* Mode toggle */}
        <div className="flex gap-1 p-0.5 bg-muted/60 rounded-md">
          <ModeBtn
            active={mode === 'single'}
            onClick={() => setMode('single')}
            icon={<Eye className="w-3.5 h-3.5" />}
            label="Single"
          />
          <ModeBtn
            active={mode === 'overlay'}
            onClick={() => setMode('overlay')}
            icon={<Layers className="w-3.5 h-3.5" />}
            label={`Overlay${overlayIds.length > 0 ? ` (${overlayIds.length})` : ''}`}
          />
        </div>

        <div className="border border-border rounded-lg bg-card">
          <div className="px-3 py-2 border-b border-border text-xs font-mono uppercase tracking-wider text-muted-foreground flex items-center justify-between">
            <span>Runs</span>
            <span>{runs.length}</span>
          </div>
          <div className="p-1 max-h-[60vh] overflow-y-auto">
            {isLoading && <Empty text="loading…" />}
            {!isLoading && runs.length === 0 && <Empty text="No runs yet" />}
            {runs.map((r) => (
              <RunRow
                key={r.id}
                run={r}
                selected={mode === 'single' ? r.id === selectedId : overlayIds.includes(r.id)}
                mode={mode}
                onSelect={() =>
                  mode === 'single' ? setSelectedId(r.id) : toggleOverlay(r.id)
                }
                onDelete={() => remove.mutate(r.id)}
              />
            ))}
          </div>
        </div>
      </aside>

      <section className="col-span-9 overflow-y-auto">
        {mode === 'single' && !selectedId && (
          <div className="h-full flex items-center justify-center border border-dashed border-border rounded-lg bg-card">
            <div className="max-w-md text-center space-y-2 p-8">
              <h3 className="text-lg font-semibold">Drop a log file to auto-plot</h3>
              <p className="text-sm text-muted-foreground">
                REGBOT text logs (<code className="bg-muted px-1.5 rounded">.txt</code>) — the
                same format your <code className="bg-muted px-1.5 rounded">../REGBOT-Balance-Assignment/logs/</code>{' '}
                MATLAB helpers read. Switch to Overlay to compare multiple runs.
              </p>
            </div>
          </div>
        )}

        {mode === 'single' && selectedRun.isLoading && <Empty text="parsing…" />}
        {mode === 'single' && selectedRun.data && (
          <div className="space-y-3">
            <RunHeader run={selectedRun.data.meta} />
            <AutoPlotGrid log={selectedRun.data.parsed} />
          </div>
        )}

        {mode === 'overlay' && (
          <div className="space-y-3">
            <div className="border border-border rounded-lg bg-card p-3 text-sm">
              Overlaying {overlayRuns.length} run{overlayRuns.length === 1 ? '' : 's'}.
              Click runs in the sidebar to toggle them in/out.
            </div>
            <OverlayPlotGrid runs={overlayRuns} />
          </div>
        )}
      </section>
    </div>
  );
}

function RunHeader({ run }: { run: RunMeta }) {
  return (
    <div className="border border-border rounded-lg bg-card p-3 flex flex-wrap gap-4 items-center text-sm">
      <div className="flex items-center gap-2">
        <FileText className="w-4 h-4 text-muted-foreground" />
        <span className="font-mono">{run.name}</span>
      </div>
      <div className="flex items-center gap-2 text-muted-foreground text-xs">
        <Clock className="w-3.5 h-3.5" />
        {run.duration.toFixed(2)} s
      </div>
      <div className="flex items-center gap-2 text-muted-foreground text-xs">
        <Database className="w-3.5 h-3.5" />
        {run.sample_count} samples
      </div>
      <div className="text-muted-foreground text-xs">
        from{' '}
        <code className="bg-muted px-1.5 py-0.5 rounded font-mono">{run.filename}</code>
      </div>
    </div>
  );
}

function RunRow({
  run,
  selected,
  mode,
  onSelect,
  onDelete,
}: {
  run: RunMeta;
  selected: boolean;
  mode: 'single' | 'overlay';
  onSelect: () => void;
  onDelete: () => void;
}) {
  return (
    <div
      className={cn(
        'flex items-center gap-2 px-2 py-1.5 rounded-md cursor-pointer group',
        selected ? 'bg-primary/15 border border-primary/40' : 'hover:bg-accent border border-transparent',
      )}
      onClick={onSelect}
    >
      {mode === 'overlay' && (
        <input
          type="checkbox"
          checked={selected}
          readOnly
          className="accent-primary w-3.5 h-3.5 pointer-events-none"
        />
      )}
      <div className="flex-1 min-w-0">
        <div className="text-sm font-mono truncate">{run.name}</div>
        <div className="text-[10px] text-muted-foreground truncate">
          {run.duration.toFixed(1)}s · {run.sample_count}pt
        </div>
      </div>
      <button
        onClick={(e) => {
          e.stopPropagation();
          onDelete();
        }}
        className="text-muted-foreground hover:text-destructive opacity-0 group-hover:opacity-100 transition-opacity"
        title="Delete"
      >
        <Trash2 className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}

function ModeBtn({
  active,
  onClick,
  icon,
  label,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'flex-1 inline-flex items-center justify-center gap-1.5 px-2 py-1.5 text-xs font-medium rounded transition-colors',
        active ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground',
      )}
    >
      {icon}
      {label}
    </button>
  );
}

function DropZone({
  onFile,
  uploading,
  disabled,
}: {
  onFile: (f: File) => void;
  uploading: boolean;
  disabled?: boolean;
}) {
  const [dragging, setDragging] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDragging(false);
      if (disabled) return;
      const f = e.dataTransfer.files?.[0];
      if (f) onFile(f);
    },
    [onFile, disabled],
  );

  return (
    <div
      className={cn(
        'relative border-2 border-dashed rounded-lg p-4 text-center transition-colors',
        disabled
          ? 'border-muted bg-card/60 opacity-50 cursor-not-allowed'
          : dragging
          ? 'border-primary bg-primary/10 cursor-pointer'
          : 'border-border bg-card hover:bg-accent/30 cursor-pointer',
      )}
      onClick={() => !disabled && fileRef.current?.click()}
      onDragOver={(e) => {
        e.preventDefault();
        if (!disabled) setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
    >
      <Upload className="w-5 h-5 mx-auto mb-1 text-muted-foreground" />
      <div className="text-sm font-medium">
        {uploading ? 'Uploading…' : 'Drop log file here'}
      </div>
      <div className="text-[11px] text-muted-foreground">
        {disabled ? 'Backend not reachable' : 'or click to browse (.txt)'}
      </div>
      <input
        ref={fileRef}
        type="file"
        accept=".txt,.log,text/plain"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onFile(f);
          e.currentTarget.value = '';
        }}
      />
    </div>
  );
}

function FetchFromRobotButton({
  onClick,
  busy,
  disabled,
}: {
  onClick: () => void;
  busy: boolean;
  disabled: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled || busy}
      className={cn(
        'w-full rounded-lg border-2 p-3 text-sm font-medium transition-colors flex items-center gap-2.5',
        disabled
          ? 'border-border bg-card/60 opacity-50 cursor-not-allowed'
          : 'border-primary/60 bg-primary/10 hover:bg-primary/15 text-foreground',
      )}
      title={
        disabled
          ? 'Connect to the robot first'
          : 'Send `log` to the robot, wait for the buffer, auto-save as a run.'
      }
    >
      <DownloadCloud className="w-4 h-4 shrink-0" />
      <div className="text-left flex-1 min-w-0">
        <div>{busy ? 'Fetching…' : 'Fetch log from robot'}</div>
        <div className="text-[10px] text-muted-foreground">
          {busy ? 'waiting for logend…' : 'one-click: get log → save → auto-plot'}
        </div>
      </div>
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
  const base = 'rounded-lg border p-3 flex items-start gap-2 text-sm';
  const tone =
    kind === 'error'
      ? 'border-destructive/50 bg-destructive/10 text-destructive-foreground'
      : kind === 'ok'
      ? 'border-dtu-green/40 bg-dtu-green/10 text-foreground'
      : 'border-border bg-card text-foreground';
  return (
    <div className={cn(base, tone)}>
      {icon}
      <div className="flex-1 min-w-0">{children}</div>
    </div>
  );
}

function Empty({ text }: { text: string }) {
  return (
    <div className="px-3 py-6 text-center text-xs text-muted-foreground">{text}</div>
  );
}
