import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Upload, Trash2, FileText } from 'lucide-react';
import { api } from '@/lib/api';

export function PresetsTab() {
  const qc = useQueryClient();
  const { data: presets = [] } = useQuery({
    queryKey: ['presets'],
    queryFn: api.presets.list,
  });

  const [importName, setImportName] = useState('my_tuning');
  const [iniText, setIniText] = useState('');

  const importMut = useMutation({
    mutationFn: () => api.presets.importIni(iniText, importName),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['presets'] });
      setIniText('');
    },
  });

  const delMut = useMutation({
    mutationFn: (name: string) => api.presets.delete(name),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['presets'] }),
  });

  return (
    <div className="h-full p-6 space-y-6">
      <section>
        <h2 className="text-xl font-semibold mb-1">Presets</h2>
        <p className="text-sm text-muted-foreground">
          Named controller snapshots (feature #3). Import existing <code>regbot.ini</code>
          files to bring over your tuning.
        </p>
      </section>

      <section>
        <h3 className="text-sm font-semibold mb-2 font-mono uppercase tracking-wider text-muted-foreground">
          Saved
        </h3>
        {presets.length === 0 ? (
          <div className="border border-border rounded-lg bg-card p-6 text-sm text-muted-foreground">
            No presets yet. Import an INI below or save the current Control-tab tuning.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {presets.map((name) => (
              <div key={name} className="border border-border rounded-lg bg-card p-3 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <FileText className="w-4 h-4 text-muted-foreground" />
                  <span className="font-mono text-sm">{name}</span>
                </div>
                <button
                  onClick={() => delMut.mutate(name)}
                  className="text-destructive hover:text-destructive/80"
                  title="Delete"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      <section>
        <h3 className="text-sm font-semibold mb-2 font-mono uppercase tracking-wider text-muted-foreground flex items-center gap-2">
          <Upload className="w-4 h-4" /> Import from regbot.ini
        </h3>
        <div className="border border-border rounded-lg bg-card p-4 space-y-3">
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-muted-foreground text-xs">Preset name</span>
            <input
              className="rounded-md border border-input bg-background px-2 py-1.5 text-sm font-mono w-64"
              value={importName}
              onChange={(e) => setImportName(e.target.value)}
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-muted-foreground text-xs">Paste regbot.ini contents</span>
            <textarea
              className="rounded-md border border-input bg-background px-2 py-1.5 text-xs font-mono h-48"
              value={iniText}
              onChange={(e) => setIniText(e.target.value)}
              placeholder={`[cvel]\nkp = 13.2037\ni_use = True\n...`}
            />
          </label>
          <button
            type="button"
            onClick={() => importMut.mutate()}
            disabled={!iniText.trim() || importMut.isPending}
            className="inline-flex items-center gap-2 px-3 py-1.5 text-sm font-medium rounded-md border border-primary bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-40"
          >
            {importMut.isPending ? 'Importing…' : 'Import'}
          </button>
        </div>
      </section>
    </div>
  );
}
