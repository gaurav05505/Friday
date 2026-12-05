import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'framer-motion';

export function useAnimatedNumber(target: number, durationMs = 520): number {
  const prefersReduced = useReducedMotion();
  const [display, setDisplay] = useState(target);
  const currentRef = useRef(target);

  useEffect(() => {
    if (prefersReduced) {
      currentRef.current = target;
      return;
    }

    const from = currentRef.current;
    if (Math.abs(target - from) < 0.01) {
      currentRef.current = target;
      return;
    }

    let rafId = 0;
    const start = performance.now();

    const step = (now: number) => {
      const elapsed = now - start;
      const progress = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      const next = from + (target - from) * eased;
      currentRef.current = next;
      setDisplay(next);
      if (progress < 1) {
        rafId = requestAnimationFrame(step);
      }
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [target, durationMs, prefersReduced]);

  return prefersReduced ? target : display;
}
