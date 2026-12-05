import { useRef, useState, type ReactNode } from 'react';
import { motion, useReducedMotion, type HTMLMotionProps } from 'framer-motion';
import { FRIDAY_TOKENS } from '../../styles/tokens';

interface GlassCardProps extends Omit<HTMLMotionProps<'section'>, 'children'> {
  children: ReactNode;
  className?: string;
  glowOnHover?: boolean;
  delay?: number;
}

export const GlassCard = ({
  children,
  className = '',
  glowOnHover = true,
  delay = 0,
  ...rest
}: GlassCardProps) => {
  const cardRef = useRef<HTMLElement | null>(null);
  const prefersReduced = useReducedMotion();
  const [cursor, setCursor] = useState<{ x: number; y: number; active: boolean }>({
    x: 0,
    y: 0,
    active: false,
  });

  const handleMouseMove = (e: React.MouseEvent<HTMLElement>) => {
    if (!glowOnHover || prefersReduced || !cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    setCursor({
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
      active: true,
    });
  };

  const handleMouseLeave = () => {
    setCursor((prev) => (prev.active ? { ...prev, active: false } : prev));
  };

  return (
    <motion.section
      ref={cardRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      initial={
        prefersReduced
          ? { opacity: 1 }
          : { opacity: 0, y: 14, filter: 'blur(8px)' }
      }
      animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
      transition={{
        duration: 0.55,
        delay,
        ease: FRIDAY_TOKENS.motion.easeSmooth,
      }}
      className={`group relative overflow-hidden rounded-[24px] bg-white/[0.04] backdrop-blur-[24px] border border-[rgba(255,200,120,0.12)] shadow-[inset_0_1px_0_rgba(255,226,168,0.08),0_20px_50px_rgba(0,0,0,0.45)] transition-colors duration-300 hover:border-[rgba(255,176,32,0.28)] ${className}`}
      {...rest}
    >
      {/* Thin top specular rim highlight */}
      <div className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-[#FFE2A8]/25 to-transparent" />

      {/* Cursor-following warm molten gold spotlight */}
      {glowOnHover && !prefersReduced && (
        <div
          className="pointer-events-none absolute inset-0 transition-opacity duration-300"
          style={{
            opacity: cursor.active ? 1 : 0,
            background: `radial-gradient(280px circle at ${cursor.x}px ${cursor.y}px, rgba(255, 176, 32, 0.11), rgba(255, 77, 46, 0.03) 42%, transparent 72%)`,
          }}
        />
      )}

      <div className="relative z-10 h-full min-h-0 flex flex-col">{children}</div>
    </motion.section>
  );
};
