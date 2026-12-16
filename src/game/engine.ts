import { BOARD_SIZE, FLEET } from './constants';
import { coordKey, coordsEqual, formatCoord, isInBounds } from './coords';
import type {
  CellKnowledge,
  Coord,
  Orientation,
  PlayerState,
  ShipDef,
  ShipState,
  ShotResult,
} from './types';

/** A fresh 10×10 knowledge grid with every cell `unknown`. Each row is its own array. */
export function createKnowledge(): CellKnowledge[][] {
  return Array.from({ length: BOARD_SIZE }, () =>
    Array<CellKnowledge>(BOARD_SIZE).fill('unknown'),
  );
}

export function createPlayer(name: string): PlayerState {
  return { name, ships: [], knowledge: createKnowledge(), shots: [] };
}

export function getShipDef(defId: string): ShipDef | undefined {
  return FLEET.find((s) => s.id === defId);
}

/**
 * Cells a ship would occupy starting at `start` extending right (horizontal)
 * or down (vertical). Cells may be out of bounds — legality is checked by
 * `isPlacementLegal`. Throws for an unknown ship id.
 */
export function cellsForPlacement(
  defId: string,
  start: Coord,
  orientation: Orientation,
): Coord[] {
  const def = getShipDef(defId);
  if (!def) {
    throw new Error(`Unknown ship id: ${defId}`);
  }
  return Array.from({ length: def.length }, (_, i) =>
    orientation === 'horizontal'
      ? { col: start.col + i, row: start.row }
      : { col: start.col, row: start.row + i },
  );
}

/**
 * A placement is legal iff every cell is in bounds, the cells are distinct,
 * and none overlaps an already-placed ship. Touching ships — including
 * diagonally — is allowed (docs/GAME_RULES.md, Decision 2).
 */
export function isPlacementLegal(
  existingShips: readonly ShipState[],
  cells: readonly Coord[],
): boolean {
  if (cells.length === 0 || !cells.every(isInBounds)) {
    return false;
  }
  if (new Set(cells.map(coordKey)).size !== cells.length) {
    return false;
  }
  const occupied = new Set(existingShips.flatMap((s) => s.cells.map(coordKey)));
  return cells.every((c) => !occupied.has(coordKey(c)));
}

/** True iff ship `defId` could legally be placed at `start`/`orientation` given `ships`. */
export function canPlace(
  ships: readonly ShipState[],
  defId: string,
  start: Coord,
  orientation: Orientation,
): boolean {
  if (!getShipDef(defId)) {
    return false;
  }
  return isPlacementLegal(ships, cellsForPlacement(defId, start, orientation));
}

/**
 * Return a new player state with the ship placed. Throws if the ship id is
 * unknown, the ship is already placed, or the placement is illegal.
 * The input player is not mutated.
 */
export function placeShip(
  player: PlayerState,
  defId: string,
  start: Coord,
  orientation: Orientation,
): PlayerState {
  const def = getShipDef(defId);
  if (!def) {
    throw new Error(`Unknown ship id: ${defId}`);
  }
  if (player.ships.some((s) => s.defId === defId)) {
    throw new Error(`Ship already placed: ${def.name}`);
  }
  const cells = cellsForPlacement(defId, start, orientation);
  if (!isPlacementLegal(player.ships, cells)) {
    throw new Error(
      `Illegal placement for ${def.name} at ${formatCoord(start)} (${orientation})`,
    );
  }
  const ship: ShipState = { defId, cells, hits: [], sunk: false };
  return { ...player, ships: [...player.ships, ship] };
}

/** The ship occupying `coord` on this player's true board, if any. */
export function shipAt(player: PlayerState, coord: Coord): ShipState | undefined {
  return player.ships.find((s) => s.cells.some((c) => coordsEqual(c, coord)));
}

/** Ships not yet sunk. */
export function remainingShips(player: PlayerState): ShipState[] {
  return player.ships.filter((s) => !s.sunk);
}

export interface ApplyShotOutcome {
  attacker: PlayerState;
  defender: PlayerState;
  result: ShotResult;
}

/**
 * Fire `attacker`'s shot at `coord` on `defender`'s board.
 *
 * Updates, atomically and immutably:
 * - the defender's ship hits/sunk flags,
 * - the defender's knowledge view (the only view the attacker may render):
 *   miss, hit, or — on sinking — every cell of the sunk ship,
 * - the attacker's shot list.
 *
 * Result priority: win > sunk > hit > miss (win = the shot sinks the
 * defender's last remaining ship).
 *
 * Throws RangeError if `coord` is out of bounds, and Error if the cell was
 * already targeted. Neither input is mutated.
 */
export function applyShot(
  attacker: PlayerState,
  defender: PlayerState,
  coord: Coord,
): ApplyShotOutcome {
  if (!isInBounds(coord)) {
    throw new RangeError(`Coordinate out of bounds: ${JSON.stringify(coord)}`);
  }
  const prior: CellKnowledge = (defender.knowledge[coord.row] as CellKnowledge[])[coord.col] as CellKnowledge;
  if (prior !== 'unknown') {
    throw new Error(`Cell already targeted: ${formatCoord(coord)}`);
  }

  const newKnowledge = defender.knowledge.map((row) => [...row]);
  const shipIndex = defender.ships.findIndex((s) => s.cells.some((c) => coordsEqual(c, coord)));

  let result: ShotResult;
  let newShips = defender.ships;

  if (shipIndex === -1) {
    (newKnowledge[coord.row] as CellKnowledge[])[coord.col] = 'miss';
    result = { type: 'miss' };
  } else {
    const ship = defender.ships[shipIndex] as ShipState;
    const hits = [...ship.hits, { ...coord }];
    const sunk = hits.length === ship.cells.length;
    const updatedShip: ShipState = { ...ship, hits, sunk };

    if (sunk) {
      for (const cell of ship.cells) {
        (newKnowledge[cell.row] as CellKnowledge[])[cell.col] = 'sunk';
      }
    } else {
      (newKnowledge[coord.row] as CellKnowledge[])[coord.col] = 'hit';
    }

    newShips = defender.ships.map((s, i) => (i === shipIndex ? updatedShip : s));
    const allSunk = newShips.every((s) => s.sunk);
    result = allSunk
      ? { type: 'win', shipId: ship.defId }
      : sunk
        ? { type: 'sunk', shipId: ship.defId }
        : { type: 'hit' };
  }

  return {
    attacker: { ...attacker, shots: [...attacker.shots, { ...coord }] },
    defender: { ...defender, ships: newShips, knowledge: newKnowledge },
    result,
  };
}
