import { useEffect } from 'react';
import { CREDITS } from '../themes/shipArtwork';

interface CreditsDialogProps {
  onClose: () => void;
}

export function CreditsDialog({ onClose }: CreditsDialogProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="modal-backdrop" role="presentation" onClick={onClose}>
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="credits-title"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="credits-title">Image credits</h2>
        <p className="muted small">
          Ship illustrations are transparent top-down artwork (640px PNG, alpha preserved, EXIF-free).
          Slots without a raster image fall back to built-in SVG artwork drawn in code.
        </p>
        <ul className="credits-list">
          {CREDITS.map((c) => (
            <li key={c.file}>
              <strong>{c.title}</strong> — by {c.creator} — source:{' '}
              <a href={c.sourceUrl} target="_blank" rel="noreferrer">{c.sourceName}</a> — licence:{' '}
              <a href={c.licenceUrl} target="_blank" rel="noreferrer">{c.licenceName}</a>
              <span className="muted small"> ({c.slots.join(', ')})</span>
            </li>
          ))}
        </ul>
        <button type="button" className="btn" onClick={onClose} autoFocus>
          Close
        </button>
      </div>
    </div>
  );
}
