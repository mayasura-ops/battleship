import type { PlayerStats } from '../state/gameState';

interface StatsPanelProps {
  name: string;
  stats: PlayerStats;
}

/** Compact per-player shooting statistics. */
export function StatsPanel({ name, stats }: StatsPanelProps) {
  return (
    <section className="panel stats-panel" aria-label={`${name} statistics`}>
      <h3>{name}</h3>
      <dl>
        <div>
          <dt>Shots</dt>
          <dd>{stats.shots}</dd>
        </div>
        <div>
          <dt>Hits</dt>
          <dd>{stats.hits}</dd>
        </div>
        <div>
          <dt>Accuracy</dt>
          <dd>{stats.accuracy}%</dd>
        </div>
        <div>
          <dt>Ships sunk</dt>
          <dd>{stats.shipsSunk}</dd>
        </div>
      </dl>
    </section>
  );
}
