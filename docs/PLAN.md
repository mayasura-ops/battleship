# Battleship — Product & Technical Plan

| | |
|---|---|
| Status | Approved for Sprint 1 (planning complete, Sprint 0) |
| Platform | Web app (browser, desktop + mobile responsive) |
| Modes in v1 | Player vs AI (Easy / Medium / Hard), Local 2-player pass-and-play |
| Visual style | Minimal / plain — no artwork, CSS-highlight colours + symbols only |
| Ruleset | Classic, with the confirmed decisions in [GAME_RULES.md](GAME_RULES.md) |

Confirmed decisions (fixed for v1): no extra turn on hit; touching ships
allowed; classic 5-ship fleet; Hard AI included; free-text player names.

## 1. Goals & Non-Goals

Goals:

- A faithful, complete digital Battleship game that runs entirely in the
  browser with no account, server, or installation.
- A clean separation between the rules engine and the UI, so every rule is
  unit-testable and the engine can be reused server-side if online play is
  added later.
- Playable on desktop and mobile-tap-sized screens.

Non-goals for v1:

- Online multiplayer, accounts, chat, leaderboards (see §10).
- Mid-game resume after page reload (settings and names persist; a game in
  progress does not).
- Rule variants: Salvo mode, extra turn on hit, power-ups, moving ships.

Success criteria:

- A full game (placement → battle → win) can be completed in both modes.
- The engine rejects every illegal placement/shot; the AI never fires twice
  at the same cell and always finishes a game within the shot limit.
- No hidden ship position is ever rendered to the opponent (fog of war is
  enforced by the data model, not by hiding DOM nodes).

## 2. Game Modes

### 2.1 Player vs AI

- Human enters a name (free text, defaults to `Player 1` if blank); the
  opponent is named `Computer`.
- Human places ships manually or with Randomize; the AI fleet is generated
  by the engine's random placement.
- Difficulty chosen on the home screen: Easy, Medium, or Hard (§6).
- AI shot delay ~700 ms with a brief "thinking" state.

### 2.2 Local 2-player (pass-and-play)

- Both players enter free-text names on the home screen (defaults
  `Player 1` / `Player 2` if blank; names trimmed, max 20 characters).
- Player 1 places, then a privacy screen ("Pass the device to ‹name›")
  gates Player 2's placement. The same interstitial appears before every
  turn switch during battle, showing whose turn it is only after the device
  is handed over.
- Note: pass-and-play privacy protects against accidental peeking in the UI;
  it cannot protect against a determined player using browser dev tools.
  This is acceptable for a local party game and is documented in
  [GAME_RULES.md](GAME_RULES.md).

## 3. Screens & Flow

```text
Home / Setup
  ├─ mode: Vs AI ── difficulty ── your name ──────────────┐
  └─ mode: Local 2P ── Player 1 name, Player 2 name ──────┤
                                                            ▼
How to Play (modal, rules summary)                    Placement
                                                            │  (P1; then privacy gate → P2 in local mode)
                                                            ▼
                                                     Battle ──► Game Over
                                                            ▲          │
                                                            └─ Rematch ┘   Menu
```

### 3.1 Home / Setup screen

- Era theme cards (Classic, Ancient, Medieval, WWII, Modern): each shows a
  mini palette preview and a sample silhouette, and uses `aria-pressed`.
  Classic is always selected on mount; the chosen theme is passed with the
  settings on Start and is not persisted between visits.
- Mode selector (Vs AI / Local 2P).
- Difficulty selector (shown in Vs AI mode): Easy / Medium / Hard.
- Name inputs: one in Vs AI mode, two in Local 2P mode.
- "How to Play" button opening a modal with a condensed rules summary
  (full text: [GAME_RULES.md](GAME_RULES.md)).
- Start button. Settings (last names, difficulty, mode) saved to
  `localStorage` for next visit.

### 3.2 Placement screen

- Own 10×10 board with coordinates (A–J across, 1–10 down).
- Fleet panel listing the five ships with lengths; tap/click a ship to
  select it, then click a cell to place; hover/tap preview shows validity.
- Orientation control: Rotate button and `R` key toggle horizontal/vertical.
- Buttons: **Randomize** (places all remaining ships), **Undo** (removes last
  placed ship), **Clear** (removes all). Start Battle is disabled until all
  five ships are placed.
- Validation comes from the engine (`canPlace`): out-of-bounds or overlapping
  a placed ship is rejected with a short message; touching (including
  diagonally) is allowed.

### 3.3 Battle screen

Layout: two boards plus side panels. Desktop: boards side by side
(your fleet left, target grid right). Mobile: stacked, target grid first.

- **Your board** — your ships and damage taken (hits on your ships marked,
  misses marked).
- **Target board** — only the opponent's *knowledge view*: unknown cells
  clickable, misses and hits marked, sunk ships revealed in full when sunk.
  Hidden (unhit) opponent ship cells are never rendered.
