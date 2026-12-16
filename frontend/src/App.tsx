import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import {
  Activity,
  Eye,
  History,
  Home,
  MessageSquareText,
  Mic,
  Settings,
  Terminal,
} from 'lucide-react';
import type {
  AppHistoryEntry,
  AppIconKey,
  AgentTaskEvent,
  AgentTaskSnapshot,
  CoreState,
  FridaySettings,
  NavSection,
  PendingConfirmation,
  SystemSnapshot,
  ToastNotice,
  TranscriptEntry,
} from './types/friday';
import { FRIDAY_TOKENS } from './styles/tokens';
import { aiService } from './services/aiService';
import { agentService } from './services/agentService';
import { commandService } from './services/commandService';
import { computerService } from './services/computerService';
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
import { VisionView } from './pages/VisionView';
import { SettingsView } from './pages/SettingsView';

const MOBILE_NAV: Array<{ id: NavSection; label: string; icon: typeof Home }> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'command', label: 'Cmd', icon: Terminal },
  { id: 'voice', label: 'Voice', icon: Mic },
  { id: 'vision', label: 'Vision', icon: Eye },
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

function resolveAppIconKey(appId?: string): AppIconKey {
  switch (appId) {
    case 'notepad':
      return 'notepad';
    case 'calculator':
      return 'calculator';
    case 'explorer':
      return 'explorer';
    case 'vscode':
      return 'vscode';
    case 'chrome':
      return 'chrome';
    case 'terminal':
      return 'terminal';
    default:
      return 'globe';
  }
}

function formatToolLabel(tool: string, args?: Record<string, unknown>): string {
  switch (tool) {
    case 'open_app':
      return `Opening ${String(args?.app || args?.targetPath || 'app')}`;
    case 'open_url':
      return `Opening ${String(args?.title || args?.url || 'website')}`;
    case 'mouse_move':
      return 'Moving mouse';
    case 'mouse_click':
      return 'Clicking mouse';
    case 'mouse_scroll':
      return 'Scrolling';
    case 'keyboard_type':
      return 'Typing text';
    case 'keyboard_press':
      return 'Pressing shortcut';
    case 'take_screenshot':
      return 'Capturing screen';
    case 'describe_screen':
      return 'Describing screen';
    case 'analyze_screen':
      return 'Analyzing screen';
    case 'locate_element':
      return `Locating ${String(args?.query || 'element')}`;
    case 'click_element':
      return `Clicking ${String(args?.query || 'element')}`;
    case 'type_into_element':
      return `Typing into ${String(args?.query || 'element')}`;
    default:
      return 'Controlling PC';
  }
}

const VISION_TOOLS = new Set([
  'describe_screen',
  'analyze_screen',
  'locate_element',
  'click_element',
  'type_into_element',
]);

function isAutonomousRequest(text: string) {
  return /\b(and then|then|after that|research|read the|summari[sz]e|open .+ and|search .+ and)\b/i.test(text);
}

