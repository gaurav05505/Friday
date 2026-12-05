import { useEffect, useRef } from 'react';

const ORBITS = [
  { rx: 168, ry: 52, tilt: -0.62, speed: 0.9, color: '34, 211, 238', nodeColor: '#67e8f9', phase: 0.4 },
  { rx: 152, ry: 44, tilt: 0.48, speed: -1.15, color: '251, 146, 60', nodeColor: '#fdba74', phase: 2.3 },
  { rx: 178, ry: 58, tilt: 1.12, speed: 0.65, color: '186, 230, 253', nodeColor: '#fef08a', phase: 4.1 },
];

const SPARKS = Array.from({ length: 28 }, (_, i) => ({
  angle: (i / 28) * Math.PI * 2,
  dist: 0.25 + ((i * 37) % 65) / 100,
  speed: 0.4 + ((i * 19) % 50) / 60,
  size: 1 + (i % 3) * 0.7,
  phase: i * 0.9,
}));

function drawOrbitHalf(ctx, cx, cy, orbit, time, boost, frontHalf) {
  const { rx, ry, tilt, speed, color, nodeColor, phase } = orbit;
  const steps = 72;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(tilt);

  for (let i = 0; i < steps; i++) {
    const t0 = (i / steps) * Math.PI * 2;
    const t1 = ((i + 1) / steps) * Math.PI * 2;
    const mid = (t0 + t1) / 2;
    const isFront = Math.sin(mid) >= 0;
    if (isFront !== frontHalf) continue;

    const headAngle = (time * speed * (1 + boost * 0.8) + phase) % (Math.PI * 2);
    let diff = ((headAngle - mid) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
    const trail = diff < 1.8 ? 1 - diff / 1.8 : 0.14;
    const alpha = (isFront ? 0.55 : 0.18) * (0.35 + trail * 0.85);

    ctx.beginPath();
    ctx.moveTo(Math.cos(t0) * rx, Math.sin(t0) * ry);
    ctx.lineTo(Math.cos(t1) * rx, Math.sin(t1) * ry);
    ctx.strokeStyle = `rgba(${color}, ${alpha.toFixed(3)})`;
    ctx.lineWidth = trail > 0.5 ? 2 : 1;
    ctx.stroke();
  }

  // Orbiting satellite node
  const nodeAngle = time * speed * (1 + boost * 0.8) + phase;
  const nodeFront = Math.sin(nodeAngle) >= 0;
  if (nodeFront === frontHalf) {
    const nx = Math.cos(nodeAngle) * rx;
    const ny = Math.sin(nodeAngle) * ry;

    const halo = ctx.createRadialGradient(nx, ny, 0, nx, ny, 14);
    halo.addColorStop(0, nodeColor);
    halo.addColorStop(0.35, `rgba(${color}, 0.65)`);
    halo.addColorStop(1, `rgba(${color}, 0)`);

    ctx.beginPath();
    ctx.arc(nx, ny, 14, 0, Math.PI * 2);
    ctx.fillStyle = halo;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(nx, ny, 2.5, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
  }

  ctx.restore();
}

function drawPlasmaSphere(ctx, cx, cy, radius, time, boost, isError) {
  // Outer bloom tailored for #212121
  const outerGlow = ctx.createRadialGradient(cx, cy, radius * 0.4, cx, cy, radius * 1.9);
  if (isError) {
    outerGlow.addColorStop(0, 'rgba(244, 63, 94, 0.45)');
    outerGlow.addColorStop(0.5, 'rgba(234, 88, 12, 0.2)');
    outerGlow.addColorStop(1, 'rgba(33, 33, 33, 0)');
  } else {
    outerGlow.addColorStop(0, `rgba(255, 138, 36, ${0.42 + boost * 0.2})`);
    outerGlow.addColorStop(0.5, 'rgba(234, 88, 12, 0.16)');
    outerGlow.addColorStop(0.82, 'rgba(34, 211, 238, 0.08)');
    outerGlow.addColorStop(1, 'rgba(33, 33, 33, 0)');
  }
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 1.9, 0, Math.PI * 2);
  ctx.fillStyle = outerGlow;
  ctx.fill();

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.clip();

  // Base fiery core sphere
  const sphereGrad = ctx.createRadialGradient(
    cx - radius * 0.18,
    cy - radius * 0.26,
    radius * 0.08,
    cx,
    cy,
    radius
  );
  if (isError) {
    sphereGrad.addColorStop(0, '#ffe4e6');
    sphereGrad.addColorStop(0.35, '#fb7185');
    sphereGrad.addColorStop(0.75, '#be123c');
    sphereGrad.addColorStop(1, '#3b0712');
  } else {
    sphereGrad.addColorStop(0, '#fff7d6');
    sphereGrad.addColorStop(0.28, '#ffb347');
    sphereGrad.addColorStop(0.65, '#d9480f');
    sphereGrad.addColorStop(1, '#3b1206');
  }
  ctx.fillStyle = sphereGrad;
  ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);

  // Animated plasma filaments inside sphere
  for (let layer = 0; layer < 4; layer++) {
    ctx.beginPath();
    const yBase = cy + (layer - 1.5) * (radius * 0.32);
    for (let x = -radius; x <= radius; x += 6) {
      const wave =
        Math.sin(x * 0.055 + time * (1.8 + layer * 0.45) + layer * 1.7) * (10 + boost * 8) +
        Math.cos(x * 0.09 - time * 1.3 + layer) * 6;
      const py = yBase + wave;
      if (x === -radius) ctx.moveTo(cx + x, py);
      else ctx.lineTo(cx + x, py);
    }
    ctx.strokeStyle =
      layer % 2 === 0
        ? `rgba(255, 224, 130, ${0.26 + boost * 0.15})`
        : `rgba(255, 115, 29, ${0.3 + boost * 0.15})`;
    ctx.lineWidth = 8 - layer;
    ctx.stroke();
  }

  // Internal ember particles
  for (const spark of SPARKS) {
    const a = spark.angle + time * spark.speed * (0.5 + boost * 0.7);
    const r = radius * (0.25 + 0.65 * Math.abs(Math.sin(time * 0.5 + spark.phase)) * spark.dist);
    const sx = cx + Math.cos(a) * r;
    const sy = cy + Math.sin(a) * r;
    const alpha = 0.35 + 0.55 * Math.sin(time * 2.5 + spark.phase);

    ctx.beginPath();
    ctx.arc(sx, sy, spark.size, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(255, 240, 195, ${Math.max(0.1, alpha).toFixed(2)})`;
    ctx.fill();
  }

  // Inner glass rim & top specular highlight
  const rimGrad = ctx.createLinearGradient(cx, cy - radius, cx, cy + radius);
  rimGrad.addColorStop(0, 'rgba(255, 255, 255, 0.32)');
  rimGrad.addColorStop(0.35, 'rgba(255, 255, 255, 0)');
  rimGrad.addColorStop(0.85, 'rgba(0, 0, 0, 0.35)');
  rimGrad.addColorStop(1, 'rgba(34, 211, 238, 0.25)');
  ctx.fillStyle = rimGrad;
  ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);

  ctx.restore();

  // Crisp inner white/amber ring border
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.strokeStyle = isError ? 'rgba(251, 113, 133, 0.75)' : 'rgba(255, 214, 153, 0.65)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

const JarvisCore = ({ status = 'idle', onCoreClick }) => {
  const canvasRef = useRef(null);
  const statusRef = useRef(status);

  useEffect(() => {
    statusRef.current = status;
  }, [status]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    const size = 440;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.scale(dpr, dpr);

    let rafId;
    let boost = 0;
    const start = performance.now();

    const render = (now) => {
      const time = (now - start) / 1000;
      const curStatus = statusRef.current;
      const targetBoost = curStatus === 'processing' ? 1 : curStatus === 'active' ? 0.55 : 0;
      boost += (targetBoost - boost) * 0.06;

      ctx.clearRect(0, 0, size, size);

      const cx = size / 2;
      const cy = size / 2;
      const sphereRadius = 74 + Math.sin(time * 2.4) * (1.8 + boost * 2.5);

      // Back halves of 3D orbits
      for (const orbit of ORBITS) {
        drawOrbitHalf(ctx, cx, cy, orbit, time, boost, false);
      }

      // Central fiery reactor sphere
      drawPlasmaSphere(ctx, cx, cy, sphereRadius, time, boost, curStatus === 'error');

      // Front halves of 3D orbits
      for (const orbit of ORBITS) {
        drawOrbitHalf(ctx, cx, cy, orbit, time, boost, true);
      }

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const tickMarks = Array.from({ length: 72 }, (_, i) => i * 5);

  return (
    <div
      onClick={onCoreClick}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if ((e.key === 'Enter' || e.key === ' ') && onCoreClick) {
          e.preventDefault();
          onCoreClick();
        }
      }}
      title="Click to pulse core"
      className="relative flex items-center justify-center w-[320px] h-[320px] sm:w-[400px] sm:h-[400px] lg:w-[440px] lg:h-[440px] select-none cursor-pointer group"
    >
      {/* Ambient radial blend glow on #212121 */}
      <div
        className={`absolute inset-6 rounded-full pointer-events-none transition-all duration-500 blur-2xl ${
          status === 'error'
            ? 'bg-rose-500/15'
            : status === 'processing'
              ? 'bg-amber-500/25 scale-105'
              : 'bg-cyan-500/10 animate-hud-pulse-soft'
        }`}
      />

      {/* Outer SVG HUD concentric rings */}
      <svg
        viewBox="0 0 440 440"
        className="absolute inset-0 w-full h-full pointer-events-none"
      >
        {/* Outer subtle framing brackets */}
        <g stroke="rgba(165, 243, 252, 0.35)" strokeWidth="1" fill="none">
          <path d="M 88 46 A 192 192 0 0 1 136 28" />
          <path d="M 304 28 A 192 192 0 0 1 352 46" />
          <path d="M 88 394 A 192 192 0 0 0 136 412" />
          <path d="M 304 412 A 192 192 0 0 0 352 394" />
        </g>

        {/* Slowly rotating degree tick ring */}
        <g
          className="animate-hud-spin-slow origin-center"
          style={{ transformOrigin: '220px 220px' }}
        >
          <circle
            cx="220"
            cy="220"
            r="164"
            fill="none"
            stroke="rgba(34, 211, 238, 0.18)"
            strokeWidth="1"
            strokeDasharray="3 7"
          />
          {tickMarks.map((deg) => {
            const major = deg % 30 === 0;
            const r1 = major ? 152 : 158;
            const r2 = 164;
            const rad = (deg * Math.PI) / 180;
            return (
              <line
                key={deg}
                x1={220 + Math.cos(rad) * r1}
                y1={220 + Math.sin(rad) * r1}
                x2={220 + Math.cos(rad) * r2}
                y2={220 + Math.sin(rad) * r2}
                stroke={major ? 'rgba(224, 242, 254, 0.7)' : 'rgba(34, 211, 238, 0.35)'}
                strokeWidth={major ? '1.6' : '0.8'}
              />
            );
          })}
        </g>

        {/* Counter-rotating segmented arc ring */}
        <g
          className="animate-hud-spin-reverse origin-center"
          style={{ transformOrigin: '220px 220px' }}
        >
          <circle
            cx="220"
            cy="220"
            r="134"
            fill="none"
            stroke="rgba(224, 242, 254, 0.65)"
            strokeWidth="2.2"
            strokeDasharray="72 34 24 44 96 52"
            strokeLinecap="round"
          />
          <circle
            cx="220"
            cy="220"
            r="124"
            fill="none"
            stroke="rgba(34, 211, 238, 0.4)"
            strokeWidth="1"
            strokeDasharray="16 12"
          />
        </g>

        {/* Fast inner ring around plasma sphere */}
        <g
          className={status === 'processing' ? 'animate-hud-spin-fast' : 'animate-hud-spin-medium'}
          style={{ transformOrigin: '220px 220px' }}
        >
          <circle
            cx="220"
            cy="220"
            r="98"
            fill="none"
            stroke="rgba(251, 146, 60, 0.55)"
            strokeWidth="1.5"
            strokeDasharray="48 22 12 28"
          />
          <circle
            cx="220"
            cy="220"
            r="105"
            fill="none"
            stroke="rgba(255, 255, 255, 0.45)"
            strokeWidth="1"
            strokeDasharray="4 18"
          />
        </g>

        {/* Cardinal crosshair ticks */}
        <g stroke="rgba(103, 232, 249, 0.55)" strokeWidth="1.2">
          <line x1="220" y1="30" x2="220" y2="46" />
          <line x1="220" y1="394" x2="220" y2="410" />
          <line x1="30" y1="220" x2="46" y2="220" />
          <line x1="394" y1="220" x2="410" y2="220" />
        </g>
      </svg>

      {/* Canvas Plasma Sphere + 3D Tilted Orbits */}
      <canvas
        ref={canvasRef}
        className="relative z-10 w-full h-full pointer-events-none"
      />

      {/* Core state label */}
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5 rounded-full bg-[#212121]/85 border border-cyan-400/30 px-3 py-0.5 text-[10px] font-mono tracking-[0.22em] text-cyan-200/90 uppercase backdrop-blur-xs">
        <span
          className={`h-1.5 w-1.5 rounded-full ${
            status === 'error'
              ? 'bg-rose-400 animate-ping'
              : status === 'processing'
                ? 'bg-amber-400 animate-ping'
                : 'bg-cyan-400 animate-pulse'
          }`}
        />
        <span>
          {status === 'processing'
            ? 'PROCESSING'
            : status === 'error'
              ? 'LINK FAULT'
              : status === 'active'
                ? 'EXECUTED'
                : 'F.R.I.D.A.Y. CORE'}
        </span>
      </div>
    </div>
  );
};

export default JarvisCore;
