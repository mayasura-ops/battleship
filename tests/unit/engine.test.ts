import { describe, expect, it } from 'vitest';
import {
  applyShot,
  canPlace,
  createPlayer,
  formatCoord,
  getShipDef,
  isPlacementLegal,
  parseCoord,
  placeShip,
  remainingShips,
  shipAt,
  type Coord,
  type PlayerState,
} from '../../src/game/index';

function c(label: string): Coord {
  const coord = parseCoord(label);
  if (!coord) throw new Error(`bad test label ${label}`);
  return coord;
}

function labels(cells: Coord[]): string[] {
  return cells.map(formatCoord);
}

/** A defender with just the Destroyer at A1–B1 (shortcut for shot tests). */
function defenderWithDestroyer(): PlayerState {
  return placeShip(createPlayer('Defender'), 'destroyer', c('A1'), 'horizontal');
}

describe('placement legality', () => {
  it('places a ship horizontally and vertically', () => {
    const p = placeShip(createPlayer('P'), 'carrier', c('A1'), 'horizontal');
    expect(labels((p.ships[0] as NonNullable<PlayerState['ships'][0]>).cells)).toEqual([
      'A1',
      'B1',
      'C1',
      'D1',
      'E1',
    ]);
    const p2 = placeShip(createPlayer('P'), 'destroyer', c('J9'), 'vertical');
    expect(labels((p2.ships[0] as NonNullable<PlayerState['ships'][0]>).cells)).toEqual([
      'J9',
      'J10',
    ]);
  });

  it('rejects placements that run off the board', () => {
    const p = createPlayer('P');
    expect(canPlace(p.ships, 'carrier', c('G1'), 'horizontal')).toBe(false); // G1..K1
    expect(canPlace(p.ships, 'destroyer', c('A10'), 'vertical')).toBe(false); // A10,A11
    expect(() => placeShip(p, 'carrier', c('G1'), 'horizontal')).toThrow(/Illegal placement/);
  });

  it('rejects overlapping placements', () => {
    const p = placeShip(createPlayer('P'), 'battleship', c('B2'), 'horizontal'); // B2..E2
    expect(canPlace(p.ships, 'cruiser', c('D1'), 'vertical')).toBe(false); // D1,D2,D3 overlaps D2
    expect(() => placeShip(p, 'cruiser', c('D1'), 'vertical')).toThrow(/Illegal placement/);
  });

  it('allows ships that touch, including diagonally (Decision 2)', () => {
    // Carrier along row 1; destroyer directly below it (orthogonal touch)
    // and diagonally touching the carrier's corner.
    let p = placeShip(createPlayer('P'), 'carrier', c('A1'), 'horizontal');
    p = placeShip(p, 'destroyer', c('B2'), 'horizontal'); // B2..C2 touches A1..E1
    expect(p.ships).toHaveLength(2);
    expect(isPlacementLegal(p.ships, [c('A3'), c('B3')])).toBe(true);

    const q = placeShip(createPlayer('P'), 'destroyer', c('B2'), 'vertical'); // B2,B3
    expect(canPlace(q.ships, 'carrier', c('A1'), 'horizontal')).toBe(true); // A1 touches B2 diagonally
  });

  it('rejects placing the same ship twice and unknown ship ids', () => {
    const p = placeShip(createPlayer('P'), 'destroyer', c('A1'), 'horizontal');
    expect(() => placeShip(p, 'destroyer', c('A5'), 'horizontal')).toThrow(/already placed/);
    expect(() => placeShip(p, 'dinghy', c('A5'), 'horizontal')).toThrow(/Unknown ship/);
    expect(canPlace(p.ships, 'dinghy', c('A5'), 'horizontal')).toBe(false);
  });

  it('does not mutate the input player when placing', () => {
    const p = createPlayer('P');
    const next = placeShip(p, 'destroyer', c('A1'), 'horizontal');
    expect(p.ships).toHaveLength(0);
    expect(next.ships).toHaveLength(1);
    expect(next).not.toBe(p);
  });

  it('places a full legal fleet manually', () => {
    let p = createPlayer('P');
    p = placeShip(p, 'carrier', c('A1'), 'horizontal');
    p = placeShip(p, 'battleship', c('A2'), 'horizontal'); // touching carrier: allowed
    p = placeShip(p, 'cruiser', c('C3'), 'vertical'); // C3,C4,C5
    p = placeShip(p, 'submarine', c('J6'), 'vertical'); // J6,J7,J8
    p = placeShip(p, 'destroyer', c('A10'), 'horizontal'); // A10,B10
    expect(p.ships.map((s) => s.defId)).toEqual([
      'carrier',
      'battleship',
      'cruiser',
      'submarine',
      'destroyer',
    ]);
    expect(remainingShips(p)).toHaveLength(5);
    expect(shipAt(p, c('D2'))?.defId).toBe('battleship');
    expect(shipAt(p, c('F5'))).toBeUndefined();
  });
});

