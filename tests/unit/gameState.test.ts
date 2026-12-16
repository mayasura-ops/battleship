import { describe, expect, it } from 'vitest';
import {
  createPlayer,
  parseCoord,
  placeShip,
  type Coord,
} from '../../src/game/index';
import {
  DEFAULT_SETTINGS,
  gameReducer,
  getPlayerStats,
  parsePersistedSettings,
  sanitizeName,
  settingsForStorage,
  type GameSettings,
  type GameState,
} from '../../src/state/gameState';

function c(label: string): Coord {
  const coord = parseCoord(label);
  if (!coord) throw new Error(`bad test label ${label}`);
  return coord;
}

const LOCAL: GameSettings = {
  mode: 'local',
  difficulty: 'medium',
  player1Name: 'Ada',
  player2Name: 'Bo',
  theme: 'classic',
  salvo: false,
  fleetSize: 'classic',
  extraShot: false,
  soundEnabled: false,
};

const AI: GameSettings = {
  mode: 'ai',
  difficulty: 'easy',
  player1Name: 'Ada',
  player2Name: 'Ignored',
  theme: 'classic',
  salvo: false,
  fleetSize: 'classic',
  extraShot: false,
  soundEnabled: false,
};

function start(settings: GameSettings): GameState {
  return gameReducer(
    {
      screen: 'home',
      settings,
      players: [createPlayer('x'), createPlayer('y')],
      placingPlayer: 0,
      activePlayer: 0,
      pendingPlayer: null,
      privacyPurpose: null,
      winner: null,
      log: [],
      lastShot: null,
      salvoQuota: 0,
      salvoShotsLeft: 0,
    },
    { type: 'START_GAME', settings },
  );
}

function fillPlacement(state: GameState): GameState {
  return gameReducer(state, { type: 'RANDOMIZE_PLACEMENT' });
}

describe('sanitizeName', () => {
  it('trims, truncates to 20 chars, and falls back when blank', () => {
    expect(sanitizeName('  Ada  ', 'Player 1')).toBe('Ada');
    expect(sanitizeName('   ', 'Player 1')).toBe('Player 1');
    expect(sanitizeName('a'.repeat(25), 'Player 1')).toHaveLength(20);
  });
});

describe('START_GAME', () => {
  it('creates named players; AI mode names the opponent Computer', () => {
    const local = start({
      mode: 'local',
      difficulty: 'easy',
      player1Name: '  Ada ',
      player2Name: '',
      theme: 'classic',
      salvo: false,
      fleetSize: 'classic',
      extraShot: false,
      soundEnabled: false,
    });
    expect(local.players[0]?.name).toBe('Ada');
    expect(local.players[1]?.name).toBe('Player 2');
    expect(local.screen).toBe('placement');

    const ai = start(AI);
    expect(ai.players[1]?.name).toBe('Computer');
  });
});

describe('local 2-player flow', () => {
  it('gates placement handover and battle start behind privacy screens', () => {
    let state = fillPlacement(start(LOCAL));
    expect(state.players[0]?.ships).toHaveLength(5);

    state = gameReducer(state, { type: 'FINISH_PLACEMENT' });
    expect(state.screen).toBe('privacy');
    expect(state.pendingPlayer).toBe(1);
    expect(state.privacyPurpose).toBe('placement');

    state = gameReducer(state, { type: 'PRIVACY_CONTINUE' });
    expect(state.screen).toBe('placement');
    expect(state.placingPlayer).toBe(1);
    expect(state.players[1]?.ships).toHaveLength(0);

    state = fillPlacement(state);
    state = gameReducer(state, { type: 'FINISH_PLACEMENT' });
    expect(state.screen).toBe('privacy');
    expect(state.pendingPlayer).toBe(0);
    expect(state.privacyPurpose).toBe('battle');

    state = gameReducer(state, { type: 'PRIVACY_CONTINUE' });
    expect(state.screen).toBe('battle');
    expect(state.activePlayer).toBe(0);
  });

  it('passes the turn behind a privacy screen after every shot, hit or miss', () => {
    let state = fillPlacement(start(LOCAL));
    state = gameReducer(state, { type: 'FINISH_PLACEMENT' });
    state = gameReducer(state, { type: 'PRIVACY_CONTINUE' });
    state = fillPlacement(state);
    state = gameReducer(state, { type: 'FINISH_PLACEMENT' });
    state = gameReducer(state, { type: 'PRIVACY_CONTINUE' });

    state = gameReducer(state, { type: 'FIRE_SHOT', coord: c('A1') });
    expect(state.screen).toBe('privacy');
    expect(state.pendingPlayer).toBe(1);
    expect(state.privacyPurpose).toBe('battle');

    state = gameReducer(state, { type: 'PRIVACY_CONTINUE' });
    expect(state.screen).toBe('battle');
    expect(state.activePlayer).toBe(1);

    // Re-firing the same cell as the other player is legal (different board).
    state = gameReducer(state, { type: 'FIRE_SHOT', coord: c('A1') });
    expect(state.screen).toBe('privacy');
    expect(state.pendingPlayer).toBe(0);
  });
});

