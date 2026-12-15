// Tests for js/physics.js. Run with: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  STEP, rng, modeOmega, restDistance, wallRadius, wallFor, rayToWall,
  createWorld, addBubble, setBounds, setObstacles, layoutHomes, step, advance,
  airVelocity, setPointer, clearPointer, grab, drag, release, popBubble, respawn,
  blow, slosh, bonded, bondsOf, hitTest, outline, kick, resize, setRadius,
} from '../js/physics.js';

const close = (a, b, eps, msg) =>
  assert.ok(Math.abs(a - b) <= eps, `${msg ?? ''} expected ${b} ± ${eps}, got ${a}`);

// A quiet world: no air currents and no pull toward home, so a test sees one effect at a time.
function stillWorld(extra = {}) {
  const w = createWorld({ width: 1200, height: 800, seed: 7, params: { air: 0, homeK: 0, buoy: 0, ...extra } });
  return w;
}
function run(world, seconds) {
  const n = Math.round(seconds / STEP);
  for (let i = 0; i < n; i++) step(world);
}
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

test('rng is repeatable for a seed and differs between seeds', () => {
  const a = rng(42), b = rng(42), c = rng(43);
  const sa = [a(), a(), a()], sb = [b(), b(), b()], sc = [c(), c(), c()];
  assert.deepEqual(sa, sb);
  assert.notDeepEqual(sa, sc);
  for (const v of sa) assert.ok(v >= 0 && v < 1);
});

test('wobble frequency scales as R^-1.5 and follows the Rayleigh-Lamb mode factor', () => {
  close(modeOmega(2, 120) / modeOmega(2, 60), 2 ** -1.5, 1e-12, 'radius scaling');
  close(modeOmega(3, 60) / modeOmega(2, 60), Math.sqrt(40 / 12), 1e-12, 'mode 3 / mode 2');
  assert.ok(modeOmega(2, 30) > modeOmega(2, 60), 'small bubbles wobble faster');
});

test('setRadius resizes one bubble and retunes its wobble to the new size', () => {
  const w = stillWorld();
  const a = addBubble(w, { id: 'a', R: 60, x: 300, y: 300 });
  const before = a.w2;
  setRadius(w, a, 30);
  assert.equal(a.R, 30);
  close(a.w2 / before, 2 ** 1.5, 1e-9, 'half the size wobbles 2^1.5 times as fast');
  close(a.w3, modeOmega(3, 30), 1e-9, 'mode 3 too');
});

test('Plateau rest distance: equal bubbles sit one radius apart, walls meet at 120 degrees', () => {
  close(restDistance(50, 50), 50, 1e-12);
  close(restDistance(40, 60), Math.sqrt(2800), 1e-12);
  // At a junction point the two radii meet at 60 degrees, so the films meet at 120.
  const r1 = 40, r2 = 60, d = restDistance(r1, r2);
  const cos = (r1 * r1 + r2 * r2 - d * d) / (2 * r1 * r2);
  close(Math.acos(cos), Math.PI / 3, 1e-12, 'angle between radii');
});

test('Young-Laplace wall radius: flat for equal bubbles, R1 R2 / (R2 - R1) otherwise', () => {
  assert.equal(wallRadius(50, 50), Infinity);
  close(wallRadius(40, 60), 120, 1e-9);
  close(wallRadius(60, 40), 120, 1e-9);
});

test('a curved wall passes through both junction points and bulges into the bigger bubble', () => {
  const ra = 40, rb = 60, d = restDistance(ra, rb);
  const w = wallFor(0, 0, ra, d, 0, rb);
  assert.equal(w.kind, 'circle');
  for (const p of w.junctions) {
    close(Math.hypot(p.x - w.cx, p.y - w.cy), wallRadius(ra, rb), 1e-6, 'junction on wall');
    close(Math.hypot(p.x, p.y), ra, 1e-6, 'junction on bubble A');
    close(Math.hypot(p.x - d, p.y), rb, 1e-6, 'junction on bubble B');
  }
  // The small bubble's centre is inside the wall circle, the big one's is outside.
  assert.equal(w.inside, true);
  const wb = wallFor(d, 0, rb, 0, 0, ra);
  assert.equal(wb.inside, false);
  // Along the axis the wall sits beyond the chord, toward the big bubble.
  const tA = rayToWall(0, 0, 1, 0, w);
  const chord = (d * d + ra * ra - rb * rb) / (2 * d);
  assert.ok(tA > chord, `wall at ${tA} should be past the chord at ${chord}`);
  close(tA + rayToWall(d, 0, -1, 0, wb), d, 1e-6, 'both sides agree on where the wall is');
});

