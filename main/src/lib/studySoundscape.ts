import { beijingDate } from './beijing';
import { distantThunder } from './distantThunder';
import { wallMix } from '../study/wall.js';
import { DEFAULT_VINYL_TRACKS, type StationId, type VinylTrackManifestItem } from '../data/studyData';
import score from '../data/radioScore.json';
import { answerAt } from '../data/radioEnding';

export interface SoundscapeState {
  enabled: boolean;
  rainLoaded: boolean;
  rainBytes: number;
  windowClose: boolean;
  filterHz: number;
  vinylPlaying: boolean;
  trackIdx: number;
  tracks: readonly VinylTrackManifestItem[];
  walkieActive: boolean;
}

export type FoleyKind =
  | 'lamp'
  | 'page'
  | 'book'
  | 'mate'
  | 'glasses'
  | 'click'
  | 'relay'
  | 'toggle'
  | 'knob'
  | 'pen'
  | 'shoe'
  | 'metal'
  | 'freehub'
  | 'ball'
  | 'radio'
  | 'key'
  | 'cat-chirp'
  | 'cat-shift'
  | 'cat-settle'
  | 'vinyl-sleeve'
  | 'cardboard'
  | 'chime-soft'
  | 'chime-brush'
  | 'clock-chime'
  | 'clock-gong'
  | 'fairy-click'
  | 'monitor-off'
  | 'monitor-btn'
  | 'ui-tap'
  | 'stamp';

// Ride whole musical phrases, never individual notes or the level of the rain.
// Media time also follows buffering, seeks, tab suspension and the loop seam.
function recordGain(track: VinylTrackManifestItem, seconds: number): number {
  const points = track.rideDb;
  let db = track.trimDb ?? 0;
  if (points?.length) {
    let [from, level] = points[0];
    for (let i = 1; i < points.length; i++) {
      const [to, target] = points[i];
      if (seconds < to) {
        level += (target - level) * Math.max(0, (seconds - from) / (to - from));
        break;
      }
      from = to;
      level = target;
    }
    db += level;
  }
  return 10 ** (db / 20);
}

class StudySoundscapeEngine {
  private originalBed: GainNode | null = null;
  private tickTimer: number | null = null;
  private nextTick: AudioScheduledSourceNode[] = [];
  private ctx: AudioContext | null = null;
  private limiter: DynamicsCompressorNode | null = null;
  private speaker: GainNode | null = null;
  private outputHolds = 0;
  private analyser: AnalyserNode | null = null;
  private analyserBins = new Float32Array(1024);
  private waveform = new Float32Array(2048);
  private masterGain: GainNode | null = null;

  // Window outdoor bus (rain + night city + wind chime + thunder)
  private rainGain: GainNode | null = null;
  private rainSwellGain: GainNode | null = null;
  private chimeRainDuckGain: GainNode | null = null;
  private windowLpf: BiquadFilterNode | null = null;
  private windowShelf: BiquadFilterNode | null = null;
  private windowPanner: StereoPannerNode | null = null;

  // Right-wall Antique Regulator Clock bus
  private clockBusGain: GainNode | null = null;
  private clockPanner: StereoPannerNode | null = null;

  // A separate duck bus keeps the listener's track and gain changes intact.
  private walkieBusGain: GainNode | null = null;
  private walkieSource: AudioBufferSourceNode | null = null;
  private returnContact: AudioBufferSourceNode | null = null;
  private roomBus: GainNode | null = null;
  private tickGate: GainNode | null = null;
  private radioGeneration = 0;
  private wallHit: ((pan: number) => void) | null = null;
  private wallStop: (() => void) | null = null;
  private radioClock: (() => number) | null = null;

  private rainSource: AudioBufferSourceNode | null = null;
  private rainBuffer: AudioBuffer | null = null;
  private rainLoadingPromise: Promise<void> | null = null;

  private citySource: AudioBufferSourceNode | null = null;
  private cityBuffer: AudioBuffer | null = null;
  private cityLoadingPromise: Promise<void> | null = null;

  private glassPatterTimer: number | null = null;
  private rainSwellTimer: number | null = null;
  private thunderTimer: number | null = null;
  private windChimeTimer: number | null = null;
  private clockAutoChimeTimer: number | null = null;
  private lastQuarter = -1;
  private lastAmbientCueMs = -Infinity;
  private lastManualCueMs = -Infinity;
  private pageHidden = false;
  private paperOpen = false;
  private currentStation: StationId = 'overview';
  private chimeGustListeners = new Set<(strength: number) => void>();
  private clockChimeListeners = new Set<(kind: 'chime' | 'gong') => void>();
  private visBound = false;

  private foleyBuffers = new Map<string, AudioBuffer>();
  private foleyPending = new Map<string, Promise<AudioBuffer | null>>();
  private foleyStage = 0; // Staggered lazy decoding: 0=none, 1=core ticks, 2=all foley

  // Unified Web Audio vinyl bus
  private vinylGain: GainNode | null = null;
  private vinylPresence: GainNode | null = null;
  private vinylClockDuck: GainNode | null = null;
  private vinylMeter: AnalyserNode | null = null;
  private vinylSamples = new Float32Array(16384);
  private vinylPanner: StereoPannerNode | null = null;
  private vinylWarmLow: BiquadFilterNode | null = null;
  private vinylWarmHigh: BiquadFilterNode | null = null;
  private vinylTimer: number | null = null;
  private vinylSource: MediaElementAudioSourceNode | null = null;
  private vinylErrorListeners = new Set<() => void>();
  private vinylPlaybackToken = 0;
  private vinylStep = 0;

  private lastKeyFoleyMs = 0;
  private manifestLoaded = false;

  public state: SoundscapeState = {
    enabled: false,
    rainLoaded: false,
    rainBytes: 0,
    windowClose: false,
    filterHz: 1750,
    vinylPlaying: false,
    trackIdx: 0,
    tracks: DEFAULT_VINYL_TRACKS,
    walkieActive: false,
  };

  private listeners = new Set<(s: SoundscapeState) => void>();

  public subscribe(fn: (s: SoundscapeState) => void): () => void {
    this.listeners.add(fn);
    fn({ ...this.state });
    return () => this.listeners.delete(fn);
  }

  public onAmbientChimeGust(fn: (strength: number) => void): () => void {
    this.chimeGustListeners.add(fn);
    return () => this.chimeGustListeners.delete(fn);
  }

  public onVinylError(fn: () => void): () => void {
    this.vinylErrorListeners.add(fn);
    return () => this.vinylErrorListeners.delete(fn);
  }

  public onAmbientClockChime(fn: (kind: 'chime' | 'gong') => void): () => void {
    this.clockChimeListeners.add(fn);
    return () => this.clockChimeListeners.delete(fn);
  }

  public setPaperOpen(open: boolean): void {
    this.paperOpen = open;
    this.updateRecordPresence();
    this.syncAmbientChimes();
  }

  // The room is the reference. Only move the record forward for a close listen.
  private get recordLevel(): number {
    if (this.reading) return .145;
    return this.currentStation === 'turntable' ? .23 : .18;
  }

  private updateRecordPresence(): void {
    if (this.ctx) this.vinylPresence?.gain.setTargetAtTime(this.recordLevel, this.ctx.currentTime, .32);
  }

  public updateSpatialListener(cameraYawRad: number, station: StationId, deckDirection: number): void {
    const changed = station !== this.currentStation;
    this.currentStation = station;
    if (changed) {
      this.updateRecordPresence();
      this.syncAmbientChimes();
    }
    if (!this.ctx || !this.windowPanner || !this.clockPanner || !this.clockBusGain) return;
    const now = this.ctx.currentTime;
    const winPan = Math.max(-0.54, Math.min(0.54, Math.sin(cameraYawRad) * 0.48));
    const clockPan =
      station === 'wall-clock'
        ? 0.0
        : Math.max(-0.56, Math.min(0.56, Math.cos(cameraYawRad) * 0.36));
    this.windowPanner.pan.setTargetAtTime(winPan, now, 0.14);
    this.clockPanner.pan.setTargetAtTime(clockPan, now, 0.14);
    this.vinylPanner?.pan.setTargetAtTime(deckDirection * .42, now, .18);

    const clockPresence =
      station === 'wall-clock'
        ? 1.48
        : station === 'starry-night' || station === 'photo-huashan' || station === 'tomorrow-box'
          ? 1.24
          : station === 'window'
            ? 0.68
            : 1.05;
    this.clockBusGain.gain.setTargetAtTime(clockPresence, now, 0.22);
  }

  private bindVisibilityHygiene(): void {
    if (this.visBound || typeof document === 'undefined') return;
    this.visBound = true;
    this.pageHidden = document.visibilityState === 'hidden';
    document.addEventListener('visibilitychange', this.onVisibilityChange);
  }

