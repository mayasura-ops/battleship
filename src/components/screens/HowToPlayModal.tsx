import { getEraTheme, namedFleet, type EraId } from '../../themes/eraThemes';

interface HowToPlayModalProps {
  era?: EraId;
  onClose: () => void;
}

/** Condensed rules summary (full text: docs/GAME_RULES.md). */
export function HowToPlayModal({ era = 'classic', onClose }: HowToPlayModalProps) {
  const theme = getEraTheme(era);
  const fleet = namedFleet(theme)
    .map((def) => `${def.name} (${def.length})`)
    .join(', ');

  return (
    <div className="modal-backdrop" role="presentation" onClick={onClose}>
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="how-to-play-title"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="how-to-play-title">How to play</h2>
        <ol>
          <li>Place your five ships on your 10×10 grid. Ships go horizontally or vertically; they may touch each other.</li>
          <li>Take turns firing at your opponent&rsquo;s grid (for example <strong>B7</strong>). A hit does <strong>not</strong> give you an extra shot — turns always alternate. In Salvo mode, mark up to one target per your own ship still afloat, then fire the salvo.</li>
          <li>When every cell of a ship is hit, it sinks and is revealed.</li>
          <li>Sink all five enemy ships to win.</li>
        </ol>
        <p className="muted">Fleet: {fleet}.</p>
        <button type="button" className="btn" onClick={onClose} autoFocus>
          Close
        </button>
      </div>
    </div>
  );
}
