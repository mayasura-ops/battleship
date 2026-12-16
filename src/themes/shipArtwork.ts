import type { EraId } from './eraThemes';
import classicCarrier from '../assets/ships/classic-carrier.png';
import classicBattleship from '../assets/ships/classic-battleship.png';
import classicCruiser from '../assets/ships/classic-cruiser.png';
import classicSubmarine from '../assets/ships/classic-submarine.png';
import classicDestroyer from '../assets/ships/classic-destroyer.png';
import ancientCarrier from '../assets/ships/ancient-carrier.png';
import ancientBattleship from '../assets/ships/ancient-battleship.png';
import ancientCruiser from '../assets/ships/ancient-cruiser.png';
import ancientSubmarine from '../assets/ships/ancient-submarine.png';
import ancientDestroyer from '../assets/ships/ancient-destroyer.png';
import medievalCarrier from '../assets/ships/medieval-carrier.png';
import medievalBattleship from '../assets/ships/medieval-battleship.png';
import medievalCruiser from '../assets/ships/medieval-cruiser.png';
import medievalSubmarine from '../assets/ships/medieval-submarine.png';
import medievalDestroyer from '../assets/ships/medieval-destroyer.png';
import wwiiCarrier from '../assets/ships/wwii-carrier.png';
import wwiiBattleship from '../assets/ships/wwii-battleship.png';
import wwiiCruiser from '../assets/ships/wwii-cruiser.png';
import wwiiSubmarine from '../assets/ships/wwii-submarine.png';
import wwiiDestroyer from '../assets/ships/wwii-destroyer.png';
import modernCarrier from '../assets/ships/modern-carrier.png';
import modernBattleship from '../assets/ships/modern-battleship.png';
import modernCruiser from '../assets/ships/modern-cruiser.png';
import modernSubmarine from '../assets/ships/modern-submarine.png';
import modernDestroyer from '../assets/ships/modern-destroyer.png';

/**
 * Single-source ship artwork manifest + credits.
 *
 * Sourcing note: exact transparent, licence-safe stock illustrations for all
 * 25 era x ship slots (especially top-down ancient/medieval types) are not
 * reliably available under permissive licences. Per the plan's fallback
 * chain and sourcing-risk mitigation, the 25 slots use original transparent
 * top-down illustrations created for this project (see
 * scripts/generate-ship-art.py), self-hosted at 640px longest side. They are
 * released CC0, so resizing/filtering in-app is unencumbered. Any slot
 * without an image would fall back to the hand-coded SVG silhouette
 * (non-Classic) then Classic `■` — see ShipArtwork.
 */
export interface CreditEntry {
  file: string;
  title: string;
  creator: string;
  sourceName: string;
  sourceUrl: string;
  licenceName: string;
  licenceUrl: string;
  /** Era:ship slots served by this image. */
  slots: string[];
}

export interface ShipArtworkSlot {
  image?: string;
  creditFile?: string;
}

const CC0 = 'https://creativecommons.org/publicdomain/zero/1.0/';

function entry(file: string, era: EraId, shipId: string, title: string): CreditEntry {
  return {
    file,
    title,
    creator: 'Battleship project',
    sourceName: 'Original artwork for this repository',
    sourceUrl: 'ATTRIBUTION.md',
    licenceName: 'CC0 1.0 Universal',
    licenceUrl: CC0,
    slots: [`${era}:${shipId}`],
  };
}

const FILES: Record<string, { url: string; title: string }> = {
  'classic:carrier': { url: classicCarrier, title: 'Classic Carrier — top-down illustration' },
  'classic:battleship': { url: classicBattleship, title: 'Classic Battleship — top-down illustration' },
  'classic:cruiser': { url: classicCruiser, title: 'Classic Cruiser — top-down illustration' },
  'classic:submarine': { url: classicSubmarine, title: 'Classic Submarine — top-down illustration' },
  'classic:destroyer': { url: classicDestroyer, title: 'Classic Destroyer — top-down illustration' },
  'ancient:carrier': { url: ancientCarrier, title: 'Ancient Quinquereme — top-down illustration' },
  'ancient:battleship': { url: ancientBattleship, title: 'Ancient Quadrireme — top-down illustration' },
  'ancient:cruiser': { url: ancientCruiser, title: 'Ancient Trireme — top-down illustration' },
  'ancient:submarine': { url: ancientSubmarine, title: 'Ancient Liburnian — top-down illustration' },
  'ancient:destroyer': { url: ancientDestroyer, title: 'Ancient Penteconter — top-down illustration' },
  'medieval:carrier': { url: medievalCarrier, title: 'Medieval Carrack — top-down illustration' },
  'medieval:battleship': { url: medievalBattleship, title: 'Medieval Cog — top-down illustration' },
  'medieval:cruiser': { url: medievalCruiser, title: 'Medieval Dromon — top-down illustration' },
  'medieval:submarine': { url: medievalSubmarine, title: 'Medieval Longship — top-down illustration' },
  'medieval:destroyer': { url: medievalDestroyer, title: 'Medieval Brigantine — top-down illustration' },
  'wwii:carrier': { url: wwiiCarrier, title: 'WWII Aircraft Carrier — top-down illustration' },
  'wwii:battleship': { url: wwiiBattleship, title: 'WWII Battleship — top-down illustration' },
  'wwii:cruiser': { url: wwiiCruiser, title: 'WWII Cruiser — top-down illustration' },
  'wwii:submarine': { url: wwiiSubmarine, title: 'WWII Submarine — top-down illustration' },
  'wwii:destroyer': { url: wwiiDestroyer, title: 'WWII Destroyer — top-down illustration' },
  'modern:carrier': { url: modernCarrier, title: 'Modern Supercarrier — top-down illustration' },
  'modern:battleship': { url: modernBattleship, title: 'Modern Amphibious Assault Ship — top-down illustration' },
  'modern:cruiser': { url: modernCruiser, title: 'Modern Cruiser — top-down illustration' },
  'modern:submarine': { url: modernSubmarine, title: 'Modern Submarine — top-down illustration' },
  'modern:destroyer': { url: modernDestroyer, title: 'Modern Frigate — top-down illustration' },
};

export const SHIP_ARTWORK: Record<string, ShipArtworkSlot> = Object.fromEntries(
  Object.entries(FILES).map(([key, v]) => [key, { image: v.url, creditFile: v.url }]),
);

export const CREDITS: CreditEntry[] = Object.entries(FILES).map(([key, v]) => {
  const [era, shipId] = key.split(':') as [EraId, string];
  return entry(v.url, era, shipId, v.title);
});

export function getShipArtworkImage(era: EraId, shipId: string): string | undefined {
  return SHIP_ARTWORK[`${era}:${shipId}`]?.image;
}

export function hasShipArtwork(era: EraId, shipId: string): boolean {
  return Boolean(getShipArtworkImage(era, shipId));
}