  private onVisibilityChange = (): void => {
    this.pageHidden = document.visibilityState === 'hidden';
    if (this.pageHidden) this.stopWalkieTransmission();
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    if (this.pageHidden) {
      this.stopAmbientSchedulers();
      if (this.state.enabled) {
        this.pauseVinylPlayback();
        this.masterGain.gain.setTargetAtTime(0.0, now, 0.12);
      }
    } else if (this.state.enabled) {
      this.ensureContext();
      this.masterGain.gain.setTargetAtTime(0.88, now, 0.25);
      if (this.state.vinylPlaying) this.startVinylPlayback();
      this.startAmbientSchedulers();
    }
  };

  private emit(): void {
    const snap = { ...this.state };
    this.listeners.forEach((fn) => fn(snap));
  }

  public async loadVinylManifest(): Promise<void> {
    if (this.manifestLoaded) return;
    this.manifestLoaded = true;
    try {
      const res = await fetch('/audio/vinyl/tracks.json');
      if (!res.ok) return;
      const json = (await res.json()) as { version: number; tracks?: VinylTrackManifestItem[] };
      if (json.version === 2 && Array.isArray(json.tracks) && json.tracks.length > 0 && !this.state.vinylPlaying) {
        this.state.tracks = json.tracks;
        this.emit();
      }
    } catch {
      // Keep built-in defaults
    }
  }

  public prepareAudio(activate = false): void {
    try {
      if (!this.ensureContext(activate)) return;
      // Decode ahead of entry. Even a muted source can trigger autoplay blocking.
      void this.ensureRainAndCityLoaded();
    } catch (error) {
      console.warn('声景初始化失败', error);
    }
  }

  private ensureContext(activate = true): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      try {
        this.ctx = new AC();
      } catch (error) {
        console.warn('声景设备不可用', error);
        return null;
      }
      this.ctx.onstatechange = () => {
        if (this.ctx?.state === 'running' && this.state.enabled) this.startAmbientSchedulers();
        else this.stopAmbientSchedulers();
      };

      // Shared output limiter.
      this.limiter = this.ctx.createDynamicsCompressor();
      this.limiter.threshold.value = -4.5;
      this.limiter.knee.value = 6.0;
      this.limiter.ratio.value = 9.0;
      this.limiter.attack.value = 0.004;
      this.limiter.release.value = 0.14;
      this.speaker = this.ctx.createGain();
      this.speaker.gain.value = this.outputHolds ? 0 : 1;
      this.limiter.connect(this.speaker).connect(this.ctx.destination);

      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = this.waveform.length;
      this.analyser.smoothingTimeConstant = .42;
      this.speaker.connect(this.analyser);

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.0;
      this.masterGain.connect(this.limiter);
      this.roomBus = this.ctx.createGain();
      this.roomBus.connect(this.masterGain);

      // Double-glazed French window acoustic filter chain
      this.windowLpf = this.ctx.createBiquadFilter();
      this.windowLpf.type = 'lowpass';
      this.windowLpf.frequency.value = this.state.filterHz;
      this.windowLpf.Q.value = 0.65;

      this.windowShelf = this.ctx.createBiquadFilter();
      this.windowShelf.type = 'lowshelf';
      this.windowShelf.frequency.value = 180;
      this.windowShelf.gain.value = this.state.windowClose ? 0 : -2.8;

      this.rainGain = this.ctx.createGain();
      this.rainGain.gain.value = this.state.windowClose ? .37 : .27;

      this.rainSwellGain = this.ctx.createGain();
      this.rainSwellGain.gain.value = 1.0;

      this.chimeRainDuckGain = this.ctx.createGain();
      this.chimeRainDuckGain.gain.value = 1.0;

      this.windowPanner = this.ctx.createStereoPanner();
      this.windowPanner.pan.value = 0.0;

      this.windowLpf.connect(this.windowShelf);
      this.windowShelf.connect(this.rainGain);
      this.rainGain.connect(this.rainSwellGain);
      this.rainSwellGain.connect(this.chimeRainDuckGain);
      this.chimeRainDuckGain.connect(this.windowPanner);
      this.windowPanner.connect(this.roomBus);

      // Split the composite recording: low room resonance stays at the listener,
      // traffic follows the window independently of rain level.
      this.originalBed = this.ctx.createGain();
      this.originalBed.gain.value = this.state.windowClose ? .44 : .36;
      this.originalBed.connect(this.windowLpf);

      // Layer 3: Dedicated spatial right-wall Antique Regulator Clock bus
      this.clockBusGain = this.ctx.createGain();
      this.clockBusGain.gain.value = 1.05;

      this.clockPanner = this.ctx.createStereoPanner();
      this.clockPanner.pan.value = 0.32;

      this.clockBusGain.connect(this.clockPanner);
      this.clockPanner.connect(this.roomBus);
      this.tickGate = this.ctx.createGain();
      this.tickGate.connect(this.clockBusGain);

      // Receiver bypasses the room attenuation.
      this.walkieBusGain = this.ctx.createGain();
      this.walkieBusGain.gain.value = 0.86;
      this.walkieBusGain.connect(this.masterGain);

      this.bindVisibilityHygiene();

      // Warm analog vinyl EQ chain
      this.vinylWarmLow = this.ctx.createBiquadFilter();
      this.vinylWarmLow.type = 'lowshelf';
      this.vinylWarmLow.frequency.value = 150;
      this.vinylWarmLow.gain.value = 2.0;

      this.vinylWarmHigh = this.ctx.createBiquadFilter();
      this.vinylWarmHigh.type = 'highshelf';
      this.vinylWarmHigh.frequency.value = 4800;
      this.vinylWarmHigh.gain.value = -2.0;

      this.vinylGain = this.ctx.createGain();
      this.vinylGain.gain.value = 0.0;
      this.vinylPresence = this.ctx.createGain();
      this.vinylPresence.gain.value = this.recordLevel;
      this.vinylClockDuck = this.ctx.createGain();
      this.vinylMeter = this.ctx.createAnalyser();
      this.vinylMeter.fftSize = this.vinylSamples.length;
      this.vinylPresence.connect(this.vinylMeter);
      this.vinylPanner = this.ctx.createStereoPanner();

