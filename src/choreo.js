'use strict';
// The whole throw, worked out once as plain numbers. Each player in overlay/ only has to draw
// what it's told, which keeps the three systems looking the same.
//
// A frame is [x, y, angle, scale, opacity]: x and y are fractions of the screen (0,0 is the top
// left), and the angle is in degrees clockwise. A sprite's size is a fraction of screen height.

const FPS = 60;
const IMPACT = 0.42; // seconds; sound.wav files smack at this moment
const DROP = 1.15;
const END = 1.75;

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (t) => Math.min(1, Math.max(0, t));

function choreograph({ size = 0.5, spins = 2.5, lands = -24, side = 'right' } = {}) {
  const dir = side === 'left' ? -1 : 1;
  const cx = 0.5;
  const cy = 0.45;
  const object = [];
  const burst = [];

  for (let f = 0; f <= Math.round(END * FPS); f++) {
    const t = f / FPS;
    if (t < IMPACT) {
      const k = t / IMPACT;
      object.push([
        cx + dir * 0.72 * (1 - k),
        lerp(0.98, cy, k) - 0.2 * 4 * k * (1 - k), // thrown from below, with a bit of arc
        lands - dir * 360 * spins * (1 - k),
        lerp(0.62, 1.22, k * k),
        1,
      ]);
      burst.push([cx, cy, 0, 0.01, 0]);
      continue;
    }
    const s = t - IMPACT;
    const shake = Math.exp(-s * 11) * Math.sin(s * 95);
    const squash = 1 + 0.22 * Math.exp(-s * 16) * Math.cos(s * 42);
    if (t < DROP) {
      object.push([cx + 0.012 * shake, cy + 0.016 * shake, lands + 9 * shake, squash, 1]);
    } else {
      const d = t - DROP;
      object.push([cx - dir * 0.1 * d, cy - 0.32 * d + 3.6 * d * d, lands - dir * 150 * d, 1, 1]);
    }
    const pop = s < 0.09 ? lerp(0.35, 1.12, s / 0.09) : 1 + 0.12 * Math.exp(-(s - 0.09) * 18);
    const fade = clamp((t - DROP) / 0.28);
    burst.push([cx + 0.006 * shake, cy + 0.045, -3 + 3 * shake, pop + 0.18 * fade, 1 - fade]);
  }

  const round = (frames) => frames.map((r) => r.map((n) => Math.round(n * 1e4) / 1e4));
  return { fps: FPS, seconds: END, impact: IMPACT, burst: { size: 0.86, frames: round(burst) }, object: { size, frames: round(object) } };
}

module.exports = { choreograph, IMPACT, FPS, END };
