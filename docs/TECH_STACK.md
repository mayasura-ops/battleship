# Battleship — Tech Stack & Architecture Decisions

Stack choices recorded as Architecture Decision Records (ADRs). The stack
was selected for the confirmed v1 scope: **web app, Player vs AI + Local
2-player on one device, minimal/plain styling, classic rules, Hard AI.**

## Summary

| Layer | Choice |
|---|---|
| Language | TypeScript |
| UI framework | React (latest stable) |
| Build/dev server | Vite |
| Styling | Plain CSS (global stylesheet + utility-free, component-named classes) |
| State management | React `useReducer` + Context; settings + versioned resume snapshot persist (theme never persists) |
| Routing | None in v1 — screen state machine inside the app state |
| Backend / database | Socket.IO authoritative room server (`server.mjs` + compiled `dist-server/` room service) for online play; no database (rooms are in-memory) |
| Persistence | `localStorage`: settings record (mode/difficulty/names/salvo/quick/extra-shot/sound; theme never persists) + versioned resume snapshot (`battleship-game-v1`) + online seat token |
| Unit/component tests | Vitest + Testing Library (incl. room-service and Socket.IO integration suites) |
| End-to-end tests | Playwright (incl. two-context online, offline resume/PWA specs) |
| Hosting | Static hosts serve offline modes only; online play needs `npm run serve` (local/LAN Node server) |
| Runtime requirement | Modern evergreen browser; Node LTS for development |

## ADR-001: React + Vite + TypeScript web app

Context: The UI is a stateful grid (two 10×10 boards, fleet panels, log)
with frequent small re-renders per shot — well suited to a component SPA.

Decision: React with Vite and TypeScript.

Consequences:

- Static bundles are cheap to host; no server is needed for the offline v1 modes.
- TypeScript catches board/coordinate mistakes at compile time; types are
  shared between the engine, AI, and UI.
- Vite gives near-instant dev reloads and a fast production build.

Alternatives considered: vanilla HTML/CSS/JS (fewer deps, but board state
and re-rendering logic get hand-rolled and error-prone); Python/server-side
rendering (adds a server for no v1 benefit); desktop/mobile native or Unity
(unneeded install/distribution cost for a browser game).

## ADR-002: No backend in v1

Both v1 modes run on a single device, so there is nothing for a server to
authoritatively do. A backend would add hosting, auth, and failure modes
with zero gameplay benefit.

