import { useEffect, useRef, useState } from 'react';
import {
  createPlayer,
  generateRandomFleet,
  getFleet,
  placeShip,
  randomPlacementFor,
  type Coord,
  type Orientation,
  type PlayerState,
} from '../../game/index';
import type { PersonalizedSnapshot } from '../../online/protocol';
import type { GameState } from '../../state/gameState';
import type { EraId } from '../../themes/eraThemes';
import { BattleScreen } from './BattleScreen';
import { PlacementScreen } from './PlacementScreen';

interface OnlineScreenProps {
  snapshot: PersonalizedSnapshot;
  era: EraId;
  soundEnabled: boolean;
  onSubmitPlacement: (ships: Array<{ defId: string; start: Coord; orientation: Orientation }>) => void | Promise<unknown>;
  onFire: (coord: Coord) => void | Promise<unknown>;
  onFireSalvo: (coords: Coord[]) => void | Promise<unknown>;
  onEndTurn: () => void | Promise<unknown>;
  onRematchVote: () => void | Promise<unknown>;
  onLeave: () => void;
}

export function OnlineScreen({
  snapshot,
  era,
  soundEnabled,
  onSubmitPlacement,
  onFire,
  onFireSalvo,
  onEndTurn,
  onRematchVote,
  onLeave,
}: OnlineScreenProps) {
  const myName = snapshot.players[snapshot.seat]?.name ?? 'Player 1';
  const oppName = snapshot.players[(1 - snapshot.seat) as 0 | 1]?.name ?? 'Opponent';
  const [localPlayer, setLocalPlayer] = useState<PlayerState>(() => createPlayer(myName));
  const [error, setError] = useState('');
  const prevPhaseRef = useRef(snapshot.phase);

  // Fresh local placement board when a new placement phase begins (e.g. rematch).
  useEffect(() => {
    if (prevPhaseRef.current !== 'placement' && snapshot.phase === 'placement') {
      setLocalPlayer(createPlayer(myName));
      setError('');
    }
    prevPhaseRef.current = snapshot.phase;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snapshot.phase]);

  const fleet = getFleet(snapshot.rules.fleetSize);

  const handlePlace = (defId: string, start: Coord, orientation: Orientation) => {
    try {
      setLocalPlayer((p) => placeShip(p, defId, start, orientation));
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Invalid placement');
    }
  };

  const handleRandomize = () => {
    setLocalPlayer((p) => {
      const remaining = fleet.filter((d) => !p.ships.some((s) => s.defId === d.id));
      if (remaining.length === fleet.length) {
        return { ...p, ships: generateRandomFleet(Math.random, snapshot.rules.fleetSize) };
      }
      const ships = [...p.ships];
      for (const def of remaining) {
        const placed = randomPlacementFor(def.id, ships);
        if (!placed) return { ...p, ships: generateRandomFleet(Math.random, snapshot.rules.fleetSize) };
        ships.push(placed);
      }
      return { ...p, ships };
    });
  };

  const handleFinish = async () => {
    const ships = localPlayer.ships.map((s) => ({
      defId: s.defId,
      start: s.cells[0] as Coord,
      orientation: ((s.cells[1]?.col ?? 0) > (s.cells[0]?.col ?? 0) ? 'horizontal' : 'vertical') as Orientation,
    }));
    try {
      setError('');
      await onSubmitPlacement(ships);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Placement rejected by server');
    }
  };

  if (snapshot.phase === 'placement') {
    if (snapshot.myReady) {
      return (
        <section className="privacy-screen">
          <div className="panel privacy-panel">
            <h2>Fleet submitted</h2>
            <p>Room {snapshot.roomCode} — waiting for {oppName} to place their fleet…</p>
            <div className="home-actions">
              <button type="button" className="btn" onClick={onLeave}>Leave room</button>
            </div>
          </div>
        </section>
      );
    }
    return (
      <section className="online-screen">
        <p className="turn-banner" role="status">
          Online room <strong>{snapshot.roomCode}</strong> — you are {myName}. Place your fleet.
        </p>
        {!snapshot.opponentConnected && snapshot.players[1] && (
          <p className="turn-banner" role="status">Opponent disconnected — waiting for them to rejoin (10-minute grace).</p>
        )}
        <PlacementScreen
          player={localPlayer}
          era={era}
          finishLabel="Submit fleet"
          fleetSize={snapshot.rules.fleetSize}
          soundEnabled={soundEnabled}
          onPlace={handlePlace}
          onRandomize={handleRandomize}
          onUndo={() => setLocalPlayer((p) => ({ ...p, ships: p.ships.slice(0, -1) }))}
          onClear={() => setLocalPlayer((p) => ({ ...p, ships: [] }))}
          onFinish={() => void handleFinish()}
        />
        {error && <p className="error-msg" role="alert">{error}</p>}
        <div className="home-actions">
          <button type="button" className="btn" onClick={onLeave}>Leave room</button>
        </div>
      </section>
    );
  }

  if (snapshot.phase === 'gameover') {
    const winnerName = snapshot.winnerSeat === snapshot.seat ? myName : oppName;
    const iVoted = snapshot.rematchVotes[snapshot.seat];
    const oppVoted = snapshot.rematchVotes[(1 - snapshot.seat) as 0 | 1];
    return (
      <section className="gameover-screen">
        <div className="panel gameover-panel">
          <h2>{winnerName} wins!</h2>
          <p>Room {snapshot.roomCode} — game over.</p>
          <p className="muted small" role="status">
            {iVoted ? 'You voted for a rematch.' : 'Vote for a rematch to play again with the same rules.'}
            {oppVoted ? ' Your opponent voted for a rematch.' : ''}
          </p>
          <div className="home-actions">
            <button type="button" className="btn primary" onClick={() => void onRematchVote()} disabled={iVoted}>
              Rematch
            </button>
            <button type="button" className="btn" onClick={onLeave}>
              Back to menu
            </button>
          </div>
        </div>
      </section>
    );
  }

  // Battle: synthesize a viewer-shaped GameState from the personalized snapshot.
  const ownPlayer: PlayerState = {
    name: myName,
    ships: snapshot.ownShips,
    knowledge: snapshot.ownKnowledgeByOpponent,
    shots: snapshot.myShots,
  };
  const oppPlayer: PlayerState = {
    name: oppName,
    ships: snapshot.opponentShips
      .filter((s) => s.sunk && s.cells)
      .map((s) => ({ defId: s.defId, cells: s.cells as Coord[], hits: s.cells as Coord[], sunk: true })),
    knowledge: snapshot.opponentKnowledge,
    shots: snapshot.opponentShots,
  };
  const lastShot: GameState['lastShot'] = snapshot.lastShot
    ? {
        by: (snapshot.lastShot.bySeat === snapshot.seat ? 0 : 1) as 0 | 1,
        coord: snapshot.lastShot.coord,
        result:
          snapshot.lastShot.resultType === 'sunk'
            ? { type: 'sunk', shipId: snapshot.lastShot.shipId ?? 'destroyer' }
            : snapshot.lastShot.resultType === 'win'
              ? { type: 'win', shipId: snapshot.lastShot.shipId ?? 'destroyer' }
              : snapshot.lastShot.resultType === 'hit'
                ? { type: 'hit' }
                : { type: 'miss' },
      }
    : null;
  const synthState: GameState = {
    screen: 'battle',
    settings: {
      mode: 'ai',
      difficulty: 'easy',
      player1Name: myName,
      player2Name: oppName,
      theme: era,
      salvo: snapshot.rules.salvo,
      fleetSize: snapshot.rules.fleetSize,
      extraShot: snapshot.rules.extraShot,
      soundEnabled,
    },
    players: [ownPlayer, oppPlayer],
    placingPlayer: 0,
    activePlayer: snapshot.activeSeat === snapshot.seat ? 0 : 1,
    pendingPlayer: null,
    privacyPurpose: null,
    winner: null,
    log: snapshot.log,
    lastShot,
    salvoQuota: snapshot.salvoQuota,
    salvoShotsLeft: snapshot.salvoShotsLeft,
  };

  return (
    <section className="online-screen">
      <p className="turn-banner" role="status">
        Online room <strong>{snapshot.roomCode}</strong> — {myName} vs {oppName}
        {!snapshot.opponentConnected && ' · Opponent disconnected (waiting… 10-minute grace, then forfeit)'}
      </p>
      {error && <p className="error-msg" role="alert">{error}</p>}
      <BattleScreen
        state={synthState}
        fleetSize={snapshot.rules.fleetSize}
        suppressAi
        forcedHumanTurn={snapshot.activeSeat === snapshot.seat}
        onFire={(coord) => {
          void Promise.resolve(onFire(coord)).catch((e) => setError(e instanceof Error ? e.message : 'Shot rejected'));
        }}
        onFireSalvoBatch={async (coords) => {
          await onFireSalvo(coords);
        }}
        onEndTurn={() => void onEndTurn()}
      />
      <div className="home-actions">
        <button type="button" className="btn" onClick={onLeave}>Leave room</button>
      </div>
    </section>
  );
}
