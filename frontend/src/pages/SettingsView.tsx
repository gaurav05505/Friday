import { useEffect, useState } from 'react';
import {
  Keyboard,
  Monitor,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import type { FridayDesktopState, FridaySettings } from '../types/friday';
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
  const [desktopState, setDesktopState] = useState<FridayDesktopState | null>(null);
  const [toggleShortcut, setToggleShortcut] = useState('CommandOrControl+Space');
  const [voiceShortcut, setVoiceShortcut] = useState('CommandOrControl+Shift+Space');
  const [desktopBusy, setDesktopBusy] = useState(false);

  useEffect(() => {
    const bridge = window.fridayDesktop;
    if (!bridge) return;
    bridge.getState().then((s) => {
      setDesktopState(s);
      setToggleShortcut(s.shortcuts.toggleOverlay);
      setVoiceShortcut(s.shortcuts.activateVoice);
    });
    return bridge.onStateChange((s) => {
      setDesktopState(s);
      setToggleShortcut(s.shortcuts.toggleOverlay);
      setVoiceShortcut(s.shortcuts.activateVoice);
    });
  }, []);

  const updateDesktop = async (
    patch: Parameters<NonNullable<typeof window.fridayDesktop>['updateSettings']>[0]
  ) => {
    if (!window.fridayDesktop || desktopBusy) return;
    setDesktopBusy(true);
    try {
      const next = await window.fridayDesktop.updateSettings(patch);
      setDesktopState(next);
    } finally {
      setDesktopBusy(false);
    }
  };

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

      {desktopState && (
        <GlassCard className="p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[rgba(255,200,120,0.08)] pb-4">
            <div className="flex items-center gap-2.5">
              <Monitor size={18} className="text-[#FFB020]" />
              <div>
                <p className="text-sm font-semibold text-[#F4EFE6]">
                  Windows Desktop Overlay (v{desktopState.appVersion})
                </p>
                <p className="text-xs text-[#8C867A]">
                  Backend: <span className="text-[#FFE2A8]">{desktopState.backend.status}</span> on
                  port {desktopState.backend.port}
                  {desktopState.backend.pid ? ` · PID ${desktopState.backend.pid}` : ''}
                </p>
              </div>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={desktopBusy}
                onClick={() => void window.fridayDesktop?.resetOverlayPosition()}
                className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs text-[#FFE2A8] hover:bg-white/[0.08] cursor-pointer"
              >
                Reset Orb Position
              </button>
              <button
                type="button"
                disabled={desktopBusy}
                onClick={() => void window.fridayDesktop?.restartBackend()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#FFB020]/30 bg-[#FFB020]/10 px-3 py-1.5 text-xs text-[#FFE2A8] hover:bg-[#FFB020]/20 cursor-pointer"
              >
                <RefreshCw size={12} />
                <span>Restart Backend</span>
              </button>
            </div>
          </div>

          {[
            {
              key: 'assistantEnabled' as const,
              title: 'Enable persistent desktop assistant',
              description: 'Keeps the floating CoreOrb and global Windows shortcuts active.',
              value: desktopState.assistantEnabled,
            },
            {
              key: 'overlayVisible' as const,
              title: 'Show floating orb on desktop',
              description: 'Displays the compact CoreOrb above other Windows applications.',
              value: desktopState.overlayVisible,
            },
            {
              key: 'launchOnStartup' as const,
              title: 'Launch FRIDAY on Windows startup',
              description: 'Starts FRIDAY minimized to the system tray when you sign in (opt-in only).',
              value: desktopState.launchOnStartup,
            },
          ].map((item) => (
            <div
              key={item.key}
              className="flex items-center justify-between gap-4 border-b border-[rgba(255,200,120,0.08)] pb-4"
            >
              <div>
                <p className="text-sm font-medium text-[#F4EFE6]">{item.title}</p>
                <p className="text-xs text-[#8C867A] mt-0.5">{item.description}</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={item.value}
                disabled={desktopBusy}
                onClick={() => void updateDesktop({ [item.key]: !item.value })}
                className={`relative h-7 w-12 shrink-0 rounded-full border transition-colors cursor-pointer ${
                  item.value
                    ? 'border-[#FFB020] bg-[#FFB020]/30'
                    : 'border-[rgba(255,200,120,0.18)] bg-white/[0.04]'
                }`}
              >
                <span
                  className={`block h-5 w-5 rounded-full transition-transform ${
                    item.value
                      ? 'translate-x-6 bg-[#FFB020] shadow-[0_0_10px_#FFB020]'
                      : 'translate-x-1 bg-[#8C867A]'
                  }`}
                />
              </button>
            </div>
          ))}

          <div className="space-y-3 pt-1">
            <div className="flex items-center gap-2 text-xs font-medium text-[#FFE2A8]">
              <Keyboard size={14} />
              <span>Global Windows Shortcuts</span>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-[11px] text-[#8C867A] mb-1">
                  Toggle Command Panel
                </label>
                <input
                  type="text"
                  value={toggleShortcut}
                  onChange={(e) => setToggleShortcut(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-black/35 px-3 py-2 font-mono-tech text-xs text-[#F4EFE6] outline-none focus:border-[#FFB020]/60"
                />
                <p
                  className={`mt-1 text-[10px] ${
                    desktopState.shortcutStatus.toggleOverlay.ok
                      ? 'text-emerald-400'
                      : 'text-[#FF9B83]'
                  }`}
                >
                  {desktopState.shortcutStatus.toggleOverlay.ok
                    ? 'Registered globally'
                    : desktopState.shortcutStatus.toggleOverlay.error || 'Not registered'}
                </p>
              </div>
              <div>
                <label className="block text-[11px] text-[#8C867A] mb-1">
                  Activate Voice Input
                </label>
                <input
                  type="text"
                  value={voiceShortcut}
                  onChange={(e) => setVoiceShortcut(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-black/35 px-3 py-2 font-mono-tech text-xs text-[#F4EFE6] outline-none focus:border-[#FFB020]/60"
                />
                <p
                  className={`mt-1 text-[10px] ${
                    desktopState.shortcutStatus.activateVoice.ok
                      ? 'text-emerald-400'
                      : 'text-[#FF9B83]'
                  }`}
                >
                  {desktopState.shortcutStatus.activateVoice.ok
                    ? 'Registered globally'
                    : desktopState.shortcutStatus.activateVoice.error || 'Not registered'}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={desktopBusy}
                onClick={() =>
                  void updateDesktop({
                    shortcuts: {
                      toggleOverlay: toggleShortcut,
                      activateVoice: voiceShortcut,
                    },
                  })
                }
                className="rounded-xl bg-[#FFB020] px-4 py-1.5 text-xs font-semibold text-black hover:bg-[#FFE2A8] cursor-pointer"
              >
                Save Shortcuts
              </button>
              <button
                type="button"
                disabled={desktopBusy}
                onClick={() =>
                  void updateDesktop({
                    shortcuts: {
                      toggleOverlay: 'CommandOrControl+Space',
                      activateVoice: 'CommandOrControl+Shift+Space',
                    },
                  })
                }
                className="rounded-xl border border-white/10 px-3 py-1.5 text-xs text-[#8C867A] hover:text-white cursor-pointer"
              >
                Reset Defaults
              </button>
            </div>
          </div>
        </GlassCard>
      )}
    </div>
  );
};
