import { getFleet, type FleetSize } from './constants';
import { allCoords } from './coords';
import { cellsForPlacement, isPlacementLegal } from './engine';
import { pickRandom, type Rng } from './rng';
import type { Coord, Orientation, ShipState } from './types';

const ORIENTATIONS: readonly Orientation[] = ['horizontal', 'vertical'];

/** Every legal placement (as cell lists) for `defId` given the ships already placed. */
export function legalPlacements(
  defId: string,
  existingShips: readonly ShipState[],
): Coord[][] {
  const placements: Coord[][] = [];
  for (const start of allCoords()) {
    for (const orientation of ORIENTATIONS) {
      const cells = cellsForPlacement(defId, start, orientation);
      if (isPlacementLegal(existingShips, cells)) {
        placements.push(cells);
      }
    }
  }
  return placements;
}

/**
 * Generate a complete, legal fleet using `rng` (defaults to `Math.random`):
 * ships are placed largest-first, each uniformly at random among its legal
 * placements. The whole fleet is retried if a dead end is hit (vanishingly
 * rare on a 10×10 board), so this always returns a valid fleet.
 */
export function generateRandomFleet(
  rng: Rng = Math.random,
  fleetSize: FleetSize = 'classic',
): ShipState[] {
  const fleet = getFleet(fleetSize);
  for (let attempt = 0; attempt < 100; attempt++) {
    const ships: ShipState[] = [];
    let complete = true;
    for (const def of fleet) {
      const placements = legalPlacements(def.id, ships);
      if (placements.length === 0) {
        complete = false;
        break;
      }
      const cells = pickRandom(rng, placements) as Coord[];
      ships.push({ defId: def.id, cells, hits: [], sunk: false });
    }
    if (complete) {
      return ships;
    }
  }
  throw new Error('Failed to generate a random fleet after 100 attempts');
}

/**
 * Randomly place one ship of `defId` among the legal placements given the
 * already-placed ships. Returns null if no placement is legal.
 */
export function randomPlacementFor(
  defId: string,
  existingShips: readonly ShipState[],
  rng: Rng = Math.random,
): ShipState | null {
  const placements = legalPlacements(defId, existingShips);
  if (placements.length === 0) {
    return null;
  }
  const cells = pickRandom(rng, placements) as Coord[];
  return { defId, cells, hits: [], sunk: false };
}
