import type { CellKnowledge, Coord, FleetSize, ShipState } from '../game/index';

/** Online multiplayer protocol (Sprint A/B). Transport: Socket.IO.
 *  Snapshots are personalized per seat — own true board, opponent knowledge
 *  view, public log/stats/fleet-sunk state. Never opponent ship cells
 *  (except a sunk ship, whose cells become public knowledge). */

export interface RoomRules {
  salvo: boolean;
  fleetSize: FleetSize;
  extraShot: boolean;
}

export interface PublicShip {
  defId: string;
  length: number;
  sunk: boolean;
  /** Cells revealed once sunk; null while afloat. */
  cells: Coord[] | null;
}

export interface Identity {
  seat: 0 | 1;
  name: string;
}

export type RoomPhase = 'lobby' | 'placement' | 'battle' | 'gameover';

export interface PersonalizedSnapshot {
  roomCode: string;
  phase: RoomPhase;
  seat: 0 | 1;
  players: [Identity, Identity | null];
  rules: RoomRules;
  /** Own true fleet (full cells). */
  ownShips: ShipState[];
  /** Opponent fleet: sunk state + revealed cells only (no hidden positions). */
  opponentShips: PublicShip[];
  /** My knowledge of the opponent's board. */
  opponentKnowledge: CellKnowledge[][];
  /** Opponent's knowledge of my board (for my own-board rendering). */
  ownKnowledgeByOpponent: CellKnowledge[][];
  myShots: Coord[];
  opponentShots: Coord[];
  activeSeat: 0 | 1 | null;
  /** Salvo quota/shots-left snapshot for the active turn (0 in classic). */
  salvoQuota: number;
  salvoShotsLeft: number;
  myReady: boolean;
  opponentReady: boolean;
  log: string[];
  winnerSeat: 0 | 1 | null;
  rematchVotes: [boolean, boolean];
  opponentConnected: boolean;
  lastShot: { bySeat: 0 | 1; coord: Coord; resultType: string; shipId?: string } | null;
}

export interface ShotResultEvent {
  bySeat: 0 | 1;
  coord: Coord;
  result: { type: 'miss' } | { type: 'hit' } | { type: 'sunk' | 'win'; shipId: string };
  index: number;
  count: number;
}

export interface PresenceEvent {
  seat: 0 | 1;
  connected: boolean;
  /** Seconds of grace remaining when disconnected (-1 when connected). */
  graceSecondsLeft: number;
}

export interface ErrorEvent {
  code: string;
  message: string;
}

export interface CreateRoomPayload {
  name: string;
  rules: RoomRules;
}

export interface JoinRoomPayload {
  code: string;
  name: string;
}

export interface RejoinPayload {
  code: string;
  seatToken: string;
}

export interface JoinResult {
  roomCode: string;
  seat: 0 | 1;
  seatToken: string;
  snapshot: PersonalizedSnapshot;
}

export interface PlacementPayload {
  ships: Array<{ defId: string; start: Coord; orientation: 'horizontal' | 'vertical' }>;
}

export const ONLINE_EVENTS = {
  create: 'room:create',
  join: 'room:join',
  rejoin: 'room:rejoin',
  placementSubmit: 'placement:submit',
  shotFire: 'shot:fire',
  salvoFire: 'salvo:fire',
  turnEnd: 'turn:end',
  rematchVote: 'rematch:vote',
  roomLeave: 'room:leave',
  snapshot: 'room:snapshot',
  shotResult: 'shot:result',
  presence: 'opponent:presence',
  gameOver: 'game:over',
  error: 'error',
} as const;

export const SEAT_TOKEN_KEY_PREFIX = 'battleship-online-seat:';
export const GRACE_MS = 10 * 60 * 1000;
