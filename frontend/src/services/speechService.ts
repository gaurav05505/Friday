import { getApiBase } from './apiConfig';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstance;

interface WindowWithSpeech extends Window {
  SpeechRecognition?: SpeechRecognitionCtor;
  webkitSpeechRecognition?: SpeechRecognitionCtor;
}

const API_BASE = getApiBase();
const TTS_API_URL = `${API_BASE}/speak`;
const STT_API_URL = `${API_BASE}/stt`;
const BACKEND_TTS_TIMEOUT_MS = 1400;
const BACKEND_RETRY_COOLDOWN_MS = 300000;
const TARGET_SAMPLE_RATE = 16000;

let activeRecognition: SpeechRecognitionInstance | null = null;
let preferLocalWhisper = false;
let localRecorderSession: {
  stop: (transcribe?: boolean) => void;
} | null = null;

let activeAudio: HTMLAudioElement | null = null;
let activeAudioUrl: string | null = null;
let activeAbortController: AbortController | null = null;
let activeUtterance: SpeechSynthesisUtterance | null = null;
let speechWatchdog: ReturnType<typeof setTimeout> | null = null;
let speechDelayTimer: ReturnType<typeof setTimeout> | null = null;
let backendCooldownUntil = 0;

interface QueuedSpeechItem {
  text: string;
  onBlocked?: () => void;
}

let speechQueue: QueuedSpeechItem[] = [];
let isQueuePlaying = false;
let queueIdleCallback: (() => void) | null = null;
let queueGeneration = 0;

export interface ISpeechService {
  isRecognitionSupported(): boolean;
  isSynthesisSupported(): boolean;
  isSpeaking(): boolean;
  startListening(callbacks: {
    continuous?: boolean;
    onInterim?: (text: string) => void;
    onTranscript: (text: string) => void;
    onError: (message: string) => void;
    onEnd: () => void;
  }): boolean;
  stopListening(transcribePending?: boolean): void;
  speak(text: string, onEnd?: () => void, onBlocked?: () => void): void;
  enqueueSpeech(text: string, onQueueIdle?: () => void, onBlocked?: () => void): void;
  stopSpeaking(): void;
}

function getSpeechCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as WindowWithSpeech;
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

function hasMediaRecorderSupport(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia) &&
    typeof AudioContext !== 'undefined'
  );
}

function downsampleTo16k(chunks: Float32Array[], sourceRate: number): Float32Array {
  let totalLen = 0;
  for (const c of chunks) totalLen += c.length;
  const merged = new Float32Array(totalLen);
  let offset = 0;
  for (const c of chunks) {
    merged.set(c, offset);
    offset += c.length;
  }

  if (sourceRate === TARGET_SAMPLE_RATE) {
    return merged;
  }

  const ratio = sourceRate / TARGET_SAMPLE_RATE;
  const outLength = Math.floor(merged.length / ratio);
  const resampled = new Float32Array(outLength);
  for (let i = 0; i < outLength; i++) {
    const start = Math.floor(i * ratio);
    const end = Math.min(merged.length, Math.floor((i + 1) * ratio));
    let sum = 0;
    let count = 0;
    for (let j = start; j < end; j++) {
      sum += merged[j];
      count++;
    }
    resampled[i] = count > 0 ? sum / count : merged[start] || 0;
  }
  return resampled;
}