describe('applyShot', () => {
  it('resolves a miss and records knowledge + shot', () => {
    const attacker = createPlayer('Attacker');
    const defender = defenderWithDestroyer();
    const { attacker: a2, defender: d2, result } = applyShot(attacker, defender, c('E5'));
    expect(result).toEqual({ type: 'miss' });
    expect(d2.knowledge[4]?.[4]).toBe('miss');
    expect(a2.shots).toEqual([c('E5')]);
    expect(remainingShips(d2)).toHaveLength(1);
  });

  it('resolves a non-final hit', () => {
    const { defender: d2, result } = applyShot(
      createPlayer('A'),
      defenderWithDestroyer(),
      c('A1'),
    );
    expect(result).toEqual({ type: 'hit' });
    expect(d2.knowledge[0]?.[0]).toBe('hit');
    expect(d2.ships[0]?.hits).toEqual([c('A1')]);
    expect(d2.ships[0]?.sunk).toBe(false);
  });

  it('resolves a sinking, reveals the ship, and drops it from remaining ships', () => {
    let attacker = createPlayer('A');
    let defender = placeShip(defenderWithDestroyer(), 'cruiser', c('A3'), 'horizontal');
    ({ attacker, defender } = applyShot(attacker, defender, c('A1')));
    const out = applyShot(attacker, defender, c('B1'));
    expect(out.result).toEqual({ type: 'sunk', shipId: 'destroyer' });
    expect(out.defender.knowledge[0]?.[0]).toBe('sunk');
    expect(out.defender.knowledge[0]?.[1]).toBe('sunk');
    expect(out.defender.ships.find((s) => s.defId === 'destroyer')?.sunk).toBe(true);
    expect(remainingShips(out.defender).map((s) => s.defId)).toEqual(['cruiser']);
  });

  it('resolves a win when the last ship sinks', () => {
    let attacker = createPlayer('A');
    let defender = defenderWithDestroyer();
    ({ attacker, defender } = applyShot(attacker, defender, c('B1')));
    const out = applyShot(attacker, defender, c('A1'));
    expect(out.result).toEqual({ type: 'win', shipId: 'destroyer' });
    expect(remainingShips(out.defender)).toHaveLength(0);
  });

  it('rejects firing at an already-targeted cell (miss, hit, or sunk)', () => {
    const attacker = createPlayer('A');
    const defender = defenderWithDestroyer();
    const miss = applyShot(attacker, defender, c('E5'));
    expect(() => applyShot(miss.attacker, miss.defender, c('E5'))).toThrow(/already targeted/);

    const hit = applyShot(attacker, defender, c('A1'));
    expect(() => applyShot(hit.attacker, hit.defender, c('A1'))).toThrow(/already targeted/);

    let a = hit.attacker;
    let d = hit.defender;
    ({ attacker: a, defender: d } = applyShot(a, d, c('B1'))); // sinks (and wins) destroyer
    expect(() => applyShot(a, d, c('A1'))).toThrow(/already targeted/);
  });

  it('rejects out-of-bounds shots', () => {
    const attacker = createPlayer('A');
    const defender = defenderWithDestroyer();
    expect(() => applyShot(attacker, defender, { col: 10, row: 0 })).toThrow(RangeError);
    expect(() => applyShot(attacker, defender, { col: 0, row: -1 })).toThrow(RangeError);
  });

  it('does not mutate either input player', () => {
    const attacker = createPlayer('A');
    const defender = defenderWithDestroyer();
    applyShot(attacker, defender, c('A1'));
    expect(attacker.shots).toHaveLength(0);
    expect(defender.ships[0]?.hits).toHaveLength(0);
    expect(defender.knowledge[0]?.[0]).toBe('unknown');
  });

  it('turn order is the caller\u2019s concern: hits do not auto-extend the turn (Decision 1)', () => {
    // The engine resolves exactly one shot per call and never schedules
    // another shot for the attacker; alternating is driven by game state.
    const { attacker } = applyShot(createPlayer('A'), defenderWithDestroyer(), c('A1'));
    expect(attacker.shots).toHaveLength(1);
    expect(getShipDef('carrier')?.length).toBe(5);
  });
});
