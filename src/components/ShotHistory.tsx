export interface ShotHistoryEntry {
  coordLabel: string;
  /** Current knowledge of that cell from the shooter's perspective. */
  outcome: 'miss' | 'hit' | 'sunk';
}

interface ShotHistoryProps {
  title: string;
  entries: ShotHistoryEntry[];
}

/** Chronological list of one player's shots, newest last (scrolls to show recent shots). */
export function ShotHistory({ title, entries }: ShotHistoryProps) {
  return (
    <section className="panel shot-history" aria-label={title}>
      <h3>{title}</h3>
      {entries.length === 0 ? (
        <p className="muted">No shots yet.</p>
      ) : (
        <ol>
          {entries.map((entry, i) => (
            <li key={`${i}-${entry.coordLabel}`}>
              <span className="shot-number">{i + 1}.</span> {entry.coordLabel}
              <span className={`shot-outcome outcome-${entry.outcome}`}>{entry.outcome}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
