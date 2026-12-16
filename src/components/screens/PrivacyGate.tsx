import { StopExit } from '../StopExit';

interface PrivacyGateProps {
  nextPlayerName: string;
  purpose: 'placement' | 'battle';
  onContinue: () => void;
  onExit?: () => void;
}

/** Pass-and-play handover screen: no board state is rendered here. */
export function PrivacyGate({ nextPlayerName, purpose, onContinue, onExit }: PrivacyGateProps) {
  return (
    <section className="privacy-screen" aria-label="Player handover">
      <div className="panel privacy-panel">
        <h2>Pass the device to {nextPlayerName}</h2>
        <p>
          {purpose === 'placement'
            ? `${nextPlayerName} — your fleet placement is next. Make sure the previous player has looked away, then continue.`
            : `${nextPlayerName}, it's your turn. The boards are hidden until you continue.`}
        </p>
        <button type="button" className="btn primary" onClick={onContinue} autoFocus>
          I&rsquo;m {nextPlayerName} — continue
        </button>
        {onExit && (
          <div className="privacy-exit">
            <StopExit onExit={onExit} />
          </div>
        )}
      </div>
    </section>
  );
}
