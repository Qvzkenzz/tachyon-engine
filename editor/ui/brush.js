// Shaping and painting a terrain with a brush.
import { h, icon, pref, fill } from './dom.js';
import { S, get, run, view, breakUndo } from './store.js';
import { V, V2, setMode, touchDirty } from './scene.js';
import { terrainOf, reshape, packHeights, packPaint, openPaint } from '../core/terrain.js';
import { worldOf } from '../core/doc.js';
import { noise, clamp } from '../../src/index.js';

const KINDS = [
    ['raise', 'Raise', 'up'],
    ['lower', 'Lower', 'down'],
    ['smooth', 'Smooth', 'water'],
    ['level', 'Flatten', 'minus'],
    ['rough', 'Roughen', 'terrain'],
    ['paint', 'Paint', 'brush'],
  ],
  LAYER = ['low', 'mid', 'high', 'top'];
export function sculpt(id, host) {
  const B = { kind: 'raise', size: 8, power: 0.5, layer: 1, ...pref.get('brush', {}) };
  let bar = null,
    at = null,
    own = null,
    paint = null,
    T = null,
    t = null,
    down = false,
    timer = 0,
    level = 0,
    changed = false,
    land = null;
  const keepB = () => pref.set('brush', B);
  const start = () => {
    land = get(id)?.terrain;
    if (!land) return false;
    t = land;
    T = terrainOf(t);
    own = Float32Array.from(T.own);
    paint = openPaint(land.paint, T.N * T.N)?.slice() || new Uint8Array(T.N * T.N);
    return true;
  };
  const find = (x, y) => {
    const R = V2.ray(x, y),
      W = worldOf(view(), id),
      k = 1 / W.s,
      O = V2.sub(R.from, W.p).map(v => v * k),
      far = V.cam.flat ? 5000 : Math.min(4000, V.cam.dist * 8 + T.size * 2);
    let a = 0,
      b = null;
    const step = Math.max(T.step * 0.5, 0.05),
      over = s => {
        const p = V2.add(O, R.dir, s);
        return Math.abs(p[0]) > T.half || Math.abs(p[2]) > T.half ? null : p[1] - T.height(p[0], p[2]);
      };
    for (let s = 0, n = 0; s < far && n < 6000; n++) {
      const d = over(s);
      if (d !== null && d <= 0) {
        b = s;
        break;
      }
      a = s;
      s += d === null ? step * 3 : Math.max(step, d * 0.5);
    }
    if (b === null) return null;
    for (let i = 0; i < 14; i++) {
      const m = (a + b) / 2,
        d = over(m);
      if (d !== null && d <= 0) b = m;
      else a = m;
    }
    return V2.add(O, R.dir, b);
  };
  const dab = dt => {
    if (!at) return;
    const r = B.size / 2,
      N = T.N,
      s = T.step,
      i0 = Math.max(0, Math.floor((at[0] - r + T.half) / s)),
      i1 = Math.min(N - 1, Math.ceil((at[0] + r + T.half) / s)),
      j0 = Math.max(0, Math.floor((at[2] - r + T.half) / s)),
      j1 = Math.min(N - 1, Math.ceil((at[2] + r + T.half) / s)),
      G = T.grid,
      p = B.power,
      was = B.kind === 'smooth' ? G.slice() : G;
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const x = i * s - T.half,
          z = j * s - T.half,
          d = Math.hypot(x - at[0], z - at[2]) / r;
        if (d >= 1) continue;
        const f = (1 - d * d) ** 2,
          k = j * N + i;
        let v = 0;
        if (B.kind === 'raise') v = f * p * 14 * dt;
        else if (B.kind === 'lower') v = -f * p * 14 * dt;
        else if (B.kind === 'level') v = (level - G[k]) * Math.min(1, f * p * 12 * dt);
        else if (B.kind === 'smooth') {
          let a = 0,
            n = 0;
          for (const [u, w] of [
            [-1, 0],
            [1, 0],
            [0, -1],
            [0, 1],
            [-1, -1],
            [1, 1],
            [1, -1],
            [-1, 1],
          ]) {
            const I = i + u,
              J = j + w;
            if (I < 0 || J < 0 || I >= N || J >= N) continue;
            a += was[J * N + I];
            n++;
          }
          v = (a / n - G[k]) * Math.min(1, f * p * 22 * dt);
        } else if (B.kind === 'rough') v = (noise(x * 0.9, T.size, z * 0.9) - 0.5) * f * p * 12 * dt;
        else {
          const now = paint[k] >> 6,
            had = paint[k] & 63;
          let a = had;
          if (now !== B.layer && had) {
            a = had - f * p * 300 * dt;
            if (a <= 0) {
              paint[k] = B.layer << 6;
            } else paint[k] = (now << 6) | Math.round(a);
            continue;
          }
          a = Math.min(63, had + Math.max(1, f * p * 300 * dt));
          paint[k] = (B.layer << 6) | Math.round(a);
          continue;
        }
        own[k] += v;
      }
    changed = true;
    t = B.kind === 'paint' ? reshape({ ...land, paint: packPaint(paint) }, own) : reshape({ ...t }, own);
    T = terrainOf(t);
    const n = V.stage.nodes.get(id);
    if (n) V.stage.sculpt(n, t);
    if (at) at[1] = T.height(at[0], at[2]);
    touchDirty();
  };
  let last = 0;
  const loop = now => {
    if (!down) return;
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    dab(dt);
    timer = requestAnimationFrame(loop);
  };
  const stop = () => {
    if (!down) return;
    down = false;
    cancelAnimationFrame(timer);
    if (!changed) return;
    changed = false;
    const o = get(id)?.terrain;
    if (!o) return;
    const to = {};
    if (B.kind === 'paint') to['terrain.paint'] = packPaint(paint);
    else to['terrain.shape'] = packHeights(own);
    run([{ set: id, to }], { label: B.kind === 'paint' ? 'Paint terrain' : 'Shape terrain' });
    breakUndo();
    start();
  };
  const draw = () => {
    if (!bar) return;
    const o = get(id)?.terrain || {},
      sl = (label, k, min, max) => {
        const i = h('input.sl', {
          type: 'range',
          min,
          max,
          step: (max - min) / 200,
          value: B[k],
          'aria-label': label,
          style: `--k:${(B[k] - min) / (max - min)}`,
          oninput: () => {
            B[k] = +i.value;
            i.style.setProperty('--k', (B[k] - min) / (max - min));
            keepB();
            touchDirty();
          },
        });
        return h('label', label, i);
      };
    fill(
      bar,
      ...KINDS.map(([k, n, ic]) =>
        h(
          'button.tb',
          {
            'aria-pressed': String(B.kind === k),
            title: n,
            'aria-label': n,
            onclick: () => {
              B.kind = k;
              keepB();
              draw();
            },
          },
          icon(ic),
        ),
      ),
      ...(B.kind === 'paint'
        ? LAYER.map((c, i) =>
            h(
              'button.cw',
              {
                'aria-label': ['Sand', 'Grass', 'Rock', 'Peaks'][i],
                'aria-pressed': String(B.layer === i),
                style: `flex:none;${B.layer === i ? 'box-shadow:0 0 0 2px #fff;' : ''}margin:0 3px`,
                onclick: () => {
                  B.layer = i;
                  keepB();
                  draw();
                },
              },
              h('i', { style: `background:${o[c] || ['#c9b27c', '#7f9a4c', '#8b8478', '#f3f5f7'][i]}` }),
            ),
          )
        : []),
      sl('Size', 'size', 1, Math.max(12, (o.size ?? 80) * 0.5)),
      sl('Strength', 'power', 0.05, 1),
      h('button.tb', { onclick: () => setMode(null) }, 'Done'),
    );
  };
  setMode({
    name: 'sculpt',
    id,
    keep: () => S.sel[0] === id,
    enter() {
      if (!start()) return setMode(null);
      host.append((bar = h('div.brushbar', { role: 'toolbar', 'aria-label': 'Brushes' })));
      draw();
    },
    leave() {
      stop();
      bar?.remove();
      bar = null;
    },
    refresh() {
      if (!down) start();
      draw();
    },
    down(x, y, e) {
      if (!T || (get(id)?.terrain !== land && !start())) return false;
      at = find(x, y);
      if (!at) return false;
      level = T.height(at[0], at[2]);
      if (e?.shiftKey && B.kind === 'raise') ((B.kind = 'lower'), (B.back = true));
      down = true;
      last = performance.now();
      changed = false;
      timer = requestAnimationFrame(loop);
      return true;
    },
    move(x, y) {
      const p = find(x, y);
      if (p) at = p;
      touchDirty();
    },
    up() {
      stop();
      if (B.back) {
        B.kind = 'raise';
        B.back = false;
        draw();
      }
    },
    hover(x, y) {
      if (!T) return;
      at = find(x, y);
      touchDirty();
    },
    away() {
      if (!down) {
        at = null;
        touchDirty();
      }
    },
    wheel(d, e) {
      if (!e?.shiftKey) return false;
      B.size = clamp(B.size * Math.exp(-d * 0.002), 1, T.size / 2);
      keepB();
      draw();
      touchDirty();
      return true;
    },
    bigger(k) {
      B.size = clamp(B.size * k, 1, T.size / 2);
      keepB();
      draw();
      touchDirty();
    },
    paint({ g, edge, at2 }) {
      if (!at || !T) return;
      const W = worldOf(view(), id),
        r = B.size / 2,
        n = 64,
        pts = [];
      for (let i = 0; i <= n; i++) {
        const a = (i / n) * Math.PI * 2,
          x = at[0] + Math.cos(a) * r,
          z = at[2] + Math.sin(a) * r;
        pts.push(Math.abs(x) > T.half || Math.abs(z) > T.half ? null : at2(V2.add(W.p, [x * W.s, (T.height(x, z) + 0.06) * W.s, z * W.s])));
      }
      edge(
        () => {
          let on = false;
          for (const p of pts) {
            if (p) on ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]);
            on = !!p;
          }
        },
        1.8,
        0.95,
      );
    },
  });
}
