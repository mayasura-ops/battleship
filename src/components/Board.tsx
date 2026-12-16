import { Fragment } from 'react';
import { BOARD_SIZE, coordKey, formatCoord, type Coord } from '../game/index';
import type { EraId } from '../themes/eraThemes';
import { ShipArtwork } from './ShipArtwork';

export interface CellVisual {
  /** Symbol shown in the cell, e.g. '✕' for a hit. */
  symbol?: string;
  /** Extra CSS class(es) for state colouring. */
  className?: string;
  /** Accessible label for the cell button. */
  label: string;
  disabled?: boolean;
}

export interface PlacementPreview {
  cells: Coord[];
  valid: boolean;
}

/** A whole-ship silhouette spanning its cells, aligned to the board grid. */
export interface ShipOverlay {
  shipId: string;
  era: EraId;
  cells: Coord[];
  variant: 'placed' | 'sunk' | 'ghost-valid' | 'ghost-invalid';
}

interface BoardProps {
  title: string;
  getCellVisual: (coord: Coord) => CellVisual;
  onCellClick?: (coord: Coord) => void;
  onCellHover?: (coord: Coord | null) => void;
  preview?: PlacementPreview | null;
  /** Cell to outline (e.g. the most recent shot). */
  highlightedCoord?: Coord | null;
  /** Whole-ship SVG overlays (ignored for Classic, which keeps plain cells). */
  shipOverlays?: ShipOverlay[];
}

const COLUMN_LABELS = Array.from({ length: BOARD_SIZE }, (_, i) =>
  String.fromCharCode('A'.charCodeAt(0) + i),
);

/** A labelled 10×10 grid of button cells. Rendering is driven entirely by `getCellVisual`. */
export function Board({
  title,
  getCellVisual,
  onCellClick,
  onCellHover,
  preview,
  highlightedCoord,
  shipOverlays,
}: BoardProps) {
  const previewKeys = new Map<string, PlacementPreview>();
  preview?.cells.forEach((cell) => previewKeys.set(coordKey(cell), preview));

  // The overlay layer is an absolutely-positioned grid item spanning exactly
  // the 10×10 cell area (columns/rows 2..-1), so it tracks the responsive
  // grid's gutters and gaps without pixel arithmetic. Invalid ghosts can run
  // off the board, so clip them to visible cells before computing the span.
  const overlays = (shipOverlays ?? []).flatMap((overlay, i) => {
    const cells = overlay.cells.filter(
      (c) => c.col >= 0 && c.col < BOARD_SIZE && c.row >= 0 && c.row < BOARD_SIZE,
    );
    if (cells.length === 0) return [];
    const startCol = Math.min(...cells.map((c) => c.col));
    const startRow = Math.min(...cells.map((c) => c.row));
    const endCol = Math.max(...cells.map((c) => c.col));
    const endRow = Math.max(...cells.map((c) => c.row));
    const vertical = cells.length > 1 && (cells[1] as Coord).row !== (cells[0] as Coord).row;
    return [
      <div
        key={`${overlay.shipId}-${i}`}
        className={`ship-overlay ship-overlay-${overlay.variant}`}
        style={{
          gridColumn: `${startCol + 1} / span ${endCol - startCol + 1}`,
          gridRow: `${startRow + 1} / span ${endRow - startRow + 1}`,
        }}
      >
        <ShipArtwork
          era={overlay.era}
          shipId={overlay.shipId}
          vertical={vertical}
          variant={overlay.variant}
          className="ship-silhouette"
        />
      </div>,
    ];
  });

  return (
    <section className="board-block" aria-label={title}>
      <h3 className="board-title">{title}</h3>
      <div className="board" role="grid" aria-label={title}>
        <div className="board-corner" aria-hidden="true" />
        {COLUMN_LABELS.map((label) => (
          <div key={label} className="board-axis" aria-hidden="true">
            {label}
          </div>
        ))}
        {Array.from({ length: BOARD_SIZE }, (_, row) => (
          <Fragment key={`row-${row}`}>
            <div className="board-axis" aria-hidden="true">
              {row + 1}
            </div>
            {Array.from({ length: BOARD_SIZE }, (_, col) => {
              const coord: Coord = { col, row };
              const visual = getCellVisual(coord);
              const cellPreview = previewKeys.get(coordKey(coord));
              const classes = [
                'cell',
                visual.className ?? '',
                cellPreview ? (cellPreview.valid ? 'preview-valid' : 'preview-invalid') : '',
                highlightedCoord && highlightedCoord.col === col && highlightedCoord.row === row
                  ? 'highlighted'
                  : '',
              ]
                .filter(Boolean)
                .join(' ');
              return (
                <button
                  key={coordKey(coord)}
                  type="button"
                  className={classes}
                  aria-label={`${formatCoord(coord)}: ${visual.label}`}
                  disabled={visual.disabled ?? !onCellClick}
                  onClick={onCellClick ? () => onCellClick(coord) : undefined}
                  onMouseEnter={onCellHover ? () => onCellHover(coord) : undefined}
                  onMouseLeave={onCellHover ? () => onCellHover(null) : undefined}
                  onFocus={onCellHover ? () => onCellHover(coord) : undefined}
                >
                  <span aria-hidden="true">{visual.symbol ?? ''}</span>
                </button>
              );
            })}
          </Fragment>
        ))}
        {overlays.length > 0 && (
          <div className="ship-overlays" aria-hidden="true">
            {overlays}
          </div>
        )}
      </div>
    </section>
  );
}
