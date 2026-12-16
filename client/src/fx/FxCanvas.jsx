import React, { useEffect, useRef } from 'react';
import { FIREBALL_IMPACT_MS } from './useGameFx';

/**
 * One <canvas> over the 2D board for particles, so hundreds of squares don't
 * each run their own effect. It only animates while something is alive.
 *
 * Props:
 *   events      from useGameFx; each new id is played once
 *   pointOf     (cubeKey) => { x, y } centre in canvas pixels, or null if off screen
 *   cell        square size in px (effects scale with it)
 *   width/height  canvas size in CSS px
 *   colorOf     (playerId) => colour
 *   reducedMotion  fades only: no particles
 */

const SPELL_COLOR = {
  fireball: '#f97316',
  frost: '#7dd3fc',
  ward: '#facc15',
  haste: '#fde047',
  thaw: '#bae6fd',
  wardEnd: '#fde68a'
};

const rand = (a, b) => a + Math.random() * (b - a);
const pick = (list) => list[Math.floor(Math.random() * list.length)];

// --- particle kinds ------------------------------------------------------------
// Each particle: { x, y, vx, vy, life, max, size, color, kind, gravity, drag, rot, vr }

const spawnFireball = (ps, fx, p, cell, w) => {
  const startX = p.x - Math.min(w, cell * 8);
  const startY = p.y - cell * 6;
  const flight = FIREBALL_IMPACT_MS / 1000;
  // The projectile, with a trail of embers behind it
  ps.push({ kind: 'bolt', x: startX, y: startY, tx: p.x, ty: p.y, sx: startX, sy: startY, life: 0, max: flight, size: cell * 0.45, color: '#fb923c' });
  // Impact: flash, shockwave, embers and smoke
  ps.push({ kind: 'flash', x: p.x, y: p.y, life: -flight, max: 0.28, size: cell * 2.2, color: '#fff7ed' });
  ps.push({ kind: 'ring', x: p.x, y: p.y, life: -flight, max: 0.45, size: cell * 2.6, color: '#f97316', width: cell * 0.18 });
  for (let i = 0; i < 36; i++) {
    const a = rand(0, Math.PI * 2);
    const s = rand(2, 7) * cell;
    ps.push({
      kind: 'dot', x: p.x, y: p.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - cell * 2,
      life: -flight, max: rand(0.45, 0.9), size: rand(0.06, 0.16) * cell,
      color: pick(['#fde047', '#fb923c', '#f97316', '#ef4444', '#fff7ed']), gravity: cell * 14, drag: 2.2, glow: true
    });
  }
  for (let i = 0; i < 8; i++) {
    const a = rand(0, Math.PI * 2);
    ps.push({
      kind: 'smoke', x: p.x, y: p.y, vx: Math.cos(a) * cell, vy: Math.sin(a) * cell - cell * 1.2,
      life: -flight - 0.05, max: rand(0.6, 1), size: rand(0.3, 0.55) * cell, color: '#94a3b8', drag: 1.5
    });
  }
};

const spawnFrost = (ps, p, cell) => {
  // Shards rush in and lock onto the cube, then a cold sparkle
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const r = cell * rand(1.4, 2.2);
    ps.push({
      kind: 'shard', x: p.x + Math.cos(a) * r, y: p.y + Math.sin(a) * r, tx: p.x, ty: p.y, sx: p.x + Math.cos(a) * r, sy: p.y + Math.sin(a) * r,
      life: 0, max: 0.32, size: cell * 0.28, color: pick(['#e0f2fe', '#7dd3fc', '#38bdf8']), rot: a
    });
  }
  ps.push({ kind: 'flash', x: p.x, y: p.y, life: -0.3, max: 0.3, size: cell * 1.4, color: '#e0f2fe' });
  for (let i = 0; i < 12; i++) {
    ps.push({
      kind: 'star', x: p.x + rand(-0.5, 0.5) * cell, y: p.y + rand(-0.5, 0.5) * cell, vx: rand(-0.6, 0.6) * cell, vy: rand(-1.2, -0.2) * cell,
      life: -0.3, max: rand(0.5, 0.8), size: rand(0.1, 0.18) * cell, color: '#f0f9ff', drag: 1.5
    });
  }
};

