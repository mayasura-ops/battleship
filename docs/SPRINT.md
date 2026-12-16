# Battleship — Sprint Plan & Backlog

Sprints are short iterations (roughly 3–5 working days each; estimates are
relative story points, not calendar commitments). Work flows in dependency
order: engine first, then the smallest playable game, then features.

## Sprint Overview

| Sprint | Goal | Points | Status |
|---|---|---|---|
| 0 | Planning & documentation | 2 | ✅ Done |
| 1 | Pure game engine + AI strategies + unit tests | 8 | ✅ Done |
| 2 | Placement UI + playable game vs Easy AI | 13 | ✅ Done |
| 3 | Local 2-player (names, privacy) + Medium AI | 8 | ✅ Done |
| 4 | Hard AI + stats/event-log polish | 5 | ✅ Done |
| 5 | Hardening: e2e, accessibility, responsive, deploy | 5 | ✅ Done |
| 6 | Era themes with era ship names | 5 | ✅ Done |

## Sprint 0 — Planning & Documentation ✅

Deliverables (all in this repo):

- [x] `README.md` — overview, confirmed decisions, doc index
- [x] `docs/PLAN.md` — product/technical plan, screens, architecture
- [x] `docs/GAME_RULES.md` — normative v1 ruleset incl. confirmed decisions
- [x] `docs/SPRINT.md` — this file
- [x] `docs/TECH_STACK.md` — stack choices as ADRs

Exit criteria: design decisions 1–5 confirmed (no extra turn on hit; touching
allowed; classic 5-ship fleet; Hard AI in v1; free-text names). **Met.**

## Sprint 1 — Game Engine (no UI)

Goal: every rule in [GAME_RULES.md](GAME_RULES.md) implemented as pure,
tested TypeScript in `src/game/` and `src/ai/`, independent of React.

Stories / tasks:

- [x] Types & constants: board size, fleet definitions, `Coord`, ship/player
      state, shot results (see PLAN §7)
- [x] Coordinate parsing/formatting (`"B7"` ↔ `{col,row}`), bounds checks
- [x] `canPlace` / `placeShip`: in-bounds, no overlap, touching allowed
- [x] `generateRandomFleet(rng)`: always produces a legal fleet
- [x] `applyShot`: miss/hit/sunk/win resolution, duplicate-shot rejection,
      immutable updates, knowledge-view maintenance
- [x] AI: Easy (random), Medium (hunt/target), Hard (probability density) —
      spec in PLAN §6, all behind one `chooseShot(knowledge, difficulty, rng)`
- [x] Unit tests (Vitest) covering the acceptance criteria below — 42 tests passing

Acceptance criteria:

- Placement off-board or overlapping is rejected in tests; touching
  (incl. diagonal) accepted; random fleets valid for many seeds.
- Shooting a targeted cell errors; sinking the last ship returns `win`.
- AI never repeats a shot; Medium fires along a hit ship's axis; Hard
  completes seeded full games with every shot unique (≤100/player).
- Engine/AI modules import no React/DOM code (verifiable by inspection).

Definition of done: `npm test` green; no UI code required to exercise rules.

## Sprint 2 — Playable vs Easy AI (vertical slice)

Goal: scaffold the app and ship the smallest complete game loop:
home → placement → battle → game over → rematch, vs Easy AI only.

Stories / tasks:

- [x] Scaffold Vite + React + TypeScript app; plain-CSS setup
- [x] App state machine (`useReducer`): home / placement / battle / game-over
- [x] Home screen: mode placeholder (Vs AI), difficulty (Easy enabled),
      name input with defaults/truncation, How-to-Play modal
- [x] Placement screen: ship selection, validity preview, rotate (button +
      `R`), click/tap to place, Randomize, Undo, Clear, gated Start button
- [x] Battle screen: own board + target board, turn banner, click-to-fire,
      hit/miss/sunk marking, sunk reveal, ~700 ms AI turn delay
- [x] Game over screen: winner, Rematch, Menu
- [x] `localStorage` for mode/difficulty/names

Acceptance criteria:

- A complete game vs Easy AI can be played start to finish manually.
- Start Battle stays disabled until all 5 ships are placed; illegal
  placement previews are visible and placement is refused.
- Already-targeted cells cannot be fired at; turns strictly alternate
  (no extra turn on hit).
- Rematch resets the game with the same settings.

## Sprint 3 — Local 2-Player + Medium AI

Goal: add pass-and-play for two humans and the Medium AI.

Stories / tasks:

- [x] Local 2P on home screen: two free-text name inputs
- [x] Placement handover: P1 places → privacy screen → P2 places
- [x] Battle handover: privacy interstitial before each turn switch,
      naming the incoming player
