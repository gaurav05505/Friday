import type {
  AppHistoryEntry,
  CoreState,
  NavSection,
  SystemSnapshot,
  TranscriptEntry,
} from '../types/friday';
import { CoreOrb } from '../components/core/CoreOrb';
import { CommandBar } from '../components/widgets/CommandBar';
import { TranscriptCard } from '../components/widgets/TranscriptCard';
import { SystemInfoCard } from '../components/widgets/SystemInfoCard';
import { RecentAppsCard } from '../components/widgets/RecentAppsCard';

interface HomeViewProps {
  coreState: CoreState;
  isBooting: boolean;
  inputValue: string;
  onInputChange: (val: string) => void;
  onExecuteCommand: (text: string) => void;
  onToggleVoice: () => void;
  speechSupported: boolean;
  transcript: TranscriptEntry[];
  appHistory: AppHistoryEntry[];
  onReopenApp: (item: AppHistoryEntry) => void;
  systemStats: SystemSnapshot;
  clock: string;
  dateLabel: string;
  onNavigate: (section: NavSection) => void;
}

export const HomeView = ({
  coreState,
  isBooting,
  inputValue,
  onInputChange,
  onExecuteCommand,
  onToggleVoice,
  speechSupported,
  transcript,
  appHistory,
  onReopenApp,
  systemStats,
  clock,
  dateLabel,
  onNavigate,
}: HomeViewProps) => {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 xl:gap-6 items-stretch h-full min-h-0">
      {/* Center Hero Panel */}
      <div className="lg:col-span-7 xl:col-span-8 flex flex-col items-center justify-center min-h-0 gap-3 xl:gap-5 py-1">
        <div className="text-center space-y-0.5 shrink-0">
          <p className="font-mono-tech text-[10px] sm:text-[11px] uppercase tracking-[0.28em] text-[#8C867A]">
            Personal Neural Command Interface
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[#F4EFE6]">
            F.R.I.D.A.Y.
          </h1>
        </div>

        <div className="shrink-0">
          <CoreOrb
            state={coreState}
            isBooting={isBooting}
            onClick={onToggleVoice}
            size="hero"
          />
        </div>

        <div className="w-full shrink-0">
          <CommandBar
            value={inputValue}
            onChange={onInputChange}
            onSubmit={onExecuteCommand}
            onToggleVoice={onToggleVoice}
            coreState={coreState}
            speechSupported={speechSupported}
          />
        </div>
      </div>

      {/* Right Glass Cards Stack — viewport locked so messages/history never push layout */}
      <div className="lg:col-span-5 xl:col-span-4 flex flex-col gap-3 min-h-0 h-full">
        <TranscriptCard
          entries={transcript}
          onOpenChatLog={() => onNavigate('chat')}
        />
        <SystemInfoCard clock={clock} dateLabel={dateLabel} stats={systemStats} />
        <RecentAppsCard
          items={appHistory}
          onReopen={onReopenApp}
          onViewAll={() => onNavigate('history')}
        />
      </div>
    </div>
  );
};
