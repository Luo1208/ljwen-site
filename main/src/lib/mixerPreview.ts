import { distantThunder } from './distantThunder';

export type PreviewCue = 'chime' | 'gong' | 'thunder';

// One audition owns its entire graph. Only the MP3 URLs are shared with the
// study: no media player, sound preferences, room callbacks or wall timers.
export class MixerPreview {
  private readonly ctx = new AudioContext();
  private readonly controller = new AbortController();
  private readonly output = this.ctx.createGain();
  private readonly windowFilter = this.ctx.createBiquadFilter();
  private readonly rain = this.ctx.createGain();
  private readonly city = this.ctx.createGain();
  private readonly clock = this.ctx.createGain();
  private readonly vinyl = this.ctx.createGain();
  readonly spectrum = this.ctx.createAnalyser();
  private samples?: { chime: AudioBuffer; gong: AudioBuffer; record: AudioBuffer };
  private record?: AudioBufferSourceNode;
  private lastCue?: AudioBufferSourceNode;
  get signal() { return this.controller.signal; }

  constructor() {
    this.output.gain.value = 0;
    this.output.connect(this.spectrum).connect(this.ctx.destination);
    this.windowFilter.type = 'lowpass';
    this.windowFilter.Q.value = 20 * Math.log10(.65);
    this.rain.connect(this.windowFilter);
    this.city.connect(this.windowFilter);
    this.windowFilter.connect(this.output);
    const right = this.ctx.createStereoPanner();
    right.pan.value = .32;
    this.clock.connect(right).connect(this.output);
    this.vinyl.connect(this.output);
  }

  private async load(path: string) {
    const response = await fetch(`/audio/${path}.mp3`, { signal: this.controller.signal });
    if (!response.ok) throw new Error(`${path}: ${response.status}`);
    return this.ctx.decodeAudioData(await response.arrayBuffer());
  }

  private play(buffer: AudioBuffer, bus: AudioNode, level: number, loop = false) {
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = loop;
    const gain = this.ctx.createGain();
    gain.gain.value = level;
    src.connect(gain).connect(bus);
    src.start();
    return src;
  }

  async start() {
    let timeout = 0;
    try {
      await Promise.race([
        this.loadSamples(),
        new Promise<never>((_, reject) => {
          timeout = window.setTimeout(() => reject(new Error('Audition timeout')), 20000);
          this.signal.addEventListener('abort', () => reject(this.signal.reason), { once: true });
        }),
      ]);
    } finally {
      clearTimeout(timeout);
    }
  }

  private async loadSamples() {
    const [rain, city, tick, tock, chime, gong, record] = await Promise.all([
      this.load('rain-window-cc0'), this.load('foley/night-city-bed'),
      this.load('foley/clock-tick'), this.load('foley/clock-tock'),
      this.load('foley/wind-chime-brush'), this.load('foley/clock-gong'),
      this.load('vinyl/hawkins-1984'), this.ctx.resume(),
      // Let the room's 25 ms fade finish even on a warm cache.
      new Promise(resolve => setTimeout(resolve, 45)),
    ]);
    // Decoding already in progress may finish after cancellation.
    if (this.controller.signal.aborted) return;
    this.samples = { chime, gong, record };
    const rate = this.ctx.sampleRate;
    const beat = this.ctx.createBuffer(1, rate * 2, rate);
    beat.getChannelData(0).set(tick.getChannelData(0).subarray(0, rate));
    beat.getChannelData(0).set(tock.getChannelData(0).subarray(0, rate), rate);
    this.play(rain, this.rain, .27, true);
    this.play(city, this.city, .097, true);
    this.play(beat, this.clock, .30, true);
    this.output.gain.setTargetAtTime(.65, this.ctx.currentTime, .045);
  }

  mix(hz: number, rain: number, city: number, clock: number, vinyl: number) {
    const now = this.ctx.currentTime;
    this.windowFilter.frequency.setTargetAtTime(hz, now, .04);
    this.rain.gain.setTargetAtTime(rain / 100, now, .04);
    this.city.gain.setTargetAtTime(city / 100, now, .04);
    this.clock.gain.setTargetAtTime(clock / 100, now, .04);
    this.vinyl.gain.setTargetAtTime(vinyl / 100, now, .04);
  }

  setNeedle(down: boolean) {
    if (!this.samples) return;
    if (down && !this.record) this.record = this.play(this.samples.record, this.vinyl, .14, true);
    if (!down) {
      this.record?.stop();
      this.record = undefined;
    }
  }

  cue(kind: PreviewCue) {
    if (!this.samples) return;
    this.lastCue?.stop();
    this.lastCue = kind === 'thunder'
      ? distantThunder(this.ctx, this.windowFilter.frequency.value > 2600, this.windowFilter)
      : this.play(this.samples[kind], kind === 'gong' ? this.clock : this.output, .28);
  }

  close() {
    if (this.signal.aborted) return;
    this.output.disconnect();
    void this.ctx.close();
    this.controller.abort();
  }
}
