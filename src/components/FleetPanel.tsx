import type { EraId } from '../themes/eraThemes';
import { ShipArtwork } from './ShipArtwork';

export interface FleetEntry {
  id: string;
  name: string;
  length: number;
  sunk: boolean;
  /** Short status text, e.g. '2 hits' (own fleet only) or 'Sunk'. */
  detail: string;
  era?: EraId;
}

interface FleetPanelProps {
  title: string;
  entries: FleetEntry[];
}

/** Ship list for one side. Sunk ships are struck through. */
export function FleetPanel({ title, entries }: FleetPanelProps) {
  return (
    <section className="panel fleet-panel" aria-label={title}>
      <h3>{title}</h3>
      <ul>
        {entries.map((entry) => (
          <li key={entry.id} className={entry.sunk ? 'fleet-entry sunk' : 'fleet-entry'}>
            {entry.era && (
              <span className="fleet-thumb" aria-hidden="true">
                <ShipArtwork era={entry.era} shipId={entry.id} variant="thumb" />
              </span>
            )}
            <span className="fleet-name">{entry.name}</span>
            <span className="fleet-length">({entry.length})</span>
            <span className="fleet-detail">{entry.detail}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
