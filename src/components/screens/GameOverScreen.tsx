import { getPlayerStats, type GameState } from '../../state/gameState';
import { StatsPanel } from '../StatsPanel';

interface GameOverScreenProps {
  state: GameState;
  onRematch: () => void;
  onMenu: () => void;
}

export function GameOverScreen({ state, onRematch, onMenu }: GameOverScreenProps) {
  const winnerIndex = state.winner ?? 0;
  const winner = state.players[winnerIndex];
  const loser = state.players[1 - winnerIndex];
  if (!winner || !loser) return null;

  return (
    <section className="gameover-screen">
      <div className="panel gameover-panel">
        <h2>{winner.name} wins!</h2>
        <p>All {state.settings.fleetSize === 'quick' ? 'three' : 'five'} of {loser.name}&rsquo;s ships are sunk.</p>
        <div className="gameover-stats">
          <StatsPanel name={winner.name} stats={getPlayerStats(winner, loser)} />
          <StatsPanel name={loser.name} stats={getPlayerStats(loser, winner)} />
        </div>
        <div className="home-actions">
          <button type="button" className="btn primary" onClick={onRematch}>
            Rematch
          </button>
          <button type="button" className="btn" onClick={onMenu}>
            Back to menu
          </button>
        </div>
      </div>
    </section>
  );
}