Consequence: v1 is a static site. Online play has since landed as a local/LAN
Socket.IO server (see [Online architecture](#online-architecture-implemented)) —
the engine moved server-side unchanged, as designed. Static hosting (e.g.
GitHub Pages) still serves the offline modes only.

## ADR-003: Pure, framework-free game engine + fog of war by construction

Context: Rules correctness (placement legality, sunk/win detection, AI
legality) is the heart of the game and the easiest part to get subtly
wrong; hidden-information leaks are the worst possible bug.

Decision: All rules live in `src/game/` and `src/ai/` as pure functions over
plain TypeScript data — no React, no DOM. Each player state contains a true
board *and* a knowledge board (unknown/miss/hit/sunk per cell). The UI
renders the target grid exclusively from the shooter's knowledge board;
`applyShot` updates both boards and returns the shot result atomically.
Randomness is injected (seedable RNG) for reproducible tests.

Consequences: exhaustive unit tests without a browser; the same code can
become the authoritative referee in a future online server; local 2P
privacy is a UI concern only (which player's state is passed to the view).

## ADR-004: `useReducer` + Context for state; no router, no state library

The v1 state is one small game object plus a screen enum
(`home | placement | battle | gameover`, with an optional privacy gate).
Redux/Zustand and React Router would be ceremony without payoff at this
scale. A single reducer also makes turn alternation, shot resolution, and
phase transitions explicit and testable.

## ADR-005: Plain CSS, minimal/plain presentation

No CSS framework and no image assets. Boards are CSS grids; game state is
encoded by symbol + colour (hit `✕`, miss `·`, sunk outlined), satisfying
the minimal/plain brief and colour-blind accessibility (§8 of PLAN).

## ADR-006: Testing & deployment

- **Vitest + Testing Library** for engine, AI, and component tests.
- **Playwright** for a small number of full-game e2e flows (Sprint 5).
- **Deploy:** `npm run build` → `dist/`; host as static files. No environment
  variables or secrets in v1 (there is no backend to configure).

## Project Structure (target)

```text
Battleship/
  index.html
  package.json
  vite.config.ts
  tsconfig.json
  tsconfig.server.json        shared-core server build -> dist-server/
  server.mjs                  static server + Socket.IO rooms (npm run serve)
  public/                     PWA manifest, service worker, icons
  scripts/                    build helpers (server ESM import rewrite)
  src/
    main.tsx                 entry point
    App.tsx                  screen switch + providers
    game/
      types.ts               Coord, ShipDef, PlayerState, ShotResult, Difficulty
      constants.ts           board size, fleet definitions
      engine.ts              canPlace, placeShip, applyShot, remainingShips
      placement.ts           generateRandomFleet(rng)
      coords.ts              parseCoord / formatCoord
    ai/
      chooseShot.ts          Easy / Medium / Hard strategies
    state/
      gameReducer.ts         actions: start, place, randomize, fire, rematch…
      GameContext.tsx        provider + hook
    components/
      Board.tsx              renders a 10×10 grid (own or target view)
      Cell.tsx               button cell with state label
      FleetPanel.tsx         ship list with sunk state
      EventLog.tsx           aria-live log
      StatsPanel.tsx         shots/hits/accuracy/sunk
      screens/
        HomeScreen.tsx
        PlacementScreen.tsx
        BattleScreen.tsx
        PrivacyGate.tsx      local 2P handover
        GameOverScreen.tsx
        HowToPlayModal.tsx
    styles.css
    server/rooms.ts           transport-independent authoritative room service
    online/                   protocol types + lazy Socket.IO client
    audio/soundEngine.ts      synthesized Web Audio cues (no assets)
  tests/
    unit/                    engine + AI specs (or colocated *.test.ts)
    e2e/                     Playwright flows
```

## Scripts

All scripts below are implemented in `package.json`:
`test`/`test:watch`/`typecheck` from Sprint 1, `dev`/`build`/`preview`
from Sprint 2, `test:e2e` from Sprint 5, and `build:server`/`serve`
from the online-multiplayer work:

```bash
npm install
npm run dev          # Vite dev server (offline modes only)
npm test             # Vitest (unit/component + room/socket integration)
npm run test:e2e     # Playwright (fixture: build + build:server + serve)
npm run build        # production bundle to dist/
npm run build:server # shared engine + room service to dist-server/
npm run preview      # serve the production bundle locally (no online)
npm run serve        # build + build:server + node server.mjs (online-capable)
```

`PORT` (default 4173) and `HOST` (default `127.0.0.1`; set to a LAN address
to bind other devices) configure `server.mjs`.

## Performance Notes

- Hard AI enumerates placements for ≤5 ships on a 10×10 board: hundreds of
  candidates, completed in well under 10 ms; the perceived delay is the
  deliberate ~700 ms display pause, not computation.
- Re-renders are confined to board panels on state change; no virtualisation
  or memoisation heroics are needed at 100 cells.

## Online Architecture (implemented)

Online multiplayer shipped as a local/LAN server, without changing gameplay
code:

1. `src/game/` is compiled for the server by `tsconfig.server.json`
   (`npm run build:server` → `dist-server/`, plus a small script rewriting
   extensionless imports to Node-ESM `.js`). `server.mjs` imports the room
   service from there and degrades to static-only if the build is absent.
2. `src/server/rooms.ts` is a transport-independent authoritative service:
   it keeps **both true boards**, validates placement/shots through the pure
   engine, and uses the same shared turn-rules helper as the offline reducer
   (`src/game/turnRules.ts`) for Salvo quota / extra-shot decisions.
3. Socket.IO is attached to the same HTTP server. `snapshotFor` returns a
   **personalized** view per seat — own true board, opponent knowledge view,
   public log/stats/fleet-sunk state — never opponent afloat ship cells
   (sunk ships' cells become public). Salvo batches resolve at ~350 ms per
   shot, room locked meanwhile; a winning shot stops the queue.
4. Rooms: 6-character codes (unambiguous alphabet), capacity 2, anonymous
   display names (trimmed, 20 chars). The host sets shared rules
   (Salvo/quick/extra-shot); era theme stays per-client. Each seat gets a
   random token; the server stores only its SHA-256 hash and the client
   keeps the raw token in `localStorage` for rejoin. Disconnect starts a
   fixed **10-minute grace** timer (opponent sees a waiting state); expiry
   forfeits and deletes the room. Rooms are in-memory: a server restart
   loses them (acceptable for local/LAN scope).
5. The Socket.IO client is dynamically imported only when Online is chosen,
   so offline/static bundles stay lean. GitHub Pages (static-only) has no
   online play; the Home online entry explains that `npm run serve` is needed.

## Local server & shutdown (npm run serve)

`npm run serve` runs `npm run build && npm run build:server && node server.mjs`:
serves `dist/` (loopback by default; `HOST` env binds LAN; `PORT` default
4173; fails clearly if `dist/` is missing), exposes
`GET /__battleship/config` returning
`{shutdownAvailable:true, onlineAvailable:<bool>}` and guarded
`POST /__battleship/shutdown`.
Shutdown requires a loopback Host plus custom header
`x-battleship-shutdown: 1`; no CORS headers are sent, so cross-origin browser
calls fail preflight. The Home "Stop & exit server" button appears only after
the config endpoint confirms availability (hidden under Vite dev/preview and
static hosting) and requires confirmation. Production/static hosting is never
affected. With `dist-server/` built, the same server is also the
authoritative online referee.

## PWA & offline behaviour

`public/manifest.webmanifest` + icons + `public/sw.js` (versioned cache
`battleship-v1`): installable, cache-first static assets, network-first
navigations with cached-index fallback. Offline, vs-AI/local/resume work
fully; online actions fail soft with a server-unreachable message. The
service worker registers in production builds only. Bump the cache version
on release so a bad cache cannot strand users on old builds.

Ship artwork: transparent raster illustrations (self-hosted, alpha preserved)
with per-slot fallback to built-in SVG silhouettes then Classic plain cells;
natural colour, with grayscale/translucency filters only for sunk/ghost
states. Credits single-source in `src/themes/shipArtwork.ts` (CREDITS),
mirrored in ATTRIBUTION.md and the in-app Credits dialog.
