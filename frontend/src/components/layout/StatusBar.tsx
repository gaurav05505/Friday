import { motion, useReducedMotion } from 'framer-motion';
import { Mic, MicOff, Radio } from 'lucide-react';
import type { CoreState } from '../../types/friday';
import { FRIDAY_TOKENS } from '../../styles/tokens';

interface StatusBarProps {
  coreState: CoreState;
  speechSupported: boolean;
}

const WAVE_BARS = [0.4, 0.85, 0.55, 1, 0.7, 0.45, 0.9, 0.6];

export const StatusBar = ({ coreState, speechSupported }: StatusBarProps) => {
  const prefersReduced = useReducedMotion();
  const isListening = coreState === 'listening';
  const isActive = coreState !== 'idle';

  return (
    <motion.footer
      initial={
        prefersReduced
          ? { opacity: 1 }
          : { opacity: 0, y: 12, filter: 'blur(6px)' }
      }
      animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
      transition={{ duration: 0.55, delay: 0.35, ease: FRIDAY_TOKENS.motion.easeSmooth }}
      className="relative z-20 flex flex-wrap items-center justify-between gap-3 rounded-[20px] bg-white/[0.04] backdrop-blur-[24px] border border-[rgba(255,200,120,0.12)] px-4 sm:px-6 py-2.5 text-xs shadow-[inset_0_1px_0_rgba(255,226,168,0.06)]"
    >
      {/* Left: Connection + Mic */}
      <div className="flex flex-wrap items-center gap-4 sm:gap-6">
        <div className="flex items-center gap-2 text-[#8C867A]">
          <Radio size={13} className="text-[#FFB020]" />
          <span className="font-mono-tech text-[11px]">
            Bridge: <span className="text-[#F4EFE6]">Simulated Local</span>
          </span>
        </div>

        <div className="hidden sm:block h-3 w-px bg-[rgba(255,200,120,0.14)]" />

        <div className="flex items-center gap-2 text-[#8C867A]">
          {speechSupported ? (
            <Mic
              size={13}
              className={isListening ? 'text-[#FF4D2E]' : 'text-[#FFB020]'}
            />
          ) : (
            <MicOff size={13} className="text-[#8C867A]" />
          )}
          <span className="font-mono-tech text-[11px]">
            Mic:{' '}
            <span className={isListening ? 'text-[#FF4D2E]' : 'text-[#F4EFE6]'}>
              {!speechSupported ? 'Unsupported' : isListening ? 'Listening' : 'Standby'}
            </span>
          </span>
        </div>
      </div>

      {/* Center: Mini Waveform + Mode */}
      <div className="flex items-center gap-3">
        <div className="flex items-end gap-0.5 h-3.5" aria-hidden="true">
          {WAVE_BARS.map((height, idx) => (
            <motion.span
              key={idx}
              animate={
                prefersReduced
                  ? undefined
                  : isActive
                    ? {
                        scaleY: [0.35, height, 0.25, height * 0.85, 0.35],
                      }
                    : {
                        scaleY: [0.25, 0.45, 0.25],
                      }
              }
              transition={{
                duration: isActive ? 0.65 : 2.4,
                delay: idx * 0.08,
                repeat: Infinity,
                ease: 'easeInOut',
              }}
              style={{ transformOrigin: 'bottom' }}
              className={`w-[2px] h-3.5 rounded-full ${
                isListening ? 'bg-[#FF4D2E]' : 'bg-[#FFB020]'
              }`}
            />
          ))}
        </div>

        <span className="font-mono-tech text-[11px] uppercase tracking-[0.16em] text-[#FFE2A8]/90">
          Mode: {coreState}
        </span>
      </div>

      {/* Right: FRIDAY online */}
      <div className="flex items-center gap-2">
        <span className="relative flex h-2 w-2">
          <span className="absolute inline-flex h-full w-full rounded-full bg-[#FFB020] opacity-75 animate-ping" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-[#FFB020]" />
        </span>
        <span className="font-display text-xs font-medium tracking-wide text-[#F4EFE6]">
          FRIDAY online
        </span>
      </div>
    </motion.footer>
  );
};