test('rayToWall: flat walls, rays pointing away, and missing circles', () => {
  const flat = wallFor(0, 0, 50, 50, 0, 50);
  assert.equal(flat.kind, 'line');
  close(rayToWall(0, 0, 1, 0, flat), 25, 1e-9);
  assert.equal(rayToWall(0, 0, -1, 0, flat), Infinity);
  const curved = wallFor(80, 0, 60, 80 + restDistance(60, 40), 0, 40);
  assert.equal(curved.inside, false);
  assert.equal(rayToWall(80, 0, -1, 0, curved), Infinity, 'ray away from the wall');
  assert.equal(rayToWall(0, 0, 1, 0, null), Infinity);
  assert.equal(wallFor(0, 0, 50, 0, 10, 80), null, 'one bubble inside the other has no wall');
});

test('two touching bubbles of one group bond and settle at the Plateau distance', () => {
  const w = stillWorld();
  const a = addBubble(w, { id: 'a', R: 50, x: 500, y: 400, group: 'g' });
  const b = addBubble(w, { id: 'b', R: 40, x: 500 + 88, y: 400, group: 'g' });
  run(w, 6);
  assert.ok(bonded(w, a, b), 'bonded');
  close(dist(a, b), restDistance(50, 40), 1.5, 'rest distance');
  assert.deepEqual(bondsOf(w, a), [b]);
});

test('bubbles of different groups push apart instead of bonding', () => {
  const w = stillWorld();
  const a = addBubble(w, { id: 'a', R: 50, x: 500, y: 400, group: 'g' });
  const b = addBubble(w, { id: 'b', R: 50, x: 580, y: 400, group: 'h' });
  run(w, 3);
  assert.equal(bonded(w, a, b), false);
  assert.ok(dist(a, b) >= 99, `distance ${dist(a, b)}`);
});

test('a cluster never grows past three bubbles', () => {
  const w = stillWorld();
  const bs = [0, 1, 2, 3].map(i => addBubble(w, { id: 'b' + i, R: 40, x: 400 + i * 70, y: 400, group: 'g' }));
  run(w, 8);
  const sizes = new Set();
  for (const b of bs) {
    const seen = new Set([b]);
    const queue = [b];
    while (queue.length) for (const o of bondsOf(w, queue.pop())) if (!seen.has(o)) { seen.add(o); queue.push(o); }
    sizes.add(seen.size);
    assert.ok(bondsOf(w, b).length <= 2, 'at most two bonds each');
  }
  assert.ok(Math.max(...sizes) <= 3, `cluster sizes ${[...sizes]}`);
});

test('the clipped outline stays inside the circle and meets the wall along the axis', () => {
  const w = stillWorld();
  const a = addBubble(w, { id: 'a', R: 50, x: 500, y: 400, group: 'g' });
  const b = addBubble(w, { id: 'b', R: 50, x: 560, y: 400, group: 'g' });
  run(w, 5);
  assert.ok(bonded(w, a, b));
  a.m.fill(0); b.m.fill(0); a.s = b.s = 1;
  const n = 96, out = new Float64Array(n * 2);
  outline(w, a, n, out);
  const d = dist(a, b);
  for (let k = 0; k < n; k++) {
    const r = Math.hypot(out[2 * k] - a.x, out[2 * k + 1] - a.y);
    assert.ok(r <= 50 + 1e-6, `point ${k} at ${r}`);
  }
  // Sample 0 points along +x, straight at the neighbour: it lands on the flat wall at d/2.
  const ang = Math.atan2(b.y - a.y, b.x - a.x);
  const k0 = Math.round(((ang + 2 * Math.PI) % (2 * Math.PI)) / (2 * Math.PI) * n) % n;
  const r0 = Math.hypot(out[2 * k0] - a.x, out[2 * k0 + 1] - a.y);
  close(r0, d / 2 / Math.cos(k0 * 2 * Math.PI / n - ang), 0.5, 'wall distance');
});

