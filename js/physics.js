// Bubble physics for the project field. Plain objects and numbers, no DOM.
//
// Ideas, not code, from Johnafriedman/translucidity: buoyancy that grows with
// radius^0.68, smaller bubbles wobbling faster, droplets thrown off on a pop.
// The rest is textbook soap-film physics:
//   - shape modes from Rayleigh–Lamb: ω_n ∝ √((n−1)(n+1)(n+2)) · R^−1.5
//   - double bubbles from Plateau's laws: films meet at 120°, so a stuck pair
//     rests at d² = R1² − R1·R2 + R2²
//   - the shared wall from Young–Laplace: radius R1·R2 / (R2 − R1), flat for
//     equal bubbles, bulging into the bigger one.
// State is updated in place because this runs 120 times a second.

export const STEP = 1 / 120;
export const POP_TIME = 0.12;
const MAX_STEPS = 12;
const TAU = Math.PI * 2;
const MAX_CLUSTER = 3;
const MAX_BONDS = 2;
const SPOT_TRIES = 10; // random spots tried for each home
const DESIGN_R = 60;

export const DEFAULTS = Object.freeze({
  air: 1, airSpeed: 15,
  dragLin: 0.9, dragQuad: 0.004,
  buoy: 5, homeK: 0.12, boostDecay: 0.3,
  edgeK: 60, edgeC: 4,
  contactK: 60, contactC: 6,
  bondK: 30, bondC: 6.5, breakAt: 1.14, refractory: 1.4,
  spreadK: 10, spreadRange: 1.6,
  gustSigma: 110, gustGain: 0.55, gustMax: 900, gustDecay: 0.12,
  grabK: 280, grabC: 28, throwMax: 2400,
  wobbleK: 1880, zeta2: 0.085, zeta3: 0.12, maxDeform: 0.2, flatten: 0.9,
  scaleOmega: 15, scaleZeta: 0.36,
  gravity: 520, maxSpeed: 2600, popPush: 420,
  sloshGain: 0.85, sloshMax: 120,
});

