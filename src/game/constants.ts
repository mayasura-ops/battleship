import type { ShipDef } from './types';

export const BOARD_SIZE = 10;

/** Classic fleet (see docs/GAME_RULES.md §2). Order matters: largest first,
 *  which also makes random generation most reliable. */
export const FLEET: readonly ShipDef[] = [
  { id: 'carrier', name: 'Carrier', length: 5 },
  { id: 'battleship', name: 'Battleship', length: 4 },
  { id: 'cruiser', name: 'Cruiser', length: 3 },
  { id: 'submarine', name: 'Submarine', length: 3 },
  { id: 'destroyer', name: 'Destroyer', length: 2 },
];

export const SHIP_IDS: readonly string[] = FLEET.map((s) => s.id);

/** Total ship cells in a full fleet: 5 + 4 + 3 + 3 + 2 = 17. */
export const FLEET_CELL_COUNT = FLEET.reduce((sum, s) => sum + s.length, 0);
