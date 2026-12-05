import { useEffect, useState } from 'react';

export const HudTerminal = ({ history, onClear }) => {
  return (
    <div className="relative overflow-hidden rounded-sm border border-cyan-400/30 bg-[#1a1d20]/70 backdrop-blur-sm p-3 font-mono text-[11px] shadow-[0_0_24px_rgba(34,211,238,0.06)]">
      {/* Subtle scanline */}
      <div className="pointer-events-none absolute inset-x-0 h-8 bg-gradient-to-b from-cyan-400/10 to-transparent animate-hud-scanline" />

      {/* Window Title Bar */}
      <div className="flex items-center justify-between border-b border-cyan-400/20 pb-2 mb-2.5">
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-cyan-400 animate-pulse" />
          <span className="text-[10px] tracking-[0.22em] text-cyan-300/90 uppercase">
            FRIDAY // COMMAND_STREAM
          </span>
        </div>
        <div className="flex items-center gap-2">
          {history.length > 0 && (
            <button
              type="button"
              onClick={onClear}
              className="text-[10px] text-cyan-400/70 hover:text-cyan-200 uppercase tracking-wider cursor-pointer"
            >
              CLR
            </button>
          )}
          <div className="flex gap-1">
            <span className="h-2 w-2 border border-rose-400/70 bg-rose-500/30" />
            <span className="h-2 w-2 border border-cyan-400/60" />
          </div>
        </div>
      </div>

      {/* Diagnostic / Live Command Stream */}
      <div className="hud-scroll max-h-44 overflow-y-auto space-y-2 pr-1">
        <div className="text-cyan-400/60 text-[10px] leading-relaxed">
          <div>SYS.INIT :: NEURAL_BRIDGE [PORT:3000] READY</div>
          <div>AVAILABLE :: open youtube | youtube &lt;q&gt; | google &lt;q&gt; | time</div>
        </div>

        {history.length === 0 ? (
          <div className="text-cyan-200/75 py-2">
            &gt; Awaiting operator directive<span className="animate-hud-blink">_</span>
          </div>
        ) : (
          history.map((item) => (
            <div
              key={item.id}
              className="border-l-2 border-cyan-400/40 pl-2.5 py-0.5 space-y-1"
            >
              <div className="flex items-center justify-between text-[10px] text-cyan-400/60">
                <span>&gt; {item.command}</span>
                <span>{item.timestamp}</span>
              </div>

              {item.error ? (
                <div className="text-rose-400">ERR // {item.error}</div>
              ) : (
                <>
                  <div className="text-emerald-300/95">{item.data?.reply}</div>
                  {item.data?.url && (
                    <a
                      href={item.data.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block truncate text-[10px] text-amber-300/90 hover:text-amber-200 underline"
                    >
                      [{item.data.action}] {item.data.url}
                    </a>
                  )}
                </>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
};

export const HudHexCluster = ({ status, commandCount }) => {
  return (
    <div className="relative rounded-sm border border-cyan-400/20 bg-[#1a1d20]/55 backdrop-blur-sm p-3 font-mono">
      {/* Top horizontal ruler with animated slider */}
      <div className="mb-3">
        <div className="flex items-center justify-between text-[10px] tracking-[0.2em] text-cyan-300/75 uppercase mb-1">
          <span>TELEMETRY // HUD-01</span>
          <span className="text-amber-300/90">
            {status === 'processing' ? 'SYNCING' : 'LOCKED'}
          </span>
        </div>
        <div className="relative h-3 flex items-center">
          <div className="w-full h-px bg-cyan-400/30" />
          <div className="absolute inset-0 flex justify-between px-1">
            {Array.from({ length: 18 }).map((_, i) => (
              <span
                key={i}
                className={`w-px bg-cyan-300/40 ${i % 3 === 0 ? 'h-2.5' : 'h-1.5'}`}
              />
            ))}
          </div>
          <div className="absolute left-2 w-2.5 h-2.5 bg-cyan-300 shadow-[0_0_8px_#67e8f9] animate-hud-slider" />
        </div>
      </div>

      {/* Interlocking Wireframe Hexagons + Metrics */}
      <div className="flex items-center justify-between gap-3">
        <svg viewBox="0 0 150 96" className="w-36 h-24 shrink-0">
          <g fill="none" strokeLinecap="round" strokeLinejoin="round">
            <polygon
              points="46,10 68,22 68,48 46,60 24,48 24,22"
              stroke="rgba(224, 242, 254, 0.75)"
              strokeWidth="1.5"
              className="animate-hud-pulse-soft"
            />
            <polygon
              points="78,26 102,39 102,66 78,79 54,66 54,39"
              stroke="rgba(34, 211, 238, 0.55)"
              strokeWidth="1.2"
            />
            <polygon
              points="110,12 128,22 128,43 110,53 92,43 92,22"
              stroke="rgba(251, 146, 60, 0.55)"
              strokeWidth="1"
            />
            <line x1="12" y1="68" x2="142" y2="68" stroke="rgba(34,211,238,0.25)" strokeWidth="1" />
            <circle cx="46" cy="35" r="3" fill="#67e8f9" />
            <circle cx="78" cy="52" r="2.2" fill="#fdba74" />
          </g>
        </svg>

        <div className="flex-1 space-y-1.5 text-[10px] text-cyan-200/80">
          <div className="flex justify-between border-b border-cyan-400/15 pb-1">
            <span className="text-cyan-400/60">API TARGET</span>
            <span>:3000/api</span>
          </div>
          <div className="flex justify-between border-b border-cyan-400/15 pb-1">
            <span className="text-cyan-400/60">COMMANDS</span>
            <span className="text-amber-300">{String(commandCount).padStart(3, '0')}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-cyan-400/60">MATRIX</span>
            <span className="text-emerald-300">NOMINAL</span>
          </div>
        </div>
      </div>
    </div>
  );
};

export const HudNodeMatrix = ({ status, lastAction }) => {
  const isWarning = status === 'error';

  return (
    <div className="relative rounded-sm border border-cyan-400/20 bg-[#1a1d20]/55 backdrop-blur-sm p-3 font-mono space-y-2.5">
      {/* Warning / Status Pill matching video bottom-left */}
      <div className="flex items-center justify-between gap-2">
        <div
          className={`inline-flex items-center gap-2 rounded-sm border px-2.5 py-1 text-[10px] tracking-[0.16em] uppercase ${
            isWarning
              ? 'border-rose-500/60 bg-rose-950/50 text-rose-200'
              : 'border-amber-400/40 bg-amber-950/25 text-amber-200/90'
          }`}
        >
          <span>{isWarning ? '⚠ Link Warning' : '◆ Core Nominal'}</span>
        </div>
        <span className="text-[10px] text-cyan-400/60 uppercase">
          ACT: {lastAction || 'IDLE'}
        </span>
      </div>

      {/* Linked rotating mini-nodes */}
      <svg viewBox="0 0 240 72" className="w-full h-16">
        <g stroke="rgba(103, 232, 249, 0.35)" strokeWidth="1" fill="none">
          <line x1="36" y1="36" x2="96" y2="24" />
          <line x1="96" y1="24" x2="156" y2="44" />
          <line x1="156" y1="44" x2="206" y2="26" />
        </g>

        {[
          { cx: 36, cy: 36, r: 16, speed: 'animate-hud-spin-medium', color: '#67e8f9' },
          { cx: 96, cy: 24, r: 13, speed: 'animate-hud-spin-reverse', color: '#fdba74' },
          { cx: 156, cy: 44, r: 18, speed: 'animate-hud-spin-slow', color: '#67e8f9' },
          { cx: 206, cy: 26, r: 11, speed: 'animate-hud-spin-fast', color: '#e0f2fe' },
        ].map((node, idx) => (
          <g key={idx}>
            <circle
              cx={node.cx}
              cy={node.cy}
              r={node.r}
              fill="none"
              stroke={node.color}
              strokeOpacity="0.65"
              strokeWidth="1.5"
              strokeDasharray="16 8 6 8"
              className={node.speed}
              style={{ transformOrigin: `${node.cx}px ${node.cy}px` }}
            />
            <circle cx={node.cx} cy={node.cy} r="3" fill={node.color} />
          </g>
        ))}
      </svg>

      {/* Segmented power bars */}
      <div className="grid grid-cols-12 gap-1">
        {Array.from({ length: 12 }).map((_, i) => (
          <div
            key={i}
            className={`h-1.5 rounded-[1px] transition-colors duration-300 ${
              i < (status === 'processing' ? 11 : 8)
                ? i > 8
                  ? 'bg-amber-400/85'
                  : 'bg-cyan-400/75'
                : 'bg-cyan-950/60'
            }`}
          />
        ))}
      </div>
    </div>
  );
};

export const HudWaveform = ({ status }) => {
  const [phase, setPhase] = useState(0);

  useEffect(() => {
    let raf;
    const tick = () => {
      setPhase((p) => p + (status === 'processing' ? 0.14 : 0.045));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [status]);

  const buildCurve = (amp, offset, freq) => {
    const pts = [];
    for (let x = 0; x <= 240; x += 12) {
      const env = Math.sin((x / 240) * Math.PI);
      const y =
        66 -
        env *
          (amp +
            Math.sin(x * freq + phase + offset) * (amp * 0.48) +
            Math.cos(x * freq * 1.6 - phase) * (amp * 0.22));
      pts.push(`${x},${y.toFixed(1)}`);
    }
    return `M 0,72 L ${pts.join(' L ')} L 240,72 Z`;
  };

  const ampPrimary = status === 'processing' ? 38 : status === 'active' ? 30 : 22;
  const ampSecondary = status === 'processing' ? 28 : 16;

  return (
    <div className="relative rounded-sm border border-cyan-400/20 bg-[#1a1d20]/55 backdrop-blur-sm p-3 font-mono space-y-2">
      <div className="flex items-center justify-between text-[10px] tracking-[0.18em] text-cyan-300/80 uppercase">
        <span>SIGNAL // TRACKING ENGINE</span>
        <span className="text-cyan-400">
          {status === 'processing' ? 'HIGH GAIN' : 'STANDBY'}
        </span>
      </div>

      <svg viewBox="0 0 240 76" className="w-full h-20 overflow-visible">
        <defs>
          <linearGradient id="hudWave1" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="rgba(34, 211, 238, 0.55)" />
            <stop offset="100%" stopColor="rgba(34, 211, 238, 0.02)" />
          </linearGradient>
          <linearGradient id="hudWave2" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="rgba(251, 146, 60, 0.45)" />
            <stop offset="100%" stopColor="rgba(251, 146, 60, 0.02)" />
          </linearGradient>
        </defs>

        {/* Grid baseline */}
        <line x1="0" y1="72" x2="240" y2="72" stroke="rgba(34, 211, 238, 0.25)" strokeWidth="1" />
        <line x1="0" y1="36" x2="240" y2="36" stroke="rgba(34, 211, 238, 0.1)" strokeDasharray="3 4" />

        <path
          d={buildCurve(ampSecondary, 1.4, 0.045)}
          fill="url(#hudWave2)"
          stroke="rgba(251, 146, 60, 0.7)"
          strokeWidth="1.2"
        />
        <path
          d={buildCurve(ampPrimary, 0, 0.032)}
          fill="url(#hudWave1)"
          stroke="rgba(103, 232, 249, 0.85)"
          strokeWidth="1.5"
        />
      </svg>
    </div>
  );
};
