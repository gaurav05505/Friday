import { Mic, MicOff, Volume2 } from 'lucide-react';
import type { CoreState, TranscriptEntry } from '../types/friday';
import { CoreOrb } from '../components/core/CoreOrb';
import { GlassCard } from '../components/ui/GlassCard';
import { MagneticButton } from '../components/ui/MagneticButton';

interface VoiceViewProps {
  coreState: CoreState;
  onToggleVoice: () => void;
  speechSupported: boolean;
  speakReplies: boolean;
  onToggleSpeakReplies: () => void;
  latestTranscript?: TranscriptEntry;
}

export const VoiceView = ({
  coreState,
  onToggleVoice,
  speechSupported,
  speakReplies,
  onToggleSpeakReplies,
  latestTranscript,
}: VoiceViewProps) => {
  const isListening = coreState === 'listening';

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center py-4">
      <div className="lg:col-span-7 flex flex-col items-center justify-center space-y-6">
        <div className="text-center space-y-1">
          <p className="font-mono-tech text-[11px] uppercase tracking-[0.22em] text-[#FFB020]">
            Audio Interface
          </p>
          <h1 className="font-display text-2xl font-semibold text-[#F4EFE6]">
            Voice Console
          </h1>
          <p className="text-sm text-[#8C867A]">
            Press <kbd className="rounded bg-white/[0.06] px-1.5 py-0.5 font-mono-tech text-xs text-[#FFE2A8]">Space</kbd> anywhere outside text fields or click the mic.
          </p>
        </div>

        <CoreOrb state={coreState} onClick={onToggleVoice} size="hero" />

        <div className="flex flex-wrap items-center justify-center gap-3">
          <MagneticButton
            type="button"
            onClick={onToggleVoice}
            className={`inline-flex items-center gap-2.5 rounded-2xl px-6 py-3 text-sm font-semibold transition-all ${
              isListening
                ? 'bg-[#FF4D2E] text-white shadow-[0_0_28px_rgba(255,77,46,0.45)]'
                : 'bg-gradient-to-r from-[#FFB020] to-[#FFE2A8] text-[#07080A] shadow-[0_0_26px_rgba(255,176,32,0.35)]'
            }`}
          >
            {speechSupported ? <Mic size={18} /> : <MicOff size={18} />}
            <span>{isListening ? 'Stop Listening' : 'Start Listening'}</span>
          </MagneticButton>

          <MagneticButton
            type="button"
            onClick={onToggleSpeakReplies}
            className={`inline-flex items-center gap-2 rounded-2xl border px-4 py-3 text-xs font-medium transition-colors ${
              speakReplies
                ? 'border-[#FFB020]/50 bg-[#FFB020]/15 text-[#FFE2A8]'
                : 'border-[rgba(255,200,120,0.14)] bg-white/[0.04] text-[#8C867A] hover:text-[#F4EFE6]'
            }`}
          >
            <Volume2 size={16} />
            <span>Voice Replies: {speakReplies ? 'On' : 'Off'}</span>
          </MagneticButton>
        </div>
      </div>

      <div className="lg:col-span-5 space-y-4">
        <GlassCard className="p-6 space-y-3">
          <p className="font-mono-tech text-[11px] uppercase tracking-[0.2em] text-[#FFB020]">
            Recognition Status
          </p>
          <p className="text-sm text-[#F4EFE6]">
            {speechSupported
              ? isListening
                ? 'Listening actively via Web Speech API. Speak a command such as "open youtube" or "what time is it".'
                : 'Browser SpeechRecognition engine ready. Spoken text flows into the same command pipeline as typed text.'
              : 'Web Speech API is not supported in this browser. You can still test every command from the Command Bar.'}
          </p>
        </GlassCard>

        <GlassCard className="p-6 space-y-2">
          <p className="font-mono-tech text-[11px] uppercase tracking-[0.2em] text-[#8C867A]">
            Latest Spoken / Response Output
          </p>
          {latestTranscript ? (
            <>
              <p className="font-mono-tech text-[11px] text-[#FFB020]">
                {latestTranscript.role.toUpperCase()} · {latestTranscript.timestamp}
              </p>
              <p className="text-sm leading-relaxed text-[#F4EFE6]">
                {latestTranscript.text}
              </p>
            </>
          ) : (
            <p className="text-sm text-[#8C867A]">No transcript entries yet.</p>
          )}
        </GlassCard>
      </div>
    </div>
  );
};
