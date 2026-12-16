import {
  applyShot,
  createPlayer,
  formatCoord,
  generateRandomFleet,
  getFleet,
  isInBounds,
  placeShip,
  randomPlacementFor,
  salvoQuotaForPlayers,
  turnDecisionAfterShot,
  type Coord,
  type Difficulty,
  type FleetSize,
  type Orientation,
  type PlayerState,
  type ShotResult,
} from '../game/index';
import { isEraId, sunkPhrase, type EraId } from '../themes/eraThemes';

export type Mode = 'ai' | 'local';
export type Screen = 'home' | 'placement' | 'privacy' | 'battle' | 'gameover';
export type PrivacyPurpose = 'placement' | 'battle';

export interface GameSettings {
  mode: Mode;
  difficulty: Difficulty;
  player1Name: string;
  player2Name: string;
  /** Theme is fixed for a whole game (including rematch) but never persisted. */
  theme: EraId;
  /** Salvo variant: shots per turn = shooter's own unsunk ships at turn start. Persisted. */
  salvo: boolean;
  /** Fleet variant: 'classic' (5 ships) or 'quick' (3 ships). Persisted; legacy → classic. */
  fleetSize: FleetSize;
  /** Extra shot on hit/sunk in Classic only; ignored while Salvo is on. Persisted. */
  extraShot: boolean;
  /** Synthesized sound cues on/off. Persisted; legacy → false (off by default). */
  soundEnabled: boolean;
}

export interface GameState {
  screen: Screen;
  settings: GameSettings;
  players: [PlayerState, PlayerState];
  /** Index of the player currently placing ships. */
  placingPlayer: 0 | 1;
  /** Index of the player whose turn it is to shoot. */
  activePlayer: 0 | 1;
  /** During the privacy screen: who the device is being handed to. */
  pendingPlayer: 0 | 1 | null;
  privacyPurpose: PrivacyPurpose | null;
  winner: 0 | 1 | null;
  log: string[];
  lastShot: { by: 0 | 1; coord: Coord; result: ShotResult } | null;
  /** Salvo: snapshot quota for current turn (0 when Salvo off / no battle turn). */
  salvoQuota: number;
  /** Salvo: shots remaining in current turn. */
  salvoShotsLeft: number;
}

export type GameAction =
  | { type: 'START_GAME'; settings: GameSettings }
  | { type: 'PLACE_SHIP'; defId: string; start: Coord; orientation: Orientation }
  | { type: 'RANDOMIZE_PLACEMENT' }
  | { type: 'UNDO_PLACEMENT' }
  | { type: 'CLEAR_PLACEMENT' }
  | { type: 'FINISH_PLACEMENT' }
  | { type: 'PRIVACY_CONTINUE' }
  | { type: 'FIRE_SHOT'; coord: Coord }
  | { type: 'END_TURN' }
  | { type: 'EXIT_TO_HOME' }
  | { type: 'REMATCH' }
  | { type: 'UPDATE_SETTINGS'; settings: Partial<GameSettings> }
  | { type: 'RESTORE_GAME'; state: GameState }
  | { type: 'TO_HOME' };

export const DEFAULT_SETTINGS: GameSettings = {
  mode: 'ai',
  difficulty: 'easy',
  player1Name: 'Player 1',
  player2Name: 'Player 2',
  theme: 'classic',
  salvo: false,
  fleetSize: 'classic',
  extraShot: false,
  soundEnabled: false,
};

/** Free-text name rules (GAME_RULES §3): trim, cap at 20 chars, fall back if blank. */
export function sanitizeName(raw: string, fallback: string): string {
  const trimmed = raw.trim().slice(0, 20);
  return trimmed.length > 0 ? trimmed : fallback;
}

/**
 * Defensive parse of persisted settings. Only mode/difficulty/names are read;
 * `theme` is deliberately ignored, so every visit (and legacy saved data)
 * starts on Classic. Pure so it can be unit-tested without localStorage.
 */
