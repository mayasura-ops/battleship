import { useEffect, useRef, useState } from 'react';
import { chooseShot } from '../../ai/index';
import {
  coordKey,
  coordsEqual,
  formatCoord,
  getFleet,
  getShipDef,
  remainingShips,
  shipAt,
  type Coord,
  type FleetSize,
  type PlayerState,
  type ShipDef,
} from '../../game/index';
import { playCue } from '../../audio/soundEngine';
import { getPlayerStats, opponentIndex, type GameState } from '../../state/gameState';
import {
  getEraTheme,
  shipDisplayName,
  usesSilhouettes,
  type EraId,
} from '../../themes/eraThemes';
import { hasShipArtwork } from '../../themes/shipArtwork';
import { Board, type CellVisual, type ShipOverlay } from '../Board';
import { EventLog } from '../EventLog';
import { FleetPanel, type FleetEntry } from '../FleetPanel';
import { ShotHistory, type ShotHistoryEntry } from '../ShotHistory';
import { StatsPanel } from '../StatsPanel';

interface BattleScreenProps {
  state: GameState;
  onFire: (coord: Coord) => void;
  onEndTurn?: () => void;
  /** Online / variant overrides (defaults preserve offline behaviour). */
  fleetSize?: FleetSize;
  suppressAi?: boolean;
  forcedHumanTurn?: boolean;
  onFireSalvoBatch?: (coords: Coord[]) => void | Promise<unknown>;
}

function ownFleetEntries(player: PlayerState, theme: EraId, fleet: readonly ShipDef[]): FleetEntry[] {
  return fleet.map((def) => {
    const ship = player.ships.find((s) => s.defId === def.id);
    return {
      id: def.id,
      name: shipDisplayName(theme, def.id),
      length: def.length,
      sunk: ship?.sunk ?? false,
      detail: !ship ? 'not placed' : ship.sunk ? 'Sunk' : `${ship.hits.length} hit${ship.hits.length === 1 ? '' : 's'}`,
      era: theme,
    };
  });
}

function opponentFleetEntries(defender: PlayerState, theme: EraId, fleet: readonly ShipDef[]): FleetEntry[] {
  return fleet.map((def) => {
    const ship = defender.ships.find((s) => s.defId === def.id);
    const sunk = ship?.sunk ?? false;
    return {
      id: def.id,
      name: shipDisplayName(theme, def.id),
      length: def.length,
      sunk,
      detail: sunk ? 'Sunk' : 'Afloat',
      era: theme,
    };
  });
}

function shipHasArt(theme: EraId, shipId: string): boolean {
  return hasShipArtwork(theme, shipId) || usesSilhouettes(theme);
}

