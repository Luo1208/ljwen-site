// Share the sound design, never the room's audio nodes or playback state.
export function distantThunder(ctx: AudioContext, close: boolean, destination: AudioNode) {
  const now = ctx.currentTime;
  const len = Math.floor(ctx.sampleRate * 4.2);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  let acc = 0;
  for (let i = 0; i < len; i++) {
    const t = i / len;
    const env = Math.pow(Math.sin(t * Math.PI), 1.4) * (0.65 + 0.35 * Math.sin(t * 17.0));
    acc = acc * 0.97 + (Math.random() * 2 - 1) * 0.14;
    d[i] = acc * env;
  }
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const lpf = ctx.createBiquadFilter();
  lpf.type = 'lowpass';
  lpf.frequency.setValueAtTime(close ? 175 : 125, now);
  const g = ctx.createGain();
  g.gain.value = close ? 0.30 : 0.18;
  src.connect(lpf).connect(g).connect(destination);
  src.start(now);
  return src;
}
