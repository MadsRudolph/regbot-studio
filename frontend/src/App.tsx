import {
  Moon,
  Sun,
  SlidersHorizontal,
  Route,
  Gauge,
  LineChart,
  FlaskConical,
  Save,
} from 'lucide-react';
import { useEffect } from 'react';
import { StatusBar } from '@/components/StatusBar';
import { ConnectionControl } from '@/components/ConnectionControl';
import { ControlTab } from '@/tabs/ControlTab';
import { MissionTab } from '@/tabs/MissionTab';
import { CalibrationTab } from '@/tabs/CalibrationTab';
import { LogTab } from '@/tabs/LogTab';
import { SimulationTab } from '@/tabs/SimulationTab';
import { PresetsTab } from '@/tabs/PresetsTab';
import { useWebSocket } from '@/hooks/useWebSocket';
import { useUiStore, type TabKey } from '@/stores/uiStore';
import { cn } from '@/lib/cn';

const TABS: {
  key: TabKey;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { key: 'control',     label: 'Control',     icon: SlidersHorizontal },
  { key: 'mission',     label: 'Mission',     icon: Route },
  { key: 'calibration', label: 'Calibration', icon: Gauge },
  { key: 'log',         label: 'Log',         icon: LineChart },
  { key: 'simulation',  label: 'Simulation',  icon: FlaskConical },
  { key: 'presets',     label: 'Presets',     icon: Save },
];

export default function App() {
  useWebSocket('/ws');
  const { activeTab, setActiveTab, theme, toggleTheme } = useUiStore();

  useEffect(() => {
    if (theme === 'dark') document.documentElement.classList.add('dark');
    else document.documentElement.classList.remove('dark');
  }, [theme]);

  return (
    <div className="h-full flex flex-col bg-background text-foreground">
      {/* top bar */}
      <header className="flex items-center gap-4 px-4 py-2 border-b border-border bg-card">
        <h1 className="text-base font-semibold tracking-tight">
          <span className="text-dtu-red">Reg</span>
          <span className="text-foreground">Bot</span>
          <span className="text-muted-foreground font-normal"> Studio</span>
        </h1>
        <div className="flex-1" />
        <button
          type="button"
          onClick={toggleTheme}
          className="p-1.5 rounded-md border border-border hover:bg-accent"
          title="Toggle theme"
        >
          {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>
      </header>

      <StatusBar />

      {/* connection control always visible */}
      <div className="px-4 pt-3">
        <ConnectionControl />
      </div>

      {/* tabs */}
      <nav className="px-4 pt-3 border-b border-border flex gap-1">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = t.key === activeTab;
          return (
            <button
              key={t.key}
              onClick={() => setActiveTab(t.key)}
              className={cn(
                'inline-flex items-center gap-2 px-3 py-2 text-sm font-medium rounded-t-md border border-b-0 transition-colors',
                active
                  ? 'border-border bg-background text-foreground'
                  : 'border-transparent text-muted-foreground hover:text-foreground hover:bg-accent',
              )}
            >
              <Icon className="w-4 h-4" />
              {t.label}
            </button>
          );
        })}
      </nav>

      <main className="flex-1 overflow-hidden p-4">
        {activeTab === 'control' && <ControlTab />}
        {activeTab === 'mission' && <MissionTab />}
        {activeTab === 'calibration' && <CalibrationTab />}
        {activeTab === 'log' && <LogTab />}
        {activeTab === 'simulation' && <SimulationTab />}
        {activeTab === 'presets' && <PresetsTab />}
      </main>
    </div>
  );
}
