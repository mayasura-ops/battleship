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
| State management | React `useReducer` + Context, in-memory |
| Routing | None in v1 — screen state machine inside the app state |
| Backend / database | None in v1 |
| Persistence | `localStorage` (settings/names only) |
| Unit/component tests | Vitest + Testing Library |
| End-to-end tests | Playwright |
| Hosting | Any static host serving `dist/` (Vercel, Netlify, GitHub Pages) |
| Runtime requirement | Modern evergreen browser; Node LTS for development |

## ADR-001: React + Vite + TypeScript web app

Context: The UI is a stateful grid (two 10×10 boards, fleet panels, log)
with frequent small re-renders per shot — well suited to a component SPA.

Decision: React with Vite and TypeScript.

Consequences:

- Static bundles are cheap to host; no server needed for either v1 mode.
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

Consequence: v1 is a static site. If online play is approved for v2, see
[Future online architecture](#future-online-architecture-v2) — the engine
was designed to move server-side unchanged.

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
  tests/
    unit/                    engine + AI specs (or colocated *.test.ts)
    e2e/                     Playwright flows
```

## Scripts

All scripts below are implemented in `package.json` (v1 complete):
`test`/`test:watch`/`typecheck` from Sprint 1, `dev`/`build`/`preview`
from Sprint 2, and `test:e2e` from Sprint 5:

```bash
npm install
npm run dev        # Vite dev server
npm test           # Vitest (unit/component)
npm run test:e2e   # Playwright (Sprint 5)
npm run build      # production bundle to dist/
npm run preview    # serve the production bundle locally
```

## Performance Notes

- Hard AI enumerates placements for ≤5 ships on a 10×10 board: hundreds of
  candidates, completed in well under 10 ms; the perceived delay is the
  deliberate ~700 ms display pause, not computation.
- Re-renders are confined to board panels on state change; no virtualisation
  or memoisation heroics are needed at 100 cells.

## Future Online Architecture (v2)

If online multiplayer is approved, without changing gameplay code:

1. Extract `src/game/` + `src/ai/` into a shared package imported by both
   client and server.
2. Add a Node service (e.g. Fastify + Socket.IO/WebSocket) holding room
   state: the server keeps **both true boards**, accepts shot intents,
   runs `applyShot`, and broadcasts only each player's knowledge view and
   public events. Clients never receive enemy ship positions.
3. Room codes (4–6 chars) replace pass-and-play; the PrivacyGate screen is
   dropped, Home gains "Create room / Join room".

This is deliberately *not* built in v1: it is the largest cost item in any
roadmap and neither v1 mode needs it.

## Local server & shutdown (npm run serve)

`npm run serve` runs dependency-free `server.mjs` (Node built-ins only):
serves `dist/` on loopback (PORT env, default 4173; fails clearly if `dist/`
is missing), exposes `GET /__battleship/config` returning
`{shutdownAvailable:true}` and guarded `POST /__battleship/shutdown`.
Shutdown requires a loopback Host plus custom header
`x-battleship-shutdown: 1`; no CORS headers are sent, so cross-origin browser
calls fail preflight. The Home "Stop & exit server" button appears only after
the config endpoint confirms availability (hidden under Vite dev/preview and
static hosting) and requires confirmation. Production/static hosting is never
affected. The server is a static file server only, not an authoritative
referee.

Ship artwork: transparent raster illustrations (self-hosted, alpha preserved)
with per-slot fallback to built-in SVG silhouettes then Classic plain cells;
natural colour, with grayscale/translucency filters only for sunk/ghost
states. Credits single-source in `src/themes/shipArtwork.ts` (CREDITS),
mirrored in ATTRIBUTION.md and the in-app Credits dialog.
