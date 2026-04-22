import { Battery, Cpu, Radio, Wifi, WifiOff, Activity } from 'lucide-react';
import { useRobotStore } from '@/stores/robotStore';
import { stateLabel } from '@/types/events';
import { cn } from '@/lib/cn';

export function StatusBar() {
  const { heartbeat, name, status, lastEventAt } = useRobotStore();

  const hbAgeMs =
    lastEventAt != null ? Math.round(performance.now() - lastEventAt) : null;
  const hbStale = hbAgeMs != null && hbAgeMs > 1500;

  const battery = heartbeat?.battery_voltage ?? 0;
  const batteryColor =
    battery === 0
      ? 'text-muted-foreground'
      : battery < 10.5
      ? 'text-dtu-red'
      : battery < 11.5
      ? 'text-dtu-yellow'
      : 'text-dtu-green';

  const stateName = heartbeat ? stateLabel(heartbeat.state) : '—';
  const stateColor =
    heartbeat == null
      ? 'text-muted-foreground'
      : heartbeat.state < 0
      ? 'text-dtu-red'
      : heartbeat.state === 10
      ? 'text-dtu-green'
      : heartbeat.state > 10
      ? 'text-dtu-yellow'
      : heartbeat.state === 0
      ? 'text-muted-foreground'
      : 'text-dtu-blue';

  return (
    <div className="flex items-center gap-4 px-4 py-2 border-b border-border bg-card text-sm font-mono">
      <div className="flex items-center gap-2">
        {status === 'connected' && !hbStale ? (
          <Wifi className="w-4 h-4 text-dtu-green" />
        ) : (
          <WifiOff className="w-4 h-4 text-dtu-red" />
        )}
        <span className={cn(hbStale && 'opacity-60')}>
          {status === 'connected' ? 'online' : 'offline'}
        </span>
      </div>

      <Divider />

      <div className="flex items-center gap-2" title="Robot name / device id">
        <Radio className="w-4 h-4 opacity-70" />
        <span className="font-semibold">
          {name?.name ?? 'no robot'}
        </span>
        {heartbeat && (
          <span className="text-muted-foreground">#{heartbeat.device_id}</span>
        )}
      </div>

      <Divider />

      <div className={cn('flex items-center gap-2', batteryColor)} title="Battery">
        <Battery className="w-4 h-4" />
        <span>{battery.toFixed(1)} V</span>
      </div>

      <Divider />

      <div className={cn('flex items-center gap-2', stateColor)} title="Robot state">
        <Activity className="w-4 h-4" />
        <span>{stateName}</span>
      </div>

      <Divider />

      <div
        className="flex items-center gap-2 text-muted-foreground"
        title="Teensy CPU load"
      >
        <Cpu className="w-4 h-4" />
        <span>{heartbeat ? heartbeat.cpu_load.toFixed(1) : '—'}%</span>
      </div>

      <div className="flex-1" />

      <div className="text-xs text-muted-foreground" title="Time since last heartbeat">
        {hbAgeMs != null ? `hb ${hbAgeMs} ms ago` : 'waiting for heartbeat…'}
      </div>
    </div>
  );
}

function Divider() {
  return <div className="w-px h-4 bg-border" />;
}
