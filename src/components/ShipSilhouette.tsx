import type { ReactNode } from 'react';
import type { EraId } from '../themes/eraThemes';

/**
 * Hand-coded top-down ship silhouettes (4 illustrated eras × 5 stable ship
 * ids). Bow points right; horizontal viewBox is 100×32. Ships are drawn with
 * `currentColor` plus a few semi-transparent deck details, so the palette
 * comes from the active theme. Classic has no silhouette — it keeps its plain
 * `■` cells.
 */

interface ShipSilhouetteProps {
  era: EraId;
  shipId: string;
  /** Bow points down instead of right (vertical placement on the board). */
  vertical?: boolean;
  className?: string;
}

/** Repeated oar blades, drawn behind the hull. */
function Oars({ count, start = 14, step = 11 }: { count: number; start?: number; step?: number }) {
  return (
    <g fill="currentColor" opacity="0.5">
      {Array.from({ length: count }, (_, i) => (
        <rect key={i} x={start + i * step} y={2} width={2.5} height={28} rx={1.2} />
      ))}
    </g>
  );
}

/** Round shields along both sides of a longship hull. */
function Shields({ count, start = 16, step = 10 }: { count: number; start?: number; step?: number }) {
  return (
    <g fill="currentColor" opacity="0.8">
      {Array.from({ length: count }, (_, i) => (
        <g key={i}>
          <circle cx={start + i * step} cy={7} r={2.4} />
          <circle cx={start + i * step} cy={25} r={2.4} />
        </g>
      ))}
    </g>
  );
}

/** Gun turrets / deck houses along the centreline. */
function Turrets({ positions }: { positions: number[] }) {
  return (
    <g fill="var(--panel)" opacity="0.8">
      {positions.map((x) => (
        <rect key={x} x={x - 4} y={12} width={8} height={8} rx={2.5} />
      ))}
    </g>
  );
}

