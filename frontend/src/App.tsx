import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import {
  Activity,
  History,
  Home,
  MessageSquareText,
  Mic,
  Settings,
  Terminal,
} from 'lucide-react';
import type {
  AppHistoryEntry,
  CoreState,
  FridaySettings,
  NavSection,
  SystemSnapshot,
  ToastNotice,
  TranscriptEntry,
} from './types/friday';
import { FRIDAY_TOKENS } from './styles/tokens';
import { aiService } from './services/aiService';
import { commandService } from './services/commandService';
import { speechService } from './services/speechService';
import { storageService } from './services/storageService';
import { systemService } from './services/systemService';
import { AmbientBackdrop } from './components/ui/AmbientBackdrop';
import { Sidebar } from './components/layout/Sidebar';
import { StatusBar } from './components/layout/StatusBar';
import { HomeView } from './pages/HomeView';
import { CommandView } from './pages/CommandView';
import { VoiceView } from './pages/VoiceView';
import { ChatLogView } from './pages/ChatLogView';
import { AppHistoryView } from './pages/AppHistoryView';
import { SystemView } from './pages/SystemView';
import { SettingsView } from './pages/SettingsView';

const MOBILE_NAV: Array<{ id: NavSection; label: string; icon: typeof Home }> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'command', label: 'Cmd', icon: Terminal },
  { id: 'voice', label: 'Voice', icon: Mic },
  { id: 'chat', label: 'Log', icon: MessageSquareText },
  { id: 'history', label: 'Apps', icon: History },
  { id: 'system', label: 'Sys', icon: Activity },
  { id: 'settings', label: 'Prefs', icon: Settings },
];

const formatClock = (d: Date) =>
  d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

const formatDate = (d: Date) =>
  d.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' });

