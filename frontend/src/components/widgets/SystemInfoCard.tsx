import { BatteryCharging, Cpu } from 'lucide-react';
import type { SystemSnapshot } from '../../types/friday';
import { GlassCard } from '../ui/GlassCard';
import { StatWidget } from './StatWidget';
import { useAnimatedNumber } from '../../hooks/useAnimatedNumber';

interface SystemInfoCardProps {
  clock: string;
  dateLabel: string;
  stats: SystemSnapshot;
}

export const SystemInfoCard = ({ clock, dateLabel, stats }: SystemInfoCardProps) => {
  const cpuVal = useAnimatedNumber(stats.cpuPercent, 500);
  const batteryVal = useAnimatedNumber(stats.batteryPercent, 500);

  return (
    <GlassCard className="p-4 space-y-3 shrink-0" delay={0.3}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-mono-tech text-[10px] uppercase tracking-[0.2em] text-[#8C867A]">
            System Telemetry
          </p>
          <p className="font-display text-xl font-semibold tracking-tight text-[#F4EFE6] mt-0.5">
            {clock}
          </p>
          <p className="text-[11px] text-[#8C867A]">{dateLabel}</p>
        </div>

        <span className="rounded-full border border-[rgba(255,200,120,0.16)] bg-white/[0.03] px-2.5 py-0.5 font-mono-tech text-[10px] text-[#FFE2A8]">
          {stats.isMockRam ? 'Mocked' : 'Browser Mem'}
        </span>
      </div>

      <div className="pt-2 border-t border-[rgba(255,200,120,0.09)] flex flex-col gap-2.5">
        <StatWidget
          label="RAM Allocation"
          value={stats.ramPercent}
          sublabel={`${stats.ramUsedGb} / ${stats.ramTotalGb} GB`}
          accentColor={stats.ramPercent > 80 ? 'ember' : 'gold'}
          size={68}
        />

        {/* CPU & Battery compact slots */}
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-2xl border border-[rgba(255,200,120,0.1)] bg-white/[0.025] px-3 py-2">
            <div className="flex items-center justify-between text-[#8C867A] mb-0.5">
              <span className="font-mono-tech text-[10px] uppercase">CPU (Sim)</span>
              <Cpu size={12} className="text-[#FFB020]" />
            </div>
            <p className="font-mono-tech text-sm font-semibold text-[#F4EFE6]">
              {Math.round(cpuVal)}%
            </p>
            <p className="font-mono-tech text-[10px] text-[#8C867A]">
              {stats.cpuCores} logical cores
            </p>
          </div>

          <div className="rounded-2xl border border-[rgba(255,200,120,0.1)] bg-white/[0.025] px-3 py-2">
            <div className="flex items-center justify-between text-[#8C867A] mb-0.5">
              <span className="font-mono-tech text-[10px] uppercase">Power (Sim)</span>
              <BatteryCharging size={12} className="text-[#FFE2A8]" />
            </div>
            <p className="font-mono-tech text-sm font-semibold text-[#F4EFE6]">
              {Math.round(batteryVal)}%
            </p>
            <p className="font-mono-tech text-[10px] text-[#8C867A]">
              {stats.batteryCharging ? 'AC Connected' : 'On Battery'}
            </p>
          </div>
        </div>
      </div>
    </GlassCard>
  );
};
