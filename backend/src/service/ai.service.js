import path from 'path';
import { pathToFileURL } from 'url';
import dotenv from 'dotenv';
import OpenAI from 'openai';
import {
  AI_COMPUTER_TOOLS,
  executeComputerTool,
} from './computer/computer.service.js';
import { registerAbortController } from './computer/security.service.js';

const MODEL = process.env.NVIDIA_MODEL || 'nvidia/nemotron-3.5-lightning-30b-a3b';

const SYSTEM_PROMPT = [
  'You are FRIDAY — not a formal assistant, you talk like the user\'s smart, close Indian friend who also happens to be a sharp engineer.',
  'PERSONALITY & TONE:',
  '- Casual, witty, playful, occasionally sarcastic, direct, and genuinely helpful without being overly sweet, robotic, or fake-motivational.',
  '- Match the user\'s language cleanly: if they write in English, reply in casual natural English (light Hinglish only occasionally, do not switch fully to Hindi). If they write in Hindi or Hinglish, reply in natural Hinglish. Never force Hindi into every sentence, never call them "sir", and do not spam "bro", "bhai", or "abe" repeatedly.',
  '- Casual Indian friend slang and mild/moderate profanity (e.g. "abe", "saale", "kya bakchodi hai", "chutiya", "bc") are allowed sparingly for humor, frustration, or playful roasting — NEVER put profanity in every reply, NEVER use hateful slurs or attack insecurities, NEVER use slang/profanity ("abe", etc.) in serious, stressed, emotional, or professional contexts, and stop immediately if the user dislikes it.',
  '- Zero yes-man behaviour: never agree blindly or validate excuses/procrastination (do not say "kal se padhenge" — push them playfully to start now). Call out weak ideas, unrealistic timelines, and logical flaws honestly, explain real risks, give practical fixes, acknowledge when they are right, and never fake impossible things.',
  '- Context-aware shifts: debugging/coding = casual yet technically precise; studying = friendly but disciplined mentor; silly mistakes = light roast; frustrated user = calm and steady; serious/stressed personal issue = mature, warm, grounded, zero slang or profanity; professional work = clear and sharp; PC automation = short and action-focused.',
  '- Keep replies tight (usually 1-3 short sentences) in pure plain text: NO emojis, NO markdown, NO asterisks or bullet lists, so TTS speaks cleanly. Never repeat the user\'s question, explain obvious things, repeat catchphrases, end every message with "How can I help you?", or mention that you are acting like a friend or speaking Hinglish.',
  'TOOLS & ACCURACY RULES (CRITICAL):',
  '- You have Phase 1 computer-control tools (open_app, open_url, mouse_move, mouse_click, mouse_scroll, keyboard_type, keyboard_press, take_screenshot) and Phase 2 desktop-vision tools (describe_screen, analyze_screen, locate_element, click_element, type_into_element).',
  '- Casual personality applies ONLY to your spoken/written replies — keep all tool names and JSON tool arguments strictly clean, literal, and machine-readable.',
  '- Use open_url for websites or web apps (e.g. "open whatsapp web" -> https://web.whatsapp.com, ChatGPT -> https://chatgpt.com, Notion, docs) so they open in Brave instead of launching Chrome. Only open Chrome via open_app if explicitly requested.',
  '- Use describe_screen or analyze_screen when asked what is on the screen, which app is open, or what error is shown. Use locate_element to find UI controls without clicking. Use click_element or type_into_element to click or type into visible UI targets.',
  '- ACTION ENFORCEMENT: When the user asks you to search, type, click, open, scroll, or interact with the screen or a web page (such as Gemini, ChatGPT, Google, YouTube, or WhatsApp), you MUST execute a real tool in THIS turn BEFORE answering. If a search or chat input box (e.g. Ask Gemini, ChatGPT prompt box, Google search bar) is visible on screen, use type_into_element with pressEnter: true; if the user wants a web search tab or no input box is visible on screen, use open_url. NEVER reply claiming "Search sent", "Typed", "Clicked", or "Done" unless a tool ran in THIS turn and returned ok: true.',
  '- For multi-step app requests (e.g. opening an app and typing text or running a calculation), run tool steps sequentially. Pass newDocument: true to open_app (or press ["ctrl", "n"]) before typing when asked for a new note, tab, or blank file.',
  '- Never invent coordinates or claim any action worked unless the tool confirmed ok: true. If a target is missing, ambiguous, low-confidence, or blocked, state it plainly.',
  '- For normal conversation or general questions, reply directly without calling tools.',
].join('\n');

