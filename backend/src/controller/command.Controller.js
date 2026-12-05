import { askAI } from '../service/ai.service.js';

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
    const reply = await askAI(rawCommand, history);
    return res.json({
      reply,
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
    const reply = await askAI(prompt, history);
    return res.json({ reply });
  } catch (error) {
    console.error('AI Error:', error.message);
    return res.status(502).json({ error: error.message || 'AI request failed.' });
  }
};
