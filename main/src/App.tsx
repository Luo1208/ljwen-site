import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { CommandPalette } from './components/CommandPalette';
import { MinimalCornerHUD } from './components/MinimalCornerHUD';
import { MonitorOverlayDOM } from './components/MonitorOverlayDOM';
import { StationContextualHUD, type TomorrowSlipState, type WhisperToast } from './components/StationContextualHUD';
import { ThresholdEntry } from './components/ThresholdEntry';

const LazyPaperReader = lazy(() =>
  import('./components/RealPaperReader').then((m) => ({ default: m.RealPaperReader })),
);
import {
  ALL_STATIONS,
  getDailyTomorrowParcel,
  isTomorrowSignedToday,
  markTomorrowSignedToday,
  SITE_INFO,
  type StationId,
} from './data/studyData';
import {
  buildReaderUrl,
  buildStudyReturnUrl,
  parseReaderRoute,
  type ReaderDocKind,
  type ReaderRoute,
  type StudyReturnIntent,
} from './lib/readerBridge';
import { parseReturnIntent, shouldShowNoWebGL2Notice } from './lib/siteNavigation';
import { studySoundscape, type SoundscapeState } from './lib/studySoundscape';
import type {
  DesktopAppId,
  DesktopPreviewSnapshot,
  MonitorPowerState,
} from './scene/monitorCanvas';
import { probeStudyCapability } from './lib/gpuGuard';
import type {
  StudySceneEngine,
  EngineTelemetry,
  MonitorRect,
} from './scene/StudySceneEngine';

const APP_TO_CH: Record<DesktopAppId, number> = {
  now: 0,
  profile: 1,
  works: 2,
  notes: 3,
  cabinet: 4,
};

const NO_WEBGL2_NOTICE = '当前浏览器暂不支持 WebGL2 3D 书房，请继续在纸本档案中阅读。';

function enableRecordSound() {
  if (!studySoundscape.state.enabled && sessionStorage.getItem('study.sound') !== 'off') {
    void studySoundscape.setEnabled(true);
  }
}

function readInitialParams() {
  const dev = import.meta.env.DEV;
  const params = new URLSearchParams(window.location.search);
  const thresholdStill = dev && params.get('thresholdStill') === '1';
  const radio = dev && window.demo.page === 'radio';
  const screenTrial = dev && params.get('screen') === '1';
  const skipGate = (screenTrial || (dev && window.demo.page !== 'room')) && !thresholdStill;
  const rawStation = dev ? (window.demo.station || 'overview') : 'overview';
  const initStation = (
    ALL_STATIONS.includes(rawStation as StationId) ? rawStation : 'overview'
  ) as StationId;
  const initLamp = dev ? (radio ? params.get('lamp') === 'on' : params.get('lamp') !== 'off') : true;
  const initGlasses = dev && params.get('glasses') === '1';
  const initMonitorOn = dev && params.get('monitor') === 'on';
  const initChRaw = dev ? params.get('ch') : null;
  const initCh =
    initChRaw !== null && Number.isInteger(Number(initChRaw))
      ? Math.max(0, Math.min(4, Number(initChRaw)))
      : 0;
  const initBoot = dev && (params.get('boot') === '1' || (screenTrial && !initMonitorOn));
  const initPowerOff = dev && params.get('poweroff') === '1';
  const initBikeSpin = dev && params.get('bikeSpin') === '1';
  const initStats = dev && params.get('stats') === '1';
  const initBounce = dev && params.get('bounce') === '1';
  const initSpell = dev ? (params.get('spell') || '') : '';
  const initLofiConfirm = dev && window.demo.page === 'paper';
  const shoes = dev && window.demo.page === 'shoes';
  const yawRaw = dev ? (params.get('yaw') ?? (shoes ? '1.27' : null)) : null;
  const pitchRaw = dev ? (params.get('pitch') ?? (shoes ? '-.27' : null)) : null;
  const zoomRaw = dev ? (params.get('zoom') ?? (shoes ? '.48' : null)) : null;
  return {
    thresholdStill,
    skipGate,
    initStation,
    initLamp,
    initGlasses,
    initMonitorOn,
    initCh,
    initBoot,
    initPowerOff,
    initBikeSpin,
    initStats,
    initBounce,
    initSpell,
    radio,
    initLofiConfirm,
    initYaw: yawRaw !== null ? Number(yawRaw) : null,
    initPitch: pitchRaw !== null ? Number(pitchRaw) : 0,
    initZoom: zoomRaw !== null ? Number(zoomRaw) : 1.0,
  };
}

