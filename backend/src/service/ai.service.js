import path from 'path';
import { pathToFileURL } from 'url';
import dotenv from 'dotenv';
import OpenAI from 'openai';

const MODEL = process.env.NVIDIA_MODEL || 'thinkingmachines/inkling-2-small';



const SYSTEM_PROMPT =
  'You are Friday, a sharp, concise personal PC assistant like Jarvis. ' +
  'Keep replies short (1-2 sentences) and plain text with no markdown formatting.';

export const askAI = async (prompt, history = []) => {
  if (!process.env.NVIDIA_API_KEY) {
    dotenv.config({ path: new URL('../../.env', import.meta.url) });
  }

  const apiKey = process.env.NVIDIA_API_KEY;
  if (!apiKey) {
    throw new Error('NVIDIA_API_KEY is missing in .env');
  }

  const client = new OpenAI({
    apiKey,
    baseURL: 'https://integrate.api.nvidia.com/v1',
    timeout: 30000,
  });

  const completion = await client.chat.completions.create({
    model: MODEL,
    messages: [
      { role: 'system', content: SYSTEM_PROMPT },
      ...history,
      { role: 'user', content: prompt },
    ],
    temperature: 0.6,
    max_tokens: 1024,
  });

  return completion.choices[0]?.message?.content?.trim() || "I didn't get a response.";
};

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