const spawnThaw = (ps, p, cell) => {
  // Ice cracks and shatters outward
  for (let i = 0; i < 18; i++) {
    const a = rand(0, Math.PI * 2);
    const s = rand(1.5, 4.5) * cell;
    ps.push({
      kind: 'shard', x: p.x, y: p.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - cell, rot: a, vr: rand(-10, 10),
      life: 0, max: rand(0.4, 0.7), size: rand(0.15, 0.3) * cell, color: pick(['#e0f2fe', '#bae6fd', '#7dd3fc']), gravity: cell * 10, drag: 1.2, free: true
    });
  }
};

const spawnWard = (ps, p, cell) => {
  ps.push({ kind: 'ring', x: p.x, y: p.y, life: 0, max: 0.55, size: cell * 1.6, color: '#facc15', width: cell * 0.12 });
  ps.push({ kind: 'ring', x: p.x, y: p.y, life: -0.12, max: 0.55, size: cell * 1.1, color: '#fde68a', width: cell * 0.08 });
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    ps.push({
      kind: 'star', x: p.x + Math.cos(a) * cell * 0.6, y: p.y + Math.sin(a) * cell * 0.6, vx: Math.cos(a) * cell * 0.4, vy: -rand(0.8, 1.8) * cell,
      life: -0.1, max: rand(0.6, 0.9), size: rand(0.1, 0.16) * cell, color: pick(['#fde047', '#facc15', '#fff7d6']), drag: 1
    });
  }
};

const spawnHaste = (ps, cell, w, h, color) => {
  // Speed lines sweep across the board
  for (let i = 0; i < 16; i++) {
    const y = rand(0.08, 0.92) * h;
    ps.push({
      kind: 'streak', x: -rand(0, w * 0.4), y, vx: w * rand(2.2, 3.2), vy: 0, life: -rand(0, 0.15), max: 0.45,
      size: rand(0.06, 0.12) * cell, len: rand(1.5, 4) * cell, color: i % 3 === 0 ? color : '#fde047'
    });
  }
};

const spawnConfetti = (ps, w, h, cell, color) => {
  const colors = [color, color, '#facc15', '#ffffff', '#f472b6', '#38bdf8'];
  for (let i = 0; i < 90; i++) {
    ps.push({
      kind: 'confetti', x: rand(0, w), y: -rand(0, h * 0.3), vx: rand(-1, 1) * cell, vy: rand(2, 6) * cell,
      life: -rand(0, 0.3), max: rand(1.4, 2.2), size: rand(0.18, 0.3) * cell, color: pick(colors), rot: rand(0, 6), vr: rand(-8, 8),
      gravity: cell * 3, drag: 0.6
    });
  }
};

const spawnFade = (ps, p, cell, color) => {
  ps.push({ kind: 'fade', x: p.x, y: p.y, life: 0, max: 0.35, size: cell, color });
};

// --- drawing -----------------------------------------------------------------

const ease = (t) => 1 - Math.pow(1 - t, 3);

