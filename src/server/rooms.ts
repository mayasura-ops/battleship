import { createHash, randomUUID } from 'node:crypto';
import {
  applyShot,
  createPlayer,
  formatCoord,
  generateRandomFleet,
  getFleet,
  getShipDef,
  isInBounds,
  placeShip,
  salvoQuotaForPlayers,
  turnDecisionAfterShot,
  type Coord,
  type Orientation,
  type PlayerState,
  type ShotResult,
} from '../game/index';
import {
  GRACE_MS,
  type PersonalizedSnapshot,
  type PresenceEvent,
  type PublicShip,
  type RoomPhase,
  type RoomRules,
  type ShotResultEvent,
} from '../online/protocol';

export class RoomError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

interface PlacementInput {
  defId: string;
  start: Coord;
  orientation: Orientation;
}

interface SeatState {
  name: string;
  tokenHash: string;
  player: PlayerState;
  connected: boolean;
  ready: boolean;
  rematchVote: boolean;
  left: boolean;
  disconnectDeadline: number | null;
  timer: unknown;
}

interface Room {
  code: string;
  rules: RoomRules;
  phase: RoomPhase;
  seats: [SeatState | null, SeatState | null];
  activeSeat: 0 | 1;
  salvoQuota: number;
  salvoShotsLeft: number;
  salvoFired: number;
  winnerSeat: 0 | 1 | null;
  log: string[];
  lastShot: PersonalizedSnapshot['lastShot'];
  resolving: boolean;
}

export interface RoomServiceOptions {
  now?: () => number;
  graceMs?: number;
  rng?: () => number;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (h: unknown) => void;
}

const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export function sanitizeOnlineName(raw: string, fallback: string): string {
  const trimmed = String(raw ?? '').trim().slice(0, 20);
  return trimmed.length > 0 ? trimmed : fallback;
}

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function makeToken(): string {
  try {
    return randomUUID().replace(/-/g, '') + randomUUID().replace(/-/g, '');
  } catch {
    return Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
  }
}

/**
 * Transport-independent authoritative room service (Sprint A).
 * Holds both true boards server-side; snapshotFor() returns a personalized
 * view that never contains opponent ship cells for afloat ships.
 */
export class RoomService {
  private rooms = new Map<string, Room>();
  private nowFn: () => number;
  private graceMs: number;
  private rng: () => number;
  private setTimer: (fn: () => void, ms: number) => unknown;
  private clearTimer: (h: unknown) => void;

  constructor(options: RoomServiceOptions = {}) {
    this.nowFn = options.now ?? (() => Date.now());
    this.graceMs = options.graceMs ?? GRACE_MS;
    this.rng = options.rng ?? Math.random;
    this.setTimer =
      options.setTimer ??
      ((fn, ms) => {
        const t = setTimeout(fn, ms);
        (t as { unref?: () => void }).unref?.();
        return t;
      });
    this.clearTimer = options.clearTimer ?? ((h) => clearTimeout(h as never));
  }

  private genCode(): string {
    for (let attempt = 0; attempt < 100; attempt++) {
      let code = '';
      for (let i = 0; i < 6; i++) {
        code += CODE_ALPHABET[Math.floor(this.rng() * CODE_ALPHABET.length)] ?? 'A';
      }
      if (!this.rooms.has(code)) return code;
    }
    throw new RoomError('CODE_EXHAUSTED', 'Could not allocate a room code');
  }

  private get(code: string): Room {
    const room = this.rooms.get(String(code ?? '').trim().toUpperCase());
    if (!room) throw new RoomError('ROOM_NOT_FOUND', 'Room not found');
    return room;
  }

  has(code: string): boolean {
    return this.rooms.has(String(code ?? '').trim().toUpperCase());
  }

  deleteRoom(code: string): void {
    const room = this.rooms.get(String(code ?? '').trim().toUpperCase());
    if (room) {
      for (const seat of room.seats) this.clearSeatTimer(seat);
    }
    this.rooms.delete(String(code ?? '').trim().toUpperCase());
  }