- **Fleet panels** — each side's five ships; sunk ships struck through.
- **Turn banner** — "‹Name›'s turn" / "Your turn — fire!"
- **Event log** — last events, e.g. `Hit!`, `Miss`, `You sunk the Destroyer!`
  (also an `aria-live` region for screen readers).
- **Stats** — shots fired, hits, accuracy %, ships sunk (per player in
  local mode, shown for the active player).
- Clicking an already-fired cell does nothing (cell is disabled).

### 3.4 Privacy interstitial (local 2P only)

Full-screen gate: "Pass the device to ‹next player›" + a Continue button.
Shown (a) after Player 1 placement, (b) before every battle turn switch.
In Vs AI mode the interstitial is skipped (the AI board is generated
privately and the human board is never shown to it).

### 3.5 Game over screen

- Winner announcement using the entered name ("‹Name› wins!").
- Final stats for both players (shots, hits, accuracy, ships sunk).
- **Rematch** — same mode, names, and difficulty; fresh boards and a new
  placement phase. **Menu** — back to Home/Setup.

### 3.6 Era themes (cosmetic)

Five themes share the same engine: stable ship ids and lengths (5/4/3/3/2),
rules, AI and balance never change. Only presentation changes — display names
in pickers/panels/log/help/footer, board/water noun and sunk wording (light
flavour), CSS variables for every surface, and self-hosted stock ship
illustrations (4 eras × 5 ships, credited in ATTRIBUTION.md) with built-in
SVG silhouettes — then plain `■` cells — as fallbacks. A whole-ship overlay
spans each ship's cells on the owner's board (placed
or sunk) and on the target board **only once sunk**, so fog of war is never
broken. `data-theme` is set on the app root from the game settings; the theme
is chosen on Home only, lasts through rematch, and is deliberately excluded
from `localStorage`.

## 4. Feature Specification (v1)

Must-have (v1):

- [ ] 10×10 board, classic 5-ship fleet, placement validation (§3.2)
- [ ] Manual placement with rotate + hover preview; Randomize/Undo/Clear
- [ ] Alternating turns, exactly one shot per turn, no repeats
- [ ] Hit / miss / sunk / win resolution and messaging
- [ ] Sunk ship revealed on the target board + fleet panel update
- [ ] Vs AI with Easy, Medium, and Hard difficulties (§6)
- [ ] Local 2P pass-and-play with privacy interstitials and free-text names
- [ ] Event log, per-player stats, rematch
- [ ] Responsive layout + keyboard/screen-reader accessibility basics (§8)
- [ ] `localStorage` persistence of mode, difficulty, and names
- [x] Era themes (cosmetic only): per-era ship names, palettes, system fonts,
      inline SVG whole-ship overlays on both boards, placed/sunk/ghost states,
      and fog-of-war-safe target overlays — see §3.6

Should-have if time permits in v1 (still in a sprint backlog, §SPRINT):

- Shot-history list per player
- Optional sound effects (off by default; minimal style suggests none)

Out of scope v1: online play, accounts, mid-game resume, rule variants,
animations beyond a minimal hit/miss transition, artwork/sprite assets.

## 5. Rules Summary

Normative rules live in [GAME_RULES.md](GAME_RULES.md). Headlines:

- Fleet: Carrier (5), Battleship (4), Cruiser (3), Submarine (3),
  Destroyer (2) — 17 cells.
- Placement: horizontal/vertical, fully in bounds, no overlap; touching
  allowed. All five ships placed before battle begins.
- Battle: players alternate firing one shot per turn. **A hit does not grant
  an extra shot.** Re-firing a targeted cell is illegal/blocked.
- A ship sinks when all its cells are hit; sinking is announced and the ship
  revealed. The game ends when a player sinks all five enemy ships.

## 6. AI Specification

All difficulties share invariants: never fire at a known cell twice; only use
the AI's knowledge view of the human board (misses, hits, sunk ships) — the
AI does not read the human's true ship positions (except through the standard
shot results). A seeded RNG is accepted so tests can reproduce games.

