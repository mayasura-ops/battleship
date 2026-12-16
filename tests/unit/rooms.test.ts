// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { RoomService, RoomError } from '../../src/server/rooms';
import { parseCoord } from '../../src/game/index';

function c(label: string) {
  const coord = parseCoord(label);
  if (!coord) throw new Error(`bad label ${label}`);
  return coord;
}

const classicFleet = [
  { defId: 'carrier', start: c('A1'), orientation: 'horizontal' as const },
  { defId: 'battleship', start: c('A2'), orientation: 'horizontal' as const },
  { defId: 'cruiser', start: c('A3'), orientation: 'horizontal' as const },
  { defId: 'submarine', start: c('A4'), orientation: 'horizontal' as const },
  { defId: 'destroyer', start: c('A5'), orientation: 'horizontal' as const },
];

const quickFleet = [
  { defId: 'battleship', start: c('A1'), orientation: 'horizontal' as const },
  { defId: 'cruiser', start: c('A2'), orientation: 'horizontal' as const },
  { defId: 'destroyer', start: c('A3'), orientation: 'horizontal' as const },
];

function startedRoom(
  rules: { salvo: boolean; fleetSize: 'classic' | 'quick'; extraShot: boolean } = {
    salvo: false,
    fleetSize: 'classic',
    extraShot: false,
  },
) {
  const svc = new RoomService();
  const host = svc.createRoom({ name: 'Ada', rules });
  const guest = svc.joinRoom(host.roomCode, { name: 'Bo' });
  return { svc, host, guest, code: host.roomCode };
}

function toBattle(svc: RoomService, code: string, fleet = classicFleet) {
  svc.submitPlacement(code, 0, fleet);
  svc.submitPlacement(code, 1, fleet);
}

describe('room service: create/join', () => {
  it('creates a 6-char code, seats host at 0, and rejects a third join', () => {
    const { svc, host, code } = startedRoom();
    expect(host.roomCode).toHaveLength(6);
    expect(host.seat).toBe(0);
    expect(host.seatToken.length).toBeGreaterThan(10);
    expect(() => svc.joinRoom(code, { name: 'Eve' })).toThrowError(
      expect.objectContaining({ code: 'ROOM_FULL' }),
    );
    expect(() => svc.joinRoom('ZZZZZZ', { name: 'Eve' })).toThrowError(RoomError);
  });

  it('trims display names to 20 chars', () => {
    const svc = new RoomService();
    const host = svc.createRoom({
      name: `  ${'A'.repeat(30)}  `,
      rules: { salvo: false, fleetSize: 'classic', extraShot: false },
    });
    expect(host.snapshot.players[0]?.name).toHaveLength(20);
  });
});

describe('room service: placement validation', () => {
  it('rejects overlapping ships and incomplete fleets', () => {
    const { svc, code } = startedRoom();
    const bad = [
      { defId: 'carrier', start: c('A1'), orientation: 'horizontal' as const },
      { defId: 'battleship', start: c('A1'), orientation: 'horizontal' as const },
      { defId: 'cruiser', start: c('A3'), orientation: 'horizontal' as const },
      { defId: 'submarine', start: c('A4'), orientation: 'horizontal' as const },
      { defId: 'destroyer', start: c('A5'), orientation: 'horizontal' as const },
    ];
    expect(() => svc.submitPlacement(code, 0, bad)).toThrowError(
      expect.objectContaining({ code: 'INVALID_PLACEMENT' }),
    );
    expect(() => svc.submitPlacement(code, 0, classicFleet.slice(0, 3))).toThrowError(
      expect.objectContaining({ code: 'INVALID_PLACEMENT' }),
    );
  });

  it('rejects a carrier in a quick-fleet room', () => {
    const { svc, code } = startedRoom({ salvo: false, fleetSize: 'quick', extraShot: false });
    expect(() => svc.submitPlacement(code, 0, classicFleet)).toThrowError(
      expect.objectContaining({ code: 'INVALID_PLACEMENT' }),
    );
  });

  it('generates a random fleet when no ships are submitted', () => {
    const { svc, code } = startedRoom();
    svc.submitPlacement(code, 0);
    const snap = svc.snapshotFor(code, 0);
    expect(snap.ownShips).toHaveLength(5);
    expect(snap.myReady).toBe(true);
  });
});

