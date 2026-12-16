import type {
  AppHistoryEntry,
  AppIconKey,
  CommandDefinition,
  CommandExecutionResult,
  NavSection,
} from '../types/friday';
import { computerService } from './computerService';

const NAV_KEYWORDS: Array<{ section: NavSection; label: string; phrases: string[] }> = [
  { section: 'home', label: 'Home', phrases: ['home', 'dashboard', 'main screen'] },
  { section: 'command', label: 'Command Matrix', phrases: ['commands', 'command matrix', 'command page'] },
  { section: 'voice', label: 'Voice Console', phrases: ['voice console', 'voice page', 'voice control'] },
  { section: 'vision', label: 'Computer Vision', phrases: ['vision', 'computer vision', 'screen vision', 'vision page'] },
  { section: 'chat', label: 'Chat Log', phrases: ['chat log', 'transcript', 'chat history', 'messages'] },
  { section: 'history', label: 'App History', phrases: ['app history', 'launch history', 'history'] },
  { section: 'system', label: 'System Telemetry', phrases: ['system info', 'system telemetry', 'system page', 'telemetry'] },
  { section: 'settings', label: 'Settings', phrases: ['settings', 'preferences', 'config'] },
];

const KNOWN_WEBSITES: Array<{ aliases: string[]; name: string; url: string }> = [
  { aliases: ['whatsapp', 'whatsapp web', 'whats app', 'whats app web'], name: 'WhatsApp Web', url: 'https://web.whatsapp.com' },
  { aliases: ['chatgpt', 'chat gpt'], name: 'ChatGPT', url: 'https://chatgpt.com' },
  { aliases: ['instagram', 'insta'], name: 'Instagram', url: 'https://www.instagram.com' },
  { aliases: ['linkedin'], name: 'LinkedIn', url: 'https://www.linkedin.com' },
  { aliases: ['reddit'], name: 'Reddit', url: 'https://www.reddit.com' },
  { aliases: ['discord'], name: 'Discord', url: 'https://discord.com/app' },
  { aliases: ['notion'], name: 'Notion', url: 'https://www.notion.so' },
  { aliases: ['figma'], name: 'Figma', url: 'https://www.figma.com' },
  { aliases: ['canva'], name: 'Canva', url: 'https://www.canva.com' },
  { aliases: ['netflix'], name: 'Netflix', url: 'https://www.netflix.com' },
  { aliases: ['twitter', 'x'], name: 'X', url: 'https://x.com' },
  { aliases: ['google drive', 'drive'], name: 'Google Drive', url: 'https://drive.google.com' },
  { aliases: ['google docs', 'docs'], name: 'Google Docs', url: 'https://docs.google.com' },
];

function matchKnownWebsite(cmd: string): { name: string; url: string } | null {
  if (!cmd || /\b(and|then)\b/i.test(cmd)) return null;
  const target = cmd.replace(/^(open|launch|go to|visit|show)\s+/i, '').trim();
  const known = KNOWN_WEBSITES.find((site) => site.aliases.includes(target));
  if (known) return { name: known.name, url: known.url };

  const domainMatch = /^(https?:\/\/)?([a-z0-9-]+(?:\.[a-z0-9-]+)+(?:\/\S*)?)$/i.exec(target);
  const looksLikeLocalFile =
    /\.(?:txt|md|json|js|jsx|ts|tsx|css|csv|pdf|png|jpe?g|gif|svg|docx?|xlsx?|pptx?|zip|rar|7z|exe|py|log)$/i.test(
      target
    );
  if (domainMatch && cmd !== target && (domainMatch[1] || !looksLikeLocalFile)) {
    const rawHost = domainMatch[2];
    const url = domainMatch[1] ? `${domainMatch[1]}${rawHost}` : `https://${rawHost}`;
    return { name: rawHost.split('/')[0], url };
  }
  return null;
}

function stripWakePrefix(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/^(?:hey|ok|okay|hi|yo)?\s*friday[,:\s]+/i, '')
    .replace(/[.!?]+$/, '')
    .trim();
}