- [x] Per-player board/knowledge isolation (engine already supports it;
      UI must render only the active player's perspective)
- [x] Medium AI selectable on home screen; hunt/target behaviour wired to
      the shot delay/turn flow
- [x] Component tests: privacy gate blocks view, names/defaults render
      (`tests/unit/components.test.tsx` + reducer flow tests)

Acceptance criteria:

- Two players can complete a full local game with correct turn handover;
  the receiving player never sees the previous player's boards.
- Blank names fall back to defaults; 20-char truncation applied.
- Medium AI visibly pursues hits (axis extension) in manual play and in
  unit tests from Sprint 1.

## Sprint 4 — Hard AI + Game Polish

Goal: Hard probability AI live, plus the information/feedback polish.

Stories / tasks:

- [x] Enable Hard on home screen (AI exists from Sprint 1; verify pacing —
      run synchronously, keep ~700 ms display delay)
- [x] Fleet status panels with sunk ships struck through (both players;
      opponent panel shows sunk-only, never partial damage)
- [x] Event log (hit/miss/sunk/win lines) as `aria-live` region
- [x] Stats: shots, hits, accuracy %, ships sunk — battle + game-over screens
- [x] Optional shot-history list (should-have; implemented in Sprint 4)

Acceptance criteria:

- Hard AI defeats Easy AI in seeded simulation (sanity check via test or a
  dev-only auto-play script); never repeats a shot.
- Sinking a ship updates its reveal, fleet panel, log, and stats together.
- Game-over stats match the shots actually fired in a scripted game.

## Sprint 5 — Hardening & Release

Goal: production-ready static site.

Stories / tasks:

- [x] Playwright e2e: full game vs Easy AI to a win; local 2P handover;
      rematch reset; placement gating (`tests/e2e/game.spec.ts`, 3 tests)
- [x] Accessibility pass: cell button labels, focus visibility, keyboard
      placement rotation, `aria-live` log, colour+symbol state encoding,
      `prefers-reduced-motion`, contrast check
- [x] Responsive pass: desktop side-by-side, mobile stacked boards,
      ≥36px touch targets, no horizontal scroll at 360px width (e2e-checked)
- [x] README "running" instructions verified against a clean clone
- [x] Production build verified: `dist/` smoke-tested via `vite preview`
      (ready to deploy to any static host; no host credentials in repo)

Acceptance criteria:

- `npm test` and e2e suite green; `npm run build` succeeds with no warnings
  that block release.
- Game completable by keyboard only and by touch only.
- Deployed URL serves the finished v1 (both modes, all difficulties).

## Sprint 6 — Era Themes with Era Ship Names

Goal: cosmetic era presentation without touching the engine, AI, ids or
lengths.

Stories / tasks:

- [x] Theme module: five eras, approved ship-name mapping, display-name and
      sunk-phrase helpers; Classic names preserve today's exact labels
- [x] `theme` in game settings: Classic default, validated on `START_GAME`,
      never persisted, retained on rematch; pure persisted-settings parser
- [x] Home preview cards (Classic + four eras) with `aria-pressed` and a
      length-5 silhouette/palette sample; picker resets to Classic on mount
- [x] Twenty ship illustrations (4 eras × 5 ships; originally inline SVG
      silhouettes, since superseded by self-hosted stock illustrations with
      SVG/plain fallbacks — see ATTRIBUTION.md) plus per-era CSS palettes,
      system-font headings and water colours
- [x] `Board` whole-ship overlay layer: placed, sunk-revealed and ghost states,
      aligned to the responsive grid, symbols layered above silhouettes
- [x] Era names/wording wired through placement, battle, log, help, footer and
      aria labels; `data-theme` on the app root; fog of war keeps target-board
      overlays to sunk ships only
- [x] Unit/component tests per era; parameterised Playwright smoke per era;
      desktop/mobile screenshot review; docs updated

Acceptance criteria:

- `npm test`, `npm run typecheck`, `npm run build` and `npm run test:e2e` green,
  including the unchanged Classic full-game e2e.
- No target-board silhouette before a ship sinks; no horizontal overflow at
  360px in any era; Classic remains visually and textually unchanged by
  default.

## Backlog (post-v1, unordered)

Should-have / v1 stretch:

- [x] Optional sound effects (toggle, off by default; synthesized Web Audio)
- [x] Shot-history panel

v2 candidates (see PLAN §10):

- [x] Online multiplayer (Socket.IO rooms on the local server; engine runs
  server-side as the authoritative referee)
- [x] Resume in-progress game from `localStorage`
- [x] Rule variants: Salvo mode, extra-shot-on-hit toggle, quick 3-ship fleet
- [x] PWA install/offline support
- [ ] Accounts, leaderboards, chat — explicitly deferred (needs
  database/hosting/credentials; a separate programme)
- [ ] Public backend hosting for online play — deferred (local/LAN server
  for now)

## Global Definition of Done

Every sprint: code merged with tests green, rules consistent with
[GAME_RULES.md](GAME_RULES.md), docs updated where behaviour changed, and a
manual playthrough of the affected flow. No sprint is "done" with a known
path to the opponent's hidden ships (fog-of-war leak).