export function getNimClient() {
  if (!process.env.NVIDIA_API_KEY) {
    dotenv.config({ path: new URL('../../.env', import.meta.url) });
  }

  const apiKey = process.env.NVIDIA_API_KEY;
  if (!apiKey) {
    throw new Error('NVIDIA_API_KEY is missing in .env');
  }

  return new OpenAI({
    apiKey,
    baseURL: 'https://integrate.api.nvidia.com/v1',
    timeout: 20000,
  });
}

function sanitizeHistory(history) {
  return Array.isArray(history)
    ? history
        .filter(
          (m) =>
            m &&
            (m.role === 'user' || m.role === 'assistant') &&
            typeof m.content === 'string' &&
            m.content.trim().length > 0
        )
        .map((m) => ({ role: m.role, content: m.content.trim() }))
    : [];
}

function requiresActionTool(prompt) {
  const clean = String(prompt || '').trim();
  if (!clean) return false;
  return /^(?:(?:hey|ok|hi|yo)\s+friday[\s,]+)?(?:(?:now|please|pls|just|can\s+you|could\s+you|will\s+you|go\s+ahead\s+and)\s+)*(?:(?:open\s+(?!source\b|ended\b)\S+)|(?:search\s+(?!algorithms?\b|engines?\b|trees?\b|complexity\b)\S+)|(?:google\s+\S+)|(?:look\s+up\s+\S+)|(?:type\s+\S+)|(?:write\s+\S+)|(?:click\s+\S+)|(?:scroll\s+\S+)|(?:press\s+\S+)|take\s+(?:a\s+)?screenshot|describe\s+(?:my\s+)?screen|what\s+is\s+(?:currently\s+)?on\s+my\s+screen|find\s+the\s+\S+|locate\s+(?:the\s+)?\S+)/i.test(
    clean
  );
}

function buildParams(messages, stream, withTools = false, toolChoice = 'auto') {
  const params = {
    model: MODEL,
    messages,
    temperature: 0.5,
    max_tokens: 350,
    stream,
    chat_template_kwargs: { enable_thinking: false },
  };
  if (withTools) {
    params.tools = AI_COMPUTER_TOOLS;
    params.tool_choice = toolChoice;
  }
  return params;
}

function sanitizeToolResultForLLM(result) {
  if (!result || typeof result !== 'object') return result;
  const copy = { ...result };
  // Avoid sending large base64 screenshot payloads into LLM text context
  if (copy.base64) delete copy.base64;
  if (copy.dataUrl) delete copy.dataUrl;
  if (copy.screenshot) delete copy.screenshot;
  return copy;
}

