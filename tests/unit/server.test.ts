// @ts-nocheck
// @vitest-environment node
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

// @ts-ignore — plain .mjs module without types
const { createBattleshipServer } = await import('../../server.mjs');

interface Running {
  server: any;
  base: string;
  onShutdown: ReturnType<typeof vi.fn>;
}

let running: Running[] = [];

async function start(): Promise<Running> {
  const dir = mkdtempSync(join(tmpdir(), 'battleship-dist-'));
  writeFileSync(join(dir, 'index.html'), '<html><body>hi</body></html>');
  writeFileSync(join(dir, 'style.css'), 'body{}');
  const onShutdown = vi.fn();
  const server = createBattleshipServer({ distDir: dir, onShutdown });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const r: Running = { server, base: `http://127.0.0.1:${port}`, onShutdown };
  running.push(r);
  return r;
}

afterEach(async () => {
  for (const r of running) {
    if (r.server.listening) {
      await new Promise<void>((resolve) => r.server.close(() => resolve()));
    }
  }
  running = [];
});

describe('standalone local server', () => {
  it('GET /__battleship/config returns shutdownAvailable shape', async () => {
    const { base, server } = await start();
    const res = await fetch(`${base}/__battleship/config`);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('application/json');
    await expect(res.json()).resolves.toEqual(
      expect.objectContaining({ shutdownAvailable: true }),
    );
    expect(server.listening).toBe(true);
  });

  it('POST shutdown without custom header is 403 and server stays alive', async () => {
    const { base, server, onShutdown } = await start();
    const res = await fetch(`${base}/__battleship/shutdown`, { method: 'POST' });
    expect(res.status).toBe(403);
    expect(onShutdown).not.toHaveBeenCalled();
    expect(server.listening).toBe(true);
    const cfg = await fetch(`${base}/__battleship/config`);
    expect(cfg.status).toBe(200);
  });

  it('POST shutdown with header returns 200 and closes server', async () => {
    const { base, server, onShutdown } = await start();
    const res = await fetch(`${base}/__battleship/shutdown`, {
      method: 'POST',
      headers: { 'x-battleship-shutdown': '1' },
    });
    expect(res.status).toBe(200);
    await vi.waitFor(() => expect(onShutdown).toHaveBeenCalled(), { timeout: 3000 });
    await vi.waitFor(() => expect(server.listening).toBe(false), { timeout: 3000 });
  });

  it('unknown API path is JSON 404, not index.html', async () => {
    const { base } = await start();
    const res = await fetch(`${base}/__battleship/nope`);
    expect(res.status).toBe(404);
    expect(res.headers.get('content-type')).toContain('application/json');
    const text = await res.text();
    expect(text).not.toContain('<html>');
  });

  it('serves a static asset with correct MIME and / fallback', async () => {
    const { base } = await start();
    const css = await fetch(`${base}/style.css`);
    expect(css.status).toBe(200);
    expect(css.headers.get('content-type')).toContain('text/css');
    const root = await fetch(`${base}/`);
    expect(root.status).toBe(200);
    expect(root.headers.get('content-type')).toContain('text/html');
    expect(await root.text()).toContain('hi');
  });
});
