import { motion, useReducedMotion } from 'framer-motion';
import type { CoreState } from '../../types/friday';
import { FRIDAY_TOKENS } from '../../styles/tokens';

interface CoreOrbProps {
  state: CoreState;
  isBooting?: boolean;
  onClick?: () => void;
  size?: 'hero' | 'compact' | 'orb';
  showStatusLabel?: boolean;
}

const ORBIT_PARTICLES = Array.from({ length: 14 }, (_, i) => ({
  id: i,
  angle: (i / 14) * 360,
  radius: 108 + (i % 3) * 18,
  size: i % 3 === 0 ? 3.5 : 2,
}));

const AUDIO_BARS = Array.from({ length: 32 }, (_, i) => ({
  id: i,
  angle: (i / 32) * 360,
  base: 8 + ((i * 7) % 12),
}));

const STATE_LABELS: Record<CoreState, string> = {
  idle: 'STANDBY',
  listening: 'LISTENING',
  thinking: 'PROCESSING',
  speaking: 'SPEAKING',
};

export const CoreOrb = ({
  state,
  isBooting = false,
  onClick,
  size = 'hero',
  showStatusLabel = true,
}: CoreOrbProps) => {
  const prefersReduced = useReducedMotion();

  const dimClass =
    size === 'orb'
      ? 'w-[74px] h-[74px]'
      : size === 'compact'
        ? 'w-[200px] h-[200px] sm:w-[230px] sm:h-[230px]'
        : 'w-[220px] h-[220px] sm:w-[260px] sm:h-[260px] 2xl:w-[340px] 2xl:h-[340px]';

  const outerSpinDuration =
    state === 'thinking' ? 7 : state === 'listening' ? 14 : state === 'speaking' ? 11 : 28;
  const midSpinDuration =
    state === 'thinking' ? 5 : state === 'listening' ? 10 : state === 'speaking' ? 9 : 20;

  return (
    <div className="relative flex flex-col items-center justify-center select-none">
      <motion.div
        onClick={onClick}
        role={onClick ? 'button' : undefined}
        tabIndex={onClick ? 0 : undefined}
        onKeyDown={(e) => {
          if (onClick && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            onClick();
          }
        }}
        whileHover={onClick && !prefersReduced ? { scale: 1.02 } : undefined}
        whileTap={onClick && !prefersReduced ? { scale: 0.98 } : undefined}
        className={`relative flex items-center justify-center ${dimClass} ${
          onClick ? 'cursor-pointer' : ''
        }`}
        aria-label={`FRIDAY Core — ${STATE_LABELS[state]}`}
      >
        {/* Warm molten-gold atmospheric aura */}
        <motion.div
          animate={
            prefersReduced
              ? undefined
              : state === 'listening'
                ? { scale: [1, 1.18, 1], opacity: [0.45, 0.78, 0.45] }
                : state === 'thinking'
                  ? { scale: [1, 1.1, 1], opacity: [0.5, 0.85, 0.5] }
                  : state === 'speaking'
                    ? { scale: [1, 1.12, 0.98, 1.14, 1], opacity: [0.55, 0.85, 0.55] }
                    : { scale: [1, 1.05, 1], opacity: [0.3, 0.48, 0.3] }
          }
          transition={{
            duration: state === 'idle' ? 4.4 : state === 'speaking' ? 1.2 : 1.9,
            repeat: Infinity,
            ease: 'easeInOut',
          }}
          className="pointer-events-none absolute inset-6 rounded-full blur-3xl"
          style={{
            background:
              state === 'listening'
                ? 'radial-gradient(circle, rgba(255,77,46,0.34) 0%, rgba(255,176,32,0.22) 48%, transparent 74%)'
                : 'radial-gradient(circle, rgba(255,176,32,0.36) 0%, rgba(255,226,168,0.14) 45%, transparent 74%)',
          }}
        />

        {/* Boot ignition light sweep */}
        {isBooting && !prefersReduced && (
          <motion.div
            initial={{ x: '-90%', opacity: 0 }}
            animate={{ x: '110%', opacity: [0, 0.9, 0] }}
            transition={{ duration: 1.2, ease: FRIDAY_TOKENS.motion.easeSmooth }}
            className="pointer-events-none absolute inset-8 rounded-full bg-gradient-to-r from-transparent via-[#FFE2A8]/55 to-transparent blur-md"
          />
        )}

        {/* Listening outward ripples */}
        {state === 'listening' &&
          !prefersReduced &&
          [0, 1, 2].map((wave) => (
            <motion.span
              key={wave}
              initial={{ scale: 0.62, opacity: 0.65 }}
              animate={{ scale: 1.26, opacity: 0 }}
              transition={{
                duration: 2.1,
                delay: wave * 0.7,
                repeat: Infinity,
                ease: 'easeOut',
              }}
              className="pointer-events-none absolute inset-4 rounded-full border border-[#FF4D2E]/55"
            />
          ))}

        {/* Layer 1: Outer hairline compass ring */}
        <motion.div
          className="pointer-events-none absolute inset-0"
          animate={{ scale: state === 'listening' ? 1.05 : 1 }}
          transition={{ duration: 0.45, ease: FRIDAY_TOKENS.motion.easeSmooth }}
        >
          <svg viewBox="0 0 320 320" className="h-full w-full overflow-visible">
            <motion.circle
              cx="160"
              cy="160"
              r="142"
              fill="none"
              stroke="rgba(255, 200, 120, 0.16)"
              strokeWidth="1"
              initial={prefersReduced ? false : { pathLength: 0, opacity: 0 }}
              animate={{ pathLength: 1, opacity: 1 }}
              transition={{ duration: 1.1, ease: FRIDAY_TOKENS.motion.easeSmooth }}
            />
          </svg>
        </motion.div>

        {/* Layer 2: Outer segmented rotating ring */}
        <motion.div
          className="pointer-events-none absolute inset-0"
          animate={prefersReduced ? undefined : { rotate: 360 }}
          transition={{
            duration: outerSpinDuration,
            repeat: Infinity,
            ease: 'linear',
          }}
        >
          <svg viewBox="0 0 320 320" className="h-full w-full overflow-visible">
            <defs>
              <linearGradient id="goldArcGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#FFE2A8" stopOpacity="0.95" />
                <stop offset="55%" stopColor="#FFB020" stopOpacity="0.6" />
                <stop offset="100%" stopColor="#FF4D2E" stopOpacity="0.2" />
              </linearGradient>
            </defs>
            <motion.circle
              cx="160"
              cy="160"
              r="128"
              fill="none"
              stroke="url(#goldArcGrad)"
              strokeWidth="1.8"
              strokeDasharray="64 26 18 32 92 38"
              strokeLinecap="round"
              initial={prefersReduced ? false : { pathLength: 0, opacity: 0 }}
              animate={{ pathLength: 1, opacity: 0.9 }}
              transition={{ duration: 1.25, delay: 0.15, ease: FRIDAY_TOKENS.motion.easeSmooth }}
            />
            {[0, 90, 180, 270].map((deg) => {
              const rad = (deg * Math.PI) / 180;
              return (
                <line
                  key={deg}
                  x1={160 + Math.cos(rad) * 135}
                  y1={160 + Math.sin(rad) * 135}
                  x2={160 + Math.cos(rad) * 143}
                  y2={160 + Math.sin(rad) * 143}
                  stroke="#FFE2A8"
                  strokeOpacity="0.65"
                  strokeWidth="1.5"
                />
              );
            })}
          </svg>
        </motion.div>

        {/* Layer 3: Counter-rotating precision mechanical ring */}
        <motion.div
          className="pointer-events-none absolute inset-0"
          animate={prefersReduced ? undefined : { rotate: -360 }}
          transition={{
            duration: midSpinDuration,
            repeat: Infinity,
            ease: 'linear',
          }}
        >
          <svg viewBox="0 0 320 320" className="h-full w-full overflow-visible">
            <motion.circle
              cx="160"
              cy="160"
              r="104"
              fill="none"
              stroke={state === 'listening' ? '#FF4D2E' : '#FFB020'}
              strokeOpacity="0.52"
              strokeWidth="1.4"
              strokeDasharray="32 16 8 18"
              initial={prefersReduced ? false : { pathLength: 0, opacity: 0 }}
              animate={{ pathLength: 1, opacity: 1 }}
              transition={{ duration: 1.1, delay: 0.25, ease: FRIDAY_TOKENS.motion.easeSmooth }}
            />
            <circle
              cx="160"
              cy="160"
              r="92"
              fill="none"
              stroke="rgba(255, 226, 168, 0.2)"
              strokeWidth="1"
              strokeDasharray="2 7"
            />
          </svg>
        </motion.div>

        {/* Layer 4: Orbiting particles */}
        <motion.div
          className="pointer-events-none absolute inset-0"
          animate={prefersReduced ? undefined : { rotate: 360 }}
          transition={{
            duration: state === 'thinking' ? 3.2 : 16,
            repeat: Infinity,
            ease: 'linear',
          }}
        >
          <svg viewBox="0 0 320 320" className="h-full w-full overflow-visible">
            {ORBIT_PARTICLES.map((p) => {
              const rad = (p.angle * Math.PI) / 180;
              const cx = 160 + Math.cos(rad) * p.radius;
              const cy = 160 + Math.sin(rad) * p.radius;
              return (
                <circle
                  key={p.id}
                  cx={cx}
                  cy={cy}
                  r={state === 'thinking' ? p.size * 1.15 : p.size * 0.75}
                  fill={p.id % 4 === 0 ? '#FF4D2E' : '#FFE2A8'}
                  fillOpacity={state === 'thinking' ? 0.9 : 0.45}
                />
              );
            })}
          </svg>
        </motion.div>

        {/* Layer 5: Audio-reactive waveform ring when speaking or listening */}
        {(state === 'speaking' || state === 'listening') && (
          <div className="pointer-events-none absolute inset-0">
            <svg viewBox="0 0 320 320" className="h-full w-full overflow-visible">
              {AUDIO_BARS.map((bar) => {
                const rad = (bar.angle * Math.PI) / 180;
                const innerR = 72;
                const activeLen =
                  state === 'speaking' ? bar.base * 1.45 : bar.base * 0.7;
                const x1 = 160 + Math.cos(rad) * innerR;
                const y1 = 160 + Math.sin(rad) * innerR;
                const x2 = 160 + Math.cos(rad) * (innerR + activeLen);
                const y2 = 160 + Math.sin(rad) * (innerR + activeLen);

                return (
                  <motion.line
                    key={bar.id}
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke={state === 'listening' ? '#FF4D2E' : '#FFE2A8'}
                    strokeWidth="2"
                    strokeLinecap="round"
                    animate={
                      prefersReduced
                        ? undefined
                        : {
                            opacity: [0.35, 0.95, 0.35],
                            strokeWidth: [1.5, 2.6, 1.5],
                          }
                    }
                    transition={{
                      duration: 0.42 + (bar.id % 5) * 0.09,
                      repeat: Infinity,
                      ease: 'easeInOut',
                      delay: (bar.id % 8) * 0.04,
                    }}
                  />
                );
              })}
            </svg>
          </div>
        )}

        {/* Layer 6: Inner Reactor Iris */}
        <motion.div
          className="pointer-events-none absolute inset-0"
          animate={
            prefersReduced
              ? undefined
              : state === 'idle'
                ? { scale: [1, 1.045, 1] }
                : state === 'thinking'
                  ? { scale: [0.96, 1.07, 0.96] }
                  : { scale: [1, 1.09, 1] }
          }
          transition={{
            duration: state === 'idle' ? 4 : 1.1,
            repeat: Infinity,
            ease: 'easeInOut',
          }}
        >
          <svg viewBox="0 0 320 320" className="h-full w-full overflow-visible">
            <defs>
              <radialGradient id="fridayOrbIris" cx="42%" cy="38%" r="62%">
                <stop offset="0%" stopColor="#FFF5DF" />
                <stop offset="32%" stopColor="#FFE2A8" />
                <stop offset="68%" stopColor="#FFB020" />
                <stop offset="100%" stopColor="#7C2D12" />
              </radialGradient>
            </defs>
            <circle
              cx="160"
              cy="160"
              r="60"
              fill="url(#fridayOrbIris)"
              fillOpacity="0.16"
              stroke="rgba(255, 226, 168, 0.45)"
              strokeWidth="1.2"
            />
            <circle
              cx="160"
              cy="160"
              r="46"
              fill="none"
              stroke="rgba(255, 226, 168, 0.3)"
              strokeWidth="1"
              strokeDasharray="12 10"
            />
          </svg>
        </motion.div>

        {/* Layer 7: Glowing Molten Heart */}
        <motion.div
          className="pointer-events-none absolute inset-0"
          animate={
            prefersReduced
              ? undefined
              : {
                  scale:
                    state === 'speaking'
                      ? [1, 1.16, 0.94, 1.12, 1]
                      : state === 'thinking'
                        ? [1, 1.1, 1]
                        : [1, 1.05, 1],
                  opacity: [0.85, 1, 0.85],
                }
          }
          transition={{
            duration: state === 'speaking' ? 0.8 : state === 'thinking' ? 1.0 : 3.6,
            repeat: Infinity,
            ease: 'easeInOut',
          }}
          style={{
            filter: 'drop-shadow(0 0 18px rgba(255, 176, 32, 0.65))',
          }}
        >
          <svg viewBox="0 0 320 320" className="h-full w-full overflow-visible">
            <defs>
              <radialGradient id="fridayOrbHeart" cx="42%" cy="38%" r="62%">
                <stop offset="0%" stopColor="#FFF5DF" />
                <stop offset="32%" stopColor="#FFE2A8" />
                <stop offset="68%" stopColor="#FFB020" />
                <stop offset="100%" stopColor="#7C2D12" />
              </radialGradient>
            </defs>
            <circle cx="160" cy="160" r="34" fill="url(#fridayOrbHeart)" />
          </svg>
        </motion.div>
      </motion.div>

      {/* State status pill */}
      {showStatusLabel && (
        <motion.div
          layout
          className="mt-1 inline-flex items-center gap-2 rounded-full border border-[rgba(255,200,120,0.16)] bg-white/[0.04] px-3.5 py-1 backdrop-blur-xl"
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              state === 'listening'
                ? 'bg-[#FF4D2E] shadow-[0_0_8px_#FF4D2E] animate-ping'
                : state === 'thinking'
                  ? 'bg-[#FFB020] shadow-[0_0_8px_#FFB020] animate-pulse'
                  : state === 'speaking'
                    ? 'bg-[#FFE2A8] shadow-[0_0_8px_#FFE2A8] animate-pulse'
                    : 'bg-[#FFB020] shadow-[0_0_6px_#FFB020]'
            }`}
          />
          <span className="font-mono-tech text-[10px] tracking-[0.24em] text-[#FFE2A8]/90">
            {STATE_LABELS[state]}
          </span>
        </motion.div>
      )}
    </div>
  );
};
