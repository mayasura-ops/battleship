import { useEffect, useState } from 'react';
import {
  canPlace,
  cellsForPlacement,
  formatCoord,
  getFleet,
  shipAt,
  type Coord,
  type FleetSize,
  type Orientation,
  type PlayerState,
} from '../../game/index';
import { playCue } from '../../audio/soundEngine';
import { shipDisplayName, usesSilhouettes, type EraId } from '../../themes/eraThemes';
import { hasShipArtwork } from '../../themes/shipArtwork';
import type { CellVisual, PlacementPreview, ShipOverlay } from '../Board';
import { Board } from '../Board';
import { ShipArtwork } from '../ShipArtwork';

interface PlacementScreenProps {
  player: PlayerState;
  era: EraId;
  finishLabel: string;
  fleetSize?: FleetSize;
  soundEnabled?: boolean;
  onPlace: (defId: string, start: Coord, orientation: Orientation) => void;
  onRandomize: () => void;
  onUndo: () => void;
  onClear: () => void;
  onFinish: () => void;
}

export function PlacementScreen({
  player,
  era,
  finishLabel,
  fleetSize = 'classic',
  soundEnabled = false,
  onPlace,
  onRandomize,
  onUndo,
  onClear,
  onFinish,
}: PlacementScreenProps) {
  const FLEET = getFleet(fleetSize);
  const [selectedShipId, setSelectedShipId] = useState<string | null>(null);
  const [orientation, setOrientation] = useState<Orientation>('horizontal');
  const [hover, setHover] = useState<Coord | null>(null);
  const [error, setError] = useState('');

  const placedIds = new Set(player.ships.map((s) => s.defId));
  const selectedDef =
    FLEET.find((d) => d.id === selectedShipId && !placedIds.has(d.id)) ??
    FLEET.find((d) => !placedIds.has(d.id));
  const allPlaced = player.ships.length === FLEET.length;

  // Pressing R rotates the ship being placed.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === 'r') {
        setOrientation((o) => (o === 'horizontal' ? 'vertical' : 'horizontal'));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  let preview: PlacementPreview | null = null;
  if (selectedDef && hover) {
    const cells = cellsForPlacement(selectedDef.id, hover, orientation);
    preview = { cells, valid: canPlace(player.ships, selectedDef.id, hover, orientation) };
  }

  const handleCellClick = (coord: Coord) => {
    if (!selectedDef) return;
    if (!canPlace(player.ships, selectedDef.id, coord, orientation)) {
      setError(
        `The ${shipDisplayName(era, selectedDef.id)} can't go at ${formatCoord(coord)} — ships must fit on the board and can't overlap. Touching is allowed.`,
      );
      return;
    }
    setError('');
    if (soundEnabled) playCue('place');
    onPlace(selectedDef.id, coord, orientation);
    const next = FLEET.find((d) => !placedIds.has(d.id) && d.id !== selectedDef.id);
    setSelectedShipId(next?.id ?? null);
  };

  const getCellVisual = (coord: Coord): CellVisual => {
    const ship = shipAt(player, coord);
    const art = ship ? hasShipArtwork(era, ship.defId) || usesSilhouettes(era) : false;
    return {
      symbol: ship && !art ? '■' : '',
      className: ship ? 'ship-cell' : '',
      label: ship ? `occupied by your ${shipDisplayName(era, ship.defId)}` : 'empty water',
      disabled: false,
    };
  };

  const shipOverlays: ShipOverlay[] = [];
  player.ships.forEach((ship) => {
    if (hasShipArtwork(era, ship.defId) || usesSilhouettes(era)) {
      shipOverlays.push({ shipId: ship.defId, era, cells: ship.cells, variant: 'placed' });
    }
  });
  if (preview && selectedDef && (hasShipArtwork(era, selectedDef.id) || usesSilhouettes(era))) {
    shipOverlays.push({
      shipId: selectedDef.id,
      era,
      cells: preview.cells,
      variant: preview.valid ? 'ghost-valid' : 'ghost-invalid',
    });
  }

  return (
    <section className="placement-screen">
      <div className="placement-main">
        <p className="turn-banner">
          <strong>{player.name}</strong>, place your fleet ({player.ships.length}/{FLEET.length}{' '}
          placed).
        </p>
        <Board
          title={`${player.name}'s board`}
          getCellVisual={getCellVisual}
          onCellClick={handleCellClick}
          onCellHover={setHover}
          preview={preview}
          shipOverlays={shipOverlays}
        />
        {error && (
          <p className="error-msg" role="alert">
            {error}
          </p>
        )}
      </div>

      <div className="side-column">
        <section className="panel" aria-label="Your fleet">
          <h3>Your fleet</h3>
          <ul className="ship-picker">
            {FLEET.map((def) => {
              const placed = placedIds.has(def.id);
              const selected = selectedDef?.id === def.id;
              return (
                <li key={def.id}>
                  <button
                    type="button"
                    className={selected ? 'ship-option selected' : 'ship-option'}
                    aria-pressed={selected}
                    disabled={placed}
                    onClick={() => {
                      setSelectedShipId(def.id);
                      setError('');
                    }}
                  >
                    <span className="ship-picker-thumb" aria-hidden="true">
                      <ShipArtwork era={era} shipId={def.id} variant="thumb" />
                    </span>
                    <span>{shipDisplayName(era, def.id)}</span>
                    <span className="muted">length {def.length}</span>
                    <span>{placed ? '✓ placed' : ''}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>

        <section className="panel placement-controls" aria-label="Placement controls">
          <div className="control-row">
            <button
              type="button"
              className="btn"
              onClick={() =>
                setOrientation((o) => (o === 'horizontal' ? 'vertical' : 'horizontal'))
              }
            >
              Rotate ({orientation}) <span className="kbd">R</span>
            </button>
          </div>
          <div className="control-row">
            <button type="button" className="btn" onClick={onRandomize}>
              Randomize remaining
            </button>
            <button type="button" className="btn" onClick={onUndo} disabled={player.ships.length === 0}>
              Undo
            </button>
            <button type="button" className="btn" onClick={onClear} disabled={player.ships.length === 0}>
              Clear
            </button>
          </div>
          <button
            type="button"
            className="btn primary wide"
            disabled={!allPlaced}
            onClick={onFinish}
          >
            {finishLabel}
          </button>
          {!allPlaced && (
            <p className="muted small">
              Place all {FLEET.length} ships to continue. Ships may touch each other.
            </p>
          )}
        </section>
      </div>
    </section>
  );
}
