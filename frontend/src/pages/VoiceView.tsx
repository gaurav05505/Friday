import { Mic, MicOff, Radio, Square, Volume2 } from 'lucide-react';
import type { CoreState, TranscriptEntry } from '../types/friday';
import { CoreOrb } from '../components/core/CoreOrb';
import { GlassCard } from '../components/ui/GlassCard';
import { MagneticButton } from '../components/ui/MagneticButton';

interface VoiceViewProps {
  coreState: CoreState;
  interimTranscript: string;
  onToggleVoice: () => void;
  onCoreClick: () => void;
  onStopSpeaking: () => void;
  speechSupported: boolean;
  speakReplies: boolean;
  continuousVoice: boolean;
  onToggleSpeakReplies: () => void;
  onToggleContinuousVoice: () => void;
  latestTranscript?: TranscriptEntry;
}

const VOICE_EXAMPLES = [
  '"Friday open YouTube"',
  '"Play lo-fi beats on YouTube"',
  '"Open VS Code"',
  '"Open settings"',
  '"Reopen last app"',
  '"Stop speaking"',
];

export const VoiceView = ({
  coreState,
  interimTranscript,
  onToggleVoice,
  onCoreClick,
  onStopSpeaking,
  speechSupported,
  speakReplies,
  continuousVoice,
  onToggleSpeakReplies,
  onToggleContinuousVoice,
  latestTranscript,
}: VoiceViewProps) => {
  const isListening = coreState === 'listening';
  const isSpeaking = coreState === 'speaking';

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
            Press <kbd className="rounded bg-white/[0.06] px-1.5 py-0.5 font-mono-tech text-xs text-[#FFE2A8]">Space</kbd> anywhere outside text fields to speak, or <kbd className="rounded bg-white/[0.06] px-1.5 py-0.5 font-mono-tech text-xs text-[#FFE2A8]">Esc</kbd> to stop speech.
          </p>
        </div>

        <CoreOrb state={coreState} onClick={onCoreClick} size="hero" />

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

          {isSpeaking && (
            <MagneticButton
              type="button"
              onClick={onStopSpeaking}
              className="inline-flex items-center gap-2 rounded-2xl border border-[#FF4D2E]/50 bg-[#FF4D2E]/20 px-4 py-3 text-xs font-medium text-[#FFE2A8]"
            >
              <Square size={14} className="fill-current" />
              <span>Stop Speaking</span>
            </MagneticButton>
          )}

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

          <MagneticButton
            type="button"
            onClick={onToggleContinuousVoice}
            className={`inline-flex items-center gap-2 rounded-2xl border px-4 py-3 text-xs font-medium transition-colors ${
              continuousVoice
                ? 'border-[#FFB020]/50 bg-[#FFB020]/15 text-[#FFE2A8]'
                : 'border-[rgba(255,200,120,0.14)] bg-white/[0.04] text-[#8C867A] hover:text-[#F4EFE6]'
            }`}
          >
            <Radio size={16} />
            <span>Hands-Free: {continuousVoice ? 'On' : 'Off'}</span>
          </MagneticButton>
        </div>
      </div>

      <div className="lg:col-span-5 space-y-4">
        <GlassCard className="p-6 space-y-3">
          <p className="font-mono-tech text-[11px] uppercase tracking-[0.2em] text-[#FFB020]">
            {isListening ? 'Live Speech Input' : 'Recognition Status'}
          </p>
          <p className="text-sm text-[#F4EFE6]">
            {isListening && interimTranscript ? (
              <span className="italic text-[#FFE2A8]">&ldquo;{interimTranscript}&rdquo;</span>
            ) : speechSupported ? (
              isListening
                ? 'Listening actively... Speak naturally to launch apps, navigate pages, or ask FRIDAY anything.'
                : 'Browser SpeechRecognition engine ready. Enable Hands-Free to keep listening automatically after replies.'
            ) : (
              'Web Speech API is not supported in this browser. You can still test every command from the Command Bar.'
            )}
          </p>
        </GlassCard>

        <GlassCard className="p-6 space-y-3">
          <p className="font-mono-tech text-[11px] uppercase tracking-[0.2em] text-[#8C867A]">
            Try Speaking
          </p>
          <div className="flex flex-wrap gap-2">
            {VOICE_EXAMPLES.map((ex) => (
              <span
                key={ex}
                className="rounded-full border border-[rgba(255,200,120,0.14)] bg-white/[0.03] px-3 py-1 font-mono-tech text-[11px] text-[#FFE2A8]/90"
              >
                {ex}
              </span>
            ))}
          </div>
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
