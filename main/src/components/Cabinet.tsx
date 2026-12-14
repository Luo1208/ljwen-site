import { useState } from 'react';
import { ArrowRight, ArrowUpRight } from 'lucide-react';
import { ORBIT_MANUAL } from '../data/readerContent';
import type { StudyReturnIntent } from '../lib/readerBridge';

const available = !!document.querySelector('meta[name="study-site"][content="xinggui"]');

// One invitation, shared by the monitor and the paper edition. Keep real links
// so opening a new tab never moves the reader's current history entry.
export function Cabinet({ from, lampOn, onReveal }: {
  from: 'desk' | 'paper';
  lampOn?: boolean;
  onReveal?: () => void;
}) {
  const [revealed, setRevealed] = useState(false);
  const site = ORBIT_MANUAL;
  function remember(e: React.MouseEvent<HTMLAnchorElement>) {
    if (e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || e.defaultPrevented) return;
    const id = e.currentTarget.id;
    const intent: StudyReturnIntent = { station: 'monitor', app: 'cabinet', lampOn };
    const entry = from === 'desk' ? { studyReturn: intent, cabinetFocus: id } : { readerIndex: { id, y: scrollY } };
    history.replaceState({ ...history.state, ...entry }, '');
  }
  return <article className="collection">
    <div className="orbit-copy">
      <h2>{site.title} <em lang="en">{site.subtitle}</em></h2>
      <p aria-live="polite" aria-atomic="true">{revealed
        ? <>相隔 2.25 亿公里时，<br/>光来回约需 25 分钟。</>
        : <>{site.question[0]}<br/>{site.question[1]}</>}</p>
      <div className="orbit-actions">
        {available ? site.entries.map(entry =>
          <a key={entry.id} id={`${from}-${entry.id}`} href={entry.href(from)} onClick={remember}>
            {entry.label}{entry.id === 'signal' ? <ArrowRight size={16}/> : <ArrowUpRight size={15}/>}
          </a>
        ) : <>
          <button type="button" onClick={() => { setRevealed(!revealed); onReveal?.(); }}>
            {revealed ? '再看问题' : '先看答案'}
          </button>
          <span>星图整理中</span>
        </>}
      </div>
    </div>
    <img src="/textures/orbit-plate.svg" width="380" height="380" alt=""/>
  </article>;
}