function startLocalWhisperListening(callbacks: {
  onInterim?: (text: string) => void;
  onTranscript: (text: string) => void;
  onError: (message: string) => void;
  onEnd: () => void;
}): boolean {
  if (!hasMediaRecorderSupport()) {
    callbacks.onError('Microphone capture is not supported in this browser.');
    callbacks.onEnd();
    return false;
  }

  localRecorderSession?.stop(false);
  localRecorderSession = null;

  let cancelled = false;
  let finalized = false;
  let stream: MediaStream | null = null;
  let audioCtx: AudioContext | null = null;
  let source: MediaStreamAudioSourceNode | null = null;
  let processor: ScriptProcessorNode | null = null;
  let maxDurationTimer: ReturnType<typeof setTimeout> | null = null;

  const pcmChunks: Float32Array[] = [];
  let speechDetected = false;
  let lastSpeechAt = 0;
  const startedAt = Date.now();

  const cleanup = () => {
    if (maxDurationTimer) {
      clearTimeout(maxDurationTimer);
      maxDurationTimer = null;
    }
    try {
      processor?.disconnect();
      source?.disconnect();
    } catch {
      // ignore disconnect errors
    }
    if (stream) {
      for (const track of stream.getTracks()) track.stop();
    }
    audioCtx?.close().catch(() => {});
    processor = null;
    source = null;
    stream = null;
    audioCtx = null;
    localRecorderSession = null;
  };

  const finishAndTranscribe = async (shouldTranscribe: boolean) => {
    if (finalized) return;
    finalized = true;
    const rate = audioCtx?.sampleRate || TARGET_SAMPLE_RATE;
    const captured = [...pcmChunks];
    cleanup();

    if (!shouldTranscribe || cancelled || captured.length === 0) {
      callbacks.onInterim?.('');
      callbacks.onEnd();
      return;
    }

    const pcm16k = downsampleTo16k(captured, rate);
    if (pcm16k.length < TARGET_SAMPLE_RATE * 0.25) {
      callbacks.onInterim?.('');
      callbacks.onEnd();
      return;
    }

    callbacks.onInterim?.('Transcribing voice locally...');
    try {
      const payloadBytes = new Uint8Array(
        pcm16k.buffer,
        pcm16k.byteOffset,
        pcm16k.byteLength
      ).slice();
      const res = await fetch(STT_API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/octet-stream' },
        body: payloadBytes,
      });
      const data = (await res.json()) as { ok?: boolean; text?: string; error?: string };
      callbacks.onInterim?.('');

      if (!res.ok || !data.ok) {
        throw new Error(data.error || `Local STT failed (${res.status})`);
      }

      if (data.text && data.text.trim()) {
        callbacks.onTranscript(data.text.trim());
      } else {
        callbacks.onError('No speech detected. Try speaking closer to your microphone.');
      }
    } catch (err) {
      callbacks.onInterim?.('');
      callbacks.onError(
        err instanceof Error
          ? `Local speech recognition error: ${err.message}`
          : 'Local speech recognition failed.'
      );
    } finally {
      callbacks.onEnd();
    }
  };

  localRecorderSession = {
    stop: (transcribe = true) => {
      if (!transcribe) cancelled = true;
      void finishAndTranscribe(transcribe);
    },
  };

  callbacks.onInterim?.('Listening locally (speak now, click mic to stop)...');

  navigator.mediaDevices
    .getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
    .then((micStream) => {
      if (cancelled || finalized) {
        for (const t of micStream.getTracks()) t.stop();
        return;
      }

      stream = micStream;
      audioCtx = new AudioContext({ sampleRate: TARGET_SAMPLE_RATE });
      source = audioCtx.createMediaStreamSource(micStream);
      processor = audioCtx.createScriptProcessor(4096, 1, 1);

      processor.onaudioprocess = (e) => {
        if (finalized || cancelled) return;
        const input = e.inputBuffer.getChannelData(0);
        pcmChunks.push(new Float32Array(input));

        // Simple RMS voice activity + end-of-utterance silence detection
        let sumSq = 0;
        for (let i = 0; i < input.length; i++) sumSq += input[i] * input[i];
        const rms = Math.sqrt(sumSq / input.length);
        const now = Date.now();

        if (rms > 0.015) {
          if (!speechDetected) {
            speechDetected = true;
            callbacks.onInterim?.('Hearing you... (pause to run)');
          }
          lastSpeechAt = now;
        } else if (speechDetected && now - lastSpeechAt > 1350) {
          void finishAndTranscribe(true);
        } else if (!speechDetected && now - startedAt > 7500) {
          void finishAndTranscribe(false);
        }
      };

      source.connect(processor);
      processor.connect(audioCtx.destination);
      maxDurationTimer = setTimeout(() => {
        void finishAndTranscribe(speechDetected);
      }, 14000);
    })
    .catch((err: unknown) => {
      cleanup();
      callbacks.onInterim?.('');
      const msg =
        err instanceof DOMException && err.name === 'NotAllowedError'
          ? 'Microphone access was denied. Enable mic permission in your browser.'
          : 'Unable to access microphone.';
      callbacks.onError(msg);
      callbacks.onEnd();
    });

  return true;
}

function clearTimers() {
  if (speechWatchdog) {
    clearTimeout(speechWatchdog);
    speechWatchdog = null;
  }
  if (speechDelayTimer) {
    clearTimeout(speechDelayTimer);
    speechDelayTimer = null;
  }
}