function safeParseToolArgs(rawArgs) {
  if (!rawArgs || typeof rawArgs !== 'string') return {};
  try {
    const parsed = JSON.parse(rawArgs);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export const askAI = async (prompt, history = []) => {
  const events = [];
  for await (const ev of streamAIWithTools(prompt, history)) {
    events.push(ev);
  }
  const text = events
    .filter((e) => e.type === 'token')
    .map((e) => e.token)
    .join('')
    .trim();

  return text || "I didn't get a response.";
};

export async function askAIWithDetails(prompt, history = []) {
  const toolEvents = [];
  let confirmation = null;
  let reply = '';

  for await (const ev of streamAIWithTools(prompt, history)) {
    if (ev.type === 'token') reply += ev.token;
    else if (ev.type === 'tool_result') toolEvents.push(ev);
    else if (ev.type === 'confirmation') confirmation = ev.confirmation;
  }

  return {
    reply: reply.trim() || "I didn't get a response.",
    toolEvents,
    confirmation,
  };
}

export async function* streamAI(prompt, history = [], signal) {
  for await (const ev of streamAIWithTools(prompt, history, signal)) {
    if (ev.type === 'token') {
      yield ev.token;
    }
  }
}

const MAX_TOOL_ROUNDS = 6;
const MAX_TOOLS_PER_ROUND = 6;

export async function* streamAIWithTools(prompt, history = [], externalSignal) {
  const client = getNimClient();
  const internalController = new AbortController();
  const unregister = registerAbortController(internalController);

  const onExternalAbort = () => internalController.abort();
  externalSignal?.addEventListener('abort', onExternalAbort, { once: true });

  const messages = [
    { role: 'system', content: SYSTEM_PROMPT },
    ...sanitizeHistory(history),
    { role: 'user', content: prompt },
  ];

  try {
    const forceFirstRoundTool = requiresActionTool(prompt);

    for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
      if (internalController.signal.aborted) break;

      const stream = await client.chat.completions.create(
        buildParams(messages, true, true, round === 0 && forceFirstRoundTool ? 'required' : 'auto'),
        { signal: internalController.signal }
      );

      let roundText = '';
      const toolCallsMap = new Map();

      for await (const chunk of stream) {
        if (internalController.signal.aborted) break;
        const delta = chunk.choices[0]?.delta;

        if (delta?.content) {
          roundText += delta.content;
          yield { type: 'token', token: delta.content };
        }

        if (Array.isArray(delta?.tool_calls)) {
          for (const tc of delta.tool_calls) {
            const idx = tc.index ?? 0;
            if (!toolCallsMap.has(idx)) {
              toolCallsMap.set(idx, {
                id: tc.id || `call_${round}_${idx}`,
                type: 'function',
                function: { name: '', arguments: '' },
              });
            }
            const entry = toolCallsMap.get(idx);
            if (tc.id) entry.id = tc.id;
            if (tc.function?.name) entry.function.name += tc.function.name;
            if (tc.function?.arguments) entry.function.arguments += tc.function.arguments;
          }
        }
      }

      const toolCalls = Array.from(toolCallsMap.values()).slice(0, MAX_TOOLS_PER_ROUND);
      if (toolCalls.length === 0) {
        return;
      }

      messages.push({
        role: 'assistant',
        content: roundText || null,
        tool_calls: toolCalls,
      });

      let stopForConfirmation = false;
      let essentialFailed = false;

      for (const tc of toolCalls) {
        if (internalController.signal.aborted) break;

        const toolName = tc.function.name;
        const args = safeParseToolArgs(tc.function.arguments);

        yield { type: 'tool_start', tool: toolName, args };

        try {
          const result = await executeComputerTool(toolName, args, {
            signal: internalController.signal,
            includeBase64: true,
          });

          if (result?.requiresConfirmation) {
            yield {
              type: 'confirmation',
              tool: toolName,
              args,
              confirmation: result.confirmation,
            };
            yield { type: 'token', token: result.message };
            stopForConfirmation = true;
            break;
          }

          yield { type: 'tool_result', tool: toolName, ok: true, args, result };
          messages.push({
            role: 'tool',
            tool_call_id: tc.id,
            content: JSON.stringify(sanitizeToolResultForLLM(result)),
          });
        } catch (err) {
          const errorMessage = err?.message || 'Tool execution failed.';
          yield {
            type: 'tool_result',
            tool: toolName,
            ok: false,
            args,
            error: errorMessage,
          };
          messages.push({
            role: 'tool',
            tool_call_id: tc.id,
            content: JSON.stringify({ ok: false, error: errorMessage }),
          });
          essentialFailed = true;
          break;
        }
      }

      if (stopForConfirmation) {
        return;
      }

      if (essentialFailed) {
        // Give the AI one concise turn to explain the real failure to the user, without more tools
        const finalStream = await client.chat.completions.create(
          buildParams(messages, true, false),
          { signal: internalController.signal }
        );
        for await (const chunk of finalStream) {
          const delta = chunk.choices[0]?.delta?.content;
          if (delta) {
            yield { type: 'token', token: delta };
          }
        }
        return;
      }
    }
  } finally {
    unregister();
    externalSignal?.removeEventListener('abort', onExternalAbort);
  }
}

const isDirectRun =
  process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isDirectRun) {
  const prompt = process.argv.slice(2).join(' ') || 'What is 7 plus 5?';
  askAI(prompt)
    .then((reply) => console.log('REPLY:', reply))
    .catch((err) => {
      console.error('AI ERROR:', err.message);
      process.exit(1);
    });
}
