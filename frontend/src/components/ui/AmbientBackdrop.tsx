import { motion, useReducedMotion } from 'framer-motion';

interface AmbientBackdropProps {
  showParticles: boolean;
}

const PARTICLES = Array.from({ length: 22 }, (_, i) => ({
  id: i,
  left: `${(i * 17 + 9) % 94}%`,
  top: `${(i * 23 + 11) % 90}%`,
  size: i % 4 === 0 ? 3 : i % 2 === 0 ? 2 : 1.5,
  duration: 11 + (i % 7) * 2.5,
  delay: (i % 5) * 0.9,
  driftX: i % 2 === 0 ? 18 : -18,
  driftY: -26 - (i % 4) * 10,
}));

export const AmbientBackdrop = ({ showParticles }: AmbientBackdropProps) => {
  const prefersReduced = useReducedMotion();

  return (
    <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#07080A]">
      {/* Warm obsidian aurora gradient */}
      <motion.div
        aria-hidden="true"
        animate={
          prefersReduced
            ? undefined
            : {
                scale: [1, 1.06, 1],
                opacity: [0.42, 0.58, 0.42],
              }
        }
        transition={{ duration: 14, repeat: Infinity, ease: 'easeInOut' }}
        className="absolute -top-1/4 left-1/2 h-[78vh] w-[78vw] -translate-x-1/2 rounded-full blur-[130px]"
        style={{
          background:
            'radial-gradient(circle, rgba(255,176,32,0.12) 0%, rgba(255,77,46,0.05) 42%, rgba(7,8,10,0) 74%)',
        }}
      />

      {/* Secondary soft lower-right warm ember haze */}
      <div
        aria-hidden="true"
        className="absolute -bottom-32 right-0 h-[420px] w-[520px] rounded-full blur-[140px] opacity-35"
        style={{
          background:
            'radial-gradient(circle, rgba(255,176,32,0.09) 0%, rgba(7,8,10,0) 72%)',
        }}
      />

      {/* Faint architectural grid masked radially */}
      <div
        aria-hidden="true"
        className="absolute inset-0 opacity-[0.22]"
        style={{
          backgroundImage:
            'linear-gradient(rgba(255, 200, 120, 0.045) 1px, transparent 1px), linear-gradient(90deg, rgba(255, 200, 120, 0.045) 1px, transparent 1px)',
          backgroundSize: '64px 64px',
          maskImage: 'radial-gradient(ellipse 75% 70% at 50% 45%, black 15%, transparent 100%)',
          WebkitMaskImage:
            'radial-gradient(ellipse 75% 70% at 50% 45%, black 15%, transparent 100%)',
        }}
      />

      {/* Subtle floating gold dust particles */}
      {showParticles &&
        !prefersReduced &&
        PARTICLES.map((p) => (
          <motion.span
            key={p.id}
            aria-hidden="true"
            initial={{ opacity: 0.1, x: 0, y: 0 }}
            animate={{
              opacity: [0.08, 0.42, 0.08],
              x: [0, p.driftX, 0],
              y: [0, p.driftY, 0],
            }}
            transition={{
              duration: p.duration,
              delay: p.delay,
              repeat: Infinity,
              ease: 'easeInOut',
            }}
            style={{
              left: p.left,
              top: p.top,
              width: p.size,
              height: p.size,
            }}
            className="absolute rounded-full bg-[#FFE2A8] shadow-[0_0_8px_rgba(255,176,32,0.45)]"
          />
        ))}

      {/* Subtle film grain */}
      <div aria-hidden="true" className="friday-grain absolute inset-0" />
    </div>
  );
};
