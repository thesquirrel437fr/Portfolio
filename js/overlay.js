// The project dialog. It grows as a circle from the bubble that popped, plays the
// project's figure, and shrinks back to the bubble's place when it closes.
// Each open project has its own address (#p/<slug>), so Back closes it.
import { figureFor } from './figures.js';

const OPEN_MS = 640, CLOSE_MS = 480, SWAP_OUT_MS = 220, SWAP_IN_MS = 460;
const EASE_OPEN = 'cubic-bezier(0.2, 0.75, 0.25, 1)';
const EASE_CLOSE = 'cubic-bezier(0.55, 0, 0.75, 0.3)';
const HASH = /^#p\/([a-z0-9-]+)$/;

export function createOverlay({ dialog, projects, reduced, field }) {
  const box = dialog.querySelector('.dlg');
  const figureBox = dialog.querySelector('.dlg-figure');
  const title = dialog.querySelector('#dlg-title');
  const body = dialog.querySelector('.dlg-body');
  const prev = dialog.querySelector('.dlg-prev');
  const next = dialog.querySelector('.dlg-next');
  const bySlug = new Map(projects.map(p => [p.slug, p]));
  let current = null, opener = null, origin = null;
  // busy: 'open' or 'swap' while that animation runs. leaving: history.back() is on its way.
  // closeAfterSwap and queued hold a close or another project asked for meanwhile; they
  // run when the animation ends. (A close during the opening runs at once: see requestClose.)
  let busy = false, leaving = false, closing = false, closeAfterSwap = false, queued = null;

  const circle = (r, x, y) => `circle(${Math.max(0, r).toFixed(1)}px at ${x.toFixed(1)}px ${y.toFixed(1)}px)`;
  const reach = ({ x, y }) => Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) + 2;
  const middle = () => ({ x: innerWidth / 2, y: innerHeight / 2 });
  const clearHash = () => history.replaceState(null, '', location.pathname + location.search);
  // Each page load marks the history entries it adds, so Close steps back only onto an
  // entry of this same page. After a reload, or with a hash typed in by hand, it doesn't.
  const LOAD = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  const ours = () => history.state?.load === LOAD;
  const stillOpen = kind => busy === kind && dialog.open && !closing;

  function pointOf(el) {
    if (!el?.isConnected || !el.getBoundingClientRect || el === document.body || el === document.documentElement) return null;
    const r = el.getBoundingClientRect();
    if (!r.width || r.bottom < 0 || r.top > innerHeight) return null;
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }

  function eventPoint(e, el) {
    return e && e.detail > 0 ? { x: e.clientX, y: e.clientY } : pointOf(el) ?? middle();
  }

  function setNav(btn, p, word) {
    const w = document.createElement('span');
    w.textContent = word;
    btn.replaceChildren(w, p.short);
    btn.dataset.slug = p.slug;
  }

  function fill(p) {
    current = p;
    title.textContent = p.title;
    body.replaceChildren(...[...p.el.children].filter(n => n.tagName !== 'H4').map(n => n.cloneNode(true)));
    figureBox.innerHTML = figureFor(p.slug); // fixed markup from figures.js, keyed by a known slug
    const i = projects.indexOf(p), n = projects.length;
    setNav(prev, projects[(i - 1 + n) % n], 'Previous');
    setNav(next, projects[(i + 1) % n], 'Next');
    box.scrollTop = 0;
  }

  function play() {
    dialog.classList.remove('play');
    void dialog.offsetWidth; // restart the animations
    if (!reduced) dialog.classList.add('play');
  }

  function open(slug, { at = null, from = null, fromHistory = false } = {}) {
    const p = bySlug.get(slug);
    if (!p || closing) return;
    if (dialog.open) { swapTo(p, at); return; }
    opener = from ?? document.activeElement;
    origin = at ?? pointOf(from) ?? middle();
    fill(p);
    dialog.showModal();
    document.documentElement.classList.add('dlg-open');
    title.focus({ preventScroll: true });
    if (!fromHistory) history.pushState({ project: slug, load: LOAD }, '', `#p/${slug}`);
    play();
    if (reduced) { field?.pause(); return; }
    busy = 'open';
    dialog.animate(
      [{ clipPath: circle(0, origin.x, origin.y) }, { clipPath: circle(reach(origin), origin.x, origin.y) }],
      { duration: OPEN_MS, easing: EASE_OPEN },
    ).finished.catch(() => {}).then(() => {
      // Closed, or closing, before the circle finished: the close has the field running.
      if (!stillOpen('open')) return;
      busy = false;
      field?.pause(); // the dialog covers it now
      afterBusy();
    });
  }

  async function swapTo(p, at = null) {
    if (!p || !dialog.open || closing) return;
    if (busy) { queued = { p, at }; return; }
    if (p === current) return;
    busy = 'swap';
    const pt = at ?? middle();
    if (!reduced) {
      await box.animate([{ clipPath: circle(reach(pt), pt.x, pt.y) }, { clipPath: circle(0, pt.x, pt.y) }],
        { duration: SWAP_OUT_MS, easing: EASE_CLOSE, fill: 'forwards' }).finished.catch(() => {});
      if (!stillOpen('swap')) return; // closed meanwhile: leave the address alone
    }
    fill(p);
    history.replaceState({ ...history.state, project: p.slug }, '', `#p/${p.slug}`);
    title.focus({ preventScroll: true });
    play();
    if (!reduced) {
      const grow = box.animate([{ clipPath: circle(0, pt.x, pt.y) }, { clipPath: circle(reach(pt), pt.x, pt.y) }],
        { duration: SWAP_IN_MS, easing: EASE_OPEN });
      for (const a of box.getAnimations()) if (a !== grow) a.cancel();
      await grow.finished.catch(() => {});
      if (!stillOpen('swap')) return;
    }
    busy = false;
    afterBusy();
  }

  // A close asked for during a swap, or another project asked for by the history.
  function afterBusy() {
    if (closeAfterSwap) { closeAfterSwap = false; queued = null; requestClose(); return; }
    const q = queued;
    queued = null;
    if (q && q.p !== current) swapTo(q.p, q.at);
  }

  // Close by going back when this page added the history entry, so Back and Close agree.
  function requestClose() {
    if (!dialog.open || closing || leaving) return;
    if (busy === 'swap') { closeAfterSwap = true; return; }
    if (ours()) { leaving = true; history.back(); return; }
    clearHash();
    finishClose();
  }

  // Shrink back onto the bubble that opened it, else onto whatever was clicked.
  function closeTarget() {
    const bubble = field?.pointFor(current.slug);
    if (bubble && opener?.classList?.contains('bubble-label')) return bubble;
    return pointOf(opener) ?? bubble ?? middle();
  }

  async function finishClose() {
    if (!dialog.open || closing) return;
    closing = true;
    leaving = false;
    field?.resume();
    const to = closeTarget();
    if (!reduced) {
      // Start from wherever the opening circle has got to, so an early Esc or Back
      // reverses it instead of jumping to full size first.
      const now = getComputedStyle(dialog).clipPath;
      const from = origin ?? middle();
      const start = now.startsWith('circle(') ? now : circle(reach(from), from.x, from.y);
      for (const a of dialog.getAnimations()) a.cancel();
      await dialog.animate([{ clipPath: start }, { clipPath: circle(0, to.x, to.y) }],
        { duration: CLOSE_MS, easing: EASE_CLOSE, fill: 'forwards' }).finished.catch(() => {});
    }
    dialog.close();
  }

  // Runs however the dialog closed, including the browser closing it on its own.
  dialog.addEventListener('close', () => {
    for (const a of dialog.getAnimations()) a.cancel();
    for (const a of box.getAnimations()) a.cancel();
    dialog.classList.remove('play');
    document.documentElement.classList.remove('dlg-open');
    if (HASH.test(location.hash)) clearHash();
    closing = false;
    leaving = false;
    busy = false;
    closeAfterSwap = false;
    queued = null;
    field?.resume();
    field?.restore();
    const back = opener;
    opener = null;
    current = null;
    if (back?.isConnected) back.focus({ preventScroll: true });
  });

  dialog.addEventListener('cancel', e => { e.preventDefault(); requestClose(); });
  dialog.querySelector('.dlg-close').addEventListener('click', requestClose);
  for (const btn of [prev, next]) {
    btn.addEventListener('click', e => swapTo(bySlug.get(btn.dataset.slug), eventPoint(e, btn)));
  }

  window.addEventListener('popstate', () => {
    leaving = false;
    const slug = HASH.exec(location.hash)?.[1];
    if (slug && bySlug.has(slug)) {
      // swapTo queues it while a swap is under way (current still names the old project
      // then) and ignores the project already showing.
      if (!dialog.open) open(slug, { fromHistory: true });
      else swapTo(bySlug.get(slug));
    } else if (dialog.open) {
      finishClose();
    }
  });

  return {
    open,
    eventPoint,
    initialSlug() {
      const slug = HASH.exec(location.hash)?.[1];
      return slug && bySlug.has(slug) ? slug : null;
    },
  };
}
