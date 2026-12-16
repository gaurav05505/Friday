export type CoreState = 'idle' | 'listening' | 'thinking' | 'speaking';

export type NavSection =
  | 'home'
  | 'command'
  | 'voice'
  | 'vision'
  | 'chat'
  | 'history'
  | 'system'
  | 'settings';

export type ExecutionKind = 'website' | 'desktop_app' | 'info' | 'control' | 'unknown';

export type ControlAction =
  | { type: 'NAVIGATE'; section: NavSection }
  | { type: 'STOP_SPEAKING' }
  | { type: 'STOP_LISTENING' }
  | { type: 'SET_SPEAK_REPLIES'; enabled: boolean }
  | { type: 'SET_CONTINUOUS_VOICE'; enabled: boolean }
  | { type: 'CLEAR_CHAT' }
  | { type: 'CLEAR_HISTORY' }
  | { type: 'REOPEN_LAST_APP' };

export interface CommandDefinition {
  id: string;
  label: string;
  example: string;
  description: string;
  category: 'Web' | 'Windows Apps' | 'System' | 'Search' | 'Voice & Control';
  kind: ExecutionKind;
  match: (normalized: string) => boolean;
  execute: (
    raw: string,
    normalized: string,
    options?: { autoOpenWebsites?: boolean }
  ) =>
    | Promise<{
        ok?: boolean;
        reply: string;
        targetName?: string;
        url?: string;
        appId?: string;
        iconKey?: AppIconKey;
        toastMessage?: string;
        controlAction?: ControlAction;
      }>
    | {
        ok?: boolean;
        reply: string;
        targetName?: string;
        url?: string;
        appId?: string;
        iconKey?: AppIconKey;
        toastMessage?: string;
        controlAction?: ControlAction;
      };
}

export type AppIconKey =
  | 'youtube'
  | 'spotify'
  | 'vscode'
  | 'chrome'
  | 'github'
  | 'terminal'
  | 'notion'
  | 'notepad'
  | 'calculator'
  | 'explorer'
  | 'search'
  | 'globe';

export interface CommandExecutionResult {
  handled: boolean;
  ok?: boolean;
  kind: ExecutionKind;
  reply: string;
  targetName?: string;
  url?: string;
  appId?: string;
  iconKey?: AppIconKey;
  toastMessage?: string;
  controlAction?: ControlAction;
}

export interface VisionElement {
  id: string;
  type: string;
  label: string;
  visibleText: string;
  bounds: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  center: {
    x: number;
    y: number;
  };
  confidence: number;
  interactive: boolean;
}

export interface VisionAnalyzeResult {
  ok: boolean;
  model: string;
  capturedAt: string;
  activeApplication: string;
  visibleWindows?: string[];
  screenWidth: number;
  screenHeight: number;
  summary: string;
  elements: VisionElement[];
  screenshot?: {
    dataUrl: string;
    width: number;
    height: number;
    sizeBytes: number;
  };
}

export interface VisionLocateResult {
  ok: boolean;
  query: string;
  model: string;
  capturedAt: string;
  activeApplication: string;
  screenWidth: number;
  screenHeight: number;
  found: boolean;
  ambiguous: boolean;
  summary: string;
  message: string;
  matches: VisionElement[];
  bestMatch: VisionElement | null;
  screenshot?: {
    dataUrl: string;
    width: number;
    height: number;
    sizeBytes: number;
  };
}

export interface VisionStatusResult {
  ok: boolean;
  configured: boolean;
  provider: string;
  baseUrl: string;
  model: string;
  minConfidence: number;
}

export interface ComputerToolEvent {
  type: 'tool_start' | 'tool_result';
  tool: string;
  ok?: boolean;
  args?: Record<string, unknown>;
  result?: {
    ok?: boolean;
    appId?: string;
    appName?: string;
    url?: string;
    title?: string;
    browserName?: string;
    activeApplication?: string;
    filename?: string;
    filePath?: string;
    dataUrl?: string;
    message?: string;
    element?: VisionElement;
    [key: string]: unknown;
  };
  error?: string;
}

export interface PendingConfirmation {
  token: string;
  summary: string;
  expiresAt: number;
}

export type AgentTaskState = 'IDLE' | 'PLANNING' | 'AWAITING_APPROVAL' | 'EXECUTING' | 'OBSERVING' | 'RECOVERING' | 'PAUSED' | 'COMPLETED' | 'FAILED' | 'CANCELLED';
export interface AgentTaskStep { id: string; description: string; tool: string; args?: Record<string, unknown>; successCondition: string; status: string; }
export interface AgentTaskSnapshot {
  id: string; originalRequest: string; objective: string; plan: AgentTaskStep[]; currentStep: number;
  completedSteps: number[]; failedSteps: Array<{ step: number; error: string }>; history: Array<Record<string, unknown>>;
  latestObservation: string | null; retryCount: number; state: AgentTaskState; startedAt: string; completedAt: string | null;
  finalResult: string | null; lastEventSequence: number; approval: { token?: string; summary: string; manual?: boolean; kind?: 'approval' | 'clarification' } | null;
}
export interface AgentTaskEvent { type: string; taskId: string; timestamp?: string; sequence?: number; [key: string]: unknown; }

export interface TranscriptEntry {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  isoTime: string;
  streaming?: boolean;
  fromStream?: boolean;
  commandKind?: ExecutionKind;
  url?: string;
  screenshotDataUrl?: string;
}

export interface AppHistoryEntry {
  id: string;
  name: string;
  command: string;
  kind: 'website' | 'desktop_app';
  url?: string;
  appId?: string;
  iconKey: AppIconKey;
  openedAt: string;
  isoTime: string;
}

export interface SystemSnapshot {
  isMockRam: boolean;
  ramUsedGb: number;
  ramTotalGb: number;
  ramPercent: number;
  cpuPercent: number;
  cpuCores: number;
  batteryPercent: number;
  batteryCharging: boolean;
  uptimeMinutes: number;
  browserPlatform: string;
}

export interface FridaySettings {
  autoOpenWebsites: boolean;
  speakReplies: boolean;
  continuousVoice: boolean;
  computerControlEnabled: boolean;
  ambientParticles: boolean;
  soundEffects: boolean;
}

export interface ToastNotice {
  id: string;
  title: string;
  subtitle?: string;
  tone: 'gold' | 'ember';
}
