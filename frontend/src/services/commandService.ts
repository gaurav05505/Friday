import type {
  AppHistoryEntry,
  CommandDefinition,
  CommandExecutionResult,
} from '../types/friday';

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Extensible command-mapping registry.
 * Add new commands by appending an entry to COMMAND_REGISTRY.
 */
export const COMMAND_REGISTRY: CommandDefinition[] = [
  {
    id: 'open-youtube',
    label: 'Open YouTube',
    example: 'open youtube',
    description: 'Opens YouTube in a new browser tab.',
    category: 'Web',
    kind: 'website',
    match: (cmd) => cmd === 'open youtube' || cmd === 'youtube',
    execute: () => ({
      reply: 'Opening YouTube in a new window.',
      targetName: 'YouTube',
      url: 'https://www.youtube.com',
      iconKey: 'youtube',
    }),
  },
  {
    id: 'search-youtube',
    label: 'Search YouTube',
    example: 'youtube ambient focus',
    description: 'Searches YouTube for a specific topic.',
    category: 'Search',
    kind: 'website',
    match: (cmd) => cmd.startsWith('youtube ') || cmd.startsWith('search youtube '),
    execute: (_raw, cmd) => {
      const query = cmd.replace(/^(search\s+)?youtube\s+/, '').trim();
      return {
        reply: `Pulling up YouTube results for "${query}".`,
        targetName: `YouTube: ${query}`,
        url: `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`,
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
    execute: () => ({
      reply: 'Opening Spotify. Enjoy your session.',
      targetName: 'Spotify',
      url: 'https://open.spotify.com',
      iconKey: 'spotify',
    }),
  },
  {
    id: 'open-github',
    label: 'Open GitHub',
    example: 'open github',
    description: 'Opens GitHub dashboard in a new tab.',
    category: 'Web',
    kind: 'website',
    match: (cmd) => cmd === 'open github' || cmd === 'github',
    execute: () => ({
      reply: 'Opening GitHub repositories.',
      targetName: 'GitHub',
      url: 'https://github.com',
      iconKey: 'github',
    }),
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
      cmd === 'search the web',
    execute: (_raw, cmd) => {
      const query =
        cmd === 'search the web'
          ? 'latest technology briefing'
          : cmd.replace(/^(search\s+the\s+web|search|google)\s+/, '').trim();
      return {
        reply: `Searching the web for "${query}".`,
        targetName: `Search: ${query}`,
        url: `https://www.google.com/search?q=${encodeURIComponent(query)}`,
        iconKey: 'search',
      };
    },
  },
  {
    id: 'open-chrome',
    label: 'Open Chrome',
    example: 'open chrome',
    description: 'Simulates launching the Chrome desktop browser.',
    category: 'Desktop (Simulated)',
    kind: 'desktop_sim',
    match: (cmd) => cmd === 'open chrome' || cmd === 'chrome',
    execute: () => ({
      reply: 'Chrome launch simulated — desktop process hook is in mock mode.',
      targetName: 'Google Chrome',
      iconKey: 'chrome',
      toastMessage: 'Simulated Desktop Launch: Google Chrome',
    }),
  },
  {
    id: 'open-vscode',
    label: 'Open VS Code',
    example: 'open vs code',
    description: 'Simulates launching Visual Studio Code.',
    category: 'Desktop (Simulated)',
    kind: 'desktop_sim',
    match: (cmd) => cmd === 'open vs code' || cmd === 'open vscode' || cmd === 'vscode',
    execute: () => ({
      reply: 'Visual Studio Code workspace simulated. Ready for native IPC hook.',
      targetName: 'VS Code',
      iconKey: 'vscode',
      toastMessage: 'Simulated Desktop Launch: Visual Studio Code',
    }),
  },
  {
    id: 'open-terminal',
    label: 'Open Terminal',
    example: 'open terminal',
    description: 'Simulates opening your local shell terminal.',
    category: 'Desktop (Simulated)',
    kind: 'desktop_sim',
    match: (cmd) => cmd === 'open terminal' || cmd === 'terminal',
    execute: () => ({
      reply: 'Terminal shell launch simulated.',
      targetName: 'Terminal',
      iconKey: 'terminal',
      toastMessage: 'Simulated Desktop Launch: Terminal',
    }),
  },
  {
    id: 'open-notion',
    label: 'Open Notion',
    example: 'open notion',
    description: 'Simulates launching Notion desktop workspace.',
    category: 'Desktop (Simulated)',
    kind: 'desktop_sim',
    match: (cmd) => cmd === 'open notion' || cmd === 'notion',
    execute: () => ({
      reply: 'Notion workspace launch simulated.',
      targetName: 'Notion',
      iconKey: 'notion',
      toastMessage: 'Simulated Desktop Launch: Notion',
    }),
  },
  {
    id: 'check-time',
    label: 'Current Time',
    example: 'what time is it',
    description: 'Reads local system clock from browser.',
    category: 'System',
    kind: 'info',
    match: (cmd) => cmd.includes('time'),
    execute: () => ({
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
    match: (cmd) => cmd.includes('date') || cmd.includes('today'),
    execute: () => ({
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
  reopenEntry(entry: AppHistoryEntry): { ok: boolean; toastMessage?: string };
}

export const commandService: ICommandService = {
  async executeCommand(rawInput, options = { autoOpenWebsites: true }) {
    const normalized = rawInput.toLowerCase().trim();
    await delay(420);

    const matched = COMMAND_REGISTRY.find((def) => def.match(normalized));
    if (!matched) {
      return {
        handled: false,
        kind: 'unknown',
        reply: '',
      };
    }

    const result = matched.execute(rawInput, normalized);

    if (matched.kind === 'website' && result.url && options.autoOpenWebsites) {
      window.open(result.url, '_blank', 'noopener,noreferrer');
    }

    return {
      handled: true,
      kind: matched.kind,
      reply: result.reply,
      targetName: result.targetName,
      url: result.url,
      iconKey: result.iconKey,
      toastMessage: result.toastMessage,
    };
  },

  reopenEntry(entry) {
    if (entry.kind === 'website' && entry.url) {
      window.open(entry.url, '_blank', 'noopener,noreferrer');
      return { ok: true };
    }
    return {
      ok: true,
      toastMessage: `Simulated Desktop Relaunch: ${entry.name}`,
    };
  },
};
