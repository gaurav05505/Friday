import { Play, Terminal } from 'lucide-react';
import { COMMAND_REGISTRY } from '../services/commandService';
import type { CoreState } from '../types/friday';
import { GlassCard } from '../components/ui/GlassCard';
import { MagneticButton } from '../components/ui/MagneticButton';
import { CommandBar } from '../components/widgets/CommandBar';

interface CommandViewProps {
  inputValue: string;
  interimTranscript: string;
  onInputChange: (val: string) => void;
  onExecuteCommand: (text: string) => void;
  onToggleVoice: () => void;
  onStopSpeaking: () => void;
  coreState: CoreState;
  speechSupported: boolean;
}

export const CommandView = ({
  inputValue,
  interimTranscript,
  onInputChange,
  onExecuteCommand,
  onToggleVoice,
  onStopSpeaking,
  coreState,
  speechSupported,
}: CommandViewProps) => {
  return (
    <div className="space-y-6 py-2">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono-tech text-[11px] uppercase tracking-[0.22em] text-[#FFB020]">
            Command Registry
          </p>
          <h1 className="font-display text-2xl font-semibold text-[#F4EFE6] mt-1">
            Command Matrix
          </h1>
          <p className="text-sm text-[#8C867A] mt-1">
            Extensible mapping layer in <code className="text-[#FFE2A8]">services/commandService.ts</code>. Click any directive to run it.
          </p>
        </div>
      </div>

      <CommandBar
        value={inputValue}
        interimTranscript={interimTranscript}
        onChange={onInputChange}
        onSubmit={onExecuteCommand}
        onToggleVoice={onToggleVoice}
        onStopSpeaking={onStopSpeaking}
        coreState={coreState}
        speechSupported={speechSupported}
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 pt-2">
        {COMMAND_REGISTRY.map((cmd, index) => (
          <GlassCard key={cmd.id} delay={index * 0.04} className="p-5 flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-mono-tech text-[10px] uppercase tracking-[0.16em] text-[#FFB020]">
                  <Terminal size={12} />
                  {cmd.category}
                </span>
                <span className="rounded-full border border-[rgba(255,200,120,0.14)] px-2 py-0.5 font-mono-tech text-[10px] text-[#8C867A]">
                  {cmd.kind === 'website' ? 'Live Tab' : cmd.kind === 'desktop_app' ? 'Windows App' : 'Local'}
                </span>
              </div>

              <h3 className="font-display text-base font-semibold text-[#F4EFE6]">
                {cmd.label}
              </h3>
              <p className="text-xs text-[#8C867A] leading-relaxed">
                {cmd.description}
              </p>
            </div>

            <div className="flex items-center justify-between gap-2 pt-3 border-t border-[rgba(255,200,120,0.08)]">
              <code className="font-mono-tech text-[11px] text-[#FFE2A8] truncate">
                &ldquo;{cmd.example}&rdquo;
              </code>
              <MagneticButton
                type="button"
                strength={0.18}
                onClick={() => onExecuteCommand(cmd.example)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#FFB020]/15 hover:bg-[#FFB020]/25 border border-[#FFB020]/35 px-3 py-1.5 font-mono-tech text-[11px] text-[#FFE2A8] shrink-0"
              >
                <Play size={11} />
                Run
              </MagneticButton>
            </div>
          </GlassCard>
        ))}
      </div>
    </div>
  );
};
