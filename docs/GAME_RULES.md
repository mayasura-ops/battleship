# Battleship — Game Rules (v1)

This is the normative ruleset implemented by the engine in Sprint 1.
[PLAN.md](PLAN.md) summarises it; this document wins on any conflict.

## Confirmed Decisions

| # | Question | Rule |
|---|---|---|
| 1 | Extra turn on hit? | **No by default.** The turn passes after every shot, whether it hits, misses, or sinks a ship. (The optional extra-shot toggle, §5.5, changes this in Classic only.) |
| 2 | Touching ships? | **Allowed.** Ships may be orthogonally or diagonally adjacent to each other. |
| 3 | Fleet | **Classic five ships by default** (below). (The optional quick fleet, §2.1, is opt-in.) |
| 4 | Hard AI? | **Included in v1** (probability-density AI). |
| 5 | Player names | **Free text**, with defaults when blank (below). |

## 1. Board & Coordinates

- The board is **10 columns × 10 rows**.
- Columns are labelled **A–J** (left to right), rows **1–10** (top to bottom).
- A cell is addressed like `B7`, `J10`. Coordinates outside A1–J10 are invalid.

## 2. Fleet

The engine's stable ship ids and lengths are identical in every theme. Only
the *display names* change with the era chosen on the Home screen (Classic is
the default and exactly matches the original names):

| Id | Length (cells) | Classic | Ancient | Medieval | WWII | Modern |
|---|---|---|---|---|---|---|
| `carrier` | 5 | Carrier | Quinquereme | Carrack | Aircraft Carrier | Supercarrier |
| `battleship` | 4 | Battleship | Quadrireme | Cog | Battleship | Amphibious Assault Ship |
| `cruiser` | 3 | Cruiser | Trireme | Dromon | Cruiser | Cruiser |
| `submarine` | 3 | Submarine | Liburnian | Longship | Submarine | Submarine |
| `destroyer` | 2 | Destroyer | Penteconter | Brigantine | Destroyer | Frigate |

Total: 17 ship cells per player. The two length-3 ships are distinct ships.

### 2.1 Quick fleet (optional variant)

The Home **Quick fleet** toggle (persisted; legacy saves default to classic)
replaces the fleet with three ships reusing the classic ids: **Battleship 4 +
Cruiser 3 + Destroyer 2 = 9 cells**. Placement, era names/artwork, AI and
Salvo quota all derive from the chosen fleet; both sides always use the same
fleet size per match (online: host-chosen). Winning requires sinking all
three ships (9 hits).

### 2.2 Extra shot on hit (optional variant)

The Home **Extra shot on hit** toggle (persisted; legacy saves default off)
applies to **Classic turns only**: a hit or a sinking (not the winning shot)
keeps the turn with the shooter — the log notes "Extra shot for …!" — and a
miss passes the turn as usual. (In local 2-player the device stays with the
shooter; no privacy gate is shown.) **Salvo overrides extra shot:** while
Salvo is on the toggle is disabled in the UI and ignored in logic — turns
are governed purely by the salvo quota (§8, Salvo variant).
Era themes are cosmetic: placement rules, shot resolution, the AI, and turn
order never change. Ship illustrations (transparent raster artwork, falling
back to built-in SVG silhouettes, then Classic plain cells where no art
exists) are display-only and never affect rules or information: the target
board still reveals a ship only once it has sunk. See ATTRIBUTION.md.
A theme is fixed for the whole game (including rematch)
and is not remembered between visits.

## 3. Players & Names

- **Vs AI:** the human's name is free text (blank → `Player 1`). The computer
  opponent is named `Computer`, and its difficulty (Easy/Medium/Hard) is shown
  where a name would appear.
- **Local 2-player:** both names are free text (blank → `Player 1` /
  `Player 2`).
- Names are trimmed of surrounding whitespace and capped at 20 characters.
  Duplicate names are permitted; the UI always addresses the *active* player
  by name, so duplicates only affect labelling, never gameplay.

## 4. Setup Phase (Placement)

1. Each player places all five ships on their own board, one at a time, in
   any order.