describe('room service: battle rules + privacy', () => {
  it('rejects out-of-turn and duplicate shots', () => {
    const { svc, code } = startedRoom();
    toBattle(svc, code);
    expect(() => svc.fireShot(code, 1, c('A1'))).toThrowError(
      expect.objectContaining({ code: 'NOT_YOUR_TURN' }),
    );
    svc.fireShot(code, 0, c('A1'));
    svc.fireShot(code, 1, c('A10'));
    expect(() => svc.fireShot(code, 0, c('A1'))).toThrowError(
      expect.objectContaining({ code: 'INVALID_SHOT' }),
    );
  });

  it('personalized snapshot contains no opponent ship cells', () => {
    const { svc, code } = startedRoom();
    toBattle(svc, code);
    const snap = svc.snapshotFor(code, 0);
    expect(snap.ownShips).toHaveLength(5);
    expect(snap.opponentShips.every((s) => s.cells === null)).toBe(true);
    const serialized = JSON.stringify(snap.opponentShips);
    // Opponent carrier is at A1 horizontally; its cells must not appear.
    expect(serialized).not.toContain('"col":1');
    svc.fireShot(code, 0, c('A1')); // hit carrier
    const after = svc.snapshotFor(code, 0);
    expect(after.opponentKnowledge[0]?.[0]).toBe('hit');
    expect(after.opponentShips.every((s) => s.cells === null)).toBe(true);
  });

  it('extra-shot: a hit keeps the turn, a miss passes (classic)', () => {
    const { svc, code } = startedRoom({ salvo: false, fleetSize: 'classic', extraShot: true });
    toBattle(svc, code);
    const hit = svc.fireShot(code, 0, c('A1'));
    expect(hit.results[0]?.result.type).toBe('hit');
    expect(svc.snapshotFor(code, 0).activeSeat).toBe(0);
    svc.fireShot(code, 0, c('J10')); // miss
    expect(svc.snapshotFor(code, 0).activeSeat).toBe(1);
  });

  it('salvo quota fires a batch, passes at quota, and fewer-than-quota needs turn:end', () => {
    const { svc, code } = startedRoom({ salvo: true, fleetSize: 'classic', extraShot: true });
    toBattle(svc, code);
    expect(svc.snapshotFor(code, 0).salvoQuota).toBe(5);
    const batch = svc.fireSalvo(code, 0, [c('A10'), c('B10')]);
    expect(batch.results).toHaveLength(2);
    // Extra-shot must not stack into salvo: turn stays only for end-turn handling.
    expect(svc.snapshotFor(code, 0).activeSeat).toBe(0);
    svc.endTurn(code, 0);
    expect(svc.snapshotFor(code, 1).activeSeat).toBe(1);

    // Full quota passes automatically.
    svc.fireSalvo(code, 1, [c('A10'), c('B10'), c('C10'), c('D10'), c('E10')]);
    expect(svc.snapshotFor(code, 0).activeSeat).toBe(0);
  });
});

describe('room service: grace, rejoin, forfeit, rematch', () => {
  it('seat-token rejoin restores the seat; a wrong token is rejected', () => {
    const { svc, code, guest } = startedRoom();
    toBattle(svc, code);
    svc.disconnect(code, 1);
    expect(() => svc.rejoin(code, 'wrong-token')).toThrowError(
      expect.objectContaining({ code: 'INVALID_TOKEN' }),
    );
    const back = svc.rejoin(code, guest.seatToken);
    expect(back.seat).toBe(1);
    expect(back.snapshot.opponentConnected).toBe(true);
  });

  it('grace expiry with a fake clock forfeits the disconnected seat', () => {
    let now = 1_000_000;
    const svc = new RoomService({ now: () => now, graceMs: 600_000 });
    const host = svc.createRoom({ name: 'Ada', rules: { salvo: false, fleetSize: 'classic', extraShot: false } });
    svc.joinRoom(host.roomCode, { name: 'Bo' });
    toBattle(svc, host.roomCode);
    svc.disconnect(host.roomCode, 1);
    expect(svc.sweep()).toEqual([]);
    now += 600_001;
    expect(svc.sweep()).toContain(host.roomCode);
    const snap = svc.snapshotFor(host.roomCode, 0);
    expect(snap.phase).toBe('gameover');
    expect(snap.winnerSeat).toBe(0);
  });

  it('rematch needs both votes, then resets boards but keeps rules and seats', () => {
    const { svc, code } = startedRoom({ salvo: false, fleetSize: 'quick', extraShot: false });
    toBattle(svc, code, quickFleet);
    const hostShots = ['A1', 'B1', 'C1', 'D1', 'A2', 'B2', 'C2', 'A3', 'B3'];
    const guestMisses = ['J10', 'I10', 'H10', 'G10', 'F10', 'E10', 'D10', 'C10'];
    hostShots.forEach((label, i) => {
      svc.fireShot(code, 0, c(label));
      const miss = guestMisses[i];
      if (miss) svc.fireShot(code, 1, c(miss));
    });
    expect(svc.snapshotFor(code, 0).phase).toBe('gameover');
    svc.rematchVote(code, 0, true);
    expect(svc.snapshotFor(code, 0).phase).toBe('gameover'); // still waiting for Bo
    const snap = svc.rematchVote(code, 1, true);
    expect(snap.phase).toBe('placement');
    expect(snap.rules.fleetSize).toBe('quick');
    expect(snap.ownShips).toHaveLength(0);
    expect(snap.players[0]?.name).toBe('Ada');
  });

  it('leave forfeits to the remaining player', () => {
    const { svc, code } = startedRoom();
    toBattle(svc, code);
    const snap = svc.leave(code, 1);
    expect(snap.phase).toBe('gameover');
    expect(snap.winnerSeat).toBe(0);
  });
});