export function parsePersistedSettings(raw: string | null): GameSettings {
  if (!raw) return DEFAULT_SETTINGS;
  try {
    const parsed = JSON.parse(raw) as Partial<GameSettings>;
    return {
      mode: parsed.mode === 'local' ? 'local' : 'ai',
      difficulty:
        parsed.difficulty === 'medium' || parsed.difficulty === 'hard'
          ? parsed.difficulty
          : 'easy',
      player1Name: sanitizeName(parsed.player1Name ?? '', 'Player 1'),
      player2Name: sanitizeName(parsed.player2Name ?? '', 'Player 2'),
      theme: 'classic',
      salvo: parsed.salvo === true,
      fleetSize: parsed.fleetSize === 'quick' ? 'quick' : 'classic',
      extraShot: parsed.extraShot === true,
      soundEnabled: parsed.soundEnabled === true,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

/** Serialisable form: theme is intentionally excluded; salvo is persisted. */
export function settingsForStorage(settings: GameSettings): string {
  return JSON.stringify({
    mode: settings.mode,
    difficulty: settings.difficulty,
    player1Name: settings.player1Name,
    player2Name: settings.player2Name,
    salvo: settings.salvo === true,
    fleetSize: settings.fleetSize === 'quick' ? 'quick' : 'classic',
    extraShot: settings.extraShot === true,
    soundEnabled: settings.soundEnabled === true,
  });
}

function createPlayers(settings: GameSettings): [PlayerState, PlayerState] {
  return [
    createPlayer(settings.player1Name),
    createPlayer(settings.mode === 'local' ? settings.player2Name : 'Computer'),
  ];
}

/** Salvo quota snapshot: shooter's own unsunk ships, capped by defender unknown cells. */
export function salvoQuotaFor(
  players: [PlayerState, PlayerState],
  shooter: 0 | 1,
): number {
  return salvoQuotaForPlayers(players, shooter);
}

export function fleetSizeOf(settings: Pick<GameSettings, 'fleetSize'>): FleetSize {
  return settings.fleetSize === 'quick' ? 'quick' : 'classic';
}

function withSalvoTurn(
  state: GameState,
  players: [PlayerState, PlayerState],
  activePlayer: 0 | 1,
): { salvoQuota: number; salvoShotsLeft: number } {
  if (!state.settings.salvo) return { salvoQuota: 0, salvoShotsLeft: 0 };
  const q = salvoQuotaFor(players, activePlayer);
  return { salvoQuota: q, salvoShotsLeft: q };
}

function freshGame(settings: GameSettings, screen: Screen): GameState {
  const players = createPlayers(settings);
  return {
    screen,
    settings,
    players,
    placingPlayer: 0,
    activePlayer: 0,
    pendingPlayer: null,
    privacyPurpose: null,
    winner: null,
    log: [`${players[0]?.name} is placing their fleet.`],
    lastShot: null,
    salvoQuota: 0,
    salvoShotsLeft: 0,
  };
}

export const initialState: GameState = {
  screen: 'home',
  settings: DEFAULT_SETTINGS,
  players: createPlayers(DEFAULT_SETTINGS),
  placingPlayer: 0,
  activePlayer: 0,
  pendingPlayer: null,
  privacyPurpose: null,
  winner: null,
  log: [],
  lastShot: null,
  salvoQuota: 0,
  salvoShotsLeft: 0,
};

function replacePlayer(
  players: [PlayerState, PlayerState],
  index: 0 | 1,
  next: PlayerState,
): [PlayerState, PlayerState] {
  return index === 0 ? [next, players[1]] : [players[0], next];
}

/**
 * Fill the player's unplaced ships at random (largest remaining first).
 * Retries with different random sequences; in the vanishingly rare case
 * every retry dead-ends, falls back to a fully regenerated fleet.
 */
function randomizePlayer(player: PlayerState, fleetSize: FleetSize = 'classic'): PlayerState {
  const remaining = getFleet(fleetSize)
    .filter((def) => !player.ships.some((s) => s.defId === def.id))
    .sort((a, b) => b.length - a.length);
  for (let attempt = 0; attempt < 50; attempt++) {
    const ships = [...player.ships];
    let complete = true;
    for (const def of remaining) {
      const placed = randomPlacementFor(def.id, ships);
      if (!placed) {
        complete = false;
        break;
      }
      ships.push(placed);
    }
    if (complete) {
      return { ...player, ships };
    }
  }
  return { ...player, ships: generateRandomFleet(Math.random, fleetSize) };
}

function shotLogMessage(
  shooterName: string,
  coord: Coord,
  result: ShotResult,
  theme: EraId,
): string {
  const where = formatCoord(coord);
  switch (result.type) {
    case 'miss':
      return `${shooterName} fired at ${where}: miss.`;
    case 'hit':
      return `${shooterName} fired at ${where}: hit!`;
    case 'sunk':
      return `${shooterName} fired at ${where} and ${sunkPhrase(theme, result.shipId)}!`;
    case 'win':
      // Core win wording is identical in every era (light-flavour rule).
      return `${shooterName} fired at ${where} and sunk the final ship — ${shooterName} wins!`;
  }
}

export function gameReducer(state: GameState, action: GameAction): GameState {
  switch (action.type) {
    case 'START_GAME': {
      const settings: GameSettings = {
        mode: action.settings.mode,
        difficulty: action.settings.difficulty,
        player1Name: sanitizeName(action.settings.player1Name, 'Player 1'),
        player2Name: sanitizeName(action.settings.player2Name, 'Player 2'),
        theme: isEraId(action.settings.theme) ? action.settings.theme : 'classic',
        salvo: action.settings.salvo === true,
        fleetSize: action.settings.fleetSize === 'quick' ? 'quick' : 'classic',
        extraShot: action.settings.extraShot === true,
        soundEnabled: action.settings.soundEnabled === true,
      };
      return freshGame(settings, 'placement');
    }

    case 'PLACE_SHIP': {
      if (state.screen !== 'placement') return state;
      const player = state.players[state.placingPlayer] as PlayerState;
      try {
        const next = placeShip(player, action.defId, action.start, action.orientation);
        return { ...state, players: replacePlayer(state.players, state.placingPlayer, next) };
      } catch {
        return state; // UI validates first and shows the reason; reducer stays safe.
      }
    }

    case 'RANDOMIZE_PLACEMENT': {
      if (state.screen !== 'placement') return state;
      const player = state.players[state.placingPlayer] as PlayerState;
      return {
        ...state,
        players: replacePlayer(
          state.players,
          state.placingPlayer,
          randomizePlayer(player, fleetSizeOf(state.settings)),
        ),
      };
    }

    case 'UNDO_PLACEMENT': {
      if (state.screen !== 'placement') return state;
      const player = state.players[state.placingPlayer] as PlayerState;
      if (player.ships.length === 0) return state;
      return {
        ...state,
        players: replacePlayer(state.players, state.placingPlayer, {
          ...player,
          ships: player.ships.slice(0, -1),
        }),
      };
    }

    case 'CLEAR_PLACEMENT': {
      if (state.screen !== 'placement') return state;
      const player = state.players[state.placingPlayer] as PlayerState;
      return {
        ...state,
        players: replacePlayer(state.players, state.placingPlayer, { ...player, ships: [] }),
      };
    }

    case 'FINISH_PLACEMENT': {
      if (state.screen !== 'placement') return state;
      const player = state.players[state.placingPlayer] as PlayerState;
      if (player.ships.length < getFleet(fleetSizeOf(state.settings)).length) return state;

      if (state.settings.mode === 'ai') {
        const players = replacePlayer(state.players, 1, {
          ...(state.players[1] as PlayerState),
          ships: generateRandomFleet(Math.random, fleetSizeOf(state.settings)),
        });
        const nextState: GameState = {
          ...state,
          players,
          screen: 'battle',
          activePlayer: 0,
          log: [...state.log, 'Battle started. Your turn — fire!'],
        };
        return { ...nextState, ...withSalvoTurn(nextState, players, 0) };
      }

      // Local 2P: hand the device to the other player behind the privacy gate.
      if (state.placingPlayer === 0) {
        return { ...state, screen: 'privacy', pendingPlayer: 1, privacyPurpose: 'placement' };
      }
      return { ...state, screen: 'privacy', pendingPlayer: 0, privacyPurpose: 'battle' };
    }

    case 'PRIVACY_CONTINUE': {
      if (state.screen !== 'privacy' || state.pendingPlayer === null) return state;
      if (state.privacyPurpose === 'placement') {
        const name = (state.players[state.pendingPlayer] as PlayerState).name;
        return {
          ...state,
          screen: 'placement',
          placingPlayer: state.pendingPlayer,
          pendingPlayer: null,
          privacyPurpose: null,
          log: [...state.log, `${name} is placing their fleet.`],
        };
      }
      const battleState: GameState = {
        ...state,
        screen: 'battle',
        activePlayer: state.pendingPlayer,
        pendingPlayer: null,
        privacyPurpose: null,
      };
      return { ...battleState, ...withSalvoTurn(battleState, battleState.players, battleState.activePlayer) };
    }

    case 'FIRE_SHOT': {
      if (state.screen !== 'battle' || state.winner !== null) return state;
      const attackerIndex = state.activePlayer;
      const defenderIndex = (1 - attackerIndex) as 0 | 1;
      const attacker = state.players[attackerIndex] as PlayerState;
      const defender = state.players[defenderIndex] as PlayerState;

      let outcome;
      try {
        outcome = applyShot(attacker, defender, action.coord);
      } catch {
        return state; // duplicate/out-of-bounds shots are blocked by the UI; stay safe.
      }

      const players = replacePlayer(
        replacePlayer(state.players, attackerIndex, outcome.attacker),
        defenderIndex,
        outcome.defender,
      );
      const log = [
        ...state.log,
        shotLogMessage(attacker.name, action.coord, outcome.result, state.settings.theme),
      ].slice(-50);
      const lastShot = { by: attackerIndex, coord: action.coord, result: outcome.result };

      if (outcome.result.type === 'win') {
        return {
          ...state,
          players,
          screen: 'gameover',
          winner: attackerIndex,
          log,
          lastShot,
          salvoQuota: 0,
          salvoShotsLeft: 0,
        };
      }

      // Shared turn rules (same helper the online room service uses).
      const salvoShotsLeftAfter = state.settings.salvo
        ? state.salvoQuota > 0
          ? Math.max(0, (state.salvoShotsLeft || state.salvoQuota || 0) - 1)
          : 0
        : 0;
      const decision = turnDecisionAfterShot({
        salvo: state.settings.salvo === true,
        extraShot: state.settings.extraShot === true,
        result: outcome.result,
        salvoShotsLeftAfter,
        salvoQuota: state.salvoQuota ?? 0,
      });
      const decisionLog = decision.extraShotGranted
        ? [...log.slice(0, -1), `${log.at(-1) ?? ''} Extra shot for ${attacker.name}!`]
        : log;

      if (decision.keepTurn) {
        return {
          ...state,
          players,
          screen: 'battle',
          activePlayer: attackerIndex,
          log: decisionLog,
          lastShot,
          salvoQuota: state.settings.salvo ? state.salvoQuota : 0,
          salvoShotsLeft: state.settings.salvo ? salvoShotsLeftAfter : 0,
        };
      }

      // Turn passes.
      if (state.settings.mode === 'local') {
        // Next player must take the device behind the privacy gate first.
        return {
          ...state,
          players,
          screen: 'privacy',
          pendingPlayer: defenderIndex,
          privacyPurpose: 'battle',
          log: decisionLog,
          lastShot,
          salvoQuota: 0,
          salvoShotsLeft: 0,
        };
      }
      if (state.settings.salvo) {
        const passed: GameState = {
          ...state,
          players,
          screen: 'battle',
          activePlayer: defenderIndex,
          log: decisionLog,
          lastShot,
        };
        return { ...passed, ...withSalvoTurn(passed, players, defenderIndex) };
      }
      return {
        ...state,
        players,
        screen: 'battle',
        activePlayer: defenderIndex,
        log: decisionLog,
        lastShot,
        salvoQuota: 0,
        salvoShotsLeft: 0,
      };
    }

    case 'END_TURN': {
      if (!state.settings.salvo || state.screen !== 'battle' || state.winner !== null) return state;
      const fired = (state.salvoQuota ?? 0) - (state.salvoShotsLeft ?? 0);
      if (fired < 1) return state;
      const defenderIndex = (1 - state.activePlayer) as 0 | 1;
      if (state.settings.mode === 'local') {
        return {
          ...state,
          screen: 'privacy',
          pendingPlayer: defenderIndex,
          privacyPurpose: 'battle',
          salvoQuota: 0,
          salvoShotsLeft: 0,
        };
      }
      const passed: GameState = {
        ...state,
        screen: 'battle',
        activePlayer: defenderIndex,
      };
      return { ...passed, ...withSalvoTurn(passed, passed.players, defenderIndex) };
    }

    case 'EXIT_TO_HOME': {
      const fresh = freshGame(state.settings, 'home');
      return { ...fresh, log: [], lastShot: null, winner: null, pendingPlayer: null, privacyPurpose: null };
    }

    case 'REMATCH':
      return freshGame(state.settings, 'placement');

    case 'UPDATE_SETTINGS': {
      // Persist a preference (e.g. sound) immediately, without starting a game.
      // Theme is never changed this way.
      return {
        ...state,
        settings: {
          ...state.settings,
          ...(action.settings.fleetSize === 'quick' || action.settings.fleetSize === 'classic'
            ? { fleetSize: action.settings.fleetSize }
            : {}),
          ...(typeof action.settings.extraShot === 'boolean' ? { extraShot: action.settings.extraShot } : {}),
          ...(typeof action.settings.soundEnabled === 'boolean'
            ? { soundEnabled: action.settings.soundEnabled }
            : {}),
          ...(typeof action.settings.salvo === 'boolean' ? { salvo: action.settings.salvo } : {}),
        },
      };
    }

    case 'RESTORE_GAME': {
      const s = action.state;
      if (!s || s.screen === 'home' || s.screen === 'gameover') return state;
      return s;
    }

    case 'TO_HOME':
      return {
        ...state,
        screen: 'home',
        winner: null,
        pendingPlayer: null,
        privacyPurpose: null,
        salvoQuota: 0,
        salvoShotsLeft: 0,
      };
  }
}

export interface PlayerStats {
  shots: number;
  hits: number;
  /** 0–100, rounded. */
  accuracy: number;
  shipsSunk: number;
}

/** Stats for `attacker` against `defender`, derived from authoritative state. */
export function getPlayerStats(attacker: PlayerState, defender: PlayerState): PlayerStats {
  const hits = defender.knowledge.flat().filter((cell) => cell === 'hit' || cell === 'sunk').length;
  const shots = attacker.shots.length;
  return {
    shots,
    hits,
    accuracy: shots === 0 ? 0 : Math.round((hits / shots) * 100),
    shipsSunk: defender.ships.filter((s) => s.sunk).length,
  };
}

export function opponentIndex(index: 0 | 1): 0 | 1 {
  return (1 - index) as 0 | 1;
}

/* ---------- Offline resume snapshot (Sprint D) ---------- */

export const GAME_SNAPSHOT_KEY = 'battleship-game-v1';
export const GAME_SNAPSHOT_VERSION = 1;

const VALID_KNOWLEDGE = new Set(['unknown', 'miss', 'hit', 'sunk']);
const VALID_SHIP_IDS = new Set(['carrier', 'battleship', 'cruiser', 'submarine', 'destroyer']);

function isCoordLike(v: unknown): v is Coord {
  return (
    !!v &&
    typeof v === 'object' &&
    typeof (v as Coord).col === 'number' &&
    typeof (v as Coord).row === 'number' &&
    isInBounds(v as Coord)
  );
}

function validPlayer(v: unknown): PlayerState | null {
  if (!v || typeof v !== 'object') return null;
  const p = v as Record<string, unknown>;
  if (typeof p.name !== 'string' || !Array.isArray(p.ships) || !Array.isArray(p.knowledge) || !Array.isArray(p.shots)) {
    return null;
  }
  if (p.knowledge.length !== 10) return null;
  for (const row of p.knowledge) {
    if (!Array.isArray(row) || row.length !== 10) return null;
    for (const c of row) if (typeof c !== 'string' || !VALID_KNOWLEDGE.has(c)) return null;
  }
  for (const s of p.ships as unknown[]) {
    if (!s || typeof s !== 'object') return null;
    const ship = s as Record<string, unknown>;
    if (typeof ship.defId !== 'string' || !VALID_SHIP_IDS.has(ship.defId)) return null;
    if (!Array.isArray(ship.cells) || !ship.cells.every(isCoordLike)) return null;
    if (!Array.isArray(ship.hits) || !ship.hits.every(isCoordLike)) return null;
    if (typeof ship.sunk !== 'boolean') return null;
  }
  if (!p.shots.every(isCoordLike)) return null;
  return p as unknown as PlayerState;
}

/** Serialize a resumable game, or null for home/gameover (nothing to resume). */
export function serializeGameSnapshot(state: GameState): string | null {
  if (state.screen === 'home' || state.screen === 'gameover') return null;
  try {
    return JSON.stringify({
      version: GAME_SNAPSHOT_VERSION,
      screen: state.screen,
      settings: state.settings,
      players: state.players,
      placingPlayer: state.placingPlayer,
      activePlayer: state.activePlayer,
      pendingPlayer: state.pendingPlayer,
      privacyPurpose: state.privacyPurpose,
      winner: state.winner,
      log: state.log.slice(-50),
      lastShot: state.lastShot,
      salvoQuota: state.salvoQuota ?? 0,
      salvoShotsLeft: state.salvoShotsLeft ?? 0,
    });
  } catch {
    return null;
  }
}

/** Defensive parse: returns null (discard silently) for corrupt/legacy data. */
export function parseGameSnapshot(raw: string | null): GameState | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (parsed.version !== GAME_SNAPSHOT_VERSION) return null;
    const screen = parsed.screen;
    if (screen !== 'placement' && screen !== 'privacy' && screen !== 'battle') return null;
    const rawSettings = (parsed.settings ?? {}) as Partial<GameSettings>;
    const settings: GameSettings = {
      mode: rawSettings.mode === 'local' ? 'local' : 'ai',
      difficulty:
        rawSettings.difficulty === 'medium' || rawSettings.difficulty === 'hard'
          ? rawSettings.difficulty
          : 'easy',
      player1Name: sanitizeName(String(rawSettings.player1Name ?? ''), 'Player 1'),
      player2Name: sanitizeName(String(rawSettings.player2Name ?? ''), 'Player 2'),
      theme: isEraId(rawSettings.theme) ? rawSettings.theme : 'classic',
      salvo: rawSettings.salvo === true,
      fleetSize: rawSettings.fleetSize === 'quick' ? 'quick' : 'classic',
      extraShot: rawSettings.extraShot === true,
      soundEnabled: rawSettings.soundEnabled === true,
    };
    if (!Array.isArray(parsed.players) || parsed.players.length !== 2) return null;
    const p0 = validPlayer(parsed.players[0]);
    const p1 = validPlayer(parsed.players[1]);
    if (!p0 || !p1) return null;
    const toIndex = (v: unknown, dflt: 0 | 1): 0 | 1 => (v === 1 ? 1 : v === 0 ? 0 : dflt);
    const pending =
      parsed.pendingPlayer === 0 || parsed.pendingPlayer === 1 ? parsed.pendingPlayer : null;
    const privacyPurpose =
      parsed.privacyPurpose === 'placement' || parsed.privacyPurpose === 'battle'
        ? parsed.privacyPurpose
        : null;
    const log = Array.isArray(parsed.log)
      ? parsed.log.filter((l): l is string => typeof l === 'string').slice(-50)
      : [];
    let lastShot: GameState['lastShot'] = null;
    if (parsed.lastShot && typeof parsed.lastShot === 'object') {
      const ls = parsed.lastShot as Record<string, unknown>;
      if ((ls.by === 0 || ls.by === 1) && isCoordLike(ls.coord) && ls.result && typeof ls.result === 'object') {
        const r = ls.result as Record<string, unknown>;
        if (r.type === 'miss' || r.type === 'hit' || r.type === 'sunk' || r.type === 'win') {
          lastShot = {
            by: ls.by,
            coord: ls.coord,
            result: (r.type === 'sunk' || r.type === 'win'
              ? { type: r.type, shipId: typeof r.shipId === 'string' ? r.shipId : 'destroyer' }
              : { type: r.type }) as ShotResult,
          };
        }
      }
    }
    const num = (v: unknown): number =>
      typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0;
    return {
      screen,
      settings,
      players: [p0, p1],
      placingPlayer: toIndex(parsed.placingPlayer, 0),
      activePlayer: toIndex(parsed.activePlayer, 0),
      pendingPlayer: pending,
      privacyPurpose,
      winner: null,
      log,
      lastShot,
      salvoQuota: num(parsed.salvoQuota),
      salvoShotsLeft: num(parsed.salvoShotsLeft),
    };
  } catch {
    return null;
  }
}
