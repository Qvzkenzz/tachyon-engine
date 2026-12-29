// Small maths used everywhere. Matrices are column-major, y is up, the camera looks along -z.
export const PI = Math.PI,
  clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x),
  lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const norm = v => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const mul4 = (o, a, b) => {
  for (let c = 0; c < 16; c += 4) {
    const x = b[c],
      y = b[c + 1],
      z = b[c + 2],
      w = b[c + 3];
    for (let r = 0; r < 4; r++) o[c + r] = a[r] * x + a[4 + r] * y + a[8 + r] * z + a[12 + r] * w;
  }
  return o;
};
export function invert4(m) {
  const o = new Float64Array(16),
    [a, b, c, d, e, f, g, h, i, j, k, l, n, p, q, r] = m,
    A = a * f - b * e,
    B = a * g - c * e,
    C = a * h - d * e,
    D = b * g - c * f,
    E = b * h - d * f,
    F = c * h - d * g,
    G = i * p - j * n,
    H = i * q - k * n,
    I = i * r - l * n,
    J = j * q - k * p,
    K = j * r - l * p,
    L = k * r - l * q;
  const t = 1 / (A * L - B * K + C * J + D * I - E * H + F * G);
  o[0] = (f * L - g * K + h * J) * t;
  o[1] = (c * K - b * L - d * J) * t;
  o[2] = (p * F - q * E + r * D) * t;
  o[3] = (k * E - j * F - l * D) * t;
  o[4] = (g * I - e * L - h * H) * t;
  o[5] = (a * L - c * I + d * H) * t;
  o[6] = (q * C - n * F - r * B) * t;
  o[7] = (i * F - k * C + l * B) * t;
  o[8] = (e * K - f * I + h * G) * t;
  o[9] = (b * I - a * K - d * G) * t;
  o[10] = (n * E - p * C + r * A) * t;
  o[11] = (j * C - i * E - l * A) * t;
  o[12] = (f * H - e * J - g * G) * t;
  o[13] = (a * J - b * H + c * G) * t;
  o[14] = (p * B - n * D - q * A) * t;
  o[15] = (i * D - j * B + k * A) * t;
  return o;
}
// quaternions are [x, y, z, w]
export const quat = {
  // the turn that takes straight up to the direction n (k: how much of it)
  from(n, k = 1) {
    const c = [n[2], 0, -n[0]],
      s = Math.hypot(c[0], c[2]),
      a = Math.atan2(s, n[1]) * k;
    return s < 1e-7 ? (n[1] < 0 ? [1, 0, 0, 0] : [0, 0, 0, 1]) : quat.axis([c[0] / s, 0, c[2] / s], a);
  },
  euler(x = 0, y = 0, z = 0) {
    // turn left/right (y), then tip (x), then roll (z)
    const a = Math.sin(x / 2),
      b = Math.cos(x / 2),
      c = Math.sin(y / 2),
      d = Math.cos(y / 2),
      e = Math.sin(z / 2),
      f = Math.cos(z / 2);
    return [a * d * f + b * c * e, b * c * f - a * d * e, b * d * e - a * c * f, b * d * f + a * c * e];
  },
  toEuler([x, y, z, w]) {
    const s = clamp(2 * (w * x - y * z), -1, 1);
    return Math.abs(s) > 0.9999
      ? [Math.asin(s), 2 * Math.atan2(y, w), 0]
      : [Math.asin(s), Math.atan2(2 * (x * z + w * y), 1 - 2 * (x * x + y * y)), Math.atan2(2 * (x * y + w * z), 1 - 2 * (x * x + z * z))];
  },
  axis(a, t) {
    const n = norm(a),
      s = Math.sin(t / 2);
    return [n[0] * s, n[1] * s, n[2] * s, Math.cos(t / 2)];
  },
  mul: (a, b) => [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
  ],
  rotate(q, v) {
    const [x, y, z, w] = q,
      a = 2 * (y * v[2] - z * v[1]),
      b = 2 * (z * v[0] - x * v[2]),
      c = 2 * (x * v[1] - y * v[0]);
    return [v[0] + w * a + y * c - z * b, v[1] + w * b + z * a - x * c, v[2] + w * c + x * b - y * a];
  },
  inverse: q => [-q[0], -q[1], -q[2], q[3]],
  normalize(q) {
    const l = Math.hypot(...q) || 1;
    return q.map(v => v / l);
  },
  slerp(a, b, t) {
    let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3],
      s = 1;
    if (d < 0) {
      d = -d;
      s = -1;
    }
    let x = 1 - t,
      y = t;
    if (d < 0.9995) {
      const o = Math.acos(d),
        q = Math.sin(o);
      x = Math.sin((1 - t) * o) / q;
      y = Math.sin(t * o) / q;
    }
    return quat.normalize([0, 1, 2, 3].map(i => a[i] * x + b[i] * y * s));
  },
  look(dir, up = [0, 1, 0]) {
    const f = norm(dir),
      r = norm(cross(up, f)),
      ok = Math.hypot(...cross(up, f)) > 1e-5,
      R = ok ? r : [1, 0, 0],
      u = cross(f, R);
    return quat.fromAxes(R, u, f);
  }, // +z faces along dir
  fromAxes(x, y, z) {
    const t = x[0] + y[1] + z[2];
    let s;
    if (t > 0) {
      s = Math.sqrt(t + 1) * 2;
      return [(y[2] - z[1]) / s, (z[0] - x[2]) / s, (x[1] - y[0]) / s, s / 4];
    }
    if (x[0] > y[1] && x[0] > z[2]) {
      s = Math.sqrt(1 + x[0] - y[1] - z[2]) * 2;
      return [s / 4, (y[0] + x[1]) / s, (z[0] + x[2]) / s, (y[2] - z[1]) / s];
    }
    if (y[1] > z[2]) {
      s = Math.sqrt(1 + y[1] - x[0] - z[2]) * 2;
      return [(y[0] + x[1]) / s, s / 4, (z[1] + y[2]) / s, (z[0] - x[2]) / s];
    }
    s = Math.sqrt(1 + z[2] - x[0] - y[1]) * 2;
    return [(z[0] + x[2]) / s, (z[1] + y[2]) / s, s / 4, (x[1] - y[0]) / s];
  },
};
export function basis(eye, target, roll = 0) {
  // right, up, forward
  const f = norm(sub(target, eye));
  let r = norm(cross(f, Math.abs(f[1]) > 0.9999 ? [0, 0, f[1] > 0 ? 1 : -1] : [0, 1, 0])),
    u = cross(r, f);
  if (roll) {
    const c = Math.cos(roll),
      s = Math.sin(roll),
      a = r;
    r = [0, 1, 2].map(i => a[i] * c + u[i] * s);
    u = [0, 1, 2].map(i => u[i] * c - a[i] * s);
  }
  return [r, u, f];
}
export const viewM = (eye, [r, u, f]) => [
  r[0],
  u[0],
  -f[0],
  0,
  r[1],
  u[1],
  -f[1],
  0,
  r[2],
  u[2],
  -f[2],
  0,
  -dot(r, eye),
  -dot(u, eye),
  dot(f, eye),
  1,
];
// Colours: '#f40', 'tomato', 0xff4400, [r, g, b] (0..1, as seen on screen) -> [r, g, b, a] as seen on screen
let ctx;
const named = new Map();
export function color(c) {
  if (c == null) return [1, 1, 1, 1];
  if (Array.isArray(c) || c instanceof Float32Array) return [c[0], c[1], c[2], c[3] ?? 1];
  if (typeof c === 'number') return [((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255, 1];
  let v = named.get(c);
  if (v) return v;
  const m = /^#([\da-f]{3,8})$/i.exec(c);
  if (m) {
    const h = m[1],
      s = h.length < 5;
    const q = i => parseInt(s ? h[i] + h[i] : h.substr(i * 2, 2), 16) / 255;
    v = [q(0), q(1), q(2), h.length === 4 || h.length === 8 ? q(3) : 1];
  } else {
    ctx ||= (typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(1, 1) : document.createElement('canvas')).getContext('2d', {
      willReadFrequently: true,
    });
    ctx.fillStyle = '#010203';
    ctx.fillStyle = c;
    if (ctx.fillStyle === '#010203' && c !== '#010203')
      (console.warn(`Tachyon: "${c}" is not a colour, so white is used.`), (ctx.fillStyle = '#fff'));
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillRect(0, 0, 1, 1);
    v = [...ctx.getImageData(0, 0, 1, 1).data].map(x => x / 255);
  }
  if (named.size > 4000) named.clear();
  named.set(c, v);
  return v;
}
export const toLinear = v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4),
  linear = c => {
    const v = color(c);
    return [toLinear(v[0]), toLinear(v[1]), toLinear(v[2]), v[3]];
  };
export const pack8 = v =>
  ((clamp(v[0]) * 255 + 0.5) |
    0 |
    (((clamp(v[1]) * 255 + 0.5) | 0) << 8) |
    (((clamp(v[2]) * 255 + 0.5) | 0) << 16) |
    (((clamp(v[3] ?? 1) * 255 + 0.5) | 0) << 24)) >>>
  0;
// repeatable random numbers and smooth noise (the same results as on the graphics chip are not promised)
export const random = (seed = 1) => {
  let a = seed >>> 0 || 1;
  const f = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  f.range = (a, b) => a + (b - a) * f();
  f.pick = l => l[(f() * l.length) | 0];
  return f;
};
const fr = x => x - Math.floor(x),
  hash = (x, y, z) => {
    let a = fr(x * 0.1031),
      b = fr(y * 0.1031),
      c = fr(z * 0.1031);
    const d = a * (c + 31.32) + b * (b + 31.32) + c * (a + 31.32);
    a += d;
    b += d;
    c += d;
    return fr((a + b) * c);
  };
export function noise(x, y = 0, z = 0) {
  const i = Math.floor(x),
    j = Math.floor(y),
    k = Math.floor(z),
    f = x - i,
    g = y - j,
    h = z - k,
    u = f * f * (3 - 2 * f),
    v = g * g * (3 - 2 * g),
    w = h * h * (3 - 2 * h),
    L = lerp;
  return L(
    L(L(hash(i, j, k), hash(i + 1, j, k), u), L(hash(i, j + 1, k), hash(i + 1, j + 1, k), u), v),
    L(L(hash(i, j, k + 1), hash(i + 1, j, k + 1), u), L(hash(i, j + 1, k + 1), hash(i + 1, j + 1, k + 1), u), v),
    w,
  );
}
