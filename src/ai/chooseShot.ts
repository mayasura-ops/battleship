import { BOARD_SIZE } from '../game/constants';
import {
  allCoords,
  coordKey,
  isInBounds,
  orthogonalNeighbors,
} from '../game/coords';
import { pickRandom, type Rng } from '../game/rng';
import type { CellKnowledge, Coord, Difficulty } from '../game/types';

/**
 * Choose the AI's next shot from its knowledge view of the opponent's board.
 *
 * `knowledge[row][col]` follows the engine convention. `remainingLengths`
 * are the lengths of the opponent's ships not yet sunk (the Medium/Hard
 * strategies use them; Easy ignores them). `rng` defaults to `Math.random`;
 * pass a seeded RNG for reproducible games.
 *
 * Invariants for every difficulty: the returned cell is `unknown` in the
 * knowledge view (so the AI can never fire twice at the same cell).
 * Throws if no unknown cell remains.
 */
export function chooseShot(
  knowledge: readonly (readonly CellKnowledge[])[],
  remainingLengths: readonly number[],
  difficulty: Difficulty,
  rng: Rng = Math.random,
): Coord {
  const unknown = unknownCells(knowledge);
  if (unknown.length === 0) {
    throw new Error('No unknown cells remain to target');
  }
  switch (difficulty) {
    case 'easy':
      return pickRandom(rng, unknown);
    case 'medium':
      return mediumShot(knowledge, unknown, rng);
    case 'hard':
      return hardShot(knowledge, unknown, remainingLengths, rng);
  }
}

function cellAt(knowledge: readonly (readonly CellKnowledge[])[], coord: Coord): CellKnowledge {
  return (knowledge[coord.row] as readonly CellKnowledge[])[coord.col] as CellKnowledge;
}

function unknownCells(knowledge: readonly (readonly CellKnowledge[])[]): Coord[] {
  return allCoords().filter((c) => cellAt(knowledge, c) === 'unknown');
}

/**
 * Hunt/target (docs/PLAN.md §6):
 * - With unsunk hits (>=2 in a straight run), fire at the unknown cells that
 *   extend that run.
 * - With isolated hits, fire at an unknown orthogonal neighbour of a hit.
 * - Otherwise hunt on checkerboard parity, falling back to any unknown cell.
 */
function mediumShot(
  knowledge: readonly (readonly CellKnowledge[])[],
  unknown: Coord[],
  rng: Rng,
): Coord {
  const hits = allCoords().filter((c) => cellAt(knowledge, c) === 'hit');

  if (hits.length > 0) {
    const hitKeys = new Set(hits.map(coordKey));
    const axisCandidates = new Map<string, Coord>();
    const consider = (coord: Coord) => {
      if (isInBounds(coord) && cellAt(knowledge, coord) === 'unknown') {
        axisCandidates.set(coordKey(coord), coord);
      }
    };

    for (const hit of hits) {
      // Horizontal run containing this hit extends left/right.
      if (
        hitKeys.has(coordKey({ col: hit.col - 1, row: hit.row })) ||
        hitKeys.has(coordKey({ col: hit.col + 1, row: hit.row }))
      ) {
        let startCol = hit.col;
        while (hitKeys.has(coordKey({ col: startCol - 1, row: hit.row }))) startCol--;
        let endCol = hit.col;
        while (hitKeys.has(coordKey({ col: endCol + 1, row: hit.row }))) endCol++;
        consider({ col: startCol - 1, row: hit.row });
        consider({ col: endCol + 1, row: hit.row });
      }
      // Vertical run containing this hit extends up/down.
      if (
        hitKeys.has(coordKey({ col: hit.col, row: hit.row - 1 })) ||
        hitKeys.has(coordKey({ col: hit.col, row: hit.row + 1 }))
      ) {
        let startRow = hit.row;
        while (hitKeys.has(coordKey({ col: hit.col, row: startRow - 1 }))) startRow--;
        let endRow = hit.row;
        while (hitKeys.has(coordKey({ col: hit.col, row: endRow + 1 }))) endRow++;
        consider({ col: hit.col, row: startRow - 1 });
        consider({ col: hit.col, row: endRow + 1 });
      }
    }

    if (axisCandidates.size > 0) {
      return pickRandom(rng, [...axisCandidates.values()]);
    }

    const neighbourCandidates = new Map<string, Coord>();
    for (const hit of hits) {
      for (const n of orthogonalNeighbors(hit)) {
        if (cellAt(knowledge, n) === 'unknown') {
          neighbourCandidates.set(coordKey(n), n);
        }
      }
    }
    if (neighbourCandidates.size > 0) {
      return pickRandom(rng, [...neighbourCandidates.values()]);
    }
    // Hits exist but every neighbour is known: fall through to hunting.
  }

  const parityCells = unknown.filter((c) => (c.col + c.row) % 2 === 0);
  return pickRandom(rng, parityCells.length > 0 ? parityCells : unknown);
}

/**
 * Probability density (docs/PLAN.md §6): enumerate every placement of every
 * remaining ship consistent with the knowledge view (never covering a miss
 * or a sunk ship; covering at least one unsunk hit when hits exist), score
 * each unknown cell by how many placements cover it, and fire the highest
 * scoring cell (ties broken randomly). Falls back to any unknown cell if the
 * knowledge view is inconsistent with the remaining lengths.
 */
function hardShot(
  knowledge: readonly (readonly CellKnowledge[])[],
  unknown: Coord[],
  remainingLengths: readonly number[],
  rng: Rng,
): Coord {
  if (remainingLengths.length === 0) {
    return pickRandom(rng, unknown);
  }

  const hits = allCoords().filter((c) => cellAt(knowledge, c) === 'hit');
  const hasHits = hits.length > 0;
  const scores: number[][] = Array.from({ length: BOARD_SIZE }, () =>
    Array<number>(BOARD_SIZE).fill(0),
  );

  const consistent = (cells: Coord[]): boolean => {
    let coversHit = false;
    for (const cell of cells) {
      const state = cellAt(knowledge, cell);
      if (state === 'miss' || state === 'sunk') {
        return false;
      }
      if (state === 'hit') {
        coversHit = true;
      }
    }
    return !hasHits || coversHit;
  };

  const scorePlacement = (cells: Coord[]): void => {
    if (!consistent(cells)) {
      return;
    }
    for (const cell of cells) {
      if (cellAt(knowledge, cell) === 'unknown') {
        const row = scores[cell.row] as number[];
        row[cell.col] = (row[cell.col] as number) + 1;
      }
    }
  };

  for (const length of remainingLengths) {
    if (!Number.isInteger(length) || length <= 0 || length > BOARD_SIZE) {
      continue;
    }
    for (let row = 0; row < BOARD_SIZE; row++) {
      for (let col = 0; col <= BOARD_SIZE - length; col++) {
        scorePlacement(Array.from({ length }, (_, i) => ({ col: col + i, row })));
      }
    }
    for (let col = 0; col < BOARD_SIZE; col++) {
      for (let row = 0; row <= BOARD_SIZE - length; row++) {
        scorePlacement(Array.from({ length }, (_, i) => ({ col, row: row + i })));
      }
    }
  }

  let bestScore = 0;
  const bestCells: Coord[] = [];
  for (const cell of unknown) {
    const score = (scores[cell.row] as number[])[cell.col] as number;
    if (score > bestScore) {
      bestScore = score;
      bestCells.length = 0;
      bestCells.push(cell);
    } else if (score === bestScore && score > 0) {
      bestCells.push(cell);
    }
  }

  return bestCells.length > 0 ? pickRandom(rng, bestCells) : pickRandom(rng, unknown);
}
