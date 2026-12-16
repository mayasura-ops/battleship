# Battleship

A small Battleship game for the browser. Written with React and
TypeScript, no backend needed for the offline modes.

Live version: <https://mayasura-ops.github.io/battleship/> (offline modes
only there — see "Online play" below).

## What you can do

- **Vs the computer** on Easy, Medium, or Hard.
- **Two players on one device** (pass-and-play). There's a privacy screen
  between placements and turns so the other player can't see your board.
- **Online against another person**, if you run the local server (below).
  One player creates a room, gets a 6-character code, the other joins with
  it. Names are just whatever you type in — no accounts.
- A few optional rules on the home screen:
  - *Salvo* — you get one shot per ship you still have afloat (up to 5).
    You mark all the targets first, then fire.
  - *Quick fleet* — 3 ships (Battleship 4, Cruiser 3, Destroyer 2) instead
    of the usual 5, for shorter games.
  - *Extra shot on hit* — in classic play, a hit keeps your turn instead of
    passing it. It does nothing while Salvo is on (Salvo already gives you
    several shots), and the home screen disables it in that case.
- **Era themes** — Classic, Ancient, Medieval, WWII, and Modern. They only
  change ship names, colours, and pictures; lengths and rules are the same.
  Theme is cosmetic, so it's deliberately not saved — the picker always
  starts back on Classic next visit.
- Sounds, if you turn them on. Off by default. They're made with Web Audio
  in code (`src/audio/soundEngine.ts`), no audio files.
- **Resume.** Offline games save themselves to `localStorage` as you play.
  Reload the page and the home screen offers to pick the game back up
  (in 2-player games it comes back on the privacy screen, not on a board).

The classic rules are still the default: 10×10 board, Carrier 5,
Battleship 4, Cruiser 3, Submarine 3, Destroyer 2, turn passes after every
shot, ships may touch. Full rules are in
[docs/GAME_RULES.md](docs/GAME_RULES.md).

### Online play

Online needs the Node server, so the hosted copy above can't do it:

```bash
npm run serve   # builds the app + server code, then serves on http://127.0.0.1:4173
```

The host picks the rule toggles (Salvo / quick fleet / extra shot) when
creating the room; the guest can't change them. Each player keeps their
own era theme, since that's just how their screen looks.

The server is the referee: both fleets live on it, and it only ever sends
each player their own board plus what they've already shot at. If someone
disconnects mid-game, the server holds their seat for 10 minutes in case
they reload or reconnect; after that it's a forfeit. Rooms are kept in
memory only, so restarting the server ends any games in progress.

`HOST` and `PORT` environment variables change where the server binds
(default `127.0.0.1:4173`; set `HOST=0.0.0.0` to reach it from other
devices on your network).

It's also a PWA: install it from a production build and it keeps working
offline (vs-computer, local 2-player, and resumed games). Online play
obviously still needs the server reachable.

## Running it

```bash
npm install
npm run dev          # Vite dev server — offline modes only
npm run serve        # production build + local server (online play, Stop & exit shutdown button)
npm run preview      # serve the build statically, no online play
```

```bash
npm test             # Vitest unit/component tests
npm run test:e2e     # Playwright end-to-end (one-off: npx playwright install chromium)
npm run typecheck    # tsc --noEmit
npm run build        # client -> dist/
npm run build:server # shared engine + room service -> dist-server/ (npm run serve does this for you)
```

## How it's put together

React + Vite + TypeScript, plain CSS (no component library). Game state
is a `useReducer` in `src/state/gameState.ts`; settings and the resume
snapshot go to `localStorage`, everything else is in memory. The rules
engine in `src/game/` has no React in it, which is what lets the same code
run on the server for online games (`src/server/rooms.ts`, compiled to
`dist-server/` by `build:server`). The client only loads Socket.IO when
you actually pick online play, so the offline bundle stays lean.

Ships in the non-Classic themes use stock illustrations, self-hosted
under `src/assets/ships/` — sources and licences are in
[ATTRIBUTION.md](ATTRIBUTION.md) (there's also a credits button in the
app footer). SVG silhouettes and plain cells are the fallbacks when a
picture is missing.

```text
src/
  game/        rules engine, placement, turn rules (shared client + server)
  ai/          Easy / Medium / Hard shot selection
  server/      room service — runs only on the server
  online/      socket protocol types + client wrapper
  state/       reducer, settings, resume snapshot
  components/  boards, panels, screens
  themes/      era names, colours, artwork lookup
  audio/       synthesized sound cues
  assets/ships/  ship illustrations
server.mjs     static file server + Socket.IO rooms + guarded shutdown endpoint
public/        PWA manifest, service worker, icons
tests/         unit/ (Vitest) and e2e/ (Playwright)
docs/          longer write-ups, see below
```

## Docs

- [docs/PLAN.md](docs/PLAN.md) — the original plan: modes, screens, how
  the pieces fit together, delivery steps.
- [docs/GAME_RULES.md](docs/GAME_RULES.md) — the ruleset, including the
  variants.
- [docs/SPRINT.md](docs/SPRINT.md) — sprint breakdown, backlog, and what
  "done" meant for each one.
- [docs/TECH_STACK.md](docs/TECH_STACK.md) — why this stack, and how the
  online server is wired up.
- [ATTRIBUTION.md](ATTRIBUTION.md) — where the ship pictures came from.

## Where things stand

Sprints 0–5 (engine, placement, vs-AI on all difficulties, local
2-player, tests, responsive/a11y pass, deploy) are done, along with the
later additions listed at the top: era themes, Salvo, Stop & Exit (with
the server shutdown button when running under `npm run serve`), online
rooms, resume, quick fleet, extra shot, sounds, and PWA support.

Not done, on purpose for now: accounts, leaderboards, and chat, and
hosting the online server anywhere public. The server code is portable
if that ever happens, but there's no database or account system to wire
it to. See the backlog in [docs/SPRINT.md](docs/SPRINT.md).
