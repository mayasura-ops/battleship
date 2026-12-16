import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { Difficulty } from '../../game/index';
import type { GameSettings, Mode } from '../../state/gameState';
import { ERA_PALETTES, ERAS, shipDisplayName, type EraId } from '../../themes/eraThemes';
import { ShipArtwork } from '../ShipArtwork';
import { HowToPlayModal } from './HowToPlayModal';

interface HomeScreenProps {
  initial: GameSettings;
  onStart: (settings: GameSettings) => void;
}

const DIFFICULTIES: Array<{ id: Difficulty; label: string }> = [
  { id: 'easy', label: 'Easy' },
  { id: 'medium', label: 'Medium' },
  { id: 'hard', label: 'Hard' },
];

export function HomeScreen({ initial, onStart }: HomeScreenProps) {
  const [mode, setMode] = useState<Mode>(initial.mode);
  const [difficulty, setDifficulty] = useState<Difficulty>(initial.difficulty);
  const [player1Name, setPlayer1Name] = useState(initial.player1Name);
  const [player2Name, setPlayer2Name] = useState(initial.player2Name);
  const [salvo, setSalvo] = useState<boolean>(initial.salvo === true);
  const [showHelp, setShowHelp] = useState(false);
  const [theme, setTheme] = useState<EraId>('classic');
  const [shutdownAvailable, setShutdownAvailable] = useState(false);
  const [serverStopped, setServerStopped] = useState(false);
  const [confirmShutdown, setConfirmShutdown] = useState(false);
  const [serverError, setServerError] = useState('');
  const stopBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 2000);
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/__battleship/config', {
          signal: controller.signal,
          headers: { Accept: 'application/json' },
        });
        window.clearTimeout(timer);
        if (!res.ok) return;
        const data = (await res.json().catch(() => null)) as { shutdownAvailable?: unknown } | null;
        if (!cancelled && data?.shutdownAvailable === true) setShutdownAvailable(true);
      } catch {
        // Static hosting / vite preview: no config endpoint -> button stays hidden.
      }
    })();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, []);

  useEffect(() => {
    if (!confirmShutdown) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setConfirmShutdown(false);
        stopBtnRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [confirmShutdown]);

  const doShutdown = async () => {
    setConfirmShutdown(false);
    try {
      const res = await fetch('/__battleship/shutdown', {
        method: 'POST',
        headers: { 'x-battleship-shutdown': '1' },
      });
      if (res.ok) {
        setServerStopped(true);
        setServerError('');
      } else {
        setServerError('Could not stop the server. It is still running — you can keep playing.');
      }
    } catch {
      // Server may have closed before/while responding; treat fetch failure after confirm as error state
      // unless server actually stopped. Probe config briefly.
      try {
        const probe = await fetch('/__battleship/config', { headers: { Accept: 'application/json' } });
        if (!probe.ok) setServerStopped(true);
        else setServerError('Could not stop the server. It is still running — you can keep playing.');
      } catch {
        setServerStopped(true);
      }
    }
  };

  return (
    <section className="home-screen">
      <div className="panel home-panel">
        {serverStopped && (
          <div className="server-stopped" role="status">
            <h2>Server stopped</h2>
            <p>
              The local game server has been shut down. Restart it with <code>npm run serve</code> to play again.
            </p>
          </div>
        )}
        <fieldset disabled={serverStopped} className="home-fieldset">
          <h2>Era theme</h2>
          <div className="era-picker" role="group" aria-label="Era theme">
            {ERAS.map((era) => {
              const palette = ERA_PALETTES[era.id];
              const swatchStyle = {
                '--era-water-a': palette.waterA,
                '--era-water-b': palette.waterB,
                '--era-accent': palette.accent,
                '--era-ship-bg': palette.shipBg,
                '--era-ship-ink': palette.shipInk,
                '--era-ink': palette.ink,
              } as CSSProperties;
              const selected = theme === era.id;
              return (
                <button
                  key={era.id}
                  type="button"
                  className={selected ? 'era-card selected' : 'era-card'}
                  aria-pressed={selected}
                  onClick={() => setTheme(era.id)}
                >
                  <span className="era-card-label">{era.label}</span>
                  <span className="era-card-preview" style={swatchStyle}>
                    <ShipArtwork era={era.id} shipId="carrier" variant="thumb" className="era-card-silhouette" />
                  </span>
                  <span className="era-card-name">{shipDisplayName(era, 'carrier')}</span>
                </button>
              );
            })}
          </div>
          <p className="muted small era-hint">
            The theme applies when the game starts and stays for the whole match.
          </p>

          <h2>Game mode</h2>
          <div className="segmented" role="group" aria-label="Game mode">
            <button type="button" aria-pressed={mode === 'ai'} className={mode === 'ai' ? 'active' : ''} onClick={() => setMode('ai')}>
              Player vs Computer
            </button>
            <button type="button" aria-pressed={mode === 'local'} className={mode === 'local' ? 'active' : ''} onClick={() => setMode('local')}>
              2 players (same device)
            </button>
          </div>

          {mode === 'ai' && (
            <>
              <h2>Computer difficulty</h2>
              <div className="segmented" role="group" aria-label="Computer difficulty">
                {DIFFICULTIES.map((d) => (
                  <button key={d.id} type="button" aria-pressed={difficulty === d.id} className={difficulty === d.id ? 'active' : ''} onClick={() => setDifficulty(d.id)}>
                    {d.label}
                  </button>
                ))}
              </div>
            </>
          )}

          <div className="salvo-row">
            <button
              type="button"
              role="switch"
              aria-checked={salvo}
              className="btn salvo-switch"
              onClick={() => setSalvo((s) => !s)}
            >
              Salvo mode: {salvo ? 'On' : 'Off'}
            </button>
            <p className="muted small">Fire one shot per ship still afloat, up to 5.</p>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (serverStopped) return;
              onStart({ mode, difficulty, player1Name, player2Name, theme, salvo });
            }}
          >
            <label className="field">
              {mode === 'local' ? 'Player 1 name' : 'Your name'}
              <input type="text" value={player1Name} maxLength={20} placeholder="Player 1" onChange={(e) => setPlayer1Name(e.target.value)} />
            </label>
            {mode === 'local' && (
              <label className="field">
                Player 2 name
                <input type="text" value={player2Name} maxLength={20} placeholder="Player 2" onChange={(e) => setPlayer2Name(e.target.value)} />
              </label>
            )}
            <div className="home-actions">
              <button type="submit" className="btn primary" disabled={serverStopped}>
                Start — place your fleet
              </button>
              <button type="button" className="btn" onClick={() => setShowHelp(true)}>
                How to play
              </button>
            </div>
          </form>
        </fieldset>

        {shutdownAvailable && !serverStopped && (
          <div className="server-shutdown-row">
            <button
              ref={stopBtnRef}
              type="button"
              className="btn danger"
              onClick={() => setConfirmShutdown(true)}
            >
              Stop &amp; exit server
            </button>
            {serverError && (
              <p className="error-msg" role="alert">{serverError}</p>
            )}
          </div>
        )}
      </div>
      {showHelp && <HowToPlayModal era={theme} onClose={() => setShowHelp(false)} />}
      {confirmShutdown && (
        <div className="modal-backdrop" role="presentation" onClick={() => { setConfirmShutdown(false); stopBtnRef.current?.focus(); }}>
          <div className="modal" role="dialog" aria-modal="true" aria-labelledby="server-shutdown-title" onClick={(e) => e.stopPropagation()}>
            <h2 id="server-shutdown-title">Stop &amp; exit server?</h2>
            <p>Shut down the local game server? This page will stop responding; restart with <code>npm run serve</code>.</p>
            <div className="home-actions">
              <button type="button" className="btn danger" onClick={doShutdown} autoFocus>Shut down server</button>
              <button type="button" className="btn" onClick={() => { setConfirmShutdown(false); stopBtnRef.current?.focus(); }}>Cancel</button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
