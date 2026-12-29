// The height and color of a terrain, worked out from its settings plus whatever was sculpted and painted by hand.
import { noise, clamp, lerp, smoothstep } from '../../src/math.js';
import { hex } from './doc.js';

export const packHeights = a => b64(new Uint8Array(Int16Array.from(a, v => clamp(Math.round(v * 100), -32767, 32767)).buffer)); // centimetres
export const openHeights = (s, n) => {
  if (!s) return null;
  const b = un64(s),
    a = new Int16Array(b.buffer, 0, b.length >> 1),
    out = new Float32Array(n);
  if (a.length !== n) return null;
  for (let i = 0; i < n; i++) out[i] = a[i] / 100;
  return out;
};
export const packPaint = a => b64(a),
  openPaint = (s, n) => {
    const b = s ? un64(s) : null;
    return b && b.length === n ? b : null;
  };
function b64(u) {
  let s = '';
  for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192));
  return btoa(s);
}
function un64(s) {
  const b = atob(s),
    u = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
  return u;
}

const memo = new WeakMap();
export function terrainOf(t) {
  // { size, n, base(x, z), height(x, z), grid }
  let T = memo.get(t);
  if (T) return T;
  const size = t.size ?? 80,
    n = Math.round(t.detail ?? 96),
    H = t.hills ?? 4,
    W = t.wide ?? 28,
    R = t.rough ?? 0.4,
    S = (t.seed ?? 1) * 17.31,
    half = size / 2,
    flat = t.flat || 0,
    edge = t.edge || 'none';
  const base = (x, z) => {
    let h = 0,
      a = 1,
      f = 1 / W,
      sum = 0;
    for (let o = 0; o < 4; o++) {
      h += (noise(x * f + S, o * 9.7, z * f - S) * 2 - 1) * a;
      sum += a;
      a *= 0.28 + R * 0.34;
      f *= 2.13;
    }
    h = (h / sum) * H;
    if (flat) h *= smoothstep(flat * 0.8, flat * 1.6 + 2, Math.hypot(x, z));
    if (edge !== 'none') {
      const d = Math.hypot(x, z) / half,
        k = smoothstep(0.55, 0.98, d);
      h = edge === 'island' ? lerp(h * 0.8 + H * 0.35, -H * 0.7 - 1.5, k) : h + k * H * 2.4;
    }
    return h;
  };
  const N = n + 1,
    own = openHeights(t.shape, N * N),
    grid = new Float32Array(N * N),
    s = size / n;
  for (let k = 0, j = 0; j < N; j++) for (let i = 0; i < N; i++, k++) grid[k] = base(i * s - half, j * s - half) + (own ? own[k] : 0);
  const height = (x, z) => {
    const u = clamp((x + half) / s, 0, n - 1e-4),
      v = clamp((z + half) / s, 0, n - 1e-4),
      i = u | 0,
      j = v | 0,
      a = u - i,
      b = v - j,
      k = j * N + i,
      p = grid[k],
      q = grid[k + 1],
      r = grid[k + N],
      w = grid[k + N + 1];
    return a + b < 1 ? p + (q - p) * a + (r - p) * b : w + (r - w) * (1 - a) + (q - w) * (1 - b);
  };
  T = { size, n, N, step: s, half, base, height, grid, own: own || new Float32Array(N * N) };
  memo.set(t, T);
  return T;
}
// the same land with other hand-made heights. Quick enough to call on every move of a brush
export function reshape(t, own) {
  const T = terrainOf(t),
    n = { ...t },
    N = T.N,
    k = T.n,
    s = T.step,
    half = T.half,
    grid = new Float32Array(N * N),
    was = T.own;
  for (let i = 0; i < grid.length; i++) grid[i] = T.grid[i] - was[i] + own[i];
  const height = (x, z) => {
    const u = clamp((x + half) / s, 0, k - 1e-4),
      v = clamp((z + half) / s, 0, k - 1e-4),
      i = u | 0,
      j = v | 0,
      a = u - i,
      b = v - j,
      q = j * N + i,
      p = grid[q],
      r = grid[q + 1],
      w = grid[q + N],
      e = grid[q + N + 1];
    return a + b < 1 ? p + (r - p) * a + (w - p) * b : e + (w - e) * (1 - a) + (r - e) * (1 - b);
  };
  memo.set(n, { ...T, grid, own, height });
  return n;
}
const rgb = c => {
  const h = hex(c) || '#808080';
  return [1, 3, 5].map(i => {
    const v = parseInt(h.substr(i, 2), 16) / 255;
    return v;
  });
};
export const LAYERS = ['low', 'mid', 'high', 'top'];
// colors for every corner, 0 to 1: sand near the bottom, grass, rock where it is steep, snow on top, then hand paint
export function terrainColors(t, grid) {
  const T = terrainOf(t),
    { N, step, half } = T,
    G = grid || T.grid,
    C = { low: rgb(t.low ?? '#c9b27c'), mid: rgb(t.mid ?? '#7f9a4c'), high: rgb(t.high ?? '#8b8478'), top: rgb(t.top ?? '#f3f5f7') },
    sand = t.sand ?? 0.6,
    snow = t.snow ?? 1000,
    paint = openPaint(t.paint, N * N),
    out = new Float32Array(N * N * 4),
    L = LAYERS.map(k => C[k]);
  for (let k = 0, j = 0; j < N; j++)
    for (let i = 0; i < N; i++, k++) {
      const h = G[k],
        x = i * step - half,
        z = j * step - half,
        l = G[k - (i > 0)],
        r = G[k + (i < N - 1)],
        u = G[k - (j > 0 ? N : 0)],
        d = G[k + (j < N - 1 ? N : 0)],
        ny = 1 / Math.sqrt(1 + ((r - l) / (2 * step)) ** 2 + ((d - u) / (2 * step)) ** 2),
        v = noise(x * 0.35, 4, z * 0.35),
        w = noise(x * 0.07, 9, z * 0.07),
        low = 1 - smoothstep(sand - 0.15, sand + 0.55 + v * 0.4, h),
        rock = 1 - smoothstep(0.7, 0.86, ny + (v - 0.5) * 0.12),
        top = smoothstep(snow - 1, snow + 2, h + v * 2) * smoothstep(0.55, 0.8, ny);
      let c = [0, 1, 2].map(q => C.mid[q] * (0.86 + w * 0.2 + v * 0.1));
      const mix = (b, a) => {
        c = c.map((q, n) => q + (b[n] - q) * a);
      };
      mix(C.low, t.edge === 'island' || sand !== 0.6 ? low : 0);
      mix(
        C.high.map(q => q * (0.85 + v * 0.3)),
        rock,
      );
      mix(C.top, top);
      if (paint && paint[k])
        mix(
          L[paint[k] >> 6].map(q => q * (0.92 + v * 0.16)),
          (paint[k] & 63) / 63,
        );
      out[k * 4] = c[0];
      out[k * 4 + 1] = c[1];
      out[k * 4 + 2] = c[2];
      out[k * 4 + 3] = 1;
    }
  return out;
}