test('wobble modes ring after a kick and then decay', () => {
  const w = stillWorld();
  const a = addBubble(w, { id: 'a', R: 60, x: 600, y: 400 });
  kick(a, 0, 1.5, 2);
  let peak = 0, signChanges = 0, last = 0;
  for (let i = 0; i < 120 * 4; i++) {
    step(w);
    const v = a.m[0];
    if (i < 120) peak = Math.max(peak, Math.abs(v));
    if (v * last < 0) signChanges++;
    if (v !== 0) last = v;
  }
  assert.ok(peak > 0.02, `peak ${peak}`);
  assert.ok(signChanges >= 4, `it should wobble, saw ${signChanges} sign changes`);
  assert.ok(Math.hypot(a.m[0], a.m[1]) < peak * 0.1, 'decayed');
});

test('a pointer gust pushes a bubble downstream', () => {
  const w = stillWorld();
  const a = addBubble(w, { id: 'a', R: 50, x: 400, y: 400 });
  for (let i = 0; i < 36; i++) { setPointer(w, 380, 400, 500, 0); step(w); }
  assert.ok(a.vx > 20, `vx ${a.vx}`);
  run(w, 1);
  assert.ok(a.x > 415, `x ${a.x}`);
  clearPointer(w);
  assert.equal(w.pointer.active, false);
  close(airVelocity(w, 400, 400).x, 0, 1e-9, 'no air left');
});

test('air currents drift, are divergence-free and repeat for a seed', () => {
  const w = createWorld({ width: 1200, height: 800, seed: 3 });
  const v = airVelocity(w, 300, 200);
  const speed = Math.hypot(v.x, v.y);
  assert.ok(speed > 0 && speed < 80, `speed ${speed}`);
  const h = 0.5;
  const div = (airVelocity(w, 300 + h, 200).x - airVelocity(w, 300 - h, 200).x) / (2 * h) +
              (airVelocity(w, 300, 200 + h).y - airVelocity(w, 300, 200 - h).y) / (2 * h);
  close(div, 0, 1e-6, 'divergence');
  const w2 = createWorld({ width: 1200, height: 800, seed: 3 });
  assert.deepEqual(airVelocity(w2, 300, 200), airVelocity(w, 300, 200));
});

function fullField(seed) {
  const w = createWorld({ width: 1280, height: 820, seed });
  setBounds(w, { left: 0, top: 64, right: 1280, bottom: 820 });
  setObstacles(w, [{ x: 48, y: 120, w: 460, h: 260 }, { x: 48, y: 400, w: 420, h: 160 }]);
  const groups = ['s', 's', 's', 'n', 'n', 'l', 'l', 'l', null, null, null, null];
  const radii = [78, 78, 78, 68, 68, 66, 66, 62, 56, 62, 54, 54];
  radii.forEach((R, i) => addBubble(w, { id: 'p' + i, R, x: 700 + (i % 4) * 140, y: 200 + Math.floor(i / 4) * 170, group: groups[i] }));
  layoutHomes(w);
  return w;
}

test('homes sit inside the field, clear of the text, with group members side by side', () => {
  const w = fullField(11);
  for (const b of w.bodies) {
    assert.ok(b.hx - b.R >= -1 && b.hx + b.R <= 1281, `home x ${b.hx}`);
    assert.ok(b.hy - b.R >= 63 && b.hy + b.R <= 821, `home y ${b.hy}`);
    for (const o of w.obstacles) {
      const cx = Math.max(o.x, Math.min(b.hx, o.x + o.w)), cy = Math.max(o.y, Math.min(b.hy, o.y + o.h));
      assert.ok(Math.hypot(b.hx - cx, b.hy - cy) >= b.R * 0.9, `${b.id} home overlaps text`);
    }
  }
  const [s0, s1] = w.bodies;
  assert.ok(Math.hypot(s0.hx - s1.hx, s0.hy - s1.hy) <= s0.R + s1.R + 4, 'group mates touch');
});

