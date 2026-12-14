export interface WhisperToast {
  id: number;
  kicker: string;
  text: string;
}

export interface TomorrowSlipState {
  open: boolean;
  signed: boolean;
  justStamped: boolean;
  tomorrowDisplay: string;
  tomorrowWeekday: string;
  parcelNo: string;
  message: string;
}

interface StationContextualHUDProps {
  whisper: WhisperToast | null;
  tomorrowSlip?: TomorrowSlipState | null;
  onSignTomorrow?: () => void;
  onCloseTomorrow?: () => void;
}

/**
 * Diegetic HUD Layer:
 * - Zero intrusive bottom control pill bars over Mini Host, Turntable, Books, or Journal.
 * - Tomorrow Express opens a tactile warm-cotton archival parcel slip with physical cinnabar "已签收" stamp!
 */
export function StationContextualHUD({
  whisper,
  tomorrowSlip,
  onSignTomorrow,
  onCloseTomorrow,
}: StationContextualHUDProps) {
  return (
    <>
      {tomorrowSlip?.open && (
        <div
          className="tomorrow-slip-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="slip-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) onCloseTomorrow?.();
          }}
        >
          <article className={`tomorrow-slip-card ${tomorrowSlip.signed ? 'is-signed' : ''}`}>
            <header className="tomorrow-slip-head">
              <h2 id="slip-title" className="tomorrow-slip-title">明日快递</h2>
              <span className="tomorrow-slip-kicker mono">{tomorrowSlip.tomorrowDisplay} {tomorrowSlip.tomorrowWeekday}</span>
            </header>

            <div className="tomorrow-slip-rule" aria-hidden="true" />

            <p className="tomorrow-slip-body">{tomorrowSlip.message}</p>

            <footer className="tomorrow-slip-foot">
              <span className="tomorrow-slip-meta">
                {tomorrowSlip.signed
                  ? <>北京时间<br />明日零点再来</>
                  : '每日一封'}
              </span>
              <div className="tomorrow-slip-actions">
                {!tomorrowSlip.signed && (
                  <button type="button" className="tomorrow-stamp-btn" onClick={onSignTomorrow}>
                    盖章签收
                  </button>
                )}
                <button type="button" className="tomorrow-close-btn" onClick={onCloseTomorrow}>
                  {tomorrowSlip.signed ? '收好签条' : '暂不签收'}
                </button>
              </div>
            </footer>

            {tomorrowSlip.signed && (
              <div
                className={`tomorrow-seal ${tomorrowSlip.justStamped ? 'is-fresh' : ''}`}
                aria-label="已签收印章"
              >
                <span>已签收</span>
                <small className="mono">SIGNED</small>
              </div>
            )}
          </article>
        </div>
      )}

      {whisper && !tomorrowSlip?.open && (
        <div key={whisper.id} className="study-whisper" role="status" aria-live="polite">
          <span className="study-whisper-kicker mono">{whisper.kicker}</span>
          <span className="study-whisper-text">{whisper.text}</span>
        </div>
      )}
    </>
  );
}
