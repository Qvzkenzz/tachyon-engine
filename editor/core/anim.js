// Timeline animations: what the value of a track is at a moment.
import { hex } from './doc.js';
export const EASES = {
  linear: t => t,
  in: t => t ** 3,
  out: t => 1 - (1 - t) ** 3,
  inOut: t => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2),
  back: t => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2,
  elastic: t => (t <= 0 ? 0 : t >= 1 ? 1 : 2 ** (-10 * t) * Math.sin((t * 10 - 0.75) * 2.0944) + 1),
  bounce: t => {
    const n = 7.5625,
      d = 2.75;
    return t < 1 / d
      ? n * t * t
      : t < 2 / d
        ? n * (t -= 1.5 / d) * t + 0.75
        : t < 2.5 / d
          ? n * (t -= 2.25 / d) * t + 0.9375
          : n * (t -= 2.625 / d) * t + 0.984375;
  },
  hold: () => 0,
};
const rgb = h => {
  const s = hex(h) || '#ffffff';
  return [1, 3, 5, 7].map(i => (i < s.length ? parseInt(s.substr(i, 2), 16) : 255));
};
export function mix(a, b, k) {
  if (typeof a === 'number' && typeof b === 'number') return a + (b - a) * k;
  if (Array.isArray(a) && Array.isArray(b)) return a.map((v, i) => v + (b[i] - v) * k);
  if (typeof a === 'string' && a[0] === '#' && typeof b === 'string') {
    const x = rgb(a),
      y = rgb(b),
      v = x.map((q, i) =>
        Math.round(q + (y[i] - q) * k)
          .toString(16)
          .padStart(2, '0'),
      );
    return '#' + v.slice(0, a.length > 7 || b.length > 7 ? 4 : 3).join('');
  }
  return k < 1 ? a : b;
}
export function valueAt(keys, t) {
  if (!keys.length) return undefined;
  if (t <= keys[0][0]) return keys[0][1];
  const n = keys.length;
  if (t >= keys[n - 1][0]) return keys[n - 1][1];
  let i = 0;
  while (i < n - 1 && keys[i + 1][0] <= t) i++;
  const [a, va, e] = keys[i],
    [b, vb] = keys[i + 1];
  return mix(va, vb, (EASES[e] || EASES.inOut)((t - a) / Math.max(b - a, 1e-6)));
}