// mulberry32: small, fast and the same on every machine.
export function rng(seed) {
  let s = seed >>> 0;
  return function next() {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function modeOmega(n, R, k = DEFAULTS.wobbleK) {
  return k * Math.sqrt((n - 1) * (n + 1) * (n + 2)) * R ** -1.5;
}

export function restDistance(r1, r2) {
  return Math.sqrt(r1 * r1 - r1 * r2 + r2 * r2);
}

export function wallRadius(r1, r2) {
  const diff = Math.abs(r2 - r1);
  if (diff < 1e-9 * Math.max(r1, r2)) return Infinity;
  return (r1 * r2) / diff;
}

// The film between bubble A and bubble B, described from A's side.
// null when the circles don't overlap, or one sits inside the other.
export function wallFor(ax, ay, ra, bx, by, rb) {
  const dx = bx - ax, dy = by - ay;
  const d = Math.hypot(dx, dy);
  if (d < 1e-6 || d <= Math.abs(ra - rb) || d >= ra + rb) return null;
  const ux = dx / d, uy = dy / d;
  const xp = (d * d + ra * ra - rb * rb) / (2 * d);
  const h = Math.sqrt(Math.max(ra * ra - xp * xp, 0));
  const jx = ax + ux * xp, jy = ay + uy * xp;
  const junctions = [{ x: jx - uy * h, y: jy + ux * h }, { x: jx + uy * h, y: jy - ux * h }];
  const R3 = wallRadius(ra, rb);
  if (!(R3 < 40 * Math.max(ra, rb))) {
    return { kind: 'line', nx: ux, ny: uy, c: ax * ux + ay * uy + xp, junctions };
  }
  const off = Math.sqrt(Math.max(R3 * R3 - h * h, 0));
  // The wall's centre of curvature is on the smaller (higher-pressure) bubble's side.
  const t = ra < rb ? xp - off : xp + off;
  return { kind: 'circle', cx: ax + ux * t, cy: ay + uy * t, r: R3, inside: ra < rb, junctions };
}

// Distance along a ray from inside bubble A to its wall, or Infinity.
export function rayToWall(ox, oy, ux, uy, wall) {
  if (!wall) return Infinity;
  if (wall.kind === 'line') {
    const dn = wall.nx * ux + wall.ny * uy;
    if (dn <= 1e-9) return Infinity;
    const t = (wall.c - (wall.nx * ox + wall.ny * oy)) / dn;
    return t >= 0 ? t : Infinity;
  }
  const mx = ox - wall.cx, my = oy - wall.cy;
  const b = mx * ux + my * uy;
  const disc = b * b - (mx * mx + my * my - wall.r * wall.r);
  if (disc < 0) return Infinity;
  if (wall.inside) return -b + Math.sqrt(disc);
  const t = -b - Math.sqrt(disc);
  return t >= 0 ? t : Infinity;
}

function onSide(wall, x, y) {
  if (wall.kind === 'line') return wall.nx * x + wall.ny * y <= wall.c;
  const d2 = (x - wall.cx) ** 2 + (y - wall.cy) ** 2;
  return wall.inside ? d2 <= wall.r * wall.r : d2 >= wall.r * wall.r;
}

// Slowly drifting air: a stream function made of three long waves, so the
// flow has no sources or sinks and bubbles circulate instead of piling up.
function makeAir(rand) {
  return [0.6, 0.45, 0.35].map((speed, i) => {
    const wavelength = [900, 620, 1300][i];
    const dir = rand() * TAU, k = TAU / wavelength;
    return { kx: Math.cos(dir) * k, ky: Math.sin(dir) * k, w: [0.05, 0.08, 0.035][i], phase: rand() * TAU, speed };
  });
}

export function createWorld({ width, height, seed = 1, scale = 1, params = {} }) {
  const rand = rng(seed);
  return {
    P: { ...DEFAULTS, ...params }, rand, t: 0, acc: 0, alpha: 0, scale,
    width, height, bounds: { left: 0, top: 0, right: width, bottom: height },
    obstacles: [], bodies: [], bonds: new Map(), refractory: new Map(), drops: [],
    pointer: { x: 0, y: 0, vx: 0, vy: 0, active: false },
    grab: null, air: makeAir(rand),
  };
}

function setOmega(world, b) {
  const design = b.R / world.scale;
  b.w2 = modeOmega(2, design, world.P.wobbleK);
  b.w3 = modeOmega(3, design, world.P.wobbleK);
}

export function addBubble(world, { id, R, x, y, group = null }) {
  const b = {
    id, i: world.bodies.length, group: group || null, R,
    x, y, px: x, py: y, vx: 0, vy: 0, ax: 0, ay: 0, hx: x, hy: y,
    s: 1, sv: 0, sTarget: 1, boost: 0,
    m: new Float64Array(4), mv: new Float64Array(4), mt: new Float64Array(4), w2: 0, w3: 0,
    bonds: [], alive: true, popT: -1, popAngle: 0, attach: null,
  };
  setOmega(world, b);
  world.bodies.push(b);
  return b;
}

// A new size for one bubble (a new layout); its wobble follows the size.
export function setRadius(world, b, R) {
  b.R = R;
  setOmega(world, b);
}

export function setBounds(world, { left, top, right, bottom }) {
  world.bounds = { left, top, right, bottom };
}

export function setObstacles(world, rects) {
  world.obstacles = rects.map(({ x, y, w, h }) => ({ x, y, w, h }));
}

export function resize(world, width, height, k = 1) {
  const fx = width / world.width, fy = height / world.height;
  for (const b of world.bodies) {
    b.x *= fx; b.px *= fx; b.hx *= fx; b.vx *= fx;
    b.y *= fy; b.py *= fy; b.hy *= fy; b.vy *= fy;
    b.R *= k;
  }
  for (const d of world.drops) { d.x *= fx; d.y *= fy; }
  const B = world.bounds;
  world.bounds = { left: B.left * fx, top: B.top * fy, right: B.right * fx, bottom: B.bottom * fy };
  world.obstacles = world.obstacles.map(o => ({ x: o.x * fx, y: o.y * fy, w: o.w * fx, h: o.h * fy }));
  world.width = width; world.height = height; world.scale *= k;
  for (const b of world.bodies) setOmega(world, b);
}

const mass = (world, b) => (b.R / world.scale / DESIGN_R) ** 2;
const pairKey = (a, b) => (a.i < b.i ? a.i * 4096 + b.i : b.i * 4096 + a.i);

export function airVelocity(world, x, y) {
  const P = world.P, sc = world.scale;
  let u = 0, v = 0;
  if (P.air) {
    for (const wv of world.air) {
      const kx = wv.kx / sc, ky = wv.ky / sc, k = Math.hypot(kx, ky);
      const c = Math.cos(kx * x + ky * y + wv.w * world.t + wv.phase) * wv.speed * P.air * P.airSpeed * sc;
      u += c * (ky / k);
      v -= c * (kx / k);
    }
  }
  const p = world.pointer;
  if (p.vx || p.vy) {
    const sig = P.gustSigma * sc, d2 = (x - p.x) ** 2 + (y - p.y) ** 2;
    const g = Math.exp(-d2 / (2 * sig * sig)) * P.gustGain;
    const sp = Math.hypot(p.vx, p.vy), cap = P.gustMax * sc, k = sp > cap ? cap / sp : 1;
    u += p.vx * k * g;
    v += p.vy * k * g;
  }
  return { x: u, y: v };
}

export function setPointer(world, x, y, vx, vy) {
  Object.assign(world.pointer, { x, y, vx, vy, active: true });
}

export function clearPointer(world) {
  Object.assign(world.pointer, { vx: 0, vy: 0, active: false });
}

// Push the shape toward a deformation: negative flattens along `ang`, positive stretches.
function deform(b, ang, amount, n) {
  const k = n === 2 ? 0 : 2;
  b.mt[k] += amount * Math.cos(n * ang);
  b.mt[k + 1] += amount * Math.sin(n * ang);
}

export function kick(b, ang, amount, n = 2) {
  const k = n === 2 ? 0 : 2;
  b.mv[k] += amount * Math.cos(n * ang);
  b.mv[k + 1] += amount * Math.sin(n * ang);
}

// A soft wall: Hertz-like push past the boundary, and the bubble flattens against it.
function cushion(world, b, r, gap, nx, ny) {
  const pen = Math.min(r - gap, r);
  if (pen <= 0) return;
  const P = world.P;
  const f = Math.max(0, P.edgeK * pen ** 1.5 - P.edgeC * (b.vx * nx + b.vy * ny));
  b.ax += nx * f;
  b.ay += ny * f;
  const ang = Math.atan2(-ny, -nx);
  deform(b, ang, -P.flatten * pen / r, 2);
  deform(b, ang, -0.5 * P.flatten * pen / r, 3);
}

function bodyForces(world, b) {
  const P = world.P, sc = world.scale, B = world.bounds;
  b.ax = 0; b.ay = 0;
  if (b.attach) return;
  const r = b.R * b.s, design = b.R / sc;
  const grabbed = world.grab !== null && world.grab.body === b;
  const air = airVelocity(world, b.x, b.y);
  const rx = air.x - b.vx, ry = air.y - b.vy, rel = Math.hypot(rx, ry);
  if (!grabbed) {
    const c = (P.dragLin + P.dragQuad * rel / sc) * Math.sqrt(DESIGN_R / design);
    b.ax += rx * c;
    b.ay += ry * c;
    const hk = P.homeK + b.boost;
    b.ax += (b.hx - b.x) * hk;
    b.ay += (b.hy - b.y) * hk;
  }
  // Moving through the air flattens a bubble along its path.
  if (rel > 1) deform(b, Math.atan2(ry, rx), -Math.min(rel / (2400 * sc), 0.1), 2);
  b.ay -= P.buoy * sc * (design / DESIGN_R) ** 0.68;
  cushion(world, b, r, b.x - B.left, 1, 0);
  cushion(world, b, r, B.right - b.x, -1, 0);
  cushion(world, b, r, b.y - B.top, 0, 1);
  cushion(world, b, r, B.bottom - b.y, 0, -1);
  for (const o of world.obstacles) obstacleForce(world, b, r, o);
  if (grabbed) {
    const g = world.grab, dx = g.tx - b.x, dy = g.ty - b.y;
    b.ax += dx * P.grabK - b.vx * P.grabC;
    b.ay += dy * P.grabK - b.vy * P.grabC;
    const gd = Math.hypot(dx, dy);
    if (gd > 1) deform(b, Math.atan2(dy, dx), Math.min(gd / (b.R * 3), 0.15), 2);
  }
}

function obstacleForce(world, b, r, o) {
  const cx = Math.max(o.x, Math.min(b.x, o.x + o.w));
  const cy = Math.max(o.y, Math.min(b.y, o.y + o.h));
  const dx = b.x - cx, dy = b.y - cy, d = Math.hypot(dx, dy);
  if (d > 1e-6) {
    if (d < r) cushion(world, b, r, d, dx / d, dy / d);
    return;
  }
  // The centre is inside the rectangle: leave by the nearest side.
  const sides = [[b.x - o.x, -1, 0], [o.x + o.w - b.x, 1, 0], [b.y - o.y, 0, -1], [o.y + o.h - b.y, 0, 1]];
  let best = sides[0];
  for (const s of sides) if (s[0] < best[0]) best = s;
  cushion(world, b, r, -best[0], best[1], best[2]);
}

function cluster(world, b) {
  const seen = new Set([b]);
  const queue = [b];
  while (queue.length) for (const o of queue.pop().bonds) if (!seen.has(o)) { seen.add(o); queue.push(o); }
  return seen;
}

function canBond(world, a, b, key) {
  if (!a.group || a.group !== b.group) return false;
  if ((world.refractory.get(key) ?? -1) > world.t) return false;
  if (a.bonds.length >= MAX_BONDS || b.bonds.length >= MAX_BONDS) return false;
  const ca = cluster(world, a);
  return ca.has(b) || ca.size + cluster(world, b).size <= MAX_CLUSTER;
}

function unbond(world, a, b) {
  const key = pairKey(a, b);
  if (!world.bonds.delete(key)) return;
  a.bonds = a.bonds.filter(o => o !== b);
  b.bonds = b.bonds.filter(o => o !== a);
  world.refractory.set(key, world.t + world.P.refractory);
  const ang = Math.atan2(b.y - a.y, b.x - a.x);
  kick(a, ang, 0.9, 2);
  kick(b, ang, 0.9, 2);
}

function pair(world, a, b) {
  const P = world.P;
  let dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
  if (d < 1e-6) { dx = 1e-3; dy = 0; d = 1e-3; }
  const nx = dx / d, ny = dy / d;
  const ra = a.R * a.s, rb = b.R * b.s;
  const ma = mass(world, a), mb = mass(world, b), me = (ma * mb) / (ma + mb);
  const vn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
  const key = pairKey(a, b);
  let f = 0;
  if (world.bonds.has(key)) {
    if (d > (ra + rb) * P.breakAt) { unbond(world, a, b); return; }
    f = -(P.bondK * (d - restDistance(ra, rb)) + P.bondC * vn) * me;
  } else {
    const pen = ra + rb - d;
    if (pen > 0) {
      if (canBond(world, a, b, key)) {
        world.bonds.set(key, { a, b });
        a.bonds.push(b);
        b.bonds.push(a);
        return;
      }
      f = Math.max(0, (P.contactK * pen ** 1.5 - P.contactC * vn) * 2 * me);
      const ang = Math.atan2(ny, nx);
      deform(a, ang, -P.flatten * pen / ra, 2);
      deform(b, ang + Math.PI, -P.flatten * pen / rb, 2);
      deform(a, ang, -0.5 * P.flatten * pen / ra, 3);
      deform(b, ang + Math.PI, -0.5 * P.flatten * pen / rb, 3);
    } else if (!(a.group && a.group === b.group)) {
      const D = (ra + rb) * P.spreadRange;
      if (d < D) f = P.spreadK * world.scale * (1 - d / D) * 2 * me;
    }
  }
  if (f) {
    a.ax -= (nx * f) / ma; a.ay -= (ny * f) / ma;
    b.ax += (nx * f) / mb; b.ay += (ny * f) / mb;
  }
}

// A bubble still on the wand is held there, so a free bubble it touches is pushed
// off as if by a fixed body, and the two never stick.
function pushOff(world, held, b) {
  const P = world.P;
  let dx = b.x - held.x, dy = b.y - held.y, d = Math.hypot(dx, dy);
  if (d < 1e-6) { dx = 1e-3; dy = 0; d = 1e-3; }
  const rb = b.R * b.s, pen = held.R * held.s + rb - d;
  if (pen <= 0) return;
  const nx = dx / d, ny = dy / d, vn = b.vx * nx + b.vy * ny;
  const a = Math.max(0, P.contactK * pen ** 1.5 - P.contactC * vn);
  b.ax += nx * a;
  b.ay += ny * a;
  deform(b, Math.atan2(ny, nx) + Math.PI, -P.flatten * pen / rb, 2);
}

// Cap one mode's deformation; when the shape itself hits the cap, bleed off its speed.
function limit(m, mv, k, max) {
  const mag = Math.hypot(m[k], m[k + 1]);
  if (mag <= max) return;
  m[k] *= max / mag; m[k + 1] *= max / mag;
  if (mv) { mv[k] *= 0.5; mv[k + 1] *= 0.5; }
}

function integrate(world, b, dt) {
  const P = world.P;
  if (!b.alive) {
    if (b.popT >= 0 && (b.popT += dt) > POP_TIME) b.popT = -1;
    return;
  }
  const ws = P.scaleOmega;
  b.sv += (-(ws * ws) * (b.s - b.sTarget) - 2 * P.scaleZeta * ws * b.sv) * dt;
  b.s = Math.max(0.01, b.s + b.sv * dt);
  limit(b.mt, null, 0, P.maxDeform);
  limit(b.mt, null, 2, P.maxDeform * 0.6);
  for (let k = 0; k < 4; k++) {
    const w = k < 2 ? b.w2 : b.w3, z = k < 2 ? P.zeta2 : P.zeta3;
    b.mv[k] += (-(w * w) * (b.m[k] - b.mt[k]) - 2 * z * w * b.mv[k]) * dt;
    b.m[k] += b.mv[k] * dt;
  }
  limit(b.m, b.mv, 0, P.maxDeform);
  limit(b.m, b.mv, 2, P.maxDeform * 0.6);
  if (b.attach) return holdAtWand(world, b);
  b.vx += b.ax * dt;
  b.vy += b.ay * dt;
  const sp = Math.hypot(b.vx, b.vy), max = P.maxSpeed * world.scale;
  if (sp > max) { b.vx *= max / sp; b.vy *= max / sp; }
  b.x += b.vx * dt;
  b.y += b.vy * dt;
  if (b.boost > 0) b.boost = Math.max(0, b.boost - dt * P.boostDecay);
}

function holdAtWand(world, b) {
  const A = b.attach, r = b.R * b.s;
  b.x = A.x + A.dx * r;
  b.y = A.y + A.dy * r;
  b.vx = 0; b.vy = 0;
  if (world.t < A.until) return;
  b.attach = null;
  b.vx = A.dx * A.speed;
  b.vy = A.dy * A.speed;
  b.boost = A.boost;
  kick(b, Math.atan2(A.dy, A.dx), 1.2, 2);
}

function stepDrops(world, dt) {
  const g = world.P.gravity * world.scale, drops = world.drops, keep = 1 - 1.2 * dt;
  let n = 0;
  for (const d of drops) {
    d.age += dt;
    if (d.age > d.life) continue;
    if (d.age > 0) {
      d.vy += g * dt;
      d.vx *= keep; d.vy *= keep;
      d.x += d.vx * dt; d.y += d.vy * dt;
    }
    drops[n++] = d;
  }
  drops.length = n;
}

export function step(world) {
  const dt = STEP, P = world.P, p = world.pointer, bodies = world.bodies;
  world.t += dt;
  if (p.vx || p.vy) {
    const k = Math.exp(-dt / P.gustDecay);
    p.vx *= k; p.vy *= k;
    if (Math.abs(p.vx) + Math.abs(p.vy) < 0.5) { p.vx = 0; p.vy = 0; }
  }
  for (const b of bodies) {
    b.px = b.x; b.py = b.y;
    b.mt.fill(0);
    if (b.alive) bodyForces(world, b);
  }
  for (let i = 0; i < bodies.length; i++) {
    const a = bodies[i];
    if (!a.alive) continue;
    for (let j = i + 1; j < bodies.length; j++) {
      const b = bodies[j];
      if (!b.alive || (a.attach && b.attach)) continue;
      if (a.attach) pushOff(world, a, b);
      else if (b.attach) pushOff(world, b, a);
      else pair(world, a, b);
    }
  }
  for (const b of bodies) integrate(world, b, dt);
  stepDrops(world, dt);
}

// Run as many fixed steps as the elapsed time allows; `alpha` is how far the
// frame sits between the last two steps, for smooth drawing at any refresh rate.
export function advance(world, dt) {
  world.acc += Math.min(Math.max(dt, 0), MAX_STEPS * STEP);
  let n = 0;
  while (world.acc >= STEP && n < MAX_STEPS) { step(world); world.acc -= STEP; n++; }
  world.acc = Math.min(world.acc, STEP * 0.999);
  world.alpha = world.acc / STEP;
  return n;
}

// A random spot at least R from the edges and 1.1 R from any text, drawn from
// `cells` when given (see reachableCells), else from anywhere in the field.
function randomSpot(world, R, cells = null) {
  const B = world.bounds, rand = world.rand;
  let x = 0, y = 0;
  for (let tries = 0; tries < 60; tries++) {
    if (cells?.list.length) {
      const c = cells.list[Math.floor(rand() * cells.list.length)];
      x = c.x + (rand() - 0.5) * cells.size;
      y = c.y + (rand() - 0.5) * cells.size;
    } else {
      x = B.left + R + rand() * Math.max(1, B.right - B.left - 2 * R);
      y = B.top + R + rand() * Math.max(1, B.bottom - B.top - 2 * R);
    }
    const inside = x >= B.left + R && x <= B.right - R && y >= B.top + R && y <= B.bottom - R;
    if (inside && clearance(world, x, y) >= R * 1.1) break;
  }
  return { x, y };
}

// The centres of a grid of cells that a bubble of radius R can travel to from
// `from` without squeezing past text: a flood fill over cells with room for it.
// Text can wall off a pocket (beside the name, on a phone); no home goes there.
function reachableCells(world, R, from) {
  const B = world.bounds, size = Math.max(8, R / 2);
  const cols = Math.floor((B.right - B.left) / size), rows = Math.floor((B.bottom - B.top) / size);
  const list = [];
  if (cols < 1 || rows < 1) return { size, list };
  const cx = k => B.left + ((k % cols) + 0.5) * size, cy = k => B.top + (Math.floor(k / cols) + 0.5) * size;
  const room = new Uint8Array(cols * rows);
  let start = -1, best = Infinity;
  for (let k = 0; k < room.length; k++) {
    const x = cx(k), y = cy(k);
    if (x < B.left + R || x > B.right - R || y < B.top + R || y > B.bottom - R || clearance(world, x, y) < R) continue;
    room[k] = 1;
    const d = Math.hypot(x - from.x, y - from.y);
    if (d < best) { best = d; start = k; }
  }
  if (start < 0) return { size, list };
  const seen = new Uint8Array(room.length), todo = [start];
  seen[start] = 1;
  while (todo.length) {
    const k = todo.pop(), i = k % cols, j = (k - i) / cols;
    list.push({ x: cx(k), y: cy(k) });
    for (const [ni, nj] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) {
      const n = nj * cols + ni;
      if (ni < 0 || nj < 0 || ni >= cols || nj >= rows || seen[n] || !room[n]) continue;
      seen[n] = 1;
      todo.push(n);
    }
  }
  return { size, list };
}

function clearance(world, x, y) {
  let best = Infinity;
  for (const o of world.obstacles) {
    const cx = Math.max(o.x, Math.min(x, o.x + o.w)), cy = Math.max(o.y, Math.min(y, o.y + o.h));
    best = Math.min(best, Math.hypot(x - cx, y - cy));
  }
  return best;
}

// Spread home positions over the free space; members of a group (in threes)
// start side by side at their Plateau distance so they meet as a cluster.
// With `from` (where the bubbles are blown from), only space they can reach.
// With `focus`, the first group (the projects listed first) gets whichever of
// its candidate spots is nearest it, so it sits by the words that introduce it.
export function layoutHomes(world, from = null, focus = null) {
  const chunks = [], open = new Map();
  for (const b of world.bodies) {
    if (!b.group) { chunks.push([b]); continue; }
    let list = open.get(b.group);
    if (!list || list.length === MAX_CLUSTER) { list = []; open.set(b.group, list); chunks.push(list); }
    list.push(b);
  }
  const chunkOf = new Map();
  const pos = new Map();
  const taken = [];
  for (const chunk of chunks) {
    const need = chunk[0].R * 1.6;
    const cells = from ? reachableCells(world, chunk[0].R, from) : null;
    const lead = focus && chunk === chunks[0];
    // Best of a few random spots: for the lead group the one nearest the focus;
    // for the rest the one with most room from the homes already given out
    // (Mitchell's best candidate), so the field fills evenly.
    let seed = null, best = -Infinity;
    for (let c = 0; c < (lead ? SPOT_TRIES * 4 : SPOT_TRIES); c++) {
      const s = randomSpot(world, need, cells);
      let score = Infinity;
      if (lead) score = -Math.hypot(s.x - focus.x, s.y - focus.y);
      else for (const o of taken) score = Math.min(score, Math.hypot(s.x - o.x, s.y - o.y) - o.r - need);
      if (score > best) { best = score; seed = s; }
    }
    taken.push({ x: seed.x, y: seed.y, r: need });
    chunk.forEach((b, k) => {
      chunkOf.set(b, chunk);
      pos.set(b, { x: seed.x + Math.cos(k * 2.1) * b.R * 0.6, y: seed.y + Math.sin(k * 2.1) * b.R * 0.6 });
    });
  }
  const list = world.bodies;
  for (let it = 0; it < 300; it++) {
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) relaxPair(list[i], list[j], pos, chunkOf.get(list[i]) === chunkOf.get(list[j]));
    }
    for (const b of list) keepClear(world, b, pos.get(b));
  }
  for (const b of list) { const p = pos.get(b); b.hx = p.x; b.hy = p.y; }
}

