import { askAIWithDetails, streamAIWithTools } from '../service/ai.service.js';

export const handleHealth = (_req, res) => {
  return res.json({
    ok: true,
    service: 'friday-backend',
    pid: process.pid,
    port: Number(process.env.PORT || 5000),
    uptimeSeconds: Math.round(process.uptime()),
  });
};

export const handleCommand = async (req, res) => {
  const rawCommand = String(req.body?.command || '');
  const cmd = rawCommand.toLowerCase().trim();

  if (!cmd) {
    return res.status(400).json({
      reply: 'Please enter a command.',
      action: 'NONE',
    });
  }

  if (cmd === 'open youtube') {
    return res.json({
      reply: 'Opening YouTube, sir.',
      action: 'OPEN_URL',
      url: 'https://www.youtube.com',
    });
  }

  if (cmd.startsWith('youtube ')) {
    const query = cmd.replace('youtube ', '').trim();
    return res.json({
      reply: `Searching YouTube for "${query}".`,
      action: 'OPEN_URL',
      url: `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`,
    });
  }

  if (cmd.startsWith('google ')) {
    const query = cmd.replace('google ', '').trim();
    return res.json({
      reply: `Searching Google for "${query}".`,
      action: 'OPEN_URL',
      url: `https://www.google.com/search?q=${encodeURIComponent(query)}`,
    });
  }

  if (cmd.includes('time')) {
    return res.json({
      reply: `It is currently ${new Date().toLocaleTimeString()}.`,
      action: 'NONE',
    });
  }

  try {
    const history = Array.isArray(req.body?.history) ? req.body.history : [];
    const details = await askAIWithDetails(rawCommand, history);
    return res.json({
      reply: details.reply,
      toolEvents: details.toolEvents,
      confirmation: details.confirmation,
      action: 'NONE',
    });
  } catch (error) {
    console.error('AI Error:', error.message);
    return res.status(502).json({
      reply: `Unable to reach AI right now (${error.message}).`,
      action: 'NONE',
    });
  }
};

export const handleAskAI = async (req, res) => {
  const prompt = String(req.body?.prompt || '').trim();
  if (!prompt) {
    return res.status(400).json({ error: 'Prompt is required.' });
  }

  try {
    const history = Array.isArray(req.body?.history) ? req.body.history : [];
    const details = await askAIWithDetails(prompt, history);
    return res.json(details);
  } catch (error) {
    console.error('AI Error:', error.message);
    return res.status(502).json({ error: error.message || 'AI request failed.' });
  }
};

export const handleAskAIStream = async (req, res) => {
  const prompt = String(req.body?.prompt || '').trim();
  if (!prompt) {
    return res.status(400).json({ error: 'Prompt is required.' });
  }

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();
  res.write(': connected\n\n');

  const abortController = new AbortController();
  res.on('close', () => {
    if (!res.writableEnded) {
      abortController.abort();
    }
  });

  try {
    const history = Array.isArray(req.body?.history) ? req.body.history : [];
    for await (const event of streamAIWithTools(prompt, history, abortController.signal)) {
      if (abortController.signal.aborted || res.writableEnded) break;

      if (event.type === 'token') {
        res.write(`data: ${JSON.stringify({ token: event.token })}\n\n`);
      } else if (event.type === 'tool_start' || event.type === 'tool_result') {
        res.write(`data: ${JSON.stringify({ toolEvent: event })}\n\n`);
      } else if (event.type === 'confirmation') {
        res.write(`data: ${JSON.stringify({ confirmation: event.confirmation })}\n\n`);
      }
    }

    if (!res.writableEnded) {
      res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
      res.end();
    }
  } catch (error) {
    if (!res.writableEnded && !res.destroyed) {
      console.error('AI Stream Error:', error.message);
      res.write(`data: ${JSON.stringify({ error: error.message || 'AI stream failed.' })}\n\n`);
      res.end();
    }
  }
};