test('homes spread out over the field instead of clumping', () => {
  // Best of several random spots each time keeps the closest pair far apart.
  // (Plain random spots: 115 px on average over these seeds, often the 104 px
  // floor the relaxation step leaves; best candidate: about 260 px.)
  const closest = [];
  for (let seed = 1; seed <= 20; seed++) {
    const w = createWorld({ width: 1200, height: 800, seed });
    for (let i = 0; i < 7; i++) addBubble(w, { id: `b${i}`, R: 40, x: 0, y: 0 });
    setBounds(w, { left: 0, top: 0, right: 1200, bottom: 800 });
    layoutHomes(w);
    let c = Infinity;
    for (const a of w.bodies) for (const b of w.bodies) if (a !== b) c = Math.min(c, Math.hypot(a.hx - b.hx, a.hy - b.hy));
    closest.push(c);
  }
  const mean = closest.reduce((s, v) => s + v, 0) / closest.length;
  assert.ok(mean > 220, `closest pair ${mean.toFixed(0)} px apart on average`);
  assert.ok(Math.min(...closest) > 160, `worst seed: ${Math.min(...closest).toFixed(0)} px`);
});

test('homes only go where a bubble blown from the wand can get to', () => {
  // A line of text right across the field shuts off the top; the wand is below it.
  const w = createWorld({ width: 400, height: 1000, seed: 3 });
  for (let i = 0; i < 10; i++) addBubble(w, { id: `b${i}`, R: 30, x: 0, y: 0, group: i < 3 ? 'g' : null });
  setBounds(w, { left: 0, top: 0, right: 400, bottom: 1000 });
  setObstacles(w, [{ x: 0, y: 380, w: 400, h: 60 }]);
  layoutHomes(w, { x: 320, y: 900 });
  for (const b of w.bodies) assert.ok(b.hy > 440 + b.R * 0.9, `${b.id} home at y ${b.hy.toFixed(0)} is cut off`);
  // Without a wand position the whole field is fair game, the old behaviour.
  layoutHomes(w);
  assert.ok(w.bodies.some(b => b.hy < 380), 'some home above the text');
});

test('the first group gets the home nearest the focus, where the intro ends', () => {
  // A phone: the text runs across the top and the bubbles are blown from below it.
  const avg = v => v.reduce((s, x) => s + x, 0) / v.length;
  const mid = list => ({ x: avg(list.map(b => b.hx)), y: avg(list.map(b => b.hy)) });
  const focus = { x: 400, y: 380 };
  const far = p => Math.hypot(p.x - focus.x, p.y - focus.y);
  for (let seed = 1; seed <= 10; seed++) {
    const w = createWorld({ width: 400, height: 1000, seed });
    setBounds(w, { left: 0, top: 0, right: 400, bottom: 1000 });
    setObstacles(w, [{ x: 0, y: 0, w: 400, h: 380 }]);
    ['a', 'a', 'a', 'b', 'b', 'b', null, null, null, null]
      .forEach((group, i) => addBubble(w, { id: `b${i}`, R: 34, x: 0, y: 0, group }));
    layoutHomes(w, { x: 320, y: 900 }, focus);
    const first = far(mid(w.bodies.slice(0, 3)));
    const others = [mid(w.bodies.slice(3, 6)), ...w.bodies.slice(6).map(b => ({ x: b.hx, y: b.hy }))];
    for (const o of others) {
      assert.ok(first < far(o), `seed ${seed}: first group ${first.toFixed(0)} px from the focus, another ${far(o).toFixed(0)} px`);
    }
  }
});

test('a focus still gives every bubble a home when the wand is walled in', () => {
  // The wand sits inside the text, so no space is reachable and spots fall back to random.
  const w = createWorld({ width: 400, height: 1000, seed: 9 });
  setBounds(w, { left: 0, top: 0, right: 400, bottom: 1000 });
  setObstacles(w, [{ x: 0, y: 0, w: 400, h: 380 }]);
  for (let i = 0; i < 6; i++) addBubble(w, { id: `b${i}`, R: 34, x: 0, y: 0, group: i < 3 ? 'a' : null });
  layoutHomes(w, { x: 200, y: 100 }, { x: 400, y: 380 });
  for (const b of w.bodies) {
    assert.ok(Number.isFinite(b.hx) && Number.isFinite(b.hy), `${b.id} home is a number`);
    assert.ok(b.hx - b.R >= -1 && b.hx + b.R <= 401 && b.hy + b.R <= 1001, `${b.id} home in bounds`);
  }
});

