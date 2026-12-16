import { RotateCcw, Trash2 } from 'lucide-react';
import type { AppHistoryEntry } from '../types/friday';
import { GlassCard } from '../components/ui/GlassCard';
import { MagneticButton } from '../components/ui/MagneticButton';
import { AppIcon } from '../components/widgets/AppIcon';

interface AppHistoryViewProps {
  items: AppHistoryEntry[];
  onReopen: (item: AppHistoryEntry) => void;
  onClear: () => void;
}

export const AppHistoryView = ({
  items,
  onReopen,
  onClear,
}: AppHistoryViewProps) => {
  return (
    <div className="space-y-5 py-2">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono-tech text-[11px] uppercase tracking-[0.22em] text-[#FFB020]">
            Launch Timeline
          </p>
          <h1 className="font-display text-2xl font-semibold text-[#F4EFE6] mt-1">
            App &amp; Site History
          </h1>
          <p className="text-sm text-[#8C867A] mt-1">
            Every website opened or desktop app simulated is tracked here with one-click relaunch.
          </p>
        </div>

        <MagneticButton
          type="button"
          onClick={onClear}
          disabled={items.length === 0}
          className="inline-flex items-center gap-2 rounded-2xl border border-[#FF4D2E]/35 bg-[#FF4D2E]/10 hover:bg-[#FF4D2E]/20 disabled:opacity-35 px-4 py-2 text-xs font-medium text-[#FFE2A8] transition-colors"
        >
          <Trash2 size={14} />
          <span>Clear History</span>
        </MagneticButton>
      </div>

      <GlassCard className="p-5">
        {items.length === 0 ? (
          <p className="text-sm text-[#8C867A] py-10 text-center">
            No applications or websites have been opened yet.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-[60vh] overflow-y-auto friday-scroll pr-1">
            {items.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-4 rounded-2xl border border-[rgba(255,200,120,0.12)] bg-white/[0.03] p-4"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-white/[0.05] border border-[rgba(255,200,120,0.16)]">
                    <AppIcon iconKey={item.iconKey} size={18} />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-semibold text-[#F4EFE6] truncate">
                        {item.name}
                      </p>
                      <span className="rounded-full border border-[rgba(255,200,120,0.16)] px-2 py-0.5 font-mono-tech text-[9px] uppercase text-[#FFE2A8]">
                        {item.kind === 'desktop_app' ? 'Windows App' : 'Website'}
                      </span>
                    </div>
                    <p className="font-mono-tech text-[11px] text-[#8C867A] truncate mt-0.5">
                      {item.openedAt} · &ldquo;{item.command}&rdquo;
                    </p>
                  </div>
                </div>

                <MagneticButton
                  type="button"
                  onClick={() => onReopen(item)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[rgba(255,200,120,0.2)] bg-white/[0.05] hover:border-[#FFB020]/60 hover:text-[#FFE2A8] px-3 py-2 font-mono-tech text-xs text-[#F4EFE6] shrink-0"
                >
                  <RotateCcw size={13} />
                  <span>Reopen</span>
                </MagneticButton>
              </div>
            ))}
          </div>
        )}
      </GlassCard>
    </div>
  );
};
