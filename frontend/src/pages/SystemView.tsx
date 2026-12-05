import { Clock, Cpu, HardDrive, Laptop } from 'lucide-react';
import type { SystemSnapshot } from '../types/friday';
import { GlassCard } from '../components/ui/GlassCard';
import { StatWidget } from '../components/widgets/StatWidget';

interface SystemViewProps {
  clock: string;
  dateLabel: string;
  stats: SystemSnapshot;
}

export const SystemView = ({ clock, dateLabel, stats }: SystemViewProps) => {
  return (
    <div className="space-y-6 py-2">
      <div>
        <p className="font-mono-tech text-[11px] uppercase tracking-[0.22em] text-[#FFB020]">
          Hardware &amp; Runtime
        </p>
        <h1 className="font-display text-2xl font-semibold text-[#F4EFE6] mt-1">
          System Telemetry
        </h1>
        <p className="text-sm text-[#8C867A] mt-1">
          Real browser clock &amp; date paired with <code className="text-[#FFE2A8]">services/systemService.ts</code> ({stats.isMockRam ? 'simulated RAM/CPU' : 'Chromium performance.memory + simulated CPU'}).
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <GlassCard className="p-6">
          <StatWidget
            label="Memory Allocation"
            value={stats.ramPercent}
            sublabel={`${stats.ramUsedGb} / ${stats.ramTotalGb} GB (${stats.isMockRam ? 'Mocked' : 'JS Heap'})`}
            accentColor={stats.ramPercent > 80 ? 'ember' : 'gold'}
            size={96}
          />
        </GlassCard>

        <GlassCard className="p-6" delay={0.08}>
          <StatWidget
            label="Processor Load (Sim)"
            value={stats.cpuPercent}
            sublabel={`${stats.cpuCores} logical cores`}
            accentColor="gold"
            size={96}
          />
        </GlassCard>

        <GlassCard className="p-6" delay={0.14}>
          <StatWidget
            label="Battery Reserve (Sim)"
            value={stats.batteryPercent}
            sublabel={stats.batteryCharging ? 'Charging · Optimal' : 'Discharging'}
            accentColor="gold"
            size={96}
          />
        </GlassCard>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <GlassCard className="p-6 space-y-4" delay={0.2}>
          <div className="flex items-center gap-2 text-[#FFB020]">
            <Clock size={16} />
            <h2 className="font-display text-sm font-semibold text-[#F4EFE6]">
              Chronometer &amp; Session
            </h2>
          </div>
          <div className="space-y-2 font-mono-tech text-xs">
            <div className="flex justify-between border-b border-[rgba(255,200,120,0.08)] pb-2">
              <span className="text-[#8C867A]">Local Time</span>
              <span className="text-[#F4EFE6]">{clock}</span>
            </div>
            <div className="flex justify-between border-b border-[rgba(255,200,120,0.08)] pb-2">
              <span className="text-[#8C867A]">Calendar Date</span>
              <span className="text-[#F4EFE6]">{dateLabel}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#8C867A]">Session Uptime</span>
              <span className="text-[#FFE2A8]">{stats.uptimeMinutes} min</span>
            </div>
          </div>
        </GlassCard>

        <GlassCard className="p-6 space-y-4" delay={0.25}>
          <div className="flex items-center gap-2 text-[#FFB020]">
            <Laptop size={16} />
            <h2 className="font-display text-sm font-semibold text-[#F4EFE6]">
              Adapter Environment
            </h2>
          </div>
          <div className="space-y-2 font-mono-tech text-xs">
            <div className="flex justify-between border-b border-[rgba(255,200,120,0.08)] pb-2">
              <span className="text-[#8C867A]">Platform</span>
              <span className="text-[#F4EFE6]">{stats.browserPlatform}</span>
            </div>
            <div className="flex justify-between border-b border-[rgba(255,200,120,0.08)] pb-2">
              <span className="text-[#8C867A]">Execution Mode</span>
              <span className="text-[#FFE2A8]">Frontend-Only Simulated</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-[#8C867A] flex items-center gap-1.5">
                <Cpu size={12} /> <HardDrive size={12} /> Swap Target
              </span>
              <span className="text-[#F4EFE6]">src/services/systemService.ts</span>
            </div>
          </div>
        </GlassCard>
      </div>
    </div>
  );
};