      this.vinylWarmLow.connect(this.vinylWarmHigh);
      this.vinylWarmHigh.connect(this.vinylGain);
      this.vinylGain.connect(this.vinylPresence);
      this.vinylPresence.connect(this.vinylClockDuck).connect(this.vinylPanner);
      this.vinylPanner.connect(this.roomBus);
    }
    if (activate && !this.pageHidden && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {
        if (this.state.enabled && this.ctx?.state !== 'running') void this.setEnabled(false);
      });
    }
    return this.ctx;
  }

  private get reading(): boolean {
    return this.paperOpen || ['journal', 'books', 'monitor', 'sticky', 'tomorrow-box'].includes(this.currentStation);
  }

  private async decodeFoleyList(entries: [string, string][]): Promise<void> {
    for (const [key, url] of entries) {
      if (this.foleyBuffers.has(key)) continue;
      await this.ensureSingleFoleyLoaded(key, url);
      // Yield a tick between decodes so main thread stays locked 60fps!
      await new Promise((r) => window.setTimeout(r, 16));
    }
  }

  private scheduleStaggeredFoleyLoad(): void {
    if (this.foleyStage >= 2) return;
    if (this.foleyStage === 0) {
      this.foleyStage = 1;
      // The first second uses the measured samples whenever decoding is ready.
      window.setTimeout(() => {
        void this.decodeFoleyList([
          ['clock-tick', '/audio/foley/clock-tick.mp3'],
          ['clock-tock', '/audio/foley/clock-tock.mp3'],
          ['wind-chime-soft', '/audio/foley/wind-chime-soft.mp3'],
          ['clock-gong', '/audio/foley/clock-gong.mp3'],
          ['clock-chime', '/audio/foley/clock-chime.mp3'],
        ]);
      }, 0);
      // Priority 2: remaining tactile foley and transmissions.
      window.setTimeout(() => {
        this.foleyStage = 2;
        void this.decodeFoleyList([
          ['wind-chime-brush', '/audio/foley/wind-chime-brush.mp3'],
          ['cat-chirp', '/audio/foley/cat-chirp.mp3'],
          ['key-1', '/audio/foley/key-1.mp3'],
          ['key-2', '/audio/foley/key-2.mp3'],
          ['key-3', '/audio/foley/key-3.mp3'],
          ['key-large', '/audio/foley/key-large.mp3'],
          ['walkie-day', '/audio/foley/walkie-day.mp3'],
          ['walkie-night', '/audio/foley/walkie-night.mp3'],
        ]);
      }, 1500);
    }
  }

  private async ensureSingleFoleyLoaded(key: string, url: string): Promise<AudioBuffer | null> {
    const existing = this.foleyBuffers.get(key);
    if (existing) return existing;
    const pending = this.foleyPending.get(key);
    if (pending) return pending;
    const ctx = this.ensureContext(false);
    if (!ctx) return null;
    const request = fetch(url).then(async res => {
      if (!res.ok) return null;
      const buf = await ctx.decodeAudioData(await res.arrayBuffer());
      this.foleyBuffers.set(key, buf);
      return buf;
    }).catch(() => null);
    this.foleyPending.set(key, request);
    try {
      return await request;
    } finally {
      this.foleyPending.delete(key);
    }
  }

  private playBufferSample(
    key: string,
    gainVal: number,
    rateJitter = 0.04,
    lowpassHz?: number,
    dest?: AudioNode | null,
    when?: number,
  ): boolean {
    if (!this.ctx || !this.masterGain) return false;
    const buf = this.foleyBuffers.get(key);
    if (!buf) return false;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = 1.0 + (Math.random() * 2 - 1) * rateJitter;
    const g = this.ctx.createGain();
    g.gain.value = gainVal * (0.94 + Math.random() * 0.12);
    if (lowpassHz) {
      const lpf = this.ctx.createBiquadFilter();
      lpf.type = 'lowpass';
      lpf.frequency.value = lowpassHz;
      src.connect(lpf);
      lpf.connect(g);
    } else {
      src.connect(g);
    }
    g.connect(dest ?? this.masterGain);
    if (when !== undefined) this.nextTick = [src];
    src.start(when ?? this.ctx.currentTime);
    return true;
  }

  private async ensureRainAndCityLoaded(): Promise<void> {
    if (!this.rainBuffer) {
      if (!this.rainLoadingPromise) {
        this.rainLoadingPromise = (async () => {
          const ctx = this.ensureContext(false);
          if (!ctx) return;
          const res = await fetch('/audio/rain-window-cc0.mp3');
          if (!res.ok) throw new Error(`雨声 ${res.status}`);
          const arr = await res.arrayBuffer();
          this.state.rainBytes += arr.byteLength;
          this.rainBuffer = await ctx.decodeAudioData(arr.slice(0));
          this.state.rainLoaded = true;
          this.emit();
          this.startAmbientSchedulers();
        })().catch((err) => {
          this.rainLoadingPromise = null;
          console.warn('雨声未就绪，可重新打开声景重试', err);
        });
      }
    }

    if (!this.cityBuffer) {
      if (!this.cityLoadingPromise) {
        this.cityLoadingPromise = (async () => {
          const ctx = this.ensureContext(false);
          if (!ctx) return;
          try {
            const res = await fetch('/audio/foley/night-city-bed.mp3');
            if (!res.ok) throw new Error(`城市声 ${res.status}`);
            const arr = await res.arrayBuffer();
            this.state.rainBytes += arr.byteLength;
            this.cityBuffer = await ctx.decodeAudioData(arr.slice(0));
            this.emit();
            this.startAmbientSchedulers();
          } catch (err) {
            this.cityLoadingPromise = null;
            console.warn('城市声未就绪，可重新打开声景重试', err);
          }
        })();
      }
    }
    await Promise.all([this.rainLoadingPromise, this.cityLoadingPromise]);
  }

  private startRainLoop(): void {
    if (!this.ctx || !this.rainBuffer || !this.windowLpf) return;
    if (!this.rainSource) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.rainBuffer;
      src.loop = true;
      src.connect(this.windowLpf);
      src.start(0);
      this.rainSource = src;
    }
  }

  private startCityBedLoop(): void {
    if (!this.ctx || !this.cityBuffer || !this.originalBed) return;
    if (!this.citySource) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.cityBuffer;
      src.loop = true;
      src.connect(this.originalBed);
      src.start(0);
      this.citySource = src;
    }
  }

  private startAmbientSchedulers(): void {
    if (!this.state.enabled || this.pageHidden || this.ctx?.state !== 'running') return;
    // Either decoding or the first gesture may finish first.
    this.startRainLoop();
    this.startCityBedLoop();
    if (this.tickTimer === null) this.scheduleTick();
    this.startGlassRainPatter();
    this.startRainWeatherSwell();
    this.startDistantThunder();
    this.startAmbientWindChime();
    this.startAmbientClockChime();
  }

  private stopAmbientSchedulers(): void {
    if (this.tickTimer !== null) clearTimeout(this.tickTimer);
    this.tickTimer = null;
    for (const source of this.nextTick) source.stop();
    this.nextTick = [];
    this.stopGlassRainPatter();
    this.stopRainWeatherSwell();
    this.stopDistantThunder();
    this.stopAmbientWindChime();
    this.stopAmbientClockChime();
    this.releaseClockMix();
  }

  // Schedule against the same wall clock as the dial, independent of frame rate.
  private scheduleTick(): void {
    if (!this.ctx || !this.state.enabled || this.pageHidden) return;
    const wall = Date.now();
    // The audio clock keeps ticking through camera pauses and the midnight redraw.
    // On entry/resume, skip the boundary we landed on instead of replaying it.
    const quarter = Math.floor(wall / 900000);
    if (quarter !== this.lastQuarter) {
      this.lastQuarter = quarter;
      if (this.tickTimer !== null && wall % 900000 < 2000 && this.canPlayAmbient &&
          performance.now() - this.lastManualCueMs > 4500) {
        this.strikeClock(beijingDate(wall).getUTCMinutes() === 0 ? 'chime' : 'gong', true);
      }
    }
    const second = Math.floor(wall / 1000) + 1;
    const delay = second * 1000 - wall;
    this.emitClockTick(second % 2 === 1, this.ctx.currentTime + delay / 1000);
    this.tickTimer = window.setTimeout(() => this.scheduleTick(), delay + 90);
  }

  private emitClockTick(isTock: boolean, when: number): void {
    if (!this.state.enabled || this.pageHidden) return;
    if (!this.ctx || !this.tickGate) return;

    const sampleKey = isTock ? 'clock-tock' : 'clock-tick';
    const gainVal = isTock ? 0.27 : 0.31;
    if (!this.playBufferSample(sampleKey, gainVal, 0.014, 4200, this.tickGate, when)) {
      // Audible warm mahogany procedural fallback ONLY while MP3 is still finishing initial decode
      const now = when;
      const dur = 0.014;
      const len = Math.max(64, Math.floor(this.ctx.sampleRate * dur));
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        d[i] = (Math.random() * 2 - 1) * Math.exp(-(i / len) * 6.5);
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const bpf = this.ctx.createBiquadFilter();
      bpf.type = 'bandpass';
      bpf.frequency.value = isTock ? 1850 : 2380;
      bpf.Q.value = 2.2;
      const g = this.ctx.createGain();
      g.gain.value = isTock ? 0.20 : 0.24;
      src.connect(bpf);
      bpf.connect(g);
      g.connect(this.tickGate);
      src.start(now);

      const body = this.ctx.createOscillator();
      const bg = this.ctx.createGain();
      body.type = 'triangle';
      body.frequency.setValueAtTime(isTock ? 290 : 365, now);
      body.frequency.exponentialRampToValueAtTime(isTock ? 145 : 185, now + 0.028);
      bg.gain.setValueAtTime(isTock ? 0.085 : 0.098, now);
      bg.gain.exponentialRampToValueAtTime(0.0005, now + 0.036);
      body.connect(bg);
      bg.connect(this.tickGate);
      body.start(now);
      body.stop(now + 0.04);
      this.nextTick = [src, body];
    }

  }

  private get canPlayAmbient(): boolean {
    return this.state.enabled && !this.pageHidden && this.ctx?.state === 'running' &&
      !this.reading && !this.state.walkieActive;
  }

  // Reserve the end of the quarter for the clock, including a late tick.
  private get nearQuarter(): boolean {
    const phase = Date.now() % 900000;
    return phase >= 894000 || phase < 2000;
  }

  private releaseClockMix(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    for (const bus of [this.chimeRainDuckGain, this.vinylClockDuck]) {
      bus?.gain.cancelScheduledValues(now);
      bus?.gain.setTargetAtTime(1, now, .08);
    }
  }

  // Sample the preceding phrase once per strike, not continuously: a quiet
  // introduction stays at unity; a loud chorus yields at most 0.63 dB.
  private recordLevelUnderBell(): number {
    if (!this.vinylMeter || !this.state.vinylPlaying) return 1;
    this.vinylMeter.getFloatTimeDomainData(this.vinylSamples);
    let energy = 0;
    for (const sample of this.vinylSamples) energy += sample * sample;
    const rms = Math.sqrt(energy / this.vinylSamples.length);
    return 1 - .07 * Math.max(0, Math.min(1, (rms - .011) / .011));
  }

  private strikeClock(kind: 'chime' | 'gong', automatic: boolean): boolean {
    if (!this.ctx || !this.state.enabled || this.pageHidden || this.state.walkieActive) return false;
    const key = `clock-${kind}`;
    const chime = kind === 'chime';
    if (!this.playBufferSample(key, chime ? .26 : automatic ? .24 : .28, .015,
      chime ? 4400 : 3800, this.clockBusGain)) {
      // A missing sample must not dip the room or move the pendulum in silence.
      void this.ensureSingleFoleyLoaded(key, `/audio/foley/${key}.mp3`);
      return false;
    }
    const ms = performance.now();
    if (automatic) this.lastAmbientCueMs = ms;
    else this.lastManualCueMs = ms;
    // A manual strike or a time signal also counts as this interval's bell.
    this.stopAmbientClockChime();
    this.startAmbientClockChime('regular');
    if (this.chimeRainDuckGain && this.vinylClockDuck) {
      // Make room for the attack, then let the tail blend into the room. Keep
      // the beat, track automation and camera gains independent.
      const now = this.ctx.currentTime;
      const vinyl = this.recordLevelUnderBell();
      for (const [bus, level] of [[this.chimeRainDuckGain, .90], [this.vinylClockDuck, vinyl]] as const) {
        bus.gain.cancelScheduledValues(now);
        bus.gain.setTargetAtTime(level, now, .09);
        bus.gain.setTargetAtTime(1, now + (chime ? 2.4 : 1.25), .52);
      }
    }
    if (automatic) this.clockChimeListeners.forEach(fn => fn(kind));
    return true;
  }

  /**
   * V14 Layer 1B: Slow living rainstorm tide (0.78x .. 1.22x every 14-24s) like Felix's `city.weather`
   */
  private startRainWeatherSwell(): void {
    if (this.rainSwellTimer !== null) return;
    const tick = () => {
      const delayMs = 13000 + Math.random() * 11000;
      this.rainSwellTimer = window.setTimeout(() => {
        this.rainSwellTimer = null;
        if (!this.state.enabled || this.pageHidden || !this.ctx || !this.rainSwellGain) return;
        const target = 0.78 + Math.random() * 0.44;
        this.rainSwellGain.gain.setTargetAtTime(target, this.ctx.currentTime, 3.8);
        tick();
      }, delayMs);
    };
    tick();
  }

  private stopRainWeatherSwell(): void {
    if (this.rainSwellTimer !== null) {
      clearTimeout(this.rainSwellTimer);
      this.rainSwellTimer = null;
    }
  }

  /**
   * V14 Layer 2B: Rare, cozy far-distant muffled midnight rain thunder rumble (52-84s)
   */
  private startDistantThunder(): void {
    if (this.thunderTimer !== null) return;
    const scheduleNext = (initial = false) => {
      const delayMs = initial ? 28000 + Math.random() * 14000 : 52000 + Math.random() * 32000;
      this.thunderTimer = window.setTimeout(() => {
        this.thunderTimer = null;
        if (!this.state.enabled || this.pageHidden || !this.ctx || !this.windowPanner) return;
        if (this.canPlayAmbient && !this.nearQuarter &&
            performance.now() - Math.max(this.lastAmbientCueMs, this.lastManualCueMs) > 5800) {
          this.lastAmbientCueMs = performance.now();
          this.emitDistantThunderRumble();
        }
        scheduleNext(false);
      }, delayMs);
    };
    scheduleNext(true);
  }

  private stopDistantThunder(): void {
    if (this.thunderTimer !== null) {
      clearTimeout(this.thunderTimer);
      this.thunderTimer = null;
    }
  }

  private emitDistantThunderRumble(): void {
    if (!this.ctx || !this.windowPanner) return;
    distantThunder(this.ctx, this.state.windowClose, this.windowPanner);
  }

  private startAmbientWindChime(delay = 5500 + Math.random() * 2000): void {
    if (this.windChimeTimer !== null || !this.canPlayAmbient) return;
    this.windChimeTimer = window.setTimeout(() => {
      this.windChimeTimer = null;
      if (!this.canPlayAmbient) return;
      const now = performance.now();
      // Let the four-second bell or thunder decay, without losing a whole gust.
      const remaining = 5000 - (now - Math.max(this.lastAmbientCueMs, this.lastManualCueMs));
      if (remaining > 0 || this.nearQuarter) {
        this.startAmbientWindChime(Math.max(remaining, 900) + Math.random() * 500);
        return;
      }
      if (this.foleyBuffers.has('wind-chime-soft')) {
        this.lastAmbientCueMs = now;
        this.playFoley('chime-soft');
        this.chimeGustListeners.forEach(fn => fn(this.state.windowClose ? .74 : .60));
      } else {
        void this.ensureSingleFoleyLoaded('wind-chime-soft', '/audio/foley/wind-chime-soft.mp3');
      }
      this.startAmbientWindChime(this.state.windowClose
        ? 8000 + Math.random() * 4000 : 11000 + Math.random() * 5000);
    }, delay);
  }

  private stopAmbientWindChime(): void {
    if (this.windChimeTimer !== null) {
      clearTimeout(this.windChimeTimer);
      this.windChimeTimer = null;
    }
  }

  private syncAmbientChimes(): void {
    if (this.canPlayAmbient) {
      this.startAmbientWindChime();
      this.startAmbientClockChime();
    } else {
      this.stopAmbientWindChime();
      this.stopAmbientClockChime();
    }
  }

  private startAmbientClockChime(interval: 'first' | 'regular' | 'retry' = 'first'): void {
    if (this.clockAutoChimeTimer !== null || !this.canPlayAmbient) return;
    const delay = interval === 'retry' ? 1800 : interval === 'first'
      ? 12000 + Math.random() * 6000 : 25000 + Math.random() * 10000;
    this.clockAutoChimeTimer = window.setTimeout(() => {
      this.clockAutoChimeTimer = null;
      if (!this.canPlayAmbient) return;
      const ms = performance.now();
      if (this.nearQuarter || ms - Math.max(this.lastAmbientCueMs, this.lastManualCueMs) < 4500) {
        this.startAmbientClockChime('retry');
      } else if (!this.strikeClock('gong', true)) {
        this.startAmbientClockChime(interval === 'retry' ? 'regular' : 'retry');
      }
    }, delay);
  }

  private stopAmbientClockChime(): void {
    if (this.clockAutoChimeTimer !== null) {
      clearTimeout(this.clockAutoChimeTimer);
      this.clockAutoChimeTimer = null;
    }
  }

  private startGlassRainPatter(): void {
    if (this.glassPatterTimer !== null) return;
    const scheduleNext = () => {
      const delayMs = this.state.windowClose
        ? 85 + Math.random() * 185
        : 150 + Math.random() * 320;
      this.glassPatterTimer = window.setTimeout(() => {
        this.glassPatterTimer = null;
        if (!this.state.enabled || !this.ctx || !this.windowLpf) return;
        this.emitSingleGlassRainTap();
        scheduleNext();
      }, delayMs);
    };
    scheduleNext();
  }

  private stopGlassRainPatter(): void {
    if (this.glassPatterTimer !== null) {
      clearTimeout(this.glassPatterTimer);
      this.glassPatterTimer = null;
    }
  }

  private emitSingleGlassRainTap(): void {
    if (!this.ctx || !this.windowLpf) return;
    const now = this.ctx.currentTime;
    const dur = 0.018 + Math.random() * 0.014;
    const len = Math.max(64, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const t = i / len;
      d[i] = (Math.random() * 2 - 1) * Math.exp(-t * 9.5);
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;

    const bpf = this.ctx.createBiquadFilter();
    bpf.type = 'bandpass';
    bpf.frequency.value = 1150 + Math.random() * 2250;
    bpf.Q.value = 4.2 + Math.random() * 3.0;

    const g = this.ctx.createGain();
    const baseAmp = this.state.windowClose ? 0.16 : 0.095;
    g.gain.value = baseAmp * (0.45 + Math.random() * 0.75);

    src.connect(bpf);
    bpf.connect(g);
    g.connect(this.windowLpf);
    src.start(now);
  }

  public async unsealThresholdEntry(wantSound = true): Promise<void> {
    void this.loadVinylManifest();
    this.state.enabled = wantSound;
    if (!wantSound) {
      await this.setEnabled(false);
      return;
    }
    const ctx = this.ensureContext(false);
    if (!ctx || !this.masterGain || !this.windowLpf) {
      this.state.enabled = false;
      this.emit();
      return;
    }

    const now = ctx.currentTime;
    this.windowLpf.frequency.cancelScheduledValues(now);
    this.windowLpf.frequency.setValueAtTime(340, now);
    this.windowLpf.frequency.exponentialRampToValueAtTime(1750, now + 1.35);
    this.state.filterHz = 1750;

    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(this.pageHidden ? 0 : 0.48, now);
    if (!this.pageHidden) this.masterGain.gain.setTargetAtTime(0.88, now, 0.23);

    // Never replay a switch click half a second after the lamp lit on screen.
    if (ctx.state === 'running') {
      if (!this.pageHidden) this.playFoley('lamp');
    } else if (!this.pageHidden) {
      const started = performance.now();
      void ctx.resume().then(() => {
        if (performance.now() - started < 110 && !this.pageHidden && this.state.enabled) this.playFoley('lamp');
      }).catch(() => {
        if (this.state.enabled && ctx.state !== 'running') void this.setEnabled(false);
      });
    }

    // Re-seating resumes the record the visitor left on the deck.
    if (this.state.vinylPlaying) this.startVinylPlayback(true);
    this.startAmbientSchedulers();
    void this.ensureRainAndCityLoaded();
    this.scheduleStaggeredFoleyLoad();
    this.emit();
  }

  public async setEnabled(on: boolean): Promise<void> {
    void this.loadVinylManifest();
    this.state.enabled = on;
    const ctx = on ? this.ensureContext() : this.ctx;
    if (!ctx || !this.masterGain) {
      this.state.enabled = false;
      this.emit();
      return;
    }
    const now = ctx.currentTime;
    if (on) {
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(this.pageHidden ? 0 : 0.88, now, 0.28);
      this.startAmbientSchedulers();
      // Unmute while still inside the gesture, not after the rain has loaded.
      if (this.state.vinylPlaying) this.startVinylPlayback();
      this.emit();
      this.scheduleStaggeredFoleyLoad();
      await this.ensureRainAndCityLoaded();
      if (!this.state.enabled) return;
    } else {
      this.stopWalkieTransmission();
      this.pauseVinylPlayback();
      this.stopAmbientSchedulers();
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(0.0, now, 0.025);
    }
    this.emit();
  }

  // Gate only the final output. Room playback, automation and user preferences
  // keep running; a late cancellation cannot unmute a newer audition.
  public holdOutput(signal: AbortSignal): void {
    if (signal.aborted) return;
    if (++this.outputHolds === 1) this.fadeSpeaker(0);
    signal.addEventListener('abort', () => {
      if (--this.outputHolds === 0) this.fadeSpeaker(1);
    }, { once: true });
  }

  private fadeSpeaker(level: 0 | 1) {
    if (!this.speaker || !this.ctx) return;
    const now = this.ctx.currentTime;
    const gain = this.speaker.gain;
    const current = gain.value;
    gain.cancelScheduledValues(now);
    gain.setValueAtTime(current, now);
    gain.linearRampToValueAtTime(level, now + (level ? .16 : .025));
  }

  public toggle(): void {
    sessionStorage.setItem('study.sound', this.state.enabled ? 'off' : 'on');
    void this.setEnabled(!this.state.enabled);
  }

  public setWindowClose(close: boolean): void {
    if (close === this.state.windowClose) return;
    this.state.windowClose = close;
    this.state.filterHz = close ? 4800 : 1750;
    if (this.ctx && this.windowLpf && this.rainGain && this.windowShelf && this.originalBed) {
      const now = this.ctx.currentTime;
      this.windowLpf.frequency.cancelScheduledValues(now);
      this.windowLpf.frequency.setTargetAtTime(this.state.filterHz, now, 0.28);
      this.windowShelf.gain.setTargetAtTime(close ? 0.0 : -2.8, now, 0.28);
      this.rainGain.gain.setTargetAtTime(close ? .37 : .27, now, .26);
      this.originalBed.gain.setTargetAtTime(close ? .44 : .36, now, .28);
    }
    this.emit();
  }

  public setVinylPlaying(playing: boolean, trackIdx?: number, entry = false): void {
    const changedTrack = typeof trackIdx === 'number' && trackIdx !== this.state.trackIdx;
    if (typeof trackIdx === 'number') {
      this.state.trackIdx =
        ((trackIdx % this.state.tracks.length) + this.state.tracks.length) % this.state.tracks.length;
    }
    this.state.vinylPlaying = playing;
    if (changedTrack || !playing) {
      this.stopVinylPlayback();
    }
    if (playing && this.state.enabled) {
      this.startVinylPlayback(entry);
    }
    this.emit();
  }

  private startVinylPlayback(entry = false): void {
    if (this.pageHidden) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.vinylGain || !this.vinylWarmLow || !this.state.enabled || !this.state.vinylPlaying) return;
    const track = this.state.tracks[this.state.trackIdx % this.state.tracks.length];
    if (track.audioUrl) {
      // Keep the EQ and radio ducking, but leave long tracks in the browser's
      // streaming pipeline. One element serves the whole shelf.
      if (!this.vinylSource) {
        const media = new Audio();
        media.preload = 'none';
        media.loop = true;
        this.vinylSource = ctx.createMediaElementSource(media);
        this.vinylSource.connect(this.vinylWarmLow);
      }
      const media = this.vinylSource.mediaElement;
      const resume = media.getAttribute('src') === track.audioUrl && !media.error;
      if (resume && !media.paused) return;
      const token = ++this.vinylPlaybackToken;
      const failed = () => {
        if (token !== this.vinylPlaybackToken) return;
        this.setVinylPlaying(false);
        this.vinylErrorListeners.forEach(fn => fn());
      };
      media.onerror = () => { if (media.error) failed(); };
      if (!resume) media.src = track.audioUrl;
      // Never carry a quieter recording's positive trim into the next song.
      const now = ctx.currentTime;
      const gain = this.vinylGain.gain;
      gain.cancelScheduledValues(now);
      gain.setValueAtTime(0, now);
      // Anchor the fade to actual audio, not the start of the network request.
      void media.play().then(() => {
        if (token !== this.vinylPlaybackToken) return;
        let level = recordGain(track, media.currentTime);
        gain.setTargetAtTime(level, ctx.currentTime, entry ? .18 : .08);
        media.ontimeupdate = () => {
          const next = recordGain(track, media.currentTime);
          if (next === level || token !== this.vinylPlaybackToken) return;
          gain.setTargetAtTime(next, ctx.currentTime, .18);
          level = next;
        };
      }, failed);
      return;
    }

    this.vinylGain.gain.setTargetAtTime(.86, ctx.currentTime, .45);
    if (this.vinylTimer !== null) return;
    this.vinylStep = 0;

    const triggerNote = () => {
      if (!this.ctx || !this.vinylWarmLow || !this.state.enabled || !this.state.vinylPlaying) return;
      const cur = this.state.tracks[this.state.trackIdx % this.state.tracks.length];
      const now = this.ctx.currentTime;
      const s = this.vinylStep++;

      if (cur.synthStyle === 'classical-piano') {
        const seq = [220.0, 261.63, 329.63, 493.88, 392.0, 329.63, 246.94, 293.66];
        const bass = [110.0, 110.0, 87.31, 87.31, 98.0, 98.0, 82.41, 82.41];
        const f = seq[s % seq.length];
        this.playFeltPianoNote(now, f, 0.20, 2.8);
        if (s % 2 === 0) this.playFeltPianoNote(now, bass[(s / 2) % bass.length], 0.14, 3.6);
      } else if (cur.synthStyle === 'lofi-jazz') {
        const chords = [
          [174.61, 220.0, 261.63, 329.63, 392.0],
          [164.81, 196.0, 246.94, 293.66, 369.99],
          [146.83, 174.61, 220.0, 261.63, 329.63],
          [196.0, 246.94, 293.66, 349.23, 440.0],
        ];
        const ch = chords[s % chords.length];
        ch.forEach((hz, idx) => {
          this.playRhodesVoice(now + idx * 0.045, hz, 0.075, 2.4);
        });
        this.playVinylCrackle(now);
      } else {
        const arp = [130.81, 164.81, 196.0, 246.94, 261.63, 246.94, 196.0, 164.81];
        const f = arp[s % arp.length];
        this.playDarkAnalogSynth(now, f, s % 8 === 0);
      }
    };

    const intervalMs =
      track.synthStyle === 'dark-synth-80s'
        ? 355
        : track.synthStyle === 'lofi-jazz'
          ? 2400
          : 1450;

    triggerNote();
    this.vinylTimer = window.setInterval(triggerNote, intervalMs);
  }

  // Mute and tab switches are reversible. Keep the source even if play() is
  // still pending, and ignore its rejection when pause() interrupts it.
  private pauseVinylPlayback(): void {
    const media = this.vinylSource?.mediaElement;
    if (!media?.hasAttribute('src') || media.error) {
      this.stopVinylPlayback();
      return;
    }
    this.vinylPlaybackToken++;
    media.onerror = null;
    media.ontimeupdate = null;
    media.pause();
  }

  private stopVinylPlayback(): void {
    this.vinylPlaybackToken++;
    if (this.vinylTimer !== null) {
      clearInterval(this.vinylTimer);
      this.vinylTimer = null;
    }
    const media = this.vinylSource?.mediaElement;
    if (media?.hasAttribute('src')) {
      media.onerror = null;
      media.ontimeupdate = null;
      media.pause();
      media.removeAttribute('src');
      media.load();
    }
    if (this.ctx && this.vinylGain) {
      this.vinylGain.gain.setTargetAtTime(0.0, this.ctx.currentTime, 0.20);
    }
  }

  // The relay in the radio is on the tape; the matching glass knock comes
  // from the actual projected bulb (including random and touch targets).
  public radioContact(pan: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.walkieSource || !this.walkieBusGain || !this.state.enabled) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator(), env = ctx.createGain(), panner = ctx.createStereoPanner();
    panner.pan.value = Math.max(-1, Math.min(1, pan * 1.4));
    this.wallHit?.(pan);
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1960, now);
    osc.frequency.exponentialRampToValueAtTime(670, now + .014);
    env.gain.setValueAtTime(.075, now);
    env.gain.exponentialRampToValueAtTime(.0001, now + .064);
    osc.connect(env).connect(panner).connect(this.walkieBusGain);
    osc.start(now);
    osc.stop(now + .066);
  }

  public stopWalkieTransmission(): void {
    this.wallStop?.(); this.radioGeneration++;
    this.radioClock = null;
    if (this.returnContact) {
      this.returnContact.stop();
      this.returnContact.disconnect();
      this.returnContact = null;
    }
    if (this.walkieSource) {
      try {
        this.walkieSource.stop();
        this.walkieSource.disconnect();
      } catch {
        // ignore
      }
      this.walkieSource = null;
    }
    if (this.state.walkieActive) {
      this.state.walkieActive = false;
      this.syncAmbientChimes();
      for (const bus of [this.roomBus, this.tickGate]) {
        if (!this.ctx || !bus) continue;
        const now = this.ctx.currentTime;
        bus.gain.cancelScheduledValues(now);
        bus.gain.setTargetAtTime(1, now, .14);
      }
      this.emit();
    }
  }

  // null = stopped, -1 = still tuning. A late decode never restarts an interrupted show.
  public transmissionTime(): number | null {
    return this.state.walkieActive ? this.radioClock?.() ?? -1 : null;
  }

  public getAudioMeter(): { level: number; bins: number[] } {
    if (!this.analyser || !this.state.enabled || this.pageHidden || this.outputHolds) {
      return { level: 0, bins: [0, 0, 0, 0, 0, 0, 0, 0] };
    }
    this.analyser.getFloatTimeDomainData(this.waveform);
    let power = 0;
    for (const sample of this.waveform) power += sample * sample;
    const level = Math.sqrt(power / this.waveform.length);
    // Octave-band peaks for the bars, independent of the broadband RMS readout.
    this.analyser.getFloatFrequencyData(this.analyserBins);
    const hzPerBin = this.analyser.context.sampleRate / this.analyser.fftSize;
    let bin = 1;
    const bins = [125, 250, 500, 1000, 2000, 4000, 8000, 16000].map(hz => {
      let peak = -96;
      while (bin < this.analyserBins.length && bin * hzPerBin < hz) {
        peak = Math.max(peak, this.analyserBins[bin++]);
      }
      return level ? Math.min(1, (peak + 96) / 76) : 0;
    });
    return { level, bins };
  }

  public async startWalkieTransmission(isNight: boolean): Promise<boolean> {
    const seek = isNight && window.demo.skip ? score.roar : 0;
    window.demo.skip = false;
    this.stopWalkieTransmission();
    const generation = this.radioGeneration;
    this.state.walkieActive = true;
    this.syncAmbientChimes();
    this.lastManualCueMs = performance.now();
    this.emit();
    if (!this.state.enabled) {
      const started = performance.now();
      this.radioClock = () => (performance.now() - started) / 1000;
      return true;
    }
    const ctx = this.ensureContext(false);
    const key = isNight ? 'walkie-night' : 'walkie-day';
    // On a cold device the recording can decode before the output opens.
    // Request both on the user gesture, then re-check cancellation after both.
    const recording = this.ensureSingleFoleyLoaded(key, `/audio/foley/${key}.mp3`);
    if (ctx?.state === 'suspended') {
      let timeout = 0;
      try {
        await Promise.race([
          ctx.resume(),
          new Promise<void>(resolve => { timeout = window.setTimeout(resolve, 3000); }),
        ]);
      } catch {
        // A closed device follows the same retry path as a failed recording.
      } finally {
        clearTimeout(timeout);
      }
    }
    const buf = await recording;
    if (generation !== this.radioGeneration) return true;
    if (this.pageHidden || !ctx || !this.walkieBusGain || !this.roomBus || !this.tickGate || !buf || ctx.state !== 'running') {
      this.stopWalkieTransmission();
      return false;
    }
    const start = ctx.currentTime + .018 - seek;
    this.masterGain?.gain.setTargetAtTime(.88, ctx.currentTime, .028);
    const room = this.roomBus.gain;
    if (!seek) room.setTargetAtTime(.36, start, .06);
    if (!seek) room.setTargetAtTime(.065, start + 3.05, .07);
    if (isNight) {
      // Hawkins is printed into the transmission; keep the user's own record
      // advancing quietly, even when the same recording is on the turntable.
      room.setTargetAtTime(.11, start + score.roar, .28);
      room.setTargetAtTime(.028, start + score.wallOffset + score.contacts.at(-1)! - .25, .07);
      this.tickGate.gain.setTargetAtTime(0, start + (seek || 3.06), .022);
      this.tickGate.gain.setTargetAtTime(1, start + (answerAt + .63), .035);
      // Return the opening relay without replaying the voice at 97 ms.
      const echo = ctx.createBufferSource();
      const envelope = ctx.createGain();
      const cue = start + answerAt;
      echo.buffer = buf;
      echo.playbackRate.value = .82;
      // Keep the whole transient: the decoded attack can land ~55 ms in
      // at this speed. Fading at 37 ms buried the contact in the rain.
      envelope.gain.setValueAtTime(.92, cue);
      envelope.gain.setValueAtTime(.92, cue + .068);
      envelope.gain.exponentialRampToValueAtTime(.0001, cue + .105);
      echo.connect(envelope).connect(this.walkieBusGain);
      echo.start(cue, 0, .09);
      this.returnContact = echo;
      room.setTargetAtTime(.38, start + 19.71, .56);
      room.setTargetAtTime(1, start + (answerAt + .52), .47);
    } else {
      // Daytime: let rain & clock bloom smoothly back in during the squelch hiss tail before 8.85s
      room.setTargetAtTime(.46, start + 6.35, .52);
      room.setTargetAtTime(1, start + 7.15, .58);

    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(wallMix(this, start, isNight, score, answerAt));
    this.walkieSource = src;
    src.start(start + seek, seek);
    this.radioClock = () => ctx.currentTime - start;
    return true;
  }

  private playFeltPianoNote(now: number, freq: number, gainAmp: number, decay: number): void {
    if (!this.ctx || !this.vinylWarmLow) return;
    const o1 = this.ctx.createOscillator();
    const o2 = this.ctx.createOscillator();
    const lpf = this.ctx.createBiquadFilter();
    const env = this.ctx.createGain();
    o1.type = 'triangle';
    o1.frequency.setValueAtTime(freq, now);
    o2.type = 'sine';
    o2.frequency.setValueAtTime(freq * 2.001, now);
    lpf.type = 'lowpass';
    lpf.frequency.setValueAtTime(980, now);
    lpf.frequency.exponentialRampToValueAtTime(280, now + decay);
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(gainAmp, now + 0.025);
    env.gain.exponentialRampToValueAtTime(0.0006, now + decay);
    o1.connect(lpf);
    o2.connect(lpf);
    lpf.connect(env);
    env.connect(this.vinylWarmLow);
    o1.start(now);
    o2.start(now);
    o1.stop(now + decay + 0.05);
    o2.stop(now + decay + 0.05);
  }

  private playRhodesVoice(now: number, freq: number, gainAmp: number, decay: number): void {
    if (!this.ctx || !this.vinylWarmLow) return;
    const osc = this.ctx.createOscillator();
    const lpf = this.ctx.createBiquadFilter();
    const env = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    lpf.type = 'lowpass';
    lpf.frequency.value = 1200;
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(gainAmp, now + 0.06);
    env.gain.exponentialRampToValueAtTime(0.0008, now + decay);
    osc.connect(lpf);
    lpf.connect(env);
    env.connect(this.vinylWarmLow);
    osc.start(now);
    osc.stop(now + decay + 0.05);
  }

  private playVinylCrackle(now: number): void {
    if (!this.ctx || !this.vinylWarmLow) return;
    const buf = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * 0.04), this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) {
      d[i] = Math.random() > 0.992 ? (Math.random() * 2 - 1) * 0.5 : (Math.random() * 2 - 1) * 0.015;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 2400;
    const g = this.ctx.createGain();
    g.gain.value = 0.08;
    src.connect(hp);
    hp.connect(g);
    g.connect(this.vinylWarmLow);
    src.start(now);
  }

  private playDarkAnalogSynth(now: number, freq: number, accent: boolean): void {
    if (!this.ctx || !this.vinylWarmLow) return;
    const o1 = this.ctx.createOscillator();
    const o2 = this.ctx.createOscillator();
    const lpf = this.ctx.createBiquadFilter();
    const env = this.ctx.createGain();
    o1.type = 'sawtooth';
    o2.type = 'sawtooth';
    o1.frequency.setValueAtTime(freq, now);
    o2.frequency.setValueAtTime(freq * 1.006, now);
    lpf.type = 'lowpass';
    lpf.Q.value = 4.2;
    lpf.frequency.setValueAtTime(accent ? 1350 : 880, now);
    lpf.frequency.exponentialRampToValueAtTime(220, now + 0.34);
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(accent ? 0.14 : 0.095, now + 0.015);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
    o1.connect(lpf);
    o2.connect(lpf);
    lpf.connect(env);
    env.connect(this.vinylWarmLow);
    o1.start(now);
    o2.start(now);
    o1.stop(now + 0.38);
    o2.stop(now + 0.38);
  }

  // ==================== TACTILE PHYSICAL MICRO-FOLEY ====================

  public playBallBounce(impact = 1.0): void {
    if (!this.state.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const k = Math.max(0.18, Math.min(1.15, impact));

    const body = ctx.createOscillator();
    const bodyG = ctx.createGain();
    body.type = 'sine';
    body.frequency.setValueAtTime(162 + k * 24, now);
    body.frequency.exponentialRampToValueAtTime(56, now + 0.125);
    bodyG.gain.setValueAtTime(0.24 * k, now);
    bodyG.gain.exponentialRampToValueAtTime(0.0008, now + 0.16);
    body.connect(bodyG);
    bodyG.connect(this.masterGain);
    body.start(now);
    body.stop(now + 0.17);

    const dur = 0.036;
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) {
      d[i] = (Math.random() * 2 - 1) * Math.exp(-(i / d.length) * 7.5);
    }
    const slap = ctx.createBufferSource();
    slap.buffer = buf;
    const bpf = ctx.createBiquadFilter();
    bpf.type = 'bandpass';
    bpf.frequency.value = 540 + k * 180;
    bpf.Q.value = 1.6;
    const sg = ctx.createGain();
    sg.gain.value = 0.19 * k;
    slap.connect(bpf);
    bpf.connect(sg);
    sg.connect(this.masterGain);
    slap.start(now);
  }

  public playFoley(kind: FoleyKind): void {
    if (!this.state.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    if (kind === 'key') {
      const ms = performance.now();
      if (ms - this.lastKeyFoleyMs < 44) return;
      this.lastKeyFoleyMs = ms;
      const pool = ['key-1', 'key-2', 'key-3', 'key-large'];
      const pick = pool[Math.floor(Math.random() * pool.length)];
      if (this.playBufferSample(pick, 0.34, 0.045)) return;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      const jitter = 0.92 + Math.random() * 0.18;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(520 * jitter, now);
      osc.frequency.exponentialRampToValueAtTime(135 * jitter, now + 0.032);
      g.gain.setValueAtTime(0.11, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.036);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.04);
      return;
    }

    if (kind === 'chime-soft') {
      const lpfHz = this.state.windowClose ? 7200 : 5600;
      const amp = this.state.windowClose ? 0.25 : 0.19;
      this.playBufferSample('wind-chime-soft', amp, 0.045, lpfHz, this.windowPanner);
      return;
    }

    if (kind === 'chime-brush') {
      this.lastManualCueMs = performance.now();
      this.playBufferSample('wind-chime-brush', 0.28, 0.03, 6800, this.windowPanner);
      return;
    }

    if (kind === 'clock-chime' || kind === 'clock-gong') {
      this.strikeClock(kind === 'clock-chime' ? 'chime' : 'gong', false);
      return;
    }

    if (kind === 'monitor-off') {
      this.lastManualCueMs = performance.now();
      // 1. Soft tactile save-tick + relay release
      const click = ctx.createOscillator();
      const cg = ctx.createGain();
      click.type = 'triangle';
      click.frequency.setValueAtTime(920, now);
      click.frequency.exponentialRampToValueAtTime(210, now + 0.026);
      cg.gain.setValueAtTime(0.085, now);
      cg.gain.exponentialRampToValueAtTime(0.0008, now + 0.032);
      click.connect(cg);
      cg.connect(this.masterGain);
      click.start(now);
      click.stop(now + 0.036);

      // 2. Quiet descending warm two-note power-down sigh (harmonizes with 4F rain)
      [
        { f: 392.0, t: 0.08, dur: 0.28, amp: 0.026 },
        { f: 261.6, t: 0.20, dur: 0.44, amp: 0.022 },
      ].forEach(({ f, t, dur, amp }) => {
        const osc = ctx.createOscillator();
        const lp = ctx.createBiquadFilter();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, now + t);
        osc.frequency.exponentialRampToValueAtTime(f * 0.96, now + t + dur);
        lp.type = 'lowpass';
        lp.frequency.value = 1100;
        g.gain.setValueAtTime(0.0004, now + t);
        g.gain.linearRampToValueAtTime(amp, now + t + 0.03);
        g.gain.exponentialRampToValueAtTime(0.0004, now + t + dur);
        osc.connect(lp);
        lp.connect(g);
        g.connect(this.masterGain!);
        osc.start(now + t);
        osc.stop(now + t + dur + 0.02);
      });

      // 3. Delayed hardware power-rail relay click at optical darkness
      const rel = ctx.createOscillator();
      const rg = ctx.createGain();
      rel.type = 'square';
      rel.frequency.setValueAtTime(640, now + 0.56);
      rel.frequency.exponentialRampToValueAtTime(140, now + 0.585);
      rg.gain.setValueAtTime(0.055, now + 0.56);
      rg.gain.exponentialRampToValueAtTime(0.0008, now + 0.59);
      rel.connect(rg);
      rg.connect(this.masterGain);
      rel.start(now + 0.56);
      rel.stop(now + 0.60);
      return;
    }

    if (kind === 'ui-tap') {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1680, now);
      osc.frequency.exponentialRampToValueAtTime(520, now + 0.012);
      g.gain.setValueAtTime(0.042, now);
      g.gain.exponentialRampToValueAtTime(0.0006, now + 0.016);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.018);
      return;
    }

    if (kind === 'monitor-btn') {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(2680, now);
      osc.frequency.exponentialRampToValueAtTime(620, now + 0.016);
      g.gain.setValueAtTime(0.11, now);
      g.gain.exponentialRampToValueAtTime(0.0008, now + 0.020);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.024);
      return;
    }

    if (kind === 'stamp') {
      // Crisp damped wooden rubber-stamp press onto cotton paper
      const body = ctx.createOscillator();
      const bg = ctx.createGain();
      body.type = 'triangle';
      body.frequency.setValueAtTime(185, now);
      body.frequency.exponentialRampToValueAtTime(58, now + 0.075);
      bg.gain.setValueAtTime(0.24, now);
      bg.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      body.connect(bg);
      bg.connect(this.masterGain);
      body.start(now);
      body.stop(now + 0.095);

      const dur = 0.06;
      const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) {
        d[i] = (Math.random() * 2 - 1) * Math.exp(-(i / d.length) * 6.0) * 0.28;
      }
      const nSrc = ctx.createBufferSource();
      nSrc.buffer = buf;
      const bpf = ctx.createBiquadFilter();
      bpf.type = 'bandpass';
      bpf.frequency.value = 920;
      bpf.Q.value = 1.2;
      const ng = ctx.createGain();
      ng.gain.value = 0.26;
      nSrc.connect(bpf);
      bpf.connect(ng);
      ng.connect(this.masterGain);
      nSrc.start(now);
      return;
    }

    if (kind === 'fairy-click') {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1680 + Math.random() * 240, now);
      osc.frequency.exponentialRampToValueAtTime(420, now + 0.018);
      g.gain.setValueAtTime(0.038, now);
      g.gain.exponentialRampToValueAtTime(0.0006, now + 0.022);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.026);
      return;
    }

    if (kind === 'cat-chirp') {
      if (this.playBufferSample('cat-chirp', 0.32, 0.03, 4400)) return;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(540, now);
      osc.frequency.exponentialRampToValueAtTime(780, now + 0.14);
      osc.frequency.exponentialRampToValueAtTime(610, now + 0.32);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.06, now + 0.06);
      g.gain.exponentialRampToValueAtTime(0.0006, now + 0.36);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.38);
      return;
    }

    if (kind === 'cat-shift') {
      const dur = 0.34;
      const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) {
        const t = i / d.length;
        const env = Math.sin(t * Math.PI) * (0.65 + 0.35 * Math.sin(t * 16.0));
        d[i] = (Math.random() * 2 - 1) * env * 0.20;
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const bpf = ctx.createBiquadFilter();
      bpf.type = 'bandpass';
      bpf.frequency.setValueAtTime(340, now);
      bpf.frequency.exponentialRampToValueAtTime(190, now + dur);
      bpf.Q.value = 2.4;
      const g = ctx.createGain();
      g.gain.value = 0.24;
      src.connect(bpf);
      bpf.connect(g);
      g.connect(this.masterGain);
      src.start(now);
      return;
    }

    if (kind === 'cat-settle') {
      const dur = 0.55;
      const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) {
        const t = i / d.length;
        d[i] = (Math.random() * 2 - 1) * Math.sin(t * Math.PI) * Math.pow(1 - t, 0.6) * 0.14;
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const lpf = ctx.createBiquadFilter();
      lpf.type = 'lowpass';
      lpf.frequency.value = 620;
      const g = ctx.createGain();
      g.gain.value = 0.22;
      src.connect(lpf);
      lpf.connect(g);
      g.connect(this.masterGain);
      src.start(now);
      return;
    }

    if (kind === 'vinyl-sleeve') {
      const dur = 0.20;
      const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) {
        d[i] = (Math.random() * 2 - 1) * Math.sin((i / d.length) * Math.PI) * 0.24;
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const bpf = ctx.createBiquadFilter();
      bpf.type = 'bandpass';
      bpf.frequency.setValueAtTime(1120, now);
      bpf.frequency.exponentialRampToValueAtTime(1680, now + dur);
      bpf.Q.value = 1.6;
      const g = ctx.createGain();
      g.gain.value = 0.26;
      src.connect(bpf);
      bpf.connect(g);
      g.connect(this.masterGain);
      src.start(now);
      return;
    }

    if (kind === 'lamp') {
      [0, 0.045].forEach((offset, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(idx === 0 ? 1850 : 1320, now + offset);
        osc.frequency.exponentialRampToValueAtTime(280, now + offset + 0.035);
        g.gain.setValueAtTime(0.14, now + offset);
        g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.04);
        osc.connect(g);
        g.connect(this.masterGain!);
        osc.start(now + offset);
        osc.stop(now + offset + 0.045);
      });
    } else if (kind === 'relay') {
      // Crisp studio power switch + warm ascending Reverie Desk acoustic wake chord
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(1380, now);
      osc.frequency.exponentialRampToValueAtTime(290, now + 0.022);
      g.gain.setValueAtTime(0.082, now);
      g.gain.exponentialRampToValueAtTime(0.0008, now + 0.026);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.03);

      [
        { f: 220.0, t: 0.14, dur: 0.62, amp: 0.022 },
        { f: 329.63, t: 0.22, dur: 0.64, amp: 0.024 },
        { f: 493.88, t: 0.31, dur: 0.68, amp: 0.018 },
      ].forEach(({ f, t, dur, amp }) => {
        const tone = ctx.createOscillator();
        const lp = ctx.createBiquadFilter();
        const tg = ctx.createGain();
        tone.type = 'sine';
        tone.frequency.setValueAtTime(f, now + t);
        lp.type = 'lowpass';
        lp.frequency.value = 1400;
        tg.gain.setValueAtTime(0.0004, now + t);
        tg.gain.linearRampToValueAtTime(amp, now + t + 0.075);
        tg.gain.exponentialRampToValueAtTime(0.0004, now + t + dur);
        tone.connect(lp);
        lp.connect(tg);
        tg.connect(this.masterGain!);
        tone.start(now + t);
        tone.stop(now + t + dur + 0.03);
      });
    } else if (kind === 'mate') {
      [0, 0.065].forEach((off, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(idx === 0 ? 2280 : 1940, now + off);
        g.gain.setValueAtTime(idx === 0 ? 0.09 : 0.05, now + off);
        g.gain.exponentialRampToValueAtTime(0.0008, now + off + 0.14);
        osc.connect(g);
        g.connect(this.masterGain!);
        osc.start(now + off);
        osc.stop(now + off + 0.15);
      });
    } else if (kind === 'freehub') {
      let t = 0.0;
      for (let i = 0; i < 36; i++) {
        const progress = i / 35;
        const step = 0.026 + Math.pow(progress, 2.2) * 0.21;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(3450 - i * 28, now + t);
        osc.frequency.exponentialRampToValueAtTime(1080, now + t + 0.011);
        g.gain.setValueAtTime(0.078 * (1 - progress * 0.78), now + t);
        g.gain.exponentialRampToValueAtTime(0.0007, now + t + 0.012);
        osc.connect(g);
        g.connect(this.masterGain);
        osc.start(now + t);
        osc.stop(now + t + 0.014);
        t += step;
        if (t > 3.65) break;
      }
    } else if (kind === 'ball') {
      this.playBallBounce(0.85);
    } else if (kind === 'radio') {
      const dur = 0.85;
      const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) {
        const t = i / d.length;
        const env = t < 0.05 ? t / 0.05 : t > 0.85 ? (1 - t) / 0.15 : 0.75;
        d[i] = (Math.random() * 2 - 1) * env * 0.22;
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const bpf = ctx.createBiquadFilter();
      bpf.type = 'bandpass';
      bpf.frequency.value = 1800;
      bpf.Q.value = 2.4;
      const g = ctx.createGain();
      g.gain.value = 0.20;
      src.connect(bpf);
      bpf.connect(g);
      g.connect(this.masterGain);
      src.start(now);
    } else if (kind === 'cardboard') {
      const dur = 0.22;
      const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) {
        d[i] = (Math.random() * 2 - 1) * Math.sin((i / d.length) * Math.PI) * 0.22;
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const bpf = ctx.createBiquadFilter();
      bpf.type = 'bandpass';
      bpf.frequency.value = 620;
      bpf.Q.value = 1.2;
      const g = ctx.createGain();
      g.gain.value = 0.28;
      src.connect(bpf);
      bpf.connect(g);
      g.connect(this.masterGain);
      src.start(now);

      const chime = ctx.createOscillator();
      const cg = ctx.createGain();
      chime.type = 'sine';
      chime.frequency.setValueAtTime(880, now + 0.08);
      cg.gain.setValueAtTime(0.055, now + 0.08);
      cg.gain.exponentialRampToValueAtTime(0.0006, now + 0.72);
      chime.connect(cg);
      cg.connect(this.masterGain);
      chime.start(now + 0.08);
      chime.stop(now + 0.75);
    } else if (kind === 'page' || kind === 'book') {
      const dur = kind === 'page' ? 0.19 : 0.12;
      const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.sin((i / data.length) * Math.PI) * 0.25;
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const bpf = ctx.createBiquadFilter();
      bpf.type = 'bandpass';
      bpf.frequency.value = kind === 'page' ? 1900 : 880;
      bpf.Q.value = 1.4;
      const g = ctx.createGain();
      g.gain.value = 0.26;
      src.connect(bpf);
      bpf.connect(g);
      g.connect(this.masterGain);
      src.start(now);
    } else if (kind === 'toggle') {
      [0, 0.018].forEach((off, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = idx === 0 ? 'triangle' : 'square';
        osc.frequency.setValueAtTime(idx === 0 ? 2450 : 1480, now + off);
        osc.frequency.exponentialRampToValueAtTime(idx === 0 ? 520 : 210, now + off + 0.022);
        g.gain.setValueAtTime(idx === 0 ? 0.14 : 0.11, now + off);
        g.gain.exponentialRampToValueAtTime(0.0008, now + off + 0.028);
        osc.connect(g);
        g.connect(this.masterGain!);
        osc.start(now + off);
        osc.stop(now + off + 0.032);
      });
    } else if (kind === 'knob') {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(3100, now);
      osc.frequency.exponentialRampToValueAtTime(760, now + 0.014);
      g.gain.setValueAtTime(0.11, now);
      g.gain.exponentialRampToValueAtTime(0.0008, now + 0.018);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.022);
    } else if (kind === 'pen') {
      const dur = 0.095;
      const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) {
        const t = i / d.length;
        d[i] = (Math.random() * 2 - 1) * Math.sin(t * Math.PI) * (0.55 + 0.45 * Math.sin(t * 28.0));
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const bpf = ctx.createBiquadFilter();
      bpf.type = 'bandpass';
      bpf.frequency.value = 3400;
      bpf.Q.value = 2.2;
      const g = ctx.createGain();
      g.gain.value = 0.22;
      src.connect(bpf);
      bpf.connect(g);
      g.connect(this.masterGain);
      src.start(now);
    } else if (kind === 'shoe') {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(195, now);
      osc.frequency.exponentialRampToValueAtTime(76, now + 0.075);
      g.gain.setValueAtTime(0.16, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.10);
    } else if (kind === 'metal') {
      [1340, 2685].forEach((hz, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(hz, now);
        g.gain.setValueAtTime(idx === 0 ? 0.08 : 0.035, now);
        g.gain.exponentialRampToValueAtTime(0.0005, now + (idx === 0 ? 0.36 : 0.22));
        osc.connect(g);
        g.connect(this.masterGain!);
        osc.start(now);
        osc.stop(now + 0.38);
      });
    } else if (kind === 'glasses') {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1180, now);
      osc.frequency.exponentialRampToValueAtTime(860, now + 0.07);
      g.gain.setValueAtTime(0.08, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.085);
    } else {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(640, now);
      g.gain.setValueAtTime(0.06, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.045);
    }
  }

  public dispose(): void {
    this.stopWalkieTransmission();
    this.stopVinylPlayback();
    this.vinylSource?.disconnect();
    this.vinylSource = null;
    this.stopAmbientSchedulers();
    if (this.visBound && typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.onVisibilityChange);
      this.visBound = false;
    }
    try {
      this.rainSource?.stop();
      this.citySource?.stop();
      void this.ctx?.close();
    } catch {
      // ignore
    }
    this.ctx = null;
    this.speaker = null;
  }
}

export const studySoundscape = new StudySoundscapeEngine();
