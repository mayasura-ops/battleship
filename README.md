# Battleship

A minimal, web-based version of the classic Battleship board game.

**Status:** v1 (Sprints 0–5) plus post-v1 features delivered — online
multiplayer over a local server (room codes, seat-token rejoin), offline
resume, quick-fleet and extra-shot variants, optional synthesized sounds,
and PWA install/offline support. See the [Sprint Plan](docs/SPRINT.md).

## Overview

Players place a fleet of five ships on a hidden 10×10 grid, then take
alternating shots at their opponent's grid, calling coordinates until the
opponent's entire fleet is sunk.

Game modes and features:

- **Player vs AI** — Easy, Medium, and Hard computer opponent
- **Local 2-player** — pass-and-play on one device, with a privacy screen
  between placements and turns
- **Online multiplayer (local server)** — create a room, share the
  6-character code, and play over Socket.IO with an authoritative server:
  host-set rules, personalized fog-of-war views, rematch votes, and
  seat-token rejoin with a 10-minute disconnect grace. *Online play needs
  `npm run serve`* (static hosting such as GitHub Pages is offline-only).
- **Salvo mode (optional)** — Home toggle: fire one shot per your own ship
  still afloat (up to 5) per turn; mark targets, then fire. Persisted.
- **Quick fleet (optional)** — Battleship 4 + Cruiser 3 + Destroyer 2
  instead of the classic five. Persisted.
- **Extra shot on hit (optional)** — Classic only: a hit/sunk keeps your
  turn. Disabled while Salvo is on (Salvo overrides). Persisted.
- **Resume** — offline games autosave on this device; Home offers a
  "Resume game" card after a reload.
- **Sounds (optional, off by default)** — synthesized Web Audio cues for
  firing, hits, misses, sinking, wins and placement. Persisted.
- **PWA** — installable, with an offline shell: vs-AI, local and resumed
  games work offline; online play shows a server-unreachable message.
- **Stop & exit** — confirm-guarded exit to Home during placement/battle/
  privacy; optional local server shutdown via `npm run serve`

### Era themes

The Home screen offers five visual themes: **Classic** (the original look and
names), **Ancient**, **Medieval**, **WWII**, and **Modern**. Each era gives the
five ships period-appropriate display names (e.g. Quinquereme, Carrack,
Supercarrier), its own palette and system-font headings, and self-hosted
stock ship illustrations on the boards (with built-in SVG silhouettes, then
plain cells, as fallbacks; credited in [ATTRIBUTION.md](ATTRIBUTION.md)).
Ship ids, lengths, rules and AI are
identical in every theme — themes are cosmetic. A theme is chosen once on the
Home screen, lasts through the whole match and rematch, and is never saved
between visits (the picker always reopens on Classic).

## Confirmed Design Decisions

These were decided during planning and are treated as fixed for v1:

| # | Decision | Choice |
|---|---|---|
| 1 | Extra turn on hit? | **No by default** — turn passes after every shot (classic rules). (Opt-in extra-shot toggle for Classic only; Salvo overrides it.) |
| 2 | Touching ships allowed? | **Yes** — ships may be adjacent, including diagonally |
| 3 | Fleet | **Classic 5 ships by default** — Carrier 5, Battleship 4, Cruiser 3, Submarine 3, Destroyer 2. (Opt-in quick fleet: Battleship 4, Cruiser 3, Destroyer 2.) |
| 4 | Hard AI in v1? | **Yes** — probability-density AI included in v1 |
| 5 | Player names | **Free text** — entered by players (local 2P); sensible defaults if blank |

Full rules: [docs/GAME_RULES.md](docs/GAME_RULES.md)

## Tech Stack

| Layer | Choice |
|---|---|
| Frontend | React + Vite + TypeScript |
| Styling | Plain CSS (minimal, no framework) |
| State | `useReducer` + Context; settings and a versioned resume snapshot persist in `localStorage` (theme never persists) |
| Backend / database | Socket.IO authoritative room server (`server.mjs` + `dist-server/` room service, `npm run serve`, loopback/LAN); no database — rooms are in-memory |
| Tests | Vitest + Testing Library (unit/component, room-service and Socket.IO integration), Playwright (end-to-end, incl. two-client online and offline/PWA specs) |
| Deploy | Static build (`dist/`) to any static host = offline modes only; `npm run serve` = online-capable local server |

Rationale and alternatives considered: [docs/TECH_STACK.md](docs/TECH_STACK.md)

## Documentation

- [Product & Technical Plan](docs/PLAN.md) — features, screens, architecture, delivery steps
- [Game Rules](docs/GAME_RULES.md) — normative ruleset for v1
- [Sprint Plan](docs/SPRINT.md) — sprints, backlog, acceptance criteria
- [Tech Stack & Decisions](docs/TECH_STACK.md) — stack rationale (ADRs), project structure, online architecture
- [Ship illustration credits](ATTRIBUTION.md) — stock artwork sources and licences

## Project Structure

```text
Battleship/
  README.md
  ATTRIBUTION.md
  docs/
    PLAN.md
    GAME_RULES.md
    SPRINT.md
    TECH_STACK.md
  index.html
  package.json          (scripts: dev / build / build:server / serve / test / test:e2e / typecheck)
  server.mjs            static server + Socket.IO online rooms (npm run serve)
  tsconfig.server.json  shared-core server build -> dist-server/
  public/               PWA manifest, service worker, icons
  scripts/              build helpers
  src/
    game/               pure rules engine (no React) + types + turn rules
    ai/                 Easy / Medium / Hard shot selection
    assets/ships/       self-hosted ship illustrations
    audio/              synthesized Web Audio sound cues
    components/         Board, ShipSilhouette, FleetPanel, screens
    online/             Socket.IO protocol types + lazy client
    server/             authoritative room service (server-side only)
    state/              useReducer game state + resume snapshot
    themes/             era themes, ship-name mapping, palettes
    App.tsx
  tests/
    unit/               engine + AI + room/socket/resume/sound tests (Vitest)
    e2e/                full-game, online two-client, offline/PWA tests (Playwright)
```

## Running the Game

```bash
npm install
npm run dev        # local development (Vite; offline modes only)
npm test           # unit/component/room/socket tests (Vitest)
npm run test:e2e   # end-to-end tests (Playwright; needs `npx playwright install chromium` once)
npm run typecheck  # strict TypeScript check
npm run build      # production build to dist/ (deploy dist/ to any static host)
npm run build:server # shared engine + room service to dist-server/ (part of serve)
npm run serve      # build + build:server + local server — enables Home server-shutdown AND online play
npm run preview    # serve dist/ statically (no online play)
```

Online play is only available when the game is served by the Node server
(`npm run serve`; set `HOST` to bind LAN, `PORT` defaults to 4173) — GitHub
Pages and other static hosting offer vs-AI/local/resume only. The PWA is
installable from a production build and its offline shell keeps vs-AI,
local and resumed games playable without a network.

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
| Post-v1 | Era themes + stock ship artwork, Salvo mode, shot-history panel, Stop & Exit/local server | ✅ Done |
| Post-v1 | Online multiplayer (Socket.IO rooms, seat-token rejoin, 10-min grace), offline resume, quick fleet, extra-shot-on-hit, synthesized sounds, PWA install/offline | ✅ Done |

Explicitly deferred: accounts/leaderboards/chat and public backend hosting
(local/LAN server for now). See [docs/SPRINT.md](docs/SPRINT.md) for tasks
and acceptance criteria.