function enqueueSpeechSentences(text: string, onQueueIdle: () => void) {
  const sentences = text.match(/[^.!?]+(?:[.!?]+|$)/g)?.map((part) => part.trim()).filter(Boolean) || [text];
  sentences.forEach((sentence, index) => speechService.enqueueSpeech(sentence, index === sentences.length - 1 ? onQueueIdle : undefined));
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
  const [interimTranscript, setInterimTranscript] = useState('');
  const [activeToolLabel, setActiveToolLabel] = useState<string | null>(null);
  const [analyzingScreen, setAnalyzingScreen] = useState(false);
  const [detectedApp, setDetectedApp] = useState<string | null>(null);
  const [emergencyStopped, setEmergencyStopped] = useState(false);
  const [pendingConfirmation, setPendingConfirmation] =
    useState<PendingConfirmation | null>(null);
  const [agentTask, setAgentTask] = useState<AgentTaskSnapshot | null>(null);
  const agentTaskIdRef = useRef<string | null>(null);
  const agentOriginalRequestRef = useRef('');
  const finishedAgentTaskRef = useRef<string | null>(null);
  const agentReconnectStartedRef = useRef(false);
  const agentEventHandlerRef = useRef<(event: AgentTaskEvent) => void>(() => {});
  const speechSupported = speechService.isRecognitionSupported();
  const pendingGreetingRef = useRef<string | null>(null);
  const continuousVoiceRef = useRef(settings.continuousVoice);
  const startVoiceRef = useRef<() => void>(() => {});

  useEffect(() => {
    continuousVoiceRef.current = settings.continuousVoice;
  }, [settings.continuousVoice]);

  // Sync computer-control permission & E-stop state with backend on startup
  useEffect(() => {
    computerService
      .setConfig({ enabled: settings.computerControlEnabled })
      .then((res) => {
        if (typeof res.emergencyStopped === 'boolean') {
          setEmergencyStopped(res.emergencyStopped);
        }
      })
      .catch(() => {
        // Backend may not be running yet; status syncs on next toggle/action
      });
  }, [settings.computerControlEnabled]);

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
  const scheduleBootTimers = useCallback(
    (announceGreeting: boolean) => {
      const curtainTimer = setTimeout(() => setBootCurtain(false), 320);
      const sweepTimer = setTimeout(() => setIsBooting(false), 1450);

      if (announceGreeting) {
        const greeting = 'Hello sir. FRIDAY online.';
        const greetingTimer = setTimeout(() => {
          const ts = formatClock(new Date());
          setTranscript((prev) => {
            // Guard against React StrictMode double-invocation duplicating the boot greeting
            if (
              prev[0]?.text === greeting &&
              Date.now() - Date.parse(prev[0].isoTime) < 3000
            ) {
              return prev;
            }
            const next: TranscriptEntry[] = [
              {
                id: makeId('msg'),
                role: 'assistant',
                text: greeting,
                timestamp: ts,
                isoTime: new Date().toISOString(),
              },
              ...prev,
            ];
            storageService.saveTranscript(next);
            return next;
          });

          if (settings.speakReplies) {
            setCoreState('speaking');
            speechService.speak(
              greeting,
              () => {
                setCoreState((curr) => (curr === 'speaking' ? 'idle' : curr));
              },
              () => {
                pendingGreetingRef.current = greeting;
              }
            );
          }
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
    },
    [settings.speakReplies]
  );

  const replayBootSequence = useCallback(() => {
    setBootCurtain(true);
    setIsBooting(true);
    scheduleBootTimers(true);
  }, [scheduleBootTimers]);

  useEffect(() => {
    return scheduleBootTimers(true);
    // Run boot greeting once on app open
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // If browser blocked autoplay on load, speak the welcome greeting on first interaction
  useEffect(() => {
    const speakPendingGreeting = () => {
      const pending = pendingGreetingRef.current;
      if (!pending) return;
      pendingGreetingRef.current = null;
      setCoreState('speaking');
      speechService.speak(pending, () => {
        setCoreState((curr) => (curr === 'speaking' ? 'idle' : curr));
      });
    };

    window.addEventListener('pointerdown', speakPendingGreeting, { once: true });
    window.addEventListener('keydown', speakPendingGreeting, { once: true });
    return () => {
      window.removeEventListener('pointerdown', speakPendingGreeting);
      window.removeEventListener('keydown', speakPendingGreeting);
    };
  }, []);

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

  const handleUpdateSettings = useCallback(
    (patch: Partial<FridaySettings>) => {
      setSettings((prev) => {
        const next = { ...prev, ...patch };
        storageService.saveSettings(next);
        return next;
      });
      if (typeof patch.computerControlEnabled === 'boolean') {
        computerService
          .setConfig({ enabled: patch.computerControlEnabled })
          .then((res) => {
            setEmergencyStopped(res.emergencyStopped);
            pushToast(
              patch.computerControlEnabled
                ? 'Computer control enabled'
                : 'Computer control disabled',
              'Enforced on local backend',
              patch.computerControlEnabled ? 'gold' : 'ember'
            );
          })
          .catch(() => {});
      }
    },
    [pushToast]
  );

  const handleEmergencyStop = useCallback(async () => {
    speechService.stopSpeaking();
    speechService.stopListening();
    setInterimTranscript('');
    setActiveToolLabel(null);
    setAnalyzingScreen(false);
    setPendingConfirmation(null);
    setCoreState('idle');
    setEmergencyStopped(true);

    try {
      await computerService.emergencyStop();
    } catch {
      // Backend might be offline; local state still halts
    }
    pushToast(
      'Emergency Stop Activated',
      'All PC control operations halted',
      'ember'
    );
  }, [pushToast]);

  const handleResetEmergencyStop = useCallback(async () => {
    try {
      const res = await computerService.setConfig({ emergencyStopped: false });
      setEmergencyStopped(res.emergencyStopped);
      pushToast('Computer control re-armed', 'Ready for directives', 'gold');
    } catch {
      pushToast('Backend offline', 'Could not reach backend to re-arm.', 'ember');
    }
  }, [pushToast]);

  const finishSpeakingState = useCallback(() => {
    setCoreState((curr) => (curr === 'speaking' ? 'idle' : curr));
    if (continuousVoiceRef.current) {
      setTimeout(() => {
        if (continuousVoiceRef.current) {
          startVoiceRef.current();
        }
      }, 260);
    }
  }, []);

  const speakOutput = useCallback(
    (text: string, forceSilent = false) => {
      pendingGreetingRef.current = null;
      speechService.stopListening();
      setInterimTranscript('');

      if (forceSilent || !settings.speakReplies) {
        setCoreState('speaking');
        setTimeout(() => {
          finishSpeakingState();
        }, 1400);
        return;
      }

      setCoreState('speaking');
      speechService.speak(text, finishSpeakingState);
    },
    [finishSpeakingState, settings.speakReplies]
  );

  const handleStopSpeaking = useCallback(() => {
    speechService.stopSpeaking();
    setCoreState('idle');
  }, []);

  const handleReopenApp = useCallback(
    async (item: AppHistoryEntry) => {
      try {
        const outcome = await commandService.reopenEntry(item);
        if (!outcome.ok) {
          const errMsg = outcome.error || `Unable to reopen ${item.name}.`;
          pushToast('Launch Failed', errMsg, 'ember');
          speakOutput(errMsg);
          return;
        }
        const spokenLine = `Reopening ${item.name}.`;
        if (outcome.toastMessage) {
          pushToast(outcome.toastMessage, 'Windows application launched', 'gold');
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

  const handleConfirmPending = useCallback(async () => {
    if (!pendingConfirmation) return;
    const token = pendingConfirmation.token;
    setPendingConfirmation(null);
    setCoreState('thinking');
    setActiveToolLabel('Executing confirmed action');

    try {
      const res = await computerService.confirmAction(token);
      setActiveToolLabel(null);
      const msg = res.message || 'Confirmed action executed.';
      appendTranscript({ role: 'assistant', text: msg, commandKind: 'desktop_app' });
      pushToast('Confirmed Action Executed', msg, 'gold');
      speakOutput(msg);
    } catch (err) {
      setActiveToolLabel(null);
      const errMsg = err instanceof Error ? err.message : 'Confirmation failed.';
      appendTranscript({ role: 'assistant', text: errMsg });
      pushToast('Action Blocked', errMsg, 'ember');
      speakOutput(errMsg);
    }
  }, [appendTranscript, pendingConfirmation, pushToast, speakOutput]);

  const handleCancelPending = useCallback(() => {
    if (!pendingConfirmation) return;
    setPendingConfirmation(null);
    const msg = 'Sensitive action cancelled.';
    appendTranscript({ role: 'assistant', text: msg });
    speakOutput(msg);
  }, [appendTranscript, pendingConfirmation, speakOutput]);

  const handleAgentEvent = useCallback((event: AgentTaskEvent) => {
    agentTaskIdRef.current = event.taskId;
    if (event.type === 'task_started' && typeof event.request === 'string') agentOriginalRequestRef.current = event.request;
    if (event.type === 'tool_completed' && event.result && typeof event.result === 'object') {
      const result = event.result as {
        appId?: string;
        appName?: string;
        url?: string;
        title?: string;
        activeApplication?: string;
      };
      if (result.activeApplication) setDetectedApp(result.activeApplication);
      if (event.tool === 'open_app' && result.appName) {
        const record: AppHistoryEntry = { id: makeId('app'), name: result.appName, command: agentOriginalRequestRef.current || 'Agent task', kind: 'desktop_app', appId: result.appId, iconKey: resolveAppIconKey(result.appId), openedAt: formatClock(new Date()), isoTime: new Date().toISOString() };
        setAppHistory((prev) => { const next = [record, ...prev]; storageService.saveAppHistory(next); return next; });
      }
      if (event.tool === 'open_url' && result.url) {
        const record: AppHistoryEntry = { id: makeId('app'), name: result.title || result.url, command: agentOriginalRequestRef.current || 'Agent task', kind: 'website', url: result.url, iconKey: 'globe', openedAt: formatClock(new Date()), isoTime: new Date().toISOString() };
        setAppHistory((prev) => { const next = [record, ...prev]; storageService.saveAppHistory(next); return next; });
      }
    }
    if (event.type === 'tool_called') setActiveToolLabel(`Agent: ${String(event.tool || 'working')}`);
    if (event.type === 'tool_completed' || ['task_completed', 'task_failed', 'task_cancelled'].includes(event.type)) setActiveToolLabel(null);
    if (['task_completed', 'task_failed', 'task_cancelled'].includes(event.type) && finishedAgentTaskRef.current !== event.taskId) {
      finishedAgentTaskRef.current = event.taskId;
      agentService.clearActiveTaskId();
      const text = String(event.message || (event.type === 'task_completed' ? 'Task completed.' : 'Task stopped safely.'));
      appendTranscript({ role: 'assistant', text });
      if (settings.speakReplies) { setCoreState('speaking'); enqueueSpeechSentences(text, finishSpeakingState); }
    }
    if (event.type === 'step_completed' && Number(event.step) < Number(event.totalSteps) && Number(event.step) === 1 && settings.speakReplies && typeof event.message === 'string') {
      setCoreState('speaking'); enqueueSpeechSentences(event.message, finishSpeakingState);
    }
    setAgentTask((current) => {
      const base: AgentTaskSnapshot = current?.id === event.taskId ? current : {
        id: event.taskId, originalRequest: String(event.request || ''), objective: '', plan: [], currentStep: 0,
        completedSteps: [], failedSteps: [], history: [], latestObservation: null, retryCount: 0,
        state: 'PLANNING', startedAt: new Date().toISOString(), completedAt: null, finalResult: null, lastEventSequence: 0, approval: null,
      };
      if (event.type === 'task_snapshot' && event.task && typeof event.task === 'object') return event.task as AgentTaskSnapshot;
      const next = { ...base };
      switch (event.type) {
        case 'task_started': next.state = 'PLANNING'; next.originalRequest = String(event.request || next.originalRequest); break;
        case 'task_queued': next.state = 'IDLE'; next.originalRequest = String(event.request || next.originalRequest); break;
        case 'planning_started': next.state = 'PLANNING'; break;
        case 'plan_created': case 'plan_updated':
          next.state = 'EXECUTING'; next.objective = String(event.objective || next.objective); next.plan = (event.plan as AgentTaskSnapshot['plan']) || next.plan; break;
        case 'step_started': {
          next.state = 'EXECUTING'; next.currentStep = Number(event.step || 0);
          next.plan = next.plan.map((step, index) => ({ ...step, status: index + 1 === next.currentStep ? 'RUNNING' : step.status })); break;
        }
        case 'tool_called': next.state = 'EXECUTING'; break;
        case 'tool_completed':
          next.history = [...next.history, { step: event.step, tool: event.tool, ok: event.ok, result: (event.result as { message?: string })?.message || event.result }];
          if (event.ok === false) next.history[next.history.length - 1].error = (event.result as { message?: string })?.message || 'Tool failed.';
          break;
        case 'observation_received': next.state = 'OBSERVING'; next.latestObservation = String(event.observation || ''); break;
        case 'step_completed':
          next.completedSteps = [...new Set([...next.completedSteps, Number(event.step)])];
          next.plan = next.plan.map((step, index) => ({ ...step, status: index + 1 === Number(event.step) ? 'COMPLETED' : step.status })); break;
        case 'recovery_started': next.state = 'RECOVERING'; break;
        case 'approval_required': next.state = 'AWAITING_APPROVAL'; next.approval = { summary: String(event.summary || 'Approval required.'), manual: !event.toolConfirmation, kind: 'approval' }; break;
        case 'clarification_required': next.state = 'AWAITING_APPROVAL'; next.approval = { summary: String(event.question || 'Please clarify the task.'), manual: true, kind: 'clarification' }; break;
        case 'clarification_received': next.state = 'PLANNING'; next.approval = null; break;
        case 'task_paused': next.state = 'PAUSED'; break;
        case 'task_resumed': next.state = 'EXECUTING'; break;
        case 'task_completed':
          next.state = 'COMPLETED'; next.completedAt = String(event.timestamp || new Date().toISOString()); next.finalResult = String(event.message || 'Task completed.');
          break;
        case 'task_failed': next.state = 'FAILED'; next.completedAt = String(event.timestamp || new Date().toISOString()); next.finalResult = String(event.message || 'Task stopped safely.'); break;
        case 'task_cancelled': next.state = 'CANCELLED'; next.completedAt = String(event.timestamp || new Date().toISOString()); next.finalResult = String(event.message || 'Task cancelled.'); break;
      }
      return next;
    });
  }, [appendTranscript, finishSpeakingState, settings.speakReplies]);

  useEffect(() => { agentEventHandlerRef.current = handleAgentEvent; }, [handleAgentEvent]);

  useEffect(() => {
    if (agentReconnectStartedRef.current) return;
    agentReconnectStartedRef.current = true;
    const id = agentService.loadActiveTaskId();
    if (!id) return;
    agentTaskIdRef.current = id;
    let mounted = true;
    agentService.getTask(id).then((snapshot) => {
      if (!mounted) return;
      setAgentTask(snapshot);
      agentOriginalRequestRef.current = snapshot.originalRequest;
      if (['COMPLETED', 'FAILED', 'CANCELLED'].includes(snapshot.state)) { agentService.clearActiveTaskId(); return; }
      if (snapshot.state !== 'AWAITING_APPROVAL') {
        void agentService.streamTask(id, snapshot.lastEventSequence, agentEventHandlerRef.current).catch(() => {});
      }
    }).catch(() => { /* Keep the session id so a temporary backend restart can be retried. */ });
    return () => { mounted = false; };
  }, []);

  const handleExecuteCommand = useCallback(
    async (rawText: string) => {
      const trimmed = rawText.trim();
      if (!trimmed) return;

      if (/^(stop|cancel|stop task)$/i.test(trimmed) && agentTaskIdRef.current) {
        try {
          const cancelled = await agentService.cancel(agentTaskIdRef.current);
          setAgentTask(cancelled);
          setActiveToolLabel(null);
        } catch (error) { pushToast('Could not stop task', error instanceof Error ? error.message : 'Agent task stop failed.', 'ember'); }
        return;
      }

      setInputValue('');
      setInterimTranscript('');
      speechService.stopListening();
      appendTranscript({ role: 'user', text: trimmed });
      setCoreState('thinking');

      if (isAutonomousRequest(trimmed)) {
        if (!settings.computerControlEnabled || emergencyStopped) {
          const message = emergencyStopped ? 'Emergency Stop is active. Reset it before starting an agent task.' : 'Computer control is disabled in Settings.';
          appendTranscript({ role: 'assistant', text: message }); speakOutput(message); return;
        }
        finishedAgentTaskRef.current = null;
        agentTaskIdRef.current = null;
        agentOriginalRequestRef.current = trimmed;
        setAgentTask(null);
        setActiveToolLabel('Agent planning');
        try {
          await agentService.execute(trimmed, handleAgentEvent, (id) => { agentTaskIdRef.current = id; });
        } catch (error) {
          const message = error instanceof Error ? error.message : 'Agent task failed.';
          if (agentTaskIdRef.current) {
            try {
              const snapshot = await agentService.getTask(agentTaskIdRef.current);
              setAgentTask(snapshot);
              if (!['COMPLETED', 'FAILED', 'CANCELLED', 'AWAITING_APPROVAL'].includes(snapshot.state)) {
                await agentService.streamTask(agentTaskIdRef.current, 0, handleAgentEvent);
              }
            } catch { /* Task execution continues on the backend after this client disconnects. */ }
          } else {
            appendTranscript({ role: 'assistant', text: message }); speakOutput(message);
          }
        } finally { setActiveToolLabel(null); if (!speechService.isSpeaking()) setCoreState('idle'); }
        return;
      }

      try {
        const result = await commandService.executeCommand(trimmed, {
          autoOpenWebsites: settings.autoOpenWebsites,
        });

        if (result.handled) {
          let replyText = result.reply;
          let forceSilent = false;

          if (
            result.ok !== false &&
            result.targetName &&
            (result.kind === 'website' || result.kind === 'desktop_app')
          ) {
            const record: AppHistoryEntry = {
              id: makeId('app'),
              name: result.targetName,
              command: trimmed,
              kind: result.kind,
              url: result.url,
              appId: result.appId,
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

          if (result.ok === false) {
            pushToast('Action Failed', replyText, 'ember');
          }

          if (result.controlAction) {
            const action = result.controlAction;
            switch (action.type) {
              case 'NAVIGATE':
                setActiveNav(action.section);
                break;
              case 'STOP_SPEAKING':
                speechService.stopSpeaking();
                forceSilent = true;
                break;
              case 'STOP_LISTENING':
                speechService.stopListening();
                handleUpdateSettings({ continuousVoice: false });
                break;
              case 'SET_SPEAK_REPLIES':
                handleUpdateSettings({ speakReplies: action.enabled });
                if (!action.enabled) {
                  speechService.stopSpeaking();
                  forceSilent = true;
                }
                break;
              case 'SET_CONTINUOUS_VOICE':
                handleUpdateSettings({ continuousVoice: action.enabled });
                break;
              case 'CLEAR_CHAT':
                handleClearChat();
                break;
              case 'CLEAR_HISTORY':
                handleClearHistory();
                break;
              case 'REOPEN_LAST_APP': {
                const last = appHistory[0];
                if (last) {
                  const outcome = await commandService.reopenEntry(last);
                  if (!outcome.ok) {
                    replyText = outcome.error || `Unable to reopen ${last.name}.`;
                    pushToast('Launch Failed', replyText, 'ember');
                  } else {
                    replyText = `Reopening ${last.name}.`;
                    pushToast(
                      outcome.toastMessage || `Reopened ${last.name}`,
                      last.url || 'Windows application launched',
                      'gold'
                    );
                  }
                } else {
                  replyText = 'There are no recent apps to reopen yet.';
                }
                break;
              }
            }
          }

          if (result.toastMessage) {
            pushToast(result.toastMessage, undefined, 'gold');
          }

          appendTranscript({
            role: 'assistant',
            text: replyText,
            commandKind: result.kind,
            url: result.url,
          });
          speakOutput(replyText, forceSilent);
        } else {
          pendingGreetingRef.current = null;
          speechService.stopSpeaking();

          const recentHistory = transcript
            .slice(0, 6)
            .reverse()
            .map((entry) => ({
              role: entry.role,
              content: entry.text,
            }));

          const streamId = makeId('msg');
          const placeholder: TranscriptEntry = {
            id: streamId,
            role: 'assistant',
            text: '',
            timestamp: formatClock(new Date()),
            isoTime: new Date().toISOString(),
            streaming: true,
            fromStream: true,
            commandKind: result.kind,
          };

          setTranscript((prev) => [placeholder, ...prev]);

          let streamDone = false;
          let spokeAnyChunk = false;

          await aiService.streamReply(trimmed, recentHistory, {
            onToken: (fullText) => {
              setTranscript((prev) =>
                prev.map((item) =>
                  item.id === streamId ? { ...item, text: fullText } : item
                )
              );
            },
            onToolEvent: (ev) => {
              if (ev.type === 'tool_start') {
                setActiveToolLabel(formatToolLabel(ev.tool, ev.args));
                if (VISION_TOOLS.has(ev.tool)) {
                  setAnalyzingScreen(true);
                }
                return;
              }
              setActiveToolLabel(null);
              if (VISION_TOOLS.has(ev.tool)) {
                setAnalyzingScreen(false);
              }

              if (!ev.ok) {
                pushToast(
                  `PC Tool Failed (${ev.tool})`,
                  ev.error || 'Operation blocked or failed',
                  'ember'
                );
                return;
              }

              if (ev.result?.activeApplication) {
                setDetectedApp(ev.result.activeApplication);
              }

              if (ev.tool === 'open_app' && ev.result?.appName) {
                const record: AppHistoryEntry = {
                  id: makeId('app'),
                  name: ev.result.appName,
                  command: trimmed,
                  kind: 'desktop_app',
                  appId: ev.result.appId,
                  iconKey: resolveAppIconKey(ev.result.appId),
                  openedAt: formatClock(new Date()),
                  isoTime: new Date().toISOString(),
                };
                setAppHistory((prev) => {
                  const next = [record, ...prev];
                  storageService.saveAppHistory(next);
                  return next;
                });
              }

              if (ev.tool === 'open_url' && ev.result?.url) {
                const record: AppHistoryEntry = {
                  id: makeId('app'),
                  name: ev.result.title || ev.result.url,
                  command: trimmed,
                  kind: 'website',
                  url: ev.result.url,
                  iconKey: 'globe',
                  openedAt: formatClock(new Date()),
                  isoTime: new Date().toISOString(),
                };
                setAppHistory((prev) => {
                  const next = [record, ...prev];
                  storageService.saveAppHistory(next);
                  return next;
                });
              }

              if (ev.tool === 'take_screenshot' && ev.result?.dataUrl) {
                const dataUrl = ev.result.dataUrl;
                setTranscript((prev) =>
                  prev.map((item) =>
                    item.id === streamId ? { ...item, screenshotDataUrl: dataUrl } : item
                  )
                );
                pushToast(
                  'Desktop Screenshot Captured',
                  ev.result.filename || 'Saved to captures/',
                  'gold'
                );
              }
            },
            onConfirmation: (conf) => {
              setActiveToolLabel(null);
              setAnalyzingScreen(false);
              setPendingConfirmation(conf);
              pushToast('Confirmation Required', conf.summary, 'ember');
            },
            onSentence: (sentence) => {
              if (!settings.speakReplies) return;
              spokeAnyChunk = true;
              setCoreState('speaking');
              speechService.enqueueSpeech(sentence, () => {
                if (streamDone) {
                  finishSpeakingState();
                }
              });
            },
            onDone: (finalText) => {
              streamDone = true;
              setActiveToolLabel(null);
              setAnalyzingScreen(false);
              setTranscript((prev) => {
                const next = prev.map((item) =>
                  item.id === streamId
                    ? { ...item, text: finalText, streaming: false, fromStream: true }
                    : item
                );
                storageService.saveTranscript(next);
                return next;
              });

              if (!settings.speakReplies || !spokeAnyChunk || !speechService.isSpeaking()) {
                setCoreState((curr) =>
                  curr === 'speaking' || curr === 'thinking' ? 'idle' : curr
                );
                if (continuousVoiceRef.current) {
                  setTimeout(() => {
                    if (continuousVoiceRef.current) {
                      startVoiceRef.current();
                    }
                  }, 260);
                }
              }
            },
          });
        }
      } catch (err) {
        setActiveToolLabel(null);
        setAnalyzingScreen(false);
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
    [
      appHistory,
      appendTranscript,
      emergencyStopped,
      handleAgentEvent,
      finishSpeakingState,
      handleClearChat,
      handleClearHistory,
      handleUpdateSettings,
      pushToast,
      settings.autoOpenWebsites,
      settings.computerControlEnabled,
      settings.speakReplies,
      speakOutput,
      transcript,
    ]
  );

  const startVoiceSession = useCallback(() => {
    if (!speechSupported) {
      const msg =
        'Voice input is unsupported in this browser. Try Chrome or Edge, or type your command.';
      pushToast('Voice input unsupported', msg, 'ember');
      speakOutput(msg);
      return;
    }

    speechService.stopSpeaking();
    setInterimTranscript('');
    setCoreState('listening');
    speechService.startListening({
      continuous: false,
      onInterim: (interim) => {
        setInterimTranscript(interim);
      },
      onTranscript: (spoken) => {
        setInterimTranscript('');
        setCoreState('idle');
        handleExecuteCommand(spoken);
      },
      onError: (message) => {
        setInterimTranscript('');
        pushToast('Voice Input Notice', message, 'ember');
        speakOutput(message);
      },
      onEnd: () => {
        setInterimTranscript('');
        setCoreState((curr) => (curr === 'listening' ? 'idle' : curr));
      },
    });
  }, [handleExecuteCommand, pushToast, speakOutput, speechSupported]);

  useEffect(() => {
    startVoiceRef.current = startVoiceSession;
  }, [startVoiceSession]);

  const handleToggleVoice = useCallback(() => {
    if (coreState === 'listening') {
      speechService.stopListening();
      setInterimTranscript('');
      setCoreState('idle');
      return;
    }
    startVoiceSession();
  }, [coreState, startVoiceSession]);

  const handleCoreClick = useCallback(() => {
    if (coreState === 'speaking') {
      handleStopSpeaking();
      return;
    }
    handleToggleVoice();
  }, [coreState, handleStopSpeaking, handleToggleVoice]);

  // Global hotkeys: Space toggles mic (outside inputs), Esc stops speaking/listening/PC control
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (activeToolLabel) {
          handleEmergencyStop();
          return;
        }
        speechService.stopSpeaking();
        speechService.stopListening(false);
        setInterimTranscript('');
        setCoreState('idle');
        return;
      }

      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'BUTTON') return;
      if (e.code === 'Space') {
        e.preventDefault();
        handleToggleVoice();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeToolLabel, handleEmergencyStop, handleToggleVoice]);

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

        {/* Floating Confirmation & Toast Stack */}
        <div className="fixed top-5 right-5 z-40 flex flex-col gap-2.5 max-w-xs w-full pointer-events-none">
          <AnimatePresence>
            {pendingConfirmation && (
              <motion.div
                key={pendingConfirmation.token}
                initial={{ opacity: 0, y: -12, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -10, scale: 0.96 }}
                transition={FRIDAY_TOKENS.motion.springSnappy}
                className="pointer-events-auto rounded-2xl border border-[#FFB020]/55 bg-[#120F0A]/95 backdrop-blur-2xl p-4 shadow-[0_18px_48px_rgba(0,0,0,0.7)] space-y-3"
              >
                <div>
                  <p className="font-mono-tech text-[10px] uppercase tracking-[0.18em] text-[#FFB020]">
                    Confirm Sensitive Action
                  </p>
                  <p className="text-xs font-medium text-[#F4EFE6] mt-1">
                    {pendingConfirmation.summary}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleConfirmPending}
                    className="flex-1 rounded-xl bg-gradient-to-r from-[#FFB020] to-[#FFE2A8] px-3 py-1.5 text-xs font-semibold text-[#07080A] cursor-pointer"
                  >
                    Confirm
                  </button>
                  <button
                    type="button"
                    onClick={handleCancelPending}
                    className="flex-1 rounded-xl border border-[rgba(255,200,120,0.2)] bg-white/[0.04] px-3 py-1.5 text-xs text-[#F4EFE6] hover:bg-white/[0.08] cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </motion.div>
            )}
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
                      interimTranscript={interimTranscript}
                      onInputChange={setInputValue}
                      onExecuteCommand={handleExecuteCommand}
                      onToggleVoice={handleToggleVoice}
                      onCoreClick={handleCoreClick}
                      onStopSpeaking={handleStopSpeaking}
                      speechSupported={speechSupported}
                      transcript={transcript}
                      appHistory={appHistory}
                      onReopenApp={handleReopenApp}
                      systemStats={systemStats}
                      clock={clock}
                      dateLabel={dateLabel}
                      onNavigate={setActiveNav}
                      agentTask={agentTask}
                      onAgentPause={async () => { if (!agentTask) return; setAgentTask(await agentService.pause(agentTask.id)); }}
                      onAgentResume={async () => { if (!agentTask) return; setAgentTask(await agentService.resume(agentTask.id)); }}
                      onAgentCancel={async () => { if (!agentTask) return; setAgentTask(await agentService.cancel(agentTask.id)); setActiveToolLabel(null); }}
                      onAgentApprove={async () => { if (!agentTask) return; setAgentTask(await agentService.approve(agentTask.id, handleAgentEvent)); }}
                      onAgentClarify={async (response) => { if (!agentTask) return; await agentService.respond(agentTask.id, response, handleAgentEvent); }}
                    />
                  )}

                  {activeNav === 'command' && (
                    <CommandView
                      inputValue={inputValue}
                      interimTranscript={interimTranscript}
                      onInputChange={setInputValue}
                      onExecuteCommand={handleExecuteCommand}
                      onToggleVoice={handleToggleVoice}
                      onStopSpeaking={handleStopSpeaking}
                      coreState={coreState}
                      speechSupported={speechSupported}
                    />
                  )}

                  {activeNav === 'voice' && (
                    <VoiceView
                      coreState={coreState}
                      interimTranscript={interimTranscript}
                      onToggleVoice={handleToggleVoice}
                      onCoreClick={handleCoreClick}
                      onStopSpeaking={handleStopSpeaking}
                      speechSupported={speechSupported}
                      speakReplies={settings.speakReplies}
                      continuousVoice={settings.continuousVoice}
                      onToggleSpeakReplies={() =>
                        handleUpdateSettings({ speakReplies: !settings.speakReplies })
                      }
                      onToggleContinuousVoice={() =>
                        handleUpdateSettings({
                          continuousVoice: !settings.continuousVoice,
                        })
                      }
                      latestTranscript={transcript[0]}
                    />
                  )}

                  {activeNav === 'vision' && <VisionView onToast={pushToast} />}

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
                      emergencyStopped={emergencyStopped}
                      onUpdate={handleUpdateSettings}
                      onResetEmergencyStop={handleResetEmergencyStop}
                      onReplayBoot={replayBootSequence}
                    />
                  )}
                </motion.div>
              </AnimatePresence>
            </main>
          </div>

          <StatusBar
            coreState={coreState}
            speechSupported={speechSupported}
            computerControlEnabled={settings.computerControlEnabled}
            emergencyStopped={emergencyStopped}
            activeToolLabel={activeToolLabel}
            analyzingScreen={analyzingScreen}
            detectedApp={detectedApp}
            onEmergencyStop={handleEmergencyStop}
          />
        </div>
      </div>
    </MotionConfig>
  );
};

export default App;
