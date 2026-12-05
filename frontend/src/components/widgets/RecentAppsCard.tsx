import { RotateCcw } from 'lucide-react';
import type { AppHistoryEntry } from '../../types/friday';
import { GlassCard } from '../ui/GlassCard';
import { MagneticButton } from '../ui/MagneticButton';
import { AppIcon } from './AppIcon';

interface RecentAppsCardProps {
  items: AppHistoryEntry[];
  onReopen: (item: AppHistoryEntry) => void;
  onViewAll?: () => void;
}

export const RecentAppsCard = ({
  items,
  onReopen,
  onViewAll,
}: RecentAppsCardProps) => {
  const recent = items.slice(0, 4);

  return (
    <GlassCard className="p-4 shrink-0" delay={0.38}>
      <div className="flex items-center justify-between mb-2.5">
        <h2 className="font-display text-sm font-semibold tracking-wide text-[#F4EFE6]">
          Recently Opened Apps
        </h2>
        {onViewAll && (
          <button
            type="button"
            onClick={onViewAll}
            className="font-mono-tech text-[11px] text-[#8C867A] hover:text-[#FFE2A8] transition-colors cursor-pointer"
          >
            History
          </button>
        )}
      </div>

      {recent.length === 0 ? (
        <p className="text-xs text-[#8C867A] py-2">
          No apps or sites launched yet. Try &ldquo;Open YouTube&rdquo; or &ldquo;Open VS Code&rdquo;.
        </p>
      ) : (
        <div className="friday-scroll max-h-[112px] 2xl:max-h-[172px] overflow-y-auto space-y-2 pr-1">
          {recent.map((item) => (
            <div
              key={item.id}
              className="flex items-center justify-between gap-3 rounded-2xl border border-[rgba(255,200,120,0.1)] bg-white/[0.025] px-3 py-2"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/[0.05] border border-[rgba(255,200,120,0.12)]">
                  <AppIcon iconKey={item.iconKey} size={15} />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-medium text-[#F4EFE6] truncate">
                    {item.name}
                  </p>
                  <p className="font-mono-tech text-[10px] text-[#8C867A]">
                    {item.openedAt} · {item.kind === 'desktop_sim' ? 'Sim' : 'Web'}
                  </p>
                </div>
              </div>

              <MagneticButton
                type="button"
                strength={0.18}
                onClick={() => onReopen(item)}
                className="inline-flex items-center gap-1 rounded-xl border border-[rgba(255,200,120,0.16)] bg-white/[0.04] hover:border-[#FFB020]/50 hover:text-[#FFE2A8] px-2.5 py-1 font-mono-tech text-[10px] text-[#F4EFE6] transition-colors shrink-0"
              >
                <RotateCcw size={11} />
                <span>Reopen</span>
              </MagneticButton>
            </div>
          ))}
        </div>
      )}
    </GlassCard>
  );
};
