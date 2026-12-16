import type { EraId } from '../themes/eraThemes';
import { usesSilhouettes } from '../themes/eraThemes';
import { getShipArtworkImage } from '../themes/shipArtwork';
import { ShipSilhouette } from './ShipSilhouette';

interface ShipArtworkProps {
  era: EraId;
  shipId: string;
  vertical?: boolean;
  variant?: 'placed' | 'sunk' | 'ghost-valid' | 'ghost-invalid' | 'thumb';
  className?: string;
}

/**
 * Fallback chain per slot: stock/original raster image -> hand-coded SVG
 * silhouette (non-Classic) -> Classic `■` glyph.
 */
export function ShipArtwork({ era, shipId, vertical = false, variant, className }: ShipArtworkProps) {
  const image = getShipArtworkImage(era, shipId);
  if (image) {
    return (
      <span
        className={[
          'ship-artwork',
          vertical ? 'ship-artwork-vertical' : 'ship-artwork-horizontal',
          variant ? `ship-artwork-${variant}` : '',
          className ?? '',
        ].filter(Boolean).join(' ')}
      >
        <img src={image} alt="" className="ship-artwork-img" draggable={false} />
      </span>
    );
  }
  if (usesSilhouettes(era)) {
    return <ShipSilhouette era={era} shipId={shipId} vertical={vertical} className={className} />;
  }
  return (
    <span className={className} aria-hidden="true">
      ■
    </span>
  );
}
