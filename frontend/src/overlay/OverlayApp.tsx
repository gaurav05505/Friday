import { useCallback, useEffect, useRef, useState } from 'react';
import {
  LayoutDashboard,
  Mic,
  MicOff,
  Minus,
  SendHorizontal,
  Settings,
  ShieldAlert,
  Square,
  X,
} from 'lucide-react';
import type {
  AgentTaskEvent,
  AgentTaskSnapshot,
  AppHistoryEntry,
  CoreState,
  FridayDesktopState,
  FridaySettings,
  PendingConfirmation,
  TranscriptEntry,
} from '../types/friday';
import { CoreOrb } from '../components/core/CoreOrb';
import { AgentExecutionCard } from '../components/widgets/AgentExecutionCard';
import { aiService } from '../services/aiService';
import { agentService } from '../services/agentService';
import { commandService } from '../services/commandService';
import { computerService } from '../services/computerService';
import { speechService } from '../services/speechService';
import { storageService } from '../services/storageService';
import {
  applyAgentEventToSnapshot,
  enqueueSpeechSentences,
  formatClock,
  formatToolLabel,
  isAutonomousRequest,
  makeId,
  resolveAppIconKey,
} from '../services/commandHelpers';

export const OverlayApp = () => {
  const [desktopState, setDesktopState] = useState<FridayDesktopState | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [coreState, setCoreState] = useState<CoreState>('idle');
  const [inputValue, setInputValue] = useState('');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [activeToolLabel, setActiveToolLabel] = useState<string | null>(null);
  const [detectedApp, setDetectedApp] = useState<string | null>(null);
  const [emergencyStopped, setEmergencyStopped] = useState(false);
  const [pendingConfirmation, setPendingConfirmation] = useState<PendingConfirmation | null>(
    null
  );
  const [agentTask, setAgentTask] = useState<AgentTaskSnapshot | null>(null);

  const [transcript, setTranscript] = useState<TranscriptEntry[]>(() =>
    storageService.loadTranscript()
  );
  const [settings, setSettings] = useState<FridaySettings>(() =>
    storageService.loadSettings()
  );

  const inputRef = useRef<HTMLInputElement | null>(null);
  const startVoiceRef = useRef<() => void>(() => {});
  const agentTaskIdRef = useRef<string | null>(null);
  const agentRequestRef = useRef<string>('');
  const finishedTaskRef = useRef<string | null>(null);
  const dragStateRef = useRef<{
    active: boolean;
    moved: boolean;
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
  }>({ active: false, moved: false, startX: 0, startY: 0, lastX: 0, lastY: 0 });

  // Sync storage changes when the full dashboard is open simultaneously
  useEffect(() => {
    const onStorage = (ev: StorageEvent) => {
      if (ev.key === 'friday.ui.transcript.v1') {
        setTranscript(storageService.loadTranscript());
      } else if (ev.key === 'friday.ui.settings.v2') {
        setSettings(storageService.loadSettings());
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  // Poll backend computer status cleanly once backend comes online
  useEffect(() => {
    computerService.getStatus().then((status) => {
      if (status) setEmergencyStopped(status.emergencyStopped);
    });
  }, [desktopState?.backend?.status]);

  const appendTranscript = useCallback(
    (entry: Omit<TranscriptEntry, 'id' | 'timestamp' | 'isoTime'>) => {
      const now = new Date();
      const full: TranscriptEntry = {
        ...entry,
        id: makeId('msg'),
        timestamp: formatClock(now),
        isoTime: now.toISOString(),
      };
      setTranscript((prev) => {
        const next = [full, ...prev];
        storageService.saveTranscript(next);
        return next;
      });
    },
    []
  );

  const appendAppHistory = useCallback((record: Omit<AppHistoryEntry, 'id' | 'openedAt' | 'isoTime'>) => {
    const now = new Date();
    const full: AppHistoryEntry = {
      ...record,
      id: makeId('app'),
      openedAt: formatClock(now),
      isoTime: now.toISOString(),
    };
    const next = [full, ...storageService.loadAppHistory()];
    storageService.saveAppHistory(next);
  }, []);

  const finishSpeakingState = useCallback(() => {
    setCoreState((curr) => (curr === 'speaking' ? 'idle' : curr));
  }, []);

  const speakOutput = useCallback(
    (text: string, forceSilent = false) => {
      if (forceSilent || !settings.speakReplies) {
        setCoreState((curr) => (curr === 'speaking' || curr === 'thinking' ? 'idle' : curr));
        return;
      }
      setCoreState('speaking');
      speechService.speak(text, finishSpeakingState);
    },
    [finishSpeakingState, settings.speakReplies]
  );

  const handleAgentEvent = useCallback(
    (event: AgentTaskEvent) => {
      agentTaskIdRef.current = event.taskId;
      if (event.type === 'task_started' && typeof event.request === 'string') {
        agentRequestRef.current = event.request;
      }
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
          appendAppHistory({
            name: result.appName,
            command: agentRequestRef.current || 'Agent task',
            kind: 'desktop_app',
            appId: result.appId,
            iconKey: resolveAppIconKey(result.appId),
          });
        }
        if (event.tool === 'open_url' && result.url) {
          appendAppHistory({
            name: result.title || result.url,
            command: agentRequestRef.current || 'Agent task',
            kind: 'website',
            url: result.url,
            iconKey: 'globe',
          });
        }
      }

      if (event.type === 'tool_called') {
        setActiveToolLabel(`Agent: ${String(event.tool || 'working')}`);
      }
      if (
        event.type === 'tool_completed' ||
        ['task_completed', 'task_failed', 'task_cancelled'].includes(event.type)
      ) {
        setActiveToolLabel(null);
      }

      if (
        ['task_completed', 'task_failed', 'task_cancelled'].includes(event.type) &&
        finishedTaskRef.current !== event.taskId
      ) {
        finishedTaskRef.current = event.taskId;
        agentService.clearActiveTaskId();
        const text = String(
          event.message ||
            (event.type === 'task_completed' ? 'Task completed.' : 'Task stopped safely.')
        );
        appendTranscript({ role: 'assistant', text });
        if (settings.speakReplies) {
          setCoreState('speaking');
          enqueueSpeechSentences(text, finishSpeakingState);
        } else {
          setCoreState('idle');
        }
      }

      setAgentTask((curr) => applyAgentEventToSnapshot(curr, event));
    },
    [appendAppHistory, appendTranscript, finishSpeakingState, settings.speakReplies]
  );

  const executePrompt = useCallback(
    async (rawText: string) => {
      const trimmed = rawText.trim();
      if (!trimmed) return;

      setInputValue('');
      setInterimTranscript('');
      speechService.stopListening();
      appendTranscript({ role: 'user', text: trimmed });
      setCoreState('thinking');

      if (/^(stop|cancel|stop task)$/i.test(trimmed) && agentTaskIdRef.current) {
        try {
          const cancelled = await agentService.cancel(agentTaskIdRef.current);
          setAgentTask(cancelled);
          setActiveToolLabel(null);
          setCoreState('idle');
        } catch (err) {
          appendTranscript({
            role: 'assistant',
            text: err instanceof Error ? err.message : 'Unable to cancel active task.',
          });
          setCoreState('idle');
        }
        return;
      }

      if (isAutonomousRequest(trimmed)) {
        if (!settings.computerControlEnabled || emergencyStopped) {
          const message = emergencyStopped
            ? 'Emergency Stop is active. Re-arm before starting an agent task.'
            : 'Computer control is disabled in Settings.';
          appendTranscript({ role: 'assistant', text: message });
          speakOutput(message);
          return;
        }

        finishedTaskRef.current = null;
        agentTaskIdRef.current = null;
        agentRequestRef.current = trimmed;
        setAgentTask(null);
        setActiveToolLabel('Agent planning');
        try {
          await agentService.execute(trimmed, handleAgentEvent, (id) => {
            agentTaskIdRef.current = id;
          });
        } catch (err) {
          if (agentTaskIdRef.current) {
            try {
              const snap = await agentService.getTask(agentTaskIdRef.current);
              setAgentTask(snap);
              if (!['COMPLETED', 'FAILED', 'CANCELLED', 'AWAITING_APPROVAL'].includes(snap.state)) {
                await agentService.streamTask(agentTaskIdRef.current, 0, handleAgentEvent);
              }
            } catch {
              // Task continues on backend
            }
          } else {
            const msg = err instanceof Error ? err.message : 'Agent task failed.';
            appendTranscript({ role: 'assistant', text: msg });
            speakOutput(msg);
          }
        } finally {
          setActiveToolLabel(null);
          if (!speechService.isSpeaking()) setCoreState('idle');
        }
        return;
      }

      try {
        const result = await commandService.executeCommand(trimmed, {
          autoOpenWebsites: settings.autoOpenWebsites,
        });

        if (result.handled) {
          if (
            result.ok !== false &&
            result.targetName &&
            (result.kind === 'website' || result.kind === 'desktop_app')
          ) {
            appendAppHistory({
              name: result.targetName,
              command: trimmed,
              kind: result.kind,
              url: result.url,
              appId: result.appId,
              iconKey: result.iconKey || 'globe',
            });
          }

          let forceSilent = false;
          if (result.controlAction?.type === 'NAVIGATE') {
            void window.fridayDesktop?.openDashboard(result.controlAction.section);
          } else if (result.controlAction?.type === 'STOP_SPEAKING') {
            speechService.stopSpeaking();
            forceSilent = true;
          } else if (result.controlAction?.type === 'STOP_LISTENING') {
            speechService.stopListening();
          } else if (result.controlAction?.type === 'CLEAR_CHAT') {
            storageService.clearTranscript();
            setTranscript([]);
          }

          appendTranscript({
            role: 'assistant',
            text: result.reply,
            commandKind: result.kind,
            url: result.url,
          });
          speakOutput(result.reply, forceSilent);
          return;
        }

        speechService.stopSpeaking();
        const recentHistory = transcript
          .slice(0, 6)
          .reverse()
          .map((e) => ({ role: e.role, content: e.text }));

        const streamId = makeId('msg');
        setTranscript((prev) => [
          {
            id: streamId,
            role: 'assistant',
            text: '',
            timestamp: formatClock(new Date()),
            isoTime: new Date().toISOString(),
            streaming: true,
            fromStream: true,
          },
          ...prev,
        ]);

        let streamDone = false;
        let spokeAny = false;

        await aiService.streamReply(trimmed, recentHistory, {
          onToken: (fullText) => {
            setTranscript((prev) =>
              prev.map((item) => (item.id === streamId ? { ...item, text: fullText } : item))
            );
          },
          onToolEvent: (ev) => {
            if (ev.type === 'tool_start') {
              setActiveToolLabel(formatToolLabel(ev.tool, ev.args));
              return;
            }
            setActiveToolLabel(null);
            if (!ev.ok) return;

            if (ev.result?.activeApplication) {
              setDetectedApp(ev.result.activeApplication);
            }
            if (ev.tool === 'open_app' && ev.result?.appName) {
              appendAppHistory({
                name: ev.result.appName,
                command: trimmed,
                kind: 'desktop_app',
                appId: ev.result.appId,
                iconKey: resolveAppIconKey(ev.result.appId),
              });
            }
            if (ev.tool === 'open_url' && ev.result?.url) {
              appendAppHistory({
                name: ev.result.title || ev.result.url,
                command: trimmed,
                kind: 'website',
                url: ev.result.url,
                iconKey: 'globe',
              });
            }
            if (ev.tool === 'take_screenshot' && ev.result?.dataUrl) {
              const dataUrl = ev.result.dataUrl;
              setTranscript((prev) =>
                prev.map((item) =>
                  item.id === streamId ? { ...item, screenshotDataUrl: dataUrl } : item
                )
              );
            }
          },
          onConfirmation: (conf) => {
            setActiveToolLabel(null);
            setPendingConfirmation(conf);
          },
          onSentence: (sentence) => {
            if (!settings.speakReplies) return;
            spokeAny = true;
            setCoreState('speaking');
            speechService.enqueueSpeech(sentence, () => {
              if (streamDone) finishSpeakingState();
            });
          },
          onDone: (finalText) => {
            streamDone = true;
            setActiveToolLabel(null);
            setTranscript((prev) => {
              const next = prev.map((item) =>
                item.id === streamId
                  ? { ...item, text: finalText, streaming: false, fromStream: true }
                  : item
              );
              storageService.saveTranscript(next);
              return next;
            });
            if (!settings.speakReplies || !spokeAny || !speechService.isSpeaking()) {
              setCoreState((curr) => (curr === 'speaking' || curr === 'thinking' ? 'idle' : curr));
            }
          },
        });
      } catch (err) {
        setActiveToolLabel(null);
        const msg = err instanceof Error ? err.message : 'Command failed.';
        appendTranscript({ role: 'assistant', text: msg });
        speakOutput(msg);
      }
    },
    [
      appendAppHistory,
      appendTranscript,
      emergencyStopped,
      finishSpeakingState,
      handleAgentEvent,
      settings.autoOpenWebsites,
      settings.computerControlEnabled,
      settings.speakReplies,
      speakOutput,
      transcript,
    ]
  );

  const startVoiceCapture = useCallback(() => {
    speechService.stopSpeaking();
    setInterimTranscript('');
    setCoreState('listening');
    speechService.startListening({
      continuous: false,
      onInterim: (interim) => setInterimTranscript(interim),
      onTranscript: (spoken) => {
        setInterimTranscript('');
        setCoreState('idle');
        void executePrompt(spoken);
      },
      onError: (message) => {
        setInterimTranscript('');
        appendTranscript({ role: 'assistant', text: message });
        speakOutput(message);
      },
      onEnd: () => {
        setInterimTranscript('');
        setCoreState((curr) => (curr === 'listening' ? 'idle' : curr));
      },
    });
  }, [appendTranscript, executePrompt, speakOutput]);

  const stopActiveInteraction = useCallback(async () => {
    speechService.stopSpeaking();
    speechService.stopListening(false);
    setInterimTranscript('');
    setActiveToolLabel(null);
    setCoreState('idle');

    if (
      agentTaskIdRef.current &&
      agentTask &&
      !['COMPLETED', 'FAILED', 'CANCELLED'].includes(agentTask.state)
    ) {
      try {
        const cancelled = await agentService.cancel(agentTaskIdRef.current);
        setAgentTask(cancelled);
      } catch {
        // Ignore if already ended
      }
    }
  }, [agentTask]);

  // Connect to Electron desktop bridge once on mount
  useEffect(() => {
    startVoiceRef.current = startVoiceCapture;
  }, [startVoiceCapture]);

  useEffect(() => {
    const bridge = window.fridayDesktop;
    if (!bridge) return;

    bridge.getState().then((state) => {
      setDesktopState(state);
      setExpanded(state.expanded);
    });

    const unsubState = bridge.onStateChange((state) => {
      setDesktopState(state);
      setExpanded(state.expanded);
    });

    const unsubAction = bridge.onAction((action) => {
      if (action.type === 'focus-input') {
        setTimeout(() => inputRef.current?.focus(), 60);
      } else if (action.type === 'activate-voice') {
        startVoiceRef.current();
      } else if (action.type === 'emergency-stop') {
        speechService.stopSpeaking();
        speechService.stopListening(false);
        setEmergencyStopped(true);
        setActiveToolLabel(null);
        setCoreState('idle');
      }
    });

    return () => {
      unsubState();
      unsubAction();
    };
  }, []);

  // Escape collapses or stops interaction when overlay panel has focus
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (coreState === 'listening' || coreState === 'speaking' || activeToolLabel) {
        e.preventDefault();
        void stopActiveInteraction();
        return;
      }
      if (expanded) {
        e.preventDefault();
        void window.fridayDesktop?.setExpanded(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeToolLabel, coreState, expanded, stopActiveInteraction]);

  // Shared pointer drag handler for collapsed orb and expanded header
  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      const ds = dragStateRef.current;
      if (!ds.active) return;
      const dx = e.screenX - ds.lastX;
      const dy = e.screenY - ds.lastY;
      if (!ds.moved && Math.hypot(e.screenX - ds.startX, e.screenY - ds.startY) > 5) {
        ds.moved = true;
      }
      if (ds.moved && (dx !== 0 || dy !== 0)) {
        ds.lastX = e.screenX;
        ds.lastY = e.screenY;
        void window.fridayDesktop?.moveOverlayBy(dx, dy);
      }
    };
    const onPointerUp = () => {
      const ds = dragStateRef.current;
      if (!ds.active) return;
      const wasClick = !ds.moved;
      ds.active = false;
      ds.moved = false;
      if (wasClick && !expanded) {
        void window.fridayDesktop?.setExpanded(true);
      }
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
  }, [expanded]);

  const beginDrag = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    dragStateRef.current = {
      active: true,
      moved: false,
      startX: e.screenX,
      startY: e.screenY,
      lastX: e.screenX,
      lastY: e.screenY,
    };
  };

  const handleToggleMic = () => {
    if (coreState === 'listening') {
      speechService.stopListening(true);
      return;
    }
    startVoiceCapture();
  };

  const handleEmergencyStop = async () => {
    await stopActiveInteraction();
    setEmergencyStopped(true);
    try {
      await computerService.emergencyStop();
    } catch {
      // Backend might be offline
    }
    appendTranscript({
      role: 'assistant',
      text: 'Emergency Stop activated. All PC control operations halted.',
    });
  };

  const handleConfirmPending = async () => {
    if (!pendingConfirmation) return;
    const token = pendingConfirmation.token;
    setPendingConfirmation(null);
    setCoreState('thinking');
    setActiveToolLabel('Executing confirmed action');
    try {
      const res = await computerService.confirmAction(token);
      setActiveToolLabel(null);
      const msg = res.message || 'Confirmed action executed.';
      appendTranscript({ role: 'assistant', text: msg });
      speakOutput(msg);
    } catch (err) {
      setActiveToolLabel(null);
      const msg = err instanceof Error ? err.message : 'Confirmation failed.';
      appendTranscript({ role: 'assistant', text: msg });
      speakOutput(msg);
    }
  };

  const backendErr = desktopState?.backend?.status === 'error';

  // COLLAPSED STATE: Minimal draggable floating CoreOrb
  if (!expanded) {
    const miniLabel = emergencyStopped
      ? 'E-STOP'
      : activeToolLabel
        ? activeToolLabel.slice(0, 14)
        : coreState === 'listening'
          ? 'LISTENING'
          : coreState === 'thinking'
            ? 'THINKING'
            : coreState === 'speaking'
              ? 'SPEAKING'
              : 'FRIDAY';

    return (
      <div
        onPointerDown={beginDrag}
        className="flex h-screen w-screen flex-col items-center justify-center bg-transparent select-none cursor-grab active:cursor-grabbing"
        title="Click to open FRIDAY · Drag to reposition"
      >
        <CoreOrb state={coreState} size="orb" showStatusLabel={false} />
        <div
          className={`mt-1 rounded-full border px-2.5 py-0.5 font-mono-tech text-[9px] tracking-[0.18em] backdrop-blur-xl ${
            emergencyStopped || backendErr
              ? 'border-[#FF4D2E]/50 bg-[#1A0B08]/85 text-[#FF9B83]'
              : 'border-[rgba(255,200,120,0.22)] bg-[#090B0F]/80 text-[#FFE2A8]'
          }`}
        >
          {backendErr ? 'OFFLINE' : miniLabel}
        </div>
      </div>
    );
  }

  // EXPANDED STATE: Compact glassmorphic command interface around CoreOrb
  const visibleEntries = transcript.slice(0, 8).slice().reverse();
  const activeAgentRunning =
    agentTask && !['COMPLETED', 'FAILED', 'CANCELLED'].includes(agentTask.state);
  const canStop =
    coreState === 'listening' ||
    coreState === 'speaking' ||
    coreState === 'thinking' ||
    Boolean(activeAgentRunning);

  return (
    <div className="flex h-screen w-screen items-stretch justify-stretch p-2 bg-transparent">
      <div className="flex w-full flex-col overflow-hidden rounded-[24px] border border-[rgba(255,200,120,0.22)] bg-[#08090C]/92 text-[#F4EFE6] shadow-[0_24px_80px_rgba(0,0,0,0.78)] backdrop-blur-2xl">
        {/* Draggable HUD Header */}
        <header
          onPointerDown={beginDrag}
          className="flex items-center justify-between gap-2 border-b border-[rgba(255,200,120,0.12)] px-3.5 py-2.5 cursor-grab active:cursor-grabbing select-none"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="shrink-0 scale-[0.78] -my-3 -mx-2 pointer-events-none">
              <CoreOrb state={coreState} size="orb" showStatusLabel={false} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-display text-sm font-semibold tracking-wider text-[#F4EFE6]">
                  F.R.I.D.A.Y.
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 font-mono-tech text-[9px] uppercase tracking-widest ${
                    emergencyStopped
                      ? 'bg-[#FF4D2E]/20 text-[#FF9B83]'
                      : backendErr
                        ? 'bg-[#FF4D2E]/20 text-[#FF9B83]'
                        : 'bg-[#FFB020]/15 text-[#FFE2A8]'
                  }`}
                >
                  {emergencyStopped ? 'E-STOP' : backendErr ? 'BACKEND ERR' : coreState}
                </span>
              </div>
              <p className="truncate font-mono-tech text-[10px] text-[#8C867A]">
                {activeToolLabel
                  ? activeToolLabel
                  : detectedApp
                    ? `Vision: ${detectedApp}`
                    : 'Desktop Assistant Ready'}
              </p>
            </div>
          </div>

          <div
            className="flex items-center gap-1"
            onPointerDown={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={handleEmergencyStop}
              title="Emergency Stop PC Control"
              className="rounded-lg border border-[#FF4D2E]/30 bg-[#FF4D2E]/10 p-1.5 text-[#FF9B83] hover:bg-[#FF4D2E]/20 cursor-pointer"
            >
              <ShieldAlert size={13} />
            </button>
            <button
              type="button"
              onClick={() => void window.fridayDesktop?.openDashboard()}
              title="Open Full Dashboard"
              className="rounded-lg border border-white/10 bg-white/[0.04] p-1.5 text-[#FFE2A8] hover:bg-white/[0.09] cursor-pointer"
            >
              <LayoutDashboard size={13} />
            </button>
            <button
              type="button"
              onClick={() => void window.fridayDesktop?.openDashboard('settings')}
              title="Settings"
              className="rounded-lg border border-white/10 bg-white/[0.04] p-1.5 text-[#8C867A] hover:text-[#F4EFE6] cursor-pointer"
            >
              <Settings size={13} />
            </button>
            <button
              type="button"
              onClick={() => void window.fridayDesktop?.setExpanded(false)}
              title="Minimize to Floating Orb (Esc)"
              className="rounded-lg border border-white/10 bg-white/[0.04] p-1.5 text-[#8C867A] hover:text-[#F4EFE6] cursor-pointer"
            >
              <Minus size={13} />
            </button>
            <button
              type="button"
              onClick={() => void window.fridayDesktop?.hideOverlay()}
              title="Hide to System Tray"
              className="rounded-lg border border-white/10 bg-white/[0.04] p-1.5 text-[#8C867A] hover:text-[#FF9B83] cursor-pointer"
            >
              <X size={13} />
            </button>
          </div>
        </header>

        {/* Backend Error / Emergency Stop Alert */}
        {backendErr && (
          <div className="mx-3 mt-2.5 flex items-center justify-between gap-2 rounded-xl border border-[#FF4D2E]/40 bg-[#1B0C09] px-3 py-2 text-xs text-[#FFB6A6]">
            <span className="truncate">
              {desktopState?.backend?.error || 'Local backend disconnected.'}
            </span>
            <button
              type="button"
              onClick={() => void window.fridayDesktop?.restartBackend()}
              className="shrink-0 rounded-lg bg-[#FF4D2E]/25 px-2 py-1 text-[11px] font-medium text-white hover:bg-[#FF4D2E]/40 cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}

        {emergencyStopped && (
          <div className="mx-3 mt-2 flex items-center justify-between gap-2 rounded-xl border border-[#FF4D2E]/40 bg-[#1B0C09] px-3 py-2 text-xs text-[#FFB6A6]">
            <span>Emergency Stop active — PC actions locked.</span>
            <button
              type="button"
              onClick={async () => {
                try {
                  const res = await computerService.setConfig({ emergencyStopped: false });
                  setEmergencyStopped(res.emergencyStopped);
                } catch {
                  // Ignore if offline
                }
              }}
              className="shrink-0 rounded-lg bg-[#FFB020]/20 px-2 py-1 text-[11px] font-medium text-[#FFE2A8] hover:bg-[#FFB020]/30 cursor-pointer"
            >
              Re-Arm
            </button>
          </div>
        )}

        {/* Confirmation Prompt */}
        {pendingConfirmation && (
          <div className="mx-3 mt-2.5 rounded-xl border border-[#FFB020]/40 bg-[#161006] p-3 text-xs">
            <p className="font-medium text-[#FFE2A8]">{pendingConfirmation.summary}</p>
            <div className="mt-2 flex gap-2">
              <button
                type="button"
                onClick={() => void handleConfirmPending()}
                className="rounded-lg bg-[#FFB020] px-3 py-1 font-semibold text-black cursor-pointer"
              >
                Allow
              </button>
              <button
                type="button"
                onClick={() => setPendingConfirmation(null)}
                className="rounded-lg border border-white/15 px-3 py-1 text-[#8C867A] hover:text-white cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {/* Live Transcript + Agent Task Progress */}
        <div className="friday-scroll flex-1 space-y-2.5 overflow-y-auto px-3.5 py-3">
          {agentTask && (
            <AgentExecutionCard
              task={agentTask}
              onPause={async () => {
                if (agentTaskIdRef.current) {
                  setAgentTask(await agentService.pause(agentTaskIdRef.current));
                }
              }}
              onResume={async () => {
                if (agentTaskIdRef.current) {
                  setAgentTask(await agentService.resume(agentTaskIdRef.current));
                }
              }}
              onCancel={async () => {
                if (agentTaskIdRef.current) {
                  setAgentTask(await agentService.cancel(agentTaskIdRef.current));
                }
              }}
              onApprove={async () => {
                if (agentTaskIdRef.current) {
                  setAgentTask(
                    await agentService.approve(agentTaskIdRef.current, handleAgentEvent)
                  );
                }
              }}
              onClarify={async (answer) => {
                if (agentTaskIdRef.current) {
                  await agentService.respond(agentTaskIdRef.current, answer, handleAgentEvent);
                }
              }}
            />
          )}

          {visibleEntries.length === 0 && !agentTask ? (
            <div className="flex h-full flex-col items-center justify-center text-center px-4 py-8">
              <p className="text-sm text-[#F4EFE6]">Ask FRIDAY anything from anywhere on Windows.</p>
              <p className="mt-1 text-xs text-[#8C867A]">
                Try &ldquo;Open WhatsApp Web&rdquo;, &ldquo;What is on my screen?&rdquo;, or
                &ldquo;Open Notepad and type hello&rdquo;.
              </p>
            </div>
          ) : (
            visibleEntries.map((item) => (
              <div
                key={item.id}
                className={`rounded-2xl border px-3 py-2 text-xs leading-relaxed ${
                  item.role === 'user'
                    ? 'ml-8 border-[rgba(255,200,120,0.16)] bg-white/[0.05] text-[#FFE2A8]'
                    : 'mr-4 border-[rgba(255,200,120,0.1)] bg-black/35 text-[#F4EFE6]'
                }`}
              >
                <div className="mb-0.5 flex items-center justify-between text-[10px] font-mono-tech text-[#8C867A]">
                  <span>{item.role === 'user' ? 'YOU' : 'FRIDAY'}</span>
                  <span>{item.timestamp}</span>
                </div>
                <p className="whitespace-pre-wrap break-words">
                  {item.text || (item.streaming ? '...' : '')}
                </p>
                {item.screenshotDataUrl && (
                  <img
                    src={item.screenshotDataUrl}
                    alt="Captured screen"
                    className="mt-2 max-h-28 w-full rounded-lg border border-white/10 object-cover"
                  />
                )}
              </div>
            ))
          )}
        </div>

        {/* Interim Voice Preview */}
        {interimTranscript && (
          <div className="mx-3.5 mb-1.5 rounded-xl border border-[#FF4D2E]/30 bg-[#FF4D2E]/10 px-3 py-1.5 text-xs text-[#FFE2A8]">
            Listening: {interimTranscript}
          </div>
        )}

        {/* Command Bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void executePrompt(inputValue);
          }}
          className="border-t border-[rgba(255,200,120,0.12)] bg-white/[0.02] p-3"
        >
          <div className="flex items-center gap-2 rounded-2xl border border-[rgba(255,200,120,0.18)] bg-black/45 px-2.5 py-1.5 focus-within:border-[#FFB020]/60">
            <input
              ref={inputRef}
              type="text"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              placeholder="Ask FRIDAY or give a command..."
              className="min-w-0 flex-1 bg-transparent px-1.5 py-1 text-xs text-[#F4EFE6] placeholder-[#8C867A] outline-none"
            />
            <button
              type="button"
              onClick={handleToggleMic}
              title={coreState === 'listening' ? 'Stop Microphone' : 'Start Voice Input'}
              className={`rounded-xl p-2 transition-colors cursor-pointer ${
                coreState === 'listening'
                  ? 'bg-[#FF4D2E] text-white shadow-[0_0_14px_rgba(255,77,46,0.55)]'
                  : 'bg-white/[0.05] text-[#FFE2A8] hover:bg-white/[0.1]'
              }`}
            >
              {coreState === 'listening' ? <MicOff size={14} /> : <Mic size={14} />}
            </button>
            {canStop ? (
              <button
                type="button"
                onClick={() => void stopActiveInteraction()}
                title="Stop Execution (Esc)"
                className="rounded-xl bg-[#FF4D2E]/85 p-2 text-white hover:bg-[#FF4D2E] cursor-pointer"
              >
                <Square size={14} />
              </button>
            ) : (
              <button
                type="submit"
                disabled={!inputValue.trim()}
                title="Send Command"
                className="rounded-xl bg-[#FFB020] p-2 text-black transition-opacity disabled:opacity-35 cursor-pointer"
              >
                <SendHorizontal size={14} />
              </button>
            )}
          </div>
          <div className="mt-1.5 flex items-center justify-between px-1 font-mono-tech text-[9px] text-[#8C867A]">
            <span>
              {desktopState?.shortcuts?.toggleOverlay || 'Ctrl+Space'} toggle ·{' '}
              {desktopState?.shortcuts?.activateVoice || 'Ctrl+Shift+Space'} voice
            </span>
            <span>Esc stop / minimize</span>
          </div>
        </form>
      </div>
    </div>
  );
};