const draw = (g, q) => {
  const t = Math.max(0, Math.min(1, q.life / q.max));
  const fade = 1 - t;
  switch (q.kind) {
    case 'bolt': {
      const k = ease(t);
      const x = q.sx + (q.tx - q.sx) * k;
      const y = q.sy + (q.ty - q.sy) * k;
      const grad = g.createRadialGradient(x, y, 0, x, y, q.size * 1.8);
      grad.addColorStop(0, '#fffbeb');
      grad.addColorStop(0.35, '#fdba74');
      grad.addColorStop(1, 'rgba(249,115,22,0)');
      g.fillStyle = grad;
      g.beginPath();
      g.arc(x, y, q.size * 1.8, 0, Math.PI * 2);
      g.fill();
      // Trail
      g.strokeStyle = 'rgba(251,146,60,0.55)';
      g.lineWidth = q.size * 0.9;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(q.sx + (q.tx - q.sx) * Math.max(0, k - 0.35), q.sy + (q.ty - q.sy) * Math.max(0, k - 0.35));
      g.lineTo(x, y);
      g.stroke();
      break;
    }
    case 'flash': {
      const r = q.size * (0.4 + ease(t) * 0.6);
      const grad = g.createRadialGradient(q.x, q.y, 0, q.x, q.y, r);
      grad.addColorStop(0, q.color);
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      g.globalAlpha = fade;
      g.fillStyle = grad;
      g.beginPath();
      g.arc(q.x, q.y, r, 0, Math.PI * 2);
      g.fill();
      break;
    }
    case 'ring':
      g.globalAlpha = fade;
      g.strokeStyle = q.color;
      g.lineWidth = q.width * fade + 0.5;
      g.beginPath();
      g.arc(q.x, q.y, q.size * ease(t), 0, Math.PI * 2);
      g.stroke();
      break;
    case 'dot':
    case 'star':
      g.globalAlpha = fade;
      g.fillStyle = q.color;
      if (q.glow) {
        g.shadowColor = q.color;
        g.shadowBlur = q.size * 3;
      }
      g.beginPath();
      if (q.kind === 'star') {
        const s = q.size * (0.6 + 0.4 * Math.sin(q.life * 30));
        g.moveTo(q.x, q.y - s * 2);
        g.lineTo(q.x + s * 0.5, q.y);
        g.lineTo(q.x, q.y + s * 2);
        g.lineTo(q.x - s * 0.5, q.y);
        g.closePath();
        g.moveTo(q.x - s * 2, q.y);
        g.lineTo(q.x, q.y + s * 0.5);
        g.lineTo(q.x + s * 2, q.y);
        g.lineTo(q.x, q.y - s * 0.5);
        g.closePath();
      } else {
        g.arc(q.x, q.y, q.size, 0, Math.PI * 2);
      }
      g.fill();
      g.shadowBlur = 0;
      break;
    case 'smoke':
      g.globalAlpha = 0.28 * fade;
      g.fillStyle = q.color;
      g.beginPath();
      g.arc(q.x, q.y, q.size * (1 + t), 0, Math.PI * 2);
      g.fill();
      break;
    case 'shard': {
      let x = q.x;
      let y = q.y;
      let alpha = fade;
      if (!q.free) {
        const k = ease(t);
        x = q.sx + (q.tx - q.sx) * k;
        y = q.sy + (q.ty - q.sy) * k;
        alpha = 1;
      }
      g.save();
      g.globalAlpha = alpha;
      g.translate(x, y);
      g.rotate(q.rot);
      g.fillStyle = q.color;
      g.beginPath();
      g.moveTo(-q.size, 0);
      g.lineTo(0, -q.size * 0.3);
      g.lineTo(q.size, 0);
      g.lineTo(0, q.size * 0.3);
      g.closePath();
      g.fill();
      g.restore();
      break;
    }
    case 'streak':
      g.globalAlpha = Math.min(1, fade * 1.5);
      g.strokeStyle = q.color;
      g.lineWidth = q.size;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(q.x - q.len, q.y);
      g.lineTo(q.x, q.y);
      g.stroke();
      break;
    case 'confetti':
      g.save();
      g.globalAlpha = Math.min(1, fade * 2);
      g.translate(q.x, q.y);
      g.rotate(q.rot);
      g.fillStyle = q.color;
      g.fillRect(-q.size / 2, -q.size / 4, q.size, (q.size / 2) * Math.abs(Math.cos(q.life * 6)) + 1);
      g.restore();
      break;
    case 'fade':
      g.globalAlpha = 0.6 * fade;
      g.fillStyle = q.color;
      g.fillRect(q.x - q.size / 2, q.y - q.size / 2, q.size, q.size);
      break;
    default:
  }
  g.globalAlpha = 1;
};

