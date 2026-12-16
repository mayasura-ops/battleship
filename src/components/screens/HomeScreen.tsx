import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { Difficulty, FleetSize } from '../../game/index';
import type { GameSettings, Mode } from '../../state/gameState';
import { setSoundEnabled as setSoundEngineEnabled, playCue } from '../../audio/soundEngine';
import type { RoomRules } from '../../online/protocol';

type HomeMode = Mode | 'online';
import { ERA_PALETTES, ERAS, shipDisplayName, type EraId } from '../../themes/eraThemes';
import { ShipArtwork } from '../ShipArtwork';
import { HowToPlayModal } from './HowToPlayModal';

interface HomeScreenProps {
  initial: GameSettings;
  onStart: (settings: GameSettings) => void;
  resumeAvailable?: boolean;
  onResume?: () => void;
  onUpdateSettings?: (partial: Partial<GameSettings>) => void;
  onCreateRoom?: (name: string, rules: RoomRules) => void | Promise<unknown>;
  onJoinRoom?: (code: string, name: string) => void | Promise<unknown>;
  onlineStatus?: string;
}

const DIFFICULTIES: Array<{ id: Difficulty; label: string }> = [
  { id: 'easy', label: 'Easy' },
  { id: 'medium', label: 'Medium' },
  { id: 'hard', label: 'Hard' },
];

export function HomeScreen({
  initial,
  onStart,
  resumeAvailable = false,
  onResume,
  onUpdateSettings,
  onCreateRoom,
  onJoinRoom,
  onlineStatus,
}: HomeScreenProps) {
  const [mode, setMode] = useState<HomeMode>(initial.mode);
  const [difficulty, setDifficulty] = useState<Difficulty>(initial.difficulty);
  const [player1Name, setPlayer1Name] = useState(initial.player1Name);
  const [player2Name, setPlayer2Name] = useState(initial.player2Name);
  const [salvo, setSalvo] = useState<boolean>(initial.salvo === true);
  const [fleetSize, setFleetSize] = useState<FleetSize>(initial.fleetSize === 'quick' ? 'quick' : 'classic');
  const [extraShot, setExtraShot] = useState<boolean>(initial.extraShot === true);
  const [soundEnabled, setSoundEnabledState] = useState<boolean>(initial.soundEnabled === true);
  const [onlineName, setOnlineName] = useState(initial.player1Name);
  const [joinCode, setJoinCode] = useState('');
  const [onlineError, setOnlineError] = useState('');
  const [onlineAvailable, setOnlineAvailable] = useState<boolean | null>(null);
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
        const data = (await res.json().catch(() => null)) as
          | { shutdownAvailable?: unknown; onlineAvailable?: unknown }
          | null;
        if (!cancelled && data?.shutdownAvailable === true) setShutdownAvailable(true);
        if (!cancelled) setOnlineAvailable(data?.onlineAvailable === true);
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

  const toggleSound = () => {
    const next = !soundEnabled;
    setSoundEnabledState(next);
    setSoundEngineEnabled(next);
    if (next) playCue('click');
    onUpdateSettings?.({ soundEnabled: next });
  };

  const currentSettings = (): GameSettings => ({
    mode: mode === 'local' ? 'local' : 'ai',
    difficulty,
    player1Name,
    player2Name,
    theme,
    salvo,
    fleetSize,
    extraShot: salvo ? false : extraShot,
    soundEnabled,
  });

  const doCreateRoom = async () => {
    setOnlineError('');
    try {
      await onCreateRoom?.(onlineName, {
        salvo,
        fleetSize,
        extraShot: salvo ? false : extraShot,
      });
    } catch (e) {
      setOnlineError(e instanceof Error ? e.message : 'Could not create room');
    }
  };

  const doJoinRoom = async () => {
    setOnlineError('');
    try {
      await onJoinRoom?.(joinCode.trim().toUpperCase(), onlineName);
    } catch (e) {
      setOnlineError(e instanceof Error ? e.message : 'Could not join room');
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
        {resumeAvailable && onResume && (
          <div className="resume-card panel" role="status">
            <h2>Resume game</h2>
            <p className="muted small">An in-progress game was saved on this device.</p>
            <button type="button" className="btn primary" onClick={onResume}>
              Resume game
            </button>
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
            <button type="button" aria-pressed={mode === 'online'} className={mode === 'online' ? 'active' : ''} onClick={() => setMode('online')}>
              Online (local server)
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

          <div className="salvo-row">
            <button
              type="button"
              role="switch"
              aria-checked={fleetSize === 'quick'}
              className="btn salvo-switch"
              onClick={() => setFleetSize((f) => (f === 'quick' ? 'classic' : 'quick'))}
            >
              Quick fleet: {fleetSize === 'quick' ? 'On' : 'Off'}
            </button>
            <p className="muted small">Battleship 4 · Cruiser 3 · Destroyer 2 (9 cells) instead of the classic five.</p>
          </div>

          <div className="salvo-row">
            <button
              type="button"
              role="switch"
              aria-checked={extraShot && !salvo}
              disabled={salvo}
              className="btn salvo-switch"
              onClick={() => setExtraShot((s) => !s)}
            >
              Extra shot on hit: {extraShot && !salvo ? 'On' : 'Off'}
            </button>
            <p className="muted small">
              {salvo
                ? 'Salvo overrides extra shot — this toggle is disabled while Salvo is on.'
                : 'Classic only: a hit or sunk (not the winning shot) keeps your turn.'}
            </p>
          </div>

          <div className="salvo-row">
            <button
              type="button"
              role="switch"
              aria-checked={soundEnabled}
              className="btn salvo-switch"
              onClick={toggleSound}
            >
              Sound effects: {soundEnabled ? 'On' : 'Off'}
            </button>
            <p className="muted small">Synthesized cues for firing, hits, misses, sinking and wins. Off by default.</p>
          </div>

          {mode === 'online' && (
            <div className="online-panel">
              <h2>Online multiplayer</h2>
              <p className="muted small" role="status">
                {onlineStatus ??
                  (onlineAvailable === true
                    ? 'Connected server: online play available.'
                    : onlineAvailable === false
                      ? 'Server unreachable — online play needs `npm run serve` (the local server). Offline modes still work.'
                      : 'Checking server… online play needs `npm run serve`.')}
              </p>
              {onlineAvailable === false && (
                <p className="muted small">
                  Online play needs <code>npm run serve</code>. Static hosting (e.g. GitHub Pages) only offers vs-AI and local play.
                </p>
              )}
              <label className="field">
                Display name
                <input type="text" value={onlineName} maxLength={20} placeholder="Player 1" onChange={(e) => setOnlineName(e.target.value)} />
              </label>
              <p className="muted small">As host you set Salvo / Quick fleet / Extra shot above; your guest plays by those rules. Theme stays your own look.</p>
              <div className="home-actions">
                <button type="button" className="btn primary" onClick={() => void doCreateRoom()}>
                  Create room
                </button>
              </div>
              <label className="field">
                Room code
                <input type="text" value={joinCode} maxLength={20} placeholder="ABC123" onChange={(e) => setJoinCode(e.target.value)} />
              </label>
              <div className="home-actions">
                <button type="button" className="btn" onClick={() => void doJoinRoom()}>
                  Join room
                </button>
              </div>
              {onlineError && (
                <p className="error-msg" role="alert">{onlineError}</p>
              )}
            </div>
          )}

          {mode !== 'online' && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (serverStopped) return;
              onStart(currentSettings());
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
          )}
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
