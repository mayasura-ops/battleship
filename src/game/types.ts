/** A board cell. `col` and `row` are 0-based: col 0 = A … 9 = J, row 0 = 1 … 9 = 10. */
export interface Coord {
  col: number;
  row: number;
}

export type Orientation = 'horizontal' | 'vertical';

export type Difficulty = 'easy' | 'medium' | 'hard';

/**
 * What the attacking player knows about a cell of the opponent's board.
 * Stored on the *defending* player's state: `defender.knowledge` is the
 * attacker's view of the defender (fog of war by construction).
 */
export type CellKnowledge = 'unknown' | 'miss' | 'hit' | 'sunk';

export interface ShipDef {
  id: string;
  name: string;
  length: number;
}

export interface ShipState {
  defId: string;
  /** All cells occupied by the ship, in order from the placement start. */
  cells: Coord[];
  /** Cells hit so far. */
  hits: Coord[];
  sunk: boolean;
}

export interface PlayerState {
  name: string;
  /** The player's own fleet (true board). Empty during placement setup. */
  ships: ShipState[];
  /** knowledge[row][col] — the opponent's view of this player's board. */
  knowledge: CellKnowledge[][];
  /** Shots fired by this player against the opponent, in firing order. */
  shots: Coord[];
}

export type ShotResult =
  | { type: 'miss' }
  | { type: 'hit' }
  | { type: 'sunk'; shipId: string }
  | { type: 'win'; shipId: string };