test('a full field stays in bounds and out of the text for a minute of drifting', () => {
  const w = fullField(5);
  for (const b of w.bodies) { b.x = b.hx; b.y = b.hy; }
  for (let i = 0; i < 60 * 120; i++) {
    step(w);
    if (i % 600 === 0) setPointer(w, 900, 400, (i % 1200) ? 600 : -600, 200);
    if (i % 600 === 30) clearPointer(w);
  }
  for (const b of w.bodies) {
    assert.ok(Number.isFinite(b.x) && Number.isFinite(b.y), 'finite');
    assert.ok(b.x >= -b.R * 0.3 && b.x <= 1280 + b.R * 0.3, `${b.id} x ${b.x}`);
    assert.ok(b.y >= 64 - b.R * 0.3 && b.y <= 820 + b.R * 0.3, `${b.id} y ${b.y}`);
    for (const o of w.obstacles) {
      const cx = Math.max(o.x, Math.min(b.x, o.x + o.w)), cy = Math.max(o.y, Math.min(b.y, o.y + o.h));
      assert.ok(Math.hypot(b.x - cx, b.y - cy) >= b.R * 0.5, `${b.id} pushed into the text`);
    }
  }
});

test('a fixed seed gives the same run every time', () => {
  const snap = seed => {
    const w = fullField(seed);
    for (const b of w.bodies) { b.x = b.hx; b.y = b.hy; }
    run(w, 10);
    return w.bodies.map(b => [b.x, b.y]);
  };
  assert.deepEqual(snap(9), snap(9));
  assert.notDeepEqual(snap(9), snap(10));
});

test('advance runs fixed steps, carries the remainder and caps a long pause', () => {
  const w = stillWorld();
  addBubble(w, { id: 'a', R: 50, x: 400, y: 400 });
  assert.equal(advance(w, STEP * 0.6), 0);
  assert.equal(advance(w, STEP * 0.6), 1);
  assert.ok(advance(w, 5) <= 12, 'capped after a tab switch');
  assert.ok(w.alpha >= 0 && w.alpha < 1);
});

test('hit testing respects shared walls', () => {
  const w = stillWorld();
  const a = addBubble(w, { id: 'a', R: 50, x: 500, y: 400, group: 'g' });
  const b = addBubble(w, { id: 'b', R: 50, x: 560, y: 400, group: 'g' });
  run(w, 5);
  const mid = (a.x + b.x) / 2;
  assert.equal(hitTest(w, a.x, a.y), a);
  assert.equal(hitTest(w, mid + 4, a.y), b, 'just past the wall belongs to b');
  assert.equal(hitTest(w, mid - 4, a.y), a);
  assert.equal(hitTest(w, 50, 50), null);
});

test('popping removes the bubble, sprays droplets and shoves its neighbours', () => {
  const w = stillWorld();
  const a = addBubble(w, { id: 'a', R: 60, x: 500, y: 400, group: 'g' });
  const b = addBubble(w, { id: 'b', R: 60, x: 560, y: 400, group: 'g' });
  const c = addBubble(w, { id: 'c', R: 50, x: 500, y: 525 });
  run(w, 4);
  assert.ok(bonded(w, a, b));
  c.vx = c.vy = 0;
  popBubble(w, a, a.x - 30, a.y);
  assert.equal(a.alive, false);
  assert.equal(bonded(w, a, b), false);
  assert.ok(w.drops.length >= 8, `${w.drops.length} droplets`);
  assert.ok(c.vy > 0, 'c pushed away (down)');
  assert.equal(hitTest(w, a.x - 20, a.y), null, 'a popped bubble cannot be hit');
  run(w, 2);
  assert.equal(w.drops.length, 0, 'droplets fall and fade');
  assert.equal(a.popT, -1);
});