function relaxPair(a, b, pos, together) {
  const pa = pos.get(a), pb = pos.get(b);
  let dx = pb.x - pa.x, dy = pb.y - pa.y, d = Math.hypot(dx, dy);
  if (d < 1e-6) { dx = 1; dy = 0; d = 1; }
  const want = together ? restDistance(a.R, b.R) : (a.R + b.R) * 1.3;
  if (!together && d >= want) return;
  const move = ((d - want) / d) * (together ? 0.25 : 0.5);
  pa.x += dx * move; pa.y += dy * move;
  pb.x -= dx * move; pb.y -= dy * move;
}

function keepClear(world, b, p) {
  const B = world.bounds, R = b.R * 1.02;
  for (const o of world.obstacles) {
    const cx = Math.max(o.x, Math.min(p.x, o.x + o.w)), cy = Math.max(o.y, Math.min(p.y, o.y + o.h));
    const dx = p.x - cx, dy = p.y - cy, d = Math.hypot(dx, dy), need = b.R * 1.08;
    if (d >= need) continue;
    if (d > 1e-6) { p.x = cx + (dx / d) * need; p.y = cy + (dy / d) * need; continue; }
    const left = p.x - o.x, right = o.x + o.w - p.x, up = p.y - o.y, down = o.y + o.h - p.y;
    const m = Math.min(left, right, up, down);
    if (m === left) p.x = o.x - need; else if (m === right) p.x = o.x + o.w + need;
    else if (m === up) p.y = o.y - need; else p.y = o.y + o.h + need;
  }
  p.x = Math.max(B.left + R, Math.min(B.right - R, p.x));
  p.y = Math.max(B.top + R, Math.min(B.bottom - R, p.y));
}