function cleanupAudio() {
  clearTimers();
  if (activeAbortController) {
    activeAbortController.abort();
    activeAbortController = null;
  }
  if (activeAudio) {
    activeAudio.pause();
    activeAudio.onended = null;
    activeAudio.onerror = null;
    activeAudio = null;
  }
  if (activeAudioUrl) {
    URL.revokeObjectURL(activeAudioUrl);
    activeAudioUrl = null;
  }
  if (activeUtterance) {
    activeUtterance.onend = null;
    activeUtterance.onerror = null;
    activeUtterance = null;
  }
}

function pickBestVoice(): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;

  return (
    voices.find((v) => /Ryan|George|Libby|Sonia|Google UK English/i.test(v.name)) ||
    voices.find((v) => v.lang.startsWith('en-GB')) ||
    voices.find((v) => v.lang.startsWith('en')) ||
    voices[0]
  );
}

function speakWithBrowserFallback(
  text: string,
  onEnd?: () => void,
  onBlocked?: () => void
) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    onEnd?.();
    return;
  }

  let finished = false;
  const finishOnce = () => {
    if (finished) return;
    finished = true;
    clearTimers();
    if (activeUtterance) {
      activeUtterance.onend = null;
      activeUtterance.onerror = null;
      activeUtterance = null;
    }
    onEnd?.();
  };

  const synth = window.speechSynthesis;
  const wasBusy = synth.speaking || synth.pending;
  if (wasBusy) {
    synth.cancel();
  }

  const startUtterance = () => {
    const utterance = new SpeechSynthesisUtterance(text);
    const chosenVoice = pickBestVoice();
    if (chosenVoice) utterance.voice = chosenVoice;
    utterance.rate = 1.03;
    utterance.pitch = 0.96;
    utterance.volume = 1;
    utterance.onend = finishOnce;
    utterance.onerror = (event) => {
      if (event.error === 'not-allowed') {
        onBlocked?.();
      }
      finishOnce();
    };

    activeUtterance = utterance;
    speechWatchdog = setTimeout(finishOnce, Math.max(4500, text.length * 110));

    try {
      synth.speak(utterance);
      if (synth.paused) synth.resume();
    } catch {
      finishOnce();
    }
  };

  if (wasBusy) {
    speechDelayTimer = setTimeout(startUtterance, 60);
  } else {
    startUtterance();
  }
}

function cleanTextForSpeech(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/^\s*#{1,6}\s+/gm, '')
    .replace(/^\s*[-*•]\s+/gm, '')
    .replace(/[*~#>]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function playSegment(
  text: string,
  generation: number,
  onSegmentEnd: () => void,
  onBlocked?: () => void
) {
  const trimmed = cleanTextForSpeech(text);
  if (!trimmed || generation !== queueGeneration) {
    onSegmentEnd();
    return;
  }

  cleanupAudio();

  if (Date.now() < backendCooldownUntil) {
    speakWithBrowserFallback(trimmed, onSegmentEnd, onBlocked);
    return;
  }

  const controller = new AbortController();
  activeAbortController = controller;
  const fetchTimeout = setTimeout(() => controller.abort(), BACKEND_TTS_TIMEOUT_MS);

  fetch(TTS_API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: trimmed }),
    signal: controller.signal,
  })
    .then(async (res) => {
      clearTimeout(fetchTimeout);
      if (!res.ok) {
        throw new Error(`TTS HTTP ${res.status}`);
      }
      const blob = await res.blob();
      if (controller.signal.aborted || blob.size === 0) {
        throw new Error('Empty TTS audio');
      }

      const url = URL.createObjectURL(blob);
      activeAudioUrl = url;
      const audio = new Audio(url);
      activeAudio = audio;

      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        cleanupAudio();
        onSegmentEnd();
      };

      audio.onended = finish;
      audio.onerror = finish;
      speechWatchdog = setTimeout(finish, Math.max(6000, trimmed.length * 130));

      await audio.play();
    })
    .catch((err: unknown) => {
      clearTimeout(fetchTimeout);
      if (generation !== queueGeneration) return;
      if (err instanceof DOMException && err.name === 'AbortError' && activeAbortController !== controller) {
        return;
      }
      cleanupAudio();

      if (err instanceof DOMException && err.name === 'NotAllowedError') {
        onBlocked?.();
        onSegmentEnd();
        return;
      }

      backendCooldownUntil = Date.now() + BACKEND_RETRY_COOLDOWN_MS;
      speakWithBrowserFallback(trimmed, onSegmentEnd, onBlocked);
    });
}

