import { useEffect, useReducer, useRef, useState } from 'react';
import { BattleScreen } from './components/screens/BattleScreen';
import { GameOverScreen } from './components/screens/GameOverScreen';
import { HomeScreen } from './components/screens/HomeScreen';
import { OnlineScreen } from './components/screens/OnlineScreen';
import { PlacementScreen } from './components/screens/PlacementScreen';
import { PrivacyGate } from './components/screens/PrivacyGate';
import { CreditsDialog } from './components/CreditsDialog';
import { StopExit } from './components/StopExit';
import { setSoundEnabled } from './audio/soundEngine';
import {
  GAME_SNAPSHOT_KEY,
  gameReducer,
  initialState,
  parseGameSnapshot,
  parsePersistedSettings,
  serializeGameSnapshot,
  settingsForStorage,
  type GameState,
} from './state/gameState';
import { SEAT_TOKEN_KEY_PREFIX, type PersonalizedSnapshot, type RoomRules } from './online/protocol';
import { getFleet } from './game/index';
import { getEraTheme, namedFleet } from './themes/eraThemes';

const STORAGE_KEY = 'battleship-settings';

function loadSettings() {
  try {
    return parsePersistedSettings(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    return parsePersistedSettings(null);
  }
}

function init(): GameState {
  const settings = loadSettings();
  return { ...initialState, settings };
}

function loadResumeSnapshot(): GameState | null {
  try {
    return parseGameSnapshot(window.localStorage.getItem(GAME_SNAPSHOT_KEY));
  } catch {
    return null;
  }
}

export default function App() {
  const [state, dispatch] = useReducer(gameReducer, undefined, init);
  const [showCredits, setShowCredits] = useState(false);
  const [resumeSnapshot, setResumeSnapshot] = useState<GameState | null>(() => loadResumeSnapshot());
  const [onlineSnapshot, setOnlineSnapshot] = useState<PersonalizedSnapshot | null>(null);
  const [onlineError, setOnlineError] = useState('');
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const clientRef = useRef<any>(null);
  const rejoinTriedRef = useRef(false);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, settingsForStorage(state.settings));
    } catch {
      // Storage unavailable — settings just won't persist.
    }
  }, [state.settings]);

  // Sound preference sync (lazy AudioContext inside the engine).
  useEffect(() => {
    setSoundEnabled(state.settings.soundEnabled === true);
  }, [state.settings.soundEnabled]);

  // Offline resume autosave: save on every change; cleared when a game ends
  // or is exited. On first mount (home with a pre-existing snapshot) the
  // snapshot is preserved so the Resume card can be offered.
  const prevScreenRef = useRef<string | null>(null);
  useEffect(() => {
    const prev = prevScreenRef.current;
    prevScreenRef.current = state.screen;
    try {
      const serialized = serializeGameSnapshot(state);
      if (serialized) {
        window.localStorage.setItem(GAME_SNAPSHOT_KEY, serialized);
      } else if (
        prev !== null &&
        prev !== 'home' &&
        prev !== 'gameover' &&
        (state.screen === 'home' || state.screen === 'gameover')
      ) {
        window.localStorage.removeItem(GAME_SNAPSHOT_KEY);
        setResumeSnapshot(null);
      }
    } catch {
      // Storage failures are caught and ignored.
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  // Clear the seat token once an online game is over (forfeit/leave handled on leave).
  useEffect(() => {
    if (onlineSnapshot?.phase === 'gameover') {
      try {
        window.localStorage.removeItem(`${SEAT_TOKEN_KEY_PREFIX}${onlineSnapshot.roomCode}`);
      } catch { /* ignore */ }
    }
  }, [onlineSnapshot]);

  const ensureClient = async () => {
    if (clientRef.current) return clientRef.current;
    const mod = await import('./online/client');
    const client = new mod.OnlineClient();
    clientRef.current = client;
    await client.connect();
    client.onSnapshot((s: PersonalizedSnapshot) => setOnlineSnapshot(s));
    client.onGameOver((s: PersonalizedSnapshot) => setOnlineSnapshot(s));
    client.onPresence(() => undefined);
    client.onError((e: { message: string }) => setOnlineError(e.message));
    return client;
  };

  const rememberSeat = (roomCode: string, token: string) => {
    try {
      window.localStorage.setItem(`${SEAT_TOKEN_KEY_PREFIX}${roomCode}`, token);
    } catch { /* ignore */ }
  };

  const forgetSeat = (roomCode: string | null) => {
    if (!roomCode) return;
    try {
      window.localStorage.removeItem(`${SEAT_TOKEN_KEY_PREFIX}${roomCode}`);
    } catch { /* ignore */ }
  };

  const handleCreateRoom = async (name: string, rules: RoomRules) => {
    setOnlineError('');
    const client = await ensureClient();
    const res = await client.createRoom(name, rules);
    rememberSeat(res.roomCode, res.seatToken);
    setOnlineSnapshot(res.snapshot);
  };

  const handleJoinRoom = async (code: string, name: string) => {
    setOnlineError('');
    const client = await ensureClient();
    const res = await client.joinRoom(code, name);
    rememberSeat(res.roomCode, res.seatToken);
    setOnlineSnapshot(res.snapshot);
  };

  const handleLeaveOnline = async () => {
    const client = clientRef.current;
    const code = onlineSnapshot?.roomCode ?? client?.roomCode ?? null;
    try {
      await client?.leave();
    } catch { /* ignore */ }
    forgetSeat(code);
    client?.disconnectSocket();
    clientRef.current = null;
    setOnlineSnapshot(null);
  };

  // Seat-token rejoin on load (survives reload/disconnect within grace).
  useEffect(() => {
    if (rejoinTriedRef.current) return;
    rejoinTriedRef.current = true;
    let cancelled = false;
    (async () => {
      let found: { code: string; token: string } | null = null;
      try {
        for (let i = 0; i < window.localStorage.length; i++) {
          const key = window.localStorage.key(i) ?? '';
          if (key.startsWith(SEAT_TOKEN_KEY_PREFIX)) {
            const token = window.localStorage.getItem(key);
            if (token) {
              found = { code: key.slice(SEAT_TOKEN_KEY_PREFIX.length), token };
              break;
            }
          }
        }
      } catch { /* ignore */ }
      if (!found || cancelled) return;
      try {
        const client = await ensureClient();
        const res = await client.rejoin(found.code, found.token);
        if (!cancelled) setOnlineSnapshot(res.snapshot);
      } catch {
        forgetSeat(found.code);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const placingPlayerState = state.players[state.placingPlayer];
  const finishLabel =
    state.settings.mode === 'local' && state.placingPlayer === 0
      ? `Continue to ${(state.players[1]?.name ?? 'Player 2')}’s placement`
      : 'Start battle';

  const era = getEraTheme(state.settings.theme);
  const activeFleetSize = onlineSnapshot?.rules.fleetSize ?? state.settings.fleetSize;
  const footerNames = namedFleet(era)
    .filter((def) => getFleet(activeFleetSize).some((f) => f.id === def.id))
    .map((def) => `${def.name} ${def.length}`)
    .join(' · ');
  const muteToggle = (
    <button
      type="button"
      className="btn-link"
      aria-pressed={state.settings.soundEnabled === true}
      onClick={() => dispatch({ type: 'UPDATE_SETTINGS', settings: { soundEnabled: !(state.settings.soundEnabled === true) } })}
    >
      Sound: {state.settings.soundEnabled ? 'On' : 'Off'}
    </button>
  );

  const showStopExit =
    !onlineSnapshot && (state.screen === 'placement' || state.screen === 'battle');
  const exitToHome = () => dispatch({ type: 'EXIT_TO_HOME' });

  return (
    <div className="app" data-theme={state.settings.theme}>
      <header className="app-header">
        <h1>Battleship</h1>
        <p className="muted">
          Sink all enemy ships.
          {state.settings.extraShot && !state.settings.salvo
            ? ' Extra shot on hit is on.'
            : ' Hits don’t earn extra shots.'}
          {state.settings.salvo ? ' Salvo fires per salvo, turns still alternate.' : ''}
        </p>
        {onlineError && (
          <p className="error-msg" role="alert">{onlineError}</p>
        )}
        {showStopExit && (
          <div className="app-header-actions">
            <StopExit onExit={exitToHome} />
          </div>
        )}
      </header>

      <main>
        {onlineSnapshot && (
          <OnlineScreen
            snapshot={onlineSnapshot}
            era={state.settings.theme}
            soundEnabled={state.settings.soundEnabled === true}
            onSubmitPlacement={(ships) => clientRef.current?.submitPlacement(ships)}
            onFire={(coord) => clientRef.current?.fireShot(coord)}
            onFireSalvo={(coords) => clientRef.current?.fireSalvo(coords)}
            onEndTurn={() => clientRef.current?.endTurn()}
            onRematchVote={() => clientRef.current?.rematchVote()}
            onLeave={() => void handleLeaveOnline()}
          />
        )}

        {!onlineSnapshot && state.screen === 'home' && (
          <HomeScreen
            initial={state.settings}
            resumeAvailable={!!resumeSnapshot}
            onResume={() => {
              if (resumeSnapshot) {
                dispatch({ type: 'RESTORE_GAME', state: resumeSnapshot });
                setResumeSnapshot(null);
              }
            }}
            onUpdateSettings={(partial) => dispatch({ type: 'UPDATE_SETTINGS', settings: partial })}
            onCreateRoom={handleCreateRoom}
            onJoinRoom={handleJoinRoom}
            onStart={(settings) => dispatch({ type: 'START_GAME', settings })}
          />
        )}

        {!onlineSnapshot && state.screen === 'placement' && placingPlayerState && (
          <PlacementScreen
            key={`${state.placingPlayer}-${placingPlayerState.name}`}
            player={placingPlayerState}
            era={state.settings.theme}
            finishLabel={finishLabel}
            fleetSize={state.settings.fleetSize}
            soundEnabled={state.settings.soundEnabled === true}
            onPlace={(defId, start, orientation) =>
              dispatch({ type: 'PLACE_SHIP', defId, start, orientation })
            }
            onRandomize={() => dispatch({ type: 'RANDOMIZE_PLACEMENT' })}
            onUndo={() => dispatch({ type: 'UNDO_PLACEMENT' })}
            onClear={() => dispatch({ type: 'CLEAR_PLACEMENT' })}
            onFinish={() => dispatch({ type: 'FINISH_PLACEMENT' })}
          />
        )}

        {!onlineSnapshot && state.screen === 'privacy' && state.pendingPlayer !== null && (
          <PrivacyGate
            nextPlayerName={state.players[state.pendingPlayer]?.name ?? 'next player'}
            purpose={state.privacyPurpose ?? 'battle'}
            onContinue={() => dispatch({ type: 'PRIVACY_CONTINUE' })}
            onExit={exitToHome}
          />
        )}

        {!onlineSnapshot && state.screen === 'battle' && (
          <BattleScreen
            state={state}
            fleetSize={state.settings.fleetSize}
            onFire={(coord) => dispatch({ type: 'FIRE_SHOT', coord })}
            onEndTurn={() => dispatch({ type: 'END_TURN' })}
          />
        )}

        {!onlineSnapshot && state.screen === 'gameover' && (
          <GameOverScreen
            state={state}
            onRematch={() => dispatch({ type: 'REMATCH' })}
            onMenu={() => dispatch({ type: 'TO_HOME' })}
          />
        )}
      </main>

      <footer className="app-footer muted">
        {era.label} rules · {footerNames} · {muteToggle}{' '}
        <button type="button" className="btn-link credits-link" onClick={() => setShowCredits(true)}>
          Image credits
        </button>
      </footer>
      {showCredits && <CreditsDialog onClose={() => setShowCredits(false)} />}
    </div>
  );
}
