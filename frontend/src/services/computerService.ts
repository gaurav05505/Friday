export interface ComputerStatusResponse {
  ok: boolean;
  platform: string;
  enabled: boolean;
  emergencyStopped: boolean;
  activeOperations: number;
  screen: { width: number; height: number } | null;
  cursor: { x: number; y: number } | null;
  registeredApps: Array<{
    id: string;
    name: string;
    aliases: string[];
    sensitive: boolean;
  }>;
}

export interface ComputerActionResponse {
  ok: boolean;
  message?: string;
  error?: string;
  code?: string;
  appId?: string;
  appName?: string;
  requiresConfirmation?: boolean;
  confirmation?: {
    token: string;
    summary: string;
    expiresAt: number;
  };
  [key: string]: unknown;
}

const COMPUTER_API_BASE = import.meta.env.DEV
  ? '/api/computer'
  : 'http://localhost:5000/api/computer';

async function postJson<T>(endpoint: string, body: Record<string, unknown> = {}): Promise<T> {
  const res = await fetch(`${COMPUTER_API_BASE}${endpoint}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  const text = await res.text();
  let data: Record<string, unknown> = {};
  try {
    data = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    throw new Error(
      res.status >= 500
        ? 'Backend server unreachable on port 5000.'
        : `Invalid response (${res.status}).`
    );
  }

  if (!res.ok && res.status !== 409) {
    const msg =
      (typeof data.error === 'string' && data.error) ||
      (res.status >= 500 ? 'Backend computer-control error.' : `Request failed (${res.status})`);
    throw new Error(msg);
  }

  return data as T;
}

export const computerService = {
  async getStatus(): Promise<ComputerStatusResponse | null> {
    try {
      const res = await fetch(`${COMPUTER_API_BASE}/status`);
      if (!res.ok) return null;
      return (await res.json()) as ComputerStatusResponse;
    } catch {
      return null;
    }
  },

  async setConfig(patch: {
    enabled?: boolean;
    emergencyStopped?: boolean;
  }): Promise<{ ok: boolean; enabled: boolean; emergencyStopped: boolean }> {
    return postJson('/config', patch);
  },

  async emergencyStop(): Promise<ComputerActionResponse> {
    return postJson('/emergency-stop', {});
  },

  async confirmAction(token: string): Promise<ComputerActionResponse> {
    return postJson('/confirm', { token });
  },

  async openApp(app: string, targetPath?: string): Promise<ComputerActionResponse> {
    return postJson('/open-app', { app, targetPath });
  },

  async moveMouse(params: {
    x?: number;
    y?: number;
    preset?: string;
  }): Promise<ComputerActionResponse> {
    return postJson('/mouse/move', params);
  },

  async clickMouse(params: {
    button?: 'left' | 'right' | 'middle';
    doubleClick?: boolean;
    x?: number;
    y?: number;
  }): Promise<ComputerActionResponse> {
    return postJson('/mouse/click', params);
  },

  async scrollMouse(params: {
    direction: 'up' | 'down' | 'left' | 'right';
    amount?: number;
  }): Promise<ComputerActionResponse> {
    return postJson('/mouse/scroll', params);
  },

  async typeText(text: string, pressEnter = false): Promise<ComputerActionResponse> {
    return postJson('/keyboard/type', { text, pressEnter });
  },

  async pressKeys(keys: string[] | string): Promise<ComputerActionResponse> {
    return postJson('/keyboard/press', { keys });
  },

  async takeScreenshot(save = true): Promise<ComputerActionResponse> {
    return postJson('/screenshot', { save, includeBase64: true });
  },
};
