import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Server as SocketServer } from 'socket.io';

// Shared-core room service is compiled to dist-server/ by `npm run build:server`.
// Loaded opportunistically so the static/shutdown server (and its tests) keep
// working before that build exists; online play then reports unavailable.
let RoomServiceClass = null;
try {
  const mod = await import('./dist-server/server/rooms.js');
  RoomServiceClass = mod.RoomService;
} catch {
  RoomServiceClass = null;
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

function isLoopbackHost(host) {
  if (!host) return false;
  const h = String(host).trim().toLowerCase();
  return (
    h === '127.0.0.1' ||
    h.startsWith('127.0.0.1:') ||
    h === 'localhost' ||
    h.startsWith('localhost:') ||
    h === '[::1]' ||
    h.startsWith('[::1]:')
  );
}

function sendJson(res, status, body) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(payload),
  });
  res.end(payload);
}

/**
 * Local server for `npm run serve`.
 * Serves dist/ on loopback (HOST env to bind LAN) with a guarded shutdown
 * endpoint, plus Socket.IO online multiplayer when dist-server/ is built.
 * Options: { distDir?, onShutdown?, roomService?, enableOnline?, graceMs? }
 * onShutdown defaults to process.exit(0); tests inject a closer.
 */
export function createBattleshipServer(options = {}) {
  const distDir = resolve(options.distDir || join(fileURLToPath(new URL('.', import.meta.url)), 'dist'));
  const onShutdown =
    options.onShutdown ||
    (() => {
      process.exit(0);
    });

  let ioRef = null;
  const server = createServer((req, res) => {
    const method = req.method || 'GET';
    let url;
    try {
      url = new URL(req.url || '/', 'http://127.0.0.1');
    } catch {
      sendJson(res, 400, { error: 'bad request' });
      return;
    }
    const pathname = url.pathname;

    if (pathname === '/__battleship/config' && method === 'GET') {
      sendJson(res, 200, { shutdownAvailable: true, onlineAvailable: !!ioRef });
      return;
    }

    if (pathname === '/__battleship/shutdown') {
      if (method !== 'POST') {
        sendJson(res, 405, { error: 'method not allowed' });
        return;
      }
      if (!isLoopbackHost(req.headers.host) || req.headers['x-battleship-shutdown'] !== '1') {
        sendJson(res, 403, { error: 'forbidden' });
        return;
      }
      sendJson(res, 200, { ok: true });
      res.once('finish', () => {
        let called = false;
        const done = () => {
          if (called) return;
          called = true;
          onShutdown();
        };
        server.close(() => done());
        setTimeout(() => {
          try { server.close(); } catch {}
          done();
        }, 250).unref?.();
      });
      return;
    }

    if (pathname.startsWith('/__battleship/')) {
      sendJson(res, 404, { error: 'not found' });
      return;
    }

    if (method !== 'GET' && method !== 'HEAD') {
      sendJson(res, 405, { error: 'method not allowed' });
      return;
    }

    // Static file under distDir, with index.html fallback for / and SPA routes.
    const requested = pathname === '/' ? '/index.html' : pathname;
    let filePath = normalize(join(distDir, decodeURIComponent(requested)));
    if (!filePath.startsWith(distDir + sep) && filePath !== distDir) {
      sendJson(res, 403, { error: 'forbidden' });
      return;
    }
    if (!existsSync(filePath) || !statSync(filePath).isFile()) {
      filePath = join(distDir, 'index.html');
      if (!existsSync(filePath)) {
        sendJson(res, 404, { error: 'not found' });
        return;
      }
    }
    const ext = extname(filePath).toLowerCase();
    const type = MIME[ext] || 'application/octet-stream';
    try {
      const data = readFileSync(filePath);
      res.writeHead(200, { 'Content-Type': type, 'Content-Length': data.length });
      if (method === 'HEAD') res.end();
      else res.end(data);
    } catch {
      sendJson(res, 404, { error: 'not found' });
    }
  });

  // ---- Online multiplayer (Socket.IO, same origin) ----
  const roomService =
    options.roomService ?? (options.enableOnline === false ? null : RoomServiceClass ? new RoomServiceClass({ graceMs: options.graceMs }) : null);
  if (roomService) {
    const io = new SocketServer(server, { serveClient: false });
    ioRef = io;
    server.__battleshipIo = io;
    server.__battleshipRooms = roomService;
    const pacingRooms = new Set();

    const socketsOf = (code) => [...io.sockets.sockets.values()].filter((s) => s.data.code === code);
    const broadcastSnapshots = (code) => {
      for (const s of socketsOf(code)) {
        try {
          s.emit('room:snapshot', roomService.snapshotFor(code, s.data.seat));
        } catch { /* room may have been deleted */ }
      }
    };
    const broadcastPresence = (code) => {
      for (const s of socketsOf(code)) {
        const p = roomService.presenceFor(code, s.data.seat);
        if (p) s.emit('opponent:presence', p);
        try { s.emit('room:snapshot', roomService.snapshotFor(code, s.data.seat)); } catch {}
      }
    };
    const broadcastGameOver = (code) => {
      for (const s of socketsOf(code)) {
        try {
          const snap = roomService.snapshotFor(code, s.data.seat);
          s.emit('game:over', snap);
          s.emit('room:snapshot', snap);
        } catch {}
      }
    };
    const fail = (socket, ack, e) => {
      const code = e?.code ?? 'ERROR';
      const message = e?.message ?? 'Error';
      socket.emit('error', { code, message });
      if (typeof ack === 'function') ack({ ok: false, code, message });
    };
    const seatOf = (socket) => {
      if (!socket.data.code || socket.data.seat === undefined) {
        const e = new Error('Join a room first'); e.code = 'NOT_IN_ROOM'; throw e;
      }
      return { code: socket.data.code, seat: socket.data.seat };
    };

    io.on('connection', (socket) => {
      socket.on('room:create', (payload, ack) => {
        try {
          const r = roomService.createRoom({ name: payload?.name ?? '', rules: payload?.rules ?? {} });
          socket.data.code = r.roomCode; socket.data.seat = r.seat;
          socket.join(r.roomCode);
          if (typeof ack === 'function') ack({ ok: true, roomCode: r.roomCode, seat: r.seat, seatToken: r.seatToken, snapshot: r.snapshot });
        } catch (e) { fail(socket, ack, e); }
      });
      socket.on('room:join', (payload, ack) => {
        try {
          const r = roomService.joinRoom(payload?.code ?? '', { name: payload?.name ?? '' });
          socket.data.code = r.roomCode; socket.data.seat = r.seat;
          socket.join(r.roomCode);
          if (typeof ack === 'function') ack({ ok: true, roomCode: r.roomCode, seat: r.seat, seatToken: r.seatToken, snapshot: r.snapshot });
          broadcastSnapshots(r.roomCode);
        } catch (e) { fail(socket, ack, e); }
      });
      socket.on('room:rejoin', (payload, ack) => {
        try {
          const r = roomService.rejoin(payload?.code ?? '', payload?.seatToken ?? '');
          socket.data.code = String(payload.code).trim().toUpperCase(); socket.data.seat = r.seat;
          socket.join(socket.data.code);
          if (typeof ack === 'function') ack({ ok: true, roomCode: socket.data.code, seat: r.seat, snapshot: r.snapshot });
          broadcastPresence(socket.data.code);
        } catch (e) { fail(socket, ack, e); }
      });
      socket.on('placement:submit', (payload, ack) => {
        try {
          const { code, seat } = seatOf(socket);
          const snap = roomService.submitPlacement(code, seat, payload?.ships);
          if (typeof ack === 'function') ack({ ok: true, snapshot: snap });
          broadcastSnapshots(code);
          broadcastPresence(code);
        } catch (e) { fail(socket, ack, e); }
      });
      socket.on('shot:fire', (payload, ack) => {
        try {
          const { code, seat } = seatOf(socket);
          if (pacingRooms.has(code)) { const e = new Error('Salvo resolving'); e.code = 'RESOLVING'; throw e; }
          const { results } = roomService.fireShot(code, seat, payload?.coord);
          for (const s of socketsOf(code)) for (const r of results) s.emit('shot:result', r);
          if (typeof ack === 'function') ack({ ok: true, results });
          const info = roomService.roomInfo(code);
          if (info.phase === 'gameover') broadcastGameOver(code); else broadcastSnapshots(code);
        } catch (e) { fail(socket, ack, e); }
      });
      socket.on('salvo:fire', (payload, ack) => {
        try {
          const { code, seat } = seatOf(socket);
          if (pacingRooms.has(code)) { const e = new Error('Salvo resolving'); e.code = 'RESOLVING'; throw e; }
          const { results } = roomService.fireSalvo(code, seat, payload?.coords ?? []);
          if (typeof ack === 'function') ack({ ok: true, results });
          if (results.length <= 1) {
            for (const s of socketsOf(code)) for (const r of results) s.emit('shot:result', r);
            const info = roomService.roomInfo(code);
            if (info.phase === 'gameover') broadcastGameOver(code); else broadcastSnapshots(code);
          } else {
            pacingRooms.add(code);
            results.forEach((r, i) => {
              setTimeout(() => {
                for (const s of socketsOf(code)) s.emit('shot:result', r);
                if (i === results.length - 1) {
                  pacingRooms.delete(code);
                  let info;
                  try { info = roomService.roomInfo(code); } catch { return; }
                  if (info.phase === 'gameover') broadcastGameOver(code); else broadcastSnapshots(code);
                }
              }, 350 * i);
            });
          }
        } catch (e) { fail(socket, ack, e); }
      });
      socket.on('turn:end', (_payload, ack) => {
        try {
          const { code, seat } = seatOf(socket);
          roomService.endTurn(code, seat);
          if (typeof ack === 'function') ack({ ok: true });
          broadcastSnapshots(code);
        } catch (e) { fail(socket, ack, e); }
      });
      socket.on('rematch:vote', (_payload, ack) => {
        try {
          const { code, seat } = seatOf(socket);
          const snap = roomService.rematchVote(code, seat, true);
          if (typeof ack === 'function') ack({ ok: true, snapshot: snap });
          broadcastSnapshots(code);
        } catch (e) { fail(socket, ack, e); }
      });
      socket.on('room:leave', (_payload, ack) => {
        try {
          const { code } = seatOf(socket);
          roomService.leave(code, socket.data.seat);
          if (typeof ack === 'function') ack({ ok: true });
          broadcastGameOver(code);
          socket.leave(code);
          setTimeout(() => { try { roomService.deleteRoom(code); } catch {} }, 100);
        } catch (e) { fail(socket, ack, e); }
      });
      socket.on('disconnect', () => {
        const { code, seat } = { code: socket.data.code, seat: socket.data.seat };
        if (!code || seat === undefined) return;
        try {
          roomService.disconnect(code, seat);
          broadcastPresence(code);
        } catch { /* room gone */ }
      });
    });

    const sweepTimer = setInterval(() => {
      try {
        for (const code of roomService.sweep()) {
          broadcastGameOver(code);
          setTimeout(() => { try { roomService.deleteRoom(code); } catch {} }, 100);
        }
      } catch { /* ignore */ }
    }, 1000);
    sweepTimer.unref?.();
    server.once('close', () => clearInterval(sweepTimer));
  }

  return server;
}

const isDirectRun =
  process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;

if (isDirectRun) {
  const root = fileURLToPath(new URL('.', import.meta.url));
  const distDir = join(root, 'dist');
  if (!existsSync(join(distDir, 'index.html'))) {
    console.error('dist/ not found. Run `npm run build` first, then `npm run serve`.');
    process.exit(1);
  }
  const port = Number(process.env.PORT || 4173);
  const host = process.env.HOST || '127.0.0.1';
  const server = createBattleshipServer({ distDir });
  server.listen(port, host, () => {
    console.log(`Battleship serving dist/ at http://${host}:${port}/`);
  });
}
