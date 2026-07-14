/**
 * Deterministic Canvas particle fountain / rupture / network / collapse.
 * Driven purely from normalized scroll progress (0-1) for perfect reverse scrubbing.
 * One render loop. Capped DPR. Mouse influences collapse target.
 * All math is position = f(progress, seed, pointer).
 */
import { CONFIG, isCompact, prefersReduced } from './config.js';

let canvas = null;
let ctx = null;
let particles = [];
let progress = 0;
let pointer = { x: 0.5, y: 0.55 }; // normalized
let raf = 0;
let dpr = 1;
let width = 0;
let height = 0;
let isActive = false;
let mouseActive = false;

const { particles: P } = CONFIG;

function seededRandom(seed) {
  // Simple deterministic LCG
  let s = seed * 16807 % 2147483647;
  return () => {
    s = s * 16807 % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function createParticle(i, total) {
  const r = seededRandom(i + 17);
  const r2 = seededRandom(i * 3 + 9);
  const r3 = seededRandom(i * 7 + 31);
  // Full viewport occupation (tiny margins only)
  const baseX = 0.035 + r() * 0.93;
  const baseY = 0.04 + r2() * 0.92;
  const isShard = r3() > 0.72; // ~28% are elongated mineral shards/streaks
  return {
    seed: i,
    // Parametric base (used for all phases)
    baseX,
    baseY,
    // Eruption velocity vector (upward + lateral bias for full coverage)
    vx: (r() - 0.5) * 2.6,
    vy: -2.1 - r2() * 1.35,
    // Size variety
    size: isShard ? (1.1 + r() * 1.9) : (1.8 + r() * 2.9),
    // Phase timing offsets for organic feel
    offset: r() * 0.19,
    // For network connections
    connectSeed: r2(),
    // Color weight
    amberWeight: 0.55 + r() * 0.45,
    // Visual type for shards vs dots
    isShard,
    angle: (r3() - 0.5) * 1.8, // for streak rotation
  };
}

function resizeCanvas() {
  if (!canvas || !ctx) return;
  const rect = canvas.getBoundingClientRect();
  width = Math.max(320, Math.floor(rect.width));
  height = Math.max(320, Math.floor(rect.height));

  const targetDPR = Math.min(P.maxDPR, window.devicePixelRatio || 1);
  dpr = isCompact() ? Math.min(1.25, targetDPR) : targetDPR;

  canvas.width = Math.floor(width * dpr);
  canvas.height = Math.floor(height * dpr);
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function getCount() {
  if (prefersReduced()) return P.reducedCount;
  if (isCompact()) return P.mobileCount;
  const w = window.innerWidth;
  if (w < 1100) return P.tabletCount;
  return P.desktopCount;
}

function initParticles(count) {
  particles = [];
  const total = count || getCount();
  for (let i = 0; i < total; i++) {
    particles.push(createParticle(i, total));
  }
}

function getPhase(p) {
  const { erupt, network, collapse } = P.phases;
  if (p < erupt) return 'erupt';
  if (p < network) return 'network';
  if (p < collapse) return 'collapse';
  return 'resolve';
}

// Core deterministic position function (progress drives everything)
function computePosition(particle, p, ptr) {
  const { erupt, network, collapse } = P.phases;
  const off = particle.offset;
  const pp = Math.max(0, Math.min(1, p - off * 0.6)); // slight per-particle phase shift

  let x = particle.baseX;
  let y = particle.baseY;

  const phase = getPhase(pp);

  if (phase === 'erupt' || pp < erupt) {
    // Erupt upward + outward to fill entire viewport quickly (maximal fountain)
    const t = Math.min(1, pp / (erupt + 0.01));
    x += particle.vx * t * 0.48;
    y += particle.vy * t * 0.95 + (1 - t) * 0.04;
    // Strong lateral spread early
    x += (x - 0.5) * t * 0.22;
    // Occasional extra upward lift for shards
    if (particle.isShard) y -= t * 0.09;
  } else if (phase === 'network' || (pp >= erupt && pp < network)) {
    // Hold + oscillation + wide network formation across full frame
    const t = (pp - erupt) / Math.max(0.01, network - erupt);
    const osc = Math.sin((pp + particle.seed) * 7.4) * 0.022;
    x = particle.baseX + particle.vx * 0.11 * (1 - t) + osc * 1.2;
    y = particle.baseY + particle.vy * 0.14 * (1 - t) * 0.65 + osc * 0.7;
  } else if (phase === 'collapse' || (pp >= network && pp < collapse)) {
    // Accelerate toward pointer (or center) — coherent reverse
    const t = (pp - network) / Math.max(0.01, collapse - network);
    const tx = ptr.x + (particle.seed % 7 - 3) * 0.008;
    const ty = ptr.y;
    const force = Math.pow(t, 0.82) * P.collapseForce;
    x = x * (1 - force) + tx * force;
    y = y * (1 - force) + ty * force;
  } else {
    // Resolve: settle into architectural cluster near pointer/center
    const t = Math.min(1, (pp - collapse) / 0.18 + 0.08);
    const tx = ptr.x * 0.78 + 0.5 * 0.22;
    const ty = ptr.y * 0.74 + 0.46 * 0.26;
    x = x * (1 - t) + tx * t;
    y = y * (1 - t) + ty * t;
    x = x * 0.982 + tx * 0.018;
    y = y * 0.982 + ty * 0.018;
  }

  // Very slight margins only — full viewport coverage
  x = Math.max(0.012, Math.min(0.988, x));
  y = Math.max(0.03, Math.min(0.97, y));
  return { x, y };
}

function draw() {
  if (!ctx || !width || !height) return;

  ctx.clearRect(0, 0, width, height);

  const p = progress;
  const ptr = pointer;
  const count = particles.length;
  if (!count) return;

  const phase = getPhase(p);

  // Slightly stronger ambient fog wash for depth
  ctx.fillStyle = 'rgba(12, 13, 12, 0.22)';
  ctx.fillRect(0, 0, width, height);

  // Draw connecting network lines — brighter and more present for "maximal wow"
  if (phase === 'network' || phase === 'collapse' || p > 0.22) {
    const distThresh = P.connectDistance * (phase === 'collapse' ? 0.72 : 1.0);

    // First pass: thicker softer connections
    ctx.strokeStyle = P.color;
    ctx.lineWidth = 1.6;
    ctx.globalAlpha = P.linkAlpha * (phase === 'collapse' ? 0.55 : 0.82);

    for (let i = 0; i < count; i += 1) {
      const a = particles[i];
      const pa = computePosition(a, p, ptr);
      // Slightly more connections for density without killing perf
      for (let j = i + 1; j < Math.min(i + 7, count); j += 1) {
        const b = particles[j];
        const pb = computePosition(b, p, ptr);
        const dx = (pa.x - pb.x) * width;
        const dy = (pa.y - pb.y) * height;
        const d = Math.hypot(dx, dy);
        if (d > 9 && d < distThresh) {
          const alphaMod = (1 - d / distThresh);
          ctx.globalAlpha = Math.max(0.06, P.linkAlpha * alphaMod * (phase === 'collapse' ? 0.48 : 0.9));
          ctx.beginPath();
          ctx.moveTo(pa.x * width, pa.y * height);
          ctx.lineTo(pb.x * width, pb.y * height);
          ctx.stroke();
        }
      }
    }

    // Second pass: bright thin energetic lines
    ctx.strokeStyle = '#f2c8a0';
    ctx.lineWidth = 0.85;
    for (let i = 0; i < count; i += 2) {
      const a = particles[i];
      const pa = computePosition(a, p, ptr);
      for (let j = i + 3; j < Math.min(i + 8, count); j += 2) {
        const b = particles[j];
        const pb = computePosition(b, p, ptr);
        const dx = (pa.x - pb.x) * width;
        const dy = (pa.y - pb.y) * height;
        const d = Math.hypot(dx, dy);
        if (d > 11 && d < distThresh * 0.82) {
          ctx.globalAlpha = 0.35 + (1 - d / distThresh) * 0.45;
          ctx.beginPath();
          ctx.moveTo(pa.x * width, pa.y * height);
          ctx.lineTo(pb.x * width, pb.y * height);
          ctx.stroke();
        }
      }
    }
  }
  ctx.globalAlpha = 1;

  // Draw particles — mix of dots and mineral shards/streaks
  for (let i = 0; i < count; i++) {
    const part = particles[i];
    const pos = computePosition(part, p, ptr);

    const px = pos.x * width;
    const py = pos.y * height;

    let sz = part.size;
    if (phase === 'erupt') sz *= (0.65 + ((p + part.seed * 0.03) % 0.34) * 2.1);
    if (phase === 'network') sz *= (0.82 + Math.sin(p * 8.5 + part.seed) * 0.24);

    const amber = part.amberWeight;
    const isShard = part.isShard;

    if (isShard && (phase !== 'resolve' || (i % 4 === 0))) {
      // Mineral shard / streak — elongated, angled, architectural
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(part.angle + (phase === 'erupt' ? (p - 0.1) * 1.6 : 0));

      // Bright streak core
      ctx.fillStyle = P.color;
      ctx.globalAlpha = phase === 'resolve' ? 0.92 : (0.75 + amber * 0.22);
      ctx.fillRect(-sz * 0.5, -sz * 0.18, sz * 2.6, sz * 0.36);

      // Edge highlight
      ctx.fillStyle = '#f8e2c8';
      ctx.globalAlpha = 0.6;
      ctx.fillRect(-sz * 0.5, -sz * 0.06, sz * 2.6, sz * 0.12);

      ctx.restore();
    } else {
      // Classic particle with halo
      ctx.fillStyle = P.color;

      // Halo
      ctx.globalAlpha = phase === 'resolve' ? 0.32 : 0.24;
      ctx.beginPath();
      ctx.arc(px, py, sz * 2.85, 0, Math.PI * 2);
      ctx.fill();

      // Core
      ctx.globalAlpha = phase === 'resolve' ? 0.96 : (0.82 + amber * 0.18);
      ctx.beginPath();
      ctx.arc(px, py, sz, 0, Math.PI * 2);
      ctx.fill();

      // Bright kernel
      if (phase !== 'resolve' || i % 4 === 0) {
        ctx.fillStyle = '#f7d9b3';
        ctx.globalAlpha = 0.7;
        ctx.beginPath();
        ctx.arc(px - sz * 0.22, py - sz * 0.28, Math.max(0.7, sz * 0.38), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.globalAlpha = 1;

  // Final resolve architectural anchor traces + extra bright filaments (fuller frame)
  if (phase === 'resolve' || p > 0.86) {
    ctx.strokeStyle = P.accent;
    ctx.lineWidth = 1.1;
    ctx.globalAlpha = 0.42;
    const cx = ptr.x * width;
    const cy = ptr.y * height * 0.93;

    for (let k = 0; k < 5; k++) {
      const off = (k - 2) * 22;
      ctx.beginPath();
      ctx.moveTo(cx - 52 - off * 0.7, cy - 28 - k);
      ctx.lineTo(cx + 58 + off * 0.55, cy + 24 + k * 0.6);
      ctx.stroke();
    }

    // A few extra micro filaments for density in resolve
    ctx.lineWidth = 0.6;
    ctx.globalAlpha = 0.28;
    for (let k = 0; k < 3; k++) {
      ctx.beginPath();
      ctx.moveTo(cx - 18, cy - 14 + k * 9);
      ctx.lineTo(cx + 31, cy + 11 - k * 7);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
}

function renderLoop() {
  draw();
  if (isActive) {
    raf = requestAnimationFrame(renderLoop);
  } else {
    raf = 0;
  }
}

function setActive(active) {
  isActive = Boolean(active);
  if (isActive && !raf) raf = requestAnimationFrame(renderLoop);
  if (!isActive && raf) {
    cancelAnimationFrame(raf);
    raf = 0;
  }
}

function onScrollProgress(newProgress) {
  progress = Math.max(0, Math.min(1, newProgress));
  // Draw immediately for scrub responsiveness (loop will keep it alive)
  if (!raf && isActive) {
    draw();
  }
}

function onPointerMove(e) {
  if (!canvas || !isActive) return;
  const rect = canvas.getBoundingClientRect();
  const nx = (e.clientX - rect.left) / rect.width;
  const ny = (e.clientY - rect.top) / rect.height;
  pointer.x = Math.max(0.08, Math.min(0.92, nx));
  pointer.y = Math.max(0.12, Math.min(0.88, ny));
  mouseActive = true;
}

function onPointerLeave() {
  mouseActive = false;
  // drift pointer slowly back toward architectural center
  pointer.x = 0.5;
  pointer.y = 0.54;
}

export function initRupture(canvasEl) {
  canvas = canvasEl;
  if (!canvas) return null;

  ctx = canvas.getContext('2d', { alpha: true, desynchronized: true });
  if (!ctx) return null;

  const reduced = prefersReduced();
  if (reduced) {
    canvas.style.display = 'none';
    return null;
  }

  resizeCanvas();
  initParticles(getCount());

  isActive = false;

  // Pointer influence only on fine pointer devices
  if (window.matchMedia('(pointer:fine)').matches) {
    canvas.addEventListener('pointermove', onPointerMove, { passive: true });
    canvas.addEventListener('pointerleave', onPointerLeave, { passive: true });
    // Seed initial pointer near center
    pointer = { x: 0.5, y: 0.52 };
  }

  window.addEventListener('resize', () => {
    resizeCanvas();
    const newCount = getCount();
    if (newCount !== particles.length) {
      initParticles(newCount);
    }
    draw();
  }, { passive: true });

  draw();

  // Expose for debug/demo
  window.KAIROS_RUPTURE = { setProgress: onScrollProgress, getProgress: () => progress };

  return {
    setProgress: onScrollProgress,
    setActive,
    resize: resizeCanvas,
    destroy: () => {
      isActive = false;
      if (raf) cancelAnimationFrame(raf);
      if (canvas) {
        canvas.removeEventListener('pointermove', onPointerMove);
        canvas.removeEventListener('pointerleave', onPointerLeave);
      }
      particles = [];
      ctx = null;
      canvas = null;
    },
  };
}

export function updateRuptureProgress(p) {
  if (window.KAIROS_RUPTURE) {
    window.KAIROS_RUPTURE.setProgress(p);
  }
}