export function grab(world, b, px, py) {
  world.grab = { body: b, ox: b.x - px, oy: b.y - py, tx: b.x, ty: b.y };
}

export function drag(world, px, py) {
  const g = world.grab;
  if (!g) return;
  g.tx = px + g.ox;
  g.ty = py + g.oy;
}

export function release(world, vx = 0, vy = 0) {
  const g = world.grab;
  if (!g) return;
  world.grab = null;
  const b = g.body, sp = Math.hypot(vx, vy), max = world.P.throwMax * world.scale;
  const k = sp > max ? max / sp : 1;
  b.vx = vx * k;
  b.vy = vy * k;
  if (sp > 30) kick(b, Math.atan2(vy, vx), Math.min(sp / 1500, 1.2), 2);
}

// Grow a bubble out of a wand at (x, y) along (dx, dy), then let it go.
export function blow(world, b, x, y, dx, dy, hold, speed, boost = 0.9) {
  const len = Math.hypot(dx, dy) || 1;
  Object.assign(b, { alive: true, popT: -1, s: 0.04, sv: 0, sTarget: 1, vx: 0, vy: 0 });
  b.m.fill(0); b.mv.fill(0);
  b.attach = { x, y, dx: dx / len, dy: dy / len, until: world.t + hold, speed, boost };
  b.x = b.px = x + (dx / len) * b.R * b.s;
  b.y = b.py = y + (dy / len) * b.R * b.s;
}

