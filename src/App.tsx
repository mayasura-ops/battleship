import { useEffect, useReducer, useState } from 'react';
import { BattleScreen } from './components/screens/BattleScreen';
import { GameOverScreen } from './components/screens/GameOverScreen';
import { HomeScreen } from './components/screens/HomeScreen';
import { PlacementScreen } from './components/screens/PlacementScreen';
import { PrivacyGate } from './components/screens/PrivacyGate';
import { CreditsDialog } from './components/CreditsDialog';
import { StopExit } from './components/StopExit';
import {
  gameReducer,
  initialState,
  parsePersistedSettings,
  settingsForStorage,
  type GameState,
} from './state/gameState';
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

export default function App() {
  const [state, dispatch] = useReducer(gameReducer, undefined, init);
  const [showCredits, setShowCredits] = useState(false);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, settingsForStorage(state.settings));
    } catch {
      // Storage unavailable — settings just won't persist.
    }
  }, [state.settings]);

  const placingPlayerState = state.players[state.placingPlayer];
  const finishLabel =
    state.settings.mode === 'local' && state.placingPlayer === 0
      ? `Continue to ${(state.players[1]?.name ?? 'Player 2')}’s placement`
      : 'Start battle';

  const era = getEraTheme(state.settings.theme);
  const footerNames = namedFleet(era)
    .map((def) => `${def.name} ${def.length}`)
    .join(' · ');

  const showStopExit = state.screen === 'placement' || state.screen === 'battle';
  const exitToHome = () => dispatch({ type: 'EXIT_TO_HOME' });

  return (
    <div className="app" data-theme={state.settings.theme}>
      <header className="app-header">
        <h1>Battleship</h1>
        <p className="muted">Sink all five enemy ships. Hits don’t earn extra shots{state.settings.salvo ? ' — Salvo fires per salvo, turns still alternate' : ''} — turns always alternate.</p>
        {showStopExit && (
          <div className="app-header-actions">
            <StopExit onExit={exitToHome} />
          </div>
        )}
      </header>

      <main>
        {state.screen === 'home' && (
          <HomeScreen
            initial={state.settings}
            onStart={(settings) => dispatch({ type: 'START_GAME', settings })}
          />
        )}

        {state.screen === 'placement' && placingPlayerState && (
          <PlacementScreen
            key={`${state.placingPlayer}-${placingPlayerState.name}`}
            player={placingPlayerState}
            era={state.settings.theme}
            finishLabel={finishLabel}
            onPlace={(defId, start, orientation) =>
              dispatch({ type: 'PLACE_SHIP', defId, start, orientation })
            }
            onRandomize={() => dispatch({ type: 'RANDOMIZE_PLACEMENT' })}
            onUndo={() => dispatch({ type: 'UNDO_PLACEMENT' })}
            onClear={() => dispatch({ type: 'CLEAR_PLACEMENT' })}
            onFinish={() => dispatch({ type: 'FINISH_PLACEMENT' })}
          />
        )}

        {state.screen === 'privacy' && state.pendingPlayer !== null && (
          <PrivacyGate
            nextPlayerName={state.players[state.pendingPlayer]?.name ?? 'next player'}
            purpose={state.privacyPurpose ?? 'battle'}
            onContinue={() => dispatch({ type: 'PRIVACY_CONTINUE' })}
            onExit={exitToHome}
          />
        )}

        {state.screen === 'battle' && (
          <BattleScreen
            state={state}
            onFire={(coord) => dispatch({ type: 'FIRE_SHOT', coord })}
            onEndTurn={() => dispatch({ type: 'END_TURN' })}
          />
        )}

        {state.screen === 'gameover' && (
          <GameOverScreen
            state={state}
            onRematch={() => dispatch({ type: 'REMATCH' })}
            onMenu={() => dispatch({ type: 'TO_HOME' })}
          />
        )}
      </main>

      <footer className="app-footer muted">
        {era.label} rules · {footerNames}{' '}
        <button type="button" className="btn-link credits-link" onClick={() => setShowCredits(true)}>
          Image credits
        </button>
      </footer>
      {showCredits && <CreditsDialog onClose={() => setShowCredits(false)} />}
    </div>
  );
}
