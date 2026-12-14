import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowRight, ArrowUpRight, BookOpen, Disc3, Power, RotateCcw } from 'lucide-react';
import { beijingTime } from '../lib/beijing';
import { FULL_ESSAYS, FULL_WORKS, getEssayBySlug, getWorkBySlug } from '../data/readerContent';
import { Cabinet } from './Cabinet';
import { ABOUT_PROFILE, SITE_INFO, type VinylTrackManifestItem } from '../data/studyData';
import { buildReaderUrl, followManuscript, readAllProgress, readRecentPosts, resumePassage, subscribeReaderState, type ReaderDocKind } from '../lib/readerBridge';
import type { DesktopAppId, DesktopPreviewSnapshot, MonitorPowerState } from '../scene/monitorCanvas';
import type { MonitorRect } from '../scene/StudySceneEngine';
import { drawMeridian, drawNotePlate, drawWorkPlate, photographScreen } from './screenPrint';

const apps: DesktopAppId[] = ['now', 'profile', 'works', 'notes', 'cabinet'];
const labels = ['此刻', '档案', '造物', '手记', '藏录'];

function plainProse(raw: string) {
  return raw.replace(/\*\*(.+?)\*\*/g, '$1').replace(/`([^`]+)`/g, '$1');
}

interface Props {
  rect: MonitorRect;
  activeCh: number;
  brightness: number;
  powerState: MonitorPowerState;
  osdBanner: string | null;
  vinylPlaying: boolean;
  soundOn: boolean;
  onEnableSound: () => void;
  vinylTrackIdx: number;
  vinylTracks: readonly VinylTrackManifestItem[];
  auxExpandSignal: number;
  initialPostSlug?: string;
  initialWorkSlug?: string;
  onSelectCh: (ch: number) => void;
  onPowerOff: () => void;
  onRestart: () => void;
  onToggleVinyl: () => void;
  onSelectVinylTrack: (idx: number) => void;
  onOpenRealReader: (doc: ReaderDocKind, slug?: string, returnApp?: DesktopAppId) => void;
  onOpenPostcard: () => void;
  onDesktopSnapshotChange: (snapshot: DesktopPreviewSnapshot) => void;
  reading: boolean;
  lampOn: boolean;
}

function Clock() {
  const [time, setTime] = useState(beijingTime);
  useEffect(() => {
    const tick = window.setInterval(() => setTime(beijingTime()), 1000);
    return () => window.clearInterval(tick);
  }, []);
  return <time data-beijing dateTime={time}>北京时间 {time}</time>;
}

export function MonitorOverlayDOM(p: Props) {
  const { rect, activeCh, powerState, onDesktopSnapshotChange } = p;
  const screen = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const plate = useRef<HTMLCanvasElement>(null);
  const [progress, setProgress] = useState(readAllProgress);
  const [recent, setRecent] = useState(readRecentPosts);
  const [post, setPost] = useState(() => p.initialPostSlug ?? recent.find(id => FULL_ESSAYS.some(item => item.slug === id)));
  const [work, setWork] = useState(p.initialWorkSlug);
  const [plateRevision, setPlateRevision] = useState(0);
  const [solo, setSolo] = useState(false);
  const [music, setMusic] = useState(false);
  const app = apps[activeCh];
  const writing = app === 'now' || app === 'notes';
  const essay = getEssayBySlug(post);
  const project = getWorkBySlug(work);
  const bookmark = progress[essay.slug];
  const anchor = resumePassage(bookmark);
  const section = essay.sections.find(s => anchor?.startsWith(`passage-${s.id}-`));
  const text = plainProse(
    section?.paragraphs[Number(anchor?.split('-').at(-1))]
      ?? (app === 'notes' ? essay.excerpt : essay.sections[0].paragraphs[0]),
  );
  const locked = rect.locked && powerState === 'on';
  const returnLink = useRef<HTMLElement | null>(null);
  const player = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    if (p.reading || !locked || !returnLink.current) return;
    returnLink.current.focus({ preventScroll: true });
    returnLink.current = null;
  }, [locked, p.reading]);
  useLayoutEffect(() => {
    if (!locked || p.reading || app !== 'cabinet' || !history.state?.cabinetFocus) return;
    const { cabinetFocus, ...rest } = history.state;
    document.getElementById(cabinetFocus)?.focus({ preventScroll: true });
    history.replaceState(rest, '');
  }, [locked, p.reading, app]);
  const track = p.vinylTracks[p.vinylTrackIdx];
  const playing = p.vinylPlaying && !!track;
  const trackName = track?.zhTitle ?? track?.title;
  const playerTitle = playing ? `${p.soundOn ? '正在播放' : '已静音'}：${trackName}` : '唱机';
  useEffect(() => {
    if (!locked) setMusic(false);
  }, [locked]);
  useEffect(() => {
    if (!music || !locked || p.reading) return;
    const dismiss = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector('[role="dialog"]')) return;
      e.preventDefault();
      setMusic(false);
      player.current?.focus({ preventScroll: true });
    };
    document.addEventListener('keydown', dismiss);
    return () => document.removeEventListener('keydown', dismiss);
  }, [music, locked, p.reading]);
  const aux = useRef(p.auxExpandSignal);
  useEffect(() => {
    if (p.auxExpandSignal !== aux.current) setSolo(v => !v);
    aux.current = p.auxExpandSignal;
  }, [p.auxExpandSignal]);
  useEffect(() => subscribeReaderState(() => {
    setProgress(readAllProgress());
    setRecent(readRecentPosts());
  }), []);
  useLayoutEffect(() => {
    if (p.initialPostSlug) setPost(p.initialPostSlug);
    if (p.initialWorkSlug) setWork(p.initialWorkSlug);
  }, [p.initialPostSlug, p.initialWorkSlug]);
  useLayoutEffect(() => {
    sheet.current?.scrollTo(0, 0);
    if (!plate.current) return;
    if (app === 'now') drawMeridian(plate.current);
    else if (app === 'notes') drawNotePlate(plate.current, essay.slug);
    else if (app === 'works') drawWorkPlate(plate.current, project.slug);
  }, [app, essay.slug, project.slug, solo, writing ? anchor : undefined, powerState === 'off']);

  // The same typeset lines are used on the 3D glass, even while the camera moves.
  const lastSize = useRef({ width: 1024, height: 610 });
  const size = locked ? rect : lastSize.current;
  useLayoutEffect(() => {
    const el = screen.current;
    if (!el || p.reading || powerState === 'off') return;
    if (locked) lastSize.current = { width: rect.width, height: rect.height };
    const capture = () => {
      if (el.clientWidth) onDesktopSnapshotChange(photographScreen(el));
    };
    capture();
    let id = 0;
    const refresh = () => {
      clearTimeout(id);
      id = window.setTimeout(capture, 90);
    };
    el.addEventListener('scroll', refresh, true);
    el.addEventListener('load', refresh, true);
    return () => {
      el.removeEventListener('scroll', refresh, true);
      el.removeEventListener('load', refresh, true);
      clearTimeout(id);
    };
  }, [locked, rect.width, rect.height, app, post, work, plateRevision, solo, music, progress,
    onDesktopSnapshotChange, powerState, p.reading, p.vinylPlaying, p.soundOn, track]);
  if (powerState === 'off') return null;
  const link = (doc: ReaderDocKind, slug?: string) => ({
    href: buildReaderUrl(doc, slug),
    onClick: (e: React.MouseEvent<HTMLAnchorElement>) => {
      const origin = e.currentTarget;
      followManuscript(e, () => {
        returnLink.current = origin;
        p.onOpenRealReader(doc, slug, app);
      });
    },
  });
  const previewActions = (doc: 'post' | 'work', slug: string, label: string) => <div className="preview-actions">
    <a className="read-on" {...link(doc, slug)}>{label} <ArrowRight size={17}/></a>
    {!solo && <button className="show-files" onClick={() => {
      const list = sheet.current?.querySelector('aside');
      list?.scrollIntoView({ block: 'start' });
      list?.querySelector('button')?.focus({ preventScroll: true });
    }}>目录 ↓</button>}
  </div>;
  function preview(id: string) {
    if (writing) setPost(id);
    else setWork(id);
    const body = sheet.current;
    if (body?.querySelector<HTMLElement>('.show-files')?.offsetWidth) {
      body.scrollTo(0, 0);
      body.querySelector<HTMLAnchorElement>('.draft h2 a')?.focus({ preventScroll: true });
    }
  }
  const files = FULL_ESSAYS.map((item, i) => {
    const index = recent.indexOf(item.slug);
    return {
      slug: item.slug, name: item.short, label: item.readingTime,
      rank: index < 0 ? recent.length + i : index,
    };
  });
  if (app === 'now') files.sort((a, b) => a.rank - b.rank);
  const noteBadge = bookmark?.pinned ? ' · 已夹签' : bookmark?.pct === 100 ? ' · 已读完' : '';
  return (
    <div ref={screen} className="writing-desk" role="region" aria-label="空想阁电脑"
      inert={!locked} aria-hidden={!locked} data-solo={solo}
      style={{
        left: locked ? rect.left : -3000, top: locked ? rect.top : 0,
        width: size.width, height: size.height, visibility: locked ? 'visible' : 'hidden',
        filter: p.brightness < 1 ? `brightness(${p.brightness})` : undefined,
      }}>
      <header>
        <button className="mon-icon-btn" onClick={() => setSolo(v => !v)} aria-label={app === 'cabinet' ? '显示或收起插图' : '显示或收起文件栏'} aria-pressed={!solo}>
          <BookOpen size={16}/><b>空想阁</b>
        </button>
        <nav aria-label="书房频道">{labels.map((label, i) =>
          <button key={label} aria-current={activeCh === i ? 'page' : undefined}
            onClick={() => { setMusic(false); setSolo(false); p.onSelectCh(i); }}>{label}</button>
        )}</nav>
        <button ref={player} className="record" aria-expanded={music} aria-label="唱机"
          aria-description={playing ? playerTitle : undefined}
          title={playerTitle} onClick={() => setMusic(v => !v)}>
          <Disc3 size={16}/>
          {playing && <span key={track.id} className="track-window" aria-hidden="true">
            <span className="track-loop"><span>{trackName}</span><span>{trackName}</span></span>
          </span>}
        </button>
        <Clock/>
        <button title="重新启动" className="reboot" onClick={p.onRestart}><RotateCcw size={14}/></button>
        <button title="关机" aria-label="关机" onClick={p.onPowerOff}><Power size={17}/></button>
      </header>
      {music && <div className="record-tray">
        <div className="record-controls">
          <button onClick={p.onToggleVinyl}>{p.vinylPlaying ? '抬针' : '落针'}</button>
          {playing && !p.soundOn && <button onClick={p.onEnableSound}>取消静音</button>}
        </div>
        <div className="record-list">{p.vinylTracks.map((t, i) => <button key={t.id} aria-pressed={i === p.vinylTrackIdx}
          onClick={() => p.onSelectVinylTrack(i)}>{t.zhTitle ?? t.title}</button>)}</div>
      </div>}
      <div ref={sheet} className="mon-body">
        {writing && <>
          <article className="draft" data-resume={!!section}>
            {app === 'now'
              ? <canvas width="720" height="400" ref={plate} aria-hidden="true"/>
              : <>
                <canvas width="720" height="260" ref={plate} className="plate-vignette" aria-hidden="true"/>
                <div className="dateline">{essay.tag} · 约 {essay.readingTime} · 含交互图版{noteBadge}</div>
              </>}
            <h2><a className="draft-title" {...link('post', essay.slug)}>{essay.title}</a></h2>
            {section && <small>{bookmark.pinned ? '书签在' : '上次读到'}「{section.heading}」</small>}
            <p>{text}{!section && app === 'now' && <i className="caret"/>}</p>
            {previewActions('post', essay.slug, section ? '接着读' : bookmark?.pct === 100 ? '再读一遍' : '读全文')}
          </article>
          <aside>
            <h3>{app === 'notes' ? <>目录 <em>Index</em></> : <>手边的稿子 <em>Files</em></>}</h3>
            {files.map(item => <button key={item.slug} aria-pressed={item.slug === essay.slug}
              onClick={() => preview(item.slug)}><span>{item.name}</span><small>{item.label}</small></button>)}
            <a {...link('notes')}>全部手记 <ArrowUpRight size={14}/></a>
          </aside>
        </>}
        {app === 'profile' && <>
          <article className="mon-profile-intro">
            <h2>{ABOUT_PROFILE.greeting}。</h2>
            <p>{ABOUT_PROFILE.alias}</p>
            <a className="read-on" {...link('about')}>关于我 <ArrowRight size={16}/></a>
          </article>
          <aside>
            <img src={SITE_INFO.avatar} width="360" height="360" alt="我的头像"/>
            <button onClick={e => {
              returnLink.current = e.currentTarget;
              p.onOpenPostcard();
            }}>桌上的明信片 <ArrowUpRight size={14}/></button>
            <a href={`mailto:${SITE_INFO.email}`}>{SITE_INFO.email}</a>
            <a {...link('online')}>写信给我 <ArrowRight size={14}/></a>
          </aside>
        </>}
        {app === 'works' && <>
          <article className="draft" data-resume={false}>
            <canvas width="720" height="260" ref={plate} className="plate-vignette" aria-hidden="true"/>
            <div className="dateline">交互实验 · {project.tag}</div>
            <h2><a className="draft-title" {...link('work', project.slug)}>{project.title}</a></h2>
            <p>{plainProse(project.why)}</p>
            {previewActions('work', project.slug, '打开实验台')}
          </article>
          <aside><h3>造物 <em>Labs</em></h3>
            {FULL_WORKS.map(w => <button key={w.slug} aria-pressed={project.slug === w.slug}
              onClick={() => preview(w.slug)}><span>{w.short}</span><small>{w.tag}</small></button>)}
            <a {...link('works')}>全部造物 <ArrowUpRight size={14}/></a>
          </aside>
        </>}
        {app === 'cabinet' && <Cabinet from="desk" lampOn={p.lampOn} onReveal={() => setPlateRevision(n => n + 1)}/>}
      </div>
      {p.osdBanner && <output>{p.osdBanner}</output>}
    </div>
  );
}