export function popBubble(world, b, px, py) {
  if (!b.alive) return;
  const P = world.P, sc = world.scale, r = b.R * b.s, rand = world.rand;
  b.alive = false;
  b.popT = 0;
  b.popAngle = px == null ? -Math.PI / 2 : Math.atan2(py - b.y, px - b.x);
  if (world.grab && world.grab.body === b) world.grab = null;
  for (const o of [...b.bonds]) unbond(world, b, o);
  const n = Math.max(8, Math.min(26, Math.round(r * 0.32)));
  for (let k = 0; k < n; k++) {
    const u = (k + rand()) / n, side = k % 2 ? 1 : -1;
    const th = b.popAngle + side * Math.PI * u;
    const cx = Math.cos(th), cy = Math.sin(th), speed = (90 + rand() * 170) * sc;
    const tx = -cy * side, ty = cx * side; // the way the rim is travelling
    world.drops.push({
      x: b.x + cx * r, y: b.y + cy * r,
      vx: b.vx + cx * speed * 0.6 + tx * speed * 0.55,
      vy: b.vy + cy * speed * 0.6 + ty * speed * 0.55,
      age: -u * POP_TIME, life: 0.45 + rand() * 0.45, size: (0.9 + rand() * 1.5) * sc, warm: rand() < 0.4,
    });
  }
  const D = r * 3.2;
  for (const o of world.bodies) {
    if (o === b || !o.alive) continue;
    const dx = o.x - b.x, dy = o.y - b.y, d = Math.hypot(dx, dy) || 1;
    if (d >= D) continue;
    const f = (1 - d / D) ** 2;
    o.vx += (dx / d) * P.popPush * sc * f;
    o.vy += (dy / d) * P.popPush * sc * f;
    kick(o, Math.atan2(dy, dx), -2.2 * f, 2);
    if (f > 0.3) for (const p of [...o.bonds]) unbond(world, o, p);
  }
}

