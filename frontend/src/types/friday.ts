export type CoreState = 'idle' | 'listening' | 'thinking' | 'speaking';

export type NavSection =
  | 'home'
  | 'command'
  | 'voice'
  | 'chat'
  | 'history'
  | 'system'
  | 'settings';

export type ExecutionKind = 'website' | 'desktop_sim' | 'info' | 'unknown';

export interface CommandDefinition {
  id: string;
  label: string;
  example: string;
  description: string;
  category: 'Web' | 'Desktop (Simulated)' | 'System' | 'Search';
  kind: ExecutionKind;
  match: (normalized: string) => boolean;
  execute: (raw: string, normalized: string) => {
    reply: string;
    targetName?: string;
    url?: string;
    iconKey?: AppIconKey;
    toastMessage?: string;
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
  | 'search'
  | 'globe';

export interface CommandExecutionResult {
  handled: boolean;
  kind: ExecutionKind;
  reply: string;
  targetName?: string;
  url?: string;
  iconKey?: AppIconKey;
  toastMessage?: string;
}

export interface TranscriptEntry {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  isoTime: string;
  commandKind?: ExecutionKind;
  url?: string;
}

export interface AppHistoryEntry {
  id: string;
  name: string;
  command: string;
  kind: 'website' | 'desktop_sim';
  url?: string;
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
  ambientParticles: boolean;
  soundEffects: boolean;
}

export interface ToastNotice {
  id: string;
  title: string;
  subtitle?: string;
  tone: 'gold' | 'ember';
}