| Difficulty | Strategy |
|---|---|
| Easy | Uniform random choice among unknown cells. |
| Medium | Hunt/target. If unsunk hits exist: with ≥2 collinear hits, fire along that axis (extend both ends); otherwise fire an unknown orthogonal neighbour of a hit. If no unsunk hits, hunt randomly (checkerboard parity preferred). Falls back to any unknown cell when the target list is empty. |
| Hard | Probability density. For each remaining (unsunk) ship, enumerate every placement consistent with the knowledge view (must not cover a miss or a sunk ship's cells; if unsunk hits exist, must cover at least one unsunk hit). Score each unknown cell by the number of placements covering it (summed across ships, counting the two length-3 ships separately). Fire the highest-scoring cell, ties broken randomly. |

Performance: Hard enumerates at most a few hundred placements per ship on a
10×10 board — trivially fast (<10 ms) and run synchronously before the
~700 ms display delay.

## 7. Technical Architecture

See [TECH_STACK.md](TECH_STACK.md) for choices and rationale (ADRs). Summary:

- **Pure engine, no React:** `src/game/` exposes placement validation,
  random placement, and shot resolution as pure functions over plain data.
  Same for `src/ai/`.
- **Fog of war by construction:** each player state holds a *true board*
  and a *knowledge board* (what the opponent may see). The target grid
  renders only the shooter's knowledge board. `applyShot` returns the
  result and updates both boards atomically.
- **State:** a single `useReducer` game state in React Context. Screen
  (home/placement/battle/game-over) is part of that state — no router in v1.
- **Immutable updates:** reducers never mutate; new state objects per shot.

Core data model (illustrative):

```ts
type Coord = { col: number; row: number };            // 0–9, parsed from "A1"–"J10"
type ShipDef = { id: string; name: string; length: number };
type ShipState = { defId: string; cells: Coord[]; hits: Coord[]; sunk: boolean };
type CellKnowledge = 'unknown' | 'miss' | 'hit' | 'sunk';
type PlayerState = {
  name: string;
  ships: ShipState[];                                  // true board
  knowledge: CellKnowledge[][];                        // opponent's view of this player
  shots: Coord[];                                      // in firing order
};
type ShotResult =
  | { type: 'miss' }
  | { type: 'hit' }
  | { type: 'sunk'; shipId: string }
  | { type: 'win'; shipId: string };
```

Engine API (signatures to implement in Sprint 1):

```ts
canPlace(ships: ShipState[], cells: Coord[]): boolean
placeShip(player, defId, start: Coord, orientation): PlayerState  // throws/returns error if illegal
generateRandomFleet(rng): ShipState[]
applyShot(defender, coord): { defender: PlayerState; result: ShotResult }  // error if already targeted
remainingShips(player): ShipState[]
parseCoord("B7"): Coord | null;  formatCoord(coord): string
```

## 8. UX / Accessibility Requirements

- Minimal/plain styling: neutral background, high-contrast board grid,
  one accent colour for hits, muted colour for misses. State is never
  colour-only: hit = `✕`, miss = `–`/`·`, sunk ship cells also outlined.
- Cells are real `<button>`s with labels like "B7, not fired" / "B7, miss",
  visible focus ring, and keyboard operable (Tab/Enter to fire; `R` rotates
  during placement).
- Event log wrapped in `aria-live="polite"`.
- Touch targets ≥ 36px where screen width allows; board scales down on
  small phones with the grid scroll-free (CSS grid, `minmax(0, 1fr)` cells).
- Respect `prefers-reduced-motion` for any transitions.

## 9. Testing Strategy

| Layer | Tool | Covers |
|---|---|---|
| Engine unit | Vitest | Placement bounds/overlap/touching allowed; duplicate shot rejected; hit/miss/sunk/win transitions; random fleet always valid across seeds |
| AI unit | Vitest | Never repeats a shot; Medium pursues a hit axis; Hard finishes seeded games, all cells targeted ≤ 100 shots, performance sanity |
| Component | Testing Library | Placement preview validity, disabled Start, sunk reveal, privacy interstitial gating |
| End-to-end | Playwright | Scripted full game vs Easy AI to a win; local 2P turn handover; rematch resets state |

Testing details and definition of done: [SPRINT.md](SPRINT.md).

## 10. Future Work (v2 Candidates)

Delivered post-v1 (see docs/GAME_RULES.md §9–10 and docs/TECH_STACK.md):

- [x] **Online multiplayer:** Socket.IO room codes on the local/LAN server
  (`npm run serve`); the pure engine runs server-side as the authoritative
  referee (afloat ship positions never leave the server), with personalized
  fog-of-war snapshots, seat-token rejoin and a 10-minute disconnect grace.
- [x] **Persistence:** resume an in-progress offline game from a versioned
  `localStorage` snapshot (explicit Resume card; cleared on exit/game-over).
- [x] **Variants:** Salvo mode, extra-shot-on-hit toggle (Classic only;
  Salvo overrides), quick 3-ship fleet.
- [x] **Polish:** optional synthesized sounds (off by default), shot-history
  panel, PWA install/offline shell.

Explicitly deferred (separate programme): accounts/leaderboards/chat and
public backend hosting. Online play currently requires being served by the
Node server (local/LAN).

## 11. Delivery Steps

- [x] Sprint 0 — this plan, rules, sprint plan, tech-stack decisions (docs)
- [x] Sprint 1 — pure engine + AI strategies with unit tests
- [x] Sprint 2 — React shell: placement UI + battle loop vs Easy AI
- [x] Sprint 3 — Local 2P (names, privacy gates) + Medium AI
- [x] Sprint 4 — Hard AI, stats/event log polish
- [x] Sprint 5 — Hardening: e2e suite, accessibility, responsive pass, deploy

Detail, estimates, and acceptance criteria per sprint: [SPRINT.md](SPRINT.md).
