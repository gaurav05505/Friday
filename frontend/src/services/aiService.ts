import type { ComputerToolEvent, PendingConfirmation } from '../types/friday';

export interface ChatHistoryMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface StreamReplyCallbacks {
  onToken: (fullText: string, delta: string) => void;
  onSentence: (sentence: string) => void;
  onToolEvent?: (event: ComputerToolEvent) => void;
  onConfirmation?: (confirmation: PendingConfirmation) => void;
  onDone: (fullText: string) => void;
}

export interface IAiService {
  generateReply(prompt: string, history?: ChatHistoryMessage[]): Promise<string>;
  streamReply(
    prompt: string,
    history: ChatHistoryMessage[],
    callbacks: StreamReplyCallbacks
  ): Promise<void>;
}

const API_BASE = import.meta.env.DEV ? '/api' : 'http://localhost:5000/api';
const AI_API_URL = `${API_BASE}/ask`;
const AI_STREAM_URL = `${API_BASE}/ask/stream`;
const AI_TIMEOUT_MS = 35000;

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

function popSpeakableChunks(buffer: string): { chunks: string[]; remainder: string } {
  const chunks: string[] = [];
  let rest = buffer;

  while (rest.length > 0) {
    const sentenceMatch = /^([\s\S]*?[.!?]+)(?:\s+|$)([\s\S]*)$/.exec(rest);
    if (sentenceMatch && sentenceMatch[1].trim().length >= 4) {
      chunks.push(sentenceMatch[1].trim());
      rest = sentenceMatch[2];
      continue;
    }

    if (rest.length >= 110) {
      const clauseMatch = /^([\s\S]{40,}?[,;:])\s+([\s\S]*)$/.exec(rest);
      if (clauseMatch) {
        chunks.push(clauseMatch[1].trim());
        rest = clauseMatch[2];
        continue;
      }
      const spaceIdx = rest.lastIndexOf(' ', 105);
      if (spaceIdx > 45) {
        chunks.push(rest.slice(0, spaceIdx).trim());
        rest = rest.slice(spaceIdx + 1);
        continue;
      }
    }

    break;
  }

  return { chunks, remainder: rest };
}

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

      const rawText = await res.text();
      let data: { reply?: string; error?: string } = {};
      try {
        data = rawText ? (JSON.parse(rawText) as { reply?: string; error?: string }) : {};
      } catch {
        // Vite proxy returns empty/HTML 500 when backend on port 5000 is down
      }

      if (!res.ok) {
        throw new Error(
          data.error ||
            (res.status >= 500
              ? 'Backend server is not running on port 5000'
              : `AI request failed (${res.status})`)
        );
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
      return `Backend AI offline (${reason}). Make sure "npm run dev" is running in backend/ on port 5000.`;
    }
  },

  async streamReply(
    prompt,
    history,
    { onToken, onSentence, onToolEvent, onConfirmation, onDone }
  ) {
    const controller = new AbortController();
    let timer = setTimeout(() => controller.abort(), AI_TIMEOUT_MS);
    const resetWatchdog = () => {
      clearTimeout(timer);
      timer = setTimeout(() => controller.abort(), AI_TIMEOUT_MS);
    };

    let fullText = '';

    try {
      const res = await fetch(AI_STREAM_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, history }),
        signal: controller.signal,
      });

      if (!res.ok || !res.body) {
        throw new Error(`Stream HTTP ${res.status}`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let sseBuffer = '';
      let sentenceBuffer = '';

      while (true) {
        resetWatchdog();
        const { value, done } = await reader.read();
        if (done) break;

        sseBuffer += decoder.decode(value, { stream: true });
        const events = sseBuffer.split(/\r?\n\r?\n/);
        sseBuffer = events.pop() || '';

        for (const rawEvent of events) {
          const line = rawEvent
            .split('\n')
            .find((l) => l.startsWith('data:'));
          if (!line) continue;

          const payloadText = line.slice(5).trim();
          if (!payloadText) continue;

          const parsed = JSON.parse(payloadText) as {
            token?: string;
            done?: boolean;
            error?: string;
            toolEvent?: ComputerToolEvent;
            confirmation?: PendingConfirmation;
          };

          if (parsed.error) {
            throw new Error(parsed.error);
          }

          if (parsed.toolEvent) {
            onToolEvent?.(parsed.toolEvent);
          }

          if (parsed.confirmation) {
            onConfirmation?.(parsed.confirmation);
          }

          if (parsed.token) {
            fullText += parsed.token;
            sentenceBuffer += parsed.token;
            onToken(fullText, parsed.token);

            const { chunks, remainder } = popSpeakableChunks(sentenceBuffer);
            sentenceBuffer = remainder;
            for (const chunk of chunks) {
              onSentence(chunk);
            }
          }
        }
      }

      clearTimeout(timer);
      const tail = sentenceBuffer.trim();
      if (tail) {
        onSentence(tail);
      }

      const finalText = fullText.trim() || "I didn't get a response.";
      if (!fullText.trim()) {
        onToken(finalText, finalText);
        onSentence(finalText);
      }
      onDone(finalText);
    } catch (err) {
      clearTimeout(timer);

      if (!fullText.trim()) {
        const reply = await this.generateReply(prompt, history);
        onToken(reply, reply);
        onSentence(reply);
        onDone(reply);
        return;
      }

      const fallback = `${fullText.trim()} (stream interrupted: ${
        err instanceof Error ? err.message : 'network error'
      })`;
      onToken(fallback, '');
      onDone(fallback);
    }
  },
};
