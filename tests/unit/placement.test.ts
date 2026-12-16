import { describe, expect, it } from 'vitest';
import {
  FLEET,
  FLEET_CELL_COUNT,
  createRng,
  formatCoord,
  generateRandomFleet,
  isInBounds,
  legalPlacements,
  type ShipState,
} from '../../src/game/index';

function expectValidShip(ship: ShipState): void {
  const def = FLEET.find((s) => s.id === ship.defId);
  if (!def) throw new Error(`unknown ship ${ship.defId}`);
  expect(ship.cells).toHaveLength(def.length);
  ship.cells.forEach((cell) => expect(isInBounds(cell)).toBe(true));

  const rows = new Set(ship.cells.map((cell) => cell.row));
  const cols = new Set(ship.cells.map((cell) => cell.col));
  // Straight run: exactly one row (horizontal) or one column (vertical).
  expect(rows.size === 1 || cols.size === 1).toBe(true);
  const axis = [...(rows.size === 1 ? ship.cells.map((cell) => cell.col) : ship.cells.map((cell) => cell.row))].sort(
    (x, y) => x - y,
  );
  axis.forEach((value, i) => {
    if (i > 0) expect(value).toBe((axis[i - 1] as number) + 1); // contiguous, no gaps
  });
}

describe('generateRandomFleet', () => {
  it('generates a complete, legal fleet for many seeds', () => {
    expect(FLEET_CELL_COUNT).toBe(17);
    for (let seed = 1; seed <= 200; seed++) {
      const ships = generateRandomFleet(createRng(seed));
      expect(ships.map((s) => s.defId)).toEqual(FLEET.map((s) => s.id));
      ships.forEach(expectValidShip);
      const keys = ships.flatMap((s) => s.cells.map(formatCoord));
      expect(keys).toHaveLength(17);
      expect(new Set(keys).size).toBe(17); // no overlaps anywhere
      ships.forEach((s) => {
        expect(s.hits).toEqual([]);
        expect(s.sunk).toBe(false);
      });
    }
  });

  it('is reproducible for a given seed', () => {
    const a = generateRandomFleet(createRng(42)).map((s) => s.cells.map(formatCoord));
    const b = generateRandomFleet(createRng(42)).map((s) => s.cells.map(formatCoord));
    expect(a).toEqual(b);
  });

  it('works with the default Math.random source', () => {
    expect(generateRandomFleet()).toHaveLength(5);
  });
});

describe('legalPlacements', () => {
  it('counts the empty-board placements for the Destroyer (length 2)', () => {
    // 10 rows × 9 horizontal starts + 10 cols × 9 vertical starts.
    expect(legalPlacements('destroyer', [])).toHaveLength(180);
  });

  it('excludes placements overlapping an existing ship', () => {
    const existing: ShipState[] = [
      {
        defId: 'carrier',
        cells: [0, 1, 2, 3, 4].map((col) => ({ col, row: 0 })),
        hits: [],
        sunk: false,
      },
    ];
    const placements = legalPlacements('battleship', existing);
    const overlapping = placements.filter((cells) =>
      cells.some((cell) => cell.row === 0 && cell.col <= 4),
    );
    expect(overlapping).toHaveLength(0);
  });
});