  private clearSeatTimer(seat: SeatState | null): void {
    if (seat?.timer != null) {
      try {
        this.clearTimer(seat.timer);
      } catch {
        /* ignore */
      }
      seat.timer = null;
    }
  }

  createRoom(input: { name: string; rules: RoomRules }): {
    roomCode: string;
    seat: 0;
    seatToken: string;
    snapshot: PersonalizedSnapshot;
  } {
    const rules: RoomRules = {
      salvo: input.rules?.salvo === true,
      fleetSize: input.rules?.fleetSize === 'quick' ? 'quick' : 'classic',
      extraShot: input.rules?.extraShot === true,
    };
    const code = this.genCode();
    const token = makeToken();
    const name = sanitizeOnlineName(input.name, 'Player 1');
    const seat: SeatState = {
      name,
      tokenHash: hashToken(token),
      player: createPlayer(name),
      connected: true,
      ready: false,
      rematchVote: false,
      left: false,
      disconnectDeadline: null,
      timer: null,
    };
    const room: Room = {
      code,
      rules,
      phase: 'placement',
      seats: [seat, null],
      activeSeat: 0,
      salvoQuota: 0,
      salvoShotsLeft: 0,
      salvoFired: 0,
      winnerSeat: null,
      log: [`${name} created the room.`],
      lastShot: null,
      resolving: false,
    };
    this.rooms.set(code, room);
    return { roomCode: code, seat: 0, seatToken: token, snapshot: this.snapshotFor(code, 0) };
  }

  joinRoom(
    code: string,
    input: { name: string },
  ): { roomCode: string; seat: 1; seatToken: string; snapshot: PersonalizedSnapshot } {
    const room = this.get(code);
    if (room.seats[1]) throw new RoomError('ROOM_FULL', 'Room is full');
    const token = makeToken();
    const name = sanitizeOnlineName(input.name, 'Player 2');
    room.seats[1] = {
      name,
      tokenHash: hashToken(token),
      player: createPlayer(name),
      connected: true,
      ready: false,
      rematchVote: false,
      left: false,
      disconnectDeadline: null,
      timer: null,
    };
    room.log.push(`${name} joined the room.`);
    return { roomCode: room.code, seat: 1, seatToken: token, snapshot: this.snapshotFor(room.code, 1) };
  }

  rejoin(
    code: string,
    seatToken: string,
  ): { seat: 0 | 1; snapshot: PersonalizedSnapshot } {
    const room = this.get(code);
    const hash = hashToken(String(seatToken ?? ''));
    const seatIndex = room.seats.findIndex((s) => s && s.tokenHash === hash) as 0 | 1 | -1;
    if (seatIndex === -1) throw new RoomError('INVALID_TOKEN', 'Invalid seat token');
    const seat = room.seats[seatIndex] as SeatState;
    if (seat.left) throw new RoomError('INVALID_TOKEN', 'Seat has left the room');
    seat.connected = true;
    seat.disconnectDeadline = null;
    this.clearSeatTimer(seat);
    return { seat: seatIndex, snapshot: this.snapshotFor(room.code, seatIndex) };
  }

