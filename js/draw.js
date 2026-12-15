// Drawing bubbles on a 2D canvas, in the site's palette only.
import { outline, wallFor, lerp, POP_TIME } from './physics.js';

const INK = '232,225,212', AMBER = '245,165,36', DEEP = '201,123,15';
const rgba = (c, a) => `rgba(${c},${a})`;
const N = 96;
const pts = new Float64Array(N * 2);
const TAU = Math.PI * 2;

// Thin-film colours round the rim; the gradient turns slowly, like film flowing.
const RIM = [[0, AMBER, 0.85], [0.16, INK, 0.9], [0.33, DEEP, 0.55], [0.5, INK, 0.7], [0.68, AMBER, 0.8], [0.84, DEEP, 0.45], [1, AMBER, 0.85]];

function smoothPath(points, n) {
  const p = new Path2D();
  const mx = (i, j) => (points[2 * i] + points[2 * j]) / 2, my = (i, j) => (points[2 * i + 1] + points[2 * j + 1]) / 2;
  p.moveTo(mx(n - 1, 0), my(n - 1, 0));
  for (let k = 0; k < n; k++) {
    const nk = (k + 1) % n;
    p.quadraticCurveTo(points[2 * k], points[2 * k + 1], mx(k, nk), my(k, nk));
  }
  p.closePath();
  return p;
}

function rimGradient(ctx, x, y, turn) {
  const g = ctx.createConicGradient(turn, x, y);
  for (const [at, c, a] of RIM) g.addColorStop(at, rgba(c, a));
  return g;
}

function annulus(ctx, x, y, r0, r1, a0, a1) {
  ctx.beginPath();
  ctx.arc(x, y, r1, a0, a1);
  ctx.arc(x, y, r0, a1, a0, true);
  ctx.closePath();
  ctx.fill();
}

function drawBubble(ctx, world, b, t, ring) {
  const alpha = world.alpha;
  outline(world, b, N, pts, alpha);
  const x = lerp(b.px, b.x, alpha), y = lerp(b.py, b.y, alpha), r = b.R * b.s;
  if (r < 0.5) return;
  const path = smoothPath(pts, N);
  const body = ctx.createRadialGradient(x - r * 0.25, y - r * 0.3, r * 0.1, x, y, r);
  body.addColorStop(0, rgba(INK, 0));
  body.addColorStop(0.7, rgba(INK, 0.012));
  body.addColorStop(1, rgba(INK, 0.075));
  ctx.fillStyle = body;
  ctx.fill(path);

  ctx.save();
  ctx.clip(path);
  // A window behind the viewer, reflected at the upper left: two curved panes.
  ctx.fillStyle = rgba(INK, 0.17);
  annulus(ctx, x, y, r * 0.6, r * 0.8, -2.64, -2.4);
  annulus(ctx, x, y, r * 0.6, r * 0.8, -2.34, -2.08);
  ctx.fillStyle = rgba(INK, 0.5);
  ctx.beginPath();
  ctx.arc(x + Math.cos(-2.2) * r * 0.88, y + Math.sin(-2.2) * r * 0.88, Math.max(1, r * 0.035), 0, TAU);
  ctx.fill();
  // Warm light bouncing back from below.
  ctx.strokeStyle = rgba(AMBER, 0.24);
  ctx.lineWidth = Math.max(1.5, r * 0.05);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(x, y, r * 0.84, 0.35, 1.2);
  ctx.stroke();
  ctx.restore();

  ctx.strokeStyle = rimGradient(ctx, x, y, t * 0.12 + b.i * 0.9);
  ctx.lineWidth = 1.3;
  ctx.stroke(path);
  // The film's inner face, just inside the rim.
  const k = Math.max(0, (r - 2.6) / r);
  ctx.save();
  ctx.translate(x, y); ctx.scale(k, k); ctx.translate(-x, -y);
  ctx.strokeStyle = rgba(INK, 0.16);
  ctx.lineWidth = 1 / k;
  ctx.stroke(path);
  ctx.restore();

  if (ring) {
    const g = (r + 7) / r;
    ctx.save();
    ctx.translate(x, y); ctx.scale(g, g); ctx.translate(-x, -y);
    ctx.strokeStyle = rgba(AMBER, 0.95);
    ctx.lineWidth = 2 / g;
    ctx.stroke(path);
    ctx.restore();
  }
}

