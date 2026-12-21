# Tight Margins

Collaboration rules for Claude, Muse, and Gamer: [`COLLAB.md`](COLLAB.md).

Two football games on one historical dataset (12,581 players, 55,877 player-seasons), running entirely in the browser. No server. Saves live on the player's own device.

1. **Tight Margins** the sealed-card duel. Classic or One-a-Season, 7-a-side or 11-a-side, five league packs, five era packs.
2. **The Long Haul** a manager career of up to 25 seasons across ten divisions.

## Develop

    npm install
    npm run dev          # local dev server
    npm run typecheck
    npm run build        # output in dist/

## Test rigs (headless, no browser)

    npm run rig:manager
    npm run rig:duel -- classic 7 300
    npm run rig:playthrough -- 360

## Deploy

Pushing to `main` builds and publishes to GitHub Pages through `.github/workflows/deploy.yml`.
One-time setup: repo Settings, Pages, Source set to **GitHub Actions**.

## Docs

`README-HANDOFF.md` (architecture and rules, written for the original hosted build), `DATA-PLAN.md` (data sources), `PLAYTHROUGH-REPORT.md`, `docs/` (design proposals), `sandbox/` (small engine prototype).