  submitPlacement(code: string, seat: 0 | 1, ships?: PlacementInput[]): PersonalizedSnapshot {
    const room = this.get(code);
    if (room.phase !== 'placement') throw new RoomError('WRONG_PHASE', 'Not in placement phase');
    const seatState = room.seats[seat];
    if (!seatState) throw new RoomError('NOT_SEATED', 'Seat is empty');
    const fleet = getFleet(room.rules.fleetSize);
    let player: PlayerState;
    if (!ships || ships.length === 0) {
      player = { ...seatState.player, ships: generateRandomFleet(this.rng, room.rules.fleetSize) };
    } else {
      if (ships.length !== fleet.length) {
        throw new RoomError('INVALID_PLACEMENT', `Expected ${fleet.length} ships`);
      }
      // Re-validate every ship through placeShip on a scratch player.
      let scratch = createPlayer(seatState.name);
      try {
        for (const s of ships) {
          scratch = placeShip(scratch, s.defId, s.start, s.orientation);
        }
      } catch (e) {
        throw new RoomError('INVALID_PLACEMENT', e instanceof Error ? e.message : 'Invalid placement');
      }
      // Ensure exactly the fleet for this room (no carrier in quick, etc.).
      const ids = new Set(scratch.ships.map((s) => s.defId));
      if (fleet.some((d) => !ids.has(d.id))) {
        throw new RoomError('INVALID_PLACEMENT', 'Fleet does not match room rules');
      }
      player = { ...seatState.player, ships: scratch.ships, knowledge: seatState.player.knowledge, shots: seatState.player.shots };
    }
    seatState.player = player;
    seatState.ready = true;
    room.log.push(`${seatState.name} placed their fleet.`);

    if (room.seats[0]?.ready && room.seats[1]?.ready) {
      room.phase = 'battle';
      room.activeSeat = 0;
      room.log.push('Battle started. Player 1 to fire.');
      this.snapshotSalvoQuota(room, 0);
    }
    return this.snapshotFor(room.code, seat);
  }

  private snapshotSalvoQuota(room: Room, seat: 0 | 1): void {
    if (!room.rules.salvo) {
      room.salvoQuota = 0;
      room.salvoShotsLeft = 0;
      room.salvoFired = 0;
      return;
    }
    const players = [room.seats[0]?.player as PlayerState, room.seats[1]?.player as PlayerState];
    const q = salvoQuotaForPlayers(players, seat);
    room.salvoQuota = q;
    room.salvoShotsLeft = q;
    room.salvoFired = 0;
  }

  private shotLog(shooterName: string, coord: Coord, result: ShotResult): string {
    const where = formatCoord(coord);
    switch (result.type) {
      case 'miss':
        return `${shooterName} fired at ${where}: miss.`;
      case 'hit':
        return `${shooterName} fired at ${where}: hit!`;
      case 'sunk': {
        const def = getShipDef(result.shipId);
        return `${shooterName} fired at ${where} and sunk the ${def?.name ?? result.shipId}!`;
      }
      case 'win': {
        const def = getShipDef(result.shipId);
        return `${shooterName} fired at ${where} and sunk the ${def?.name ?? result.shipId} — ${shooterName} wins!`;
      }
    }
  }

  private applyOne(
    room: Room,
    seat: 0 | 1,
    coord: Coord,
  ): { result: ShotResult; event: Omit<ShotResultEvent, 'index' | 'count'> } {
    const attackerSeat = room.seats[seat] as SeatState;
    const defenderSeat = room.seats[(1 - seat) as 0 | 1] as SeatState;
    let outcome;
    try {
      outcome = applyShot(attackerSeat.player, defenderSeat.player, coord);
    } catch (e) {
      throw new RoomError('INVALID_SHOT', e instanceof Error ? e.message : 'Invalid shot');
    }
    attackerSeat.player = outcome.attacker;
    defenderSeat.player = outcome.defender;
    room.log.push(this.shotLog(attackerSeat.name, coord, outcome.result));
    if (room.log.length > 100) room.log = room.log.slice(-100);
    room.lastShot = {
      bySeat: seat,
      coord: { ...coord },
      resultType: outcome.result.type,
      ...('shipId' in outcome.result ? { shipId: outcome.result.shipId } : {}),
    };
    return {
      result: outcome.result,
      event: { bySeat: seat, coord: { ...coord }, result: outcome.result },
    };
  }

  private passTurn(room: Room, toSeat: 0 | 1): void {
    room.activeSeat = toSeat;
    this.snapshotSalvoQuota(room, toSeat);
  }