2. A ship occupies a straight run of cells, **horizontal or vertical only**
   (never diagonal).
3. Placement is legal iff every cell is inside the board and no cell is
   already occupied by another of the player's ships. Ships **may touch**
   each other, including diagonally (Decision 2).
4. During placement the player may rotate a ship, undo the last placement,
   clear all placements, or use **Randomize** to fill the board (manual ships
   may be kept or replaced — Randomize fills only unplaced ships; Clear +
   Randomize replaces all).
5. Battle cannot start until all five ships are placed.
6. **Local 2-player order:** Player 1 places → privacy screen → Player 2
   places → privacy screen → battle. In Vs AI mode the computer's fleet is
   generated at this point (random legal placement, touching allowed).

## 5. Battle Phase

### 5.1 Turn order

- Players alternate turns. The player who placed first (Player 1 in local
  mode; the human in Vs AI mode) shoots first.
- On a turn, the active player fires **exactly one shot** at one cell of the
  opponent's board.
- **The turn always passes to the opponent after the shot** — a hit or a
  sinking does **not** grant an extra shot (Decision 1; optional exception:
  the extra-shot variant in §2.2).

### 5.2 Legal shots

- The target cell must be on the opponent's board and must **not have been
  targeted before** by that player. Re-firing a cell is illegal; the UI
  disables already-targeted cells and the engine rejects repeats.
- There is no limit on the number of turns other than the board size: each
  player can fire at most 100 shots, so every game ends in a win (no draws).

### 5.3 Shot resolution

After each shot, exactly one result applies, in this priority order:

1. **Win** — the shot hits the last unhit cell of the opponent's last
   remaining ship. The game ends immediately; no further turn is taken.
2. **Sunk** — the shot hits the last unhit cell of a ship (but other enemy
   ships remain). The sinking is announced (e.g. "You sunk the Destroyer!")
   and that ship's cells are revealed on the target board.
3. **Hit** — the shot hits a ship cell, but the ship is not yet sunk.
4. **Miss** — the shot hits water.

Marking: hits are shown as `✕`, misses as `·`, and cells of a sunk ship are
shown revealed (outlined) on the attacker's target board.

### 5.4 Information & privacy

- A player only ever sees their own true board and the *knowledge view* of
  the opponent's board (unknown / miss / hit / sunk). Unhit enemy ship cells
  are never displayed before they are hit.
- In **local 2-player** mode, a privacy screen is shown before the next
  player's placement and before every turn switch: "Pass the device to
  ‹name›". The incoming player explicitly continues, so the previous
  player's boards are never visible during handover.
- In **Vs AI** mode there is no privacy screen; the computer's board is
  generated privately and the human never sees it.
- Privacy in local mode is UI-level only (it does not defend against browser
  developer tools). This is accepted for pass-and-play use.

## 6. Winning

- A player wins by sinking all five of the opponent's ships (landing hits on
  all 17 enemy ship cells).
- The game-over screen announces the winner by name (or "Computer wins!"),
  shows both players' final statistics (shots fired, hits, accuracy %, ships
  sunk), and offers **Rematch** (same mode, names, and difficulty; players
  re-place their fleets) or **Menu**.

## 7. AI Opponent Rules

The AI follows the same rules as a human player and additionally:

- It can only use its knowledge view of the human board (its own shots,
  hits, misses, sunk ships) — never the human's true ship coordinates.
