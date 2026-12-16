import { describe, expect, it } from 'vitest';
import { chooseShot } from '../../src/ai/index';
import {
  applyShot,
  createKnowledge,
  createPlayer,
  createRng,
  formatCoord,
  generateRandomFleet,
  getShipDef,
  parseCoord,
  remainingShips,
  type CellKnowledge,
  type Coord,
  type Difficulty,
  type PlayerState,
} from '../../src/game/index';

function c(label: string): Coord {
  const coord = parseCoord(label);
  if (!coord) throw new Error(`bad test label ${label}`);
  return coord;
}

function knowledgeWith(
  entries: Array<[label: string, state: CellKnowledge]>,
  fill: CellKnowledge = 'unknown',
): CellKnowledge[][] {
  const grid = Array.from({ length: 10 }, () => Array<CellKnowledge>(10).fill(fill));
  for (const [label, state] of entries) {
    const { col, row } = c(label);
    (grid[row] as CellKnowledge[])[col] = state;
  }
  return grid;
}

function remainingLengths(defender: PlayerState): number[] {
  return remainingShips(defender).map((s) => (getShipDef(s.defId) as NonNullable<ReturnType<typeof getShipDef>>).length);
}

describe('chooseShot invariants', () => {
  (['easy', 'medium', 'hard'] as Difficulty[]).forEach((difficulty) => {
    it(`${difficulty}: only picks unknown cells and throws when none remain`, () => {
      const knowledge = knowledgeWith(
        [
          ['A1', 'miss'],
          ['B2', 'hit'],
          ['C3', 'sunk'],
        ],
      );
      for (let seed = 1; seed <= 30; seed++) {
        const shot = chooseShot(knowledge, [5, 4, 3, 3, 2], difficulty, createRng(seed));
        expect(knowledge[shot.row]?.[shot.col]).toBe('unknown');
      }

      const full = knowledgeWith([], 'miss');
      expect(() => chooseShot(full, [2], difficulty, createRng(1))).toThrow(/No unknown cells/);
    });

    it(`${difficulty}: returns the only unknown cell`, () => {
      const knowledge = knowledgeWith([['J10', 'unknown']], 'miss');
      expect(chooseShot(knowledge, [2], difficulty, createRng(7))).toEqual(c('J10'));
    });
  });
});

describe('Medium strategy', () => {
  it('extends the axis of two collinear hits', () => {
    const knowledge = knowledgeWith(
      [
        ['B5', 'hit'],
        ['C5', 'hit'],
        ['A5', 'unknown'],
        ['D5', 'unknown'],
      ],
      'miss',
    );
    for (let seed = 1; seed <= 30; seed++) {
      const shot = chooseShot(knowledge, [5, 4, 3], 'medium', createRng(seed));
      expect(['A5', 'D5']).toContain(formatCoord(shot));
    }
  });

  it('fires orthogonally around an isolated hit', () => {
    const knowledge = knowledgeWith(
      [
        ['E5', 'hit'],
        ['D5', 'unknown'],
        ['F5', 'unknown'],
        ['E4', 'unknown'],
        ['E6', 'unknown'],
      ],
      'miss',
    );
    for (let seed = 1; seed <= 30; seed++) {
      const shot = chooseShot(knowledge, [5, 4, 3], 'medium', createRng(seed));
      expect(['D5', 'F5', 'E4', 'E6']).toContain(formatCoord(shot));
    }
  });

  it('hunts on checkerboard parity when there are no hits', () => {
    const knowledge = createKnowledge();
    for (let seed = 1; seed <= 30; seed++) {
      const shot = chooseShot(knowledge, [5, 4, 3, 3, 2], 'medium', createRng(seed));
      expect((shot.col + shot.row) % 2).toBe(0);
    }
  });
});

describe('Hard strategy', () => {
  it('targets cells next to an unsunk hit (placements must cover the hit)', () => {
    const knowledge = knowledgeWith([['E5', 'hit']]);
    for (let seed = 1; seed <= 30; seed++) {
      const shot = chooseShot(knowledge, [5, 4, 3, 3, 2], 'hard', createRng(seed));
      expect(['D5', 'F5', 'E4', 'E6']).toContain(formatCoord(shot));
    }
  });

  it('never targets cells that placements cannot cover (misses/sunk block)', () => {
    // Only A1 is unknown; every placement covering it hits a miss, so Hard
    // must fall back to that sole unknown cell rather than repeat a shot.
    const knowledge = knowledgeWith([['A1', 'unknown']], 'miss');
    expect(chooseShot(knowledge, [2], 'hard', createRng(3))).toEqual(c('A1'));
  });
});

describe('Hard vs Easy sanity (Sprint 4)', () => {
  function shotsToWin(difficulty: Difficulty, seed: number): number {
    let attacker = createPlayer('Attacker');
    let defender: PlayerState = {
      ...createPlayer('Defender'),
      ships: generateRandomFleet(createRng(seed * 7919)),
    };
    const rng = createRng(seed * 104729);
    for (let turn = 1; turn <= 100; turn++) {
      const shot = chooseShot(defender.knowledge, remainingLengths(defender), difficulty, rng);
      const out = applyShot(attacker, defender, shot);
      attacker = out.attacker;
      defender = out.defender;
      if (out.result.type === 'win') return turn;
    }
    throw new Error(`${difficulty} seed ${seed} did not finish`);
  }

  it('Hard sinks the fleet in fewer shots on average than Easy over the same fleets', () => {
    let hardTotal = 0;
    let easyTotal = 0;
    for (let seed = 1; seed <= 10; seed++) {
      hardTotal += shotsToWin('hard', seed);
      easyTotal += shotsToWin('easy', seed);
    }
    expect(hardTotal).toBeLessThan(easyTotal);
  });

  it('Hard responds quickly on a mid-game board', () => {
    const knowledge = createKnowledge();
    const start = performance.now();
    for (let i = 0; i < 20; i++) {
      chooseShot(knowledge, [5, 4, 3, 3, 2], 'hard', createRng(i + 1));
    }
    expect(performance.now() - start).toBeLessThan(2000);
  });
});

describe('full-game simulation (engine + AI)', () => {
  (['easy', 'medium', 'hard'] as Difficulty[]).forEach((difficulty) => {
    it(`${difficulty}: wins seeded games with no repeated shots`, () => {
      for (const seed of [1, 2, 3, 4, 5]) {
        let attacker = createPlayer('Attacker');
        let defender: PlayerState = {
          ...createPlayer('Defender'),
          ships: generateRandomFleet(createRng(seed * 7919)),
        };
        const rng = createRng(seed * 104729);
        let won = false;
        for (let turn = 0; turn < 100; turn++) {
          const shot = chooseShot(
            defender.knowledge,
            remainingLengths(defender),
            difficulty,
            rng,
          );
          const out = applyShot(attacker, defender, shot);
          attacker = out.attacker;
          defender = out.defender;
          if (out.result.type === 'win') {
            won = true;
            break;
          }
        }
        expect(won, `${difficulty} seed ${seed}`).toBe(true);
        const keys = attacker.shots.map(formatCoord);
        expect(new Set(keys).size).toBe(keys.length); // no repeats
        expect(attacker.shots.length).toBeLessThanOrEqual(100);
        expect(remainingShips(defender)).toHaveLength(0);
      }
    });
  });
});
