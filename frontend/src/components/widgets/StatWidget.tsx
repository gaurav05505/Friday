import { motion } from 'framer-motion';
import { useAnimatedNumber } from '../../hooks/useAnimatedNumber';

interface StatWidgetProps {
  label: string;
  value: number;
  unit?: string;
  sublabel?: string;
  accentColor?: 'gold' | 'ember';
  size?: number;
}

export const StatWidget = ({
  label,
  value,
  unit = '%',
  sublabel,
  accentColor = 'gold',
  size = 86,
}: StatWidgetProps) => {
  const animated = useAnimatedNumber(value, 540);
  const clamped = Math.max(0, Math.min(100, animated));

  const strokeWidth = 6;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (clamped / 100) * circumference;

  const strokeHex = accentColor === 'ember' ? '#FF4D2E' : '#FFB020';

  return (
    <div className="flex items-center gap-3.5">
      <div className="relative flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="rgba(255, 200, 120, 0.12)"
            strokeWidth={strokeWidth}
          />
          <motion.circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={strokeHex}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            animate={{ strokeDashoffset }}
            transition={{ duration: 0.45, ease: 'easeOut' }}
            style={{
              filter: `drop-shadow(0 0 8px ${
                accentColor === 'ember' ? 'rgba(255,77,46,0.45)' : 'rgba(255,176,32,0.45)'
              })`,
            }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-mono-tech text-base font-semibold text-[#F4EFE6]">
            {Math.round(animated)}
            <span className="text-[11px] text-[#8C867A]">{unit}</span>
          </span>
        </div>
      </div>

      <div className="min-w-0">
        <p className="font-display text-xs font-medium text-[#F4EFE6]">{label}</p>
        {sublabel && (
          <p className="font-mono-tech text-[11px] text-[#8C867A] truncate mt-0.5">
            {sublabel}
          </p>
        )}
      </div>
    </div>
  );
};
