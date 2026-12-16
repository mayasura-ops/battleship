import { FLEET, getShipDef } from '../game/index';

/** Theme identity. Classic is the preserved default; the other four are eras. */
export type EraId = 'classic' | 'ancient' | 'medieval' | 'wwii' | 'modern';

/** Stable engine ship ids — lengths and ids never change between eras. */
export type ShipId = 'carrier' | 'battleship' | 'cruiser' | 'submarine' | 'destroyer';

export interface EraTheme {
  id: EraId;
  label: string;
  /** Display name for each stable ship id (largest → smallest). */
  shipNames: Record<ShipId, string>;
  /** Noun used in target-board titles, e.g. "Battleship's seas — target board". */
  waters: string;
  /** Template for sinking announcements; contains exactly one `{ship}` token. */
  sunkPhrase: string;
}

/**
 * Palette values mirrored by the `[data-theme]` blocks in styles.css. The Home
 * picker uses these inline as CSS custom properties so a card can preview an
 * era without applying the theme to the whole page.
 */
export interface EraPalette {
  waterA: string;
  waterB: string;
  accent: string;
  shipBg: string;
  shipInk: string;
  ink: string;
}

export const ERAS: readonly EraTheme[] = [
  {
    id: 'classic',
    label: 'Classic',
    shipNames: {
      carrier: 'Carrier',
      battleship: 'Battleship',
      cruiser: 'Cruiser',
      submarine: 'Submarine',
      destroyer: 'Destroyer',
    },
    waters: 'waters',
    sunkPhrase: 'sunk the {ship}',
  },
  {
    id: 'ancient',
    label: 'Ancient',
    shipNames: {
      carrier: 'Quinquereme',
      battleship: 'Quadrireme',
      cruiser: 'Trireme',
      submarine: 'Liburnian',
      destroyer: 'Penteconter',
    },
    waters: 'seas',
    sunkPhrase: 'sent the {ship} to the bottom',
  },
  {
    id: 'medieval',
    label: 'Medieval',
    shipNames: {
      carrier: 'Carrack',
      battleship: 'Cog',
      cruiser: 'Dromon',
      submarine: 'Longship',
      destroyer: 'Brigantine',
    },
    waters: 'channel',
    sunkPhrase: 'sent the {ship} to the bottom',
  },
  {
    id: 'wwii',
    label: 'WWII',
    shipNames: {
      carrier: 'Aircraft Carrier',
      battleship: 'Battleship',
      cruiser: 'Cruiser',
      submarine: 'Submarine',
      destroyer: 'Destroyer',
    },
    waters: 'ocean',
    sunkPhrase: 'sunk the {ship}',
  },
  {
    id: 'modern',
    label: 'Modern',
    shipNames: {
      carrier: 'Supercarrier',
      battleship: 'Amphibious Assault Ship',
      cruiser: 'Cruiser',
      submarine: 'Submarine',
      destroyer: 'Frigate',
    },
    waters: 'open sea',
    sunkPhrase: 'sunk the {ship}',
  },
];

export const ERA_PALETTES: Record<EraId, EraPalette> = {
  classic: {
    waterA: '#eef3fa',
    waterB: '#dce8f8',
    accent: '#2456a6',
    shipBg: '#d7e3f4',
    shipInk: '#2456a6',
    ink: '#1c2430',
  },
  ancient: {
    waterA: '#dbe5d6',
    waterB: '#c9dac6',
    accent: '#7a4b16',
    shipBg: '#e7d3ad',
    shipInk: '#7a4b16',
    ink: '#2e2418',
  },
  medieval: {
    waterA: '#d6e2df',
    waterB: '#c3d6d2',
    accent: '#3d5a3a',
    shipBg: '#d8e0cd',
    shipInk: '#3d5a3a',
    ink: '#22291f',
  },
  wwii: {
    waterA: '#d3e0ea',
    waterB: '#bdd2e2',
    accent: '#1f4e79',
    shipBg: '#cedbe6',
    shipInk: '#2f5273',
    ink: '#16232e',
  },
  modern: {
    waterA: '#cfe4ef',
    waterB: '#b6d4e6',
    accent: '#0b6e7a',
    shipBg: '#cfe3e8',
    shipInk: '#0b6e7a',
    ink: '#0f2027',
  },
};

export function isEraId(value: unknown): value is EraId {
  return typeof value === 'string' && ERAS.some((era) => era.id === value);
}

export function getEraTheme(id: EraId): EraTheme {
  return ERAS.find((era) => era.id === id) ?? (ERAS[0] as EraTheme);
}

/**
 * True for the four eras with hand-coded SVG silhouettes. Artwork availability
 * is now per-ship: see `hasShipArtwork` in shipArtwork.ts (raster image first,
 * then this SVG fallback, then Classic `■`).
 */
export function usesSilhouettes(id: EraId): boolean {
  return id !== 'classic';
}

/** Display name for a stable ship id in an era, falling back to the canonical fleet name. */
export function shipDisplayName(theme: EraId | EraTheme, shipId: string): string {
  const era = typeof theme === 'string' ? getEraTheme(theme) : theme;
  const names = era.shipNames as Record<string, string | undefined>;
  return names[shipId] ?? getShipDef(shipId)?.name ?? shipId;
}

/** Sinking announcement fragment, e.g. "sunk the Carrier" / "sent the Trireme to the bottom". */
export function sunkPhrase(theme: EraId | EraTheme, shipId: string): string {
  const era = typeof theme === 'string' ? getEraTheme(theme) : theme;
  return era.sunkPhrase.replace('{ship}', shipDisplayName(era, shipId));
}

/** The canonical fleet with era-specific display names, in stable id order. */
export function namedFleet(theme: EraId | EraTheme): Array<{ id: string; name: string; length: number }> {
  return FLEET.map((def) => ({ id: def.id, name: shipDisplayName(theme, def.id), length: def.length }));
}
