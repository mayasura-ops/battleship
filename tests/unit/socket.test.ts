// @ts-nocheck
// @vitest-environment node
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { io as ioClient } from 'socket.io-client';

const { createBattleshipServer } = await import('../../server.mjs');

let running: Array<{ server: any; base: string }> = [];
let sockets: any[] = [];

async function startServer() {
  const dir = mkdtempSync(join(tmpdir(), 'battleship-online-'));
  writeFileSync(join(dir, 'index.html'), '<html><body>hi</body></html>');
  const server = createBattleshipServer({ distDir: dir, onShutdown: () => undefined });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const entry = { server, base: `http://127.0.0.1:${port}` };
  running.push(entry);
  return entry;
}

function connect(base: string) {
  const s = ioClient(base, { transports: ['websocket'] });
  sockets.push(s);
  s.__snapshots = [];
  s.on('room:snapshot', (snap: any) => {
    s.__snapshots.push(snap);
    if (s.__snapshots.length > 50) s.__snapshots.shift();
  });
  return new Promise<any>((resolve) => s.on('connect', () => resolve(s)));
}

function ack(socket: any, event: string, payload: unknown): Promise<any> {
  return new Promise((resolve) => socket.emit(event, payload, resolve));
}

function waitSnapshot(socket: any, pred: (s: any) => boolean, timeoutMs = 8000): Promise<any> {
  const from = socket.__mark ?? 0;
  const cached = [...(socket.__snapshots ?? []).slice(from)].reverse().find(pred);
  if (cached) return Promise.resolve(cached);
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('snapshot timeout')), timeoutMs);
    const handler = (s: any) => {
      if (pred(s)) {
        clearTimeout(timer);
        socket.off('room:snapshot', handler);
        resolve(s);
      }
    };
    socket.on('room:snapshot', handler);
  });
}

const fleet = [
  { defId: 'carrier', start: { col: 0, row: 0 }, orientation: 'horizontal' },
  { defId: 'battleship', start: { col: 0, row: 1 }, orientation: 'horizontal' },
  { defId: 'cruiser', start: { col: 0, row: 2 }, orientation: 'horizontal' },
  { defId: 'submarine', start: { col: 0, row: 3 }, orientation: 'horizontal' },
  { defId: 'destroyer', start: { col: 0, row: 4 }, orientation: 'horizontal' },
];

afterEach(async () => {
  for (const s of sockets) s.disconnect();
  sockets = [];
  for (const r of running) {
    try { r.server.__battleshipIo?.close(); } catch {}
    if (r.server.listening) await new Promise<void>((resolve) => r.server.close(() => resolve()));
  }
  running = [];
});

describe('socket.io online integration', () => {
  it('two clients play a full classic game to a win, then rematch resets', async () => {
    const { base } = await startServer();
    const config = await (await fetch(`${base}/__battleship/config`)).json();
    if (config.onlineAvailable !== true) {
      // dist-server not built (npm run build:server) — skip rather than fail.
      console.warn('onlineAvailable false; run npm run build:server');
      return;
    }
    const host = await connect(base);
    const created = await ack(host, 'room:create', {
      name: 'Ada',
      rules: { salvo: false, fleetSize: 'classic', extraShot: false },
    });
    expect(created.ok).toBe(true);
    const code = created.roomCode;
    expect(code).toHaveLength(6);

    const guest = await connect(base);
    const joined = await ack(guest, 'room:join', { code, name: 'Bo' });
    expect(joined.ok).toBe(true);
    expect(joined.seat).toBe(1);

    host.__mark = host.__snapshots.length;
    guest.__mark = guest.__snapshots.length;
    const placedHost = ack(host, 'placement:submit', { ships: fleet });
    const placedGuest = ack(guest, 'placement:submit', { ships: fleet });
    await Promise.all([placedHost, placedGuest]);
    const battleSnap = await waitSnapshot(host, (s) => s.phase === 'battle');
    expect(battleSnap.activeSeat).toBe(0);
    // Privacy: host snapshot must not contain Bo's afloat ship cells.
    expect(battleSnap.opponentShips.every((s: any) => s.cells === null)).toBe(true);

    const hostShots: Array<[number, number]> = [
      [0, 0], [1, 0], [2, 0], [3, 0], [4, 0],
      [0, 1], [1, 1], [2, 1], [3, 1],
      [0, 2], [1, 2], [2, 2],
      [0, 3], [1, 3], [2, 3],
      [0, 4], [1, 4],
    ];
    const guestMisses: Array<[number, number]> = [
      [9, 9], [8, 9], [7, 9], [6, 9], [5, 9], [4, 9], [3, 9], [2, 9], [1, 9], [0, 9],
      [9, 8], [8, 8], [7, 8], [6, 8], [5, 8], [4, 8],
    ];

    guest.__mark = guest.__snapshots.length;
    for (let i = 0; i < hostShots.length; i++) {
      const [col, row] = hostShots[i] as [number, number];
      const res = await ack(host, 'shot:fire', { coord: { col, row } });
      expect(res.ok).toBe(true);
      const miss = guestMisses[i];
      if (miss) {
        const gres = await ack(guest, 'shot:fire', { coord: { col: miss[0], row: miss[1] } });
        expect(gres.ok).toBe(true);
      }
    }

    const over = await waitSnapshot(guest, (s) => s.phase === 'gameover');
    expect(over.winnerSeat).toBe(0);

    host.__mark = host.__snapshots.length;
    await ack(host, 'rematch:vote', {});
    await ack(guest, 'rematch:vote', {});
    const rematchSnap = await waitSnapshot(host, (s) => s.phase === 'placement');
    expect(rematchSnap.ownShips).toHaveLength(0);
  }, 60_000);
});