const SILHOUETTES: Record<string, ReactNode> = {
  // ---------- Ancient: galleys with oar banks and rams ----------
  'ancient:carrier': (
    <>
      <Oars count={7} />
      <path
        d="M6 16 Q10 7 28 7 H74 Q88 8 96 16 Q88 24 74 25 H28 Q10 25 6 16 Z"
        fill="currentColor"
      />
      <path d="M96 16 L100 13 L100 19 Z" fill="currentColor" />
      <rect x="45" y="9" width="10" height="14" rx="2" fill="var(--panel)" opacity="0.7" />
      <circle cx="50" cy="16" r="2" fill="currentColor" />
    </>
  ),
  'ancient:battleship': (
    <>
      <Oars count={6} start={16} step={11} />
      <path
        d="M7 16 Q11 8 26 8 H72 Q86 9 95 16 Q86 23 72 24 H26 Q11 24 7 16 Z"
        fill="currentColor"
      />
      <path d="M95 16 L99 14 L99 18 Z" fill="currentColor" />
      <rect x="38" y="10" width="6" height="12" rx="1.5" fill="var(--panel)" opacity="0.7" />
      <rect x="58" y="10" width="6" height="12" rx="1.5" fill="var(--panel)" opacity="0.7" />
    </>
  ),
  'ancient:cruiser': (
    <>
      <Oars count={5} start={18} step={11} />
      <path
        d="M8 16 Q13 10 28 10 H70 Q84 11 94 16 Q84 21 70 22 H28 Q13 22 8 16 Z"
        fill="currentColor"
      />
      <path d="M94 16 L98 14.5 L98 17.5 Z" fill="currentColor" />
      <circle cx="50" cy="16" r="2.5" fill="var(--panel)" opacity="0.8" />
    </>
  ),
  'ancient:submarine': (
    <>
      <Oars count={4} start={22} step={12} />
      <path
        d="M6 15 Q10 11 30 11 H70 Q86 12 96 16 Q86 20 70 21 H30 Q10 21 6 17 Z"
        fill="currentColor"
      />
      <path d="M6 15 Q2 12 2 16 Q2 20 6 17 Z" fill="currentColor" />
      <path d="M96 16 L100 14.5 L100 17.5 Z" fill="currentColor" />
    </>
  ),
  'ancient:destroyer': (
    <>
      <Oars count={9} start={16} step={8} />
      <path
        d="M8 16 Q13 12 30 12 H70 Q86 13 96 16 Q86 19 70 20 H30 Q13 20 8 16 Z"
        fill="currentColor"
      />
      <path d="M96 16 L100 15 L100 17 Z" fill="currentColor" />
    </>
  ),

  // ---------- Medieval: castles, cogs and longships ----------
  'medieval:carrier': (
    <>
      <path
        d="M6 16 Q6 5 26 5 H70 Q92 6 96 16 Q92 27 70 27 H26 Q6 27 6 16 Z"
        fill="currentColor"
      />
      <rect x="8" y="7" width="14" height="18" rx="3" fill="var(--panel)" opacity="0.75" />
      <rect x="78" y="8" width="11" height="16" rx="3" fill="var(--panel)" opacity="0.75" />
      <circle cx="49" cy="16" r="4" fill="var(--panel)" opacity="0.9" />
      <rect x="47.5" y="14.5" width="3" height="3" rx="1" fill="currentColor" />
    </>
  ),
  'medieval:battleship': (
    <>
      <path
        d="M8 16 Q4 6 20 6 H76 Q96 6 94 16 Q96 26 76 26 H20 Q4 26 8 16 Z"
        fill="currentColor"
      />
      <path d="M8 12 Q2 10 4 16 Q2 22 8 20 Z" fill="currentColor" />
      <circle cx="50" cy="16" r="3.5" fill="var(--panel)" opacity="0.9" />
      <rect x="18" y="9" width="10" height="14" rx="2" fill="var(--panel)" opacity="0.6" />
    </>
  ),
  'medieval:cruiser': (
    <>
      <Oars count={4} start={20} step={12} />
      <path
        d="M9 16 Q12 9 30 9 H68 Q88 10 95 16 Q88 22 68 23 H30 Q12 23 9 16 Z"
        fill="currentColor"
      />
      <path d="M50 5 L72 16 L50 16 Z" fill="var(--panel)" opacity="0.75" />
      <rect x="48" y="15" width="3" height="8" fill="currentColor" />
    </>
  ),
  'medieval:submarine': (
    <>
      <Shields count={7} />
      <path
        d="M6 16 Q12 11 30 11 H72 Q90 12 98 16 Q90 20 72 21 H30 Q12 21 6 16 Z"
        fill="currentColor"
      />
      <path d="M98 16 L100 11 L100 21 Z" fill="currentColor" />
    </>
  ),
  'medieval:destroyer': (
    <>
      <path
        d="M10 16 Q13 10 28 10 H70 Q88 11 95 16 Q88 21 70 22 H28 Q13 22 10 16 Z"
        fill="currentColor"
      />
      <circle cx="38" cy="16" r="2.6" fill="var(--panel)" opacity="0.9" />
      <circle cx="62" cy="16" r="2.6" fill="var(--panel)" opacity="0.9" />
    </>
  ),

  // ---------- WWII: naval gunships and carriers ----------
  'wwii:carrier': (
    <>
      <path d="M3 8 H82 L97 15 L97 17 L82 24 H3 Z" fill="currentColor" />
      <rect x="52" y="8" width="11" height="6" rx="1" fill="var(--panel)" opacity="0.8" />
      <rect x="10" y="15" width="58" height="2" fill="var(--panel)" opacity="0.55" />
      <rect x="24" y="11" width="2" height="4" fill="var(--panel)" opacity="0.55" />
      <rect x="36" y="17" width="2" height="4" fill="var(--panel)" opacity="0.55" />
    </>
  ),
  'wwii:battleship': (
    <>
      <path
        d="M4 16 Q6 9 20 8 H80 Q92 9 98 16 Q92 23 80 24 H20 Q6 23 4 16 Z"
        fill="currentColor"
      />
      <Turrets positions={[24, 50, 76]} />
      <rect x="10" y="13" width="4" height="6" rx="1" fill="var(--panel)" opacity="0.6" />
    </>
  ),
  'wwii:cruiser': (
    <>
      <path
        d="M6 16 Q10 11 26 11 H76 Q90 12 97 16 Q90 20 76 21 H26 Q10 21 6 16 Z"
        fill="currentColor"
      />
      <Turrets positions={[28, 66]} />
    </>
  ),
  'wwii:submarine': (
    <>
      <path
        d="M4 16 Q12 10 60 10 L84 12 Q96 14 98 16 Q96 18 84 20 L60 22 Q12 22 4 16 Z"
        fill="currentColor"
      />
      <rect x="44" y="5" width="12" height="6" rx="1.5" fill="currentColor" />
      <path d="M8 16 L2 11 L2 21 Z" fill="currentColor" />
    </>
  ),
  'wwii:destroyer': (
    <>
      <path
        d="M6 16 Q10 11 24 11 H78 Q92 12 98 16 Q92 20 78 21 H24 Q10 21 6 16 Z"
        fill="currentColor"
      />
      <Turrets positions={[26, 70]} />
    </>
  ),

  // ---------- Modern: flat decks, stealth hulls and submarines ----------
  'modern:carrier': (
    <>
      <path d="M2 8 L82 6 L98 13 L98 20 L82 26 L2 24 Z" fill="currentColor" />
      <rect x="56" y="7" width="12" height="7" rx="1" fill="var(--panel)" opacity="0.8" />
      <rect x="10" y="15" width="64" height="2" fill="var(--panel)" opacity="0.55" />
      <rect x="24" y="10" width="2" height="4" fill="var(--panel)" opacity="0.55" />
      <rect x="38" y="18" width="2" height="4" fill="var(--panel)" opacity="0.55" />
    </>
  ),
  'modern:battleship': (
    <>
      <path d="M3 8 L79 7 L97 14 L97 18 L79 25 L3 24 Z" fill="currentColor" />
      <circle cx="24" cy="16" r="4" fill="var(--panel)" opacity="0.8" />
      <circle cx="46" cy="16" r="4" fill="var(--panel)" opacity="0.8" />
      <circle cx="68" cy="16" r="4" fill="var(--panel)" opacity="0.8" />
      <rect x="80" y="12" width="8" height="8" rx="1" fill="var(--panel)" opacity="0.6" />
    </>
  ),
  'modern:cruiser': (
    <>
      <path d="M4 16 L14 9 L80 9 L98 16 L80 23 L14 23 Z" fill="currentColor" />
      <rect x="44" y="11" width="12" height="10" rx="1" fill="var(--panel)" opacity="0.7" />
      <path d="M50 11 L50 4 M44 6 H56" stroke="currentColor" strokeWidth="2" />
    </>
  ),
  'modern:submarine': (
    <>
      <path
        d="M4 16 Q20 8 66 9 Q92 11 98 16 Q92 21 66 23 Q20 24 4 16 Z"
        fill="currentColor"
      />
      <rect x="44" y="4" width="12" height="7" rx="2" fill="currentColor" />
      <path d="M12 16 L4 11 L4 21 Z" fill="currentColor" />
      <path d="M84 13 L94 10 L90 16 L94 22 L84 19 Z" fill="currentColor" />
    </>
  ),
  'modern:destroyer': (
    <>
      <path d="M4 16 L18 10 L80 10 L98 16 L80 22 L18 22 Z" fill="currentColor" />
      <circle cx="66" cy="16" r="4" fill="var(--panel)" opacity="0.8" />
      <rect x="24" y="13" width="7" height="6" rx="1" fill="var(--panel)" opacity="0.7" />
    </>
  ),
};

export function ShipSilhouette({ era, shipId, vertical = false, className }: ShipSilhouetteProps) {
  const shape = SILHOUETTES[`${era}:${shipId}`];
  if (!shape) return null;

  return (
    <svg
      className={className}
      viewBox={vertical ? '0 0 32 100' : '0 0 100 32'}
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
    >
      {vertical ? <g transform="translate(32 0) rotate(90)">{shape}</g> : shape}
    </svg>
  );
}