test('respawn inflates a new bubble with a little overshoot', () => {
  const w = stillWorld();
  const a = addBubble(w, { id: 'a', R: 60, x: 500, y: 400 });
  popBubble(w, a);
  run(w, 0.5);
  respawn(w, a, 520, 410);
  assert.equal(a.alive, true);
  assert.ok(a.s < 0.1);
  let max = 0;
  for (let i = 0; i < 180; i++) { step(w); max = Math.max(max, a.s); }
  assert.ok(max > 1.05, `overshoot ${max}`);
  close(a.s, 1, 0.03, 'settles at full size');
});

test('blowing holds the bubble at the wand while it grows, then launches it', () => {
  const w = stillWorld();
  const a = addBubble(w, { id: 'a', R: 60, x: 0, y: 0 });
  a.alive = false;
  blow(w, a, 100, 700, 0.6, -0.8, 0.3, 500);
  assert.equal(a.alive, true);
  run(w, 0.2);
  close(Math.hypot(a.x - 100, a.y - 700), a.R * a.s, 0.5, 'touching the wand');
  run(w, 0.15);
  assert.equal(a.attach, null);
  assert.ok(a.vx > 0 && a.vy < 0, 'flies off along the blow direction');
});

test('a bubble still on the wand pushes free bubbles off and never sticks to them', () => {
  const w = stillWorld();
  const a = addBubble(w, { id: 'a', R: 50, x: 0, y: 0, group: 'g' });
  const b = addBubble(w, { id: 'b', R: 40, x: 560, y: 400, group: 'g' });
  a.alive = false;
  blow(w, a, 500, 400, 1, 0, 5, 300);
  run(w, 1.5);
  close(a.x, 500 + a.R * a.s, 0.5, 'held at the wand');
  assert.ok(dist(a, b) >= a.R * a.s + b.R * b.s - 2, `pushed clear, gap ${dist(a, b) - a.R * a.s - b.R * b.s}`);
  assert.equal(bonded(w, a, b), false, 'no bond with a bubble on the wand');
});

test('grabbing drags a bubble along and releasing throws it', () => {
  const w = stillWorld();
  const a = addBubble(w, { id: 'a', R: 50, x: 400, y: 400 });
  grab(w, a, 410, 400);
  for (let i = 0; i < 60; i++) { drag(w, 410 + i * 4, 400); step(w); }
  assert.ok(a.x > 560, `x ${a.x}`);
  release(w, 900, -300);
  assert.equal(w.grab, null);
  assert.ok(a.vx > 500 && a.vy < 0);
  release(w, 0, 0); // releasing twice is harmless
});

test('dragging one bubble away from its partner breaks the bond', () => {
  const w = stillWorld();
  const a = addBubble(w, { id: 'a', R: 50, x: 500, y: 400, group: 'g' });
  const b = addBubble(w, { id: 'b', R: 50, x: 560, y: 400, group: 'g' });
  run(w, 4);
  assert.ok(bonded(w, a, b));
  // A quick yank separates them; a slow drag would pull the partner along.
  const x0 = b.x, y0 = b.y;
  grab(w, b, x0, y0);
  for (let i = 1; i <= 30; i++) { drag(w, x0 + i * 12, y0); step(w); }
  assert.equal(bonded(w, a, b), false);
});

test('a slow drag pulls a stuck partner along', () => {
  const w = stillWorld();
  const a = addBubble(w, { id: 'a', R: 50, x: 500, y: 400, group: 'g' });
  const b = addBubble(w, { id: 'b', R: 50, x: 560, y: 400, group: 'g' });
  run(w, 4);
  const ax0 = a.x, x0 = b.x;
  grab(w, b, x0, b.y);
  for (let i = 1; i <= 240; i++) { drag(w, x0 + i * 0.5, b.y); step(w); }
  assert.ok(bonded(w, a, b), 'still stuck');
  assert.ok(a.x - ax0 > 60, `partner moved ${a.x - ax0}`);
});

test('scrolling sloshes the bubbles, and resizing keeps them in proportion', () => {
  const w = stillWorld();
  const a = addBubble(w, { id: 'a', R: 50, x: 600, y: 400 });
  slosh(w, 40);
  assert.ok(a.vy > 0);
  slosh(w, -400);
  assert.ok(a.vy < 0, 'large scrolls are capped but still push');
  resize(w, 600, 400, 0.5);
  close(a.x, 300, 1e-9);
  close(a.y, 200, 1e-9);
  close(a.R, 25, 1e-9);
});
