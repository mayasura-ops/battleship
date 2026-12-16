# Battleship

A minimal, web-based version of the classic Battleship board game.

**Status:** v1 complete (Sprints 0–5) — engine, AI (Easy/Medium/Hard) and
React UI implemented and tested. See the [Sprint Plan](docs/SPRINT.md).

## Overview

Players place a fleet of five ships on a hidden 10×10 grid, then take
alternating shots at their opponent's grid, calling coordinates until the
opponent's entire fleet is sunk.

v1 game modes:

- **Player vs AI** — Easy, Medium, and Hard computer opponent
- **Local 2-player** — pass-and-play on one device, with a privacy screen
  between placements and turns
- **Salvo mode (optional)** — Home toggle: fire one shot per your own ship
  still afloat (up to 5) per turn; mark targets, then fire. Persisted.
- **Stop & exit** — confirm-guarded exit to Home during placement/battle/
  privacy; optional local server shutdown via `npm run serve`

Online multiplayer is planned as a possible v2 (see
[Plan — Future Work](docs/PLAN.md#10-future-work-v2-candidates)).

### Era themes

The Home screen offers five visual themes: **Classic** (the original look and
names), **Ancient**, **Medieval**, **WWII**, and **Modern**. Each era gives the
five ships period-appropriate display names (e.g. Quinquereme, Carrack,
Supercarrier), its own palette and system-font headings, and hand-coded inline
SVG ship silhouettes on the boards. Ship ids, lengths, rules and AI are
identical in every theme — themes are cosmetic. A theme is chosen once on the
Home screen, lasts through the whole match and rematch, and is never saved
between visits (the picker always reopens on Classic).

## Confirmed Design Decisions

These were decided during planning and are treated as fixed for v1:

| # | Decision | Choice |
|---|---|---|
| 1 | Extra turn on hit? | **No** — turn passes after every shot (classic rules) |
| 2 | Touching ships allowed? | **Yes** — ships may be adjacent, including diagonally |
| 3 | Fleet | **Classic 5 ships** — Carrier 5, Battleship 4, Cruiser 3, Submarine 3, Destroyer 2 |
| 4 | Hard AI in v1? | **Yes** — probability-density AI included in v1 |
| 5 | Player names | **Free text** — entered by players (local 2P); sensible defaults if blank |

Full rules: [docs/GAME_RULES.md](docs/GAME_RULES.md)

## Planned Tech Stack

| Layer | Choice |
|---|---|
| Frontend | React + Vite + TypeScript |
| Styling | Plain CSS (minimal, no framework) |
| State | `useReducer` + Context (in-memory only) |
| Backend / database | None for gameplay — static site; optional dependency-free local server (`server.mjs`, `npm run serve`) serves `dist/` on loopback |
| Tests | Vitest + Testing Library (unit), Playwright (end-to-end) |
| Deploy | Static build (`dist/`) to any static host |

Rationale and alternatives considered: [docs/TECH_STACK.md](docs/TECH_STACK.md)

## Documentation

- [Product & Technical Plan](docs/PLAN.md) — features, screens, architecture, delivery steps
- [Game Rules](docs/GAME_RULES.md) — normative ruleset for v1
- [Sprint Plan](docs/SPRINT.md) — sprints, backlog, acceptance criteria
- [Tech Stack & Decisions](docs/TECH_STACK.md) — stack rationale (ADRs), project structure, future online path

## Planned Project Structure

```text
Battleship/
  README.md
  docs/
    PLAN.md
    GAME_RULES.md
    SPRINT.md
    TECH_STACK.md
  index.html            (added in Sprint 2)
  package.json          (scripts: dev / build / test / test:e2e / typecheck)
  src/
    game/               pure rules engine (no React) + types
    ai/                 Easy / Medium / Hard shot selection
    components/         Board, ShipSilhouette, FleetPanel, screens
    state/              useReducer game state
    themes/             era themes, ship-name mapping, palettes
    App.tsx
  tests/
    unit/               engine + AI tests (Vitest)
    e2e/                full-game smoke tests (Playwright)
```

## Running the Game

```bash
npm install
npm run dev        # local development (Vite)
npm test           # unit/component tests (Vitest)
npm run test:e2e   # end-to-end tests (Playwright; needs `npx playwright install chromium` once)
npm run typecheck  # strict TypeScript check
npm run build      # production build to dist/ (deploy dist/ to any static host)
npm run serve      # standalone local server (dist/, loopback) — enables Home server-shutdown button
```

Ship illustration credits: see ATTRIBUTION.md and the in-app footer Image credits dialog.

## Roadmap Summary

| Sprint | Goal | Status |
|---|---|---|
| 0 | Planning & documentation | ✅ Done |
| 1 | Pure game engine + unit tests | ✅ Done |
| 2 | Placement UI + playable vs AI (Easy) | ✅ Done |
| 3 | Local 2-player, names, privacy screen, Medium AI | ✅ Done |
| 4 | Hard AI, stats, event log, polish | ✅ Done |
| 5 | Hardening: e2e tests, accessibility, responsive, deploy | ✅ Done |

See [docs/SPRINT.md](docs/SPRINT.md) for tasks and acceptance criteria.
