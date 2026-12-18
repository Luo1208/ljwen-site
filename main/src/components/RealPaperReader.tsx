import { Fragment, useEffect, useLayoutEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Copy, ExternalLink, Monitor, Moon, Sun, Volume2, VolumeX } from 'lucide-react';
import { FULL_ESSAYS, FULL_WORKS } from '../data/readerContent';
import { ABOUT_PROFILE, COLOPHON_PALETTE, SITE_INFO } from '../data/studyData';
import {
  buildReaderUrl, followManuscript, loadReaderTheme, readAllProgress, rememberOpenPost,
  resumePassage, saveArticleProgress, saveReaderTheme, subscribeReaderState,
  type ReaderDocKind, type ReaderRoute,
} from '../lib/readerBridge';
import type { DesktopAppId } from '../scene/monitorCanvas';
import { EssayPlate } from './EssayPlates';
import { WorkTool } from './WorkTools';
import { Cabinet } from './Cabinet';

export interface RealPaperReaderProps {
  route: ReaderRoute;
  soundOn: boolean;
  studyNotice?: string | null;
  onToggleSound?: () => void;
  onNavigate: (doc: ReaderDocKind, slug?: string) => void;
  onEnterStudy: (target?: { app: DesktopAppId; postSlug?: string; workSlug?: string }) => void;
}

const tabs = [['about', '关于'], ['works', '造物'], ['notes', '手记'], ['cabinet', '藏录'], ['online', '来信']] as const;

// Render lightweight inline **bold** and `code` tokens cleanly in editorial prose.
function renderRichProse(text: string): React.ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={idx} className="rr-em">{renderRichProse(part.slice(2, -2))}</strong>;
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return <code key={idx} className="rr-inline-code">{part.slice(1, -1)}</code>;
    }
    return <Fragment key={idx}>{part}</Fragment>;
  });
}

function Correspondence() {
  const [copy, setCopy] = useState<'idle' | 'done' | 'manual'>('idle');
  useEffect(() => {
    if (copy !== 'done') return;
    const timer = window.setTimeout(() => setCopy('idle'), 1800);
    return () => clearTimeout(timer);
  }, [copy]);
  async function copyEmail() {
    try {
      await navigator.clipboard.writeText(SITE_INFO.email);
      setCopy('done');
    } catch {
      setCopy('manual');
    }
  }
  return <>
    <h1 className="rr-h1">写信给我</h1>
    <p className="rr-lead">你那边有哪条路，跑着跑着会想多绕一圈？我想攒几条这样的路线。</p>
    <p className="rr-p">也想看看你最近做了什么。要是哪篇手记里有个地方我想岔了，来信时把那句话贴上就好。</p>
    <div className="rr-reply-card">
      <a className="rr-reply-email" href={`mailto:${SITE_INFO.email}`}>{SITE_INFO.email}</a>
      <div className="rr-reply-actions">
        <button type="button" className="rr-primary-btn" onClick={copyEmail}>
          {copy === 'done' ? <Check size={14}/> : <Copy size={14}/>}
          <span aria-live="polite">{copy === 'done' ? '已复制' : '复制邮箱'}</span>
        </button>
        <a className="rr-back-btn" href={SITE_INFO.github} target="_blank" rel="noopener noreferrer">
          GitHub · Luo1208 <ExternalLink size={14}/>
        </a>
      </div>
      {copy === 'manual' && <p role="status">没能自动复制。请选中邮箱地址手动复制，或点地址打开邮件应用。</p>}
    </div>
    <p className="rr-p">如果某个实验台在你的浏览器里表现异常，欢迎把设备型号和复现步骤发来，私人信息就不用附了。</p>
    <details className="rr-section">
      <summary>顺便说说这页的纸和墨</summary>
      <p className="rr-p">正文用宋体，书签用一点朱红。右上角能切换日间和夜读。这里留一份配色，喜欢就拿去用。</p>
      <div className="rr-swatches">{COLOPHON_PALETTE.map(c =>
        <div key={c.name} className="rr-swatch">
          <div className="rr-swatch-chip" style={{ backgroundColor: c.hex }}/>
          <strong>{c.name}</strong><code>{c.hex}</code>
        </div>)}</div>
    </details>
  </>;
}

