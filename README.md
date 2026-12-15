# Caleb — Portfolio

**https://calebhowell.org/**

Single-page portfolio built with vanilla HTML, CSS, and JavaScript. Orbital ring project display, dark theme, custom canvas background animation per project.

## Projects

| # | Project | Category |
|---|---------|----------|
| 01 | Incident Analysis | Forensics / Log Analysis |
| 02 | Risk Management Report | Risk / Compliance (HIPAA, GDPR, NIS2) |
| 03 | Earthshaker Security | Security Consultancy Site / Web App |
| 04 | Agent Fleet | Autonomous Multi-Agent Orchestration |
| 05 | Choice Engine | C++ / Game Dev |
| 06 | Home Lab | Multi-OS Always-On Lab |
| 07 | Rubik's Cube Solver | Computer Vision / Robotics |
| 08 | ShortForm Engine | Local AI / Video Pipeline |
| 09 | Trading Scanner | Quant / Algo Research |
| 10 | School Network Ops | Network Monitoring / Dashboards |
| 11 | AI Filter Engine | AI-Driven Content Filtering |
| 12 | WallaWallaCaf | Web App / Consumer Product |

## Tech

- HTML, CSS, vanilla JS
- Canvas 2D (per-project background animations)
- Fraunces + JetBrains Mono (Google Fonts)
- Hosted on Cloudflare Pages (project `caleb-portfolio`), custom domain calebhowell.org

## Structure

```
├── index.html      # Everything — markup, styles, scripts, project data
└── reports/        # Linked PDFs (incident analysis, risk management report)
```

## Development

Edit `index.html` directly. Project data lives in the `PROJECTS` array near the top of the script block; each project names its background animation in `bg` (the `drawXxx()` functions); orbital tweaks are in `TWEAK_DEFAULTS`.

## Deploy

The Pages project is not connected to Git, so pushing to GitHub does not deploy. Deploy by direct upload, sending only the site files:

```
wrangler pages deploy <folder with index.html + reports/> --project-name caleb-portfolio --branch main
```

## Contact

Caleb Howell — [LinkedIn](https://www.linkedin.com/in/caleb-howell-28979540a/) | [GitHub](https://github.com/thesquirrel437fr)
