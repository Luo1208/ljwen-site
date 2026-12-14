// D · 失重 — receiver relay, in seconds from the start of the transmission.
export const answerAt = 22.04;

// Integrate a smooth velocity ramp on either side of a steady turn.
// Unlike smoothstep, the centre doesn't surge just as the window passes.
export function travel(t: number, from: number, to: number): number {
  const x = Math.max(0, Math.min(1, (t - from) / (to - from)));
  const ramp = .265;
  const u = Math.min(x, 1 - x);
  const v = u / ramp;
  const integral = u < ramp ? ramp * v ** 3 * (1 - v / 2) : u - ramp / 2;
  const d = integral / (1 - ramp);
  return x < .5 ? d : 1 - d;
}
