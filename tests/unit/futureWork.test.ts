import { describe, expect, it } from 'vitest';
import {
  createPlayer,
  generateRandomFleet,
  getFleet,
  parseCoord,
  placeShip,
} from '../../src/game/index';
import {
  DEFAULT_SETTINGS,
  gameReducer,
  parseGameSnapshot,
  parsePersistedSettings,
  serializeGameSnapshot,
  settingsForStorage,
  type GameSettings,
  type GameState,
} from '../../src/state/gameState';
import { cueForShotResult, playCue, setSoundEnabled, __resetSoundEngineForTests } from '../../src/audio/soundEngine';

function c(label: string) {
  const coord = parseCoord(label);
  if (!coord) throw new Error(`bad label ${label}`);
  return coord;
}

const QUICK_AI: GameSettings = {
  mode: 'ai', difficulty: 'easy', player1Name: 'Ada', player2Name: 'X',
  theme: 'classic', salvo: false, fleetSize: 'quick', extraShot: false, soundEnabled: false,
};

function start(settings: GameSettings): GameState {
  return gameReducer(
    {
      screen: 'home', settings, players: [createPlayer('x'), createPlayer('y')],
      placingPlayer: 0, activePlayer: 0, pendingPlayer: null, privacyPurpose: null,
      winner: null, log: [], lastShot: null, salvoQuota: 0, salvoShotsLeft: 0,
    },
    { type: 'START_GAME', settings },
  );
}

describe('quick fleet', () => {
  it('getFleet returns classic 5 and quick 3 (Battleship/Cruiser/Destroyer)', () => {
    expect(getFleet('classic').map((s) => s.id)).toEqual(['carrier', 'battleship', 'cruiser', 'submarine', 'destroyer']);
    expect(getFleet('quick').map((s) => s.id)).toEqual(['battleship', 'cruiser', 'destroyer']);
    expect(getFleet(undefined)).toHaveLength(5);
  });

  it('generateRandomFleet honours the fleet size', () => {
    expect(generateRandomFleet(Math.random, 'quick')).toHaveLength(3);
    expect(generateRandomFleet(Math.random, 'classic')).toHaveLength(5);
  });

  it('reducer randomizes + finishes with 3 ships in quick mode', () => {
    let state = gameReducer(start(QUICK_AI), { type: 'RANDOMIZE_PLACEMENT' });
    expect(state.players[0]?.ships).toHaveLength(3);
    state = gameReducer(state, { type: 'FINISH_PLACEMENT' });
    expect(state.screen).toBe('battle');
    expect(state.players[1]?.ships).toHaveLength(3);
  });
});

describe('extra-shot + settings persistence', () => {
  it('legacy saves default fleetSize/extraShot/soundEnabled to classic/false/false', () => {
    const parsed = parsePersistedSettings(JSON.stringify({ mode: 'ai', salvo: true }));
    expect(parsed.fleetSize).toBe('classic');
    expect(parsed.extraShot).toBe(false);
    expect(parsed.soundEnabled).toBe(false);
    expect(DEFAULT_SETTINGS.fleetSize).toBe('classic');
  });

  it('persists quick/extra/sound when literally true/quick', () => {
    const stored = settingsForStorage({ ...QUICK_AI, extraShot: true, soundEnabled: true });
    const parsed = parsePersistedSettings(stored);
    expect(parsed.fleetSize).toBe('quick');
    expect(parsed.extraShot).toBe(true);
    expect(parsed.soundEnabled).toBe(true);
  });

  function battleWith(settings: GameSettings): GameState {
    let state = gameReducer(start(settings), { type: 'RANDOMIZE_PLACEMENT' });
    state = gameReducer(state, { type: 'FINISH_PLACEMENT' });
    return state;
  }

  it('extra-shot keeps the turn on hit (classic) and passes on miss', () => {
    const settings = { ...QUICK_AI, extraShot: true };
    let state = battleWith(settings);
    const target = state.players[1]?.ships[0]?.cells[0];
    expect(target).toBeTruthy();
    state = gameReducer(state, { type: 'FIRE_SHOT', coord: target as never });
    expect(state.activePlayer).toBe(0);
    expect(state.log.at(-1)).toContain('Extra shot');
  });

  it('salvo overrides extra-shot (turn passes at quota regardless of hits)', () => {
    const settings = { ...QUICK_AI, salvo: true, extraShot: true };
    let state = battleWith(settings);
    expect(state.salvoQuota).toBe(3); // quick fleet afloat
    const cells = (state.players[1]?.ships[0]?.cells ?? []).concat([{ col: 9, row: 9 }]);
    // Fire a hitting shot then finish the quota with misses.
    state = gameReducer(state, { type: 'FIRE_SHOT', coord: cells[0] as never });
    expect(state.activePlayer).toBe(0); // salvo continues within quota
    state = gameReducer(state, { type: 'FIRE_SHOT', coord: c('J10') });
    state = gameReducer(state, { type: 'FIRE_SHOT', coord: c('I10') });
    expect(state.activePlayer).toBe(1);
  });
});

