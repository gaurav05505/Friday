interface SpeechRecognitionEventLike {
  results: {
    [index: number]: {
      [index: number]: {
        transcript: string;
      };
    };
  };
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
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

const TTS_API_URL = 'http://localhost:5000/api/speak';
const BACKEND_TTS_TIMEOUT_MS = 2200;
const BACKEND_RETRY_COOLDOWN_MS = 30000;

let activeRecognition: SpeechRecognitionInstance | null = null;
let activeAudio: HTMLAudioElement | null = null;
let activeAudioUrl: string | null = null;
let activeAbortController: AbortController | null = null;
let activeUtterance: SpeechSynthesisUtterance | null = null;
let speechWatchdog: ReturnType<typeof setTimeout> | null = null;
let speechDelayTimer: ReturnType<typeof setTimeout> | null = null;
let backendCooldownUntil = 0;

export interface ISpeechService {
  isRecognitionSupported(): boolean;
  isSynthesisSupported(): boolean;
  startListening(callbacks: {
    onTranscript: (text: string) => void;
    onError: (message: string) => void;
    onEnd: () => void;
  }): boolean;
  stopListening(): void;
  speak(text: string, onEnd?: () => void): void;
  stopSpeaking(): void;
}

function getSpeechCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as WindowWithSpeech;
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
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

function speakWithBrowserFallback(text: string, onEnd?: () => void) {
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
    utterance.onerror = finishOnce;

    // Keep module-level reference so Chromium does not GC utterance before onend
    activeUtterance = utterance;
    speechWatchdog = setTimeout(finishOnce, Math.max(4500, text.length * 110));

    try {
      synth.speak(utterance);
      if (synth.paused) synth.resume();
    } catch {
      finishOnce();
    }
  };

  // Chromium drops utterances queued on the same tick as cancel()
  if (wasBusy) {
    speechDelayTimer = setTimeout(startUtterance, 60);
  } else {
    startUtterance();
  }
}

/**
 * Pluggable Speech adapter:
 * - STT via Web Speech API
 * - TTS via backend Edge-TTS endpoint (POST /api/speak) with reliable browser SpeechSynthesis fallback
 */
export const speechService: ISpeechService = {
  isRecognitionSupported() {
    return Boolean(getSpeechCtor());
  },

  isSynthesisSupported() {
    return true;
  },

  startListening({ onTranscript, onError, onEnd }) {
    const Ctor = getSpeechCtor();
    if (!Ctor) {
      onError('Voice recognition is unavailable in this browser. Try Chrome or Edge, or type your command.');
      onEnd();
      return false;
    }

    try {
      activeRecognition?.stop();
    } catch {
      // ignore previous instance stop errors
    }

    const recognition = new Ctor();
    recognition.lang = 'en-US';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript?.trim() || '';
      if (transcript) {
        onTranscript(transcript);
      }
    };

    recognition.onerror = (event) => {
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
      onEnd();
    };

    activeRecognition = recognition;
    recognition.start();
    return true;
  },

  stopListening() {
    if (activeRecognition) {
      try {
        activeRecognition.stop();
      } catch {
        // ignore stop errors
      }
      activeRecognition = null;
    }
  },

  speak(text, onEnd) {
    const trimmed = text.trim();
    if (!trimmed) {
      onEnd?.();
      return;
    }

    cleanupAudio();

    // If backend TTS recently failed/timed out, speak immediately via browser TTS
    if (Date.now() < backendCooldownUntil) {
      speakWithBrowserFallback(trimmed, onEnd);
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
          onEnd?.();
        };

        audio.onended = finish;
        audio.onerror = finish;
        speechWatchdog = setTimeout(finish, Math.max(6000, trimmed.length * 130));

        await audio.play();
      })
      .catch((err: unknown) => {
        clearTimeout(fetchTimeout);
        // Cancelled by a newer speak() or stopSpeaking() call
        if (err instanceof DOMException && err.name === 'AbortError' && activeAbortController !== controller) {
          return;
        }
        cleanupAudio();

        if (err instanceof DOMException && err.name === 'NotAllowedError') {
          onEnd?.();
          return;
        }

        backendCooldownUntil = Date.now() + BACKEND_RETRY_COOLDOWN_MS;
        speakWithBrowserFallback(trimmed, onEnd);
      });
  },

  stopSpeaking() {
    cleanupAudio();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  },
};
