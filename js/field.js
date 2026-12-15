// The project field in the hero: one bubble per project, pushed by the air and
// the pointer, draggable, throwable, and popped to open a project.
import {
  createWorld, addBubble, setBounds, setObstacles, layoutHomes, advance, step, resize, setRadius,
  setPointer, clearPointer, grab, drag, release, popBubble, respawn, blow, slosh, hitTest, kick, lerp,
} from './physics.js';
import { drawWorld } from './draw.js';

const DESIGN_BASE = 78;   // radius of the biggest bubble on a wide screen
const TEXT_PAD = 8;       // room the bubbles leave around text
const CLICK_SLOP = 8;     // pointer travel (px) that turns a click into a drag
const OPEN_DELAY = 110;   // ms between the pop and the project opening
const RESIZE_HOLD = 160;  // ms the size must hold still before the homes are laid out again
const WAND_HOLD = 0.14;   // s on the wand: a bubble reaches full size at about 0.13 s
const NARROW = 700;       // px: below this the field sits under the text, not beside it
const LABEL_STRETCH = 88; // the labels' font-stretch in site.css (.bubble-label)

// A project's bubble size against the biggest, from its weight (1.5 to 3).
// Narrow screens spread the sizes less, so the smallest names still fit inside.
function sizeFactor(weight, narrow) {
  const t = Math.max(0, Math.min(1, (weight - 1.5) / 1.5));
  return narrow ? 0.76 + 0.24 * t : 0.62 + 0.38 * t;
}

function makeLabel(p) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'bubble-label';
  btn.style.visibility = 'hidden';
  btn.setAttribute('aria-describedby', `teaser-${p.slug}`);
  btn.setAttribute('aria-haspopup', 'dialog');
  const name = document.createElement('span');
  name.textContent = p.short;
  const teaser = document.createElement('span');
  teaser.id = `teaser-${p.slug}`;
  teaser.hidden = true;
  teaser.textContent = p.teaser;
  btn.append(name, teaser);
  return btn;
}

