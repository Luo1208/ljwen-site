import { useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { studySoundscape } from '../lib/studySoundscape';

interface ThresholdEntryProps {
  ready: boolean;
  progress: number;
  failed: boolean;
  blocked: boolean;
  onStartEnter: (wantSound: boolean) => void;
  onCompleteEnter: () => void;
  onOpenLofi: () => void;
}

export function ThresholdEntry({
  ready,
  progress,
  failed,
  blocked,
  onStartEnter,
  onCompleteEnter,
  onOpenLofi,
}: ThresholdEntryProps) {
  const [entering, setEntering] = useState(false);
  const [wantSound, setWantSound] = useState(() => sessionStorage.getItem('study.sound') !== 'off');
  const [queuedEnter, setQueuedEnter] = useState(false);
  const [showStill, setShowStill] = useState(!ready);
  const [slowLoad, setSlowLoad] = useState(false);
  const surface = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (ready || failed || blocked) {
      setSlowLoad(false);
      return;
    }
    const timer = window.setTimeout(() => setSlowLoad(true), 15000);
    return () => clearTimeout(timer);
  }, [ready, failed, blocked]);

  const triggerEnter = () => {
    if (entering || blocked) return;
    setEntering(true);
    onStartEnter(wantSound);
  };

  useEffect(() => {
    if (!entering) return;
    const timer = window.setTimeout(onCompleteEnter, 460);
    return () => clearTimeout(timer);
  }, [entering, onCompleteEnter]);

  useEffect(() => {
    if (ready && queuedEnter && !entering && !blocked) {
      triggerEnter();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, queuedEnter, blocked]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (blocked || e.repeat || (e.target instanceof Element && e.target.closest('button,a,input,select'))) return;
      if (e.key === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        handleSurfaceClick();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, wantSound, entering, blocked, failed]);

  const handleSurfaceClick = () => {
    if (blocked || entering) return;
    if (failed) return location.reload();
    if (wantSound) studySoundscape.prepareAudio(true);
    if (ready) triggerEnter();
    else setQueuedEnter(true);
  };

  const pct = Math.min(100, Math.round(progress * 100));

  return (
    <div
      ref={surface}
      className={`threshold-entry ${ready ? 'is-live-ready' : ''} ${entering ? 'is-entering' : ''}`}
      onPointerDown={(e) => {
        if (blocked || e.button !== 0 || (e.target instanceof Element && e.target.closest('button'))) return;
        surface.current?.style.setProperty('--touch-x', `${e.clientX}px`);
        surface.current?.style.setProperty('--touch-y', `${e.clientY}px`);
        if (wantSound) studySoundscape.prepareAudio(true);
      }}
      onClick={handleSurfaceClick}
      role="button"
      tabIndex={0}
      aria-label={failed ? '书房加载失败，点击重试' : wantSound ? '入座，打开台灯和声景' : '静音入座，打开台灯'}
    >
      {/* The portrait camera has a wider vertical field of view than a centre crop. */}
      {showStill && <picture>
        <source media="(orientation: portrait)" srcSet="/textures/entry_threshold_portrait.webp" />
        <img
          src="/textures/entry_threshold_still.webp?v=walnut"
          width={1440}
          height={900}
          alt=""
          className={`threshold-still-img ${ready ? 'is-revealed' : ''}`}
          onTransitionEnd={() => { if (ready) setShowStill(false); }}
          decoding="async"
        />
      </picture>}

      {/* Ultra-subtle bottom shadow scrim keeping frameless serif typography effortlessly legible */}
      <div className="threshold-bottom-scrim" aria-hidden="true" />

      {/* Bottom 1px muted-silver loading hairline (disperses cleanly once ready) */}
      <div className={`threshold-hairline-wrap ${ready || entering ? 'is-dispersed' : ''}`}>
        <div
          className="threshold-hairline-fill"
          style={{ transform: `scaleX(${Math.max(0.03, Math.min(1, progress))})` }}
        />
      </div>

      {/* Center-bottom frameless serif invitation + pre-entry sound choice */}
      <div className="threshold-center-bar">
        <div className={`threshold-prompt ${ready ? 'is-ready' : ''}`}>
          {failed ? '书房加载失败，点击重试' : ready ? '点击入座' : queuedEnter ? '正在点灯…' : `静候入室 · ${pct}%`}
        </div>
        {!ready && !failed && slowLoad && (
          <p className="threshold-slow-hint" role="status">
            网络偏慢，也可先点右下角「纸本档案 ↗」阅读全文
          </p>
        )}
      </div>

      {/* Retain both painted layers until the reflection clears, but release input immediately. */}
      <div className="threshold-corner-actions" inert={entering} onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          className={`threshold-pill ${wantSound ? 'is-on' : ''}`}
          onClick={() => {
            if (!wantSound) studySoundscape.prepareAudio(true);
            sessionStorage.setItem('study.sound', wantSound ? 'off' : 'on');
            setWantSound(!wantSound);
          }}
          aria-pressed={wantSound}
        >
          {wantSound ? <Volume2 size={13} /> : <VolumeX size={13} />}
          <span>{wantSound ? '声景 开' : '声景 关'}</span>
        </button>
        <button type="button" className="threshold-pill" onClick={() => { setQueuedEnter(false); onOpenLofi(); }}>
          <span>纸本档案 ↗</span>
        </button>
      </div>
      <div className="entry-reflection" aria-hidden="true" />
    </div>
  );
}
