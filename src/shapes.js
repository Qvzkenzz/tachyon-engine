// Ready-made shapes, one unit across, each with simpler versions for when they are far away.
import { norm } from './math.js';
const grid = (w, h, at, flip) => {
  const p = [],
    n = [],
    uv = [],
    i = [];
  for (let y = 0; y <= h; y++)
    for (let x = 0; x <= w; x++) {
      const [a, b] = at(x / w, y / h);
      p.push(...a);
      n.push(...b);
      uv.push(x / w, y / h);
    }
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const a = y * (w + 1) + x,
        b = a + w + 1;
      flip ? i.push(a, b, a + 1, a + 1, b, b + 1) : i.push(a, a + 1, b, a + 1, b + 1, b);
    }
  return { p, n, uv, i };
};
const join = (...g) => {
  const o = { p: [], n: [], uv: [], i: [] };
  for (const q of g) {
    const b = o.p.length / 3;
    for (const v of q.p) o.p.push(v);
    for (const v of q.n) o.n.push(v);
    for (const v of q.uv) o.uv.push(v);
    for (const v of q.i) o.i.push(v + b);
  }
  return o;
};
const lods = (make, list, at) => {
    const g = make(...list[0]);
    g.lods = list.slice(1).map(l => make(...l));
    g.lodAt = at || [0.3, 0.1, 0.03];
    return g;
  },
  TAU = Math.PI * 2;
