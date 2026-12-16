import { BOARD_SIZE } from './constants';
import type { Coord } from './types';

export function isInBounds(coord: Coord): boolean {
  return (
    Number.isInteger(coord.col) &&
    Number.isInteger(coord.row) &&
    coord.col >= 0 &&
    coord.col < BOARD_SIZE &&
    coord.row >= 0 &&
    coord.row < BOARD_SIZE
  );
}

export function coordsEqual(a: Coord, b: Coord): boolean {
  return a.col === b.col && a.row === b.row;
}

export function coordKey(coord: Coord): string {
  return `${coord.col},${coord.row}`;
}

/** All 100 cells in row-major order (A1..J1, A2..J2, …). */
export function allCoords(): Coord[] {
  const cells: Coord[] = [];
  for (let row = 0; row < BOARD_SIZE; row++) {
    for (let col = 0; col < BOARD_SIZE; col++) {
      cells.push({ col, row });
    }
  }
  return cells;
}

/** In-bounds orthogonal neighbours, in N/E/S/W order. */
export function orthogonalNeighbors(coord: Coord): Coord[] {
  const candidates: Coord[] = [
    { col: coord.col, row: coord.row - 1 },
    { col: coord.col + 1, row: coord.row },
    { col: coord.col, row: coord.row + 1 },
    { col: coord.col - 1, row: coord.row },
  ];
  return candidates.filter(isInBounds);
}

/**
 * Parse a label like "B7" or "j10" (case-insensitive, surrounding whitespace
 * tolerated). Returns null for anything outside A1–J10.
 */
export function parseCoord(label: string): Coord | null {
  const match = /^([A-J])(10|[1-9])$/.exec(label.trim().toUpperCase());
  if (!match) {
    return null;
  }
  const col = (match[1] as string).charCodeAt(0) - 'A'.charCodeAt(0);
  const row = Number(match[2]) - 1;
  return { col, row };
}

/** Format a coordinate as its board label, e.g. {col:1,row:6} → "B7". Assumes in-bounds. */
export function formatCoord(coord: Coord): string {
  const letter = String.fromCharCode('A'.charCodeAt(0) + coord.col);
  return `${letter}${coord.row + 1}`;
}