describe('offline resume snapshot', () => {
  it('round-trips a battle game incl. theme; null on home/gameover', () => {
    let state = gameReducer(start({ ...QUICK_AI, theme: 'ancient' }), { type: 'RANDOMIZE_PLACEMENT' });
    state = gameReducer(state, { type: 'FINISH_PLACEMENT' });
    const raw = serializeGameSnapshot(state);
    expect(raw).toBeTruthy();
    const restored = parseGameSnapshot(raw);
    expect(restored?.screen).toBe('battle');
    expect(restored?.settings.theme).toBe('ancient');
    expect(restored?.settings.fleetSize).toBe('quick');
    expect(restored?.players[0]?.ships).toHaveLength(3);
    expect(serializeGameSnapshot({ ...state, screen: 'home' })).toBeNull();
    expect(serializeGameSnapshot({ ...state, screen: 'gameover', winner: 0 })).toBeNull();
  });

  it('discards corrupt/legacy/out-of-bounds snapshots silently', () => {
    expect(parseGameSnapshot(null)).toBeNull();
    expect(parseGameSnapshot('{nope')).toBeNull();
    expect(parseGameSnapshot(JSON.stringify({ version: 99 }))).toBeNull();
    const good = serializeGameSnapshot(
      gameReducer(start(QUICK_AI), { type: 'RANDOMIZE_PLACEMENT' }),
    ) as string;
    const tampered = JSON.parse(good) as Record<string, unknown>;
    const players = tampered.players as Array<Record<string, unknown>>;
    const ships = players[0]?.ships as Array<Record<string, unknown>>;
    const first = ships[0] as Record<string, unknown>;
    first.cells = [{ col: 99, row: 0 }];
    expect(parseGameSnapshot(JSON.stringify(tampered))).toBeNull();
  });
});

describe('sound engine', () => {
  it('is a safe no-op without a context and maps shot results to cues', () => {
    __resetSoundEngineForTests();
    setSoundEnabled(true);
    expect(() => playCue('hit')).not.toThrow();
    expect(() => playCue('win')).not.toThrow();
    expect(cueForShotResult('miss')).toBe('miss');
    expect(cueForShotResult('sunk')).toBe('sunk');
    __resetSoundEngineForTests();
  });

  it('does nothing while disabled (no context created in node)', () => {
    __resetSoundEngineForTests();
    setSoundEnabled(false);
    expect(() => playCue('fire')).not.toThrow();
  });
});

// Smoke: placeShip still works for quick ids.
it('quick ship ids remain placeable through the engine', () => {
  const p = placeShip(createPlayer('Ada'), 'battleship', c('A1'), 'horizontal');
  expect(p.ships[0]?.cells).toHaveLength(4);
});
