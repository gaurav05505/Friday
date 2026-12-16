import { RotateCcw, ShieldAlert, ShieldCheck } from 'lucide-react';
import type { FridaySettings } from '../types/friday';
import { GlassCard } from '../components/ui/GlassCard';
import { MagneticButton } from '../components/ui/MagneticButton';

interface SettingsViewProps {
  settings: FridaySettings;
  emergencyStopped: boolean;
  onUpdate: (patch: Partial<FridaySettings>) => void;
  onResetEmergencyStop: () => void;
  onReplayBoot: () => void;
}

export const SettingsView = ({
  settings,
  emergencyStopped,
  onUpdate,
  onResetEmergencyStop,
  onReplayBoot,
}: SettingsViewProps) => {
  const toggles: Array<{
    key: keyof FridaySettings;
    title: string;
    description: string;
  }> = [
    {
      key: 'computerControlEnabled',
      title: 'Windows computer control',
      description:
        'Enforced on the backend: allows FRIDAY to launch registered apps, control mouse/keyboard, and capture desktop screenshots.',
    },
    {
      key: 'autoOpenWebsites',
      title: 'Auto-open website commands',
      description: 'Automatically calls window.open() when executing web commands like YouTube or Search.',
    },
    {
      key: 'speakReplies',
      title: 'Spoken AI replies (TTS)',
      description: 'Speaks streamed AI answers, command confirmations, app launches, and error notices.',
    },
    {
      key: 'continuousVoice',
      title: 'Hands-free continuous listening',
      description: 'Automatically resumes microphone listening after FRIDAY finishes speaking a reply.',
    },
    {
      key: 'ambientParticles',
      title: 'Ambient gold dust particles',
      description: 'Subtle floating background particles (automatically disabled if prefers-reduced-motion is active).',
    },
  ];

  return (
    <div className="space-y-6 py-2 max-w-3xl">
      <div>
        <p className="font-mono-tech text-[11px] uppercase tracking-[0.22em] text-[#FFB020]">
          Preferences &amp; Safety
        </p>
        <h1 className="font-display text-2xl font-semibold text-[#F4EFE6] mt-1">
          FRIDAY Configuration
        </h1>
        <p className="text-sm text-[#8C867A] mt-1">
          UI preferences are stored in <code className="text-[#FFE2A8]">localStorage</code>; computer-control permissions are enforced on the Node backend.
        </p>
      </div>

      {emergencyStopped && (
        <GlassCard className="p-5 border-[#FF4D2E]/50 bg-[#150B09]/70 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <ShieldAlert size={20} className="text-[#FF4D2E] shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-[#F4EFE6]">Emergency Stop Active</p>
              <p className="text-xs text-[#8C867A] mt-0.5">
                All mouse, keyboard, screenshot, and application-launch tools are locked until re-armed.
              </p>
            </div>
          </div>
          <MagneticButton
            type="button"
            onClick={onResetEmergencyStop}
            className="inline-flex items-center gap-2 rounded-2xl border border-[#FFB020]/50 bg-[#FFB020]/20 hover:bg-[#FFB020]/30 px-4 py-2 text-xs font-medium text-[#FFE2A8]"
          >
            <ShieldCheck size={14} />
            <span>Re-Arm Control</span>
          </MagneticButton>
        </GlassCard>
      )}

      <GlassCard className="p-6 space-y-5">
        {toggles.map((item) => {
          const enabled = settings[item.key];
          return (
            <div
              key={item.key}
              className="flex items-center justify-between gap-4 border-b border-[rgba(255,200,120,0.08)] pb-4 last:border-none last:pb-0"
            >
              <div>
                <p className="text-sm font-medium text-[#F4EFE6]">{item.title}</p>
                <p className="text-xs text-[#8C867A] mt-0.5">{item.description}</p>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={enabled}
                onClick={() => onUpdate({ [item.key]: !enabled })}
                className={`relative h-7 w-12 shrink-0 rounded-full border transition-colors cursor-pointer ${
                  enabled
                    ? 'border-[#FFB020] bg-[#FFB020]/30'
                    : 'border-[rgba(255,200,120,0.18)] bg-white/[0.04]'
                }`}
              >
                <span
                  className={`block h-5 w-5 rounded-full transition-transform ${
                    enabled
                      ? 'translate-x-6 bg-[#FFB020] shadow-[0_0_10px_#FFB020]'
                      : 'translate-x-1 bg-[#8C867A]'
                  }`}
                />
              </button>
            </div>
          );
        })}
      </GlassCard>

      <GlassCard className="p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-[#F4EFE6]">Boot Ignition Sequence</p>
          <p className="text-xs text-[#8C867A] mt-0.5">
            Preview the launch fade-in, gold light sweep, and greeting typewriter animation.
          </p>
        </div>

        <MagneticButton
          type="button"
          onClick={onReplayBoot}
          className="inline-flex items-center gap-2 rounded-2xl border border-[#FFB020]/40 bg-[#FFB020]/15 hover:bg-[#FFB020]/25 px-4 py-2 text-xs font-medium text-[#FFE2A8]"
        >
          <RotateCcw size={14} />
          <span>Replay Boot</span>
        </MagneticButton>
      </GlassCard>
    </div>
  );
};