export function respawn(world, b, x = b.x, y = b.y) {
  Object.assign(b, { alive: true, popT: -1, attach: null, x, y, px: x, py: y, vx: 0, vy: 0, s: 0.02, sv: 0, sTarget: 1 });
  b.m.fill(0);
  b.mv.fill(0);
}

// Scrolling moves the field like a jar: the bubbles lag behind.
export function slosh(world, dy) {
  const P = world.P, c = Math.max(-P.sloshMax, Math.min(P.sloshMax, dy)) * P.sloshGain;
  for (const b of world.bodies) if (b.alive && !b.attach) b.vy += c;
  for (const d of world.drops) d.vy += c;
}

export function bonded(world, a, b) {
  return world.bonds.has(pairKey(a, b));
}

export function bondsOf(world, b) {
  return [...b.bonds];
}

export function hitTest(world, x, y) {
  const bodies = world.bodies;
  for (let i = bodies.length - 1; i >= 0; i--) {
    const b = bodies[i];
    if (!b.alive || b.attach) continue;
    const r = b.R * b.s, dx = x - b.x, dy = y - b.y;
    if (dx * dx + dy * dy > r * r) continue;
    const mine = b.bonds.every(o => {
      const w = wallFor(b.x, b.y, r, o.x, o.y, o.R * o.s);
      return !w || onSide(w, x, y);
    });
    if (mine) return b;
  }
  return null;
}