export function App({ initialReader }: {
  initialReader?: typeof import('./components/RealPaperReader').RealPaperReader;
}) {
  const RealPaperReader = initialReader ?? LazyPaperReader;
  const init = useRef(readInitialParams()).current;
  const [readerRoute, setReaderRoute] = useState<ReaderRoute>(() => parseReaderRoute());
  const [studyMounted, setStudyMounted] = useState<boolean>(() => !readerRoute.active);
  const [contextLost, setContextLost] = useState(false);
  const [studyNotice, setStudyNotice] = useState<string | null>(() =>
    shouldShowNoWebGL2Notice(readerRoute, window.location.search) ? NO_WEBGL2_NOTICE : null,
  );

  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<StudySceneEngine | null>(null);
  const whisperTimerRef = useRef<number | null>(null);
  // Cross-document Back or /?return=cabinet may recreate the entire study instead of resuming it.
  const pendingReturnRef = useRef<StudyReturnIntent | null>(
    !readerRoute.active
      ? (parseReturnIntent(window.location.pathname, window.location.search) ??
          (history.state?.studyReturn as StudyReturnIntent | undefined) ??
          null)
      : null,
  );

  const [ready, setReady] = useState(false);
  const [thresholdMounted, setThresholdMounted] = useState(
    () => !init.skipGate && !init.thresholdStill && !pendingReturnRef.current,
  );
  const firstSeat = useRef(thresholdMounted && !readerRoute.active);
  const [failed, setFailed] = useState(false);
  const [resumePending, setResumePending] = useState(
    () =>
      init.skipGate &&
      (init.radio
        ? sessionStorage.getItem('study.sound') !== 'off'
        : sessionStorage.getItem('study.sound') === 'on'),
  );
  const [entered, setEntered] = useState(init.skipGate);
  const [lofiConfirmOpen, setLofiConfirmOpen] = useState(init.initLofiConfirm);
  const [cmdkOpen, setCmdkOpen] = useState(false);
  const [loadProgress, setLoadProgress] = useState(0);

  const [station, setStation] = useState<StationId>('overview');
  const [activeCh, setActiveCh] = useState(
    () => (pendingReturnRef.current ? (APP_TO_CH[pendingReturnRef.current.app] ?? init.initCh) : init.initCh),
  );
  const [lampOn, setLampOn] = useState(init.skipGate ? init.initLamp : true);
  const [glassesOn, setGlassesOn] = useState(false);
  const [monitorBrightness, setMonitorBrightness] = useState(1.0);
  const [monitorPower, setMonitorPower] = useState<MonitorPowerState>('off');
  const [monitorOsd, setMonitorOsd] = useState<string | null>(null);
  const [auxExpandSignal, setAuxExpandSignal] = useState(0);

  const [turntablePlaying, setTurntablePlaying] = useState(false);
  const [vinylTrackIdx, setVinylTrackIdx] = useState(0);

  const [returnMonitorApp, setReturnMonitorApp] = useState<DesktopAppId | null>(null);
  const [initialPostSlug, setInitialPostSlug] = useState<string | undefined>(undefined);
  const [initialWorkSlug, setInitialWorkSlug] = useState<string | undefined>(undefined);

  const [whisper, setWhisper] = useState<WhisperToast | null>(null);
  const [tomorrowSlip, setTomorrowSlip] = useState<TomorrowSlipState | null>(null);

  const [monitorRect, setMonitorRect] = useState<MonitorRect>({
    left: 0,
    top: 0,
    width: 0,
    height: 0,
    locked: false,
  });
  const [telemetry, setTelemetry] = useState<EngineTelemetry | null>(null);
  const [soundState, setSoundState] = useState<SoundscapeState>(studySoundscape.state);

  const showWhisper = useCallback((kicker: string, text: string, ms = 4200) => {
    if (whisperTimerRef.current !== null) clearTimeout(whisperTimerRef.current);
    setWhisper({ id: Date.now(), kicker, text });
    whisperTimerRef.current = window.setTimeout(() => setWhisper(null), ms);
  }, []);

  const applyReturnIntentToEngine = useCallback(
    (engine: StudySceneEngine, intent: StudyReturnIntent, cold = false) => {
      const ch = APP_TO_CH[intent.app] ?? 0;
      setEntered(true);
      setThresholdMounted(false);
      setActiveCh(ch);
      if (intent.postSlug) setInitialPostSlug(intent.postSlug);
      if (intent.workSlug) setInitialWorkSlug(intent.workSlug);
      if (cold) {
        setLampOn(intent.lampOn ?? true);
        void engine.setLamp(intent.lampOn ?? true);
        engine.skipGateImmediate();
      }
      if (intent.station === 'monitor') {
        if (engine.getMonitorPower() !== 'on') engine.powerOnMonitorImmediate();
        engine.setActiveChannel(ch);
        if (cold || !mountRef.current?.parentElement?.querySelector('.writing-desk:not([inert])')) engine.focusStation('monitor');
      } else if (cold) {
        engine.returnToOverview(true);
      }
    },
    [],
  );

  // Consume transient /?return=cabinet query cleanly (StrictMode-safe & idempotent).
  useEffect(() => {
    const queryIntent = parseReturnIntent(window.location.pathname, window.location.search);
    if (!queryIntent) return;
    if (readerRoute.active) {
      window.history.replaceState(history.state, '', buildReaderUrl('cabinet'));
    } else {
      window.history.replaceState(
        { ...history.state, studyReturn: queryIntent },
        '',
        buildStudyReturnUrl(),
      );
    }
  }, [readerRoute.active]);

  // Sync browser Back / Forward with ?reading=1 URL state
  useEffect(() => {
    const previous = history.scrollRestoration;
    history.scrollRestoration = 'manual';
    const onPopState = () => {
      const next = parseReaderRoute();
      setReaderRoute(next);
      setStudyNotice(
        shouldShowNoWebGL2Notice(next, window.location.search) ? NO_WEBGL2_NOTICE : null,
      );
      if (!next.active) {
        const stored =
          (history.state?.studyReturn as StudyReturnIntent | undefined) ??
          parseReturnIntent(window.location.pathname, window.location.search);
        if (!studyMounted) {
          if (stored) {
            pendingReturnRef.current = stored;
            setThresholdMounted(false);
            setActiveCh(APP_TO_CH[stored.app] ?? 0);
          }
          setStudyMounted(true);
        } else if (engineRef.current) {
          if (stored && entered) applyReturnIntentToEngine(engineRef.current, stored);
        }
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => {
      history.scrollRestoration = previous;
      window.removeEventListener('popstate', onPopState);
    };
  }, [applyReturnIntentToEngine, studyMounted, entered]);

  useLayoutEffect(() => {
    studySoundscape.setPaperOpen(readerRoute.active);
    engineRef.current?.setReading(readerRoute.active);
    if (!readerRoute.active) {
      delete document.documentElement.dataset.bootMode;
      delete document.documentElement.dataset.bootTheme;
    }
  }, [readerRoute.active, ready]);

  useEffect(() => {
    if (studyMounted) void studySoundscape.loadVinylManifest();
    const unsubState = studySoundscape.subscribe((s) => {
      setSoundState(s);
    });
    const unsubVinyl = studySoundscape.onVinylError(() => {
      const engine = engineRef.current;
      if (engine?.getTurntableState().playing) engine.toggleTurntable();
      showWhisper('黑胶唱机', '这首歌没能播放。再试一次，或换一张唱片。');
    });
    const unsubGust = studySoundscape.onAmbientChimeGust((strength) => {
      engineRef.current?.triggerWindChimeGust(strength);
    });
    const unsubClock = studySoundscape.onAmbientClockChime(() => {
      engineRef.current?.triggerWallClockImpulse();
    });
    return () => {
      unsubState();
      unsubVinyl();
      unsubGust();
      unsubClock();
    };
  }, [showWhisper, studyMounted]);

  useEffect(() => {
    if (!studyMounted) return;
    const el = mountRef.current;
    if (!el) return;

    let cancelled = false;
    let engine: StudySceneEngine | null = null;
    let warmup = 0;

    const interrupt = () => {
      if (document.visibilityState === 'hidden') engine?.cancelWalkieTalkieShow();
    };
    document.addEventListener('visibilitychange', interrupt);

    void import('./scene/StudySceneEngine')
      .then(({ StudySceneEngine: EngineCtor }) => {
        if (cancelled) return;
        const created = new EngineCtor(el, {
          transmissionTime: () => studySoundscape.transmissionTime(),
          onRadioContact: (pan) => studySoundscape.radioContact(pan),
          getAudioMeter: () => studySoundscape.getAudioMeter(),
          isSoundEnabled: () => studySoundscape.state.enabled,
          onContextLost: () => setContextLost(true),
          onContextRestored: () => setContextLost(false),
          onProgress: (ratio) => setLoadProgress(ratio),
          onReady: () => {
            window.demo.ready(created, studySoundscape);
            setReady(true);
            warmup = requestAnimationFrame(() => {
              if (!cancelled && sessionStorage.getItem('study.sound') !== 'off') {
                studySoundscape.prepareAudio();
              }
            });

            if (pendingReturnRef.current) {
              const intent = pendingReturnRef.current;
              pendingReturnRef.current = null;
              applyReturnIntentToEngine(created, intent, true);
              return;
            }

            if (init.thresholdStill) {
              created.setColdThresholdStillPose();
              return;
            }
            if (init.skipGate) {
              void (async () => {
                await created.setLamp(init.initLamp);
                created.skipGateImmediate();
                if (init.initMonitorOn) {
                  created.setActiveChannel(init.initCh);
                  created.powerOnMonitorImmediate();
                }
                if (init.initBoot) created.startMonitorBoot();
                if (init.initPowerOff) {
                  created.setActiveChannel(init.initCh);
                  created.powerOnMonitorImmediate();
                  window.setTimeout(() => created.shutdownMonitor(), 450);
                }
                if (init.initBikeSpin) {
                  window.setTimeout(() => created.triggerBikeSpin(), 240);
                }
                if (init.initStation === 'tomorrow-box') {
                  created.openTomorrowExpress();
                } else if (init.initStation !== 'overview') {
                  created.focusStation(init.initStation);
                } else if (
                  (init.initYaw !== null && Number.isFinite(init.initYaw)) ||
                  init.initPitch !== 0 ||
                  init.initZoom !== 1.0
                ) {
                  created.setOverviewLook(init.initYaw ?? 0, init.initPitch, init.initZoom);
                }
                if (init.initGlasses) {
                  created.setGlasses(true);
                  setGlassesOn(true);
                }
                if (init.initBounce) {
                  window.setTimeout(() => created.triggerBallBounce(), 320);
                }
                if (init.initSpell) {
                  window.setTimeout(
                    () => created.triggerAlphabetSpell(init.initSpell === '1' ? 'REVERIE' : init.initSpell),
                    200,
                  );
                }
              })();
            }
          },
          onStationChange: (next) => {
            setStation(next);
            setWhisper(null);
            if (next === 'overview' || next === 'monitor') {
              setReturnMonitorApp(null);
            }
            if (whisperTimerRef.current !== null) clearTimeout(whisperTimerRef.current);
            if (next !== 'tomorrow-box') {
              setTomorrowSlip(null);
              engineRef.current?.setTomorrowFlapsOpen(false);
            }
            studySoundscape.setWindowClose(next === 'window');
          },
          onMonitorRect: (rect) => setMonitorRect(rect),
          onMonitorDisplayChange: (_mode, bright, power, osdBanner) => {
            setMonitorBrightness(bright);
            setMonitorPower(power);
            setMonitorOsd(osdBanner ?? null);
          },
          onSpatialCamera: (yawRad, st, deckDirection) => {
            studySoundscape.updateSpatialListener(yawRad, st, deckDirection);
          },
          onHover: () => {
            // Felix-restrained: pure cursor + physical 3D reaction
          },
          onTelemetry: (t) => {
            if (import.meta.env.DEV) setTelemetry(t);
          },
          onInteractionEvent: (ev) => {
            switch (ev.type) {
              case 'lamp-toggle':
                setLampOn(Boolean(ev.payload));
                studySoundscape.playFoley('lamp');
                break;
              case 'book-select':
                studySoundscape.playFoley('book');
                break;
              case 'monitor-channel':
              case 'book-open-channel': {
                const ch = Number(ev.payload ?? 1);
                setActiveCh(ch);
                if (ev.type === 'book-open-channel') studySoundscape.playFoley('book');
                break;
              }
              case 'monitor-btn-aux':
                setAuxExpandSignal((n) => n + 1);
                studySoundscape.playFoley('ui-tap');
                break;
              case 'page-turn':
                studySoundscape.playFoley('page');
                break;
              case 'sticky-click':
                studySoundscape.playFoley('page');
                break;
              case 'sticky-toggle':
                studySoundscape.playFoley('pen');
                break;
              case 'sticky-all-done':
                break;
              case 'pin-note':
                studySoundscape.playFoley('page');
                break;
              case 'pin-clue-complete':
                window.demo.cueLeft();
                break;
              case 'folio-copy':
                void window.demo.copy(SITE_INFO.email).then((ok) => {
                  if (engineRef.current !== created || !created.finishFolioCopy(ok)) return;
                  if (ok) studySoundscape.playFoley('pen');
                  showWhisper(
                    '写信给我',
                    (ok ? '已复制 ' : '未能复制，请手动抄下：') + SITE_INFO.email,
                    ok ? 2200 : 5100,
                  );
                });
                break;
              case 'folio-github':
                window.open(SITE_INFO.github, '_blank', 'noopener,noreferrer');
                studySoundscape.playFoley('page');
                break;
              case 'host-toggle':
                studySoundscape.playFoley('toggle');
                break;
              case 'host-knob':
                studySoundscape.playFoley('knob');
                break;
              case 'mate-wiggle':
                studySoundscape.playFoley('mate');
                break;
              case 'glasses-toggle':
                setGlassesOn(Boolean(ev.payload));
                studySoundscape.playFoley('glasses');
                break;
              case 'turntable-toggle': {
                const playing = Boolean(ev.payload);
                if (playing) enableRecordSound();
                setTurntablePlaying(playing);
                studySoundscape.setVinylPlaying(playing);
                studySoundscape.playFoley('knob');
                break;
              }
              case 'vinyl-console':
              case 'vinyl-track':
              case 'vinyl-entry': {
                const entry = ev.type === 'vinyl-entry';
                if (!entry) enableRecordSound();
                const idx = Number(ev.payload) || 0;
                setVinylTrackIdx(idx);
                setTurntablePlaying(true);
                studySoundscape.setVinylPlaying(true, idx, entry);
                // The lamp already supplies the mechanical click on entry.
                if (ev.type === 'vinyl-track') studySoundscape.playFoley('click');
                if (ev.type === 'vinyl-console') {
                  studySoundscape.playFoley('vinyl-sleeve');
                  const t = studySoundscape.state.tracks[idx];
                  if (t) showWhisper('黑胶唱片架', `${t.side} · ${t.zhTitle ?? t.title}`, 2600);
                }
                break;
              }
              case 'monitor-boot':
                studySoundscape.playFoley('relay');
                break;
              case 'monitor-shutdown':
                studySoundscape.playFoley('monitor-off');
                break;
              case 'monitor-btn':
                studySoundscape.playFoley('monitor-btn');
                break;
              case 'monitor-dial':
                studySoundscape.playFoley('knob');
                break;
              case 'tomorrow-flaps':
                studySoundscape.playFoley('cardboard');
                break;
              case 'tomorrow-box': {
                const parcel = getDailyTomorrowParcel();
                const signed = isTomorrowSignedToday(parcel.todayKey);
                setTomorrowSlip({
                  open: true,
                  signed,
                  justStamped: false,
                  tomorrowDisplay: parcel.tomorrow.display,
                  tomorrowWeekday: parcel.tomorrow.weekday,
                  parcelNo: parcel.parcelNo,
                  message: parcel.message,
                });
                break;
              }
              case 'cat-pet': {
                const stage = Number(ev.payload) || 1;
                if (stage === 1) studySoundscape.playFoley('cat-chirp');
                else if (stage === 2) studySoundscape.playFoley('cat-shift');
                else studySoundscape.playFoley('cat-settle');
                break;
              }
              case 'walkie-talkie': {
                const mode = String(ev.payload || 'day');
                if (mode === 'stop') {
                  studySoundscape.stopWalkieTransmission();
                } else {
                  const isNight = mode === 'night';
                  void studySoundscape.startWalkieTransmission(isNight).then((ok) => {
                    if (!ok && engineRef.current === created) {
                      showWhisper('四号台', '未收到信号，再按一次重试。', 2300);
                    }
                  });
                }
                break;
              }
              case 'bike-spin':
                studySoundscape.playFoley('freehub');
                break;
              case 'ball-roll':
                studySoundscape.playFoley('ball');
                break;
              case 'ball-bounce':
                studySoundscape.playBallBounce(Number(ev.payload) || 0.85);
                break;
              case 'shoe-tap':
                studySoundscape.playFoley('shoe');
                break;
              case 'trophy-spin':
                studySoundscape.playFoley('metal');
                break;
              case 'keyboard-tap':
                studySoundscape.playFoley('key');
                break;
              case 'sky-candle':
                studySoundscape.playFoley('click');
                break;
              case 'demogorgon':
                // V14 #7: Demogorgon statue click is STRICTLY SILENT (visual crimson ember breath only!)
                break;
              case 'starry-whisper':
                studySoundscape.playFoley('page');
                showWhisper('梵高 · 1889', '星月夜 · Saint-Rémy-de-Provence', 3000);
                break;
              case 'clock-chime':
                studySoundscape.playFoley(ev.payload === 'gong' ? 'clock-gong' : 'clock-chime');
                break;
              case 'chime-brush':
                studySoundscape.playFoley('chime-brush');
                break;
              case 'fairy-click':
                studySoundscape.playFoley('fairy-click');
                break;
              case 'alphabet-spell':
                studySoundscape.playFoley('fairy-click');
                break;
              default:
                studySoundscape.playFoley('click');
                break;
            }
          },
        });

        engine = created;
        engineRef.current = created;
        return created.init();
      })
      .catch((err) => {
        if (cancelled) return;
        console.error('书房加载失败', err);
        setFailed(true);
        setThresholdMounted(true);
        setEntered(false);
      });

    return () => {
      cancelled = true;
      cancelAnimationFrame(warmup);
      document.removeEventListener('visibilitychange', interrupt);
      studySoundscape.stopWalkieTransmission();
      engine?.dispose();
      if (engineRef.current === engine) engineRef.current = null;
    };
  }, [applyReturnIntentToEngine, init, showWhisper, studyMounted]);

  useEffect(() => {
    if (ready) engineRef.current?.setVinylTracks(soundState.tracks);
  }, [ready, soundState.tracks]);

  useEffect(() => {
    if (!resumePending || !ready || !entered || readerRoute.active) return;
    const restore = (event: Event) => {
      if (event instanceof KeyboardEvent && (event.key === 'Tab' || event.key === 'Control')) return;
      const explicit = event.target instanceof Element && event.target.closest('.hud-capsule[aria-pressed]');
      if (!explicit && !studySoundscape.state.enabled) void studySoundscape.setEnabled(true);
      setResumePending(false);
      clear();
    };
    function clear() {
      window.removeEventListener('pointerdown', restore);
      window.removeEventListener('keydown', restore);
    }
    window.addEventListener('pointerdown', restore);
    window.addEventListener('keydown', restore);
    return clear;
  }, [resumePending, ready, entered, readerRoute.active]);

  const handleOpenRealReader = useCallback(
    (doc: ReaderDocKind, slug?: string, returnApp?: DesktopAppId) => {
      engineRef.current?.cancelWalkieTalkieShow();
      setLofiConfirmOpen(false);
      setCmdkOpen(false);
      const intent: StudyReturnIntent = {
        lampOn,
        station: returnApp || station === 'monitor' ? 'monitor' : 'overview',
        app: returnApp ?? (['now', 'profile', 'works', 'notes', 'cabinet'] as const)[activeCh] ?? 'now',
        postSlug: doc === 'post' ? slug : undefined,
        workSlug: doc === 'work' ? slug : undefined,
      };
      window.history.replaceState({ ...history.state, studyReturn: intent }, '');
      const nextUrl = buildReaderUrl(doc, slug);
      window.history.pushState({ deskDepth: entered ? 1 : 0 }, '', nextUrl);
      setStudyNotice(null);
      setReaderRoute({ active: true, doc, slug });
    },
    [activeCh, station, entered, lampOn],
  );

  const handleReaderNavigate = useCallback((doc: ReaderDocKind, slug?: string) => {
    const nextUrl = buildReaderUrl(doc, slug);
    const depth = history.state?.deskDepth;
    window.history.pushState(depth ? { deskDepth: depth + 1 } : null, '', nextUrl);
    setStudyNotice(null);
    setReaderRoute({ active: true, doc, slug });
  }, []);

  const handleReturnFromReader = useCallback(
    (target?: { app: DesktopAppId; postSlug?: string; workSlug?: string }) => {
      if (history.state?.deskDepth) {
        history.go(-history.state.deskDepth);
        return;
      }
      const intent: StudyReturnIntent = target
        ? {
            station: 'monitor',
            app: target.app,
            postSlug: target.postSlug,
            workSlug: target.workSlug,
          }
        : { station: 'monitor', app: 'now' };

      const cap = probeStudyCapability();
      if (!cap.supported) {
        setStudyNotice(NO_WEBGL2_NOTICE);
        return;
      }
      setStudyNotice(null);

      const returnUrl = buildStudyReturnUrl(!cap.autoStudy);
      window.history.pushState({ studyReturn: intent }, '', returnUrl);
      setReaderRoute({ active: false, doc: 'home' });

      if (!studyMounted) {
        pendingReturnRef.current = intent;
        setEntered(true);
        setThresholdMounted(false);
        setStudyMounted(true);
        return;
      }

      if (engineRef.current) {
        applyReturnIntentToEngine(engineRef.current, intent, !entered);
      } else {
        pendingReturnRef.current = intent;
      }
    },
    [applyReturnIntentToEngine, studyMounted, entered],
  );

  const handleStartEnter = useCallback((wantSound: boolean) => {
    const engine = engineRef.current;
    if (!engine) return;
    const opening = firstSeat.current;
    firstSeat.current = false;
    setEntered(true);
    setLampOn(true);
    sessionStorage.setItem('study.sound', wantSound ? 'on' : 'off');
    engine.beginThresholdTear();
    void studySoundscape.unsealThresholdEntry(wantSound);
    // Start in the same gesture as the light, never from a lamp change or a return.
    if (opening && wantSound && studySoundscape.state.enabled) {
      const { tracks } = studySoundscape.state;
      const pool = tracks.filter(t => t.audioUrl && ['things-you-said', 'daylight', 'call-of-silence'].includes(t.id));
      if (pool.length) {
        const track = pool[Math.floor(Math.random() * pool.length)];
        engine.selectAndPlayVinyl(tracks.indexOf(track), 'vinyl-entry');
      }
    }
  }, []);

  const handleCompleteEnter = useCallback(() => {
    setThresholdMounted(false);
  }, []);

  const handleReplayThreshold = useCallback(() => {
    firstSeat.current = false;
    void studySoundscape.setEnabled(false);
    setResumePending(false);
    engineRef.current?.setGlasses(false);
    setGlassesOn(false);
    studySoundscape.setWindowClose(false);
    setStation('overview');
    setLofiConfirmOpen(false);
    engineRef.current?.setColdThresholdStillPose();
    setEntered(false);
    setThresholdMounted(true);
  }, []);

  const handleSelectStation = useCallback((s: StationId) => {
    setReturnMonitorApp(null);
    if (s === 'overview') {
      engineRef.current?.returnToOverview(false);
    } else if (s === 'tomorrow-box') {
      engineRef.current?.openTomorrowExpress();
    } else {
      engineRef.current?.focusStation(s);
    }
    studySoundscape.playFoley('click');
  }, []);

  const handleOpenPostcard = useCallback(() => {
    setReturnMonitorApp('profile');
    engineRef.current?.focusStation('folio');
    studySoundscape.playFoley('click');
  }, []);

  const handleBackFromStation = useCallback(() => {
    if (returnMonitorApp && station !== 'monitor' && station !== 'overview') {
      const ch = APP_TO_CH[returnMonitorApp] ?? 0;
      setReturnMonitorApp(null);
      setActiveCh(ch);
      engineRef.current?.setActiveChannel(ch);
      engineRef.current?.focusStation('monitor');
      studySoundscape.playFoley('click');
      return;
    }
    handleSelectStation('overview');
  }, [handleSelectStation, returnMonitorApp, station]);

  const handleSelectChannel = useCallback((ch: number) => {
    setActiveCh(ch);
    engineRef.current?.setActiveChannel(ch);
    studySoundscape.playFoley('click');
  }, []);

  const handleSelectNavChannel = useCallback((ch: number) => {
    setReturnMonitorApp(null);
    setActiveCh(ch);
    engineRef.current?.setActiveChannel(ch);
    engineRef.current?.focusStation('monitor');
    studySoundscape.playFoley('click');
  }, []);

  const handleToggleLamp = useCallback(() => {
    engineRef.current?.toggleLamp();
  }, []);

  const handleToggleGlasses = useCallback(() => {
    engineRef.current?.toggleGlasses();
  }, []);

  const handleTurnPage = useCallback((dir: -1 | 1) => {
    engineRef.current?.turnJournalPage(dir);
  }, []);

  const handleToggleTurntable = useCallback(() => {
    engineRef.current?.toggleTurntable();
  }, []);

  const handleSelectVinylTrack = useCallback((idx: number) => {
    engineRef.current?.selectAndPlayVinyl(idx);
  }, []);

  const handleDesktopSnapshotChange = useCallback((snap: DesktopPreviewSnapshot) => {
    engineRef.current?.setDesktopSnapshot(snap);
  }, []);

  const handleSignTomorrow = useCallback(() => {
    const parcel = getDailyTomorrowParcel();
    if (tomorrowSlip?.parcelNo !== parcel.parcelNo) {
      engineRef.current?.triggerTomorrowBox();
      return;
    }
    markTomorrowSignedToday(parcel.todayKey);
    studySoundscape.playFoley('stamp');
    engineRef.current?.setTomorrowSigned(true);
    setTomorrowSlip((prev) => (prev ? { ...prev, signed: true, justStamped: true } : prev));
  }, [tomorrowSlip]);

  const handleCloseTomorrow = useCallback(() => {
    setTomorrowSlip(null);
    engineRef.current?.setTomorrowFlapsOpen(false);
  }, []);

  useEffect(() => {
    if (lofiConfirmOpen || readerRoute.active || cmdkOpen) engineRef.current?.cancelWalkieTalkieShow();
  }, [lofiConfirmOpen, readerRoute.active, cmdkOpen]);

  // Strict Layered Keyboard Input Arbitration Stack
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (readerRoute.active || e.isComposing || e.defaultPrevented) return;

      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        return;
      }

      if (tomorrowSlip?.open && e.key !== 'Escape') return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (entered && ready && !lofiConfirmOpen) setCmdkOpen((v) => !v);
        return;
      }

      if (cmdkOpen) return;

      if (lofiConfirmOpen) {
        if (e.key === 'Escape') {
          e.preventDefault();
          setLofiConfirmOpen(false);
        }
        return;
      }
      if (!entered || !ready) return;

      if (e.code === 'Space' && monitorPower === 'booting' && target === document.body) {
        e.preventDefault();
        engineRef.current?.skipMonitorBoot();
        return;
      }

      if (e.key === 'Escape') {
        e.preventDefault();
        if (tomorrowSlip?.open) {
          handleCloseTomorrow();
          return;
        }
        if (engineRef.current?.cancelWalkieTalkieShow()) return;
        if (returnMonitorApp && station !== 'monitor' && station !== 'overview') {
          handleBackFromStation();
          return;
        }
        if (station !== 'overview') engineRef.current?.returnToOverview(false);
        else if (glassesOn) engineRef.current?.toggleGlasses();
        return;
      }

      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      if ((station === 'runners' || station === 'bib') && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
        e.preventDefault();
        engineRef.current?.stepCabinet(e.key === 'ArrowLeft' ? -1 : 1);
        return;
      }
      if (target === document.body && station === 'host') {
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
          e.preventDefault();
          engineRef.current?.stepHostKnob(e.key === 'ArrowLeft' ? -1 : 1);
          return;
        }
        if (/^[123]$/.test(e.key)) {
          e.preventDefault();
          engineRef.current?.flipHostToggle(Number(e.key) - 1);
          return;
        }
      }
      if (target === document.body && station === 'journal' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
        e.preventDefault();
        handleTurnPage(e.key === 'ArrowLeft' ? -1 : 1);
        return;
      }
      if (e.key === 'Enter' && station === 'bench' && target === document.body) window.demo.water();
      else if (e.code === 'Space' && station === 'turntable' && target === document.body) {
        e.preventDefault();
        handleToggleTurntable();
      } else if (e.key.length === 1 && (target === document.body || target?.matches('.threshold-entry.is-entering'))) {
        engineRef.current?.triggerKeyboardTap(e.code);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    readerRoute.active,
    entered,
    ready,
    cmdkOpen,
    lofiConfirmOpen,
    glassesOn,
    station,
    monitorPower,
    returnMonitorApp,
    handleBackFromStation,
    handleTurnPage,
    handleToggleTurntable,
    tomorrowSlip,
    handleCloseTomorrow,
  ]);

  return (
    <>
      {readerRoute.active && (
        <Suspense fallback={<div className="real-reader-root" aria-busy="true" />}>
          <RealPaperReader
            route={readerRoute}
            soundOn={soundState.enabled}
            studyNotice={studyNotice}
            onToggleSound={entered && ready ? () => studySoundscape.toggle() : undefined}
            onNavigate={handleReaderNavigate}
            onEnterStudy={handleReturnFromReader}
          />
        </Suspense>
      )}

      {studyMounted && (
        <div
          className="study-root"
          style={readerRoute.active ? { display: 'none' } : undefined}
          aria-hidden={readerRoute.active}
        >
          <div ref={mountRef} className="study-canvas-host" />
          {contextLost && (
            <div className="study-recovery-backdrop" role="alertdialog" aria-modal="true" aria-label="图形上下文中断">
              <div className="lofi-confirm-popover study-recovery-card">
                <div className="lofi-confirm-title">画布暂歇</div>
                <p className="lofi-confirm-desc">浏览器回收了 3D 图形上下文，正在尝试恢复；你也可以刷新重连，或先转到纸本档案阅读。</p>
                <div className="lofi-confirm-actions">
                  <button type="button" className="lofi-confirm-stay" onClick={() => location.reload()}>刷新重连</button>
                  <button type="button" className="lofi-confirm-go" onClick={() => { setContextLost(false); handleOpenRealReader('home'); }}>改看纸本</button>
                </div>
              </div>
            </div>
          )}
          {thresholdMounted && (
            <ThresholdEntry
              ready={ready}
              blocked={readerRoute.active}
              failed={failed}
              progress={loadProgress}
              onStartEnter={handleStartEnter}
              onCompleteEnter={handleCompleteEnter}
              onOpenLofi={() => handleOpenRealReader('home')}
            />
          )}

          {ready && (
            <div className="room-interface" inert={!entered} aria-hidden={!entered}>
              <MonitorOverlayDOM
                rect={monitorRect}
                lampOn={lampOn}
                activeCh={activeCh}
                reading={readerRoute.active}
                brightness={monitorBrightness}
                powerState={monitorPower}
                osdBanner={monitorOsd}
                vinylPlaying={turntablePlaying}
                soundOn={soundState.enabled}
                onEnableSound={() => studySoundscape.toggle()}
                vinylTrackIdx={vinylTrackIdx}
                vinylTracks={soundState.tracks}
                auxExpandSignal={auxExpandSignal}
                initialPostSlug={initialPostSlug}
                initialWorkSlug={initialWorkSlug}
                onSelectCh={handleSelectChannel}
                onPowerOff={() => engineRef.current?.shutdownMonitor()}
                onRestart={() => engineRef.current?.restartMonitor()}
                onToggleVinyl={() => turntablePlaying ? handleToggleTurntable() : handleSelectVinylTrack(vinylTrackIdx)}
                onSelectVinylTrack={handleSelectVinylTrack}
                onOpenRealReader={handleOpenRealReader}
                onOpenPostcard={handleOpenPostcard}
                onDesktopSnapshotChange={handleDesktopSnapshotChange}
              />

              <StationContextualHUD
                whisper={whisper}
                tomorrowSlip={tomorrowSlip}
                onSignTomorrow={handleSignTomorrow}
                onCloseTomorrow={handleCloseTomorrow}
              />

              <MinimalCornerHUD
                station={station}
                activeCh={activeCh}
                glassesOn={glassesOn}
                soundOn={soundState.enabled}
                resumePending={resumePending}
                lofiConfirmOpen={lofiConfirmOpen}
                returnToMonitor={Boolean(returnMonitorApp && station !== 'monitor' && station !== 'overview')}
                rainBytes={soundState.rainBytes}
                audioFilterHz={soundState.filterHz}
                telemetry={telemetry}
                showTelemetry={init.initStats}
                onSelectNavChannel={handleSelectNavChannel}
                onResetHome={() => {
                  setReturnMonitorApp(null);
                  engineRef.current?.returnToOverview(true);
                  studySoundscape.playFoley('click');
                }}
                onReturnOverview={handleBackFromStation}
                onStepCabinet={dir => engineRef.current?.stepCabinet(dir)}
                onTakeOffGlasses={handleToggleGlasses}
                onToggleSound={() => studySoundscape.toggle()}
                onRequestLofiConfirm={() => setLofiConfirmOpen(true)}
                onCancelLofiConfirm={() => setLofiConfirmOpen(false)}
                onConfirmOpenLofi={() => handleOpenRealReader('home')}
              />

              <CommandPalette
                open={cmdkOpen}
                lampOn={lampOn}
                glassesOn={glassesOn}
                onClose={() => setCmdkOpen(false)}
                onSelectStation={handleSelectStation}
                onToggleLamp={handleToggleLamp}
                onToggleGlasses={handleToggleGlasses}
                onReplayThreshold={handleReplayThreshold}
                onOpenLofi={() => setLofiConfirmOpen(true)}
              />
            </div>
          )}
        </div>
      )}
    </>
  );
}