- It never fires at the same cell twice.
- Difficulty strategies (see [PLAN.md §6](PLAN.md#6-ai-specification)):
  **Easy** — random unknown cell; **Medium** — hunt/target around unsunk
  hits; **Hard** — probability-density over all legal placements of the
  remaining ships.
- Its fleet is placed by the same random-placement routine available to
  humans, subject to the same legality rules (including touching allowed).

## 8. Edge Cases

| Situation | Handling |
|---|---|
| Placement runs off the board | Rejected; preview shows invalid; ship not placed |
| Placement overlaps own ship | Rejected; preview shows invalid |
| Ship placed touching another (incl. diagonal) | Legal (Decision 2) |
| Firing at an already-targeted cell | Blocked in UI; engine throws/returns an error |
| Shot sinks the final enemy ship | Result is **Win** (not Sunk), game ends immediately |
| Blank / over-long player name | Blank → default name; over 20 chars → truncated |
| Page reloaded mid-game (offline) | The in-progress game is autosaved (versioned snapshot); Home offers an explicit **Resume game** card — local 2P restores land on the privacy gate, never directly on a board. Corrupt snapshots are discarded silently. Snapshot is cleared on game over or Stop & Exit. |
| Page reloaded / disconnected mid-game (online) | The seat token in `localStorage` rejoins the room within the 10-minute grace (§10); after expiry the room is forfeited/deleted |
| Rematch | Full reset: boards, shots, log, and stats cleared; names/mode/difficulty kept; placement phase repeats |

### Salvo variant (optional)

Salvo is an optional Home-screen toggle (persisted with other Home settings;
legacy saves default off; fixed for the whole match including rematch):

- At the start of a player's turn their quota is snapshotted as the number of
  their own unsunk ships (5 down to 1), capped by the number of unknown cells
  on the opponent's board.
- The player marks 1..quota distinct unknown target cells (shown numbered in
  mark order), then fires. Firing fewer than the quota passes the turn early.
- Shots resolve one at a time in mark order (paced in the UI); sinking enemy
  ships mid-salvo grants no extra shots.
- A winning shot ends the game immediately; un-fired marks are discarded.
- Turns still alternate per salvo (no extra turn on hit); the privacy gate in
  local mode still separates each salvo.

## 9. Sounds, resume & PWA (post-v1)

- **Sounds (optional, off by default):** synthesized Web Audio cues (fire,
  hit, miss, sunk, win, place) — no audio assets. The preference persists;
  the `AudioContext` is created lazily on the first user gesture.
- **Offline resume:** see §8 (reload row). The snapshot lives on the same
  device/trust boundary as local 2-player (readable in devtools on that
  device — accepted, as with local pass-and-play today).
- **PWA:** installable manifest/icons/service-worker offline shell. Offline,
  vs-AI, local and resumed games work; online mode shows a
  server-unreachable message when the local server cannot be reached.

## 10. Online multiplayer (post-v1)

Online play runs against the local/LAN Node server (`npm run serve`);
static hosting (e.g. GitHub Pages) is offline-only.

- **Rooms:** host creates a room (6-character code, anonymous display name)
  and sets the shared rules — Salvo, quick fleet, extra shot (with the same
  Salvo-overrides-extra-shot compatibility rule). Era theme is cosmetic and
  stays per-client. Guest joins by code. Capacity is 2.
- **Authority & privacy:** the server holds both true boards and validates
  every placement and shot through the shared engine/turn rules. Each
  client receives only a personalized snapshot: its own true board, its
  knowledge view of the opponent, and public state (log, stats, sunk
  fleets). Afloat opponent ship cells never leave the server.
- **Turns:** Classic alternates per shot (extra-shot variant aside). Salvo
  batches resolve one shot at a time (~350 ms apart, room locked); a win
  stops the queue. Fewer-than-quota salvos end via the turn-end action.
- **Disconnect:** a disconnecting seat gets a fixed **10-minute grace**;
  the opponent sees a disconnected/waiting state. Rejoin with the seat
  token (stored hashed server-side; raw token only in the client's
  `localStorage`) restores the seat — including after a page reload.
  Expiry ends the room as a forfeit win for the remaining player and cleans
  up. Leaving voluntarily also forfeits.
- **Rematch:** both players vote; boards reset to placement with the same
  rules and seats.
- **Scope limits:** rooms are in-memory (server restart loses them); no
  accounts, leaderboards or chat (explicitly deferred).

## 11. Explicitly Not in v1 / deferred

Diagonal placement, moving ships after placement, special weapons/power-ups,
accounts/leaderboards/chat, and public backend hosting remain out of scope
(online play is local/LAN for now). Salvo firing, the quick fleet,
extra-shot-on-hit, online multiplayer, mid-game resume, sounds and PWA
install/offline are delivered as the optional/post-v1 features above.