async function launchRealWindowsApp(
  appId: string,
  fallbackName: string,
  iconKey: AppIconKey
) {
  try {
    const res = await computerService.openApp(appId);
    if (res.requiresConfirmation && res.confirmation) {
      return {
        ok: false,
        reply: `Confirmation required to launch ${fallbackName}.`,
        toastMessage: res.confirmation.summary,
      };
    }
    if (!res.ok) {
      return {
        ok: false,
        reply: res.error || `Failed to launch ${fallbackName}.`,
      };
    }
    return {
      ok: true,
      reply: res.message || `Opened ${res.appName || fallbackName}.`,
      targetName: res.appName || fallbackName,
      appId: res.appId || appId,
      iconKey,
    };
  } catch (err) {
    return {
      ok: false,
      reply: err instanceof Error ? err.message : `Unable to open ${fallbackName}.`,
    };
  }
}

/**
 * Extensible command-mapping registry.
 * Simple deterministic commands execute directly; multi-step natural-language
 * instructions (e.g. "Open Notepad and type Hello World") fall through to the AI tool layer.
 */
export const COMMAND_REGISTRY: CommandDefinition[] = [
  {
    id: 'stop-speaking',
    label: 'Stop Speaking',
    example: 'stop speaking',
    description: 'Immediately silences FRIDAY speech output.',
    category: 'Voice & Control',
    kind: 'control',
    match: (cmd) =>
      cmd === 'stop speaking' ||
      cmd === 'shut up' ||
      cmd === 'be quiet' ||
      cmd === 'silence' ||
      cmd === 'stop talking',
    execute: () => ({
      ok: true,
      reply: 'Standing by silently.',
      controlAction: { type: 'STOP_SPEAKING' },
    }),
  },
  {
    id: 'stop-listening',
    label: 'Stop Listening',
    example: 'stop listening',
    description: 'Turns off the active microphone listener.',
    category: 'Voice & Control',
    kind: 'control',
    match: (cmd) => cmd === 'stop listening' || cmd === 'mic off',
    execute: () => ({
      ok: true,
      reply: 'Microphone paused.',
      controlAction: { type: 'STOP_LISTENING' },
    }),
  },
  {
    id: 'mute-voice',
    label: 'Mute / Unmute Voice',
    example: 'mute voice',
    description: 'Toggles spoken voice replies on or off.',
    category: 'Voice & Control',
    kind: 'control',
    match: (cmd) =>
      cmd === 'mute' ||
      cmd === 'mute voice' ||
      cmd === 'voice off' ||
      cmd === 'unmute' ||
      cmd === 'voice on' ||
      cmd === 'turn on voice',
    execute: (_raw, cmd) => {
      const enable = cmd === 'unmute' || cmd === 'voice on' || cmd === 'turn on voice';
      return {
        ok: true,
        reply: enable ? 'Voice replies enabled, sir.' : 'Voice replies muted.',
        controlAction: { type: 'SET_SPEAK_REPLIES', enabled: enable },
      };
    },
  },
  {
    id: 'hands-free-mode',
    label: 'Hands-Free Mode',
    example: 'hands free on',
    description: 'Toggles continuous hands-free voice listening.',
    category: 'Voice & Control',
    kind: 'control',
    match: (cmd) =>
      cmd === 'hands free on' ||
      cmd === 'continuous voice on' ||
      cmd === 'hands free off' ||
      cmd === 'continuous voice off',
    execute: (_raw, cmd) => {
      const enable = cmd.endsWith('on');
      return {
        ok: true,
        reply: enable
          ? 'Hands-free continuous listening activated.'
          : 'Hands-free listening turned off.',
        controlAction: { type: 'SET_CONTINUOUS_VOICE', enabled: enable },
      };
    },
  },
  {
    id: 'navigate-ui',
    label: 'Navigate Interface',
    example: 'open settings',
    description: 'Switches between Home, Command, Voice, Chat Log, History, System, and Settings.',
    category: 'Voice & Control',
    kind: 'control',
    match: (cmd) =>
      NAV_KEYWORDS.some((n) =>
        n.phrases.some(
          (p) =>
            cmd === p ||
            cmd === `open ${p}` ||
            cmd === `go to ${p}` ||
            cmd === `go ${p}` ||
            cmd === `show ${p}`
        )
      ),
    execute: (_raw, cmd) => {
      const target = NAV_KEYWORDS.find((n) =>
        n.phrases.some(
          (p) =>
            cmd === p ||
            cmd === `open ${p}` ||
            cmd === `go to ${p}` ||
            cmd === `go ${p}` ||
            cmd === `show ${p}`
        )
      )!;
      return {
        ok: true,
        reply: `Opening ${target.label}.`,
        controlAction: { type: 'NAVIGATE', section: target.section },
      };
    },
  },
  {
    id: 'reopen-last-app',
    label: 'Reopen Last App',
    example: 'reopen last app',
    description: 'Reopens the most recently launched site or app.',
    category: 'Voice & Control',
    kind: 'control',
    match: (cmd) => cmd === 'reopen last app' || cmd === 'open last app',
    execute: () => ({
      ok: true,
      reply: 'Checking recent launches.',
      controlAction: { type: 'REOPEN_LAST_APP' },
    }),
  },
  {
    id: 'clear-logs',
    label: 'Clear Chat / History',
    example: 'clear chat',
    description: 'Clears saved transcript or app launch history.',
    category: 'Voice & Control',
    kind: 'control',
    match: (cmd) =>
      cmd === 'clear chat' ||
      cmd === 'clear transcript' ||
      cmd === 'clear history' ||
      cmd === 'clear app history',
    execute: (_raw, cmd) => {
      const isHistory = cmd.includes('history');
      return {
        ok: true,
        reply: isHistory ? 'App history cleared.' : 'Transcript log cleared.',
        controlAction: { type: isHistory ? 'CLEAR_HISTORY' : 'CLEAR_CHAT' },
      };
    },
  },
  {
    id: 'open-notepad',
    label: 'Open Notepad',
    example: 'open notepad',
    description: 'Launches real Windows Notepad on your desktop.',
    category: 'Windows Apps',
    kind: 'desktop_app',
    match: (cmd) => cmd === 'open notepad' || cmd === 'notepad',
    execute: () => launchRealWindowsApp('notepad', 'Notepad', 'notepad'),
  },
  {
    id: 'open-calculator',
    label: 'Open Calculator',
    example: 'open calculator',
    description: 'Launches real Windows Calculator on your desktop.',
    category: 'Windows Apps',
    kind: 'desktop_app',
    match: (cmd) => cmd === 'open calculator' || cmd === 'calculator' || cmd === 'open calc',
    execute: () => launchRealWindowsApp('calculator', 'Calculator', 'calculator'),
  },
  {
    id: 'open-explorer',
    label: 'Open File Explorer',
    example: 'open file explorer',
    description: 'Launches Windows File Explorer.',
    category: 'Windows Apps',
    kind: 'desktop_app',
    match: (cmd) =>
      cmd === 'open file explorer' || cmd === 'open explorer' || cmd === 'file explorer',
    execute: () => launchRealWindowsApp('explorer', 'File Explorer', 'explorer'),
  },
  {
    id: 'open-brave',
    label: 'Open Brave',
    example: 'open brave',
    description: 'Launches or focuses Brave Browser on Windows.',
    category: 'Windows Apps',
    kind: 'desktop_app',
    match: (cmd) => cmd === 'open brave' || cmd === 'brave' || cmd === 'open brave browser',
    execute: () => launchRealWindowsApp('brave', 'Brave Browser', 'globe'),
  },
  {
    id: 'open-chrome',
    label: 'Open Chrome',
    example: 'open chrome',
    description: 'Launches Google Chrome on Windows.',
    category: 'Windows Apps',
    kind: 'desktop_app',
    match: (cmd) => cmd === 'open chrome' || cmd === 'chrome' || cmd === 'open google chrome',
    execute: () => launchRealWindowsApp('chrome', 'Google Chrome', 'chrome'),
  },
  {
    id: 'open-vscode',
    label: 'Open VS Code',
    example: 'open vs code',
    description: 'Launches Visual Studio Code on Windows.',
    category: 'Windows Apps',
    kind: 'desktop_app',
    match: (cmd) => cmd === 'open vs code' || cmd === 'open vscode' || cmd === 'vscode',
    execute: () => launchRealWindowsApp('vscode', 'Visual Studio Code', 'vscode'),
  },
  {
    id: 'open-youtube',
    label: 'Open YouTube',
    example: 'open youtube',
    description: 'Opens YouTube in a new browser tab.',
    category: 'Web',
    kind: 'website',
    match: (cmd) => cmd === 'open youtube' || cmd === 'youtube',
    execute: (_raw, _cmd, opts) => {
      const url = 'https://www.youtube.com';
      if (opts?.autoOpenWebsites) window.open(url, '_blank', 'noopener,noreferrer');
      return {
        ok: true,
        reply: 'Opening YouTube in a new window.',
        targetName: 'YouTube',
        url,
        iconKey: 'youtube',
      };
    },
  },
  {
    id: 'search-youtube',
    label: 'Search YouTube',
    example: 'youtube ambient focus',
    description: 'Searches YouTube for a specific video or song.',
    category: 'Search',
    kind: 'website',
    match: (cmd) =>
      cmd.startsWith('youtube ') ||
      cmd.startsWith('search youtube ') ||
      (cmd.startsWith('play ') && cmd.includes(' on youtube')),
    execute: (_raw, cmd, opts) => {
      const query = cmd
        .replace(/^play\s+/, '')
        .replace(/\s+on youtube$/, '')
        .replace(/^(search\s+)?youtube\s+(for\s+)?/, '')
        .trim();
      const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;
      if (opts?.autoOpenWebsites) window.open(url, '_blank', 'noopener,noreferrer');
      return {
        ok: true,
        reply: `Pulling up YouTube results for "${query}".`,
        targetName: `YouTube: ${query}`,
        url,
        iconKey: 'youtube',
      };
    },
  },
  {
    id: 'open-spotify',
    label: 'Open Spotify',
    example: 'open spotify',
    description: 'Opens Spotify Web Player in a new tab.',
    category: 'Web',
    kind: 'website',
    match: (cmd) => cmd === 'open spotify' || cmd === 'spotify' || cmd.includes('play music'),
    execute: (_raw, _cmd, opts) => {
      const url = 'https://open.spotify.com';
      if (opts?.autoOpenWebsites) window.open(url, '_blank', 'noopener,noreferrer');
      return {
        ok: true,
        reply: 'Opening Spotify. Enjoy your session.',
        targetName: 'Spotify',
        url,
        iconKey: 'spotify',
      };
    },
  },
  {
    id: 'open-github',
    label: 'Open GitHub',
    example: 'open github',
    description: 'Opens GitHub dashboard in a new tab.',
    category: 'Web',
    kind: 'website',
    match: (cmd) => cmd === 'open github' || cmd === 'github',
    execute: (_raw, _cmd, opts) => {
      const url = 'https://github.com';
      if (opts?.autoOpenWebsites) window.open(url, '_blank', 'noopener,noreferrer');
      return {
        ok: true,
        reply: 'Opening GitHub repositories.',
        targetName: 'GitHub',
        url,
        iconKey: 'github',
      };
    },
  },
  {
    id: 'open-gmail',
    label: 'Open Gmail',
    example: 'open gmail',
    description: 'Opens Gmail inbox in a new tab.',
    category: 'Web',
    kind: 'website',
    match: (cmd) => cmd === 'open gmail' || cmd === 'gmail' || cmd === 'open email',
    execute: (_raw, _cmd, opts) => {
      const url = 'https://mail.google.com';
      if (opts?.autoOpenWebsites) window.open(url, '_blank', 'noopener,noreferrer');
      return {
        ok: true,
        reply: 'Opening Gmail inbox.',
        targetName: 'Gmail',
        url,
        iconKey: 'globe',
      };
    },
  },
  {
    id: 'open-whatsapp-and-web-apps',
    label: 'Open Web Apps',
    example: 'open whatsapp web',
    description: 'Opens WhatsApp Web, ChatGPT, Notion, Figma, or any domain URL in your active browser.',
    category: 'Web',
    kind: 'website',
    match: (cmd) => Boolean(matchKnownWebsite(cmd)),
    execute: (_raw, cmd, opts) => {
      const site = matchKnownWebsite(cmd)!;
      if (opts?.autoOpenWebsites) window.open(site.url, '_blank', 'noopener,noreferrer');
      return {
        ok: true,
        reply: `Opening ${site.name} in a new tab.`,
        targetName: site.name,
        url: site.url,
        iconKey: 'globe',
      };
    },
  },
  {
    id: 'search-web',
    label: 'Search the Web',
    example: 'search quantum computing',
    description: 'Runs a web search via Google.',
    category: 'Search',
    kind: 'website',
    match: (cmd) =>
      cmd.startsWith('search ') ||
      cmd.startsWith('google ') ||
      cmd.startsWith('look up ') ||
      cmd === 'search the web',
    execute: (_raw, cmd, opts) => {
      const query =
        cmd === 'search the web'
          ? 'latest technology briefing'
          : cmd
              .replace(/^(search\s+the\s+web|search\s+google\s+for|search\s+for|search|google|look\s+up)\s+/, '')
              .trim();
      const url = `https://www.google.com/search?q=${encodeURIComponent(query)}`;
      if (opts?.autoOpenWebsites) window.open(url, '_blank', 'noopener,noreferrer');
      return {
        ok: true,
        reply: `Searching the web for "${query}".`,
        targetName: `Search: ${query}`,
        url,
        iconKey: 'search',
      };
    },
  },
  {
    id: 'check-time',
    label: 'Current Time',
    example: 'what time is it',
    description: 'Reads local system clock from browser.',
    category: 'System',
    kind: 'info',
    match: (cmd) => cmd.includes('time') && cmd.split(' ').length <= 6,
    execute: () => ({
      ok: true,
      reply: `It is currently ${new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      })}.`,
    }),
  },
  {
    id: 'check-date',
    label: 'Current Date',
    example: 'what is the date',
    description: 'Reads local calendar date from browser.',
    category: 'System',
    kind: 'info',
    match: (cmd) => (cmd.includes('date') || cmd.includes('today')) && cmd.split(' ').length <= 6,
    execute: () => ({
      ok: true,
      reply: `Today is ${new Date().toLocaleDateString([], {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      })}.`,
    }),
  },
];