const step = (q, dt) => {
  q.life += dt;
  if (q.life < 0) return; // waiting for its delay
  if (q.vx !== undefined) {
    if (q.drag) {
      q.vx *= Math.max(0, 1 - q.drag * dt);
      q.vy *= Math.max(0, 1 - q.drag * dt);
    }
    if (q.gravity) q.vy += q.gravity * dt;
    q.x += q.vx * dt;
    q.y += q.vy * dt;
  }
  if (q.vr) q.rot += q.vr * dt;
};

const FxCanvas = ({ events, pointOf, cell, width, height, colorOf, reducedMotion, margin = 0 }) => {
  const canvasRef = useRef(null);
  const particles = useRef([]);
  const played = useRef(new Set());
  const frame = useRef(null);
  const latest = useRef({ pointOf, cell, width, height, colorOf, reducedMotion, margin });
  latest.current = { pointOf, cell, width, height, colorOf, reducedMotion, margin };

  useEffect(() => {
    const { pointOf: at, cell: c, width: w, height: h, colorOf: color, reducedMotion: calm, margin: m } = latest.current;
    const ps = particles.current;
    let added = false;
    for (const fx of events) {
      if (played.current.has(fx.id)) continue;
      played.current.add(fx.id);
      const raw = fx.key ? at(fx.key) : null;
      const p = raw ? { x: raw.x + m, y: raw.y + m } : null;
      if (fx.key && !p) continue; // off screen (cropped board)
      const before = ps.length;
      if (calm) {
        if (p && SPELL_COLOR[fx.kind]) spawnFade(ps, p, c, SPELL_COLOR[fx.kind]);
      } else {
        switch (fx.kind) {
          case 'fireball': spawnFireball(ps, fx, p, c, w); break;
          case 'frost': spawnFrost(ps, p, c); break;
          case 'thaw': spawnThaw(ps, p, c); break;
          case 'ward': spawnWard(ps, p, c); break;
          case 'wardEnd': spawnFade(ps, p, c, SPELL_COLOR.wardEnd); break;
          case 'haste': spawnHaste(ps, c, w + m * 2, h + m * 2, color(fx.playerId) || '#fde047'); break;
          case 'win': spawnConfetti(ps, w + m * 2, h + m * 2, c, color(fx.playerId) || '#22c55e'); break;
          default:
        }
      }
      added ||= ps.length > before;
    }
    if (!added || frame.current) return;

    let last = performance.now();
    const tick = (now) => {
      const canvas = canvasRef.current;
      if (!canvas) {
        frame.current = null;
        return;
      }
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const g = canvas.getContext('2d');
      const dpr = window.devicePixelRatio || 1;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, canvas.width, canvas.height);
      const alive = [];
      for (const q of particles.current) {
        step(q, dt);
        if (q.life < q.max) {
          if (q.life >= 0) draw(g, q);
          alive.push(q);
        }
      }
      particles.current = alive;
      if (alive.length) {
        frame.current = requestAnimationFrame(tick);
      } else {
        g.clearRect(0, 0, canvas.width, canvas.height);
        frame.current = null;
      }
    };
    frame.current = requestAnimationFrame(tick);
  }, [events]);

  useEffect(() => () => frame.current && cancelAnimationFrame(frame.current), []);

  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  const fullW = width + margin * 2;
  const fullH = height + margin * 2;
  return (
    <canvas
      ref={canvasRef}
      width={Math.round(fullW * dpr)}
      height={Math.round(fullH * dpr)}
      aria-hidden="true"
      className="absolute pointer-events-none z-40"
      style={{ left: -margin, top: -margin, width: fullW, height: fullH }}
    />
  );
};

export default FxCanvas;