// The point with equal power to all three circles. Two circles' common chord is
// the line of equal power, so the three chords of a cluster meet here.
function radicalCenter(A, ra, B, rb, C, rc) {
  const k = (P, r) => P.x * P.x + P.y * P.y - r * r;
  const a1 = 2 * (B.x - A.x), b1 = 2 * (B.y - A.y), c1 = k(B, rb) - k(A, ra);
  const a2 = 2 * (C.x - A.x), b2 = 2 * (C.y - A.y), c2 = k(C, rc) - k(A, ra);
  const det = a1 * b2 - a2 * b1;
  if (Math.abs(det) < 1e-6) return null;
  return { x: (c1 * b2 - c2 * b1) / det, y: (a1 * c2 - a2 * c1) / det };
}

const at = (b, al) => ({ x: lerp(b.px, b.x, al), y: lerp(b.py, b.y, al) });

// The film two stuck bubbles share: straight when they match, curved into the
// bigger one. In a cluster of three it runs only from its outer junction to the
// point where all three films meet, as in a real triple bubble.
function drawWall(ctx, world, a, b) {
  const al = world.alpha, A = at(a, al), B = at(b, al), ra = a.R * a.s, rb = b.R * b.s;
  const w = wallFor(A.x, A.y, ra, B.x, B.y, rb);
  if (!w) return;
  let [p, q] = w.junctions;
  const c = a.bonds.find(o => o !== b && o.alive && b.bonds.includes(o));
  if (c) {
    const C = at(c, al), rc = c.R * c.s;
    const inP = Math.hypot(p.x - C.x, p.y - C.y) < rc, inQ = Math.hypot(q.x - C.x, q.y - C.y) < rc;
    if (inP && inQ) return;
    const O = inP !== inQ ? radicalCenter(A, ra, B, rb, C, rc) : null;
    if (O) {
      let T = O;
      if (w.kind !== 'line') {
        const dx = O.x - w.cx, dy = O.y - w.cy, d = Math.hypot(dx, dy) || 1;
        T = { x: w.cx + (dx / d) * w.r, y: w.cy + (dy / d) * w.r };
      }
      if (inP) p = T; else q = T;
    }
  }
  ctx.beginPath();
  if (w.kind === 'line') {
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(q.x, q.y);
  } else {
    const a0 = Math.atan2(p.y - w.cy, p.x - w.cx), a1 = Math.atan2(q.y - w.cy, q.x - w.cx);
    const diff = Math.atan2(Math.sin(a1 - a0), Math.cos(a1 - a0));
    ctx.arc(w.cx, w.cy, w.r, a0, a0 + diff, diff < 0);
  }
  ctx.strokeStyle = rgba(INK, 0.34);
  ctx.lineWidth = 1;
  ctx.stroke();
}

// A burst: the hole opens at the pop point and the rim pulls back round both sides.
function drawPop(ctx, b) {
  const f = Math.min(1, b.popT / POP_TIME), r0 = b.R * b.s, m = b.m;
  const half = Math.PI * (1 - f), mid = b.popAngle + Math.PI, steps = 40;
  ctx.beginPath();
  for (let i = 0; i <= steps; i++) {
    const th = mid - half + (2 * half * i) / steps;
    const r = r0 * (1 + m[0] * Math.cos(2 * th) + m[1] * Math.sin(2 * th) + m[2] * Math.cos(3 * th) + m[3] * Math.sin(3 * th));
    const px = b.x + Math.cos(th) * r, py = b.y + Math.sin(th) * r;
    if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py);
  }
  ctx.strokeStyle = rgba(INK, 0.8 * (1 - f * 0.6));
  ctx.lineWidth = 1.3 + f * 2.2;
  ctx.lineCap = 'round';
  ctx.stroke();
}

function drawDrops(ctx, world) {
  for (const d of world.drops) {
    if (d.age < 0) continue;
    const a = 0.9 * (1 - d.age / d.life);
    ctx.fillStyle = rgba(d.warm ? AMBER : INK, a);
    ctx.beginPath();
    ctx.arc(d.x, d.y, d.size, 0, TAU);
    ctx.fill();
  }
}

export function drawWorld(ctx, world, { width, height, time, ring = null }) {
  ctx.clearRect(0, 0, width, height);
  for (const { a, b } of world.bonds.values()) if (a.alive && b.alive) drawWall(ctx, world, a, b);
  for (const b of world.bodies) {
    if (b.alive) drawBubble(ctx, world, b, time, b === ring);
    else if (b.popT >= 0) drawPop(ctx, b);
  }
  drawDrops(ctx, world);
}
