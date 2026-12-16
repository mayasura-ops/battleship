import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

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
 * Dependency-free local server for `npm run serve`.
 * Serves dist/ on loopback with a guarded shutdown endpoint.
 * Options: { distDir?, onShutdown? } — onShutdown defaults to process.exit(0); tests inject a closer.
 */
export function createBattleshipServer(options = {}) {
  const distDir = resolve(options.distDir || join(fileURLToPath(new URL('.', import.meta.url)), 'dist'));
  const onShutdown =
    options.onShutdown ||
    (() => {
      process.exit(0);
    });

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
      sendJson(res, 200, { shutdownAvailable: true });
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
  const server = createBattleshipServer({ distDir });
  server.listen(port, '127.0.0.1', () => {
    console.log(`Battleship serving dist/ at http://127.0.0.1:${port}/ (loopback only)`);
  });
}