export interface ICommandService {
  executeCommand(
    rawInput: string,
    options?: { autoOpenWebsites?: boolean }
  ): Promise<CommandExecutionResult>;
  reopenEntry(
    entry: AppHistoryEntry
  ): Promise<{ ok: boolean; error?: string; toastMessage?: string }>;
}

export const commandService: ICommandService = {
  async executeCommand(rawInput, options = { autoOpenWebsites: true }) {
    const normalized = stripWakePrefix(rawInput);
    const matched = COMMAND_REGISTRY.find((def) => def.match(normalized));

    if (!matched) {
      return {
        handled: false,
        kind: 'unknown',
        reply: '',
      };
    }

    const result = await matched.execute(rawInput, normalized, options);

    return {
      handled: true,
      ok: result.ok !== false,
      kind: matched.kind,
      reply: result.reply,
      targetName: result.targetName,
      url: result.url,
      appId: result.appId,
      iconKey: result.iconKey,
      toastMessage: result.toastMessage,
      controlAction: result.controlAction,
    };
  },

  async reopenEntry(entry) {
    if (entry.kind === 'website' && entry.url) {
      window.open(entry.url, '_blank', 'noopener,noreferrer');
      return { ok: true };
    }
    const target = entry.appId || entry.name;
    try {
      const res = await computerService.openApp(target);
      if (!res.ok) {
        return { ok: false, error: res.error || `Failed to reopen ${entry.name}.` };
      }
      return { ok: true, toastMessage: res.message };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : `Failed to reopen ${entry.name}.`,
      };
    }
  },
};
