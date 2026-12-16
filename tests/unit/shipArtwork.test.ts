// @ts-nocheck
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ERAS, usesSilhouettes } from '../../src/themes/eraThemes';
import { CREDITS, SHIP_ARTWORK, getShipArtworkImage, hasShipArtwork } from '../../src/themes/shipArtwork';
import { FLEET } from '../../src/game/index';

describe('ship artwork manifest', () => {
  it('resolves every era x ship slot via image or documented fallback', () => {
    for (const era of ERAS) {
      for (const def of FLEET) {
        const slot = SHIP_ARTWORK[`${era.id}:${def.id}`];
        expect(slot, `${era.id}:${def.id}`).toBeTruthy();
        const resolves = Boolean(slot?.image) || usesSilhouettes(era.id) || era.id === 'classic';
        expect(resolves).toBe(true);
        expect(hasShipArtwork(era.id, def.id)).toBe(Boolean(getShipArtworkImage(era.id, def.id)));
      }
    }
  });

  it('every manifest image has a complete credit entry', () => {
    expect(CREDITS.length).toBeGreaterThan(0);
    for (const c of CREDITS) {
      expect(c.file, c.file).toBeTruthy();
      expect(c.title).toBeTruthy();
      expect(c.creator).toBeTruthy();
      expect(c.sourceName).toBeTruthy();
      expect(c.sourceUrl).toBeTruthy();
      expect(c.licenceName).toBeTruthy();
      expect(c.licenceUrl).toBeTruthy();
      expect(c.slots.length).toBeGreaterThan(0);
    }
    const credited = new Set(CREDITS.map((c) => c.file));
    for (const slot of Object.values(SHIP_ARTWORK)) {
      if (slot.image) expect(credited.has(slot.image)).toBe(true);
    }
  });

  it('every credited slot file exists on disk', () => {
    const files = new Set(readdirSync(join(process.cwd(), 'src/assets/ships')));
    for (const era of ERAS) {
      for (const def of FLEET) {
        expect(files.has(`${era.id}-${def.id}.png`), `${era.id}-${def.id}.png`).toBe(true);
        expect(existsSync(join(process.cwd(), 'src/assets/ships', `${era.id}-${def.id}.png`))).toBe(true);
      }
    }
  });
});