function drainQueue(generation: number) {
  if (generation !== queueGeneration) return;

  const next = speechQueue.shift();
  if (!next) {
    isQueuePlaying = false;
    const cb = queueIdleCallback;
    queueIdleCallback = null;
    cb?.();
    return;
  }

  isQueuePlaying = true;
  playSegment(
    next.text,
    generation,
    () => drainQueue(generation),
    next.onBlocked
  );
}

/**
 * Pluggable Speech adapter:
 * - STT via Web Speech API with automatic fallback to local Whisper (/api/stt) on 'network' error
 * - TTS via backend Edge-TTS endpoint (POST /api/speak) with reliable browser SpeechSynthesis fallback
 * - Supports FIFO sentence streaming via enqueueSpeech()
 */
export const speechService: ISpeechService = {
  isRecognitionSupported() {
    return Boolean(getSpeechCtor()) || hasMediaRecorderSupport();
  },

  isSynthesisSupported() {
    return true;
  },

  isSpeaking() {
    return isQueuePlaying || speechQueue.length > 0;
  },

  startListening({ continuous = false, onInterim, onTranscript, onError, onEnd }) {
    const isElectron =
      typeof window !== 'undefined' &&
      (Boolean(window.fridayDesktop?.isElectron) || navigator.userAgent.includes('Electron'));
    const Ctor = getSpeechCtor();
    if (isElectron || preferLocalWhisper || !Ctor) {
      return startLocalWhisperListening({ onInterim, onTranscript, onError, onEnd });
    }

    try {
      activeRecognition?.stop();
    } catch {
      // ignore previous instance stop errors
    }

    let handedOffToLocal = false;
    const recognition = new Ctor();
    recognition.lang = 'en-US';
    recognition.interimResults = true;
    recognition.continuous = continuous;
    recognition.maxAlternatives = 1;

    recognition.onresult = (event) => {
      let interimText = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        const piece = result?.[0]?.transcript || '';
        if (result.isFinal) {
          const finalClean = piece.trim();
          if (finalClean) {
            onInterim?.('');
            onTranscript(finalClean);
          }
        } else {
          interimText += piece;
        }
      }
      if (interimText.trim()) {
        onInterim?.(interimText.trim());
      }
    };

    recognition.onerror = (event) => {
      if (event.error === 'aborted') return;
      if (continuous && event.error === 'no-speech') return;

      // Browser Web Speech API failed to reach Google speech servers -> switch seamlessly to local Whisper
      if (
        (event.error === 'network' || event.error === 'service-not-allowed') &&
        hasMediaRecorderSupport()
      ) {
        preferLocalWhisper = true;
        handedOffToLocal = true;
        activeRecognition = null;
        startLocalWhisperListening({ onInterim, onTranscript, onError, onEnd });
        return;
      }

      const reason =
        event.error === 'not-allowed'
          ? 'Microphone access was denied. Enable mic permission in your browser.'
          : event.error === 'no-speech'
            ? 'No speech detected. Try speaking closer to your microphone.'
            : `Voice input error (${event.error}).`;
      onError(reason);
    };

    recognition.onend = () => {
      activeRecognition = null;
      if (handedOffToLocal) return;
      onInterim?.('');
      onEnd();
    };

    activeRecognition = recognition;
    recognition.start();
    return true;
  },

  stopListening(transcribePending = true) {
    if (localRecorderSession) {
      localRecorderSession.stop(transcribePending);
      return;
    }
    if (activeRecognition) {
      try {
        activeRecognition.stop();
      } catch {
        // ignore stop errors
      }
      activeRecognition = null;
    }
  },

  speak(text, onEnd, onBlocked) {
    const trimmed = cleanTextForSpeech(text);
    if (!trimmed) {
      onEnd?.();
      return;
    }

    this.stopSpeaking();
    queueIdleCallback = onEnd || null;
    speechQueue = [{ text: trimmed, onBlocked }];
    drainQueue(queueGeneration);
  },

  enqueueSpeech(text, onQueueIdle, onBlocked) {
    const trimmed = cleanTextForSpeech(text);
    if (!trimmed) return;

    if (onQueueIdle) {
      queueIdleCallback = onQueueIdle;
    }
    speechQueue.push({ text: trimmed, onBlocked });
    if (!isQueuePlaying) {
      drainQueue(queueGeneration);
    }
  },

  stopSpeaking() {
    queueGeneration += 1;
    speechQueue = [];
    isQueuePlaying = false;
    queueIdleCallback = null;
    cleanupAudio();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  },
};
