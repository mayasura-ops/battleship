import { describe, expect, it } from 'vitest';
import {
  allCoords,
  coordKey,
  formatCoord,
  isInBounds,
  orthogonalNeighbors,
  parseCoord,
} from '../../src/game/index';

describe('parseCoord / formatCoord', () => {
  it('parses valid labels', () => {
    expect(parseCoord('A1')).toEqual({ col: 0, row: 0 });
    expect(parseCoord('J10')).toEqual({ col: 9, row: 9 });
    expect(parseCoord('B7')).toEqual({ col: 1, row: 6 });
  });

  it('is case-insensitive and trims whitespace', () => {
    expect(parseCoord('  c5 ')).toEqual({ col: 2, row: 4 });
    expect(parseCoord('j10')).toEqual({ col: 9, row: 9 });
  });

  it('rejects invalid labels', () => {
    for (const bad of ['K1', 'A0', 'A11', '1A', '', 'A', '10A', 'B-3', 'AA1']) {
      expect(parseCoord(bad), bad).toBeNull();
    }
  });

  it('round-trips every cell on the board', () => {
    for (const coord of allCoords()) {
      expect(parseCoord(formatCoord(coord))).toEqual(coord);
    }
    expect(allCoords()).toHaveLength(100);
    expect(new Set(allCoords().map(coordKey)).size).toBe(100);
  });
});

describe('isInBounds', () => {
  it('accepts corners and centre', () => {
    for (const c of [
      { col: 0, row: 0 },
      { col: 9, row: 9 },
      { col: 9, row: 0 },
      { col: 0, row: 9 },
      { col: 5, row: 5 },
    ]) {
      expect(isInBounds(c)).toBe(true);
    }
  });

  it('rejects out-of-range and non-integer coordinates', () => {
    for (const c of [
      { col: -1, row: 0 },
      { col: 10, row: 0 },
      { col: 0, row: -1 },
      { col: 0, row: 10 },
      { col: 1.5, row: 2 },
    ]) {
      expect(isInBounds(c)).toBe(false);
    }
  });
});

describe('orthogonalNeighbors', () => {
  it('returns 4 neighbours in the centre, fewer at edges/corners', () => {
    expect(orthogonalNeighbors({ col: 5, row: 5 })).toHaveLength(4);
    expect(orthogonalNeighbors({ col: 0, row: 0 })).toHaveLength(2);
    expect(orthogonalNeighbors({ col: 0, row: 5 })).toHaveLength(3);
  });

  it('returns only in-bounds cells', () => {
    for (const n of orthogonalNeighbors({ col: 9, row: 9 })) {
      expect(isInBounds(n)).toBe(true);
    }
  });
});