function makeId(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export const App = () => {
  const [activeNav, setActiveNav] = useState<NavSection>('home');
  const [coreState, setCoreState] = useState<CoreState>('idle');
  const [isBooting, setIsBooting] = useState(true);
  const [bootCurtain, setBootCurtain] = useState(true);

  const [inputValue, setInputValue] = useState('');
  const [transcript, setTranscript] = useState<TranscriptEntry[]>(() =>
    storageService.loadTranscript()
  );
  const [appHistory, setAppHistory] = useState<AppHistoryEntry[]>(() =>
    storageService.loadAppHistory()
  );
  const [settings, setSettings] = useState<FridaySettings>(() =>
    storageService.loadSettings()
  );

  const [now, setNow] = useState(() => new Date());
  const [, setUptimeSeconds] = useState(0);
  const [systemStats, setSystemStats] = useState<SystemSnapshot>({
    isMockRam: true,
    ramUsedGb: 11.4,
    ramTotalGb: 32,
    ramPercent: 36,
    cpuPercent: 22,
    cpuCores: 8,
    batteryPercent: 86,
    batteryCharging: true,
    uptimeMinutes: 0,
    browserPlatform: 'Desktop Web',
  });

  const [toasts, setToasts] = useState<ToastNotice[]>([]);
  const speechSupported = speechService.isRecognitionSupported();

  const pushToast = useCallback(
    (title: string, subtitle?: string, tone: 'gold' | 'ember' = 'gold') => {
      const id = makeId('toast');
      setToasts((prev) => [...prev.slice(-2), { id, title, subtitle, tone }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3600);
    },
    []
  );

  // Boot sequence timers (curtain & sweep state start true on initial mount)
  const scheduleBootTimers = useCallback((announceGreeting: boolean) => {
    const curtainTimer = setTimeout(() => setBootCurtain(false), 320);
    const sweepTimer = setTimeout(() => setIsBooting(false), 1450);

    if (announceGreeting) {
      const greetingTimer = setTimeout(() => {
        const ts = formatClock(new Date());
        setTranscript((prev) => {
          const next: TranscriptEntry[] = [
            {
              id: makeId('msg'),
              role: 'assistant',
              text: 'Good evening. FRIDAY online.',
              timestamp: ts,
              isoTime: new Date().toISOString(),
            },
            ...prev,
          ];
          storageService.saveTranscript(next);
          return next;
        });
      }, 650);

      return () => {
        clearTimeout(curtainTimer);
        clearTimeout(sweepTimer);
        clearTimeout(greetingTimer);
      };
    }

    return () => {
      clearTimeout(curtainTimer);
      clearTimeout(sweepTimer);
    };
  }, []);

  const replayBootSequence = useCallback(() => {
    setBootCurtain(true);
    setIsBooting(true);
    scheduleBootTimers(true);
  }, [scheduleBootTimers]);

  useEffect(() => {
    const hasHistory = storageService.loadTranscript().length > 0;
    return scheduleBootTimers(!hasHistory);
  }, [scheduleBootTimers]);

  // Live clock + periodic system stats polling
  useEffect(() => {
    let active = true;
    const refreshStats = async (seconds: number) => {
      const snap = await systemService.getSnapshot(seconds);
      if (active) setSystemStats(snap);
    };
    refreshStats(0);

    const timer = setInterval(() => {
      setNow(new Date());
      setUptimeSeconds((prev) => {
        const next = prev + 1;
        if (next % 4 === 0) {
          refreshStats(next);
        }
        return next;
      });
    }, 1000);

    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  const appendTranscript = useCallback((entry: Omit<TranscriptEntry, 'id' | 'timestamp' | 'isoTime'>) => {
    const full: TranscriptEntry = {
      ...entry,
      id: makeId('msg'),
      timestamp: formatClock(new Date()),
      isoTime: new Date().toISOString(),
    };
    setTranscript((prev) => {
      const next = [full, ...prev];
      storageService.saveTranscript(next);
      return next;
    });
  }, []);

  const speakOutput = useCallback(
    (text: string) => {
      if (!settings.speakReplies) {
        setCoreState('speaking');
        setTimeout(() => {
          setCoreState((curr) => (curr === 'speaking' ? 'idle' : curr));
        }, 1600);
        return;
      }

      setCoreState('speaking');
      speechService.speak(text, () => {
        setCoreState((curr) => (curr === 'speaking' ? 'idle' : curr));
      });
    },
    [settings.speakReplies]
  );

  const handleExecuteCommand = useCallback(
    async (rawText: string) => {
      const trimmed = rawText.trim();
      if (!trimmed) return;

      setInputValue('');
      appendTranscript({ role: 'user', text: trimmed });
      setCoreState('thinking');

      try {
        const result = await commandService.executeCommand(trimmed, {
          autoOpenWebsites: settings.autoOpenWebsites,
        });

        let replyText = result.reply;

        if (result.handled) {
          if (
            result.targetName &&
            (result.kind === 'website' || result.kind === 'desktop_sim')
          ) {
            const record: AppHistoryEntry = {
              id: makeId('app'),
              name: result.targetName,
              command: trimmed,
              kind: result.kind,
              url: result.url,
              iconKey: result.iconKey || 'globe',
              openedAt: formatClock(new Date()),
              isoTime: new Date().toISOString(),
            };
            setAppHistory((prev) => {
              const next = [record, ...prev];
              storageService.saveAppHistory(next);
              return next;
            });
          }

          if (result.toastMessage) {
            pushToast(result.toastMessage, 'Frontend simulation active', 'gold');
          }
        } else {
          const recentHistory = transcript
            .slice(0, 6)
            .reverse()
            .map((entry) => ({
              role: entry.role,
              content: entry.text,
            }));
          replyText = await aiService.generateReply(trimmed, recentHistory);
        }

        appendTranscript({
          role: 'assistant',
          text: replyText,
          commandKind: result.kind,
          url: result.url,
        });

        speakOutput(replyText);
      } catch (err) {
        const errorMessage =
          err instanceof Error
            ? `Command failed: ${err.message}`
            : 'An unexpected error occurred while running that command.';

        appendTranscript({
          role: 'assistant',
          text: errorMessage,
        });
        pushToast('Command Error', errorMessage, 'ember');
        speakOutput(errorMessage);
      }
    },
    [appendTranscript, pushToast, settings.autoOpenWebsites, speakOutput, transcript]
  );

  const handleToggleVoice = useCallback(() => {
    if (coreState === 'listening') {
      speechService.stopListening();
      setCoreState('idle');
      return;
    }

    if (!speechSupported) {
      const msg =
        'Voice input is unsupported in this browser. Try Chrome or Edge, or type your command.';
      pushToast('Voice input unsupported', msg, 'ember');
      speakOutput(msg);
      return;
    }

    speechService.stopSpeaking();
    setCoreState('listening');
    speechService.startListening({
      onTranscript: (spoken) => {
        setCoreState('idle');
        handleExecuteCommand(spoken);
      },
      onError: (message) => {
        pushToast('Voice Input Notice', message, 'ember');
        speakOutput(message);
      },
      onEnd: () => {
        setCoreState((curr) => (curr === 'listening' ? 'idle' : curr));
      },
    });
  }, [coreState, handleExecuteCommand, pushToast, speakOutput, speechSupported]);

  // Global Space hotkey to toggle listening when not typing
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'BUTTON') return;
      if (e.code === 'Space') {
        e.preventDefault();
        handleToggleVoice();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleToggleVoice]);

  const handleReopenApp = useCallback(
    (item: AppHistoryEntry) => {
      try {
        const outcome = commandService.reopenEntry(item);
        const spokenLine = `Reopening ${item.name}.`;
        if (outcome.toastMessage) {
          pushToast(outcome.toastMessage, 'Simulated desktop action', 'gold');
        } else {
          pushToast(`Reopened ${item.name}`, item.url, 'gold');
        }
        speakOutput(spokenLine);
      } catch {
        const errMsg = `Unable to reopen ${item.name}.`;
        pushToast('Launch Error', errMsg, 'ember');
        speakOutput(errMsg);
      }
    },
    [pushToast, speakOutput]
  );

  const handleClearChat = useCallback(() => {
    storageService.clearTranscript();
    setTranscript([]);
    pushToast('Transcript cleared', 'Local log reset', 'gold');
  }, [pushToast]);

  const handleClearHistory = useCallback(() => {
    storageService.clearAppHistory();
    setAppHistory([]);
    pushToast('App history cleared', 'Local timeline reset', 'gold');
  }, [pushToast]);

  const handleUpdateSettings = useCallback((patch: Partial<FridaySettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      storageService.saveSettings(next);
      return next;
    });
  }, []);

  const clock = formatClock(now);
  const dateLabel = formatDate(now);

  return (
    <MotionConfig reducedMotion="user">
      <div className="relative min-h-screen lg:h-screen w-full bg-[#07080A] text-[#F4EFE6] overflow-x-hidden lg:overflow-hidden flex flex-col">
        <AmbientBackdrop showParticles={settings.ambientParticles} />

        {/* Boot black fade curtain */}
        <AnimatePresence>
          {bootCurtain && (
            <motion.div
              initial={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.7, ease: FRIDAY_TOKENS.motion.easeSmooth }}
              className="pointer-events-none fixed inset-0 z-50 bg-black"
            />
          )}
        </AnimatePresence>

        {/* Floating Toast Stack */}
        <div className="fixed top-5 right-5 z-40 flex flex-col gap-2.5 max-w-xs w-full pointer-events-none">
          <AnimatePresence>
            {toasts.map((toast) => (
              <motion.div
                key={toast.id}
                initial={{ opacity: 0, y: -12, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -10, scale: 0.96 }}
                transition={FRIDAY_TOKENS.motion.springSnappy}
                className={`pointer-events-auto rounded-2xl border backdrop-blur-2xl px-4 py-3 shadow-[0_14px_40px_rgba(0,0,0,0.6)] ${
                  toast.tone === 'ember'
                    ? 'border-[#FF4D2E]/45 bg-[#150B09]/90'
                    : 'border-[#FFB020]/40 bg-[#110F0B]/90'
                }`}
              >
                <p className="text-xs font-semibold text-[#F4EFE6]">{toast.title}</p>
                {toast.subtitle && (
                  <p className="font-mono-tech text-[10px] text-[#8C867A] mt-0.5 truncate">
                    {toast.subtitle}
                  </p>
                )}
              </motion.div>
            ))}
          </AnimatePresence>
        </div>

        {/* Main Shell Container */}
        <div className="relative z-10 flex-1 w-full max-w-[1680px] mx-auto px-4 sm:px-6 lg:px-8 py-3 sm:py-4 lg:py-5 flex flex-col gap-3 lg:gap-4 min-h-screen lg:h-screen lg:min-h-0">
          {/* Mobile Navigation Bar */}
          <nav className="flex md:hidden items-center justify-between gap-1 overflow-x-auto rounded-2xl bg-white/[0.04] backdrop-blur-2xl border border-[rgba(255,200,120,0.12)] p-1.5">
            {MOBILE_NAV.map((item) => {
              const Icon = item.icon;
              const isActive = activeNav === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveNav(item.id)}
                  className={`flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium shrink-0 transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-gradient-to-r from-[#FFB020] to-[#FFE2A8] text-[#07080A] font-semibold'
                      : 'text-[#8C867A] hover:text-[#F4EFE6]'
                  }`}
                >
                  <Icon size={14} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Desktop Workspace Row: Sidebar + Active Page */}
          <div className="flex-1 flex gap-4 xl:gap-6 min-h-0">
            <Sidebar active={activeNav} onSelect={setActiveNav} />

            <main
              className={`flex-1 min-w-0 min-h-0 flex flex-col ${
                activeNav === 'home'
                  ? 'lg:overflow-hidden'
                  : 'lg:overflow-y-auto friday-scroll pr-1'
              }`}
            >
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeNav}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.24, ease: FRIDAY_TOKENS.motion.easeSmooth }}
                  className={activeNav === 'home' ? 'w-full h-full min-h-0' : 'w-full'}
                >
                  {activeNav === 'home' && (
                    <HomeView
                      coreState={coreState}
                      isBooting={isBooting}
                      inputValue={inputValue}
                      onInputChange={setInputValue}
                      onExecuteCommand={handleExecuteCommand}
                      onToggleVoice={handleToggleVoice}
                      speechSupported={speechSupported}
                      transcript={transcript}
                      appHistory={appHistory}
                      onReopenApp={handleReopenApp}
                      systemStats={systemStats}
                      clock={clock}
                      dateLabel={dateLabel}
                      onNavigate={setActiveNav}
                    />
                  )}

                  {activeNav === 'command' && (
                    <CommandView
                      inputValue={inputValue}
                      onInputChange={setInputValue}
                      onExecuteCommand={handleExecuteCommand}
                      onToggleVoice={handleToggleVoice}
                      coreState={coreState}
                      speechSupported={speechSupported}
                    />
                  )}

                  {activeNav === 'voice' && (
                    <VoiceView
                      coreState={coreState}
                      onToggleVoice={handleToggleVoice}
                      speechSupported={speechSupported}
                      speakReplies={settings.speakReplies}
                      onToggleSpeakReplies={() =>
                        handleUpdateSettings({ speakReplies: !settings.speakReplies })
                      }
                      latestTranscript={transcript[0]}
                    />
                  )}

                  {activeNav === 'chat' && (
                    <ChatLogView entries={transcript} onClear={handleClearChat} />
                  )}

                  {activeNav === 'history' && (
                    <AppHistoryView
                      items={appHistory}
                      onReopen={handleReopenApp}
                      onClear={handleClearHistory}
                    />
                  )}

                  {activeNav === 'system' && (
                    <SystemView
                      clock={clock}
                      dateLabel={dateLabel}
                      stats={systemStats}
                    />
                  )}

                  {activeNav === 'settings' && (
                    <SettingsView
                      settings={settings}
                      onUpdate={handleUpdateSettings}
                      onReplayBoot={replayBootSequence}
                    />
                  )}
                </motion.div>
              </AnimatePresence>
            </main>
          </div>

          <StatusBar coreState={coreState} speechSupported={speechSupported} />
        </div>
      </div>
    </MotionConfig>
  );
};

export default App;
