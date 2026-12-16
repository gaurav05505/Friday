import dotenv from 'dotenv';
import OpenAI from 'openai';
import { createSecurityError } from '../computer/security.service.js';
import { buildRepairJsonPrompt } from './visionPrompt.js';

const VISION_BASE_URL =
  process.env.NVIDIA_VISION_BASE_URL || 'https://integrate.api.nvidia.com/v1';
const VISION_MODEL =
  process.env.NVIDIA_VISION_MODEL || 'nvidia/nemotron-3.5-super-vl-120b-a12b';

const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_BASE64_BYTES = 2.5 * 1024 * 1024;

function getVisionClient() {
  if (!process.env.NVIDIA_API_KEY) {
    dotenv.config({ path: new URL('../../../.env', import.meta.url) });
  }

  const apiKey = process.env.NVIDIA_VISION_API_KEY || process.env.NVIDIA_API_KEY;
  if (!apiKey) {
    throw createSecurityError(
      'NVIDIA_API_KEY is missing in .env for vision requests.',
      500,
      'VISION_API_KEY_MISSING'
    );
  }

  return new OpenAI({
    apiKey,
    baseURL: VISION_BASE_URL,
    timeout: 35000,
  });
}

export function getVisionConfigInfo() {
  const hasKey = Boolean(process.env.NVIDIA_VISION_API_KEY || process.env.NVIDIA_API_KEY);
  return {
    configured: hasKey,
    provider: 'NVIDIA NIM Multimodal',
    baseUrl: VISION_BASE_URL,
    model: VISION_MODEL,
    minConfidence: Number(process.env.FRIDAY_VISION_MIN_CONFIDENCE || 0.55),
  };
}

export async function runVisionCompletion({
  prompt,
  imageBase64,
  mimeType = 'image/jpeg',
  maxTokens = 900,
  temperature = 0.1,
}) {
  if (!ALLOWED_IMAGE_TYPES.has(mimeType)) {
    throw createSecurityError(
      `Unsupported screenshot format "${mimeType}". Allowed: image/jpeg, image/png, image/webp.`,
      400,
      'UNSUPPORTED_IMAGE_FORMAT'
    );
  }

  if (!imageBase64 || typeof imageBase64 !== 'string') {
    throw createSecurityError('Screenshot image data is missing.', 400, 'EMPTY_IMAGE');
  }

  const approxBytes = Math.ceil((imageBase64.length * 3) / 4);
  if (approxBytes > MAX_BASE64_BYTES) {
    throw createSecurityError(
      `Screenshot payload (${Math.round(approxBytes / 1024)} KB) exceeds vision limit.`,
      413,
      'IMAGE_TOO_LARGE'
    );
  }

  const client = getVisionClient();

  try {
    const response = await client.chat.completions.create({
      model: VISION_MODEL,
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: prompt },
            {
              type: 'image_url',
              image_url: { url: `data:${mimeType};base64,${imageBase64}` },
            },
          ],
        },
      ],
      max_tokens: maxTokens,
      temperature,
      chat_template_kwargs: { enable_thinking: false },
    });

    const content = response.choices[0]?.message?.content?.trim();
    if (!content) {
      throw new Error('Vision model returned an empty response.');
    }
    return { ok: true, model: VISION_MODEL, content };
  } catch (err) {
    const status = err.status || err.statusCode || 502;
    throw createSecurityError(
      `Vision model error (${VISION_MODEL}): ${err.message}`,
      status,
      'VISION_MODEL_ERROR'
    );
  }
}

export async function repairVisionJson(rawText) {
  const client = getVisionClient();
  const response = await client.chat.completions.create({
    model: VISION_MODEL,
    messages: [{ role: 'user', content: buildRepairJsonPrompt(rawText) }],
    max_tokens: 1600,
    temperature: 0,
    chat_template_kwargs: { enable_thinking: false },
  });
  return response.choices[0]?.message?.content?.trim() || '';
}
