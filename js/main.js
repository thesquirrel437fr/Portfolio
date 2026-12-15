// Wires the page together. Without this file the page is still complete: the
// project list in #work is the content, and the bubbles are a way into it.
import { createField } from './field.js';
import { createOverlay } from './overlay.js';
import { createWand } from './wand.js';

const root = document.documentElement;
const reduced = !root.classList.contains('motion');
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
// Motion is chosen once, at load (the script in the head of index.html). If the
// setting changes while the page is open, load it again under the new setting.
matchMedia('(prefers-reduced-motion: reduce)').addEventListener?.('change', () => location.reload());

function readProjects() {
  return [...document.querySelectorAll('#work article[data-slug]')].map(el => ({
    slug: el.dataset.slug,
    short: el.dataset.short || el.querySelector('h4').textContent.trim(),
    teaser: el.dataset.teaser || '',
    weight: Number(el.dataset.weight) || 1.5,
    group: el.dataset.group || null,
    title: el.querySelector('h4').textContent.trim(),
    // A group marked data-bubbles="no" is in the list and the dialog, but not in the field.
    bubble: !el.closest('[data-bubbles="no"]'),
    el,
  }));
}

// Each title in the list opens its project in the same dialog as the bubbles.
function linkTitles(projects, overlay) {
  for (const p of projects) {
    const a = document.createElement('a');
    a.className = 'open';
    a.href = `#p/${p.slug}`;
    a.textContent = p.title;
    a.setAttribute('aria-haspopup', 'dialog');
    p.el.querySelector('h4').replaceChildren(a);
    a.addEventListener('click', e => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      overlay.open(p.slug, { at: overlay.eventPoint(e, a), from: a });
    });
  }
}

// The name inflates once its font is in, so it never swaps fonts mid-animation.
async function fontsIn() {
  if (!document.fonts?.load) return;
  const faces = Promise.all([document.fonts.load('720 1em Tektur'), document.fonts.load('400 1em "Atkinson Hyperlegible Next"')]);
  await Promise.race([faces.catch(() => {}), wait(1600)]);
}

async function main() {
  const projects = readProjects();
  const hero = document.querySelector('.hero');
  const dialog = document.getElementById('project');
  if (!projects.length || !dialog?.showModal) return;

  let overlay = null;
  const canDraw = Boolean(document.createElement('canvas').getContext?.('2d'));
  const floating = projects.filter(p => p.bubble);
  const field = hero && canDraw && floating.length
    ? createField({ hero, projects: floating, reduced, onOpen: (p, at, from) => overlay?.open(p.slug, { at, from }) })
    : null;
  overlay = createOverlay({ dialog, projects, reduced, field });
  linkTitles(projects, overlay);

  const wand = document.querySelector('.wand'), air = document.querySelector('.wand-air');
  if (wand && air && canDraw && !reduced) createWand(wand, air);

  const linked = overlay.initialSlug();
  if (linked) overlay.open(linked, { fromHistory: true });

  await fontsIn();
  root.classList.add('ready');
  if (!field) return;
  // The name's spring is within 3% of its final width after 0.65 s; the rest of
  // its settling is covered by the obstacles being measured live.
  if (!reduced) await wait(650);
  // Measure again now the name is (nearly) at its full width, then blow the bubbles in.
  field.relayout();
  field.start();
  // A slow connection can bring a font in after the wait above; measure the names again then.
  if (document.fonts?.status === 'loading') document.fonts.ready.then(() => field.refit());
}

main().catch(err => {
  // The list in #work still works without the field; report the fault for debugging.
  console.error('calebhowell.org: interactive layer failed', err);
  root.classList.add('ready');
});
