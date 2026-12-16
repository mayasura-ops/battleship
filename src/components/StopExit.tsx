import { useEffect, useRef, useState } from 'react';

interface StopExitProps {
  onExit: () => void;
}

/** Confirm-guarded Stop & exit button + dialog. Esc/backdrop cancel; focus returns on cancel. */
export function StopExit({ onExit }: StopExitProps) {
  const [open, setOpen] = useState(false);
  const btnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        btnRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        className="btn stop-exit-btn"
        onClick={() => setOpen(true)}
      >
        Stop &amp; exit
      </button>
      {open && (
        <div className="modal-backdrop" role="presentation" onClick={() => { setOpen(false); btnRef.current?.focus(); }}>
          <div
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="stop-exit-title"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="stop-exit-title">Stop &amp; exit?</h2>
            <p>Stop this game and exit to the menu? The current game will be discarded.</p>
            <div className="home-actions">
              <button
                type="button"
                className="btn danger"
                onClick={onExit}
                autoFocus
              >
                Discard game and exit
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => { setOpen(false); btnRef.current?.focus(); }}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