  fireShot(code: string, seat: 0 | 1, coord: Coord): { results: ShotResultEvent[] } {
    const room = this.get(code);
    if (room.phase !== 'battle') throw new RoomError('WRONG_PHASE', 'Not in battle phase');
    if (room.activeSeat !== seat) throw new RoomError('NOT_YOUR_TURN', 'Not your turn');
    if (room.resolving) throw new RoomError('RESOLVING', 'Salvo resolving');
    if (room.rules.salvo) throw new RoomError('USE_SALVO', 'Salvo mode: use salvo:fire');
    if (!coord || !isInBounds(coord)) throw new RoomError('INVALID_SHOT', 'Coordinate out of bounds');
    const { result, event } = this.applyOne(room, seat, coord);
    const results: ShotResultEvent[] = [{ ...event, index: 0, count: 1 }];
    if (result.type === 'win') {
      room.phase = 'gameover';
      room.winnerSeat = seat;
      return { results };
    }
    const decision = turnDecisionAfterShot({
      salvo: false,
      extraShot: room.rules.extraShot,
      result,
      salvoShotsLeftAfter: 0,
      salvoQuota: 0,
    });
    if (decision.extraShotGranted) {
      room.log.push(`Extra shot for ${(room.seats[seat] as SeatState).name}!`);
    } else {
      this.passTurn(room, (1 - seat) as 0 | 1);
    }
    return { results };
  }

  fireSalvo(code: string, seat: 0 | 1, coords: Coord[]): { results: ShotResultEvent[] } {
    const room = this.get(code);
    if (room.phase !== 'battle') throw new RoomError('WRONG_PHASE', 'Not in battle phase');
    if (room.activeSeat !== seat) throw new RoomError('NOT_YOUR_TURN', 'Not your turn');
    if (room.resolving) throw new RoomError('RESOLVING', 'Salvo resolving');
    if (!room.rules.salvo) throw new RoomError('NOT_SALVO', 'Salvo is not enabled in this room');
    if (!Array.isArray(coords) || coords.length === 0) {
      throw new RoomError('INVALID_SALVO', 'No targets marked');
    }
    if (coords.length > room.salvoShotsLeft) {
      throw new RoomError('INVALID_SALVO', 'More targets than salvo quota');
    }
    // Pre-validate: in bounds, distinct, still unknown.
    const defender = (room.seats[(1 - seat) as 0 | 1] as SeatState).player;
    const seen = new Set<string>();
    for (const c of coords) {
      if (!c || !isInBounds(c)) throw new RoomError('INVALID_SALVO', 'Coordinate out of bounds');
      const key = `${c.col},${c.row}`;
      if (seen.has(key)) throw new RoomError('INVALID_SALVO', 'Duplicate target');
      seen.add(key);
      if (defender.knowledge[c.row]?.[c.col] !== 'unknown') {
        throw new RoomError('INVALID_SALVO', 'Target already fired at');
      }
    }
    room.resolving = true;
    const quotaAtStart = room.salvoQuota;
    const results: ShotResultEvent[] = [];
    try {
      for (let i = 0; i < coords.length; i++) {
        const coord = coords[i] as Coord;
        const { result, event } = this.applyOne(room, seat, coord);
        results.push({ ...event, index: i, count: coords.length });
        room.salvoShotsLeft = Math.max(0, room.salvoShotsLeft - 1);
        room.salvoFired += 1;
        if (result.type === 'win') {
          room.phase = 'gameover';
          room.winnerSeat = seat;
          break;
        }
      }
    } finally {
      room.resolving = false;
    }
    if (room.phase !== 'gameover' && room.salvoFired >= quotaAtStart && quotaAtStart > 0) {
      this.passTurn(room, (1 - seat) as 0 | 1);
    }
    // If fewer than quota were fired, the turn stays until turn:end.
    return { results };
  }

