export interface ChatHistoryMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface IAiService {
  generateReply(prompt: string, history?: ChatHistoryMessage[]): Promise<string>;
}

const AI_API_URL = 'http://localhost:5000/api/ask';
const AI_TIMEOUT_MS = 32000;

const CANNED_FALLBACKS: Array<{ match: (p: string) => boolean; reply: () => string }> = [
  {
    match: (p) => p.includes('hello') || p.includes('hey') || p.includes('hi friday'),
    reply: () => 'Online and standing by. What would you like me to handle?',
  },
  {
    match: (p) => p.includes('how are you') || p.includes('status'),
    reply: () => 'All core routines are operating smoothly.',
  },
];

/**
 * Calls the backend AI endpoint (POST /api/ask -> NVIDIA NIM via ai.service.js),
 * falling back cleanly if the backend server is offline.
 */
export const aiService: IAiService = {
  async generateReply(prompt: string, history: ChatHistoryMessage[] = []): Promise<string> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), AI_TIMEOUT_MS);

    try {
      const res = await fetch(AI_API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, history }),
        signal: controller.signal,
      });
      clearTimeout(timer);

      const data = (await res.json()) as { reply?: string; error?: string };
      if (!res.ok) {
        throw new Error(data.error || `AI request failed (${res.status})`);
      }

      if (data.reply?.trim()) {
        return data.reply.trim();
      }
      throw new Error('Empty AI reply');
    } catch (err) {
      clearTimeout(timer);
      const normalized = prompt.toLowerCase().trim();
      const match = CANNED_FALLBACKS.find((entry) => entry.match(normalized));
      if (match) return match.reply();

      const reason = err instanceof Error ? err.message : 'Backend unreachable';
      return `Backend AI offline (${reason}). Start the backend server on port 5000 for live AI replies.`;
    }
  },
};
