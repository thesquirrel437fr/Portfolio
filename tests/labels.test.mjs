import test from 'node:test';
import assert from 'node:assert/strict';
import { nameSpot } from '../js/names.js';

// Three equal bubbles stuck together at the Plateau rest distance (d = R),
// turned by `angle`. Every bubble is bonded to the other two.
function cluster(R, angle) {
  const k = R / Math.sqrt(3); // corner of an equilateral triangle with side R
  const list = [0, 1, 2].map(i => {
    const t = angle + (i * 2 * Math.PI) / 3;
    const x = 300 + k * Math.cos(t), y = 300 + k * Math.sin(t);
    return { x, y, px: x, py: y, R, s: 1, bonds: [] };
  });
  for (const b of list) b.bonds = list.filter(o => o !== b);
  return list;
}

// The name's box on the page, as the field places it.
function box(b, half, scale = 1) {
  const { sx, sy, s } = nameSpot(b, b.x, b.y, 1, scale, half);
  const cx = b.x + sx, cy = b.y + sy, w = half.w * s, h = half.h * s;
  return { left: cx - w, right: cx + w, top: cy - h, bottom: cy + h, s };
}

const gap = (A, B) => Math.max(B.left - A.right, A.left - B.right, B.top - A.bottom, A.top - B.bottom);

test('a lone bubble keeps its name in the middle at full size', () => {
  const b = { x: 100, y: 100, px: 100, py: 100, R: 60, s: 1, bonds: [] };
  assert.deepEqual(nameSpot(b, 100, 100, 1, 1, { w: 40, h: 17 }), { sx: 0, sy: 0, s: 1 });
});

test('names in a cluster keep clear of each other, however the cluster turns', () => {
  // About the size of "Network dashboard" on a phone, in a bubble of radius 60.
  const half = { w: 42, h: 17 };
  for (let step = 0; step < 24; step++) {
    const boxes = cluster(60, (step / 24) * 2 * Math.PI).map(b => box(b, half));
    for (let i = 0; i < 3; i++) {
      for (let j = i + 1; j < 3; j++) {
        assert.ok(gap(boxes[i], boxes[j]) >= 5, `turn ${step}: names ${i} and ${j} are ${gap(boxes[i], boxes[j]).toFixed(1)} px apart`);
      }
    }
  }
});

test('names stay inside their own bubble', () => {
  const half = { w: 42, h: 17 };
  for (let step = 0; step < 24; step++) {
    const list = cluster(60, (step / 24) * 2 * Math.PI);
    for (const b of list) {
      const B = box(b, half);
      for (const [x, y] of [[B.left, B.top], [B.right, B.top], [B.left, B.bottom], [B.right, B.bottom]]) {
        assert.ok(Math.hypot(x - b.x, y - b.y) <= b.R, `turn ${step}: a corner is ${Math.hypot(x - b.x, y - b.y).toFixed(1)} px out, radius ${b.R}`);
      }
    }
  }
});

test('a name keeps clear of a wall that bulges into its bubble', () => {
  // A big bubble stuck to a small one at the Plateau distance: the wall curves
  // into the big one, so its middle is nearer the big centre than the chord.
  const R1 = 70, R2 = 45, d = Math.sqrt(R1 * R1 - R1 * R2 + R2 * R2);
  const big = { x: 300, y: 300, px: 300, py: 300, R: R1, s: 1, bonds: [] };
  const small = { x: 300 + d, y: 300, px: 300 + d, py: 300, R: R2, s: 1, bonds: [big] };
  big.bonds = [small];
  const xp = (d * d + R1 * R1 - R2 * R2) / (2 * d), h = Math.sqrt(R1 * R1 - xp * xp);
  const wr = (R1 * R2) / (R1 - R2), middle = 300 + xp - (wr - Math.sqrt(wr * wr - h * h));
  const B = box(big, { w: 50, h: 17 });
  assert.ok(middle - B.right >= 3, `the name ends ${(middle - B.right).toFixed(1)} px before the wall`);
});

test('a bond with no real wall leaves the name alone', () => {
  // A small bubble still inside a big one as it is blown in, and two at one spot.
  const big = { x: 330, y: 300, px: 330, py: 300, R: 70, s: 1, bonds: [] };
  const small = { x: 300, y: 300, px: 300, py: 300, R: 20, s: 1, bonds: [big] };
  assert.deepEqual(nameSpot(small, 300, 300, 1, 1, { w: 14, h: 6 }), { sx: 0, sy: 0, s: 1 });
  const twin = { x: 300, y: 300, px: 300, py: 300, R: 20, s: 1, bonds: [{ ...small, bonds: [] }] };
  assert.deepEqual(nameSpot(twin, 300, 300, 1, 1, { w: 14, h: 6 }), { sx: 0, sy: 0, s: 1 });
});

test('a name squeezed between walls on both sides shares the overlap evenly', () => {
  // The middle of a chain of three, with a name too wide for the slot even when smaller.
  const mk = x => ({ x, y: 300, px: x, py: 300, R: 60, s: 1, bonds: [] });
  const left = mk(245), mid = mk(300), right = mk(355);
  mid.bonds = [left, right];
  const B = box(mid, { w: 40, h: 15 });
  const intoLeft = 272.5 - B.left, intoRight = B.right - 327.5; // the walls are halfway between centres
  assert.ok(Math.abs(intoLeft - intoRight) < 0.5, `crosses the left wall by ${intoLeft.toFixed(1)}, the right by ${intoRight.toFixed(1)}`);
  assert.ok(B.s < 1 && B.s >= 0.7, `scale ${B.s.toFixed(3)}`);
});

test('taking turns between the rim and the walls finds room one pass would miss', () => {
  // A small bubble against two bigger ones, found by a sweep of random clusters.
  const radii = [51, 76, 47], turn = 5.67, open = 0.96;
  const d1 = Math.sqrt(radii[0] ** 2 - radii[0] * radii[1] + radii[1] ** 2);
  const d2 = Math.sqrt(radii[0] ** 2 - radii[0] * radii[2] + radii[2] ** 2);
  const pts = [[0, 0], [d1 * Math.cos(turn), d1 * Math.sin(turn)], [d2 * Math.cos(turn + open), d2 * Math.sin(turn + open)]];
  const list = pts.map(([x, y], i) => ({ x, y, px: x, py: y, R: radii[i], s: 1, bonds: [] }));
  for (const b of list) b.bonds = list.filter(o => o !== b);
  // One pass leaves this name at about 0.84 of its size; taking turns gets it to about 0.92.
  const { s } = box(list[2], { w: 25, h: 14 });
  assert.ok(s > 0.9, `scale ${s.toFixed(3)}`);
});

test('a name too wide for what is left of its bubble is set smaller, but not much', () => {
  const half = { w: 60, h: 25 };
  const scales = cluster(60, 0.3).map(b => box(b, half).s);
  assert.ok(scales.some(s => s < 1), 'something had to give');
  for (const s of scales) assert.ok(s >= 0.7 && s <= 1, `scale ${s.toFixed(3)}`);
});
