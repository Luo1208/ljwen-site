import { useEffect, useState } from 'react';
import { Sparkles, X } from 'lucide-react';
import type { StationId } from '../data/studyData';

interface CommandAction {
  id: string;
  group: string;
  label: string;
  run: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  lampOn: boolean;
  glassesOn: boolean;
  onClose: () => void;
  onSelectStation: (s: StationId) => void;
  onToggleLamp: () => void;
  onToggleGlasses: () => void;
  onReplayThreshold: () => void;
  onOpenLofi: () => void;
}

/**
 * Keyboard-accessible station picker (Ctrl/Cmd+K).
 * Includes "重放跨界入室 (Replay Threshold Entry)" + all V8 stations & lighting toggles.
 */
export function CommandPalette({
  open,
  lampOn,
  glassesOn,
  onClose,
  onSelectStation,
  onToggleLamp,
  onToggleGlasses,
  onReplayThreshold,
  onOpenLofi,
}: CommandPaletteProps) {
  const [selected, setSelected] = useState(0);

  useEffect(() => { if (open) setSelected(0); }, [open]);
  const actions: CommandAction[] = [
    {
      id: 'replay-threshold',
      group: '氛围',
      label: '重新入座',
      run: onReplayThreshold,
    },
    {
      id: 'toggle-lamp',
      group: '光影',
      label: lampOn ? '关掉台灯' : '打开台灯',
      run: onToggleLamp,
    },
    {
      id: 'st-overview',
      group: '机位',
      label: '回到书桌正中',
      run: () => onSelectStation('overview'),
    },
    {
      id: 'st-monitor',
      group: '工位',
      label: '书桌主屏',
      run: () => onSelectStation('monitor'),
    },
    {
      id: 'st-books',
      group: '工位',
      label: '桌上的书（档案 · 造物 · 手记 · 藏录）',
      run: () => onSelectStation('books'),
    },
    {
      id: 'st-journal',
      group: '工位',
      label: '桌左摊开的手账与钢笔',
      run: () => onSelectStation('journal'),
    },
    { id: 'st-folio', group: '工位', label: '桌上的明信片', run: () => onSelectStation('folio') },
    { id: 'st-notes', group: '工位', label: '软木板上的便签', run: () => onSelectStation('pinboard') },
    { id: 'st-bench', group: '工位', label: '松绿水壶 · 回车浇水', run: () => onSelectStation('bench') },
    {
      id: 'st-host',
      group: '工位',
      label: 'LJWEN-MINI 黑金主机仪表',
      run: () => onSelectStation('host'),
    },
    {
      id: 'st-turntable',
      group: '工位',
      label: '黑胶唱机 · 播放与换片',
      run: () => onSelectStation('turntable'),
    },
    {
      id: 'st-window',
      group: '工位',
      label: '贴窗看雨',
      run: () => onSelectStation('window'),
    },
    {
      id: 'toggle-glasses',
      group: '彩蛋',
      label: glassesOn ? '摘下细框光学眼镜' : '戴上细框光学眼镜',
      run: onToggleGlasses,
    },
    {
      id: 'st-trophy-ballon',
      group: '展柜',
      label: '2023 梅西金球奖杯',
      run: () => onSelectStation('trophy-ballon'),
    },
    {
      id: 'st-tomorrow-box',
      group: '藏品',
      label: '明日快递箱（每日一封）',
      run: () => onSelectStation('tomorrow-box'),
    },
    {
      id: 'open-lofi',
      group: '模式',
      label: '翻开纸本目录',
      run: onOpenLofi,
    },
  ];

  useEffect(() => {
    if (!open) return;
    document.querySelector('.cmdk-item.is-selected')?.scrollIntoView({block:'nearest'});
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        document.querySelector<HTMLElement>('.cmdk-panel')?.focus({preventScroll:true}); setSelected((s) => (s + 1) % actions.length);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        document.querySelector<HTMLElement>('.cmdk-panel')?.focus({preventScroll:true}); setSelected((s) => (s - 1 + actions.length) % actions.length);
      } else if (e.key === 'Enter' && !(e.target as Element).closest('button')) {
        e.preventDefault();
        const act = actions[selected];
        if (act) {
          onClose();
          act.run();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, selected]);

  if (!open) return null;

  return (
    <div className="cmdk-backdrop" onClick={onClose} role="dialog" aria-label="空想阁速达指令台">
      <div tabIndex={-1} className="cmdk-panel" onClick={(e) => e.stopPropagation()}>
        <div className="cmdk-head">
          <span className="cmdk-title mono">
            <Sparkles size={13} /> COMMAND PALETTE · 空想阁速达指令台
          </span>
          <button type="button" className="plate-close" onClick={onClose}>
            <X size={13} /> Esc
          </button>
        </div>
        <div className="cmdk-list" role="listbox">
          {actions.map((act, idx) => (
            <button
              key={act.id}
              type="button"
              role="option"
              aria-selected={idx === selected}
              className={`cmdk-item ${idx === selected ? 'is-selected' : ''}`}
              onFocus={()=>setSelected(idx)} onMouseEnter={() => setSelected(idx)}
              onClick={() => {
                onClose();
                act.run();
              }}
            >
              <span className="cmdk-group mono">{act.group}</span>
              <span className="cmdk-label">{act.label}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
