// The shapes the editor offers on top of the engine's own. All fill a box one metre across.
import { shapes, noise, norm } from '../../src/index.js';

// flat-sided solids from a list of faces, each a list of corners going anticlockwise as seen from outside
function solid(faces) {
  const g = { p: [], n: [], uv: [], i: [] };
  for (const f of faces) {
    const [a, b, c] = f,
      u = b.map((v, i) => v - a[i]),
      v = c.map((w, i) => w - a[i]),
      n = norm([u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]),
      k = g.p.length / 3,
      ax = Math.abs(n[1]) > 0.7 ? [0, 2] : Math.abs(n[0]) > 0.7 ? [2, 1] : [0, 1];
    for (const q of f) {
      g.p.push(...q);
      g.n.push(...n);
      g.uv.push(q[ax[0]] + 0.5, 0.5 - q[ax[1]]);
    }
    for (let i = 1; i < f.length - 1; i++) g.i.push(k, k + i, k + i + 1);
  }
  return g;
}
function ball(n) {
  // an even ball of triangles
  const t = (1 + Math.sqrt(5)) / 2;
  let p = [
      [-1, t, 0],
      [1, t, 0],
      [-1, -t, 0],
      [1, -t, 0],
      [0, -1, t],
      [0, 1, t],
      [0, -1, -t],
      [0, 1, -t],
      [t, 0, -1],
      [t, 0, 1],
      [-t, 0, -1],
      [-t, 0, 1],
    ].map(norm),
    f = [
      [0, 11, 5],
      [0, 5, 1],
      [0, 1, 7],
      [0, 7, 10],
      [0, 10, 11],
      [1, 5, 9],
      [5, 11, 4],
      [11, 10, 2],
      [10, 7, 6],
      [7, 1, 8],
      [3, 9, 4],
      [3, 4, 2],
      [3, 2, 6],
      [3, 6, 8],
      [3, 8, 9],
      [4, 9, 5],
      [2, 4, 11],
      [6, 2, 10],
      [8, 6, 7],
      [9, 8, 1],
    ];
  for (let k = 0; k < n; k++) {
    const mid = new Map(),
      half = (a, b) => {
        const key = a < b ? a + ',' + b : b + ',' + a;
        let m = mid.get(key);
        if (m === undefined) {
          m = p.length;
          p.push(norm(p[a].map((v, i) => v + p[b][i])));
          mid.set(key, m);
        }
        return m;
      };
    f = f.flatMap(([a, b, c]) => {
      const x = half(a, b),
        y = half(b, c),
        z = half(c, a);
      return [
        [a, x, z],
        [b, y, x],
        [c, z, y],
        [x, y, z],
      ];
    });
  }
  return { p, f };
}
function lumpy(n, f, flat) {
  // a ball pushed in and out, then stretched to fill the box again
  const b = ball(n),
    q = b.p.map(v => {
      const r = f(v);
      return v.map(x => x * r);
    }),
    lo = [9, 9, 9],
    hi = [-9, -9, -9];
  for (const v of q)
    v.forEach((x, i) => {
      lo[i] = Math.min(lo[i], x);
      hi[i] = Math.max(hi[i], x);
    });
  const p = q.flatMap(v => v.map((x, i) => (x - (lo[i] + hi[i]) / 2) / (hi[i] - lo[i]))),
    g = { p, i: b.f.flat(), uv: q.flatMap(v => [v[0] + 0.5, 0.5 - v[1]]) };
  if (!flat) return g;
  const o = shapes.facet({ ...g, n: p });
  delete o.c;
  return o;
}
const flat = g => {
  const o = shapes.facet(g);
  delete o.c;
  return o;
};
const H = 0.5;
const MAKE = {
  wedge: () =>
    solid([
      [
        [-H, -H, H],
        [-H, -H, -H],
        [H, -H, -H],
        [H, -H, H],
      ],
      [
        [-H, -H, -H],
        [-H, -H, H],
        [-H, H, H],
      ],
      [
        [H, -H, H],
        [H, -H, -H],
        [H, H, H],
      ],
      [
        [-H, -H, H],
        [H, -H, H],
        [H, H, H],
        [-H, H, H],
      ],
      [
        [-H, -H, -H],
        [-H, H, H],
        [H, H, H],
        [H, -H, -H],
      ],
    ]),
  pyramid: () =>
    solid([
      [
        [-H, -H, H],
        [-H, -H, -H],
        [H, -H, -H],
        [H, -H, H],
      ],
      [
        [-H, -H, H],
        [H, -H, H],
        [0, H, 0],
      ],
      [
        [H, -H, H],
        [H, -H, -H],
        [0, H, 0],
      ],
      [
        [H, -H, -H],
        [-H, -H, -H],
        [0, H, 0],
      ],
      [
        [-H, -H, -H],
        [-H, -H, H],
        [0, H, 0],
      ],
    ]),
  stairs: m => {
    const n = m.detail || 6,
      F = [];
    F.push(
      [
        [-H, -H, H],
        [-H, -H, -H],
        [H, -H, -H],
        [H, -H, H],
      ],
      [
        [-H, -H, H],
        [H, -H, H],
        [H, H, H],
        [-H, H, H],
      ],
    );
    for (let i = 0; i < n; i++) {
      const y0 = -H + i / n,
        y1 = -H + (i + 1) / n,
        z0 = -H + i / n,
        z1 = -H + (i + 1) / n;
      F.push(
        [
          [-H, y0, z0],
          [-H, y1, z0],
          [H, y1, z0],
          [H, y0, z0],
        ],
        [
          [-H, y1, z0],
          [-H, y1, H],
          [H, y1, H],
          [H, y1, z0],
        ].map(p => [p[0], p[1], Math.min(p[2], z1)]),
        [
          [-H, -H, z0],
          [-H, -H, z1],
          [-H, y1, z1],
          [-H, y1, z0],
        ],
        [
          [H, -H, z1],
          [H, -H, z0],
          [H, y1, z0],
          [H, y1, z1],
        ],
      );
    }
    return solid(F);
  },
  pipe: m => {
    const n = m.detail || 40,
      r = H * (m.hole ?? 0.6),
      g = { p: [], n: [], uv: [], i: [] },
      ring = (ra, ya, rb, yb, nr, ny) => {
        const k = g.p.length / 3;
        for (let i = 0; i <= n; i++) {
          const a = (i / n) * Math.PI * 2,
            c = Math.cos(a),
            s = Math.sin(a),
            N = norm([c * nr, ny, s * nr]);
          g.p.push(c * ra, ya, s * ra, c * rb, yb, s * rb);
          g.n.push(...N, ...N);
          g.uv.push((i / n) * 4, 0, (i / n) * 4, 1);
          if (i < n) {
            const q = k + i * 2;
            g.i.push(q, q + 1, q + 2, q + 1, q + 3, q + 2);
          }
        }
      };
    ring(H, H, H, -H, 1, 0);
    ring(r, -H, r, H, -1, 0);
    ring(r, H, H, H, 0, 1);
    ring(H, -H, r, -H, 0, -1);
    return n < 13 ? flat(g) : g;
  },
  arch: m => {
    const h = m.hole ?? 0.6,
      w = h / 2,
      t = (1 - h) / 2,
      y0 = H - t - w,
      P = [
        [-H, -H],
        [-w, -H],
      ];
    for (let i = 0; i <= 14; i++) {
      const a = Math.PI - (i / 14) * Math.PI;
      P.push([Math.cos(a) * w, y0 + Math.sin(a) * w]);
    }
    P.push([w, -H], [H, -H], [H, H], [-H, H]);
    return shapes.extrude(P, 1);
  },
  hex: () => flat(shapes.cylinder(6)),
  gem: () =>
    flat(
      shapes.lathe(
        [
          [0, -H],
          [H, 0.12],
          [0.32, H],
          [0, H],
        ],
        8,
      ),
    ),
  star: m => {
    const n = (m.detail || 5) * 2,
      P = [];
    for (let i = 0; i < n; i++) {
      const a = Math.PI / 2 + (i / n) * Math.PI * 2,
        r = i % 2 ? 0.22 : H;
      P.push([Math.cos(a) * r, Math.sin(a) * r]);
    }
    return shapes.extrude(P, 1);
  },
  heart: () => {
    const P = [];
    for (let i = 0; i < 40; i++) {
      const a = (-i / 40) * Math.PI * 2,
        x = 16 * Math.sin(a) ** 3,
        y = 13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a);
      P.push([x / 32.5, (y + 2.5) / 29]);
    }
    return shapes.extrude(P, 1);
  },
  rock: m => {
    const s = (m.seed ?? 1) * 7.13;
    return lumpy(
      Math.min(4, m.detail ? Math.ceil(m.detail / 8) : 2),
      v => 0.62 + 0.75 * noise(v[0] * 1.5 + s, v[1] * 1.5, v[2] * 1.5 - s) + 0.2 * noise(v[0] * 4 + s, v[1] * 4 + s, v[2] * 4),
      true,
    );
  },
  blob: m => {
    const s = (m.seed ?? 1) * 3.71,
      k = m.detail ? Math.min(4, Math.ceil(m.detail / 8)) : 2;
    return lumpy(k, v => 0.8 + 0.42 * noise(v[0] * 2.3 + s, v[1] * 2.3 + s, v[2] * 2.3), k < 3);
  },
};
const r2 = v => Math.round(v * 100) / 100;
// what to make for a mesh: { kind, key, build, size }
export function shapeOf(m) {
  const k = m.shape || 'box',
    s = m.size || [1, 1, 1],
    d = m.detail || 0;
  if (MAKE[k]) return { kind: k, key: [d, m.hole ?? '', m.seed ?? ''].join('|'), build: () => MAKE[k](m), size: s };
  if (k === 'box') {
    const b = Math.min(m.bevel || 0, ...s.map(v => Math.abs(v) / 2));
    if (b > 1e-4) return { kind: 'box', key: 'b' + s.map(r2) + '|' + r2(b), build: () => shapes.bevel(s, b), size: s };
    return { kind: 'box', key: '', build: () => shapes.box(0), size: s };
  }
  if (k === 'capsule') {
    const tall = Math.max(1, Math.round((s[1] / Math.max(s[0], 1e-3)) * 50) / 50);
    return { kind: 'capsule', key: 'c' + tall, build: () => shapes.capsule(tall, d || 28), size: [s[0], s[0], s[2]], tall };
  }
  if (k === 'torus')
    return { kind: 'torus', key: 't' + r2((1 - (m.hole ?? 0.6)) / 4), build: () => shapes.torus((1 - (m.hole ?? 0.6)) / 4), size: s };
  const low = d && d < 13;
  if (k === 'sphere')
    return {
      kind: 'sphere',
      key: 's' + d,
      build: () =>
        d ? (low ? flat(shapes.sphere(d, Math.max(3, Math.round(d * 0.65)))) : shapes.sphere(d, Math.round(d * 0.65))) : shapes.sphere(),
      size: s,
    };
  if (k === 'cylinder' || k === 'cone')
    return {
      kind: k,
      key: 'y' + d,
      build: () => {
        const g = shapes.cylinder(Math.max(3, d || 48), k === 'cone' ? 0 : 1);
        return low ? flat(g) : g;
      },
      size: s,
    };
  return { kind: k, key: '', build: () => shapes[k](), size: s };
}