  endTurn(code: string, seat: 0 | 1): void {
    const room = this.get(code);
    if (room.phase !== 'battle') throw new RoomError('WRONG_PHASE', 'Not in battle phase');
    if (room.activeSeat !== seat) throw new RoomError('NOT_YOUR_TURN', 'Not your turn');
    if (!room.rules.salvo) throw new RoomError('NOT_SALVO', 'End-turn is only for Salvo');
    if (room.salvoFired < 1) throw new RoomError('NOTHING_FIRED', 'Fire at least one shot first');
    this.passTurn(room, (1 - seat) as 0 | 1);
  }

  rematchVote(code: string, seat: 0 | 1, vote = true): PersonalizedSnapshot {
    const room = this.get(code);
    if (room.phase !== 'gameover') throw new RoomError('WRONG_PHASE', 'Rematch only after game over');
    const seatState = room.seats[seat];
    if (!seatState) throw new RoomError('NOT_SEATED', 'Seat is empty');
    seatState.rematchVote = vote;
    if (room.seats[0]?.rematchVote && room.seats[1]?.rematchVote) {
      for (const s of room.seats) {
        if (!s) continue;
        s.player = createPlayer(s.name);
        s.ready = false;
        s.rematchVote = false;
      }
      room.phase = 'placement';
      room.activeSeat = 0;
      room.winnerSeat = null;
      room.lastShot = null;
      room.salvoQuota = 0;
      room.salvoShotsLeft = 0;
      room.salvoFired = 0;
      room.log = ['Rematch — place your fleets.'];
    }
    return this.snapshotFor(room.code, seat);
  }

  /** Immediate leave: opponent wins by forfeit (if a battle was under way). */
  leave(code: string, seat: 0 | 1): PersonalizedSnapshot {
    const room = this.get(code);
    const seatState = room.seats[seat];
    if (seatState) {
      seatState.left = true;
      seatState.connected = false;
      this.clearSeatTimer(seatState);
    }
    if (room.phase === 'battle' || room.phase === 'placement') {
      const other = room.seats[(1 - seat) as 0 | 1];
      if (other) {
        room.winnerSeat = (1 - seat) as 0 | 1;
        room.phase = 'gameover';
        room.log.push(`${other.name} wins by forfeit.`);
      }
    }
    return this.snapshotFor(room.code, (1 - seat) as 0 | 1);
  }

  disconnect(code: string, seat: 0 | 1): PresenceEvent | null {
    const room = this.rooms.get(String(code ?? '').trim().toUpperCase());
    if (!room) return null;
    const seatState = room.seats[seat];
    if (!seatState || !seatState.connected) return null;
    seatState.connected = false;
    seatState.disconnectDeadline = this.nowFn() + this.graceMs;
    this.clearSeatTimer(seatState);
    seatState.timer = this.setTimer(() => {
      this.sweepRoom(room.code);
    }, this.graceMs);
    return {
      seat,
      connected: false,
      graceSecondsLeft: Math.ceil(this.graceMs / 1000),
    };
  }

  /** Expire any grace deadlines that have passed. Returns affected room codes. */
  sweep(): string[] {
    const affected: string[] = [];
    for (const code of [...this.rooms.keys()]) {
      if (this.sweepRoom(code)) affected.push(code);
    }
    return affected;
  }

  /** Test/clock helper: advance-check a single room's deadlines. */
  sweepRoom(code: string): boolean {
    const room = this.rooms.get(code);
    if (!room) return false;
    let changed = false;
    for (let i = 0; i < 2; i++) {
      const seat = room.seats[i as 0 | 1];
      if (
        seat &&
        !seat.connected &&
        !seat.left &&
        seat.disconnectDeadline !== null &&
        this.nowFn() >= seat.disconnectDeadline
      ) {
        seat.left = true;
        seat.disconnectDeadline = null;
        this.clearSeatTimer(seat);
        const other = room.seats[(1 - i) as 0 | 1];
        if (other && room.phase !== 'gameover') {
          room.winnerSeat = (1 - i) as 0 | 1;
          room.phase = 'gameover';
          room.log.push(`${other.name} wins by forfeit (opponent disconnected).`);
          changed = true;
        }
      }
    }
    return changed;
  }

