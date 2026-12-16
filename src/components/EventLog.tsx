interface EventLogProps {
  entries: string[];
}

/** Battle narration, newest first. The wrapper is a polite live region for screen readers. */
export function EventLog({ entries }: EventLogProps) {
  const visible = [...entries].reverse().slice(0, 8);
  return (
    <section className="panel event-log" aria-label="Battle log">
      <h3>Battle log</h3>
      <div aria-live="polite">
        {visible.length === 0 ? (
          <p className="muted">No shots fired yet.</p>
        ) : (
          <ul>
            {visible.map((entry, i) => (
              <li key={`${entries.length - i}-${entry}`}>{entry}</li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
