import type {
  AppHistoryEntry,
  FridaySettings,
  TranscriptEntry,
} from '../types/friday';

const KEYS = {
  transcript: 'friday.ui.transcript.v1',
  history: 'friday.ui.appHistory.v1',
  settings: 'friday.ui.settings.v2',
} as const;

export const DEFAULT_SETTINGS: FridaySettings = {
  autoOpenWebsites: true,
  speakReplies: true,
  continuousVoice: false,
  computerControlEnabled: true,
  ambientParticles: true,
  soundEffects: false,
};

function safeParse<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export const storageService = {
  loadTranscript(): TranscriptEntry[] {
    if (typeof window === 'undefined') return [];
    return safeParse<TranscriptEntry[]>(localStorage.getItem(KEYS.transcript), []);
  },

  saveTranscript(entries: TranscriptEntry[]): void {
    if (typeof window === 'undefined') return;
    localStorage.setItem(KEYS.transcript, JSON.stringify(entries.slice(0, 120)));
  },

  clearTranscript(): void {
    if (typeof window === 'undefined') return;
    localStorage.removeItem(KEYS.transcript);
  },

  loadAppHistory(): AppHistoryEntry[] {
    if (typeof window === 'undefined') return [];
    return safeParse<AppHistoryEntry[]>(localStorage.getItem(KEYS.history), []);
  },

  saveAppHistory(entries: AppHistoryEntry[]): void {
    if (typeof window === 'undefined') return;
    localStorage.setItem(KEYS.history, JSON.stringify(entries.slice(0, 80)));
  },

  clearAppHistory(): void {
    if (typeof window === 'undefined') return;
    localStorage.removeItem(KEYS.history);
  },

  loadSettings(): FridaySettings {
    if (typeof window === 'undefined') return DEFAULT_SETTINGS;
    return {
      ...DEFAULT_SETTINGS,
      ...safeParse<Partial<FridaySettings>>(localStorage.getItem(KEYS.settings), {}),
    };
  },

  saveSettings(settings: FridaySettings): void {
    if (typeof window === 'undefined') return;
    localStorage.setItem(KEYS.settings, JSON.stringify(settings));
  },
};