  presenceFor(code: string, viewerSeat: 0 | 1): PresenceEvent | null {
    const room = this.rooms.get(String(code ?? '').trim().toUpperCase());
    if (!room) return null;
    const oppSeat = (1 - viewerSeat) as 0 | 1;
    const opp = room.seats[oppSeat];
    if (!opp) return null;
    const graceSecondsLeft =
      opp.connected || opp.disconnectDeadline === null
        ? -1
        : Math.max(0, Math.ceil((opp.disconnectDeadline - this.nowFn()) / 1000));
    return { seat: oppSeat, connected: opp.connected, graceSecondsLeft };
  }

  snapshotFor(code: string, seat: 0 | 1): PersonalizedSnapshot {
    const room = this.get(code);
    return this.buildSnapshot(room, seat);
  }

  private buildSnapshot(room: Room, seat: 0 | 1): PersonalizedSnapshot {
    const mine = room.seats[seat];
    const oppIndex = (1 - seat) as 0 | 1;
    const opp = room.seats[oppIndex];
    const fleet = getFleet(room.rules.fleetSize);
    const opponentShips: PublicShip[] = fleet.map((def) => {
      const ship = opp?.player.ships.find((s) => s.defId === def.id);
      const d = getShipDef(def.id);
      return {
        defId: def.id,
        length: d?.length ?? def.length,
        sunk: ship?.sunk ?? false,
        cells: ship?.sunk ? ship.cells.map((c) => ({ ...c })) : null,
      };
    });
    const copyKnowledge = (k: PlayerState['knowledge']): PlayerState['knowledge'] =>
      k.map((row) => [...row]);
    return {
      roomCode: room.code,
      phase: room.phase,
      seat,
      players: [
        { seat: 0, name: room.seats[0]?.name ?? 'Player 1' },
        room.seats[1] ? { seat: 1, name: room.seats[1].name } : null,
      ] as [PersonalizedSnapshot['players'][0], PersonalizedSnapshot['players'][1]],
      rules: { ...room.rules },
      ownShips: mine ? mine.player.ships.map((s) => ({ ...s, cells: s.cells.map((c) => ({ ...c })), hits: s.hits.map((c) => ({ ...c })) })) : [],
      opponentShips,
      opponentKnowledge: opp && mine ? copyKnowledge(opp.player.knowledge) : copyKnowledge(createPlayer('x').knowledge),
      ownKnowledgeByOpponent: mine ? copyKnowledge(mine.player.knowledge) : copyKnowledge(createPlayer('x').knowledge),
      myShots: mine ? mine.player.shots.map((c) => ({ ...c })) : [],
      opponentShots: opp ? opp.player.shots.map((c) => ({ ...c })) : [],
      activeSeat: room.phase === 'battle' ? room.activeSeat : null,
      salvoQuota: room.rules.salvo ? room.salvoQuota : 0,
      salvoShotsLeft: room.rules.salvo ? room.salvoShotsLeft : 0,
      myReady: mine?.ready ?? false,
      opponentReady: opp?.ready ?? false,
      log: [...room.log],
      winnerSeat: room.winnerSeat,
      rematchVotes: [room.seats[0]?.rematchVote ?? false, room.seats[1]?.rematchVote ?? false],
      opponentConnected: opp?.connected ?? false,
      lastShot: room.lastShot ? { ...room.lastShot, coord: { ...room.lastShot.coord } } : null,
    };
  }

  /** Rules + names for the socket layer (no boards). */
  roomInfo(code: string): { rules: RoomRules; phase: RoomPhase; seats: [string | null, string | null] } {
    const room = this.get(code);
    return {
      rules: { ...room.rules },
      phase: room.phase,
      seats: [room.seats[0]?.name ?? null, room.seats[1]?.name ?? null],
    };
  }

  isResolving(code: string): boolean {
    return this.rooms.get(String(code ?? '').trim().toUpperCase())?.resolving ?? false;
  }
}