export function BattleScreen({
  state,
  onFire,
  onEndTurn,
  fleetSize,
  suppressAi = false,
  forcedHumanTurn,
  onFireSalvoBatch,
}: BattleScreenProps) {
  const fleet = getFleet(fleetSize ?? state.settings.fleetSize);
  const { settings, players, activePlayer, winner, log, lastShot } = state;
  // Perspective lock: in vs-AI mode always render from the human's viewpoint.
  const viewerIndex: 0 | 1 = settings.mode === 'ai' ? 0 : activePlayer;
  const viewer = players[viewerIndex] as PlayerState;
  const viewDefenderIndex = opponentIndex(viewerIndex);
  const viewDefender = players[viewDefenderIndex] as PlayerState;
  const isAiTurn = settings.mode === 'ai' && activePlayer === 1 && !suppressAi;
  const humanTurn = forcedHumanTurn ?? (winner === null && !isAiTurn);
  const salvo = settings.salvo === true;
  const quota = salvo ? (state.salvoQuota ?? 0) : 0;

  const [marks, setMarks] = useState<Coord[]>([]);
  const [firing, setFiring] = useState(false);
  const queueRef = useRef<Coord[]>([]);
  const timerRef = useRef<number | null>(null);
  const prevActiveRef = useRef(activePlayer);

  // Reset marks on handover (local) / turn change.
  useEffect(() => {
    if (prevActiveRef.current !== activePlayer) {
      prevActiveRef.current = activePlayer;
      setMarks([]);
      queueRef.current = [];
      setFiring(false);
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    }
  }, [activePlayer]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  // Sound cues from shot resolution (off by default; no-op without a context).
  const prevShotRef = useRef(state.lastShot);
  useEffect(() => {
    const prev = prevShotRef.current;
    prevShotRef.current = state.lastShot;
    if (state.settings.soundEnabled && state.lastShot && state.lastShot !== prev) {
      playCue(state.lastShot.result.type === 'win' ? 'win' : state.lastShot.result.type);
    }
  }, [state.lastShot, state.settings.soundEnabled]);

  // Computer takes its shot after a short pause so the result is readable.
  // In Salvo this effect re-arms after every shot (players identity changes)
  // while it is still the computer's turn, giving ~700ms per shot.
  useEffect(() => {
    if (suppressAi) return;
    if (settings.mode !== 'ai' || activePlayer !== 1 || winner !== null) return;
    const timer = window.setTimeout(() => {
      const human = players[0] as PlayerState;
      const shot = chooseShot(
        human.knowledge,
        remainingShips(human).map((s) => (getShipDef(s.defId) as NonNullable<ReturnType<typeof getShipDef>>).length),
        settings.difficulty,
      );
      onFire(shot);
    }, 700);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.mode, settings.difficulty, activePlayer, winner, players]);

  const toggleMark = (coord: Coord) => {
    if (!salvo || !humanTurn || firing) return;
    setMarks((prev) => {
      const idx = prev.findIndex((c) => coordsEqual(c, coord));
      if (idx >= 0) return prev.filter((_, i) => i !== idx);
      if (prev.length >= quota) return prev;
      return [...prev, coord];
    });
  };

  const stepQueue = (remaining: Coord[], originalCount: number, originalQuota: number) => {
    if (remaining.length === 0) {
      setFiring(false);
      if (originalCount < originalQuota) {
        timerRef.current = window.setTimeout(() => onEndTurn?.(), 60);
      }
      return;
    }
    timerRef.current = window.setTimeout(() => {
      const [first, ...rest] = remaining;
      if (!first) return;
      onFire(first);
      setMarks((prev) => prev.filter((c) => !coordsEqual(c, first)));
      if (rest.length === 0) {
        setFiring(false);
        queueRef.current = [];
        if (originalCount < originalQuota) {
          timerRef.current = window.setTimeout(() => onEndTurn?.(), 60);
        }
      } else {
        queueRef.current = rest;
        stepQueue(rest, originalCount, originalQuota);
      }
    }, 350);
  };

  const fireSalvo = () => {
    if (marks.length === 0 || firing) return;
    const queue = [...marks];
    if (onFireSalvoBatch) {
      // Online: one salvo:fire batch; fewer-than-quota ends the turn after.
      setFiring(true);
      Promise.resolve(onFireSalvoBatch(queue)).finally(() => {
        setFiring(false);
        setMarks([]);
        if (queue.length < quota) onEndTurn?.();
      });
      return;
    }
    queueRef.current = queue;
    setFiring(true);
    stepQueue(queue, queue.length, quota);
  };

  const ownVisual = (coord: Coord): CellVisual => {
    const ship = shipAt(viewer, coord);
    const hit = ship?.hits.some((h) => coordsEqual(h, coord)) ?? false;
    const incomingMiss = viewer.knowledge[coord.row]?.[coord.col] === 'miss';
    if (hit) {
      return {
        symbol: '✕',
        className: ship?.sunk ? 'cell-hit cell-sunk' : 'cell-hit',
        label: `your ${ship ? shipDisplayName(settings.theme, ship.defId) : 'ship'} hit`,
        disabled: true,
      };
    }
    if (ship) {
      return {
        symbol: shipHasArt(settings.theme, ship.defId) ? '' : '■',
        className: 'ship-cell',
        label: `your ${shipDisplayName(settings.theme, ship.defId)}`,
        disabled: true,
      };
    }
    if (incomingMiss) {
      return { symbol: '–', className: 'cell-miss', label: 'miss', disabled: true };
    }
    return { label: 'empty water', disabled: true };
  };

  const markedIndex = (coord: Coord) => marks.findIndex((c) => coordsEqual(c, coord));

  const targetVisual = (coord: Coord): CellVisual => {
    const known = viewDefender.knowledge[coord.row]?.[coord.col];
    const label = formatCoord(coord);
    if (known === 'hit') {
      return { symbol: '✕', className: 'cell-hit', label: `${label} hit`, disabled: true };
    }
    if (known === 'sunk') {
      return { symbol: '✕', className: 'cell-hit cell-sunk', label: `${label} sunk ship`, disabled: true };
    }
    if (known === 'miss') {
      return { symbol: '–', className: 'cell-miss', label: `${label} miss`, disabled: true };
    }
    if (salvo && humanTurn) {
      const mi = markedIndex(coord);
      if (mi >= 0) {
        return {
          symbol: String(mi + 1),
          className: 'cell-unknown cell-marked',
          label: `${label} marked target ${mi + 1} of ${quota}, activate to unmark`,
          disabled: firing,
        };
      }
      return {
        className: 'cell-unknown',
        label: `mark target ${label} (${marks.length} of ${quota} marked)`,
        disabled: firing,
      };
    }
    return {
      className: 'cell-unknown',
      label: humanTurn ? `fire at ${label}` : `${label} not yet fired at`,
      disabled: !humanTurn,
    };
  };

  const handleTargetClick = (coord: Coord) => {
    if (!humanTurn) return;
    if (salvo) toggleMark(coord);
    else {
      if (state.settings.soundEnabled) playCue('fire');
      onFire(coord);
    }
  };

  const ownOverlays: ShipOverlay[] = [];
  const targetOverlays: ShipOverlay[] = [];
  viewer.ships.forEach((ship) => {
    if (shipHasArt(settings.theme, ship.defId)) {
      ownOverlays.push({
        shipId: ship.defId,
        era: settings.theme,
        cells: ship.cells,
        variant: ship.sunk ? 'sunk' : 'placed',
      });
    }
  });
  viewDefender.ships.filter((ship) => ship.sunk).forEach((ship) => {
    if (shipHasArt(settings.theme, ship.defId)) {
      targetOverlays.push({
        shipId: ship.defId,
        era: settings.theme,
        cells: ship.cells,
        variant: 'sunk',
      });
    }
  });

  const banner = winner !== null
    ? ''
    : suppressAi
      ? humanTurn
        ? salvo
          ? `Your turn — Salvo: mark up to ${quota} cells (${marks.length} marked). Your ships afloat: ${quota}.`
          : 'Your turn — click a cell on the target board to fire.'
        : "Opponent's turn — waiting for their shot…"
      : settings.mode === 'ai'
      ? isAiTurn
        ? 'Computer is aiming…'
        : salvo
          ? `Your turn — Salvo: mark up to ${quota} cells (${marks.length} marked). Your ships afloat: ${quota}.`
          : 'Your turn — click a cell on the target board to fire.'
      : salvo
        ? `${viewer.name}'s turn — Salvo: mark up to ${quota} cells (${marks.length} marked). Your ships afloat: ${quota}.`
        : `${viewer.name}'s turn — fire at ${viewDefender.name}'s board.`;

  const ownHighlight = lastShot && lastShot.by !== viewerIndex ? lastShot.coord : null;
  const targetHighlight = lastShot && lastShot.by === viewerIndex ? lastShot.coord : null;
  void coordKey;

  return (
    <section className="battle-screen">
      {banner && (
        <p className="turn-banner" role="status">
          {banner}
        </p>
      )}
      {salvo && humanTurn && (
        <div className="salvo-controls">
          <p className="salvo-counter" role="status">
            Salvo — mark up to {quota} cells ({marks.length} marked). Your ships afloat: {quota}.
          </p>
          <button
            type="button"
            className="btn primary"
            disabled={marks.length === 0 || firing}
            onClick={fireSalvo}
          >
            Fire Salvo ({marks.length})
          </button>
          <button
            type="button"
            className="btn"
            disabled={marks.length === 0 || firing}
            onClick={() => setMarks([])}
          >
            Clear marks
          </button>
        </div>
      )}
      {salvo && isAiTurn && (
        <p className="salvo-counter" role="status">
          Computer Salvo — {quota} shots this turn.
        </p>
      )}
      <div className="battle-grid">
        <div className="battle-boards">
          <div className="board-own">
            <Board
              title={`${viewer.name} — your fleet`}
              getCellVisual={ownVisual}
              highlightedCoord={ownHighlight}
              shipOverlays={ownOverlays}
            />
          </div>
          <div className="board-target">
            <Board
              title={`${viewDefender.name}'s ${getEraTheme(settings.theme).waters} — target board`}
              getCellVisual={targetVisual}
              onCellClick={humanTurn ? handleTargetClick : undefined}
              highlightedCoord={targetHighlight}
              shipOverlays={targetOverlays}
            />
          </div>
        </div>

        <div className="side-column">
          <FleetPanel
            title={`${viewer.name}'s fleet`}
            entries={ownFleetEntries(viewer, settings.theme, fleet)}
          />
          <FleetPanel
            title={`${viewDefender.name}'s fleet`}
            entries={opponentFleetEntries(viewDefender, settings.theme, fleet)}
          />
          <StatsPanel
            name={viewer.name}
            stats={getPlayerStats(viewer, viewDefender)}
          />
          {settings.mode === 'local' && (
            <StatsPanel
              name={viewDefender.name}
              stats={getPlayerStats(viewDefender, viewer)}
            />
          )}
          <ShotHistory
            title={`${viewer.name}'s shots`}
            entries={viewer.shots.map((coord): ShotHistoryEntry => {
              const known = viewDefender.knowledge[coord.row]?.[coord.col];
              return {
                coordLabel: formatCoord(coord),
                outcome: known === 'sunk' ? 'sunk' : known === 'hit' ? 'hit' : 'miss',
              };
            })}
          />
          <EventLog entries={log} />
        </div>
      </div>
    </section>
  );
}
