import { describe, expect, it } from 'vitest';
import { FLEET, getShipDef } from '../../src/game/index';
import {
  ERAS,
  ERA_PALETTES,
  getEraTheme,
  isEraId,
  namedFleet,
  shipDisplayName,
  sunkPhrase,
  usesSilhouettes,
  type EraId,
  type EraTheme,
} from '../../src/themes/eraThemes';

describe('ERAS', () => {
  it('defines all five eras with Classic first', () => {
    expect(ERAS.map((era) => era.id)).toEqual([
      'classic',
      'ancient',
      'medieval',
      'wwii',
      'modern',
    ]);
  });

  it('gives every era a display name for each stable ship id', () => {
    for (const era of ERAS) {
      for (const def of FLEET) {
        expect(era.shipNames[def.id as keyof EraTheme['shipNames']]).toBeTruthy();
      }
    }
  });

  it('never changes engine ids or lengths — names vary, lengths match FLEET', () => {
    for (const era of ERAS) {
      for (const entry of namedFleet(era)) {
        expect(getShipDef(entry.id)?.length).toBe(entry.length);
      }
      expect(namedFleet(era).map((entry) => entry.id)).toEqual(FLEET.map((def) => def.id));
    }
    expect(FLEET.map((def) => def.length)).toEqual([5, 4, 3, 3, 2]);
  });

  it('keeps Classic names and waters identical to the canonical fleet', () => {
    const classic = getEraTheme('classic');
    for (const def of FLEET) {
      expect(classic.shipNames[def.id as keyof EraTheme['shipNames']]).toBe(def.name);
    }
    expect(classic.waters).toBe('waters');
    expect(classic.sunkPhrase).toBe('sunk the {ship}');
  });

  it('uses the approved ship names for each era', () => {
    expect(getEraTheme('ancient').shipNames).toEqual({
      carrier: 'Quinquereme',
      battleship: 'Quadrireme',
      cruiser: 'Trireme',
      submarine: 'Liburnian',
      destroyer: 'Penteconter',
    });
    expect(getEraTheme('medieval').shipNames).toEqual({
      carrier: 'Carrack',
      battleship: 'Cog',
      cruiser: 'Dromon',
      submarine: 'Longship',
      destroyer: 'Brigantine',
    });
    expect(getEraTheme('wwii').shipNames.carrier).toBe('Aircraft Carrier');
    expect(getEraTheme('modern').shipNames).toEqual({
      carrier: 'Supercarrier',
      battleship: 'Amphibious Assault Ship',
      cruiser: 'Cruiser',
      submarine: 'Submarine',
      destroyer: 'Frigate',
    });
  });

  it('defines waters, sunk phrases and a palette for every era', () => {
    for (const era of ERAS) {
      expect(era.waters.length).toBeGreaterThan(0);
      expect(era.sunkPhrase).toContain('{ship}');
      expect(ERA_PALETTES[era.id].waterA).toMatch(/^#/);
      expect(ERA_PALETTES[era.id].waterB).toMatch(/^#/);
    }
  });
});

describe('era helpers', () => {
  it('validates era ids', () => {
    expect(isEraId('ancient')).toBe(true);
    expect(isEraId('classic')).toBe(true);
    expect(isEraId('victorian')).toBe(false);
    expect(isEraId(null)).toBe(false);
    expect(isEraId(42)).toBe(false);
  });

  it('falls back to Classic for an unknown era', () => {
    expect(getEraTheme('nope' as EraId).id).toBe('classic');
  });

  it('only illustrations for non-Classic eras', () => {
    expect(usesSilhouettes('classic')).toBe(false);
    for (const era of ERAS.filter((e) => e.id !== 'classic')) {
      expect(usesSilhouettes(era.id)).toBe(true);
    }
  });

  it('resolves display names with a canonical fallback', () => {
    expect(shipDisplayName('ancient', 'carrier')).toBe('Quinquereme');
    expect(shipDisplayName('modern', 'destroyer')).toBe('Frigate');
    expect(shipDisplayName(getEraTheme('wwii'), 'carrier')).toBe('Aircraft Carrier');

    // A missing name falls back to the canonical FLEET name, then to the id.
    const partial = { ...getEraTheme('classic'), shipNames: {} } as EraTheme;
    expect(shipDisplayName(partial, 'carrier')).toBe('Carrier');
    expect(shipDisplayName(partial, 'unknown-ship')).toBe('unknown-ship');
  });

  it('applies era sunk phrases', () => {
    expect(sunkPhrase('classic', 'destroyer')).toBe('sunk the Destroyer');
    expect(sunkPhrase('ancient', 'destroyer')).toBe('sent the Penteconter to the bottom');
    expect(sunkPhrase('wwii', 'carrier')).toBe('sunk the Aircraft Carrier');
  });
});
