import { useEffect, useRef } from 'react';
import { ArrowLeft, BookOpen, Glasses, Volume2, VolumeX } from 'lucide-react';
import { ARTWORK_INSPECT_STATIONS, type StationId } from '../data/studyData';
import type { EngineTelemetry } from '../scene/StudySceneEngine';

interface MinimalCornerHUDProps {
  station: StationId;
  activeCh: number;
  glassesOn: boolean;
  soundOn: boolean;
  resumePending: boolean;
  lofiConfirmOpen: boolean;
  returnToMonitor?: boolean;
  rainBytes: number;
  audioFilterHz: number;
  telemetry: EngineTelemetry | null;
  showTelemetry: boolean;
  onSelectNavChannel: (ch: number) => void;
  onResetHome: () => void;
  onReturnOverview: () => void;
  onStepCabinet: (dir: -1 | 1) => void;
  onTakeOffGlasses: () => void;
  onToggleSound: () => void;
  onRequestLofiConfirm: () => void;
  onCancelLofiConfirm: () => void;
  onConfirmOpenLofi: () => void;
}

const TOP_NAV = [
  { ch: 1, label: '档案' },
  { ch: 2, label: '造物' },
  { ch: 3, label: '手记' },
  { ch: 4, label: '藏录' },
] as const;

/**
 * V14 Q3 & #5 — Felix-Grade Chinese Capsule HUD + Archive Mode Confirm Popover:
 * - Top-right `← 返回` removed; moved to bottom-right leftmost slot as `返回全局 · Esc`!
 * - All bottom-right controls use translucent dark obsidian capsules (`rgba(10,14,21,0.78)`)
 *   so they remain 100% razor-legible over both dark rain AND bright plaster wall closeups!
 * - Unified pure Chinese copy (`返回全局 · Esc` / `声景 开|关` / `纸本档案`) with zero English `LO-FI` mismatch.
 * - Clicking `纸本档案` pops a Felix-style double-amber-ring confirmation card directly above the button.
 */
