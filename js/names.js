// Where a bubble's name goes. The name is a box (half.w by half.h at scale 1)
// that has to stay inside the bubble's rim and on its own side of every wall
// the bubble shares with a neighbour, so two names in a cluster never touch.
import { lerp } from './physics.js';

const GAP = 4;       // px a name keeps from a shared wall, so two names are at least twice this apart
const RIM = 0.95;    // share of the radius the name's corners stay inside
const SHRINK = 0.78; // the smallest a name is set to make it fit, as a share of its size
const TRIES = 8;     // rounds of bringing a name inside the rim and off the walls

// The walls a bubble shares, seen from its centre: the direction to the
// neighbour and how far along it the wall is. A wall bulges into the bigger
// bubble, so from that side its middle is nearer than the straight chord.
// Two rims that don't cross (apart, or one inside the other) make no wall.
function wallsOf(b, bx, by, a, r) {
  const walls = [];
  for (const o of b.bonds) {
    const dx = lerp(o.px, o.x, a) - bx, dy = lerp(o.py, o.y, a) - by, d = Math.hypot(dx, dy);
    const ro = o.R * o.s;
    if (d < 1e-6 || d >= r + ro || d <= Math.abs(r - ro)) continue;
    const at = (d * d + r * r - ro * ro) / (2 * d);
    let sag = 0;
    if (r > ro) {
      const wr = (r * ro) / (r - ro), h2 = Math.max(0, r * r - at * at);
      sag = wr - Math.sqrt(Math.max(0, wr * wr - h2));
    }
    walls.push({ nx: dx / d, ny: dy / d, at: at - sag });
  }
  return walls;
}

// The squared distance from the centre to the name's farthest corner.
const corner2 = (x, y, w, h) => (Math.abs(x) + w) ** 2 + (Math.abs(y) + h) ** 2;

// How much of the offset (x, y) the name can keep with its corners inside the rim.
function inside(x, y, w, h, rim) {
  if (corner2(x, y, w, h) <= rim * rim) return 1;
  // (t|x| + w)^2 + (t|y| + h)^2 = rim^2, solved for t
  const A = x * x + y * y, B = 2 * (Math.abs(x) * w + Math.abs(y) * h), C = w * w + h * h - rim * rim;
  if (C >= 0 || A === 0) return 0;
  return (-B + Math.sqrt(B * B - 4 * A * C)) / (2 * A);
}

// How far the name's box reaches past the wall's safe line (0 or less is clear).
const past = (x, y, w, h, v) => x * v.nx + y * v.ny + Math.abs(v.nx) * w + Math.abs(v.ny) * h - (v.at - GAP);

// Whether a name of half-size w by h at (x, y) is off every wall and inside the rim.
const fits = (x, y, walls, rim, w, h) =>
  walls.every(v => past(x, y, w, h, v) <= 0.01) && corner2(x, y, w, h) <= (rim + 0.5) ** 2;

// Move a name from (x, y), taking turns between the rim and the walls, until it
// fits; ok says whether it got there at this size.
function settle(x, y, walls, rim, w, h) {
  for (let i = 0; i < TRIES; i++) {
    const t = inside(x, y, w, h, rim);
    x *= t;
    y *= t;
    for (const v of walls) {
      const over = past(x, y, w, h, v);
      if (over > 0) { x -= v.nx * over; y -= v.ny * over; }
    }
    if (fits(x, y, walls, rim, w, h)) return { x, y, ok: true };
  }
  return { x, y, ok: false };
}

// When even the smallest size can't clear every wall (a bubble squeezed between
// neighbours on both sides), share the overlap evenly between the walls it
// crosses rather than putting it all on one, and keep the centre in the bubble.
function compromise(x, y, walls, rim, w, h) {
  for (let i = 0; i < TRIES; i++) {
    let mx = 0, my = 0;
    for (const v of walls) {
      const over = past(x, y, w, h, v);
      if (over > 0) { mx -= v.nx * over; my -= v.ny * over; }
    }
    x += mx / walls.length;
    y += my / walls.length;
  }
  const len = Math.hypot(x, y), k = len > rim ? rim / len : 1;
  return { x: x * k, y: y * k };
}

// The name's offset from the bubble's centre and its scale. It starts halfway
// between each wall and the far rim; if it can't fit there at full size, it
// gets the largest size that does fit, found by halving, down to SHRINK.
export function nameSpot(b, bx, by, a, scale, half) {
  if (!b.bonds.length || !half) return { sx: 0, sy: 0, s: scale };
  const r = b.R * b.s, walls = wallsOf(b, bx, by, a, r), rim = r * RIM;
  if (!walls.length) return { sx: 0, sy: 0, s: scale };
  let x = 0, y = 0;
  for (const v of walls) {
    const shift = Math.max(0, (r - v.at) / 2) * 0.85;
    x -= v.nx * shift;
    y -= v.ny * shift;
  }
  const at = s => settle(x, y, walls, rim, half.w * s, half.h * s);
  let best = at(scale);
  if (best.ok) return { sx: best.x, sy: best.y, s: scale };
  let lo = scale * SHRINK, hi = scale, s = lo;
  best = at(lo);
  if (!best.ok) {
    const c = compromise(best.x, best.y, walls, rim, half.w * lo, half.h * lo);
    return { sx: c.x, sy: c.y, s: lo };
  }
  for (let i = 0; i < 6; i++) {
    const mid = (lo + hi) / 2, f = at(mid);
    if (f.ok) { lo = mid; s = mid; best = f; } else hi = mid;
  }
  return { sx: best.x, sy: best.y, s };
}
