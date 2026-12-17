import path from 'path';
import { env, pipeline } from '@huggingface/transformers';

// Cache Whisper weights cleanly inside writable data dir when packaged, or backend/.cache in dev
env.cacheDir = process.env.FRIDAY_DATA_DIR
  ? path.join(path.resolve(process.env.FRIDAY_DATA_DIR), 'cache', 'transformers')
  : new URL('../../.cache/transformers', import.meta.url).pathname.replace(
      /^\/([A-Za-z]:)/,
      '$1'
    );

const WHISPER_MODEL = process.env.FRIDAY_STT_MODEL || 'onnx-community/whisper-tiny.en';
const SAMPLE_RATE = 16000;
const MIN_SAMPLES = Math.floor(SAMPLE_RATE * 0.2);
const MAX_SAMPLES = SAMPLE_RATE * 30;

let transcriberPromise = null;

export async function getTranscriber() {
  if (!transcriberPromise) {
    transcriberPromise = pipeline('automatic-speech-recognition', WHISPER_MODEL, {
      dtype: 'q8',
    }).catch((err) => {
      transcriberPromise = null;
      throw err;
    });
  }
  return transcriberPromise;
}

/**
 * Transcribes mono 16kHz Float32 PCM audio locally using Whisper ONNX.
 */
export async function transcribePcm16k(float32Samples) {
  if (!(float32Samples instanceof Float32Array)) {
    throw new Error('Expected Float32Array PCM samples.');
  }

  if (float32Samples.length < MIN_SAMPLES) {
    return { ok: true, text: '', empty: true };
  }

  const clipped =
    float32Samples.length > MAX_SAMPLES
      ? float32Samples.subarray(0, MAX_SAMPLES)
      : float32Samples;

  // Check RMS volume so pure silence returns empty cleanly without hallucinating words
  let sumSq = 0;
  for (let i = 0; i < clipped.length; i++) {
    sumSq += clipped[i] * clipped[i];
  }
  const rms = Math.sqrt(sumSq / clipped.length);
  if (rms < 0.003) {
    return { ok: true, text: '', empty: true };
  }

  const transcriber = await getTranscriber();
  const output = await transcriber(clipped);
  const rawText = Array.isArray(output) ? output[0]?.text || '' : output?.text || '';
  const cleaned = rawText
    .replace(/\[BLANK_AUDIO\]/gi, '')
    .replace(/\(.*?\)/g, '')
    .trim();

  return { ok: true, text: cleaned, empty: cleaned.length === 0 };
}