export function MinimalCornerHUD({
  station,
  activeCh,
  glassesOn,
  soundOn,
  resumePending,
  lofiConfirmOpen,
  returnToMonitor = false,
  rainBytes,
  audioFilterHz,
  telemetry,
  showTelemetry,
  onSelectNavChannel,
  onResetHome,
  onReturnOverview,
  onStepCabinet,
  onTakeOffGlasses,
  onToggleSound,
  onRequestLofiConfirm,
  onCancelLofiConfirm,
  onConfirmOpenLofi,
}: MinimalCornerHUDProps) {
  const preGateMB = telemetry ? (telemetry.preGateBytes / (1024 * 1024)).toFixed(2) : '—';
  const postGateKB = rainBytes > 0 ? `${(rainBytes / 1024).toFixed(0)} KB` : '懒加载';
  const isQuietView = station === 'window' || station === 'sticky' || ARTWORK_INSPECT_STATIONS.has(station);
  const confirmRef = useRef<HTMLDivElement | null>(null);

  // Dismiss confirm popover politely when clicking outside it
  useEffect(() => {
    if (!lofiConfirmOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!(e.target as Element).closest('#proof') && confirmRef.current && !confirmRef.current.contains(e.target as Node)) {
        onCancelLofiConfirm();
      }
    };
    window.addEventListener('pointerdown', onPointerDown, true);
    return () => window.removeEventListener('pointerdown', onPointerDown, true);
  }, [lofiConfirmOpen, onCancelLofiConfirm]);

  return (
    <>
      {/* Top-Left Brand with subtle protective pill backdrop so bright plaster walls never wash it out */}
      <div className={`corner-brand ${isQuietView ? 'is-hushed' : ''}`}>
        <button type="button" onClick={onResetHome} aria-label="回到书桌正中">
          <span className="brand-zh">空想阁</span>
          <span className="brand-dot" aria-hidden="true">·</span>
          <span className="brand-en">LJWEN</span>
        </button>
      </div>

      {/* Top-Right Pure 4-Channel Navigation (zero redundant Back button here!) */}
      <nav className={`corner-nav ${isQuietView ? 'is-hushed' : ''}`} aria-label="主导航">
        {TOP_NAV.map((item) => (
          <button
            key={item.ch}
            type="button"
            className={station === 'monitor' && activeCh === item.ch ? 'is-active' : ''}
            onClick={() => onSelectNavChannel(item.ch)}
          >
            {item.label}
          </button>
        ))}
      </nav>

      {(station === 'runners' || station === 'bib') && (
        <div className="cabinet-step">
          {([-1, 1] as const).map(dir => {
            const label = (dir < 0 ? '上一' : '下一') + (station === 'bib' ? '张号码布' : '双跑鞋');
            return <button key={dir} className="hud-capsule" type="button" aria-label={label}
              title={label} onClick={() => onStepCabinet(dir)}>
              <ArrowLeft aria-hidden="true" />
            </button>;
          })}
        </div>
      )}
      {/* Bottom-Right Felix-Grade Unified Dark-Obsidian Chinese Capsule Dock */}
      <div className="corner-controls corner-controls-dock" ref={confirmRef}>
        {lofiConfirmOpen && (
          <div
            className="lofi-confirm-popover"
            role="dialog"
            aria-modal="false"
            aria-labelledby="lofi-confirm-title"
          >
            <h3 id="lofi-confirm-title" className="lofi-confirm-title">
              要翻开纸本吗？
            </h3>
            <p className="lofi-confirm-desc">
              合上纸本，就回到这张书桌。
            </p>
            <div className="lofi-confirm-actions">
              <button type="button" className="lofi-confirm-stay" onClick={onCancelLofiConfirm}>
                留在书房
              </button>
              <button type="button" className="lofi-confirm-go" onClick={onConfirmOpenLofi}>
                翻开纸本
              </button>
            </div>
          </div>
        )}

        <div className="corner-capsule-row">
          {station !== 'overview' && (
            <button
              type="button"
              className="hud-capsule is-back"
              onClick={onReturnOverview}
              title={returnToMonitor ? '返回虚拟显示器 (Esc)' : '返回书房全局 (Esc)'}
            >
              <ArrowLeft size={13} />
              <span>{returnToMonitor ? '返回主屏' : '返回全局'}</span>
              <span className="hud-capsule-kbd mono">· ESC</span>
            </button>
          )}
          {glassesOn && (
            <button type="button" className="hud-capsule is-accent" onClick={onTakeOffGlasses}>
              <Glasses size={13} />
              <span>摘下眼镜</span>
            </button>
          )}

          <button
            type="button"
            className={`hud-capsule ${soundOn ? 'is-sound-on' : ''}`}
            onClick={onToggleSound}
            aria-pressed={soundOn}
            title={soundOn ? '静音' : '打开声景'}
          >
            {soundOn ? <Volume2 size={13} /> : <VolumeX size={13} />}
            <span>{soundOn ? '声景 开' : resumePending ? '恢复声景' : '声景 关'}</span>
          </button>

          <button
            type="button"
            className={`hud-capsule ${lofiConfirmOpen ? 'is-active' : ''}`}
            onClick={lofiConfirmOpen ? onCancelLofiConfirm : onRequestLofiConfirm}
            aria-expanded={lofiConfirmOpen}
          >
            <BookOpen size={13} />
            <span>纸本档案</span>
          </button>
        </div>

        {showTelemetry && telemetry && (
          <div className="corner-telemetry">
            <div className="mono">
              V15 CYCLES HDRI · {telemetry.fps} fps ({telemetry.paceMode}) · {telemetry.drawCalls} calls ·{' '}
              {(telemetry.triangles / 1000).toFixed(1)}k tris
            </div>
            <div className="mono">
              Pre-Gate {preGateMB} MB · Freed ~{telemetry.freedBitmapMB} MiB · Audio {postGateKB} ({audioFilterHz} Hz)
            </div>
          </div>
        )}
      </div>
    </>
  );
}