describe('AI mode flow', () => {
  it('generates the computer fleet on finish and starts battle with no privacy gate', () => {
    let state = fillPlacement(start(AI));
    state = gameReducer(state, { type: 'FINISH_PLACEMENT' });
    expect(state.screen).toBe('battle');
    expect(state.players[1]?.ships).toHaveLength(5);
    expect(state.activePlayer).toBe(0);
  });

  it('alternates turns directly (no extra turn on hit)', () => {
    // Both players have a lone Destroyer at A1-B1.
    const p0 = placeShip(createPlayer('Ada'), 'destroyer', c('A1'), 'horizontal');
    const p1 = placeShip(createPlayer('Computer'), 'destroyer', c('A1'), 'horizontal');
    let state: GameState = {
      screen: 'battle',
      settings: AI,
      players: [p0, p1],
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

    state = gameReducer(state, { type: 'FIRE_SHOT', coord: c('A1') }); // hit!
    expect(state.activePlayer).toBe(1); // turn passed despite the hit
    expect(state.players[1]?.knowledge[0]?.[0]).toBe('hit');
    expect(state.log.at(-1)).toContain('hit!');

    state = gameReducer(state, { type: 'FIRE_SHOT', coord: c('J10') }); // computer misses
    expect(state.activePlayer).toBe(0);

    state = gameReducer(state, { type: 'FIRE_SHOT', coord: c('B1') }); // sinks last ship
    expect(state.screen).toBe('gameover');
    expect(state.winner).toBe(0);
    expect(state.log.at(-1)).toContain('wins!');

    // Stats: Ada fired 2 shots, 2 hits, 100% accuracy, 1 ship sunk.
    expect(getPlayerStats(state.players[0] as never, state.players[1] as never)).toEqual({
      shots: 2,
      hits: 2,
      accuracy: 100,
      shipsSunk: 1,
    });
  });

  it('rematch resets boards but keeps names, mode, and difficulty', () => {
    let state = fillPlacement(start(AI));
    state = gameReducer(state, { type: 'FINISH_PLACEMENT' });
    state = gameReducer(state, { type: 'REMATCH' });
    expect(state.screen).toBe('placement');
    expect(state.settings).toEqual(AI);
    expect(state.players[0]?.ships).toHaveLength(0);
    expect(state.players[1]?.ships).toHaveLength(0);
    expect(state.players[0]?.name).toBe('Ada');
  });
});

describe('persisted settings', () => {
  it('yields Classic for missing, empty, malformed and legacy (theme-less) data', () => {
    expect(parsePersistedSettings(null).theme).toBe('classic');
    expect(parsePersistedSettings('').theme).toBe('classic');
    expect(parsePersistedSettings('{not json').theme).toBe('classic');
    expect(
      parsePersistedSettings(
        JSON.stringify({ mode: 'local', difficulty: 'hard', player1Name: 'Ada' }),
      ).theme,
    ).toBe('classic');
  });

  it('ignores even a valid persisted theme', () => {
    const parsed = parsePersistedSettings(
      JSON.stringify({
        mode: 'local',
        difficulty: 'medium',
        player1Name: ' Ada ',
        player2Name: '',
        theme: 'modern',
      }),
    );
    expect(parsed).toEqual({
      mode: 'local',
      difficulty: 'medium',
      player1Name: 'Ada',
      player2Name: 'Player 2',
      theme: 'classic',
      salvo: false,
      fleetSize: 'classic',
      extraShot: false,
      soundEnabled: false,
    });
  });

  it('never serialises the theme', () => {
    const stored = settingsForStorage({ ...AI, theme: 'ancient' });
    expect(stored).not.toContain('theme');
    expect(parsePersistedSettings(stored)).toEqual({ ...AI, theme: 'classic' });
  });
});

describe('theme in game settings', () => {
  it('keeps a valid era on start and on rematch', () => {
    const settings: GameSettings = { ...AI, theme: 'medieval' };
    let state = start(settings);
    expect(state.settings.theme).toBe('medieval');
    state = gameReducer(state, { type: 'REMATCH' });
    expect(state.settings.theme).toBe('medieval');
  });

  it('falls back to Classic for an invalid era', () => {
    const state = start({ ...AI, theme: 'victorian' as GameSettings['theme'] });
    expect(state.settings.theme).toBe('classic');
    expect(DEFAULT_SETTINGS.theme).toBe('classic');
  });
});

describe('sinking log message', () => {
  function sinkDestroyer(theme: GameSettings['theme']): GameState {
    // Defender keeps a Cruiser afloat so sinking the Destroyer yields 'sunk',
    // not the game-ending 'win' result.
    const defender = placeShip(
      placeShip(createPlayer('Computer'), 'destroyer', c('A1'), 'horizontal'),
      'cruiser',
      c('D1'),
      'horizontal',
    );
    const base: GameState = {
      screen: 'battle',
      settings: { ...AI, theme },
      players: [createPlayer('Ada'), defender],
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
    let state = gameReducer(base, { type: 'FIRE_SHOT', coord: c('A1') }); // hit
    state = { ...state, activePlayer: 0 };
    return gameReducer(state, { type: 'FIRE_SHOT', coord: c('B1') }); // sunk
  }

  it('uses the classic name and phrase by default', () => {
    expect(sinkDestroyer('classic').log.at(-1)).toBe(
      'Ada fired at B1 and sunk the Destroyer!',
    );
  });

  it('uses the era name and sunk phrase in another era', () => {
    expect(sinkDestroyer('ancient').log.at(-1)).toBe(
      'Ada fired at B1 and sent the Penteconter to the bottom!',
    );
    expect(sinkDestroyer('modern').log.at(-1)).toBe(
      'Ada fired at B1 and sunk the Frigate!',
    );
  });
});

describe('salvo settings persistence', () => {
  it('defaults off for legacy/missing/invalid and on only for literal true', () => {
    expect(parsePersistedSettings(null).salvo).toBe(false);
    expect(parsePersistedSettings(JSON.stringify({ mode: 'ai' })).salvo).toBe(false);
    expect(parsePersistedSettings(JSON.stringify({ salvo: 'yes' })).salvo).toBe(false);
    expect(parsePersistedSettings(JSON.stringify({ salvo: true })).salvo).toBe(true);
    expect(DEFAULT_SETTINGS.salvo).toBe(false);
  });

  it('serialises salvo and accepts only boolean true on START_GAME', () => {
    expect(settingsForStorage({ ...AI, salvo: true })).toContain('"salvo":true');
    expect(parsePersistedSettings(settingsForStorage({ ...AI, salvo: true })).salvo).toBe(true);
    const on = start({ ...AI, salvo: true });
    expect(on.settings.salvo).toBe(true);
    const off = start({ ...AI, salvo: 'yes' as unknown as boolean });
    expect(off.settings.salvo).toBe(false);
  });
});

describe('salvo quota reducer', () => {
  const SALVO_AI: GameSettings = { ...AI, salvo: true };

  function salvoBattle(): GameState {
    let state = fillPlacement(start(SALVO_AI));
    state = gameReducer(state, { type: 'FINISH_PLACEMENT' });
    return state;
  }

  it('snapshots quota 5 at battle start and decrements per shot without passing turn', () => {
    let state = salvoBattle();
    expect(state.screen).toBe('battle');
    expect(state.salvoQuota).toBe(5);
    expect(state.salvoShotsLeft).toBe(5);
    state = gameReducer(state, { type: 'FIRE_SHOT', coord: c('A1') });
    expect(state.activePlayer).toBe(0);
    expect(state.salvoQuota).toBe(5);
    expect(state.salvoShotsLeft).toBe(4);
  });

  it('passes turn after quota shots and snapshots defender quota', () => {
    let state = salvoBattle();
    // Fire five guaranteed misses (cells with no AI ship) so the defender's
    // quota deterministically stays 5 regardless of the random fleet.
    const occupied = new Set(
      (state.players[1]?.ships ?? []).flatMap((s) => s.cells.map((cell) => `${cell.col},${cell.row}`)),
    );
    const misses: Coord[] = [];
    for (let row = 9; row >= 0 && misses.length < 5; row--) {
      for (let col = 9; col >= 0 && misses.length < 5; col--) {
        if (!occupied.has(`${col},${row}`)) misses.push({ col, row });
      }
    }
    for (const coord of misses) {
      state = gameReducer(state, { type: 'FIRE_SHOT', coord });
    }
    expect(state.activePlayer).toBe(1);
    expect(state.salvoQuota).toBe(5);
    expect(state.salvoShotsLeft).toBe(5);
  });

  it('END_TURN no-ops in Classic and before any shot; passes after >=1 salvo shot', () => {
    const classic = fillPlacement(start(AI));
    const classicBattle = gameReducer(classic, { type: 'FINISH_PLACEMENT' });
    expect(gameReducer(classicBattle, { type: 'END_TURN' })).toEqual(classicBattle);

    let state = salvoBattle();
    expect(gameReducer(state, { type: 'END_TURN' }).activePlayer).toBe(0);
    state = gameReducer(state, { type: 'FIRE_SHOT', coord: c('A10') });
    state = gameReducer(state, { type: 'END_TURN' });
    expect(state.activePlayer).toBe(1);
  });

  it('quota drops at next turn snapshot after opponent sinks your ship (local)', () => {
    // Deterministic fleets: both place on rows 1-5 via manual placement is
    // cumbersome; use randomize then script shots against known ships by
    // reading state (test-only) to sink Ada's destroyer with Bo's salvo.
    let state = fillPlacement(start({ ...LOCAL, salvo: true }));
    state = gameReducer(state, { type: 'FINISH_PLACEMENT' });
    state = gameReducer(state, { type: 'PRIVACY_CONTINUE' });
    state = fillPlacement(state);
    state = gameReducer(state, { type: 'FINISH_PLACEMENT' });
    state = gameReducer(state, { type: 'PRIVACY_CONTINUE' });
    expect(state.salvoQuota).toBe(5);
    // Ada fires 1 (END_TURN). Bo sinks Ada's destroyer across his salvo by
    // firing at its cells (found from state in test harness only).
    const adaDestroyer = state.players[0]?.ships.find((s) => s.defId === 'destroyer');
    expect(adaDestroyer).toBeTruthy();
    state = gameReducer(state, { type: 'FIRE_SHOT', coord: c('A10') });
    state = gameReducer(state, { type: 'END_TURN' });
    expect(state.screen).toBe('privacy');
    state = gameReducer(state, { type: 'PRIVACY_CONTINUE' });
    expect(state.salvoQuota).toBe(5); // Bo still has 5 afloat at his turn start
    for (const cell of adaDestroyer?.cells ?? []) {
      state = gameReducer(state, { type: 'FIRE_SHOT', coord: cell });
    }
    // Bo fired 2 of 5; end his turn early.
    state = gameReducer(state, { type: 'END_TURN' });
    state = gameReducer(state, { type: 'PRIVACY_CONTINUE' });
    // Ada's destroyer is sunk, so her next quota snapshots to 4.
    expect(state.players[0]?.ships.find((s) => s.defId === 'destroyer')?.sunk).toBe(true);
    expect(state.salvoQuota).toBe(4);
    expect(state.salvoShotsLeft).toBe(4);
  });
});

describe('EXIT_TO_HOME', () => {
  it('resets screen/players/quota/log but keeps settings incl salvo+theme', () => {
    let state = fillPlacement(start({ ...AI, salvo: true, theme: 'wwii' }));
    state = gameReducer(state, { type: 'FINISH_PLACEMENT' });
    state = gameReducer(state, { type: 'FIRE_SHOT', coord: c('A1') });
    const before = state.settings;
    state = gameReducer(state, { type: 'EXIT_TO_HOME' });
    expect(state.screen).toBe('home');
    expect(state.winner).toBeNull();
    expect(state.pendingPlayer).toBeNull();
    expect(state.lastShot).toBeNull();
    expect(state.log).toEqual([]);
    expect(state.salvoQuota).toBe(0);
    expect(state.salvoShotsLeft).toBe(0);
    expect(state.settings).toEqual(before);
    expect(state.players[0]?.ships).toHaveLength(0);
  });
});
