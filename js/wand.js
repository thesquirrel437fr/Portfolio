// Contact section: press and hold in the box to blow a bubble from the pointer. It
// grows while held, floats off when let go, and drifts through the whole section
// (behind the text) until it reaches the rule at the top or its film gives out.
import { createWorld, addBubble, setBounds, resize, advance, popBubble, kick } from './physics.js';
import { drawWorld } from './draw.js';

const POOL = 6;          // bubbles that can be in the air at once
const DESIGN_R = 78;     // physics tuning is done at this radius
const GROW = 0.6;        // share of full size gained per second of holding
const FIRST = 0.22;      // size the moment the pointer goes down
const TOO_SMALL = 0.32;  // let go before this and the film bursts at once

export function createWand(box, canvas) {
  box.hidden = false;
  canvas.hidden = false;
  const ctx = canvas.getContext('2d');
  const view = { w: 0, h: 0, dpr: 1, R: 0 };
  let world = null, raf = 0, last = 0, visible = false, held = null, lastMove = null;
  const vel = { x: 0, y: 0 };
  const t0 = performance.now();

  function build() {
    const r = canvas.getBoundingClientRect();
    const w = Math.round(r.width), h = Math.round(r.height);
    if (w < 10 || h < 10) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    // Bubble size follows the box you blow in, not the section they float through.
    const R = Math.max(34, Math.min(72, box.getBoundingClientRect().height * 0.2));
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    if (!world) {
      world = createWorld({ width: w, height: h, seed: 4096, scale: R / DESIGN_R, params: { homeK: 0, buoy: 60, spreadK: 0 } });
      for (let i = 0; i < POOL; i++) addBubble(world, { id: `wand-${i}`, R, x: w / 2, y: h / 2 }).alive = false;
    } else {
      resize(world, w, h, R / view.R);
    }
    setBounds(world, { left: 0, top: 0, right: w, bottom: h });
    Object.assign(view, { w, h, dpr, R });
    render();
  }

  function render() {
    ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    drawWorld(ctx, world, { width: view.w, height: view.h, time: (performance.now() - t0) / 1000 });
  }

  const busy = () => held || world.drops.length > 0 || world.bodies.some(b => b.alive || b.popT >= 0);

  // A free bubble floats until it touches the top or its time runs out.
  function popFinished() {
    for (const b of world.bodies) {
      if (!b.alive || b.attach) continue;
      const r = b.R * b.s;
      if (b.y - r < 3) popBubble(world, b, b.x, b.y - r);
      else if (world.t > b.dieAt) {
        const a = world.rand() * Math.PI * 2;
        popBubble(world, b, b.x + Math.cos(a) * r, b.y + Math.sin(a) * r);
      }
    }
  }

  function frame(now) {
    raf = 0;
    advance(world, Math.min(0.1, (now - last) / 1000));
    last = now;
    if (held) held.b.sTarget = Math.min(1, FIRST + (world.t - held.start) * GROW);
    popFinished();
    render();
    if (busy() && visible && !document.hidden) raf = requestAnimationFrame(frame);
  }

  function wake() {
    if (raf || !world || !visible || document.hidden) return;
    last = performance.now();
    raf = requestAnimationFrame(frame);
  }

  const local = e => {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  function onDown(e) {
    if (e.button !== 0 || held || !world) return;
    const b = world.bodies.find(o => !o.alive && o.popT < 0) ?? world.bodies.find(o => !o.alive);
    if (!b) return;
    const p = local(e);
    e.preventDefault();
    box.setPointerCapture(e.pointerId);
    Object.assign(b, { alive: true, popT: -1, s: 0.05, sv: 0, sTarget: FIRST, vx: 0, vy: 0, boost: 0, dieAt: Infinity });
    b.m.fill(0);
    b.mv.fill(0);
    b.attach = { x: p.x, y: p.y, dx: 0, dy: -1, until: Infinity, speed: 0, boost: 0 };
    b.x = b.px = p.x;
    b.y = b.py = p.y - b.R * b.s;
    held = { b, id: e.pointerId, start: world.t };
    lastMove = { x: p.x, y: p.y, t: e.timeStamp };
    vel.x = 0;
    vel.y = 0;
    wake();
  }

  function onMove(e) {
    if (!held || e.pointerId !== held.id) return;
    const p = local(e), A = held.b.attach;
    const dt = Math.max(4, e.timeStamp - lastMove.t) / 1000;
    vel.x = vel.x * 0.4 + ((p.x - lastMove.x) / dt) * 0.6;
    vel.y = vel.y * 0.4 + ((p.y - lastMove.y) / dt) * 0.6;
    lastMove = { x: p.x, y: p.y, t: e.timeStamp };
    A.x = Math.max(0, Math.min(view.w, p.x));
    A.y = Math.max(0, Math.min(view.h, p.y));
    const sp = Math.hypot(vel.x, vel.y);
    if (sp > 40) kick(held.b, Math.atan2(vel.y, vel.x), Math.min(sp / 4000, 0.25), 2);
  }

  function letGo(e, burst) {
    if (!held || e.pointerId !== held.id) return;
    const b = held.b;
    held = null;
    if (box.hasPointerCapture(e.pointerId)) box.releasePointerCapture(e.pointerId);
    if (burst || b.s < TOO_SMALL) {
      popBubble(world, b, b.x, b.y - b.R * b.s);
      wake();
      return;
    }
    const fresh = e.timeStamp - lastMove.t < 80;
    b.attach = null;
    b.sTarget = Math.min(1, b.s);
    b.vx = fresh ? vel.x * 0.5 : 0;
    b.vy = (fresh ? vel.y * 0.5 : 0) - 40 * world.scale;
    kick(b, Math.atan2(b.vy, b.vx || 1e-6), 0.8, 2);
    b.dieAt = world.t + 2.5 + world.rand() * 2.5;
    wake();
  }

  box.addEventListener('pointerdown', onDown);
  box.addEventListener('pointermove', onMove);
  box.addEventListener('pointerup', e => letGo(e, false));
  // The browser took the gesture (a scroll, say): the bubble floats off as if released.
  box.addEventListener('pointercancel', e => letGo(e, false));
  // A hold can end without its pointerup reaching the page (the window lost focus meanwhile).
  box.addEventListener('lostpointercapture', e => letGo(e, false));
  window.addEventListener('blur', () => { if (held) letGo({ pointerId: held.id, timeStamp: performance.now() }, false); });
  box.addEventListener('contextmenu', e => e.preventDefault());

  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible && world && busy()) wake();
  }).observe(canvas);
  document.addEventListener('visibilitychange', () => { if (world && busy()) wake(); });
  const sizes = new ResizeObserver(() => build());
  sizes.observe(canvas);
  sizes.observe(box);
  build();
}