const smooth = x => (x >= 1 ? 1 : x * x * (3 - 2 * x));
const angleGap = (a, b) => Math.abs(((a - b + Math.PI * 3) % TAU) - Math.PI);
export const lerp = (a, b, t) => a + (b - a) * t;

// The drawn outline: wobble modes on the circle, cut by each shared wall.
// Wobble fades out near the junctions so neighbouring outlines meet cleanly.
export function outline(world, b, n, out, alpha = 1) {
  const bx = lerp(b.px, b.x, alpha), by = lerp(b.py, b.y, alpha), r0 = b.R * b.s;
  const walls = [], junctions = [];
  for (const o of b.bonds) {
    const w = wallFor(bx, by, r0, lerp(o.px, o.x, alpha), lerp(o.py, o.y, alpha), o.R * o.s);
    if (!w) continue;
    walls.push(w);
    for (const p of w.junctions) junctions.push(Math.atan2(p.y - by, p.x - bx));
  }
  const m = b.m;
  for (let k = 0; k < n; k++) {
    const th = (k / n) * TAU, c = Math.cos(th), s = Math.sin(th);
    let wob = m[0] * Math.cos(2 * th) + m[1] * Math.sin(2 * th) + m[2] * Math.cos(3 * th) + m[3] * Math.sin(3 * th);
    for (const ja of junctions) wob *= smooth(angleGap(th, ja) / 0.55);
    let r = r0 * (1 + wob);
    for (const w of walls) {
      const t = rayToWall(bx, by, c, s, w);
      if (t < r) r = t;
    }
    out[2 * k] = bx + c * r;
    out[2 * k + 1] = by + s * r;
  }
  return out;
}