export function createField({ hero, projects, reduced, onOpen }) {
  const field = hero.querySelector('.field');
  field.hidden = false;
  const canvas = field.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  const host = field.querySelector('.labels');
  const readout = field.querySelector('.readout-text');
  const idleText = readout.textContent;
  const header = document.querySelector('.top');

  // Radii start as size factors; the first layout scales them (and the world) to the screen.
  const world = createWorld({ width: 1, height: 1, seed: 20261214, scale: 1 / DESIGN_BASE });
  const items = projects.map(p => {
    const body = addBubble(world, { id: p.slug, R: sizeFactor(p.weight, false), x: 0, y: 0, group: p.group });
    body.alive = false;
    const label = makeLabel(p);
    host.append(label);
    return { p, body, label, shown: false, placed: false, half: null };
  });
  const itemOf = b => items.find(it => it.body === b) ?? null;
  const view = { w: 0, h: 0, dpr: 1, base: 0, nozzle: null };
  let visible = true, paused = false, started = false;
  let raf = 0, last = 0;
  let hover = null, focused = null, ring = null, press = null;
  let opening = false, holdTimer = 0;
  let lastMove = null;
  const vel = { x: 0, y: 0 };
  const queue = [];
  const t0 = performance.now();

  function textRects(heroRect) {
    const rects = [];
    for (const el of hero.querySelectorAll('.obstacle')) {
      const range = document.createRange();
      range.selectNodeContents(el);
      for (const r of range.getClientRects()) {
        if (r.width < 2 || r.height < 2) continue;
        rects.push({ x: r.left - heroRect.left - TEXT_PAD, y: r.top - heroRect.top - TEXT_PAD, w: r.width + 2 * TEXT_PAD, h: r.height + 2 * TEXT_PAD });
      }
    }
    return rects;
  }

  // The biggest bubble's radius: the bubbles share out a fixed part of the free space.
  function baseRadius(w, h, top, rects, narrow) {
    const area = w * (h - top);
    const text = rects.reduce((s, r) => s + r.w * r.h, 0);
    const free = Math.max(area - text * 1.3, area * 0.3);
    const share = narrow ? 0.4 : 0.21;
    const sumF2 = items.reduce((s, it) => s + sizeFactor(it.p.weight, narrow) ** 2, 0);
    return Math.max(30, Math.min(84, Math.sqrt((share * free) / (Math.PI * sumF2))));
  }

  // Every label is written, then every label measured, so the page is laid out
  // three times in all rather than up to three times per label.
  function sizeLabels() {
    const fits = items.map(({ body, label }) => {
      const fs = Math.max(12.5, Math.min(16, body.R * 0.205));
      label.style.width = `${Math.round(body.R * 1.36)}px`;
      label.style.fontSize = `${fs.toFixed(1)}px`;
      label.style.fontStretch = '';
      return { label, name: label.firstElementChild, fs, room: body.R * 1.6 };
    });
    // A long word (WallaWallaCaf) that would spill out of a small bubble is set
    // narrower on the font's width axis first, and smaller only if that's not enough.
    const wide = fits.map(f => ({ f, need: f.name.offsetWidth })).filter(({ f, need }) => need > f.room);
    for (const { f, need } of wide) f.label.style.fontStretch = `${Math.max(66, (LABEL_STRETCH * f.room) / need).toFixed(0)}%`;
    const still = wide.map(({ f }) => ({ f, w: f.name.offsetWidth })).filter(({ f, w }) => w > f.room);
    for (const { f, w } of still) f.label.style.fontSize = `${Math.max(10.5, (f.fs * f.room) / w).toFixed(1)}px`;
    items.forEach((it, i) => {
      const { name } = fits[i];
      it.half = { w: name.offsetWidth / 2, h: name.offsetHeight / 2 };
    });
  }

  // Where the bubbles are blown from: low down on the right, but on screen and
  // below the text when the field sits under it (a phone).
  function nozzleAt(w, h) {
    const hr = hero.getBoundingClientRect();
    const text = hero.querySelector('.hero-text')?.getBoundingClientRect();
    const low = h - Math.min(110, h * 0.14);
    const onScreen = window.innerHeight - hr.top - 110;
    const underText = text ? text.bottom - hr.top + 70 : 0;
    return { x: w * (w < NARROW ? 0.84 : 0.8), y: Math.min(low, Math.max(onScreen, underText)) };
  }

  // Where the intro ends. The first group in the list gets the home nearest it,
  // so on a phone it is the first thing under the text.
  function focusAt() {
    const hr = hero.getBoundingClientRect();
    const text = hero.querySelector('.hero-text')?.getBoundingClientRect();
    return text ? { x: text.right - hr.left, y: text.bottom - hr.top } : null;
  }

  // Setting a canvas's size clears it, even to the size it already has.
  function sizeCanvas(w, h, dpr) {
    const cw = Math.round(w * dpr), ch = Math.round(h * dpr);
    if (canvas.width !== cw) canvas.width = cw;
    if (canvas.height !== ch) canvas.height = ch;
  }

  // Full layout: canvas size, bubble sizes and home positions. A small change in
  // height (a phone's address bar) keeps the homes; `force` recomputes them anyway.
  // While the window is being resized everything is only stretched to fit, and the
  // full layout runs once, when the size has held still for a moment.
  function layout(force = false) {
    const hr = hero.getBoundingClientRect();
    const w = Math.round(hr.width), h = Math.round(hr.height);
    if (w < 10 || h < 10) return;
    const top = (header?.offsetHeight ?? 64) + 6;
    const rects = textRects(hr);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const small = !force && Math.abs(w - view.w) < 1 && Math.abs(h - view.h) < 60 && dpr === view.dpr;
    sizeCanvas(w, h, dpr);
    if (!small) clearTimeout(holdTimer);
    if (!small && !force && view.base) {
      holdTimer = setTimeout(() => layout(true), RESIZE_HOLD);
      resize(world, w, h, 1);
      setBounds(world, { left: 0, top, right: w, bottom: h });
      setObstacles(world, rects);
      Object.assign(view, { w, h, dpr });
      render();
      return;
    }
    if (small && view.base) {
      resize(world, w, h, 1);
    } else {
      const narrow = w < NARROW, base = baseRadius(w, h, top, rects, narrow);
      resize(world, w, h, view.base ? base / view.base : base);
      for (const it of items) setRadius(world, it.body, sizeFactor(it.p.weight, narrow) * base);
      view.base = base;
    }
    setBounds(world, { left: 0, top, right: w, bottom: h });
    setObstacles(world, rects);
    if (!small) {
      view.nozzle = nozzleAt(w, h);
      layoutHomes(world, view.nozzle, focusAt());
      sizeLabels();
    }
    Object.assign(view, { w, h, dpr });
    if (reduced && started) settle();
    render();
  }

  function updateObstacles() {
    setObstacles(world, textRects(hero.getBoundingClientRect()));
  }

  function placeLabels() {
    const a = world.alpha;
    for (const it of items) {
      const b = it.body;
      const show = b.alive && (!b.attach || b.s > 0.5);
      if (show !== it.shown) {
        it.label.style.visibility = show ? 'visible' : 'hidden';
        it.shown = show;
      }
      if (!show) continue;
      // A shared wall cuts the bubble short, so centre the name in what is left:
      // halfway between the wall (xp from the centre) and the far rim...
      const bx = lerp(b.px, b.x, a), by = lerp(b.py, b.y, a), r = b.R * b.s;
      let sx = 0, sy = 0;
      for (const o of b.bonds) {
        const dx = bx - lerp(o.px, o.x, a), dy = by - lerp(o.py, o.y, a), d = Math.hypot(dx, dy) || 1;
        const ro = o.R * o.s, xp = (d * d + r * r - ro * ro) / (2 * d);
        const shift = Math.max(0, (r - xp) / 2) * 0.85;
        sx += (dx / d) * shift;
        sy += (dy / d) * shift;
      }
      // ...but never so far that a long name runs into the rim on that side.
      const s = Math.min(b.s, 1.3), len = Math.hypot(sx, sy);
      if (len > 0 && it.half) {
        const reach = (Math.abs(sx) * it.half.w + Math.abs(sy) * it.half.h) * (s / len);
        const k = Math.min(len, Math.max(0, r * 0.92 - reach)) / len;
        sx *= k;
        sy *= k;
      }
      it.label.style.transform = `translate3d(${(bx + sx).toFixed(1)}px,${(by + sy).toFixed(1)}px,0) translate(-50%,-50%) scale(${s.toFixed(3)})`;
    }
  }

  function render() {
    ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    // Without motion nothing grows on hover, so the hovered bubble gets the ring instead.
    const mark = reduced ? ring ?? hover : ring;
    drawWorld(ctx, world, { width: view.w, height: view.h, time: (performance.now() - t0) / 1000, ring: mark });
    placeLabels();
  }

  const running = () => started && !reduced && visible && !paused && !document.hidden;

  function frame(now) {
    raf = 0;
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    advance(world, dt);
    while (queue.length && queue[0].at <= world.t) queue.shift().fn();
    render();
    if (running()) raf = requestAnimationFrame(frame);
  }

  function wake() {
    if (raf || !running()) return;
    last = performance.now();
    raf = requestAnimationFrame(frame);
  }

  function later(seconds, fn) {
    queue.push({ at: world.t + seconds, fn });
    queue.sort((x, y) => x.at - y.at);
  }

  // Blown in one at a time from a point near the bottom corner, farthest home first.
  // Each leaves the wand (at full size, still swelling) before the next is started.
  function intro() {
    const { x: nx, y: ny } = view.nozzle ?? nozzleAt(view.w, view.h);
    const order = [...items].sort((p, q) => Math.hypot(q.body.hx - nx, q.body.hy - ny) - Math.hypot(p.body.hx - nx, p.body.hy - ny));
    let t = 0.15;
    for (const it of order) {
      later(t, () => {
        const b = it.body, dx = b.hx - nx, dy = b.hy - ny, d = Math.hypot(dx, dy) || 1;
        blow(world, b, nx, ny, dx / d, dy / d, WAND_HOLD, Math.min(1500, Math.max(320, d * 1.6)), 0.9);
        it.placed = true;
      });
      t += WAND_HOLD + 0.05 + world.rand() * 0.03;
    }
  }

  function placeAll() {
    for (const it of items) {
      const b = it.body;
      Object.assign(b, { alive: true, attach: null, x: b.hx, y: b.hy, px: b.hx, py: b.hy, vx: 0, vy: 0, s: 1, sv: 0, sTarget: 1, popT: -1 });
      it.placed = true;
    }
  }

  // Reduced motion: let the cluster settle out of sight, then draw it once.
  function settle() {
    placeAll();
    const air = world.P.air;
    world.P.air = 0;
    for (let i = 0; i < 720; i++) step(world);
    world.P.air = air;
    world.alpha = 1;
    for (const { body: b } of items) { b.px = b.x; b.py = b.y; b.m.fill(0); }
  }

  function setReadout(it) {
    if (!it) { readout.textContent = idleText; return; }
    const name = document.createElement('b');
    name.textContent = `${it.p.short}.`;
    readout.replaceChildren(name, ` ${it.p.teaser}`);
  }

  function setHover(b) {
    if (b === hover) return;
    if (hover && hover !== focused) hover.sTarget = 1;
    hover = b;
    if (b) {
      b.sTarget = 1.06;
      kick(b, -Math.PI / 2, 0.3, 2);
    }
    hero.style.cursor = b ? 'grab' : '';
    setReadout(itemOf(b ?? focused));
    if (reduced) render();
  }

  const local = e => {
    const r = hero.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  // The canvas only gets the pointer where no text sits on top of it (see .hero-text in the CSS).
  const overText = e => e.target !== canvas;

  function onMove(e) {
    const p = local(e);
    if (lastMove) {
      const dt = Math.max(4, e.timeStamp - lastMove.t) / 1000;
      vel.x = vel.x * 0.4 + ((p.x - lastMove.x) / dt) * 0.6;
      vel.y = vel.y * 0.4 + ((p.y - lastMove.y) / dt) * 0.6;
    }
    lastMove = { x: p.x, y: p.y, t: e.timeStamp };
    if (press) {
      if (Math.hypot(p.x - press.x, p.y - press.y) > CLICK_SLOP) press.moved = true;
      if (!reduced) drag(world, p.x, p.y);
      return;
    }
    if (!reduced) setPointer(world, p.x, p.y, vel.x, vel.y);
    setHover(overText(e) ? null : hitTest(world, p.x, p.y));
    wake();
  }

  function onDown(e) {
    if (e.button !== 0 || press || !started || overText(e)) return;
    const p = local(e), b = hitTest(world, p.x, p.y);
    if (!b) return;
    e.preventDefault();
    press = { b, x: p.x, y: p.y, id: e.pointerId, moved: false };
    hero.setPointerCapture(e.pointerId);
    if (!reduced) {
      grab(world, b, p.x, p.y);
      hero.style.cursor = 'grabbing';
    }
  }

  function onUp(e) {
    if (!press || e.pointerId !== press.id) return;
    const pr = press;
    press = null;
    if (hero.hasPointerCapture(e.pointerId)) hero.releasePointerCapture(e.pointerId);
    hero.style.cursor = hover ? 'grab' : '';
    // A pointer that stopped before letting go throws nothing.
    const fresh = lastMove && e.timeStamp - lastMove.t < 80;
    if (pr.moved) { release(world, fresh ? vel.x : 0, fresh ? vel.y : 0); return; }
    release(world, 0, 0);
    open(itemOf(pr.b), e.clientX, e.clientY);
  }

  function onCancel(e) {
    if (!press || e.pointerId !== press.id) return;
    press = null;
    release(world, 0, 0);
    hero.style.cursor = hover ? 'grab' : '';
  }

  function onLeave() {
    clearPointer(world);
    lastMove = null;
    if (!press) setHover(null);
  }

  // One project at a time: a second bubble clicked while the first is popping is left alone.
  function open(it, cx, cy) {
    const b = it?.body;
    if (!b || !b.alive || opening) return;
    const r = hero.getBoundingClientRect();
    const x = cx ?? r.left + b.x, y = cy ?? r.top + b.y;
    if (hover === b) setHover(null);
    if (reduced) { onOpen(it.p, { x, y }, it.label); return; }
    popBubble(world, b, x - r.left, y - r.top);
    wake();
    opening = true;
    setTimeout(() => { opening = false; onOpen(it.p, { x, y }, it.label); }, OPEN_DELAY);
  }

  for (const it of items) {
    const { label, body } = it;
    label.addEventListener('click', () => open(it));
    label.addEventListener('focus', () => {
      focused = body;
      ring = label.matches(':focus-visible') ? body : null;
      body.sTarget = 1.08;
      if (!reduced && body.alive) {
        body.vx += (view.w / 2 - body.x) * 0.25;
        body.vy += (view.h / 2 - body.y) * 0.25;
        kick(body, Math.atan2(view.h / 2 - body.y, view.w / 2 - body.x), 0.8, 2);
      }
      setReadout(it);
      if (reduced) render(); else wake();
    });
    label.addEventListener('blur', () => {
      if (focused === body) focused = null;
      if (ring === body) ring = null;
      body.sTarget = hover === body ? 1.06 : 1;
      setReadout(itemOf(hover));
      if (reduced) render();
    });
  }

  hero.addEventListener('pointermove', onMove);
  hero.addEventListener('pointerdown', onDown);
  hero.addEventListener('pointerup', onUp);
  hero.addEventListener('pointercancel', onCancel);
  hero.addEventListener('pointerleave', onLeave);
  // A drag can end without its pointerup reaching the page (the window lost focus mid-drag).
  hero.addEventListener('lostpointercapture', onCancel);
  window.addEventListener('blur', () => { if (press) onCancel({ pointerId: press.id }); });
  // On touch screens a finger on a bubble drags it; anywhere else still scrolls the page.
  hero.addEventListener('touchstart', e => {
    if (e.touches.length !== 1 || overText(e) || !started) return;
    const t = e.touches[0], r = hero.getBoundingClientRect();
    if (hitTest(world, t.clientX - r.left, t.clientY - r.top)) e.preventDefault();
  }, { passive: false });

  let lastScroll = window.scrollY;
  window.addEventListener('scroll', () => {
    const y = window.scrollY, dy = y - lastScroll;
    lastScroll = y;
    if (running()) { slosh(world, dy); wake(); }
  }, { passive: true });

  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; wake(); }).observe(hero);
  document.addEventListener('visibilitychange', wake);
  let layoutQueued = false;
  new ResizeObserver(() => {
    if (layoutQueued) return;
    layoutQueued = true;
    requestAnimationFrame(() => { layoutQueued = false; layout(); });
  }).observe(hero);
  const textObserver = new ResizeObserver(updateObstacles);
  for (const el of hero.querySelectorAll('.obstacle')) textObserver.observe(el);

  layout();

  return {
    start({ instant = false } = {}) {
      if (started) return;
      started = true;
      if (reduced) { settle(); render(); return; }
      if (instant) placeAll(); else intro();
      wake();
    },
    // Measure the text again and pick new homes (after the name has inflated).
    relayout() { layout(true); },
    pause() { paused = true; },
    resume() { paused = false; wake(); },
    // Where a project's bubble is (or was, if popped) on screen, when the field is in view.
    pointFor(slug) {
      const it = items.find(i => i.p.slug === slug);
      const r = hero.getBoundingClientRect();
      if (!it || !it.placed || r.bottom < 0 || r.top > window.innerHeight) return null;
      return { x: r.left + it.body.x, y: r.top + it.body.y };
    },
    // After a project closes, any popped bubble is blown again where it was.
    restore() {
      if (reduced) return;
      let any = false;
      for (const it of items) {
        if (!it.placed || it.body.alive) continue;
        respawn(world, it.body, it.body.x, it.body.y);
        any = true;
      }
      if (!any) return;
      placeLabels(); // shows the labels now, so focus can go back to one
      wake();
    },
    focus(slug) {
      items.find(i => i.p.slug === slug)?.label.focus({ preventScroll: true });
    },
  };
}
