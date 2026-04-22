import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Usb, Wifi, Play, StopCircle, HardDriveDownload } from 'lucide-react';
import { api } from '@/lib/api';
import { useRobotStore } from '@/stores/robotStore';
import { cn } from '@/lib/cn';

export function ConnectionControl() {
  const status = useRobotStore((s) => s.status);
  const setStatus = useRobotStore((s) => s.setStatus);

  const [transport, setTransport] = useState<'usb' | 'wifi'>('usb');
  const [device, setDevice] = useState('/dev/ttyACM0');
  const [wifiHost, setWifiHost] = useState('localhost');
  const [wifiPort, setWifiPort] = useState(24001);

  const connect = useMutation({
    mutationFn: async () => {
      setStatus('connecting');
      if (transport === 'usb') {
        return api.connection.open({ transport: 'usb', device });
      }
      return api.connection.open({ transport: 'wifi', device: wifiHost, port: wifiPort });
    },
    onError: () => setStatus('disconnected'),
  });

  const disconnect = useMutation({
    mutationFn: () => api.connection.close(),
    onSuccess: () => setStatus('disconnected'),
  });

  const start = useMutation({ mutationFn: () => api.commands.start() });
  const stop = useMutation({ mutationFn: () => api.commands.stop() });
  const saveFlash = useMutation({ mutationFn: () => api.commands.saveFlash() });

  const connected = status === 'connected';

  return (
    <div className="flex flex-wrap items-end gap-3 p-3 border border-border rounded-lg bg-card">
      <div className="flex gap-1">
        <TransportPill
          label="USB"
          icon={<Usb className="w-3.5 h-3.5" />}
          active={transport === 'usb'}
          onClick={() => setTransport('usb')}
        />
        <TransportPill
          label="Wi-Fi"
          icon={<Wifi className="w-3.5 h-3.5" />}
          active={transport === 'wifi'}
          onClick={() => setTransport('wifi')}
        />
      </div>

      {transport === 'usb' ? (
        <LabeledInput
          label="Device"
          value={device}
          onChange={setDevice}
          placeholder="/dev/ttyACM0 or COM3"
        />
      ) : (
        <>
          <LabeledInput
            label="Bridge host"
            value={wifiHost}
            onChange={setWifiHost}
            placeholder="192.168.x.y"
          />
          <LabeledInput
            label="Port"
            value={String(wifiPort)}
            onChange={(v) => setWifiPort(Number(v) || 0)}
            className="w-20"
          />
        </>
      )}

      <Button
        onClick={() => connect.mutate()}
        disabled={connected || connect.isPending}
        kind="primary"
      >
        {connect.isPending ? 'Connecting…' : 'Connect'}
      </Button>
      <Button
        onClick={() => disconnect.mutate()}
        disabled={!connected || disconnect.isPending}
      >
        Disconnect
      </Button>

      <div className="w-px h-7 bg-border self-center mx-1" />

      <Button
        icon={<Play className="w-3.5 h-3.5" />}
        onClick={() => start.mutate()}
        disabled={!connected}
        kind="good"
      >
        Start
      </Button>
      <Button
        icon={<StopCircle className="w-3.5 h-3.5" />}
        onClick={() => stop.mutate()}
        disabled={!connected}
        kind="danger"
      >
        Stop
      </Button>
      <Button
        icon={<HardDriveDownload className="w-3.5 h-3.5" />}
        onClick={() => saveFlash.mutate()}
        disabled={!connected}
      >
        Save to flash
      </Button>
    </div>
  );
}

function TransportPill({
  label,
  icon,
  active,
  onClick,
}: {
  label: string;
  icon: React.ReactNode;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border transition-colors',
        active
          ? 'bg-primary text-primary-foreground border-primary'
          : 'bg-transparent border-border hover:bg-accent text-foreground',
      )}
    >
      {icon}
      {label}
    </button>
  );
}

function LabeledInput({
  label,
  value,
  onChange,
  placeholder,
  className,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  className?: string;
}) {
  return (
    <label className="flex flex-col gap-1 text-xs">
      <span className="text-muted-foreground">{label}</span>
      <input
        className={cn(
          'rounded-md border border-input bg-background px-2.5 py-1.5 text-sm font-mono',
          'focus:outline-none focus:ring-2 focus:ring-primary',
          className ?? 'w-52',
        )}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
      />
    </label>
  );
}

function Button({
  children,
  icon,
  onClick,
  disabled,
  kind = 'neutral',
}: {
  children: React.ReactNode;
  icon?: React.ReactNode;
  onClick?: () => void;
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
        'inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium rounded-md border transition-colors',
        'disabled:opacity-40 disabled:cursor-not-allowed',
        styles[kind],
      )}
    >
      {icon}
      {children}
    </button>
  );
}