export const shapes = {
  box(round = 0, seg = 4) {
    if (round > 0) return lods(s => shapes._box(Math.min(round, 0.5), s), [[seg], [2], [1]], [0.22, 0.06, 0.02]);
    return shapes._box(0, 0);
  },
  _box(r, seg) {
    const o = { p: [], n: [], uv: [], i: [] },
      n = r ? seg * 2 + 1 : 1,
      h = 0.5 - r;
    if (!r) o.cube = true; // the three sides that face +x, +y and +z come first (see HALF in shaders.js)
    for (const f of [1, 3, 5, 0, 2, 4]) {
      const ax = f >> 1,
        s = f & 1 ? 1 : -1,
        b = o.p.length / 3;
      for (let y = 0; y <= n; y++)
        for (let x = 0; x <= n; x++) {
          const at = k => {
              if (!r) return k / n - 0.5;
              const lo = k <= seg;
              return (lo ? -h : h) + (lo ? -1 + k / seg : (k - seg - 1) / seg) * r;
            },
            p = [0, 0, 0];
          p[ax] = s * 0.5;
          p[(ax + 1) % 3] = at(x);
          p[(ax + 2) % 3] = at(y);
          const u = ax === 0 ? [0.5 - s * p[2], 0.5 - p[1]] : ax === 1 ? [p[0] + 0.5, 0.5 + s * p[2]] : [0.5 + s * p[0], 0.5 - p[1]];
          let m = [0, 0, 0];
          m[ax] = s;
          if (r) {
            const c = p.map(q => Math.max(-h, Math.min(h, q)));
            m = norm([p[0] - c[0], p[1] - c[1], p[2] - c[2]]);
            for (let k = 0; k < 3; k++) p[k] = c[k] + m[k] * r;
          }
          o.p.push(...p);
          o.n.push(...m);
          o.uv.push(...u);
        }
      for (let y = 0; y < n; y++)
        for (let x = 0; x < n; x++) {
          const a = b + y * (n + 1) + x,
            d = a + n + 1;
          s > 0 ? o.i.push(a, a + 1, d, a + 1, d + 1, d) : o.i.push(a, d, a + 1, a + 1, d, d + 1);
        }
    }
    return o;
  },
  // a box of real size [w, h, d] whose rounded edges keep the same width all round. It comes back one unit big, ready to be given that size.
  bevel([w, h, d], r = 0.1) {
    const S = [w, h, d],
      q = Math.min(r, w / 2, h / 2, d / 2),
      m = k => {
        const g = shapes._box(0.25, k);
        for (let i = 0; i < g.p.length; i += 3) {
          const n = [0, 1, 2].map(j => g.n[i + j]),
            z = norm(n.map((v, j) => v * S[j]));
          for (let j = 0; j < 3; j++) {
            const c = Math.sign(g.p[i + j] - n[j] * 0.25);
            g.p[i + j] = (c * (S[j] / 2 - q) + n[j] * q) / S[j];
            g.n[i + j] = z[j];
          }
        }
        return g;
      };
    return lods(m, [[3], [1]], [0.05]);
  },
  facet(g) {
    const p = [],
      n = [],
      uv = [],
      c = [],
      i = [];
    for (let t = 0; t < g.i.length; t += 3) {
      const [a, b, d] = [0, 1, 2].map(k => [0, 1, 2].map(j => g.p[g.i[t + k] * 3 + j])),
        u = b.map((v, j) => v - a[j]),
        v = d.map((x, j) => x - a[j]),
        m = norm([u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]);
      for (let k = 0; k < 3; k++) {
        const e = g.i[t + k];
        p.push(g.p[e * 3], g.p[e * 3 + 1], g.p[e * 3 + 2]);
        n.push(...m);
        uv.push(g.uv ? g.uv[e * 2] : 0, g.uv ? g.uv[e * 2 + 1] : 0);
        if (g.c) c.push(...[0, 1, 2, 3].map(j => g.c[e * 4 + j]));
        i.push(i.length);
      }
    }
    return { p, n, uv, i, ...(g.c ? { c } : {}) };
  }, // flat faces, for a low-poly look
  sphere(w = 56, h = 36) {
    const m = (w, h) =>
      grid(
        w,
        h,
        (u, v) => {
          const t = v * Math.PI,
            a = u * TAU,
            n = [Math.sin(t) * Math.cos(a), Math.cos(t), -Math.sin(t) * Math.sin(a)];
          return [n.map(q => q * 0.5), n];
        },
        true,
      );
    return lods(m, [
      [w, h],
      [Math.min(w, 22), Math.min(h, 14)],
      [Math.min(w, 11), Math.min(h, 7)],
      [6, 4],
    ]);
  },
  capsule(height = 2, seg = 28) {
    // width 1, total height given
    const c = Math.max(0, height / 2 - 0.5),
      m = s => {
        const r = Math.max(3, s >> 2);
        return grid(
          s,
          r * 2 + 1,
          (u, v) => {
            const k = Math.round(v * (r * 2 + 1)),
              top = k <= r,
              t = ((top ? k / r : 1 + (k - r - 1) / r) * Math.PI) / 2,
              a = u * TAU,
              n = [Math.sin(t) * Math.cos(a), Math.cos(t), -Math.sin(t) * Math.sin(a)];
            return [[n[0] * 0.5, n[1] * 0.5 + (top ? c : -c), n[2] * 0.5], n];
          },
          true,
        );
      };
    return lods(m, [[seg], [16], [8]]);
  },
  cylinder(seg = 48, top = 1) {
    const m = s => {
      const k = 1 - top,
        side = grid(
          s,
          1,
          (u, v) => {
            const a = u * TAU,
              c = Math.cos(a),
              d = -Math.sin(a),
              r = (v ? 1 : top) * 0.5;
            return [[c * r, 0.5 - v, d * r], norm([c, k * 0.5, d])];
          },
          true,
        ),
        cap = (y, r) => {
          const o = { p: [0, y * 0.5, 0], n: [0, y, 0], uv: [0.5, 0.5], i: [] };
          for (let i = 0; i <= s; i++) {
            const a = (i / s) * TAU;
            o.p.push(Math.cos(a) * r * 0.5, y * 0.5, -Math.sin(a) * r * 0.5);
            o.n.push(0, y, 0);
            o.uv.push(0.5 + Math.cos(a) * 0.5, 0.5 + Math.sin(a) * 0.5 * y);
            if (i) y > 0 ? o.i.push(0, i, i + 1) : o.i.push(0, i + 1, i);
          }
          return o;
        };
      return join(side, ...(top > 0 ? [cap(1, top)] : []), cap(-1, 1));
    };
    return lods(m, [[seg], [18], [8]]);
  },
  cone(seg = 36) {
    return shapes.cylinder(seg, 0);
  },
  torus(tube = 0.16, a = 56, b = 22) {
    const R = 0.5 - tube,
      m = (a, b) =>
        grid(
          a,
          b,
          (u, v) => {
            const s = u * TAU,
              w = v * TAU,
              n = [Math.cos(w) * Math.cos(s), Math.sin(w), -Math.cos(w) * Math.sin(s)];
            return [[R * Math.cos(s) + tube * n[0], tube * n[1], -R * Math.sin(s) + tube * n[2]], n];
          },
          false,
        );
    return lods(m, [
      [a, b],
      [28, 12],
      [14, 7],
    ]);
  },
  plane(seg = 1) {
    return grid(
      seg,
      seg,
      (u, v) => [
        [u - 0.5, 0, v - 0.5],
        [0, 1, 0],
      ],
      true,
    );
  },
  card() {
    return {
      p: [-0.5, 0.5, 0, 0.5, 0.5, 0, -0.5, -0.5, 0, 0.5, -0.5, 0],
      n: [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1],
      uv: [0, 0, 1, 0, 0, 1, 1, 1],
      i: [0, 2, 1, 1, 2, 3],
    };
  },
  ground(size = 100, seg = 100, height = () => 0) {
    // height(x, z) in world units
    const n = seg + 1,
      p = new Float32Array(n * n * 3),
      uv = new Float32Array(n * n * 2),
      N = new Float32Array(n * n * 3),
      i = new Uint32Array(seg * seg * 6),
      s = size / seg;
    let k = 0;
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++, k++) {
        const a = x * s - size / 2,
          b = y * s - size / 2,
          h = height(a, b),
          e = s * 0.5;
        p[k * 3] = a;
        p[k * 3 + 1] = h;
        p[k * 3 + 2] = b;
        uv[k * 2] = x / seg;
        uv[k * 2 + 1] = y / seg;
        const q = norm([height(a - e, b) - height(a + e, b), 2 * e, height(a, b - e) - height(a, b + e)]);
        N.set(q, k * 3);
      }
    k = 0;
    for (let y = 0; y < seg; y++)
      for (let x = 0; x < seg; x++) {
        const a = y * n + x,
          b = a + n;
        i[k++] = a;
        i[k++] = b;
        i[k++] = a + 1;
        i[k++] = a + 1;
        i[k++] = b;
        i[k++] = b + 1;
      }
    return { p, n: N, uv, i };
  },
  tube(path, radius = 0.1, seg = 10, closed = false) {
    // a pipe through a list of points
    const m = path.length,
      T = path.map((p, i) => {
        const a = path[closed ? (i + m - 1) % m : Math.max(0, i - 1)],
          b = path[closed ? (i + 1) % m : Math.min(m - 1, i + 1)];
        return norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
      });
    let u = Math.abs(T[0][1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    const U = T.map(t => {
        const d = u[0] * t[0] + u[1] * t[1] + u[2] * t[2];
        return (u = norm([u[0] - t[0] * d, u[1] - t[1] * d, u[2] - t[2] * d]));
      }),
      rows = closed ? m : m - 1;
    return grid(
      seg,
      rows,
      (s, v) => {
        const i = Math.round(v * rows) % m,
          t = T[i],
          a = U[i],
          b = [t[1] * a[2] - t[2] * a[1], t[2] * a[0] - t[0] * a[2], t[0] * a[1] - t[1] * a[0]],
          w = s * TAU,
          c = Math.cos(w),
          d = Math.sin(w),
          n = [a[0] * c + b[0] * d, a[1] * c + b[1] * d, a[2] * c + b[2] * d],
          r = typeof radius === 'function' ? radius(v) : radius,
          p = path[i];
        return [[p[0] + n[0] * r, p[1] + n[1] * r, p[2] + n[2] * r], n];
      },
      false,
    );
  },
  lathe(outline, seg = 32) {
    if (outline[0][1] < outline[outline.length - 1][1]) outline = [...outline].reverse();
    return grid(
      seg,
      outline.length - 1,
      (u, v) => {
        const k = Math.round(v * (outline.length - 1)),
          a = u * TAU,
          [r, y] = outline[k],
          p = outline[Math.max(0, k - 1)],
          q = outline[Math.min(outline.length - 1, k + 1)],
          n = norm([p[1] - q[1], q[0] - p[0], 0]);
        return [
          [r * Math.cos(a), y, -r * Math.sin(a)],
          [n[0] * Math.cos(a), n[1], -n[0] * Math.sin(a)],
        ];
      },
      true,
    );
  }, // [[radius, height], ...] from top to bottom
  extrude(points, depth = 1) {
    // a flat outline (counter-clockwise [x, y] pairs) pulled into a solid
    const n = points.length,
      o = { p: [], n: [], uv: [], i: [] },
      tri = ears(points);
    for (const s of [1, -1]) {
      const b = o.p.length / 3;
      for (const [x, y] of points) {
        o.p.push(x, y, (s * depth) / 2);
        o.n.push(0, 0, s);
        o.uv.push(x, -y);
      }
      for (let k = 0; k < tri.length; k += 3)
        s > 0 ? o.i.push(b + tri[k], b + tri[k + 1], b + tri[k + 2]) : o.i.push(b + tri[k], b + tri[k + 2], b + tri[k + 1]);
    }
    for (let k = 0; k < n; k++) {
      const a = points[k],
        c = points[(k + 1) % n],
        m = norm([c[1] - a[1], a[0] - c[0], 0]),
        b = o.p.length / 3;
      for (const [q, z] of [
        [a, 1],
        [c, 1],
        [a, -1],
        [c, -1],
      ]) {
        o.p.push(q[0], q[1], (z * depth) / 2);
        o.n.push(...m);
        o.uv.push(q === a ? 0 : 1, z > 0 ? 0 : 1);
      }
      o.i.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
    }
    return o;
  },
  join,
};
function ears(p) {
  const n = p.length,
    V = p.map((_, i) => i),
    out = [];
  const area = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  if (p.reduce((s, a, i) => s + a[0] * p[(i + 1) % n][1] - a[1] * p[(i + 1) % n][0], 0) < 0) V.reverse();
  let guard = n * n;
  while (V.length > 3 && guard--) {
    for (let i = 0; i < V.length; i++) {
      const a = V[(i + V.length - 1) % V.length],
        b = V[i],
        c = V[(i + 1) % V.length];
      if (area(p[a], p[b], p[c]) <= 1e-9) continue;
      if (
        V.some(
          k => k !== a && k !== b && k !== c && area(p[a], p[b], p[k]) >= 0 && area(p[b], p[c], p[k]) >= 0 && area(p[c], p[a], p[k]) >= 0,
        )
      )
        continue;
      out.push(a, b, c);
      V.splice(i, 1);
      break;
    }
  }
  out.push(...V.slice(0, 3));
  return out;
}