export function RealPaperReader({ route, onNavigate, onEnterStudy, soundOn, onToggleSound, studyNotice }: RealPaperReaderProps) {
  const [theme, setTheme] = useState(loadReaderTheme);
  const [progress, setProgress] = useState(readAllProgress);
  const [chapter, setChapter] = useState('');
  const { doc, slug } = route;
  const essay = doc === 'post' ? FULL_ESSAYS.find(item => item.slug === slug) : undefined;
  const work = doc === 'work' ? FULL_WORKS.find(item => item.slug === slug) : undefined;
  const mark = essay && progress[essay.slug];
  const channel = doc === 'post' ? 'notes' : doc === 'work' ? 'works' : doc;
  const target: DesktopAppId = channel === 'notes' || channel === 'works' || channel === 'cabinet' ? channel
    : channel === 'home' || channel === 'not-found' ? 'now' : 'profile';
  const enter = () => onEnterStudy({ app: target, postSlug: essay?.slug, workSlug: work?.slug });
  const studyLabel = history.state?.deskDepth ? '回到书房' : '进书房';

  useEffect(() => subscribeReaderState(() => setProgress(readAllProgress())), []);
  useLayoutEffect(() => {
    const previous = document.title;
    const title = document.querySelector<HTMLElement>('.rr-main h1');
    if (title) {
      document.title = `${title.textContent} · 空想阁`;
      title.tabIndex = -1;
    }
    const saved = essay && readAllProgress()[essay.slug];
    const key = resumePassage(saved);
    const passage = key && document.getElementById(key);
    const index = history.state?.readerIndex;
    const row = index && document.getElementById(index.id);
    window.scrollTo(0, passage ? scrollY + passage.getBoundingClientRect().top - innerHeight * .32
      : row ? index.y : 0);
    (row || title)?.focus({ preventScroll: true });
    return () => { document.title = previous; };
  }, [doc, slug, essay]);

  useLayoutEffect(() => {
    if (!essay) return;
    rememberOpenPost(essay.slug);
    let timer = 0;
    const paragraphs = Array.from(document.querySelectorAll<HTMLElement>('[data-passage]'));
    const measure = () => {
      window.clearTimeout(timer);
      timer = 0;
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - innerHeight);
      const y = window.scrollY;
      const pct = y > 0 && y >= maxScroll - 8 ? 100 : Math.min(99, y / maxScroll * 100);
      let anchor = '';
      if (y > 4) for (const p of paragraphs) {
        if (p.getBoundingClientRect().top > innerHeight * .34 && anchor) break;
        anchor = p.id;
      }
      saveArticleProgress(essay.slug, pct, anchor);
      let current = essay.sections[0].id;
      for (const sec of essay.sections) {
        const el = document.getElementById(`sec-${sec.id}`);
        if (el && el.getBoundingClientRect().top <= 130) current = sec.id;
      }
      setChapter(current);
    };
    const onScroll = () => { if (!timer) timer = window.setTimeout(measure, 140); };
    const flush = () => { if (timer) measure(); };
    setChapter(essay.sections[0].id);
    window.addEventListener('pagehide', flush);
    window.addEventListener('popstate', flush);
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('pagehide', flush);
      window.removeEventListener('popstate', flush);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [essay]);

  function link(page: ReaderDocKind, id?: string) {
    return {
      href: buildReaderUrl(page, id),
      onClick: (e: React.MouseEvent<HTMLAnchorElement>) => {
        const row = e.currentTarget.id;
        followManuscript(e, () => {
          history.replaceState({ ...history.state, readerIndex: row ? { id: row, y: scrollY } : null }, '');
          onNavigate(page, id);
        });
      },
    };
  }

  function entryList(kind: 'notes' | 'works') {
    const items = kind === 'notes' ? FULL_ESSAYS : FULL_WORKS;
    return <div className="rr-entry-list">{items.map(item => {
      const record = progress[item.slug];
      const status = record?.pinned ? '有书签' : record?.pct === 100 ? '已读完' : record?.pct ? `已读 ${record.pct}%` : '';
      return <a key={item.slug} id={`entry-${item.slug}`} className="rr-entry-row"
        {...link(kind === 'notes' ? 'post' : 'work', item.slug)}>
        <span className="rr-entry-top">
          <span className="rr-entry-title">{item.title}</span>
          {'readingTime' in item ? (
            <span className="rr-entry-meta">
              {status && <span className="rr-progress-badge">{status}</span>}
              <span className="rr-tag-chip">{item.tag}</span>
              {item.readingTime}
            </span>
          ) : (
            <span className="rr-entry-meta">
              <span className="rr-tag-chip">{item.tag}</span>
            </span>
          )}
        </span>
        <span className="rr-entry-desc">{'excerpt' in item ? item.excerpt : item.summary}</span>
      </a>;
    })}</div>;
  }

  return <div className={`real-reader-root ${theme === 'dark' ? 'is-dark' : ''}`}>
    <header className="rr-header">
      <div className="rr-header-inner">
        <a className="rr-brand-btn" aria-label="纸本首页" {...link('home')}>
          <span className="rr-brand-zh">空想阁</span><span className="rr-brand-en">LJWEN</span>
        </a>
        <nav className="rr-nav" aria-label="纸本阅读">
          {tabs.map(([page, label]) => <a key={page} className={`rr-nav-link ${channel === page ? 'is-active' : ''}`}
            aria-current={channel === page ? 'page' : undefined} {...link(page)}>{label}</a>)}
          <div className="rr-nav-actions">
            <button className="rr-hifi-btn" onClick={enter}><Monitor size={13}/>{studyLabel}</button>
            {onToggleSound && work?.slug !== 'rainy-soundscape-mixer' && <button type="button" className="rr-theme-btn" onClick={onToggleSound}
              aria-label="书房声景" aria-pressed={soundOn} title={soundOn ? '静音' : '恢复声景'}>
              {soundOn ? <Volume2 size={15}/> : <VolumeX size={15}/>}
            </button>}
            <button className="rr-theme-btn" aria-label={theme === 'light' ? '切换夜读' : '切换日间阅读'}
              onClick={() => {
                const next = theme === 'light' ? 'dark' : 'light';
                setTheme(next);
                saveReaderTheme(next);
              }}>{theme === 'light' ? <Moon size={14}/> : <Sun size={14}/>}</button>
          </div>
        </nav>
      </div>
    </header>
    <main className="rr-main">
      {studyNotice && <p className="rr-study-notice" role="status">{studyNotice}</p>}
      {doc === 'home' && <>
        <h1 className="rr-h1">{ABOUT_PROFILE.greeting}。</h1>
        <p className="rr-lead">{ABOUT_PROFILE.alias}</p>
        <a id="home-about" className="rr-inline-link" {...link('about')}>关于我 <ArrowRight size={14}/></a>
        <button type="button" className="rr-study-card" onClick={enter}>
          <img src="/textures/reading-lamplit.webp?v=walnut" alt="台灯照着摊开的手账，胡桃木唱机放在桌子右侧" width={1440} height={810}/>
          <span className="rr-study-card-caption">
            <span>窗外还在下雨。</span>
            <span className="rr-study-card-cta">{studyLabel} <ArrowRight size={14}/></span>
          </span>
        </button>
        <section className="rr-section">
          <h2 className="rr-section-title">手记</h2>{entryList('notes')}
        </section>
        <section className="rr-section">
          <h2 className="rr-section-title">造物</h2>{entryList('works')}
        </section>
        <section className="rr-section">
          <h2 className="rr-section-title">藏录</h2>
          <a id="home-cabinet" className="rr-inline-link" {...link('cabinet')}>星轨手记 <ArrowRight size={14}/></a>
        </section>
      </>}
      {doc === 'about' && <>
        <div className="rr-about-hero">
          <img className="rr-about-avatar" src={SITE_INFO.avatar} alt="我的头像" width={360} height={360}/>
          <h1 className="rr-h1">关于我</h1>
          <div>
            <p className="rr-p">{ABOUT_PROFILE.greeting}，是这间空想阁（{SITE_INFO.domain}）的维护者。<span className="rr-keep">{ABOUT_PROFILE.alias}</span></p>
            <p className="rr-p">这名字听着不太务实，不过我平时倒喜欢把脑子里的念头真做出来看看——哪怕做完才发现，有些想法还是留在脑子里更体面。</p>
            <p className="rr-p">脑力值总是不够的，现在这往往跟token告急有关。不过，<span className="rr-keep">token ≠ 创造力</span>。没人喜欢当隔天就陨落的“天才工程师”。</p>
            <p className="rr-p">幸运的是我喜欢跑步，生理和心理的自愈也都缘于此，这好像给了我生活的韧性。跑步已经快四年了，生活也走过了四年，庆幸的是<span className="rr-keep">我的坚持不多，</span><span className="rr-keep">就比放弃多一点</span></p>
          </div>
        </div>
      </>}
      {doc === 'works' && <>
        <h1 className="rr-h1">造物</h1>
        <p className="rr-lead">雨窗物理、光学排印、公网故障、模拟调音与破 80 配速——五件在浏览器里直接动手玩的微型实验台。</p>
        {entryList('works')}
      </>}
      {work && <article className="rr-work">
        <a className="rr-inline-link" {...link('works')}><ArrowLeft size={14}/>全部造物</a>
        <h1 className="rr-h1">{work.title}</h1>
        <p className="rr-lead">{work.why}</p>
        <WorkTool slug={work.slug}/>
        {work.sections.map(section => <section key={section.id} className="rr-article-section">
          <h2 className="rr-article-h2">{section.heading}</h2>
          {section.paragraphs.map(p => <p key={p} className="rr-p">{renderRichProse(p)}</p>)}
        </section>)}
        <a className="rr-inline-link" {...link('works')}>再试试别的造物 <ArrowRight size={14}/></a>
      </article>}
      {doc === 'notes' && <>
        <h1 className="rr-h1">手记</h1>
        <p className="rr-lead">关于建造 3D 书房、搭建知识库、运维孤岛主机，以及交互手感与 AI 审美的五篇实录；每篇内嵌可动手对照的微型图版。</p>
        {entryList('notes')}
      </>}
      {essay && <article>
        <h1 className="rr-h1 rr-manuscript" tabIndex={-1}>{essay.title}</h1>
        <p className="rr-lead">{essay.subtitle}</p>
        <div className="rr-meta-tree">
          <span>{essay.tag} · 约 {essay.readingTime}</span>
          <span className="rr-mark-hint">{mark?.pinned ? '再点一次朱红色的书签，就能取下。' : '点段落左边的书签，下次从这里读。'}</span>
        </div>
        <nav className="rr-chapter-strip" aria-label="章节跳转">
          {essay.sections.map(sec => <button key={sec.id}
            className={`rr-chapter-pill ${chapter === sec.id ? 'is-active' : ''}`}
            onClick={() => document.getElementById(`sec-${sec.id}`)?.scrollIntoView({
              behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start',
            })}>{sec.heading}</button>)}
        </nav>
        {essay.sections.map(sec => <section key={sec.id} id={`sec-${sec.id}`} className="rr-article-section">
          <h2 className="rr-article-h2">{sec.heading}</h2>
          {sec.paragraphs.map((p, i) => {
            const id = `passage-${sec.id}-${i}`;
            const pinned = mark?.pinned === id;
            return <div key={id} id={id} data-passage="" className={pinned ? 'is-pinned' : ''}>
              <p className="rr-p">{renderRichProse(p)}</p>
              <button className="rr-bookmark" aria-label={pinned ? '取下书签' : '把这段带回书房'} aria-pressed={pinned}
                onClick={() => saveArticleProgress(essay.slug, mark?.pct ?? 0, mark?.anchor ?? '', pinned ? '' : id)}>
                <svg width="14" height="20" viewBox="0 0 14 20" aria-hidden="true"><path d="M1 1h12v17l-6-4-6 4Z" stroke="currentColor" fill={pinned ? 'currentColor' : 'none'}/></svg>
              </button>
            </div>;
          })}
          {sec.plate && <EssayPlate id={sec.plate} />}
        </section>)}
        {essay.source && <p className="rr-source">延伸阅读：<a href={essay.source.url} target="_blank" rel="noopener noreferrer">{essay.source.label}</a></p>}
        <div className="rr-return-banner">
          <a className="rr-inline-link" {...link('notes')}>全部手记 <ArrowRight size={14}/></a>
          <button className="rr-primary-btn" onClick={enter}><Monitor size={14}/>{studyLabel}</button>
        </div>
      </article>}
      {doc === 'cabinet' && <>
        <h1 className="rr-h1">藏录</h1>
        <Cabinet from="paper"/>
      </>}
      {doc === 'online' && <Correspondence/>}
      {((doc === 'post' && !essay) || (doc === 'work' && !work) || doc === 'not-found') && <>
        <h1 className="rr-h1">这页找不到了</h1>
        <p className="rr-lead">可能是旧链接。去目录里找找看？</p>
        {doc === 'not-found' ? (
          <div className="rr-return-banner">
            <a className="rr-inline-link" {...link('home')}>纸本首页 <ArrowRight size={14}/></a>
            <a className="rr-inline-link" {...link('notes')}>全部手记 <ArrowRight size={14}/></a>
            <a className="rr-inline-link" {...link('works')}>全部造物 <ArrowRight size={14}/></a>
          </div>
        ) : (
          <a className="rr-inline-link" {...link(doc === 'post' ? 'notes' : 'works')}>
            {doc === 'post' ? '全部手记' : '全部造物'} <ArrowRight size={14}/>
          </a>
        )}
      </>}
    </main>
    <footer className="rr-footer">
      <span>空想阁 · LJWen</span><a href={`mailto:${SITE_INFO.email}`}>{SITE_INFO.email}</a>
    </footer>
  </div>;
}
