export const FRIDAY_TOKENS = {
  colors: {
    bg: '#07080A',
    bgElevated: '#0C0D10',
    surface: 'rgba(255, 255, 255, 0.04)',
    surfaceHover: 'rgba(255, 255, 255, 0.065)',
    border: 'rgba(255, 200, 120, 0.12)',
    borderStrong: 'rgba(255, 176, 32, 0.34)',
    primary: '#FFB020',
    accent: '#FF4D2E',
    highlight: '#FFE2A8',
    text: '#F4EFE6',
    textMuted: '#8C867A',
  },
  radii: {
    card: '24px',
    pill: '9999px',
    control: '16px',
  },
  typography: {
    display: "'Space Grotesk', system-ui, sans-serif",
    sans: "'Inter', system-ui, sans-serif",
    mono: "'JetBrains Mono', ui-monospace, monospace",
  },
  motion: {
    springSnappy: { type: 'spring' as const, stiffness: 360, damping: 30, mass: 0.8 },
    springGentle: { type: 'spring' as const, stiffness: 200, damping: 24, mass: 0.9 },
    easeSmooth: [0.22, 1, 0.36, 1] as const,
  },
} as const;
