import { ArrowUp, Mic, MicOff, Sparkles } from 'lucide-react';
import { motion, useReducedMotion } from 'framer-motion';
import { useRef, useEffect } from 'react';
import type { CoreState } from '../../types/friday';
import { MagneticButton } from '../ui/MagneticButton';
import { FRIDAY_TOKENS } from '../../styles/tokens';

interface CommandBarProps {
  value: string;
  onChange: (val: string) => void;
  onSubmit: (text: string) => void;
  onToggleVoice: () => void;
  coreState: CoreState;
  speechSupported: boolean;
  quickChips?: string[];
}

const DEFAULT_CHIPS = [
  'Open YouTube',
  'Open Spotify',
  'Search the web',
  'Open VS Code',
  'What time is it?',
];

export const CommandBar = ({
  value,
  onChange,
  onSubmit,
  onToggleVoice,
  coreState,
  speechSupported,
  quickChips = DEFAULT_CHIPS,
}: CommandBarProps) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const prefersReduced = useReducedMotion();
  const isListening = coreState === 'listening';
  const isThinking = coreState === 'thinking';

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Ctrl+K or Cmd+K focuses command input
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!value.trim() || isThinking) return;
    onSubmit(value);
  };

  return (
    <motion.div
      initial={
        prefersReduced
          ? { opacity: 1 }
          : { opacity: 0, y: 16, filter: 'blur(8px)' }
      }
      animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
      transition={{ duration: 0.55, delay: 0.28, ease: FRIDAY_TOKENS.motion.easeSmooth }}
      className="w-full max-w-2xl mx-auto space-y-3"
    >
      <form
        onSubmit={handleFormSubmit}
        className="group relative rounded-[24px] p-[1px] bg-gradient-to-r from-[rgba(255,200,120,0.22)] via-[rgba(255,176,32,0.35)] to-[rgba(255,200,120,0.16)] shadow-[0_16px_44px_rgba(0,0,0,0.55)] focus-within:from-[#FFB020]/70 focus-within:via-[#FFE2A8]/60 focus-within:to-[#FF4D2E]/50 transition-all duration-300"
      >
        <div className="flex items-center gap-2.5 rounded-[23px] bg-[#0B0C0F]/92 backdrop-blur-[24px] px-4 py-2.5">
          <Sparkles
            size={17}
            className={`shrink-0 transition-colors ${
              isThinking ? 'text-[#FFB020] animate-spin' : 'text-[#FFB020]/80'
            }`}
          />

          <input
            ref={inputRef}
            type="text"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={
              isListening
                ? 'Listening for voice command...'
                : 'Ask FRIDAY or type a command...'
            }
            className="flex-1 bg-transparent py-1.5 text-sm sm:text-[15px] text-[#F4EFE6] placeholder-[#8C867A] focus:outline-none"
          />

          <span className="hidden sm:inline-flex items-center rounded-lg border border-[rgba(255,200,120,0.14)] bg-white/[0.03] px-2 py-0.5 font-mono-tech text-[10px] text-[#8C867A]">
            Ctrl+K
          </span>

          {/* Voice toggle */}
          <MagneticButton
            type="button"
            onClick={onToggleVoice}
            title={
              speechSupported
                ? isListening
                  ? 'Stop listening (Space)'
                  : 'Start voice input (Space)'
                : 'SpeechRecognition unsupported in this browser'
            }
            className={`flex h-10 w-10 items-center justify-center rounded-2xl border transition-all ${
              isListening
                ? 'border-[#FF4D2E] bg-[#FF4D2E]/20 text-[#FF4D2E] shadow-[0_0_20px_rgba(255,77,46,0.35)]'
                : 'border-[rgba(255,200,120,0.16)] bg-white/[0.04] text-[#F4EFE6] hover:border-[#FFB020]/50 hover:text-[#FFE2A8]'
            }`}
          >
            {speechSupported ? <Mic size={17} /> : <MicOff size={17} />}
          </MagneticButton>

          {/* Send button */}
          <MagneticButton
            type="submit"
            disabled={!value.trim() || isThinking}
            className="flex h-10 items-center gap-1.5 rounded-2xl bg-gradient-to-r from-[#FFB020] to-[#FFE2A8] px-4 text-xs font-semibold text-[#07080A] shadow-[0_0_22px_rgba(255,176,32,0.35)] disabled:opacity-35 disabled:cursor-not-allowed transition-opacity"
          >
            <span>{isThinking ? 'Thinking' : 'Run'}</span>
            <ArrowUp size={15} strokeWidth={2.4} />
          </MagneticButton>
        </div>
      </form>

      {/* Quick-action chips */}
      <div className="flex flex-wrap items-center justify-center gap-2">
        {quickChips.map((chip) => (
          <MagneticButton
            key={chip}
            type="button"
            strength={0.16}
            onClick={() => onSubmit(chip)}
            disabled={isThinking}
            className="rounded-full border border-[rgba(255,200,120,0.14)] bg-white/[0.03] hover:bg-[#FFB020]/12 hover:border-[#FFB020]/45 px-3.5 py-1.5 text-xs text-[#8C867A] hover:text-[#FFE2A8] transition-colors disabled:opacity-40"
          >
            {chip}
          </MagneticButton>
        ))}
      </div>
    </motion.div>
  );
};
