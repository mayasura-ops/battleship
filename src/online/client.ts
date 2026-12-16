import { ONLINE_EVENTS, type JoinResult, type PersonalizedSnapshot, type RoomRules, type ShotResultEvent, type PresenceEvent } from './protocol';
import type { Coord, Orientation } from '../game/index';

/* eslint-disable @typescript-eslint/no-explicit-any */
// Socket.IO client is dynamically imported (lazy) so the offline/Pages bundle stays lean.

export interface OnlineSocketLike {
  on(event: string, cb: (...args: any[]) => void): void;
  emit(event: string, payload?: any, ack?: (resp: any) => void): void;
  disconnect(): void;
  connected: boolean;
}

export function emitAck(socket: OnlineSocketLike, event: string, payload?: unknown): Promise<any> {
  return new Promise((resolve) => {
    socket.emit(event, payload, (resp: any) => resolve(resp ?? {}));
  });
}

function ackOk(resp: any): boolean {
  return !!resp && resp.ok !== false && !resp.error;
}

export class OnlineClient {
  socket: OnlineSocketLike | null = null;
  roomCode: string | null = null;
  seat: 0 | 1 | null = null;
  seatToken: string | null = null;

  async connect(url?: string): Promise<OnlineSocketLike> {
    const mod: any = await import('socket.io-client');
    const io = mod.io ?? mod.default;
    this.socket = io(url ?? window.location.origin, {
      transports: ['websocket', 'polling'],
      autoConnect: true,
      reconnection: false,
    }) as OnlineSocketLike;
    return this.socket;
  }

  onSnapshot(cb: (s: PersonalizedSnapshot) => void): void {
    this.socket?.on(ONLINE_EVENTS.snapshot, cb as never);
  }
  onShotResult(cb: (e: ShotResultEvent) => void): void {
    this.socket?.on(ONLINE_EVENTS.shotResult, cb as never);
  }
  onPresence(cb: (e: PresenceEvent) => void): void {
    this.socket?.on(ONLINE_EVENTS.presence, cb as never);
  }
  onGameOver(cb: (s: PersonalizedSnapshot) => void): void {
    this.socket?.on(ONLINE_EVENTS.gameOver, cb as never);
  }
  onError(cb: (e: { code: string; message: string }) => void): void {
    this.socket?.on(ONLINE_EVENTS.error, cb as never);
    this.socket?.on('connect_error', () => cb({ code: 'CONNECTION_FAILED', message: 'Server unreachable — online play needs the local server (npm run serve).' }));
  }
  onDisconnect(cb: () => void): void {
    this.socket?.on('disconnect', cb);
  }

  async createRoom(name: string, rules: RoomRules): Promise<JoinResult> {
    if (!this.socket) throw new Error('Not connected');
    const resp = await emitAck(this.socket, ONLINE_EVENTS.create, { name, rules });
    if (!ackOk(resp)) throw codedError(resp);
    this.roomCode = resp.roomCode;
    this.seat = resp.seat;
    this.seatToken = resp.seatToken;
    return resp as JoinResult;
  }

  async joinRoom(code: string, name: string): Promise<JoinResult> {
    if (!this.socket) throw new Error('Not connected');
    const resp = await emitAck(this.socket, ONLINE_EVENTS.join, { code, name });
    if (!ackOk(resp)) throw codedError(resp);
    this.roomCode = resp.roomCode;
    this.seat = resp.seat;
    this.seatToken = resp.seatToken;
    return resp as JoinResult;
  }

  async rejoin(code: string, seatToken: string): Promise<{ seat: 0 | 1; snapshot: PersonalizedSnapshot }> {
    if (!this.socket) throw new Error('Not connected');
    const resp = await emitAck(this.socket, ONLINE_EVENTS.rejoin, { code, seatToken });
    if (!ackOk(resp)) throw codedError(resp);
    this.roomCode = resp.roomCode ?? code;
    this.seat = resp.seat;
    this.seatToken = seatToken;
    return resp;
  }

  async submitPlacement(ships: Array<{ defId: string; start: Coord; orientation: Orientation }>): Promise<any> {
    if (!this.socket) throw new Error('Not connected');
    const resp = await emitAck(this.socket, ONLINE_EVENTS.placementSubmit, { ships });
    if (!ackOk(resp)) throw codedError(resp);
    return resp;
  }

  async fireShot(coord: Coord): Promise<any> {
    if (!this.socket) throw new Error('Not connected');
    const resp = await emitAck(this.socket, ONLINE_EVENTS.shotFire, { coord });
    if (!ackOk(resp)) throw codedError(resp);
    return resp;
  }

  async fireSalvo(coords: Coord[]): Promise<any> {
    if (!this.socket) throw new Error('Not connected');
    const resp = await emitAck(this.socket, ONLINE_EVENTS.salvoFire, { coords });
    if (!ackOk(resp)) throw codedError(resp);
    return resp;
  }

  async endTurn(): Promise<any> {
    if (!this.socket) throw new Error('Not connected');
    const resp = await emitAck(this.socket, ONLINE_EVENTS.turnEnd, {});
    if (!ackOk(resp)) throw codedError(resp);
    return resp;
  }

  async rematchVote(): Promise<any> {
    if (!this.socket) throw new Error('Not connected');
    const resp = await emitAck(this.socket, ONLINE_EVENTS.rematchVote, {});
    if (!ackOk(resp)) throw codedError(resp);
    return resp;
  }

  async leave(): Promise<void> {
    if (!this.socket) return;
    await emitAck(this.socket, ONLINE_EVENTS.roomLeave, {}).catch(() => undefined);
  }

  disconnectSocket(): void {
    this.socket?.disconnect();
    this.socket = null;
  }
}

function codedError(resp: any): Error & { code?: string } {
  const e = new Error(resp?.message ?? resp?.error?.message ?? 'Online error') as Error & { code?: string };
  e.code = resp?.code ?? resp?.error?.code ?? 'ERROR';
  return e;
}

/** Probe whether the socket endpoint is reachable (same-origin config flag). */
export async function probeOnlineAvailable(fetchFn: typeof fetch = fetch): Promise<boolean> {
  try {
    const res = await fetchFn('/__battleship/config', { headers: { Accept: 'application/json' } });
    if (!res.ok) return false;
    const data = (await res.json().catch(() => null)) as { onlineAvailable?: unknown } | null;
    return data?.onlineAvailable === true;
  } catch {
    return false;
  }
}
