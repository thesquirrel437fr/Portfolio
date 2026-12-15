# Caleb Howell, portfolio

**https://calebhowell.org/**

One page in plain HTML, CSS and JavaScript modules: no framework, no build step, no libraries. The projects float in the hero as soap bubbles in a small physics simulation. Drag one, throw it, or click it: it pops, and the project opens as a circle growing from the pop. Each project has an animated figure drawn from its real details.

## Projects

| Group | Project | Link |
|-------|---------|------|
| Pentesting | AI pentest agent | |
| Pentesting | MCP server scanner | github.com/thesquirrel437fr/mcp-security-audit |
| Pentesting | Earthshaker Security | earthshakersecurity.com |
| AI | Agent fleet | |
| AI | AI-run web filter | |
| AI | ShortForm Engine | |
| AI | Home lab | |
| Defense | Incident analysis | `reports/incident-analysis.pdf` |
| Defense | Risk management report | `reports/health-network-risk-report.pdf` |
| Defense | School network dashboard | |
| Other projects | Trading scanner | |
| Other projects | WallaWallaCaf | wallawallacaf.tech |
| Other projects | Rubik's cube solver | |
| Other projects | Choice Engine | |

The first three groups float in the hero as bubbles. The group marked `data-bubbles="no"` (Other projects) is only in the list, and its projects still open in the dialog.

## Structure

```
index.html            the page; each project is an <article> in #work
css/site.css          layout, type, the figure animations, spring easings
js/main.js            wires the parts together
js/physics.js         the bubble simulation, no DOM (unit tested)
js/draw.js            draws bubbles, shared walls and droplets on a canvas
js/field.js           the hero: layout, labels, pointer input, blowing the bubbles in
js/names.js           where each bubble's name sits, clear of shared walls (unit tested)
js/overlay.js         the project dialog: open and close, #p/<slug> links, history, focus
js/figures.js         one animated SVG figure per project
js/wand.js            Contact: press and hold to blow a bubble
tests/                node --test suite for physics.js and names.js
reports/              the PDFs the reports link to
```

The `<article>`s are the single source of truth. Without JavaScript they are the whole page, a plain list of projects. With it, `main.js` builds the bubbles from them and the dialog shows the same article.

## How the bubbles move

- Each bubble wobbles in its n=2 and n=3 shape modes at the Rayleigh–Lamb frequency, ω ∝ √((n−1)(n+1)(n+2)) · R^−1.5, so small bubbles wobble faster.
- Bubbles that touch stick at Plateau's rest distance, d² = R1² − R1·R2 + R2². They share a wall of radius R1·R2 / |R2 − R1|: flat between equal bubbles, bulging into the larger one. Where three meet, the walls end at one point (the radical centre).
- Contacts push back with a Hertz-like force (overlap^1.5) and flatten the bubbles. The air is a slowly changing flow field that drags them along. Buoyancy scales with radius^0.68, an idea from [Translucidity](https://github.com/Johnafriedman/translucidity), re-implemented here.
- The pointer stirs the air. Scrolling sloshes the field. A pop opens a hole at the pointer, throws droplets along the rim and shoves the neighbours.
- The simulation steps at a fixed 120 Hz, pauses off-screen and in hidden tabs, and is seeded, so the tests are repeatable.
- Each bubble has a home spot. Best-candidate sampling spreads the spots out, and they only go where a bubble blown in from the bottom right can reach.

## Motion and access

- With `prefers-reduced-motion`, nothing animates. The bubbles sit still in clusters, projects open at once, and figures show their final state.
- Every bubble is a real `<button>`: Tab moves through them and Enter opens one. Esc, the Close button and browser Back all close the dialog and return focus.
- "See everything as a list" jumps to all the projects as plain text.

## Development

Serve the folder with any static server, for example:

```
python -m http.server 8137 --bind 127.0.0.1
```

Run the tests with Node (no dependencies):

```
npm test
npm run coverage
```

## Deploy

The Cloudflare Pages project `caleb-portfolio` is not connected to Git, so pushing to GitHub does not deploy. Deploy by direct upload from a folder holding only the site files: `index.html`, `css/`, `js/` and `reports/`.

```
wrangler pages deploy <that folder> --project-name caleb-portfolio --branch restyle   # preview URL
wrangler pages deploy <that folder> --project-name caleb-portfolio --branch main      # calebhowell.org
```

Pages answers unknown paths with `index.html`, so after a deploy check that `/css/site.css` and `/js/main.js` come back as CSS and JavaScript, not HTML.

## Contact

Caleb Howell: [LinkedIn](https://www.linkedin.com/in/caleb-howell-28979540a/) | [GitHub](https://github.com/thesquirrel437fr)
