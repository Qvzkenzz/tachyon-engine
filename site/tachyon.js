// src/math.js
var clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
var lerp = (a, b, t) => a + (b - a) * t;
var smoothstep2 = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
var norm = (v) => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
var cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
var dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
var sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
var mul4 = (o, a, b) => {
  for (let c = 0; c < 16; c += 4) {
    const x = b[c], y = b[c + 1], z = b[c + 2], w = b[c + 3];
    for (let r = 0; r < 4; r++) o[c + r] = a[r] * x + a[4 + r] * y + a[8 + r] * z + a[12 + r] * w;
  }
  return o;
};
function invert4(m) {
  const o = new Float64Array(16), [a, b, c, d, e, f, g, h, i, j, k, l, n, p, q, r] = m, A = a * f - b * e, B = a * g - c * e, C = a * h - d * e, D = b * g - c * f, E = b * h - d * f, F = c * h - d * g, G = i * p - j * n, H = i * q - k * n, I2 = i * r - l * n, J = j * q - k * p, K = j * r - l * p, L = k * r - l * q;
  const t = 1 / (A * L - B * K + C * J + D * I2 - E * H + F * G);
  o[0] = (f * L - g * K + h * J) * t;
  o[1] = (c * K - b * L - d * J) * t;
  o[2] = (p * F - q * E + r * D) * t;
  o[3] = (k * E - j * F - l * D) * t;
  o[4] = (g * I2 - e * L - h * H) * t;
  o[5] = (a * L - c * I2 + d * H) * t;
  o[6] = (q * C - n * F - r * B) * t;
  o[7] = (i * F - k * C + l * B) * t;
  o[8] = (e * K - f * I2 + h * G) * t;
  o[9] = (b * I2 - a * K - d * G) * t;
  o[10] = (n * E - p * C + r * A) * t;
  o[11] = (j * C - i * E - l * A) * t;
  o[12] = (f * H - e * J - g * G) * t;
  o[13] = (a * J - b * H + c * G) * t;
  o[14] = (p * B - n * D - q * A) * t;
  o[15] = (i * D - j * B + k * A) * t;
  return o;
}
var quat = {
  // the turn that takes straight up to the direction n (k: how much of it)
  from(n, k = 1) {
    const c = [n[2], 0, -n[0]], s = Math.hypot(c[0], c[2]), a = Math.atan2(s, n[1]) * k;
    return s < 1e-7 ? n[1] < 0 ? [1, 0, 0, 0] : [0, 0, 0, 1] : quat.axis([c[0] / s, 0, c[2] / s], a);
  },
  euler(x = 0, y = 0, z = 0) {
    const a = Math.sin(x / 2), b = Math.cos(x / 2), c = Math.sin(y / 2), d = Math.cos(y / 2), e = Math.sin(z / 2), f = Math.cos(z / 2);
    return [a * d * f + b * c * e, b * c * f - a * d * e, b * d * e - a * c * f, b * d * f + a * c * e];
  },
  toEuler([x, y, z, w]) {
    const s = clamp(2 * (w * x - y * z), -1, 1);
    return Math.abs(s) > 0.9999 ? [Math.asin(s), 2 * Math.atan2(y, w), 0] : [Math.asin(s), Math.atan2(2 * (x * z + w * y), 1 - 2 * (x * x + y * y)), Math.atan2(2 * (x * y + w * z), 1 - 2 * (x * x + z * z))];
  },
  axis(a, t) {
    const n = norm(a), s = Math.sin(t / 2);
    return [n[0] * s, n[1] * s, n[2] * s, Math.cos(t / 2)];
  },
  mul: (a, b) => [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]
  ],
  rotate(q, v) {
    const [x, y, z, w] = q, a = 2 * (y * v[2] - z * v[1]), b = 2 * (z * v[0] - x * v[2]), c = 2 * (x * v[1] - y * v[0]);
    return [v[0] + w * a + y * c - z * b, v[1] + w * b + z * a - x * c, v[2] + w * c + x * b - y * a];
  },
  inverse: (q) => [-q[0], -q[1], -q[2], q[3]],
  normalize(q) {
    const l = Math.hypot(...q) || 1;
    return q.map((v) => v / l);
  },
  slerp(a, b, t) {
    let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3], s = 1;
    if (d < 0) {
      d = -d;
      s = -1;
    }
    let x = 1 - t, y = t;
    if (d < 0.9995) {
      const o = Math.acos(d), q = Math.sin(o);
      x = Math.sin((1 - t) * o) / q;
      y = Math.sin(t * o) / q;
    }
    return quat.normalize([0, 1, 2, 3].map((i) => a[i] * x + b[i] * y * s));
  },
  look(dir, up = [0, 1, 0]) {
    const f = norm(dir), r = norm(cross(up, f)), ok = Math.hypot(...cross(up, f)) > 1e-5, R2 = ok ? r : [1, 0, 0], u = cross(f, R2);
    return quat.fromAxes(R2, u, f);
  },
  // +z faces along dir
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
  }
};
function basis(eye, target, roll = 0) {
  const f = norm(sub(target, eye));
  let r = norm(cross(f, Math.abs(f[1]) > 0.9999 ? [0, 0, f[1] > 0 ? 1 : -1] : [0, 1, 0])), u = cross(r, f);
  if (roll) {
    const c = Math.cos(roll), s = Math.sin(roll), a = r;
    r = [0, 1, 2].map((i) => a[i] * c + u[i] * s);
    u = [0, 1, 2].map((i) => u[i] * c - a[i] * s);
  }
  return [r, u, f];
}
var viewM = (eye, [r, u, f]) => [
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
  1
];
var ctx;
var named = /* @__PURE__ */ new Map();
function color(c) {
  if (c == null) return [1, 1, 1, 1];
  if (Array.isArray(c) || c instanceof Float32Array) return [c[0], c[1], c[2], c[3] ?? 1];
  if (typeof c === "number") return [(c >> 16 & 255) / 255, (c >> 8 & 255) / 255, (c & 255) / 255, 1];
  let v = named.get(c);
  if (v) return v;
  const m = /^#([\da-f]{3,8})$/i.exec(c);
  if (m) {
    const h = m[1], s = h.length < 5;
    const q = (i) => parseInt(s ? h[i] + h[i] : h.substr(i * 2, 2), 16) / 255;
    v = [q(0), q(1), q(2), h.length === 4 || h.length === 8 ? q(3) : 1];
  } else {
    ctx ||= (typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(1, 1) : document.createElement("canvas")).getContext("2d", {
      willReadFrequently: true
    });
    ctx.fillStyle = "#010203";
    ctx.fillStyle = c;
    if (ctx.fillStyle === "#010203" && c !== "#010203")
      console.warn(`Tachyon: "${c}" is not a colour, so white is used.`), ctx.fillStyle = "#fff";
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillRect(0, 0, 1, 1);
    v = [...ctx.getImageData(0, 0, 1, 1).data].map((x) => x / 255);
  }
  if (named.size > 4e3) named.clear();
  named.set(c, v);
  return v;
}
var toLinear = (v) => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
var linear = (c) => {
  const v = color(c);
  return [toLinear(v[0]), toLinear(v[1]), toLinear(v[2]), v[3]];
};
var pack8 = (v) => (clamp(v[0]) * 255 + 0.5 | 0 | (clamp(v[1]) * 255 + 0.5 | 0) << 8 | (clamp(v[2]) * 255 + 0.5 | 0) << 16 | (clamp(v[3] ?? 1) * 255 + 0.5 | 0) << 24) >>> 0;
var random = (seed = 1) => {
  let a = seed >>> 0 || 1;
  const f = () => {
    a = a + 1831565813 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
  f.range = (a2, b) => a2 + (b - a2) * f();
  f.pick = (l) => l[f() * l.length | 0];
  return f;
};
var fr = (x) => x - Math.floor(x);
var hash = (x, y, z) => {
  let a = fr(x * 0.1031), b = fr(y * 0.1031), c = fr(z * 0.1031);
  const d = a * (c + 31.32) + b * (b + 31.32) + c * (a + 31.32);
  a += d;
  b += d;
  c += d;
  return fr((a + b) * c);
};
function noise2(x, y = 0, z = 0) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), f = x - i, g = y - j, h = z - k, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g), w = h * h * (3 - 2 * h), L = lerp;
  return L(
    L(L(hash(i, j, k), hash(i + 1, j, k), u), L(hash(i, j + 1, k), hash(i + 1, j + 1, k), u), v),
    L(L(hash(i, j, k + 1), hash(i + 1, j, k + 1), u), L(hash(i, j + 1, k + 1), hash(i + 1, j + 1, k + 1), u), v),
    w
  );
}

// src/shaders.js
function pre(src, defs = {}) {
  const out = [], stack = [];
  let on = true;
  for (const line of src.split("\n")) {
    const m = /^\s*#(if|else|endif)\s*(!?)\s*(\w*)/.exec(line);
    if (!m) {
      if (on) out.push(line);
      continue;
    }
    if (m[1] === "if") {
      const c = !!defs[m[3]] !== !!m[2];
      stack.push([on, c]);
      on = on && c;
    } else if (m[1] === "else") {
      const t = stack[stack.length - 1];
      on = t[0] && !t[1];
    } else on = stack.pop()[0];
  }
  return out.join("\n");
}
var T = {
  vec2f: "vec2",
  vec3f: "vec3",
  vec4f: "vec4",
  vec2u: "uvec2",
  vec3u: "uvec3",
  vec4u: "uvec4",
  vec2i: "ivec2",
  vec3i: "ivec3",
  f32: "float",
  u32: "uint",
  i32: "int",
  mat4x4f: "mat4",
  mat3x3f: "mat3",
  dpdx: "dFdx",
  dpdy: "dFdy",
  inverseSqrt: "inversesqrt",
  atan2: "atan"
};
function toGLSL(src) {
  return src.replace(
    /struct (\w+) \{([^}]*)\};/g,
    (_, n, b) => `struct ${n} {${b.split(",").map((f) => f.trim()).filter(Boolean).map((f) => {
      const [k, t] = f.split(":");
      return ` ${t.trim()} ${k.trim()};`;
    }).join("")} };`
  ).replace(
    /\bfn (\w+)\(([^)]*)\)\s*(?:->\s*(\w+))?\s*\{/g,
    (_, n, a, r) => `${r || "void"} ${n}(${a.split(",").map((p) => p.trim()).filter(Boolean).map((p) => {
      const [k, t] = p.split(":");
      return `${t.trim()} ${k.trim()}`;
    }).join(", ")}) {`
  ).replace(/\bconst (\w+): (\w+)/g, "const $2 $1").replace(/\b(?:let|var) (\w+): (\w+)/g, "$2 $1").replace(/\b(vec[234][fui]|[fui]32|mat[34]x[34]f|dpdx|dpdy|inverseSqrt|atan2)\b/g, (m) => T[m]);
}
var FIELDS = [
  "cam",
  "right",
  "up",
  "fwd",
  "sunDir",
  "sunCol",
  "fogCol",
  "fog",
  "misc",
  "env",
  "light",
  "splits",
  "shadow",
  "texels",
  "look",
  "grade",
  "wind",
  "air",
  "gi0",
  "gi1",
  "gi2",
  "clip"
];
var FRAME_FLOATS = 16 + FIELDS.length * 4 + 128;
var AT = Object.fromEntries(FIELDS.map((f, i) => [f, 16 + i * 4]));
AT.shadowVP = 16 + FIELDS.length * 4;
var FRAME_WGSL = `struct Frame { vp: mat4x4f, ${FIELDS.map((f) => f + ": vec4f").join(", ")}, shadowVP: array<mat4x4f, 8> };`;
var FRAME_GLSL = `layout(std140) uniform Frame { mat4 vp; ${FIELDS.map((f) => `vec4 ${f};`).join(" ")} mat4 shadowVP[8]; } F;`;
var SKY_FIELDS = ["sun", "par", "zenith", "horizon", "ground", "cloud", "a", "b"];
var SKY_WGSL = `struct Sky { ${SKY_FIELDS.map((f) => f + ": vec4f").join(", ")} };`;
var SKY_GLSL = `layout(std140) uniform Sky { ${SKY_FIELDS.map((f) => `vec4 ${f};`).join(" ")} } S;`;
var BASE = (
  /* wgsl */
  `
const PI: f32 = 3.14159265;
fn sat(x: f32) -> f32 { return clamp(x, 0.0, 1.0); }
fn pow5(x: f32) -> f32 { let y: f32 = x * x; return y * y * x; }
fn qrot(q: vec4f, v: vec3f) -> vec3f { let t: vec3f = 2.0 * cross(q.xyz, v); return v + q.w * t + cross(q.xyz, t); }
fn rot(q: vec4f) -> vec4f { if (q.w < 1.5) { return q; } return vec4f(0.0, sin(q.y * 0.5), 0.0, cos(q.y * 0.5)); }
fn hash(p: vec3f) -> f32 { var q: vec3f = fract(p * 0.1031); q += dot(q, q.zyx + 31.32); return fract((q.x + q.y) * q.z); }
fn noise(p: vec3f) -> f32 {
  let i: vec3f = floor(p); let f: vec3f = fract(p); let u: vec3f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3f(1.0, 0.0, 0.0)), u.x), mix(hash(i + vec3f(0.0, 1.0, 0.0)), hash(i + vec3f(1.0, 1.0, 0.0)), u.x), u.y),
    mix(mix(hash(i + vec3f(0.0, 0.0, 1.0)), hash(i + vec3f(1.0, 0.0, 1.0)), u.x), mix(hash(i + vec3f(0.0, 1.0, 1.0)), hash(i + vec3f(1.0, 1.0, 1.0)), u.x), u.y), u.z);
}
fn ign(p: vec2f) -> f32 { return fract(52.9829189 * fract(dot(p, vec2f(0.06711056, 0.00583715)))); }
`
);
var TONE = (
  /* wgsl */
  `
fn toneMap(x: vec3f, kind: f32) -> vec3f {
  if (kind < 0.5) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), vec3f(0.0), vec3f(1.0)); }
  if (kind < 1.5) { // AgX
    var v: vec3f = vec3f(dot(x, vec3f(0.842479, 0.0784336, 0.0792237)), dot(x, vec3f(0.0423282, 0.878468, 0.0791661)), dot(x, vec3f(0.0423756, 0.0784336, 0.879142)));
    v = clamp((log2(max(v, vec3f(1e-10))) + 12.47393) / 16.5, vec3f(0.0), vec3f(1.0)); let v2: vec3f = v * v; let v4: vec3f = v2 * v2;
    v = 15.5 * v4 * v2 - 40.14 * v4 * v + 31.96 * v4 - 6.868 * v2 * v + 0.4298 * v2 + 0.1191 * v - 0.00232;
    let l: f32 = dot(v, vec3f(0.2126, 0.7152, 0.0722)); v = l + (v - l) * 1.25;
    v = vec3f(dot(v, vec3f(1.196879, -0.0980208, -0.0990297)), dot(v, vec3f(-0.0528968, 1.151903, -0.0989611)), dot(v, vec3f(-0.0529716, -0.0980434, 1.151073)));
    return pow(clamp(v, vec3f(0.0), vec3f(1.0)), vec3f(2.2));
  }
  if (kind < 2.5) { // Khronos neutral: keeps product colours true
    let m: f32 = min(x.r, min(x.g, x.b)); var o: f32 = 0.04; if (m < 0.08) { o = m - 6.25 * m * m; }
    var c: vec3f = x - o; let p: f32 = max(c.r, max(c.g, c.b)); if (p < 0.76) { return max(c, vec3f(0.0)); }
    let np: f32 = 1.0 - 0.0576 / (p + 0.24 - 0.76); c *= np / p; let g: f32 = 1.0 - 1.0 / (0.15 * (p - np) + 1.0); return mix(c, vec3f(np), g);
  }
  if (kind < 3.5) { return clamp(x, vec3f(0.0), vec3f(1.0)); }
  if (kind < 4.5) { // the ACES curve other engines use
    let y: vec3f = x / 0.6; var v: vec3f = vec3f(dot(y, vec3f(0.59719, 0.35458, 0.04823)), dot(y, vec3f(0.076, 0.90834, 0.01566)), dot(y, vec3f(0.0284, 0.13383, 0.83777)));
    v = (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.432951) + 0.238081); return clamp(vec3f(dot(v, vec3f(1.60475, -0.53108, -0.07367)), dot(v, vec3f(-0.10208, 1.10813, -0.00605)), dot(v, vec3f(-0.00327, -0.07276, 1.07602))), vec3f(0.0), vec3f(1.0));
  }
  return clamp(x / (1.0 + x), vec3f(0.0), vec3f(1.0));
}
fn encode1(c: f32) -> f32 { if (c < 0.0031308) { return c * 12.92; } return 1.055 * pow(c, 1.0 / 2.4) - 0.055; }
fn encode(c: vec3f) -> vec3f { return vec3f(encode1(c.r), encode1(c.g), encode1(c.b)); }
fn decode(c: vec3f) -> vec3f { return pow(max((c + 0.055) / 1.055, vec3f(0.0)), vec3f(2.4)) * step(vec3f(0.04045), c) + c / 12.92 * (1.0 - step(vec3f(0.04045), c)); }
// look = tone map, contrast, saturation, warmth
fn display(c0: vec3f) -> vec3f {
  var c: vec3f = c0 * F.misc.z; c *= vec3f(1.0 + F.look.w * 0.16, 1.0, 1.0 - F.look.w * 0.2);
  c = toneMap(c, F.look.x); let l: f32 = dot(c, vec3f(0.2126, 0.7152, 0.0722)); c = max(mix(vec3f(l), c, F.look.z), vec3f(0.0));
  c = encode(c); return clamp((c - 0.5) * F.look.y + 0.5, vec3f(0.0), vec3f(1.0));
}
`
);
var VERTEX = (
  /* wgsl */
  `
struct VO { clip: vec4f, world: vec3f, n: vec3f, uv: vec2f, col: vec4f, mat: u32, id: u32 };
fn oct(e: vec2f) -> vec3f {
  var v: vec3f = vec3f(e.x, e.y, 1.0 - abs(e.x) - abs(e.y)); let t: f32 = max(-v.z, 0.0);
  if (v.x >= 0.0) { v.x -= t; } else { v.x += t; } if (v.y >= 0.0) { v.y -= t; } else { v.y += t; } return v;
}
/*OWN*/
/*SHAPE*/
#if SKIN
fn vertex(p0: vec3f, no: vec2f, uv: vec2f, col: vec4f, id: u32, j: vec4u, w: vec4f) -> VO {
#else
fn vertex(p0: vec3f, no: vec2f, uv: vec2f, col: vec4f, id: u32) -> VO {
#endif
  var p: vec3f = p0; var n: vec3f = oct(no);
#if STREAM
  let i0: vec4u = inB; let i1: vec4u = vec4u(0u, inC.z, inB.w, inJ);
#else
  let i0: vec4u = itAt(id * 2u); let i1: vec4u = itAt(id * 2u + 1u);
#endif
#if SKIN
  if (i1.w > 0u) {
    let b: u32 = i1.w - 1u; let a: u32 = (b + j.x) * 3u; let c: u32 = (b + j.y) * 3u; let d: u32 = (b + j.z) * 3u; let e: u32 = (b + j.w) * 3u;
    let r0: vec4f = palAt(a) * w.x + palAt(c) * w.y + palAt(d) * w.z + palAt(e) * w.w;
    let r1: vec4f = palAt(a + 1u) * w.x + palAt(c + 1u) * w.y + palAt(d + 1u) * w.z + palAt(e + 1u) * w.w;
    let r2: vec4f = palAt(a + 2u) * w.x + palAt(c + 2u) * w.y + palAt(d + 2u) * w.z + palAt(e + 2u) * w.w;
    let q: vec4f = vec4f(p, 1.0); p = vec3f(dot(r0, q), dot(r1, q), dot(r2, q)); n = vec3f(dot(r0.xyz, n), dot(r1.xyz, n), dot(r2.xyz, n));
  }
#endif
#if STREAM
  let t: vec4f = inA; let q4: vec4f = vec4f(unpackSnorm2x16(inC.x), unpackSnorm2x16(inC.y));
#else
  let t: vec4f = xfAt(i0.w * 2u); let q4: vec4f = xfAt(i0.w * 2u + 1u);
#endif
  let sc: vec3f = vec3f(asf(i0.x), asf(i0.y), asf(i0.z));
#if HALF
  // You never see more than three sides of a box, so only three are drawn, each turned to the side that faces the viewer. Half the work, the same picture.
  let who: vec4f = eyeAt(); let e: vec3f = qrot(vec4f(-q4.xyz, q4.w), who.xyz - t.xyz * who.w); let big: vec3f = abs(sc * t.w); var s: vec3f = vec3f(1.0); if (e.x < 0.0) { s.x = -1.0; } if (e.y < 0.0) { s.y = -1.0; } if (e.z < 0.0) { s.z = -1.0; }
  if (s.x * s.y * s.z < 0.0) { if (n.x > 0.5) { p = p.xzy; } else { if (n.y > 0.5) { p = p.zyx; } else { p = p.yxz; } } }
  if (who.w > 0.5 && max(abs(e.x) / big.x, max(abs(e.y) / big.y, abs(e.z) / big.z)) < 0.5) { p = vec3f(0.0); } // from inside there is nothing to see
  var world: vec3f = t.xyz + qrot(q4, p * s * big); n = qrot(q4, n * s);
#else
  var world: vec3f = t.xyz + qrot(q4, p * sc * t.w); n = normalize(qrot(q4, n / sc));
#endif
#if SHAPE
  W0 = matAt(i1.y * 7u + 5u); W1 = matAt(i1.y * 7u + 6u);
  { // displace, then rebuild the normal from two neighbours
    let up: vec3f = vec3f(0.0, 1.0, 0.0); var tx: vec3f = cross(n, vec3f(0.0, 0.0, 1.0)); if (dot(tx, tx) < 0.01) { tx = cross(n, up); } tx = normalize(tx); let ty: vec3f = cross(n, tx); let h: f32 = 0.05;
    let a: vec3f = userShape(world, n, uv, id); let b: vec3f = userShape(world + tx * h, n, uv, id); let c: vec3f = userShape(world + ty * h, n, uv, id);
    let m: vec3f = cross(b - a, c - a); if (dot(m, m) > 1e-12) { n = normalize(m) * sign(dot(m, cross(tx, ty))); if (dot(n, cross(tx, ty)) < 0.0) { n = -n; } } world = a;
  }
#endif
#if WATER
  W0 = matAt(i1.y * 7u + 5u); W1 = matAt(i1.y * 7u + 6u); { let e: f32 = sat(1.0 - length(world - F.cam.xyz) / max(W1.w, 1.0)); if (e > 0.0) { world.y += swell(world.xz, F.cam.w, 6).x * e; } }
#endif
  let tint: vec4f = unpack8(i1.z);
  return VO(toClip(world), world, n, uv, vec4f(decode8(tint.rgb), tint.a) * col, i1.y, id);
}
`
);
var LIGHTING = (
  /* wgsl */
  `
/*OWN2*/
struct Surf { c: vec3f, a: f32, rough: f32, metal: f32, glow: vec3f, ao: f32, n: vec3f };
struct Lo { d: vec3f, s: vec3f };
/*SURFACE*/
fn pcf(layer: i32, uv0: vec2f, z: f32) -> f32 { // 5x5 filter in 9 taps
  let px: f32 = F.shadow.x; let uv: vec2f = uv0 / px + 0.5; let b0: vec2f = floor(uv); let s: f32 = uv.x - b0.x; let t: f32 = uv.y - b0.y; let b: vec2f = (b0 - 0.5) * px;
  let a0: f32 = 4.0 - 3.0 * s; let a1: f32 = 7.0; let a2: f32 = 1.0 + 3.0 * s; let c0: f32 = 4.0 - 3.0 * t; let c1: f32 = 7.0; let c2: f32 = 1.0 + 3.0 * t;
  let u0: f32 = ((3.0 - 2.0 * s) / a0 - 2.0) * px; let u1: f32 = (3.0 + s) / a1 * px; let u2: f32 = (s / a2 + 2.0) * px;
  let v0: f32 = ((3.0 - 2.0 * t) / c0 - 2.0) * px; let v1: f32 = (3.0 + t) / c1 * px; let v2: f32 = (t / c2 + 2.0) * px;
  return (a0 * c0 * tap(b + vec2f(u0, v0), layer, z) + a1 * c0 * tap(b + vec2f(u1, v0), layer, z) + a2 * c0 * tap(b + vec2f(u2, v0), layer, z)
    + a0 * c1 * tap(b + vec2f(u0, v1), layer, z) + a1 * c1 * tap(b + vec2f(u1, v1), layer, z) + a2 * c1 * tap(b + vec2f(u2, v1), layer, z)
    + a0 * c2 * tap(b + vec2f(u0, v2), layer, z) + a1 * c2 * tap(b + vec2f(u1, v2), layer, z) + a2 * c2 * tap(b + vec2f(u2, v2), layer, z)) / 144.0;
}
fn soft4(layer: i32, uv0: vec2f, z: f32) -> f32 { // 3x3 filter in 4 taps
  let px: f32 = F.shadow.x; let uv: vec2f = uv0 / px + 0.5; let b0: vec2f = floor(uv); let s: f32 = uv.x - b0.x; let t: f32 = uv.y - b0.y; let b: vec2f = (b0 - 0.5) * px;
  let u0: f32 = ((2.0 - s) / (3.0 - 2.0 * s) - 1.0) * px; let u1: f32 = (s / (1.0 + 2.0 * s) + 1.0) * px; let v0: f32 = ((2.0 - t) / (3.0 - 2.0 * t) - 1.0) * px; let v1: f32 = (t / (1.0 + 2.0 * t) + 1.0) * px;
  let a: vec2f = vec2f(3.0 - 2.0 * s, 1.0 + 2.0 * s); let c: vec2f = vec2f(3.0 - 2.0 * t, 1.0 + 2.0 * t);
  return (a.x * c.x * tap(b + vec2f(u0, v0), layer, z) + a.y * c.x * tap(b + vec2f(u1, v0), layer, z) + a.x * c.y * tap(b + vec2f(u0, v1), layer, z) + a.y * c.y * tap(b + vec2f(u1, v1), layer, z)) / 16.0;
}
fn gi(p: vec3f, n: vec3f) -> vec4f { // light that bounced off other things, and how much sky this spot sees
  let q: vec3f = (p - F.gi0.xyz) * F.gi1.xyz + n * 0.3; let top: vec3f = F.gi2.xyz - 1.0; let c: vec3f = clamp(q, vec3f(0.0), top); let o: vec3f = abs(q - c); let away: f32 = sat(max(o.x, max(o.y, o.z)) - 0.5);
  let k: vec3f = vec3f(1.0, 1.0, 1.0 / 6.0) / F.gi2.xyz; let e: vec3f = (c + 0.5) * k; let w: vec3f = n * n; let s: vec3f = step(n, vec3f(-1e-6));
  let g: vec4f = giAt(e + vec3f(0.0, 0.0, s.x / 6.0)) * w.x + giAt(e + vec3f(0.0, 0.0, (2.0 + s.y) / 6.0)) * w.y + giAt(e + vec3f(0.0, 0.0, (4.0 + s.z) / 6.0)) * w.z;
  return mix(vec4f(g.rgb * F.gi1.w, g.a), vec4f(0.0, 0.0, 0.0, 1.0), away);
}
fn sunShadow(world: vec3f, n: vec3f, depth: f32, nl: f32) -> f32 {
#if EYE
  let many: i32 = i32(F.sunCol.w); for (var c: i32 = 0; c < many; c += 1) { var tx: f32 = F.texels.x; if (c == 1) { tx = F.texels.y; } if (c == 2) { tx = F.texels.z; } if (c == 3) { tx = F.texels.w; } let q: vec4f = F.shadowVP[c] * vec4f(world + n * (0.02 + tx * (1.4 + 2.4 * (1.0 - nl))), 1.0); if (max(abs(q.x), abs(q.y)) < 0.98 && q.z < 0.999) { return soft4(c, ndcUV(q.xy), q.z - 0.0006); } } return 1.0;
#else
  let count: i32 = i32(F.sunCol.w); if (count == 0 || depth > F.shadow.w) { return 1.0; }
  var k: i32 = 0; if (depth > F.splits.x) { k = 1; } if (depth > F.splits.y) { k = 2; } if (depth > F.splits.z) { k = 3; } if (k >= count) { return 1.0; }
  var size: f32 = F.texels.x; if (k == 1) { size = F.texels.y; } if (k == 2) { size = F.texels.z; } if (k == 3) { size = F.texels.w; }
  let p: vec4f = F.shadowVP[k] * vec4f(world + n * size * (1.2 + 2.2 * (1.0 - nl)) * F.shadow.y, 1.0);
#if FAST
  let s: f32 = soft4(k, ndcUV(p.xy), p.z - 0.0004);
#else
  let s: f32 = pcf(k, ndcUV(p.xy), p.z - 0.0004);
#endif
  return mix(s, 1.0, smoothstep(0.85, 1.0, depth / F.shadow.w));
#endif
}
fn fogged(c: vec3f, world: vec3f) -> vec3f {
  if (F.fogCol.w <= 0.0) { return c; }
  if (F.fog.x < 0.0) { let far: f32 = F.fogCol.w * max(dot(world - F.cam.xyz, F.fwd.xyz) - F.fog.z, 0.0); return mix(c, F.fogCol.rgb, select(1.0 - exp(-far * far), sat(far), F.fog.x > -1.5)); } // even fog that starts and ends at set distances
  let ray: vec3f = world - F.cam.xyz; let dist: f32 = length(ray); var od: f32 = F.fogCol.w * max(dist - F.fog.z, 0.0); let k: f32 = F.fog.x;
  if (k > 0.0) { let dy: f32 = k * ray.y; var m: f32 = 1.0 - dy * 0.5; if (abs(dy) > 0.01) { m = (1.0 - exp(-dy)) / dy; } od *= exp(-k * (F.cam.y - F.fog.y)) * m; }
  let sun: f32 = pow(max(dot(ray / max(dist, 1e-4), F.sunDir.xyz), 0.0), 8.0) * F.fog.w;
  return mix(c, F.fogCol.rgb + F.sunCol.rgb * sun * 0.25, 1.0 - exp(-od));
}
fn spec(n: vec3f, v: vec3f, l: vec3f, a2: f32, f0: vec3f, nv: f32, nl: f32) -> vec3f {
  let h: vec3f = normalize(v + l); let nh: f32 = max(dot(n, h), 0.0); let vh: f32 = max(dot(v, h), 0.0); let q: f32 = nh * nh * (a2 - 1.0) + 1.0;
  let vis: f32 = 0.5 / (nl * sqrt(nv * nv * (1.0 - a2) + a2) + nv * sqrt(nl * nl * (1.0 - a2) + a2) + 1e-5);
  return (f0 + (1.0 - f0) * pow5(1.0 - vh)) * (a2 / (PI * q * q + 1e-7) * vis);
}
fn envBRDF(rough: f32, nv: f32) -> vec2f {
  let r: vec4f = rough * vec4f(-1.0, -0.0275, -0.572, 0.022) + vec4f(1.0, 0.0425, 1.04, -0.04);
  let a: f32 = min(r.x * r.x, exp2(-9.28 * nv)) * r.x + r.y; return vec2f(-1.04, 1.04) * a + r.zw;
}
fn band(x: f32, steps: f32) -> f32 { if (steps < 0.5) { return x; } let q: f32 = x * steps; let f: f32 = floor(q); return sat((f + smoothstep(0.44, 0.56, q - f)) / steps); }
fn direct(s: Surf, v: vec3f, l: vec3f, a2: f32, f0: vec3f, nv: f32, toon: f32, coat: vec2f) -> Lo {
  let raw: f32 = dot(s.n, l);
  if (toon < 0.0) { // leaves and grass: both sides are lit alike, and some light shines through from behind
    let thru: f32 = pow(sat(dot(-v, l) * 0.55 + 0.45), 3.0); let up: f32 = max(raw, 0.0); var shine: vec3f = vec3f(0.0); if (raw > 0.0) { shine = spec(s.n, v, l, a2, f0, nv, raw) * PI * raw; }
    return Lo(s.c * (up * (1.0 + 0.2 * toon) - toon * (0.2 * (1.0 - abs(raw)) + 0.6 * thru)), shine);
  }
  if (raw <= 0.0) { return Lo(vec3f(0.0), vec3f(0.0)); } let nl: f32 = band(raw, toon);
  var sp: vec3f = spec(s.n, v, l, a2, f0, nv, raw) * PI; if (toon > 0.5) { sp = f0 * 4.0 * smoothstep(0.985, 0.99, dot(s.n, normalize(v + l))); }
  if (coat.x > 0.0) { let cc: f32 = spec(s.n, v, l, coat.y, vec3f(0.04), nv, raw).g * PI * coat.x; sp = sp * (1.0 - coat.x * 0.2) + cc; }
  return Lo(s.c * (1.0 - s.metal) * nl, sp * nl);
}
fn light(s: Surf, world: vec3f, v: vec3f, depth: f32, frag: vec2f, toon: f32, coat: vec2f, a: f32) -> vec4f {
  let f0: vec3f = mix(vec3f(0.04), s.c, s.metal); var nv: f32 = max(dot(s.n, v), 1e-3); if (toon < 0.0) { nv = max(abs(dot(s.n, v)), 0.05); }
  let dx: vec3f = dpdx(s.n); let dy: vec3f = dpdy(s.n); let alpha: f32 = s.rough * s.rough; // soften highlights that are smaller than a pixel
  let a2: f32 = sat(alpha * alpha + min(0.5 * (dot(dx, dx) + dot(dy, dy)), 0.18)); let c2: vec2f = vec2f(coat.x, coat.y * coat.y * coat.y * coat.y + 1e-4);
  var dif: vec3f = vec3f(0.0); var sp: vec3f = vec3f(0.0);
  let nl: f32 = dot(s.n, F.sunDir.xyz);
  if ((nl > 0.0 || toon < 0.0) && F.sunCol.r + F.sunCol.g + F.sunCol.b > 0.0) {
    let sh: f32 = sunShadow(world, s.n, depth, select(nl, max(nl, 0.2), toon < 0.0)); let o: Lo = direct(s, v, F.sunDir.xyz, a2, f0, nv, toon, c2); dif += o.d * F.sunCol.rgb * sh; sp += o.s * F.sunCol.rgb * sh;
  }
  var count: u32 = u32(F.light.x); var cell: vec4u = vec4u(0u);
  if (F.light.y > 0.5) {
    let cx: u32 = min(u32(frag.x / F.misc.x * 16.0), 15u); let cy: u32 = min(u32(frag.y / F.misc.y * 9.0), 8u); let cz: u32 = u32(clamp(log2(max(depth, 0.01)) * F.light.z + F.light.w, 0.0, 23.0));
    cell = cellAt((cz * 9u + cy) * 16u + cx); count = cell.x & 255u;
  }
  for (var k: u32 = 0u; k < count; k += 1u) {
    var i: u32 = k; if (F.light.y > 0.5) { let q: u32 = k + 1u; i = (cell[q >> 2u] >> ((q & 3u) * 8u)) & 255u; }
    let l0: vec4f = lightAt(i * 4u); let to: vec3f = l0.xyz - world; let d2: f32 = dot(to, to); let r: f32 = d2 * l0.w; if (r >= 1.0) { continue; }
    let l1: vec4f = lightAt(i * 4u + 1u); let l2: vec4f = lightAt(i * 4u + 2u); let l3: vec4f = lightAt(i * 4u + 3u); let l: vec3f = to / sqrt(max(d2, 1e-6));
    var f: f32 = (1.0 - r * r); f = f * f / (d2 + 0.05); if (l1.w > 0.5) { let cone: f32 = sat((dot(-l, l2.xyz) - l2.w) * l3.x); f *= cone * cone; }
    if (f <= 0.0) { continue; }
    if (l3.y > 0.5) { let p: vec4f = F.shadowVP[i32(l3.y)] * vec4f(world + s.n * sqrt(d2) * 0.006, 1.0); f *= soft4(i32(l3.y), ndcUV(p.xy / p.w), p.z / p.w - 0.0006); }
    let o: Lo = direct(s, v, l, a2, f0, nv, toon, c2); dif += o.d * l1.rgb * f; sp += o.s * l1.rgb * f;
  }
  let ab: vec2f = envBRDF(s.rough, nv); let r1: vec3f = reflect(-v, s.n); let lod: f32 = s.rough * (1.7 - 0.7 * s.rough) * F.env.y;
  let so: f32 = sat(pow(nv + s.ao, exp2(-16.0 * s.rough - 1.0)) - 1.0 + s.ao);
  var amb: vec3f = envDiff(s.n) * F.env.x; var seen: f32 = 1.0;
#if GI
  let g: vec4f = gi(world, s.n); amb = amb * g.a + g.rgb; let g2: vec4f = gi(world, r1); seen = sat(g2.a + dot(g2.rgb, vec3f(0.5)) / (dot(envDiff(r1), vec3f(0.4)) + 0.05));
#endif
  dif += s.c * (1.0 - s.metal) * amb * s.ao;
#if MATTE
  var es: vec3f = envRough(r1, s.rough) * F.env.x * (f0 * ab.x + ab.y) * so * seen;
#else
  var es: vec3f = envSpec(r1, lod) * F.env.x * (f0 * ab.x + ab.y) * so * seen;
#endif
  if (coat.x > 0.0) { let fc: f32 = (0.04 + 0.96 * pow5(1.0 - nv)) * coat.x; es = es * (1.0 - fc) + envSpec(r1, coat.y * F.env.y) * F.env.x * fc * seen; dif *= 1.0 - fc; }
  if (toon > 0.5) { es *= 0.35; }
  let c: vec3f = dif * a + sp + es + s.glow * a; return vec4f(c, a);
}
fn bump(n: vec3f, p: vec3f, uv: vec2f, m: vec3f) -> vec3f { // tangent frame from screen derivatives, so meshes need no tangents
  let p1: vec3f = dpdx(p); let p2: vec3f = dpdy(p); let u1: vec2f = dpdx(uv); let u2: vec2f = dpdy(uv); let a: vec3f = cross(p2, n); let b: vec3f = cross(n, p1);
  let s: f32 = sign(dot(p1, a)); let t: vec3f = (a * u1.x + b * u2.x) * s; let bt: vec3f = (a * u1.y + b * u2.y) * s; let k: f32 = inverseSqrt(max(max(dot(t, t), dot(bt, bt)), 1e-20));
  return normalize(t * k * m.x + bt * k * m.y + n * m.z);
}
#if MATTE
// Most things are plain: a colour, not shiny, nothing special. They need one number block instead of five, and no picture of the sky.
fn surface(world: vec3f, n0: vec3f, uv0: vec2f, col: vec4f, mat: u32, id: u32, frag: vec2f, front: bool) -> vec4f {
  let m: vec4f = matAt(mat * 7u + 5u); var n: vec3f = normalize(n0); if (!front) { n = -n; } let toCam: vec3f = F.cam.xyz - world; var v: vec3f = normalize(toCam); let depth: f32 = -dot(toCam, F.fwd.xyz); if (F.right.w < 0.0) { v = -F.fwd.xyz; }
#if CLIP
  if (dot(world, F.clip.xyz) + F.clip.w < 0.002) { discard; }
#endif
  var base: vec3f = m.rgb * col.rgb;
#if TEX
  let m3: vec4f = matAt(mat * 7u + 3u); base *= texBase(uv0 * m3.xy + m3.zw).rgb;
#endif
  var c: vec4f = light(Surf(base, 1.0, m.a, 0.0, vec3f(0.0), 1.0, n), world, v, depth, frag, 0.0, vec2f(0.0), 1.0);
#if FOG
  c = vec4f(fogged(c.rgb, world), 1.0);
#endif
  return finish(c, 1.0, 1.0, frag);
}
#else
fn surface(world: vec3f, n0: vec3f, uv0: vec2f, col: vec4f, mat: u32, id: u32, frag: vec2f, front: bool) -> vec4f {
  let m0: vec4f = matAt(mat * 7u); let m1: vec4f = matAt(mat * 7u + 1u); let m2: vec4f = matAt(mat * 7u + 2u); let m3: vec4f = matAt(mat * 7u + 3u); let m4: vec4f = matAt(mat * 7u + 4u);
  var n: vec3f = normalize(n0); if (!front && m4.w >= 0.0) { n = -n; } let uv: vec2f = uv0 * m3.xy + m3.zw; let toCam: vec3f = F.cam.xyz - world; var v: vec3f = normalize(toCam); let depth: f32 = -dot(toCam, F.fwd.xyz);
  if (F.right.w < 0.0) { v = -F.fwd.xyz; }
#if CLIP
  if (dot(world, F.clip.xyz) + F.clip.w < 0.002) { discard; }
#endif
  var s: Surf = Surf(m0.rgb * col.rgb, m0.a * col.a, m1.x, m1.y, m2.rgb, 1.0, n);
#if TEX
  let t0: vec4f = texBase(uv); s.c *= t0.rgb; s.a *= t0.a;
#endif
#if MAPS
  let t2: vec4f = texMR(uv); let t3: vec4f = texGlow(uv); let t4: vec4f = texAO(uv); let nm: vec3f = texNorm(uv).xyz * 2.0 - 1.0; s.rough *= t2.g; s.metal *= t2.b; s.glow *= t3.rgb; s.ao = 1.0 + m2.w * (t4.r - 1.0);
  let bn: vec3f = bump(n, world, uv, vec3f(nm.x * m1.z, -nm.y * m1.z, nm.z)); if (m1.z != 0.0) { s.n = bn; }
#endif
#if SURFACE
  W0 = matAt(mat * 7u + 5u); W1 = matAt(mat * 7u + 6u); s = userSurface(s, world, uv, id);
#endif
  if (F.misc.w * m4.x > 0.0) { // rain: darker, smoother, and puddles in the flat places
    let up: f32 = smoothstep(0.55, 0.95, s.n.y); let pd: f32 = smoothstep(0.48, 0.62, noise(vec3f(world.xz * 0.55, 3.0)) * 0.7 + noise(vec3f(world.xz * 2.3, 9.0)) * 0.3 + (F.misc.w - 1.0) * 0.25) * up; let we: f32 = F.misc.w * m4.x; s.c *= 1.0 - 0.42 * we * (0.5 + 0.5 * up); s.rough = mix(s.rough, mix(s.rough * 0.6, 0.04, pd), we); s.n = normalize(mix(s.n, vec3f(0.0, 1.0, 0.0), pd * we * 0.9));
  }
#if MASK
  let w: f32 = max(fwidth(s.a), 1e-4); s.a = sat((s.a - m1.w) / w + 0.5); if (s.a < 0.02) { discard; }
#endif
  s.rough = clamp(s.rough, 0.045, 1.0); var a: f32 = 1.0;
#if BLEND
  a = s.a; var hole: f32 = 1.0; if (m1.w > 0.5) { hole = a; a = 1.0; }
#if TEX
  if (m1.w <= 0.5) { hole = t0.a; a = min(s.a / max(hole, 1e-3), 1.0); } // glass keeps its shine, but where a picture is see-through there is nothing at all
#endif
#endif
  var c: vec4f = vec4f(0.0);
#if UNLIT
  c = vec4f((s.c + s.glow) * a, a);
#else
  c = light(s, world, v, depth, frag, m4.w, m4.yz, a);
#endif
#if FOG
  c = vec4f(fogged(c.rgb / max(a, 1e-3), world) * a, a);
#endif
#if BLEND
  c *= hole; a *= hole;
#endif
  return finish(c, a, s.a, frag);
}
#endif
`
);
var ENDING = (
  /* wgsl */
  `
fn finish(c0: vec4f, a: f32, cover: f32, frag: vec2f) -> vec4f {
  var c: vec3f = clamp(c0.rgb, vec3f(0.0), vec3f(120.0)); var o: f32 = a;
#if DIRECT
  let top: f32 = max(c.r, max(c.g, c.b));
#if LEAN
#if BLEND
  o = a;
#else
  if (a > 0.999) { o = sat((top - F.grade.x) * 0.125); }
#endif
#endif
  if (a > 0.999) { c = display(c); }
  else { // colours are mixed as they look on screen here: what covers counts for its share, and light on top of that (a glint, a glow) is added
    let part: f32 = min(1.0, a / max(top, 1e-4)); let extra: vec3f = toneMap(c * (1.0 - part) * F.misc.z, F.look.x); c = display(c * part / max(a, 1e-4)) * a + extra;
  }
#else
#if PACKED
  c *= 1.0 + (ign(frag) - 0.5) * 0.024;
#endif
#endif
#if MASK
  o = cover;
#endif
  return vec4f(c, o);
}
`
);
var SKY = (
  /* wgsl */
  `
fn fbm(p0: vec3f) -> f32 { var p: vec3f = p0; var a: f32 = 0.5; var s: f32 = 0.0; for (var i: i32 = 0; i < 5; i += 1) { s += a * noise(p); p = p * 2.03 + vec3f(1.7, 9.2, 3.1); a *= 0.5; } return s; }
fn atmosphere(d: vec3f, sun: vec3f) -> vec3f {
  let R: f32 = 6360e3; let A: f32 = 6440e3; let o: vec3f = vec3f(0.0, R + 200.0, 0.0); let bR: vec3f = vec3f(5.8e-6, 13.5e-6, 33.1e-6); let bM: f32 = 8e-6 * S.par.x; let bO: vec3f = vec3f(0.65e-6, 1.88e-6, 0.085e-6);
  let b: f32 = dot(o, d); let len: f32 = -b + sqrt(max(b * b - dot(o, o) + A * A, 0.0)); let st: f32 = len / 16.0;
  let mu: f32 = dot(d, sun); let pR: f32 = 0.0596831 * (1.0 + mu * mu); let g: f32 = 0.76; let pM: f32 = 0.1193662 * ((1.0 - g * g) * (1.0 + mu * mu)) / (pow(1.0 + g * g - 2.0 * g * mu, 1.5) * (2.0 + g * g));
  var oR: f32 = 0.0; var oM: f32 = 0.0; var sR: vec3f = vec3f(0.0); var sM: vec3f = vec3f(0.0); var ms: vec3f = vec3f(0.0);
  for (var i: i32 = 0; i < 16; i += 1) {
    let p: vec3f = o + d * (st * (f32(i) + 0.5)); let h: f32 = max(length(p) - R, 0.0); let hr: f32 = exp(-h / 8000.0) * st; let hm: f32 = exp(-h / 1200.0) * st; oR += hr; oM += hm;
    let pb: f32 = dot(p, sun); let pl: f32 = -pb + sqrt(max(pb * pb - dot(p, p) + A * A, 0.0)); let sl: f32 = pl / 6.0; var lR: f32 = 0.0; var lM: f32 = 0.0; var hit: f32 = 1.0;
    for (var j: i32 = 0; j < 6; j += 1) { let q: vec3f = p + sun * (sl * (f32(j) + 0.5)); let qh: f32 = length(q) - R; if (qh < -2000.0) { hit = 0.0; } lR += exp(-max(qh, 0.0) / 8000.0) * sl; lM += exp(-max(qh, 0.0) / 1200.0) * sl; }
    let t: vec3f = exp(-(bR * (oR + lR) + bM * 1.1 * (oM + lM) + bO * (oR + lR))) * hit; sR += t * hr; sM += t * hm; ms += exp(-(bR * (oR + lR * 0.35) + bM * (oM + lM * 0.35))) * hr * hit;
  }
  return (sR * bR * pR + sM * bM * pM + ms * bR * 0.018) * S.sun.w;
}
fn skyBase(d0: vec3f) -> vec3f {
  if (S.par.y > 0.5) { // studio: soft gradient with two light panels
    let w: f32 = 0.35; var c: vec3f = mix(S.ground.rgb, S.horizon.rgb, smoothstep(-w, w * 0.4, d0.y)); c = mix(c, S.zenith.rgb, smoothstep(-0.05, 0.9, d0.y));
    let k: f32 = dot(d0, normalize(S.sun.xyz + vec3f(0.1, 0.25, 0.0))); let j: f32 = dot(d0, normalize(vec3f(-0.8, 0.6, -0.5)));
    return c + S.a.rgb * smoothstep(0.82, 0.92, k) + S.b.rgb * smoothstep(0.8, 0.9, j);
  }
  let d: vec3f = normalize(vec3f(d0.x, max(d0.y, 0.0) + 0.004, d0.z)); var c: vec3f = atmosphere(d, S.sun.xyz) * S.zenith.rgb;
  let hz: f32 = exp(-max(d0.y, 0.0) * 6.0); let l: f32 = dot(c, vec3f(0.2126, 0.7152, 0.0722)); let day: f32 = smoothstep(0.06, 0.42, S.sun.y); let near: f32 = 0.5 + 0.5 * dot(normalize(vec3f(d.x, 0.0, d.z)), normalize(vec3f(S.sun.x, 0.0, S.sun.z) + vec3f(1e-4, 0.0, 0.0)));
  c = mix(c, l * mix(mix(vec3f(0.98, 0.86, 1.08), vec3f(1.5, 0.86, 0.5), near), vec3f(0.84, 0.97, 1.18), day), hz * mix(0.62, 0.86, day)) + S.horizon.rgb;
  return mix(c, S.ground.rgb * (S.a.rgb + 0.25 * c), smoothstep(0.0, -0.12, d0.y));
}
// light and thickness of the clouds in one direction; the dome picture is painted with this, a little of it every frame
fn cloudAt(d: vec3f, t: f32) -> vec2f {
  if (S.cloud.x <= 0.0 || d.y < 0.005) { return vec2f(0.0); }
  let p: vec3f = vec3f(d.xz / (d.y + 0.12) * S.cloud.y, 0.0) + vec3f(t * S.cloud.z, t * S.cloud.z * 0.4, t * S.cloud.z * 0.15);
  let n: f32 = fbm(p + 0.6 * fbm(p * 2.1)); let m: f32 = smoothstep(1.0 - S.cloud.x, 1.35 - S.cloud.x * 0.6, n * 1.55); let lit: f32 = fbm(p + vec3f(S.sun.xz * 0.35, 0.0));
  return vec2f(clamp(1.15 - (n * 1.3 - lit * 0.7), 0.25, 1.25) / 1.3, m * smoothstep(0.01, 0.22, d.y) * 0.92);
}
fn cloudy(d: vec3f, c: vec3f, k: vec2f) -> vec3f { let mu: f32 = max(dot(d, S.sun.xyz), 0.0); let col: vec3f = S.b.rgb * k.x * 1.3 * (1.0 + 1.6 * pow(mu, 14.0)) + S.a.rgb * 0.45; return mix(c, col, k.y); }
fn dome(d: vec3f) -> vec2f { return d.xz / (1.0 + d.y) * 0.5 + 0.5; }
fn undome(p: vec2f) -> vec3f { let q: vec2f = p * 2.0 - 1.0; let l: f32 = dot(q, q); return vec3f(2.0 * q.x, 1.0 - l, 2.0 * q.y) / (1.0 + l); }
fn stars(d: vec3f) -> vec3f {
  if (S.par.z <= 0.0) { return vec3f(0.0); } let p: vec3f = d * 190.0; let i: vec3f = floor(p); let h: f32 = hash(i); if (h < 0.9965) { return vec3f(0.0); }
  let q: vec3f = fract(p) - 0.5; let b: f32 = smoothstep(0.42, 0.0, length(q)); let k: f32 = hash(i + 7.0); return mix(vec3f(1.0, 0.8, 0.62), vec3f(0.68, 0.82, 1.0), k) * b * b * S.par.z * (0.25 + 2.2 * k * k) * smoothstep(-0.02, 0.15, d.y + S.par.w);
}
`
);
var OWN_WGSL = "var<private> W0: vec4f; var<private> W1: vec4f;";
var WAVES = (
  /* wgsl */
  `
fn swell(p0: vec2f, t: f32, n: i32) -> vec3f { // height and slope of sharp-topped waves that push each other along
  var p: vec2f = p0 / max(W0.y, 0.01); var h: f32 = 0.0; var w: f32 = 0.0; var a: f32 = 1.0; var f: f32 = 1.0; var sp: f32 = t * W0.z; var g: vec2f = vec2f(0.0); var an: f32 = 0.7;
  for (var i: i32 = 0; i < n; i += 1) { let d: vec2f = vec2f(sin(an), cos(an)); let x: f32 = dot(d, p) * f + sp; let e: f32 = exp(sin(x) - 1.0); let k: f32 = e * cos(x); h += e * a; g += d * (k * a * f); w += a; p -= d * (k * a * 0.35); a *= 0.78; f *= 1.21; sp *= 1.07; an += 12.0 * 0.61803; }
  return vec3f(h / w - 0.35, g / (w * max(W0.y, 0.01))) * W0.x;
}
`
);
var WATER = (
  /* wgsl */
  `
fn water(world: vec3f, n0: vec3f, mat: u32, frag: vec2f) -> vec4f {
  let m0: vec4f = matAt(mat * 7u); let m1: vec4f = matAt(mat * 7u + 1u); let m4: vec4f = matAt(mat * 7u + 4u); W0 = matAt(mat * 7u + 5u); W1 = matAt(mat * 7u + 6u); let t: f32 = F.cam.w; let to: vec3f = F.cam.xyz - world; let dist: f32 = length(to); let v: vec3f = to / dist; let depth: f32 = -dot(to, F.fwd.xyz);
  if (W0.x < 0.0) { // not water at all: a flat mirror, or a polished floor
    let m: vec3f = normalize(n0); let e: vec2f = frag / F.misc.xy; let k: f32 = W0.y * mix(1.0, 0.25 + 0.75 * pow5(1.0 - max(dot(m, v), 0.0)), W0.z); let q: vec3f = mirrorAt(vec2f(1.0 - e.x, e.y)).rgb; var s: Surf = Surf(m0.rgb, 1.0, m1.x, m1.y, vec3f(0.0), 1.0, m); let b: vec3f = light(s, world, v, depth, frag, 0.0, vec2f(0.0), 1.0).rgb;
#if DIRECT
    return vec4f(mix(display(fogged(b, world)), q * mix(vec3f(1.0), encode(clamp(m0.rgb, vec3f(0.0), vec3f(1.0))), W0.w), k), 0.0);
#else
    let u: vec3f = decode(min(q, vec3f(0.97))); return vec4f(mix(fogged(b, world), u / max(1.35 - u, vec3f(0.12)) * 0.9 / F.misc.z * mix(vec3f(1.0), m0.rgb, W0.w), k), 1.0);
#endif
  }
  let far: f32 = 1.0 / (1.0 + dist * dist / (W0.y * W0.y * 9000.0 + 400.0)); let nigh: f32 = 1.0 / (1.0 + dist * 0.035); let w: vec3f = swell(world.xz, t, i32(4.0 + 10.0 * nigh)); let r1: vec2f = vec2f(noise(vec3f(world.xz * 1.9 + t * 0.35, t * 0.6)) - noise(vec3f(world.xz * 1.9 + t * 0.35 + 0.31, t * 0.6)), noise(vec3f(world.zx * 2.3 - t * 0.28, t * 0.55)) - noise(vec3f(world.zx * 2.3 - t * 0.28 + 0.31, t * 0.55)));
  let n: vec3f = normalize(vec3f(-w.y * far, 1.0, -w.z * far) + vec3f(r1.x, 0.0, r1.y) * W1.y * nigh * 0.8); let uv: vec2f = frag / F.misc.xy; let nv: f32 = max(dot(n, v), 0.02);
  // what lies under it: bent by the waves, and swallowed with depth
  let bend: vec2f = n.xz * 0.09 * sat(1.0 - depth * 0.002) * sat((behindZ(uv) - depth) * 0.6); var u2: vec2f = clamp(uv + vec2f(bend.x, -bend.y), vec2f(0.002), vec2f(0.998)); if (behindZ(u2) < depth) { u2 = uv; } let thick: f32 = max(behindZ(u2) - depth, 0.0) * dist / max(depth, 0.01); let thin: f32 = max(behindZ(uv) - depth, 0.0);
  let keep: vec3f = exp(-vec3f(2.6, 1.15, 0.85) * thick / max(W0.w, 0.05)); let sky: vec3f = envDiff(vec3f(0.0, 1.0, 0.0)) * F.env.x; let sh: f32 = sunShadow(world, vec3f(0.0, 1.0, 0.0), depth, 0.8); let nl: f32 = max(F.sunDir.y, 0.0);
  var deep: vec3f = m0.rgb * (sky * 0.9 + F.sunCol.rgb * sh * nl * 0.55); deep += m0.rgb * F.sunCol.rgb * sh * pow(max(dot(-v, F.sunDir.xyz) * 0.5 + 0.5, 0.0), 3.0) * max(w.x + W0.x * 0.35, 0.0) / max(W0.x, 0.02) * 0.35; // light through the tops of the waves
  // what it mirrors
  let fr: f32 = 0.02 + 0.98 * pow5(1.0 - nv); let rd: vec3f = reflect(-v, n); let rs: vec3f = normalize(vec3f(rd.x, abs(rd.y) + 0.02, rd.z)); var re: vec3f = envSpec(rs, m1.x * 3.0) * F.env.x; if (W1.z > 0.5) { let q: vec4f = mirrorAt(clamp(vec2f(1.0 - uv.x - n.x * 0.05, uv.y + n.z * 0.05), vec2f(0.002), vec2f(0.998))); re = q.rgb; }
  let a2: f32 = 0.0012 + 0.02 * (1.0 - far); let glint: vec3f = spec(n, v, F.sunDir.xyz, a2, vec3f(0.02), nv, max(dot(n, F.sunDir.xyz), 0.001)) * PI * F.sunCol.rgb * sh * max(dot(n, F.sunDir.xyz), 0.0);
  // foam where it meets the shore and on the tops of the waves
  let fo: f32 = noise(vec3f(world.xz * 2.2 + n.xz * 0.6, t * 0.35)) * 0.6 + noise(vec3f(world.xz * 6.1 - n.xz, t * 0.6)) * 0.4; let line: f32 = sat(1.0 - thin / max(W1.x * 0.8, 0.001)); let ring: f32 = smoothstep(0.35, 0.9, sin(thin / max(W1.x, 0.001) * 9.0 - t * 1.6) * 0.5 + 0.5) * line; let top: f32 = smoothstep(0.42, 0.75, w.x / max(W0.x, 0.02) + 0.28) * smoothstep(0.15, 0.6, W0.x);
  let foam: f32 = sat(smoothstep(0.75 - line * 0.75, 1.0 - line * 0.55, fo + line * 0.35) * line + ring * smoothstep(0.35, 0.65, fo) * 0.7 + top * smoothstep(0.45, 0.8, fo)) * step(0.001, W1.x);
  let lit: vec3f = vec3f(0.86) * (sky + F.sunCol.rgb * sh * nl);
#if DIRECT
  var c: vec3f = display(fogged(deep, world)); c = mix(c, behind(u2), keep); let rc: vec3f = select(display(fogged(re, world)), re, W1.z > 0.5); c = mix(c, rc, fr) + glint * F.misc.z * 0.6; c = mix(c, display(fogged(lit, world)), foam * 0.92);
#if LEAN
  return vec4f(clamp(c, vec3f(0.0), vec3f(1.0)), sat(max(glint.r, max(glint.g, glint.b)) * 0.06));
#else
  return vec4f(clamp(c, vec3f(0.0), vec3f(1.0)), 1.0);
#endif
#else
  var c: vec3f = mix(deep, behind(u2), keep); if (W1.z > 0.5) { let q: vec3f = min(re, vec3f(0.97)); re = decode(q) / max(1.35 - decode(q), vec3f(0.12)) * 0.9 / F.misc.z; } c = mix(c, re, fr) + glint; c = mix(c, lit, foam * 0.92); c = mix(fogged(c, world), c, keep.g * (1.0 - foam)); return vec4f(clamp(c, vec3f(0.0), vec3f(120.0)), 1.0);
#endif
}
`
);
var GROUP0 = (
  /* wgsl */
  `
${FRAME_WGSL}
@group(0) @binding(0) var<uniform> F: Frame;
struct Seen { m: mat4x4f, x: vec4f, eye: vec4f };
@group(0) @binding(1) var<uniform> V: Seen;
fn toClip(w: vec3f) -> vec4f { return V.m * vec4f(w, 1.0); }
fn eyeAt() -> vec4f { return V.eye; }
@group(0) @binding(2) var<storage, read> xfB: array<vec4f>;
@group(0) @binding(3) var<storage, read> itB: array<vec4u>;
@group(0) @binding(4) var<storage, read> matB: array<vec4f>;
@group(0) @binding(5) var<storage, read> palB: array<vec4f>;
fn xfAt(i: u32) -> vec4f { return xfB[i]; }
fn itAt(i: u32) -> vec4u { return itB[i]; }
fn matAt(i: u32) -> vec4f { return matB[i]; }
fn palAt(i: u32) -> vec4f { return palB[i]; }
fn asf(u: u32) -> f32 { return bitcast<f32>(u); }
fn unpack8(u: u32) -> vec4f { return unpack4x8unorm(u); }
fn decode8(c: vec3f) -> vec3f { return c * (c * (c * 0.305306011 + 0.682171111) + 0.012522878); }
fn ndcUV(p: vec2f) -> vec2f { return vec2f(p.x * 0.5 + 0.5, 0.5 - p.y * 0.5); }
`
);
var GROUP1 = (
  /* wgsl */
  `
@group(1) @binding(0) var smp: sampler;
@group(1) @binding(1) var tBase: texture_2d<f32>;
@group(1) @binding(2) var tNorm: texture_2d<f32>;
@group(1) @binding(3) var tMR: texture_2d<f32>;
@group(1) @binding(4) var tGlow: texture_2d<f32>;
@group(1) @binding(5) var tAO: texture_2d<f32>;
fn texBase(uv: vec2f) -> vec4f { return textureSample(tBase, smp, uv); }
fn texNorm(uv: vec2f) -> vec4f { return textureSample(tNorm, smp, uv); }
fn texMR(uv: vec2f) -> vec4f { return textureSample(tMR, smp, uv); }
fn texGlow(uv: vec2f) -> vec4f { return textureSample(tGlow, smp, uv); }
fn texAO(uv: vec2f) -> vec4f { return textureSample(tAO, smp, uv); }
`
);
var GROUP2 = (
  /* wgsl */
  `
@group(2) @binding(0) var shadowMap: texture_depth_2d_array;
@group(2) @binding(1) var shadowCmp: sampler_comparison;
@group(2) @binding(2) var envCube: texture_cube<f32>;
@group(2) @binding(3) var<uniform> sh9: array<vec4f, 9>;
@group(2) @binding(4) var linSmp: sampler;
@group(2) @binding(5) var<storage, read> lightB: array<vec4f>;
@group(2) @binding(6) var<storage, read> cellB: array<vec4u>;
@group(2) @binding(7) var giT: texture_3d<f32>;
fn giAt(p: vec3f) -> vec4f { return textureSampleLevel(giT, linSmp, p, 0.0); }
fn tap(uv: vec2f, layer: i32, z: f32) -> f32 { return textureSampleCompareLevel(shadowMap, shadowCmp, uv, layer, z); }
fn envSpec(d: vec3f, lod: f32) -> vec3f { return textureSampleLevel(envCube, linSmp, d, lod).rgb; }
fn round9(d: vec3f, a: f32, b: f32) -> vec3f { return max(sh9[0].rgb + (sh9[1].rgb * d.y + sh9[2].rgb * d.z + sh9[3].rgb * d.x) * a + (sh9[4].rgb * (d.x * d.y) + sh9[5].rgb * (d.y * d.z) + sh9[6].rgb * (3.0 * d.z * d.z - 1.0) + sh9[7].rgb * (d.x * d.z) + sh9[8].rgb * (d.x * d.x - d.y * d.y)) * b, vec3f(0.0)); }
fn envDiff(d: vec3f) -> vec3f { return round9(d, 1.0, 1.0); }
fn envRough(d: vec3f, r: f32) -> vec3f { return round9(d, 1.45 - 0.55 * r, 2.9 - 1.9 * r); }
fn lightAt(i: u32) -> vec4f { return lightB[i]; }
fn cellAt(i: u32) -> vec4u { return cellB[i]; }
`
);
var GROUP3 = (ms) => `
@group(3) @binding(0) var behindT: texture_2d<f32>;
@group(3) @binding(1) var behindDT: ${ms ? "texture_depth_multisampled_2d" : "texture_depth_2d"};
@group(3) @binding(2) var mirrorT: texture_2d<f32>;
fn behind(uv: vec2f) -> vec3f { return textureSampleLevel(behindT, linSmp, uv, 0.0).rgb; }
fn mirrorAt(uv: vec2f) -> vec4f { return textureSampleLevel(mirrorT, linSmp, uv, 0.0); }
fn behindZ(uv: vec2f) -> f32 { let s = vec2f(textureDimensions(behindDT)); let d = textureLoad(behindDT, vec2i(clamp(uv * s, vec2f(0.0), s - 1.0)), 0); if (F.right.w < 0.0) { return F.grade.w - d * (F.grade.w - F.fwd.w); } return F.fwd.w / max(d, 1e-7); }
`;
var VS_IN = (d) => `@location(0) p: vec3f, @location(1) no: vec2f, @location(2) uv: vec2f, @location(3) col: vec4f, ${d.SKIN ? "@location(4) j: vec4u, @location(5) w: vec4f, " : ""}@location(6) id: u32`;
var VS_ARGS = (d) => `p, no, uv, col, ${d.STREAM ? "inC.w" : "id"}${d.SKIN ? ", j, w" : ""}`;
function sceneWGSL(d, hooks = {}) {
  let s = "diagnostic(off, derivative_uniformity);\n" + GROUP0 + (d.TEX || d.MAPS ? GROUP1 : "") + GROUP2 + (d.WATER ? GROUP3(d.MS) : "") + pre(
    BASE + TONE + ENDING + VERTEX.replace("/*OWN*/", OWN_WGSL).replace("/*SHAPE*/", (d.WATER ? WAVES : "") + (hooks.shape || "")) + LIGHTING.replace("/*OWN2*/", "").replace("/*SURFACE*/", hooks.surface || "") + (d.WATER ? WATER : ""),
    d
  );
  s += `
struct Vary { @builtin(position) clip: vec4f, @location(0) world: vec3f, @location(1) n: vec3f, @location(2) uv: vec2f, @location(3) col: vec4f, @location(4) @interpolate(flat) mat: u32, @location(5) @interpolate(flat) id: u32 };
@vertex fn vs(${VS_IN(d)}) -> Vary { let o = vertex(${VS_ARGS(d)}); return Vary(o.clip, o.world, o.n, o.uv, o.col, o.mat, o.id); }
@fragment fn fs(i: Vary, @builtin(front_facing) front: bool) -> @location(0) vec4f { return ${d.WATER ? "water(i.world, i.n, i.mat, i.clip.xy)" : "surface(i.world, i.n, i.uv, i.col, i.mat, i.id, i.clip.xy, front)"}; }`;
  return s;
}
function depthWGSL(d, hooks = {}) {
  return GROUP0 + (d.MASK ? GROUP1 : "") + pre(BASE + VERTEX.replace("/*OWN*/", OWN_WGSL).replace("/*SHAPE*/", (d.WATER ? WAVES : "") + (hooks.shape || "")), d) + (d.MASK ? `
struct Vary { @builtin(position) clip: vec4f, @location(0) uv: vec2f, @location(1) a: f32, @location(2) @interpolate(flat) mat: u32 };
@vertex fn vs(${VS_IN(d)}) -> Vary { let o = vertex(${VS_ARGS(d)}); return Vary(o.clip, o.uv, o.col.a, o.mat); }
@fragment fn fs(i: Vary) { let m = matAt(i.mat * 7u + 3u); if (texBase(i.uv * m.xy + m.zw).a * i.a * matAt(i.mat * 7u).a < matAt(i.mat * 7u + 1u).w) { discard; } }` : `
@vertex fn vs(${VS_IN(d)}) -> @builtin(position) vec4f { return vertex(${VS_ARGS(d)}).clip; }`);
}
var FULL_WGSL = `
struct Q { @builtin(position) clip: vec4f, @location(0) uv: vec2f };
@vertex fn vs(@builtin(vertex_index) i: u32) -> Q { let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u)); return Q(vec4f(p * 2.0 - 1.0, Z, 1.0), vec2f(p.x, 1.0 - p.y)); }`;
var skyWGSL = (d) => FRAME_WGSL + SKY_WGSL + `
@group(0) @binding(4) var cloudT: texture_2d<f32>;
fn cloudTex(uv: vec2f) -> vec2f { return textureSampleLevel(cloudT, smp, uv, 0.0).xy; }
@group(0) @binding(0) var<uniform> F: Frame;
@group(0) @binding(1) var<uniform> S: Sky;
@group(0) @binding(2) var cube: texture_cube<f32>;
@group(0) @binding(3) var smp: sampler;
const Z: f32 = 0.0;` + FULL_WGSL + pre(BASE + TONE + ENDING + SKY + BACKDROP, d) + `
@fragment fn fs(q: Q) -> @location(0) vec4f { let p = vec2f(q.uv.x, 1.0 - q.uv.y) * 2.0 - 1.0; return backdrop(p); }
fn cubeAt(d: vec3f, l: f32) -> vec3f { return textureSampleLevel(cube, smp, d, l).rgb; }`;
var BACKDROP = (
  /* wgsl */
  `
fn backdrop(p: vec2f) -> vec4f {
  let d: vec3f = normalize(F.fwd.xyz + F.right.xyz * p.x * abs(F.right.w) + F.up.xyz * p.y * F.up.w); var e: vec3f = d; if (S.par.y < 0.5) { e = normalize(vec3f(d.x, max(d.y, 0.0) + 0.012, d.z)); } var c: vec3f = cubeAt(e, F.env.w);
  if (S.par.y < 0.5) {
    c += stars(d); let k: f32 = dot(d, S.sun.xyz); let up: f32 = smoothstep(-0.02, 0.02, d.y);
    c += F.sunCol.rgb * up * (smoothstep(F.sunDir.w, F.sunDir.w + 0.00006 + (1.0 - F.sunDir.w) * 0.25, k) * 14.0 + pow(max(k, 0.0), 900.0) * 0.5 + pow(max(k, 0.0), 60.0) * 0.05); 
    if (S.cloud.x > 0.0 && d.y > 0.005) { let k: vec2f = cloudTex(dome(d)); let q: vec3f = vec3f(d.xz / (d.y + 0.12) * S.cloud.y * 9.0, F.cam.w * 0.02); let e: f32 = k.y * (1.0 - k.y); c = cloudy(d, c, vec2f(k.x, sat(k.y + (noise(q) - 0.5) * e * 1.1))); }
  }
  c *= F.env.z;
  if (F.fogCol.w > 0.0) { // the same fog that covers the ground also covers the bottom of the sky, so the two meet without an edge
    let h: f32 = max(d.y, 0.0); var od: f32 = F.fogCol.w * 900.0 * exp(-h * 14.0); if (F.fog.x > 0.0) { od = F.fogCol.w * exp(-F.fog.x * (F.cam.y - F.fog.y)) / (F.fog.x * max(h, 0.0005)); }
    c = mix(c, F.fogCol.rgb + F.sunCol.rgb * pow(max(dot(d, F.sunDir.xyz), 0.0), 8.0) * F.fog.w * 0.25, 1.0 - exp(-od));
  }
  return finish(vec4f(c, 1.0), 1.0, 1.0, (p * 0.5 + 0.5) * F.misc.xy);
}`
);
var FACE = (
  /* wgsl */
  `
fn faceDir(f: f32, p: vec2f) -> vec3f { // p in -1..1, y down, matches cube map faces in both APIs
  if (f < 0.5) { return vec3f(1.0, -p.y, -p.x); } if (f < 1.5) { return vec3f(-1.0, -p.y, p.x); } if (f < 2.5) { return vec3f(p.x, 1.0, p.y); }
  if (f < 3.5) { return vec3f(p.x, -1.0, -p.y); } if (f < 4.5) { return vec3f(p.x, -p.y, 1.0); } return vec3f(-p.x, -p.y, -1.0);
}
fn radical(i: u32) -> f32 { var b: u32 = (i << 16u) | (i >> 16u); b = ((b & 1431655765u) << 1u) | ((b & 2863311530u) >> 1u); b = ((b & 858993459u) << 2u) | ((b & 3435973836u) >> 2u); b = ((b & 252645135u) << 4u) | ((b & 4042322160u) >> 4u); b = ((b & 16711935u) << 8u) | ((b & 4278255360u) >> 8u); return f32(b) * 2.3283064365386963e-10; }
`
);
var BAKE = (
  /* wgsl */
  `
fn nine(k: u32) -> vec3f { // the light from all round, boiled down to nine colours (spherical harmonics), so nothing has to look it up in a picture
  var s: vec3f = vec3f(0.0); for (var i: u32 = 0u; i < 192u; i += 1u) { let y: f32 = 1.0 - (f32(i) + 0.5) / 96.0; let r: f32 = sqrt(1.0 - y * y); let a: f32 = f32(i) * 2.39996323; let q: vec3f = vec3f(cos(a) * r, y, sin(a) * r); var b: f32 = 1.0;
      if (k == 1u) { b = 3.0 * q.y; } if (k == 2u) { b = 3.0 * q.z; } if (k == 3u) { b = 3.0 * q.x; } if (k == 4u) { b = 15.0 * q.x * q.y; } if (k == 5u) { b = 15.0 * q.y * q.z; } if (k == 6u) { b = 1.25 * (3.0 * q.z * q.z - 1.0); } if (k == 7u) { b = 15.0 * q.x * q.z; } if (k == 8u) { b = 3.75 * (q.x * q.x - q.y * q.y); } s += cubeAt(q, 0.0) * b; }
  return s / 192.0;
}
fn bake(uv: vec2f) -> vec4f {
  let d: vec3f = normalize(faceDir(B.x, uv * 2.0 - 1.0)); let mode: f32 = B.w;
  if (mode > 5.5) { return vec4f(nine(u32(uv.x * 9.0)), 1.0); }
  if (mode > 4.5) { return vec4f(cloudAt(undome(uv), B.y), 0.0, 1.0); }
  if (mode < 0.5) { return vec4f(cloudy(d, skyBase(d), cloudAt(d, 0.0)) + stars(d) * 0.02, 1.0); }
  if (mode < 1.5) { return vec4f(min(flatAt(vec2f(atan2(d.z, d.x) / (2.0 * PI) + 0.5, acos(clamp(d.y, -1.0, 1.0)) / PI)), vec3f(200.0)), 1.0); }
  if (mode > 3.5) { let e: f32 = B.z; var s: vec3f = vec3f(0.0); for (var i: i32 = 0; i < 4; i += 1) { let o: vec2f = vec2f(f32(i & 1) - 0.5, f32(i >> 1u) - 0.5) * e; s += cubeAt(normalize(faceDir(B.x, uv * 2.0 - 1.0 + o)), B.y); } return vec4f(s * 0.25, 1.0); }
  var up: vec3f = vec3f(0.0, 0.0, 1.0); if (abs(d.z) > 0.99) { up = vec3f(1.0, 0.0, 0.0); } let tx: vec3f = normalize(cross(up, d)); let ty: vec3f = cross(d, tx);
  var sum: vec3f = vec3f(0.0); var w: f32 = 0.0; let N: u32 = 48u; let a: f32 = B.y * B.y; let a2: f32 = a * a;
  for (var i: u32 = 0u; i < N; i += 1u) {
    let e: vec2f = vec2f((f32(i) + 0.5) / f32(N), radical(i)); let phi: f32 = 2.0 * PI * e.x;
    if (mode < 2.5) {
      let ct: f32 = sqrt((1.0 - e.y) / (1.0 + (a2 - 1.0) * e.y)); let st: f32 = sqrt(max(1.0 - ct * ct, 0.0)); let h: vec3f = tx * cos(phi) * st + ty * sin(phi) * st + d * ct; let l: vec3f = 2.0 * dot(d, h) * h - d; let nl: f32 = dot(d, l);
      if (nl > 0.0) { let q: f32 = ct * ct * (a2 - 1.0) + 1.0; let pdf: f32 = a2 / (PI * q * q) * 0.25 + 1e-4; let lod: f32 = max(0.5 * log2(1.0 / (f32(N) * pdf) * B.z) + 1.0, 0.0); sum += cubeAt(l, lod) * nl; w += nl; }
    } else { let r: f32 = sqrt(e.y); sum += cubeAt(tx * cos(phi) * r + ty * sin(phi) * r + d * sqrt(1.0 - e.y), 0.5 * log2(B.z / f32(N)) + 1.5); w += 1.0; }
  }
  return vec4f(sum / max(w, 1e-4), 1.0);
}`
);
var bakeWGSL = () => FRAME_WGSL + SKY_WGSL + `
@group(0) @binding(0) var<uniform> B: vec4f;
@group(0) @binding(1) var<uniform> S: Sky;
@group(0) @binding(2) var cube: texture_cube<f32>;
@group(0) @binding(3) var smp: sampler;
@group(0) @binding(4) var flat_: texture_2d<f32>;
const Z: f32 = 0.0;` + FULL_WGSL + BASE + SKY + FACE + BAKE + `
fn cubeAt(d: vec3f, l: f32) -> vec3f { return textureSampleLevel(cube, smp, d, l).rgb; }
fn flatAt(uv: vec2f) -> vec3f { return textureSampleLevel(flat_, smp, uv, 0.0).rgb; }
@fragment fn fs(q: Q) -> @location(0) vec4f { return bake(q.uv); }`;
var POST = (
  /* wgsl */
  `
#if SIMPLE
#else
fn box4(uv: vec2f, k: f32) -> vec3f { let t: vec2f = k / srcSize(); return 0.25 * (src(uv + t * vec2f(-1.0, -1.0)) + src(uv + t * vec2f(1.0, -1.0)) + src(uv + t * vec2f(-1.0, 1.0)) + src(uv + t)); }
#endif
#if BRIGHTL
fn glow1(uv: vec2f) -> vec3f { let q: vec4f = src4(uv); let c: vec3f = decode(q.rgb); let hot: f32 = smoothstep(0.98, 1.0, min(q.r, min(q.g, q.b))); return c / max(max(c.r, max(c.g, c.b)), 0.05) * (q.a * 8.0 + hot * 0.4); } // only what is really brighter than white
fn post(uv: vec2f, frag: vec2f) -> vec4f { let t: vec2f = 1.0 / srcSize(); return vec4f(0.25 * (glow1(uv + t * vec2f(-1.0, -1.0)) + glow1(uv + t * vec2f(1.0, -1.0)) + glow1(uv + t * vec2f(-1.0, 1.0)) + glow1(uv + t)), 1.0); }
#endif
#if BRIGHT
fn post(uv: vec2f, frag: vec2f) -> vec4f { let c: vec3f = box4(uv, 1.0); let l: f32 = max(c.r, max(c.g, c.b)); let k: f32 = max(l - P.x, 0.0); return vec4f(c * k / (l + 1e-4) / (1.0 + l * 0.06), 1.0); }
#endif
#if DOWN
fn post(uv: vec2f, frag: vec2f) -> vec4f { return vec4f(0.5 * box4(uv, 0.6) + 0.5 * box4(uv, 1.6), 1.0); }
#endif
#if UP
fn post(uv: vec2f, frag: vec2f) -> vec4f { return vec4f((0.5 * box4(uv, 0.5) + 0.5 * box4(uv, 1.2)) * P.x, 1.0); }
#endif
#if AO
// P = radius, strength, near, projection z scale. Q0 = tanX, tanY, target width, height
fn viewPos(uv: vec2f) -> vec3f { let s: vec2f = depthSize(); let t: vec2f = clamp(floor(uv * s - 0.25), vec2f(0.0), s - 1.0); let z: f32 = depthAt(t); let c: vec2f = (t + 0.5) / s; return vec3f((c.x * 2.0 - 1.0) * P2.x * z, (1.0 - c.y * 2.0) * P2.y * z, z); }
fn post(uv: vec2f, frag: vec2f) -> vec4f {
  let p: vec3f = viewPos(uv); if (p.z > P.w) { return vec4f(1.0); } let e: vec2f = 1.0 / P2.zw;
  let r: vec3f = viewPos(uv + vec2f(e.x, 0.0)) - p; let l: vec3f = p - viewPos(uv - vec2f(e.x, 0.0)); let b: vec3f = viewPos(uv + vec2f(0.0, e.y)) - p; let t: vec3f = p - viewPos(uv - vec2f(0.0, e.y));
  var dx: vec3f = r; if (abs(l.z) < abs(r.z)) { dx = l; } var dy: vec3f = b; if (abs(t.z) < abs(b.z)) { dy = t; } var n: vec3f = normalize(cross(dy, dx)); if (n.z > 0.0) { n = -n; }
  let rad: f32 = clamp(P.x / (p.z * P2.y) * 0.5, e.y * 3.0, 0.22); let j: f32 = ign(frag); let j2: f32 = fract(j * 7.13 + 0.37); var occ: f32 = 0.0; let asp: f32 = P2.w / P2.z;
  for (var i: i32 = 0; i < 12; i += 1) {
    let a: f32 = (f32(i) + j) * 2.3999632; let k: f32 = (f32(i) + j2 + 0.35) / 12.0; let q: vec3f = viewPos(uv + vec2f(cos(a) * asp, sin(a)) * rad * k * k) - p; let d2: f32 = dot(q, q);
    occ += max(dot(q, n) - 0.004 * p.z - 0.01, 0.0) / (d2 + 0.03 * P.x * P.x) * sat(1.0 - d2 / (P.x * P.x)) * P.x;
  }
  return vec4f(sat(1.0 - occ * P.y * 0.115));
}
#endif
#if AIRBLUR
fn viewZ(uv: vec2f) -> f32 { let s: vec2f = depthSize(); return depthAt(clamp(floor(uv * s), vec2f(0.0), s - 1.0)); }
fn post(uv: vec2f, frag: vec2f) -> vec4f { let e: vec2f = 1.0 / srcSize(); let z: f32 = viewZ(uv); var s: vec4f = vec4f(0.0); var w: f32 = 0.0;
  for (var y: i32 = -2; y < 2; y += 1) { for (var x: i32 = -2; x < 2; x += 1) { let o: vec2f = uv + (vec2f(f32(x), f32(y)) + 0.5) * e; let k: f32 = exp(-abs(viewZ(o) - z) / (z * 0.12 + 0.05)) + 1e-4; s += src4(o) * k; w += k; } } return s / w; }
#endif
#if AOBLUR
fn viewZ(uv: vec2f) -> f32 { let s: vec2f = depthSize(); return depthAt(clamp(floor(uv * s - 0.25), vec2f(0.0), s - 1.0)); }
fn post(uv: vec2f, frag: vec2f) -> vec4f { let e: vec2f = 1.0 / srcSize(); let z: f32 = viewZ(uv); var s: f32 = 0.0; var w: f32 = 0.0;
  for (var y: i32 = -2; y < 2; y += 1) { for (var x: i32 = -2; x < 2; x += 1) { let o: vec2f = uv + (vec2f(f32(x), f32(y)) + 0.5) * e; let k: f32 = exp(-abs(viewZ(o) - z) / (z * 0.03 + 0.02)); s += src(o).r * k; w += k; } } return vec4f(s / max(w, 1e-4)); }
#endif
#if FINAL
// P = bloom, vignette, grain, ambient shadow. P2 = colour fringe, sharpen, -, -
fn post(uv: vec2f, frag: vec2f) -> vec4f {
  var c: vec3f = src(uv); let d: vec2f = uv - 0.5;
  if (P2.x > 0.0) { c = vec3f(src(uv + d * P2.x).r, c.g, src(uv - d * P2.x).b); }
  if (P2.y > 0.0) { let e: vec2f = 1.0 / srcSize(); let m: vec3f = (src(uv + vec2f(e.x, 0.0)) + src(uv - vec2f(e.x, 0.0)) + src(uv + vec2f(0.0, e.y)) + src(uv - vec2f(0.0, e.y))) * 0.25; c = max(c + (c - m) * P2.y / (1.0 + max(c.r, max(c.g, c.b))), vec3f(0.0)); }
  if (P.w > 0.0) { let a: f32 = mix(1.0, aoAt(uv), P.w); let l: f32 = dot(c, vec3f(0.2126, 0.7152, 0.0722)); c *= mix(a, 1.0, sat(l * 0.45)); }
  if (P2.z > 0.5) { let q: vec4f = airAt(uv); c = c * (1.0 - q.a) + q.rgb; }
  c += bloomAt(uv) * P.x; c *= max(1.0 - P.y * dot(d, d), 0.0);
  c = display(c); let g: f32 = ign(frag + F.cam.w * 60.0); return vec4f(c + (g - 0.5) * (1.0 / 255.0 + P.z * 0.06 * (1.0 - c)), 1.0);
}
#endif
#if FINALL
// the same, for the lighter path where colours are already as you see them
fn post(uv: vec2f, frag: vec2f) -> vec4f {
  var c: vec3f = src(uv); let d: vec2f = uv - 0.5;
  if (P2.x > 0.0) { c = vec3f(src(uv + d * P2.x).r, c.g, src(uv - d * P2.x).b); }
  if (P2.y > 0.0) { let e: vec2f = 1.0 / srcSize(); let m: vec3f = (src(uv + vec2f(e.x, 0.0)) + src(uv - vec2f(e.x, 0.0)) + src(uv + vec2f(0.0, e.y)) + src(uv - vec2f(0.0, e.y))) * 0.25; c = max(c + (c - m) * P2.y, vec3f(0.0)); }
  if (P.w > 0.0) { let a: f32 = mix(1.0, aoAt(uv), P.w); let l: f32 = dot(c, vec3f(0.2126, 0.7152, 0.0722)); c *= mix(sqrt(a), 1.0, sat(l * l)); }
  if (P2.z > 0.5) { let q: vec4f = airAt(uv); let g: vec3f = q.rgb * F.misc.z; c = c * (1.0 - q.a); c = 1.0 - (1.0 - c) * (1.0 - encode(g / (1.0 + g))); }
  if (P.x > 0.0) { let b: vec3f = bloomAt(uv) * P.x * F.misc.z; c = 1.0 - (1.0 - c) * (1.0 - encode(b / (1.0 + b))); }
  c *= sqrt(max(1.0 - P.y * dot(d, d), 0.0)); let g: f32 = ign(frag + F.cam.w * 60.0); return vec4f(c + (g - 0.5) * (1.0 / 255.0 + P.z * 0.06 * (1.0 - c)), 1.0);
}
#endif
#if SHARP
// Makes a smaller picture bigger without going soft: finds which way the edges run and stretches the filter along them.
// The method is EASU from AMD FidelityFX Super Resolution 1.0 (MIT licence). P = sharpness
fn lum3(c: vec3f) -> f32 { return c.r * 0.5 + c.g + c.b * 0.5; }
fn edge1(w: f32, a: f32, b: f32, c: f32, d: f32, e: f32) -> vec3f { let x: f32 = d - b; let y: f32 = e - a; let lx: f32 = sat(abs(x) / max(max(abs(d - c), abs(c - b)), 1e-5)); let ly: f32 = sat(abs(y) / max(max(abs(e - c), abs(c - a)), 1e-5)); return vec3f(x, y, lx * lx + ly * ly) * w; }
fn weigh(o: vec2f, dir: vec2f, l2: vec2f, lob: f32, clp: f32) -> f32 { let v: vec2f = vec2f(o.x * dir.x + o.y * dir.y, o.y * dir.x - o.x * dir.y) * l2; let d2: f32 = min(dot(v, v), clp); var b: f32 = 0.4 * d2 - 1.0; var a: f32 = lob * d2 - 1.0; b *= b; a *= a; return (1.5625 * b - 0.5625) * a; }
fn post(uv: vec2f, frag: vec2f) -> vec4f {
  let pp: vec2f = uv * srcSize() - 0.5; let p: vec2f = floor(pp); let f: vec2f = pp - p;
  let b: vec3f = dot1(p + vec2f(0.0, -1.0)); let c: vec3f = dot1(p + vec2f(1.0, -1.0)); let e: vec3f = dot1(p + vec2f(-1.0, 0.0)); let f0: vec3f = dot1(p); let g: vec3f = dot1(p + vec2f(1.0, 0.0)); let h: vec3f = dot1(p + vec2f(2.0, 0.0)); let i: vec3f = dot1(p + vec2f(-1.0, 1.0)); let j: vec3f = dot1(p + vec2f(0.0, 1.0)); let k: vec3f = dot1(p + vec2f(1.0, 1.0)); let l: vec3f = dot1(p + vec2f(2.0, 1.0)); let n: vec3f = dot1(p + vec2f(0.0, 2.0)); let o: vec3f = dot1(p + vec2f(1.0, 2.0));
  let lb: f32 = lum3(b); let lc: f32 = lum3(c); let le: f32 = lum3(e); let lf: f32 = lum3(f0); let lg: f32 = lum3(g); let lh: f32 = lum3(h); let li: f32 = lum3(i); let lj: f32 = lum3(j); let lk: f32 = lum3(k); let ll: f32 = lum3(l); let ln: f32 = lum3(n); let lo: f32 = lum3(o);
  let q: vec3f = edge1((1.0 - f.x) * (1.0 - f.y), lb, le, lf, lg, lj) + edge1(f.x * (1.0 - f.y), lc, lf, lg, lh, lk) + edge1((1.0 - f.x) * f.y, lf, li, lj, lk, ln) + edge1(f.x * f.y, lg, lj, lk, ll, lo);
  var dir: vec2f = q.xy; let d2: f32 = dot(dir, dir); if (d2 < 3.0e-5) { dir = vec2f(1.0, 0.0); } else { dir *= inverseSqrt(d2); } var len: f32 = q.z * 0.5; len *= len; let st: f32 = dot(dir, dir) / max(abs(dir.x), abs(dir.y)); let l2: vec2f = vec2f(1.0 + (st - 1.0) * len, 1.0 - 0.5 * len); let lob: f32 = 0.5 - 0.29 * len; let clp: f32 = 1.0 / lob;
  let wb: f32 = weigh(vec2f(0.0, -1.0) - f, dir, l2, lob, clp); let wc: f32 = weigh(vec2f(1.0, -1.0) - f, dir, l2, lob, clp); let we: f32 = weigh(vec2f(-1.0, 0.0) - f, dir, l2, lob, clp); let wf: f32 = weigh(-f, dir, l2, lob, clp); let wg: f32 = weigh(vec2f(1.0, 0.0) - f, dir, l2, lob, clp); let wh: f32 = weigh(vec2f(2.0, 0.0) - f, dir, l2, lob, clp); let wi: f32 = weigh(vec2f(-1.0, 1.0) - f, dir, l2, lob, clp); let wj: f32 = weigh(vec2f(0.0, 1.0) - f, dir, l2, lob, clp); let wk: f32 = weigh(vec2f(1.0, 1.0) - f, dir, l2, lob, clp); let wl: f32 = weigh(vec2f(2.0, 1.0) - f, dir, l2, lob, clp); let wn: f32 = weigh(vec2f(0.0, 2.0) - f, dir, l2, lob, clp); let wo: f32 = weigh(vec2f(1.0, 2.0) - f, dir, l2, lob, clp);
  var s: vec3f = (b * wb + c * wc + e * we + f0 * wf + g * wg + h * wh + i * wi + j * wj + k * wk + l * wl + n * wn + o * wo) / (wb + wc + we + wf + wg + wh + wi + wj + wk + wl + wn + wo); let mn: vec3f = min(min(f0, g), min(j, k)); let mx: vec3f = max(max(f0, g), max(j, k)); s = clamp(s, mn, mx);
  let av: vec3f = (b + c + e + h + i + l + n + o) * 0.125; let room: vec3f = (mx - mn) * 0.35 + 0.01; s += clamp((s - av) * P.x, -room, room); return vec4f(clamp(s, vec3f(0.0), vec3f(1.0)), 1.0);
}
#endif
#if LINES
// a line around the things in the mask. P = colour, P2.x = width in dots
fn post(uv: vec2f, frag: vec2f) -> vec4f { let e: vec2f = P2.x / srcSize(); let m: f32 = src(uv).r; var x: f32 = 0.0; for (var i: i32 = 0; i < 12; i += 1) { let a: f32 = f32(i) * 0.5235988; x = max(x, src(uv + vec2f(cos(a), sin(a)) * e).r); if ((i & 1) == 0) { x = max(x, src(uv + vec2f(cos(a), sin(a)) * e * 0.5).r); } } let k: f32 = sat(x - m) * P.a; return vec4f(P.rgb * k, k); }
#endif
`
);
var AIR = (
  /* wgsl */
  `
fn airPass(uv: vec2f, frag: vec2f) -> vec4f {
  let p: vec2f = vec2f(uv.x, 1.0 - uv.y) * 2.0 - 1.0; let rd0: vec3f = F.fwd.xyz + F.right.xyz * p.x * abs(F.right.w) + F.up.xyz * p.y * F.up.w; let k: f32 = length(rd0); let rd: vec3f = rd0 / k; let end: f32 = min(airZ(uv) * k, F.air.y); let j: f32 = ign(frag); let st: f32 = end / 20.0; var sum: f32 = 0.0; let many: i32 = i32(F.sunCol.w);
  for (var i: i32 = 0; i < 20; i += 1) { let t: f32 = (f32(i) + j) * st; let w: vec3f = F.cam.xyz + rd * t; let z: f32 = t / k; var sh: f32 = 1.0; var c: i32 = 0; if (z > F.splits.x) { c = 1; } if (z > F.splits.y) { c = 2; } if (z > F.splits.z) { c = 3; } if (c < many && z < F.shadow.w) { let q: vec4f = F.shadowVP[c] * vec4f(w, 1.0); sh = tap(ndcUV(q.xy), c, q.z - 0.001); } sum += sh * exp(-max(w.y - F.fog.y, 0.0) * F.air.z); }
  let mu: f32 = dot(rd, F.sunDir.xyz); let g: f32 = 0.72; let ph: f32 = mix((1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * mu, 1.5) * 0.5, 1.0, F.air.w); var o: vec3f = F.sunCol.rgb * (sum * st * ph * F.air.x * 0.012); let n: i32 = min(i32(F.light.x), 16);
  for (var i: i32 = 0; i < n; i += 1) { let l0: vec4f = lightAt(u32(i) * 4u); let l1: vec4f = lightAt(u32(i) * 4u + 1u); if (l1.w > 0.5) { continue; } let q: vec3f = F.cam.xyz - l0.xyz; let b: f32 = dot(rd, q); let h: f32 = sqrt(max(dot(q, q) - b * b, 0.02)); let far: f32 = sat(1.0 - h * h * l0.w); o += l1.rgb * ((atan((end + b) / h) - atan(b / h)) / h * far * far * F.air.x * 0.006); }
  return vec4f(min(o, vec3f(40.0)), sat(1.0 - exp(-end * F.air.x * 0.004)));
}
`
);
var airWGSL = (ms) => FRAME_WGSL + `
@group(0) @binding(0) var<uniform> F: Frame;
@group(0) @binding(1) var shadowMap: texture_depth_2d_array;
@group(0) @binding(2) var shadowCmp: sampler_comparison;
@group(0) @binding(3) var<storage, read> lightB: array<vec4f>;
@group(0) @binding(4) var tDepth: ${ms ? "texture_depth_multisampled_2d" : "texture_depth_2d"};
fn ndcUV(p: vec2f) -> vec2f { return vec2f(p.x * 0.5 + 0.5, 0.5 - p.y * 0.5); }
fn tap(uv: vec2f, layer: i32, z: f32) -> f32 { return textureSampleCompareLevel(shadowMap, shadowCmp, uv, layer, z); }
fn lightAt(i: u32) -> vec4f { return lightB[i]; }
fn airZ(uv: vec2f) -> f32 { let s = vec2f(textureDimensions(tDepth)); return F.fwd.w / max(textureLoad(tDepth, vec2i(uv * s), 0), 1e-7); }
const Z: f32 = 0.0;` + FULL_WGSL + BASE + AIR + `
@fragment fn fs(q: Q) -> @location(0) vec4f { return airPass(q.uv, q.clip.xy); }`;
var postWGSL = (d, ms) => FRAME_WGSL + `
@group(0) @binding(0) var<uniform> P: vec4f;
@group(0) @binding(1) var<uniform> P2: vec4f;
@group(0) @binding(2) var smp: sampler;
@group(0) @binding(3) var tSrc: texture_2d<f32>;
@group(0) @binding(4) var<uniform> F: Frame;
${d.FINAL || d.FINALL ? "@group(0) @binding(5) var tBloom: texture_2d<f32>; @group(0) @binding(6) var tAO: texture_2d<f32>; @group(0) @binding(8) var tAir: texture_2d<f32>;" : ""}
${d.AO || d.AOBLUR || d.AIRBLUR ? `@group(0) @binding(7) var tDepth: ${ms ? "texture_depth_multisampled_2d" : "texture_depth_2d"};
fn depthSize() -> vec2f { return vec2f(textureDimensions(tDepth)); }
fn depthAt(t: vec2f) -> f32 { return F.fwd.w / max(textureLoad(tDepth, vec2i(t), 0), 1e-7); }` : ""}
const Z: f32 = 0.0;` + FULL_WGSL + `
fn src(uv: vec2f) -> vec3f { return textureSampleLevel(tSrc, smp, uv, 0.0).rgb; }
fn src4(uv: vec2f) -> vec4f { return textureSampleLevel(tSrc, smp, uv, 0.0); }
fn srcSize() -> vec2f { return vec2f(textureDimensions(tSrc)); }
fn dot1(p: vec2f) -> vec3f { return textureLoad(tSrc, vec2i(clamp(p, vec2f(0.0), srcSize() - 1.0)), 0).rgb; }
${d.FINAL || d.FINALL ? "fn airAt(uv: vec2f) -> vec4f { return textureSampleLevel(tAir, smp, uv, 0.0); } fn bloomAt(uv: vec2f) -> vec3f { return textureSampleLevel(tBloom, smp, uv, 0.0).rgb; } fn aoAt(uv: vec2f) -> f32 { return textureSampleLevel(tAO, smp, uv, 0.0).r; }" : ""}
` + pre(BASE + TONE + POST, d) + `
@fragment fn fs(q: Q) -> @location(0) vec4f { return post(q.uv, q.clip.xy); }`;
var QUAD = (
  /* wgsl */
  `
struct QO { clip: vec4f, uv: vec2f, loc: vec2f, half: vec2f, par: vec4f, c0: vec4f, c1: vec4f, kind: u32, scr: vec2f, cl: vec4f };
fn view2(p: vec2f) -> vec2f { let q: vec2f = p - U.a.xy; return vec2f(q.x * U.b.x - q.y * U.b.y, q.x * U.b.y + q.y * U.b.x) + U.a.zw; }
fn quad(v: u32) -> QO {
  let i: u32 = v >> 2u; let q0: vec4f = quadAt(i * 4u); let q1: vec4f = quadAt(i * 4u + 1u); let q2: vec4f = quadAt(i * 4u + 2u); let q3: vec4u = quadU(i * 4u + 3u);
  let k: vec2f = vec2f(f32(v & 1u), f32((v >> 1u) & 1u)); let kind: u32 = q3.z & 255u; var pad: f32 = 0.0; if (kind == 0u) { pad = q1.w + 1.0 / length(U.b.xy); }
  let half: vec2f = q0.zw * 0.5; let loc: vec2f = (k * 2.0 - 1.0) * (half + pad); let s: f32 = sin(q1.x); let c: f32 = cos(q1.x);
  let w: vec2f = view2(vec2f(loc.x * c - loc.y * s, loc.x * s + loc.y * c) + q0.xy); var cl: vec4f = vec4f(-1e9, -1e9, 1e9, 1e9); if (q3.w > 0u) { cl = clipAt(q3.w); }
  return QO(vec4f(w.x / U.c.x * 2.0 - 1.0, 1.0 - w.y / U.c.y * 2.0, 0.0, 1.0), mix(q2.xy, q2.zw, k), loc, half, q1, unpack8(q3.x), unpack8(q3.y), q3.z, w, cl);
}
fn quadColor(uv: vec2f, loc: vec2f, half: vec2f, par: vec4f, c0: vec4f, c1: vec4f, kl: u32, scr: vec2f, cl: vec4f) -> vec4f {
  let kind: u32 = kl & 255u; let t: vec4f = atlas(uv, i32(kl >> 8u)); let px: f32 = 1.0 / length(U.b.xy); let fw: f32 = max(fwidth(t.a), 0.004); var c: vec4f = vec4f(0.0);
  if (kind == 1u) { c = vec4f(c0.rgb * c0.a, c0.a) * t; }
  else if (kind == 2u) { let w: f32 = 0.5 - par.z; let a: f32 = smoothstep(w - fw, w + fw, t.a); let b: f32 = smoothstep(0.5 - fw, 0.5 + fw, t.a); let m: vec4f = mix(c1, c0, b); c = vec4f(m.rgb * m.a, m.a) * a; }
  else if (kind == 3u) { c = vec4f(c0.rgb * c0.a, c0.a) * t.a; }
  else {
    let r: f32 = min(par.y, min(half.x, half.y)); let q: vec2f = abs(loc) - half + r; let d: f32 = length(max(q, vec2f(0.0))) + min(max(q.x, q.y), 0.0) - r; let soft: f32 = max(par.w, px * 0.5);
    var f: vec4f = c0; if (par.z < 0.0) { f = mix(c0, c1, sat(loc.y / max(half.y, 1e-4) * 0.5 + 0.5)); }
    if (par.z > 0.0) { f = mix(c0, c1, smoothstep(-px * 0.5, px * 0.5, d + par.z)); }
    let a: f32 = f.a * (1.0 - smoothstep(-soft, soft, d)); c = vec4f(f.rgb * a, a);
  }
  if (scr.x < cl.x || scr.y < cl.y || scr.x > cl.z || scr.y > cl.w) { c = vec4f(0.0); }
  return c;
}
// Big groups of sprites use a leaner record: moving [x, y, angle, scale], fixed [w, h, uv, uv, colour, layer]
struct SO { clip: vec4f, uv: vec2f, col: vec4f, layer: u32 };
fn spriteV(v: u32) -> SO {
  let i: u32 = v >> 2u; let t: vec4f = quadAt(i); let a: vec4u = spA(i * 2u); let b: vec4u = spA(i * 2u + 1u); let k: vec2f = vec2f(f32(v & 1u), f32((v >> 1u) & 1u));
  let p: vec2f = (k - 0.5) * vec2f(asf(a.x), asf(a.y)) * t.w; let s: f32 = sin(t.z); let c: f32 = cos(t.z); let w: vec2f = view2(vec2f(p.x * c - p.y * s, p.x * s + p.y * c) + t.xy); let col: vec4f = unpack8(b.x);
  return SO(vec4f(w.x / U.c.x * 2.0 - 1.0, 1.0 - w.y / U.c.y * 2.0, 0.0, 1.0), mix(unpackUV(a.z), unpackUV(a.w), k), vec4f(col.rgb * col.a, col.a), b.y);
}
`
);
var VIEW2_WGSL = `struct View2 { a: vec4f, b: vec4f, c: vec4f, d: vec4f };`;
var quadWGSL = () => VIEW2_WGSL + `
@group(0) @binding(0) var<uniform> U: View2;
@group(0) @binding(1) var smp: sampler;
@group(0) @binding(2) var tex: texture_2d_array<f32>;
@group(0) @binding(3) var<storage, read> qB: array<vec4u>;
@group(0) @binding(4) var<storage, read> qU: array<vec4u>;
fn quadAt(i: u32) -> vec4f { return bitcast<vec4f>(qB[i]); }
fn quadU(i: u32) -> vec4u { return qB[i]; }
fn clipAt(i: u32) -> vec4f { return bitcast<vec4f>(qU[i]); }
fn spA(i: u32) -> vec4u { return qU[i]; }
fn asf(u: u32) -> f32 { return bitcast<f32>(u); }
fn unpack8(u: u32) -> vec4f { return unpack4x8unorm(u); }
fn unpackUV(u: u32) -> vec2f { return unpack2x16unorm(u); }
fn atlas(uv: vec2f, l: i32) -> vec4f { let s = vec2f(textureDimensions(tex)); let a = dpdx(uv) * s; let b = dpdy(uv) * s; let m = 0.5 * log2(max(max(dot(a, a), dot(b, b)), 1e-8)); return textureSampleLevel(tex, smp, uv, l & 255, select(clamp(m - 0.25, 0.0, 3.0), 0.0, l > 255)); }` + BASE + QUAD + `
struct QV { @builtin(position) clip: vec4f, @location(0) uv: vec2f, @location(1) loc: vec2f, @location(2) @interpolate(flat) half: vec2f, @location(3) @interpolate(flat) par: vec4f, @location(4) @interpolate(flat) c0: vec4f, @location(5) @interpolate(flat) c1: vec4f, @location(6) @interpolate(flat) kind: u32, @location(7) scr: vec2f, @location(8) @interpolate(flat) cl: vec4f };
@vertex fn vs(@builtin(vertex_index) v: u32) -> QV { let o = quad(v); return QV(o.clip, o.uv, o.loc, o.half, o.par, o.c0, o.c1, o.kind, o.scr, o.cl); }
@fragment fn fs(i: QV) -> @location(0) vec4f { return quadColor(i.uv, i.loc, i.half, i.par, i.c0, i.c1, i.kind, i.scr, i.cl); }`;
var spriteWGSL = () => VIEW2_WGSL + `
@group(0) @binding(0) var<uniform> U: View2;
@group(0) @binding(1) var smp: sampler;
@group(0) @binding(2) var tex: texture_2d<f32>;
@group(0) @binding(3) var<storage, read> qB: array<vec4f>;
@group(0) @binding(4) var<storage, read> qU: array<vec4u>;
struct SV { @builtin(position) clip: vec4f, @location(0) uv: vec2f, @location(1) @interpolate(flat) col: vec4f };
@vertex fn vs(@builtin(vertex_index) v: u32) -> SV {
  let i = v >> 2u; let t = qB[i]; let a = qU[i * 2u]; let k = vec2f(f32(v & 1u), f32((v >> 1u) & 1u)); let p = (k - 0.5) * bitcast<vec2f>(a.xy) * t.w; let s = sin(t.z); let c = cos(t.z);
  let q = vec2f(p.x * c - p.y * s, p.x * s + p.y * c) + t.xy - U.a.xy; let w = vec2f(q.x * U.b.x - q.y * U.b.y, q.x * U.b.y + q.y * U.b.x) + U.a.zw; let col = unpack4x8unorm(qU[i * 2u + 1u].x);
  return SV(vec4f(w.x / U.c.x * 2.0 - 1.0, 1.0 - w.y / U.c.y * 2.0, 0.0, 1.0), mix(unpack2x16unorm(a.z), unpack2x16unorm(a.w), k), vec4f(col.rgb * col.a, col.a));
}
@fragment fn fs(i: SV) -> @location(0) vec4f { return textureSample(tex, smp, i.uv) * i.col; }`;
var PARTICLE = (
  /* wgsl */
  `
struct PO { clip: vec4f, uv: vec2f, col: vec4f, kind: u32, world: vec3f };
fn particle(v: u32) -> PO {
  let i: u32 = v >> 2u; let a: vec4f = partAt(i * 4u); let b: vec4f = partAt(i * 4u + 1u); let c: vec4f = partAt(i * 4u + 2u); let d: vec4u = partU(i * 4u + 3u);
  let t: f32 = F.cam.w - a.w; let k: f32 = t / max(b.w, 1e-3); if (k < 0.0 || k >= 1.0 || b.w <= 0.0) { return PO(vec4f(0.0, 0.0, -9.0, 1.0), vec2f(0.0), vec4f(0.0), 0u, vec3f(0.0)); }
  var e: f32 = t; var vk: f32 = 1.0; if (c.w > 0.001) { vk = exp(-c.w * t); e = (1.0 - vk) / c.w; } let p: vec3f = a.xyz + b.xyz * e + vec3f(0.0, -0.5 * c.z * t * t, 0.0); let vel: vec3f = b.xyz * vk - vec3f(0.0, c.z * t, 0.0);
  let q: vec2f = vec2f(f32(v & 1u), f32((v >> 1u) & 1u)); let o: vec2f = q * 2.0 - 1.0; let size: f32 = mix(c.x, c.y, k) * 0.5; let sp: vec4f = unpack8(d.z); let ang: f32 = (sp.x - 0.5) * 20.0 * t + sp.y * 6.2832; let st: f32 = sp.z * 2.0;
  var rx: vec3f = F.right.xyz; var ry: vec3f = F.up.xyz; var w: vec3f = p;
  if (st > 0.01) { let dir: vec3f = vel - F.fwd.xyz * dot(vel, F.fwd.xyz); let l: f32 = length(dir); if (l > 1e-4) { ry = dir / l; rx = normalize(cross(ry, F.fwd.xyz)); } w = p + rx * o.x * size + ry * o.y * (size + l * st * 0.05); }
  else { let s: f32 = sin(ang); let cs: f32 = cos(ang); w = p + (rx * (o.x * cs - o.y * s) + ry * (o.x * s + o.y * cs)) * size; }
  var col: vec4f = mix(unpack8(d.x), unpack8(d.y), k); let fade: f32 = min(k * 12.0, 1.0); let boost: f32 = 1.0 + sp.w * 15.0; let rgb: vec3f = decode8(col.rgb) * boost * col.a * fade; let add: f32 = f32((d.w >> 8u) & 255u) / 255.0;
  return PO(F.vp * vec4f(w, 1.0), q, vec4f(rgb, col.a * fade * (1.0 - add)), d.w & 255u, w);
}
fn particleColor(uv: vec2f, col: vec4f, kind: u32, seed: f32) -> vec4f {
  let p: vec2f = uv * 2.0 - 1.0; let r: f32 = length(p); var a: f32 = 0.0;
  if (kind == 0u) { a = smoothstep(1.0, 0.0, r); a = a * a; }                                                                                       // soft glow
  else if (kind == 1u) { a = smoothstep(1.0, 0.86, r); }                                                                                            // dot
  else if (kind == 2u) { let n: f32 = noise(vec3f(p * 2.2, seed)) * 0.6 + noise(vec3f(p * 5.0, seed + 3.0)) * 0.4; a = smoothstep(1.0, 0.15, r + (n - 0.5) * 0.9) * (0.45 + 0.55 * n); } // smoke
  else if (kind == 3u) { let q: vec2f = abs(p); a = max(1.0 - (q.x + q.y), 0.0) + max(1.0 - q.x * 9.0 - q.y, 0.0) + max(1.0 - q.y * 9.0 - q.x, 0.0); a = min(a, 1.0); }                    // sparkle
  else if (kind == 4u) { a = smoothstep(0.12, 0.0, abs(r - 0.82)); }                                                                                // ring
  else if (kind == 5u) { a = step(max(abs(p.x), abs(p.y)), 0.8); }                                                                                  // square
  else { let an: f32 = atan2(p.x, -p.y); let s: f32 = cos(floor(0.5 + an / 1.2566) * 1.2566 - an) * r; a = smoothstep(0.5, 0.44, s * (0.75 + 0.25 * cos(an * 5.0)) ); }                  // star
  return col * a;
}
`
);
var particleWGSL = (d) => FRAME_WGSL + `
@group(0) @binding(0) var<uniform> F: Frame;
@group(0) @binding(1) var<storage, read> pB: array<vec4u>;
fn partAt(i: u32) -> vec4f { return bitcast<vec4f>(pB[i]); }
fn partU(i: u32) -> vec4u { return pB[i]; }
fn unpack8(u: u32) -> vec4f { return unpack4x8unorm(u); }
fn decode8(c: vec3f) -> vec3f { return c * (c * (c * 0.305306011 + 0.682171111) + 0.012522878); }` + pre(BASE + TONE + PARTICLE, d) + `
struct PV { @builtin(position) clip: vec4f, @location(0) uv: vec2f, @location(1) col: vec4f, @location(2) @interpolate(flat) kind: u32, @location(3) @interpolate(flat) seed: f32 };
@vertex fn vs(@builtin(vertex_index) v: u32) -> PV { let o = particle(v); return PV(o.clip, o.uv, o.col, o.kind, f32((v >> 2u) & 1023u)); }
@fragment fn fs(i: PV) -> @location(0) vec4f { let c = particleColor(i.uv, i.col, i.kind, i.seed); ${d.DIRECT ? "return vec4f(encode(clamp(c.rgb, vec3f(0), vec3f(1))), c.a);" : "return c;"} }`;
var LINE = (
  /* wgsl */
  `
struct LO { clip: vec4f, col: vec4f };
fn lineV(v: u32) -> LO {
  let i: u32 = v >> 2u; let a: vec4f = partAt(i * 2u); let b: vec4f = partAt(i * 2u + 1u); let bu: vec4u = partU(i * 2u + 1u); var c0: vec4f = F.vp * vec4f(a.xyz, 1.0); var c1: vec4f = F.vp * vec4f(b.xyz, 1.0);
  let nz: f32 = 0.02; if (c0.w < nz) { c0 = mix(c0, c1, (nz - c0.w) / max(c1.w - c0.w, 1e-5)); } if (c1.w < nz) { c1 = mix(c1, c0, (nz - c1.w) / max(c0.w - c1.w, 1e-5)); }
  let s: vec2f = F.misc.xy * 0.5; let d: vec2f = (c1.xy / c1.w - c0.xy / c0.w) * s; let n: vec2f = normalize(vec2f(-d.y, d.x) + vec2f(1e-6, 0.0)) * a.w * 0.5 / s; var c: vec4f = c0; if ((v & 1u) == 1u) { c = c1; } var side: f32 = 1.0; if ((v & 2u) == 2u) { side = -1.0; }
  return LO(vec4f(c.xy + n * side * c.w, c.z, c.w), unpack8(bu.w));
}`
);
var lineWGSL = (d) => FRAME_WGSL + `
@group(0) @binding(0) var<uniform> F: Frame;
@group(0) @binding(1) var<storage, read> pB: array<vec4u>;
fn partAt(i: u32) -> vec4f { return bitcast<vec4f>(pB[i]); }
fn partU(i: u32) -> vec4u { return pB[i]; }
fn unpack8(u: u32) -> vec4f { return unpack4x8unorm(u); }
fn decode8(c: vec3f) -> vec3f { return c * (c * (c * 0.305306011 + 0.682171111) + 0.012522878); }` + LINE + `
struct LV { @builtin(position) clip: vec4f, @location(0) @interpolate(flat) col: vec4f };
@vertex fn vs(@builtin(vertex_index) v: u32) -> LV { let o = lineV(v); return LV(o.clip, o.col); }
@fragment fn fs(i: LV) -> @location(0) vec4f { return vec4f(${d.DIRECT ? "i.col.rgb" : "decode8(i.col.rgb)"} * i.col.a, i.col.a); }`;
var cullWGSL = (kind) => pre(
  /* wgsl */
  `
struct C { planes: array<vec4f, 6>, cam: vec4f, info: vec4u, gap: array<vec4f, 8>, vp: mat4x4f, hz: vec4f };
struct B { center: vec4f, lod: vec4f, info: vec4u };
@group(0) @binding(0) var<uniform> c: C;
@group(0) @binding(1) var<storage, read> xf: array<vec4f>;
@group(0) @binding(2) var<storage, read> it: array<vec4u>;
@group(0) @binding(3) var<storage, read> bt: array<B>;
@group(0) @binding(4) var<storage, read_write> args: array<atomic<u32>>;
@group(0) @binding(5) var<storage, read_write> vis: array<u32>;
#if SEEN
@group(0) @binding(6) var<storage, read_write> seen: array<u32>;
#endif
#if SEEN
@group(0) @binding(8) var<storage, read_write> stat: array<atomic<u32>, 4>;
#endif
#if TEST
@group(0) @binding(7) var hzb: texture_2d<f32>;
fn hz(p: vec2i, l: i32) -> f32 { return textureLoad(hzb, p, l).x; }
fn hidden(o: vec3f, r: f32) -> bool { // the farthest thing drawn over this spot is still nearer than the object
  let q = c.vp * vec4f(o, 1); let z = q.w; if (z - r <= c.hz.x * 1.05) { return false; }
  let s = vec2f(length(vec3f(c.vp[0].x, c.vp[1].x, c.vp[2].x)), length(vec3f(c.vp[0].y, c.vp[1].y, c.vp[2].y))); let m = q.xy / s; let v = sqrt(m * m + z * z - r * r);
  let lo = (v * m - z * r) / (v * z + r * m) * s; let hi = (v * m + z * r) / max(v * z - r * m, vec2f(1e-4)) * s;
  let a = clamp(vec2f(lo.x, -hi.y) * 0.5 + 0.5, vec2f(0), vec2f(1)) * c.hz.yz; let b = clamp(vec2f(hi.x, -lo.y) * 0.5 + 0.5, vec2f(0), vec2f(1)) * c.hz.yz; let e = max(b.x - a.x, b.y - a.y);
  let l = clamp(i32(ceil(log2(max(e, 1.0)))), 0, i32(c.hz.w) - 1); let d = vec2i(textureDimensions(hzb, l)) - 1; let u = vec2u(u32(l)); let p = min(vec2i(a) >> u, d); let t = min(vec2i(b) >> u, d);
  return c.hz.x / (z - r) < min(min(hz(p, l), hz(t, l)), min(hz(vec2i(p.x, t.y), l), hz(vec2i(t.x, p.y), l)));
}
#endif
@compute @workgroup_size(64) fn cs(@builtin(global_invocation_id) g: vec3u) {
  let i = g.x; if (i >= c.info.x) { return; } let i1 = it[i * 2u + 1u]; if ((i1.x & c.info.y) != c.info.y) { return; }
#if FIRST
  if (seen[i] == 0u) { return; }
#endif
  let i0 = it[i * 2u]; let t = xf[i0.w * 2u]; let q = xf[i0.w * 2u + 1u]; let b = bt[i1.x & 0xffffu]; let sc = bitcast<vec3f>(i0.xyz);
  var o = b.center.xyz * sc * t.w; let k = 2.0 * cross(q.xyz, o); o = t.xyz + o + q.w * k + cross(q.xyz, k);
  let r = b.center.w * max(abs(sc.x), max(abs(sc.y), abs(sc.z))) * t.w; if (r <= 0.0) { return; }
  for (var p = 0; p < 6; p++) { if (dot(c.planes[p], vec4f(o, 1)) < -r) { return; } }
  let size = r / max(distance(o, c.cam.xyz), 1e-3) * c.cam.w; if (size < bitcast<f32>(c.info.z)) { return; }
#if FIRST
  if (size < 0.006) { return; } if ((i & 15u) == 0u) { atomicAdd(&stat[2], 1u); }
#endif
#if TEST
  let gone = hidden(o, r); if ((i & 15u) == 0u) { atomicAdd(&stat[0], 1u); if (gone) { atomicAdd(&stat[1], 1u); } } seen[i] = select(1u, 0u, gone); if (gone) { return; }
#endif
  var l = 0u; if (size < b.lod.x) { l = 1u; } if (size < b.lod.y) { l = 2u; } if (size < b.lod.z) { l = 3u; } l = min(l + c.info.w, b.info.w - 1u);
  vis[b.info.x + l * b.info.y + atomicAdd(&args[(b.info.z + l) * 5u + 1u], 1u)] = i;
}`,
  { SEEN: kind, FIRST: kind === "A", TEST: kind === "B" }
);
var hzbWGSL = (first, n) => (
  /* wgsl */
  `
@group(0) @binding(0) var src: ${first ? "texture_depth_2d" : "texture_2d<f32>"};
${Array.from({ length: n }, (_, k) => `@group(0) @binding(${k + 1}) var d${k}: texture_storage_2d<r32float, write>;`).join("\n")}
var<workgroup> g: array<f32, 64>;
@compute @workgroup_size(8, 8) fn cs(@builtin(workgroup_id) w: vec3u, @builtin(local_invocation_id) l: vec3u, @builtin(local_invocation_index) i: u32) {
  let m = vec2i(textureDimensions(src)) - 1; let p = vec2i(w.xy * 8u + l.xy); var v = 1.0; for (var k = 0; k < 4; k++) { v = min(v, textureLoad(src, min(p * 2 + vec2i(k & 1, k >> 1), m), 0)${first ? "" : ".x"}); } textureStore(d0, p, vec4f(v, 0, 0, 1)); g[i] = v;
${Array.from({ length: n - 1 }, (_, k) => `  workgroupBarrier(); if (((l.x | l.y) & ${(2 << k) - 1}u) == 0u) { v = min(min(g[i], g[i + ${1 << k}u]), min(g[i + ${8 << k}u], g[i + ${9 << k}u])); textureStore(d${k + 1}, p >> vec2u(${k + 1}u), vec4f(v, 0, 0, 1)); g[i] = v; }`).join("\n")}
}`
);
var FIX = (
  /* wgsl */
  `
@group(0) @binding(0) var<uniform> r: vec4u;
@group(0) @binding(1) var<storage, read_write> xf: array<vec4f>;
@compute @workgroup_size(64) fn cs(@builtin(global_invocation_id) g: vec3u) { if (g.x >= r.y) { return; } let k = (r.x + g.x) * 2u + 1u; let q = xf[k]; if (q.w > 1.5) { let h = q.y * 0.5; xf[k] = vec4f(0, sin(h), 0, cos(h)); } }`
);
var POSE = (
  /* wgsl */
  `
struct A { a: vec4u, at: vec4f, b: vec4u, bt: vec4f }; // clip start, frames, palette start, joints | start time, frames a second, loop, fade start | ... | fade length
@group(0) @binding(0) var<uniform> time: vec4f;
@group(0) @binding(1) var<storage, read> anim: array<A>;
@group(0) @binding(2) var<storage, read> clip: array<vec4f>;
@group(0) @binding(3) var<storage, read> jobs: array<vec2u>;
@group(0) @binding(4) var<storage, read_write> pal: array<vec4f>;
struct R { x: vec4f, y: vec4f, z: vec4f };
fn at(c: vec4u, t: vec4f, joints: u32, j: u32) -> R {
  let n = f32(c.y); var f = (time.x - t.x) * t.y; let last = max(n - 1.0, 1.0); if (t.z > 0.5) { f = f - floor(f / last) * last; } else { f = clamp(f, 0.0, n - 1.0); }
  let k = floor(f); let w = f - k; let i = c.x + (u32(k) * joints + j) * 3u; let e = c.x + (min(u32(k) + 1u, c.y - 1u) * joints + j) * 3u;
  return R(mix(clip[i], clip[e], w), mix(clip[i + 1u], clip[e + 1u], w), mix(clip[i + 2u], clip[e + 2u], w));
}
@compute @workgroup_size(64) fn cs(@builtin(global_invocation_id) g: vec3u) {
  if (g.x >= u32(time.y)) { return; } let job = jobs[g.x]; let a = anim[job.x]; var r = at(a.a, a.at, a.a.w, job.y); let len = a.bt.w;
  if (len > 0.0) { let w = clamp((time.x - a.at.w) / len, 0.0, 1.0); if (w < 1.0 && a.b.y > 0u) { let o = at(a.b, a.bt, a.a.w, job.y); r = R(mix(o.x, r.x, w), mix(o.y, r.y, w), mix(o.z, r.z, w)); } }
  let p = (a.a.z + job.y) * 3u; pal[p] = r.x; pal[p + 1u] = r.y; pal[p + 2u] = r.z;
}`
);
var blitWGSL = () => `
@group(0) @binding(0) var<uniform> U: array<vec4f, 2>;
@group(0) @binding(1) var t: texture_2d<f32>;
@group(0) @binding(2) var s: sampler;
const Z: f32 = 0.0;${FULL_WGSL}
@fragment fn fs(q: Q) -> @location(0) vec4f { let P = U[0]; let e = abs(q.uv - 0.5) * P.xy - P.xy * 0.5 + P.z; let d = length(max(e, vec2f(0))) + min(max(e.x, e.y), 0.0) - P.z; let a = clamp(0.5 - d, 0.0, 1.0); let b = U[1].w * clamp(d + P.w + 0.5, 0.0, 1.0); return vec4f(mix(textureSampleLevel(t, s, q.uv, 0.0).rgb, U[1].rgb, b), 1.0) * a; }`;
var NINE = () => (
  /* wgsl */
  `
@group(0) @binding(0) var cube: texture_cube<f32>;
@group(0) @binding(1) var lin: sampler;
@group(0) @binding(2) var<storage, read_write> out9: array<vec4f, 9>;
fn cubeAt(d: vec3f, l: f32) -> vec3f { return textureSampleLevel(cube, lin, d, l).rgb; }
${/fn nine[\s\S]*?\n}\n/.exec(BAKE)[0]}
@compute @workgroup_size(9) fn cs(@builtin(local_invocation_index) k: u32) { out9[k] = vec4f(nine(k), 1.0); }`
);
var MIPS = (
  /* wgsl */
  `
@group(0) @binding(0) var t: texture_2d<f32>;
@group(0) @binding(1) var s: sampler;
const Z: f32 = 0.0;${FULL_WGSL}
@fragment fn fs(q: Q) -> @location(0) vec4f { return textureSampleLevel(t, s, q.uv, 0.0); }`
);
var HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; precision highp usampler2D; precision highp samplerCube; precision highp sampler2DArray; precision highp sampler2DArrayShadow;
#define select(a,b,c) ((c)?(b):(a))
`;
var DATA_GLSL = `${FRAME_GLSL}
uniform sampler2D matB, palB; uniform mat4 V; uniform vec4 eyeV; vec4 toClip(vec3 w) { return V * vec4(w, 1.0); } vec4 eyeAt() { return eyeV; }
ivec2 at(uint i) { return ivec2(int(i & 1023u), int(i >> 10u)); }
vec4 matAt(uint i) { return texelFetch(matB, at(i), 0); }
vec4 palAt(uint i) { return texelFetch(palB, at(i), 0); }
float asf(uint u) { return uintBitsToFloat(u); }
vec4 unpack8(uint u) { return vec4(float(u & 255u), float((u >> 8u) & 255u), float((u >> 16u) & 255u), float(u >> 24u)) / 255.0; }
vec3 decode8(vec3 c) { return c * (c * (c * 0.305306011 + 0.682171111) + 0.012522878); }
vec2 ndcUV(vec2 p) { return p * 0.5 + 0.5; }
vec4 W0, W1;
`;
var TEX_GLSL = `uniform sampler2D tBase, tNorm, tMR, tGlow, tAO;
vec4 texBase(vec2 uv) { return texture(tBase, uv); } vec4 texNorm(vec2 uv) { return texture(tNorm, uv); } vec4 texMR(vec2 uv) { return texture(tMR, uv); } vec4 texGlow(vec2 uv) { return texture(tGlow, uv); } vec4 texAO(vec2 uv) { return texture(tAO, uv); }
`;
var LIT_GLSL = `uniform sampler2DArrayShadow shadowMap; uniform samplerCube envCube; layout(std140) uniform Round { vec4 sh[9]; } R9; uniform highp sampler3D giT; vec4 giAt(vec3 p) { return textureLod(giT, p, 0.0); } uniform sampler2D lightB; uniform usampler2D cellB;
float tap(vec2 uv, int layer, float z) { return texture(shadowMap, vec4(uv, float(layer), z)); }
vec3 envSpec(vec3 d, float lod) { return textureLod(envCube, d, lod).rgb; }
vec3 round9(vec3 d, float a, float b) { return max(R9.sh[0].rgb + (R9.sh[1].rgb * d.y + R9.sh[2].rgb * d.z + R9.sh[3].rgb * d.x) * a + (R9.sh[4].rgb * (d.x * d.y) + R9.sh[5].rgb * (d.y * d.z) + R9.sh[6].rgb * (3.0 * d.z * d.z - 1.0) + R9.sh[7].rgb * (d.x * d.z) + R9.sh[8].rgb * (d.x * d.x - d.y * d.y)) * b, vec3(0.0)); }
vec3 envDiff(vec3 d) { return round9(d, 1.0, 1.0); } vec3 envRough(vec3 d, float r) { return round9(d, 1.45 - 0.55 * r, 2.9 - 1.9 * r); }
vec4 lightAt(uint i) { return texelFetch(lightB, at(i), 0); } uvec4 cellAt(uint i) { return texelFetch(cellB, at(i), 0); }
`;
var IN_GLSL = (d) => `layout(location=0) in vec3 p; layout(location=1) in vec2 no; layout(location=2) in vec2 uv; layout(location=3) in vec4 col; ${d.SKIN ? "layout(location=4) in uvec4 j; layout(location=5) in vec4 w; " : ""}layout(location=6) in vec4 inA; layout(location=7) in uvec4 inB; layout(location=8) in uvec4 inC; ${d.SKIN ? "layout(location=9) in uint inJ;" : "const uint inJ = 0u;"}
`;
var SEE_GLSL = `uniform sampler2D behindT, behindDT, mirrorT; uniform vec4 R;
ivec2 dotOf(vec2 uv) { vec2 p = vec2(uv.x, 1.0 - uv.y) * F.misc.xy - vec2(0.0, Y); return ivec2(clamp(p, vec2(0.0), R.xy - 1.0)); }
vec3 behind(vec2 uv) { vec2 p = vec2(uv.x, 1.0 - uv.y) * F.misc.xy - vec2(0.0, Y); return textureLod(behindT, clamp(p, vec2(0.5), R.xy - 0.5) / R.zw, 0.0).rgb; }
vec4 mirrorAt(vec2 uv) { return textureLod(mirrorT, vec2(uv.x, 1.0 - uv.y), 0.0); }
float behindZ(vec2 uv) { float z = texelFetch(behindDT, dotOf(uv), 0).r, n = F.fwd.w, f = F.grade.w; return F.right.w < 0.0 ? n + z * (f - n) : n * f / (f - z * (f - n)); }
`;
function sceneGLSL(d, hooks = {}) {
  d = { ...d, STREAM: true };
  const v = HEAD + DATA_GLSL + IN_GLSL(d) + toGLSL(pre(BASE + VERTEX.replace("/*OWN*/", "").replace("/*SHAPE*/", (d.WATER ? WAVES : "") + (hooks.shape || "")), d)) + `
out vec3 vW; out vec3 vN; out vec2 vU; out vec4 vC; out vec3 vI;
void main() { VO o = vertex(${VS_ARGS(d)}); gl_Position = vec4(o.clip.xy, o.clip.z * 2.0 - o.clip.w, o.clip.w); vW = o.world; vN = o.n; vU = o.uv; vC = o.col; vI = vec3(o.mat, o.id & 1023u, o.id >> 10u); }`;
  const f = HEAD + DATA_GLSL + (d.TEX || d.MAPS ? TEX_GLSL : "") + LIT_GLSL + "uniform float Y;\n" + (d.WATER ? SEE_GLSL : "") + toGLSL(
    pre(
      BASE + TONE + ENDING + LIGHTING.replace("/*OWN2*/", "").replace("/*SURFACE*/", hooks.surface || "") + (d.WATER ? WAVES + WATER : ""),
      d
    )
  ) + `
in vec3 vW; in vec3 vN; in vec2 vU; in vec4 vC; in vec3 vI; out vec4 o;
void main() { uvec3 k = uvec3(vI + 0.5); vec2 at = vec2(gl_FragCoord.x, F.misc.y - gl_FragCoord.y - Y); o = ${d.WATER ? "water(vW, vN, k.x, at)" : "surface(vW, vN, vU, vC, k.x, k.y + (k.z << 10u), at, gl_FrontFacing)"}; }`;
  return [v, f];
}
function depthGLSL(d, hooks = {}) {
  d = { ...d, STREAM: true };
  const v = HEAD + DATA_GLSL + IN_GLSL(d) + toGLSL(pre(BASE + VERTEX.replace("/*OWN*/", "").replace("/*SHAPE*/", (d.WATER ? WAVES : "") + (hooks.shape || "")), d)) + `
out vec2 vU; out float vA; out float vI;
void main() { VO o = vertex(${VS_ARGS(d)}); gl_Position = vec4(o.clip.xy, o.clip.z * 2.0 - o.clip.w, o.clip.w); vU = o.uv; vA = o.col.a; vI = float(o.mat); }`;
  return [
    v,
    HEAD + (d.MASK ? DATA_GLSL + TEX_GLSL + `in vec2 vU; in float vA; in float vI; void main() { uint vM = uint(vI + 0.5); vec4 m = matAt(vM * 7u + 3u); if (texBase(vU * m.xy + m.zw).a * vA * matAt(vM * 7u).a < matAt(vM * 7u + 1u).w) discard; }` : "void main() {}")
  ];
}
var FULL_GLSL = HEAD + `out vec2 vUv; uniform float Z; void main() { vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); gl_Position = vec4(p * 2.0 - 1.0, Z, 1.0); vUv = p; }`;
var skyGLSL = (d) => [
  FULL_GLSL,
  HEAD + FRAME_GLSL + SKY_GLSL + `uniform samplerCube cube; uniform sampler2D cloudT; vec2 cloudTex(vec2 uv) { return textureLod(cloudT, uv, 0.0).xy; } vec3 cubeAt(vec3 d, float l) { return textureLod(cube, d, l).rgb; }` + toGLSL(pre(BASE + TONE + ENDING + SKY + BACKDROP, d)) + `in vec2 vUv; out vec4 o; void main() { o = backdrop(vUv * 2.0 - 1.0); }`
];
var bakeGLSL = () => [
  FULL_GLSL,
  HEAD + SKY_GLSL + `uniform vec4 B; uniform samplerCube cube; uniform sampler2D flat_; vec3 cubeAt(vec3 d, float l) { return textureLod(cube, d, l).rgb; } vec3 flatAt(vec2 uv) { return textureLod(flat_, uv, 0.0).rgb; }` + toGLSL(BASE + SKY + FACE + BAKE).replace("i >> 1u", "i >> 1") + `in vec2 vUv; out vec4 o; void main() { o = bake(vUv); }`
];
var postGLSL = (d) => [
  FULL_GLSL,
  HEAD + FRAME_GLSL + `uniform vec4 P, P2; uniform float Y; uniform sampler2D tSrc, tBloom, tAO, tDepth, tAir; in vec2 vUv; out vec4 o;
vec4 src4(vec2 uv) { return textureLod(tSrc, vec2(uv.x, 1.0 - uv.y), 0.0); } vec3 dot1(vec2 p) { ivec2 s = textureSize(tSrc, 0), q = clamp(ivec2(p), ivec2(0), s - 1); return texelFetch(tSrc, ivec2(q.x, s.y - 1 - q.y), 0).rgb; } vec4 airAt(vec2 uv) { return textureLod(tAir, vec2(uv.x, 1.0 - uv.y), 0.0); }
vec3 src(vec2 uv) { return textureLod(tSrc, vec2(uv.x, 1.0 - uv.y), 0.0).rgb; } vec2 srcSize() { return vec2(textureSize(tSrc, 0)); } vec3 bloomAt(vec2 uv) { return textureLod(tBloom, vec2(uv.x, 1.0 - uv.y), 0.0).rgb; } float aoAt(vec2 uv) { return textureLod(tAO, vec2(uv.x, 1.0 - uv.y), 0.0).r; }
vec2 depthSize() { return vec2(textureSize(tDepth, 0)); } float depthAt(vec2 t) { float z = texelFetch(tDepth, ivec2(int(t.x), textureSize(tDepth, 0).y - 1 - int(t.y)), 0).r; float n = F.fwd.w, f = F.grade.w; return n * f / (f - z * (f - n)); }` + toGLSL(pre(BASE + TONE + POST, d)) + `
void main() { o = post(vec2(vUv.x, 1.0 - vUv.y), vec2(gl_FragCoord.x, F.misc.y - gl_FragCoord.y - Y)); }`
];
var layGLSL = (deep) => [
  FULL_GLSL,
  HEAD + `uniform sampler2D tSrc${deep ? ", tDepth" : ""}; uniform float Y; out vec4 o; void main() { ivec2 p = ivec2(gl_FragCoord.xy) - ivec2(0, int(Y)); o = texelFetch(tSrc, p, 0);${deep ? " gl_FragDepth = texelFetch(tDepth, p, 0).r;" : ""} }`
];
var airGLSL = () => [
  FULL_GLSL,
  HEAD + FRAME_GLSL + `uniform sampler2DArrayShadow shadowMap; uniform sampler2D lightB, tDepth; in vec2 vUv; out vec4 o; float tap(vec2 uv, int layer, float z) { return texture(shadowMap, vec4(uv, float(layer), z)); } vec4 lightAt(uint i) { return texelFetch(lightB, ivec2(int(i & 1023u), int(i >> 10u)), 0); } vec2 ndcUV(vec2 p) { return p * 0.5 + 0.5; }
float airZ(vec2 uv) { ivec2 s = textureSize(tDepth, 0); float z = texelFetch(tDepth, clamp(ivec2(vec2(uv.x, 1.0 - uv.y) * vec2(s)), ivec2(0), s - 1), 0).r, n = F.fwd.w, f = F.grade.w; return n * f / (f - z * (f - n)); }` + toGLSL(BASE + AIR) + ` void main() { o = airPass(vec2(vUv.x, 1.0 - vUv.y), gl_FragCoord.xy); }`
];
var blitGLSL = () => [
  FULL_GLSL,
  HEAD + `uniform sampler2D tSrc; uniform vec4 P, P2; in vec2 vUv; out vec4 o; void main() { vec2 q = abs(vUv - 0.5) * P.xy - P.xy * 0.5 + P.z; float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - P.z, a = clamp(0.5 - d, 0.0, 1.0), b = P2.w * clamp(d + P.w + 0.5, 0.0, 1.0); o = vec4(mix(textureLod(tSrc, vUv, 0.0).rgb, P2.rgb, b), 1.0) * a; }`
];
var QUAD_HEAD = HEAD + `uniform View2 { vec4 a, b, c, d; } U; uniform usampler2D qB; uniform usampler2D qU;
ivec2 at(uint i) { return ivec2(int(i & 1023u), int(i >> 10u)); }
vec4 quadAt(uint i) { return uintBitsToFloat(texelFetch(qB, at(i), 0)); } uvec4 quadU(uint i) { return texelFetch(qB, at(i), 0); } vec4 clipAt(uint i) { return uintBitsToFloat(texelFetch(qU, at(i), 0)); } uvec4 spA(uint i) { return texelFetch(qU, at(i), 0); }
float asf(uint u) { return uintBitsToFloat(u); } vec4 unpack8(uint u) { return vec4(float(u & 255u), float((u >> 8u) & 255u), float((u >> 16u) & 255u), float(u >> 24u)) / 255.0; } vec2 unpackUV(uint u) { return vec2(float(u & 65535u), float(u >> 16u)) / 65535.0; }
`.replace("uniform View2", "layout(std140) uniform View2");
var halfFix = (s) => s.replace(/\bhalf\b/g, "half_");
var quadGLSL = () => {
  const q = halfFix(toGLSL(BASE + QUAD)), cut = q.indexOf("vec4 quadColor"), end = q.indexOf("struct SO");
  return [
    QUAD_HEAD + q.slice(0, cut) + q.slice(end) + `
out vec2 vU; out vec2 vL; flat out vec2 vH; flat out vec4 vP; flat out vec4 vA; flat out vec4 vB; flat out uint vK; out vec2 vS; flat out vec4 vCl;
void main() { QO o = quad(uint(gl_VertexID)); gl_Position = o.clip; vU = o.uv; vL = o.loc; vH = o.half_; vP = o.par; vA = o.c0; vB = o.c1; vK = o.kind; vS = o.scr; vCl = o.cl; }`,
    QUAD_HEAD + "uniform sampler2DArray tex; vec4 atlas(vec2 uv, int l) { vec2 s = vec2(textureSize(tex, 0).xy); vec2 a = dFdx(uv) * s; vec2 b = dFdy(uv) * s; float m = 0.5 * log2(max(max(dot(a, a), dot(b, b)), 1e-8)); return textureLod(tex, vec3(uv, float(l & 255)), l > 255 ? 0.0 : clamp(m - 0.25, 0.0, 3.0)); }" + halfFix(toGLSL(BASE)) + q.slice(cut, end) + `
in vec2 vU; in vec2 vL; flat in vec2 vH; flat in vec4 vP; flat in vec4 vA; flat in vec4 vB; flat in uint vK; in vec2 vS; flat in vec4 vCl; out vec4 o; void main() { o = quadColor(vU, vL, vH, vP, vA, vB, vK, vS, vCl); }`
  ];
};
var spriteGLSL = (own2) => [
  HEAD + `uniform vec4 R; layout(std140) uniform View2 { vec4 a, b, c, d; } U; layout(location=0) in vec2 m; layout(location=1) in vec2 uv; layout(location=2) in vec4 col; layout(location=3) in uint l; out vec2 vU; out vec4 vC; out float vL;
void main() { vec2 q = m - U.a.xy, w = vec2(q.x * U.b.x - q.y * U.b.y, q.x * U.b.y + q.y * U.b.x) + U.a.zw; gl_Position = vec4(w.x / U.c.x * 2.0 - 1.0, 1.0 - w.y / U.c.y * 2.0, 0.0, 1.0); vU = uv${own2 ? " * R.xy + R.zw" : ""}; vC = vec4(col.rgb * col.a, col.a); vL = float(l & 255u); }`,
  own2 ? HEAD + "uniform sampler2D tex; in vec2 vU; in vec4 vC; out vec4 o; void main() { o = texture(tex, vU) * vC; }" : HEAD + "uniform sampler2DArray tex; uniform float L; in vec2 vU; in vec4 vC; in float vL; out vec4 o; void main() { o = (L < 0.0 ? texture(tex, vec3(vU, floor(vL + 0.5))) : textureLod(tex, vec3(vU, floor(vL + 0.5)), L)) * vC; }"
];
var PART_HEAD = `${FRAME_GLSL} uniform usampler2D pB; ivec2 at(uint i) { return ivec2(int(i & 1023u), int(i >> 10u)); } vec4 partAt(uint i) { return uintBitsToFloat(texelFetch(pB, at(i), 0)); } uvec4 partU(uint i) { return texelFetch(pB, at(i), 0); }
vec4 unpack8(uint u) { return vec4(float(u & 255u), float((u >> 8u) & 255u), float((u >> 16u) & 255u), float(u >> 24u)) / 255.0; } vec3 decode8(vec3 c) { return c * (c * (c * 0.305306011 + 0.682171111) + 0.012522878); }
`;
var particleGLSL = (d) => {
  const q = toGLSL(BASE + TONE + PARTICLE), cut = q.indexOf("vec4 particleColor");
  return [
    HEAD + PART_HEAD + q.slice(0, cut) + `out vec2 vU; out vec4 vC; flat out uint vK; flat out float vS; void main() { PO o = particle(uint(gl_VertexID)); gl_Position = vec4(o.clip.xy, o.clip.z * 2.0 - o.clip.w, o.clip.w); vU = o.uv; vC = o.col; vK = o.kind; vS = float((gl_VertexID >> 2) & 1023); }`,
    HEAD + FRAME_GLSL + toGLSL(BASE + TONE) + q.slice(cut) + `in vec2 vU; in vec4 vC; flat in uint vK; flat in float vS; out vec4 o; void main() { vec4 c = particleColor(vU, vC, vK, vS); o = ${d.DIRECT ? "vec4(encode(clamp(c.rgb, 0.0, 1.0)), c.a)" : "c"}; }`
  ];
};
var lineGLSL = (d) => [
  HEAD + PART_HEAD + toGLSL(LINE) + `flat out vec4 vC; void main() { LO o = lineV(uint(gl_VertexID)); gl_Position = vec4(o.clip.xy, o.clip.z * 2.0 - o.clip.w, o.clip.w); vC = vec4(${d.DIRECT ? "o.col.rgb" : "decode8(o.col.rgb)"} * o.col.a, o.col.a); }`,
  HEAD + `flat in vec4 vC; out vec4 o; void main() { o = vC; }`
];
var SPLAT = (
  /* wgsl */
  `
struct PS { clip: vec4f, uv: vec2f, col: vec4f };
fn splat(v: u32, i: u32) -> PS {
  let a: vec4u = spl(i * 2u); let b: vec4u = spl(i * 2u + 1u); let wp: vec4f = M * vec4f(asf(a.x), asf(a.y), asf(a.z), 1.0); let d: vec3f = wp.xyz - F.cam.xyz; let z: f32 = dot(d, F.fwd.xyz); let col: vec4f = unpack8(a.w);
  if (z < F.fwd.w * 2.0 || col.a < 0.004) { return PS(vec4f(0.0, 0.0, -9.0, 1.0), vec2f(0.0), vec4f(0.0)); }
  let q0: vec2f = halves(b.x); let q1: vec2f = halves(b.y); let q2: vec2f = halves(b.z); let S: mat3x3f = mat3x3f(vec3f(q0.x, q0.y, q1.x), vec3f(q0.y, q1.y, q2.x), vec3f(q1.x, q2.x, q2.y)); // how it is spread in space
  let rx: vec3f = (vec4f(F.right.xyz, 0.0) * M).xyz; let ry: vec3f = (vec4f(F.up.xyz, 0.0) * M).xyz; let rz: vec3f = (vec4f(F.fwd.xyz, 0.0) * M).xyz; let fx: f32 = F.misc.x * 0.5 / abs(F.right.w); let fy: f32 = F.misc.y * 0.5 / F.up.w; let x: f32 = dot(d, F.right.xyz); let y: f32 = dot(d, F.up.xyz);
  let jx: vec3f = (rx * z - rz * x) * (fx / (z * z)); let jy: vec3f = (ry * z - rz * y) * (fy / (z * z)); let sx: vec3f = S * jx; let sy: vec3f = S * jy; let c0: f32 = dot(jx, sx) + 0.35; let c1: f32 = dot(jx, sy); let c2: f32 = dot(jy, sy) + 0.35;
  let mid: f32 = 0.5 * (c0 + c2); let r: f32 = length(vec2f(0.5 * (c0 - c2), c1)); let l0: f32 = mid + r; let l1: f32 = max(mid - r, 0.1); var e: vec2f = vec2f(c1, l0 - c0); if (abs(c1) < 1e-6) { if (c0 >= c2) { e = vec2f(1.0, 0.0); } else { e = vec2f(0.0, 1.0); } } e = normalize(e);
  let k: vec2f = vec2f(f32(v & 1u), f32((v >> 1u) & 1u)) * 4.0 - 2.0; let o: vec2f = e * (min(sqrt(2.0 * l0), 1024.0) * k.x) + vec2f(e.y, -e.x) * (min(sqrt(2.0 * l1), 1024.0) * k.y); let c: vec4f = F.vp * vec4f(wp.xyz, 1.0); return PS(vec4f(c.xy + o * 2.0 / F.misc.xy * c.w, c.z, c.w), k, col);
}
fn splatColor(uv: vec2f, col: vec4f) -> vec4f { let r: f32 = dot(uv, uv); if (r > 4.0) { return vec4f(0.0); } let a: f32 = col.a * exp(-r); return vec4f(TO(col.rgb) * a, a); }
`
);
var splatTone = (d) => d.DIRECT ? "fn TO(c: vec3f) -> vec3f { return c; }" : "fn TO(c: vec3f) -> vec3f { let q: vec3f = decode(min(c, vec3f(0.98))); return q / max(1.3 - q, vec3f(0.14)) * 0.9 / F.misc.z; }";
var splatWGSL = (d) => FRAME_WGSL + `
@group(0) @binding(0) var<uniform> F: Frame;
@group(0) @binding(1) var<uniform> M: mat4x4f;
@group(0) @binding(2) var<storage, read> sB: array<vec4u>;
fn spl(i: u32) -> vec4u { return sB[i]; } fn asf(u: u32) -> f32 { return bitcast<f32>(u); } fn unpack8(u: u32) -> vec4f { return unpack4x8unorm(u); } fn halves(u: u32) -> vec2f { return unpack2x16float(u); }
` + BASE + TONE + splatTone(d) + SPLAT + `
struct V { @builtin(position) clip: vec4f, @location(0) uv: vec2f, @location(1) @interpolate(flat) col: vec4f };
@vertex fn vs(@builtin(vertex_index) v: u32, @location(0) i: u32) -> V { let o = splat(v, i); return V(o.clip, o.uv, o.col); }
@fragment fn fs(i: V) -> @location(0) vec4f { return splatColor(i.uv, i.col); }`;
var splatGLSL = (d) => [
  HEAD + FRAME_GLSL + `uniform mat4 M; uniform usampler2D sB; layout(location=6) in uint id; uvec4 spl(uint i) { return texelFetch(sB, ivec2(int(i & 2047u), int(i >> 11u)), 0); } float asf(uint u) { return uintBitsToFloat(u); } vec2 halves(uint u) { return unpackHalf2x16(u); }
vec4 unpack8(uint u) { return vec4(float(u & 255u), float((u >> 8u) & 255u), float((u >> 16u) & 255u), float(u >> 24u)) / 255.0; }` + toGLSL(BASE + TONE + splatTone(d) + SPLAT) + `out vec2 vU; out vec4 vC; void main() { PS o = splat(uint(gl_VertexID), id); gl_Position = vec4(o.clip.xy, o.clip.z * 2.0 - o.clip.w, o.clip.w); vU = o.uv; vC = o.col; }`,
  HEAD + FRAME_GLSL + toGLSL(BASE + TONE + splatTone(d)) + `in vec2 vU; in vec4 vC; out vec4 o; void main() { float r = dot(vU, vU); if (r > 4.0) discard; float a = vC.a * exp(-r); o = vec4(TO(vC.rgb) * a, a); }`
];
function toneOf(c, kind) {
  if (kind < 0.5) return c.map((x) => Math.max(0, Math.min(1, x * (2.51 * x + 0.03) / (x * (2.43 * x + 0.59) + 0.14))));
  if (kind > 3.5 && kind < 4.5) {
    const y = c.map((v2) => v2 / 0.6), d = (a, b, e, v2 = y) => a * v2[0] + b * v2[1] + e * v2[2], v = [d(0.59719, 0.35458, 0.04823), d(0.076, 0.90834, 0.01566), d(0.0284, 0.13383, 0.83777)].map(
      (v2) => (v2 * (v2 + 0.0245786) - 90537e-9) / (v2 * (0.983729 * v2 + 0.432951) + 0.238081)
    );
    return [d(1.60475, -0.53108, -0.07367, v), d(-0.10208, 1.10813, -605e-5, v), d(-327e-5, -0.07276, 1.07602, v)].map(
      (v2) => Math.max(0, Math.min(1, v2))
    );
  }
  if (kind > 4.5) return c.map((x) => x / (1 + x));
  if (kind > 0.5 && kind < 1.5) {
    const d = (a, b, e, v2) => a * v2[0] + b * v2[1] + e * v2[2];
    let v = [d(0.842479, 0.0784336, 0.0792237, c), d(0.0423282, 0.878468, 0.0791661, c), d(0.0423756, 0.0784336, 0.879142, c)].map((x) => {
      const z = Math.max(0, Math.min(1, (Math.log2(Math.max(x, 1e-10)) + 12.47393) / 16.5)), q = z * z, w = q * q;
      return 15.5 * w * q - 40.14 * w * z + 31.96 * w - 6.868 * q * z + 0.4298 * q + 0.1191 * z - 232e-5;
    });
    const l = d(0.2126, 0.7152, 0.0722, v);
    v = v.map((x) => l + (x - l) * 1.25);
    return [d(1.196879, -0.0980208, -0.0990297, v), d(-0.0528968, 1.151903, -0.0989611, v), d(-0.0529716, -0.0980434, 1.151073, v)].map(
      (x) => Math.max(0, Math.min(1, x)) ** 2.2
    );
  }
  if (kind < 2.5) {
    const m = Math.min(...c), o = m < 0.08 ? m - 6.25 * m * m : 0.04, v = c.map((x) => x - o), p = Math.max(...v);
    if (p < 0.76) return v.map((x) => Math.max(0, x));
    const n = 1 - 0.0576 / (p - 0.52), g = 1 - 1 / (0.15 * (p - n) + 1);
    return v.map((x) => x * n / p * (1 - g) + n * g);
  }
  return c.map((x) => Math.max(0, Math.min(1, x)));
}
function lightFor(c, kind, exposure = 1) {
  if (kind > 2.5 && kind < 3.5) return c.map((v) => v / exposure);
  let x = c.map((v) => Math.max(1e-4, v));
  const t = c.map((v) => Math.min(0.985, Math.max(1e-4, v)));
  for (let i = 0; i < 60; i++) {
    const y = toneOf(x, kind);
    x = x.map((v, k) => Math.max(1e-6, v * (t[k] / Math.max(1e-5, y[k])) ** 0.8));
  }
  return x.map((v) => v / exposure);
}

// src/simd.js
var V = 123;
var I = 127;
var leb = (n) => {
  const o = [];
  do {
    let b = n & 127;
    n >>>= 7;
    if (n) b |= 128;
    o.push(b);
  } while (n);
  return o;
};
var sleb = (n) => {
  const o = [];
  for (; ; ) {
    const b = n & 127;
    n >>= 7;
    if (n === 0 && !(b & 64) || n === -1 && b & 64) {
      o.push(b);
      return o;
    }
    o.push(b | 128);
  }
};
var fb = (v) => [...new Uint8Array(new Float32Array([v]).buffer)];
var str = (s) => [...leb(s.length), ...[...s].map((c) => c.charCodeAt(0))];
var sec = (id, b) => [id, ...leb(b.length), ...b];
var vec = (a) => [...leb(a.length), ...a.flat()];
var S = (op) => [253, ...leb(op)];
var C4 = (v) => {
  const b = fb(v);
  return [...S(12), ...b, ...b, ...b, ...b];
};
var ONES = [...S(12), ...Array(16).fill(255)];
var OP = {
  add: S(228),
  sub: S(229),
  mul: S(230),
  div: S(231),
  min: S(232),
  max: S(233),
  abs: S(224),
  neg: S(225),
  sqrt: S(227),
  ceil: S(103),
  floor: S(104),
  trunc: S(105),
  eq: S(65),
  ne: S(66),
  lt: S(67),
  gt: S(68),
  le: S(69),
  ge: S(70),
  not: S(77),
  and: S(78),
  andnot: S(79),
  or: S(80),
  xor: S(81),
  sel: S(82),
  any: S(83),
  toI: S(248),
  toF: S(250),
  toFu: S(251),
  iand: S(78),
  shl: S(171),
  shr: S(172),
  shru: S(173)
};
var HELPERS = {
  sin: 1,
  cos: 1,
  tan: 1,
  asin: 1,
  acos: 1,
  atan: 1,
  sinh: 1,
  cosh: 1,
  tanh: 1,
  exp: 1,
  log: 1,
  log2: 1,
  sign: 1,
  fract: 1,
  hash: 1,
  atan2: 2,
  pow: 2,
  mod: 2,
  noise: 3,
  random: 0
};
var CONST = { PI: Math.PI, E: Math.E, SQRT2: Math.SQRT2, SQRT1_2: Math.SQRT1_2, LN2: Math.LN2, LN10: Math.LN10 };
var TINT = { r: 0, g: 1, b: 2, alpha: 3 };
var TURN = ["turnX", "turnY", "turnZ"];
function compile(core, ast, { flat, state, values, tint: tint2 }) {
  const FIELD = flat ? ["x", "y", "angle", "scale"] : ["x", "y", "z", "scale"], used = [], fid = (n) => {
    let i = used.indexOf(n);
    if (i < 0) i = used.push(n) - 1;
    return i;
  };
  let code = [];
  const put = (...a) => {
    for (const x of a) Array.isArray(x) ? code.push(...x) : code.push(x);
  };
  let locals = 0;
  const local = () => 14 + locals++, get = (l) => [32, ...leb(l)], set = (l) => [33, ...leb(l)], tee = (l) => [34, ...leb(l)], call = (n) => {
    put(16, leb(fid(n)));
  };
  const vars = {}, home = {}, own2 = {}, lane = local(), live = local(), t4 = local(), dt4 = local(), n4 = local();
  FIELD.forEach((k) => {
    vars[k] = local();
  });
  const needHome = /* @__PURE__ */ new Set(), wrote = /* @__PURE__ */ new Set(), turned = /* @__PURE__ */ new Set();
  state.forEach((k) => {
    own2[k] = local();
  });
  const col = tint2 ? [local(), local(), local(), local()] : null, val = values.map(() => local());
  const names = ast.params, scope = [/* @__PURE__ */ new Map()], find = (n) => {
    for (let k = scope.length - 1; k >= 0; k--) if (scope[k].has(n)) return scope[k].get(n);
  }, masks = [null];
  const mask = () => masks[masks.length - 1], loops = [];
  const slot = (e) => {
    if (e[0] !== "mem") return null;
    const m = e[1];
    if (m[0] === "id") {
      const k = names.indexOf(m[1]);
      if (k < 0 || find(m[1])) return null;
      if (k === 3) return { l: val[values.indexOf(e[2])], fixed: true };
      if (k) return null;
      const p = e[2];
      if (p in vars) return { l: vars[p], p };
      if (p === "i") return { l: lane, fixed: true };
      if (p === "n") return { l: n4, fixed: true };
      if (p in TINT) return { l: col[TINT[p]], p };
      if (!flat && TURN.includes(p)) {
        turned.add(p);
        own2[p] ??= local();
      }
      return { l: own2[p], p };
    }
    if (m[0] === "mem" && m[1][0] === "id" && names.indexOf(m[1][1]) === 0 && m[2] === "home") {
      needHome.add(e[2]);
      return { l: home[e[2]] ??= local(), fixed: true };
    }
    return null;
  };
  const num = (e) => {
    if (ex(e) === "b") put(C4(1), OP.and);
  }, bool = (e) => {
    if (ex(e) !== "b") put(C4(0), OP.ne);
  }, fail = (w) => {
    throw new Error(w);
  };
  const math = (n, a) => {
    const all = () => a.forEach(num);
    if (n === "random") return call("random");
    if (n === "round") {
      num(a[0]);
      put(C4(0.5), OP.add, OP.floor);
      return;
    }
    if (["abs", "floor", "ceil", "trunc", "sqrt"].includes(n)) {
      num(a[0]);
      put(OP[n]);
      return;
    }
    if (n === "min" || n === "max") {
      num(a[0]);
      a.slice(1).forEach((x) => {
        num(x);
        put(OP[n]);
      });
      return;
    }
    if (n === "pow" && a[1][0] === "num" && a[1][1] === 2) {
      const l = local();
      num(a[0]);
      put(tee(l), get(l), OP.mul);
      return;
    }
    if (n === "hypot") {
      a.forEach((x, i) => {
        const l = local();
        num(x);
        put(tee(l), get(l), OP.mul);
        if (i) put(OP.add);
      });
      put(OP.sqrt);
      return;
    }
    if (n === "cbrt") {
      const l = local();
      num(a[0]);
      put(tee(l), OP.abs, C4(1 / 3));
      call("pow");
      put(get(l));
      call("sign");
      put(OP.mul);
      return;
    }
    if (n === "log10") {
      num(a[0]);
      call("log");
      put(C4(0.43429448), OP.mul);
      return;
    }
    if (n === "fround") return num(a[0]);
    if (n === "lerp" || n === "mix") {
      const l = local();
      num(a[0]);
      put(tee(l));
      num(a[1]);
      put(get(l), OP.sub);
      num(a[2]);
      put(OP.mul, OP.add);
      return;
    }
    if (n === "clamp") {
      num(a[0]);
      a[1] ? num(a[1]) : put(C4(0));
      put(OP.max);
      a[2] ? num(a[2]) : put(C4(1));
      put(OP.min);
      return;
    }
    if (n === "smoothstep") {
      const l = local(), q = local();
      num(a[0]);
      put(set(q));
      num(a[2]);
      put(get(q), OP.sub);
      num(a[1]);
      put(get(q), OP.sub, OP.div, C4(0), OP.max, C4(1), OP.min, tee(l), get(l), OP.mul, C4(3), get(l), get(l), OP.add, OP.sub, OP.mul);
      return;
    }
    if (n === "noise") {
      num(a[0]);
      a[1] ? num(a[1]) : put(C4(0));
      a[2] ? num(a[2]) : put(C4(0));
      return call("noise");
    }
    if (n === "mod") {
      const x = local(), y = local();
      num(a[0]);
      put(tee(x));
      num(a[1]);
      put(tee(y), get(x), get(y), OP.div, OP.floor, OP.mul, OP.sub);
      return;
    }
    if (n in HELPERS && a.length >= HELPERS[n]) {
      a.slice(0, HELPERS[n]).forEach(num);
      return call(n);
    }
    fail("Math." + n);
  };
  const ex = (e) => {
    switch (e[0]) {
      case "raw":
        put(get(e[1]));
        return "f";
      case "num":
        put(C4(e[1]));
        return "f";
      case "bool":
        put(e[1] === "true" ? ONES : C4(0));
        return "b";
      case "id": {
        const l = find(e[1]);
        if (l !== void 0) {
          put(get(l));
          return "f";
        }
        const k = names.indexOf(e[1]);
        if (k === 1) {
          put(get(t4));
          return "f";
        }
        if (k === 2) {
          put(get(dt4));
          return "f";
        }
        return fail(e[1]);
      }
      case "mem": {
        if (e[1][0] === "id" && e[1][1] === "Math" && e[2] in CONST) {
          put(C4(CONST[e[2]]));
          return "f";
        }
        const s = slot(e);
        if (!s || s.l === void 0) fail(e[2]);
        put(get(s.l));
        return "f";
      }
      case "call": {
        const f = e[1];
        if (f[0] === "mem") math(f[2], e[2]);
        else math(f[1], e[2]);
        return "f";
      }
      case "un":
        if (e[1] === "!") {
          bool(e[2]);
          put(OP.not);
          return "b";
        }
        num(e[2]);
        if (e[1] === "-") put(OP.neg);
        else if (e[1] === "~") put(OP.neg, C4(1), OP.sub);
        return "f";
      case "bin": {
        const op = e[1];
        if (op === "&&" || op === "||") {
          const a = local(), b = local(), x = ex(e[2]);
          put(set(a));
          const y = ex(e[3]);
          put(set(b));
          if (x === "f" && y === "f") {
            const v = op === "||" ? [a, b] : [b, a];
            put(get(v[0]), get(v[1]), get(a), C4(0), OP.ne, OP.sel);
            return "f";
          }
          put(get(a));
          if (x === "f") put(C4(0), OP.ne);
          put(get(b));
          if (y === "f") put(C4(0), OP.ne);
          put(op === "&&" ? OP.and : OP.or);
          return "b";
        }
        if (op === "%") {
          num(e[2]);
          num(e[3]);
          call("mod");
          return "f";
        }
        if (op === "**") {
          math("pow", [e[2], e[3]]);
          return "f";
        }
        if (op === "|" && e[3][0] === "num" && e[3][1] === 0) {
          num(e[2]);
          put(OP.trunc);
          return "f";
        }
        if (/^[&|^]$/.test(op)) {
          num(e[2]);
          put(OP.toI);
          num(e[3]);
          put(OP.toI, op === "&" ? OP.and : op === "|" ? OP.or : OP.xor, OP.toF);
          return "f";
        }
        if (/^(<<|>>|>>>)$/.test(op)) {
          if (e[3][0] !== "num") fail("shift");
          num(e[2]);
          put(OP.toI, 65, sleb(e[3][1] & 31), op === "<<" ? OP.shl : OP.shr, OP.toF);
          return "f";
        }
        const k = {
          "+": "add",
          "-": "sub",
          "*": "mul",
          "/": "div",
          "<": "lt",
          ">": "gt",
          "<=": "le",
          ">=": "ge",
          "==": "eq",
          "===": "eq",
          "!=": "ne",
          "!==": "ne"
        }[op];
        if (!k) fail(op);
        num(e[2]);
        num(e[3]);
        put(OP[k]);
        return k.length === 2 ? "b" : "f";
      }
      case "if": {
        const a = local(), b = local();
        num(e[2]);
        put(set(a));
        num(e[3]);
        put(set(b));
        const c = local();
        bool(e[1]);
        put(set(c), get(a), get(b), get(c), OP.sel);
        return "f";
      }
      default:
        return fail(e[0]);
    }
  };
  const store = (l, m = mask()) => {
    if (m === null) put(set(l));
    else put(get(l), get(m), OP.sel, set(l));
  }, within = (m, f) => {
    masks.push(m);
    f();
    masks.pop();
  };
  const drop = (from, m) => {
    const q = local();
    put(m === null ? ONES : get(m), set(q));
    for (let k = masks.length - 1; k >= from; k--) if (masks[k] !== null) put(get(masks[k]), get(q), OP.andnot, set(masks[k]));
    return q;
  };
  const branch = (c, a, b) => {
    const m = mask(), q = local(), y = local();
    bool(c);
    put(set(q), get(q));
    if (m !== null) put(get(m), OP.and);
    put(tee(y), OP.any, 4, 64);
    within(y, a);
    if (b) {
      put(11);
      const z = local();
      if (m !== null) put(get(m));
      else put(ONES);
      put(get(q), OP.andnot, tee(z), OP.any, 4, 64);
      within(z, b);
    }
    put(11);
  };
  const act = (e) => {
    if (e[0] === "seq") {
      act(e[1]);
      act(e[2]);
      return;
    }
    if (e[0] === "if")
      return branch(
        e[1],
        () => act(e[2]),
        () => act(e[3])
      );
    if (e[0] === "bin" && e[1] === "&&") return branch(e[2], () => act(e[3]));
    if (e[0] === "bin" && e[1] === "||") return branch(["un", "!", e[2]], () => act(e[3]));
    if (e[0] !== "set") return;
    let [, op, target, v] = e;
    if (v[0] === "set") {
      act(v);
      v = v[2];
    }
    let l;
    if (target[0] === "id") l = find(target[1]);
    else {
      const s = slot(target);
      if (!s || s.fixed) fail("set");
      l = s.l;
      wrote.add(s.p);
    }
    if (l === void 0) fail("set");
    if (op === "=") num(v);
    else {
      const o = op.slice(0, -1);
      ex(["bin", o, ["raw", l], v]);
    }
    store(l);
  };
  const st = (s) => {
    switch (s[0]) {
      case "block":
        scope.push(/* @__PURE__ */ new Map());
        s[1].forEach(st);
        scope.pop();
        break;
      case "let":
        for (const [n, v] of s[1]) {
          num(v);
          const l = local();
          put(set(l));
          scope[scope.length - 1].set(n, l);
        }
        break;
      case "when":
        branch(s[1], () => st(s[2]), s[3] ? () => st(s[3]) : null);
        break;
      case "do":
        act(s[1]);
        break;
      case "for": {
        scope.push(/* @__PURE__ */ new Map());
        if (s[1]) st(s[1]);
        const on = local(), body2 = local(), n = local(), m = mask();
        put(m === null ? ONES : get(m), set(on), C4(0), set(n), 2, 64, 3, 64);
        masks.push(on);
        if (s[2]) {
          bool(s[2]);
          put(get(on), OP.and, set(on));
        }
        put(get(on), OP.any, 69, 13, 1, get(n), C4(1), OP.add, tee(n), C4(4096), OP.gt, OP.any, 13, 1, get(on), set(body2));
        loops.push(masks.length - 1);
        masks.push(body2);
        st(s[4]);
        masks.pop();
        if (s[3]) act(s[3]);
        masks.pop();
        loops.pop();
        put(12, 0, 11, 11);
        scope.pop();
        break;
      }
      case "return":
        if (mask() === null) fail("return");
        drop(0, mask());
        break;
      case "break":
        drop(loops[loops.length - 1], mask());
        break;
      case "continue":
        drop(loops[loops.length - 1] + 1, mask());
        break;
      default:
        act(s[1]);
    }
  };
  const early = JSON.stringify(ast.body).includes('["return"]');
  if (early) masks[0] = live;
  code = [];
  if (early) put(ONES, set(live));
  st(ast.body);
  const body = code;
  code = [];
  const shuf = (...i) => [...S(13), ...i.flatMap((k) => [k * 4, k * 4 + 1, k * 4 + 2, k * 4 + 3])], turnFour = (a, r) => {
    const q = [local(), local(), local(), local()];
    put(
      get(a[0]),
      get(a[1]),
      shuf(0, 4, 1, 5),
      set(q[0]),
      get(a[0]),
      get(a[1]),
      shuf(2, 6, 3, 7),
      set(q[1]),
      get(a[2]),
      get(a[3]),
      shuf(0, 4, 1, 5),
      set(q[2]),
      get(a[2]),
      get(a[3]),
      shuf(2, 6, 3, 7),
      set(q[3])
    );
    [
      [0, 2, 0, 1, 4, 5],
      [0, 2, 2, 3, 6, 7],
      [1, 3, 0, 1, 4, 5],
      [1, 3, 2, 3, 6, 7]
    ].forEach(([x, y, ...i], k) => {
      if (r[k] !== void 0) put(get(q[x]), get(q[y]), shuf(...i), set(r[k]));
    });
  };
  const step = flat ? 16 : 32, load = (p, off) => [...get(p), ...S(0), 0, ...leb(off)], save = (p, off, l) => [...get(p), ...get(l), ...S(11), 0, ...leb(off)];
  put(get(6), S(19), set(t4), get(7), S(19), set(dt4), get(5), 178, S(19), set(n4));
  values.forEach((_, i) => put(get(4), S(9), 2, leb(i * 4), set(val[i])));
  put(S(12), fb(0), fb(1), fb(2), fb(3), set(lane), 2, 64, get(5), 69, 13, 0, 3, 64);
  {
    const a = [local(), local(), local(), local()];
    a.forEach((l, k) => put(load(0, k * step), set(l)));
    turnFour(
      a,
      FIELD.map((k) => vars[k])
    );
    if (needHome.size) {
      a.forEach((l, k) => put(load(1, k * step), set(l)));
      turnFour(
        a,
        FIELD.map((k) => home[k])
      );
    }
  }
  if (state.length) {
    put(get(2), set(10));
    state.forEach((k) => put(load(10, 0), set(own2[k]), get(10), get(8), 106, set(10)));
  }
  TURN.forEach((k) => {
    if (own2[k] !== void 0 && !state.includes(k)) put(C4(0), set(own2[k]));
  });
  const cs = 32, cw = local();
  if (tint2) {
    put(get(3), S(9), 2, 0, set(cw));
    for (let k = 1; k < 4; k++) put(get(3), get(cw), S(86), 2, leb(k * cs), k, set(cw));
    for (let k = 0; k < 4; k++)
      put(
        get(cw),
        65,
        sleb(k * 8),
        OP.shru,
        [...S(12), 255, 0, 0, 0, 255, 0, 0, 0, 255, 0, 0, 0, 255, 0, 0, 0],
        OP.and,
        OP.toFu,
        C4(1 / 255),
        OP.mul,
        set(col[k])
      );
  }
  put(body);
  {
    const a = [local(), local(), local(), local()];
    turnFour(
      FIELD.map((k) => vars[k]),
      a
    );
    a.forEach((l, k) => put(save(0, k * step, l)));
  }
  if (!flat && turned.size) {
    const q = [local(), local(), local(), local()], a = [local(), local(), local(), local()], T2 = (k) => own2[k] === void 0 ? C4(0) : get(own2[k]);
    if (turned.size === 1 && turned.has("turnY"))
      put(
        C4(0),
        tee(q[0]),
        set(q[2]),
        get(own2.turnY),
        get(own2.turnY),
        C4(0.15915494309189535),
        OP.mul,
        OP.floor,
        C4(6.283185307179586),
        OP.mul,
        OP.sub,
        set(q[1]),
        C4(2),
        set(q[3])
      );
    else {
      const sn = [], cn = [];
      TURN.forEach((k, i) => {
        put(T2(k), C4(0.5), OP.mul);
        const h = local();
        put(tee(h));
        call("sin");
        put(set(sn[i] = local()), get(h));
        call("cos");
        put(set(cn[i] = local()));
      });
      const m = (x, y, z) => {
        put(get(x), get(y), OP.mul, get(z), OP.mul);
      }, [sx, sy, sz] = sn, [cx, cy, cz] = cn;
      m(sx, cy, cz);
      m(cx, sy, sz);
      put(OP.add, set(q[0]));
      m(cx, sy, cz);
      m(sx, cy, sz);
      put(OP.sub, set(q[1]));
      m(cx, cy, sz);
      m(sx, sy, cz);
      put(OP.sub, set(q[2]));
      m(cx, cy, cz);
      m(sx, sy, sz);
      put(OP.add, set(q[3]));
    }
    turnFour(q, a);
    a.forEach((l, k) => put(save(0, k * 32 + 16, l)));
  }
  if (state.length) {
    put(get(2), set(10));
    state.forEach((k) => put(save(10, 0, own2[k]), get(10), get(8), 106, set(10)));
  }
  if (tint2) {
    for (let k = 0; k < 4; k++) {
      put(get(col[k]), C4(0), OP.max, C4(1), OP.min, C4(255), OP.mul, C4(0.5), OP.add, OP.toI, 65, sleb(k * 8), OP.shl);
      if (k) put(OP.or);
    }
    put(set(cw));
    for (let k = 0; k < 4; k++) put(get(3), get(cw), S(90), 2, leb(k * cs), k);
  }
  const next = (p, by) => put(get(p), 65, sleb(by), 106, set(p));
  next(0, step * 4);
  next(1, step * 4);
  next(2, 16);
  next(3, cs * 4);
  put(get(lane), C4(4), OP.add, set(lane), get(9), 65, 4, 106, tee(9), get(5), 73, 13, 0, 11, 11, 11);
  const type = [
    [96, ...vec([I, I, I, I, I, I, 125, 125, I].map((x) => [x])), 0],
    ...[0, 1, 2, 3].map((n) => [96, ...vec(Array(n).fill([V])), 1, V])
  ], imports = [[...str("m"), ...str("m"), 2, 0, 1], ...used.map((n) => [...str("c"), ...str(n), 0, 1 + HELPERS[n]])], fn = [
    ...vec(
      [
        [5, I],
        [locals, V]
      ].map(([n, t]) => [...leb(n), t])
    ),
    ...code
  ];
  const wasm = new Uint8Array([
    0,
    97,
    115,
    109,
    1,
    0,
    0,
    0,
    ...sec(1, vec(type)),
    ...sec(2, vec(imports)),
    ...sec(3, vec([[0]])),
    ...sec(7, vec([[...str("f"), 0, ...leb(used.length)]])),
    ...sec(10, vec([[...leb(fn.length), ...fn]]))
  ]);
  return {
    run: new WebAssembly.Instance(new WebAssembly.Module(wasm), { m: { m: core.memory }, c: core.x }).exports.f,
    bytes: wasm.length
  };
}

// src/core-bytes.js
var core_bytes_default = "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IB0gHv3rASIf/R8AIB/9HwGWIB/9HwIgA5aWXxsiDZYiC0MIj6FvYA0AIAsgA14NACAaIBkgDCANXiIBGygCACEYIBwgGyABGygCAEUNASATIAAoAgQgGEGgAWxqIiD9AAQQ/eUBIh8gIP0ABGAiHSAV/eYBICD9AASAASIeIBT95gH95QEiIf3mASAKICD9AAQA/eUBIiIgHiAW/eYBICD9AARwIiMgFf3mAf3lASIk/eYB/eQBIBIgIP0ABCD95QEiJSAjIBT95gEgHSAW/eYB/eUBIib95gH95AH9DAAAgD8AAIA/AACAPwAAgD8iJyAg/QAEQCIoICH95gEgIP0ABDAiISAk/eYB/eQBICD9AARQIiQgJv3mAf3kAf3nASIm/eYBIikgDv1GICUgIf3mASAiICT95gH95QEiKiAW/eYBICIgKP3mASAfICH95gH95QEiIiAV/eYB/eQBIB8gJP3mASAlICj95gH95QEiJSAU/eYB/eQBICb95gEiHyAO/Ub9TiAg/QAAkAH9DP/////////////////////9O/1OICogI/3mASAiIB795gH95AEgJSAd/eYB/eQBICb95gEiHSAD/RP9Q/1OIB39DBe30TgXt9E4F7fROBe30Tj9RP1OIB8gKf3kASAn/UX9Tv2kASIBRQ0AAkAgBUUNAEEBIQcMBAsgBiAd/QsEICAGICn9CwQQIAYgH/0LBAADQCABQX9qIAFxISsCQCAGQSBqIAFoQQJ0IgFqKgIAIgsgA2ANACAEIAs4AgAgBCAGQRBqIAFqKgIAOAIEIAQgBiABaioCADgCCCAEICAgAWpBkAFqKAIANgIMQQEhByALIQMLICshASArDQALC0F/IRgLAkAgDCANIAwgDV4iARsiC0MIj6FvYA0AIAsgA14NACAZIBogARsoAgAhKwJAIBsgHCABGygCAEUNACATIAAoAgQgK0GgAWxqIiD9AAQQ/eUBIh8gIP0ABGAiHSAV/eYBICD9AASAASIeIBT95gH95QEiIf3mASAKICD9AAQA/eUBIiIgHiAW/eYBICD9AARwIiMgFf3mAf3lASIk/eYB/eQBIBIgIP0ABCD95QEiJSAjIBT95gEgHSAW/eYB/eUBIib95gH95AH9DAAAgD8AAIA/AACAPwAAgD8iJyAg/QAEQCIoICH95gEgIP0ABDAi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AUEGQQIgKSALShshJQwBC0EEISUgKSALSA0AQQdBACApIAtKGyElCyAqICVBA2x2QQdxIipFDQACQCAkICogJUECdCIlQbCAhIAAaigCACApaiIpIChsICVBkICEgABqKAIAIBxqIhxqQQJ0akF/aiIlQQJ0aigCACIqQX9KDQAgIEF/Sg0BCwJAIBwgHUcNACApIAtGDQMLAkACQCAcIB1IDQACQCAcIB1KDQBBAUEDICkgC0gbISUMAgtBBSElICkgC0gNAUEGQQIgKSALShshJQwBC0EEISUgKSALSA0AQQdBACApIAtKGyElCyAqICVBA2x2QQdxIipFDQACQCAkICogJUECdCIlQbCAhIAAaigCACApaiIpIChsICVBkICEgABqKAIAIBxqIhxqQQJ0akF/aiIlQQJ0aigCACIqQX9KDQAgIEF/Sg0BCwJAIBwgHUcNACApIAtGDQMLAkACQCAcIB1IDQACQCAcIB1KDQBBAUEDICkgC0gbISUMAgtBBSElICkgC0gNAUEGQQIgKSALShshJQwBC0EEISUgKSALSA0AQQdBACApIAtKGyElCyAqICVBA2x2QQdxIipFDQACQCAkICogJUECdCIlQbCAhIAAaigCACApaiIpIChsICVBkICEgABqKAIAIBxqIhxqQQJ0akF/aiIlQQJ0aigCAEF/Sg0AICBBf0oNAQsgHCAdRw0AICkgC0YNAgsgBEF/aiIEDQALIBQhJSACIRggFiEZCyANICU2AiggDSAFKAIwICVBAnRqKgIAIA0qAgQiApMgEJQgApI4AgQMAQsgGiEYIBchGQsgDSAYOAIIIA0gGTgCACAAKAIQIQsCQCAjICOUICcgJ5SSIBUgFZRDCtejPJRDvTeGNZJfDQAgDf0MAAAAAAAAAAAAAAAAAAAAAP0M2w/JP9sPyT/bD8k/2w/JP/0MAACAPwAAgD8AAIA/AACAPyIrICMgJyALGyICIA1BEEEUIAsbaioCACIWlf0TIiz94AEiLf3nASAtIC0gK/1EIi79UiIrICv95gEiLSAr/eYBIC39DErXOztK1zs7Stc7O0rXOzv95gH9DAJuhLwCboS8Am6EvAJuhLz95AEgLf3mAf0M/sEvPf7BLz3+wS89/sEvPf3kASAt/eYB/Qx0MZq9dDGavXQxmr10MZq9/eQBIC395gH9DIM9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";

// src/core.js
var TYPES = { f32: Float32Array, u32: Uint32Array, i32: Int32Array, u8: Uint8Array, u16: Uint16Array };
var program = () => Uint8Array.from(atob(core_bytes_default), (c) => c.charCodeAt(0));
var Core = class _Core {
  static make() {
    try {
      const memory = new WebAssembly.Memory({ initial: 256 }), x = new WebAssembly.Instance(new WebAssembly.Module(program()), { env: { memory } }).exports;
      return new _Core(memory, x);
    } catch {
      return null;
    }
  }
  constructor(memory, x) {
    this.memory = memory;
    this.x = x;
    this.top = x.__heap_base.value + 63 & ~63;
    this.spare = /* @__PURE__ */ new Map();
    this.live = /* @__PURE__ */ new Set();
    this.used = 0;
  }
  // Memory is handed out in sizes of 64, 128, 256... so that what is given back fits the next one who asks.
  take(size) {
    const s = 64 << Math.max(0, 32 - Math.clz32(Math.max(0, Math.ceil(size / 64) - 1))), bin = this.spare.get(s);
    this.used += s;
    if (bin?.length) return bin.pop();
    const at = this.top;
    this.top += s;
    const have = this.memory.buffer.byteLength;
    if (this.top > have) {
      this.memory.grow(Math.ceil(Math.max(this.top - have, Math.min(have, 1 << 27)) / 65536));
      for (const v of this.live) v.look();
    }
    return at;
  }
  give(at, size) {
    const s = 64 << Math.max(0, 32 - Math.clz32(Math.max(0, Math.ceil(size / 64) - 1)));
    this.used -= s;
    let b = this.spare.get(s);
    if (!b) this.spare.set(s, b = []);
    b.push(at);
  }
};
var Nums = class {
  constructor(core, type, n, keep) {
    this.core = core;
    this.T = TYPES[type];
    this.n = n;
    this.at = 0;
    if (core) {
      this.at = core.take(n * this.T.BYTES_PER_ELEMENT);
      core.live.add(this);
      this.look();
      this.v.fill(0);
    } else this.v = new this.T(n);
    if (keep) this.v.set(keep.length > n ? keep.subarray(0, n) : keep);
  }
  look() {
    this.v = new this.T(this.core.memory.buffer, this.at, this.n);
    this.on?.(this.v);
  }
  grow(n) {
    if (n <= this.n) return this;
    if (!this.core) {
      const b = new this.T(n);
      b.set(this.v);
      this.v = b;
      this.n = n;
      this.on?.(b);
      return this;
    }
    const old = this.at, was = this.n, at = this.core.take(n * this.T.BYTES_PER_ELEMENT);
    this.at = at;
    this.n = n;
    const o = this.core.memory.buffer;
    new Uint8Array(o, at, n * this.T.BYTES_PER_ELEMENT).fill(0).set(new Uint8Array(o, old, was * this.T.BYTES_PER_ELEMENT));
    this.core.give(old, was * this.T.BYTES_PER_ELEMENT);
    this.look();
    return this;
  }
  free() {
    if (this.core && this.at) {
      this.core.give(this.at, this.n * this.T.BYTES_PER_ELEMENT);
      this.core.live.delete(this);
      this.at = 0;
    }
    this.v = null;
  }
};

// src/fn.js
var TOKEN = /\s+|\/\/[^\n]*|\/\*[\s\S]*?\*\/|(0x[\da-f]+|(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)|([A-Za-z_$][\w$]*)|(=>|===|!==|==|!=|<=|>=|\*\*=|\*\*|&&|\|\||\+\+|--|[-+*\/%]=|<<|>>>|>>|[-+*\/%=<>!?:;,.(){}\[\]&|^~])/giy;
function tokens(src) {
  const out = [];
  TOKEN.lastIndex = 0;
  while (TOKEN.lastIndex < src.length) {
    const at = TOKEN.lastIndex, m = TOKEN.exec(src);
    if (!m) throw new Error(`can't read "${src.slice(at, at + 12)}"`);
    if (m[1]) out.push(["n", Number(m[1])]);
    else if (m[2]) out.push(["w", m[2]]);
    else if (m[3]) out.push(["p", m[3]]);
  }
  return out;
}
var PREC = {
  "||": 1,
  "&&": 2,
  "|": 3,
  "^": 4,
  "&": 5,
  "==": 6,
  "!=": 6,
  "===": 6,
  "!==": 6,
  "<": 7,
  ">": 7,
  "<=": 7,
  ">=": 7,
  "<<": 8,
  ">>": 8,
  ">>>": 8,
  "+": 9,
  "-": 9,
  "*": 10,
  "/": 10,
  "%": 10,
  "**": 11
};
function parse(fn) {
  const T2 = tokens(fn.toString());
  let i = 0;
  const peek = (v, k = 0) => T2[i + k] && T2[i + k][1] === v && T2[i + k][0] !== "n", eat = (v) => peek(v) && ++i, need = (v) => {
    if (!eat(v))
      throw new Error(
        `expected "${v}" near "${T2.slice(i, i + 4).map((t) => t[1]).join(" ")}"`
      );
  }, word = () => {
    const t = T2[i++];
    if (!t || t[0] !== "w") throw new Error("expected a name");
    return t[1];
  };
  if (peek("async")) throw new Error("async functions are not supported");
  eat("function");
  const params = [];
  if (T2[i][0] === "w" && peek("=>", 1)) params.push(word());
  else {
    if (T2[i][0] === "w") i++;
    need("(");
    while (!eat(")")) {
      params.push(word());
      if (!peek(")")) need(",");
    }
  }
  const arrow = eat("=>");
  const primary = () => {
    const t = T2[i++];
    if (!t) throw new Error("it ends too early");
    if (t[0] === "n") return ["num", t[1]];
    if (t[0] === "w") {
      if (t[1] === "true" || t[1] === "false") return ["bool", t[1]];
      if (/^(new|function|await|this|typeof|null|undefined)$/.test(t[1])) throw new Error(`"${t[1]}" only works in normal JavaScript`);
      return ["id", t[1]];
    }
    if (t[1] === "(") {
      const e = expr();
      need(")");
      return e;
    }
    throw new Error(`"${t[1]}" only works in normal JavaScript`);
  };
  const postfix = () => {
    let e = primary();
    for (; ; ) {
      if (eat(".")) e = ["mem", e, word()];
      else if (eat("(")) {
        const a = [];
        while (!eat(")")) {
          a.push(assign());
          if (!peek(")")) need(",");
        }
        e = ["call", e, a];
      } else if (peek("[")) throw new Error("lists like a[i] live outside the function");
      else if (peek("++") || peek("--")) return ["set", T2[i++][1] === "++" ? "+=" : "-=", e, ["num", 1]];
      else return e;
    }
  };
  const unary = () => {
    for (const op of ["-", "+", "!", "~"]) if (eat(op)) return ["un", op, unary()];
    if (peek("++") || peek("--")) {
      const op = T2[i++][1];
      return ["set", op === "++" ? "+=" : "-=", unary(), ["num", 1]];
    }
    return postfix();
  };
  const binary = (min) => {
    let a = unary();
    for (; ; ) {
      const t = T2[i], p = t && t[0] === "p" ? PREC[t[1]] : 0;
      if (!p || p < min) return a;
      i++;
      a = ["bin", t[1], a, binary(t[1] === "**" ? p : p + 1)];
    }
  };
  const assign = () => {
    const a = binary(1);
    if (eat("?")) {
      const b = assign();
      need(":");
      return ["if", a, b, assign()];
    }
    const t = T2[i];
    if (t && t[0] === "p" && /^(=|\+=|-=|\*=|\/=|%=|\*\*=)$/.test(t[1])) {
      i++;
      return ["set", t[1], a, assign()];
    }
    return a;
  }, expr = () => {
    let e = assign();
    while (eat(",")) e = ["seq", e, assign()];
    return e;
  };
  const decl = () => {
    const l = [];
    do {
      const n = word();
      l.push([n, eat("=") ? assign() : ["num", 0]]);
    } while (eat(","));
    return ["let", l];
  }, isDecl = () => (peek("const") || peek("let") || peek("var")) && ++i;
  const stmt = () => {
    if (eat("{")) {
      const l = [];
      while (!eat("}")) l.push(stmt());
      return ["block", l];
    }
    if (eat(";")) return ["block", []];
    if (isDecl()) {
      const d = decl();
      eat(";");
      return d;
    }
    if (eat("if")) {
      need("(");
      const c = expr();
      need(")");
      const a = stmt();
      return ["when", c, a, eat("else") ? stmt() : null];
    }
    if (eat("for")) {
      need("(");
      const a = eat(";") ? null : isDecl() ? decl() : ["do", expr()];
      if (a) need(";");
      const c = peek(";") ? null : expr();
      need(";");
      const u = peek(")") ? null : expr();
      need(")");
      return ["for", a, c, u, stmt()];
    }
    if (eat("while")) {
      need("(");
      const c = expr();
      need(")");
      return ["for", null, c, null, stmt()];
    }
    if (eat("return")) {
      if (!peek(";") && !peek("}") && i < T2.length) expr();
      eat(";");
      return ["return"];
    }
    if (eat("break")) {
      eat(";");
      return ["break"];
    }
    if (eat("continue")) {
      eat(";");
      return ["continue"];
    }
    const e = expr();
    eat(";");
    return ["do", e];
  };
  const body = arrow && !peek("{") ? ["do", expr()] : stmt();
  return { params, body };
}
var HELP = `
fn jmod(a: f32, b: f32) -> f32 { return a - b * trunc(a / b); }
fn jpow(a: f32, b: f32) -> f32 { if (a >= 0.0) { return pow(a, b); } let r: f32 = pow(-a, b); if (abs(b - 2.0 * floor(b * 0.5)) > 0.5) { return -r; } return r; }
fn jsq(a: f32) -> f32 { return a * a; }
fn jhash(n: f32) -> f32 { return fract(sin(n * 12.9898) * 43758.5453); }
fn jbool(b: bool) -> f32 { if (b) { return 1.0; } return 0.0; }
`;
var ONE = {
  sin: 1,
  cos: 1,
  tan: 1,
  asin: 1,
  acos: 1,
  atan: 1,
  sinh: 1,
  cosh: 1,
  tanh: 1,
  abs: 1,
  floor: 1,
  ceil: 1,
  sqrt: 1,
  exp: 1,
  log: 1,
  log2: 1,
  sign: 1,
  trunc: 1
};
var CONST2 = { PI: Math.PI, E: Math.E, SQRT2: Math.SQRT2, SQRT1_2: Math.SQRT1_2, LN2: Math.LN2, LN10: Math.LN10 };
var lit = (v) => Number.isInteger(v) && Math.abs(v) < 1e15 ? v + ".0" : String(v);
function emitter(ast, env, objs) {
  const scope = [/* @__PURE__ */ new Map()], names = ast.params, find = (n) => {
    for (let k = scope.length - 1; k >= 0; k--) if (scope[k].has(n)) return scope[k].get(n);
  };
  let uid = 0;
  const num = (e) => {
    const [c, t] = ex(e);
    return t === "b" ? `jbool(${c})` : c;
  }, bool = (e) => {
    const [c, t] = ex(e);
    return t === "b" ? c : `(${c} != 0.0)`;
  };
  const path = (e) => {
    if (e[0] === "mem" && e[1][0] === "id") {
      const k = names.indexOf(e[1][1]);
      if (k >= 0 && objs[k] && !find(e[1][1])) {
        if (typeof objs[k] === "string")
          throw new Error(`"${e[1][1]}" is a plain number there. Your own values come fourth: (o, t, dt, values)`);
        return [objs[k], e[2]];
      }
    }
    if (e[0] === "mem" && e[1][0] === "mem" && e[1][1][0] === "id") {
      const k = names.indexOf(e[1][1][1]);
      if (k >= 0 && objs[k]) return [objs[k], e[1][2] + "." + e[2]];
    }
    return null;
  };
  const call = (n, a) => {
    const A = a.map(num), miss = () => {
      throw new Error(`Math.${n} is not supported`);
    };
    if (n === "random") return env.random || miss();
    if (ONE[n]) return `${n}(${A[0]})`;
    if (n === "round") return `floor(${A[0]} + 0.5)`;
    if (n === "pow") return a[1][0] === "num" && a[1][1] === 2 ? `jsq(${A[0]})` : `jpow(${A})`;
    if (n === "atan2") return `atan2(${A})`;
    if (n === "min" || n === "max") return A.reduce((x, y) => `${n}(${x}, ${y})`);
    if (n === "hypot") return A.length > 3 ? miss() : `length(vec${Math.max(A.length, 2)}f(${A.length < 2 ? A[0] + ", 0.0" : A}))`;
    if (n === "cbrt") return `(sign(${A[0]}) * pow(abs(${A[0]}), 0.33333333))`;
    if (n === "log10") return `(log(${A[0]}) * 0.43429448)`;
    if (n === "fround") return A[0];
    if (n === "lerp" || n === "mix") return `mix(${A})`;
    if (n === "clamp") return `clamp(${A[0]}, ${A[1] || "0.0"}, ${A[2] || "1.0"})`;
    if (n === "smoothstep") return `smoothstep(${A})`;
    if (n === "noise") return `noise(vec3f(${A[0]}, ${A[1] || "0.0"}, ${A[2] || "0.0"}))`;
    if (n === "fract") return `fract(${A[0]})`;
    if (n === "mod") return `(${A[0]} - ${A[1]} * floor(${A[0]} / ${A[1]}))`;
    if (n === "hash") return `jhash(${A[0]})`;
    return miss();
  };
  const ex = (e) => {
    switch (e[0]) {
      case "num":
        return [lit(e[1]), "f"];
      case "bool":
        return [e[1], "b"];
      case "id": {
        const v = find(e[1]);
        if (v) return [v, "f"];
        const k = names.indexOf(e[1]);
        if (k >= 0 && typeof objs[k] === "string") return [objs[k], "f"];
        if (k >= 0) throw new Error(`use a property of "${e[1]}", like ${e[1]}.x`);
        throw new Error(`"${e[1]}" lives outside the function`);
      }
      case "mem": {
        if (e[1][0] === "id" && e[1][1] === "Math" && e[2] in CONST2) return [lit(CONST2[e[2]]), "f"];
        const p = path(e);
        if (!p) throw new Error(`"${e[1][1]}.${e[2]}" lives outside the function`);
        return [p[0].get(p[1]), "f"];
      }
      case "call": {
        const f = e[1];
        if (f[0] === "mem" && f[1][0] === "id" && !names.includes(f[1][1])) return [call(f[2], e[2]), "f"];
        if (f[0] === "id" && /^(lerp|mix|clamp|smoothstep|noise|fract|mod|hash)$/.test(f[1])) return [call(f[1], e[2]), "f"];
        throw new Error(`the function "${f[1]?.[1] || f[1]}" lives outside`);
      }
      case "un":
        return e[1] === "!" ? [`!${bool(e[2])}`, "b"] : e[1] === "-" ? [`(-${num(e[2])})`, "f"] : e[1] === "~" ? [`(-${num(e[2])} - 1.0)`, "f"] : [num(e[2]), "f"];
      case "bin": {
        const op = e[1];
        if (op === "&&" || op === "||") {
          const [a2, x] = ex(e[2]), [b2, y] = ex(e[3]);
          if (x === "f" && y === "f") return [op === "||" ? `select(${a2}, ${b2}, ${a2} == 0.0)` : `select(${b2}, ${a2}, ${a2} == 0.0)`, "f"];
          return [`(${bool(e[2])} ${op} ${bool(e[3])})`, "b"];
        }
        const a = num(e[2]), b = num(e[3]);
        if (op === "%") return [`jmod(${a}, ${b})`, "f"];
        if (op === "**") return [e[3][0] === "num" && e[3][1] === 2 ? `jsq(${a})` : `jpow(${a}, ${b})`, "f"];
        if (op === "|" && e[3][0] === "num" && e[3][1] === 0) return [`trunc(${a})`, "f"];
        if (/^[&|^]$|^<<$|^>>/.test(op))
          return /</.test(op) || />/.test(op) ? [`f32(i32(${a}) ${op === ">>>" ? ">>" : op} u32(${b}))`, "f"] : [`f32(i32(${a}) ${op} i32(${b}))`, "f"];
        if (/^[<>=!]/.test(op)) return [`(${a} ${op.length === 3 ? op.slice(0, 2) : op} ${b})`, "b"];
        return [`(${a} ${op} ${b})`, "f"];
      }
      case "if":
        return [`select(${num(e[3])}, ${num(e[2])}, ${bool(e[1])})`, "f"];
      case "set":
        throw new Error("put each assignment on its own line");
      default:
        throw new Error("that kind of code only works in normal JavaScript");
    }
  };
  const act = (e) => {
    if (e[0] === "seq") return act(e[1]) + " " + act(e[2]);
    if (e[0] === "if") return `if (${bool(e[1])}) { ${act(e[2])} } else { ${act(e[3])} }`;
    if (e[0] === "bin" && e[1] === "&&") return `if (${bool(e[2])}) { ${act(e[3])} }`;
    if (e[0] !== "set") {
      if (e[0] === "call") throw new Error("it calls something outside the function");
      return "";
    }
    const [, op, target, value] = e;
    let pre2 = "", v = value;
    if (v[0] === "set") {
      pre2 = act(v) + " ";
      v = v[2];
    }
    let slot, cur;
    if (target[0] === "id") {
      slot = cur = find(target[1]);
      if (!slot) throw new Error(`"${target[1]}" lives outside the function`);
    } else {
      const p = path(target);
      if (!p) throw new Error("it changes something outside the function");
      if (op !== "=") cur = p[0].get(p[1]);
      slot = p[0].set(p[1]);
    }
    const x = num(v), o = op.slice(0, -1);
    return `${pre2}${slot} = ${op === "=" ? x : o === "%" ? `jmod(${cur}, ${x})` : o === "**" ? `jpow(${cur}, ${x})` : `${cur} ${o} ${x}`};`;
  };
  const st = (s) => {
    switch (s[0]) {
      case "block": {
        scope.push(/* @__PURE__ */ new Map());
        const c = s[1].map(st).join("\n");
        scope.pop();
        return `{
${c}
}`;
      }
      case "let":
        return s[1].map(([n, v]) => {
          const c = num(v), id = `v${uid++}_${n.replace(/\W/g, "")}`;
          scope[scope.length - 1].set(n, id);
          return `var ${id}: f32 = ${c};`;
        }).join(" ");
      case "when":
        return `if (${bool(s[1])}) { ${st(s[2])} }${s[3] ? ` else { ${st(s[3])} }` : ""}`;
      case "for": {
        scope.push(/* @__PURE__ */ new Map());
        const a = s[1] ? st(s[1]) : "", g = `g${uid++}`, c = s[2] ? bool(s[2]) : "true", u = s[3] ? act(s[3]) : "", b = st(s[4]);
        scope.pop();
        if (/\bcontinue\b/.test(b) && u) throw new Error('"continue" is not supported');
        return `{ ${a} for (var ${g}: i32 = 0; ${g} < 4096; ${g} += 1) { if (!(${c})) { break; } ${b} ${u} } }`;
      }
      case "return":
        return env.ret;
      case "break":
        return "break;";
      case "continue":
        return "continue;";
      default:
        return act(s[1]);
    }
  };
  return st(ast.body);
}
var WORLD3 = { x: "x", y: "y", z: "z", scale: "scale" };
var FLAT2 = { x: "x", y: "y", angle: "angle", scale: "scale" };
var TURN2 = ["turnX", "turnY", "turnZ"];
var TINT2 = { r: 0, g: 1, b: 2, alpha: 3 };
function compileUpdate(fn, names, flat) {
  const ast = parse(fn), F = flat ? FLAT2 : WORLD3, used = /* @__PURE__ */ new Set(), wrote = /* @__PURE__ */ new Set(), state = [...names], extra = /* @__PURE__ */ new Set();
  let tint2 = false;
  const values = [];
  const o = {
    get(p) {
      if (p in F) return "o_" + p;
      if (p.startsWith("home.")) {
        const k = p.slice(5);
        if (!(k in F)) throw new Error(`"home" has ${Object.keys(F).join(", ")}`);
        return "h_" + k;
      }
      if (p === "i") return "o_i";
      if (p === "n") return "f32(P.b.x)";
      if (p in TINT2) {
        tint2 = true;
        return `o_c[${TINT2[p]}]`;
      }
      if (!flat && TURN2.includes(p)) {
        used.add(p);
        if (!wrote.has(p) && !state.includes(p)) {
          state.push(p);
          extra.add(p);
        }
        return "o_" + p;
      }
      if (!state.includes(p)) {
        state.push(p);
        extra.add(p);
      }
      return "s_" + p;
    },
    set(p) {
      if (p === "i" || p === "n" || p.startsWith("home")) throw new Error(`"${p}" can't be changed`);
      if (p in F) {
        wrote.add(p);
        return "o_" + p;
      }
      if (p in TINT2) {
        tint2 = true;
        return `o_c[${TINT2[p]}]`;
      }
      if (!flat && TURN2.includes(p)) {
        used.add(p);
        wrote.add(p);
        return "o_" + p;
      }
      if (!state.includes(p)) {
        state.push(p);
        extra.add(p);
      }
      return "s_" + p;
    }
  };
  const v = {
    get(p) {
      let i = values.indexOf(p);
      if (i < 0) i = values.push(p) - 1;
      if (i > 23) throw new Error("at most 24 values");
      return `P.v[${i >> 2}][${i & 3}]`;
    },
    set() {
      throw new Error("values can only be changed from outside");
    }
  };
  const body = emitter(ast, { random: "rnd()", ret: "return;" }, [o, "P.a.x", "P.a.y", v]), n = state.length, turns = TURN2.filter((k) => used.has(k)), sv = (k) => TURN2.includes(k) ? "o_" + k : "s_" + k;
  const priv = [
    ...Object.keys(F).flatMap((k) => ["o_" + k, "h_" + k]),
    "o_i",
    ...TURN2.map((k) => "o_" + k),
    ...state.filter((k) => !TURN2.includes(k)).map((k) => "s_" + k)
  ].map((k) => `var<private> ${k}: f32;`).join(" ");
  const S3 = flat ? 1 : 2, wgsl = `struct Par { a: vec4f, b: vec4u, v: array<vec4f, 6> };
@group(0) @binding(0) var<uniform> P: Par;
@group(0) @binding(1) var<storage, read_write> xf: array<vec4f>;
@group(0) @binding(2) var<storage, read> home: array<vec4f>;
@group(0) @binding(3) var<storage, read_write> st: array<f32>;
${tint2 ? "@group(0) @binding(4) var<storage, read_write> it: array<u32>;" : ""}
${priv} var<private> o_c: vec4f; var<private> seed: u32;
fn rnd() -> f32 { seed = seed * 747796405u + 2891336453u; let w = ((seed >> ((seed >> 28u) + 4u)) ^ seed) * 277803737u; return f32((w >> 22u) ^ w) / 4294967296.0; }
${BASE}${HELP}
fn body() { ${body} }
@compute @workgroup_size(64) fn cs(@builtin(global_invocation_id) g: vec3u) {
  let i = g.x; if (i >= P.b.x) { return; } let e = (P.b.y + i) * ${S3}u; o_i = f32(i); seed = (i * 1664525u + u32(P.a.z) * 1013904223u) ^ 2654435769u; let a = xf[e]; let h = home[i * ${S3}u];
  ${Object.keys(F).map((k, j) => `o_${k} = a[${j}]; h_${k} = h[${j}];`).join(" ")} ${state.map((k, j) => `${sv(k)} = st[i * ${n}u + ${j}u];`).join(" ")}
  ${tint2 ? `let ti = ${flat ? "i * 8u + 4u" : "(u32(P.a.w) + i) * 8u + 6u"}; o_c = unpack4x8unorm(it[ti]);` : ""}
  body();
  xf[e] = vec4f(${Object.keys(F).map((k) => "o_" + k).join(", ")});
  ${turns.length ? turns.length === 1 && turns[0] === "turnY" ? "let hy = o_turnY * 0.5; xf[e + 1u] = vec4f(0.0, sin(hy), 0.0, cos(hy));" : "let sx = sin(o_turnX * 0.5); let cx = cos(o_turnX * 0.5); let sy = sin(o_turnY * 0.5); let cy = cos(o_turnY * 0.5); let sz = sin(o_turnZ * 0.5); let cz = cos(o_turnZ * 0.5); xf[e + 1u] = vec4f(sx * cy * cz + cx * sy * sz, cx * sy * cz - sx * cy * sz, cx * cy * sz - sx * sy * cz, cx * cy * cz + sx * sy * sz);" : ""}
  ${state.map((k, j) => `st[i * ${n}u + ${j}u] = ${sv(k)};`).join(" ")} ${tint2 ? "it[ti] = pack4x8unorm(o_c);" : ""}
}`;
  return { wgsl, state, tint: tint2, values, ast };
}
var Motion = class _Motion {
  // a running update function
  constructor(W, fn, { base: base2, n, list, itemBase, names, init, values, on }) {
    Object.assign(this, {
      W,
      fn,
      base: base2,
      n,
      list,
      itemBase,
      on: true,
      fresh: true,
      rev: _Motion.id = (_Motion.id || 0) + 1,
      frame: 0,
      given: values || {}
    });
    this.values = new Float32Array(24);
    this.vals = [];
    let c = null, why = "";
    try {
      c = compileUpdate(fn, names, !!list);
    } catch (e) {
      why = e.message;
    }
    const st = c ? c.state : names;
    this.names = st;
    this.stride = st.length;
    this.state = new Float32Array(Math.max(1, st.length * n));
    st.forEach((k, j) => {
      const a = init[k];
      if (a) for (let i = 0; i < n; i++) this.state[i * st.length + j] = a[i];
    });
    if (c && on !== "cpu") {
      this.made = c;
      this.wgsl = c.wgsl;
      this.tint = c.tint;
      this.vals = c.values;
    } else if (why && on !== "cpu") {
      this.why = why;
      console.info(
        `Tachyon: this update function runs as normal JavaScript because ${why}. It works, but the graphics chip would be faster.`
      );
    }
    this.sync();
    this.home = (list ? list.xf : W.xf).slice(base2 * (list ? 4 : 8), (base2 + n) * (list ? 4 : 8));
  }
  sync() {
    this.vals.forEach((k, i) => {
      this.values[i] = +this.given[k] || 0;
    });
  }
  // Where the graphics chip can't run it, the core does, four things at a time.
  quick(W) {
    const { list, n, made: c } = this, C = W.core;
    if (!c || !C) return null;
    try {
      const f = compile(C, c.ast, { flat: !!list, state: c.state, values: c.values, tint: c.tint }).run, N2 = Math.ceil(n / 4) * 4, S3 = list ? 4 : 8, own2 = new Nums(C, "f32", Math.max(4, c.state.length * N2)), home = new Nums(C, "f32", N2 * S3, this.home), vals = new Nums(C, "f32", 24);
      c.state.forEach((_, j) => {
        for (let i = 0; i < n; i++) own2.v[j * N2 + i] = this.state[i * c.state.length + j];
      });
      return { f, own: own2, home, vals, step: N2 * 4 };
    } catch (e) {
      console.info("Tachyon: this update function runs as normal JavaScript here.", e.message);
      return null;
    }
  }
  free() {
    const q = this.fast;
    if (q) {
      q.own.free();
      q.home.free();
      q.vals.free();
    }
    this.fast = null;
  }
  run(W) {
    if (this.fast === void 0) this.fast = this.quick(W);
    const Q = this.fast;
    if (Q) {
      const { list: list2 } = this;
      Q.vals.v.set(this.values);
      Q.f(
        (list2 ? list2.N.xf.at : W.N.xf.at) + this.base * (list2 ? 16 : 32),
        Q.home.at,
        Q.own.at,
        list2 ? list2.N.fixed.at + 16 : W.N.it.at + (this.itemBase * 8 + 6) * 4,
        Q.vals.at,
        this.n,
        W.time,
        W.dt || 0,
        Q.step
      );
      if (list2) {
        list2.dirty = true;
        if (this.made.tint) list2.fixedDirty = true;
      } else {
        W.touchRange(this.base, this.base + this.n - 1);
        if (this.made.tint) {
          W.touchItem(this.itemBase);
          W.touchItem(this.itemBase + this.n - 1);
        }
      }
      return;
    }
    const { list, n, stride, state, home } = this, F = list ? list.xf : W.xf, S3 = list ? 4 : 8, b = this.base * S3;
    let k = 0, i = 0, turned = 0;
    const T2 = this.turn ||= new Float32Array(n * 3), me = this;
    if (!this.ptr || this.ptrF !== F) {
      this.ptrF = F;
      const o = this.ptr = {}, def = (name, get, set) => Object.defineProperty(o, name, { get, set, enumerable: true });
      (list ? ["x", "y", "angle", "scale"] : ["x", "y", "z", "scale"]).forEach(
        (p, j) => def(
          p,
          () => F[b + me._i * S3 + j],
          (v) => {
            F[b + me._i * S3 + j] = v;
          }
        )
      );
      const h = {};
      (list ? ["x", "y", "angle", "scale"] : ["x", "y", "z", "scale"]).forEach(
        (p, j) => Object.defineProperty(h, p, { get: () => home[me._i * S3 + j] })
      );
      o.home = h;
      def("i", () => me._i);
      def("n", () => n);
      if (!list)
        TURN2.forEach(
          (p, j) => def(
            p,
            () => T2[me._i * 3 + j],
            (v) => {
              T2[me._i * 3 + j] = v;
              me._t |= 1 << j;
            }
          )
        );
      this.names.forEach((p, j) => {
        if (!(p in o))
          def(
            p,
            () => state[me._i * stride + j],
            (v) => {
              state[me._i * stride + j] = v;
            }
          );
      });
      const col = list ? list.fixed : W.it, at = list ? (q) => q * 8 + 4 : (q) => (me.itemBase + q) * 8 + 6;
      Object.entries(TINT2).forEach(
        ([p, j]) => def(
          p,
          () => (col[at(me._i)] >>> j * 8 & 255) / 255,
          (v) => {
            const a = at(me._i);
            col[a] = (col[a] & ~(255 << j * 8) | Math.max(0, Math.min(255, v * 255 + 0.5 | 0)) << j * 8) >>> 0;
            me._c = true;
          }
        )
      );
    }
    this._c = false;
    for (i = 0; i < n; i++) {
      this._i = i;
      this._t = 0;
      this.fn(this.ptr, W.time, W.dt, this.given);
      if (this._t) {
        k = b + i * 8 + 4;
        if (this._t === 2 && !T2[i * 3] && !T2[i * 3 + 2]) {
          F[k] = F[k + 2] = 0;
          F[k + 1] = T2[i * 3 + 1];
          F[k + 3] = 2;
        } else {
          const q = quat.euler(T2[i * 3], T2[i * 3 + 1], T2[i * 3 + 2]);
          F[k] = q[0];
          F[k + 1] = q[1];
          F[k + 2] = q[2];
          F[k + 3] = q[3];
        }
      }
    }
    if (list) {
      list.dirty = true;
      if (this._c) list.fixedDirty = true;
    } else {
      W.touchRange(this.base, this.base + n - 1);
      if (this._c) {
        W.touchItem(this.itemBase);
        W.touchItem(this.itemBase + n - 1);
      }
    }
  }
};
var SURF = {
  r: "s.c.r",
  g: "s.c.g",
  b: "s.c.b",
  a: "s.a",
  rough: "s.rough",
  metal: "s.metal",
  glowR: "s.glow.r",
  glowG: "s.glow.g",
  glowB: "s.glow.b",
  ao: "s.ao",
  nx: "s.n.x",
  ny: "s.n.y",
  nz: "s.n.z"
};
var READ = { x: "p.x", y: "p.y", z: "p.z", u: "uv.x", v: "uv.y", i: "f32(id)" };
var own = (names) => ({
  get(k) {
    const i = names.indexOf(k);
    if (i < 0) throw new Error(`"${k}" isn't in the material's values`);
    return `W${i >> 2}[${i & 3}]`;
  },
  set() {
    throw new Error("values can only be changed from outside");
  }
});
function compileSurface(fn, names = []) {
  const ast = parse(fn);
  let glow = false;
  const s = {
    get(k) {
      if (k in SURF) return SURF[k];
      if (k in READ) return READ[k];
      throw new Error(`a surface has ${Object.keys({ ...SURF, ...READ, glow: 1 }).join(", ")}, not "${k}"`);
    },
    set(k) {
      if (k === "glow") {
        glow = true;
        return "gl_";
      }
      if (k in SURF) return SURF[k];
      throw new Error(`"${k}" can't be changed in a surface`);
    }
  };
  const body = emitter(ast, { ret: "return s;" }, [s, "F.cam.w", own(names)]);
  return `fn userSurface(s0: Surf, p: vec3f, uv: vec2f, id: u32) -> Surf { var s: Surf = s0; var gl_: f32 = -1.0;
${body}
 if (gl_ >= 0.0) { s.glow = s.c * gl_; } s.n = normalize(s.n); return s; }`.replace(/gl_/g, "gw").replace(/ if \(gw >= 0\.0\) \{ s\.glow = s\.c \* gw; \}/, glow ? " if (gw >= 0.0) { s.glow = s.c * gw; }" : "");
}
function compileShape(fn, names = []) {
  const ast = parse(fn), P = { x: "p.x", y: "p.y", z: "p.z" }, R2 = { nx: "n.x", ny: "n.y", nz: "n.z", u: "uv.x", v: "uv.y", i: "f32(id)" }, o = {
    get(k) {
      if (k in P) return P[k];
      if (k in R2) return R2[k];
      throw new Error(`a shape has ${Object.keys({ ...P, ...R2 }).join(", ")}, not "${k}"`);
    },
    set(k) {
      if (k in P) return P[k];
      throw new Error(`"${k}" can't be changed in a shape`);
    }
  };
  return `fn userShape(p0: vec3f, n: vec3f, uv: vec2f, id: u32) -> vec3f { var p: vec3f = p0;
${emitter(ast, { ret: "return p;" }, [o, "F.cam.w", own(names)])}
 return p; }`;
}

// src/rays.js
var Tree = class {
  // tri: 9 numbers per triangle. info: 8 per triangle (normal, glow, colour, packed glow colour), only for light and floors
  constructor(core, tri, info) {
    const n = this.n = tri.length / 9, x = core.x;
    this.core = core;
    this.info = info ? new Nums(core, "f32", n * 8, info) : null;
    const T2 = new Nums(core, "f32", Math.max(9, tri.length), tri), ids2 = new Nums(core, "u32", n + 1), box = new Nums(core, "f32", n * 6 + 6), leaves = new Nums(core, "u32", n * 2 + 4);
    this.nodes = new Nums(core, "f32", Math.max(1, n) * 16);
    this.count = n > 0 ? x.tree_build(T2.at, n, ids2.at, box.at, this.nodes.at, leaves.at) : 0;
    const L = this.count ? x.tree_leaves(leaves.at) : 0;
    this.packs = new Nums(core, "f32", Math.max(1, L) * 40);
    if (L) x.tree_pack(T2.at, ids2.at, leaves.at, this.packs.at);
    for (const b of [T2, ids2, box, leaves]) b.free();
    this.head = new Nums(core, "u32", 4);
    this.hit = new Nums(core, "f32", 4);
    this.head.v.set([this.nodes.at, this.packs.at, this.info?.at || 0, this.count]);
  }
  get at() {
    return this.head.at;
  }
  ray(o, d, max = 1e9) {
    const h = this.hit;
    if (!this.core.x.ray(this.head.at, o[0], o[1], o[2], d[0], d[1], d[2], max, h.at)) return null;
    return { t: h.v[0], id: new Int32Array(h.v.buffer, h.at + 12, 1)[0] };
  }
  blocked(o, d, max = 1e9) {
    return !!this.core.x.blocked(this.head.at, o[0], o[1], o[2], d[0], d[1], d[2], max);
  }
  free() {
    for (const k of ["nodes", "packs", "info", "head", "hit"]) {
      this[k]?.free();
      this[k] = null;
    }
  }
};
function trianglesOf(m, lod = 0) {
  const l = m.lods[Math.min(lod, m.lods.length - 1)], o = new Float32Array(l.count * 3), p = m.p, x = m.i;
  for (let k = 0; k < l.count; k++) {
    const v = x[l.first + k] * 3;
    o[k * 3] = p[v];
    o[k * 3 + 1] = p[v + 1];
    o[k * 3 + 2] = p[v + 2];
  }
  return o;
}
function faceNormal(p, k) {
  const a = [p[k + 3] - p[k], p[k + 4] - p[k + 1], p[k + 5] - p[k + 2]], b = [p[k + 6] - p[k], p[k + 7] - p[k + 1], p[k + 8] - p[k + 2]];
  return norm([a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]);
}

// src/world.js
var SKIN = 1;
var TEX = 2;
var MASK = 4;
var BLEND = 8;
var DOUBLE = 16;
var UNLIT = 32;
var MAPS = 64;
var WATER2 = 128;
var MW = 28;
var grow = (a, n) => {
  const b = new a.constructor(n);
  b.set(a);
  return b;
};
var CELLS = 16 * 9 * 24;
var World = class {
  constructor(set = {}, core = null) {
    this.core = core;
    const list = (name, type, n2, more2) => {
      const a = new Nums(core, type, n2);
      a.on = (v) => {
        this[name] = v;
        more2?.(v);
      };
      a.on(a.v);
      return a;
    };
    this.set = {
      shadows: true,
      shadowSize: 2048,
      cascades: 3,
      shadowDistance: 80,
      shadowDepth: 120,
      msaa: 4,
      post: true,
      ao: true,
      sky: true,
      lodBias: 1,
      ...set
    };
    const n = this.cap = Math.max(64, set.capacity || 1024);
    this.N = { xf: list("xf", "f32", n * 8) };
    this.blocks = new Uint8Array((n >> 6) + 1);
    this.moved = true;
    this.ents = 0;
    this.freeEnts = [];
    this.icap = n;
    this.N.it = list("it", "u32", n * 8, (v) => {
      this.itF = new Float32Array(v.buffer, v.byteOffset, v.length);
    });
    this.items = 0;
    this.freeItems = [];
    this.itLo = Infinity;
    this.itHi = -1;
    this.itemMesh = [];
    this.itemMat = [];
    this.meshes = [];
    this.newMeshes = [];
    this.pools = [
      { v: 0, i: 0, fv: [], fi: [] },
      { v: 0, i: 0, fv: [], fi: [] }
    ];
    this.oldMeshes = [];
    this.freeMeshes = [];
    this.N.info = list("info", "f32", 12 * 64, (v) => {
      this.infoU = new Uint32Array(v.buffer, v.byteOffset, v.length);
    });
    this.textures = [];
    this.newTextures = [];
    this.texsets = [];
    this.texsetMap = /* @__PURE__ */ new Map();
    this.mats = [];
    this.freeMats = [];
    this.oldTextures = [];
    this.freeTextures = [];
    this.matData = new Float32Array(MW * 64);
    this.matLo = Infinity;
    this.matHi = -1;
    this.hooks = [null, { matte: true }];
    this.batches = [];
    this.freeBatches = [];
    this.batchMap = /* @__PURE__ */ new Map();
    this.order = [];
    this.layoutDirty = true;
    this.layoutId = 0;
    this.visSize = 0;
    this.draws = 0;
    this.blendItems = /* @__PURE__ */ new Set();
    this.blendIds = new Uint32Array(256);
    this.blendRuns = [];
    this.N.clips = list("clips", "f32", 64);
    this.freeClips = [];
    this.clipLen = 0;
    this.clipSent = 0;
    this.anims = [];
    this.animDirty = false;
    this.joints = 0;
    this.freeJoints = [];
    this.poses = /* @__PURE__ */ new Map();
    this.lights = [];
    this.lightData = new Float32Array(16 * 16);
    this.cells = new Uint32Array(CELLS * 4);
    this.lightCount = 0;
    this.clustered = false;
    this.parts = new Uint32Array(16 * 1024);
    this.partsF = new Float32Array(this.parts.buffer);
    this.partHead = 0;
    this.partMax = 0;
    this.partLo = Infinity;
    this.partHi = -1;
    this.partEnd = -1;
    this.lines = new Uint32Array(8 * 256);
    this.linesF = new Float32Array(this.lines.buffer);
    this.lineCount = 0;
    this.linesOnTop = false;
    this.lists = [];
    this.fns = [];
    this.atlas = { size: 2048, layers: 0, uploads: [], version: 0, sheets: [] };
    this.camera = { eye: [0, 4, 9], target: [0, 0, 0], fov: 55, near: 0.1, far: 1e3, ortho: 0, roll: 0 };
    this.sunDir = norm([0.45, 0.8, 0.35]);
    this.sunCol = [3, 2.85, 2.6];
    this.sunShadow = true;
    this.sunSize = 0.9996;
    this.fog = { color: [0.7, 0.75, 0.8], density: 0, height: 0, base: 0, start: 0, sun: 0.6 };
    this.env = { light: 1, background: 1, blur: 0 };
    this.gi = null;
    this.wet = 0;
    this.wind = [0.8, 0, 0.6, 0.35];
    this.air = null;
    this.eyes = [];
    this.held = /* @__PURE__ */ new Set();
    this.lined = /* @__PURE__ */ new Set();
    this.lineColor = [1, 1, 1, 1];
    this.lineWidth = 3;
    this.splats = [];
    this.trees = /* @__PURE__ */ new WeakMap();
    this.casts = [];
    this.shadowAge = 0;
    this.tick = 0;
    this.look = {
      exposure: 1,
      tone: 0,
      contrast: 1.04,
      saturation: 1.1,
      warmth: 0,
      bloom: 0.06,
      threshold: 1,
      vignette: 0.25,
      grain: 0,
      ao: 0.9,
      aoRadius: 0.7,
      fringe: 0,
      sharpen: 0
    };
    this.skyData = new Float32Array(32);
    this.skyDirty = true;
    this.skyImage = null;
    this.background = null;
    this.time = 0;
    this.frame = new Float32Array(FRAME_FLOATS);
    this.vp = this.frame.subarray(0, 16);
    this.views = [];
    this.viewCount = 1;
    this.white = this.addTexture({ data: new Uint8Array([255, 255, 255, 255]), width: 1, height: 1 });
    this.flat = this.addTexture({ data: new Uint8Array([128, 128, 255, 255]), width: 1, height: 1 }, { data: true });
  }
  // ---------- entities ----------
  entity(x = 0, y = 0, z = 0, scale = 1) {
    let e = this.freeEnts.pop();
    if (e === void 0) {
      e = this.ents++;
      if (e >= this.cap) this.reserve(this.cap * 2);
    }
    const k = e * 8, f = this.xf;
    f[k] = x;
    f[k + 1] = y;
    f[k + 2] = z;
    f[k + 3] = scale;
    f[k + 4] = f[k + 5] = f[k + 6] = 0;
    f[k + 7] = 1;
    this.touch(e);
    return e;
  }
  entities(n) {
    const a = this.ents;
    this.ents += n;
    if (this.ents > this.cap) this.reserve(Math.max(this.ents, this.cap * 2));
    const f = this.xf;
    for (let k = a * 8, z = this.ents * 8; k < z; k += 8) {
      f[k + 3] = 1;
      f[k + 7] = 1;
    }
    this.touchRange(a, this.ents - 1);
    return a;
  }
  reserve(n) {
    if (n <= this.cap) return;
    this.cap = n;
    this.N.xf.grow(n * 8);
    this.blocks = new Uint8Array((n >> 6) + 1).fill(1);
    this.moved = true;
  }
  freeEntity(e) {
    this.freeEnts.push(e);
  }
  touch(e) {
    this.blocks[e >> 6] = 1;
    this.moved = true;
  }
  touchRange(a, b) {
    if (b >= a) {
      this.blocks.fill(1, a >> 6, (b >> 6) + 1);
      this.moved = true;
    }
  }
  // calls send(first, count) for each run of changed entities
  flushEntities(send) {
    if (!this.moved) return;
    const b = this.blocks, end = this.ents + 63 >> 6;
    let i = 0;
    while (i < end) {
      if (!b[i]) {
        i++;
        continue;
      }
      let j = i + 1, gap = 0, last = i;
      while (j < end && gap < 8) {
        if (b[j]) {
          last = j;
          gap = 0;
        } else gap++;
        j++;
      }
      send(i << 6, Math.min(last + 1 << 6, this.ents) - (i << 6));
      i = last + 1;
    }
    b.fill(0);
    this.moved = false;
  }
  // ---------- shapes ----------
  // geo: { p, n, uv, c, j, w, i, lods }. lods is a list of simpler versions, each { i } (same corners) or a full geo.
  addMesh(geo) {
    const all = [geo, ...(geo.lods || []).filter((l) => l.p)], P = [], N2 = [], U = [], C = [], base2 = [];
    let nv = 0;
    const skinned = !!geo.j;
    for (const g of all) {
      base2.push(nv);
      if (!g.n) g.n = normals(g.p, g.i);
      if (!g.i) g.i = Uint32Array.from({ length: g.p.length / 3 }, (_, k) => k);
      nv += g.p.length / 3;
    }
    const pos = new Float32Array(nv * 3), attr = new ArrayBuffer(nv * 16), aI = new Int16Array(attr), aF = new Float32Array(attr), aU = new Uint8Array(attr), skin = skinned ? new Uint8Array(nv * 8) : null;
    all.forEach((g, k) => {
      const b = base2[k], n = g.p.length / 3;
      pos.set(g.p, b * 3);
      for (let v = 0; v < n; v++) {
        let x = g.n[v * 3], y = g.n[v * 3 + 1], z = g.n[v * 3 + 2];
        const s = 1 / (Math.abs(x) + Math.abs(y) + Math.abs(z) || 1);
        x *= s;
        y *= s;
        z *= s;
        if (z < 0) {
          const a = (1 - Math.abs(y)) * (x >= 0 ? 1 : -1), c = (1 - Math.abs(x)) * (y >= 0 ? 1 : -1);
          x = a;
          y = c;
        }
        const o = (b + v) * 8, q = (b + v) * 4, r4 = (b + v) * 16;
        aI[o] = Math.round(clamp(x, -1, 1) * 32767);
        aI[o + 1] = Math.round(clamp(y, -1, 1) * 32767);
        aF[q + 1] = g.uv ? g.uv[v * 2] : 0;
        aF[q + 2] = g.uv ? g.uv[v * 2 + 1] : 0;
        if (g.c) {
          const m2 = g.c.length / n;
          for (let e = 0; e < 4; e++) aU[r4 + 12 + e] = e < m2 ? clamp(g.c[v * m2 + e]) * 255 + 0.5 : 255;
        } else aU[r4 + 12] = aU[r4 + 13] = aU[r4 + 14] = aU[r4 + 15] = 255;
      }
      if (skinned)
        for (let v = 0; v < n; v++) {
          let sum = 0;
          for (let e = 0; e < 4; e++) {
            skin[(b + v) * 8 + e] = g.j[v * 4 + e];
            const w = e < 3 ? Math.round(g.w[v * 4 + e] * 255) : 255 - sum;
            skin[(b + v) * 8 + 4 + e] = clamp(w, 0, 255);
            sum += w;
          }
        }
    });
    const lists = [Uint32Array.from(geo.i)];
    let m = 1;
    for (const l of geo.lods || []) lists.push(l.p ? Uint32Array.from(l.i, (x) => x + base2[m]) : Uint32Array.from(l.i)), l.p && m++;
    const ni = lists.reduce((a, l) => a + l.length, 0), idx = new Uint32Array(ni), lods2 = [];
    let at = 0;
    for (const l of lists.slice(0, 4)) {
      idx.set(l, at);
      lods2.push({ first: at, count: l.length });
      at += l.length;
    }
    let lo = [1e30, 1e30, 1e30], hi = [-1e30, -1e30, -1e30];
    for (let k = 0; k < geo.p.length; k++) {
      const a = k % 3, v = geo.p[k];
      if (v < lo[a]) lo[a] = v;
      if (v > hi[a]) hi[a] = v;
    }
    if (!geo.p.length) lo = hi = [0, 0, 0];
    const center = geo.center || [0, 1, 2].map((a) => (lo[a] + hi[a]) / 2);
    let r = 0;
    for (let k = 0; k < geo.p.length; k += 3)
      r = Math.max(r, (geo.p[k] - center[0]) ** 2 + (geo.p[k + 1] - center[1]) ** 2 + (geo.p[k + 2] - center[2]) ** 2);
    const pool = skinned ? 1 : 0, P0 = this.pools[pool], id = this.freeMeshes.length ? this.freeMeshes.pop() : this.meshes.length, room = (free, n, k) => {
      let b = -1;
      free.forEach((f2, i) => {
        if (f2.n >= n && (b < 0 || f2.n < free[b].n)) b = i;
      });
      if (b < 0) {
        const a2 = P0[k];
        P0[k] += n;
        return a2;
      }
      const f = free[b], a = f.at;
      f.at += n;
      f.n -= n;
      if (!f.n) free.splice(b, 1);
      return a;
    }, mesh = {
      id,
      uses: 0,
      pool,
      base: room(P0.fv, nv, "v"),
      first: room(P0.fi, ni, "i"),
      nv,
      ni,
      lods: lods2,
      lodAt: geo.lodAt || [0.28, 0.1, 0.035],
      center,
      radius: geo.radius || Math.sqrt(r),
      lo,
      hi,
      p: pos,
      i: idx,
      attr,
      skin,
      name: geo.name,
      cube: !!geo.cube
    };
    this.meshes[id] = mesh;
    this.newMeshes.push(mesh);
    return mesh;
  }
  // Give a shape's memory back. Things that still use it are left alone, so call this after removing them.
  dropMesh(m) {
    if (!m || m.gone || this.meshes[m.id] !== m) return;
    m.gone = true;
    const P = this.pools[m.pool], back = (l, at, n) => {
      l.push({ at, n });
      l.sort((a, b) => a.at - b.at);
      for (let i = l.length - 1; i > 0; i--)
        if (l[i - 1].at + l[i - 1].n === l[i].at) {
          l[i - 1].n += l[i].n;
          l.splice(i, 1);
        }
    };
    back(P.fv, m.base, m.nv);
    back(P.fi, m.first, m.ni);
    const q = this.newMeshes.indexOf(m);
    if (q >= 0) this.newMeshes.splice(q, 1);
    for (const [k, b] of this.batchMap) if (b.mesh === m) this.dropBatch(k, b);
    this.meshes[m.id] = null;
    this.freeMeshes.push(m.id);
    this.oldMeshes.push(m);
    this.trees.get(m)?.free();
    this.trees.delete(m);
    m.p = m.i = m.attr = m.skin = null;
  }
  dropBatch(k, b) {
    this.batchMap.delete(k);
    b.n = b.cap = 0;
    b.gone = true;
    this.freeBatches.push(b.id);
    this.layoutDirty = true;
  }
  // Replace the corners of a mesh in place (same count), for terrain and other shapes that change.
  updateMesh(mesh, p, n) {
    if (p !== mesh.p) mesh.p.set(p.subarray ? p.subarray(0, mesh.p.length) : p);
    const seen = () => {
      mesh.live = true;
      this.trees.get(mesh)?.free();
      this.trees.delete(mesh);
      if (!this.newMeshes.includes(mesh)) this.newMeshes.push(mesh);
    };
    if (n === false) return seen();
    const nn = n || normals(mesh.p, mesh.i.subarray(mesh.lods[0].first, mesh.lods[0].first + mesh.lods[0].count)), a = new Int16Array(mesh.attr);
    for (let v = 0; v < mesh.nv; v++) {
      let x = nn[v * 3], y = nn[v * 3 + 1], z = nn[v * 3 + 2];
      const s = 1 / (Math.abs(x) + Math.abs(y) + Math.abs(z) || 1);
      x *= s;
      y *= s;
      z *= s;
      if (z < 0) {
        const q = (1 - Math.abs(y)) * (x >= 0 ? 1 : -1);
        y = (1 - Math.abs(x)) * (y >= 0 ? 1 : -1);
        x = q;
      }
      a[v * 8] = x * 32767;
      a[v * 8 + 1] = y * 32767;
    }
    seen();
  }
  // ---------- pictures and materials ----------
  addTexture(source, o = {}) {
    const t = {
      id: this.freeTextures.length ? this.freeTextures.pop() : this.textures.length,
      source,
      srgb: !o.data,
      wrap: o.wrap || "repeat",
      pixel: !!o.pixel,
      mips: o.mips !== false && !o.pixel,
      w: source.width || 1,
      h: source.height || 1,
      version: 0
    };
    this.textures[t.id] = t;
    this.newTextures.push(t);
    return t;
  }
  dropTexture(t) {
    if (!t || this.textures[t.id] !== t || t === this.white || t === this.flat) return;
    this.textures[t.id] = null;
    this.oldTextures.push(t.id);
    t.source = null;
    t.again = null;
    const q = this.newTextures.indexOf(t);
    if (q >= 0) this.newTextures.splice(q, 1);
    for (const [k, s] of this.texsetMap) if (s.list.includes(t)) this.texsetMap.delete(k);
    this.freeTextures.push(t.id);
  }
  setTexture(t, source) {
    if (t.again && !t.busy) t.again = null;
    t.source = source;
    t.w = source.width;
    t.h = source.height;
    t.version++;
    if (!this.newTextures.includes(t)) this.newTextures.push(t);
    this.layoutDirty = true;
  }
  texset(list) {
    const key = list.map((t) => t.id).join();
    let s = this.texsetMap.get(key);
    if (!s) {
      s = { id: this.texsets.length, list };
      this.texsets.push(s);
      this.texsetMap.set(key, s);
    }
    return s;
  }
  addMaterial(props2 = {}) {
    const m = new Material(this, this.freeMats.length ? this.freeMats.pop() : this.mats.length);
    this.mats[m.id] = m;
    if (this.matData.length < this.mats.length * MW)
      this.matData = grow(this.matData, this.matData.length * 2), this.matLo = 0, this.matHi = this.mats.length - 1;
    m.set(props2);
    return m;
  }
  dropMaterial(m) {
    if (!m || this.mats[m.id] !== m || m.uses > 0) return;
    this.mats[m.id] = null;
    this.freeMats.push(m.id);
    if (m.ghost) this.dropMaterial(m.ghost);
  }
  writeMaterial(m) {
    const k = m.id * MW, V4 = m.values, d = this.matData, c = linear(m.color), g = linear(m.glow || [0, 0, 0]), p = m.glow ? m.glowPower : 0;
    d.set(
      [
        c[0],
        c[1],
        c[2],
        c[3] * m.alpha,
        m.rough,
        m.metal,
        m.normalMap ? m.bump : 0,
        m.cut || (m.flat ? 1 : 0),
        g[0] * p,
        g[1] * p,
        g[2] * p,
        m.ao,
        m.tile[0],
        m.tile[1],
        m.offset[0],
        m.offset[1],
        m.wet,
        m.coat,
        m.coatRough,
        m.leaf > 0 ? -m.leaf : m.toon,
        0,
        0,
        0,
        0,
        0,
        0,
        0,
        0
      ],
      k
    );
    if (m.flags >> 8 === 1) {
      d[k + 20] = c[0];
      d[k + 21] = c[1];
      d[k + 22] = c[2];
      d[k + 23] = m.rough;
    } else if (V4 && m.names)
      m.names.forEach((n, i) => {
        d[k + 20 + i] = +V4[n] || 0;
      });
    if (m.id < this.matLo) this.matLo = m.id;
    if (m.id > this.matHi) this.matHi = m.id;
  }
  // Custom surface(s, t) and shape(p, t) functions, written in JavaScript. Returns a number that becomes part of the pipeline key.
  hook(surface, shape, m) {
    const vals = m.names = m.v.values ? Object.keys(m.v.values).slice(0, 8) : [];
    const old = this.hooks.findIndex((h) => h && h.s === surface && h.h === shape && h.v === vals.join());
    if (old > 0) return old;
    const make = (f, c, what) => {
      if (!f) return null;
      try {
        return c(f);
      } catch (e) {
        console.error(`Tachyon: this ${what} function can't run on the graphics chip because ${e.message}.`);
        return null;
      }
    };
    const a = make(surface, (f) => compileSurface(f, vals), "surface"), b = make(shape, (f) => compileShape(f, vals), "shape");
    if (!a && !b) return 0;
    this.hooks.push({
      s: surface,
      h: shape,
      v: vals.join(),
      moves: b && /F\.cam\.w/.test(b),
      surface: a && { wgsl: (b ? "" : HELP) + a, glsl: HELP + a },
      shape: b && { wgsl: HELP + b, glsl: HELP + b }
    });
    return this.hooks.length - 1;
  }
  // ---------- things to draw ----------
  batch(mesh, mat) {
    const flags = (mesh.pool ? SKIN : 0) | mat.flags, key = mesh.id + ":" + mat.texset.id + ":" + flags;
    let b = this.batchMap.get(key);
    if (!b) {
      b = {
        id: this.freeBatches.length ? this.freeBatches.pop() : this.batches.length,
        mesh,
        texset: mat.texset,
        flags,
        n: 0,
        cap: 0,
        first: 0,
        draw: 0,
        blend: !!(flags & (BLEND | WATER2))
      };
      this.batches[b.id] = b;
      this.batchMap.set(key, b);
      this.layoutDirty = true;
    }
    return b;
  }
  need(b, n) {
    b.n += n;
    if (b.n > b.cap) {
      b.cap = Math.max(16, b.n, Math.ceil(b.cap * 1.6));
      this.layoutDirty = true;
    }
  }
  item(ent, mesh, mat, size, tint2 = 4294967295, joints = 0, flags = 3) {
    let i = this.freeItems.pop();
    if (i === void 0) {
      i = this.items++;
      if (i >= this.icap) this.reserveItems(this.icap * 2);
    }
    const b = this.batch(mesh, mat), k = i * 8;
    this.need(b, 1);
    this.itF[k] = size[0];
    this.itF[k + 1] = size[1];
    this.itF[k + 2] = size[2];
    const t = this.it;
    t[k + 3] = ent;
    t[k + 4] = b.id | flags << 16;
    t[k + 5] = mat.id;
    t[k + 6] = tint2;
    t[k + 7] = joints;
    this.itemMesh[i] = mesh;
    this.itemMat[i] = mat;
    mesh.uses++;
    mat.uses++;
    if (b.blend) this.blendItems.add(i);
    this.touchItem(i);
    return i;
  }
  itemsFor(first, n, mesh, mat, tint2 = 4294967295, flags = 3) {
    const a = this.items;
    this.items += n + 3 & ~3;
    if (this.items > this.icap) this.reserveItems(Math.max(this.items, this.icap * 2));
    const list = Array.isArray(mesh) || Array.isArray(mat), M = [].concat(mesh), T2 = [].concat(mat), B = M.flatMap((m) => T2.map((t) => this.batch(m, t))), cnt = new Uint32Array(B.length);
    for (let i = 0; i < n; i++) {
      const mi = i % M.length, ti = i % T2.length, b = B[mi * T2.length + ti], k = (a + i) * 8, t = this.it;
      cnt[mi * T2.length + ti]++;
      this.itF[k] = this.itF[k + 1] = this.itF[k + 2] = 1;
      t[k + 3] = first + i;
      t[k + 4] = b.id | flags << 16;
      t[k + 5] = T2[ti].id;
      t[k + 6] = tint2;
      t[k + 7] = 0;
      this.itemMesh[a + i] = M[mi];
      this.itemMat[a + i] = T2[ti];
      M[mi].uses++;
      T2[ti].uses++;
      if (b.blend) this.blendItems.add(a + i);
    }
    B.forEach((b, i) => cnt[i] && this.need(b, cnt[i]));
    this.itLo = Math.min(this.itLo, a);
    this.itHi = Math.max(this.itHi, a + n - 1);
    return a;
  }
  reserveItems(n) {
    if (n <= this.icap) return;
    this.icap = n;
    this.N.it.grow(n * 8);
    this.itLo = 0;
    this.itHi = this.items - 1;
  }
  touchItem(i) {
    if (i < this.itLo) this.itLo = i;
    if (i > this.itHi) this.itHi = i;
  }
  itemFlags(i, set, clear) {
    const k = i * 8 + 4;
    this.it[k] = (this.it[k] & ~(clear << 16) | set << 16) >>> 0;
    this.touchItem(i);
    if ((set | clear) & 2) this.swayId = -1;
  }
  itemMaterial(i, mat) {
    const k = i * 8, old = this.batches[this.it[k + 4] & 65535], f = this.it[k + 4] >>> 16, b = this.batch(this.itemMesh[i], mat);
    if (b !== old) {
      old.n--;
      this.need(b, 1);
      this.it[k + 4] = (b.id | f << 16) >>> 0;
      if (b.blend) this.blendItems.add(i);
      else this.blendItems.delete(i);
    }
    this.it[k + 5] = mat.id;
    const was = this.itemMat[i];
    if (was !== mat) {
      was.uses--;
      mat.uses++;
      this.itemMat[i] = mat;
    }
    this.touchItem(i);
  }
  removeItem(i) {
    const k = i * 8 + 4, m = this.itemMesh[i];
    this.batches[this.it[k] & 65535].n--;
    this.it[k] = 0;
    this.blendItems.delete(i);
    this.held.delete(i);
    this.lined.delete(i);
    const w = this.itemMat[i];
    m.uses--;
    w.uses--;
    this.itemMesh[i] = this.itemMat[i] = null;
    if (m.auto && !m.uses) this.dropMesh(m);
    if (w.auto && !w.uses) this.dropMaterial(w);
    this.freeItems.push(i);
    this.touchItem(i);
  }
  itemShape(i, mesh) {
    const k = i * 8, old = this.batches[this.it[k + 4] & 65535], f = this.it[k + 4] >>> 16, was = this.itemMesh[i], b = this.batch(mesh, this.itemMat[i]);
    if (was === mesh) return;
    old.n--;
    this.need(b, 1);
    this.it[k + 4] = (b.id | f << 16) >>> 0;
    this.itemMesh[i] = mesh;
    mesh.uses++;
    if (--was.uses <= 0 && was.auto) this.dropMesh(was);
    this.touchItem(i);
  }
  rebatch(mat) {
    for (let i = 0; i < this.items; i++) if (this.itemMat[i] === mat) this.itemMaterial(i, mat);
  }
  layout() {
    for (const b of this.batches) if (b && !b.n) b.cap = 0;
    this.order = this.batches.filter((b) => b && b.cap).sort((a, b) => (a.flags & MASK) - (b.flags & MASK) || a.flags - b.flags || a.texset.id - b.texset.id || a.mesh.id - b.mesh.id);
    let first = 0, draw = 0;
    for (const b of this.order) {
      b.first = first;
      b.draw = draw;
      first += b.cap * b.mesh.lods.length;
      draw += b.mesh.lods.length;
    }
    this.visSize = first;
    this.draws = draw;
    this.layoutId++;
    this.layoutDirty = false;
    for (const b of this.order)
      b.half = this.set.half !== false && b.mesh.cube && b.n > 63 && b.flags >> 8 < 2 && !(b.flags & (SKIN | TEX | MASK | BLEND | DOUBLE | MAPS | WATER2));
    this.N.info.grow(this.batches.length * 12);
    const f = this.info, u = this.infoU;
    for (const b of this.order) {
      const k = b.id * 12, m = b.mesh;
      f[k] = m.center[0];
      f[k + 1] = m.center[1];
      f[k + 2] = m.center[2];
      f[k + 3] = m.radius;
      f[k + 4] = m.lodAt[0];
      f[k + 5] = m.lodAt[1];
      f[k + 6] = m.lodAt[2];
      u[k + 7] = m.pool || m.live || this.hooks[b.flags >> 8]?.shape ? 1 : 0;
      u[k + 8] = b.first;
      u[k + 9] = b.cap;
      u[k + 10] = b.draw;
      u[k + 11] = m.lods.length;
    }
  }
  // See-through things are drawn far to near. Returns runs of neighbours that share a batch.
  sortBlend() {
    const S3 = this.blendItems, runs = this.blendRuns;
    runs.length = 0;
    if (!S3.size) return runs;
    const list = this._bl ||= [], f = this.xf, t = this.it, F = this.frame, a = AT.fwd, c = AT.cam;
    let n = 0;
    for (const i of S3) {
      const k = i * 8;
      if (!(t[k + 4] & 65536)) continue;
      const e = t[k + 3] * 8, m = this.itemMesh[i], d = (f[e] + m.center[0] * f[e + 3] - F[c]) * F[a] + (f[e + 1] + m.center[1] * f[e + 3] - F[c + 1]) * F[a + 1] + (f[e + 2] + m.center[2] * f[e + 3] - F[c + 2]) * F[a + 2];
      const o = list[n] ||= { i: 0, d: 0 };
      o.i = i;
      o.d = d + (this.itemMat[i].order || 0) * -1e4;
      n++;
    }
    list.length = n;
    list.sort((x, y) => y.d - x.d);
    if (this.blendIds.length < n) this.blendIds = new Uint32Array(n * 2);
    let run = null;
    for (let q = 0; q < n; q++) {
      const i = list[q].i, b = this.batches[t[i * 8 + 4] & 65535];
      this.blendIds[q] = i;
      if (run && run.b === b) run.n++;
      else runs.push(run = { b, first: q, n: 1 });
    }
    return runs;
  }
  // ---------- animation ----------
  addClip(data) {
    const n = data.length, f = this.freeClips.findIndex((c) => c.n === n);
    if (f >= 0) {
      const { at } = this.freeClips.splice(f, 1)[0];
      this.clips.set(data, at);
      this.clipSent = Math.min(this.clipSent, at);
      return at / 4;
    }
    const a = this.clipLen;
    if (a + n > this.clips.length) this.N.clips.grow(Math.max(a + n, this.clips.length * 2)), this.clipSent = 0;
    this.clips.set(data, a);
    this.clipLen += data.length;
    return a / 4;
  }
  addJoints(n) {
    const i = this.freeJoints.findIndex((f) => f.n === n);
    if (i >= 0) return this.freeJoints.splice(i, 1)[0].at;
    const a = this.joints;
    this.joints += n;
    return a;
  }
  // ---------- particles and lines ----------
  particle(px, py, pz, vx, vy, vz, life, s0, s1, gravity, drag, c0, c1, extra, kind) {
    const cap = this.parts.length / 16;
    if (this.partHead >= cap) {
      if (cap < 65536 && this.partsF[3] + this.partsF[7] > this.time) {
        this.parts = grow(this.parts, this.parts.length * 2);
        this.partsF = new Float32Array(this.parts.buffer);
        this.partLo = 0;
        this.partHi = cap;
      } else this.partHead = 0;
    }
    const i = this.partHead++, k = i * 16, f = this.partsF, u = this.parts;
    f[k] = px;
    f[k + 1] = py;
    f[k + 2] = pz;
    f[k + 3] = this.time;
    f[k + 4] = vx;
    f[k + 5] = vy;
    f[k + 6] = vz;
    f[k + 7] = life;
    f[k + 8] = s0;
    f[k + 9] = s1;
    f[k + 10] = gravity;
    f[k + 11] = drag;
    u[k + 12] = c0;
    u[k + 13] = c1;
    u[k + 14] = extra;
    u[k + 15] = kind;
    if (i < this.partLo) this.partLo = i;
    if (i > this.partHi) this.partHi = i;
    if (i >= this.partMax) this.partMax = i + 1;
    const end = this.time + life;
    if (end > this.partEnd) this.partEnd = end;
  }
  line(a, b, c = 4294967295, width = 2) {
    if ((this.lineCount + 1) * 8 > this.lines.length) {
      this.lines = grow(this.lines, this.lines.length * 2);
      this.linesF = new Float32Array(this.lines.buffer);
    }
    const k = this.lineCount++ * 8, f = this.linesF;
    f[k] = a[0];
    f[k + 1] = a[1];
    f[k + 2] = a[2];
    f[k + 3] = width;
    f[k + 4] = b[0];
    f[k + 5] = b[1];
    f[k + 6] = b[2];
    this.lines[k + 7] = c;
  }
  sway() {
    if (!this.hooks.some((q) => q?.moves)) return false;
    if (this.swayId !== this.layoutId) {
      this.swayId = this.layoutId;
      this.sways = false;
      for (let i = 0; i < this.items && !this.sways; i++)
        if (this.it[i * 8 + 4] & 131072 && this.hooks[this.batches[this.it[i * 8 + 4] & 65535].flags >> 8]?.moves) this.sways = true;
    }
    return this.sways;
  }
  // ---------- one frame's numbers: camera, shadows, lights ----------
  lens(c, asp, gl, B) {
    const near = c.near, far = c.far, O = c.ortho, t = Math.tan(c.fov * Math.PI / 360), P = this._P ||= new Float32Array(16);
    if (O) {
      const y = 2 / O;
      P.set([
        y / asp,
        0,
        0,
        0,
        0,
        y,
        0,
        0,
        0,
        0,
        gl ? -1 / (far - near) : 1 / (far - near),
        0,
        0,
        0,
        gl ? -near / (far - near) : far / (far - near),
        1
      ]);
    } else
      P.set([
        1 / (t * asp),
        0,
        0,
        0,
        0,
        1 / t,
        0,
        0,
        0,
        0,
        gl ? far / (near - far) : 0,
        -1,
        0,
        0,
        gl ? near * far / (near - far) : near,
        0
      ]);
    return P;
  }
  planes(v, m, c, f, lodCam) {
    const pl = v.data;
    for (let i = 0; i < 4; i++) {
      const k = i & 1 ? -1 : 1, a = i >> 1, o = i * 4;
      for (let q = 0; q < 4; q++) pl[o + q] = m[q * 4 + 3] + k * m[q * 4 + a];
      const l = 1 / Math.hypot(pl[o], pl[o + 1], pl[o + 2]);
      for (let q = 0; q < 4; q++) pl[o + q] *= l;
    }
    const de = dot(f, c.eye);
    pl[16] = f[0];
    pl[17] = f[1];
    pl[18] = f[2];
    pl[19] = -de - c.near;
    pl[20] = -f[0];
    pl[21] = -f[1];
    pl[22] = -f[2];
    pl[23] = de + c.far;
    pl.set(lodCam, 24);
  }
  setup(w, h, gl) {
    const F = this.frame, c = this.camera, asp = w / h, B = basis(c.eye, c.target, c.roll), [r, u, f] = B, t = Math.tan(c.fov * Math.PI / 360), near = c.near, far = c.far, O = c.ortho;
    this.tick++;
    mul4(this.vp, this.lens(c, asp, gl), viewM(c.eye, B));
    const put = (k, x, y, z, q) => {
      F[k] = x;
      F[k + 1] = y;
      F[k + 2] = z;
      F[k + 3] = q;
    }, L = this.look, S3 = this.set, s = this.sunDir, G = this.fog, on = S3.shadows && this.sunShadow && this.sunCol[0] + this.sunCol[1] + this.sunCol[2] > 0, n = on ? S3.cascades : 0, I2 = this.gi, A = this.air, Wd = this.wind;
    put(AT.cam, ...c.eye, this.time);
    put(AT.right, ...r, O ? -O * asp / 2 : t * asp);
    put(AT.up, ...u, O ? O / 2 : t);
    put(AT.fwd, ...f, near);
    put(AT.sunDir, ...s, this.sunSize);
    put(AT.sunCol, ...this.sunCol, n);
    put(AT.fogCol, ...G.color, G.density);
    put(AT.fog, G.height, G.base, G.start, G.sun);
    put(AT.misc, w, h, L.exposure, this.wet);
    put(AT.env, this.env.light, 5, this.env.background, this.env.blur);
    put(AT.look, L.tone, L.contrast, L.saturation, L.warmth);
    put(AT.grade, L.bloom > 0 ? L.threshold : 9, 0, 0, far);
    put(AT.shadow, 1 / S3.shadowSize, 1, 1, S3.shadowDistance);
    put(AT.wind, ...Wd);
    if (I2?.on) {
      put(AT.gi0, ...I2.lo, I2.on);
      put(AT.gi1, 1 / I2.step[0], 1 / I2.step[1], 1 / I2.step[2], I2.power);
      put(AT.gi2, ...I2.n, 0);
    } else put(AT.gi0, 0, 0, 0, 0);
    if (A) put(AT.air, A.power, A.far, A.height, A.even);
    else put(AT.air, 0, 0, 0, 0);
    put(AT.clip, 0, 0, 0, 0);
    const V4 = this.views, cam = V4[0] ||= { data: new Float32Array(32), vp: this.vp, bias: 0, layer: -1 };
    cam.vp = this.vp;
    cam.eye = O ? [-f[0], -f[1], -f[2], 0] : [...c.eye, 1];
    this.viewCount = 1;
    const lodCam = O ? [c.eye[0] - f[0] * 1e5, c.eye[1] - f[1] * 1e5, c.eye[2] - f[2] * 1e5, 2e5 / O] : [...c.eye, 1 / t];
    const px = Math.max(0.5, h * (S3.scale || 1) / 360);
    lodCam[3] *= S3.lodBias * px;
    this.planes(cam, this.vp, c, f, lodCam);
    this.flags(cam, 65536, S3.minSize ?? Math.min(33e-4, 12e-4 * px), 0);
    const busy = this.moved || this.itHi >= this.itLo || this.layoutDirty || this.anims.length > 0 || this.poses.size > 0 || this.fns.some((q) => q.on && !q.list) || this.sway();
    if (busy) this.stirred = this.tick;
    this.castN = n;
    if (n) {
      const D = Math.min(S3.shadowDistance, far), z0 = Math.max(near, 0.3), fL = [-s[0], -s[1], -s[2]], lr = norm(cross(fL, Math.abs(s[1]) > 0.99 ? [0, 0, 1] : [0, 1, 0])), lu = cross(lr, fL), k2 = (1 + asp * asp) * t * t, sp = [D, D, D, D], tx = [0, 0, 0, 0], every = S3.shadowEvery || [1, 2, 3, 4];
      let a = z0;
      for (let i = 0; i < n; i++) {
        const q = (i + 1) / n, b = i === n - 1 ? D : 0.8 * z0 * (D / z0) ** q + 0.2 * (z0 + (D - z0) * q);
        let R2, d;
        if (O) {
          d = (a + b) / 2;
          R2 = Math.hypot((b - a) / 2, O / 2, O * asp / 2);
        } else if (k2 * (b + a) >= b - a) {
          d = b;
          R2 = b * Math.sqrt(k2);
        } else {
          d = 0.5 * (a + b) * (1 + k2);
          R2 = 0.5 * Math.sqrt((b - a) ** 2 + 2 * (b * b + a * a) * k2 + (b + a) ** 2 * k2 * k2);
        }
        R2 = Math.ceil(R2 * 16) / 16;
        const C = [0, 1, 2].map((j) => c.eye[j] + f[j] * d), X = dot(lr, C), Y = dot(lu, C), Zc = dot(fL, C), K = this.casts[i] ||= { x: 1e9, y: 0, z: 0, R: 0, age: -1, at: -1, s: [0, 0, 0] };
        const big = Math.ceil(R2 * (i ? 1.12 : 1.06) * 16) / 16, spare = K.R - R2, turn = K.s[0] !== s[0] || K.s[1] !== s[1] || K.s[2] !== s[2], out = turn || K.R !== big || Math.abs(X - K.x) > spare || Math.abs(Y - K.y) > spare || Math.abs(Zc - K.z) > R2 * 0.5 + 4 || K.age !== this.shadowAge;
        if (out) {
          const px2 = 2 * big / S3.shadowSize;
          K.R = big;
          K.x = Math.round(X / px2) * px2;
          K.y = Math.round(Y / px2) * px2;
          K.z = Zc;
          K.s = [...s];
          K.age = this.shadowAge;
        }
        const due = K.due = out || this.stirred > K.at && (this.tick + i) % (every[i] || 1) === 0, Z = 2 * big + S3.shadowDepth, zc = K.z - big - S3.shadowDepth, M = this.shadowMatrix(i);
        if (due) K.at = this.tick;
        M.set([
          lr[0] / big,
          lu[0] / big,
          fL[0] / Z,
          0,
          lr[1] / big,
          lu[1] / big,
          fL[1] / Z,
          0,
          lr[2] / big,
          lu[2] / big,
          fL[2] / Z,
          0,
          -K.x / big,
          -K.y / big,
          -zc / Z,
          1
        ]);
        this.boxView(M, i, lodCam, !due, [...s, 0]);
        sp[i] = b;
        tx[i] = 2 * big / S3.shadowSize;
        a = b;
      }
      put(AT.splits, ...sp);
      put(AT.texels, ...tx);
    }
    this.packLights(f, r, u, t, asp, n, lodCam, O);
    for (const e of this.eyes)
      if (e.on && (e.every < 2 || this.tick % e.every === 0 || !e.drawn)) this.look2(e, gl);
      else e.live = false;
  }
  // Another camera: a mirror, a small map, a second player. It shares the sun, the shadows and the lamps.
  look2(e, gl) {
    const F = e.frame ||= new Float32Array(FRAME_FLOATS);
    F.set(this.frame);
    const c = e.camera, asp = e.w / e.h;
    let B = basis(c.eye, c.target, c.roll || 0), eye = c.eye;
    const P = this.lens(c, asp, gl);
    if (e.mirror) {
      const M = this.camera, N2 = e.mirror.n, D = e.mirror.d, flip = (p) => {
        const k2 = 2 * dot(p, N2);
        return [p[0] - N2[0] * k2, p[1] - N2[1] * k2, p[2] - N2[2] * k2];
      }, k = 2 * (dot(M.eye, N2) + D), B0 = basis(M.eye, M.target, M.roll);
      eye = [0, 1, 2].map((i) => M.eye[i] - N2[i] * k);
      const fw = flip(B0[2]), up = flip(B0[1]);
      B = [cross(fw, up), up, fw];
      c.eye = eye;
      c.fov = M.fov;
      c.near = M.near;
      c.far = M.far;
      c.ortho = M.ortho;
      this.lens(c, this.frame[AT.misc] / this.frame[AT.misc + 1], gl);
      F.set([...N2, D], AT.clip);
    }
    const [r, u, f] = B, t = Math.tan(c.fov * Math.PI / 360), a2 = e.mirror ? this.frame[AT.misc] / this.frame[AT.misc + 1] : asp;
    mul4(F.subarray(0, 16), P, viewM(eye, B));
    const put = (k, x, y, z, q) => {
      F[k] = x;
      F[k + 1] = y;
      F[k + 2] = z;
      F[k + 3] = q;
    };
    put(AT.cam, ...eye, this.time);
    put(AT.right, ...r, c.ortho ? -c.ortho * a2 / 2 : t * a2);
    put(AT.up, ...u, c.ortho ? c.ortho / 2 : t);
    put(AT.fwd, ...f, c.near);
    F[AT.misc] = e.w;
    F[AT.misc + 1] = e.h;
    F[AT.light] = Math.min(F[AT.light], 24);
    F[AT.light + 1] = 0;
    F[AT.grade] = 9;
    const v = e.view ||= { data: new Float32Array(32) };
    v.vp = F.subarray(0, 16);
    v.eye = c.ortho ? [-f[0], -f[1], -f[2], 0] : [...eye, 1];
    this.planes(
      v,
      v.vp,
      { eye, near: c.near, far: c.far },
      f,
      c.ortho ? [eye[0] - f[0] * 1e5, eye[1] - f[1] * 1e5, eye[2] - f[2] * 1e5, 2e5 / c.ortho * Math.max(0.5, e.h / 360)] : [...eye, Math.max(0.5, e.h / 360) / t]
    );
    this.flags(v, 65536 | (e.mirror ? 0 : 0), e.minSize ?? 4e-3, e.mirror ? 1 : 0);
    e.live = true;
    e.drawn = true;
  }
  flags(v, mask, min, bias) {
    const u = v.u ||= new Uint32Array(v.data.buffer);
    u[28] = this.items;
    u[29] = mask;
    v.data[30] = min;
    u[31] = bias;
  }
  shadowMatrix(i) {
    return this.frame.subarray(AT.shadowVP + i * 16, AT.shadowVP + i * 16 + 16);
  }
  boxView(M, layer, lodCam, skip, eye) {
    const v = this.views[this.viewCount++] ||= { data: new Float32Array(32) }, p = v.data;
    v.vp = M;
    v.eye = eye;
    v.layer = layer;
    v.skip = !!skip;
    for (let i = 0; i < 6; i++) {
      const k = i & 1 ? -1 : 1, a = i >> 1, o = i * 4;
      for (let q = 0; q < 4; q++) p[o + q] = i === 4 ? M[q * 4 + 2] : M[q * 4 + 3] + k * M[q * 4 + a];
      const l = 1 / (Math.hypot(p[o], p[o + 1], p[o + 2]) || 1);
      for (let q = 0; q < 4; q++) p[o + q] *= l;
    }
    p.set(lodCam, 24);
    this.flags(v, 3 << 16, 3e-3, 1);
  }
  packLights(f, r, u, t, asp, layers, lodCam, ortho) {
    const F = this.frame, eye = this.camera.eye, A = this.lights;
    if (!A.length) {
      this.lightCount = 0;
      this.layers = layers;
      this.clustered = false;
      F[AT.light] = F[AT.light + 1] = 0;
      return;
    }
    let n = 0, sh = layers;
    if (this.lightData.length < A.length * 16) this.lightData = new Float32Array(A.length * 32);
    const D = this.lightData, vis = this._lv ||= [];
    for (const l of A) {
      if (!l.on || l.power <= 0 || n >= 255) continue;
      const d = [l.x - eye[0], l.y - eye[1], l.z - eye[2]], z = dot(d, f), R2 = l.radius;
      if (z + R2 < 0 || z - R2 > this.camera.far) continue;
      if (!ortho) {
        const x = Math.abs(dot(d, r)), y = Math.abs(dot(d, u));
        if (x - R2 * Math.hypot(1, t * asp) > Math.max(z, 0) * t * asp + R2 * 0.2 || y - R2 * Math.hypot(1, t) > Math.max(z, 0) * t + R2 * 0.2)
          continue;
      }
      const k = n * 16, c = l._c || (l._c = linear(l.color)), spot4 = l.type === "spot";
      D[k] = l.x;
      D[k + 1] = l.y;
      D[k + 2] = l.z;
      D[k + 3] = 1 / (R2 * R2);
      D[k + 4] = c[0] * l.power;
      D[k + 5] = c[1] * l.power;
      D[k + 6] = c[2] * l.power;
      D[k + 7] = spot4 ? 1 : 0;
      D[k + 13] = 0;
      if (spot4) {
        const o2 = Math.cos(l.angle), q = Math.cos(l.angle * (1 - l.soft)), v = norm(l.dir);
        D[k + 8] = v[0];
        D[k + 9] = v[1];
        D[k + 10] = v[2];
        D[k + 11] = o2;
        D[k + 12] = 1 / Math.max(q - o2, 1e-3);
        if (l.shadow && this.set.shadows && sh < 8 && sh < layers + 4) {
          const p = [l.x, l.y, l.z], B = basis(p, [p[0] + v[0], p[1] + v[1], p[2] + v[2]]), e = 1 / Math.tan(Math.min(l.angle * 1.05, 1.5)), nr = Math.max(0.05, R2 * 0.01), M = this.shadowMatrix(sh);
          mul4(M, [e, 0, 0, 0, 0, e, 0, 0, 0, 0, R2 / (nr - R2), -1, 0, 0, nr * R2 / (nr - R2), 0], viewM(p, B));
          const key = p.join() + v.join() + R2 + l.angle + this.shadowAge + sh, due = l._key !== key || this.stirred > (l._at ?? -1) && (this.tick + sh) % 2 === 0;
          if (due) {
            l._key = key;
            l._at = this.tick;
          }
          this.boxView(M, sh, lodCam, !due, [...p, 1]);
          D[k + 13] = sh++;
        }
      }
      const o = vis[n] ||= {};
      o.z = z;
      o.x = dot(d, r);
      o.y = dot(d, u);
      o.R = R2;
      n++;
    }
    this.lightCount = n;
    this.layers = sh;
    const near = 0.5, zf = Math.min(this.camera.far, 250), sc = 24 / Math.log2(zf / near), bi = -Math.log2(near) * sc, use = this.clustered = n > 6 && !ortho;
    const a = AT.light;
    F[a] = n;
    F[a + 1] = use ? 1 : 0;
    F[a + 2] = sc;
    F[a + 3] = bi;
    if (!use) return;
    const cells = new Uint8Array(this.cells.buffer);
    cells.fill(0);
    for (let i = 0; i < n; i++) {
      const { x, y, z, R: R2 } = vis[i], z0 = Math.max(z - R2, near), z1 = Math.max(z + R2, near), s0 = clamp(Math.floor(Math.log2(z0) * sc + bi), 0, 23), s1 = clamp(Math.floor(Math.log2(z1) * sc + bi), 0, 23);
      for (let s = s0; s <= s1; s++) {
        const a2 = s ? 2 ** ((s - bi) / sc) : 1e-3, b = 2 ** ((s + 1 - bi) / sc), q = clamp(z, a2, b) - z, e = R2 * R2 - q * q;
        if (e <= 0) continue;
        const g = Math.sqrt(e), lo = (v) => Math.min(v / a2, v / b), hi = (v) => Math.max(v / a2, v / b), tx = t * asp;
        const x0 = clamp(Math.floor((lo(x - g) / tx * 0.5 + 0.5) * 16), 0, 15), x1 = clamp(Math.floor((hi(x + g) / tx * 0.5 + 0.5) * 16), 0, 15), y0 = clamp(Math.floor((0.5 - hi(y + g) / t * 0.5) * 9), 0, 8), y1 = clamp(Math.floor((0.5 - lo(y - g) / t * 0.5) * 9), 0, 8);
        for (let v = y0; v <= y1; v++)
          for (let w = x0; w <= x1; w++) {
            const k = ((s * 9 + v) * 16 + w) * 16, m = cells[k];
            if (m < 15) {
              cells[k + 1 + m] = i;
              cells[k] = m + 1;
            }
          }
      }
    }
  }
  // ---------- finding things with a ray ----------
  raycast(o, d, max = 1e9, filter) {
    let best = null, dist = max, N2 = this.items, list = null;
    if (this.core && N2 > 64) {
      if (this.layoutDirty) this.layout();
      const out = this.N.near ||= new Nums(this.core, "u32", 65536), x = this.core.x;
      N2 = x.touched(
        this.N.xf.at,
        this.N.it.at,
        this.items,
        this.N.info.at,
        o[0],
        o[1],
        o[2],
        d[0],
        d[1],
        d[2],
        Math.min(max, 1e8),
        out.at,
        65536
      );
      list = out.v;
    }
    for (let q0 = 0; q0 < N2; q0++) {
      if (list) list = this.N.near.v;
      const f = this.xf, t = this.it, i = list ? list[q0] : q0, k = i * 8;
      if (!(t[k + 4] & 65536)) continue;
      const e = t[k + 3], m = this.itemMesh[i];
      if (!m || filter && !filter(e, i)) continue;
      const q = e * 8, s = f[q + 3], sx = this.itF[k] * s, sy = this.itF[k + 1] * s, sz = this.itF[k + 2] * s;
      if (!(sx && sy && sz)) continue;
      let Q = [f[q + 4], f[q + 5], f[q + 6], f[q + 7]];
      if (Q[3] > 1.5) Q = [0, Math.sin(Q[1] / 2), 0, Math.cos(Q[1] / 2)];
      const c = quat.rotate(Q, [m.center[0] * sx, m.center[1] * sy, m.center[2] * sz]), R2 = m.radius * Math.max(Math.abs(sx), Math.abs(sy), Math.abs(sz)), px = o[0] - f[q] - c[0], py = o[1] - f[q + 1] - c[1], pz = o[2] - f[q + 2] - c[2], b = px * d[0] + py * d[1] + pz * d[2], h = b * b - (px * px + py * py + pz * pz - R2 * R2);
      if (h < 0 || -b - Math.sqrt(h) > dist || -b + Math.sqrt(h) < 0) continue;
      const I2 = [-Q[0], -Q[1], -Q[2], Q[3]], lo = quat.rotate(I2, [o[0] - f[q], o[1] - f[q + 1], o[2] - f[q + 2]]), ld = quat.rotate(I2, d), O = [lo[0] / sx, lo[1] / sy, lo[2] / sz], Dv = [ld[0] / sx, ld[1] / sy, ld[2] / sz], hit = m.skin ? rayBox(O, Dv, m.lo, m.hi, dist) : this.rayShape(m, O, Dv, dist);
      if (hit) {
        dist = hit.t;
        const n = hit.n && quat.rotate(Q, [hit.n[0] / sx, hit.n[1] / sy, hit.n[2] / sz]);
        best = {
          entity: e,
          item: i,
          distance: hit.t,
          point: [o[0] + d[0] * hit.t, o[1] + d[1] * hit.t, o[2] + d[2] * hit.t],
          normal: n ? norm(n) : [0, 1, 0]
        };
        if (dot(best.normal, d) > 0) best.normal = best.normal.map((v) => -v);
      }
    }
    return best;
  }
  rayShape(m, O, D, dist) {
    if (!this.core || m.lods[0].count < 192 || !m.p) return rayMesh(m, O, D, dist);
    let T2 = this.trees.get(m);
    if (!T2) this.trees.set(m, T2 = new Tree(this.core, trianglesOf(m)));
    const h = T2.ray(O, D, dist);
    if (!h) return null;
    const p = m.p, x = m.i, k = m.lods[0].first + h.id * 3, tri = [0, 1, 2].flatMap((c) => [...p.subarray(x[k + c] * 3, x[k + c] * 3 + 3)]);
    return { t: h.t, n: faceNormal(tri, 0) };
  }
  // Ask both renderers to send everything again (used after the graphics device was lost).
  resend() {
    this.newMeshes = this.meshes.filter(Boolean);
    this.newTextures = this.textures.filter(Boolean);
    this.oldMeshes.length = this.oldTextures.length = 0;
    this.shadowAge++;
    if (this.gi) this.gi.fresh = true;
    for (const e of this.eyes) e.drawn = false;
    this.matLo = 0;
    this.matHi = this.mats.length - 1;
    this.itLo = 0;
    this.itHi = this.items - 1;
    this.touchRange(0, this.ents - 1);
    this.clipSent = 0;
    this.animDirty = true;
    this.partLo = 0;
    this.partHi = this.partMax - 1;
    this.skyDirty = true;
    this.layoutDirty = true;
    this.atlas.uploads = [...this.atlas.sheets];
    this.atlas.version++;
    for (const f of this.fns) f.fresh = true;
    for (const l of this.lists) l.dirty = l.fixedDirty = true;
  }
};
var DEF = {
  flat: false,
  wet: 1,
  values: null,
  water: false,
  color: "#fff",
  alpha: 1,
  rough: 0.55,
  metal: 0,
  glow: null,
  glowPower: 1,
  map: null,
  normalMap: null,
  roughMap: null,
  glowMap: null,
  aoMap: null,
  bump: 1,
  ao: 1,
  cut: 0,
  see: false,
  sides: 1,
  unlit: false,
  toon: 0,
  leaf: 0,
  coat: 0,
  coatRough: 0.08,
  tile: [1, 1],
  offset: [0, 0],
  surface: null,
  shape: null
};
var Material = class {
  constructor(world, id) {
    Object.defineProperties(this, {
      world: { value: world },
      id: { value: id },
      v: { value: { ...DEF } },
      flags: { value: -1, writable: true },
      uses: { value: 0, writable: true },
      names: { value: null, writable: true },
      ghost: { value: null, writable: true },
      auto: { value: false, writable: true },
      eye: { value: null, writable: true },
      texset: { value: null, writable: true },
      hook: { value: 0, writable: true }
    });
  }
  set(p) {
    for (const k in p)
      if (k in DEF) this.v[k] = k === "tile" || k === "offset" ? Array.isArray(p[k]) ? p[k] : [p[k], p[k]] : p[k];
      else if (k !== "name") console.warn(`Tachyon: materials have no "${k}". Try ${Object.keys(DEF).join(", ")}.`);
    this.sync();
    return this;
  }
  sync() {
    const v = this.v, w = this.world, t = [v.map || w.white, v.normalMap || w.flat, v.roughMap || w.white, v.glowMap || w.white, v.aoMap || w.white], tex = t.some((x, i) => x !== (i === 1 ? w.flat : w.white)), maps = t.some((x, i) => i && x !== (i === 1 ? w.flat : w.white)), nk = v.values ? Object.keys(v.values).join() : "";
    if (v.surface !== this._s || v.shape !== this._h || nk !== this._n) {
      this._s = v.surface;
      this._h = v.shape;
      this._n = nk;
      this.hook = v.surface || v.shape ? w.hook(v.surface, v.shape, this) : 0;
      if (!this.hook) this.names = v.values ? Object.keys(v.values).slice(0, 8) : null;
    }
    const see = v.see || v.alpha < 1 || (typeof v.color === "string" || Array.isArray(v.color)) && linear(v.color)[3] < 1, flags = (tex || v.cut > 0 ? TEX : 0) | (v.cut > 0 ? MASK : see ? BLEND : 0) | (v.sides > 1 || v.leaf > 0 ? DOUBLE : 0) | (v.unlit ? UNLIT : 0) | (maps ? MAPS : 0) | (v.water ? WATER2 | BLEND : 0) | (this.hook || +(!maps && !see && !(v.cut > 0) && !v.unlit && !v.water && !v.flat && !v.glow && !v.values && v.rough >= 0.5 && !v.metal && !v.coat && !v.toon && !(v.leaf > 0) && v.ao === 1 && v.wet === 1 && !this.eye)) << 8, set = w.texset(t), moved = this.flags !== -1 && (flags !== this.flags || set !== this.texset);
    this.flags = flags;
    this.texset = set;
    w.writeMaterial(this);
    if (moved) w.rebatch(this);
  }
};
for (const k in DEF)
  Object.defineProperty(Material.prototype, k, {
    get() {
      return this.v[k];
    },
    set(x) {
      this.set({ [k]: x });
    },
    enumerable: true
  });
function normals(p, i) {
  const n = new Float32Array(p.length), m = i ? i.length : p.length / 3;
  for (let k = 0; k < m; k += 3) {
    const a = (i ? i[k] : k) * 3, b = (i ? i[k + 1] : k + 1) * 3, c = (i ? i[k + 2] : k + 2) * 3, x = p[b] - p[a], y = p[b + 1] - p[a + 1], z = p[b + 2] - p[a + 2], u = p[c] - p[a], v = p[c + 1] - p[a + 1], w = p[c + 2] - p[a + 2], q = y * w - z * v, r = z * u - x * w, s = x * v - y * u;
    for (const o of [a, b, c]) {
      n[o] += q;
      n[o + 1] += r;
      n[o + 2] += s;
    }
  }
  for (let k = 0; k < n.length; k += 3) {
    const l = Math.hypot(n[k], n[k + 1], n[k + 2]);
    if (l > 1e-12) {
      n[k] /= l;
      n[k + 1] /= l;
      n[k + 2] /= l;
    } else n[k + 1] = 1;
  }
  return n;
}
function rayBox(o, d, lo, hi, max) {
  let a = 0, b = max, ax = 1, sg = -1;
  for (let k = 0; k < 3; k++) {
    const i = 1 / d[k];
    let t0 = (lo[k] - o[k]) * i, t1 = (hi[k] - o[k]) * i, s = -1;
    if (t0 > t1) {
      [t0, t1] = [t1, t0];
      s = 1;
    }
    if (t0 > a) {
      a = t0;
      ax = k;
      sg = s;
    }
    b = Math.min(b, t1);
    if (a > b) return null;
  }
  const n = [0, 0, 0];
  n[ax] = sg;
  return { t: a, n };
}
function rayMesh(m, o, d, max) {
  const p = m.p, I2 = m.i, L = m.lods[0];
  let best = max, hit = null;
  if (L.count > 3e3 && !rayBox(o, d, m.lo, m.hi, max)) return null;
  for (let k = L.first, z = L.first + L.count; k < z; k += 3) {
    const a = I2[k] * 3, b = I2[k + 1] * 3, c = I2[k + 2] * 3, ex = p[b] - p[a], ey = p[b + 1] - p[a + 1], ez = p[b + 2] - p[a + 2], fx = p[c] - p[a], fy = p[c + 1] - p[a + 1], fz = p[c + 2] - p[a + 2], hx = d[1] * fz - d[2] * fy, hy = d[2] * fx - d[0] * fz, hz = d[0] * fy - d[1] * fx, det = ex * hx + ey * hy + ez * hz;
    if (det > -1e-12 && det < 1e-12) continue;
    const i = 1 / det, sx = o[0] - p[a], sy = o[1] - p[a + 1], sz = o[2] - p[a + 2], u = (sx * hx + sy * hy + sz * hz) * i;
    if (u < 0 || u > 1) continue;
    const qx = sy * ez - sz * ey, qy = sz * ex - sx * ez, qz = sx * ey - sy * ex, v = (d[0] * qx + d[1] * qy + d[2] * qz) * i;
    if (v < 0 || u + v > 1) continue;
    const t = (fx * qx + fy * qy + fz * qz) * i;
    if (t > 1e-5 && t < best) {
      best = t;
      hit = { t, n: [ey * fz - ez * fy, ez * fx - ex * fz, ex * fy - ey * fx] };
    }
  }
  return hit;
}

// src/gpu.js
var VERT = 32;
var INDEX = 16;
var UNI = 64;
var STORE = 128;
var DST = 8;
var SRC = 4;
var IND = 256;
var HDR = "rgba16float";
var EYES = 4;
var V0 = (EYES + 1) * 1024;
var VF = V0 / 4;
var PRE = {
  color: { srcFactor: "one", dstFactor: "one-minus-src-alpha" },
  alpha: { srcFactor: "one", dstFactor: "one-minus-src-alpha" }
};
var ADD = { color: { srcFactor: "one", dstFactor: "one" }, alpha: { srcFactor: "one", dstFactor: "one" } };
var LEAN = { color: PRE.color, alpha: { srcFactor: "zero", dstFactor: "one-minus-src-alpha" } };
var TIMES = { color: { srcFactor: "dst", dstFactor: "zero" }, alpha: { srcFactor: "zero", dstFactor: "one" } };
var roughForMip = (k) => (1.7 - Math.sqrt(Math.max(2.89 - 2.8 * k / 5, 0))) / 1.4;
var GPU = class _GPU {
  static async make(canvas2, set) {
    if (!navigator.gpu) return null;
    const ad = await navigator.gpu.requestAdapter({ powerPreference: set.lowPower ? "low-power" : "high-performance" }).catch(() => null);
    if (!ad) return null;
    const requiredLimits = {};
    for (const k of ["maxStorageBufferBindingSize", "maxBufferSize"]) if (ad.limits[k]) requiredLimits[k] = ad.limits[k];
    const requiredFeatures = ["rg11b10ufloat-renderable"].filter((f) => ad.features.has(f)), dev = await ad.requestDevice({ requiredLimits, requiredFeatures }).catch(() => ad.requestDevice()).catch(() => null);
    if (!dev) return null;
    const ctx2 = canvas2.getContext("webgpu");
    return ctx2 ? new _GPU(canvas2, dev, ctx2, set) : null;
  }
  constructor(canvas2, dev, ctx2, set) {
    this.kind = "WebGPU";
    this.small = navigator.maxTouchPoints > 0;
    this.apple = /iP(hone|ad|od)|Macintosh.*Version\/\d+.*Safari/.test(navigator.userAgent);
    this.packs = dev.features.has("rg11b10ufloat-renderable");
    this.late = 0;
    this.fly = 0;
    const nfo = dev.adapterInfo || {};
    this.chip = [nfo.vendor, nfo.architecture, nfo.description].filter(Boolean).join(" ");
    this.canvas = canvas2;
    this.dev = dev;
    this.ctx = ctx2;
    this.fmt = navigator.gpu.getPreferredCanvasFormat();
    ctx2.configure({ device: dev, format: this.fmt, alphaMode: set.transparent ? "premultiplied" : "opaque" });
    this.B = {};
    this.bindId = 0;
    this.pipes = /* @__PURE__ */ new Map();
    this.view = [];
    this.tex = [];
    this.sets = /* @__PURE__ */ new Map();
    this.stats = { draws: 0 };
    this.lost = false;
    this.lostCall = null;
    dev.lost.then((i) => {
      this.lost = true;
      if (i.reason !== "destroyed") this.lostCall?.(i.message);
    });
    dev.addEventListener?.("uncapturederror", (e) => {
      if ((this.errs = (this.errs || 0) + 1) < 6) console.error("Tachyon graphics error:", e.error.message);
    });
    const L = (...e) => dev.createBindGroupLayout({
      entries: e.map(([binding, visibility, kind, extra]) => ({
        binding,
        visibility,
        ...kind === "u" ? { buffer: {} } : kind === "r" ? { buffer: { type: "read-only-storage" } } : kind === "w" ? { buffer: { type: "storage" } } : kind === "s" ? { sampler: { type: extra || "filtering" } } : { texture: { sampleType: "float", ...extra } }
      }))
    });
    this.L = L;
    this.g0 = L([0, 3, "u"], [1, 1, "u"], [2, 1, "r"], [3, 1, "r"], [4, 3, "r"], [5, 1, "r"]);
    this.g1 = L([0, 2, "s"], ...[1, 2, 3, 4, 5].map((b) => [b, 2, "t"]));
    this.g2 = L(
      [0, 2, "t", { sampleType: "depth", viewDimension: "2d-array" }],
      [1, 2, "s", "comparison"],
      [2, 2, "t", { viewDimension: "cube" }],
      [3, 2, "u"],
      [4, 2, "s"],
      [5, 2, "r"],
      [6, 2, "r"],
      [7, 2, "t", { viewDimension: "3d" }]
    );
    this.g3 = [false, true].map((multisampled) => L([0, 2, "t"], [1, 2, "t", { sampleType: "depth", multisampled }], [2, 2, "t"]));
    const PL = (...g) => dev.createPipelineLayout({ bindGroupLayouts: g });
    this.PL = PL;
    this.mainPL = PL(this.g0, this.g1, this.g2);
    this.depthPL = PL(this.g0, this.g1);
    this.cullL = L([0, 4, "u"], [1, 4, "r"], [2, 4, "r"], [3, 4, "r"], [4, 4, "w"], [5, 4, "w"]);
    this.seenL = L([0, 4, "u"], [1, 4, "r"], [2, 4, "r"], [3, 4, "r"], [4, 4, "w"], [5, 4, "w"], [6, 4, "w"], [8, 4, "w"]);
    this.testL = L(
      [0, 4, "u"],
      [1, 4, "r"],
      [2, 4, "r"],
      [3, 4, "r"],
      [4, 4, "w"],
      [5, 4, "w"],
      [6, 4, "w"],
      [7, 4, "t", { sampleType: "unfilterable-float" }],
      [8, 4, "w"]
    );
    this.fixL = L([0, 4, "u"], [1, 4, "w"]);
    this.fixLo = Infinity;
    this.fixHi = 0;
    this.poseL = L([0, 4, "u"], [1, 4, "r"], [2, 4, "r"], [3, 4, "r"], [4, 4, "w"]);
    this.linear = dev.createSampler({ magFilter: "linear", minFilter: "linear", mipmapFilter: "linear" });
    this.cmp = dev.createSampler({ compare: "less", magFilter: "linear", minFilter: "linear" });
    this.smps = {};
    this.uni = new Float32Array(VF + (9 + EYES) * 128);
    this.B.frame = this.make("frame", this.uni.byteLength, UNI | DST);
    this.B.sky = this.make("sky", 128, UNI | DST);
    this.B.round = this.make("round", 144, UNI | STORE | DST);
    this.cu = { time: this.make("time", 16, UNI | DST) };
    this.fnBuf = /* @__PURE__ */ new Map();
    this.listBuf = /* @__PURE__ */ new Map();
    this.quadN = 0;
    this.atlas = null;
    this.spec = dev.createTexture({ size: [128, 128, 6], format: HDR, usage: 20, mipLevelCount: 6 });
    this.irr = dev.createTexture({ size: [16, 16, 6], format: HDR, usage: 21 });
    this.source = dev.createTexture({ size: [256, 256, 6], format: HDR, usage: 20, mipLevelCount: 8 });
    this.shadowTex = null;
    this.layers = 0;
    this.giT = dev.createTexture({ size: [1, 1, 1], dimension: "3d", format: HDR, usage: 6 });
    this.none = dev.createTexture({ size: [1, 1], format: "rgba8unorm", usage: 6 });
    this.few = new Uint32Array(64);
    this.held_ = 0;
  }
  make(label, size, usage) {
    return this.dev.createBuffer({ label, size: Math.max(16, Math.ceil(size / 4) * 4), usage });
  }
  // Grow-only buffers. A new buffer means the recorded draws are out of date.
  need(name, size, usage, keep) {
    const b = this.B[name];
    if (b && b.size >= size) return false;
    const n = this.make(name, b ? Math.max(size, b.size * 1.5) : size, usage | DST | (keep ? SRC : 0));
    if (b) {
      if (keep) {
        const e = this.dev.createCommandEncoder();
        e.copyBufferToBuffer(b, 0, n, 0, b.size);
        this.dev.queue.submit([e.finish()]);
      }
      b.destroy();
    }
    this.B[name] = n;
    this.bindId++;
    this.lit = null;
    return true;
  }
  bg(layout, ...r) {
    return this.dev.createBindGroup({
      layout,
      entries: r.map(([binding, x]) => ({ binding, resource: x instanceof GPUBuffer ? { buffer: x } : x }))
    });
  }
  module(code, label) {
    return this.dev.createShaderModule({ code, label });
  }
  // ---------- uploads ----------
  sync(W) {
    const q = this.dev.queue, B = this.B;
    W.oldMeshes.length = 0;
    for (const id of W.oldTextures) {
      this.tex[id]?.destroy();
      this.tex[id] = null;
      this.sets.clear();
      this.bindId++;
    }
    W.oldTextures.length = 0;
    if (W.newMeshes.length) {
      W.pools.forEach((p, k) => {
        if (!p.v) return;
        this.need("p" + k, p.v * 12, VERT, true);
        this.need("a" + k, p.v * 16, VERT, true);
        this.need("i" + k, p.i * 4, INDEX, true);
        if (k) this.need("s1", p.v * 8, VERT, true);
      });
      for (const m of W.newMeshes) {
        const k = m.pool;
        q.writeBuffer(B["p" + k], m.base * 12, m.p);
        q.writeBuffer(B["a" + k], m.base * 16, m.attr);
        q.writeBuffer(B["i" + k], m.first * 4, m.i);
        if (k) q.writeBuffer(B.s1, m.base * 8, m.skin);
      }
      W.newMeshes.length = 0;
    }
    if (W.newTextures.length) {
      for (const t of W.newTextures) this.texture(t);
      W.newTextures.length = 0;
    }
    if (this.need("mat", W.matData.byteLength, STORE)) {
      W.matLo = 0;
      W.matHi = W.mats.length - 1;
    }
    if (W.matHi >= W.matLo) {
      q.writeBuffer(B.mat, W.matLo * MW * 4, W.matData, W.matLo * MW, (W.matHi - W.matLo + 1) * MW);
      W.matLo = Infinity;
      W.matHi = -1;
    }
    if (this.need("xf", W.cap * 32, STORE)) W.touchRange(0, W.ents - 1);
    W.flushEntities((a, n) => {
      q.writeBuffer(B.xf, a * 32, W.xf, a * 8, n * 8);
      if (a < this.fixLo) this.fixLo = a;
      if (a + n > this.fixHi) this.fixHi = a + n;
    });
    if (this.need("it", W.icap * 32, STORE)) {
      W.itLo = 0;
      W.itHi = W.items - 1;
    }
    if (W.itHi >= W.itLo) {
      q.writeBuffer(B.it, W.itLo * 32, W.it, W.itLo * 8, (W.itHi - W.itLo + 1) * 8);
      W.itLo = Infinity;
      W.itHi = -1;
    }
    if (this.need("clip", Math.max(64, W.clips.byteLength), STORE)) W.clipSent = 0;
    if (W.clipLen > W.clipSent) {
      q.writeBuffer(B.clip, W.clipSent * 4, W.clips, W.clipSent, W.clipLen - W.clipSent);
      W.clipSent = W.clipLen;
    }
    if (this.need("pal", Math.max(1, W.joints) * 48, STORE)) W.animDirty = true;
    if (W.animDirty) this.syncAnims(W);
    for (const [at, data] of W.poses) q.writeBuffer(B.pal, at * 48, data);
    this.need("light", W.lightData.byteLength, STORE);
    this.need("cell", W.cells.byteLength, STORE);
    if (W.lightCount) {
      q.writeBuffer(B.light, 0, W.lightData, 0, W.lightCount * 16);
      if (W.clustered) q.writeBuffer(B.cell, 0, W.cells);
    }
    if (W.layoutDirty) W.layout();
    if (W.gi?.fresh) {
      const G = W.gi, [x, y, z] = G.n;
      if (this.giKey !== G.n.join()) {
        this.giKey = G.n.join();
        this.giT.destroy();
        this.giT = this.dev.createTexture({ size: [x, y, z * 6], dimension: "3d", format: HDR, usage: 6 });
        this.lit = null;
        this.bindId++;
      }
      q.writeTexture({ texture: this.giT }, G.half.v, { bytesPerRow: x * 8, rowsPerImage: y }, [x, y, z * 6]);
      G.fresh = false;
    }
  }
  syncAnims(W) {
    const list = W.anims.filter((a) => a && !a.cpu);
    let jobs = 0;
    for (const a of list) jobs += a.joints;
    const A = new ArrayBuffer(Math.max(1, list.length) * 64), u = new Uint32Array(A), f = new Float32Array(A), J = new Uint32Array(Math.max(1, jobs) * 2);
    let n = 0;
    list.forEach((a, i) => {
      const k = i * 16, c = a.clip, o = a.from;
      u[k] = c.at;
      u[k + 1] = c.frames;
      u[k + 2] = a.at;
      u[k + 3] = a.joints;
      f[k + 4] = a.start;
      f[k + 5] = c.fps * a.speed;
      f[k + 6] = a.loop ? 1 : 0;
      f[k + 7] = a.fadeStart;
      if (o) {
        u[k + 8] = o.clip.at;
        u[k + 9] = o.clip.frames;
        f[k + 12] = o.start;
        f[k + 13] = o.clip.fps * o.speed;
        f[k + 14] = o.loop ? 1 : 0;
      }
      f[k + 15] = o ? a.fade : 0;
      for (let j = 0; j < a.joints; j++) {
        J[n++] = i;
        J[n++] = j;
      }
    });
    this.need("anim", A.byteLength, STORE);
    this.need("jobs", J.byteLength, STORE);
    this.dev.queue.writeBuffer(this.B.anim, 0, A);
    this.dev.queue.writeBuffer(this.B.jobs, 0, J);
    this.jobs = jobs;
    W.animDirty = false;
  }
  texture(t) {
    const d = this.dev, s = t.source, w = t.w, h = t.h, old = this.tex[t.id];
    if (!s && t.again) return t.again();
    if (!s || !w) return;
    if (old && old.width === w && old.height === h && !s.data) {
      d.queue.copyExternalImageToTexture({ source: s }, { texture: old }, [w, h]);
      if (old.mipLevelCount > 1) this.mips(old, old.format, old.mipLevelCount);
      return;
    }
    const mipLevelCount = t.mips ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1, format = t.srgb ? "rgba8unorm-srgb" : "rgba8unorm", x = d.createTexture({ size: [w, h], format, usage: 22, mipLevelCount });
    if (s.data) d.queue.writeTexture({ texture: x }, s.data, { bytesPerRow: w * 4 }, [w, h]);
    else d.queue.copyExternalImageToTexture({ source: s }, { texture: x }, [w, h]);
    if (mipLevelCount > 1) this.mips(x, format, mipLevelCount);
    old?.destroy();
    this.tex[t.id] = x;
    this.sets.clear();
    this.bindId++;
    if (t.again && s.close) {
      s.close();
      t.source = null;
    }
  }
  mips(tex, format, n, layer = 0, enc) {
    const p = this.cached("mip" + format, () => {
      const m = this.module(MIPS);
      return this.dev.createRenderPipeline({ layout: "auto", vertex: { module: m }, fragment: { module: m, targets: [{ format }] } });
    }), e = enc || this.dev.createCommandEncoder(), v = (k) => tex.createView({ dimension: "2d", baseMipLevel: k, mipLevelCount: 1, baseArrayLayer: layer, arrayLayerCount: 1 });
    for (let k = 1; k < n; k++) {
      const r = e.beginRenderPass({ colorAttachments: [{ view: v(k), loadOp: "clear", storeOp: "store" }] });
      r.setPipeline(p);
      r.setBindGroup(0, this.bg(p.getBindGroupLayout(0), [0, v(k - 1)], [1, this.linear]));
      r.draw(3);
      r.end();
    }
    if (!enc) this.dev.queue.submit([e.finish()]);
  }
  cached(k, f) {
    let p = this.pipes.get(k);
    if (!p) this.pipes.set(k, p = f());
    return p;
  }
  set(s, W) {
    let b = this.sets.get(s.id);
    if (b) return b;
    const t = s.list[0], k = t.wrap + t.pixel, sm = this.smps[k] ||= this.dev.createSampler({
      addressModeU: t.wrap === "clamp" ? "clamp-to-edge" : t.wrap === "mirror" ? "mirror-repeat" : "repeat",
      addressModeV: t.wrap === "clamp" ? "clamp-to-edge" : t.wrap === "mirror" ? "mirror-repeat" : "repeat",
      magFilter: t.pixel ? "nearest" : "linear",
      minFilter: t.pixel ? "nearest" : "linear",
      mipmapFilter: t.pixel ? "nearest" : "linear",
      maxAnisotropy: t.pixel ? 1 : 8
    });
    b = this.bg(
      this.g1,
      [0, sm],
      ...s.list.map((x, i) => [
        i + 1,
        ((x.eye ? x.eye.gpu?.t : this.tex[x.id]) || this.tex[i === 1 ? W.flat.id : W.white.id]).createView()
      ])
    );
    this.sets.set(s.id, b);
    return b;
  }
  // ---------- pipelines ----------
  // what: 0 the picture, 1 shadows, 2 finding out what is hidden, 3 another camera, 4 a mirror, 5 the mask for lines round things
  pipe(W, flags, what = 0, later, half2) {
    if (flags >> 8 === 1 && W.wet > 0 && (what === 0 || what > 2 && what < 5)) {
      const p = this.pipe(W, flags & 255, what, true, half2);
      if (p) return p;
    }
    const key = "mdoxyz"[what] + flags + (half2 ? "b" : ""), had = this.pipes.get(key);
    if (had !== void 0) return had;
    const h = W.hooks[flags >> 8], hooks = h ? { surface: h.surface?.wgsl, shape: h.shape?.wgsl } : {}, depth = what === 1 || what === 2 || what === 5, eye = what === 3 || what === 4, lean = this.lean || eye, wet = flags & WATER2, ms = eye ? 4 : this.msaa;
    const D = {
      SKIN: flags & SKIN,
      TEX: flags & TEX,
      MAPS: flags & MAPS,
      MASK: flags & MASK,
      BLEND: flags & BLEND && !wet,
      UNLIT: flags & UNLIT,
      WATER: wet,
      MS: this.msaa > 1,
      SURFACE: h?.surface,
      SHAPE: h?.shape,
      FOG: true,
      DIRECT: !this.post || lean,
      LEAN: this.post && lean || eye,
      PACKED: this.packed && !eye,
      FAST: !this.fine,
      GI: this.gi,
      EYE: eye,
      CLIP: what === 4,
      MATTE: h?.matte,
      HALF: half2
    };
    if (h && depth && !h.shape) {
      const p = this.pipe(W, flags & 255, what, false, half2);
      this.pipes.set(key, p);
      return p;
    }
    const code = depth ? depthWGSL(D, hooks) + (what === 5 ? "\n@fragment fn one() -> @location(0) vec4f { return vec4f(1.0); }" : "") : sceneWGSL(D, hooks), module = this.module(code, depth ? "depth" : "scene"), A = (shaderLocation, format, offset = 0) => ({ shaderLocation, format, offset });
    const buffers = [
      { arrayStride: 12, attributes: [A(0, "float32x3")] },
      { arrayStride: 16, attributes: [A(1, "snorm16x2"), A(2, "float32x2", 4), A(3, "unorm8x4", 12)] },
      flags & SKIN ? { arrayStride: 8, attributes: [A(4, "uint8x4"), A(5, "unorm8x4", 4)] } : null,
      { arrayStride: 4, stepMode: "instance", attributes: [A(6, "uint32")] }
    ], primitive = { cullMode: flags & DOUBLE || what === 5 ? "none" : "back" }, vertex = { module, entryPoint: "vs", buffers };
    const desc = what === 5 ? {
      layout: this.depthPL,
      vertex,
      fragment: { module, entryPoint: "one", targets: [{ format: "r8unorm" }] },
      primitive,
      multisample: { count: 4 }
    } : depth ? {
      layout: this.depthPL,
      vertex,
      fragment: flags & MASK ? { module, entryPoint: "fs", targets: [] } : void 0,
      primitive,
      depthStencil: what === 2 ? { format: "depth32float", depthWriteEnabled: true, depthCompare: "greater" } : { format: "depth32float", depthWriteEnabled: true, depthCompare: "less", depthBias: 1, depthBiasSlopeScale: 1.6 }
    } : {
      layout: wet ? this.wetPL ||= this.PL(this.g0, this.g1, this.g2, this.g3[+(this.msaa > 1)]) : this.mainPL,
      vertex,
      fragment: {
        module,
        entryPoint: "fs",
        targets: [
          {
            format: eye ? "rgba8unorm" : this.target,
            blend: D.BLEND ? D.LEAN ? LEAN : PRE : void 0,
            writeMask: D.LEAN && flags & MASK ? 7 : 15
          }
        ]
      },
      primitive,
      depthStencil: { format: "depth32float", depthWriteEnabled: !D.BLEND, depthCompare: wet ? "greater-equal" : "greater" },
      multisample: { count: ms, alphaToCoverageEnabled: !!(flags & MASK) && ms > 1 }
    };
    if (h ? h.matte : !later) {
      const p = this.dev.createRenderPipeline(desc);
      this.pipes.set(key, p);
      return p;
    }
    const cfg = this.cfg;
    this.pipes.set(key, null);
    this.busy = (this.busy || 0) + 1;
    this.dev.createRenderPipelineAsync(desc).then((p) => {
      if (cfg === this.cfg) {
        this.pipes.set(key, p);
        this.bindId++;
        W.shadowAge++;
        this.wake?.();
      }
    }).catch(async (e) => {
      if (cfg === this.cfg) {
        this.pipes.set(key, this.pipe(W, flags & 255, what));
        this.bindId++;
        this.wake?.();
      }
      const m = await module.getCompilationInfo?.().catch(() => null), x = m?.messages.find((q) => q.type === "error");
      console.error(
        "Tachyon: a custom material could not be built, so it has its plain look.",
        x ? x.message + "\n" + code.split("\n").slice(Math.max(0, x.lineNum - 1), x.lineNum).join("\n").slice(0, 400) : e.message
      );
    }).finally(() => {
      this.busy--;
    });
    return null;
  }
  simple(key, code, o) {
    return this.cached(key, () => {
      const module = this.module(code(), key);
      return this.dev.createRenderPipeline({
        layout: "auto",
        vertex: { module, entryPoint: o.vs || "vs", buffers: o.buffers || [] },
        fragment: { module, entryPoint: o.fs || "fs", targets: [{ format: o.format, blend: o.blend }] },
        primitive: { topology: "triangle-list" },
        depthStencil: o.depth && { format: "depth32float", depthWriteEnabled: false, depthCompare: o.depth },
        multisample: { count: o.count || 1 }
      });
    });
  }
  // ---------- recorded draws ----------
  prepare(W) {
    const d = this.dev, q = d.queue, B = this.B, eyes2 = W.eyes.filter((e) => e.live).slice(0, EYES), count = this.count = W.viewCount + eyes2.length;
    this.eyes = eyes2;
    if (this.layoutId !== W.layoutId || this.argViews < count) {
      const args = this.args = new Uint32Array(Math.max(1, W.draws) * 5);
      for (const b of W.order) {
        const m = b.mesh;
        m.lods.forEach((l, i) => args.set([b.half ? 18 : l.count, 0, m.first + l.first, m.base, 0], (b.draw + i) * 5));
      }
      this.need("batch", W.info.byteLength, STORE);
      q.writeBuffer(B.batch, 0, W.info);
      const vn = this.argViews = Math.max(count, this.argViews || 1), slot = this.argSlot = Math.ceil(args.byteLength / 256) * 256, all = new Uint32Array(slot * (vn + 1) / 4);
      for (let i = 0; i <= vn; i++) all.set(args, i * slot / 4);
      this.need("args0", all.byteLength, SRC);
      this.need("args", all.byteLength, IND | STORE);
      q.writeBuffer(B.args0, 0, all);
      this.layoutId = W.layoutId;
      for (const V4 of this.view) if (V4) V4.lay = -1;
      if (this.occ) this.occ.id = -1;
    }
    for (let i = 0; i < count; i++) {
      const e = i < W.viewCount ? null : eyes2[i - W.viewCount], what = e ? e.mirror ? 4 : 3 : i ? 1 : 0;
      let V4 = this.view[i] ||= {};
      if (V4.what !== what) {
        V4.id = -1;
        V4.what = what;
      }
      V4.skip = !e && i > 0 && W.views[i].skip;
      if (V4.id === this.bindId && V4.lay === W.layoutId) continue;
      const at = V0 + i * 512, slot = this.argSlot;
      V4.argAt = i * slot;
      if (!V4.vis || V4.vis.size < W.visSize * 4) {
        V4.vis?.destroy();
        V4.vis = this.make("vis", Math.max(1, W.visSize) * 4, VERT | STORE);
      }
      V4.cull = this.bg(
        this.cullL,
        [0, { buffer: B.frame, offset: at, size: 336 }],
        [1, B.xf],
        [2, B.it],
        [3, B.batch],
        [4, { buffer: B.args, offset: V4.argAt, size: this.args.byteLength }],
        [5, V4.vis]
      );
      V4.data = this.bg(
        this.g0,
        [0, { buffer: B.frame, offset: e ? (i - W.viewCount + 1) * 1024 : 0, size: FRAME_FLOATS * 4 }],
        [1, { buffer: B.frame, offset: at + 256, size: 96 }],
        [2, B.xf],
        [3, B.it],
        [4, B.mat],
        [5, B.pal]
      );
      const n = d.createRenderBundleEncoder(
        what === 1 ? { colorFormats: [], depthStencilFormat: "depth32float" } : { colorFormats: [what ? "rgba8unorm" : this.target], depthStencilFormat: "depth32float", sampleCount: what ? 4 : this.msaa }
      );
      this.scene(n, V4, what === 1);
      let p, t, pool;
      for (const b of W.order) {
        if (b.blend) continue;
        const m = b.mesh, P = this.pipe(W, b.flags, what, false, b.half);
        if (!P) continue;
        if (P !== p) n.setPipeline(p = P);
        if (b.texset !== t) n.setBindGroup(1, this.set(t = b.texset, W));
        if (m.pool !== pool) this.geometry(n, pool = m.pool);
        m.lods.forEach((l, k) => {
          n.setVertexBuffer(3, V4.vis, (b.first + k * b.cap) * 4, b.cap * 4);
          n.drawIndexedIndirect(B.args, V4.argAt + (b.draw + k) * 20);
        });
      }
      V4.bundle = n.finish();
      V4.id = this.bindId;
      V4.lay = W.layoutId;
    }
  }
  // ---------- skipping what is hidden ----------
  // Big scenes only: draw what was visible last time into a small depth picture, then ask it which things are covered. If little is covered, it switches itself off for a while.
  hiding(W, w, h) {
    const S3 = W.set, B = this.B, d = this.dev, O = this.occ ||= { id: -1, off: 0, n: 0 };
    if (S3.occlusion === false || W.items < (S3.occlusionMin ?? 1500) || W.camera.ortho || --O.off > 0) return null;
    if (O.fw !== w || O.fh !== h) {
      const pot = (v) => 2 ** Math.max(3, Math.min(10, Math.floor(Math.log2(v / 2))));
      O.fw = w;
      O.fh = h;
      O.pw = pot(w);
      O.ph = pot(h);
    }
    const pw = O.pw, ph = O.ph;
    if (O.w !== pw || O.h !== ph) {
      O.depth?.destroy();
      O.hzb?.destroy();
      O.w = pw;
      O.h = ph;
      O.id = -1;
      O.depth = d.createTexture({ size: [pw, ph], format: "depth32float", usage: 20 });
      O.dv = O.depth.createView();
      const n = O.levels = Math.log2(Math.max(pw, ph));
      O.hzb = d.createTexture({ size: [pw / 2, ph / 2], format: "r32float", mipLevelCount: n, usage: 12 });
      O.all = O.hzb.createView();
      const mip = (k) => O.hzb.createView({ baseMipLevel: k, mipLevelCount: 1 });
      O.steps = [];
      for (let k = 0; k < n; k += 4) {
        const c = Math.min(4, n - k), p = this.cached(
          "hzb" + !k + c,
          () => d.createComputePipeline({ layout: "auto", compute: { module: this.module(hzbWGSL(!k, c), "hzb") } })
        );
        O.steps.push([
          p,
          this.bg(p.getBindGroupLayout(0), [0, k ? mip(k - 1) : O.dv], ...Array.from({ length: c }, (_, j) => [j + 1, mip(k + j)])),
          Math.ceil(Math.max(1, pw >> k + 1) / 8),
          Math.ceil(Math.max(1, ph >> k + 1) / 8)
        ]);
      }
    }
    this.need("seen", W.icap * 4, STORE);
    if (!B.stat) {
      this.need("stat", 16, STORE | SRC);
      O.back = d.createBuffer({ size: 16, usage: 9 });
    }
    if (O.id !== this.bindId) {
      O.id = this.bindId;
      const slot = this.argSlot, at = O.at = this.argViews * slot, u = [0, { buffer: B.frame, offset: V0, size: 336 }], base2 = [
        [1, B.xf],
        [2, B.it],
        [3, B.batch]
      ];
      if (!O.vis || O.vis.size < W.visSize * 4) {
        O.vis?.destroy();
        O.vis = this.make("vis", Math.max(1, W.visSize) * 4, VERT | STORE);
      }
      O.a = this.bg(
        this.seenL,
        u,
        ...base2,
        [4, { buffer: B.args, offset: at, size: this.args.byteLength }],
        [5, O.vis],
        [6, B.seen],
        [8, B.stat]
      );
      O.b = this.bg(
        this.testL,
        u,
        ...base2,
        [4, { buffer: B.args, offset: 0, size: this.args.byteLength }],
        [5, this.view[0].vis],
        [6, B.seen],
        [7, O.all],
        [8, B.stat]
      );
      const e = d.createRenderBundleEncoder({ colorFormats: [], depthStencilFormat: "depth32float" });
      e.setBindGroup(0, this.view[0].data);
      let p, t, pool;
      for (const b of W.order) {
        if (b.blend || b.flags & MASK || W.hooks[b.flags >> 8]?.shape) continue;
        const m = b.mesh, P = this.pipe(W, b.flags & 255, 2, false, b.half);
        if (P !== p) e.setPipeline(p = P);
        if (b.texset !== t) e.setBindGroup(1, this.set(t = b.texset, W));
        if (m.pool !== pool) this.geometry(e, pool = m.pool);
        m.lods.forEach((l, k) => {
          e.setVertexBuffer(3, O.vis, (b.first + k * b.cap) * 4, b.cap * 4);
          e.drawIndexedIndirect(B.args, at + (b.draw + k) * 20);
        });
      }
      O.bundle = e.finish();
    }
    const U = this.uni;
    U[VF + 80] = W.camera.near;
    U[VF + 81] = pw / 2;
    U[VF + 82] = ph / 2;
    U[VF + 83] = O.levels;
    return O;
  }
  // Is it worth it? Compare what was skipped with the extra drawing it took. If it doesn't pay, stop and try again later, waiting longer each time.
  // The first two frames don't count, because nothing has been seen yet.
  gain(O, enc) {
    if (++O.n === 3) this.dev.queue.writeBuffer(this.B.stat, 0, new Uint32Array(4));
    if (O.busy || O.n !== 6 && O.n % 40) return null;
    O.busy = true;
    enc.copyBufferToBuffer(this.B.stat, 0, O.back, 0, 16);
    return () => O.back.mapAsync(1).then(() => {
      const [all, gone, first] = new Uint32Array(O.back.getMappedRange());
      O.back.unmap();
      this.dev.queue.writeBuffer(this.B.stat, 0, new Uint32Array(4));
      O.busy = false;
      if (!all) return;
      O.saved = (gone - first * 0.55) / all;
      if (O.saved < 0.1) {
        O.wait = Math.min((O.wait || 60) * 2, 1200);
        O.off = O.wait;
        O.n = 0;
      } else O.wait = 60;
    }).catch(() => {
      O.busy = false;
    });
  }
  scene(e, V4, depth) {
    e.setBindGroup(0, V4.data);
    if (!depth)
      e.setBindGroup(
        2,
        this.lit ||= this.bg(
          this.g2,
          [0, this.shadowTex.createView({ dimension: "2d-array" })],
          [1, this.cmp],
          [2, this.spec.createView({ dimension: "cube" })],
          [3, this.B.round],
          [4, this.linear],
          [5, this.B.light],
          [6, this.B.cell],
          [7, this.giT.createView()]
        )
      );
  }
  geometry(e, k) {
    const B = this.B;
    e.setVertexBuffer(0, B["p" + k]);
    e.setVertexBuffer(1, B["a" + k]);
    if (k) e.setVertexBuffer(2, B.s1);
    e.setIndexBuffer(B["i" + k], "uint32");
  }
  shadowMaps(W) {
    const S3 = W.set, on = Math.max(W.layers, 1), size = S3.shadows ? S3.shadowSize : 1;
    if (this.shadowTex && this.shadowSize === size && this.layers >= on) return false;
    this.shadowTex?.destroy();
    this.layers = Math.max(on, S3.shadows ? S3.cascades : 1);
    this.shadowSize = size;
    this.shadowTex = this.dev.createTexture({ size: [size, size, this.layers], format: "depth32float", usage: 20 });
    this.shadowV = Array.from(
      { length: this.layers },
      (_, i) => this.shadowTex.createView({ dimension: "2d", baseArrayLayer: i, arrayLayerCount: 1 })
    );
    this.lit = null;
    this.bindId++;
    W.shadowAge++;
    return true;
  }
  size(w, h, W) {
    const key = [w, h, this.ao, this.airy, this.wet, this.mode].join();
    if (this.sized === key) return;
    this.sized = key;
    const d = this.dev;
    this.tx?.forEach((t) => t.destroy());
    this.tx = [];
    this.held_ = 0;
    const T2 = (size, format, usage = 20, sampleCount = 1, mipLevelCount = 1) => {
      const t = d.createTexture({ size, format, usage, sampleCount, mipLevelCount });
      this.tx.push(t);
      this.held_ += size[0] * size[1] * sampleCount * ({ [HDR]: 8, r8unorm: 1 }[format] || 4) * (mipLevelCount > 1 ? 1.33 : 1);
      return t;
    };
    const read = this.ao || this.airy || this.wet;
    this.depthT = T2([w, h], "depth32float", (read ? 20 : 16) | (this.wet ? 1 : 0), this.msaa);
    this.depthV = this.depthT.createView();
    this.depthR = read ? this.depthT.createView({ aspect: "depth-only" }) : null;
    this.msV = this.msaa > 1 ? T2([w, h], this.target, 16, this.msaa).createView() : null;
    this.postBG = {};
    this.wetBG = /* @__PURE__ */ new Map();
    this.seeT = this.maskV = null;
    if (this.wet) {
      this.seeT = T2([w, h], this.target, 6);
      this.deepT = T2([w, h], "depth32float", 22, this.msaa);
    }
    if (!this.post) return;
    this.hdrT = T2([w, h], this.target, 21);
    this.hdrV = this.hdrT.createView();
    const bw = Math.max(1, w >> 1), bh = Math.max(1, h >> 1), n = this.levels = Math.max(1, Math.min(6, Math.floor(Math.log2(Math.min(bw, bh))) - 1)), G = this.glowF = this.packs ? "rg11b10ufloat" : HDR, b = T2([bw, bh], G, 20, 1, n);
    this.bloomV = Array.from({ length: n }, (_, k) => b.createView({ baseMipLevel: k, mipLevelCount: 1 }));
    this.midV = T2([w, h], "rgba8unorm").createView();
    if (this.ao) {
      this.aoV = [0, 1].map(() => T2([bw, bh], "r8unorm").createView());
      this.aoSize = [bw, bh];
    }
    if (this.airy) this.airV = [0, 1].map(() => T2([Math.max(1, w >> 2), Math.max(1, h >> 2)], HDR).createView());
    this.full_ = [w, h];
  }
  // ---------- light from the sky ----------
  bake(W) {
    const d = this.dev, p = this.cached("bake", () => {
      const m = this.module(bakeWGSL()), L = this.L([0, 2, "u"], [1, 2, "u"], [2, 2, "t", { viewDimension: "cube" }], [3, 2, "s"], [4, 2, "t"]);
      this.bakeL = L;
      return d.createRenderPipeline({ layout: this.PL(L), vertex: { module: m }, fragment: { module: m, targets: [{ format: HDR }] } });
    }), e = d.createCommandEncoder(), K = 6 * 256 * 256 / (4 * Math.PI);
    if (!this.dot) {
      this.dot = d.createTexture({ size: [1, 1, 6], format: HDR, usage: 20 });
      this.dotV = this.dot.createView({ dimension: "cube" });
    }
    const img = W.skyImage;
    let flat = this.tex[W.white.id];
    if (img) {
      if (this.skyFor !== img) {
        this.skyTex?.destroy();
        this.skyTex = d.createTexture({ size: [img.width, img.height], format: HDR, usage: 22 });
        if (img.half) d.queue.writeTexture({ texture: this.skyTex }, img.half, { bytesPerRow: img.width * 8 }, [img.width, img.height]);
        else d.queue.copyExternalImageToTexture({ source: img }, { texture: this.skyTex }, [img.width, img.height]);
        this.skyFor = img;
      }
      flat = this.skyTex;
    }
    const jobs = [];
    for (let f = 0; f < 6; f++) jobs.push([this.source, 0, [f, 0, 0, img ? 1 : 0], this.dotV]);
    for (let k = 1; k < 8; k++) for (let f = 0; f < 6; f++) jobs.push([this.source, k, [f, 0, 2 / (256 >> k - 1), 4], k - 1]);
    for (let k = 0; k < 6; k++) for (let f = 0; f < 6; f++) jobs.push([this.spec, k, [f, Math.max(roughForMip(k), 0.03), K, 2], "all"]);
    for (let f = 0; f < 6; f++) jobs.push([this.irr, 0, [f, 0, K, 3], "all"]);
    const U = new Float32Array(jobs.length * 64);
    jobs.forEach((j, i) => U.set(j[2], i * 64));
    this.bakeU ||= this.make("bake", U.byteLength, UNI | DST);
    d.queue.writeBuffer(this.bakeU, 0, U);
    d.queue.writeBuffer(this.B.sky, 0, W.skyData);
    const all = this.source.createView({ dimension: "cube" });
    jobs.forEach(([t, mip, b, s], i) => {
      const src = s === "all" ? all : typeof s === "number" ? this.source.createView({ dimension: "cube", baseMipLevel: s, mipLevelCount: 1 }) : s, r = e.beginRenderPass({
        colorAttachments: [
          {
            view: t.createView({ dimension: "2d", baseMipLevel: mip, mipLevelCount: 1, baseArrayLayer: b[0], arrayLayerCount: 1 }),
            loadOp: "clear",
            storeOp: "store"
          }
        ]
      });
      r.setPipeline(p);
      r.setBindGroup(
        0,
        d.createBindGroup({
          layout: this.bakeL,
          entries: [
            { binding: 0, resource: { buffer: this.bakeU, offset: i * 256, size: 16 } },
            { binding: 1, resource: { buffer: this.B.sky } },
            { binding: 2, resource: src },
            { binding: 3, resource: this.linear },
            { binding: 4, resource: flat.createView() }
          ]
        })
      );
      r.draw(3);
      r.end();
    });
    const q = this.cached("nine", () => d.createComputePipeline({ layout: "auto", compute: { module: this.module(NINE(), "nine") } })), c = e.beginComputePass();
    c.setPipeline(q);
    c.setBindGroup(
      0,
      this.bg(q.getBindGroupLayout(0), [0, this.irr.createView({ dimension: "cube" })], [1, this.linear], [2, this.B.round])
    );
    c.dispatchWorkgroups(1);
    c.end();
    d.queue.submit([e.finish()]);
    W.skyDirty = false;
    this.skyBG = null;
    this.domeAt = -1;
    W.skySeen = null;
  }
  // The colour of the sky from six sides, read back once, for the light that bounces (see light.js)
  skyColors(done) {
    const d = this.dev, b = d.createBuffer({ size: 256 * 16 * 6, usage: 9 }), e = d.createCommandEncoder();
    e.copyTextureToBuffer({ texture: this.irr }, { buffer: b, bytesPerRow: 256, rowsPerImage: 16 }, [16, 16, 6]);
    d.queue.submit([e.finish()]);
    b.mapAsync(1).then(() => {
      const u = new Uint16Array(b.getMappedRange()), f = (h) => {
        const x = h >> 10 & 31, m = h & 1023;
        return (h & 32768 ? -1 : 1) * (x ? 2 ** (x - 15) * (1 + m / 1024) : m * 2 ** -24);
      }, o = new Float32Array(18);
      for (let k = 0; k < 6; k++) for (let c = 0; c < 3; c++) o[k * 3 + c] = f(u[(k * 16 + 8) * 128 + 8 * 4 + c]);
      b.unmap();
      b.destroy();
      done(o);
    }).catch(() => {
    });
  }
  // The clouds: a picture of the whole sky dome. One small tile of it is painted again with every picture, so they drift and change for free.
  clouds(W, enc) {
    const d = this.dev, n = 1024;
    if (!this.dome) {
      this.dome = d.createTexture({ size: [n, n], format: "rgba8unorm", usage: 20 });
      this.domeV = this.dome.createView();
      this.domeAt = -1;
      this.skyBG = null;
    }
    if (!(W.skyData[20] > 0) || W.skyImage) return;
    const all = this.domeAt < 0, k = all ? 0 : this.domeAt, t = n / 8;
    if (!all && !W.skyData[22]) return;
    this.domeAt = (k + 1) % 64;
    const p = this.cached("dome", () => {
      const m = this.module(bakeWGSL());
      return d.createRenderPipeline({
        layout: this.PL(this.bakeL),
        vertex: { module: m },
        fragment: { module: m, targets: [{ format: "rgba8unorm" }] }
      });
    });
    this.domeU ||= this.make("dome", 16, UNI | DST);
    d.queue.writeBuffer(this.domeU, 0, new Float32Array([0, W.time, 0, 5]));
    this.domeBG ||= this.bg(this.bakeL, [0, this.domeU], [1, this.B.sky], [2, this.dotV], [3, this.linear], [4, this.none.createView()]);
    const r = enc.beginRenderPass({ colorAttachments: [{ view: this.domeV, loadOp: all ? "clear" : "load", storeOp: "store" }] });
    r.setPipeline(p);
    r.setBindGroup(0, this.domeBG);
    if (!all) r.setScissorRect((k & 7) * t, (k >> 3) * t, t, t);
    r.draw(3);
    r.end();
  }
  // ---------- a frame ----------
  frame(W, w, h) {
    if (this.lost) return;
    const d = this.dev, q = d.queue, S3 = W.set, L = W.look, three = W.items > 0 || W.force3D, flat = W.camera.ortho;
    this.post = !!S3.post;
    this.msaa = S3.msaa > 1 ? 4 : 1;
    this.lean = this.post && S3.hdr === false;
    this.packed = this.post && !this.lean && this.packs;
    this.ao = this.post && !!S3.ao && L.ao > 0 && !flat;
    this.airy = this.post && !!W.air && !flat;
    this.fine = S3.softShadows !== false;
    this.gi = !!W.gi;
    const mode = [this.post, this.lean, this.msaa, this.fine, this.gi].join();
    if (this.wasWet !== W.wet > 0) {
      this.wasWet = W.wet > 0;
      this.bindId++;
    }
    if (mode !== this.mode) {
      this.mode = this.cfg = mode;
      this.target = !this.post ? this.fmt : this.lean ? "rgba8unorm" : this.packed ? "rg11b10ufloat" : HDR;
      this.pipes.clear();
      this.sized = "";
      this.bindId++;
      this.skyBG = this.partBG = this.lineBG = null;
      this.splatBG = null;
    }
    if (this.apple && three && W.tick && W.tick % 1800 === 0) {
      this.sized = "";
      this.shadowSize = 0;
    }
    const k = this.post ? S3.scale || 1 : 1, rw = Math.max(2, Math.round(w * k)), rh = Math.max(2, Math.round(h * k));
    let occ = null, peek = null;
    const screen2 = this.ctx.getCurrentTexture().createView();
    for (const f of W.fns) if (f.on && !f.wgsl) f.run(W);
    if (three) {
      W.setup(rw, rh, false);
      if (W.sortBlend().length) {
        let n = 0;
        for (const r of W.blendRuns) n += r.n;
        this.need("blend", n * 4, VERT);
        q.writeBuffer(this.B.blend, 0, W.blendIds, 0, n);
      }
      this.wet = W.blendRuns.some((r) => r.b.flags & WATER2);
      if (this.shadowMaps(W)) W.setup(rw, rh, false);
      this.sync(W);
      if (W.skyDirty) this.bake(W);
      this.size(rw, rh, W);
      this.prepare(W);
      occ = this.hiding(W, rw, rh);
      const U = this.uni;
      U.set(W.frame, 0);
      this.eyes.forEach((e, i) => U.set(e.frame, (i + 1) * 256));
      for (let i = 0; i < this.count; i++) {
        const v = i < W.viewCount ? W.views[i] : this.eyes[i - W.viewCount].view;
        U.set(v.data, VF + i * 128);
        U.set(v.vp, VF + i * 128 + 64);
        U.set(v.eye, VF + i * 128 + 84);
      }
      q.writeBuffer(this.B.frame, 0, U, 0, VF + this.count * 128);
    } else {
      this.count = 0;
      if (W.newTextures.length) {
        for (const t of W.newTextures) this.texture(t);
        W.newTextures.length = 0;
      }
    }
    this.lists(W, w, h);
    {
      let n = Math.max(W.partMax, W.lineCount);
      for (const l of W.lists) if (l.n > n) n = l.n;
      this.quads(n);
    }
    const enc = d.createCommandEncoder();
    this.compute(enc, W, three, occ);
    if (occ) peek = this.gain(occ, enc);
    if (three) {
      if (S3.sky || W.force3D) this.clouds(W, enc);
      for (let i = 1; i < W.viewCount; i++) {
        if (this.view[i].skip) continue;
        const r = enc.beginRenderPass({
          colorAttachments: [],
          depthStencilAttachment: { view: this.shadowV[W.views[i].layer], depthClearValue: 1, depthLoadOp: "clear", depthStoreOp: "store" }
        });
        r.executeBundles([this.view[i].bundle]);
        r.end();
      }
      this.eyes.forEach((e, i) => this.eye(enc, W, e, this.view[W.viewCount + i], i + 1));
      const out = this.post ? this.hdrV : screen2, c0 = W.background || W.fog.color, c = this.lean ? shown(W, c0) : c0, read = this.depthR, more2 = this.wet;
      const pass = (first) => enc.beginRenderPass({
        colorAttachments: [
          {
            view: this.msV || out,
            resolveTarget: this.msV ? out : void 0,
            clearValue: [c[0], c[1], c[2], this.lean ? 0 : c0[3] ?? 1],
            loadOp: first ? "clear" : "load",
            storeOp: this.msV && !(first && more2) ? "discard" : "store"
          }
        ],
        depthStencilAttachment: {
          view: this.depthV,
          depthClearValue: 0,
          depthLoadOp: first ? "clear" : "load",
          depthStoreOp: read || first && more2 ? "store" : "discard"
        }
      });
      let p = pass(true);
      p.executeBundles([this.view[0].bundle]);
      if (W.held.size) {
        const [l, n] = listOf(W, W.held, this);
        this.need("few", Math.max(256, n * 4), VERT);
        q.writeBuffer(this.B.few, 0, this.few, 0, n);
        p.setViewport(0, 0, rw, rh, 0.97, 1);
        this.runs(p, W, l, this.B.few, 0, this.view[0]);
        p.setViewport(0, 0, rw, rh, 0, 1);
      }
      this.sky(p, W, 0);
      if (this.wet) {
        p.end();
        if (this.post) enc.copyTextureToTexture({ texture: this.hdrT }, { texture: this.seeT }, [rw, rh]);
        enc.copyTextureToTexture({ texture: this.depthT }, { texture: this.deepT }, [rw, rh]);
        p = pass(false);
      }
      this.extras(p, W, 0, this.view[0], W.blendRuns);
      p.end();
      if (this.post) this.finish(enc, W, screen2, w, h, rw, rh);
      this.shows(enc, W, screen2, w, h);
    }
    if (W.lists.length || !three) this.overlay(enc, W, screen2, !three);
    q.submit([enc.finish()]);
    peek?.();
  }
  compute(enc, W, three, occ) {
    const d = this.dev, B = this.B, fns = this._fns ||= [];
    fns.length = 0;
    for (const f of W.fns) if (f.on && f.wgsl) fns.push(f);
    if (!three && !fns.length) return;
    if (three) enc.copyBufferToBuffer(B.args0, 0, B.args, 0, this.argSlot * (occ ? this.argViews + 1 : this.count));
    for (const f of fns) this.fnData(enc, W, f);
    let c = enc.beginComputePass();
    if (three && this.fixHi > this.fixLo) {
      B.fix ||= this.make("fix", 16, UNI | DST);
      d.queue.writeBuffer(B.fix, 0, new Uint32Array([this.fixLo, this.fixHi - this.fixLo, 0, 0]));
      if (this.fixFor !== this.bindId) {
        this.fixBG = this.bg(this.fixL, [0, B.fix], [1, B.xf]);
        this.fixFor = this.bindId;
      }
      c.setPipeline(
        this.cached("fix", () => d.createComputePipeline({ layout: this.PL(this.fixL), compute: { module: this.module(FIX, "fix") } }))
      );
      c.setBindGroup(0, this.fixBG);
      c.dispatchWorkgroups(Math.ceil((this.fixHi - this.fixLo) / 64));
      this.fixLo = Infinity;
      this.fixHi = 0;
    }
    for (const f of fns) {
      const b = this.fnBuf.get(f);
      c.setPipeline(b.pipe);
      c.setBindGroup(0, b.bg);
      c.dispatchWorkgroups(Math.ceil(f.n / 64));
    }
    if (three) {
      if (this.jobs) {
        const p = this.cached(
          "pose",
          () => d.createComputePipeline({ layout: this.PL(this.poseL), compute: { module: this.module(POSE, "pose") } })
        );
        d.queue.writeBuffer(this.cu.time, 0, new Float32Array([W.time, this.jobs, 0, 0]));
        if (this.poseFor !== this.bindId) {
          this.poseBG = this.bg(this.poseL, [0, this.cu.time], [1, B.anim], [2, B.clip], [3, B.jobs], [4, B.pal]);
          this.poseFor = this.bindId;
        }
        c.setPipeline(p);
        c.setBindGroup(0, this.poseBG);
        c.dispatchWorkgroups(Math.ceil(this.jobs / 64));
      }
      const cull = (kind, layout) => this.cached(
        "cull" + kind,
        () => d.createComputePipeline({ layout: this.PL(layout), compute: { module: this.module(cullWGSL(kind), "cull" + kind) } })
      ), n = Math.ceil(W.items / 64);
      if (n) {
        if (this.count > 1 || !occ) c.setPipeline(cull("", this.cullL));
        for (let i = occ ? 1 : 0; i < this.count; i++) {
          if (this.view[i].skip) continue;
          c.setBindGroup(0, this.view[i].cull);
          c.dispatchWorkgroups(n);
        }
        if (occ) {
          c.setPipeline(cull("A", this.seenL));
          c.setBindGroup(0, occ.a);
          c.dispatchWorkgroups(n);
          c.end();
          const r = enc.beginRenderPass({
            colorAttachments: [],
            depthStencilAttachment: { view: occ.dv, depthClearValue: 0, depthLoadOp: "clear", depthStoreOp: "store" }
          });
          r.executeBundles([occ.bundle]);
          r.end();
          c = enc.beginComputePass();
          for (const [p, bg, x, y] of occ.steps) {
            c.setPipeline(p);
            c.setBindGroup(0, bg);
            c.dispatchWorkgroups(x, y);
          }
          c.setPipeline(cull("B", this.testL));
          c.setBindGroup(0, occ.b);
          c.dispatchWorkgroups(n);
        }
      }
    }
    c.end();
  }
  // another camera's picture (see World.look2)
  eye(enc, W, e, V4, slot) {
    let G = e.gpu;
    if (!G || G.w !== e.w || G.h !== e.h || G.dev !== this.dev) {
      this.forgetEye(e);
      const T2 = (format, usage, sampleCount) => this.dev.createTexture({ size: [e.w, e.h], format, usage, sampleCount });
      G = e.gpu = { w: e.w, h: e.h, dev: this.dev, t: T2("rgba8unorm", 20, 1), ms: T2("rgba8unorm", 16, 4), z: T2("depth32float", 16, 4) };
      G.v = G.t.createView();
      G.mv = G.ms.createView();
      G.zv = G.z.createView();
      this.sets.clear();
      this.bindId++;
      this.wetBG?.clear();
    }
    const c = shown(W, W.background || W.fog.color), p = enc.beginRenderPass({
      colorAttachments: [{ view: G.mv, resolveTarget: G.v, clearValue: [c[0], c[1], c[2], 1], loadOp: "clear", storeOp: "discard" }],
      depthStencilAttachment: { view: G.zv, depthClearValue: 0, depthLoadOp: "clear", depthStoreOp: "discard" }
    });
    p.executeBundles([V4.bundle]);
    this.sky(p, W, slot);
    this.extras(p, W, slot, V4, W.blendRuns, e.mirror ? 4 : 3);
    p.end();
  }
  runs(p, W, list, ids2, what, V4) {
    this.scene(p, V4, false);
    let P, t, pool;
    p.setVertexBuffer(3, ids2);
    for (const r of list) {
      const b = r.b, m = b.mesh, q = this.pipe(W, b.flags, what);
      if (!q) continue;
      if (q !== P) p.setPipeline(P = q);
      if (b.texset !== t) p.setBindGroup(1, this.set(t = b.texset, W));
      if (m.pool !== pool) this.geometry(p, pool = m.pool);
      p.drawIndexed(m.lods[0].count, r.n, m.first + m.lods[0].first, m.base, r.first);
    }
  }
  // Movement functions that run on the chip (see fn.js)
  fnData(enc, W, f) {
    const d = this.dev, list = f.list, xf = list ? this.listBuf.get(list).a : this.B.xf, size = list ? 16 : 32;
    let b = this.fnBuf.get(f);
    if (!b) {
      this.fnBuf.set(f, b = { u: this.make("fn", 128, UNI | DST), data: new Float32Array(32) });
      b.ints = new Uint32Array(b.data.buffer);
    }
    if (f.fresh) {
      b.home?.destroy();
      b.state?.destroy();
      b.home = this.make("home", f.n * size, STORE | DST);
      d.queue.writeBuffer(b.home, 0, list ? list.xf : W.xf, f.base * size / 4, f.n * size / 4);
      b.state = this.make("state", Math.max(1, f.stride * f.n) * 4, STORE | DST);
      if (f.stride) d.queue.writeBuffer(b.state, 0, f.state);
      b.key = null;
      f.fresh = false;
    }
    const key = this.bindId + ":" + f.wgsl.length + f.rev;
    if (b.key !== key || b.xf !== xf) {
      const e = [
        [0, "u"],
        [1, "w"],
        [2, "r"],
        [3, "w"]
      ];
      if (f.tint) e.push([4, "w"]);
      const Lk = "fnL" + (f.tint ? 1 : 0), lay = this[Lk] ||= this.L(...e.map(([a, k]) => [a, 4, k]));
      b.pipe = this.cached(
        "fn" + f.wgsl,
        () => d.createComputePipeline({ layout: this.PL(lay), compute: { module: this.module(f.wgsl, "your update function") } })
      );
      b.bg = this.bg(
        lay,
        [0, b.u],
        [1, xf],
        [2, b.home],
        [3, b.state],
        ...f.tint ? [[4, list ? this.listBuf.get(list).b : this.B.it]] : []
      );
      b.key = key;
      b.xf = xf;
    }
    b.data[0] = W.time;
    b.data[1] = W.dt || 0;
    b.data[2] = f.frame = (f.frame || 0) + 1;
    b.data[3] = f.itemBase || 0;
    b.ints[4] = f.n;
    b.ints[5] = f.base;
    b.data.set(f.values, 8);
    d.queue.writeBuffer(b.u, 0, b.data);
  }
  sky(p, W, slot) {
    if (!W.set.sky) return;
    const lean = this.lean || slot, B = this.B, P = this.simple("sky" + (slot ? "e" : ""), () => skyWGSL({ DIRECT: !this.post || lean, LEAN: lean, PACKED: this.packed && !slot }), {
      format: slot ? "rgba8unorm" : this.target,
      count: slot ? 4 : this.msaa,
      depth: "greater-equal"
    });
    if (!this.dome) return;
    this.skyBG ||= [];
    const g = this.skyBG[slot] ||= this.bg(
      P.getBindGroupLayout(0),
      [0, { buffer: B.frame, offset: slot * 1024, size: FRAME_FLOATS * 4 }],
      [1, B.sky],
      [2, this.source.createView({ dimension: "cube" })],
      [3, this.linear],
      [4, this.domeV]
    );
    p.setPipeline(P);
    p.setBindGroup(0, g);
    p.draw(3);
  }
  // see-through things, water, splats, particles, lines: whatever can't be recorded ahead
  extras(p, W, slot, V4, runs, what = 0) {
    const d = this.dev, B = this.B, lean = this.lean || slot, D = { DIRECT: !this.post || lean, LEAN: lean }, tag = slot ? "e" : "", o = { format: slot ? "rgba8unorm" : this.target, count: slot ? 4 : this.msaa, blend: lean ? LEAN : PRE }, F = { buffer: B.frame, offset: slot * 1024, size: FRAME_FLOATS * 4 };
    if (runs.length) {
      this.scene(p, V4, false);
      let P, t, pool;
      p.setVertexBuffer(3, B.blend);
      for (const r of runs) {
        const b = r.b, m = b.mesh, wet = b.flags & WATER2;
        if (wet && slot) continue;
        const q = this.pipe(W, b.flags, what);
        if (!q) continue;
        if (q !== P) p.setPipeline(P = q);
        if (b.texset !== t) p.setBindGroup(1, this.set(t = b.texset, W));
        if (wet) {
          const e = W.itemMat[W.blendIds[r.first]]?.eye, key = e?.id || 0;
          let g = this.wetBG.get(key);
          if (!g)
            this.wetBG.set(
              key,
              g = this.bg(
                this.g3[+(this.msaa > 1)],
                [0, this.seeT.createView()],
                [1, this.deepT.createView({ aspect: "depth-only" })],
                [2, (e?.gpu?.t || this.none).createView()]
              )
            );
          p.setBindGroup(3, g);
        }
        if (m.pool !== pool) this.geometry(p, pool = m.pool);
        p.drawIndexed(m.lods[0].count, r.n, m.first + m.lods[0].first, m.base, r.first);
      }
    }
    for (const s of W.splats) if (s.on && s.n) this.splats(p, W, s, D, o, F, slot);
    if (W.partEnd > W.time) {
      if (this.need("parts", W.parts.byteLength, STORE)) {
        W.partLo = 0;
        W.partHi = W.partMax - 1;
        this.partBG = null;
      }
      if (W.partHi >= W.partLo) {
        d.queue.writeBuffer(B.parts, W.partLo * 64, W.parts, W.partLo * 16, (W.partHi - W.partLo + 1) * 16);
        W.partLo = Infinity;
        W.partHi = -1;
      }
      const P = this.simple("part" + tag, () => particleWGSL(D), { ...o, depth: "greater-equal" }), g = (this.partBG ||= [])[slot] ||= this.bg(P.getBindGroupLayout(0), [0, F], [1, B.parts]);
      p.setPipeline(P);
      p.setBindGroup(0, g);
      p.setIndexBuffer(this.quads(W.partMax), "uint32");
      p.drawIndexed(W.partMax * 6);
    }
    if (W.lineCount && !slot) {
      if (this.need("lines", W.lines.byteLength, STORE)) this.lineBG = null;
      d.queue.writeBuffer(B.lines, 0, W.lines, 0, W.lineCount * 8);
      const P = this.simple("line" + W.linesOnTop, () => lineWGSL(D), { ...o, depth: W.linesOnTop ? "always" : "greater-equal" });
      this.lineBG = this.bg(P.getBindGroupLayout(0), [0, F], [1, B.lines]);
      p.setPipeline(P);
      p.setBindGroup(0, this.lineBG);
      p.setIndexBuffer(this.quads(W.lineCount), "uint32");
      p.drawIndexed(W.lineCount * 6);
    }
  }
  splats(p, W, s, D, o, F, slot) {
    const d = this.dev;
    let G = s.gpu;
    if (!G || G.dev !== d) {
      G = s.gpu = {
        dev: d,
        a: this.make("splats", s.data.byteLength, STORE | DST),
        o: this.make("order", s.n * 4, VERT | DST),
        m: this.make("place", 64, UNI | DST),
        i: this.make("corners", 12, INDEX | DST),
        at: -1,
        bg: []
      };
      d.queue.writeBuffer(G.a, 0, s.data);
      d.queue.writeBuffer(G.i, 0, new Uint16Array([0, 1, 2, 2, 1, 3]));
    }
    if (G.at !== s.sorted) {
      G.at = s.sorted;
      d.queue.writeBuffer(G.o, 0, s.order, 0, s.show);
    }
    d.queue.writeBuffer(G.m, 0, s.matrix);
    const P = this.simple("splat" + (slot ? "e" : ""), () => splatWGSL(D), {
      ...o,
      depth: "greater-equal",
      buffers: [{ arrayStride: 4, stepMode: "instance", attributes: [{ shaderLocation: 0, offset: 0, format: "uint32" }] }]
    }), g = G.bg[slot + this.mode] ||= this.bg(P.getBindGroupLayout(0), [0, F], [1, G.m], [2, G.a]);
    p.setPipeline(P);
    p.setBindGroup(0, g);
    p.setVertexBuffer(0, G.o);
    p.setIndexBuffer(G.i, "uint16");
    p.drawIndexed(6, s.show);
  }
  quads(n) {
    if (n > this.quadN) {
      this.quadN = Math.max(n, this.quadN * 2, 1024);
      this.B.quad?.destroy();
      const I2 = new Uint32Array(this.quadN * 6);
      for (let i = 0, k = 0, v = 0; i < this.quadN; i++, v += 4) {
        I2[k++] = v;
        I2[k++] = v + 1;
        I2[k++] = v + 2;
        I2[k++] = v + 2;
        I2[k++] = v + 1;
        I2[k++] = v + 3;
      }
      this.B.quad = this.make("quad", I2.byteLength, INDEX | DST);
      this.dev.queue.writeBuffer(this.B.quad, 0, I2);
      for (const b of this.listBuf.values()) b.bundle = null;
    }
    return this.B.quad;
  }
  finish(enc, W, screen2, w, h, rw, rh) {
    const d = this.dev, L = W.look, n = this.levels, G = this.postBG, small = rw !== w || rh !== h, U = (name, a, b) => {
      const u = this.B["u" + name] ||= this.make(name, 272, UNI | DST), D = this.pd ||= new Float32Array(68);
      D.set(a, 0);
      D.set(b || [0, 0, 0, 0], 64);
      d.queue.writeBuffer(u, 0, D);
      return u;
    }, none = () => this.noneV ||= this.none.createView(), white = this.tex[W.white.id];
    const run = (name, kind, view, format, binds, blend) => {
      const P = this.simple(
        "post" + kind + format,
        () => postWGSL({ [kind]: true, SIMPLE: kind === "SHARP" || kind === "LINES" }, this.msaa > 1),
        { format, blend: blend === true ? ADD : blend }
      ), u = this.B["u" + name], g = G[name] ||= d.createBindGroup({
        layout: P.getBindGroupLayout(0),
        entries: binds(u).map(([binding, resource]) => ({ binding, resource }))
      }), r = enc.beginRenderPass({ colorAttachments: [{ view, loadOp: blend ? "load" : "clear", storeOp: "store" }] });
      r.setPipeline(P);
      r.setBindGroup(0, g);
      r.draw(3);
      r.end();
    };
    const P1 = (u) => [0, { buffer: u, size: 16 }], P2 = (u) => [1, { buffer: u, offset: 256, size: 16 }], F = [4, { buffer: this.B.frame, size: FRAME_FLOATS * 4 }], sm = [2, this.linear], dep = () => [7, this.depthR], glow = this.glowF;
    if (this.ao) {
      U("ao", [L.aoRadius, L.ao, 0, 180], [W.frame[23], W.frame[27], ...this.aoSize]);
      run("ao", "AO", this.aoV[0], "r8unorm", (u) => [P1(u), P2(u), F, dep()]);
      run("aob", "AOBLUR", this.aoV[1], "r8unorm", () => [sm, [3, this.aoV[0]], F, dep()]);
    }
    if (this.airy) {
      const P = this.simple("air", () => airWGSL(this.msaa > 1), { format: HDR }), g = G.air ||= this.bg(
        P.getBindGroupLayout(0),
        [0, F[1]],
        [1, this.shadowTex.createView({ dimension: "2d-array" })],
        [2, this.cmp],
        [3, this.B.light],
        [4, this.depthR]
      ), r = enc.beginRenderPass({ colorAttachments: [{ view: this.airV[0], loadOp: "clear", storeOp: "store" }] });
      r.setPipeline(P);
      r.setBindGroup(0, g);
      r.draw(3);
      r.end();
      run("airb", "AIRBLUR", this.airV[1], HDR, () => [sm, [3, this.airV[0]], F, dep()]);
    }
    if (L.bloom > 0) {
      U("br", [L.threshold, 0, 0, 0]);
      run(
        "br",
        this.lean ? "BRIGHTL" : "BRIGHT",
        this.bloomV[0],
        glow,
        (u) => this.lean ? [sm, [3, this.hdrV]] : [P1(u), sm, [3, this.hdrV]]
      );
      for (let k = 1; k < n; k++) run("dn" + k, "DOWN", this.bloomV[k], glow, () => [sm, [3, this.bloomV[k - 1]]]);
      U("up", [1, 0, 0, 0]);
      for (let k = n - 1; k > 0; k--) run("up" + k, "UP", this.bloomV[k - 1], glow, () => [P1(this.B.uup), sm, [3, this.bloomV[k]]], true);
    }
    const last = small ? this.midV : screen2, lf = small ? "rgba8unorm" : this.fmt, key = "fin" + (small ? "s" : "") + (L.bloom > 0 ? "b" : "") + (white ? white.label : "");
    U(key, [L.bloom, L.vignette, L.grain, this.ao ? 1 : 0], [L.fringe * 0.01, L.sharpen, this.airy ? 1 : 0, 0]);
    run(key, this.lean ? "FINALL" : "FINAL", last, lf, (u) => [
      P1(u),
      P2(u),
      sm,
      [3, this.hdrV],
      F,
      [5, L.bloom > 0 ? this.bloomV[0] : none()],
      [6, this.ao ? this.aoV[1] : white.createView()],
      [8, this.airy ? this.airV[1] : none()]
    ]);
    if (small) {
      U("sh", [W.set.crisp ?? 0.35, 0, 0, 0]);
      run("sh", "SHARP", screen2, this.fmt, (u) => [P1(u), [3, this.midV]]);
    }
    if (W.lined.size) {
      if (!this.maskV) {
        const T2 = (c2) => {
          const t = d.createTexture({ size: [rw, rh], format: "r8unorm", usage: c2 > 1 ? 16 : 20, sampleCount: c2 });
          this.tx.push(t);
          return t.createView();
        };
        this.maskV = T2(1);
        this.maskM = T2(4);
        G.ln = null;
      }
      const [l, c] = listOf(W, W.lined, this);
      this.need("few2", Math.max(256, c * 4), VERT);
      d.queue.writeBuffer(this.B.few2, 0, this.few, 0, c);
      const p = enc.beginRenderPass({
        colorAttachments: [{ view: this.maskM, resolveTarget: this.maskV, loadOp: "clear", storeOp: "discard" }]
      });
      p.setBindGroup(0, this.view[0].data);
      let pool;
      p.setVertexBuffer(3, this.B.few2);
      for (const r of l) {
        const b = r.b, m = b.mesh;
        const q = this.pipe(W, b.flags & (SKIN | ~255), 5);
        if (!q) continue;
        p.setPipeline(q);
        p.setBindGroup(1, this.set(b.texset, W));
        if (m.pool !== pool) this.geometry(p, pool = m.pool);
        p.drawIndexed(m.lods[0].count, r.n, m.first + m.lods[0].first, m.base, r.first);
      }
      p.end();
      U("ln", W.lineColor, [W.lineWidth * rw / w * (W.dpr || 1), 0, 0, 0]);
      run("ln", "LINES", screen2, this.fmt, (u) => [P1(u), P2(u), sm, [3, this.maskV]], PRE);
    }
  }
  // pictures from other cameras, laid over the screen
  shows(enc, W, screen2, w, h) {
    const L = W.eyes.filter((e) => e.on && e.gpu && e.place);
    if (!L.length) return;
    const P = this.simple("blit", blitWGSL, { format: this.fmt, blend: PRE }), r = enc.beginRenderPass({ colorAttachments: [{ view: screen2, loadOp: "load", storeOp: "store" }] }), k = W.dpr || 1;
    r.setPipeline(P);
    for (const e of L) {
      const s = e.place, G = e.gpu;
      G.u ||= this.make("place", 32, UNI | DST);
      this.dev.queue.writeBuffer(
        G.u,
        0,
        new Float32Array([
          s.w * k,
          s.h * k,
          (s.round || 0) * k,
          (s.border || 0) * k,
          ...(s.line || [1, 1, 1]).slice(0, 3),
          s.border ? 1 : 0
        ])
      );
      G.b ||= this.bg(P.getBindGroupLayout(0), [0, G.u], [1, G.v], [2, this.linear]);
      const x = Math.max(0, Math.round(s.x * k)), y = Math.max(0, Math.round(s.y * k));
      r.setViewport(x, y, Math.min(w - x, s.w * k), Math.min(h - y, s.h * k), 0, 1);
      r.setBindGroup(0, G.b);
      r.draw(3);
    }
    r.end();
  }
  // ---------- 2D ----------
  sheet(W) {
    const A = W.atlas, d = this.dev;
    if (!A.layers) A.layers = 1;
    if (!this.atlas || this.atlas.depthOrArrayLayers < A.layers) {
      const old = this.atlas, n = Math.max(A.layers, old ? old.depthOrArrayLayers * 2 : 1), t = d.createTexture({ size: [A.size, A.size, n], format: "rgba8unorm", usage: 23, mipLevelCount: 4 });
      if (old) {
        const e = d.createCommandEncoder();
        for (let m = 0; m < 4; m++)
          e.copyTextureToTexture({ texture: old, mipLevel: m }, { texture: t, mipLevel: m }, [
            A.size >> m,
            A.size >> m,
            old.depthOrArrayLayers
          ]);
        d.queue.submit([e.finish()]);
        old.destroy();
      }
      this.atlas = t;
      this.atlasV = t.createView({ dimension: "2d-array" });
      for (const b of this.listBuf.values()) b.bundle = null;
    }
    if (!A.uploads.length) return;
    const redo = /* @__PURE__ */ new Set();
    for (const u of A.uploads) {
      d.queue.copyExternalImageToTexture(
        { source: u.source },
        { texture: this.atlas, origin: [u.x, u.y, u.layer], premultipliedAlpha: true },
        [u.w, u.h]
      );
      if (!u.glyph) redo.add(u.layer);
    }
    A.uploads.length = 0;
    for (const l of redo) this.mips(this.atlas, "rgba8unorm", 4, l);
  }
  lists(W, w, h) {
    if (!W.lists.length) return;
    this.sheet(W);
    const d = this.dev, q = d.queue;
    for (const l of W.lists) {
      let b = this.listBuf.get(l);
      if (!b) this.listBuf.set(l, b = { u: this.make("view2", 64, UNI | DST) });
      const sp = l.kind === "sprites", data = sp ? l.xf : l.data, fixed = sp ? l.fixed : l.clips, cap = data.byteLength;
      if (!l.n) continue;
      if (!b.a || b.a.size < cap) {
        b.a?.destroy();
        b.a = this.make("quads", cap, STORE | DST);
        b.bundle = null;
        l.dirty = true;
      }
      if (!b.b || b.b.size < fixed.byteLength) {
        b.b?.destroy();
        b.b = this.make("fixed", fixed.byteLength, STORE | DST);
        b.bundle = null;
        l.fixedDirty = true;
      }
      if (l.dirty) {
        q.writeBuffer(b.a, 0, data, 0, l.n * (sp ? 4 : 16));
        l.dirty = false;
      }
      if (l.fixedDirty) {
        q.writeBuffer(b.b, 0, fixed);
        l.fixedDirty = false;
      }
      q.writeBuffer(b.u, 0, l.view(w, h));
    }
  }
  overlay(enc, W, screen2, clear) {
    const c = W.background || [0, 0, 0, W.set.transparent ? 0 : 1], r = enc.beginRenderPass({
      colorAttachments: [{ view: screen2, loadOp: clear ? "clear" : "load", clearValue: [c[0], c[1], c[2], c[3] ?? 1], storeOp: "store" }]
    }), run = [];
    for (const l of W.lists) {
      if (!l.n || l.hidden) continue;
      const b = this.listBuf.get(l), sp = l.kind === "sprites", px = !!l.pixel;
      const mip = sp ? l.mip() : 0;
      if (!b.bundle || b.n !== l.n || b.mip !== mip) {
        b.mip = mip;
        const P = this.simple("quad" + sp + (l.mode || ""), sp ? spriteWGSL : quadWGSL, {
          format: this.fmt,
          blend: l.mode === "add" ? ADD : l.mode === "multiply" ? TIMES : PRE
        }), s = px ? this.near ||= this.dev.createSampler() : sp && mip >= 0 ? this.one ||= this.dev.createSampler({ magFilter: "linear", minFilter: "linear", lodMaxClamp: 0 }) : this.linear, e = this.dev.createRenderBundleEncoder({ colorFormats: [this.fmt] });
        e.setPipeline(P);
        e.setBindGroup(
          0,
          this.bg(
            P.getBindGroupLayout(0),
            [0, b.u],
            [1, s],
            [
              2,
              sp ? this.atlas.createView({
                dimension: "2d",
                baseArrayLayer: l.fixed[5] & 255,
                arrayLayerCount: 1,
                ...mip >= 0 ? { baseMipLevel: mip, mipLevelCount: 1 } : {}
              }) : this.atlasV
            ],
            [3, b.a],
            [4, b.b]
          )
        );
        e.setIndexBuffer(this.B.quad, "uint32");
        e.drawIndexed(l.n * 6);
        b.bundle = e.finish();
        b.n = l.n;
      }
      run.push(b.bundle);
    }
    if (run.length) r.executeBundles(run);
    r.end();
  }
  forget(l) {
    const b = this.listBuf.get(l);
    if (b) {
      b.a?.destroy();
      b.b?.destroy();
      b.u.destroy();
      this.listBuf.delete(l);
    }
  }
  forgetEye(e) {
    const G = e.gpu;
    if (G) for (const k of ["t", "ms", "z", "u"]) G[k]?.destroy();
    e.gpu = null;
    this.sets.clear();
    this.bindId++;
    this.wetBG?.clear();
  }
  forgetSplats(s) {
    const G = s.gpu;
    if (G) for (const k of ["a", "o", "m", "i"]) G[k].destroy();
    s.gpu = null;
  }
  ready() {
    this.late += ((this.fly > 1 ? 1 : 0) - this.late) * 0.08;
    return this.fly < 3;
  }
  get memory() {
    let b = this.held_;
    for (const t of this.tex) if (t) b += t.width * t.height * (t.mipLevelCount > 1 ? 5.33 : 4);
    for (const k in this.B) b += this.B[k].size;
    return b + (this.shadowSize || 0) ** 2 * this.layers * 4 + 1e7;
  }
  // the loop calls this after each picture, and waits when the chip falls behind
  track() {
    this.fly = (this.fly || 0) + 1;
    this.dev.queue.onSubmittedWorkDone().then(
      () => {
        this.fly--;
      },
      () => {
      }
    );
  }
  async done() {
    while (this.busy) await new Promise((r) => setTimeout(r, 4));
    return this.dev.queue.onSubmittedWorkDone();
  }
  destroy() {
    this.ctx.unconfigure();
    this.dev.destroy();
  }
};
function shown(W, c) {
  const e = W.look.exposure;
  return toneOf([c[0] * e, c[1] * e, c[2] * e], W.look.tone).map((y) => y <= 31308e-7 ? y * 12.92 : 1.055 * y ** (1 / 2.4) - 0.055);
}
function listOf(W, set, to) {
  const out = [];
  let n = 0;
  if (to.few.length < set.size) to.few = new Uint32Array(set.size * 2);
  for (const i of [...set].sort((a, b) => W.it[a * 8 + 4] - W.it[b * 8 + 4])) {
    const b = W.batches[W.it[i * 8 + 4] & 65535], l = out[out.length - 1];
    to.few[n] = i;
    if (l && l.b === b) l.n++;
    else out.push({ b, first: n, n: 1 });
    n++;
  }
  return [out, n];
}

// src/gl.js
var UNITS = {
  matB: 2,
  palB: 3,
  tBase: 4,
  tNorm: 5,
  tMR: 6,
  tGlow: 7,
  tAO: 8,
  shadowMap: 9,
  envCube: 10,
  irrCube: 11,
  lightB: 12,
  cellB: 13,
  giT: 14,
  cube: 10,
  cloudT: 5,
  flat_: 4,
  tSrc: 4,
  tBloom: 5,
  tAir: 6,
  tDepth: 7,
  tex: 4,
  qB: 0,
  qU: 1,
  pB: 0,
  sB: 0,
  behindT: 5,
  behindDT: 6,
  mirrorT: 7
};
var GL = class _GL {
  // The screen only gets its own smoothing and depth when things are drawn straight to it. Phones and tablets always draw in our own
  // buffers, a strip at a time (see size).
  static make(canvas2, set) {
    const small = set.small ?? navigator.maxTouchPoints > 0, own2 = set.post === false && !small, gl = canvas2.getContext("webgl2", {
      antialias: own2 && (set.msaa ?? 4) > 1,
      alpha: !!set.transparent,
      premultipliedAlpha: true,
      depth: own2,
      stencil: false,
      powerPreference: set.lowPower ? "low-power" : "high-performance",
      preserveDrawingBuffer: false
    });
    return gl ? new _GL(canvas2, gl, set, small) : null;
  }
  constructor(canvas2, gl, set, small) {
    this.kind = "WebGL";
    this.small = small;
    this.bare = !gl.getContextAttributes()?.depth;
    this.canvas = canvas2;
    this.gl = gl;
    this.lost = false;
    this.stats = { draws: 0 };
    const ext = (n) => gl.getExtension(n);
    this.float = !!ext("EXT_color_buffer_float");
    this.half = this.float || !!ext("EXT_color_buffer_half_float");
    ext("OES_texture_float_linear");
    this.aniso = ext("EXT_texture_filter_anisotropic");
    this.later = ext("KHR_parallel_shader_compile");
    const first = ext("WEBGL_provoking_vertex");
    first?.provokingVertexWEBGL(first.FIRST_VERTEX_CONVENTION_WEBGL);
    this.astc = small && set.squeeze !== false ? ext("WEBGL_compressed_texture_astc") : null;
    this.samples = gl.getParameter(gl.MAX_SAMPLES);
    this.info = ext("WEBGL_debug_renderer_info");
    this.chip = String(gl.getParameter(this.info ? this.info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    this.tiled = /apple/i.test(this.chip);
    this.geo = /* @__PURE__ */ new Map();
    this.picSize = [];
    this.picBytes = 0;
    this.HDR = this.half ? gl.RGBA16F : gl.RGBA8;
    this.progs = /* @__PURE__ */ new Map();
    this.T = {};
    this.B = {};
    this.tex = [];
    this.listBuf = /* @__PURE__ */ new Map();
    this.quadN = 0;
    this.fences = [];
    this.fly = 0;
    this.late = 0;
    this.held = new Uint32Array(64);
    this.onLost = (e) => {
      e.preventDefault();
      this.lost = true;
    };
    this.onBack = () => this.lostCall?.("restored");
    canvas2.addEventListener("webglcontextlost", this.onLost);
    canvas2.addEventListener("webglcontextrestored", this.onBack);
    const ubo = (name, size, i) => {
      const b = this.B[name] = gl.createBuffer();
      gl.bindBuffer(gl.UNIFORM_BUFFER, b);
      gl.bufferData(gl.UNIFORM_BUFFER, size, gl.DYNAMIC_DRAW);
      gl.bindBufferBase(gl.UNIFORM_BUFFER, i, b);
    };
    ubo("Frame", FRAME_FLOATS * 4, 0);
    ubo("Sky", 128, 1);
    ubo("View2", 64, 2);
    ubo("Round", 144, 3);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    this.empty = gl.createVertexArray();
    gl.enable(gl.CULL_FACE);
    const cube = (size, mips) => {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_CUBE_MAP, t);
      gl.texStorage2D(gl.TEXTURE_CUBE_MAP, mips, this.HDR, size, size);
      this.para(gl.TEXTURE_CUBE_MAP, mips > 1 ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR, gl.LINEAR);
      return t;
    };
    this.source = cube(256, 8);
    this.spec = cube(128, 6);
    this.irr = cube(16, 1);
    this.fbo = gl.createFramebuffer();
    this.giT = gl.createTexture();
    this.bind(14, gl.TEXTURE_3D, this.giT);
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA8, 1, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    this.para(gl.TEXTURE_3D, gl.LINEAR, gl.LINEAR);
    this.none = gl.createTexture();
    this.bind(15, gl.TEXTURE_2D, this.none);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    this.para(gl.TEXTURE_2D, gl.LINEAR, gl.LINEAR);
  }
  para(T2, min, mag) {
    const gl = this.gl;
    gl.texParameteri(T2, gl.TEXTURE_MIN_FILTER, min);
    gl.texParameteri(T2, gl.TEXTURE_MAG_FILTER, mag);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(T2, k, gl.CLAMP_TO_EDGE);
  }
  // Programs are handed to the driver all at once and picked up when they are ready. In the middle of a game nothing waits for them:
  // a thing whose program isn't ready yet appears a few pictures later.
  start(key, make) {
    let p = this.progs.get(key);
    if (p) return p;
    const gl = this.gl, [v, f] = make(), id = gl.createProgram(), sh = [
      [gl.VERTEX_SHADER, v],
      [gl.FRAGMENT_SHADER, f]
    ].map(([t, s]) => {
      const h = gl.createShader(t);
      gl.shaderSource(h, s);
      gl.compileShader(h);
      gl.attachShader(id, h);
      return [h, s];
    });
    gl.linkProgram(id);
    this.progs.set(key, p = { id, u: {}, sh, key, ready: false });
    return p;
  }
  finishProg(p) {
    const gl = this.gl, id = p.id;
    p.ready = true;
    if (!gl.getProgramParameter(id, gl.LINK_STATUS) && !gl.isContextLost()) {
      p.bad = true;
      for (const [h, s] of p.sh)
        if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) {
          const log = gl.getShaderInfoLog(h), n = +(/0:(\d+)/.exec(log) || [])[1];
          console.error(
            "Tachyon shader error in " + p.key + ":",
            log,
            "\n",
            s.split("\n").slice(Math.max(0, n - 2), n + 1).join("\n")
          );
        }
      console.error("Tachyon could not link " + p.key + ":", gl.getProgramInfoLog(id));
    }
    for (const [h] of p.sh) gl.deleteShader(h);
    p.sh = null;
    if (p.bad) return p;
    gl.useProgram(id);
    ["Frame", "Sky", "View2", "Round"].forEach((n, i) => {
      const b = gl.getUniformBlockIndex(id, n);
      if (b !== gl.INVALID_INDEX) gl.uniformBlockBinding(id, b, i);
    });
    for (let i = 0, n = gl.getProgramParameter(id, gl.ACTIVE_UNIFORMS); i < n; i++) {
      const { name } = gl.getActiveUniform(id, i), l = gl.getUniformLocation(id, name);
      if (!l) continue;
      p.u[name] = l;
      if (name in UNITS) gl.uniform1i(l, UNITS[name]);
    }
    return p;
  }
  prog(key, make, patient) {
    const p = this.start(key, make);
    if (p.ready) return p;
    if (patient && this.later && !this.gl.getProgramParameter(p.id, this.later.COMPLETION_STATUS_KHR)) {
      this.busy = true;
      return null;
    }
    return this.finishProg(p);
  }
  bind(unit, target, t) {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(target, t);
  }
  // Data lives in 1024-wide textures. Only the rows that changed are sent.
  data(name, arr2, texels, a, b, ints) {
    const gl = this.gl, rows = Math.max(1, Math.ceil(texels / 1024)), F = ints ? [gl.RGBA32UI, gl.RGBA_INTEGER, gl.UNSIGNED_INT] : [gl.RGBA32F, gl.RGBA, gl.FLOAT];
    let t = this.T[name];
    if (!t || t.rows < rows) {
      if (t) gl.deleteTexture(t.id);
      t = this.T[name] = { id: gl.createTexture(), rows: t ? Math.max(rows, Math.ceil(t.rows * 1.5)) : rows };
      this.bind(15, gl.TEXTURE_2D, t.id);
      gl.texStorage2D(gl.TEXTURE_2D, 1, F[0], 1024, t.rows);
      this.para(gl.TEXTURE_2D, gl.NEAREST, gl.NEAREST);
      a = 0;
      b = texels - 1;
    } else if (b < a) return t.id;
    else this.bind(15, gl.TEXTURE_2D, t.id);
    if (b < a) return t.id;
    const r0 = a >> 10, r1 = b >> 10, end = Math.min((r1 + 1) * 4096, arr2.length), whole = Math.floor(end / 4096);
    this.plain();
    if (whole > r0) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, r0, 1024, whole - r0, F[1], F[2], arr2, r0 * 4096);
    const rest = end - whole * 4096 >> 2;
    if (rest > 0 && r1 >= whole) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, whole, rest, 1, F[1], F[2], arr2, whole * 4096);
    return t.id;
  }
  plain() {
    this.gl.pixelStorei(this.gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    this.gl.pixelStorei(this.gl.UNPACK_FLIP_Y_WEBGL, false);
  }
  // ---------- uploads ----------
  sync(W) {
    const gl = this.gl;
    gl.bindVertexArray(null);
    for (const m of W.oldMeshes) this.drop(m);
    W.oldMeshes.length = 0;
    for (const id of W.oldTextures)
      if (this.tex[id]) {
        gl.deleteTexture(this.tex[id]);
        this.tex[id] = null;
        this.picBytes -= this.picSize[id] || 0;
        this.picSize[id] = 0;
      }
    W.oldTextures.length = 0;
    if (W.newMeshes.length) {
      const fresh = [[], []];
      for (const m of W.newMeshes) {
        const g = this.geo.get(m);
        if (!g) fresh[m.pool].push(m);
        else if (g.c.n > 1) {
          g.c.left--;
          this.geo.delete(m);
          this.chunk([m], gl.DYNAMIC_DRAW);
        } else this.reshape(m, g.c);
      }
      for (const l of fresh)
        if (l.length) {
          let part = [], nv = 0;
          for (const m of l) {
            if (nv && nv + m.nv > 4e5) {
              this.chunk(part, gl.STATIC_DRAW);
              part = [];
              nv = 0;
            }
            part.push(m);
            nv += m.nv;
          }
          this.chunk(part, gl.STATIC_DRAW);
        }
      W.newMeshes.length = 0;
    }
    if (W.newTextures.length) {
      for (const t of W.newTextures) this.texture(t);
      W.newTextures.length = 0;
    }
    if (W.layoutDirty) {
      W.layout();
      this.warm(W);
    }
    this.data("mat", W.matData, W.matData.length / 4, W.matLo * 7, W.matHi * 7 + 6);
    W.matLo = Infinity;
    W.matHi = -1;
    this.fresh = W.moved || W.itHi >= W.itLo || this.laid !== W.layoutId;
    this.laid = W.layoutId;
    W.blocks.fill(0);
    W.moved = false;
    W.itLo = Infinity;
    W.itHi = -1;
    if (W.lightCount) {
      this.data("light", W.lightData, W.lightData.length / 4, 0, W.lightCount * 4 - 1);
      this.data("cell", W.cells, W.cells.length / 4, 0, W.clustered ? W.cells.length / 4 - 1 : -1, true);
    }
    this.pose(W);
    if (W.gi?.fresh) this.bounced(W.gi);
  }
  warm(W) {
    for (const b of W.order) {
      this.pick(W, b.flags, 0);
      if (W.castN && !b.blend) this.pick(W, b.flags, 1);
    }
  }
  // start every program that this scene needs, before it is needed
  bounced(G) {
    const gl = this.gl, T2 = gl.TEXTURE_3D, [x, y, z] = G.n;
    this.bind(14, T2, this.giT);
    this.plain();
    if (this.giKey !== G.n.join()) {
      this.giKey = G.n.join();
      gl.deleteTexture(this.giT);
      this.giT = gl.createTexture();
      gl.bindTexture(T2, this.giT);
      gl.texStorage3D(T2, 1, gl.RGBA16F, x, y, z * 6);
      this.para(T2, gl.LINEAR, gl.LINEAR);
    }
    gl.texSubImage3D(T2, 0, 0, 0, 0, x, y, z * 6, gl.RGBA, gl.HALF_FLOAT, G.half.v);
    G.fresh = false;
  }
  pose(W) {
    const n = Math.max(1, W.joints) * 12, C = W.core;
    let N2 = this.palN;
    if (!N2 || N2.n < n || N2.core !== C) {
      N2?.free();
      N2 = this.palN = new Nums(C, "f32", n * 2);
    }
    if (!W.anims.length && !W.poses.size && this.T.pal && this.T.pal.rows * 1024 >= N2.n / 4) return;
    const P = N2.v, K = W.clips, t = W.time, X = C?.x;
    const frame = (c, start, speed, loop) => {
      const n2 = c.frames, last = Math.max(n2 - 1, 1);
      let f = (t - start) * c.fps * speed;
      f = loop ? f - Math.floor(f / last) * last : Math.max(0, Math.min(f, n2 - 1));
      const k = Math.floor(f);
      return [k, Math.min(k + 1, n2 - 1), f - k];
    };
    for (const a of W.anims) {
      if (!a || a.cpu) continue;
      const J = a.joints * 12, [k, e, w] = frame(a.clip, a.start, a.speed, a.loop), i0 = a.clip.at * 4 + k * J, i1 = a.clip.at * 4 + e * J, o = a.at * 12, b = a.from, x = b && a.fade > 0 ? Math.max(0, Math.min((t - a.fadeStart) / a.fade, 1)) : 1;
      let j0 = i0, j1 = i1, w2 = 0;
      if (x < 1) {
        const [k2, e2, w3] = frame(b.clip, b.start, b.speed, b.loop);
        j0 = b.clip.at * 4 + k2 * J;
        j1 = b.clip.at * 4 + e2 * J;
        w2 = w3;
      }
      if (X) {
        const c = W.N.clips.at;
        X.blend(c + i0 * 4, c + i1 * 4, w, c + j0 * 4, c + j1 * 4, w2, x, N2.at + o * 4, J);
      } else
        for (let q = 0; q < J; q++) {
          const p = K[i0 + q] + (K[i1 + q] - K[i0 + q]) * w, r = K[j0 + q] + (K[j1 + q] - K[j0 + q]) * w2;
          P[o + q] = r + (p - r) * x;
        }
    }
    for (const [at, d] of W.poses) P.set(d, at * 12);
    this.data("pal", P, P.length / 4, 0, W.joints ? W.joints * 3 - 1 : -1);
  }
  texture(t) {
    const gl = this.gl, s = t.source, T2 = gl.TEXTURE_2D;
    if (!s && t.again) return t.again();
    if (!s || !t.w) return;
    const key = t.w + "x" + t.h;
    let x = this.tex[t.id];
    const W = { repeat: gl.REPEAT, clamp: gl.CLAMP_TO_EDGE, mirror: gl.MIRRORED_REPEAT }[t.wrap] || gl.REPEAT, f = t.srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8;
    if (x && t.key === key && t.version > 1 && !s.data) {
      this.bind(15, T2, x);
      this.plain();
      gl.texSubImage2D(T2, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, s);
      if (t.mips) gl.generateMipmap(T2);
      return;
    }
    if (x) gl.deleteTexture(x);
    x = this.tex[t.id] = gl.createTexture();
    t.key = key;
    this.bind(15, T2, x);
    this.plain();
    if (s.data)
      gl.texImage2D(T2, 0, f, t.w, t.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, s.data instanceof Uint8Array ? s.data : new Uint8Array(s.data.buffer));
    else gl.texImage2D(T2, 0, f, gl.RGBA, gl.UNSIGNED_BYTE, s);
    if (t.mips) gl.generateMipmap(T2);
    let size = t.w * t.h * (t.mips ? 5.34 : 4);
    this.picBytes -= this.picSize[t.id] || 0;
    if (this.astc && this.picBytes + size > 96e6 && t.srgb && !t.pixel && t.version < 2 && t.w * t.h >= 65536 && (s instanceof ImageBitmap || s instanceof HTMLImageElement)) {
      const y = this.squeeze(x, t.w, t.h, t.mips ? 32 - Math.clz32(Math.max(t.w, t.h)) : 1, true);
      gl.bindVertexArray(null);
      if (y) {
        gl.deleteTexture(x);
        x = this.tex[t.id] = y;
        size /= 4;
      }
      this.bind(15, T2, x);
    }
    this.picBytes += this.picSize[t.id] = size;
    gl.texParameteri(T2, gl.TEXTURE_WRAP_S, W);
    gl.texParameteri(T2, gl.TEXTURE_WRAP_T, W);
    gl.texParameteri(T2, gl.TEXTURE_MAG_FILTER, t.pixel ? gl.NEAREST : gl.LINEAR);
    gl.texParameteri(T2, gl.TEXTURE_MIN_FILTER, t.pixel ? gl.NEAREST : t.mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    if (this.aniso && t.mips) gl.texParameterf(T2, this.aniso.TEXTURE_MAX_ANISOTROPY_EXT, this.small ? 4 : 8);
    if (t.again && s.close) {
      s.close();
      t.source = null;
    }
  }
  // Meshes that arrive together share one set of buffers, and nothing is ever written into those again: changing part of a buffer
  // that is in use makes Safari copy the whole of it. A mesh that does change moves into small buffers of its own the first time.
  chunk(list, use) {
    const gl = this.gl, k = list[0].pool, A = gl.ARRAY_BUFFER, E = gl.ELEMENT_ARRAY_BUFFER, c = { n: list.length, left: list.length, k, v: gl.createVertexArray(), b: [], size: 0 };
    let nv = 0, ni = 0;
    for (const m of list) {
      this.geo.set(m, { c, base: nv, first: ni });
      nv += m.nv;
      ni += m.ni;
    }
    gl.bindVertexArray(c.v);
    const short = nv <= 65535;
    c.T = short ? gl.UNSIGNED_SHORT : gl.UNSIGNED_INT;
    c.S = short ? 2 : 4;
    const put = (t, size, from, step) => {
      const b = gl.createBuffer();
      c.b.push(b);
      c.size += size;
      gl.bindBuffer(t, b);
      if (list.length === 1) gl.bufferData(t, from(list[0]), use);
      else {
        gl.bufferData(t, size, use);
        for (const m of list) if (m.nv) gl.bufferSubData(t, step ? this.geo.get(m).base * step : this.geo.get(m).first * c.S, from(m));
      }
      return b;
    }, on = (i, n, t, nrm, stride, at) => {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, n, t, nrm, stride, at);
    };
    c.p = put(A, nv * 12, (m) => m.p, 12);
    on(0, 3, gl.FLOAT, false, 12, 0);
    c.a = put(A, nv * 16, (m) => new Uint8Array(m.attr), 16);
    on(1, 2, gl.SHORT, true, 16, 0);
    on(2, 2, gl.FLOAT, false, 16, 4);
    on(3, 4, gl.UNSIGNED_BYTE, true, 16, 12);
    if (k) {
      put(A, nv * 8, (m) => m.skin, 8);
      gl.enableVertexAttribArray(4);
      gl.vertexAttribIPointer(4, 4, gl.UNSIGNED_BYTE, 8, 0);
      on(5, 4, gl.UNSIGNED_BYTE, true, 8, 4);
    }
    for (const i of k ? [6, 7, 8, 9] : [6, 7, 8]) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribDivisor(i, 1);
    }
    put(E, ni * c.S, (m) => {
      const at = this.geo.get(m).base;
      return short ? Uint16Array.from(m.i, (x) => x + at) : at ? m.i.map((x) => x + at) : m.i;
    });
    gl.bindVertexArray(null);
  }
  reshape(m, c) {
    const gl = this.gl, A = gl.ARRAY_BUFFER;
    gl.bindBuffer(A, c.p);
    gl.bufferData(A, m.p, gl.DYNAMIC_DRAW);
    gl.bindBuffer(A, c.a);
    gl.bufferData(A, new Uint8Array(m.attr), gl.DYNAMIC_DRAW);
  }
  drop(m) {
    const g = this.geo.get(m);
    if (!g) return;
    this.geo.delete(m);
    if (--g.c.left > 0) return;
    this.gl.deleteVertexArray(g.c.v);
    g.c.b.forEach((b) => this.gl.deleteBuffer(b));
  }
  // ---------- what can be seen ----------
  // With more than one strip, every strip gets its own list of what touches it. The list is kept: if neither the camera nor the
  // things have moved, last picture's is still right and nothing is worked out or sent.
  cull(W, v, bands = 1) {
    const gl = this.gl, slots = W.draws * bands;
    let K = v.kept;
    if (!K || K.by !== this) K = v.kept = { by: this, id: gl.createBuffer(), data: new Float32Array(32), cnt: new Uint32Array(0) };
    this.now = K;
    if (!this.fresh && K.tick && K.bands === bands && K.laid === W.layoutId && K.stir === W.stirred && v.data.every((x, i) => x === K.data[i] || i > 27))
      return;
    K.data.set(v.data);
    K.bands = bands;
    K.laid = W.layoutId;
    K.tick = W.tick;
    K.stir = W.stirred;
    const H = bands > 1 ? this.slabs(W, v.vp, bands) : null;
    let total = 0;
    gl.bindVertexArray(null);
    if (K.cnt.length < slots * 2 + 4) K.cnt = new Uint32Array(slots * 2 + 64);
    if (W.core) {
      const C = W.core, L = this.room ||= {
        cnt: new Nums(C, "u32", 64),
        tmp: new Nums(C, "u32", 2048),
        view: new Nums(C, "f32", 32),
        out: new Nums(C, "u32", 13 * 256)
      };
      L.cnt.grow(slots * 2 + 4);
      L.tmp.grow(W.items * bands * 3 + 8);
      L.view.v.set(v.data);
      const go = () => C.x.cull(
        W.N.xf.at,
        W.N.it.at,
        W.items,
        W.N.info.at,
        L.view.at,
        L.out.at,
        L.cnt.at,
        W.draws,
        L.tmp.at,
        bands | (this.tiled ? 256 : 0),
        H?.at || 0,
        L.out.v.length / 13 | 0
      );
      total = go();
      if (total > (L.out.v.length / 13 | 0)) {
        L.out.grow((total * 1.25 | 0) * 13 + 13);
        total = go();
      }
      K.cnt.set(L.cnt.v.subarray(0, slots * 2));
      this.send(K.id, L.out.v, total);
    } else {
      total = this.cullJS(W, v, bands, H?.v);
      K.cnt.set(this.cnt.subarray(0, slots * 2));
      this.send(K.id, this.streamJS(W, this.vis, total), total);
    }
    K.off = slots;
    K.n = total;
  }
  send(id, out, n) {
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, id);
    gl.bufferData(gl.ARRAY_BUFFER, out.subarray(0, Math.max(1, n) * 13), gl.DYNAMIC_DRAW);
  }
  streamJS(W, vis, n) {
    const o = new Uint32Array(Math.max(1, n) * 13), f = new Float32Array(o.buffer), s = new Int16Array(o.buffer), t = W.it, x = W.xf;
    for (let q = 0; q < n; q++) {
      const i = vis[q], a = t[i * 8 + 3] * 8, k = q * 13;
      for (let e = 0; e < 4; e++) f[k + e] = x[a + e];
      o[k + 4] = t[i * 8];
      o[k + 5] = t[i * 8 + 1];
      o[k + 6] = t[i * 8 + 2];
      o[k + 7] = t[i * 8 + 6];
      const y = x[a + 7] > 1.5, Q = y ? [0, Math.sin(x[a + 5] / 2), 0, Math.cos(x[a + 5] / 2)] : x.subarray(a + 4, a + 8);
      for (let e = 0; e < 4; e++) s[k * 2 + 16 + e] = Math.round(Q[e] * 32767);
      o[k + 10] = t[i * 8 + 5];
      o[k + 11] = i;
      o[k + 12] = t[i * 8 + 7];
    }
    return o;
  }
  // point the drawing at the first of a run
  from(k, skin) {
    const gl = this.gl, at = k * 52;
    gl.vertexAttribPointer(6, 4, gl.FLOAT, false, 52, at);
    gl.vertexAttribIPointer(7, 4, gl.UNSIGNED_INT, 52, at + 16);
    gl.vertexAttribIPointer(8, 4, gl.UNSIGNED_INT, 52, at + 32);
    if (skin) gl.vertexAttribIPointer(9, 1, gl.UNSIGNED_INT, 52, at + 48);
  }
  cullJS(W, v, bands, H) {
    const slots = W.draws * bands, cnt = this.cnt = new Uint32Array(slots * 2 + 4), d = v.data, u = v.u, mask = u[29], min = d[30], bias = u[31], t = W.it, g = W.itF, f = W.xf, cx = d[24], cy = d[25], cz = d[26], cw = d[27], S3 = [], I2 = [];
    for (let i = 0, n = W.items; i < n; i++) {
      const k = i * 8, fl = t[k + 4];
      if ((fl & mask) !== mask) continue;
      const b = W.batches[fl & 65535], m = b.mesh, e = t[k + 3] * 8, s = Math.abs(f[e + 3]), sx = g[k], sy = g[k + 1], sz = g[k + 2], c = m.center, off = Math.abs(c[0]) + Math.abs(c[1]) + Math.abs(c[2]), r = (m.radius + off) * Math.max(Math.abs(sx), Math.abs(sy), Math.abs(sz)) * s, x = f[e], y = f[e + 1], z = f[e + 2];
      if (!(r > 0)) continue;
      let ok = true;
      for (let p = 0; p < 24; p += 4)
        if (d[p] * x + d[p + 1] * y + d[p + 2] * z + d[p + 3] < -r) {
          ok = false;
          break;
        }
      if (!ok) continue;
      const size = r / Math.max(Math.hypot(x - cx, y - cy, z - cz), 1e-3) * cw;
      if (size < min) continue;
      const L = m.lodAt, q = b.draw + Math.min((size < L[2] ? 3 : size < L[1] ? 2 : size < L[0] ? 1 : 0) + bias, m.lods.length - 1);
      let from = 0, to = bands - 1;
      if (H && !W.infoU[b.id * 12 + 7]) {
        const R2 = r * 1.02;
        while (from < to && H[from * 4] * x + H[from * 4 + 1] * y + H[from * 4 + 2] * z + H[from * 4 + 3] > R2) from++;
        while (to > from && H[to * 4 - 4] * x + H[to * 4 - 3] * y + H[to * 4 - 2] * z + H[to * 4 - 1] < -R2) to--;
      }
      for (; from <= to; from++) {
        cnt[from * W.draws + q]++;
        S3.push(from * W.draws + q);
        I2.push(i);
      }
    }
    let at = 0;
    for (let q = 0; q < slots; q++) {
      cnt[slots + q] = at;
      at += cnt[q];
    }
    const vis = this.vis = new Uint32Array(at + 4), o = cnt.slice(slots, slots * 2);
    S3.forEach((q, k) => {
      vis[o[q]++] = I2[k];
    });
    return at;
  }
  // The edges between the strips, as planes that face up. Things that are close count as being on both sides.
  slabs(W, m, bands) {
    const n = (bands - 1) * 4, N2 = this.edges ||= new Nums(W.core, "f32", 64), H = N2.v;
    for (let o = 0; o < n; o += 4) {
      const y = (o / 4 + 1) * this.rows / this.high * 2 - 1;
      for (let q = 0; q < 4; q++) H[o + q] = m[q * 4 + 1] - y * m[q * 4 + 3];
      const l = 1 / (Math.hypot(H[o], H[o + 1], H[o + 2]) || 1);
      for (let q = 0; q < 4; q++) H[o + q] *= l;
    }
    return N2;
  }
  // ---------- drawing ----------
  // kind 0: the picture, 1: depth only, 2: another camera, 3: a mirror
  pick(W, flags, kind, patient, half2) {
    const h = W.hooks[flags >> 8], hooks = h ? { surface: h.surface?.glsl, shape: h.shape?.glsl } : {}, lean = this.lean || kind > 1, D = {
      SKIN: flags & SKIN,
      TEX: flags & TEX,
      MAPS: flags & MAPS,
      MASK: flags & MASK,
      BLEND: flags & BLEND && !(flags & WATER2),
      UNLIT: flags & UNLIT,
      WATER: flags & WATER2,
      SURFACE: h?.surface,
      SHAPE: h?.shape,
      FOG: true,
      DIRECT: !this.post || lean,
      LEAN: lean,
      PACKED: this.packed,
      FAST: !this.fine,
      GI: !!W.gi,
      EYE: kind > 1,
      CLIP: kind === 3,
      MATTE: h?.matte,
      HALF: half2
    }, b = half2 ? "b" : "";
    if (kind === 1) {
      const f = flags & (SKIN | MASK | (flags & MASK ? TEX : 0)) | (h?.shape ? flags & ~255 : 0);
      return this.prog("depth " + f + b, () => depthGLSL(D, h?.shape ? hooks : {}), patient);
    }
    return this.prog("scene " + flags + this.mode + kind + b, () => sceneGLSL(D, hooks), patient);
  }
  use(W, flags, kind, v, half2) {
    const gl = this.gl;
    const all = flags, late = W.tick > 3;
    if (flags >> 8 === 1 && W.wet > 0 && kind !== 1) flags &= 255;
    let p = half2 ? this.pick(W, flags, kind, late, true) : null;
    if (p && !p.bad) p.sides = 18;
    else {
      p = this.pick(W, flags, kind, late);
      if (!p && all !== flags) p = this.pick(W, all, kind, true);
      if (p?.bad || !p && flags >> 8) p = this.pick(W, flags & 255, kind, true);
    }
    if (!p || p.bad) return null;
    gl.useProgram(p.id);
    gl.uniformMatrix4fv(p.u.V, false, v.vp);
    if (p.u.eyeV) gl.uniform4fv(p.u.eyeV, v.eye);
    if (p.u.Y) gl.uniform1f(p.u.Y, this.y0);
    if (flags & DOUBLE || kind === 1 && flags & MASK) gl.disable(gl.CULL_FACE);
    else gl.enable(gl.CULL_FACE);
    if (flags & MASK && kind !== 1) {
      gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
      if (this.lean || kind > 1) gl.colorMask(true, true, true, false);
    } else {
      gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
      gl.colorMask(true, true, true, true);
    }
    return p;
  }
  set(s, W) {
    const gl = this.gl;
    s.list.forEach(
      (t, i) => this.bind(4 + i, gl.TEXTURE_2D, (t.eye ? t.eye.gl?.t : this.tex[t.id]) || this.tex[i === 1 ? W.flat.id : W.white.id])
    );
  }
  draw(W, v, kind, band = 0) {
    const gl = this.gl, dr = band * W.draws, K = this.now, off = K.off, cnt = K.cnt;
    let prev = null, ts, c, p;
    for (const b of W.order) {
      if (b.blend) continue;
      const m = b.mesh, g = this.geo.get(m);
      if (!g) continue;
      for (let k = 0; k < m.lods.length; k++) {
        const q = dr + b.draw + k, n = cnt[q];
        if (!n) continue;
        const f = b.half ? ~b.flags : b.flags;
        if (f !== prev) {
          p = this.use(W, b.flags, kind, v, b.half);
          prev = f;
          ts = null;
        }
        if (!p) break;
        if (b.texset !== ts) this.set(ts = b.texset, W);
        if (g.c !== c) {
          gl.bindVertexArray((c = g.c).v);
          gl.bindBuffer(gl.ARRAY_BUFFER, K.id);
        }
        this.from(cnt[off + q], m.pool);
        gl.drawElementsInstanced(gl.TRIANGLES, p.sides || m.lods[k].count, c.T, (g.first + m.lods[k].first) * c.S, n);
        this.stats.draws++;
      }
    }
    gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    gl.colorMask(true, true, true, true);
  }
  // a short list of things, one by one: see-through ones, what is in your hands, what gets a line around it
  runs(W, list, ids2, n, vp, before) {
    const gl = this.gl, C = W.core;
    gl.bindVertexArray(null);
    const B = this.B.few ||= { id: gl.createBuffer() };
    if (C) {
      const L = this.few ||= { ids: new Nums(C, "u32", 256), out: new Nums(C, "u32", 13 * 256) };
      L.ids.grow(n);
      L.out.grow(n * 13 + 13);
      L.ids.v.set(ids2.subarray(0, n));
      C.x.stream(W.N.xf.at, W.N.it.at, L.ids.at, n, L.out.at);
      this.send(B.id, L.out.v, n);
    } else this.send(B.id, this.streamJS(W, ids2, n), n);
    for (const r of list) {
      const b = r.b, m = b.mesh, l = m.lods[0], g = this.geo.get(m);
      if (!g || before(b) === false) continue;
      gl.bindVertexArray(g.c.v);
      gl.bindBuffer(gl.ARRAY_BUFFER, B.id);
      this.from(r.first, m.pool);
      gl.drawElementsInstanced(gl.TRIANGLES, l.count, g.c.T, (g.first + l.first) * g.c.S, r.n);
    }
  }
  listOf(W, set) {
    const out = [];
    let n = 0;
    if (this.held.length < set.size) this.held = new Uint32Array(set.size * 2);
    for (const i of [...set].sort((a, b) => W.it[a * 8 + 4] - W.it[b * 8 + 4])) {
      const b = W.batches[W.it[i * 8 + 4] & 65535], l = out[out.length - 1];
      this.held[n] = i;
      if (l && l.b === b) l.n++;
      else out.push({ b, first: n, n: 1 });
      n++;
    }
    return [out, n];
  }
  shadowMaps(W) {
    const gl = this.gl, S3 = W.set, n = Math.max(W.layers, S3.shadows ? S3.cascades : 1, 1), size = S3.shadows ? S3.shadowSize : 1, F = this.small ? gl.DEPTH_COMPONENT16 : gl.DEPTH_COMPONENT24;
    if (this.shadow && this.shadowSize === size && this.layers >= n) return false;
    if (this.shadow) gl.deleteTexture(this.shadow);
    this.layers = n;
    this.shadowSize = size;
    this.shadow = gl.createTexture();
    const A = gl.TEXTURE_2D_ARRAY;
    this.bind(9, A, this.shadow);
    gl.texStorage3D(A, 1, F, size, size, n);
    this.para(A, gl.LINEAR, gl.LINEAR);
    gl.texParameteri(A, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(A, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    W.shadowAge++;
    return true;
  }
  target(w, h, fmt, filter) {
    const gl = this.gl, t = gl.createTexture(), f = gl.createFramebuffer();
    this.bind(15, gl.TEXTURE_2D, t);
    gl.texStorage2D(gl.TEXTURE_2D, 1, fmt, w, h);
    this.para(gl.TEXTURE_2D, filter || gl.LINEAR, filter || gl.LINEAR);
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    if (fmt !== gl.DEPTH_COMPONENT24) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    const bytes = w * h * ({ [gl.RGBA16F]: 8, [gl.R8]: 1 }[fmt] || 4);
    this.held_ = (this.held_ || 0) + bytes;
    this.gone.push(() => {
      this.held_ -= bytes;
      gl.deleteTexture(t);
      gl.deleteFramebuffer(f);
    });
    return { t, f, w, h };
  }
  // Smoothed edges need four colours and four depths for every dot. For a whole iPad screen that is 180 MB, which is what gets a
  // page shut down. So phones and tablets use one strip of the screen, about two million dots, again and again: each strip is
  // drawn, smoothed and put in its place before the next one starts. The picture is the same, and small screens need one strip.
  strips(w, h) {
    return this.small ? Math.min(h, Math.ceil(h / Math.ceil(w * h / 205e4) / 8) * 8) : h;
  }
  smooth(w, h, fmt, deep) {
    const gl = this.gl, f = gl.createFramebuffer(), n = Math.min(this.msaa, this.samples), R2 = [[fmt, gl.COLOR_ATTACHMENT0]].concat(deep ? [[gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]] : []).map(([F, a]) => {
      const r = gl.createRenderbuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, f);
      gl.bindRenderbuffer(gl.RENDERBUFFER, r);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, F, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, a, gl.RENDERBUFFER, r);
      return r;
    }), bytes = w * h * n * ((fmt === gl.RGBA16F ? 8 : fmt === gl.R8 ? 1 : 4) + (deep ? 4 : 0)), free = () => {
      this.held_ -= bytes;
      gl.deleteFramebuffer(f);
      R2.forEach((r) => gl.deleteRenderbuffer(r));
    };
    this.held_ = (this.held_ || 0) + bytes;
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
      free();
      return null;
    }
    this.gone.push(free);
    return f;
  }
  size(w, h, W) {
    const see = this.wet, key = [w, h, this.ao, this.mode, this.msaa, see, this.airy].join();
    if (key === this.sized) return;
    this.sized = key;
    const gl = this.gl;
    this.gone?.forEach((f) => f());
    this.gone = [];
    this.hdr = this.depth = this.strip = this.ms = this.over = this.see = this.mid = this.mask = this.bloom = this.airT = null;
    this.high = this.rows = h;
    this.bands = 1;
    if (!this.post && !this.bare) return;
    const H = this.fmt, pair = (h2, deep2) => {
      const c = this.target(w, h2, H);
      if (deep2) {
        c.z = this.target(w, h2, gl.DEPTH_COMPONENT24, gl.NEAREST);
        gl.bindFramebuffer(gl.FRAMEBUFFER, c.f);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, c.z.t, 0);
      }
      return c;
    }, deep = this.ao || this.airy;
    if (this.msaa > 1) {
      const rows = this.strips(w, h);
      if (this.ms = this.smooth(w, rows, H, true)) {
        this.rows = rows;
        this.bands = Math.ceil(h / rows);
      }
    }
    if (this.ms && (this.bands > 1 || !this.post)) this.strip = pair(this.rows, deep);
    if (this.post || !this.ms) this.hdr = pair(h, deep || !this.ms);
    this.depth = this.hdr?.z;
    if (see) this.see = pair(this.rows, true);
    if (!this.post) return;
    const bw = Math.max(1, w >> 1), bh = Math.max(1, h >> 1), n = Math.max(1, Math.min(6, Math.floor(Math.log2(Math.min(bw, bh))) - 1)), G = this.half ? this.float ? gl.R11F_G11F_B10F : gl.RGBA16F : gl.RGBA8;
    this.bloom = Array.from({ length: n }, (_, k) => this.target(Math.max(1, bw >> k), Math.max(1, bh >> k), G));
    if (this.ao) this.aoT = [0, 1].map(() => this.target(bw, bh, gl.R8));
    if (this.airy) this.airT = [0, 1].map(() => this.target(Math.max(1, w >> 2), Math.max(1, h >> 2), this.HDR));
  }
  full(p, z = 0) {
    const gl = this.gl;
    gl.uniform1f(p.u.Z, z);
    gl.bindVertexArray(this.empty);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  calm() {
    const gl = this.gl;
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.SCISSOR_TEST);
  }
  solid() {
    const gl = this.gl;
    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.depthFunc(gl.LESS);
  }
  // ---------- light from the sky ----------
  bake(W) {
    const gl = this.gl, p = this.prog("bake", bakeGLSL), C = gl.TEXTURE_CUBE_MAP, K = 6 * 256 * 256 / (4 * Math.PI);
    gl.bindBuffer(gl.UNIFORM_BUFFER, this.B.Sky);
    gl.bufferSubData(gl.UNIFORM_BUFFER, 0, W.skyData);
    gl.useProgram(p.id);
    this.calm();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    const img = W.skyImage;
    let pic = null;
    if (img) {
      pic = gl.createTexture();
      this.bind(4, gl.TEXTURE_2D, pic);
      if (img.half) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, img.width, img.height, 0, gl.RGBA, gl.HALF_FLOAT, img.half);
      else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, img);
      this.para(gl.TEXTURE_2D, gl.LINEAR, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    } else this.bind(4, gl.TEXTURE_2D, this.tex[W.white.id] || this.none);
    const go = (t, mip, size, b, src, lo, hi) => {
      this.bind(10, C, src);
      if (src) {
        gl.texParameteri(C, gl.TEXTURE_BASE_LEVEL, lo);
        gl.texParameteri(C, gl.TEXTURE_MAX_LEVEL, hi);
      }
      gl.viewport(0, 0, size, size);
      for (let f = 0; f < 6; f++) {
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + f, t, mip);
        gl.uniform4f(p.u.B, f, b[0], b[1], b[2]);
        this.full(p);
      }
    };
    go(this.source, 0, 256, [0, 0, img ? 1 : 0], this.irr, 0, 0);
    for (let k = 1; k < 8; k++) go(this.source, k, 256 >> k, [0, 2 / (256 >> k - 1), 4], this.source, k - 1, k - 1);
    for (let k = 0; k < 6; k++) go(this.spec, k, 128 >> k, [Math.max(roughForMip(k), 0.03), K, 2], this.source, 0, 7);
    go(this.irr, 0, 16, [0, K, 3], this.source, 0, 7);
    this.allRound();
    W.skyDirty = false;
    if (pic) gl.deleteTexture(pic);
    this.domeAt = -1;
    W.skySeen = null;
  }
  // The light from all round as nine colours. They go straight from the chip into the numbers every program reads, so the page never waits.
  allRound() {
    const gl = this.gl, B = gl.UNIFORM_BUFFER;
    if (this.half && this.nine !== false) {
      const p = this.prog("bake", bakeGLSL), C = gl.TEXTURE_CUBE_MAP, t = this.nine ||= (() => {
        const t2 = gl.createTexture(), f = gl.createFramebuffer();
        this.bind(15, gl.TEXTURE_2D, t2);
        gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, 9, 1);
        gl.bindFramebuffer(gl.FRAMEBUFFER, f);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t2, 0);
        this.proof = 0;
        return { t: t2, f };
      })();
      gl.useProgram(p.id);
      this.calm();
      this.bind(10, C, this.irr);
      gl.texParameteri(C, gl.TEXTURE_BASE_LEVEL, 0);
      gl.texParameteri(C, gl.TEXTURE_MAX_LEVEL, 0);
      this.bind(4, gl.TEXTURE_2D, this.none);
      gl.bindFramebuffer(gl.FRAMEBUFFER, t.f);
      gl.viewport(0, 0, 9, 1);
      gl.uniform4f(p.u.B, 0, 0, 0, 6);
      this.full(p);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.B.Round);
      gl.readPixels(0, 0, 9, 1, gl.RGBA, gl.FLOAT, 0);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
      return;
    }
    const s = new Float32Array(36), n = 16, f32 = this.float, px = f32 ? new Float32Array(n * n * 4) : new Uint8Array(n * n * 4), k = f32 ? 1 : 1 / 255;
    let W = 0;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    for (let f = 0; f < 6; f++) {
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + f, this.irr, 0);
      gl.readPixels(0, 0, n, n, gl.RGBA, f32 ? gl.FLOAT : gl.UNSIGNED_BYTE, px);
      for (let i = 0; i < n * n; i++) {
        const a = (i % n + 0.5) / n * 2 - 1, b = ((i / n | 0) + 0.5) / n * 2 - 1, D = [
          [1, -b, -a],
          [-1, -b, a],
          [a, 1, b],
          [a, -1, -b],
          [a, -b, 1],
          [-a, -b, -1]
        ][f], q = Math.hypot(...D), w = 1 / q ** 3, [x, y, z] = D.map((v) => v / q);
        W += w;
        [1, 3 * y, 3 * z, 3 * x, 15 * x * y, 15 * y * z, 1.25 * (3 * z * z - 1), 15 * x * z, 3.75 * (x * x - y * y)].forEach((v, j) => {
          for (let c = 0; c < 3; c++) s[j * 4 + c] += px[i * 4 + c] * k * v * w;
        });
      }
    }
    gl.bindBuffer(B, this.B.Round);
    gl.bufferSubData(
      B,
      0,
      s.map((v) => v / W)
    );
  }
  // A while later, without holding anything up: did those nine colours really arrive? If a browser gets it wrong, the page works them out.
  prove() {
    if (++this.proof < 30) return;
    this.proof = -1;
    const gl = this.gl, a = new Float32Array(36);
    gl.bindBuffer(gl.UNIFORM_BUFFER, this.B.Round);
    gl.getBufferSubData(gl.UNIFORM_BUFFER, 0, a);
    if (a[3] > 0.9 && a[3] < 1.1 && a.every((v) => Number.isFinite(v))) return;
    this.nine = false;
    this.allRound();
  }
  // The colour of the sky from six sides, read back once, for the light that bounces (see light.js)
  skyColors(done) {
    const gl = this.gl, o = new Float32Array(18), px = new Float32Array(4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    for (let f = 0; f < 6; f++) {
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + f, this.irr, 0);
      if (this.float) gl.readPixels(8, 8, 1, 1, gl.RGBA, gl.FLOAT, px);
      o.set(px.subarray(0, 3), f * 3);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    done(o);
  }
  // The clouds: a picture of the whole sky dome. One small tile of it is painted again with every picture, so they drift and change for free.
  clouds(W) {
    const gl = this.gl, n = this.small ? 512 : 1024;
    if (!(W.skyData[20] > 0) || W.skyImage) return;
    if (!this.dome) {
      this.dome = gl.createTexture();
      this.bind(15, gl.TEXTURE_2D, this.dome);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, n, n);
      this.para(gl.TEXTURE_2D, gl.LINEAR, gl.LINEAR);
      this.domeF = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.domeF);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.dome, 0);
      this.domeAt = -1;
    }
    const p = this.prog("bake", bakeGLSL), all = this.domeAt < 0, k = all ? 0 : this.domeAt, s = n / 8;
    if (!all && !W.skyData[22]) return;
    this.domeAt = (k + 1) % 64;
    gl.useProgram(p.id);
    this.calm();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.domeF);
    gl.viewport(0, 0, n, n);
    this.bind(10, gl.TEXTURE_CUBE_MAP, this.irr);
    this.bind(4, gl.TEXTURE_2D, this.none);
    if (!all) {
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor((k & 7) * s, (k >> 3) * s, s, s);
    }
    gl.uniform4f(p.u.B, 0, W.time, 0, 5);
    this.full(p);
    gl.disable(gl.SCISSOR_TEST);
  }
  // ---------- a frame ----------
  frame(W, w, h) {
    const gl = this.gl;
    if (this.lost || gl.isContextLost()) return;
    if (this.proof >= 0) this.prove();
    const S3 = W.set, L = W.look, three = W.items > 0 || W.force3D, t2 = gl.TEXTURE_2D;
    if (this.sq && ++this.sq.idle > 300) this.squeezeDone();
    this.busy = false;
    this.post = !!S3.post;
    this.lean = this.post && (S3.hdr === false || !this.half);
    this.packed = this.post && !this.lean && this.float;
    this.fmt = !this.post || this.lean ? gl.RGBA8 : this.packed ? gl.R11F_G11F_B10F : gl.RGBA16F;
    this.fine = S3.softShadows !== false;
    this.mode = (this.post ? this.lean ? "l" : "h" : "d") + (this.fine ? "f" : "") + (W.gi ? "g" : "");
    this.msaa = S3.msaa;
    this.ao = this.post && !!S3.ao && L.ao > 0 && !W.camera.ortho;
    this.airy = this.post && !!W.air && !W.camera.ortho;
    const k = this.post ? S3.scale || 1 : 1, rw = Math.max(2, Math.round(w * k)), rh = Math.max(2, Math.round(h * k));
    this.stats.draws = this.y0 = 0;
    let under = null;
    for (const f of W.fns) if (f.on) f.run(W);
    if (three) {
      W.setup(rw, rh, true);
      if (this.shadowMaps(W)) W.setup(rw, rh, true);
      W.sortBlend();
      this.wet = W.blendRuns.some((r) => r.b.flags & WATER2);
      this.sync(W);
      if (W.skyDirty) this.bake(W);
      if (S3.sky) this.clouds(W);
      this.size(rw, rh, W);
      const T2 = this.T, send = (F) => {
        gl.bindBuffer(gl.UNIFORM_BUFFER, this.B.Frame);
        gl.bufferSubData(gl.UNIFORM_BUFFER, 0, F);
      };
      const data = () => {
        this.bind(2, t2, T2.mat.id);
        this.bind(3, t2, T2.pal.id);
      }, light = () => {
        this.bind(9, gl.TEXTURE_2D_ARRAY, this.shadow);
        this.bind(10, gl.TEXTURE_CUBE_MAP, this.spec);
        this.bind(12, t2, (T2.light || T2.mat).id);
        this.bind(13, t2, (T2.cell || this.zero()).id);
        this.bind(14, gl.TEXTURE_3D, this.giT);
      };
      send(W.frame);
      data();
      this.solid();
      this.bind(9, gl.TEXTURE_2D_ARRAY, null);
      if (W.views.some((v, i) => i && i < W.viewCount && !v.skip)) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowF ||= gl.createFramebuffer());
        gl.drawBuffers([gl.NONE]);
        gl.enable(gl.POLYGON_OFFSET_FILL);
        gl.polygonOffset(1.6, this.small ? 1 : 2);
        gl.viewport(0, 0, this.shadowSize, this.shadowSize);
        for (let i = 1; i < W.viewCount; i++) {
          const v = W.views[i];
          if (v.skip) continue;
          gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, this.shadow, 0, v.layer);
          gl.clear(gl.DEPTH_BUFFER_BIT);
          this.cull(W, v);
          data();
          this.draw(W, v, 1);
        }
        gl.disable(gl.POLYGON_OFFSET_FILL);
      }
      for (const e of W.eyes)
        if (e.live) {
          send(e.frame);
          this.eye(W, e, data, light);
          if (e === W.eyes[W.eyes.length - 1]) send(W.frame);
        }
      if (W.eyes.length) send(W.frame);
      const own2 = this.post || this.bare, out = own2 ? this.ms || this.hdr.f : null, c = W.background || W.fog.color, v0 = W.views[0], n = this.bands, bg = this.lean && this.post ? this.shown(W, c) : c;
      this.cull(W, v0, n);
      for (let b = 0; b < n; b++) {
        const y = this.y0 = b * this.rows;
        gl.bindFramebuffer(gl.FRAMEBUFFER, out);
        gl.viewport(0, -y, rw, rh);
        this.solid();
        gl.clearColor(bg[0], bg[1], bg[2], this.lean ? 0 : c[3] ?? 1);
        gl.clearDepth(1);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        data();
        light();
        this.draw(W, v0, 0, b);
        this.extras(W, { out, y, rw, rh, data, light, kind: 0, vp: W.vp });
        if (!this.post && W.lists.length) this.overlay(W, w, h, out, y);
        if (own2) this.settle(rw, rh, y);
      }
      this.y0 = 0;
      if (this.post) under = this.finish(W, w, h, rw, rh, data);
    } else {
      gl.bindVertexArray(null);
      for (const t of W.newTextures) this.texture(t);
      W.newTextures.length = 0;
      const c = W.background || [0, 0, 0, S3.transparent ? 0 : 1];
      under = (out, y) => {
        gl.bindFramebuffer(gl.FRAMEBUFFER, out);
        gl.viewport(0, -y, w, h);
        gl.clearColor(c[0], c[1], c[2], c[3] ?? 1);
        gl.clear(gl.COLOR_BUFFER_BIT);
      };
    }
    if (under && !this.softly(W, w, h, under)) {
      under(null, 0);
      if (W.lists.length) this.overlay(W, w, h, null, 0);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.depthMask(true);
  }
  shown(W, c) {
    const e = W.look.exposure;
    return toneOf([c[0] * e, c[1] * e, c[2] * e], W.look.tone).map((y) => y <= 31308e-7 ? y * 12.92 : 1.055 * y ** (1 / 2.4) - 0.055);
  }
  // another camera's picture (see World.look2)
  eye(W, e, data, light) {
    const gl = this.gl;
    let G = e.gl;
    if (!G || G.w !== e.w || G.h !== e.h) {
      const was = this.gone;
      G?.free.forEach((f) => f());
      this.gone = [];
      const m = this.msaa;
      this.msaa = 4;
      G = e.gl = this.target(e.w, e.h, gl.RGBA8);
      G.ms = this.smooth(e.w, e.h, gl.RGBA8, true);
      this.msaa = m;
      G.free = this.gone;
      this.gone = was;
    }
    const kind = e.mirror ? 3 : 2, c = this.shown(W, W.background || W.fog.color);
    this.cull(W, e.view);
    gl.bindFramebuffer(gl.FRAMEBUFFER, G.ms || G.f);
    gl.viewport(0, 0, e.w, e.h);
    this.solid();
    gl.clearColor(c[0], c[1], c[2], 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    data();
    light();
    this.draw(W, e.view, kind);
    this.extras(W, { kind, vp: e.view.vp, data, light });
    this.calm();
    if (G.ms) this.resolve(G.ms, G.f, e.w, e.h, false);
  }
  // Smooths what has just been drawn and puts it where it belongs.
  settle(w, h, y) {
    const deep = this.ao || this.airy;
    this.calm();
    if (this.ms) this.resolve(this.ms, (this.strip || this.hdr).f, w, this.rows, deep);
    const from = this.strip || (this.post ? null : this.hdr);
    if (from) this.lay(from, this.post ? this.hdr.f : null, y, w, Math.min(this.rows, h - y), deep);
  }
  resolve(ms, to, w, h, deep) {
    const gl = this.gl;
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, ms);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, to);
    gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    if (deep) gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.DEPTH_BUFFER_BIT, gl.NEAREST);
  }
  lay(from, to, y, w, n, deep) {
    const gl = this.gl, p = this.prog("lay" + !!deep, () => layGLSL(deep));
    gl.bindFramebuffer(gl.FRAMEBUFFER, to);
    gl.viewport(0, y, w, n);
    gl.useProgram(p.id);
    this.bind(4, gl.TEXTURE_2D, from.t);
    if (deep) {
      this.bind(7, gl.TEXTURE_2D, from.z.t);
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(true);
      gl.depthFunc(gl.ALWAYS);
    }
    gl.uniform1f(p.u.Y, y);
    this.full(p);
    gl.disable(gl.DEPTH_TEST);
  }
  // Pictures (sprites, images) have hard edges, so where the screen has no smoothing of its own they are drawn in a smoothed strip,
  // on top of what is under them. Words and shapes have soft edges already and go straight to the screen.
  softly(W, w, h, under) {
    if (!this.bare || !(W.set.msaa > 1) || !W.lists.some((l) => l.n && !l.hidden && (l.pics || l.kind === "sprites"))) return false;
    const gl = this.gl, id = w + "," + h;
    this.gone ||= [];
    this.msaa = W.set.msaa;
    if (this.over?.id !== id) {
      this.over?.free.forEach((f) => f());
      const was = this.gone, rows = this.strips(w, h), K2 = this.over = { id, rows, free: this.gone = [] };
      if (K2.ms = this.smooth(w, rows, gl.RGBA8)) K2.s = this.target(w, rows, gl.RGBA8);
      this.gone = was;
      this.gone.push(() => this.over === K2 && K2.free.forEach((f) => f()));
    }
    const K = this.over;
    if (!K.ms) return false;
    for (let y = 0; y < h; y += K.rows) {
      this.y0 = y;
      under(K.ms, y);
      this.overlay(W, w, h, K.ms, y);
      this.resolve(K.ms, K.s.f, w, K.rows, false);
      this.calm();
      this.lay(K.s, null, y, w, Math.min(K.rows, h - y), false);
    }
    this.y0 = 0;
    return true;
  }
  // everything after the solid things: sky, water, see-through things, particles, splats, lines
  extras(W, o) {
    const gl = this.gl, t2 = gl.TEXTURE_2D, kind = o.kind, lean = this.lean || kind > 1, D = { DIRECT: !this.post || lean, LEAN: lean, PACKED: this.packed && !lean }, tag = kind > 1 ? "l" : this.mode[0], mix = () => {
      gl.enable(gl.BLEND);
      if (lean) gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE_MINUS_SRC_ALPHA);
      else gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    }, S3 = W.set;
    if (W.held.size && kind < 1) {
      const [l, n] = this.listOf(W, W.held);
      gl.depthRange(0, 0.03);
      this.runs(W, l, this.held, n, o.vp, (b) => {
        if (!this.use(W, b.flags, 0, o)) return false;
        this.set(b.texset, W);
      });
      gl.depthRange(0, 1);
      gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
      gl.colorMask(true, true, true, true);
    }
    if (S3.sky) {
      const p = this.prog("sky" + tag, () => skyGLSL(D));
      gl.useProgram(p.id);
      gl.depthMask(false);
      gl.depthFunc(gl.LEQUAL);
      gl.disable(gl.CULL_FACE);
      this.bind(10, gl.TEXTURE_CUBE_MAP, this.source);
      this.bind(5, t2, this.dome || this.none);
      this.full(p, 1);
      this.bind(10, gl.TEXTURE_CUBE_MAP, this.spec);
    }
    gl.depthMask(false);
    gl.depthFunc(gl.LEQUAL);
    if (W.blendRuns.length) {
      let n = 0, copied = false;
      for (const r of W.blendRuns) n += r.n;
      mix();
      this.runs(W, W.blendRuns, W.blendIds, n, o.vp, (b) => {
        const wet = b.flags & WATER2;
        if (wet && kind) return false;
        if (wet && !copied && this.see) {
          copied = true;
          this.calm();
          if (this.ms) this.resolve(this.ms, this.see.f, o.rw, this.rows, true);
          else this.resolve(this.hdr.f, this.see.f, o.rw, o.rh, true);
          gl.bindFramebuffer(gl.FRAMEBUFFER, o.out);
          gl.viewport(0, -o.y, o.rw, o.rh);
          gl.enable(gl.DEPTH_TEST);
          gl.depthFunc(gl.LEQUAL);
          mix();
        }
        const p = this.use(W, b.flags, kind, o);
        if (!p) return false;
        if (wet) {
          const e = b.mesh.eye || W.itemMat[W.blendIds[0]] && this.mirrorOf(W, b);
          gl.disable(gl.BLEND);
          gl.depthMask(true);
          this.bind(5, t2, this.see.t);
          this.bind(6, t2, this.see.z.t);
          this.bind(7, t2, e?.gl?.t || this.none);
          gl.uniform4f(p.u.R, o.rw, Math.min(this.rows, o.rh - o.y), o.rw, this.rows);
        } else {
          gl.enable(gl.BLEND);
          gl.depthMask(false);
          this.set(b.texset, W);
        }
      });
      gl.depthMask(false);
      mix();
      gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
      gl.colorMask(true, true, true, true);
    }
    gl.disable(gl.CULL_FACE);
    mix();
    for (const s of W.splats) if (s.on && s.n) this.splats(W, s, D, tag);
    if (W.partEnd > W.time) {
      const p = this.prog("part" + tag, () => particleGLSL(D));
      this.data("parts", W.parts, W.parts.length / 4, W.partLo * 4, W.partHi * 4 + 3, true);
      W.partLo = Infinity;
      W.partHi = -1;
      gl.useProgram(p.id);
      this.bind(0, t2, this.T.parts.id);
      this.quads(W.partMax);
      gl.drawElements(gl.TRIANGLES, W.partMax * 6, gl.UNSIGNED_INT, 0);
    }
    if (W.lineCount && !kind) {
      const p = this.prog("line" + tag, () => lineGLSL(D));
      this.data("lines", W.lines, W.lines.length / 4, 0, o.y ? -1 : W.lineCount * 2 - 1, true);
      gl.useProgram(p.id);
      this.bind(0, t2, this.T.lines.id);
      if (W.linesOnTop) gl.disable(gl.DEPTH_TEST);
      this.quads(W.lineCount);
      gl.drawElements(gl.TRIANGLES, W.lineCount * 6, gl.UNSIGNED_INT, 0);
      gl.enable(gl.DEPTH_TEST);
    }
  }
  zero() {
    const gl = this.gl;
    if (!this.nil) {
      this.nil = { id: gl.createTexture() };
      this.bind(15, gl.TEXTURE_2D, this.nil.id);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32UI, 1, 1);
      this.para(gl.TEXTURE_2D, gl.NEAREST, gl.NEAREST);
    }
    return this.nil;
  }
  mirrorOf(W, b) {
    for (const i of W.blendItems) if ((W.it[i * 8 + 4] & 65535) === b.id) return W.itemMat[i]?.eye;
    return null;
  }
  splats(W, s, D, tag) {
    const gl = this.gl, G = s.gl ||= {};
    if (!G.t) {
      G.t = gl.createTexture();
      this.bind(15, gl.TEXTURE_2D, G.t);
      this.plain();
      const rows = Math.ceil(s.n * 2 / 2048);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32UI, 2048, rows);
      this.para(gl.TEXTURE_2D, gl.NEAREST, gl.NEAREST);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 2048, rows, gl.RGBA_INTEGER, gl.UNSIGNED_INT, s.data);
      G.v = gl.createVertexArray();
      G.o = gl.createBuffer();
      G.i = gl.createBuffer();
      gl.bindVertexArray(G.v);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, G.i);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array([0, 1, 2, 2, 1, 3]), gl.STATIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, G.o);
      gl.enableVertexAttribArray(6);
      gl.vertexAttribIPointer(6, 1, gl.UNSIGNED_INT, 4, 0);
      gl.vertexAttribDivisor(6, 1);
      G.at = -1;
    }
    if (G.at !== s.sorted) {
      G.at = s.sorted;
      gl.bindVertexArray(null);
      gl.bindBuffer(gl.ARRAY_BUFFER, G.o);
      gl.bufferData(gl.ARRAY_BUFFER, s.order, gl.DYNAMIC_DRAW);
    }
    const p = this.prog("splat" + tag, () => splatGLSL(D));
    gl.useProgram(p.id);
    gl.uniformMatrix4fv(p.u.M, false, s.matrix);
    this.bind(0, gl.TEXTURE_2D, G.t);
    gl.bindVertexArray(G.v);
    gl.drawElementsInstanced(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0, s.show);
    gl.bindVertexArray(null);
  }
  quads(n) {
    const gl = this.gl;
    gl.bindVertexArray(this.quadVao ||= gl.createVertexArray());
    if (n > this.quadN) {
      this.quadN = Math.max(n, this.quadN * 2, 1024);
      const I2 = new Uint32Array(this.quadN * 6);
      for (let i = 0, k = 0, v = 0; i < this.quadN; i++, v += 4) {
        I2[k++] = v;
        I2[k++] = v + 1;
        I2[k++] = v + 2;
        I2[k++] = v + 2;
        I2[k++] = v + 1;
        I2[k++] = v + 3;
      }
      this.quadBuf ||= gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.quadBuf);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, I2, gl.STATIC_DRAW);
    }
  }
  // ---------- finishing ----------
  finish(W, w, h, rw, rh, data) {
    const gl = this.gl, L = W.look, t2 = gl.TEXTURE_2D;
    this.calm();
    const run = (kind, out, src, P, P2, add, y = 0) => {
      const p = this.prog("post" + kind, () => postGLSL({ [kind]: true, SIMPLE: kind === "SHARP" || kind === "LINES" }));
      gl.useProgram(p.id);
      gl.bindFramebuffer(gl.FRAMEBUFFER, out ? out.f : null);
      gl.viewport(0, -y, out?.w || w, out?.h || h);
      if (p.u.Y) gl.uniform1f(p.u.Y, y);
      if (src) this.bind(4, t2, src.t);
      if (p.u.P) gl.uniform4fv(p.u.P, P);
      if (p.u.P2) gl.uniform4fv(p.u.P2, P2);
      if (add) {
        gl.enable(gl.BLEND);
        if (add === 1) gl.blendFunc(gl.ONE, gl.ONE);
        else gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      }
      this.full(p);
      gl.disable(gl.BLEND);
    }, B = this.bloom, n = B.length;
    if (this.depth) this.bind(7, t2, this.depth.t);
    if (this.ao) {
      run("AO", this.aoT[0], null, [L.aoRadius, L.ao, 0, 180], [W.frame[23], W.frame[27], this.aoT[0].w, this.aoT[0].h]);
      run("AOBLUR", this.aoT[1], this.aoT[0]);
    }
    if (this.airy) {
      const p = this.prog("air", airGLSL), a = this.airT;
      gl.useProgram(p.id);
      gl.bindFramebuffer(gl.FRAMEBUFFER, a[0].f);
      gl.viewport(0, 0, a[0].w, a[0].h);
      this.bind(9, gl.TEXTURE_2D_ARRAY, this.shadow);
      this.bind(12, t2, (this.T.light || this.T.mat).id);
      this.full(p);
      run("AIRBLUR", a[1], a[0]);
    }
    const bloom = L.bloom > 0;
    if (bloom) {
      run(this.lean ? "BRIGHTL" : "BRIGHT", B[0], this.hdr, [L.threshold, 0, 0, 0]);
      for (let k = 1; k < n; k++) run("DOWN", B[k], B[k - 1]);
      for (let k = n - 1; k > 0; k--) run("UP", B[k - 1], B[k], [1, 0, 0, 0], null, 1);
    }
    let mask = null;
    if (W.lined.size) {
      mask = this.mask ||= Object.assign(this.target(rw, rh, gl.RGBA8), { ms: this.smooth(rw, rh, gl.RGBA8) });
      const [l, c] = this.listOf(W, W.lined);
      gl.bindFramebuffer(gl.FRAMEBUFFER, mask.ms || mask.f);
      gl.viewport(0, 0, rw, rh);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      data();
      this.runs(W, l, this.held, c, W.vp, (b) => {
        const sh = W.hooks[b.flags >> 8]?.shape, p = this.prog("mask" + (b.flags & SKIN) + (sh ? b.flags >> 8 : ""), () => {
          const [v] = depthGLSL({ SKIN: b.flags & SKIN, SHAPE: !!sh }, sh ? { shape: sh.glsl } : {});
          return [v, "#version 300 es\nprecision mediump float; out vec4 o; void main() { o = vec4(1.0); }"];
        });
        gl.useProgram(p.id);
        gl.uniformMatrix4fv(p.u.V, false, W.vp);
      });
      if (mask.ms) this.resolve(mask.ms, mask.f, rw, rh, false);
    }
    const small = rw !== w || rh !== h;
    if (small) this.mid ||= this.target(rw, rh, gl.RGBA8);
    const fin = (out, y) => {
      this.calm();
      this.bind(5, t2, bloom ? B[0].t : this.none);
      this.bind(6, t2, this.airy ? this.airT[1].t : this.none);
      this.bind(8, t2, this.ao ? this.aoT[1].t : this.tex[W.white.id]);
      run(
        this.lean ? "FINALL" : "FINAL",
        out,
        this.hdr,
        [bloom ? L.bloom : 0, L.vignette, L.grain, this.ao ? 1 : 0],
        [L.fringe * 0.01, L.sharpen, this.airy ? 1 : 0, 0],
        0,
        y
      );
    };
    if (small) fin(this.mid, 0);
    return (out, y) => {
      if (small) {
        this.calm();
        run("SHARP", { f: out }, this.mid, [W.set.crisp ?? 0.35, 0, 0, 0], null, 0, y);
      } else fin({ f: out }, y);
      if (mask) {
        const c = W.lineColor;
        run("LINES", { f: out }, mask, c, [W.lineWidth * rw / w * (W.dpr || 1), 0, 0, 0], 2, y);
      }
      this.shows(W, w, h, out, y);
    };
  }
  // pictures from other cameras, laid over the screen
  shows(W, w, h, out, y) {
    const gl = this.gl;
    for (const e of W.eyes) {
      const s = e.on && e.gl && e.place;
      if (!s) continue;
      const p = this.prog("blit", blitGLSL), d = W.dpr || 1;
      gl.useProgram(p.id);
      gl.bindFramebuffer(gl.FRAMEBUFFER, out);
      gl.viewport(s.x * d, h - (s.y + s.h) * d - y, s.w * d, s.h * d);
      this.bind(4, gl.TEXTURE_2D, e.gl.t);
      gl.uniform4f(p.u.P, s.w * d, s.h * d, (s.round || 0) * d, (s.border || 0) * d);
      gl.uniform4f(p.u.P2, ...(s.line || [1, 1, 1]).slice(0, 3), s.border ? 1 : 0);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      this.full(p);
      gl.disable(gl.BLEND);
    }
  }
  // ---------- 2D ----------
  sheet(W) {
    const gl = this.gl, A = W.atlas, X = gl.TEXTURE_2D_ARRAY;
    if (!A.layers) A.layers = 1;
    if (!this.atlas || this.sheets < A.layers) {
      if (this.atlas) gl.deleteTexture(this.atlas);
      this.atlas = gl.createTexture();
      this.sheets = Math.max(A.layers, (this.sheets || 0) * 2);
      this.bind(4, X, this.atlas);
      gl.texStorage3D(X, 4, gl.RGBA8, A.size, A.size, this.sheets);
      this.para(X, gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR);
      A.uploads = [...A.sheets];
    } else this.bind(4, X, this.atlas);
    if (!A.uploads.length) return;
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    let mip = false;
    for (const u of A.uploads) {
      gl.texSubImage3D(X, 0, u.x, u.y, u.layer, u.w, u.h, 1, gl.RGBA, gl.UNSIGNED_BYTE, u.source);
      mip ||= !u.glyph;
    }
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    A.uploads.length = 0;
    if (mip) gl.generateMipmap(X);
  }
  overlay(W, w, h, out, y) {
    const gl = this.gl;
    gl.bindVertexArray(null);
    this.sheet(W);
    gl.bindFramebuffer(gl.FRAMEBUFFER, out);
    gl.viewport(0, -y, w, h);
    this.calm();
    gl.enable(gl.BLEND);
    for (const l of W.lists) {
      if (!l.n || l.hidden) continue;
      if (l.mode === "add") gl.blendFunc(gl.ONE, gl.ONE);
      else if (l.mode === "multiply") gl.blendFunc(gl.DST_COLOR, gl.ZERO);
      else gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      const sp = l.kind === "sprites", A = "l" + l.id;
      if (sp) {
        this.sprites(l, w, h);
        continue;
      }
      const d = l.data, f = l.clips;
      gl.bindVertexArray(null);
      const a = this.data(A, d, d.length / 4, 0, l.dirty ? l.n * 4 - 1 : -1, true), b = this.data(A + "f", f, f.length / 4, 0, l.fixedDirty ? f.length / 4 - 1 : -1, true);
      l.dirty = l.fixedDirty = false;
      const p = this.prog("quads", quadGLSL);
      gl.useProgram(p.id);
      this.bind(0, gl.TEXTURE_2D, a);
      this.bind(1, gl.TEXTURE_2D, b);
      this.bind(4, gl.TEXTURE_2D_ARRAY, this.atlas);
      gl.bindBuffer(gl.UNIFORM_BUFFER, this.B.View2);
      gl.bufferSubData(gl.UNIFORM_BUFFER, 0, l.view(w, h));
      this.quads(l.n);
      gl.drawElements(gl.TRIANGLES, l.n * 6, gl.UNSIGNED_INT, 0);
    }
    gl.disable(gl.BLEND);
  }
  sprites(l, w, h) {
    const gl = this.gl, A = gl.ARRAY_BUFFER, E = gl.ELEMENT_ARRAY_BUFFER, n = l.n, room = n + 3 & ~3, C = l.W?.core?.x ? l.W.core : null;
    let b = this.listBuf.get(l), I2 = this.quadI;
    if (!n) return;
    if (!I2 || I2.n < n) {
      gl.bindVertexArray(null);
      I2 = this.quadI ||= { id: gl.createBuffer() };
      I2.n = Math.max(1024, Math.ceil(n * 1.3));
      const ix = new Uint32Array(I2.n * 6);
      for (let i = 0, k = 0; i < I2.n; i++) {
        const q = i * 4;
        ix[k++] = q;
        ix[k++] = q + 1;
        ix[k++] = q + 2;
        ix[k++] = q + 2;
        ix[k++] = q + 1;
        ix[k++] = q + 3;
      }
      gl.bindBuffer(E, I2.id);
      gl.bufferData(E, ix, gl.STATIC_DRAW);
    }
    if (!b) {
      this.listBuf.set(l, b = { v: gl.createVertexArray(), a: gl.createBuffer(), f: gl.createBuffer() });
      gl.bindVertexArray(b.v);
      gl.bindBuffer(E, I2.id);
      gl.bindBuffer(A, b.a);
      for (let i = 0; i < 4; i++) gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 8, 0);
      gl.bindBuffer(A, b.f);
      gl.vertexAttribPointer(1, 2, gl.UNSIGNED_SHORT, true, 12, 0);
      gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, 12, 4);
      gl.vertexAttribIPointer(3, 1, gl.UNSIGNED_INT, 12, 8);
      l.dirty = l.fixedDirty = true;
    }
    gl.bindVertexArray(null);
    if (l.fixedDirty) l.dirty = true;
    const O = C ? this.corn ||= new Nums(C, "u32", 1024 * 12) : this.cornJS?.length >= room * 12 ? this.cornJS : this.cornJS = new Uint32Array(room * 12);
    if (C) O.grow(room * 12);
    if (l.fixedDirty) {
      if (C) C.x.faces(l.N.fixed.at, n, O.at);
      else
        for (let i = 0; i < n; i++) {
          const f = l.fixed, k = i * 8, o = i * 12, a = f[k + 2], c = f[k + 3];
          O[o] = a;
          O[o + 3] = c & 65535 | a & 4294901760;
          O[o + 6] = a & 65535 | c & 4294901760;
          O[o + 9] = c;
          for (let e = 1; e < 12; e += 3) {
            O[o + e] = f[k + 4];
            O[o + e + 1] = f[k + 5];
          }
        }
      gl.bindBuffer(A, b.f);
      gl.bufferData(A, (C ? O.v : O).subarray(0, n * 12), gl.DYNAMIC_DRAW);
    }
    if (l.dirty) {
      if (C) C.x.corners(l.N.xf.at, l.N.fixed.at, n, O.at);
      else {
        const o = new Float32Array(O.buffer), x = l.xf, z = l.fixedF;
        for (let i = 0; i < n; i++) {
          const k = i * 4, X2 = x[k], Y = x[k + 1], s = x[k + 3] / 2, c = Math.cos(x[k + 2]) * s, q = Math.sin(x[k + 2]) * s, W = z[i * 8], H = z[i * 8 + 1], ax = c * W, ay = q * W, bx = q * H, by = c * H, p2 = i * 8;
          o[p2] = X2 - ax + bx;
          o[p2 + 1] = Y - ay - by;
          o[p2 + 2] = X2 + ax + bx;
          o[p2 + 3] = Y + ay - by;
          o[p2 + 4] = X2 - ax - bx;
          o[p2 + 5] = Y - ay + by;
          o[p2 + 6] = X2 + ax - bx;
          o[p2 + 7] = Y + ay + by;
        }
      }
      gl.bindBuffer(A, b.a);
      gl.bufferData(A, (C ? O.v : O).subarray(0, n * 8), gl.DYNAMIC_DRAW);
    }
    l.dirty = l.fixedDirty = false;
    const mip = l.pixel ? 0 : l.mip(), X = gl.TEXTURE_2D_ARRAY, own2 = mip >= 0 && this.alone(l, b, mip), p = this.prog("sprites" + !!own2, () => spriteGLSL(!!own2));
    gl.useProgram(p.id);
    if (own2) {
      this.bind(4, gl.TEXTURE_2D, b.t);
      gl.uniform4fv(p.u.R, own2);
    } else this.bind(4, X, this.atlas);
    gl.uniform1f(p.u.L, mip);
    if (own2) {
    } else if (l.pixel) {
      gl.texParameteri(X, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(X, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    } else if (mip >= 0) gl.texParameteri(X, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_NEAREST);
    gl.bindBuffer(gl.UNIFORM_BUFFER, this.B.View2);
    gl.bufferSubData(gl.UNIFORM_BUFFER, 0, l.view(w, h));
    gl.bindVertexArray(b.v);
    gl.drawElements(gl.TRIANGLES, n * 6, gl.UNSIGNED_INT, 0);
    gl.bindVertexArray(null);
    if (!own2) this.para(X, gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR);
  }
  // A big group of sprites gets its picture on its own, at just the size it is shown. Reading that is much quicker than reading the sheet.
  alone(l, b, mip) {
    const gl = this.gl, r = l.region, T2 = gl.TEXTURE_2D, S3 = 2048 >> mip, key = mip + "," + this.sheets + l.pixel;
    if (!r || r.layer > 255) return null;
    const x = Math.max(0, Math.floor((r.uv[0] * 2048 - 0.5) / 2 ** mip) - 1), y = Math.max(0, Math.floor((r.uv[1] * 2048 - 0.5) / 2 ** mip) - 1), w = Math.min(S3 - x, Math.ceil(r.w / 2 ** mip) + 3), h = Math.min(S3 - y, Math.ceil(r.h / 2 ** mip) + 3);
    if (b.key !== key) {
      b.key = key;
      if (b.t) gl.deleteTexture(b.t);
      b.t = gl.createTexture();
      this.bind(4, T2, b.t);
      gl.texStorage2D(T2, 1, gl.RGBA8, w, h);
      this.para(T2, l.pixel ? gl.NEAREST : gl.LINEAR, l.pixel ? gl.NEAREST : gl.LINEAR);
      const was = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.readF ||= gl.createFramebuffer());
      gl.framebufferTextureLayer(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, this.atlas, mip, r.layer & 255);
      gl.copyTexSubImage2D(T2, 0, 0, 0, x, y, w, h);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, was);
      b.R = new Float32Array([S3 / w, S3 / h, -x / w, -y / h]);
    }
    return b.R;
  }
  forget(l) {
    const b = this.listBuf.get(l), gl = this.gl;
    if (b) {
      if (b.t) gl.deleteTexture(b.t);
      gl.deleteVertexArray(b.v);
      gl.deleteBuffer(b.a);
      gl.deleteBuffer(b.f);
      this.listBuf.delete(l);
    }
    for (const k of ["l" + l.id, "l" + l.id + "f"])
      if (this.T[k]) {
        this.gl.deleteTexture(this.T[k].id);
        delete this.T[k];
      }
  }
  forgetEye(e) {
    e.gl?.free?.forEach((f) => f());
    e.gl = null;
  }
  forgetSplats(s) {
    const G = s.gl, gl = this.gl;
    if (G?.t) {
      gl.deleteTexture(G.t);
      gl.deleteBuffer(G.o);
      gl.deleteBuffer(G.i);
      gl.deleteVertexArray(G.v);
    }
    s.gl = null;
  }
  // Notes when each picture is really finished, so the loop can hold back instead of piling up work on a slow chip.
  track() {
    const gl = this.gl, F = this.fences;
    F.push(gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0));
    gl.flush();
    while (F.length > 8) gl.deleteSync(F.shift());
  }
  ready() {
    const gl = this.gl, F = this.fences;
    while (F.length && (!F[0] || gl.getSyncParameter(F[0], gl.SYNC_STATUS) === gl.SIGNALED)) gl.deleteSync(F.shift());
    this.fly = F.length;
    this.late += ((F.length > 1 ? 1 : 0) - this.late) * 0.08;
    return F.length < 3;
  }
  get memory() {
    let b = this.held_ || 0;
    b += this.picBytes;
    for (const k in this.T) b += this.T[k].rows * 16384;
    const seen = /* @__PURE__ */ new Set();
    for (const g of this.geo.values())
      if (!seen.has(g.c)) {
        seen.add(g.c);
        b += g.c.size;
      }
    b += (this.shadowSize || 0) ** 2 * (this.layers || 0) * (this.small ? 2 : 4) + (this.sheets || 0) * 2048 * 2048 * 5.3 + 6e6;
    return b;
  }
  done() {
    const gl = this.gl;
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, this.px ||= new Uint8Array(4));
    for (const f of this.fences.splice(0)) gl.deleteSync(f);
    return Promise.resolve();
  }
  destroy() {
    this.canvas.removeEventListener("webglcontextlost", this.onLost);
    this.canvas.removeEventListener("webglcontextrestored", this.onBack);
    this.gl.getExtension("WEBGL_lose_context")?.loseContext();
  }
};

// src/squeeze.js
var SQ_FS = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; precision highp usampler2D;
uniform sampler2D S; uniform usampler2D Q; uniform ivec4 R; uniform ivec2 O; uniform int N; out uvec4 o; uvec4 B; vec4 C[16];
vec4 px(ivec2 p) { vec4 c = texelFetch(S, min(p, R.yz - 1), R.x); if (R.w == 1) c.rgb = mix(c.rgb * 12.92, 1.055 * pow(max(c.rgb, vec3(1e-9)), vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c.rgb)); return floor(c * 255.0 + 0.5); }
void put(uint v, int n, int at) { int w = at >> 5, s = at & 31; B[w] |= v << s; if (s + n > 32) B[w + 1] |= v >> (32 - s); }
uvec4 near(vec4 v) { ivec4 i = ivec4(clamp(v, 0.0, 255.0) + 0.5); return uvec4(texelFetch(Q, ivec2(i.x, 0), 0).r, texelFetch(Q, ivec2(i.y, 0), 0).r, texelFetch(Q, ivec2(i.z, 0), 0).r, texelFetch(Q, ivec2(i.w, 0), 0).r); }
float real(float w, float n) { float u = n > 10.0 ? w * 4.0 + floor(w / 4.0) : w * 9.0; return (u > 32.0 ? u + 1.0 : u) / 64.0; }
uint trits(uvec4 a, uint e) { return texelFetch(Q, ivec2(int((a.x >> 6) + 3u * (a.y >> 6) + 9u * (a.z >> 6) + 27u * (a.w >> 6) + 81u * (e >> 6)), 1), 0).r; }
uvec3 near40(vec3 v) { ivec3 i = ivec3(clamp(v, 0.0, 255.0) + 0.5); return uvec3(texelFetch(Q, ivec2(i.x, 2), 0).r, texelFetch(Q, ivec2(i.y, 2), 0).r, texelFetch(Q, ivec2(i.z, 2), 0).r); }
uint three(uint a, uint b, uint c) { uint t = texelFetch(Q, ivec2(int((a >> 3) + 5u * (b >> 3) + 25u * (c >> 3)), 3), 0).r; return (a & 7u) | (t & 7u) << 3 | (b & 7u) << 6 | (t >> 3 & 3u) << 9 | (c & 7u) << 11 | (t >> 5) << 14; }
vec3 turn(vec3 v, vec3 a, vec3 c) { return vec3(dot(v, vec3(a.x, c.x, c.z)), dot(v, vec3(c.x, a.y, c.y)), dot(v, vec3(c.z, c.y, a.z))); }
vec3 along(vec3 a, vec3 c, int n) { vec3 v = a.x > max(a.y, a.z) ? vec3(a.x, c.x, c.z) : a.y > a.z ? vec3(c.x, a.y, c.y) : vec3(c.z, c.y, a.z); for (int i = 0; i < n; i++) v = turn(v / max(length(v), 1e-6), a, c); return v; }
float left(float n, vec3 p, vec3 a, vec3 c) { a -= p * p / n; c -= p.xyx * p.yzz / n; return max(a.x + a.y + a.z - length(along(a, c, 3)), 0.0); }
bool pair(vec3 m, float best) {
  vec3 P[16], D[16], F[16], Td = vec3(0.0), Tf = vec3(0.0); for (int i = 0; i < 16; i++) { vec3 d = C[i].rgb - m; P[i] = d; D[i] = d * d; F[i] = d.xyx * d.yzz; Td += D[i]; Tf += F[i]; }
  float r[3]; uint s[3]; r[0] = r[1] = r[2] = 1e18; s[0] = s[1] = s[2] = 0u;
  for (int k = 0; k < N; k++) { uint q = texelFetch(Q, ivec2(k, 4), 0).r, b = q; float n = 0.0; vec3 p = vec3(0.0), a = vec3(0.0), c = vec3(0.0); for (int i = 0; i < 16; i++) { float f = float(b & 1u); n += f; p += P[i] * f; a += D[i] * f; c += F[i] * f; b >>= 1; }
    float e = left(n, p, a, c) + left(16.0 - n, -p, Td - a, Tf - c); if (e < r[0]) { r[2] = r[1]; s[2] = s[1]; r[1] = r[0]; s[1] = s[0]; r[0] = e; s[0] = q; } else if (e < r[1]) { r[2] = r[1]; s[2] = s[1]; r[1] = e; s[1] = q; } else if (e < r[2]) { r[2] = e; s[2] = q; } }
  bool won = false; uvec3 K[4]; uint W[16], seed = 0u;
  for (int g = 0; g < 3; g++) { uint q = s[g]; if (q == 0u) break; vec3 E[4];
    for (int h = 0; h < 2; h++) { float n = 0.0; vec3 p = vec3(0.0), a = vec3(0.0), c = vec3(0.0); for (int i = 0; i < 16; i++) if (int(q >> i & 1u) == h) { n += 1.0; p += P[i]; a += D[i]; c += F[i]; } p /= n; a -= p * p * n; c -= p.xyx * p.yzz * n; vec3 v = along(a, c, 6); v /= max(length(v), 1e-6); float lo = 1e9, hi = -1e9; for (int i = 0; i < 16; i++) if (int(q >> i & 1u) == h) { float t = dot(P[i] - p, v); lo = min(lo, t); hi = max(hi, t); } E[h * 2] = m + p + v * lo; E[h * 2 + 1] = m + p + v * hi; }
    for (int go = 0; go < 4; go++) { uvec3 k[4]; vec3 R4[4]; for (int j = 0; j < 4; j++) { k[j] = near40(E[j]); R4[j] = vec3(k[j] >> 8); } float er = 0.0, A[2], X[2], Z[2]; vec3 U[2], V[2]; A[0] = A[1] = X[0] = X[1] = Z[0] = Z[1] = 0.0; U[0] = U[1] = V[0] = V[1] = vec3(0.0); uint w[16];
      for (int i = 0; i < 16; i++) { int h = int(q >> i & 1u); vec3 a = R4[h * 2], d = R4[h * 2 + 1] - a; float t = dot(C[i].rgb - a, d) / max(dot(d, d), 1e-6); uint x = t < 0.164 ? 0u : t < 0.5 ? 1u : t < 0.836 ? 2u : 3u; float u = x == 0u ? 0.0 : x == 1u ? 0.328125 : x == 2u ? 0.671875 : 1.0; w[i] = x; vec3 e = C[i].rgb - floor(a + d * u + 0.5); er += dot(e, e); A[h] += (1.0 - u) * (1.0 - u); X[h] += u * (1.0 - u); Z[h] += u * u; U[h] += C[i].rgb * (1.0 - u); V[h] += C[i].rgb * u; }
      if (er < best) { best = er; won = true; seed = q >> 16; for (int j = 0; j < 4; j++) K[j] = k[j]; for (int i = 0; i < 16; i++) W[i] = w[i] | (q >> i & 1u) << 2; } else if (go > 0) break;
      for (int h = 0; h < 2; h++) { float det = A[h] * Z[h] - X[h] * X[h]; if (abs(det) > 1e-3) { E[h * 2] = (Z[h] * U[h] - X[h] * V[h]) / det; E[h * 2 + 1] = (A[h] * V[h] - X[h] * U[h]) / det; } } } }
  if (!won) return false; B = uvec4(0u); put(0x842u, 13, 0); put(seed, 10, 13); put(32u, 6, 23); bvec2 flip = bvec2(false);
  for (int h = 0; h < 2; h++) { uvec3 a = K[h * 2] >> 8, b = K[h * 2 + 1] >> 8; if (b.x + b.y + b.z < a.x + a.y + a.z) { uvec3 t = K[h * 2]; K[h * 2] = K[h * 2 + 1]; K[h * 2 + 1] = t; flip[h] = true; } a = K[h * 2] & 255u; b = K[h * 2 + 1] & 255u; put(three(a.x, b.x, a.y), 16, 29 + h * 32); put(three(b.y, a.z, b.z), 16, 45 + h * 32); }
  for (int i = 0; i < 16; i++) { uint x = W[i] & 3u; if (flip[int(W[i] >> 2)]) x = 3u - x; put((x & 1u) << 1 | x >> 1, 2, 126 - 2 * i); } return true;
}
// the same split for blocks that are partly see-through: four channels, sixteen levels for the end colours
vec4 along4(mat4 M, int n) { vec4 v = M[0]; if (M[1].y > M[0].x) v = M[1]; if (M[2].z > max(M[0].x, M[1].y)) v = M[2]; if (M[3].w > max(M[0].x, max(M[1].y, M[2].z))) v = M[3]; for (int i = 0; i < n; i++) v = M * (v / max(length(v), 1e-6)); return v; }
float left4(float n, vec4 p, mat4 M) { M -= outerProduct(p, p / n); return max(M[0].x + M[1].y + M[2].z + M[3].w - length(along4(M, 3)), 0.0); }
bool pair4(vec4 m, float best) {
  vec4 P[16]; mat4 T = mat4(0.0); for (int i = 0; i < 16; i++) { P[i] = C[i] - m; T += outerProduct(P[i], P[i]); }
  float r[3]; uint s[3]; r[0] = r[1] = r[2] = 1e18; s[0] = s[1] = s[2] = 0u;
  for (int k = 0; k < N; k++) { uint q = texelFetch(Q, ivec2(k, 4), 0).r, b = q; float n = 0.0; vec4 p = vec4(0.0); mat4 M = mat4(0.0); for (int i = 0; i < 16; i++) { if ((b & 1u) == 1u) { n += 1.0; p += P[i]; M += outerProduct(P[i], P[i]); } b >>= 1; }
    float e = left4(n, p, M) + left4(16.0 - n, -p, T - M); if (e < r[0]) { r[2] = r[1]; s[2] = s[1]; r[1] = r[0]; s[1] = s[0]; r[0] = e; s[0] = q; } else if (e < r[1]) { r[2] = r[1]; s[2] = s[1]; r[1] = e; s[1] = q; } else if (e < r[2]) { r[2] = e; s[2] = q; } }
  bool won = false; vec4 K[4]; uint W[16], seed = 0u;
  for (int g = 0; g < 3; g++) { uint q = s[g]; if (q == 0u) break; vec4 E[4];
    for (int h = 0; h < 2; h++) { float n = 0.0; vec4 p = vec4(0.0); mat4 M = mat4(0.0); for (int i = 0; i < 16; i++) if (int(q >> i & 1u) == h) { n += 1.0; p += P[i]; M += outerProduct(P[i], P[i]); } p /= n; M -= outerProduct(p, p * n); vec4 v = along4(M, 6); v /= max(length(v), 1e-6); float lo = 1e9, hi = -1e9; for (int i = 0; i < 16; i++) if (int(q >> i & 1u) == h) { float t = dot(P[i] - p, v); lo = min(lo, t); hi = max(hi, t); } E[h * 2] = m + p + v * lo; E[h * 2 + 1] = m + p + v * hi; }
    for (int go = 0; go < 4; go++) { vec4 k[4]; for (int j = 0; j < 4; j++) k[j] = floor(clamp(E[j], 0.0, 255.0) / 17.0 + 0.5); float er = 0.0, A[2], X[2], Z[2]; vec4 U[2], V[2]; A[0] = A[1] = X[0] = X[1] = Z[0] = Z[1] = 0.0; U[0] = U[1] = V[0] = V[1] = vec4(0.0); uint w[16];
      for (int i = 0; i < 16; i++) { int h = int(q >> i & 1u); vec4 a = k[h * 2] * 17.0, d = k[h * 2 + 1] * 17.0 - a; float t = dot(C[i] - a, d) / max(dot(d, d), 1e-6); uint x = t < 0.164 ? 0u : t < 0.5 ? 1u : t < 0.836 ? 2u : 3u; float u = x == 0u ? 0.0 : x == 1u ? 0.328125 : x == 2u ? 0.671875 : 1.0; w[i] = x; vec4 e = C[i] - floor(a + d * u + 0.5); er += dot(e, e); A[h] += (1.0 - u) * (1.0 - u); X[h] += u * (1.0 - u); Z[h] += u * u; U[h] += C[i] * (1.0 - u); V[h] += C[i] * u; }
      if (er < best) { best = er; won = true; seed = q >> 16; for (int j = 0; j < 4; j++) K[j] = k[j]; for (int i = 0; i < 16; i++) W[i] = w[i] | (q >> i & 1u) << 2; } else if (go > 0) break;
      for (int h = 0; h < 2; h++) { float det = A[h] * Z[h] - X[h] * X[h]; if (abs(det) > 1e-3) { E[h * 2] = (Z[h] * U[h] - X[h] * V[h]) / det; E[h * 2 + 1] = (A[h] * V[h] - X[h] * U[h]) / det; } } } }
  if (!won) return false; B = uvec4(0u); put(0x842u, 13, 0); put(seed, 10, 13); put(48u, 6, 23); bvec2 flip = bvec2(false);
  for (int h = 0; h < 2; h++) { vec4 a = K[h * 2], b = K[h * 2 + 1]; if (b.x + b.y + b.z < a.x + a.y + a.z) { vec4 t = a; a = b; b = t; flip[h] = true; } uvec4 x = uvec4(a), y = uvec4(b); put(x.r | y.r << 4 | x.g << 8 | y.g << 12, 16, 29 + h * 32); put(x.b | y.b << 4 | x.a << 8 | y.a << 12, 16, 45 + h * 32); }
  for (int i = 0; i < 16; i++) { uint x = W[i] & 3u; if (flip[int(W[i] >> 2)]) x = 3u - x; put((x & 1u) << 1 | x >> 1, 2, 126 - 2 * i); } return true;
}
void main() {
  ivec2 b = (ivec2(gl_FragCoord.xy) + O) * 4; vec4 lo = vec4(255.0), hi = vec4(0.0), m = vec4(0.0); for (int i = 0; i < 16; i++) { C[i] = px(b + ivec2(i & 3, i >> 2)); lo = min(lo, C[i]); hi = max(hi, C[i]); m += C[i]; } m /= 16.0; B = uvec4(0u);
  if (lo == hi) { uvec4 k = uvec4(m + 0.5) * 257u; o = uvec4(0xFFFFFDFCu, 0xFFFFFFFFu, k.x | k.y << 16, k.z | k.w << 16); return; }
  bool see = lo.a < 254.5; float n = see ? 7.0 : 15.0; if (!see) { m.a = 0.0; for (int i = 0; i < 16; i++) C[i].a = 0.0; }
  mat4 M = mat4(0.0); for (int i = 0; i < 16; i++) { vec4 d = C[i] - m; M += mat4(d * d.x, d * d.y, d * d.z, d * d.w); }
  vec4 ax = M[0]; if (M[1].y > M[0].x) ax = M[1]; if (M[2].z > max(M[0].x, M[1].y)) ax = M[2]; if (M[3].w > max(M[0].x, max(M[1].y, M[2].z))) ax = M[3]; ax /= max(length(ax), 1e-6); for (int i = 0; i < 9; i++) { ax = M * ax; ax /= max(length(ax), 1e-6); }
  float a0 = 1e9, a1 = -1e9; for (int i = 0; i < 16; i++) { float t = dot(C[i] - m, ax); a0 = min(a0, t); a1 = max(a1, t); }
  vec4 E0 = m + ax * a0, E1 = m + ax * a1; float best = 1e18; uvec4 k0 = uvec4(0u), k1 = uvec4(0u); float W[16], w[16]; vec4 g0 = vec4(0.0), g1 = vec4(0.0);
  for (int go = 0; go < 4; go++) {
    uvec4 q0 = near(E0), q1 = near(E1); vec4 r0 = vec4(q0 >> 8), r1 = vec4(q1 >> 8); if (!see) { r0.a = 0.0; r1.a = 0.0; } vec4 d = r1 - r0; float dd = max(dot(d, d), 1e-6), er = 0.0, A = 0.0, X = 0.0, Z = 0.0; vec4 U = vec4(0.0), V = vec4(0.0);
    for (int i = 0; i < 16; i++) { float t = clamp(dot(C[i] - r0, d) / dd, 0.0, 1.0), f = min(floor(t * n), n - 1.0), u = real(f, n), v = real(f + 1.0, n), s = t - u < v - t ? f : f + 1.0; u = real(s, n); w[i] = s; vec4 e = C[i] - floor(r0 + d * u + 0.5); er += dot(e, e); A += (1.0 - u) * (1.0 - u); X += u * (1.0 - u); Z += u * u; U += C[i] * (1.0 - u); V += C[i] * u; }
    if (er < best) { best = er; k0 = q0; k1 = q1; g0 = r0; g1 = r1; for (int i = 0; i < 16; i++) W[i] = w[i]; } float det = A * Z - X * X; if (abs(det) < 1e-3 || er == 0.0) break; E0 = (Z * U - X * V) / det; E1 = (A * V - X * U) / det;
  }
  if (best > 200.0) { bool two; if (see) two = pair4(m, best); else two = pair(m.rgb, best); if (two) { o = B; return; } }
  if (g1.r + g1.g + g1.b < g0.r + g0.g + g0.b) { uvec4 t = k0; k0 = k1; k1 = t; for (int i = 0; i < 16; i++) W[i] = n - W[i]; }
  uvec4 c0 = k0 & 255u, c1 = k1 & 255u, l0 = c0 & 63u, l1 = c1 & 63u; put(see ? 0x53u | 12u << 13 : 0x242u | 8u << 13, 17, 0); int at = 17; uint T = trits(uvec4(c0.r, c1.r, c0.g, c1.g), c0.b);
  put(l0.r | (T & 3u) << 6, 8, at); put(l1.r | (T >> 2 & 3u) << 6, 8, at + 8); put(l0.g | (T >> 4 & 1u) << 6, 7, at + 16); put(l1.g | (T >> 5 & 3u) << 6, 8, at + 23); put(l0.b | (T >> 7) << 6, 7, at + 31); at += 38;
  T = see ? trits(uvec4(c1.b, c0.a, c1.a, 0u), 0u) : trits(uvec4(c1.b, 0u, 0u, 0u), 0u); put(l1.b | (T & 3u) << 6, 8, at); if (see) { put(l0.a | (T >> 2 & 3u) << 6, 8, at + 8); put(l1.a | (T >> 4 & 1u) << 6, 7, at + 16); }
  for (int i = 0; i < 16; i++) { uint x = uint(W[i] + 0.5); if (see) put((x & 1u) << 2 | (x & 2u) | x >> 2, 3, 125 - 3 * i); else put((x & 1u) << 3 | (x & 2u) << 1 | (x >> 1 & 2u) | x >> 3, 4, 124 - 4 * i); }
  o = B;
}`;
var SQ_VS = `#version 300 es
void main() { gl_Position = vec4(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0, 0.0, 1.0); }`;
var SPLITS = [
  28,
  17,
  78,
  39,
  20,
  16,
  107,
  43,
  72,
  116,
  149,
  204,
  359,
  210,
  156,
  246,
  29,
  8,
  2,
  976,
  476,
  198,
  877,
  993,
  62,
  325,
  10,
  389,
  324,
  183,
  194,
  48,
  24,
  766,
  553,
  53,
  836,
  529,
  888,
  50,
  478,
  293,
  479,
  36,
  137,
  232,
  684,
  161,
  833,
  253,
  131,
  307,
  66,
  114,
  818,
  249,
  44,
  30,
  812,
  329,
  567,
  601,
  89,
  61,
  207,
  828,
  695,
  639,
  471,
  511,
  799,
  47,
  534,
  339,
  987,
  37,
  475,
  171,
  988,
  280,
  68,
  404,
  593,
  594,
  418,
  91,
  262,
  703,
  373,
  99,
  264,
  69,
  756,
  484,
  578,
  619,
  273,
  807,
  9,
  899,
  124,
  959,
  211,
  181,
  504,
  143,
  100,
  281,
  881,
  666,
  344,
  441,
  245,
  625,
  73,
  542,
  773,
  351,
  999,
  726,
  716,
  605,
  226,
  673,
  184,
  890,
  90,
  94
];
var sqTable = () => {
  const pat = /* @__PURE__ */ new Map(), hash2 = (p) => {
    p = (p ^ p >>> 15) >>> 0;
    p = p - (p << 17) >>> 0;
    p = p + (p << 7) >>> 0;
    p = p + (p << 4) >>> 0;
    p = (p ^ p >>> 5) >>> 0;
    p = p + (p << 16) >>> 0;
    p = (p ^ p >>> 7) >>> 0;
    p = (p ^ p >>> 3) >>> 0;
    p = (p ^ p << 6) >>> 0;
    return (p ^ p >>> 17) >>> 0;
  };
  for (const n of SPLITS) {
    const seed = n + 1024, r = hash2(seed), k = (s) => {
      const v = r >>> s & 15;
      return v * v;
    }, a1 = seed & 1 ? seed & 2 ? 4 : 5 : 5, a2 = seed & 1 ? 5 : seed & 2 ? 4 : 5, s1 = k(0) >> a1, s2 = k(4) >> a2, s3 = k(8) >> a1, s4 = k(12) >> a2;
    let m = 0;
    for (let i2 = 0; i2 < 16; i2++) {
      const x = (i2 & 3) * 2, y = (i2 >> 2) * 2;
      if ((s1 * x + s2 * y + (r >>> 14) & 63) < (s3 * x + s4 * y + (r >>> 10) & 63)) m |= 1 << i2;
    }
    pat.set(m, n);
  }
  const near = (o2, at, n, real) => {
    const R2 = Array.from({ length: n }, (_, q) => real(q));
    for (let v = 0; v < 256; v++) {
      let k = 0;
      for (let q = 1; q < n; q++) if (Math.abs(R2[q] - v) < Math.abs(R2[k] - v)) k = q;
      o2[at + v] = k | R2[k] << 8;
    }
  }, fin = (t, a) => {
    const A2 = a ? 511 : 0;
    return A2 & 128 | (t ^ A2) >> 2;
  };
  const rows = 4 + Math.ceil(pat.size / 256), o = new Uint32Array(256 * rows);
  near(o, 0, 192, (q) => {
    const x = q >> 1 & 31;
    return fin((q >> 6) * 5 + (x << 4 | x >> 4), q & 1);
  });
  near(o, 512, 40, (q) => {
    const x = q >> 1 & 3, c = x >> 1;
    return fin((q >> 3) * 26 + (x << 7 | x << 1 | c), q & 1);
  });
  for (let T2 = 255; T2 >= 0; T2--) {
    let C, t0, t1, t2, t3, t4;
    if ((T2 >> 2 & 7) === 7) {
      C = T2 >> 5 << 2 | T2 & 3;
      t4 = t3 = 2;
    } else {
      C = T2 & 31;
      if ((T2 >> 5 & 3) === 3) {
        t4 = 2;
        t3 = T2 >> 7;
      } else {
        t4 = T2 >> 7;
        t3 = T2 >> 5 & 3;
      }
    }
    if ((C & 3) === 3) {
      t2 = 2;
      t1 = C >> 4;
      t0 = (C >> 3 & 1) << 1 | C >> 2 & 1 & ~(C >> 3 & 1);
    } else if ((C >> 2 & 3) === 3) {
      t2 = 2;
      t1 = 2;
      t0 = C & 3;
    } else {
      t2 = C >> 4;
      t1 = C >> 2 & 3;
      t0 = (C >> 1 & 1) << 1 | C & 1 & ~(C >> 1 & 1);
    }
    o[256 + t0 + 3 * t1 + 9 * t2 + 27 * t3 + 81 * t4] = T2;
  }
  for (let q = 127; q >= 0; q--) {
    let a, b, c;
    const lo = q & 1;
    if ((q >> 1 & 3) === 3 && !(q >> 5)) {
      c = lo << 2 | (q >> 4 & 1 & ~lo) << 1 | q >> 3 & 1 & ~lo;
      a = b = 4;
    } else {
      let C;
      if ((q >> 1 & 3) === 3) {
        c = 4;
        C = (q >> 3 & 3) << 3 | (~(q >> 5) & 3) << 1 | lo;
      } else {
        c = q >> 5;
        C = q & 31;
      }
      if ((C & 7) === 5) {
        b = 4;
        a = C >> 3;
      } else {
        b = C >> 3;
        a = C & 7;
      }
    }
    o[768 + a + 5 * b + 25 * c] = q;
  }
  let i = 1024;
  for (const [m, n] of pat) o[i++] = (m | n << 16) >>> 0;
  return { o, rows, n: pat.size };
};
GL.prototype.squeezed = function(from, w, h, levels, srgb2, put) {
  const gl = this.gl, T2 = gl.TEXTURE_2D, bw = w + 3 >> 2, slice = Math.max(16, Math.min(256, 65536 / bw >> 4 << 4)), K = this.sq ||= {}, still = () => {
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(T2, k, gl.NEAREST);
  };
  K.idle = 0;
  if (!K.p) {
    const p = K.p = gl.createProgram();
    for (const [t, s] of [
      [gl.VERTEX_SHADER, SQ_VS],
      [gl.FRAGMENT_SHADER, SQ_FS]
    ]) {
      const x = gl.createShader(t);
      gl.shaderSource(x, s);
      gl.compileShader(x);
      if (!gl.getShaderParameter(x, gl.COMPILE_STATUS) && !gl.isContextLost()) console.warn("Tachyon squeeze:", gl.getShaderInfoLog(x));
      gl.attachShader(p, x);
      gl.deleteShader(x);
    }
    gl.linkProgram(p);
    K.ok = gl.getProgramParameter(p, gl.LINK_STATUS);
    if (!K.ok) return false;
    K.u = {};
    for (const n of ["S", "Q", "R", "O", "N"]) K.u[n] = gl.getUniformLocation(p, n);
    K.f = gl.createFramebuffer();
    const T3 = sqTable();
    K.n = T3.n;
    K.q = gl.createTexture();
    this.bind(14, T2, K.q);
    gl.texStorage2D(T2, 1, gl.R32UI, 256, T3.rows);
    this.plain();
    gl.texSubImage2D(T2, 0, 0, 0, 256, T3.rows, gl.RED_INTEGER, gl.UNSIGNED_INT, T3.o);
    still();
  }
  if (!K.ok) return false;
  if (!(K.w >= bw && K.h >= slice)) {
    if (K.t) gl.deleteTexture(K.t);
    K.w = Math.max(bw, K.w || 0);
    K.h = Math.max(slice, K.h || 0);
    K.t = gl.createTexture();
    this.bind(13, T2, K.t);
    gl.texStorage2D(T2, 1, gl.RGBA32UI, K.w, K.h);
    still();
    this.bind(13, T2, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, K.f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, T2, K.t, 0);
    K.ready = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    K.buf = new Uint32Array(K.w * K.h * 4);
  }
  if (!K.ready) return false;
  gl.disable(gl.BLEND);
  gl.disable(gl.DEPTH_TEST);
  gl.disable(gl.CULL_FACE);
  gl.disable(gl.SCISSOR_TEST);
  gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
  gl.colorMask(true, true, true, true);
  gl.pixelStorei(gl.PACK_ALIGNMENT, 4);
  for (let l = 0; l < levels; l++) {
    const a = Math.max(1, w >> l), b = Math.max(1, h >> l), W = a + 3 >> 2, H = b + 3 >> 2;
    for (let y = 0; y < H; y += slice) {
      const n = Math.min(slice, H - y);
      gl.bindFramebuffer(gl.FRAMEBUFFER, K.f);
      gl.useProgram(K.p);
      gl.uniform1i(K.u.S, 12);
      gl.uniform1i(K.u.Q, 14);
      gl.uniform1i(K.u.N, K.n);
      this.bind(14, T2, K.q);
      this.bind(12, T2, from);
      gl.bindVertexArray(this.empty);
      gl.uniform4i(K.u.R, l, a, b, srgb2 ? 1 : 0);
      gl.uniform2i(K.u.O, 0, y);
      gl.viewport(0, 0, W, n);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.readPixels(0, 0, W, n, gl.RGBA_INTEGER, gl.UNSIGNED_INT, K.buf);
      put(l, y * 4, a, Math.min(n * 4, b - y * 4), new Uint8Array(K.buf.buffer, 0, W * n * 16));
    }
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return true;
};
GL.prototype.squeeze = function(from, w, h, levels, srgb2) {
  if (!this.astc || this.noSqueeze) return null;
  const gl = this.gl, T2 = gl.TEXTURE_2D, F = srgb2 ? 37840 : 37808, y = gl.createTexture();
  for (let i = 0; i < 9 && gl.getError(); i++) ;
  this.bind(15, T2, y);
  gl.texStorage2D(T2, levels, F, w, h);
  const ok = this.squeezed(from, w, h, levels, srgb2, (l, at, a, b, d) => {
    this.bind(15, T2, y);
    gl.compressedTexSubImage2D(T2, l, 0, at, a, b, F, d);
  }) && !gl.getError() && this.alike(from, y, w, h, levels);
  if (!ok) {
    gl.deleteTexture(y);
    this.noSqueeze = true;
    console.warn("Tachyon: this graphics chip can't pack pictures, so they stay as they are.");
    return null;
  }
  return y;
};
GL.prototype.alike = function(a, b, w, h, levels) {
  const gl = this.gl, T2 = gl.TEXTURE_2D, K = this.sq, p = this.prog("peek", () => [
    FULL_GLSL,
    HEAD + "uniform sampler2D S; uniform ivec3 A; out vec4 o; void main() { o = texelFetch(S, ivec2(gl_FragCoord.xy) + A.xy, A.z); }"
  ]), n = 64;
  if (!K.s) {
    K.s = gl.createTexture();
    this.bind(13, T2, K.s);
    gl.texStorage2D(T2, 1, gl.RGBA8, n, n);
    K.g = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, K.g);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, T2, K.s, 0);
    this.bind(13, T2, null);
  }
  const see = (t, l, x, y, W, H) => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, K.g);
    gl.viewport(0, 0, W, H);
    gl.useProgram(p.id);
    this.bind(12, T2, t);
    gl.uniform1i(p.u.S, 12);
    gl.uniform3i(p.u.A, x, y, l);
    this.full(p, 0);
    const o = new Uint8Array(W * H * 4);
    gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, o);
    return o;
  };
  let good = true;
  for (const l of /* @__PURE__ */ new Set([0, Math.min(levels - 1, Math.max(0, Math.ceil(Math.log2(Math.max(w, h) / n))))])) {
    const lw = Math.max(1, w >> l), lh = Math.max(1, h >> l), W = Math.min(n, lw), H = Math.min(n, lh), x = lw - W >> 1, y = lh - H >> 1, A = see(a, l, x, y, W, H), B = see(b, l, x, y, W, H);
    let d = 0;
    for (let i = 0; i < A.length; i++) d += Math.abs(A[i] - B[i]);
    if (d / A.length > 8) good = false;
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return good;
};
GL.prototype.squeezeDone = function() {
  const gl = this.gl, K = this.sq;
  if (!K) return;
  for (const t of [K.t, K.q, K.s]) if (t) gl.deleteTexture(t);
  for (const f of [K.f, K.g]) if (f) gl.deleteFramebuffer(f);
  if (K.p) gl.deleteProgram(K.p);
  this.sq = null;
};

// src/thing.js
var Thing = class {
  constructor(app, e) {
    this.app = app;
    this.W = app.world;
    this.e = e;
    this.k = e * 8;
    this.items = [];
    this.l = null;
    this.up = null;
    this.kids = null;
    this._r = [0, 0, 0];
    this.b = null;
    this.events = null;
    this.gone = false;
    this.name = "";
  }
  // position (relative to the parent, if it has one)
  get x() {
    return this.l ? this.l[0] : this.W.xf[this.k];
  }
  set x(v) {
    this.l ? this.l[0] = v : (this.W.xf[this.k] = v, this.W.touch(this.e));
    if (this.b) this.b.moved = true;
  }
  get y() {
    return this.l ? this.l[1] : this.W.xf[this.k + 1];
  }
  set y(v) {
    this.l ? this.l[1] = v : (this.W.xf[this.k + 1] = v, this.W.touch(this.e));
    if (this.b) this.b.moved = true;
  }
  get z() {
    return this.l ? this.l[2] : this.W.xf[this.k + 2];
  }
  set z(v) {
    this.l ? this.l[2] = v : (this.W.xf[this.k + 2] = v, this.W.touch(this.e));
    if (this.b) this.b.moved = true;
  }
  get scale() {
    return this.l ? this.l[3] : this.W.xf[this.k + 3];
  }
  set scale(v) {
    if (Array.isArray(v)) {
      this.stretch(v);
      v = 1;
    }
    this.l ? this.l[3] = v : (this.W.xf[this.k + 3] = v, this.W.touch(this.e));
  }
  at(x, y, z) {
    this.x = x;
    this.y = y;
    this.z = z;
    return this;
  }
  get pos() {
    return [this.x, this.y, this.z];
  }
  set pos(p) {
    Array.isArray(p) ? this.at(p[0], p[1], p[2]) : this.at(p.x, p.y, p.z);
  }
  get world() {
    const f = this.W.xf, k = this.k;
    return [f[k], f[k + 1], f[k + 2]];
  }
  // position in the world, whatever the parent
  // turning, in radians
  get turnX() {
    return this._e[0];
  }
  set turnX(v) {
    this._e[0] = v;
    this.wr();
  }
  get turnY() {
    return this._e[1];
  }
  set turnY(v) {
    const r = this._r ||= quat.toEuler(this.q);
    r[1] = v;
    if (this.l !== null || r[0] !== 0 || r[2] !== 0) return this.wr();
    const a = this.W.xf, k = this.k;
    a[k + 4] = 0;
    a[k + 5] = v - Math.floor(v * 0.15915494309189535) * 6.283185307179586;
    a[k + 6] = 0;
    a[k + 7] = 2;
    this.W.touch(this.e);
    if (this.b !== null) this.b.moved = true;
  }
  get turnZ() {
    return this._e[2];
  }
  set turnZ(v) {
    this._e[2] = v;
    this.wr();
  }
  get _e() {
    return this._r ||= quat.toEuler(this.q);
  }
  // so that r is free for you to use
  wr() {
    const r = this._r, a = this.l || this.W.xf, k = this.l ? 4 : this.k + 4;
    if (r[0] || r[2]) {
      const q = quat.euler(r[0], r[1], r[2]);
      a[k] = q[0];
      a[k + 1] = q[1];
      a[k + 2] = q[2];
      a[k + 3] = q[3];
    } else {
      a[k] = 0;
      a[k + 2] = 0;
      a[k + 1] = r[1] - Math.floor(r[1] * 0.15915494309189535) * 6.283185307179586;
      a[k + 3] = 2;
    }
    if (!this.l) this.W.touch(this.e);
    if (this.b) this.b.moved = true;
  }
  get q() {
    const a = this.l || this.W.xf, k = this.l ? 4 : this.k + 4;
    return a[k + 3] > 1.5 ? [0, Math.sin(a[k + 1] / 2), 0, Math.cos(a[k + 1] / 2)] : [a[k], a[k + 1], a[k + 2], a[k + 3]];
  }
  set q(q) {
    const a = this.l || this.W.xf, k = this.l ? 4 : this.k + 4;
    a[k] = q[0];
    a[k + 1] = q[1];
    a[k + 2] = q[2];
    a[k + 3] = q[3];
    this._r = null;
    if (!this.l) this.W.touch(this.e);
    if (this.b) this.b.moved = true;
  }
  turn(x = 0, y = 0, z = 0) {
    this.q = quat.normalize(quat.mul(this.q, quat.euler(x, y, z)));
    return this;
  }
  spin(axis, a) {
    this.q = quat.normalize(quat.mul(quat.axis(axis, a), this.q));
    return this;
  }
  face(t, flat = false) {
    const p = Array.isArray(t) ? t : t.world || [t.x, t.y ?? this.y, t.z], w = this.world, d = [p[0] - w[0], flat ? 0 : p[1] - w[1], p[2] - w[2]];
    if (Math.hypot(...d) > 1e-6) {
      if (flat) {
        this._r = [0, 0, 0];
        this.turnY = Math.atan2(d[0], d[2]);
      } else this.q = quat.look(d);
    }
    return this;
  }
  // +z ends up pointing at the target
  get forward() {
    return quat.rotate(this.q, [0, 0, 1]);
  }
  get right() {
    return quat.rotate(this.q, [-1, 0, 0]);
  }
  move(forward = 0, right = 0, up = 0) {
    const f = this.forward, r = this.right;
    return this.at(
      this.x + f[0] * forward + r[0] * right,
      this.y + f[1] * forward + r[1] * right + up,
      this.z + f[2] * forward + r[2] * right
    );
  }
  distanceTo(o) {
    const a = this.world, b = Array.isArray(o) ? o : o.world || [o.x, o.y, o.z];
    return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  }
  stretch([x, y, z]) {
    const B = this._base ||= this.items.map((i) => [...this.W.itF.subarray(i * 8, i * 8 + 3)]);
    this.items.forEach((i, k) => {
      this.W.itF.set([B[k][0] * x, B[k][1] * y, B[k][2] * z], i * 8);
      this.W.touchItem(i);
    });
    if (this.b) this.b.moved = true;
    return this;
  }
  // wider, taller, deeper than it was made
  // look
  get size() {
    const i = this.items[0] * 8, f = this.W.itF;
    return this.items.length ? [f[i], f[i + 1], f[i + 2]] : [1, 1, 1];
  }
  set size(s) {
    s = Array.isArray(s) ? s : [s, s, s];
    for (const i of this.items) {
      this.W.itF.set(s, i * 8);
      this.W.touchItem(i);
    }
  }
  get color() {
    return this._c || "#fff";
  }
  set color(c) {
    this._c = c;
    const v = color(c);
    this.tint([v[0], v[1], v[2], v[3] * (this._a ?? 1)]);
  }
  get alpha() {
    return this._a ?? 1;
  }
  set alpha(a) {
    this._a = a;
    const v = color(this._c);
    this.tint([v[0], v[1], v[2], v[3] * a]);
  }
  tint(v) {
    const c = pack8(v), W = this.W;
    for (const i of this.items) {
      W.it[i * 8 + 6] = c;
      W.touchItem(i);
      if (v[3] < 0.999 && !W.batches[W.it[i * 8 + 4] & 65535].blend) W.itemMaterial(i, this.app.seeThrough(W.itemMat[i]));
    }
  }
  get material() {
    return this.W.itemMat[this.items[0]];
  }
  set material(m) {
    for (const i of this.items) this.W.itemMaterial(i, m);
  }
  paint(props2) {
    const { color: c, alpha: a, ...rest } = props2;
    if (Object.keys(rest).length) {
      for (const i of this.items) {
        const m = this.W.itemMat[i];
        this.W.itemMaterial(i, this.app.materialFor({ ...diff(m), ...rest }));
      }
    }
    if (c != null) this.color = c;
    if (a != null) this.alpha = a;
    return this;
  }
  get visible() {
    return this._v !== false;
  }
  set visible(v) {
    this._v = v;
    for (const i of this.items)
      if (this._ih) v ? this.W.held.add(i) : this.W.held.delete(i);
      else this.W.itemFlags(i, v ? 1 : 0, v ? 0 : 1);
    if (this.kids) for (const k of this.kids) k.visible = v;
  }
  get shadow() {
    return this._sh !== false;
  }
  set shadow(v) {
    this._sh = v;
    for (const i of this.items) this.W.itemFlags(i, v ? 2 : 0, v ? 0 : 2);
  }
  // lines round it (app.outlines sets their colour and width), and held right in front of the camera so it never pokes into walls
  get outline() {
    return !!this._ln;
  }
  set outline(v) {
    this._ln = v;
    for (const i of this.items) v ? this.W.lined.add(i) : this.W.lined.delete(i);
    this.app.wake();
    if (this.kids) for (const k of this.kids) k.outline = v;
  }
  get inHands() {
    return !!this._ih;
  }
  set inHands(v) {
    this._ih = v;
    for (const i of this.items) {
      v ? this.W.held.add(i) : this.W.held.delete(i);
      this.W.itemFlags(i, v ? 0 : 1, v ? 1 : 0);
    }
    if (v) this.shadow = false;
    if (this.kids) for (const k of this.kids) k.inHands = v;
  }
  // family: children move with their parent
  add(child, x, y, z) {
    child.up?.kids?.delete(child);
    if (!child.l) {
      const f = this.W.xf, k = child.k;
      child.l = new Float64Array(8);
      for (let i = 0; i < 8; i++) child.l[i] = f[k + i];
    }
    child.up = this;
    (this.kids ||= /* @__PURE__ */ new Set()).add(child);
    if (x !== void 0) child.at(x, y ?? 0, z ?? 0);
    this.app.family.add(child);
    this.app.familyOrder = null;
    return child;
  }
  detach() {
    if (!this.up) return this;
    this.settle();
    this.up.kids.delete(this);
    this.up = null;
    this.l = null;
    this._r = null;
    this.app.family.delete(this);
    this.app.familyOrder = null;
    return this;
  }
  hold(boneName, child, x = 0, y = 0, z = 0) {
    this.add(child, x, y, z);
    child.boneOf = boneName;
    return child;
  }
  // put something in a character's hand
  settle() {
    const f = this.W.xf, l = this.l, c = this.k;
    let p, s, Q;
    if (this.boneOf) {
      const b = this.up.bone(this.boneOf);
      p = [b.x, b.y, b.z];
      s = b.scale;
      Q = b.q;
    } else {
      const k = this.up.k;
      p = [f[k], f[k + 1], f[k + 2]];
      s = f[k + 3];
      Q = f[k + 7] > 1.5 ? [0, Math.sin(f[k + 5] / 2), 0, Math.cos(f[k + 5] / 2)] : [f[k + 4], f[k + 5], f[k + 6], f[k + 7]];
    }
    const v = quat.rotate(Q, [l[0] * s, l[1] * s, l[2] * s]), q = quat.mul(Q, l[7] > 1.5 ? [0, Math.sin(l[5] / 2), 0, Math.cos(l[5] / 2)] : [l[4], l[5], l[6], l[7]]);
    f[c] = p[0] + v[0];
    f[c + 1] = p[1] + v[1];
    f[c + 2] = p[2] + v[2];
    f[c + 3] = s * l[3];
    f[c + 4] = q[0];
    f[c + 5] = q[1];
    f[c + 6] = q[2];
    f[c + 7] = q[3];
    this.W.touch(this.e);
  }
  // events: tap, press, release, over, out, hit, leave, end
  on(name, fn) {
    (this.events ||= {})[name] = fn;
    if (/tap|press|release|over|out/.test(name)) this.app.input.tappable = true;
    return this;
  }
  fire(name, ...a) {
    this.events?.[name]?.(...a);
  }
  tween(to, o) {
    return this.app.tween(this, to, o);
  }
  // animation (models with clips)
  get clips() {
    return this.model?.clips ? [...this.model.clips.keys()] : [];
  }
  play(name, o = {}) {
    const M = this.model;
    if (!M?.clips?.size) return this;
    let c = M.clips.get(name);
    if (!c) {
      const want = String(name).toLowerCase();
      c = [...M.clips.values()].find((k) => k.name.toLowerCase() === want) || [...M.clips.values()].find((k) => k.name.toLowerCase().includes(want));
      if (!c) {
        console.warn(`Tachyon: no animation "${name}". This model has ${this.clips.join(", ")}.`);
        return this;
      }
    }
    const a = this.anim, t = this.W.time;
    if (a.clip === c && a.loop && !o.restart) {
      if (o.speed && o.speed !== a.speed) this.speed = o.speed;
      return this;
    }
    const fade = o.fade ?? 0.2;
    a.from = a.clip && fade > 0 ? { clip: a.clip, start: a.start, speed: a.speed, loop: a.loop } : null;
    a.clip = c;
    a.start = t - (o.from || 0) / (o.speed || 1);
    a.speed = o.speed ?? 1;
    a.loop = o.loop !== false;
    a.fade = fade;
    a.fadeStart = t;
    this.playing = c.name;
    this.W.animDirty = true;
    clearTimeout(this._end);
    this.ends = a.loop ? 0 : t + c.duration / a.speed;
    if (this.ends) this.app.ending.add(this);
    return this;
  }
  set speed(s) {
    const a = this.anim, t = this.W.time;
    if (!a) return;
    a.start = t - (t - a.start) * a.speed / Math.max(s, 1e-4);
    a.speed = s;
    this.W.animDirty = true;
  }
  get speed() {
    return this.anim?.speed ?? 1;
  }
  bone(name) {
    const M = this.model, S3 = M?.skin, w = this.world, f = this.W.xf, sc = f[this.k + 3], Q = this.up || f[this.k + 7] <= 1.5 ? [f[this.k + 4], f[this.k + 5], f[this.k + 6], f[this.k + 7]] : [0, Math.sin(f[this.k + 5] / 2), 0, Math.cos(f[this.k + 5] / 2)];
    if (!S3) return { x: w[0], y: w[1], z: w[2], q: Q, scale: sc };
    let j = S3.names.indexOf(name);
    if (j < 0) j = S3.names.findIndex((n) => n.toLowerCase().includes(String(name).toLowerCase()));
    if (j < 0) {
      if (!(S3.told ||= /* @__PURE__ */ new Set()).has(name)) {
        S3.told.add(name);
        console.warn(`Tachyon: no bone "${name}". Bones: ${S3.names.slice(0, 60).join(", ")}`);
      }
      j = 0;
    }
    const a = this.anim, c = a.clip, C = this.W.clips, J = a.joints * 12, last = Math.max(c.frames - 1, 1);
    let fr2 = (this.W.time - a.start) * c.fps * a.speed;
    fr2 = a.loop ? fr2 - Math.floor(fr2 / last) * last : Math.max(0, Math.min(fr2, c.frames - 1));
    const k = Math.floor(fr2), i = c.at * 4 + k * J + j * 12, e = c.at * 4 + Math.min(k + 1, c.frames - 1) * J + j * 12, t = fr2 - k, m = new Float64Array(12);
    for (let n = 0; n < 12; n++) m[n] = C[i + n] + (C[e + n] - C[i + n]) * t;
    const B = S3.bind[j], r = [0, 1, 2].map(
      (y) => [0, 1, 2, 3].map((x) => m[y * 4] * B[x] + m[y * 4 + 1] * B[4 + x] + m[y * 4 + 2] * B[8 + x] + (x === 3 ? m[y * 4 + 3] : 0))
    ), ax = [0, 1, 2].map((x) => [r[0][x], r[1][x], r[2][x]]), l = ax.map((v) => Math.hypot(...v) || 1), q = quat.fromAxes(...ax.map((v, n) => v.map((z) => z / l[n]))), p = quat.rotate(Q, [r[0][3] * sc, r[1][3] * sc, r[2][3] * sc]);
    return { x: w[0] + p[0], y: w[1] + p[1], z: w[2] + p[2], q: quat.mul(Q, q), scale: sc };
  }
  // physics shortcuts (need body: ... and app.physics)
  get body() {
    return this.b;
  }
  push(x, y, z) {
    this.b?.push(x, y, z);
    return this;
  }
  hop(v) {
    this.b?.hop(v);
    return this;
  }
  get velocity() {
    return this.b?.velocity || { x: 0, y: 0, z: 0 };
  }
  set velocity(v) {
    if (this.b) this.b.velocity = v;
  }
  remove() {
    if (this.gone) return;
    this.gone = true;
    if (this.kids) for (const k of [...this.kids]) k.remove();
    this.up?.kids?.delete(this);
    const A = this.app, W = this.W;
    A.family.delete(this);
    A.familyOrder = null;
    A.ending.delete(this);
    this.b?.remove();
    for (const i of this.items) W.removeItem(i);
    if (this.anim) {
      const a = this.anim;
      W.anims.splice(W.anims.indexOf(a), 1);
      W.freeJoints.push({ at: a.at, n: a.joints });
      W.animDirty = true;
    }
    W.freeEntity(this.e);
    A.byEntity.delete(this.e);
    A.unlink?.(this);
    this.items = [];
  }
};
var diff = (m) => {
  const o = {};
  for (const k in m.v) o[k] = m.v[k];
  return o;
};
var Group = class {
  constructor(app, n, parts, init, o = {}) {
    const W = this.W = app.world;
    this.app = app;
    this.n = n;
    W.ents = Math.ceil(W.ents / 64) * 64;
    this.first = W.entities(Math.ceil(n / 64) * 64);
    this.itemSets = parts.map((p) => W.itemsFor(this.first, n, p.mesh, p.mat, 4294967295, o.shadow === false ? 1 : 3));
    this.extra = {};
    const s = {}, base2 = {};
    this.first8 = this.first * 8;
    for (let i = 0; i < n; i++) {
      for (const k2 in s) if (!(k2 in this.extra)) delete s[k2];
      s.x = s.y = s.z = s.turnX = s.turnY = s.turnZ = 0;
      s.scale = 1;
      s.size = null;
      s.color = null;
      s.alpha = 1;
      s.i = i;
      s.n = n;
      init?.(s, i);
      const f = W.xf, k = this.first8 + i * 8;
      f[k] = s.x;
      f[k + 1] = s.y;
      f[k + 2] = s.z;
      f[k + 3] = s.scale;
      if (s.turnX || s.turnZ) f.set(quat.euler(s.turnX, s.turnY, s.turnZ), k + 4);
      else if (s.turnY) {
        f[k + 4] = f[k + 6] = 0;
        f[k + 5] = s.turnY;
        f[k + 7] = 2;
      }
      if (s.color != null || s.alpha < 1) {
        const c = color(s.color), v = pack8([c[0], c[1], c[2], c[3] * s.alpha]);
        for (const a of this.itemSets) W.it[(a + i) * 8 + 6] = v;
      }
      if (s.size) {
        const z = Array.isArray(s.size) ? s.size : [s.size, s.size, s.size];
        for (const a of this.itemSets) W.itF.set(z, (a + i) * 8);
      }
      for (const p in s)
        if (!/^(x|y|z|scale|size|color|alpha|i|n)$/.test(p) && typeof s[p] === "number" && (!/^turn/.test(p) || s[p]))
          (this.extra[p] ||= new Float32Array(n))[i] = s[p];
    }
    W.touchRange(this.first, this.first + n - 1);
  }
  update(fn, o = {}) {
    this.stop();
    this.motion = new Motion(this.W, fn, {
      base: this.first,
      n: this.n,
      itemBase: this.itemSets[0],
      names: Object.keys(this.extra),
      init: this.extra,
      values: o.values,
      on: o.on
    });
    if (this.extra.turnY || this.extra.turnX || this.extra.turnZ) {
      const t = this.motion.turn = new Float32Array(this.n * 3);
      for (let i = 0; i < this.n; i++) {
        t[i * 3] = this.extra.turnX?.[i] || 0;
        t[i * 3 + 1] = this.extra.turnY?.[i] || 0;
        t[i * 3 + 2] = this.extra.turnZ?.[i] || 0;
      }
    }
    this.W.fns.push(this.motion);
    return this;
  }
  set(values) {
    Object.assign(this.motion.given, values);
    this.motion.sync();
    return this;
  }
  // numbers your update function reads as its 4th argument
  stop() {
    if (this.motion) {
      this.W.fns.splice(this.W.fns.indexOf(this.motion), 1);
      this.motion.free();
      this.motion = null;
    }
    return this;
  }
  each(fn) {
    const W = this.W, me = this, o = {
      get x() {
        return W.xf[o.k];
      },
      set x(v) {
        W.xf[o.k] = v;
      },
      get y() {
        return W.xf[o.k + 1];
      },
      set y(v) {
        W.xf[o.k + 1] = v;
      },
      get z() {
        return W.xf[o.k + 2];
      },
      set z(v) {
        W.xf[o.k + 2] = v;
      },
      get scale() {
        return W.xf[o.k + 3];
      },
      set scale(v) {
        W.xf[o.k + 3] = v;
      },
      set turnY(v) {
        const f = W.xf, k = o.k;
        f[k + 4] = f[k + 6] = 0;
        f[k + 5] = v;
        f[k + 7] = 2;
      },
      set color(c) {
        const v = pack8(color(c));
        for (const a of me.itemSets) {
          W.it[(a + o.i) * 8 + 6] = v;
          W.touchItem(a + o.i);
        }
      },
      set visible(v) {
        for (const a of me.itemSets) W.itemFlags(a + o.i, v ? 1 : 0, v ? 0 : 1);
      },
      i: 0,
      k: 0
    };
    for (let i = 0; i < this.n; i++) {
      o.i = i;
      o.k = this.first8 + i * 8;
      fn(o, i);
    }
    W.touchRange(this.first, this.first + this.n - 1);
    return this;
  }
  set visible(v) {
    for (const a of this.itemSets) for (let i = 0; i < this.n; i++) this.W.itemFlags(a + i, v ? 1 : 0, v ? 0 : 1);
  }
  remove() {
    this.stop();
    for (const a of this.itemSets) for (let i = 0; i < this.n; i++) this.W.removeItem(a + i);
    if (this.pals) {
      for (const a of this.pals) {
        this.W.anims.splice(this.W.anims.indexOf(a), 1);
        this.W.freeJoints.push({ at: a.at, n: a.joints });
      }
      this.W.animDirty = true;
    }
  }
};
var Light = class {
  constructor(app, o) {
    this.app = app;
    Object.assign(this, {
      type: o.dir || o.angle || o.at ? "spot" : "point",
      x: 0,
      y: 3,
      z: 0,
      _col: "#fff",
      power: 10,
      radius: 12,
      angle: 0.6,
      soft: 0.4,
      dir: [0, -1, 0],
      shadow: false,
      on: true,
      up: null,
      off: [0, 0, 0]
    });
    for (const k in o) this[k] = o[k];
  }
  get color() {
    return this._col;
  }
  set color(c) {
    this._col = c;
    this._c = null;
  }
  set at(t) {
    const p = Array.isArray(t) ? t : [t.x, t.y, t.z];
    this.type = "spot";
    this.dir = norm([p[0] - this.x, p[1] - this.y, p[2] - this.z]);
  }
  follow(thing, x = 0, y = 0, z = 0) {
    this.up = thing;
    this.off = [x, y, z];
    this.dir0 = this.dir;
    return this;
  }
  settle() {
    const t = this.up;
    if (t.gone) {
      this.remove();
      return;
    }
    const f = t.W.xf, k = t.k, Q = f[k + 7] > 1.5 ? [0, Math.sin(f[k + 5] / 2), 0, Math.cos(f[k + 5] / 2)] : [f[k + 4], f[k + 5], f[k + 6], f[k + 7]], p = quat.rotate(Q, this.off);
    this.x = f[k] + p[0];
    this.y = f[k + 1] + p[1];
    this.z = f[k + 2] + p[2];
    if (this.type === "spot") this.dir = quat.rotate(Q, this.dir0);
  }
  remove() {
    const l = this.app.world.lights, i = l.indexOf(this);
    if (i >= 0) l.splice(i, 1);
  }
};

// src/shapes.js
var grid = (w, h, at, flip) => {
  const p = [], n = [], uv = [], i = [];
  for (let y = 0; y <= h; y++)
    for (let x = 0; x <= w; x++) {
      const [a, b] = at(x / w, y / h);
      p.push(...a);
      n.push(...b);
      uv.push(x / w, y / h);
    }
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const a = y * (w + 1) + x, b = a + w + 1;
      flip ? i.push(a, b, a + 1, a + 1, b, b + 1) : i.push(a, a + 1, b, a + 1, b + 1, b);
    }
  return { p, n, uv, i };
};
var join = (...g) => {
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
var lods = (make, list, at) => {
  const g = make(...list[0]);
  g.lods = list.slice(1).map((l) => make(...l));
  g.lodAt = at || [0.3, 0.1, 0.03];
  return g;
};
var TAU = Math.PI * 2;
var shapes = {
  box(round = 0, seg = 4) {
    if (round > 0) return lods((s) => shapes._box(Math.min(round, 0.5), s), [[seg], [2], [1]], [0.22, 0.06, 0.02]);
    return shapes._box(0, 0);
  },
  _box(r, seg) {
    const o = { p: [], n: [], uv: [], i: [] }, n = r ? seg * 2 + 1 : 1, h = 0.5 - r;
    if (!r) o.cube = true;
    for (const f of [1, 3, 5, 0, 2, 4]) {
      const ax = f >> 1, s = f & 1 ? 1 : -1, b = o.p.length / 3;
      for (let y = 0; y <= n; y++)
        for (let x = 0; x <= n; x++) {
          const at = (k) => {
            if (!r) return k / n - 0.5;
            const lo = k <= seg;
            return (lo ? -h : h) + (lo ? -1 + k / seg : (k - seg - 1) / seg) * r;
          }, p = [0, 0, 0];
          p[ax] = s * 0.5;
          p[(ax + 1) % 3] = at(x);
          p[(ax + 2) % 3] = at(y);
          const u = ax === 0 ? [0.5 - s * p[2], 0.5 - p[1]] : ax === 1 ? [p[0] + 0.5, 0.5 + s * p[2]] : [0.5 + s * p[0], 0.5 - p[1]];
          let m = [0, 0, 0];
          m[ax] = s;
          if (r) {
            const c = p.map((q) => Math.max(-h, Math.min(h, q)));
            m = norm([p[0] - c[0], p[1] - c[1], p[2] - c[2]]);
            for (let k = 0; k < 3; k++) p[k] = c[k] + m[k] * r;
          }
          o.p.push(...p);
          o.n.push(...m);
          o.uv.push(...u);
        }
      for (let y = 0; y < n; y++)
        for (let x = 0; x < n; x++) {
          const a = b + y * (n + 1) + x, d = a + n + 1;
          s > 0 ? o.i.push(a, a + 1, d, a + 1, d + 1, d) : o.i.push(a, d, a + 1, a + 1, d, d + 1);
        }
    }
    return o;
  },
  // a box of real size [w, h, d] whose rounded edges keep the same width all round. It comes back one unit big, ready to be given that size.
  bevel([w, h, d], r = 0.1) {
    const S3 = [w, h, d], q = Math.min(r, w / 2, h / 2, d / 2), m = (k) => {
      const g = shapes._box(0.25, k);
      for (let i = 0; i < g.p.length; i += 3) {
        const n = [0, 1, 2].map((j) => g.n[i + j]), z = norm(n.map((v, j) => v * S3[j]));
        for (let j = 0; j < 3; j++) {
          const c = Math.sign(g.p[i + j] - n[j] * 0.25);
          g.p[i + j] = (c * (S3[j] / 2 - q) + n[j] * q) / S3[j];
          g.n[i + j] = z[j];
        }
      }
      return g;
    };
    return lods(m, [[3], [1]], [0.05]);
  },
  facet(g) {
    const p = [], n = [], uv = [], c = [], i = [];
    for (let t = 0; t < g.i.length; t += 3) {
      const [a, b, d] = [0, 1, 2].map((k) => [0, 1, 2].map((j) => g.p[g.i[t + k] * 3 + j])), u = b.map((v2, j) => v2 - a[j]), v = d.map((x, j) => x - a[j]), m = norm([u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]);
      for (let k = 0; k < 3; k++) {
        const e = g.i[t + k];
        p.push(g.p[e * 3], g.p[e * 3 + 1], g.p[e * 3 + 2]);
        n.push(...m);
        uv.push(g.uv ? g.uv[e * 2] : 0, g.uv ? g.uv[e * 2 + 1] : 0);
        if (g.c) c.push(...[0, 1, 2, 3].map((j) => g.c[e * 4 + j]));
        i.push(i.length);
      }
    }
    return { p, n, uv, i, ...g.c ? { c } : {} };
  },
  // flat faces, for a low-poly look
  sphere(w = 56, h = 36) {
    const m = (w2, h2) => grid(
      w2,
      h2,
      (u, v) => {
        const t = v * Math.PI, a = u * TAU, n = [Math.sin(t) * Math.cos(a), Math.cos(t), -Math.sin(t) * Math.sin(a)];
        return [n.map((q) => q * 0.5), n];
      },
      true
    );
    return lods(m, [
      [w, h],
      [Math.min(w, 22), Math.min(h, 14)],
      [Math.min(w, 11), Math.min(h, 7)],
      [6, 4]
    ]);
  },
  capsule(height = 2, seg = 28) {
    const c = Math.max(0, height / 2 - 0.5), m = (s) => {
      const r = Math.max(3, s >> 2);
      return grid(
        s,
        r * 2 + 1,
        (u, v) => {
          const k = Math.round(v * (r * 2 + 1)), top = k <= r, t = (top ? k / r : 1 + (k - r - 1) / r) * Math.PI / 2, a = u * TAU, n = [Math.sin(t) * Math.cos(a), Math.cos(t), -Math.sin(t) * Math.sin(a)];
          return [[n[0] * 0.5, n[1] * 0.5 + (top ? c : -c), n[2] * 0.5], n];
        },
        true
      );
    };
    return lods(m, [[seg], [16], [8]]);
  },
  cylinder(seg = 48, top = 1) {
    const m = (s) => {
      const k = 1 - top, side = grid(
        s,
        1,
        (u, v) => {
          const a = u * TAU, c = Math.cos(a), d = -Math.sin(a), r = (v ? 1 : top) * 0.5;
          return [[c * r, 0.5 - v, d * r], norm([c, k * 0.5, d])];
        },
        true
      ), cap = (y, r) => {
        const o = { p: [0, y * 0.5, 0], n: [0, y, 0], uv: [0.5, 0.5], i: [] };
        for (let i = 0; i <= s; i++) {
          const a = i / s * TAU;
          o.p.push(Math.cos(a) * r * 0.5, y * 0.5, -Math.sin(a) * r * 0.5);
          o.n.push(0, y, 0);
          o.uv.push(0.5 + Math.cos(a) * 0.5, 0.5 + Math.sin(a) * 0.5 * y);
          if (i) y > 0 ? o.i.push(0, i, i + 1) : o.i.push(0, i + 1, i);
        }
        return o;
      };
      return join(side, ...top > 0 ? [cap(1, top)] : [], cap(-1, 1));
    };
    return lods(m, [[seg], [18], [8]]);
  },
  cone(seg = 36) {
    return shapes.cylinder(seg, 0);
  },
  torus(tube = 0.16, a = 56, b = 22) {
    const R2 = 0.5 - tube, m = (a2, b2) => grid(
      a2,
      b2,
      (u, v) => {
        const s = u * TAU, w = v * TAU, n = [Math.cos(w) * Math.cos(s), Math.sin(w), -Math.cos(w) * Math.sin(s)];
        return [[R2 * Math.cos(s) + tube * n[0], tube * n[1], -R2 * Math.sin(s) + tube * n[2]], n];
      },
      false
    );
    return lods(m, [
      [a, b],
      [28, 12],
      [14, 7]
    ]);
  },
  plane(seg = 1) {
    return grid(
      seg,
      seg,
      (u, v) => [
        [u - 0.5, 0, v - 0.5],
        [0, 1, 0]
      ],
      true
    );
  },
  card() {
    return {
      p: [-0.5, 0.5, 0, 0.5, 0.5, 0, -0.5, -0.5, 0, 0.5, -0.5, 0],
      n: [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1],
      uv: [0, 0, 1, 0, 0, 1, 1, 1],
      i: [0, 2, 1, 1, 2, 3]
    };
  },
  ground(size = 100, seg = 100, height = () => 0) {
    const n = seg + 1, p = new Float32Array(n * n * 3), uv = new Float32Array(n * n * 2), N2 = new Float32Array(n * n * 3), i = new Uint32Array(seg * seg * 6), s = size / seg;
    let k = 0;
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++, k++) {
        const a = x * s - size / 2, b = y * s - size / 2, h = height(a, b), e = s * 0.5;
        p[k * 3] = a;
        p[k * 3 + 1] = h;
        p[k * 3 + 2] = b;
        uv[k * 2] = x / seg;
        uv[k * 2 + 1] = y / seg;
        const q = norm([height(a - e, b) - height(a + e, b), 2 * e, height(a, b - e) - height(a, b + e)]);
        N2.set(q, k * 3);
      }
    k = 0;
    for (let y = 0; y < seg; y++)
      for (let x = 0; x < seg; x++) {
        const a = y * n + x, b = a + n;
        i[k++] = a;
        i[k++] = b;
        i[k++] = a + 1;
        i[k++] = a + 1;
        i[k++] = b;
        i[k++] = b + 1;
      }
    return { p, n: N2, uv, i };
  },
  tube(path, radius = 0.1, seg = 10, closed = false) {
    const m = path.length, T2 = path.map((p, i) => {
      const a = path[closed ? (i + m - 1) % m : Math.max(0, i - 1)], b = path[closed ? (i + 1) % m : Math.min(m - 1, i + 1)];
      return norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
    });
    let u = Math.abs(T2[0][1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    const U = T2.map((t) => {
      const d = u[0] * t[0] + u[1] * t[1] + u[2] * t[2];
      return u = norm([u[0] - t[0] * d, u[1] - t[1] * d, u[2] - t[2] * d]);
    }), rows = closed ? m : m - 1;
    return grid(
      seg,
      rows,
      (s, v) => {
        const i = Math.round(v * rows) % m, t = T2[i], a = U[i], b = [t[1] * a[2] - t[2] * a[1], t[2] * a[0] - t[0] * a[2], t[0] * a[1] - t[1] * a[0]], w = s * TAU, c = Math.cos(w), d = Math.sin(w), n = [a[0] * c + b[0] * d, a[1] * c + b[1] * d, a[2] * c + b[2] * d], r = typeof radius === "function" ? radius(v) : radius, p = path[i];
        return [[p[0] + n[0] * r, p[1] + n[1] * r, p[2] + n[2] * r], n];
      },
      false
    );
  },
  lathe(outline, seg = 32) {
    if (outline[0][1] < outline[outline.length - 1][1]) outline = [...outline].reverse();
    return grid(
      seg,
      outline.length - 1,
      (u, v) => {
        const k = Math.round(v * (outline.length - 1)), a = u * TAU, [r, y] = outline[k], p = outline[Math.max(0, k - 1)], q = outline[Math.min(outline.length - 1, k + 1)], n = norm([p[1] - q[1], q[0] - p[0], 0]);
        return [
          [r * Math.cos(a), y, -r * Math.sin(a)],
          [n[0] * Math.cos(a), n[1], -n[0] * Math.sin(a)]
        ];
      },
      true
    );
  },
  // [[radius, height], ...] from top to bottom
  extrude(points, depth = 1) {
    const n = points.length, o = { p: [], n: [], uv: [], i: [] }, tri = ears(points);
    for (const s of [1, -1]) {
      const b = o.p.length / 3;
      for (const [x, y] of points) {
        o.p.push(x, y, s * depth / 2);
        o.n.push(0, 0, s);
        o.uv.push(x, -y);
      }
      for (let k = 0; k < tri.length; k += 3)
        s > 0 ? o.i.push(b + tri[k], b + tri[k + 1], b + tri[k + 2]) : o.i.push(b + tri[k], b + tri[k + 2], b + tri[k + 1]);
    }
    for (let k = 0; k < n; k++) {
      const a = points[k], c = points[(k + 1) % n], m = norm([c[1] - a[1], a[0] - c[0], 0]), b = o.p.length / 3;
      for (const [q, z] of [
        [a, 1],
        [c, 1],
        [a, -1],
        [c, -1]
      ]) {
        o.p.push(q[0], q[1], z * depth / 2);
        o.n.push(...m);
        o.uv.push(q === a ? 0 : 1, z > 0 ? 0 : 1);
      }
      o.i.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
    }
    return o;
  },
  join
};
function ears(p) {
  const n = p.length, V4 = p.map((_, i) => i), out = [];
  const area = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  if (p.reduce((s, a, i) => s + a[0] * p[(i + 1) % n][1] - a[1] * p[(i + 1) % n][0], 0) < 0) V4.reverse();
  let guard2 = n * n;
  while (V4.length > 3 && guard2--) {
    for (let i = 0; i < V4.length; i++) {
      const a = V4[(i + V4.length - 1) % V4.length], b = V4[i], c = V4[(i + 1) % V4.length];
      if (area(p[a], p[b], p[c]) <= 1e-9) continue;
      if (V4.some(
        (k) => k !== a && k !== b && k !== c && area(p[a], p[b], p[k]) >= 0 && area(p[b], p[c], p[k]) >= 0 && area(p[c], p[a], p[k]) >= 0
      ))
        continue;
      out.push(a, b, c);
      V4.splice(i, 1);
      break;
    }
  }
  out.push(...V4.slice(0, 3));
  return out;
}

// src/camera.js
var Camera = class {
  constructor(app) {
    this.app = app;
    this.x = 0;
    this.y = 4;
    this.z = 9;
    this.target = [0, 0, 0];
    this.fov = 55;
    this.near = 0.1;
    this.far = 1e3;
    this.ortho = 0;
    this.roll = 0;
    this.mode = null;
    this.yaw = 0;
    this.tilt = 0.3;
    this.dist = 9;
    this.kick = 0;
    this.kickT = 0;
    this.push = [0, 0, 0];
  }
  at(x, y, z) {
    this.x = x;
    this.y = y;
    this.z = z;
    this.mode = null;
    return this;
  }
  look(x, y, z) {
    this.target = Array.isArray(x) ? [...x] : typeof x === "object" ? [...x.world] : [x, y, z];
    this.mode = this.mode === "free" ? this.mode : null;
    return this;
  }
  // drag to turn, pinch or scroll to zoom
  orbit(target = [0, 0, 0], o = {}) {
    this.mode = "orbit";
    this.of = target;
    const p = this.point(target), d = [this.x - p[0], this.y - p[1], this.z - p[2]], l = Math.hypot(...d) || 9;
    this.dist = this.want = o.distance ?? l;
    this.yaw = o.yaw ?? Math.atan2(d[0], d[2]);
    this.tilt = o.tilt ?? Math.asin(clamp(d[1] / l, -1, 1));
    this.o = { min: this.dist * 0.3, max: this.dist * 4, low: -0.1, high: 1.5, auto: 0, zoom: true, ...o };
    this.zooms = this.o.zoom;
    this.fresh = true;
    return this;
  }
  // stay behind something. drag: true lets the player look around it
  follow(thing, o = {}) {
    this.mode = "follow";
    this.of = thing;
    this.o = { distance: 7, height: 3, smooth: 6, up: 1, drag: false, behind: !o.drag, avoid: true, min: 2, max: 14, zoom: !!o.drag, ...o };
    this.dist = this.want = this.o.distance;
    this.tilt = o.tilt ?? Math.atan2(this.o.height, this.o.distance);
    this.yaw = o.yaw ?? (this.o.behind && thing.turnY !== void 0 ? thing.turnY + Math.PI : 0);
    this.zooms = this.o.zoom;
    this.fresh = true;
    return this;
  }
  first(thing, o = {}) {
    this.mode = "first";
    this.of = thing;
    this.o = { height: 1.6, speed: 1, ...o };
    this.yaw = o.yaw ?? (thing.turnY || 0) + Math.PI;
    this.tilt = 0;
    this.zooms = false;
    return this;
  }
  free() {
    this.mode = null;
    this.zooms = false;
    return this;
  }
  shake(power = 0.3, time = 0.35) {
    this.kick = Math.max(this.kick * (this.kickT > 0 ? 1 : 0), power);
    this.kickT = this.kickL = time;
    return this;
  }
  point(t) {
    return Array.isArray(t) ? t : t.world || [t.x, t.y, t.z];
  }
  // turn stick or key movement into world directions as seen from here: [x, z]
  relative(m = this.app.input.move) {
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    return [m.x * c - m.y * s, -m.x * s - m.y * c];
  }
  update(dt) {
    const I2 = this.app.input, o = this.o, L = I2.look, S3 = 52e-4;
    if (this.zooms) {
      this.want = clamp(this.want * (1 + I2.wheel * 0.12) / (1 + I2.pinch), o.min, o.max);
      this.dist += (this.want - this.dist) * Math.min(1, dt * 12);
    }
    if (this.mode === "orbit") {
      const free = !I2.hot?.thing.events?.drag;
      if (free) {
        this.yaw -= L.x * S3;
        this.tilt = clamp(this.tilt + L.y * S3, o.low, o.high);
      }
      if (o.auto && !I2.pointer.down) this.yaw += o.auto * dt;
      const p = this.point(this.of), c = Math.cos(this.tilt);
      this.target = [...p];
      this.x = p[0] + Math.sin(this.yaw) * c * this.dist;
      this.y = p[1] + Math.sin(this.tilt) * this.dist;
      this.z = p[2] + Math.cos(this.yaw) * c * this.dist;
    } else if (this.mode === "follow") {
      const t = this.of, p = [...this.point(t)], k = this.fresh ? 1 : 1 - Math.exp(-o.smooth * dt);
      p[1] += o.up;
      if (o.drag) {
        this.yaw -= L.x * S3;
        this.tilt = clamp(this.tilt + L.y * S3, -0.25, 1.35);
      } else if (o.behind) {
        let d2 = Math.atan2(t.forward[0], t.forward[2]) + Math.PI - this.yaw;
        d2 -= Math.round(d2 / (Math.PI * 2)) * Math.PI * 2;
        this.yaw += d2 * k;
      }
      for (let i = 0; i < 3; i++) this.target[i] += (p[i] - this.target[i]) * (this.fresh ? 1 : Math.min(1, k * 2.2));
      let D = Math.hypot(this.dist, o.drag ? 0 : 0), T2 = this.tilt;
      const c = Math.cos(T2), d = [Math.sin(this.yaw) * c, Math.sin(T2), Math.cos(this.yaw) * c];
      if (o.avoid && this.app.physics && !this.app.physics.flat) {
        const h = this.app.physics.ray(this.target, d, D + 0.4, t);
        if (h && h.distance < D + 0.4 && !h.thing?.b?.o.sensor && h.thing?.b?.type === "fixed") D = Math.max(0.8, h.distance - 0.35);
      } else if (o.avoid && !this.app.physics && t.e !== void 0 && this.app.world.items) {
        const W = this.app.world, h = W.raycast(
          this.target,
          d,
          D + 0.3,
          (e, i) => e !== t.e && !(W.itemMat[i].flags & 136) && !W.held.has(i) && W.itemMesh[i].radius * W.itF[i * 8 + 1] > 0.35 && !W.itemMesh[i].skin && this.app.byEntity.get(e)?.solid !== false && this.app.byEntity.get(e)?.up !== t
        );
        if (h) D = Math.max(0.8, h.distance - 0.3);
      }
      this.gap = this.fresh ? D : D < this.gap ? D : this.gap + (D - this.gap) * Math.min(1, dt * 5);
      this.x = this.target[0] + d[0] * this.gap;
      this.y = this.target[1] + d[1] * this.gap;
      this.z = this.target[2] + d[2] * this.gap;
      this.fresh = false;
    } else if (this.mode === "first") {
      this.yaw -= L.x * S3 * 0.5 * o.speed;
      this.tilt = clamp(this.tilt - L.y * S3 * 0.5 * o.speed, -1.5, 1.5);
      const p = this.point(this.of), c = Math.cos(this.tilt);
      this.x = p[0];
      this.y = p[1] + o.height;
      this.z = p[2];
      this.target = [this.x - Math.sin(this.yaw) * c, this.y + Math.sin(this.tilt), this.z - Math.cos(this.yaw) * c];
    }
    this.apply(dt);
  }
  apply(dt = 0) {
    const C = this.app.world.camera;
    let a = 0, b = 0;
    if (this.kickT > 0) {
      this.kickT -= dt;
      const k = this.kick * Math.max(this.kickT / this.kickL, 0) ** 2, t = this.app.time * 37;
      a = (Math.sin(t * 1.7) + Math.sin(t * 2.9)) * 0.5 * k;
      b = (Math.sin(t * 2.3 + 1) + Math.sin(t * 3.7)) * 0.5 * k;
    }
    C.eye[0] = this.x + a;
    C.eye[1] = this.y + b;
    C.eye[2] = this.z;
    C.target[0] = this.target[0] + a * 0.4;
    C.target[1] = this.target[1] + b * 0.4;
    C.target[2] = this.target[2];
    C.fov = this.app.width < this.app.height && !this.ortho ? 2 * Math.atan(Math.tan(this.fov * Math.PI / 360) * Math.min(1.35, Math.sqrt(this.app.height / this.app.width))) * 180 / Math.PI : this.fov;
    C.near = this.near;
    C.far = this.far;
    C.ortho = this.ortho;
    C.roll = this.roll + a * 0.02;
  }
  get axes() {
    const C = this.app.world.camera;
    return basis([this.x, this.y, this.z], this.target, C.roll);
  }
  get forward() {
    return this.axes[2];
  }
  ray(px, py) {
    const [r, u, f] = this.axes, a = this.app, asp = a.width / a.height, x = px / a.width * 2 - 1, y = 1 - py / a.height * 2;
    if (this.ortho) {
      const h = this.ortho / 2;
      return { from: [0, 1, 2].map((i) => this.app.world.camera.eye[i] + r[i] * x * h * asp + u[i] * y * h), dir: f };
    }
    const t = Math.tan(a.world.camera.fov * Math.PI / 360);
    return { from: [this.x, this.y, this.z], dir: norm([0, 1, 2].map((i) => f[i] + r[i] * x * t * asp + u[i] * y * t)) };
  }
  ground(px, py, h = 0) {
    const { from, dir } = this.ray(px, py), t = (h - from[1]) / dir[1];
    return t > 0 && t < 1e5 ? [from[0] + dir[0] * t, h, from[2] + dir[2] * t] : null;
  }
  // the spot on the floor under a finger
  screen(p) {
    const w = this.point(p), [r, u, f] = this.axes, d = sub(w, [this.x, this.y, this.z]), z = dot(d, f), a = this.app, t = this.ortho ? this.ortho / 2 / Math.max(z, 1e-3) : Math.tan(a.world.camera.fov * Math.PI / 360), k = 1 / (Math.max(z, 1e-3) * t);
    return {
      x: (dot(d, r) * k / (a.width / a.height) * 0.5 + 0.5) * a.width,
      y: (0.5 - dot(d, u) * k * 0.5) * a.height,
      depth: z,
      visible: z > this.near
    };
  }
};

// src/input.js
var NAMES = {
  ArrowLeft: "left",
  ArrowRight: "right",
  ArrowUp: "up",
  ArrowDown: "down",
  Space: "space",
  Enter: "enter",
  NumpadEnter: "enter",
  Escape: "escape",
  Tab: "tab",
  Backspace: "backspace",
  ShiftLeft: "shift",
  ShiftRight: "shift",
  ControlLeft: "ctrl",
  ControlRight: "ctrl",
  AltLeft: "alt",
  AltRight: "alt"
};
var PAD = ["a", "b", "x", "y", "lb", "rb", "lt", "rt", "back", "start", "ls", "rs", "padup", "paddown", "padleft", "padright"];
var keyName = (e) => NAMES[e.code] || (/^(Key|Digit)/.test(e.code) ? e.code.slice(-1).toLowerCase() : e.key?.toLowerCase());
var Input = class {
  constructor(app) {
    this.app = app;
    this.held = /* @__PURE__ */ new Set();
    this.now = /* @__PURE__ */ new Set();
    this.up_ = /* @__PURE__ */ new Set();
    this.pointer = { x: 0, y: 0, down: false, dx: 0, dy: 0, type: "mouse" };
    this.touches = /* @__PURE__ */ new Map();
    this.wheel = 0;
    this.pinch = 0;
    this.calls = {};
    this.tappable = false;
    this.sticks = {};
    this.pad = null;
    this.padHeld = /* @__PURE__ */ new Set();
    this.lookX = 0;
    this.lookY = 0;
    this.actions = {
      jump: ["space", "pad a"],
      fire: ["click", "pad rt", "pad x"],
      use: ["e", "enter", "pad b"],
      run: ["shift", "pad lb"],
      pause: ["escape", "pad start"]
    };
    const c = app.canvas, on = (t, n, f, o) => {
      t.addEventListener(n, f, o);
      this.off.push(() => t.removeEventListener(n, f, o));
    };
    this.off = [];
    c.style.touchAction = app.opt.scroll ? "pan-y" : "none";
    c.style.userSelect = c.style.webkitUserSelect = "none";
    if (!c.hasAttribute("tabindex")) c.tabIndex = 0;
    c.style.outline = "none";
    on(window, "gamepadconnected", () => {
      this.hasPad = true;
    });
    on(window, "keydown", (e) => {
      if (/^(input|textarea|select)$/i.test(e.target?.tagName) || e.target?.isContentEditable) return;
      const k = keyName(e);
      if (!this.held.has(k)) {
        this.held.add(k);
        this.now.add(k);
        this.app.wake();
        this.calls.key?.forEach((f) => f(k, e));
      }
      if (/^(space|up|down|left|right|tab)$/.test(k) && !app.opt.scroll) e.preventDefault();
    });
    on(window, "keyup", (e) => {
      const k = keyName(e);
      this.held.delete(k);
      this.up_.add(k);
      this.app.wake();
    });
    on(window, "blur", () => {
      this.held.clear();
      this.pointer.down = false;
      this.touches.clear();
    });
    const P = this.pointer, spot4 = (e) => {
      const r = c.getBoundingClientRect();
      return [(e.clientX - r.left) * (app.width / (r.width || 1)), (e.clientY - r.top) * (app.height / (r.height || 1))];
    };
    on(c, "pointerdown", (e) => {
      const [x, y] = spot4(e);
      this.touches.set(e.pointerId, { x, y, sx: x, sy: y, t: performance.now() });
      try {
        c.setPointerCapture(e.pointerId);
      } catch {
      }
      if (this.touches.size > 1) {
        this.gap = this.span();
        return;
      }
      P.x = x;
      P.y = y;
      P.down = true;
      P.type = e.pointerType;
      P.button = e.button;
      const b = ["click", "middleclick", "rightclick"][e.button] || "click";
      this.held.add(b);
      this.now.add(b);
      app.wake();
      app.sound.unlock();
      this.hot = this.tappable ? app.pick(x, y) : null;
      this.hot?.thing.fire("press", this.hot);
      this.emit("down", { x, y, hit: this.hot });
      if (document.activeElement !== c) c.focus({ preventScroll: true });
    });
    on(c, "pointermove", (e) => {
      const [x, y] = spot4(e), t = this.touches.get(e.pointerId);
      app.wake();
      if (document.pointerLockElement === c) {
        this.lookX += e.movementX;
        this.lookY += e.movementY;
        return;
      }
      if (t) {
        const dx = x - t.x, dy = y - t.y;
        t.x = x;
        t.y = y;
        if (this.touches.size > 1) {
          const s = this.span();
          this.pinch += (s - this.gap) / Math.max(this.gap, 1);
          this.gap = s;
          return;
        }
        P.dx += dx;
        P.dy += dy;
        if (!this.hot?.thing.events?.drag) {
          this.lookX += dx;
          this.lookY += dy;
        } else this.hot.thing.fire("drag", dx, dy, { x, y });
      }
      P.x = x;
      P.y = y;
      this.moved = true;
      this.emit("move", { x, y, down: P.down });
    });
    const end = (e) => {
      const t = this.touches.get(e.pointerId);
      if (!t) return;
      this.touches.delete(e.pointerId);
      if (this.touches.size) return;
      P.down = false;
      for (const b of ["click", "middleclick", "rightclick"]) if (this.held.delete(b)) this.up_.add(b);
      const h = this.hot;
      this.hot = null;
      h?.thing.fire("release", h);
      app.wake();
      if (e.type === "pointerup" && Math.hypot(t.x - t.sx, t.y - t.sy) < 12 && performance.now() - t.t < 600) {
        h?.thing.fire("tap", h);
        this.emit("tap", { x: t.x, y: t.y, hit: h });
      }
      this.emit("up", { x: t.x, y: t.y });
    };
    on(c, "pointerup", end);
    on(c, "pointercancel", end);
    on(c, "contextmenu", (e) => e.preventDefault());
    on(
      c,
      "wheel",
      (e) => {
        this.wheel += Math.sign(e.deltaY) * Math.min(Math.abs(e.deltaY) / 100, 1);
        app.wake();
        if (this.calls.wheel || app.camera.zooms || this.grabWheel) e.preventDefault();
        this.emit("wheel", e.deltaY);
      },
      { passive: false }
    );
  }
  span() {
    const [a, b] = [...this.touches.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  }
  on(name, f) {
    (this.calls[name] ||= []).push(f);
    return () => {
      this.calls[name] = this.calls[name].filter((x) => x !== f);
    };
  }
  // tap, down, move, up, key, wheel
  emit(name, v) {
    this.calls[name]?.forEach((f) => f(v));
  }
  map(actions) {
    for (const k in actions) this.actions[k] = [].concat(actions[k]);
    return this;
  }
  has(set, name) {
    const n = String(name).toLowerCase();
    if (set.has(n)) return true;
    const l = this.actions[n];
    return !!l && l.some((k) => set.has(k.toLowerCase()));
  }
  down(name) {
    return this.has(this.held, name) || this.has(this.padHeld, name);
  }
  // is it held right now?
  pressed(name) {
    return this.has(this.now, name);
  }
  released(name) {
    return this.has(this.up_, name);
  }
  // did it happen this frame?
  // left stick, WASD, arrows or the on-screen stick: x right, y forward, never longer than 1
  get move() {
    let x = (this.down("d") || this.down("right") || this.down("pad padright") ? 1 : 0) - (this.down("a") || this.down("left") || this.down("pad padleft") ? 1 : 0), y = (this.down("w") || this.down("up") || this.down("pad padup") ? 1 : 0) - (this.down("s") || this.down("down") || this.down("pad paddown") ? 1 : 0);
    const s = this.sticks.left, g = this.pad;
    if (s) {
      x += s.x;
      y += s.y;
    }
    if (g) {
      const d = (v) => Math.abs(v) < 0.15 ? 0 : v;
      x += d(g.axes[0] || 0);
      y -= d(g.axes[1] || 0);
    }
    const l = Math.hypot(x, y);
    return l > 1 ? { x: x / l, y: y / l } : { x, y };
  }
  get look() {
    const s = this.sticks.right, g = this.pad, d = (v) => Math.abs(v) < 0.15 ? 0 : v * 14;
    return {
      x: this.lookX + (s ? s.x * 14 : 0) + (g ? d(g.axes[2] || 0) : 0),
      y: this.lookY - (s ? s.y * 14 : 0) + (g ? d(g.axes[3] || 0) : 0)
    };
  }
  // how far the view was dragged this frame
  lock() {
    this.app.canvas.requestPointerLock?.()?.catch?.(() => {
    });
  }
  get touch() {
    return matchMedia("(pointer: coarse)").matches;
  }
  begin() {
    const pads = this.hasPad ? navigator.getGamepads() : [];
    this.pad = [...pads].find((p) => p && p.connected) || null;
    if (this.pad) {
      this.pad.buttons.forEach((b, i) => {
        const n = "pad " + (PAD[i] || i), on = b.pressed || b.value > 0.5;
        if (on && !this.padHeld.has(n)) {
          this.padHeld.add(n);
          this.now.add(n);
        } else if (!on && this.padHeld.delete(n)) this.up_.add(n);
      });
    } else if (this.padHeld.size) this.padHeld.clear();
    if (this.moved && this.tappable && this.pointer.type === "mouse" && !this.pointer.down) {
      const h = this.app.pick(this.pointer.x, this.pointer.y), t = h?.thing || null;
      if (t !== this.over) {
        this.over?.fire("out");
        this.over = t;
        t?.fire("over", h);
      }
      this.app.canvas.style.cursor = t?.events?.tap || t?.events?.press || t?.events?.drag ? "pointer" : "";
    }
    this.moved = false;
  }
  end() {
    this.now.clear();
    this.up_.clear();
    this.pointer.dx = this.pointer.dy = 0;
    this.wheel = this.pinch = this.lookX = this.lookY = 0;
  }
  rumble(power = 0.5, ms = 120) {
    this.pad?.vibrationActuator?.playEffect?.("dual-rumble", { duration: ms, strongMagnitude: power, weakMagnitude: power * 0.6 }).catch(() => {
    });
    if (this.touch)
      try {
        navigator.vibrate?.(ms * power);
      } catch {
      }
  }
  destroy() {
    this.off.forEach((f) => f());
  }
};

// src/sound.js
var EFFECTS = {
  // wave, start pitch, end pitch, seconds, extras
  jump: ["square", 260, 620, 0.16, { v: 0.35 }],
  coin: ["square", 988, 988, 0.28, { v: 0.3, step: [0.07, 1.335] }],
  hit: ["noise", 900, 120, 0.18, { v: 0.6, mix: 0.5, low: 220 }],
  explosion: ["noise", 420, 30, 0.9, { v: 0.9, mix: 0.35, low: 70 }],
  laser: ["sawtooth", 1400, 180, 0.2, { v: 0.3 }],
  power: ["square", 330, 990, 0.5, { v: 0.3, step: [0.1, 1.26] }],
  click: ["sine", 720, 480, 0.05, { v: 0.4 }],
  step: ["noise", 380, 160, 0.07, { v: 0.25 }],
  land: ["noise", 300, 60, 0.14, { v: 0.5, mix: 0.5, low: 90 }],
  lose: ["triangle", 420, 90, 0.8, { v: 0.5, vib: 6 }],
  win: ["square", 523, 523, 0.8, { v: 0.3, step: [0.13, 1.26] }],
  whoosh: ["noise", 300, 1500, 0.35, { v: 0.3, bell: true }],
  splash: ["noise", 1800, 300, 0.5, { v: 0.4 }],
  pop: ["sine", 300, 900, 0.08, { v: 0.5 }],
  ring: ["sine", 1320, 1318, 0.9, { v: 0.35, over: 2.76 }],
  boing: ["sine", 160, 420, 0.35, { v: 0.5, vib: 14 }]
};
var NOTE = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
var pitch = (n) => {
  const m = /^([a-g])([#b]?)(\d)$/i.exec(n);
  return m ? 440 * 2 ** ((NOTE[m[1].toLowerCase()] + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0) + (+m[3] + 1) * 12 - 69) / 12) : 0;
};
var Sound = class {
  constructor(app) {
    this.app = app;
    this.vol = { all: 1, sfx: 1, music: 0.6 };
    this.made = /* @__PURE__ */ new Map();
    this.playing = /* @__PURE__ */ new Set();
    this.muted_ = false;
    this.waiting = [];
  }
  get ctx() {
    if (!this._c) {
      const C = window.AudioContext || window.webkitAudioContext;
      if (!C) return null;
      const c = this._c = new C({ latencyHint: "interactive" });
      this.out = c.createGain();
      const l = c.createDynamicsCompressor();
      l.threshold.value = -10;
      l.ratio.value = 8;
      this.out.connect(l);
      l.connect(c.destination);
      this.bus = { sfx: c.createGain(), music: c.createGain() };
      this.bus.sfx.connect(this.out);
      this.bus.music.connect(this.out);
      this.levels();
    }
    return this._c;
  }
  levels() {
    if (!this._c) return;
    const t = this._c.currentTime;
    this.out.gain.setTargetAtTime(this.muted_ ? 0 : this.vol.all, t, 0.02);
    this.bus.sfx.gain.setTargetAtTime(this.vol.sfx, t, 0.02);
    this.bus.music.gain.setTargetAtTime(this.vol.music, t, 0.02);
  }
  set volume(v) {
    this.vol.all = v;
    this.levels();
  }
  get volume() {
    return this.vol.all;
  }
  set effects(v) {
    this.vol.sfx = v;
    this.levels();
  }
  set musicVolume(v) {
    this.vol.music = v;
    this.levels();
  }
  set muted(v) {
    this.muted_ = v;
    this.levels();
    if (this.song_) this.song_.el && (this.song_.el.muted = v);
  }
  get muted() {
    return this.muted_;
  }
  unlock() {
    if (this._c?.state === "suspended") this._c.resume().catch(() => {
    });
    if (!this.open) {
      this.open = true;
      const w = this.waiting;
      this.waiting = [];
      for (const f of w) f();
    }
  }
  // browsers only allow sound after the first tap or key
  async load(src) {
    const c = this.ctx;
    if (!c) return new Clip(this, null);
    const b = typeof src === "string" ? await fetch(src).then((r) => {
      if (!r.ok) throw new Error(`Tachyon: could not load ${src}.`);
      return r.arrayBuffer();
    }) : src;
    return new Clip(this, await c.decodeAudioData(b));
  }
  // app.sfx('coin'), or your own: { wave, from, to, time, volume, vibrato }
  make(name) {
    const key = typeof name === "string" ? name : JSON.stringify(name);
    let clip = this.made.get(key);
    if (clip) return clip;
    const c = this.ctx;
    if (!c) return new Clip(this, null);
    const s = typeof name === "string" ? EFFECTS[name] : [
      name.wave || "square",
      name.from || 440,
      name.to || name.from || 440,
      name.time || 0.2,
      { v: name.volume ?? 0.4, vib: name.vibrato, low: name.low, mix: name.mix, over: name.over, step: name.step }
    ];
    if (!s) {
      console.warn(`Tachyon: no sound called "${name}". Try ${Object.keys(EFFECTS).join(", ")}.`);
      return new Clip(this, null);
    }
    const [wave, f0, f1, time, o] = s, R2 = c.sampleRate, n = Math.ceil(R2 * time), b = c.createBuffer(1, n, R2), d = b.getChannelData(0);
    let ph = 0, lp = 0, bp = 0, p2 = 0, p3 = 0;
    for (let i = 0; i < n; i++) {
      const t = i / R2, k = t / time;
      let f = f0 * (f1 / f0) ** k;
      if (o.step) f = f0 * o.step[1] ** Math.min(Math.floor(t / o.step[0]), 3);
      if (o.vib) f *= 1 + Math.sin(t * o.vib * 6.28) * 0.06;
      ph += f / R2;
      const x = ph % 1;
      let v = wave === "square" ? (x < 0.5 ? 1 : -1) * 0.7 : wave === "sawtooth" ? x * 2 - 1 : wave === "triangle" ? Math.abs(x * 4 - 2) - 1 : wave === "sine" ? Math.sin(x * 6.2832) : 0;
      if (wave === "noise") {
        const w = Math.random() * 2 - 1, g = Math.min(f / R2 * 6.28, 0.9);
        lp += g * (w - lp);
        bp += g * (lp - bp);
        v = (lp * 1.6 + bp) * Math.min(3, 1 / Math.sqrt(g));
        if (o.low) {
          p2 += o.low * (1 - k * 0.6) / R2;
          v = v * (1 - (o.mix || 0.4)) + Math.sin(p2 * 6.2832) * (o.mix || 0.4) * 1.3;
        }
      }
      if (o.over) {
        p3 += f * o.over / R2;
        v = v * 0.7 + Math.sin(p3 * 6.2832) * 0.3 * Math.exp(-k * 9);
      }
      const env = o.bell ? Math.sin(k * Math.PI) ** 1.5 : Math.min(1, t * 400) * (1 - k) ** (o.step ? 0.8 : 1.8);
      d[i] = Math.tanh(v * env * (o.v ?? 0.4) * 1.2);
    }
    clip = new Clip(this, b);
    this.made.set(key, clip);
    return clip;
  }
  // a looping tune from note names: song({ bpm: 120, tracks: [{ wave: 'triangle', notes: 'c3 . g3 . a3 . e3 .' }] })
  song(o) {
    this.stopMusic();
    const go = () => {
      const c = this.ctx;
      if (!c) return;
      const beat = 60 / (o.bpm || 110) / 2, T2 = o.tracks.map((t) => ({ ...t, n: t.notes.trim().split(/\s+/) })), S3 = this.song_ = {
        stop() {
          clearInterval(this.id);
          this.dead = true;
        }
      };
      let next = c.currentTime + 0.08, i = 0;
      const tick = () => {
        while (next < c.currentTime + 0.35) {
          for (const t of T2) {
            const v = t.n[i % t.n.length];
            if (v === "." || v === "-") continue;
            if (/^[xosh]$/.test(v)) {
              this.drum(v, next, t.volume ?? 0.5);
              continue;
            }
            let len = 1;
            while (t.n[(i + len) % t.n.length] === "-" && len < 32) len++;
            for (const nt of v.split("+")) {
              const f = pitch(nt);
              if (!f) continue;
              const a = c.createOscillator(), g = c.createGain(), l = c.createBiquadFilter();
              a.type = t.wave || "triangle";
              a.frequency.value = f;
              l.type = "lowpass";
              l.frequency.value = t.bright || 2400;
              const V4 = (t.volume ?? 0.5) * 0.28, e = next + beat * len * (t.hold ?? 0.9);
              g.gain.setValueAtTime(0, next);
              g.gain.linearRampToValueAtTime(V4, next + 0.012);
              g.gain.setTargetAtTime(V4 * 0.5, next + 0.03, 0.12);
              g.gain.setTargetAtTime(0, e, 0.05);
              a.connect(l);
              l.connect(g);
              g.connect(this.bus.music);
              a.start(next);
              a.stop(e + 0.4);
            }
          }
          next += beat;
          i++;
        }
      };
      tick();
      S3.id = setInterval(tick, 100);
    };
    this.open ? go() : this.waiting.push(go);
    return this;
  }
  // a steady noise, like rain, wind or a far-off engine: { volume, low: nothing above this pitch, high: nothing below this one }
  hiss(o = {}) {
    const H = {
      v: o.volume ?? 0.2,
      stop() {
        H.dead = true;
        H.set(0);
        if (H.s)
          setTimeout(() => {
            try {
              H.s.stop();
            } catch {
            }
          }, 2500);
      },
      set(v) {
        H.v = v;
        if (H.g) H.g.gain.setTargetAtTime(v, H.g.context.currentTime, 0.5);
      },
      get volume() {
        return H.v;
      },
      set volume(v) {
        H.set(v);
      }
    };
    const go = () => {
      const c = this.ctx;
      if (H.dead || !c) return;
      const n = c.createBuffer(1, c.sampleRate * 3, c.sampleRate), d = n.getChannelData(0);
      let l = 0;
      for (let i = 0; i < d.length; i++) {
        l = l * 0.4 + (Math.random() * 2 - 1) * 0.6;
        d[i] = l * (0.8 + Math.random() * 0.2);
      }
      const s = H.s = c.createBufferSource(), f = c.createBiquadFilter(), g = H.g = c.createGain();
      s.buffer = n;
      s.loop = true;
      f.type = o.high ? "bandpass" : "lowpass";
      f.frequency.value = o.high ? Math.sqrt(o.high * (o.low || 4e3)) : o.low || 1200;
      g.gain.value = 0;
      s.connect(f);
      f.connect(g);
      g.connect(this.bus.sfx);
      s.start();
      H.set(H.v);
    };
    this.open ? go() : this.waiting.push(go);
    return H;
  }
  drum(k, t, v) {
    const c = this.ctx, g = c.createGain();
    g.connect(this.bus.music);
    if (k === "x") {
      const o = c.createOscillator();
      o.frequency.setValueAtTime(150, t);
      o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
      g.gain.setValueAtTime(v, t);
      g.gain.exponentialRampToValueAtTime(1e-3, t + 0.2);
      o.connect(g);
      o.start(t);
      o.stop(t + 0.22);
    } else {
      const b = c.createBufferSource();
      b.buffer = this.noise ||= (() => {
        const n = c.createBuffer(1, c.sampleRate / 2, c.sampleRate), d = n.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        return n;
      })();
      const f = c.createBiquadFilter(), len = k === "s" ? 0.14 : k === "o" ? 0.22 : 0.04;
      f.type = "highpass";
      f.frequency.value = k === "s" ? 1400 : 7e3;
      g.gain.setValueAtTime(v * (k === "s" ? 0.5 : 0.22), t);
      g.gain.exponentialRampToValueAtTime(1e-3, t + len);
      b.connect(f);
      f.connect(g);
      b.start(t);
      b.stop(t + len + 0.02);
    }
  }
  music(url, o = {}) {
    this.stopMusic();
    const go = () => {
      const el2 = new Audio(url);
      el2.loop = o.loop !== false;
      el2.crossOrigin = "anonymous";
      el2.volume = 0;
      el2.muted = this.muted_;
      const S3 = this.song_ = {
        el: el2,
        stop() {
          el2.pause();
          el2.src = "";
        }
      };
      el2.play().catch(() => {
      });
      let v = 0;
      const top = (o.volume ?? 1) * this.vol.music * this.vol.all, id = setInterval(
        () => {
          v = Math.min(v + 0.05, 1);
          el2.volume = Math.min(1, top * v);
          if (v >= 1 || S3 !== this.song_) clearInterval(id);
        },
        (o.fade ?? 0.8) * 50
      );
    };
    this.open ? go() : this.waiting.push(go);
  }
  stopMusic() {
    this.song_?.stop();
    this.song_ = null;
  }
  ears() {
    const c = this._c, k = this.app.world.camera;
    if (!c || !this.spatial) return;
    const l = c.listener, F = this.app.world.frame, set = (a, v) => {
      if (a) a.value = v;
    };
    if (l.positionX) {
      set(l.positionX, k.eye[0]);
      set(l.positionY, k.eye[1]);
      set(l.positionZ, k.eye[2]);
      set(l.forwardX, F[28]);
      set(l.forwardY, F[29]);
      set(l.forwardZ, F[30]);
      set(l.upX, F[24]);
      set(l.upY, F[25]);
      set(l.upZ, F[26]);
    } else {
      l.setPosition(...k.eye);
      l.setOrientation(F[28], F[29], F[30], F[24], F[25], F[26]);
    }
    for (const p of this.playing)
      if (p.thing) {
        const w = p.thing.world;
        set(p.pan.positionX, w[0]);
        set(p.pan.positionY, w[1]);
        set(p.pan.positionZ, w[2]);
        if (p.thing.gone && !p.src.loop) p.thing = null;
        else if (p.thing.gone) p.stop();
      }
  }
};
var Clip = class {
  constructor(S3, buffer) {
    this.S = S3;
    this.buffer = buffer;
  }
  // { volume, rate, loop, at: thing or [x, y, z], vary: random pitch amount, delay }
  play(o = {}) {
    const S3 = this.S, c = S3.ctx, none = { stop() {
    }, set volume(v) {
    }, set rate(v) {
    } };
    if (!c || !this.buffer) return none;
    if (!S3.open && !o.loop) return none;
    const s = c.createBufferSource(), g = c.createGain();
    s.buffer = this.buffer;
    s.loop = !!o.loop;
    s.playbackRate.value = (o.rate ?? 1) * (o.vary ? 1 + (Math.random() - 0.5) * 2 * o.vary : 1);
    g.gain.value = o.volume ?? 1;
    s.connect(g);
    const h = {
      src: s,
      stop(fade = 0.03) {
        g.gain.setTargetAtTime(0, c.currentTime, fade);
        try {
          s.stop(c.currentTime + fade * 5);
        } catch {
        }
      },
      set volume(v) {
        g.gain.setTargetAtTime(v, c.currentTime, 0.03);
      },
      set rate(v) {
        s.playbackRate.setTargetAtTime(v, c.currentTime, 0.03);
      }
    };
    if (o.meter) {
      const an = c.createAnalyser(), bf = new Uint8Array(256);
      an.fftSize = 256;
      s.connect(an);
      h.level = () => {
        an.getByteTimeDomainData(bf);
        let e = 0;
        for (const v of bf) e += (v - 128) ** 2;
        return Math.sqrt(e / 256) / 128;
      };
    }
    if (o.at) {
      S3.spatial = true;
      const p = h.pan = c.createPanner();
      p.panningModel = "HRTF";
      p.distanceModel = "inverse";
      p.refDistance = o.near ?? 4;
      p.maxDistance = o.far ?? 200;
      const w = Array.isArray(o.at) ? o.at : o.at.world;
      if (p.positionX) {
        p.positionX.value = w[0];
        p.positionY.value = w[1];
        p.positionZ.value = w[2];
      } else p.setPosition(...w);
      if (!Array.isArray(o.at) && p.positionX) h.thing = o.at;
      g.connect(p);
      p.connect(S3.bus.sfx);
    } else g.connect(S3.bus.sfx);
    s.start(c.currentTime + (o.delay || 0));
    S3.playing.add(h);
    s.onended = () => {
      S3.playing.delete(h);
      g.disconnect();
      h.pan?.disconnect();
    };
    return h;
  }
};

// src/ui.js
var CSS = `.ty-ui{position:absolute;inset:0;pointer-events:none;overflow:hidden;font:600 17px/1.3 var(--ty-font,system-ui,sans-serif);color:var(--ty-ink,#fff);-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent}
.ty-ui *{box-sizing:border-box}.ty-s{position:absolute;display:flex;flex-direction:column;gap:10px;max-width:calc(100% - 24px);padding:max(12px,env(safe-area-inset-top,0px)) max(12px,env(safe-area-inset-right,0px)) max(12px,env(safe-area-inset-bottom,0px)) max(12px,env(safe-area-inset-left,0px))}
.ty-t{white-space:pre-wrap;text-shadow:0 1px 2px rgba(0,0,0,.45),0 0 10px rgba(0,0,0,.25)}
.ty-ui button.ty-b{pointer-events:auto;font:inherit;color:var(--ty-on,#fff);background:var(--ty-main,#2f6df6);border:0;border-radius:var(--ty-round,14px);min-height:48px;padding:10px 22px;cursor:pointer;box-shadow:0 2px 0 rgba(0,0,0,.25),0 6px 18px rgba(0,0,0,.22);transition:transform .08s,filter .15s;touch-action:manipulation}
.ty-b:hover{filter:brightness(1.08)}.ty-b:active{transform:translateY(2px) scale(.98)}.ty-b:disabled{opacity:.45}.ty-ui :focus-visible{outline:3px solid #fff;outline-offset:2px}.ty-ui button.ty-b.ghost{background:rgba(12,16,24,.55);backdrop-filter:blur(8px)}
.ty-p{pointer-events:auto;display:flex;flex-direction:column;gap:12px;background:var(--ty-panel,rgba(16,20,30,.82));backdrop-filter:blur(14px);border-radius:calc(var(--ty-round,14px) + 6px);padding:20px;box-shadow:0 12px 40px rgba(0,0,0,.35);max-height:calc(100vh - 40px);overflow:auto}.ty-p h2{margin:0;font-size:26px;line-height:1.1;text-align:center}
.ty-bar{height:16px;width:180px;border-radius:9px;background:rgba(0,0,0,.45);overflow:hidden;box-shadow:0 0 0 2px rgba(255,255,255,.18)}.ty-bar i{display:block;height:100%;border-radius:9px;background:var(--ty-main,#2f6df6);transition:width .2s}
.ty-r{display:flex;align-items:center;gap:12px;justify-content:space-between;min-height:44px}.ty-r input[type=range]{flex:1;min-width:110px;accent-color:var(--ty-main,#2f6df6);height:32px}.ty-r input[type=checkbox]{width:26px;height:26px;accent-color:var(--ty-main,#2f6df6)}.ty-ui input[type=text]{pointer-events:auto;font:inherit;font-size:16px;min-height:46px;border-radius:12px;border:0;padding:0 14px;background:#fff;color:#111}
.ty-toast{align-self:center;background:rgba(12,16,24,.85);padding:10px 18px;border-radius:99px;animation:ty-in .25s}.ty-fade{position:absolute;inset:0;transition:opacity .3s;opacity:0}.ty-stick{pointer-events:auto;touch-action:none;width:124px;height:124px;border-radius:50%;background:rgba(255,255,255,.13);box-shadow:inset 0 0 0 2px rgba(255,255,255,.35);position:relative}.ty-stick i{position:absolute;left:35px;top:35px;width:54px;height:54px;border-radius:50%;background:rgba(255,255,255,.75);box-shadow:0 2px 8px rgba(0,0,0,.3)}
.ty-key{pointer-events:auto;touch-action:none;width:74px;height:74px;border-radius:50%;background:rgba(255,255,255,.2);box-shadow:inset 0 0 0 2px rgba(255,255,255,.4);display:grid;place-items:center;font-size:15px}.ty-key.on{background:rgba(255,255,255,.5)}@keyframes ty-in{from{opacity:0;transform:translateY(8px)}}@media(prefers-reduced-motion:reduce){.ty-ui *{animation:none!important;transition:none!important}}`;
var PLACE = {
  "top left": "top:0;left:0;align-items:flex-start",
  top: "top:0;left:50%;transform:translateX(-50%);align-items:center;text-align:center",
  "top right": "top:0;right:0;align-items:flex-end;text-align:right",
  left: "top:50%;left:0;transform:translateY(-50%);align-items:flex-start",
  center: "top:50%;left:50%;transform:translate(-50%,-50%);align-items:center;text-align:center;width:max-content",
  right: "top:50%;right:0;transform:translateY(-50%);align-items:flex-end;text-align:right",
  "bottom left": "bottom:0;left:0;align-items:flex-start",
  bottom: "bottom:0;left:50%;transform:translateX(-50%);align-items:center;text-align:center;width:max-content",
  "bottom right": "bottom:0;right:0;align-items:flex-end;text-align:right"
};
var el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};
var UI = class {
  constructor(app) {
    this.app = app;
    this.spots = {};
  }
  get root() {
    if (this._r) return this._r;
    if (!document.getElementById("ty-css")) {
      const s = el("style");
      s.id = "ty-css";
      s.textContent = CSS;
      document.head.append(s);
    }
    const r = this._r = el("div", "ty-ui"), c = this.app.canvas, box = c.parentElement || document.body;
    if (getComputedStyle(c).position === "fixed") {
      r.style.position = "fixed";
    } else if (getComputedStyle(box).position === "static") box.style.position = "relative";
    box.append(r);
    return r;
  }
  spot(at = "top left") {
    if (at instanceof Box) return at.el;
    if (Array.isArray(at)) {
      const s = el("div", "ty-s");
      s.style.cssText = `left:${at[0]}px;top:${at[1]}px;padding:0`;
      this.root.append(s);
      return s;
    }
    if (!PLACE[at]) at = at.split(" ").reverse().join(" ") in PLACE ? at.split(" ").reverse().join(" ") : "top left";
    if (!this.spots[at]) {
      const s = this.spots[at] = el("div", "ty-s");
      s.style.cssText = PLACE[at];
      this.root.append(s);
    }
    return this.spots[at];
  }
  put(e, o) {
    if (o.color) e.style.color = o.color;
    if (o.size) e.style.fontSize = o.size + "px";
    if (o.weight) e.style.fontWeight = o.weight;
    if (o.width) e.style.width = typeof o.width === "number" ? o.width + "px" : o.width;
    if (o.style) e.style.cssText += o.style;
    this.spot(o.at).append(e);
    return new Box(this, e);
  }
  theme(o) {
    for (const [k, v] of Object.entries({
      main: o.color,
      ink: o.text,
      on: o.on,
      font: o.font,
      round: o.round != null ? o.round + "px" : null,
      panel: o.panel
    }))
      if (v) this.root.style.setProperty("--ty-" + k, v);
    return this;
  }
  text(t, o = {}) {
    return this.put(el("div", "ty-t", t), o);
  }
  button(label, fn, o = {}) {
    const b = el("button", "ty-b" + (o.quiet ? " ghost" : ""), label);
    b.type = "button";
    b.onclick = (e) => {
      this.app.sound.unlock();
      if (o.sound !== false) this.app.sfx(o.sound || "click");
      fn?.(e);
    };
    if (o.back) b.style.background = o.back;
    return this.put(b, o);
  }
  bar(o = {}) {
    const b = el("div", "ty-bar"), i = el("i");
    b.setAttribute("role", "progressbar");
    if (o.fill) i.style.background = o.fill;
    b.append(i);
    const h = this.put(b, { ...o, color: null });
    Object.defineProperty(h, "value", {
      get: () => h._v,
      set: (v) => {
        h._v = v;
        i.style.width = Math.max(0, Math.min(1, v)) * 100 + "%";
        b.setAttribute("aria-valuenow", Math.round(v * 100));
      }
    });
    h.value = o.value ?? 1;
    return h;
  }
  slider(label, o = {}) {
    const r = el("label", "ty-r", label), i = el("input");
    i.type = "range";
    i.min = o.min ?? 0;
    i.max = o.max ?? 1;
    i.step = o.step ?? 0.01;
    i.value = o.value ?? 0.5;
    i.oninput = () => o.change?.(+i.value);
    r.style.pointerEvents = "auto";
    r.append(i);
    const h = this.put(r, o);
    Object.defineProperty(h, "value", {
      get: () => +i.value,
      set: (v) => {
        i.value = v;
      }
    });
    return h;
  }
  toggle(label, o = {}) {
    const r = el("label", "ty-r", label), i = el("input");
    i.type = "checkbox";
    i.checked = !!o.value;
    i.onchange = () => o.change?.(i.checked);
    r.style.pointerEvents = "auto";
    r.append(i);
    const h = this.put(r, o);
    Object.defineProperty(h, "value", {
      get: () => i.checked,
      set: (v) => {
        i.checked = v;
      }
    });
    return h;
  }
  field(o = {}) {
    const i = el("input");
    i.type = "text";
    i.placeholder = o.hint || "";
    i.setAttribute("aria-label", o.label || o.hint || "Text");
    i.value = o.value || "";
    i.oninput = () => o.change?.(i.value);
    i.onkeydown = (e) => {
      if (e.key === "Enter") {
        o.done?.(i.value);
        i.blur();
      }
    };
    const h = this.put(i, o);
    Object.defineProperty(h, "value", {
      get: () => i.value,
      set: (v) => {
        i.value = v;
      }
    });
    return h;
  }
  image(src, o = {}) {
    const i = el("img");
    i.src = src;
    i.alt = o.alt || "";
    i.style.maxWidth = "100%";
    return this.put(i, o);
  }
  panel(o = {}) {
    const p = el("div", "ty-p");
    if (o.title) p.append(el("h2", "", o.title));
    return this.put(p, { at: "center", ...o });
  }
  menu(title, items2, o = {}) {
    const p = this.panel({ title, ...o });
    if (o.text) p.text(o.text, { style: "text-align:center;text-shadow:none;font-weight:500;max-width:34ch" });
    let first = true;
    for (const [k, f] of Object.entries(items2)) {
      p.button(
        k,
        () => {
          if (f?.(p) !== true) p.remove();
        },
        { quiet: !first, width: "100%" }
      );
      first = false;
    }
    p.el.querySelector("button")?.focus({ preventScroll: true });
    return p;
  }
  toast(t, s = 2) {
    const h = this.put(el("div", "ty-toast", t), { at: "bottom" });
    h.el.setAttribute("role", "status");
    setTimeout(() => h.remove(), s * 1e3);
    return h;
  }
  async fade(color2 = "#000", time = 0.35) {
    const f = el("div", "ty-fade");
    f.style.background = color2;
    f.style.transitionDuration = time + "s";
    this.root.append(f);
    f.offsetWidth;
    f.style.opacity = 1;
    await new Promise((r) => setTimeout(r, time * 1e3));
    return () => {
      f.style.opacity = 0;
      setTimeout(() => f.remove(), time * 1e3);
    };
  }
  // returns a function that fades back in
  // touch controls: shown on touch screens, or always with { always: true }
  stick(o = {}) {
    const I2 = this.app.input, side = o.side || "left";
    if (!o.always && !I2.touch) return null;
    const s = el("div", "ty-stick"), k = el("i"), st = I2.sticks[side] = { x: 0, y: 0 };
    s.append(k);
    s.setAttribute("aria-label", side + " stick");
    let id = null;
    const set = (e) => {
      const r = s.getBoundingClientRect();
      let x = (e.clientX - r.left) / r.width * 2 - 1, y = (e.clientY - r.top) / r.height * 2 - 1;
      const l = Math.hypot(x, y);
      if (l > 1) {
        x /= l;
        y /= l;
      }
      st.x = Math.abs(x) < 0.08 ? 0 : x;
      st.y = Math.abs(y) < 0.08 ? 0 : -y;
      k.style.transform = `translate(${x * 36}px,${y * 36}px)`;
      this.app.wake();
    }, end = () => {
      id = null;
      st.x = st.y = 0;
      k.style.transform = "";
    };
    s.onpointerdown = (e) => {
      id = e.pointerId;
      s.setPointerCapture(id);
      this.app.sound.unlock();
      set(e);
    };
    s.onpointermove = (e) => {
      if (e.pointerId === id) set(e);
    };
    s.onpointerup = s.onpointercancel = end;
    return this.put(s, { at: "bottom " + side, ...o });
  }
  key(action, o = {}) {
    const I2 = this.app.input;
    if (!o.always && !I2.touch) return null;
    const b = el("div", "ty-key", o.label || action), n = "touch " + action;
    (I2.actions[action] ||= [action]).push(n);
    b.setAttribute("role", "button");
    b.onpointerdown = (e) => {
      b.setPointerCapture(e.pointerId);
      I2.held.add(n);
      I2.now.add(n);
      b.classList.add("on");
      this.app.sound.unlock();
      this.app.wake();
    };
    b.onpointerup = b.onpointercancel = () => {
      I2.held.delete(n);
      I2.up_.add(n);
      b.classList.remove("on");
    };
    return this.put(b, { at: "bottom right", ...o });
  }
  clear() {
    this.root.replaceChildren();
    this.spots = {};
  }
  destroy() {
    this._r?.remove();
  }
};
var Box = class {
  // a piece of UI; panels can hold more
  constructor(ui, e) {
    this.ui = ui;
    this.el = e;
  }
  get text_() {
    return this.el.textContent;
  }
  set text_(t) {
    this.el.textContent = t;
  }
  set(t) {
    if (this.last !== t) this.el.textContent = this.last = t;
    return this;
  }
  get visible() {
    return this.el.style.display !== "none";
  }
  set visible(v) {
    this.el.style.display = v ? "" : "none";
  }
  remove() {
    this.el.remove();
  }
};
for (const k of ["text", "button", "bar", "slider", "toggle", "field", "image"])
  Box.prototype[k] = function(...a) {
    const i = k === "button" ? 2 : k === "bar" || k === "field" ? 0 : 1;
    a[i] = { ...a[i] || {}, at: this };
    return this.ui[k](...a);
  };

// src/two.js
var canvas = (w, h) => typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(w, h) : Object.assign(document.createElement("canvas"), { width: w, height: h });
var u16 = (v) => clamp(v) * 65535 + 0.5 | 0;
var Sheet = class {
  constructor(W) {
    this.W = W;
    this.pages = [];
    this.glyphs = /* @__PURE__ */ new Map();
    this.adv = /* @__PURE__ */ new Map();
    this.size = W.atlas.size;
    this.known = /* @__PURE__ */ new WeakMap();
  }
  room(w, h, glyph) {
    const S3 = this.size, pad = glyph ? 1 : 6;
    w += pad * 2;
    h += pad * 2;
    for (const p2 of this.pages) {
      if (p2.glyph !== glyph) continue;
      for (const s of p2.shelves)
        if (h <= s.h && h > s.h * 0.6 && s.x + w <= S3) {
          const x = s.x;
          s.x += w;
          return { layer: p2.layer, x: x + pad, y: s.y + pad };
        }
      if (p2.y + h <= S3) {
        const s = { y: p2.y, h, x: w };
        p2.shelves.push(s);
        p2.y += h;
        return { layer: p2.layer, x: pad, y: s.y + pad };
      }
    }
    const p = { layer: this.W.atlas.layers++, shelves: [], y: 0, glyph };
    this.pages.push(p);
    return this.room(w - pad * 2, h - pad * 2, glyph);
  }
  put(source, w, h, glyph) {
    const r = this.room(w, h, glyph), S3 = this.size, u = { source, w, h, x: r.x, y: r.y, layer: r.layer, glyph };
    this.W.atlas.uploads.push(u);
    this.W.atlas.sheets.push(u);
    const e = glyph ? 0 : 0.5;
    return { w, h, layer: r.layer + (glyph ? 256 : 0), uv: [(r.x + e) / S3, (r.y + e) / S3, (r.x + w - e) / S3, (r.y + h - e) / S3] };
  }
  picture(src) {
    let r = this.known.get(src);
    if (r) return r;
    let w = src.width, h = src.height, s = src;
    const m = this.size - 16, k = Math.min(1, m / Math.max(w, h));
    if (k < 1) {
      const c = canvas(Math.round(w * k), Math.round(h * k));
      c.getContext("2d").drawImage(src, 0, 0, c.width, c.height);
      s = c;
    }
    r = this.put(s, s.width, s.height, false);
    r.fullW = w;
    r.fullH = h;
    this.known.set(src, r);
    return r;
  }
  // Small text uses letters drawn at the exact size (sharp). Big, turned or outlined text uses distance fields (sharp at any size).
  glyph(font, weight, ch, px, field) {
    const key = `${font}|${weight}|${field ? "f" : px}|${ch}`;
    let g = this.glyphs.get(key);
    if (g) return g;
    const size = field ? 56 : px, pad = field ? 9 : 2, ctx2 = this.ctx ||= canvas(8, 8).getContext("2d"), f = `${weight} ${size}px ${font}`;
    ctx2.font = f;
    ctx2.textBaseline = "alphabetic";
    const m = ctx2.measureText(ch), l = Math.ceil(m.actualBoundingBoxLeft ?? 0) + pad, r = Math.ceil(m.actualBoundingBoxRight ?? m.width) + pad, up = Math.ceil(m.actualBoundingBoxAscent ?? size) + pad, dn = Math.ceil(m.actualBoundingBoxDescent ?? size * 0.3) + pad, w = Math.max(1, l + r), h = Math.max(1, up + dn);
    g = { x: -l, y: -up, w, h, size, k: 1 };
    if (/^\s*$/.test(ch) || w <= pad * 2 || h <= pad * 2) g.empty = true;
    else {
      const c = canvas(w, h), x = c.getContext("2d", { willReadFrequently: field }), emoji = /\p{Extended_Pictographic}/u.test(ch);
      x.font = f;
      x.textBaseline = "alphabetic";
      x.fillStyle = "#fff";
      x.fillText(ch, l, up);
      if (field && !emoji) distance(x, w, h, pad - 1);
      g.region = this.put(c, w, h, true);
      g.color = emoji;
    }
    this.glyphs.set(key, g);
    return g;
  }
  advance(font, weight, a, b) {
    const key = `${font}|${weight}|${a}${b ? "|" + b : ""}`;
    let v = this.adv.get(key);
    if (v !== void 0) return v;
    const c = this.ctx ||= canvas(8, 8).getContext("2d");
    c.font = `${weight} 100px ${font}`;
    v = c.measureText(a + (b || "")).width / 100 - (b ? this.advance(font, weight, b) : 0);
    this.adv.set(key, v);
    return v;
  }
  forgetFont() {
    this.glyphs.clear();
    this.adv.clear();
  }
};
function distance(ctx2, w, h, r) {
  const im = ctx2.getImageData(0, 0, w, h), d = im.data, n = w * h, out = new Float64Array(n), inn = new Float64Array(n), F = 1e20;
  for (let i = 0; i < n; i++) {
    const a = d[i * 4 + 3] / 255;
    out[i] = a === 1 ? 0 : a === 0 ? F : Math.max(0, 0.5 - a) ** 2;
    inn[i] = a === 1 ? F : a === 0 ? 0 : Math.max(0, a - 0.5) ** 2;
  }
  const L = Math.max(w, h), f = new Float64Array(L), v = new Uint16Array(L), z = new Float64Array(L + 1), row = (g, o, s, m) => {
    v[0] = 0;
    z[0] = -F;
    z[1] = F;
    f[0] = g[o];
    for (let q = 1, k = 0, t = 0; q < m; q++) {
      f[q] = g[o + q * s];
      const q2 = q * q;
      do {
        const p = v[k];
        t = (f[q] - f[p] + q2 - p * p) / (q - p) / 2;
      } while (t <= z[k] && --k > -1);
      k++;
      v[k] = q;
      z[k] = t;
      z[k + 1] = F;
    }
    for (let q = 0, k = 0; q < m; q++) {
      while (z[k + 1] < q) k++;
      const p = v[k], e = q - p;
      g[o + q * s] = f[p] + e * e;
    }
  };
  for (const g of [out, inn]) {
    for (let x = 0; x < w; x++) row(g, x, w, h);
    for (let y = 0; y < h; y++) row(g, y * w, 1, w);
  }
  for (let i = 0; i < n; i++) {
    const t = Math.sqrt(out[i]) - Math.sqrt(inn[i]);
    d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = 255;
    d[i * 4 + 3] = clamp(0.5 - t / (2 * r)) * 255 + 0.5;
  }
  ctx2.putImageData(im, 0, 0);
}
var ids = 0;
var V2 = new Float32Array(16);
var Layer = class {
  constructor(app, screen2) {
    this.app = app;
    this.W = app.world;
    this.screen = screen2;
    this.id = ids++;
    this.kind = "quads";
    this.data = new Uint32Array(16 * 64);
    this.F = new Float32Array(this.data.buffer);
    this.n = 0;
    this.clips = new Uint32Array(4 * 16);
    this.nodes = [];
    this.redo = false;
    this.changed = /* @__PURE__ */ new Set();
    this.dirty = true;
    this.fixedDirty = true;
    this.order = 0;
  }
  view(w, h) {
    const d = this.app.dpr, c = this.app.view, s = this.screen;
    V2[0] = s ? 0 : c.x + w / d / 2;
    V2[1] = s ? 0 : c.y + h / d / 2;
    V2[2] = s ? 0 : w / 2;
    V2[3] = s ? 0 : h / 2;
    const k = s ? d : d * c.zoom, a = s ? 0 : c.angle;
    V2[4] = Math.cos(a) * k;
    V2[5] = Math.sin(a) * k;
    V2[8] = w;
    V2[9] = h;
    return V2;
  }
  add(n) {
    n.layer = this;
    n.seq = ids++;
    this.nodes.push(n);
    this.redo = true;
    return n;
  }
  remove(n) {
    const i = this.nodes.indexOf(n);
    if (i >= 0) this.nodes.splice(i, 1);
    n.layer = null;
    this.redo = true;
    for (const k of n.kids || []) k.remove();
  }
  flush() {
    if (this.redo) {
      this.nodes.sort((a, b) => a.v.z - b.v.z || a.seq - b.seq);
      let n = 0;
      for (const q of this.nodes) {
        q.at = n;
        n += q.count();
      }
      while (n * 16 > this.data.length) {
        const d = new Uint32Array(this.data.length * 2);
        this.data = d;
        this.F = new Float32Array(d.buffer);
      }
      this.n = n;
      for (const q of this.nodes) q.write();
      this.dirty = true;
      this.redo = false;
      this.changed.clear();
    } else if (this.changed.size) {
      for (const q of this.changed) if (q.layer) q.write();
      this.changed.clear();
      this.dirty = true;
    }
  }
  quad(i, x, y, w, h, angle, corner, border, soft, uv, c0, c1, kind) {
    const k = i * 16, f = this.F, d = this.data;
    f[k] = x;
    f[k + 1] = y;
    f[k + 2] = w;
    f[k + 3] = h;
    f[k + 4] = angle;
    f[k + 5] = corner;
    f[k + 6] = border;
    f[k + 7] = soft;
    f[k + 8] = uv[0];
    f[k + 9] = uv[1];
    f[k + 10] = uv[2];
    f[k + 11] = uv[3];
    d[k + 12] = c0;
    d[k + 13] = c1;
    d[k + 14] = kind;
    d[k + 15] = 0;
    if ((kind & 255) === 1) this.pics = true;
  }
};
var tint = (c, a) => {
  const v = color(c);
  return pack8([v[0], v[1], v[2], v[3] * a]);
};
var UV0 = [0, 0, 1, 1];
var Node = class _Node {
  constructor(o, base2) {
    this.v = { x: 0, y: 0, angle: 0, scale: 1, alpha: 1, color: "#fff", z: 0, visible: true, ...base2 };
    this.kids = null;
    this.up = null;
    this.events = null;
    for (const k in o) this[k] = o[k];
  }
  touch() {
    if (this.layer) this.layer.changed.add(this);
    if (this.kids) for (const k of this.kids) k.touch();
  }
  at2() {
    let { x, y, angle, scale, alpha, visible } = this.v;
    for (let p = this.up; p; p = p.up) {
      const c = Math.cos(p.v.angle), s = Math.sin(p.v.angle), q = p.v.scale;
      [x, y] = [p.v.x + (x * c - y * s) * q, p.v.y + (x * s + y * c) * q];
      angle += p.v.angle;
      scale *= q;
      alpha *= p.v.alpha;
      visible &&= p.v.visible;
    }
    return { x, y, angle, scale, alpha: visible ? alpha : 0 };
  }
  attach(child) {
    child.up?.kids?.delete(child);
    child.up = this;
    (this.kids ||= /* @__PURE__ */ new Set()).add(child);
    child.touch();
    return child;
  }
  on(name, f) {
    (this.events ||= {})[name] = f;
    if (this.layer) this.layer.app.input.tappable = true;
    else _Node.tap = true;
    return this;
  }
  count() {
    return 1;
  }
  get bounds() {
    return [this.v.w || 0, this.v.h || 0];
  }
  hit(px, py) {
    const t = this.at2();
    if (t.alpha <= 0) return false;
    const dx = px - t.x, dy = py - t.y, c = Math.cos(-t.angle), s = Math.sin(-t.angle), [w, h] = this.bounds;
    return Math.abs(dx * c - dy * s) <= w * t.scale / 2 + (this.v.reach || 0) && Math.abs(dx * s + dy * c) <= h * t.scale / 2 + (this.v.reach || 0);
  }
  remove() {
    this.up?.kids?.delete(this);
    this.layer?.remove(this);
  }
  distanceTo(o) {
    return Math.hypot(this.x - o.x, this.y - o.y);
  }
};
var props = (C, list, re) => {
  for (const k of list)
    Object.defineProperty(C.prototype, k, {
      get() {
        return this.v[k];
      },
      set(x) {
        if (this.v[k] === x) return;
        this.v[k] = x;
        if (re?.includes(k)) this.changed?.(k);
        else if (k === "z" && this.layer) this.layer.redo = true;
        else this.touch();
      },
      enumerable: true,
      configurable: true
    });
};
props(Node, ["x", "y", "angle", "scale", "alpha", "color", "z", "visible", "reach"]);
var Pic = class extends Node {
  // a picture
  constructor(sheet, img, o) {
    super({}, { w: 0, h: 0, frame: 0, cols: 1, rows: 1, flip: false, flipY: false });
    this.sheet = sheet;
    this.image = img;
    for (const k in o) this[k] = o[k];
    const r = this.region;
    if (r) {
      const w = r.fullW / this.v.cols, h = r.fullH / this.v.rows;
      if (!o.w && !o.h) {
        this.v.w = w;
        this.v.h = h;
      } else if (!o.h) this.v.h = o.w * h / w;
      else if (!o.w) this.v.w = o.h * w / h;
    }
  }
  set image(img) {
    this.img = img;
    this.region = img ? this.sheet.picture(img) : null;
    this.touch();
  }
  get image() {
    return this.img;
  }
  play(frames, fps = 12, loop = true) {
    this.anim = { frames, fps, loop, t: 0 };
    return this;
  }
  tick(dt) {
    const a = this.anim;
    if (!a) return;
    a.t += dt;
    const n = a.t * a.fps | 0;
    if (!a.loop && n >= a.frames.length) {
      this.frame = a.frames[a.frames.length - 1];
      this.anim = null;
      this.events?.end?.();
      return;
    }
    this.frame = a.frames[n % a.frames.length];
  }
  write() {
    const v = this.v, t = this.at2(), r = this.region;
    if (!r) return this.layer.quad(this.at, 0, 0, 0, 0, 0, 0, 0, 0, UV0, 0, 0, 1);
    let [a, b, c, d] = r.uv;
    if (v.cols > 1 || v.rows > 1) {
      const cw = (c - a) / v.cols, ch = (d - b) / v.rows, i = v.frame % v.cols, j = Math.floor(v.frame / v.cols) % v.rows, e = 0.5 / this.sheet.size;
      [a, b, c, d] = [a + i * cw + e, b + j * ch + e, a + (i + 1) * cw - e, b + (j + 1) * ch - e];
    }
    if (v.flip) [a, c] = [c, a];
    if (v.flipY) [b, d] = [d, b];
    this.layer.quad(
      this.at,
      t.x,
      t.y,
      v.w * t.scale,
      v.h * t.scale,
      t.angle,
      0,
      0,
      0,
      [a, b, c, d],
      tint(v.color, t.alpha),
      0,
      1 | r.layer << 8
    );
  }
};
props(Pic, ["w", "h", "frame", "cols", "rows", "flip", "flipY"]);
var Box2 = class extends Node {
  // rectangles, circles, pills, with border, gradient and shadow
  constructor(o) {
    super(o, {
      w: 100,
      h: 100,
      radius: 0,
      border: 0,
      borderColor: "#000",
      color2: null,
      shadow: 0,
      shadowColor: "rgba(0,0,0,.35)",
      shadowY: 0
    });
  }
  count() {
    return this.v.shadow > 0 ? 2 : 1;
  }
  write() {
    const v = this.v, t = this.at2(), k = t.scale;
    let i = this.at;
    if (v.shadow > 0) {
      this.layer.quad(
        i++,
        t.x,
        t.y + v.shadowY * k,
        v.w * k,
        v.h * k,
        t.angle,
        (v.radius + v.shadow * 0.5) * k,
        0,
        v.shadow * k,
        UV0,
        tint(v.shadowColor, t.alpha),
        0,
        0
      );
    }
    this.layer.quad(
      i,
      t.x,
      t.y,
      v.w * k,
      v.h * k,
      t.angle,
      v.radius * k,
      v.border ? v.border * k : v.color2 ? -1 : 0,
      0,
      UV0,
      tint(v.color, t.alpha),
      v.border ? tint(v.borderColor, t.alpha) : tint(v.color2 || v.color, t.alpha),
      0
    );
  }
  changed() {
    if (this.layer) this.layer.redo = true;
  }
};
props(Box2, ["w", "h", "radius", "border", "borderColor", "color2", "shadowColor", "shadowY"]);
props(Box2, ["shadow"], ["shadow"]);
var Line2 = class extends Node {
  // points: [x, y, x, y, ...]
  constructor(o) {
    super(o, { points: [0, 0, 1, 1], width: 3, closed: false });
  }
  count() {
    const p = this.v.points;
    return Math.max(0, p.length / 2 - (this.v.closed ? 0 : 1));
  }
  write() {
    const v = this.v, t = this.at2(), p = v.points, n = p.length / 2, c = tint(v.color, t.alpha), cs = Math.cos(t.angle) * t.scale, sn = Math.sin(t.angle) * t.scale, q = (i) => [t.x + p[i * 2] * cs - p[i * 2 + 1] * sn, t.y + p[i * 2] * sn + p[i * 2 + 1] * cs];
    for (let i = 0, m = this.count(); i < m; i++) {
      const [a, b] = q(i), [d, e] = q((i + 1) % n), w = v.width * t.scale;
      this.layer.quad(
        this.at + i,
        (a + d) / 2,
        (b + e) / 2,
        Math.hypot(d - a, e - b) + w,
        w,
        Math.atan2(e - b, d - a),
        w / 2,
        0,
        0,
        UV0,
        c,
        0,
        0
      );
    }
  }
  changed() {
    if (this.layer) this.layer.redo = true;
  }
};
props(Line2, ["width"]);
props(Line2, ["points", "closed"], ["points", "closed"]);
var split = typeof Intl !== "undefined" && Intl.Segmenter ? /* @__PURE__ */ ((s) => (t) => /^[\x20-\x7e\n]*$/.test(t) ? [...t] : [...s.segment(t)].map((x) => x.segment))(new Intl.Segmenter()) : (t) => Array.from(t);
var Label = class extends Node {
  // text
  constructor(sheet, text, o) {
    super(
      {},
      {
        text: String(text),
        size: 24,
        font: "system-ui, sans-serif",
        weight: 600,
        align: "center",
        width: 0,
        line: 1.25,
        space: 0,
        outline: 0,
        outlineColor: "#000"
      }
    );
    this.sheet = sheet;
    for (const k in o) this[k] = o[k];
    this.layout();
  }
  layout() {
    const v = this.v, S3 = this.sheet, dpr = S3.app.dpr, sharp = v.size * dpr <= 44 && !v.outline && !v.angle && !this.up, px = sharp ? Math.max(6, Math.round(v.size * dpr)) : 56, k = sharp ? 1 / dpr : v.size / 56, lines = [];
    this.sharp = sharp;
    for (const para of v.text.split("\n")) {
      let line = [], x = 0, brk = -1, bx = 0;
      for (const ch of split(para)) {
        const p = line[line.length - 1];
        if (p) {
          const kern = S3.advance(v.font, v.weight, p.ch, ch) - S3.advance(v.font, v.weight, p.ch);
          x += kern * v.size;
        }
        const w = S3.advance(v.font, v.weight, ch) * v.size + v.space;
        if (v.width && x + w > v.width && line.length && ch !== " ") {
          if (brk >= 0) {
            const rest = line.splice(brk + 1);
            lines.push({ g: line.slice(0, brk), w: bx });
            const o = rest.length ? rest[0].x : x;
            line = rest.map((g) => ({ ch: g.ch, x: g.x - o }));
            x -= o;
          } else {
            lines.push({ g: line, w: x });
            line = [];
            x = 0;
          }
          brk = -1;
        }
        if (ch === " ") {
          brk = line.length;
          bx = x;
        }
        line.push({ ch, x });
        x += w;
      }
      lines.push({ g: line, w: x });
    }
    const W = v.width || Math.max(...lines.map((l) => l.w), 0), lh = v.size * v.line, H = lh * lines.length;
    this.tw = W;
    this.th = H;
    this.g = [];
    lines.forEach((l, i) => {
      const ox = v.align === "left" ? -W / 2 : v.align === "right" ? W / 2 - l.w : -l.w / 2, y = -H / 2 + lh * i + lh / 2 + v.size * 0.35;
      for (const c of l.g) {
        const g = S3.glyph(v.font, v.weight, c.ch, px, !sharp);
        if (!g.empty) this.g.push({ g, x: ox + c.x + g.x * k, y: y + g.y * k, w: g.w * k, h: g.h * k });
      }
    });
  }
  get bounds() {
    return [this.tw, this.th];
  }
  get w() {
    return this.tw;
  }
  get h() {
    return this.th;
  }
  count() {
    return this.g.length;
  }
  // For left- and right-aligned text without a width, x is that edge.
  write() {
    const v = this.v, t = this.at2(), c0 = tint(v.color, t.alpha), c1 = tint(v.outline ? v.outlineColor : v.color, t.alpha), cs = Math.cos(t.angle) * t.scale, sn = Math.sin(t.angle) * t.scale, D = this.sheet.app.dpr, ax = v.width ? 0 : v.align === "left" ? this.tw / 2 : v.align === "right" ? -this.tw / 2 : 0, snap = this.sharp && t.scale === 1 && (this.layer.screen || this.layer.app.view.zoom === 1), q = (x) => snap ? Math.round(x * D) / D : x;
    let i = this.at;
    for (const e of this.g) {
      const x = e.x + ax + e.w / 2, y = e.y + e.h / 2, px = t.x + x * cs - y * sn, py = t.y + x * sn + y * cs;
      this.layer.quad(
        i++,
        q(px - e.w / 2) + e.w / 2,
        q(py - e.h / 2) + e.h / 2,
        e.w * t.scale,
        e.h * t.scale,
        t.angle,
        0,
        Math.min(v.outline / v.size * 56 / 16, 0.45),
        0,
        e.g.region.uv,
        e.g.color ? pack8([1, 1, 1, t.alpha]) : c0,
        c1,
        (e.g.color ? 1 : this.sharp ? 3 : 2) | e.g.region.layer << 8
      );
    }
  }
  changed() {
    this.layout();
    if (this.layer) this.layer.redo = true;
  }
};
props(Label, ["outlineColor"]);
props(
  Label,
  ["text", "size", "font", "weight", "align", "width", "line", "space", "outline"],
  ["text", "size", "font", "weight", "align", "width", "line", "space", "outline"]
);
var Sprites = class {
  constructor(app, n, img, init) {
    this.app = app;
    this.W = app.world;
    this.id = ids++;
    this.kind = "sprites";
    this.n = n;
    const C = this.W.core, N2 = n + 3 & ~3;
    this.N = { xf: new Nums(C, "f32", N2 * 4), fixed: new Nums(C, "u32", N2 * 8) };
    this.N.xf.on = (v) => {
      this.xf = v;
      this.xfU = new Uint32Array(v.buffer, v.byteOffset, v.length);
    };
    this.N.fixed.on = (v) => {
      this.fixed = v;
      this.fixedF = new Float32Array(v.buffer, v.byteOffset, v.length);
    };
    this.N.xf.on(this.N.xf.v);
    this.N.fixed.on(this.N.fixed.v);
    this.dirty = this.fixedDirty = true;
    this.order = 0;
    const r = img ? app.sheet.picture(img) : app.sheet.picture(app.dot), init_ = {}, o = {};
    let lo = 1e9, hi = 0;
    for (let i = 0; i < n; i++) {
      for (const k2 in o) if (!(k2 in init_)) delete o[k2];
      o.x = o.y = o.angle = 0;
      o.scale = 1;
      o.w = r.fullW;
      o.h = r.fullH;
      o.color = null;
      o.alpha = 1;
      o.r = o.g = o.b = 1;
      o.uv = null;
      o.i = i;
      o.n = n;
      init?.(o, i);
      this.xf.set([o.x, o.y, o.angle, o.scale], i * 4);
      const q = o.uv || [0, 0, 1, 1], [a, b, c, d] = r.uv, k = i * 8, f = this.fixedF, u = (x, y) => u16(a + (c - a) * x) | u16(b + (d - b) * y) << 16;
      f[k] = o.w;
      f[k + 1] = o.h;
      this.fixed[k + 2] = u(q[0], q[1]);
      this.fixed[k + 3] = u(q[2], q[3]);
      const e = o.color != null ? color(o.color) : [o.r, o.g, o.b, 1];
      this.fixed[k + 4] = pack8([e[0], e[1], e[2], e[3] * o.alpha]);
      this.fixed[k + 5] = r.layer;
      const e2 = Math.max((q[2] - q[0]) * r.w / Math.abs(o.w * o.scale || 1), (q[3] - q[1]) * r.h / Math.abs(o.h * o.scale || 1));
      if (Math.abs(e2) < lo) lo = Math.abs(e2);
      if (Math.abs(e2) > hi) hi = Math.abs(e2);
      for (const p in o)
        if (!/^(x|y|angle|scale|w|h|color|alpha|r|g|b|uv|i|n)$/.test(p) && typeof o[p] === "number")
          (init_[p] ||= new Float32Array(n))[i] = o[p];
    }
    this.init = init_;
    this.lo = lo;
    this.hi = hi;
    this.region = r;
  }
  // The one picture size that suits every sprite in the group, or -1 if they differ too much (or change size as they move).
  mip() {
    if (this.motion && /\.scale\s*[-+*/]?=[^=]/.test(this.motion.fn)) return -1;
    const k = this.app.dpr * this.app.view.zoom, m = (v) => Math.max(0, Math.min(3, Math.round(Math.log2(Math.max(v / k, 1e-3)) - 0.1))), a = m(this.lo);
    return a === m(this.hi) ? a : -1;
  }
  view(w, h) {
    return Layer.prototype.view.call(this, w, h);
  }
  update(fn, o = {}) {
    this.stop();
    this.motion = new Motion(this.W, fn, {
      base: 0,
      n: this.n,
      list: this,
      names: Object.keys(this.init),
      init: this.init,
      values: o.values,
      on: o.on
    });
    this.W.fns.push(this.motion);
    return this;
  }
  set(v) {
    Object.assign(this.motion.given, v);
    this.motion.sync();
    return this;
  }
  stop() {
    if (this.motion) {
      this.W.fns.splice(this.W.fns.indexOf(this.motion), 1);
      this.motion.free();
      this.motion = null;
    }
  }
  remove() {
    this.stop();
    this.N.xf.free();
    this.N.fixed.free();
    this.n = 0;
    const l = this.W.lists, i = l.indexOf(this);
    if (i >= 0) l.splice(i, 1);
    this.app.renderer.forget(this);
  }
};

// src/looks.js
var R = Math.random;
var arr = (v) => v === void 0 || v === null ? [] : Array.isArray(v) ? v : [v];
var spotOf = (t) => Array.isArray(t) ? t : t.world || t.point || [t.x, t.y, t.z];
var items = (l) => new Set(arr(l).flatMap((t) => t.items || t.itemSets?.flatMap((a) => Array.from({ length: t.n }, (_, i) => a + i)) || []));
function mean(t) {
  if (!t) return [1, 1, 1];
  if (t.mean) return t.mean;
  const s = t.source;
  if (!s || s.data)
    return t.again ? [0.4, 0.4, 0.4] : s?.data && s.width === 1 ? [0, 1, 2].map((k) => toLinear(s.data[k] / 255)) : [0.5, 0.5, 0.5];
  try {
    const c = typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(8, 8) : Object.assign(document.createElement("canvas"), { width: 8, height: 8 }), g = c.getContext("2d", { willReadFrequently: true });
    g.drawImage(s, 0, 0, 8, 8);
    const d = g.getImageData(0, 0, 8, 8).data, o = [0, 0, 0];
    let w = 1e-6;
    for (let i = 0; i < 256; i += 4) {
      const a = d[i + 3] / 255;
      w += a;
      for (let k = 0; k < 3; k++) o[k] += toLinear(d[i + k] / 255) * a;
    }
    return t.mean = o.map((v) => v / w);
  } catch {
    return [0.5, 0.5, 0.5];
  }
}
function gather(app, o = {}) {
  const W = app.world, skip = items(o.skip), only = o.only && items(o.only), pick = [], moving = W.fns.filter((f) => f.on && !f.list), lo = [1e30, 1e30, 1e30], hi = [-1e30, -1e30, -1e30];
  let n = 0;
  for (let i = 0; i < W.items; i++) {
    const k = i * 8, m = W.itemMesh[i], mat = W.itemMat[i], ent = W.it[k + 3];
    if (!m || !(W.it[k + 4] & 65536) || m.skin || !m.p || skip.has(i) || only && !only.has(i)) continue;
    const e = ent * 8, f = W.xf, I2 = W.itF, s = Math.abs(f[e + 3]) * Math.max(Math.abs(I2[k]), Math.abs(I2[k + 1]), Math.abs(I2[k + 2]));
    if (!only) {
      if (mat.flags & (BLEND | WATER2) || mat.flags & UNLIT && m.radius * s > 150 || mat.v.shape) continue;
      const t = app.byEntity.get(ent);
      if (t && (t.still === false || t.b && t.b.type !== "fixed" || t.anim) || moving.some((q2) => ent >= q2.base && ent < q2.base + q2.n))
        continue;
    }
    let lod = 0;
    if (o.simple) while (lod < m.lods.length - 1 && m.lods[lod].count > 1200) lod++;
    pick.push([i, m.lods[lod]]);
    n += m.lods[lod].count / 3;
    if (m.radius * s < (o.big || 60))
      for (let a = 0; a < 3; a++) {
        lo[a] = Math.min(lo[a], f[e + a] - m.radius * s);
        hi[a] = Math.max(hi[a], f[e + a] + m.radius * s);
      }
  }
  const tri = new Float32Array(n * 9), info = new Float32Array(n * 8), U = new Uint32Array(info.buffer), P = new Float64Array(9);
  let q = 0;
  const lamps = [];
  for (const [i, L] of pick) {
    const k = i * 8, m = W.itemMesh[i], v = W.itemMat[i].v, e = W.it[k + 3] * 8, f = W.xf, s = f[e + 3], sx = W.itF[k] * s, sy = W.itF[k + 1] * s, sz = W.itF[k + 2] * s, Q = f[e + 7] > 1.5 ? [0, Math.sin(f[e + 5] / 2), 0, Math.cos(f[e + 5] / 2)] : [f[e + 4], f[e + 5], f[e + 6], f[e + 7]], [a, b, c, d] = Q, M = [
      1 - 2 * (b * b + c * c),
      2 * (a * b - c * d),
      2 * (a * c + b * d),
      2 * (a * b + c * d),
      1 - 2 * (a * a + c * c),
      2 * (b * c - a * d),
      2 * (a * c - b * d),
      2 * (b * c + a * d),
      1 - 2 * (a * a + b * b)
    ];
    const t = W.it[k + 6], base2 = linear(v.color), mp = mean(v.map), tn = [t & 255, t >>> 8 & 255, t >>> 16 & 255].map((x) => toLinear(x / 255)), col = [0, 1, 2].map((z) => Math.min(0.92, base2[z] * mp[z] * tn[z] * (1 - v.metal * 0.5))), g0 = v.glow ? linear(v.glow).slice(0, 3).map((x) => x * v.glowPower) : [0, 0, 0], size = Math.cbrt(Math.abs(sx * sy * sz) * (m.hi[0] - m.lo[0]) * (m.hi[1] - m.lo[1]) * (m.hi[2] - m.lo[2])) / 2, spark = o.simple && Math.max(...g0) > 0 && size < 1.2 && size > 0 && lamps.length < 24, g = spark ? [0, 0, 0] : g0, top = Math.max(...g), pack = top > 0 ? Math.round(g[1] / top * 255) | Math.round(g[2] / top * 255) << 8 | Math.round(g[0] / top * 255) << 16 : 0, two = v.sides > 1 ? 2147483648 : 0, mid = [0, 1, 2].map((a2) => (m.hi[a2] + m.lo[a2]) / 2), vc = new Uint8Array(m.attr), X = m.i, p = m.p, flip = sx * sy * sz < 0;
    if (spark) {
      const c2 = quat.rotate(Q, [mid[0] * sx, mid[1] * sy, mid[2] * sz]), pw = g0.map((x) => x * size * size);
      lamps.push([c2[0] + f[e], c2[1] + f[e + 1], c2[2] + f[e + 2], 1 / Math.max(4, Math.max(...pw) * 400), ...pw, size * 1.15]);
    }
    const from = q, sum = [0, 0, 0];
    let area = 0;
    for (let z = L.first; z < L.first + L.count; z += 3, q++) {
      let r0 = 0, r1 = 0, r22 = 0;
      for (let j = 0; j < 3; j++) {
        const w = X[z + (flip ? 2 - j : j)], x = p[w * 3] * sx, y = p[w * 3 + 1] * sy, h = p[w * 3 + 2] * sz, o2 = j * 3;
        P[o2] = M[0] * x + M[1] * y + M[2] * h + f[e];
        P[o2 + 1] = M[3] * x + M[4] * y + M[5] * h + f[e + 1];
        P[o2 + 2] = M[6] * x + M[7] * y + M[8] * h + f[e + 2];
        r0 += vc[w * 16 + 12];
        r1 += vc[w * 16 + 13];
        r22 += vc[w * 16 + 14];
      }
      tri.set(P, q * 9);
      const N2 = faceNormal(P, 0), I2 = q * 8;
      info[I2] = N2[0];
      info[I2 + 1] = N2[1];
      info[I2 + 2] = N2[2];
      info[I2 + 3] = top;
      info[I2 + 4] = col[0] * r0 / 765;
      info[I2 + 5] = col[1] * r1 / 765;
      info[I2 + 6] = col[2] * r22 / 765;
      U[I2 + 7] = (pack | two) >>> 0;
      if (o.floors) {
        const ax = P[3] - P[0], ay = P[4] - P[1], az = P[5] - P[2], bx = P[6] - P[0], by = P[7] - P[1], bz = P[8] - P[2], cx = ay * bz - az * by, cy = az * bx - ax * bz, cz = ax * by - ay * bx;
        sum[0] += cx;
        sum[1] += cy;
        sum[2] += cz;
        area += Math.hypot(cx, cy, cz);
      }
    }
    if (o.floors) {
      const id = (i + 1) * (Math.hypot(...sum) < area * 2e-3 ? 1 : -1);
      for (let z = from; z < q; z++) info[z * 8 + 4] = id;
    }
  }
  if (lo[0] > hi[0])
    for (let a = 0; a < 3; a++) {
      lo[a] = -20;
      hi[a] = 20;
    }
  return { tri, info, n, lo, hi, lamps };
}
var HELPER = `let x,M,T,S,H,n,busy=0,id=0,line=Promise.resolve();const C=new MessageChannel,next=()=>C.port2.postMessage(0),I=()=>new Int32Array(M.buffer,S,48);
C.port1.onmessage=()=>{if(!busy)return;const t=performance.now(),was=I()[12];let left;do left=x.bounce(T,S,8);while(left>0&&I()[12]===was&&performance.now()-t<25);if(I()[12]!==was||left<=0){x.bounce_out(S,H);const b=M.buffer.slice(H,H+n*48);postMessage({id,half:b,done:left<=0},[b])}if(left>0)next();else busy=0};
onmessage=e=>{line=line.then(async()=>{const m=e.data;if(m.code){M=new WebAssembly.Memory({initial:m.pages});x=(await WebAssembly.instantiate(m.code,{env:{memory:M}})).instance.exports;T=m.T;S=m.S;H=m.H;n=m.n;postMessage({hello:1})}for(const[a,b]of m.put)new Uint8Array(M.buffer,a,b.byteLength).set(new Uint8Array(b));id=m.id;if(!busy){busy=1;next()}})}`;
var Bounced = class {
  constructor(app, o) {
    const W = app.world, C = W.core, g = gather(app, { ...o, simple: true });
    Object.assign(this, { app, o, C, sparks: g.lamps, tree: new Tree(C, g.tri, g.info), key: "", shown: false, wait: 0 });
    let lo, hi;
    if (o.box) [lo, hi] = o.box;
    else {
      lo = [...g.lo];
      hi = [...g.hi];
    }
    const most = o.points || 7e3;
    let step = o.step || Math.max(1, Math.max(hi[0] - lo[0], hi[2] - lo[2]) / 26), n;
    for (; ; step *= 1.12) {
      n = [0, 1, 2].map((a) => Math.max(2, Math.ceil((hi[a] - lo[a]) / (a === 1 ? step * 0.8 : step)) + 1));
      if (n[0] * n[1] * n[2] <= most && n.every((v) => v <= 64)) break;
    }
    const st = [0, 1, 2].map((a) => (hi[a] - lo[a]) / (n[a] - 1)), N2 = this.total = n[0] * n[1] * n[2], S3 = this.S = new Nums(C, "f32", 48);
    this.lamps = new Nums(C, "f32", 8 * 56);
    this.half = new Nums(C, "u16", N2 * 24);
    S3.v.set([...lo, ...st]);
    this.ints({
      6: n[0],
      7: n[1],
      8: n[2],
      9: o.rays || Math.round(clamp(26e4 / N2, 48, 192)),
      10: o.passes || 6,
      11: 0,
      12: 0,
      37: this.lamps.at
    });
    S3.v[42] = o.far || 200;
    this.gi = { on: 0, lo, step: st, n, power: o.power ?? 1, half: this.half, fresh: false };
    if (!this.hire()) this.local();
  }
  local() {
    const C = this.C, N2 = this.total;
    this.now = new Nums(C, "f32", N2 * 24);
    this.old = new Nums(C, "f32", N2 * 24);
    this.bad = new Nums(C, "u8", N2);
    this.ints({ 39: this.now.at, 40: this.old.at, 41: this.bad.at });
  }
  hire() {
    if (this.o.now || this.o.helper === false || typeof Worker === "undefined") return false;
    try {
      const { C, tree } = this, N2 = this.total;
      let at = C.x.__heap_base.value + 63 & ~63;
      const room = (b) => {
        const a = at;
        at = at + b + 63 & ~63;
        return a;
      }, put = [], copy = (v) => {
        const a = room(v.byteLength);
        put.push([a, v.slice().buffer]);
        return a;
      }, T2 = copy(new Uint32Array([copy(tree.nodes.v), copy(tree.packs.v), copy(tree.info.v), tree.count])), L = this.there = { 37: room(8 * 56 * 4), 39: room(N2 * 96), 40: room(N2 * 96), 41: room(N2) }, s = room(192), H = room(N2 * 48);
      const w = this.help = new Worker(this.url = URL.createObjectURL(new Blob([HELPER], { type: "text/javascript" })));
      this.first = { code: program(), pages: Math.ceil(at / 65536) + 1, T: T2, S: s, H, n: N2, put };
      this.where = s;
      this.turn = 0;
      this.hired = performance.now();
      if (!this.o.rays) this.ints({ 9: Math.round(clamp(42e4 / N2, 64, 192)) });
      if (!this.o.passes) this.ints({ 10: 12 });
      w.onmessage = (e) => {
        const m = e.data;
        if (this.gone) return;
        if (m.hello) {
          this.met = true;
          this.tree.free();
          URL.revokeObjectURL(this.url);
          return;
        }
        if (m.id !== this.turn) return;
        this.half.v.set(new Uint16Array(m.half));
        this.up();
        if (m.done) this.ready?.();
      };
      w.onerror = (e) => {
        e.preventDefault?.();
        this.alone();
      };
      return true;
    } catch {
      this.help = null;
      return false;
    }
  }
  send() {
    const s = this.S.v.slice(), i = new Int32Array(s.buffer), f = this.first;
    for (const k in this.there) i[k] = this.there[k];
    const put = [...f?.put || [], [this.where, s.buffer], [this.there[37], this.lamps.v.slice().buffer]];
    this.help.postMessage(
      { ...f, id: ++this.turn, put },
      put.map((p) => p[1])
    );
    this.first = null;
  }
  alone() {
    if (!this.help || this.met || this.gone) return;
    this.help.terminate();
    this.help = this.first = null;
    this.local();
    this.ints({ 11: 0, 12: 0 });
    this.busy = !!this.key;
  }
  ints(m) {
    const v = new Int32Array(this.C.memory.buffer, this.S.at, 48);
    for (const k in m) v[k] = m[k];
  }
  sky(done) {
    const W = this.app.world;
    if (W.background || !W.set.sky) {
      const c = (W.background || W.fog.color).slice(0, 3);
      return done(Float32Array.from({ length: 18 }, (_, i) => c[i % 3]));
    }
    this.app.renderer.skyColors(done);
  }
  lights() {
    const l = this.app.world.lights.filter((l2) => l2.on && l2.power > 0 && !l2.up && l2.type === "point").slice(0, 32);
    l.forEach((q, i) => {
      const c = linear(q.color);
      this.lamps.v.set([q.x, q.y, q.z, 1 / (q.radius * q.radius), c[0] * q.power, c[1] * q.power, c[2] * q.power, 0], i * 8);
    });
    this.sparks.forEach((q, i) => this.lamps.v.set(q, (l.length + i) * 8));
    return l.length + this.sparks.length;
  }
  tick(dt) {
    const W = this.app.world, S3 = this.S, on = W.sunShadow === false ? 1 : 1;
    if (this.asking) return;
    const k = [...W.sunDir, ...W.sunCol].map((v) => v.toFixed(2)).join() + W.lights.map((l) => l.on && !l.up ? [l.x, l.y, l.z, l.power].map((v) => (+v).toFixed(1)).join() + l.color : "").join(";");
    if (k !== this.key || W.skySeen === null) {
      if (this.key && this.o.live === false) return;
      this.key = k;
      W.skySeen = this;
      this.asking = true;
      this.sky((c) => {
        this.asking = false;
        if (this.gone) return;
        const e = W.env.light;
        S3.v.set([...W.sunDir, ...W.sunCol.map((v) => v * on)], 13);
        S3.v.set(
          Array.from(c, (v) => v * e),
          19
        );
        this.ints({ 38: this.lights(), 11: 0, 12: this.shown ? 1 : 0 });
        if (this.help) this.send();
        else this.busy = true;
      });
      return;
    }
    if (this.gi.on < 1 && this.shown) this.gi.on = Math.min(1, this.gi.on + dt * 1.6);
    if (this.help && !this.met && performance.now() - this.hired > 8e3) this.alone();
    if (!this.busy) return;
    const t = performance.now(), most = this.o.now && !this.shown ? 1e9 : this.shown ? this.o.time || 2.5 : 6, rounds = this.pass();
    let left = 1;
    do
      left = this.C.x.bounce(this.tree.at, S3.at, 12);
    while (left > 0 && performance.now() - t < most);
    if (this.pass() !== rounds || left <= 0) this.show();
    if (left <= 0) {
      this.busy = false;
      this.ready?.();
    }
  }
  pass() {
    return new Int32Array(this.C.memory.buffer, this.S.at, 48)[12];
  }
  show() {
    this.C.x.bounce_out(this.S.at, this.half.at);
    this.up();
  }
  up() {
    this.gi.fresh = true;
    if (!this.shown) {
      this.shown = true;
      this.app.world.gi = this.gi;
      if (this.o.now) this.gi.on = 1;
    }
    this.app.wake();
  }
  remove() {
    this.gone = true;
    this.app.extras.delete(this);
    if (this.app.world.gi === this.gi) this.app.world.gi = null;
    this.help?.terminate();
    for (const k of ["S", "now", "old", "bad", "lamps", "half", "tree"]) this[k]?.free();
    this.app.wake();
  }
};
function swell(x, z, t, v, n = 10) {
  const L = Math.max(v[1], 0.01);
  let px = x / L, pz = z / L, h = 0, w = 0, a = 1, f = 1, sp = t * v[2], gx = 0, gz = 0, an = 0.7;
  for (let i = 0; i < n; i++) {
    const dx = Math.sin(an), dz = Math.cos(an), X = (dx * px + dz * pz) * f + sp, e = Math.exp(Math.sin(X) - 1), k = e * Math.cos(X);
    h += e * a;
    gx += dx * k * a * f;
    gz += dz * k * a * f;
    w += a;
    px -= dx * k * a * 0.35;
    pz -= dz * k * a * 0.35;
    a *= 0.78;
    f *= 1.21;
    sp *= 1.07;
    an += 12 * 0.61803;
  }
  return [(h / w - 0.35) * v[0], gx / (w * L) * v[0], gz / (w * L) * v[0]];
}
var eyes = 1;
var Eye = class {
  // another camera, whose picture can be put on a surface or over the screen
  constructor(app, o) {
    this.app = app;
    this.id = eyes++;
    this.on = true;
    this.every = o.every || 1;
    this.o = o;
    this.mirror = null;
    this.camera = {
      eye: [...o.from || [0, 5, 10]],
      target: [...o.to || [0, 0, 0]],
      fov: o.fov || 50,
      near: o.near || 0.1,
      far: o.far || 300,
      ortho: o.ortho || 0,
      roll: 0
    };
    const s = arr(o.size || 512);
    this.w = s[0];
    this.h = s[1] || s[0];
    if (app.world.eyes.length >= 4) throw new Error("Tachyon: there can be 4 other cameras at once, mirrors included.");
    app.world.eyes.push(this);
    app.extras.add(this);
    if (o.tiny) this.minSize = o.tiny;
    if (o.place) this.place = { round: 0, border: 0, line: [1, 1, 1, 1], ...o.place };
    if (o.follow) this.of = o.follow;
  }
  get texture() {
    return this.tex ||= Object.assign(
      this.app.world.addTexture({ data: new Uint8Array([20, 20, 24, 255]), width: 1, height: 1 }, { mips: false, wrap: "clamp" }),
      { eye: this }
    );
  }
  tick() {
    const o = this.o, f = this.of;
    if (this.plane) {
      const p = this.plane();
      this.mirror = p;
      this.on = dot(p.n, this.app.world.camera.eye) + p.d > 0 && this.show !== false;
      const k = this.app.world.set.scale || 1, q = o.quality || 0.5;
      const w = Math.max(64, Math.round(this.app.canvas.width * k * q / 32) * 32), h = Math.max(64, Math.round(this.app.canvas.height * k * q / 32) * 32);
      if (Math.abs(w - this.w) > 96 || Math.abs(h - this.h) > 96 || !this.sized) {
        this.w = w;
        this.h = h;
        this.sized = true;
      }
    }
    if (f) {
      const p = spotOf(f), a = o.above ?? 30;
      this.camera.target = [...p];
      this.camera.eye = o.behind ? [p[0] - f.forward[0] * o.behind, p[1] + (o.above ?? 3), p[2] - f.forward[2] * o.behind] : [p[0], p[1] + a, p[2] + 0.01];
      if (o.turn && !o.behind) {
        const d = f.forward;
        this.camera.roll = Math.atan2(d[0], -d[2]);
      }
    }
    if (this.place) {
      const W = this.app.width, H = this.app.height, P = o.place, z = (v, m) => v < 0 ? m + v : v;
      this.place.x = z(P.x ?? 16, W - this.place.w);
      this.place.y = z(P.y ?? 16, H - this.place.h);
    }
  }
  remove() {
    const l = this.app.world.eyes, i = l.indexOf(this);
    if (i >= 0) l.splice(i, 1);
    this.app.extras.delete(this);
    if (this.tex) this.app.world.dropTexture(this.tex);
    this.gl = this.gpu = null;
  }
};
var bladeShape = (p, t, v) => {
  const k = p.v * p.v, w = noise(p.x * 0.16 - t * v.pace, p.z * 0.16 - t * v.pace * 0.6, t * 0.25) * 1.3 - 0.3 + (noise(p.x * 1.1, p.z * 1.1 - t * 1.4, 3) - 0.5) * 0.35;
  p.x += w * v.lean * k;
  p.z += w * v.lean * 0.7 * k;
  p.y -= w * w * v.lean * 0.35 * k;
  const ax = p.x - v.ax, az = p.z - v.az, a = Math.sqrt(ax * ax + az * az) + 1e-3, m = smoothstep(v.wide, v.wide * 0.35, a) * p.v;
  const bx = p.x - v.bx, bz = p.z - v.bz, b = Math.sqrt(bx * bx + bz * bz) + 1e-3, m2 = smoothstep(v.wide, v.wide * 0.35, b) * p.v;
  p.x += (ax / a * m + bx / b * m2) * v.wide * 0.6;
  p.z += (az / a * m + bz / b * m2) * v.wide * 0.6;
  p.y -= (m + m2) * v.tall * 0.62;
};
var meadow = (on) => {
  const c = on?.color ? color(on.color) : color("#6f9a3e");
  return [
    [0.88, 0.98, 0.84, 1],
    [1.24, 1.32, 1.02, 1]
  ].map((k) => k.map((v, i) => clamp(v * (c[i] ?? 1))));
};
function clump(n, tall, wide, spread, seed = 1) {
  let s = seed * 9301 + 49297;
  const rnd = () => (s = s * 16807 % 2147483647) / 2147483647, B = Array.from({ length: n }, () => ({
    x: (rnd() - 0.5) * spread,
    z: (rnd() - 0.5) * spread,
    a: rnd() * 6.283,
    h: tall * (0.55 + rnd() * 0.6),
    w: wide * (0.7 + rnd() * 0.6),
    l: rnd() * 0.35 * tall
  })), geo = (list, seg, fat) => {
    const g = { p: [], n: [], uv: [], c: [], i: [] };
    for (const b of list) {
      const c = Math.cos(b.a), d = Math.sin(b.a), at = g.p.length / 3;
      for (let y = 0; y <= seg; y++) {
        const k = y / seg, W = b.w * fat * (1 - k * k * 0.9), ox = -d * b.l * k * k, oz = c * b.l * k * k, sh = lerp(0.6, 1, k ** 0.8);
        for (const e of y === seg ? [0] : [-1, 1]) {
          g.p.push(b.x + c * W * e * 0.5 + ox, b.h * k, b.z + d * W * e * 0.5 + oz);
          const N2 = norm([-d * 0.2 + c * e * 0.22, 1, c * 0.2 + d * e * 0.22]);
          g.n.push(...N2);
          g.uv.push(e * 0.5 + 0.5, k);
          g.c.push(sh, sh, sh, 1);
        }
      }
      for (let y = 0; y < seg; y++) {
        const q = at + y * 2;
        if (y === seg - 1) g.i.push(q, q + 1, q + 2);
        else g.i.push(q, q + 1, q + 2, q + 1, q + 3, q + 2);
      }
    }
    return g;
  };
  const G = geo(B, 3, 1);
  G.lods = [
    geo(B, 1, 1.25),
    geo(
      B.filter((_, i) => i % 3 === 0),
      1,
      2.6
    )
  ];
  G.lodAt = [0.16, 0.045, 0];
  return G;
}
var half = (v) => splatHalf(v);
var splatHalf = (v) => {
  const f = splatHalf.f ||= new Float32Array(1), u = splatHalf.u ||= new Uint32Array(f.buffer);
  f[0] = v;
  const x = u[0], s = x >>> 16 & 32768, e = (x >>> 23 & 255) - 112;
  return e <= 0 ? s : e >= 31 ? s | 31743 : s | e << 10 | x >>> 13 & 1023;
};
function parseSplats(buf) {
  const b = new Uint8Array(buf), head = new TextDecoder().decode(b.subarray(0, 4));
  let n, get;
  const D = new DataView(buf);
  if (head.startsWith("ply")) {
    const txt = new TextDecoder().decode(b.subarray(0, Math.min(b.length, 12e3))), end = txt.indexOf("end_header") + 11, L = txt.slice(0, end).split("\n");
    if (!/binary_little_endian/.test(txt))
      throw new Error("Tachyon: this .ply is not in the little-endian binary form that splat tools write.");
    const S3 = { float: 4, float32: 4, double: 8, uchar: 1, uint8: 1, char: 1, short: 2, ushort: 2, int: 4, uint: 4, int32: 4, uint32: 4 };
    let at = 0, on = false;
    const F = {};
    for (const l of L) {
      const w = l.trim().split(/\s+/);
      if (w[0] === "element") {
        on = w[1] === "vertex";
        if (on) n = +w[2];
      } else if (on && w[0] === "property") {
        F[w[2]] = [at, w[1]];
        at += S3[w[1]];
      }
    }
    if (!F.x || !F.scale_0 && !F.f_dc_0) throw new Error("Tachyon: this .ply holds a plain shape, not splats.");
    const rd = (o, k, d2) => {
      const f2 = F[k];
      if (!f2) return d2;
      return f2[1].startsWith("u") && f2[1] !== "uint" ? D.getUint8(o + f2[0]) : D.getFloat32(o + f2[0], true);
    }, C0 = 0.28209479;
    get = (i) => {
      const o = end + i * at, sg = 1 / (1 + Math.exp(-rd(o, "opacity", 10)));
      return {
        p: [rd(o, "x"), rd(o, "y"), rd(o, "z")],
        s: [Math.exp(rd(o, "scale_0", -4)), Math.exp(rd(o, "scale_1", -4)), Math.exp(rd(o, "scale_2", -4))],
        q: [rd(o, "rot_1", 0), rd(o, "rot_2", 0), rd(o, "rot_3", 0), rd(o, "rot_0", 1)],
        c: F.f_dc_0 ? [0.5 + C0 * rd(o, "f_dc_0"), 0.5 + C0 * rd(o, "f_dc_1"), 0.5 + C0 * rd(o, "f_dc_2"), sg] : [rd(o, "red", 255) / 255, rd(o, "green", 255) / 255, rd(o, "blue", 255) / 255, sg]
      };
    };
  } else {
    n = Math.floor(b.length / 32);
    get = (i) => {
      const o = i * 32;
      return {
        p: [D.getFloat32(o, true), D.getFloat32(o + 4, true), D.getFloat32(o + 8, true)],
        s: [D.getFloat32(o + 12, true), D.getFloat32(o + 16, true), D.getFloat32(o + 20, true)],
        c: [b[o + 24] / 255, b[o + 25] / 255, b[o + 26] / 255, b[o + 27] / 255],
        q: [(b[o + 29] - 128) / 128, (b[o + 30] - 128) / 128, (b[o + 31] - 128) / 128, (b[o + 28] - 128) / 128]
      };
    };
  }
  const d = new Uint32Array(n * 8), f = new Float32Array(d.buffer), lo = [1e30, 1e30, 1e30], hi = [-1e30, -1e30, -1e30];
  for (let i = 0; i < n; i++) {
    const g = get(i), k = i * 8, [x, y, z, w] = quat.normalize(g.q), M = [
      1 - 2 * (y * y + z * z),
      2 * (x * y - z * w),
      2 * (x * z + y * w),
      2 * (x * y + z * w),
      1 - 2 * (x * x + z * z),
      2 * (y * z - x * w),
      2 * (x * z - y * w),
      2 * (y * z + x * w),
      1 - 2 * (x * x + y * y)
    ], s2 = g.s.map((v) => v * v), V4 = (a, c) => M[a * 3] * M[c * 3] * s2[0] + M[a * 3 + 1] * M[c * 3 + 1] * s2[1] + M[a * 3 + 2] * M[c * 3 + 2] * s2[2];
    f[k] = g.p[0];
    f[k + 1] = g.p[1];
    f[k + 2] = g.p[2];
    for (let a = 0; a < 3; a++) {
      lo[a] = Math.min(lo[a], g.p[a]);
      hi[a] = Math.max(hi[a], g.p[a]);
    }
    d[k + 3] = pack8(g.c.map((v) => clamp(v)));
    d[k + 4] = splatHalf(V4(0, 0)) | splatHalf(V4(0, 1)) << 16;
    d[k + 5] = splatHalf(V4(0, 2)) | splatHalf(V4(1, 1)) << 16;
    d[k + 6] = splatHalf(V4(1, 2)) | splatHalf(V4(2, 2)) << 16;
  }
  return { n, data: d, lo, hi };
}
var Splats = class {
  // a scanned place or thing, made of soft dots
  constructor(app, S3, o) {
    this.app = app;
    this.n = S3.n;
    this.lo = S3.lo;
    this.hi = S3.hi;
    this.data = S3.data.length % 8192 ? (() => {
      const d = new Uint32Array(Math.ceil(S3.data.length / 8192) * 8192);
      d.set(S3.data);
      return d;
    })() : S3.data;
    const C = app.world.core;
    this.P = new Nums(C, "f32", S3.n * 8, new Float32Array(S3.data.buffer));
    this.O = new Nums(C, "u32", S3.n + 1);
    this.room = new Nums(C, "u32", 65536 + S3.n + 4);
    this.order = this.O.v.subarray(0, S3.n);
    for (let i = 0; i < S3.n; i++) this.O.v[i] = i;
    this.show = Math.round(S3.n * (o.show ?? 1));
    this.on = true;
    this.sorted = 1;
    this.matrix = new Float32Array(16);
    this.t = app.empty(o);
    if (o.height) this.t.scale = o.height / Math.max(1e-3, S3.hi[1] - S3.lo[1]);
    this.was = [0, 0, 0];
    app.world.splats.push(this);
    app.extras.add(this);
    this.tick();
  }
  tick() {
    const t = this.t, W = this.app.world, f = W.xf, k = t.k, s = f[k + 3], q = f[k + 7] > 1.5 ? [0, Math.sin(f[k + 5] / 2), 0, Math.cos(f[k + 5] / 2)] : [f[k + 4], f[k + 5], f[k + 6], f[k + 7]], X = quat.rotate(q, [s, 0, 0]), Y = quat.rotate(q, [0, s, 0]), Z = quat.rotate(q, [0, 0, s]);
    this.matrix.set([...X, 0, ...Y, 0, ...Z, 0, f[k], f[k + 1], f[k + 2], 1]);
    const c = W.camera, F = norm([c.target[0] - c.eye[0], c.target[1] - c.eye[1], c.target[2] - c.eye[2]]), d = [dot(X, F), dot(Y, F), dot(Z, F)].map((v) => v / (s * s || 1)), l = Math.hypot(...d) || 1, n = d.map((v) => v / l);
    if (dot(n, this.was) > 0.9996 && this.app.frames % 60) return;
    this.was = n;
    const C = W.core;
    if (C) {
      C.x.sort_far(this.P.at, 8, this.n, n[0], n[1], n[2], this.O.at, this.room.at);
      this.order = this.O.v.subarray(0, this.n);
    } else {
      const p = this.P.v, z = (i) => p[i * 8] * n[0] + p[i * 8 + 1] * n[1] + p[i * 8 + 2] * n[2];
      this.order.sort((a, b) => z(b) - z(a));
    }
    this.sorted++;
    this.app.wake();
  }
  remove() {
    const l = this.app.world.splats, i = l.indexOf(this);
    if (i >= 0) l.splice(i, 1);
    this.app.extras.delete(this);
    this.t.remove();
    for (const k of ["P", "O", "room"]) this[k].free();
  }
};
for (const k of ["x", "y", "z", "scale", "turnX", "turnY", "turnZ", "world", "q"])
  Object.defineProperty(Splats.prototype, k, {
    get() {
      return this.t[k];
    },
    set(v) {
      this.t[k] = v;
    }
  });
var looks = {
  // Light that bounces off walls and floors. Works out in the background; await app.bounce().ready to have it finished before you start.
  // { box: [[x, y, z], [x, y, z]] the space to light, step: metres between points, power, rays, live: false to never update, now: true to finish at once, skip: [things] }
  bounce(o = {}) {
    this.lit?.remove();
    this.lit = null;
    if (o === false) return null;
    if (!this.world.core) {
      console.warn("Tachyon: bounced light needs WebAssembly, which this page does not allow.");
      return null;
    }
    this.frames || this.renderer.frame(this.world, this.canvas.width, this.canvas.height);
    const b = this.lit = new Bounced(this, o);
    this.extras.add(b);
    const done = new Promise((r) => {
      b.ready = r;
    });
    return {
      get done() {
        return b.shown;
      },
      ready: done,
      get points() {
        return b.total;
      },
      again: () => {
        b.key = "";
      },
      remove: () => b.remove()
    };
  },
  // Rays of sunlight through mist. power 0 turns it off. { far, height: how fast it thins with height, even: 0 only towards the sun, 1 everywhere }
  air(power = 0.6, o = {}) {
    this.world.air = power ? { power, far: o.far ?? 60, height: o.height ?? 0.04, even: o.even ?? 0.25 } : null;
    this.wake();
    return this;
  },
  // A sea, lake or pool. { at, size, color, clear: metres you can see down, waves: height, long: length of the waves, speed, ripples, foam, mirror: true for real reflections }
  water(o = {}) {
    const s = arr(o.size ?? 200), w = s[0], d = s[1] ?? w, V4 = {
      h: o.waves ?? 0.25,
      l: (o.long ?? 9) / 6.283,
      s: o.speed ?? 1,
      c: o.clear ?? 5,
      f: o.foam ?? 0.5,
      r: o.ripples ?? 0.5,
      m: 0,
      e: 0
    }, n = o.detail || clamp(Math.round(Math.max(w, d) / Math.max(V4.l * 1.2, 0.4)), 2, 160), mesh = Object.assign(this.mesh(shapes.ground(1, V4.h > 2e-3 ? n : 1, () => 0)), { auto: true }), mat = this.world.addMaterial({ color: o.color || "#0b4a63", water: true, rough: o.rough ?? 0.04, sides: 2, values: V4 }), t = this.add([{ mesh, mat }], { shadow: false, ...o, size: [w, 1, d], color: void 0 }), app = this;
    t.kind = "water";
    mat.auto = true;
    t.set = (p) => {
      for (const [k, i] of [
        ["waves", "h"],
        ["speed", "s"],
        ["clear", "c"],
        ["foam", "f"],
        ["ripples", "r"]
      ])
        if (p[k] !== void 0) V4[i] = p[k];
      if (p.long !== void 0) V4.l = p.long / 6.283;
      if (p.color) mat.color = p.color;
      mat.set({ values: V4 });
      return t;
    };
    t.heightAt = (x, z) => t.world[1] + swell(x, z, app.time, [V4.h, V4.l, V4.s])[0];
    t.slopeAt = (x, z) => {
      const [, a, b] = swell(x, z, app.time, [V4.h, V4.l, V4.s]);
      return norm([-a, 1, -b]);
    };
    t.float = (thing, q = {}) => {
      const F = {
        tick(dt) {
          if (thing.gone || t.gone) return app.extras.delete(F);
          const p = thing.world;
          if (q.inside && !q.inside(p)) return;
          const y = t.heightAt(p[0], p[2]) + (q.up ?? 0), N2 = t.slopeAt(p[0], p[2]);
          if (thing.b && thing.b.type === "dynamic") {
            const deep = clamp((y - p[1]) / (q.deep ?? 0.5) + 0.5, 0, 1.6), v = thing.velocity, m = thing.b.mass, g = -app.physics.gravity[1];
            if (deep > 0 && dt) {
              const k = Math.min(1, dt * 60);
              thing.push(-v.x * 0.9 * deep * m * dt, (g * 2 * deep - v.y * 3 * deep) * m * dt, -v.z * 0.9 * deep * m * dt);
              const up = quat.rotate(thing.q, [0, 1, 0]), c = cross(up, N2), a = thing.b.spinning;
              thing.b.spinning = [0, 1, 2].map((i) => a[i] * (1 - 0.04 * k) + c[i] * dt * 6 * deep);
            }
          } else {
            thing.y = y;
            const yaw = q.yaw?.() ?? F.yaw ?? (F.yaw = thing.turnY || 0), tilt = quat.from(N2, q.steady ?? 0.7);
            thing.q = quat.mul(tilt, quat.axis([0, 1, 0], yaw));
          }
        }
      };
      app.extras.add(F);
      return { stop: () => app.extras.delete(F) };
    };
    if (o.mirror) {
      const e = mat.eye = new Eye(this, { quality: o.quality || 0.5, every: o.every || 1 });
      e.plane = () => ({ n: [0, 1, 0], d: -t.world[1] });
      e.tick();
      V4.m = 1;
      mat.set({ values: V4 });
      t.eye = e;
    }
    return t;
  },
  // A flat mirror, or a shiny floor (floor: true). { size: [wide, high], strength, tint, quality }
  mirror(o = {}) {
    const s = arr(o.size ?? [2, 3]), g = o.floor ? shapes.plane() : shapes.card(), mesh = Object.assign(this.mesh(g), { auto: true }), mat = this.world.addMaterial({
      color: o.tint || o.color || "#fff",
      water: true,
      rough: 0.05,
      values: { h: -1, l: o.strength ?? (o.floor ? 0.55 : 0.95), s: o.floor ? 0.75 : 0, c: o.tint ? 0.8 : 0, f: 0, r: 0, m: 1, e: 0 }
    }), t = this.add([{ mesh, mat }], {
      shadow: false,
      ...o,
      color: void 0,
      size: o.floor ? [s[0], 1, s[1] ?? s[0]] : [s[0], s[1] ?? s[0], 1]
    }), e = mat.eye = new Eye(this, { quality: o.quality || 0.6, every: o.every || 1 });
    mat.auto = true;
    e.plane = () => {
      const n = o.floor ? quat.rotate(t.q, [0, 1, 0]) : quat.rotate(t.q, [0, 0, 1]), p = t.world;
      return { n, d: -dot(n, p) };
    };
    e.tick();
    t.eye = e;
    return t;
  },
  // Another camera. Use .texture as any thing's map, or give place: { x, y, w, h, round, border } to lay it over the screen.
  eye(o = {}) {
    return new Eye(this, o);
  },
  minimap(thing, o = {}) {
    const s = o.size || 150;
    return new Eye(this, {
      follow: thing,
      above: o.above ?? 60,
      ortho: o.wide ?? 60,
      far: 400,
      every: o.every ?? 2,
      size: Math.round(s * Math.min(2, this.dpr)),
      turn: o.turn,
      tiny: 0.02,
      place: {
        x: o.x ?? -16,
        y: o.y ?? 16,
        w: s,
        h: s,
        round: o.round ?? s / 2,
        border: o.border ?? 3,
        line: linear(o.color || "#ffffff")
      }
    });
  },
  // A field of grass that sways and bends away from whoever walks through it.
  // { on: a ground or any thing, at, size, count, tall, colors: [dark, light], where: (x, z, y, normal) => true or false, bend: [things], wind }
  grass(o = {}) {
    const s = arr(o.size ?? 30), w = s[0], d = s[1] ?? w, at = o.at ? spotOf(o.at) : [0, 0, 0], tall = o.tall ?? 0.45, spread = o.spread ?? 0.7, blades = o.blades || 14, n = o.count ? Math.ceil(o.count / blades) : Math.min(12e3, Math.ceil(w * d / (spread * spread) * (o.thick ?? 1.2))), spots = [], on = o.on, W = this.world, c = arr(o.colors || meadow(on)).map((v) => color(v)), hits = on && !on.height && new Set(on.items || []);
    for (let i = 0, tries = 0; i < n && tries < n * 4; tries++) {
      const x = at[0] + (R() - 0.5) * w, z = at[2] + (R() - 0.5) * d;
      let y = at[1], N2 = [0, 1, 0];
      if (on?.height) {
        const b = on.world;
        y = b[1] + on.height(x - b[0], z - b[2]);
        const e = 0.2;
        N2 = norm([
          (on.height(x - b[0] - e, z - b[2]) - on.height(x - b[0] + e, z - b[2])) / (2 * e),
          1,
          (on.height(x - b[0], z - b[2] - e) - on.height(x - b[0], z - b[2] + e)) / (2 * e)
        ]);
      } else if (hits) {
        const h = W.raycast([x, at[1] + 200, z], [0, -1, 0], 1e3, (_, k) => hits.has(k));
        if (!h) continue;
        y = h.point[1];
        N2 = h.normal;
      }
      if (N2[1] < (o.steep ?? 0.7) || o.where && !o.where(x, z, y, N2)) continue;
      spots.push([x, y, z, N2]);
      i++;
    }
    const V4 = {
      pace: 0.9 * (o.speed ?? 1),
      lean: tall * 0.75 * (o.wind ?? 1),
      tall,
      wide: o.reach ?? 0.8,
      ax: 1e6,
      az: 1e6,
      bx: 1e6,
      bz: 1e6
    }, mat = W.addMaterial({ color: "#fff", rough: 0.8, leaf: 0.8, shape: bladeShape, values: V4, wet: 0.5 }), meshes = [1, 2, 3].map((k) => Object.assign(this.mesh(clump(blades, tall, o.wide ?? 0.05, spread, k)), { auto: true }));
    mat.auto = true;
    const g = this.many(
      meshes,
      spots.length,
      (b, i) => {
        const [x, y, z, N2] = spots[i], q = quat.mul(quat.from(N2, 1), quat.axis([0, 1, 0], R() * 6.283));
        b.x = x;
        b.y = y - 0.02;
        b.z = z;
        const e = quat.toEuler(q);
        b.turnX = e[0];
        b.turnY = e[1];
        b.turnZ = e[2];
        const k = clamp(0.5 + (Math.sin(x * 0.21) + Math.sin(z * 0.17 + x * 0.05)) * 0.25 + (R() - 0.5) * 0.5);
        b.color = c[0].map((v, j) => lerp(v, (c[1] || c[0])[j], k));
        b.scale = 0.8 + R() * 0.45;
      },
      { material: mat, shadow: false }
    ), app = this, bend = arr(o.bend);
    g.blades = spots.length * blades;
    if (bend.length) {
      const T2 = {
        tick() {
          if (g.gone) return app.extras.delete(T2);
          const [a, b] = bend.map((t) => t && !t.gone ? spotOf(t) : null);
          V4.ax = a ? a[0] : 1e6;
          V4.az = a ? a[2] : 1e6;
          V4.bx = b ? b[0] : 1e6;
          V4.bz = b ? b[2] : 1e6;
          mat.sync();
        }
      };
      app.extras.add(T2);
    }
    const rm = g.remove.bind(g);
    g.remove = () => {
      g.gone = true;
      rm();
    };
    return g;
  },
  // 'rain', 'storm', 'snow' or 'clear'. Rain makes things wet and shiny, with puddles. { power, sound: false, wet }
  weather(kind = "clear", o = {}) {
    this.sky_?.remove();
    this.sky_ = null;
    const W = this.world, app = this, k = o.power ?? 1, rain = kind === "rain" || kind === "storm", snow = kind === "snow", S3 = { goal: rain ? o.wet ?? clamp(0.55 + k * 0.35) : 0, bolt: 0, next: 3 + R() * 5, light: W.env.light, back: W.env.background };
    const over = {
      get world() {
        const c = W.camera, f = norm([c.target[0] - c.eye[0], 0, c.target[2] - c.eye[2]]);
        return [c.eye[0] + f[0] * 9, c.eye[1] + (snow ? 6 : 9), c.eye[2] + f[2] * 9];
      }
    };
    if (rain || snow)
      S3.drops = this.emitter(
        snow ? {
          count: 1,
          life: [5, 8],
          speed: [0.6, 1.4],
          size: [0.07, 0.07],
          gravity: 0.1,
          drag: 0.3,
          color: ["#ffffff", "#ffffffdd"],
          kind: "dot",
          radius: 14,
          down: true,
          spread: 0.4
        } : "rain",
        over,
        { rate: (snow ? 160 : 620) * k }
      );
    if (rain && o.sound !== false && !o.quiet) S3.noise = this.sound.hiss({ volume: 0.16 * k, low: 900 });
    S3.tick = (dt) => {
      W.wet += clamp(S3.goal - W.wet, -dt * 0.06, dt * 0.1);
      if (rain && dt) {
        S3.t = (S3.t || 0) + dt * 26 * k;
        while (S3.t > 1) {
          S3.t--;
          const p = over.world, x = p[0] + (R() - 0.5) * 18, z = p[2] + (R() - 0.5) * 18, h = W.raycast([x, p[1] + 20, z], [0, -1, 0], 80);
          if (h)
            app.burst({ count: 1, life: [0.2, 0.3], speed: [0, 0], size: [0.02, 0.22], color: ["#dcecf8aa", "#dcecf800"], kind: "ring" }, [
              h.point[0],
              h.point[1] + 0.03,
              h.point[2]
            ]);
        }
      }
      if (kind === "storm") {
        S3.next -= dt;
        if (S3.next <= 0) {
          S3.next = 5 + R() * 9;
          S3.bolt = 1;
          app.after(0.5 + R() * 2, () => {
            if (o.sound !== false)
              app.sound.make({ wave: "noise", from: 160, to: 30, time: 2.6, volume: 0.8 }).play({ rate: 0.6 + R() * 0.4 });
          });
        }
        if (S3.bolt > 0) {
          S3.bolt = Math.max(0, S3.bolt - dt * 3.2);
          const f = S3.bolt > 0.75 || S3.bolt < 0.5 && S3.bolt > 0.3 ? S3.bolt : 0;
          W.env.light = S3.light * (1 + f * 2.4);
          W.env.background = S3.back * (1 + f * 2);
        }
      }
      if (!rain && !snow && W.wet <= 0) app.extras.delete(S3);
    };
    S3.remove = () => {
      S3.drops?.remove();
      S3.noise?.stop();
      W.env.light = S3.light;
      W.env.background = S3.back;
      app.extras.delete(S3);
    };
    this.extras.add(S3);
    this.sky_ = S3;
    return this;
  },
  // Lines round things you picked with thing.outline = true
  outlines(o = {}) {
    if (o.color) this.world.lineColor = linear(o.color);
    if (o.width) this.world.lineWidth = o.width;
    this.wake();
    return this;
  },
  // A glowing or solid ribbon behind something that moves. { color, end, width, time, at: [x, y, z] on the thing }
  trail(thing, o = {}) {
    const W = this.world, app = this, pts = [], c0 = color(o.color || "#8fe3ff"), c1 = color(o.end || o.color || "#8fe3ff"), time = o.time ?? 0.5, wide = o.width ?? 0.12, T2 = {
      on: true,
      tick() {
        if (T2.on && !thing.gone) {
          let p = spotOf(thing);
          if (o.at) {
            const v = quat.rotate(thing.q, o.at);
            p = [p[0] + v[0], p[1] + v[1], p[2] + v[2]];
          }
          const l = pts[0];
          if (!l || Math.hypot(p[0] - l.p[0], p[1] - l.p[1], p[2] - l.p[2]) > (o.step ?? 0.06)) pts.unshift({ p: [...p], t: app.time });
          else l.t = app.time;
        } else if (!pts.length && thing.gone) app.extras.delete(T2);
        while (pts.length && app.time - pts[pts.length - 1].t > time) pts.pop();
        const C = W.camera, f = norm([C.target[0] - C.eye[0], C.target[1] - C.eye[1], C.target[2] - C.eye[2]]), H = app.height / (2 * Math.tan(C.fov * Math.PI / 360));
        for (let i = 0; i < pts.length - 1; i++) {
          const a = pts[i], b = pts[i + 1], k = clamp((app.time - a.t) / time), z = (a.p[0] - C.eye[0]) * f[0] + (a.p[1] - C.eye[1]) * f[1] + (a.p[2] - C.eye[2]) * f[2];
          if (z < 0.2) continue;
          const w = wide * (1 - k) * H / z;
          if (w > 0.3) W.line(a.p, b.p, pack8([lerp(c0[0], c1[0], k), lerp(c0[1], c1[1], k), lerp(c0[2], c1[2], k), c0[3] * (1 - k)]), w);
        }
        if (pts.length) app.wake();
      },
      clear() {
        pts.length = 0;
      },
      remove() {
        app.extras.delete(T2);
      }
    };
    this.extras.add(T2);
    return T2;
  },
  // A flat mark on a surface: bullet holes, footprints, blob shadows. hit: what app.raycast gives, or { point, normal }. { map, color, size, time, turn }
  mark(hit, o = {}) {
    const N2 = hit.normal || [0, 1, 0], p = hit.point || spotOf(hit), M = this.marks ||= [], q = quat.mul(quat.from(N2, 1), quat.axis([0, 1, 0], o.turn ?? R() * 6.283)), s = arr(o.size ?? 0.3), t = this.plane({
      map: o.map || this.dot,
      color: o.color || "#101014",
      see: true,
      rough: o.rough ?? 0.9,
      unlit: o.unlit,
      shadow: false,
      size: [s[0], 1, s[1] ?? s[0]],
      at: [p[0] + N2[0] * 0.012, p[1] + N2[1] * 0.012, p[2] + N2[2] * 0.012]
    });
    t.q = q;
    t.still = false;
    M.push(t);
    while (M.length > (o.most ?? 200)) M.shift().remove();
    if (o.time)
      this.after(o.time, () => {
        if (!t.gone)
          this.tween(t, { alpha: 0 }, 0.6).then(() => {
            t.remove();
            const i = M.indexOf(t);
            if (i >= 0) M.splice(i, 1);
          });
      });
    return t;
  },
  // A scanned place or thing (.splat, or .ply from splat tools). { at, scale or height, turnX... }
  async splat(src, o = {}) {
    const S3 = src?.data && src.n ? src : parseSplats(
      typeof src === "string" ? await fetch(src).then((r) => {
        if (!r.ok) throw new Error(`Tachyon: could not load ${src} (${r.status}).`);
        return r.arrayBuffer();
      }) : src
    );
    return new Splats(this, S3, o);
  }
};

// src/gltf.js
var SIZE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16, MAT3: 9, MAT2: 4 };
var TYPE = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
var DIV = { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535, 5125: 4294967295 };
var srgb = (v) => v <= 31308e-7 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055;
var trs = (t, r, s) => {
  const [x, y, z, w] = r, a = x * x, b = y * y, c = z * z;
  return [
    (1 - 2 * (b + c)) * s[0],
    2 * (x * y + z * w) * s[0],
    2 * (x * z - y * w) * s[0],
    0,
    2 * (x * y - z * w) * s[1],
    (1 - 2 * (a + c)) * s[1],
    2 * (y * z + x * w) * s[1],
    0,
    2 * (x * z + y * w) * s[2],
    2 * (y * z - x * w) * s[2],
    (1 - 2 * (a + b)) * s[2],
    0,
    t[0],
    t[1],
    t[2],
    1
  ];
};
var I4 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
var Model = class {
  constructor(o) {
    Object.assign(this, { parts: [], clips: /* @__PURE__ */ new Map(), skin: null, lo: [0, 0, 0], hi: [0, 0, 0], name: "" }, o);
  }
  get width() {
    return this.hi[0] - this.lo[0];
  }
  get height() {
    return this.hi[1] - this.lo[1];
  }
  get depth() {
    return this.hi[2] - this.lo[2];
  }
  // Give its memory back. Things made from it have to be removed first.
  free() {
    const W = this.world, T2 = /* @__PURE__ */ new Set();
    for (const p of this.parts) {
      if (p.mesh.uses) {
        console.warn(`Tachyon: "${this.name}" is still in use, so its memory can't be given back yet.`);
        return false;
      }
    }
    for (const p of this.parts) {
      W.dropMesh(p.mesh);
      for (const k of ["map", "normalMap", "roughMap", "glowMap", "aoMap"]) if (p.mat.v[k]) T2.add(p.mat.v[k]);
      W.dropMaterial(p.mat);
    }
    const kept = new Set(W.mats.filter(Boolean).flatMap((m) => [m.v.map, m.v.normalMap, m.v.roughMap, m.v.glowMap, m.v.aoMap]));
    for (const t of T2) if (!kept.has(t)) W.dropTexture(t);
    for (const c of this.clips.values()) W.freeClips.push({ at: c.at * 4, n: c.frames * c.joints * 12 });
    for (const [k, v] of this.app.assets)
      v.then?.((m) => {
        if (m === this) this.app.assets.delete(k);
      });
    this.parts = [];
    this.clips.clear();
    return true;
  }
};
var tools;
var meshTools = () => tools ||= import(meshTools.url || "./tachyon-mesh.js").then(async (m) => {
  await Promise.all([m.simplifier.ready, m.decoder.ready]);
  return m;
}).catch(() => null);
async function simplify(geo, min = 1200) {
  if (geo.lods || geo.i.length / 3 < min) return geo;
  const m = await meshTools();
  if (!m) return geo;
  const n = geo.p.length / 3, P = Float32Array.from(geo.p), I2 = Uint32Array.from(geo.i), A = new Float32Array(n * 5), N2 = geo.n || normals(P, I2);
  for (let k = 0; k < n; k++) {
    A.set([N2[k * 3], N2[k * 3 + 1], N2[k * 3 + 2], geo.uv ? geo.uv[k * 2] : 0, geo.uv ? geo.uv[k * 2 + 1] : 0], k * 5);
  }
  geo.lods = [];
  geo.lodAt = [0, 0, 0];
  let cur = I2;
  [0.45, 0.16, 0.05].forEach((f, k) => {
    try {
      const [i, e] = m.simplifier.simplifyWithAttributes(
        cur,
        P,
        3,
        A,
        5,
        [0.5, 0.5, 0.5, 0.2, 0.2],
        null,
        Math.max(36, Math.floor(I2.length * f / 3) * 3),
        0.12
      );
      if (i.length < cur.length * 0.85) {
        cur = i;
        geo.lods.push({ i });
        geo.lodAt[geo.lods.length - 1] = clamp(26e-4 / Math.max(e, 1e-4), 0.012, 0.55);
      }
    } catch {
    }
  });
  for (let k = 1; k < 3; k++) geo.lodAt[k] = Math.min(geo.lodAt[k], geo.lodAt[k - 1] * 0.6);
  if (!geo.lods.length) delete geo.lods;
  return geo;
}
async function loadGLTF(app, src, o = {}) {
  const W = app.world;
  let bin = src, base2 = "";
  if (typeof src === "string") {
    base2 = new URL(src, location.href).href;
    const r = await fetch(src);
    if (!r.ok) throw new Error(`Tachyon: could not load ${src} (${r.status}).`);
    bin = await r.arrayBuffer();
  }
  let J, chunk = null;
  const dv = new DataView(bin);
  if (dv.getUint32(0, true) === 1179937895) {
    let at = 12;
    while (at < bin.byteLength) {
      const n = dv.getUint32(at, true), t = dv.getUint32(at + 4, true);
      if (t === 1313821514) J = JSON.parse(new TextDecoder().decode(new Uint8Array(bin, at + 8, n)));
      else if (t === 5130562) chunk = new Uint8Array(bin, at + 8, n);
      at += 8 + n;
    }
  } else J = JSON.parse(new TextDecoder().decode(bin));
  for (const x of J.extensionsRequired || [])
    if (/draco|basisu/i.test(x))
      throw new Error(
        `Tachyon: this model uses ${x}, which isn't supported. Export it without Draco or KTX2 compression (meshopt compression is fine).`
      );
  const get = async (u) => {
    const r = await fetch(u.startsWith("data:") ? u : new URL(u, base2).href);
    if (!r.ok) throw new Error(`Tachyon: could not load ${u}.`);
    return new Uint8Array(await r.arrayBuffer());
  }, buffers = await Promise.all(
    (J.buffers || []).map((b) => b.uri ? get(b.uri) : b.extensions?.EXT_meshopt_compression?.fallback ? null : chunk)
  );
  const packed = (J.bufferViews || []).some((v) => v.extensions?.EXT_meshopt_compression || v.extensions?.KHR_meshopt_compression), dec = packed ? (await meshTools())?.decoder : null;
  if (packed && !dec) throw new Error("Tachyon: this model is compressed and needs tachyon-mesh.js next to the engine.");
  const views = (J.bufferViews || []).map((v) => {
    const c = v.extensions?.EXT_meshopt_compression || v.extensions?.KHR_meshopt_compression;
    if (c) {
      const out = new Uint8Array(c.count * c.byteStride), s = buffers[c.buffer];
      dec.decodeGltfBuffer(out, c.count, c.byteStride, s.subarray(c.byteOffset || 0, (c.byteOffset || 0) + c.byteLength), c.mode, c.filter);
      return out;
    }
    const b = buffers[v.buffer];
    return b.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength);
  });
  const read = (i, int) => {
    const a = J.accessors[i], n = SIZE[a.type], T2 = TYPE[a.componentType], out = new (int ? Uint32Array : Float32Array)(a.count * n), d = a.normalized ? 1 / DIV[a.componentType] : 1, pull = (view, off, count, stride, put) => {
      const v = views[view], w = T2.BYTES_PER_ELEMENT, D = new DataView(v.buffer, v.byteOffset, v.byteLength), g = { 5120: "getInt8", 5121: "getUint8", 5122: "getInt16", 5123: "getUint16", 5125: "getUint32", 5126: "getFloat32" }[a.componentType], s = stride || w * n;
      for (let k = 0; k < count; k++)
        for (let c = 0; c < n; c++) put(k, c, Math.max(D[g](off + k * s + c * w, true) * d, a.normalized ? -1 : -Infinity));
    };
    if (a.bufferView != null)
      pull(a.bufferView, a.byteOffset || 0, a.count, J.bufferViews[a.bufferView].byteStride, (k, c, v) => {
        out[k * n + c] = v;
      });
    if (a.sparse) {
      const s = a.sparse, iv = views[s.indices.bufferView], S3 = TYPE[s.indices.componentType], idx = new S3(iv.slice(s.indices.byteOffset || 0, (s.indices.byteOffset || 0) + s.count * S3.BYTES_PER_ELEMENT).buffer);
      pull(s.values.bufferView, s.values.byteOffset || 0, s.count, 0, (k, c, v) => {
        out[idx[k] * n + c] = v;
      });
    }
    return out;
  };
  const texs = /* @__PURE__ */ new Map(), tex = (t, data) => {
    if (!t) return null;
    const key = t.index + (data ? "d" : "c");
    if (!texs.has(key)) {
      const d = J.textures[t.index], im = J.images[d.source ?? d.extensions?.EXT_texture_webp?.source], s = J.samplers?.[d.sampler] || {}, T2 = W.addTexture(
        { data: new Uint8Array(data ? [128, 128, 255, 255] : [200, 200, 200, 255]), width: 1, height: 1 },
        { data, wrap: { 33071: "clamp", 33648: "mirror" }[s.wrapS] || "repeat", pixel: s.magFilter === 9728 }
      );
      texs.set(key, T2);
      jobs.push(
        (async () => {
          const bytes = im.uri ? await get(im.uri) : views[im.bufferView], file = new Blob([bytes], { type: im.mimeType || "image/png" }), open = async () => {
            const b = await fit(
              await createImageBitmap(file, { colorSpaceConversion: "none", premultiplyAlpha: "none" }),
              app.maxTexture
            );
            if (!data) mean(Object.assign(T2, { source: b }));
            T2.busy = true;
            W.setTexture(T2, b);
            T2.busy = false;
            T2.version = 1;
            app.wake();
          };
          T2.again = () => {
            if (T2.going) return;
            T2.going = true;
            open().catch((e) => console.warn("Tachyon: a picture in the model could not be read again.", e)).finally(() => {
              T2.going = false;
            });
          };
          await open();
        })().catch((e) => console.warn("Tachyon: a picture in the model failed to load.", e))
      );
    }
    return texs.get(key);
  }, jobs = [];
  const mats = (J.materials || []).map((m) => {
    const p = m.pbrMetallicRoughness || {}, x = m.extensions || {}, f = p.baseColorFactor || [1, 1, 1, 1], tr = (p.baseColorTexture || m.normalTexture || {}).extensions?.KHR_texture_transform, g = m.emissiveFactor || [0, 0, 0], glass = x.KHR_materials_transmission?.transmissionFactor || 0, gs = Math.max(...g);
    return W.addMaterial({
      color: [srgb(f[0]), srgb(f[1]), srgb(f[2]), 1],
      alpha: glass ? Math.min(f[3], 1 - glass * 0.8) : m.alphaMode === "BLEND" ? f[3] : 1,
      see: m.alphaMode === "BLEND" || glass > 0,
      cut: m.alphaMode === "MASK" ? m.alphaCutoff ?? 0.5 : 0,
      rough: p.roughnessFactor ?? 1,
      metal: p.metallicFactor ?? 1,
      map: tex(p.baseColorTexture),
      roughMap: tex(p.metallicRoughnessTexture, true),
      normalMap: tex(m.normalTexture, true),
      bump: m.normalTexture?.scale ?? 1,
      aoMap: tex(m.occlusionTexture, true),
      ao: m.occlusionTexture?.strength ?? 1,
      glow: gs > 0 ? g.map(srgb) : null,
      glowMap: tex(m.emissiveTexture),
      glowPower: x.KHR_materials_emissive_strength?.emissiveStrength ?? 1,
      sides: m.doubleSided ? 2 : 1,
      unlit: !!x.KHR_materials_unlit,
      coat: x.KHR_materials_clearcoat?.clearcoatFactor || 0,
      coatRough: x.KHR_materials_clearcoat?.clearcoatRoughnessFactor || 0,
      tile: tr?.scale || [1, 1],
      offset: tr?.offset || [0, 0]
    });
  });
  let plain;
  const matOf = (i) => mats[i] || (plain ||= W.addMaterial({ rough: 0.8 }));
  const N2 = (J.nodes || []).map((n) => {
    let t = n.translation || [0, 0, 0], r = n.rotation || [0, 0, 0, 1], s = n.scale || [1, 1, 1];
    if (n.matrix) {
      const m = n.matrix, l = [0, 4, 8].map((k) => Math.hypot(m[k], m[k + 1], m[k + 2]));
      if (m[0] * (m[5] * m[10] - m[6] * m[9]) - m[4] * (m[1] * m[10] - m[2] * m[9]) + m[8] * (m[1] * m[6] - m[2] * m[5]) < 0) l[0] = -l[0];
      t = [m[12], m[13], m[14]];
      s = l;
      r = quat.fromAxes(...[0, 4, 8].map((k, i) => [m[k] / l[i], m[k + 1] / l[i], m[k + 2] / l[i]]));
    }
    return { t, r, s, up: -1, n };
  });
  N2.forEach(
    (n, i) => (n.n.children || []).forEach((c) => {
      N2[c].up = i;
    })
  );
  const order = [], seen = /* @__PURE__ */ new Set(), visit = (i) => {
    order.push(i);
    seen.add(i);
    (N2[i].n.children || []).forEach(visit);
  };
  ((J.scenes || [])[J.scene || 0]?.nodes || N2.map((_, i) => i).filter((i) => N2[i].up < 0)).forEach(visit);
  const pose = (T2, R2, S3) => {
    const G = [];
    for (const i of order) {
      const L = trs(T2[i] || N2[i].t, R2[i] || N2[i].r, S3[i] || N2[i].s);
      G[i] = N2[i].up >= 0 && G[N2[i].up] ? mul4(new Float64Array(16), G[N2[i].up], L) : L;
    }
    return G;
  }, rest = pose([], [], []);
  const animated = !!(J.animations?.length || J.skins?.length) && o.still !== true, joints = [], jointOf = /* @__PURE__ */ new Map(), joint = (node, ibm, key) => {
    if (!jointOf.has(key)) {
      jointOf.set(key, joints.length);
      joints.push({ node, ibm });
    }
    return jointOf.get(key);
  };
  const moving = /* @__PURE__ */ new Set();
  if (animated) {
    for (const a of J.animations || []) for (const c of a.channels) moving.add(c.target.node);
  }
  const lead = (i) => {
    let r = -1;
    for (let k = i; k >= 0; k = N2[k].up)
      if (moving.has(k)) {
        r = i;
        break;
      }
    return r;
  };
  const buckets = /* @__PURE__ */ new Map(), lo = [1e30, 1e30, 1e30], hi = [-1e30, -1e30, -1e30];
  for (const i of order) {
    const nd = N2[i].n;
    if (nd.mesh == null) continue;
    const sk = animated && nd.skin != null ? J.skins[nd.skin] : null, G = rest[i];
    let map = null, still = 0;
    if (sk) {
      const ib = sk.inverseBindMatrices != null ? read(sk.inverseBindMatrices) : null;
      map = sk.joints.map((j, k) => joint(j, ib ? Array.from(ib.subarray(k * 16, k * 16 + 16)) : I4, nd.skin + ":" + k));
    } else if (animated) {
      const q = lead(i);
      still = q >= 0 ? joint(i, I4, "n" + i) : joint(-1, I4, "root");
      if (q < 0) map = null;
    }
    for (const pr of J.meshes[nd.mesh].primitives) {
      if ((pr.mode ?? 4) !== 4) continue;
      const A = pr.attributes, p = read(A.POSITION), idx = pr.indices != null ? read(pr.indices, true) : Uint32Array.from({ length: p.length / 3 }, (_, k) => k), nr = A.NORMAL != null ? read(A.NORMAL) : normals(p, idx), uv = A.TEXCOORD_0 != null ? read(A.TEXCOORD_0) : null, col = A.COLOR_0 != null ? read(A.COLOR_0) : null, cn = col ? SIZE[J.accessors[A.COLOR_0].type] : 0, jj = map && A.JOINTS_0 != null ? read(A.JOINTS_0, true) : null, ww = map && A.WEIGHTS_0 != null ? read(A.WEIGHTS_0) : null, n = p.length / 3, bake = !animated || !sk && lead(i) < 0;
      if (bake) {
        const M = G, Q = invert4(M);
        for (let k = 0; k < n; k++) {
          const [x, y, z] = [p[k * 3], p[k * 3 + 1], p[k * 3 + 2]], [a, b, c] = [nr[k * 3], nr[k * 3 + 1], nr[k * 3 + 2]];
          p[k * 3] = M[0] * x + M[4] * y + M[8] * z + M[12];
          p[k * 3 + 1] = M[1] * x + M[5] * y + M[9] * z + M[13];
          p[k * 3 + 2] = M[2] * x + M[6] * y + M[10] * z + M[14];
          const u = Q[0] * a + Q[1] * b + Q[2] * c, v = Q[4] * a + Q[5] * b + Q[6] * c, w = Q[8] * a + Q[9] * b + Q[10] * c, l = Math.hypot(u, v, w) || 1;
          nr[k * 3] = u / l;
          nr[k * 3 + 1] = v / l;
          nr[k * 3 + 2] = w / l;
        }
        if (M[0] * (M[5] * M[10] - M[6] * M[9]) - M[4] * (M[1] * M[10] - M[2] * M[9]) + M[8] * (M[1] * M[6] - M[2] * M[5]) < 0)
          for (let k = 0; k < idx.length; k += 3) {
            const t = idx[k];
            idx[k] = idx[k + 1];
            idx[k + 1] = t;
          }
      }
      let B = buckets.get(pr.material ?? -1);
      if (!B) buckets.set(pr.material ?? -1, B = { p: [], n: [], uv: [], c: [], j: [], w: [], i: [], v: 0, col: false });
      B.p.push(p);
      B.n.push(nr);
      B.uv.push(uv || new Float32Array(n * 2));
      if (col) B.col = true;
      const C = new Float32Array(n * 4).fill(1);
      if (col) for (let k = 0; k < n; k++) for (let c = 0; c < cn; c++) C[k * 4 + c] = col[k * cn + c];
      B.c.push(C);
      (pr.targets || []).forEach((t, q) => {
        if (t.POSITION == null) return;
        const D = read(t.POSITION), nm = J.meshes[nd.mesh].extras?.targetNames?.[q] || "shape " + (q + 1), I2 = [], V4 = [];
        for (let k = 0; k < n; k++) {
          let x = D[k * 3], y = D[k * 3 + 1], z = D[k * 3 + 2];
          if (Math.abs(x) + Math.abs(y) + Math.abs(z) < 1e-6) continue;
          if (bake) [x, y, z] = [G[0] * x + G[4] * y + G[8] * z, G[1] * x + G[5] * y + G[9] * z, G[2] * x + G[6] * y + G[10] * z];
          I2.push(k + B.v);
          V4.push(x, y, z);
        }
        const T2 = (B.t ||= /* @__PURE__ */ new Map()).get(nm) || { name: nm, i: [], d: [] };
        T2.i.push(...I2);
        T2.d.push(...V4);
        B.t.set(nm, T2);
      });
      if (animated) {
        const jo = new Uint16Array(n * 4), we = new Float32Array(n * 4);
        for (let k = 0; k < n; k++) {
          if (jj) {
            let s = 0;
            for (let c = 0; c < 4; c++) {
              jo[k * 4 + c] = map[jj[k * 4 + c]] ?? 0;
              we[k * 4 + c] = ww[k * 4 + c];
              s += we[k * 4 + c];
            }
            if (s > 0) for (let c = 0; c < 4; c++) we[k * 4 + c] /= s;
            else we[k * 4] = 1;
          } else {
            jo[k * 4] = still;
            we[k * 4] = 1;
          }
        }
        B.j.push(jo);
        B.w.push(we);
      }
      B.i.push(idx.map((x) => x + B.v));
      B.v += n;
    }
  }
  const flat = (l, T2) => {
    const o2 = new T2(l.reduce((a, x) => a + x.length, 0));
    let k = 0;
    for (const x of l) {
      o2.set(x, k);
      k += x.length;
    }
    return o2;
  };
  const JN = joints.length;
  if (JN > 256) console.warn(`Tachyon: this model has ${JN} moving parts; only 256 are supported, so some may look wrong.`);
  const skinM = (G) => {
    const d = new Float32Array(JN * 12), M = new Float64Array(16);
    joints.forEach((j, k) => {
      const m = j.node < 0 ? I4 : mul4(M, G[j.node], j.ibm);
      for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) d[k * 12 + r * 4 + c] = m[c * 4 + r];
    });
    return d;
  };
  const clips = /* @__PURE__ */ new Map();
  let skin = null, restM = null, radius = 0, center = null;
  if (animated && JN) {
    restM = skinM(rest);
    clips.set("rest", { name: "rest", at: W.addClip(restM), frames: 1, fps: 1, joints: JN, duration: 0 });
    const far = [];
    for (const [ai, a] of (J.animations || []).entries()) {
      const ch = a.channels.filter((c) => c.target.node != null && c.target.path !== "weights").map((c) => {
        const s = a.samplers[c.sampler];
        return {
          node: c.target.node,
          path: c.target.path,
          t: read(s.input),
          v: read(s.output),
          mode: s.interpolation || "LINEAR",
          n: c.target.path === "rotation" ? 4 : 3,
          k: 0
        };
      }), end = Math.max(...ch.map((c) => c.t[c.t.length - 1]), 1e-3), fps = Math.min(30, Math.max(12, o.fps || 30)), frames = Math.max(2, Math.round(end * fps) + 1), data = new Float32Array(frames * JN * 12);
      for (let f = 0; f < frames; f++) {
        const time = f / (frames - 1) * end, T2 = [], R2 = [], S3 = [];
        for (const c of ch) {
          const t = c.t, L = t.length;
          while (c.k < L - 2 && t[c.k + 1] <= time) c.k++;
          const k0 = c.k, k1 = Math.min(k0 + 1, L - 1), dt = t[k1] - t[k0], u = dt > 0 ? clamp((time - t[k0]) / dt) : 0, n = c.n;
          let v;
          if (c.mode === "CUBICSPLINE") {
            const at = (k, w) => Array.from(c.v.subarray((k * 3 + w) * n, (k * 3 + w) * n + n)), p0 = at(k0, 1), m0 = at(k0, 2), p1 = at(k1, 1), m1 = at(k1, 0), u2 = u * u, u3 = u2 * u;
            v = p0.map(
              (_, i) => (2 * u3 - 3 * u2 + 1) * p0[i] + (u3 - 2 * u2 + u) * dt * m0[i] + (3 * u2 - 2 * u3) * p1[i] + (u3 - u2) * dt * m1[i]
            );
            if (n === 4) v = quat.normalize(v);
          } else {
            const A = Array.from(c.v.subarray(k0 * n, k0 * n + n)), B = Array.from(c.v.subarray(k1 * n, k1 * n + n));
            v = c.mode === "STEP" ? A : n === 4 ? quat.slerp(A, B, u) : A.map((x, i) => x + (B[i] - x) * u);
          }
          (c.path === "translation" ? T2 : c.path === "rotation" ? R2 : S3)[c.node] = v;
        }
        const G = pose(T2, R2, S3);
        data.set(skinM(G), f * JN * 12);
        if (f % 3 === 0) {
          for (const j of joints) if (j.node >= 0) far.push([G[j.node][12], G[j.node][13], G[j.node][14]]);
        }
      }
      let nm = a.name || "clip " + ai;
      while (clips.has(nm)) nm += "+";
      clips.set(nm, { name: nm, at: W.addClip(data), frames, fps: (frames - 1) / end, joints: JN, duration: end });
    }
    skin = {
      joints: JN,
      names: joints.map((j) => j.node < 0 ? "root" : J.nodes[j.node].name || "bone " + j.node),
      bind: joints.map((j) => {
        const m = invert4(j.ibm);
        return [m[0], m[4], m[8], m[12], m[1], m[5], m[9], m[13], m[2], m[6], m[10], m[14]];
      })
    };
    skin.far = far;
    const seat = new Map(joints.map((j, k) => [j.node, k]).reverse());
    skin.up = joints.map((j) => {
      for (let n = j.node < 0 ? -1 : N2[j.node].up; n >= 0; n = N2[n].up) if (seat.has(n)) return seat.get(n);
      return -1;
    });
  }
  const parts = [], geos = [];
  for (const [mi, B] of buckets) {
    const g = { p: flat(B.p, Float32Array), n: flat(B.n, Float32Array), uv: flat(B.uv, Float32Array), i: flat(B.i, Uint32Array) };
    if (B.col) g.c = flat(B.c, Float32Array);
    if (animated && JN) {
      g.j = flat(B.j, Uint16Array);
      g.w = flat(B.w, Float32Array);
    }
    const n = g.p.length / 3;
    let reach = 0;
    for (let k = 0; k < n; k++) {
      let [x, y, z] = [g.p[k * 3], g.p[k * 3 + 1], g.p[k * 3 + 2]];
      if (g.j) {
        const r = [0, 0, 0];
        for (let c = 0; c < 4; c++) {
          const w = g.w[k * 4 + c], q = g.j[k * 4 + c] * 12;
          if (w)
            for (let e = 0; e < 3; e++)
              r[e] += w * (restM[q + e * 4] * x + restM[q + e * 4 + 1] * y + restM[q + e * 4 + 2] * z + restM[q + e * 4 + 3]);
        }
        [x, y, z] = r;
        const jn = joints[g.j[k * 4]].node;
        if (jn >= 0) reach = Math.max(reach, Math.hypot(x - rest[jn][12], y - rest[jn][13], z - rest[jn][14]));
      }
      if (x < lo[0]) lo[0] = x;
      if (y < lo[1]) lo[1] = y;
      if (z < lo[2]) lo[2] = z;
      if (x > hi[0]) hi[0] = x;
      if (y > hi[1]) hi[1] = y;
      if (z > hi[2]) hi[2] = z;
    }
    g.reach = reach;
    if (B.t) g.morphs = [...B.t.values()];
    g.name = (typeof src === "string" ? src.split("/").pop() : "model") + ":" + mi;
    geos.push([g, matOf(mi)]);
  }
  center = [0, 1, 2].map((k) => (lo[k] + hi[k]) / 2);
  radius = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2;
  for (const [g] of geos)
    if (g.j) {
      let r = radius;
      for (const f of skin.far) r = Math.max(r, Math.hypot(f[0] - center[0], f[1] - center[1], f[2] - center[2]) + g.reach);
      g.center = center;
      g.radius = r;
    }
  for (const [g, m] of geos) {
    if (o.lod !== false) await simplify(g);
    const mesh = W.addMesh(g);
    if (g.morphs) mesh.morphs = g.morphs.map((m2) => ({ name: m2.name, i: Uint32Array.from(m2.i), d: Float32Array.from(m2.d) }));
    if (g.j) {
      mesh.lo = [...lo];
      mesh.hi = [...hi];
    }
    parts.push({ mesh, mat: m });
  }
  await Promise.all(jobs);
  return new Model({
    parts,
    clips,
    skin,
    lo,
    hi,
    name: typeof src === "string" ? src.split("/").pop().replace(/\.\w+$/, "") : "model",
    world: W,
    app
  });
}
async function fit(bmp, max = 4096) {
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  if (k === 1) return bmp;
  const b = await createImageBitmap(bmp, {
    resizeWidth: Math.round(bmp.width * k),
    resizeHeight: Math.round(bmp.height * k),
    resizeQuality: "high",
    premultiplyAlpha: "none"
  });
  bmp.close?.();
  return b;
}
function parseHDR(buf, maxW = 2048) {
  const d = new Uint8Array(buf);
  let p = 0, line = "";
  const next = () => {
    line = "";
    while (d[p] !== 10) line += String.fromCharCode(d[p++]);
    p++;
    return line;
  };
  while (next() !== "") if (p > 4e3) throw new Error("Tachyon: that is not a Radiance .hdr picture.");
  const m = /-Y (\d+) \+X (\d+)/.exec(next());
  if (!m) throw new Error("Tachyon: unusual .hdr layout.");
  const h = +m[1], w = +m[2], step = Math.max(1, Math.ceil(w / maxW)), W = Math.floor(w / step), H = Math.floor(h / step), out = new Uint16Array(W * H * 4), row = new Uint8Array(w * 4), f = new Float32Array(1), u = new Uint32Array(f.buffer), half2 = (v) => {
    if (v <= 0) return 0;
    f[0] = Math.min(v, 65e3);
    const x = u[0], e = (x >> 23 & 255) - 112;
    return e <= 0 ? 0 : e << 10 | x >> 13 & 1023;
  };
  for (let y = 0; y < h; y++) {
    if (d[p] === 2 && d[p + 1] === 2 && (d[p + 2] << 8 | d[p + 3]) === w) {
      p += 4;
      for (let c = 0; c < 4; c++)
        for (let x = 0; x < w; ) {
          let n = d[p++];
          if (n > 128) {
            const v = d[p++];
            n -= 128;
            while (n--) row[x++ * 4 + c] = v;
          } else while (n--) row[x++ * 4 + c] = d[p++];
        }
    } else {
      for (let x = 0; x < w * 4; x++) row[x] = d[p++];
    }
    if (y % step || y / step >= H) continue;
    const Y = y / step;
    for (let X = 0; X < W; X++) {
      const k = X * step * 4, s = row[k + 3] ? 2 ** (row[k + 3] - 136) : 0, q = (Y * W + X) * 4;
      out[q] = half2(row[k] * s);
      out[q + 1] = half2(row[k + 1] * s);
      out[q + 2] = half2(row[k + 2] * s);
      out[q + 3] = 15360;
    }
  }
  return { width: W, height: H, half: out };
}

// src/physics.js
var STEP = 1 / 60;
var V3 = (x, y, z) => ({ x, y, z });
async function loadPhysics(app, o = {}) {
  const flat = !!o.flat, name = flat ? "rapier2d" : "rapier3d", tries = [].concat(
    o.url || [new URL(`./${name}.js`, app.base).href, `https://cdn.jsdelivr.net/npm/@dimforge/${name}-compat@0.21.0/dist/rapier.mjs`]
  );
  let R2, err;
  for (const u of tries)
    try {
      R2 = await import(u);
      break;
    } catch (e) {
      err = e;
    }
  if (!R2) throw new Error(`Tachyon: physics could not load. Put ${name}.js next to the engine. (${err?.message})`);
  R2 = R2.World ? R2 : R2.default;
  await R2.init({}).catch(() => R2.init());
  return new Physics(app, R2, flat, o);
}
var Physics = class {
  constructor(app, R2, flat, o) {
    this.app = app;
    this.R = R2;
    this.flat = flat;
    this.unit = flat ? o.unit || 50 : 1;
    const g = o.gravity ?? (flat ? 20 : -14), G = Array.isArray(g) ? g : [0, g, 0];
    this.world = new R2.World(flat ? { x: G[0], y: G[1] } : V3(...G));
    this.world.timestep = STEP;
    this.events = new R2.EventQueue(true);
    this.of = /* @__PURE__ */ new Map();
    this.bodies = /* @__PURE__ */ new Set();
    this.acc = 0;
    this.walkers = /* @__PURE__ */ new Set();
    this.cars = /* @__PURE__ */ new Set();
    this.steps = [];
    this.speed = 1;
    this.time = 0;
  }
  get gravity() {
    const g = this.world.gravity;
    return [g.x, g.y, g.z || 0];
  }
  set gravity(g) {
    const a = Array.isArray(g) ? g : [0, g, 0];
    this.world.gravity = this.flat ? { x: a[0], y: a[1] } : V3(...a);
    for (const b of this.bodies) b.rb.wakeUp();
  }
  // o: 'fixed' | 'moving' | true | { type, shape, mass, bounce, friction, drag, spinDrag, gravity, sensor, fast, upright, lock, group, hits }
  add(t, o = true) {
    if (typeof o === "string") o = { type: o };
    else if (o === true) o = {};
    const R2 = this.R, type = o.type || "dynamic", D = R2.RigidBodyDesc, d = type === "fixed" ? D.fixed() : type === "moving" ? D.kinematicPositionBased() : D.dynamic(), U = this.unit;
    t.b?.remove();
    if (t.up) t.detach();
    if (this.flat) d.setTranslation(t.x / U, t.y / U).setRotation(t.angle || 0);
    else {
      const q = t.q;
      d.setTranslation(t.x, t.y, t.z).setRotation({ x: q[0], y: q[1], z: q[2], w: q[3] });
    }
    d.setLinearDamping(o.drag || 0).setAngularDamping(o.spinDrag ?? (this.flat ? 0 : 0.05)).setGravityScale(o.gravity ?? 1).setCcdEnabled(!!o.fast);
    if (o.upright) this.flat ? d.lockRotations() : d.enabledRotations(false, o.upright !== "fully", false);
    if (o.lock && !this.flat) d.enabledTranslations(!o.lock.includes("x"), !o.lock.includes("y"), !o.lock.includes("z"));
    if (o.flat && !this.flat)
      d.enabledTranslations(!o.lock?.includes("x"), !o.lock?.includes("y"), false).enabledRotations(false, false, !o.upright);
    const rb = this.world.createRigidBody(d), b = new Body(this, t, rb, type, o);
    for (const c of [].concat(this.shape(t, o, type))) {
      if (!c) continue;
      c.setFriction(o.friction ?? 0.7).setRestitution(o.bounce ?? 0).setSensor(!!o.sensor).setActiveEvents(R2.ActiveEvents.COLLISION_EVENTS);
      if (o.bounce > 0.3) c.setRestitutionCombineRule(R2.CoefficientCombineRule.Max);
      if (o.group !== void 0 || o.hits !== void 0)
        c.setCollisionGroups(
          (1 << (o.group ?? 0) << 16 | (o.hits === void 0 ? 65535 : [].concat(o.hits).reduce((a, g) => a | 1 << g, 0))) >>> 0
        );
      if (o.mass && type === "dynamic") c.setMass(o.mass);
      if (type !== "dynamic" || o.sensor) c.setActiveCollisionTypes(R2.ActiveCollisionTypes.ALL);
      const col = this.world.createCollider(c, rb);
      this.of.set(col.handle, b);
      b.cols.push(col);
    }
    t.b = b;
    this.bodies.add(b);
    b.save();
    b.save();
    return b;
  }
  // More solid parts for a body that is already there: a thing that moves along with it, like a child. as: who hears hit and leave for this part
  attach(b, t, o = {}, as) {
    const R2 = this.R, B = b.t, iq = quat.inverse(B.q), w = t.world, W = B.world, f = t.W.xf, k = t.k, Q = f[k + 7] > 1.5 ? [0, Math.sin(f[k + 5] / 2), 0, Math.cos(f[k + 5] / 2)] : [f[k + 4], f[k + 5], f[k + 6], f[k + 7]], p = quat.rotate(iq, [w[0] - W[0], w[1] - W[1], w[2] - W[2]]), q = quat.mul(iq, Q), was = t.l, scale = f[k + 3];
    t.l = null;
    let list;
    try {
      list = [].concat(this.shape(t, o, b.type));
    } finally {
      t.l = was;
    }
    for (const c of list) {
      if (!c) continue;
      const d = quat.rotate(q, [c.translation.x, c.translation.y, c.translation.z]), r = quat.mul(q, [c.rotation.x, c.rotation.y, c.rotation.z, c.rotation.w]);
      c.setTranslation(p[0] + d[0], p[1] + d[1], p[2] + d[2]).setRotation({ x: r[0], y: r[1], z: r[2], w: r[3] }).setFriction(o.friction ?? 0.7).setRestitution(o.bounce ?? 0).setSensor(!!o.sensor).setActiveEvents(R2.ActiveEvents.COLLISION_EVENTS);
      if (o.mass && b.type === "dynamic") c.setMass(o.mass);
      if (b.type !== "dynamic" || o.sensor) c.setActiveCollisionTypes(R2.ActiveCollisionTypes.ALL);
      const col = this.world.createCollider(c, b.rb);
      this.of.set(
        col.handle,
        as ? {
          t: as,
          get pre() {
            return b.pre;
          },
          cols: b.cols,
          rb: b.rb,
          type: b.type,
          o
        } : b
      );
      b.cols.push(col);
    }
    return b;
  }
  shape(t, o, type) {
    const R2 = this.R, C = R2.ColliderDesc, U = this.unit;
    if (this.flat) {
      const v = t.v, s2 = (v.scale || 1) / U, w = (o.w || v.w || t.bounds[0]) * s2 / 2, h = (o.h || v.h || t.bounds[1]) * s2 / 2, k2 = o.shape || (v.radius && v.radius >= Math.min(v.w, v.h) / 2 - 0.5 && Math.abs(v.w - v.h) < 1 ? "circle" : "box");
      return k2 === "circle" || k2 === "sphere" ? C.ball(o.radius ? o.radius / U : Math.min(w, h)) : k2 === "capsule" ? C.capsule(Math.max(0.01, h - w), w) : Array.isArray(k2) ? C.convexHull(Float32Array.from(k2, (x) => x * s2)) : v.radius ? C.roundCuboid(Math.max(0.01, w - v.radius * s2), Math.max(0.01, h - v.radius * s2), v.radius * s2) : C.cuboid(w, h);
    }
    const s = t.scale, z = t.size.map((v) => Math.abs(v) * s), k = o.shape || t.kind || (t.items.length ? "model" : "none"), big = Math.max(z[0], z[2]);
    if (o.size && k !== "model") {
      const q = Array.isArray(o.size) ? o.size : [o.size, o.size, o.size];
      z[0] = q[0];
      z[1] = q[1];
      z[2] = q[2];
    }
    switch (k) {
      case "none":
        return [];
      case "box":
        return t.round ? C.roundCuboid(...z.map((v) => Math.max(5e-3, v / 2 - t.round * Math.min(...z))), t.round * Math.min(...z)) : C.cuboid(z[0] / 2, z[1] / 2, z[2] / 2);
      case "sphere":
        return C.ball(o.radius || Math.max(...z) / 2);
      case "cylinder":
        return C.cylinder(z[1] / 2, big / 2);
      case "cone":
        return C.cone(z[1] / 2, big / 2);
      case "capsule": {
        const r = o.radius || big / 2, h = o.height || z[1] * (t.tall || 1);
        return C.capsule(Math.max(0.01, h / 2 - r), r).setTranslation(0, o.up || 0, 0);
      }
      case "plane":
        return C.cuboid(z[0] / 2, 0.05, z[2] / 2).setTranslation(0, -0.05, 0);
      default: {
        const W = this.app.world, out = [];
        if (k === "fit" || t.anim) {
          const m = t.model, L = m ? m.lo : W.itemMesh[t.items[0]].lo, H = m ? m.hi : W.itemMesh[t.items[0]].hi;
          return C.cuboid(...[0, 1, 2].map((i) => Math.max(0.01, (H[i] - L[i]) / 2 * z[i]))).setTranslation(
            ...[0, 1, 2].map((i) => (H[i] + L[i]) / 2 * z[i])
          );
        }
        const P = [], I2 = [];
        for (const i of t.items) {
          const m = W.itemMesh[i], l = m.lods[0], b = P.length / 3;
          for (let v = 0; v < m.p.length; v += 3) P.push(m.p[v] * z[0], m.p[v + 1] * z[1], m.p[v + 2] * z[2]);
          for (let v = 0; v < l.count; v++) I2.push(m.i[l.first + v] + b);
        }
        const F = Float32Array.from(P), Q = Uint32Array.from(I2);
        if (type === "fixed" || type === "moving" && k !== "hull") return C.trimesh(F, Q, R2.TriMeshFlags?.FIX_INTERNAL_EDGES);
        if (k === "pieces" && C.convexDecomposition) return C.convexDecomposition(F, Q);
        return C.convexHull(F) || C.ball(0.5);
      }
    }
  }
  update(dt) {
    this.acc += Math.min(dt, 0.1) * this.speed;
    let n = 0;
    while (this.acc >= STEP && n++ < 6) {
      this.acc -= STEP;
      this.step();
    }
    if (n > 5) this.acc = 0;
    const a = this.acc / STEP;
    for (const b of this.bodies) if (b.type === "dynamic" || b.type === "moving") b.show(a);
  }
  step() {
    for (const b of this.bodies) if (b.moved) b.follow();
    for (const f of this.app.fixedCalls) f(STEP);
    for (const c of this.cars) c.step();
    for (const w of this.walkers) w.step(STEP);
    this.world.step(this.events);
    this.time += STEP;
    for (const b of this.bodies) if (b.type !== "fixed") b.save();
    this.events.drainCollisionEvents((h1, h2, on) => {
      const a = this.of.get(h1), b = this.of.get(h2);
      if (!a || !b) return;
      const x = a.pre, y = b.pre, speed = Math.hypot((x.x || 0) - (y.x || 0), (x.y || 0) - (y.y || 0), (x.z || 0) - (y.z || 0)) * this.unit, name = on ? "hit" : "leave";
      if (!a.t.gone) a.t.fire?.(name, b.t, speed), a.t.events?.[name];
      if (!b.t.gone) b.t.fire?.(name, a.t, speed);
    });
  }
  ray(from, dir, max = 100, ignore) {
    const R2 = this.R, U = this.unit, l = Math.hypot(dir[0], dir[1], dir[2] || 0) || 1, D = dir.map((v) => v / l), r = this.flat ? new R2.Ray({ x: from[0] / U, y: from[1] / U }, { x: D[0], y: D[1] }) : new R2.Ray(V3(...from), V3(...D)), h = this.world.castRayAndGetNormal(r, max / U, true, void 0, void 0, void 0, ignore?.b?.rb);
    if (!h) return null;
    const d = (h.timeOfImpact ?? h.toi) * U;
    return {
      thing: this.of.get(h.collider.handle)?.t,
      distance: d,
      point: from.map((v, i) => v + D[i] * d),
      normal: [h.normal.x, h.normal.y, h.normal.z || 0]
    };
  }
  near(p, radius) {
    const out = /* @__PURE__ */ new Set(), R2 = this.R, U = this.unit;
    this.world.intersectionsWithShape(
      this.flat ? { x: p[0] / U, y: p[1] / U } : V3(...p),
      this.flat ? 0 : { x: 0, y: 0, z: 0, w: 1 },
      new R2.Ball(radius / U),
      (c) => {
        const b = this.of.get(c.handle);
        if (b) out.add(b.t);
        return true;
      }
    );
    return [...out];
  }
  blast(p, radius, power) {
    for (const t of this.near(p, radius)) {
      if (t.b.type !== "dynamic") continue;
      const d = [t.x - p[0], t.y - p[1], (t.z || 0) - (p[2] || 0)], l = Math.hypot(...d) || 1, k = power * (1 - Math.min(l / radius, 1));
      t.b.push(d[0] / l * k, d[1] / l * k + k * (this.flat ? -0.3 : 0.3), d[2] / l * k);
    }
  }
  join(a, b, o = {}) {
    const J = this.R.JointData, U = this.unit, f = this.flat, p = o.at || (f ? [a.x, a.y] : a.world), loc = (t) => {
      if (f) {
        const c = Math.cos(-t.angle), s = Math.sin(-t.angle), x = (p[0] - t.x) / U, y = (p[1] - t.y) / U;
        return { x: x * c - y * s, y: x * s + y * c };
      }
      return V3(...quat.rotate(quat.inverse(t.q), [p[0] - t.x, p[1] - t.y, p[2] - t.z]));
    }, A = loc(a), B = loc(b), w = o.axis || [0, 1, 0], ax = f ? null : V3(...quat.rotate(quat.inverse(a.q), w)), rel = f ? null : quat.mul(quat.inverse(b.q), a.q), k = o.type || "ball", id = V3(0, 0, 0);
    let d;
    if (k === "fixed")
      d = f ? J.fixed(A, 0, B, a.angle - b.angle) : J.fixed(A, { ...id, w: 1 }, B, { x: rel[0], y: rel[1], z: rel[2], w: rel[3] });
    else if (k === "hinge") d = f ? J.revolute(A, B) : J.revolute(A, B, ax);
    else if (k === "slide") d = f ? J.prismatic(A, B, { x: w[0], y: w[1] }) : J.prismatic(A, B, ax);
    else if (k === "rope") d = J.rope((o.length ?? 1) / U, A, B);
    else if (k === "spring")
      d = J.spring((o.length ?? 1) / U, o.stiff ?? 40, o.damp ?? 2, f ? { x: 0, y: 0 } : id, f ? { x: 0, y: 0 } : id);
    else d = f ? J.revolute(A, B) : J.spherical(A, B);
    const j = this.world.createImpulseJoint(d, a.b.rb, b.b.rb, true);
    if (o.limits) j.setLimits(...o.limits);
    if (o.touch === false) j.setContactsEnabled(false);
    return {
      joint: j,
      motor(speed, strength = 10) {
        j.configureMotorVelocity(speed, strength);
      },
      goTo(x, stiff = 100, damp = 10) {
        j.configureMotorPosition(x, stiff, damp);
      },
      remove: () => this.world.removeImpulseJoint(j, true)
    };
  }
  walker(t, o = {}) {
    return new Walker(this, t, o);
  }
  car(t, o = {}) {
    return new Car(this, t, o);
  }
  forget(b) {
    for (const c of b.cols) this.of.delete(c.handle);
    this.world.removeRigidBody(b.rb);
    this.bodies.delete(b);
  }
};
var Body = class {
  constructor(P, t, rb, type, o) {
    this.P = P;
    this.t = t;
    this.rb = rb;
    this.type = type;
    this.cols = [];
    this.moved = false;
    this.o = o;
    this.a = new Float64Array(7);
    this.c = new Float64Array(7);
    this.pre = { x: 0, y: 0, z: 0 };
    this.still = 0;
  }
  save() {
    const { a, c, rb } = this, p = rb.translation(), r = rb.rotation();
    a.set(c);
    c[0] = p.x;
    c[1] = p.y;
    if (this.P.flat) c[2] = r;
    else {
      c[2] = p.z;
      c[3] = r.x;
      c[4] = r.y;
      c[5] = r.z;
      c[6] = r.w;
    }
    if (this.type === "dynamic") {
      this.pre = this.now || this.pre;
      this.now = rb.linvel();
    }
  }
  show(k) {
    const { a, c, t, P } = this;
    if (this.rb.isSleeping() && this.still > 2) return;
    this.still = this.rb.isSleeping() ? this.still + 1 : 0;
    if (this.walks ? t.gone || this.moved && this.far() : this.moved || t.gone) return;
    if (this.walks && !P.flat) {
      const f2 = t.W.xf, i2 = t.k;
      for (let e = 0; e < 3; e++) f2[i2 + e] = a[e] + (c[e] - a[e]) * k;
      this.here();
      t.W.touch(t.e);
      return;
    }
    if (P.flat) {
      const U = P.unit, v = t.v;
      v.x = (a[0] + (c[0] - a[0]) * k) * U;
      v.y = (a[1] + (c[1] - a[1]) * k) * U;
      let d = c[2] - a[2];
      if (d > Math.PI) d -= Math.PI * 2;
      if (d < -Math.PI) d += Math.PI * 2;
      v.angle = a[2] + d * k;
      if (this.walks) this.here();
      t.touch();
      return;
    }
    const f = t.W.xf, i = t.k, s = a[3] * c[3] + a[4] * c[4] + a[5] * c[5] + a[6] * c[6] < 0 ? -1 : 1;
    for (let e = 0; e < 3; e++) f[i + e] = a[e] + (c[e] - a[e]) * k;
    let l = 0;
    for (let e = 3; e < 7; e++) {
      const v = a[e] + (c[e] * s - a[e]) * k;
      f[i + e + 1] = v;
      l += v * v;
    }
    l = 1 / Math.sqrt(l);
    for (let e = 4; e < 8; e++) f[i + e] *= l;
    t._r = null;
    t.W.touch(t.e);
  }
  // a walker decides its own place, so only a real jump to somewhere else counts as being moved by hand
  far() {
    const { t, at, P } = this;
    return P.flat ? Math.abs(t.v.x - at[0]) + Math.abs(t.v.y - at[1]) > 0.05 : ((f) => Math.abs(f[t.k] - at[0]) + Math.abs(f[t.k + 1] - at[1]) + Math.abs(f[t.k + 2] - at[2]) > 1e-3)(t.W.xf);
  }
  here() {
    const { t, at, P } = this;
    if (P.flat) {
      at[0] = t.v.x;
      at[1] = t.v.y;
    } else for (let e = 0; e < 3; e++) at[e] = t.W.xf[t.k + e];
  }
  follow() {
    const { t, rb, P } = this, U = P.unit;
    this.moved = false;
    if (this.walks) {
      if (this.far()) {
        const c = rb.translation(), n = P.flat ? { x: t.v.x / U, y: t.v.y / U } : V3(t.x, t.y, t.z);
        if (Math.hypot(n.x - c.x, n.y - c.y, (n.z || 0) - (c.z || 0)) * U > (P.flat ? 40 : 0.5)) {
          this.walks.vy = 0;
          this.walks.on = null;
        }
        rb.setTranslation(n, true);
        P.world.propagateModifiedBodyPositionsToColliders?.();
        this.save();
        this.save();
        this.here();
      }
      if (!P.flat) {
        const q2 = t.q;
        rb.setNextKinematicRotation({ x: q2[0], y: q2[1], z: q2[2], w: q2[3] });
      }
      return;
    }
    const p = P.flat ? { x: t.v.x / U, y: t.v.y / U } : V3(t.x, t.y, t.z), q = P.flat ? t.v.angle : ((q2) => ({ x: q2[0], y: q2[1], z: q2[2], w: q2[3] }))(t.q);
    if (this.type === "moving") {
      rb.setNextKinematicTranslation(p);
      rb.setNextKinematicRotation(q);
    } else {
      rb.setTranslation(p, true);
      rb.setRotation(q, true);
      this.save();
      this.save();
    }
  }
  v3(x, y, z) {
    const U = this.P.unit;
    return this.P.flat ? { x: x / U, y: y / U } : V3(x, y, z);
  }
  push(x = 0, y = 0, z = 0) {
    this.rb.applyImpulse(this.v3(x, y, z), true);
  }
  force(x = 0, y = 0, z = 0) {
    this.rb.applyImpulse(this.v3(x * STEP, y * STEP, z * STEP), true);
  }
  pushAt(v, p) {
    this.rb.applyImpulseAtPoint(this.v3(...v), this.v3(...p), true);
  }
  hop(v) {
    const l = this.rb.linvel();
    this.rb.setLinvel(this.P.flat ? { x: l.x, y: -v / this.P.unit } : V3(l.x, v, l.z), true);
  }
  spin(x = 0, y = 0, z = 0) {
    this.rb.applyTorqueImpulse(this.P.flat ? x : V3(x, y, z), true);
  }
  get velocity() {
    const l = this.rb.linvel(), U = this.P.unit;
    return { x: l.x * U, y: l.y * U, z: (l.z || 0) * U };
  }
  set velocity(v) {
    this.rb.setLinvel(this.v3(v.x, v.y, v.z || 0), true);
  }
  get spinning() {
    const a = this.rb.angvel();
    return typeof a === "number" ? a : [a.x, a.y, a.z];
  }
  set spinning(a) {
    this.rb.setAngvel(this.P.flat ? a : V3(...a), true);
  }
  get mass() {
    return this.rb.mass();
  }
  get asleep() {
    return this.rb.isSleeping();
  }
  set enabled(v) {
    this.rb.setEnabled(v);
  }
  get speed() {
    const v = this.velocity;
    return Math.hypot(v.x, v.y, v.z);
  }
  touching(other) {
    let y = false;
    for (const a of this.cols)
      for (const b of other.b.cols)
        this.P.world.contactPair(a, b, () => {
          y = true;
        });
    return y;
  }
  remove() {
    if (this.dead) return;
    this.dead = true;
    this.P.forget(this);
    this.t.b = null;
  }
};
var Walker = class {
  constructor(P, t, o) {
    this.P = P;
    this.t = t;
    const R2 = P.R, U = P.unit;
    Object.assign(this, {
      move: [0, 0],
      vy: 0,
      grounded: false,
      gravity: o.gravity ?? (P.flat ? 1500 : 24),
      jumpSpeed: o.jump ?? (P.flat ? 620 : 8.5),
      coyote: 0,
      wants: 0,
      push: o.push ?? true
    });
    if (!t.b) P.add(t, { type: "moving", shape: "capsule", upright: true, ...o.body });
    t.b.walks = this;
    t.b.at = new Float64Array(3);
    t.b.here();
    this.on = null;
    this.c = P.world.createCharacterController((o.skin ?? (P.flat ? 1 : 0.03)) / U);
    this.c.setUp(P.flat ? { x: 0, y: -1 } : V3(0, 1, 0));
    this.c.enableAutostep((o.step ?? (P.flat ? 10 : 0.35)) / U, (P.flat ? 5 : 0.15) / U, true);
    this.c.disableSnapToGround();
    this.skin = (o.skin ?? (P.flat ? 1 : 0.03)) / U;
    this.steep = Math.cos((o.slope ?? 0.9) + 0.05);
    this.c.setMaxSlopeClimbAngle(o.slope ?? 0.9);
    this.c.setMinSlopeSlideAngle((o.slope ?? 0.9) + 0.05);
    this.c.setApplyImpulsesToDynamicBodies(this.push);
    if (this.push) this.c.setCharacterMass(o.mass ?? 60);
    P.walkers.add(this);
  }
  jump(v) {
    this.wants = 0.12;
    this.jv = v ?? this.jumpSpeed;
  }
  step(dt) {
    const { P, t, c } = this, U = P.unit;
    if (t.gone) {
      P.walkers.delete(this);
      return;
    }
    this.coyote = this.grounded ? 0.1 : this.coyote - dt;
    this.wants -= dt;
    if (this.wants > 0 && this.coyote > 0) {
      this.vy = this.jv;
      this.wants = this.coyote = 0;
      this.t.fire?.("jump");
    }
    this.vy -= this.gravity * dt;
    if (this.grounded && this.vy < 0) this.vy = P.flat ? -30 : -1;
    const m = this.move, d = P.flat ? { x: m[0] * dt / U, y: -this.vy * dt / U } : V3(m[0] * dt, this.vy * dt, m[1] * dt), rb = t.b.rb;
    c.computeColliderMovement(t.b.cols[0], d, P.R.QueryFilterFlags.EXCLUDE_SENSORS, void 0, (q) => q.parent()?.handle !== rb.handle);
    const r = c.computedMovement(), was = this.grounded;
    this.grounded = c.computedGrounded();
    if (was && !this.grounded && this.vy <= 0) this.stick(r);
    const p = rb.translation(), k = this.under(p, r);
    if (this.grounded && !was && this.vy < (P.flat ? -120 : -3)) t.fire?.("land", -this.vy);
    if (this.vy > 0 && Math.abs(r.y) < Math.abs(d.y) * 0.3) this.vy = 0;
    if (this.grounded && this.vy < 0) this.vy = 0;
    rb.setNextKinematicTranslation(
      P.flat ? { x: p.x + r.x + k[0], y: p.y + r.y + k[1] } : V3(p.x + r.x + k[0], p.y + r.y + k[1], p.z + r.z + k[2])
    );
    this.going = [r.x / dt * U, r.z / dt || 0];
  }
  stick(r) {
    const { P, t } = this, col = t.b.cols[0], q = col.translation(), h = P.world.castShape(
      P.flat ? { x: q.x + r.x, y: q.y + r.y } : V3(q.x + r.x, q.y + r.y, q.z + r.z),
      col.rotation(),
      P.flat ? { x: 0, y: 1 } : V3(0, -1, 0),
      col.shape,
      this.skin,
      (P.flat ? 8 : 0.3) / P.unit,
      false,
      P.R.QueryFilterFlags.EXCLUDE_SENSORS,
      void 0,
      void 0,
      t.b.rb
    );
    if (!h || h.time_of_impact <= 0) return;
    const n = h.normal1, up = P.flat ? -n.y : n.y;
    if (Math.abs(up) < this.steep) return;
    r.y += (P.flat ? 1 : -1) * h.time_of_impact;
    this.grounded = true;
  }
  // What is under the feet? Two jobs: keep exactly on top of it, because the physics library slowly sinks a body that
  // starts a hair too low, and ride along with lifts and moving platforms.
  under(p, r) {
    const { P, t } = this, F = P.flat, col = t.b.cols[0], R2 = col.radius?.();
    if (this.vy > 0 || !(R2 > 0)) {
      this.on = null;
      return NO;
    }
    const q = col.translation(), h = col.halfHeight?.() ?? 0, hit = P.world.castRayAndGetNormal(
      new P.R.Ray(F ? { x: q.x + r.x, y: q.y + r.y } : V3(q.x + r.x, q.y + r.y, q.z + r.z), F ? { x: 0, y: 1 } : V3(0, -1, 0)),
      h + R2 + (F ? 12 / P.unit : 0.3),
      true,
      P.R.QueryFilterFlags.EXCLUDE_SENSORS,
      void 0,
      void 0,
      t.b.rb
    ), up = hit && Math.abs(hit.normal.y);
    this.on = null;
    if (!hit || up < this.steep) return NO;
    const gap = hit.timeOfImpact - h - (R2 + this.skin) / up, low = this.skin * 0.15;
    if (gap < low) {
      this.grounded = true;
      if (gap < -low) r.y += (F ? -1 : 1) * Math.min(-gap, 0.1 / P.unit * (F ? 100 : 1));
    }
    const g = hit.collider.parent();
    if (!this.grounded || !g?.isKinematic()) return NO;
    this.on = g;
    const a = g.translation(), b = g.nextTranslation();
    if (F) return [b.x - a.x, b.y - a.y, 0];
    const w = g.rotation(), n = g.nextRotation(), o = [p.x - a.x, p.y - a.y, p.z - a.z], e = Math.abs(w.x * n.x + w.y * n.y + w.z * n.z + w.w * n.w) > 0.9999999 ? o : quat.rotate(quat.mul([n.x, n.y, n.z, n.w], quat.inverse([w.x, w.y, w.z, w.w])), o);
    return [b.x - a.x + e[0] - o[0], b.y - a.y + e[1] - o[1], b.z - a.z + e[2] - o[2]];
  }
  remove() {
    this.P.walkers.delete(this);
    if (this.t.b) this.t.b.walks = null;
    this.P.world.removeCharacterController(this.c);
  }
};
var NO = [0, 0, 0];
var Car = class {
  constructor(P, t, o) {
    this.P = P;
    this.t = t;
    Object.assign(this, {
      power: 28,
      grip: 1.6,
      side: 1,
      turn: 0.55,
      brakes: 0.9,
      top: 45,
      throttle: 0,
      steer: 0,
      brake: 0,
      hand: 0,
      st: 0,
      ...o
    });
    if (!t.b) P.add(t, { mass: o.mass ?? 1e3, friction: 0.3, spinDrag: 0.6, ...o.body });
    const c = this.c = P.world.createVehicleController(t.b.rb), s = t.size.map((v) => v * t.scale), r = o.radius ?? 0.35, w = o.wheels || [
      [-1, 1],
      [1, 1],
      [-1, -1],
      [1, -1]
    ].map(([x, z]) => [x * s[0] * 0.46, -s[1] * 0.35, z * s[2] * 0.33]);
    this.r = r;
    this.w = w;
    w.forEach((p, i) => {
      c.addWheel(V3(...p), V3(0, -1, 0), V3(-1, 0, 0), o.spring ?? 0.3, r);
      c.setWheelSuspensionStiffness(i, o.stiff ?? 34);
      c.setWheelSuspensionCompression(i, o.damp ?? 3.2);
      c.setWheelSuspensionRelaxation(i, (o.damp ?? 3.2) * 1.3);
      c.setWheelMaxSuspensionTravel(i, 0.3);
      c.setWheelMaxSuspensionForce(i, 1e6);
      c.setWheelFrictionSlip(i, this.grip);
      c.setWheelSideFrictionStiffness(i, this.side);
    });
    this.shown = [];
    P.cars.add(this);
  }
  drive(throttle, steer, brake = 0, hand = 0) {
    this.throttle = clamp(throttle, -1, 1);
    this.steer = clamp(steer, -1, 1);
    this.brake = brake;
    this.hand = hand;
  }
  show(make = () => {
    const A = this.P.app, r = this.r, w = A.empty(), t = Math.PI / 2;
    w.add(A.cylinder({ size: [r * 2, r * 0.72, r * 2], turnZ: t, color: "#17191c", rough: 0.9 }));
    w.add(A.cylinder({ size: [r * 1.15, r * 0.76, r * 1.15], turnZ: t, color: "#dfe5ea", metal: 1, rough: 0.3 }));
    return w;
  }) {
    this.shown = this.w.map((p, i) => {
      const m = make(i, p);
      this.t.add(m);
      return m;
    });
    return this;
  }
  // wheels you can see
  step() {
    const { c, w, t } = this;
    if (t.gone) {
      this.P.cars.delete(this);
      return;
    }
    const m = t.b.mass, v = this.speed, fade = Math.max(0, 1 - Math.abs(v) / this.top), F = this.throttle * this.power * m * STEP * 60 / w.length * 0.28 * (Math.sign(this.throttle) !== Math.sign(v) ? 1.4 : fade), limit = this.turn / (1 + Math.abs(v) * 0.045);
    this.st += (this.steer * limit - this.st) * 0.18;
    w.forEach((p, i) => {
      const front = p[2] > 0;
      c.setWheelEngineForce(i, F);
      c.setWheelSteering(i, front ? -this.st : 0);
      c.setWheelBrake(
        i,
        this.brake * this.brakes * m * 0.02 + (!front ? this.hand * m * 0.03 : 0) + (this.throttle || Math.abs(v) > 1.5 ? 0 : m * 4e-3)
      );
      c.setWheelFrictionSlip(i, this.grip * (!front && this.hand ? 0.45 : 1));
    });
    c.updateVehicle(STEP, void 0, void 0, (q) => q.parent()?.handle !== t.b.rb.handle && !q.isSensor());
    this.shown.forEach((s, i) => {
      const l = c.wheelSuspensionLength(i) ?? 0.3;
      s.l[0] = w[i][0];
      s.l[1] = w[i][1] - l;
      s.l[2] = w[i][2];
      s.q = quat.mul(quat.axis([0, 1, 0], w[i][2] > 0 ? -this.st : 0), quat.axis([1, 0, 0], c.wheelRotation(i) || 0));
    });
  }
  get speed() {
    const v = this.t.b.velocity, f = this.t.forward;
    return v.x * f[0] + v.y * f[1] + v.z * f[2];
  }
  get grounded() {
    return this.w.some((_, i) => this.c.wheelIsInContact(i));
  }
  get sliding() {
    const v = this.t.b.velocity, r = this.t.right;
    return Math.abs(v.x * r[0] + v.y * r[1] + v.z * r[2]);
  }
};

// src/ways.js
var spot = (t) => Array.isArray(t) ? t.length > 2 ? t : [t[0], 0, t[1]] : t.world || t.point || [t.x, t.y, t.z || 0];
var Ways = class {
  constructor(app, o = {}) {
    this.app = app;
    this.o = o;
    this.C = app.world.core;
    this.build();
  }
  build() {
    const C = this.C, o = this.o, g = gather(this.app, { big: 1e9, ...o, simple: false, floors: true }), B = o.box, lo = B ? B[0] : g.lo, hi = B ? B[1] : g.hi, r = o.radius ?? 0.4;
    let cell = o.cell || clamp(r * 1.1, 0.2, 1);
    const most = o.most || 16e4;
    while ((hi[0] - lo[0]) / cell * ((hi[2] - lo[2]) / cell) > most) cell *= 1.15;
    const nx = this.nx = Math.max(1, Math.ceil((hi[0] - lo[0]) / cell)), nz = this.nz = Math.max(1, Math.ceil((hi[2] - lo[2]) / cell)), N2 = this.total = nx * nz * 4;
    this.cell = cell;
    this.lo = [...lo];
    this.empty();
    const tree = new Tree(C, g.tri, g.info), H = (k, t, n) => (this.mem[k] = new Nums(C, t, n)).at;
    this.mem = {};
    this.S = new Nums(C, "f32", 24);
    const at = [
      H("h", "f32", N2),
      H("link", "u32", N2),
      H("edge", "u8", N2),
      H("cost", "f32", N2 * 2),
      H("from", "i32", N2),
      H("heap", "i32", N2 + 8),
      0,
      H("flow", "f32", N2)
    ];
    H("out", "f32", 3 * 1024);
    const f = this.S.v, i = new Int32Array(C.memory.buffer, this.S.at, 24);
    f.set([...lo, cell]);
    i[4] = nx;
    i[5] = nz;
    f.set([o.climb ?? 0.45, o.tall ?? 1.7, o.slope ?? 0.6, r, hi[1] + 2, lo[1] - 1], 6);
    at.forEach((v, k) => {
      i[12 + k] = v;
    });
    C.x.nav_floor(tree.at, this.S.at, 0, nz);
    this.open = C.x.nav_link(this.S.at, tree.at);
    tree.free();
    this.version = (this.version || 0) + 1;
    if (!this.open) console.warn("Tachyon: no floor to walk on was found. Is there a ground, and is it flat enough?");
    return this;
  }
  empty() {
    if (this.mem) for (const k in this.mem) this.mem[k].free();
    this.S?.free();
    this.mem = this.S = null;
  }
  square(p, reach = 8) {
    const q = spot(p);
    return this.C.x.nav_find(this.S.at, q[0], q[1], q[2], reach);
  }
  spotOf(id) {
    const c = id >> 2;
    return [this.lo[0] + (c % this.nx + 0.5) * this.cell, this.mem.h.v[id], this.lo[2] + (Math.floor(c / this.nx) + 0.5) * this.cell];
  }
  // corners to walk to, or null. If there is no way all the way, you get the nearest it can get, with .near = true
  path(from, to) {
    const a = this.square(from), b = this.square(to, 24), n = this.C.x.nav_path(this.S.at, a, b, this.mem.out.at, 1024);
    if (!n) return null;
    const o = this.mem.out.v, l = [];
    for (let i = 1; i < Math.abs(n); i++) l.push([o[i * 3], o[i * 3 + 1], o[i * 3 + 2]]);
    const T2 = spot(to), e = l[l.length - 1];
    if (n > 0 && e && Math.hypot(e[0] - T2[0], e[2] - T2[2]) < this.cell * 1.5) l[l.length - 1] = [T2[0], e[1], T2[2]];
    if (!l.length) l.push([T2[0], this.spotOf(b)[1], T2[2]]);
    l.near = n < 0;
    return l;
  }
  near(p, reach = 24) {
    const s = this.square(p, reach);
    return s < 0 ? null : this.spotOf(s);
  }
  floor(x, y, z) {
    const s = this.C.x.nav_find(this.S.at, x, y, z, 1);
    return s < 0 ? null : this.mem.h.v[s];
  }
  random(p, radius = 10) {
    let any = null;
    const main = (s) => this.mem.link.v[s] & 1073741824, from = p ? this.square(p) : -1, pick = !p || from >= 0 && main(from);
    for (let i = 0; i < 60; i++) {
      const c = p ? spot(p) : [this.lo[0] + this.nx * this.cell * Math.random(), 0, this.lo[2] + this.nz * this.cell * Math.random()], a = Math.random() * 6.283, r = p ? Math.sqrt(Math.random()) * radius : 0, s = this.square([c[0] + Math.cos(a) * r, c[1], c[2] + Math.sin(a) * r], 3);
      if (s < 0) continue;
      if (!pick || main(s)) return this.spotOf(s);
      any ??= s;
    }
    return any === null ? null : this.spotOf(any);
  }
  flow(goals, max = 1e6) {
    const l = goals.map((g) => this.square(g, 16)).filter((v) => v >= 0);
    if (!l.length) return false;
    const b = this.mem.goals ||= new Nums(this.C, "i32", 64);
    b.v.set(l.slice(0, 64));
    this.C.x.nav_flow(this.S.at, b.at, Math.min(64, l.length), max);
    return true;
  }
  // call this after walls have come or gone
  update() {
    this.build();
    return this;
  }
  remove() {
    this.empty();
    if (this.app.ways === this) this.app.ways = null;
  }
};
var Walk = class {
  constructor(app, t, to, o) {
    Object.assign(this, { app, t, o, speed: o.speed ?? t.walkSpeed ?? 3, wait: 0, path: null });
    this.promise = new Promise((r) => {
      this.done = r;
    });
    this.aim(to);
  }
  aim(to) {
    this.to = to;
    this.path = null;
    this.was = null;
  }
  find() {
    const p = spot(this.to), W = this.app.ways;
    this.was = [...p];
    this.path = W ? W.path(this.t.world, p) : [p];
    this.wait = 0.35 + Math.random() * 0.15;
    if (!this.path) this.path = [];
  }
  tick(dt) {
    const { t, o } = this;
    if (t.gone || this.to?.gone) return this.end(false);
    if (!dt) return;
    const goal = spot(this.to);
    this.wait -= dt;
    if (!this.path || this.wait <= 0 && Math.hypot(goal[0] - this.was[0], goal[2] - this.was[2]) > 0.4) this.find();
    const w = t.world, d0 = Math.hypot(goal[0] - w[0], goal[2] - w[2]), moving = !Array.isArray(this.to);
    if (d0 < (o.near ?? (moving ? 1.2 : 0.15)) || !this.path.length) {
      if (!moving || o.once) return this.end(!this.path.near || d0 < 0.5);
      this.go(0, 0, dt);
      this.face(goal, dt);
      return;
    }
    let p = this.path[0], dx = p[0] - w[0], dz = p[2] - w[2], d = Math.hypot(dx, dz);
    const step = this.speed * dt;
    while (d < Math.max(step, 0.06) && this.path.length > 1) {
      this.path.shift();
      p = this.path[0];
      dx = p[0] - w[0];
      dz = p[2] - w[2];
      d = Math.hypot(dx, dz);
    }
    if (d < Math.max(step, 0.06)) {
      if (this.path.length === 1) this.path.shift();
      if (!t.walker) {
        t.x = p[0];
        t.z = p[2];
      }
      if (!moving) return this.end(true);
      return;
    }
    this.go(dx / d * this.speed, dz / d * this.speed, dt);
    this.face(p, dt);
  }
  go(vx, vz, dt) {
    const t = this.t, o = this.o;
    if (t.walker) {
      t.walker.move = [vx, vz];
    } else if (vx || vz) {
      t.x += vx * dt;
      t.z += vz * dt;
      if (this.app.ways && o.floor !== false) {
        const y = this.app.ways.floor(t.x, t.y, t.z);
        if (y !== null) t.y += (y + (o.lift ?? t.lift ?? 0) - t.y) * Math.min(1, dt * 14);
      }
    }
    if (o.anim !== false && t.clips.length > 1) {
      const s = Math.hypot(vx, vz), n = s < 0.1 ? "idle" : s > 3.6 ? "run" : "walk", has = t.clips.find((c) => c.toLowerCase().includes(n)) || (n === "run" ? t.clips.find((c) => /walk/i.test(c)) : null);
      if (has) t.play(has, { fade: 0.18 });
    }
  }
  face(p, dt) {
    const t = this.t;
    if (this.o.turn === false) return;
    const w = t.world, want = Math.atan2(p[0] - w[0], p[2] - w[2]);
    let d = want - t.turnY;
    d -= Math.round(d / 6.2831853) * 6.2831853;
    t.turnY += d * Math.min(1, dt * 10);
  }
  end(ok) {
    if (this.t.walk === this) this.t.walk = null;
    this.app.extras.delete(this);
    if (!this.t.gone) this.go(0, 0, 0);
    this.done(ok);
    if (ok) this.t.fire("arrive");
  }
};
Thing.prototype.goTo = function(to, o = {}) {
  if (this.walk) {
    if (to && !Array.isArray(to) && this.walk.to === to) return this.walk.promise;
    this.walk.end(false);
  }
  if (!to) return Promise.resolve(false);
  const w = this.walk = new Walk(this.app, this, to, o);
  this.app.extras.add(w);
  return w.promise;
};
Thing.prototype.stopWalking = function() {
  this.walk?.end(false);
  return this;
};
var Horde = class {
  constructor(app, g, n, flat, o, start) {
    const C = this.C = app.world.core;
    Object.assign(this, {
      app,
      g,
      n,
      flat,
      o,
      alive: n,
      speed: o.speed ?? (flat ? 60 : 2.5),
      radius: o.radius ?? (flat ? 14 : 0.4),
      reach: o.near ?? (flat ? 10 : 0.8),
      calls: {},
      target: null,
      ways: null
    });
    const G = n > 3e3 ? 128 : n > 600 ? 64 : 32;
    this.A = new Nums(C, "f32", n * 12);
    this.S = new Nums(C, "f32", 16);
    this.grid = new Nums(C, "i32", G * G);
    this.next = new Nums(C, "i32", n);
    this.list = new Nums(C, "i32", n);
    this.G = G;
    this.lift = o.lift ?? 0;
    let big = this.radius;
    for (let i = 0; i < n; i++) {
      const s = start[i], k = i * 12, a = this.A.v;
      a[k] = s.x;
      a[k + 1] = flat ? 0 : s.y;
      a[k + 2] = flat ? s.y : s.z;
      a[k + 3] = flat ? s.angle || 0 : s.turnY || 0;
      a[k + 6] = s.speed ?? this.speed;
      a[k + 7] = s.radius ?? this.radius;
      big = Math.max(big, a[k + 7]);
      a[k + 11] = s.off ? 0 : 1;
      if (s.off) {
        this.alive--;
        this.hide(i);
      }
    }
    this.cell = big * 2.1;
    if (app.ways && !flat && o.nav !== false) this.walkOn(app.ways);
    app.extras.add(this);
  }
  walkOn(ways2) {
    this.ways = ways2;
    this.wv = ways2?.version;
    const I2 = new Int32Array(this.C.memory.buffer, this.A.at, this.n * 12), a = this.A.v;
    for (let i = 0; i < this.n; i++) I2[i * 12 + 10] = ways2 ? this.C.x.nav_find(ways2.S.at, a[i * 12], a[i * 12 + 1], a[i * 12 + 2], 12) : -1;
    this.flowAt = -1;
    return this;
  }
  // everyone heads for this thing or place. Several at once: whoever is nearest
  chase(...to) {
    this.target = to.flat().length && typeof to[0] !== "number" ? to.filter(Boolean) : null;
    this.flowAt = -1;
    const a = this.A.v;
    for (let i = 0; i < this.n; i++) if (a[i * 12 + 11]) a[i * 12 + 11] = this.target ? this.target.length > 1 ? 2 : 1 : 3;
    return this;
  }
  // send one of them somewhere, or make it stand still
  send(i, to) {
    const a = this.A.v, k = i * 12;
    if (!a[k + 11]) return this;
    if (!to) {
      a[k + 11] = 3;
      return this;
    }
    const p = spot(to);
    a[k + 8] = p[0];
    a[k + 9] = this.flat ? to.y ?? to[1] : p[2];
    a[k + 11] = 2;
    return this;
  }
  tick(dt) {
    if (!dt) return;
    const C = this.C, S3 = this.S, W = this.app.world, t = this.target, f = S3.v, flat = this.flat;
    let ax = 0, az = 0;
    if (this.ways && (!this.ways.S || this.wv !== this.ways.version)) this.walkOn(this.ways.S ? this.ways : null);
    const at = (q) => flat ? Array.isArray(q) ? q : [q.x, q.y] : (q = spot(q), [q[0], q[2]]);
    if (t) {
      const p = at(t[0]);
      ax = p[0];
      az = p[1];
      if (t.length > 1) {
        const P = t.filter((q) => !q.gone).map(at), a = this.A.v;
        for (let i = this.app.frames % 6; i < this.n; i += 6) {
          const k = i * 12;
          if (a[k + 11] !== 2) continue;
          let b = 1e30, m = P[0];
          for (const q of P) {
            const d = (q[0] - a[k]) ** 2 + (q[1] - a[k + 2]) ** 2;
            if (d < b) {
              b = d;
              m = q;
            }
          }
          if (m) {
            a[k + 8] = m[0];
            a[k + 9] = m[1];
          }
        }
      }
      if (this.ways && t.length === 1) {
        this.fw = (this.fw || 0) - dt;
        const s = this.ways.square(t[0], 16);
        if (s !== this.flowAt && this.fw <= 0) {
          this.flowAt = s;
          this.fw = 0.2;
          this.ways.flow([t[0]], this.o.far || 1e6);
        }
      }
    }
    const I2 = new Int32Array(C.memory.buffer, S3.at, 16);
    I2[0] = this.A.at;
    I2[1] = this.n;
    I2[2] = flat ? this.g.N.xf.at : W.N.xf.at + this.g.first * 32;
    I2[3] = flat ? 4 : 8;
    I2[4] = flat ? this.o.turn === false ? 2 : 1 : 0;
    I2[5] = this.ways?.S && (!t || t.length === 1) ? this.ways.S.at : 0;
    S3.v[6] = this.o.push ?? 0.5;
    S3.v[7] = this.o.turnSpeed ?? 9;
    S3.v[8] = this.reach;
    I2[9] = this.grid.at;
    I2[10] = this.next.at;
    I2[11] = this.G;
    S3.v[12] = ax;
    S3.v[13] = az;
    S3.v[14] = this.cell;
    this.there = C.x.crowd(S3.at, Math.min(dt, 0.05));
    if (flat) this.g.dirty = true;
    else {
      if (this.lift) {
        const x = W.xf, b = this.g.first8;
        for (let i = 0; i < this.n; i++) x[b + i * 8 + 1] += this.lift;
      }
      W.touchRange(this.g.first, this.g.first + this.n - 1);
    }
    if (this.calls.reach && t && this.there) {
      const p = at(t[0]);
      for (const i of this.near(t[0], this.reach)) {
        void p;
        this.calls.reach(i, t[0]);
      }
    }
  }
  on(name, f) {
    this.calls[name] = f;
    return this;
  }
  // 'reach': one of them got to its target (every frame it is there), 'kill'
  near(p, r) {
    const q = this.flat ? Array.isArray(p) ? p : [p.x, p.y] : (p = spot(p), [p[0], p[2]]), n = this.C.x.crowd_near(this.S.at, q[0], q[1], r, this.list.at, this.n);
    return Array.from(this.list.v.subarray(0, n));
  }
  at(i) {
    const a = this.A.v, k = i * 12;
    return this.flat ? [a[k], a[k + 2]] : [a[k], a[k + 1] + this.lift, a[k + 2]];
  }
  // throw everyone near a point away from it
  blast(p, r, power) {
    const q = this.flat ? Array.isArray(p) ? p : [p.x, p.y] : (() => {
      const s = spot(p);
      return [s[0], s[2]];
    })(), l = this.near(p, r), a = this.A.v;
    for (const i of l) {
      const k = i * 12, dx = a[k] - q[0], dz = a[k + 2] - q[1], d = Math.hypot(dx, dz) || 1, f = power * (1 - Math.min(1, d / r) * 0.7);
      a[k + 4] += dx / d * f;
      a[k + 5] += dz / d * f;
    }
    return l;
  }
  hide(i, on) {
    if (this.flat) {
      const x = this.g.xf, k = i * 4;
      if (!on) {
        this.sizes ||= new Float32Array(this.n).fill(-1);
        if (this.sizes[i] < 0) this.sizes[i] = x[k + 3];
        x[k + 3] = 0;
      } else if (this.sizes?.[i] >= 0) x[k + 3] = this.sizes[i];
    } else for (const a of this.g.itemSets) this.app.world.itemFlags(a + i, on ? 1 : 0, on ? 0 : 1);
  }
  kill(i) {
    const a = this.A.v;
    if (!a[i * 12 + 11]) return false;
    a[i * 12 + 11] = 0;
    this.alive--;
    this.hide(i);
    this.calls.kill?.(i, this.at(i));
    return true;
  }
  // bring a dead one back somewhere. Gives its number, or -1 when everyone is alive
  spawn(p) {
    const a = this.A.v, I2 = new Int32Array(a.buffer, a.byteOffset, a.length);
    let i = this.free ?? 0, n = 0;
    while (n < this.n && a[i * 12 + 11]) {
      i = (i + 1) % this.n;
      n++;
    }
    if (n >= this.n) return -1;
    this.free = (i + 1) % this.n;
    const k = i * 12, q = this.flat ? Array.isArray(p) ? [p[0], 0, p[1]] : [p.x, 0, p.y] : spot(p);
    a[k] = q[0];
    a[k + 1] = q[1];
    a[k + 2] = q[2];
    a[k + 4] = a[k + 5] = 0;
    a[k + 11] = this.target ? this.target.length > 1 ? 2 : 1 : 3;
    I2[k + 10] = this.ways?.S ? this.C.x.nav_find(this.ways.S.at, q[0], q[1], q[2], 12) : -1;
    this.alive++;
    this.hide(i, true);
    return i;
  }
  living(i) {
    return this.A.v[i * 12 + 11] > 0;
  }
  speedOf(i, v) {
    this.A.v[i * 12 + 6] = v;
    return this;
  }
  each(f) {
    for (let i = 0; i < this.n; i++) if (this.living(i)) f(i, this.at(i));
    return this;
  }
  remove() {
    this.app.extras.delete(this);
    for (const k of ["A", "S", "grid", "next", "list"]) this[k].free();
    this.g.remove();
  }
};
var ways = {
  // Work out where can be walked. Call it once the level is built, and app.nav().update() after walls change.
  nav(o) {
    if (this.ways && !o) return this.ways;
    if (!this.world.core) throw new Error("Tachyon: path-finding needs WebAssembly, which this page does not allow.");
    this.ways?.remove();
    return this.ways = new Ways(this, o);
  },
  // app.horde('capsule' or a mesh, model or picture, how many, (s, i) => { s.x, s.z, s.speed... }, { speed, radius, near, ...looks })
  horde(what, n, init, o = {}) {
    if (!this.world.core) throw new Error("Tachyon: hordes need WebAssembly, which this page does not allow.");
    const flat = what && (typeof HTMLImageElement !== "undefined" && what instanceof HTMLImageElement || typeof ImageBitmap !== "undefined" && what instanceof ImageBitmap || what.getContext || what.bitmap), start = [], keep = (f) => (s, i) => {
      f?.(s, i);
      start.push({ x: s.x || 0, y: s.y || 0, z: s.z || 0, turnY: s.turnY, angle: s.angle, speed: s.speed, radius: s.radius, off: s.off });
      delete s.speed;
      delete s.radius;
      delete s.off;
    };
    const { speed, radius, near, nav, push, turnSpeed, lift, far, ...look } = o, g = flat ? this.sprites(n, what, keep(init), look) : this.many(what, n, keep(init), look);
    return new Horde(this, g, n, !!flat, o, start);
  }
};

// src/hero.js
var S2 = Math.sin;
var spot2 = (t) => Array.isArray(t) ? t : t.world || t.point || [t.x, t.y, t.z];
var arc = (a, b) => {
  const A = norm(a), B = norm(b), d = dot(A, B);
  if (d > 0.99999) return [0, 0, 0, 1];
  if (d < -0.9999) return quat.axis(Math.abs(A[0]) < 0.9 ? cross(A, [1, 0, 0]) : cross(A, [0, 1, 0]), Math.PI);
  const c = cross(A, B);
  return quat.normalize([c[0], c[1], c[2], 1 + d]);
};
var BONES = [
  ["hips", -1, 0, 0.88, 0],
  ["spine", 0, 0, 1, 0],
  ["chest", 1, 0, 1.18, 0],
  ["head", 2, 0, 1.45, 0],
  ["arm left", 2, 0.235, 1.37, 0],
  ["forearm left", 4, 0.235, 1.13, 0],
  ["hand left", 5, 0.235, 0.9, 0],
  ["arm right", 2, -0.235, 1.37, 0],
  ["forearm right", 7, -0.235, 1.13, 0],
  ["hand right", 8, -0.235, 0.9, 0],
  ["leg left", 0, 0.1, 0.86, 0],
  ["shin left", 10, 0.1, 0.47, 0],
  ["foot left", 11, 0.1, 0.09, 0],
  ["leg right", 0, -0.1, 0.86, 0],
  ["shin right", 13, -0.1, 0.47, 0],
  ["foot right", 14, -0.1, 0.09, 0],
  ["mouth", 3, 0, 1.555, 0.17],
  ["eyes", 3, 0, 1.66, 0.17]
];
var N = Object.fromEntries(BONES.map((b, i) => [b[0], i]));
var walk = (p, a, b, c, lean, bob) => {
  const s = S2(p * 6.2832), k = (q) => Math.max(0, S2(p * 6.2832 + q));
  return {
    "leg left": [-s * a, 0, 0],
    "leg right": [s * a, 0, 0],
    "shin left": [k(2.2) * b + 0.08, 0, 0],
    "shin right": [k(2.2 + Math.PI) * b + 0.08, 0, 0],
    "foot left": [-k(1.2) * 0.25, 0, 0],
    "foot right": [-k(1.2 + Math.PI) * 0.25, 0, 0],
    "arm left": [s * a * 0.85, 0, 0.1],
    "arm right": [-s * a * 0.85, 0, -0.1],
    "forearm left": [-c - k(Math.PI) * 0.25, 0, 0],
    "forearm right": [-c - k(0) * 0.25, 0, 0],
    spine: [lean, s * 0.1, 0],
    chest: [0, -s * 0.16, 0],
    head: [-lean * 0.7, s * 0.06, 0],
    at: [0, Math.abs(S2(p * 6.2832 + 0.4)) * bob - bob * 0.6, 0]
  };
};
var MOVES = {
  idle: [
    2.6,
    (p) => {
      const b = S2(p * 6.2832);
      return {
        spine: [b * 0.012, 0, 0],
        chest: [-b * 0.02, 0, 0],
        head: [b * 0.014, S2(p * 6.2832 + 1) * 0.03, 0],
        "arm left": [0, 0, 0.12 + b * 0.015],
        "arm right": [0, 0, -0.12 - b * 0.015],
        "forearm left": [-0.16, 0, 0],
        "forearm right": [-0.16, 0, 0],
        at: [0, b * 4e-3 - 4e-3, 0]
      };
    }
  ],
  walk: [0.96, (p) => walk(p, 0.55, 0.95, 0.22, 0.04, 0.035)],
  run: [0.6, (p) => walk(p, 0.95, 1.65, 1.35, 0.24, 0.085)],
  jump: [
    0.45,
    (p) => {
      const k = smoothstep2(0, 0.35, p), d = 1 - smoothstep2(0, 0.25, p);
      return {
        "leg left": [-0.95 * k - d * 0.7, 0, 0],
        "leg right": [-0.25 * k - d * 0.7, 0, 0],
        "shin left": [1.25 * k + d * 1.3, 0, 0],
        "shin right": [0.75 * k + d * 1.3, 0, 0],
        "arm left": [-2.3 * k + d * 0.6, 0, 0.3 * k],
        "arm right": [-1.9 * k + d * 0.6, 0, -0.3 * k],
        "forearm left": [-0.35, 0, 0],
        "forearm right": [-0.35, 0, 0],
        spine: [0.1 - k * 0.15, 0, 0],
        at: [0, -d * 0.12, 0]
      };
    },
    1
  ],
  fall: [
    0.7,
    (p) => {
      const w = S2(p * 6.2832);
      return {
        "arm left": [-0.5 + w * 0.25, 0, 1.35 + w * 0.2],
        "arm right": [-0.5 - w * 0.25, 0, -1.35 + w * 0.2],
        "forearm left": [-0.5, 0, 0],
        "forearm right": [-0.5, 0, 0],
        "leg left": [-0.35 + w * 0.2, 0, 0.08],
        "leg right": [0.15 - w * 0.2, 0, -0.08],
        "shin left": [0.6, 0, 0],
        "shin right": [0.5, 0, 0],
        spine: [0.12, 0, 0]
      };
    }
  ],
  wave: [
    1.3,
    (p) => ({ ...MOVES.idle[1](p), "arm right": [0, 0, -2.55], "forearm right": [0, 0, -0.35 - S2(p * 12.566) * 0.45], head: [0, 0, 0.08] })
  ],
  punch: [
    0.42,
    (p) => {
      const k = smoothstep2(0.12, 0.38, p) * (1 - smoothstep2(0.5, 1, p)), w = 1 - smoothstep2(0, 0.3, p);
      return {
        "arm right": [-1.5 * k + w * 0.5, 0, -0.15],
        "forearm right": [-1.7 * (1 - k), 0, 0],
        "arm left": [-0.7, 0, 0.2],
        "forearm left": [-1.7, 0, 0],
        chest: [0, k * 0.55 - w * 0.3, 0],
        spine: [0.08 + k * 0.12, k * 0.25, 0],
        "leg left": [-0.35, 0, 0],
        "leg right": [0.3, 0, 0],
        "shin left": [0.35, 0, 0],
        "shin right": [0.2, 0, 0],
        at: [0, -0.05, k * 0.08]
      };
    },
    1
  ],
  dance: [
    1.1,
    (p) => {
      const s = S2(p * 6.2832), d = S2(p * 12.566);
      return {
        "arm left": [-1.2 + s * 0.8, 0, 0.7],
        "arm right": [-1.2 - s * 0.8, 0, -0.7],
        "forearm left": [-1.3, 0, 0],
        "forearm right": [-1.3, 0, 0],
        hips: [0, s * 0.3, s * 0.1],
        chest: [0, -s * 0.45, -s * 0.12],
        head: [d * 0.1, s * 0.2, 0],
        "leg left": [-0.2 - d * 0.15, 0, 0.1],
        "leg right": [-0.2 + d * 0.15, 0, -0.1],
        "shin left": [0.35 + d * 0.2, 0, 0],
        "shin right": [0.35 - d * 0.2, 0, 0],
        at: [s * 0.06, Math.abs(d) * -0.05, 0]
      };
    }
  ],
  cheer: [
    0.7,
    (p) => {
      const b = Math.abs(S2(p * 6.2832));
      return {
        "arm left": [-2.9, 0, 0.25 + b * 0.2],
        "arm right": [-2.9, 0, -0.25 - b * 0.2],
        "forearm left": [-0.3, 0, 0],
        "forearm right": [-0.3, 0, 0],
        head: [-0.15, 0, 0],
        "shin left": [0.3 * (1 - b), 0, 0],
        "shin right": [0.3 * (1 - b), 0, 0],
        "leg left": [-0.15 * (1 - b), 0, 0],
        "leg right": [-0.15 * (1 - b), 0, 0],
        at: [0, b * 0.09, 0]
      };
    }
  ],
  sit: [
    3,
    (p) => ({
      "leg left": [-1.5, 0, 0.08],
      "leg right": [-1.5, 0, -0.08],
      "shin left": [1.5, 0, 0],
      "shin right": [1.5, 0, 0],
      "arm left": [-0.55, 0, 0.12],
      "arm right": [-0.55, 0, -0.12],
      "forearm left": [-0.7, 0, 0],
      "forearm right": [-0.7, 0, 0],
      head: [S2(p * 6.2832) * 0.02, S2(p * 6.2832) * 0.08, 0],
      at: [0, -0.42, 0]
    })
  ],
  aim: [
    2.2,
    (p) => ({
      ...MOVES.idle[1](p),
      "arm left": [-1.35, -0.45, 0],
      "arm right": [-1.45, 0.05, 0],
      "forearm left": [-0.25, 0, 0],
      "forearm right": [-0.12, 0, 0],
      chest: [0, 0.12, 0],
      head: [0, -0.12, 0]
    })
  ],
  hit: [
    0.35,
    (p) => {
      const k = S2(p * 3.1416);
      return {
        spine: [-0.35 * k, 0, 0],
        head: [-0.3 * k, 0, 0],
        "arm left": [0.4 * k, 0, 0.5 * k + 0.1],
        "arm right": [0.4 * k, 0, -0.5 * k - 0.1],
        "forearm left": [-0.4, 0, 0],
        "forearm right": [-0.4, 0, 0],
        at: [0, 0, -0.06 * k]
      };
    },
    1
  ],
  die: [
    0.9,
    (p) => {
      const k = smoothstep2(0, 0.8, p);
      return {
        hips: [-1.5 * k, 0, 0],
        "arm left": [-0.3, 0, 0.2 + k * 1.1],
        "arm right": [-0.3, 0, -0.2 - k * 1.1],
        "leg left": [-0.25 * k, 0, 0.15 * k],
        "leg right": [0.05 * k, 0, -0.12 * k],
        "shin left": [0.6 * k, 0, 0],
        head: [0.2 * k, 0.3 * k, 0],
        at: [0, -0.76 * k * k, -0.25 * k]
      };
    },
    1
  ]
};
function person(app, o = {}) {
  const key = "person" + JSON.stringify(o), had = app.people?.get(key);
  if (had) return had;
  const W = app.world, col = { skin: "#e8b48a", shirt: "#3b82f6", trousers: "#2f3b52", shoes: "#f4f4f5", hair: "#3a2417", eyes: "#20242c", ...o }, J = BONES.length;
  const build = (d) => {
    const g2 = { p: [], n: [], uv: [], c: [], j: [], w: [], i: [] }, put = (bone, geo, z, at, color2, tilt) => {
      const c = linear(color2), b = g2.p.length / 3, q = tilt && quat.euler(...tilt);
      for (let k = 0; k < geo.p.length; k += 3) {
        let v = [geo.p[k] * z[0], geo.p[k + 1] * z[1], geo.p[k + 2] * z[2]], m2 = norm([geo.n[k] / z[0], geo.n[k + 1] / z[1], geo.n[k + 2] / z[2]]);
        if (q) {
          v = quat.rotate(q, v);
          m2 = quat.rotate(q, m2);
        }
        g2.p.push(v[0] + at[0], v[1] + at[1], v[2] + at[2]);
        g2.n.push(...m2);
        g2.uv.push(0, 0);
        g2.c.push(c[0], c[1], c[2], 1);
        g2.j.push(N[bone], 0, 0, 0);
        g2.w.push(1, 0, 0, 0);
      }
      for (const i of geo.i) g2.i.push(i + b);
    };
    const ball = d > 1 ? shapes.sphere(16, 11) : d ? shapes.sphere(8, 6) : shapes.box(0), soft = d > 1 ? shapes.box(0.3) : shapes.box(0), limb = (h, r) => d > 1 ? shapes.sphere(12, 8) : d ? shapes.cylinder(7, 1) : shapes.box(0);
    put("hips", soft, [0.33, 0.2, 0.22], [0, 0.91, 0], col.trousers);
    put("spine", soft, [0.33, 0.24, 0.215], [0, 1.06, 0], col.shirt);
    put("chest", soft, [0.4, 0.32, 0.245], [0, 1.27, 0], col.shirt);
    if (d) put("chest", ball, [0.13, 0.16, 0.13], [0, 1.43, 0], col.skin);
    put("head", d > 1 ? shapes.box(0.42) : soft, [0.36, 0.37, 0.34], [0, 1.64, 0], col.skin);
    put("head", d > 1 ? shapes.box(0.45) : soft, [0.39, 0.2, 0.37], [0, 1.765, -0.012], col.hair);
    put("head", soft, [0.385, 0.26, 0.12], [0, 1.68, -0.135], col.hair);
    if (d) {
      put("eyes", ball, [0.05, 0.078, 0.02], [0.082, 1.655, 0.168], col.eyes);
      put("eyes", ball, [0.05, 0.078, 0.02], [-0.082, 1.655, 0.168], col.eyes);
      put("mouth", ball, [0.1, 0.026, 0.02], [0, 1.555, 0.169], "#7a2e2a");
    }
    if (d > 1) {
      put("eyes", ball, [0.017, 0.022, 0.01], [0.093, 1.674, 0.177], "#fff");
      put("eyes", ball, [0.017, 0.022, 0.01], [-0.071, 1.674, 0.177], "#fff");
      for (const s of [1, -1]) put("head", ball, [0.05, 0.09, 0.06], [s * 0.185, 1.635, 0], col.skin);
    }
    for (const [side, s] of [
      ["left", 1],
      ["right", -1]
    ]) {
      const rod = (bone, h, r, x, y, z, c) => put(bone, d > 1 ? shapes.capsule(h / (r * 2)) : limb(), d > 1 ? [r * 2, r * 2, r * 2] : [r * 2, h, r * 2], [x * s, y, z], c);
      rod("arm " + side, 0.33, 0.066, 0.235, 1.255, 0, col.shirt);
      rod("forearm " + side, 0.29, 0.054, 0.235, 1.015, 0, col.skin);
      if (d) put("hand " + side, ball, [0.115, 0.125, 0.115], [0.235 * s, 0.875, 0], col.skin);
      rod("leg " + side, 0.47, 0.086, 0.1, 0.665, 0, col.trousers);
      rod("shin " + side, 0.44, 0.07, 0.1, 0.28, 0, col.trousers);
      put("foot " + side, soft, [0.14, 0.1, 0.27], [0.1 * s, 0.055, 0.05], col.shoes);
    }
    return g2;
  };
  const g = build(2);
  g.lods = [build(1), build(0)];
  g.lodAt = [0.2, 0.06, 0];
  g.center = [0, 0.9, 0];
  g.radius = 1.45;
  g.name = "person";
  const mesh = W.addMesh(g), mat = W.addMaterial({ rough: 0.7 });
  mesh.lo = [-0.35, 0, -0.25];
  mesh.hi = [0.35, 1.87, 0.25];
  const clips = /* @__PURE__ */ new Map(), pose = (f, out, at) => {
    const G = [];
    for (let j = 0; j < J; j++) {
      const [name, up, x, y, z] = BONES[j], r = f[name] || [0, 0, 0], q = quat.euler(...r);
      let Q = q, P;
      if (up < 0) {
        const a = f.at || [0, 0, 0];
        P = [x + a[0], y + a[1], z + a[2]];
      } else {
        const u = G[up], b = BONES[up], v = quat.rotate(u.Q, [x - b[2], y - b[3], z - b[4]]);
        P = [u.P[0] + v[0], u.P[1] + v[1], u.P[2] + v[2]];
        Q = quat.mul(u.Q, q);
      }
      G[j] = { Q, P };
      const X = quat.rotate(Q, [1, 0, 0]), Y = quat.rotate(Q, [0, 1, 0]), Z = quat.rotate(Q, [0, 0, 1]), t = quat.rotate(Q, [x, y, z]), o2 = at + j * 12;
      for (let r22 = 0; r22 < 3; r22++) {
        out[o2 + r22 * 4] = X[r22];
        out[o2 + r22 * 4 + 1] = Y[r22];
        out[o2 + r22 * 4 + 2] = Z[r22];
        out[o2 + r22 * 4 + 3] = P[r22] - t[r22];
      }
    }
  };
  const rest = new Float32Array(J * 12);
  pose({}, rest, 0);
  clips.set("rest", { name: "rest", at: W.addClip(rest), frames: 1, fps: 1, joints: J, duration: 0 });
  for (const n in MOVES) {
    const [time, f, once] = MOVES[n], frames = Math.max(8, Math.round(time * 30)) + 1, data = new Float32Array(frames * J * 12);
    for (let k = 0; k < frames; k++) pose(f(k / (frames - 1)), data, k * J * 12);
    clips.set(n, { name: n, at: W.addClip(data), frames, fps: (frames - 1) / time, joints: J, duration: time, once: !!once });
  }
  const m = new Model({
    parts: [{ mesh, mat }],
    clips,
    skin: {
      joints: J,
      names: BONES.map((b) => b[0]),
      up: BONES.map((b) => b[1]),
      bind: BONES.map((b) => [1, 0, 0, b[2], 0, 1, 0, b[3], 0, 0, 1, b[4]])
    },
    lo: [-0.35, 0, -0.25],
    hi: [0.35, 1.87, 0.25],
    name: "person",
    world: W,
    app
  });
  (app.people ||= /* @__PURE__ */ new Map()).set(key, m);
  return m;
}
var Poser = class {
  constructor(t) {
    this.t = t;
    this.app = t.app;
    const K = this.K = t.model.skin;
    this.J = t.anim.joints;
    this.d = new Float32Array(this.J * 12);
    this.app.extras.add(this);
    this.subs = /* @__PURE__ */ new Map();
    K.up ||= K.names.map(() => -1);
  }
  bone(re, not) {
    const n = this.K.names;
    let i = n.findIndex((x) => re.test(x) && !(not && not.test(x)));
    return i;
  }
  under(j) {
    let l = this.subs.get(j);
    if (!l) {
      const up = this.K.up, U = /* @__PURE__ */ new Set([j]);
      l = [j];
      for (let go = true; go; ) {
        go = false;
        for (let k = 0; k < this.J; k++)
          if (!U.has(k) && U.has(up[k])) {
            U.add(k);
            l.push(k);
            go = true;
          }
      }
      this.subs.set(j, l);
    }
    return l;
  }
  at(j) {
    const d = this.d, B = this.K.bind[j], o = j * 12;
    return [0, 1, 2].map((r) => d[o + r * 4] * B[3] + d[o + r * 4 + 1] * B[7] + d[o + r * 4 + 2] * B[11] + d[o + r * 4 + 3]);
  }
  // where the bone is, seen from the thing
  turn(j, q, p = this.at(j)) {
    const X = quat.rotate(q, [1, 0, 0]), Y = quat.rotate(q, [0, 1, 0]), Z = quat.rotate(q, [0, 0, 1]), d = this.d;
    for (const k of this.under(j)) {
      const o = k * 12;
      for (let c = 0; c < 4; c++) {
        const e = c === 3 ? 1 : 0, x = d[o + c] - p[0] * e, y = d[o + 4 + c] - p[1] * e, z = d[o + 8 + c] - p[2] * e;
        d[o + c] = X[0] * x + Y[0] * y + Z[0] * z + p[0] * e;
        d[o + 4 + c] = X[1] * x + Y[1] * y + Z[1] * z + p[1] * e;
        d[o + 8 + c] = X[2] * x + Y[2] * y + Z[2] * z + p[2] * e;
      }
    }
  }
  stretch(j, s) {
    const B = this.K.bind[j], b = [B[3], B[7], B[11]], d = this.d, o = j * 12;
    for (let r = 0; r < 3; r++) {
      const k = o + r * 4;
      d[k + 3] += [0, 1, 2].reduce((a, c) => a + d[k + c] * b[c] * (1 - s[c]), 0);
      for (let c = 0; c < 3; c++) d[k + c] *= s[c];
    }
  }
  base() {
    const W = this.app.world, a = this.t.anim, d = this.d, n = this.J * 12, one = (c, start, speed, loop, k2, add) => {
      const last = Math.max(c.frames - 1, 1);
      let f = (W.time - start) * c.fps * speed;
      f = loop ? f - Math.floor(f / last) * last : clamp(f, 0, c.frames - 1);
      const i = Math.floor(f), e = f - i, A = c.at * 4 + i * n, B = c.at * 4 + Math.min(i + 1, c.frames - 1) * n, C = W.clips;
      for (let q = 0; q < n; q++) {
        const v = C[A + q] + (C[B + q] - C[A + q]) * e;
        d[q] = add ? d[q] + (v - d[q]) * k2 : v;
      }
    };
    const k = a.fade > 0 ? clamp((W.time - a.fadeStart) / a.fade) : 1;
    if (a.from && k < 1) {
      one(a.from.clip, a.from.start, a.from.speed, a.from.loop);
      one(a.clip, a.start, a.speed, a.loop, k, true);
    } else one(a.clip, a.start, a.speed, a.loop);
  }
  inside(p) {
    const t = this.t, w = t.world, s = this.app.world.xf[t.k + 3] * (t.fitted || 1), v = quat.rotate(quat.inverse(quatOf(t)), [p[0] - w[0], p[1] - w[1], p[2] - w[2]]);
    return v.map((x) => x / s);
  }
  tick(dt) {
    const t = this.t;
    if (t.gone) return this.remove();
    const W = this.app.world;
    if (this.doll) {
      this.doll.pose(this.d);
      W.poses.set(t.anim.at, this.d);
      this.app.wake();
      return;
    }
    this.base();
    let live = false;
    if (this.look || this.gaze > 0.01) {
      live = true;
      const h = this.head ??= this.bone(/head/i), n = this.neck ??= this.bone(/neck/i), T2 = this.look;
      this.gaze = (this.gaze || 0) + ((T2 && !T2.gone ? 1 : 0) - (this.gaze || 0)) * Math.min(1, dt * 7);
      if (T2 && !T2.gone) {
        const p = spot2(T2);
        this.seen = T2.model?.skin && T2.anim ? [p[0], p[1] + T2.height * 0.88, p[2]] : p;
      }
      if (h >= 0 && this.seen) {
        const P = this.at(h), q = this.inside(this.seen), d = [q[0] - P[0], q[1] - P[1] - 0.1, q[2] - P[2]], o = h * 12, f = [this.d[o + 2], this.d[o + 6], this.d[o + 10]];
        const A = arc(f, d), ang = 2 * Math.acos(clamp(A[3], -1, 1)), most = this.most ?? 1.15, k = Math.min(1, most / Math.max(ang, 1e-3)) * (ang > 2.4 ? 0 : 1);
        this.aim = this.aim ? quat.slerp(this.aim, quat.slerp([0, 0, 0, 1], A, k), Math.min(1, dt * 9)) : [0, 0, 0, 1];
        const Q = quat.slerp([0, 0, 0, 1], this.aim, this.gaze);
        if (n >= 0) {
          this.turn(n, quat.slerp([0, 0, 0, 1], Q, 0.4));
          this.turn(h, quat.slerp([0, 0, 0, 1], Q, 0.6));
        } else this.turn(h, Q);
      }
    }
    if (this.voice || this.open > 0.02) {
      live = true;
      const want = this.voice ? this.voice(this.app.time) : 0;
      this.open = (this.open || 0) + (want - (this.open || 0)) * Math.min(1, dt * 24);
      const m = this.mouth ??= this.bone(/mouth/i), j = this.jaw ??= this.bone(/jaw/i);
      if (m >= 0) this.stretch(m, [1 - this.open * 0.25, 1 + this.open * 4.5, 1]);
      else if (j >= 0) this.turn(j, quat.axis([1, 0, 0], this.open * 0.32));
      else if (this.t.morphs)
        this.t.morph({ [this.t.morphs.find((q) => /jaw.?open|mouth.?open|viseme_aa|^a+$/i.test(q)) || this.t.morphs[0]]: this.open });
    }
    if (this.blinks !== false && (this.lids ??= this.bone(/^eyes$/i)) >= 0) {
      const c = (this.app.time + this.t.e % 7 * 0.73) % 3.7;
      if (c < 0.14) this.stretch(this.lids, [1, Math.max(0.08, Math.abs(c / 0.07 - 1)), 1]);
      live = true;
    }
    for (const [name, r] of this.reach || []) {
      live = true;
      r.k += ((r.to ? 1 : 0) - r.k) * Math.min(1, dt * 9);
      if (!r.to && r.k < 0.02) {
        this.reach.delete(name);
        continue;
      }
      if (r.to) r.p = spot2(r.to);
      const c = r.j, b = this.K.up[c], a = this.K.up[b];
      if (a < 0) continue;
      const A = this.at(a), B = this.at(b), C = this.at(c), T2 = this.inside(r.p), G = C.map((v, i) => lerp(v, T2[i], r.k)), l1 = Math.hypot(...B.map((v, i) => v - A[i])), l2 = Math.hypot(...C.map((v, i) => v - B[i])), D = G.map((v, i) => v - A[i]), d = clamp(Math.hypot(...D), Math.abs(l1 - l2) + 1e-3, l1 + l2 - 1e-3), u = norm(D), x = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - x * x)), E = B.map((v, i) => v - A[i]), e = dot(E, u);
      let pole = norm(E.map((v, i) => v - u[i] * e));
      if (Math.hypot(...pole) < 0.5) pole = [0, 0, -1];
      const M = A.map((v, i) => v + u[i] * x + pole[i] * h);
      this.turn(
        a,
        arc(
          E,
          M.map((v, i) => v - A[i])
        ),
        A
      );
      const C2 = this.at(c), B2 = this.at(b);
      this.turn(
        b,
        arc(
          C2.map((v, i) => v - B2[i]),
          G.map((v, i) => v - B2[i])
        ),
        B2
      );
    }
    if (live) {
      W.poses.set(t.anim.at, this.d);
      this.app.wake();
    } else if (!this.keep) this.remove();
  }
  remove() {
    this.app.extras.delete(this);
    this.app.world.poses.delete(this.t.anim?.at);
    if (this.t.poser === this) this.t.poser = null;
  }
};
var quatOf = (t) => {
  const f = t.W.xf, k = t.k;
  return f[k + 7] > 1.5 ? [0, S2(f[k + 5] / 2), 0, Math.cos(f[k + 5] / 2)] : [f[k + 4], f[k + 5], f[k + 6], f[k + 7]];
};
var poser = (t) => {
  if (!t.model?.skin) {
    if (!t.told) console.warn("Tachyon: this thing has no bones, so it cannot look, talk or reach.");
    t.told = true;
    return null;
  }
  return t.poser ||= new Poser(t);
};
var more = {
  // turn the head to something: thing.watch(player), and thing.watch(null) to stop
  watch(to, o = {}) {
    const p = poser(this);
    if (p) {
      p.look = to || null;
      if (o.most) p.most = o.most;
    }
    return this;
  },
  // put a hand somewhere: thing.reach('hand right', door), and null to let go
  reach(bone, to) {
    const p = poser(this);
    if (!p) return this;
    const n = String(bone).toLowerCase(), j = p.K.names.findIndex((x) => x.toLowerCase() === n), k = j >= 0 ? j : p.K.names.findIndex((x) => n.split(" ").every((w) => x.toLowerCase().includes(w)));
    if (k < 0) {
      console.warn(`Tachyon: no bone "${bone}". Bones: ${p.K.names.join(", ")}`);
      return this;
    }
    p.reach ||= /* @__PURE__ */ new Map();
    const had = p.reach.get(k);
    if (had) had.to = to;
    else if (to) p.reach.set(k, { j: k, to, k: 0, p: null });
    return this;
  },
  // move the mouth: with a playing sound, a number from 0 to 1, true for made-up talking, or false to stop
  talk(v = true) {
    const p = poser(this);
    if (p)
      p.voice = v === false ? null : typeof v === "number" ? () => v : typeof v === "function" ? v : v?.level ? () => clamp(v.level() * 3.2) : (t) => clamp(Math.abs(S2(t * 13.1) * 0.6 + S2(t * 21.7) * 0.5) * (S2(t * 2.3) > -0.75 ? 1 : 0));
    return this;
  },
  // a speech bubble that types itself while the mouth moves. Gives a promise
  async say(text, o = {}) {
    this.bubble?.remove();
    const A = this.app, n = A.label(this, "", {
      above: (this.height || 1.8) * (this.up ? 1 : 1) + 0.35,
      size: 19,
      color: "#fff",
      outline: 3,
      outlineColor: "#0b0d12",
      width: 280,
      ...o
    }), rate = o.speed ?? 34;
    this.bubble = n;
    if (this.model?.skin) this.talk(true);
    for (let i = 1; i <= text.length && !this.gone && this.bubble === n; i++) {
      n.text = text.slice(0, i);
      if (o.blip && i % 3 === 0)
        A.sound.make({ wave: "triangle", from: 300 + Math.random() * 120, to: 280, time: 0.05, volume: 0.12 }).play();
      await A.wait(1 / rate * (/[.!?,]/.test(text[i - 1]) ? 5 : 1));
    }
    if (this.bubble === n) {
      this.talk(false);
      await A.wait(o.time ?? 1.6);
      if (this.bubble === n) {
        n.remove();
        A.labels.delete(n);
        this.bubble = null;
      }
    }
    return this;
  },
  // faces: thing.morph({ smile: .8, blink: 1 }), for models with shape keys. thing.morphs lists them
  morph(v) {
    const W = this.W;
    if (!this.faces) {
      this.faces = [];
      this.items.forEach((i, k) => {
        const m = W.itemMesh[i];
        if (!m.morphs) return;
        const geo = { p: m.p.slice(), n: new Float32Array(m.nv * 3), i: m.i.slice(m.lods[0].first, m.lods[0].first + m.lods[0].count) }, own2 = W.addMesh({
          ...geo,
          j: m.skin && Array.from({ length: m.nv * 4 }, (_, q) => m.skin[(q >> 2) * 8 + (q & 3)]),
          w: m.skin && Array.from({ length: m.nv * 4 }, (_, q) => m.skin[(q >> 2) * 8 + 4 + (q & 3)] / 255),
          center: m.center,
          radius: m.radius
        });
        new Uint8Array(own2.attr).set(new Uint8Array(m.attr));
        own2.auto = true;
        own2.lo = m.lo;
        own2.hi = m.hi;
        W.itemShape(i, own2);
        this.faces.push({ own: own2, from: m.p.slice(), morphs: m.morphs, now: {} });
      });
    }
    for (const F of this.faces) {
      Object.assign(F.now, v);
      const p = F.own.p;
      p.set(F.from);
      for (const M of F.morphs) {
        const w = F.now[M.name];
        if (!w) continue;
        const I2 = M.i, D = M.d;
        for (let k = 0; k < I2.length; k++) {
          const a = I2[k] * 3, b = k * 3;
          p[a] += D[b] * w;
          p[a + 1] += D[b + 1] * w;
          p[a + 2] += D[b + 2] * w;
        }
      }
      W.updateMesh(F.own, p, false);
    }
    this.app.wake();
    return this;
  },
  // go limp and fall, needs physics. { push: [x, y, z], at: where the push lands }
  ragdoll(o = {}) {
    const P = this.app.physics, p = poser(this);
    if (!P || P.flat || !p) {
      if (!P) console.warn("Tachyon: ragdolls need physics. Use create({ physics: true }).");
      return null;
    }
    if (p.doll) {
      if (o.push) p.doll.push(o.push, o.at);
      return p.doll;
    }
    this.walk?.end(false);
    return p.doll = new Doll(this, p, o);
  },
  getUp() {
    const p = this.poser;
    if (p?.doll) {
      const a = p.doll.at, W = this.W, h = W.raycast([a[0], a[1] + 1, a[2]], [0, -1, 0], 6, (e) => e !== this.e);
      p.doll.remove();
      p.doll = null;
      this.x = a[0];
      this.z = a[2];
      this.y = h ? h.point[1] : a[1] - 0.15;
      if (this.newWalker) this.walker = this.newWalker();
    }
    return this;
  }
};
for (const k in more) Thing.prototype[k] = more[k];
Object.defineProperties(Thing.prototype, {
  morphs: {
    get() {
      const l = this.items.flatMap((i) => this.W.itemMesh[i]?.morphs?.map((m) => m.name) || []);
      return l.length ? [...new Set(l)] : null;
    }
  },
  height_: {
    get() {
      return this.model ? this.model.height * (this.fitted || 1) * this.scale : 1;
    }
  }
});
var LIMBS = [
  ["hips", /hips|pelvis/i],
  ["chest", /chest|spine.?2|spine.?1|spine/i],
  ["head", /head/i],
  ["armL", /(left|_l\b|\.l\b|^l).*(arm|shoulder)|(upper.?arm|arm).*(left|_l\b|\.l\b)/i, /fore|lower|hand|shoulder/i],
  ["foreL", /(left|_l\b|\.l\b|^l).*(fore|lower).?arm|(fore|lower).?arm.*(left|_l\b|\.l\b)/i],
  ["armR", /(right|_r\b|\.r\b|^r).*(arm|shoulder)|(upper.?arm|arm).*(right|_r\b|\.r\b)/i, /fore|lower|hand|shoulder/i],
  ["foreR", /(right|_r\b|\.r\b|^r).*(fore|lower).?arm|(fore|lower).?arm.*(right|_r\b|\.r\b)/i],
  ["legL", /(left|_l\b|\.l\b|^l).*(up.?leg|thigh|leg)|(thigh|up.?leg|leg).*(left|_l\b|\.l\b)/i, /shin|calf|lower|foot|toe/i],
  ["shinL", /(left|_l\b|\.l\b|^l).*(shin|calf|lower.?leg|leg$)|(shin|calf|lower.?leg).*(left|_l\b|\.l\b)/i, /up/i],
  ["legR", /(right|_r\b|\.r\b|^r).*(up.?leg|thigh|leg)|(thigh|up.?leg|leg).*(right|_r\b|\.r\b)/i, /shin|calf|lower|foot|toe/i],
  ["shinR", /(right|_r\b|\.r\b|^r).*(shin|calf|lower.?leg|leg$)|(shin|calf|lower.?leg).*(right|_r\b|\.r\b)/i, /up/i]
];
var Doll = class {
  constructor(t, P, o) {
    const A = t.app, H = A.physics, K = P.K;
    this.t = t;
    this.A = A;
    P.base();
    this.from = P.d.slice();
    const w = this.p0 = t.world, q = this.q0 = quatOf(t), s = this.s = A.world.xf[t.k + 3] * (t.fitted || 1), out = (p) => {
      const v = quat.rotate(q, p);
      return v.map((x, i) => x * s + w[i]);
    };
    this.limbs = [];
    const used = /* @__PURE__ */ new Set(), speed = t.b?.velocity;
    if (t.walker) {
      this.walker = t.walker;
      t.walker.move = [0, 0];
    }
    t.b?.remove();
    t.walker?.remove();
    t.walker = null;
    for (const [name, re, not] of LIMBS) {
      const j = K.names.findIndex((n, i) => !used.has(i) && re.test(n) && !(not && not.test(n)));
      if (j < 0) continue;
      used.add(j);
      const kid = K.up.findIndex((u, i) => u === j && !/mouth|eye|jaw/i.test(K.names[i])), a = out(P.at(j));
      let b = kid >= 0 ? out(P.at(kid)) : null;
      const tall = t.height_;
      if (!b || name === "head" || name === "hips") {
        const u = quat.rotate(q, [P.d[j * 12 + 1], P.d[j * 12 + 5], P.d[j * 12 + 9]]), L2 = tall * (name === "head" ? 0.2 : name === "hips" ? 0.1 : 0.2);
        b = a.map((v, i) => v + u[i] * L2);
      }
      const D = b.map((v, i) => v - a[i]), L = Math.max(0.05, Math.hypot(...D)), r = Math.min(L * 0.48, tall * ({ hips: 0.085, chest: 0.1, head: 0.095 }[name] || (/leg|shin/.test(name) ? 0.045 : 0.034)));
      const e = A.empty({ at: a.map((v, i) => (v + b[i]) / 2) });
      e.q = quat.from(norm(D), 1);
      H.add(e, {
        shape: "capsule",
        radius: r,
        height: L * 1.02,
        mass: { hips: 10, chest: 14, head: 5 }[name] || (/leg|shin/.test(name) ? 6 : 2.5),
        spinDrag: 3.2,
        drag: 0.1,
        friction: 0.9,
        group: 14,
        hits: [0, 1, 2, 3, 4, 5, 6, 7]
      });
      if (speed) e.b.velocity = speed;
      this.limbs.push({ name, j, e, a, B: e.world, Q: e.q });
    }
    const by = Object.fromEntries(this.limbs.map((l) => [l.name, l])), link = (a, b) => {
      if (by[a] && by[b]) H.join(by[b].e, by[a].e, { at: by[a].a, touch: false });
    };
    link("chest", "hips");
    link("head", by.chest ? "chest" : "hips");
    for (const s2 of "LR") {
      link("arm" + s2, by.chest ? "chest" : "hips");
      link("fore" + s2, "arm" + s2);
      link("leg" + s2, "hips");
      link("shin" + s2, "leg" + s2);
    }
    this.of = K.names.map((_, i) => {
      for (let k = i; k >= 0; k = K.up[k]) {
        const l = this.limbs.findIndex((x) => x.j === k);
        if (l >= 0) return l;
      }
      return 0;
    });
    if (o.push) this.push(o.push, o.at);
  }
  push(v, at) {
    const L = at ? [...this.limbs].sort((a, b) => a.e.distanceTo(at) - b.e.distanceTo(at)).slice(0, 2) : this.limbs;
    for (const l of L) {
      const m = l.e.b.mass;
      l.e.push(v[0] * m, v[1] * m, v[2] * m);
    }
  }
  get at() {
    return this.limbs[0]?.e.world || this.t.world;
  }
  pose(d) {
    const { q0, p0, s, from } = this, h = this.limbs[0];
    if (!h) return;
    const hw = h.e.world, P = p0.map((v, i) => hw[i] - (h.B[i] - v)), t = this.t;
    t.x = P[0];
    t.y = P[1];
    t.z = P[2];
    const iq = quat.inverse(q0), M = this.limbs.map((l) => {
      const D = quat.mul(l.e.q, quat.inverse(l.Q)), w = l.e.world, a = quat.rotate(
        D,
        p0.map((v, i) => v - l.B[i])
      ), T2 = quat.rotate(
        iq,
        a.map((v, i) => v + w[i] - P[i])
      ).map((v) => v / s), R2 = quat.mul(iq, quat.mul(D, q0));
      return [quat.rotate(R2, [1, 0, 0]), quat.rotate(R2, [0, 1, 0]), quat.rotate(R2, [0, 0, 1]), T2];
    });
    for (let k = 0; k < this.of.length; k++) {
      const [X, Y, Z, T2] = M[this.of[k]], o = k * 12;
      for (let c = 0; c < 4; c++) {
        const x = from[o + c], y = from[o + 4 + c], z = from[o + 8 + c], e = c === 3 ? 1 : 0;
        for (let r = 0; r < 3; r++) d[o + r * 4 + c] = X[r] * x + Y[r] * y + Z[r] * z + T2[r] * e;
      }
    }
  }
  remove() {
    for (const l of this.limbs) l.e.remove();
    this.limbs = [];
  }
};
var Feet = class {
  // walking without the physics add-on: rays find the floor and the walls
  constructor(app, t, o) {
    Object.assign(this, {
      app,
      t,
      move: [0, 0],
      vy: 0,
      grounded: false,
      gravity: o.gravity ?? 24,
      jumpSpeed: o.jump ?? 8.5,
      r: o.radius ?? 0.35,
      coyote: 0,
      wants: 0,
      up: o.step ?? 0.45,
      foot: o.foot || 0
    });
    const W = app.world;
    this.solid = (e, i) => {
      const q = app.byEntity.get(e);
      return e !== t.e && !(W.itemMat[i].flags & (BLEND | WATER2)) && !(q && (q.solid === false || q.up === t || q.still === false && q.solid !== true)) && !W.held.has(i);
    };
  }
  jump(v) {
    this.wants = 0.12;
    this.jv = v ?? this.jumpSpeed;
  }
  tick(dt) {
    const { t, r } = this, W = this.app.world;
    if (t.gone) return this.app.extras.delete(this);
    if (!dt) return;
    this.coyote = this.grounded ? 0.1 : this.coyote - dt;
    this.wants -= dt;
    if (this.wants > 0 && this.coyote > 0) {
      this.vy = this.jv;
      this.wants = this.coyote = 0;
      this.grounded = false;
      t.fire("jump");
    }
    this.vy -= this.gravity * dt;
    let m = [this.move[0] * dt, this.move[1] * dt];
    for (let go = 0; go < 2; go++) {
      const l = Math.hypot(...m);
      if (l < 1e-6) break;
      const d = [m[0] / l, 0, m[1] / l];
      let hit = null;
      for (const y of [this.up + 0.1, this.up + 0.9]) {
        const h2 = W.raycast([t.x, t.y - this.foot + y, t.z], d, r + l, this.solid);
        if (h2 && h2.normal[1] < 0.6 && (!hit || h2.distance < hit.distance)) hit = h2;
      }
      if (!hit) break;
      const N2 = norm([hit.normal[0], 0, hit.normal[2]]), k = m[0] * N2[0] + m[1] * N2[2], over = Math.max(0, r - hit.distance);
      m = go ? [0, 0] : [m[0] - N2[0] * k + N2[0] * over * 0.5, m[1] - N2[2] * k + N2[2] * over * 0.5];
    }
    t.x += m[0];
    t.z += m[1];
    const fall = this.vy * dt, low = t.y - this.foot, h = W.raycast([t.x, low + this.up + 0.05, t.z], [0, -1, 0], this.up + 0.05 + Math.max(0.3, -fall + 0.05), this.solid), was = this.grounded;
    if (h && this.vy <= 0 && (was || low + fall <= h.point[1] + 0.02)) {
      if (!was && this.vy < -3) t.fire("land", -this.vy);
      t.y = h.point[1] + this.foot;
      this.vy = 0;
      this.grounded = true;
    } else {
      t.y += fall;
      this.grounded = false;
    }
  }
  remove() {
    this.app.extras.delete(this);
  }
};
var heroes = {
  // A soft-shaped person with idle, walk, run, jump, fall, wave, punch, dance, cheer, sit, aim, hit and die. Give it to add, many or horde.
  person(o) {
    return person(this, o);
  },
  // A player you can steer straight away with keys, a gamepad or an on-screen stick.
  // { model, at, height, speed, run, jump, view: 'third' | 'first' | 'top', camera: {...}, touch: false, look: colours of the person }
  player(o = {}) {
    const m = o.model || person(this, o.look), t = m instanceof Thing ? m : this.add(m, { at: o.at || [0, 0, 0], height: o.height, name: "player", still: false }), app = this, tall = o.height || t.height_ || 1.8, first = o.view === "first", top = o.view === "top", I2 = this.input, C = this.camera;
    t.still = false;
    t.height = tall;
    t.newWalker = () => {
      if (this.physics && !this.physics.flat)
        return this.physics.walker(t, {
          jump: o.jump,
          body: { shape: "capsule", height: tall, radius: o.radius ?? tall * 0.19, up: tall / 2 - (o.foot || 0) },
          step: o.step,
          slope: o.slope,
          push: o.push,
          gravity: o.gravity,
          ...o.walker
        });
      const f = new Feet(this, t, {
        jump: o.jump,
        radius: o.radius ?? (o.foot ? tall * 0.19 : void 0),
        gravity: o.gravity,
        step: o.step,
        foot: o.foot
      });
      this.extras.add(f);
      return f;
    };
    t.walker = t.newWalker();
    if (first) {
      C.first(t, { height: tall * 0.9, ...o.camera });
      t.visible = o.body === true;
      t.shadow = true;
      I2.on("tap", () => I2.touch || I2.lock());
    } else if (o.camera !== false)
      C.follow(t, {
        drag: !top,
        yaw: (t.turnY || 0) + Math.PI,
        height: tall * (top ? 6 : 1.3),
        distance: tall * (top ? 6 : 3),
        up: tall * 0.75,
        min: tall * 1.2,
        max: tall * 9,
        ...top ? { behind: false, tilt: 1.02, zoom: true } : {},
        ...o.camera
      });
    if (o.touch !== false && I2.touch) {
      this.ui.stick();
      this.ui.key("jump", { label: "Jump" });
      if (first) this.ui.stick({ side: "right" });
    }
    if (!I2.actions.jump) I2.map({ jump: ["space", "pad a"] });
    else if (!I2.actions.jump.includes("space")) I2.actions.jump.push("space", "pad a");
    const v = [0, 0], P = t.play_ = {
      t,
      tick(dt) {
        if (t.gone) return app.extras.delete(P);
        if (!dt || t.poser?.doll || !t.walker || t.walk) return;
        const i = t.frozen ? { x: 0, y: 0 } : o.lane ? { x: I2.move.x, y: 0 } : I2.move, d = o.lane ? [i.x, 0] : C.relative(i), l = Math.hypot(i.x, i.y), fast = I2.down("shift") || I2.down("pad ls") || I2.touch && l > 0.97, sp = (fast ? o.run ?? (o.speed ?? 4.2) * 1.7 : o.speed ?? 4.2) * (t.slow ?? 1), k = 1 - Math.exp(-dt * (t.walker.grounded ? 14 : 4));
        v[0] += (d[0] * sp - v[0]) * k;
        v[1] += (d[1] * sp - v[1]) * k;
        t.walker.move = [v[0], v[1]];
        t.going = Math.hypot(...v);
        if (!t.frozen && I2.pressed("jump")) t.walker.jump();
        if (first) t.turnY = C.yaw + Math.PI;
        else if (l > 0.05 && o.turn !== false) {
          let a = Math.atan2(v[0], v[1]) - t.turnY;
          a -= Math.round(a / 6.2831853) * 6.2831853;
          t.turnY += a * Math.min(1, dt * 14);
        }
        if (o.anim !== false && !t.busy && t.clips.length > 1) {
          const s = t.going, w = t.walker, n = w.grounded ? s < 0.25 ? "idle" : s > (o.speed ?? 4.2) * 1.25 ? "run" : "walk" : w.vy > 0 ? "jump" : "fall", has = (q) => t.clips.find((c2) => c2.toLowerCase().includes(q)), c = has(n) || (n === "run" ? has("walk") : n === "fall" ? has("jump") : null);
          if (c && !(n === "fall" && P.air < 0.12))
            t.play(c, {
              fade: 0.14,
              loop: n !== "jump",
              speed: n === "walk" ? clamp(s / 2.6, 0.6, 2) : n === "run" ? clamp(s / 6.2, 0.7, 1.6) : 1
            });
          P.air = w.grounded ? 0 : (P.air || 0) + dt;
        }
      }
    };
    this.extras.add(P);
    t.act = (name, q = {}) => {
      t.play(name, { loop: false, fade: 0.08, restart: true, ...q });
      t.busy = true;
      return new Promise((r) => {
        const c = t.model.clips.get(t.playing);
        app.after((c?.duration || 0.4) / (q.speed || 1), () => {
          t.busy = false;
          r();
        });
      });
    };
    return t;
  }
};

// src/net.js
var now = () => performance.now() / 1e3;
var id6 = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => (b % 36).toString(36)).join("");
var r3 = (v) => Math.round(v * 1e3) / 1e3;
var r2 = (v) => Math.round(v * 100) / 100;
var Tabs = class {
  constructor(name) {
    this.c = new BroadcastChannel("tachyon:" + name);
    this.c.onmessage = (e) => this.got?.(e.data);
    this.rate = 20;
    this.ok = Promise.resolve();
  }
  send(m) {
    this.c.postMessage(m);
  }
  close() {
    this.c.close();
  }
};
var Socket = class {
  // Supabase Realtime (any project's address and public key), or your own relay that repeats each message to everyone else
  constructor(name, o) {
    this.o = o;
    this.name = name;
    const S3 = this.sb = o.supabase;
    this.topic = "realtime:tachyon-" + name;
    this.url = S3 ? S3.url.replace(/^http/, "ws").replace(/\/+$/, "").replace(/\/realtime\/v1.*$/, "") + `/realtime/v1/websocket?apikey=${encodeURIComponent(S3.key)}&vsn=1.0.0` : o.socket + (o.socket.includes("?") ? "&" : "?") + "room=" + encodeURIComponent(name);
    this.rate = 8;
    this.ref = 1;
    this.tries = 0;
    this.wait = [];
    this.ok = new Promise((y, n) => {
      this.yes = y;
      this.no = n;
    });
    this.open();
    this.beat = setInterval(() => {
      if (!this.live) return;
      if (S3) this.raw("phoenix", "heartbeat", {});
      if (now() - (this.heard || now()) > 50) this.again();
    }, 2e4);
    this.back = () => {
      if (!document.hidden && (!this.ws || this.ws.readyState !== 1 || now() - (this.heard || 0) > 45)) this.again();
    };
    document.addEventListener("visibilitychange", this.back);
    addEventListener("online", this.back);
  }
  raw(topic, event, payload) {
    try {
      this.ws.send(JSON.stringify({ topic, event, payload, ref: String(this.ref++) }));
    } catch {
    }
  }
  open() {
    let ws;
    try {
      ws = this.ws = new WebSocket(this.url);
    } catch (e) {
      return this.no(e);
    }
    ws.onopen = () => {
      this.heard = now();
      if (this.sb)
        this.raw(this.topic, "phx_join", {
          config: { broadcast: { ack: false, self: false }, presence: { key: "" }, postgres_changes: [], private: false },
          access_token: this.sb.key
        });
      else this.ready();
    };
    ws.onmessage = (e) => {
      if (ws !== this.ws) return;
      this.heard = now();
      let m;
      try {
        m = JSON.parse(e.data);
      } catch {
        return;
      }
      if (!this.sb) return this.got?.(m);
      if (m.topic !== this.topic) return;
      if (m.event === "phx_reply" && !this.live) {
        if (m.payload?.status === "ok") this.ready();
        else if (this.tries > 3)
          this.no(new Error("Tachyon: the room server said no: " + JSON.stringify(m.payload?.response || {}).slice(0, 200)));
      } else if (m.event === "broadcast" && m.payload?.event === "t") this.got?.(m.payload.payload);
    };
    ws.onclose = ws.onerror = () => {
      if (ws !== this.ws || this.shut) return;
      this.live = false;
      this.ws = null;
      if (++this.tries > 8 && !this.once)
        this.no(new Error("Tachyon: could not reach the room server. Check the address, the key and the network."));
      clearTimeout(this.t);
      this.t = setTimeout(() => this.open(), Math.min(6e3, 300 * 1.8 ** this.tries));
    };
  }
  ready() {
    this.live = true;
    this.once = true;
    this.tries = 0;
    this.yes();
    for (const m of this.wait.splice(0)) this.send(m);
    this.up?.();
  }
  again() {
    const w = this.ws;
    this.ws = null;
    this.live = false;
    if (w) {
      w.onclose = w.onerror = w.onmessage = null;
      try {
        w.close();
      } catch {
      }
    }
    if (!this.shut) this.open();
  }
  send(m) {
    if (!this.live) {
      if (this.wait.length < 60) this.wait.push(m);
      return;
    }
    if (this.sb) this.raw(this.topic, "broadcast", { type: "broadcast", event: "t", payload: m });
    else
      try {
        this.ws.send(JSON.stringify(m));
      } catch {
      }
  }
  close() {
    this.shut = true;
    clearInterval(this.beat);
    clearTimeout(this.t);
    document.removeEventListener("visibilitychange", this.back);
    removeEventListener("online", this.back);
    if (this.sb && this.live) this.raw(this.topic, "phx_leave", {});
    const w = this.ws;
    setTimeout(() => w?.close(), 60);
  }
};
var Player = class {
  constructor(room, id, name, born) {
    this.room = room;
    this.id = id;
    this.name = name;
    this.born = born;
    this.heard = now();
    this.things = /* @__PURE__ */ new Map();
    this.data = {};
    this.ping = 0;
  }
  get direct() {
    return this.dc?.readyState === "open";
  }
  // a straight connection between two players: faster, and it spares the server. If a network won't allow it, the room carries on without
  link(first) {
    if (this.pc || this.room.o.direct === false || typeof RTCPeerConnection === "undefined") return;
    const R2 = this.room;
    let pc;
    try {
      pc = this.pc = new RTCPeerConnection({
        iceServers: R2.o.ice || [{ urls: ["stun:stun.l.google.com:19302", "stun:stun.cloudflare.com:3478"] }]
      });
    } catch {
      return;
    }
    pc.onicecandidate = (e) => {
      if (e.candidate) R2.post({ k: "ice", to: this.id, c: e.candidate.toJSON() });
    };
    const dc = this.dc = pc.createDataChannel("t", { negotiated: true, id: 1, ordered: false, maxRetransmits: 0 });
    dc.onmessage = (e) => {
      try {
        R2.take(JSON.parse(e.data), true);
      } catch {
      }
    };
    pc.onconnectionstatechange = () => {
      if (/failed|closed/.test(pc.connectionState)) {
        this.unlink();
        if (first && this.tries++ < 2) setTimeout(() => R2.players.has(this.id) && this.link(true), 4e3);
      }
    };
    this.tries ??= 0;
    if (first)
      pc.createOffer().then((o) => pc.setLocalDescription(o)).then(() => R2.post({ k: "sdp", to: this.id, d: { type: pc.localDescription.type, sdp: pc.localDescription.sdp } })).catch(() => this.unlink());
  }
  async signal(m) {
    if (m.k === "sdp") {
      if (m.d.type === "offer") {
        this.unlink();
        this.link(false);
      }
      const pc = this.pc;
      if (!pc) return;
      await pc.setRemoteDescription(m.d);
      for (const c of this.early?.splice(0) || []) pc.addIceCandidate(c).catch(() => {
      });
      if (m.d.type === "offer") {
        await pc.setLocalDescription(await pc.createAnswer());
        this.room.post({ k: "sdp", to: this.id, d: { type: "answer", sdp: pc.localDescription.sdp } });
      }
    } else if (this.pc?.remoteDescription) this.pc.addIceCandidate(m.c).catch(() => {
    });
    else (this.early ||= []).push(m.c);
  }
  unlink() {
    const pc = this.pc;
    this.pc = this.dc = null;
    if (pc) {
      pc.onconnectionstatechange = pc.onicecandidate = null;
      try {
        pc.close();
      } catch {
      }
    }
  }
};
var Room = class {
  constructor(app, name, o) {
    Object.assign(this, {
      app,
      name,
      o,
      calls: {},
      players: /* @__PURE__ */ new Map(),
      mine: /* @__PURE__ */ new Map(),
      makers: {},
      id: o.id || id6(),
      born: Date.now() + Math.random(),
      me: { name: o.name || "Player", data: o.data || {} },
      clock: 0,
      sent: 0,
      n: 0,
      late: o.delay ?? 0.12
    });
    this.me.id = this.id;
    const keep = {}, room = this;
    this.shared = keep;
    this.state = new Proxy(keep, {
      set(t, k, v) {
        if (Object.is(t[k], v)) return true;
        t[k] = v;
        room.post({ k: "set", s: { [k]: v } });
        return true;
      },
      deleteProperty(t, k) {
        delete t[k];
        room.post({ k: "set", s: { [k]: null } });
        return true;
      }
    });
    this.road = o.road || (o.supabase || o.socket ? new Socket(name, o) : new Tabs(name));
    this.road.got = (m) => this.take(m);
    this.road.up = () => this.hello();
    this.bye = () => this.leave();
    addEventListener("pagehide", this.bye);
  }
  get host() {
    let a = this;
    for (const p of this.players.values()) if (p.born < a.born || p.born === a.born && p.id < a.id) a = p;
    return a.id;
  }
  // the one who has been here longest
  get isHost() {
    return this.host === this.id;
  }
  get count() {
    return this.players.size + 1;
  }
  on(name, f) {
    (this.calls[name] ||= []).push(f);
    return this;
  }
  // 'join', 'leave', 'state', 'host', or your own messages
  fire(name, ...a) {
    for (const f of this.calls[name] || []) f(...a);
  }
  post(m) {
    m.f = this.id;
    this.road.send(m);
  }
  hello(to) {
    this.post({
      k: "hi",
      to,
      n: this.me.name,
      b: this.born,
      d: this.me.data,
      s: to && (this.isHost || this.players.size === 1) ? this.shared : void 0,
      w: to ? 1 : 0,
      t: [...this.mine.values()].map((s) => [s.id, s.kind, s.data])
    });
  }
  // send('shoot', { x: 3 }) to everyone, or to one player
  send(type, data, to) {
    this.post({ k: "msg", to: to?.id || to, y: type, d: data });
    return this;
  }
  // Everyone else gets to see this thing. kind: which maker they use, see room.show
  share(thing, kind = "thing", data = {}) {
    const s = { id: id6(), t: thing, kind, data, last: "" };
    this.mine.set(s.id, s);
    this.post({ k: "new", t: [[s.id, kind, data]] });
    return {
      data,
      set: (d) => {
        Object.assign(data, d);
        this.post({ k: "upd", i: s.id, d });
      },
      stop: () => {
        this.mine.delete(s.id);
        this.post({ k: "del", i: s.id });
      }
    };
  }
  // how to make someone else's thing when it appears: room.show('hero', (player, data) => app.add(model))
  show(kind, make, change) {
    this.makers[kind] = { make, change };
    for (const p of this.players.values()) for (const g of p.things.values()) if (g.kind === kind && !g.t) this.born_(p, g);
    return this;
  }
  born_(p, g) {
    const M = this.makers[g.kind];
    if (!M) return;
    g.t = M.make(p, g.data) || null;
    if (g.t) {
      g.t.still = false;
      g.t.owner = p;
    }
  }
  add(p, l) {
    for (const [id, kind, data] of l)
      if (!p.things.has(id)) {
        const g = { id, kind, data, t: null, log: [] };
        p.things.set(id, g);
        this.born_(p, g);
      }
  }
  gone(p, g) {
    p.things.delete(g.id);
    if (g.t && !g.t.gone) g.t.remove?.();
  }
  take(m, direct) {
    if (!m || m.f === this.id || m.to && m.to !== this.id) return;
    let p = this.players.get(m.f);
    if (m.k === "hi") {
      const fresh = !p;
      if (fresh) {
        if (this.o.max && this.players.size + 1 >= this.o.max && !m.w && this.isHost) {
          this.post({ k: "full", to: m.f });
          return;
        }
        this.players.set(m.f, p = new Player(this, m.f, m.n, m.b));
      }
      p.name = m.n;
      p.data = m.d || {};
      p.heard = now();
      if (!m.w) this.hello(m.f);
      if (m.s) {
        Object.assign(this.shared, m.s);
        this.fire("state", m.s);
      }
      this.add(p, m.t || []);
      if (fresh) {
        this.fire("join", p);
        this.hosted();
        if (this.id < p.id) setTimeout(() => this.players.get(p.id) === p && p.link(true), 300);
      }
      return;
    }
    if (m.k === "full") {
      this.full = true;
      this.fire("full");
      return this.leave();
    }
    if (!p) {
      if (m.k === "mv" && now() - (this.asked || 0) > 2) {
        this.asked = now();
        this.hello();
      }
      return;
    }
    p.heard = now();
    switch (m.k) {
      case "mv": {
        if (p.seq && m.q <= p.seq && p.seq - m.q < 5e3) return;
        p.seq = m.q;
        const at = now(), off = m.t - at;
        p.off = p.off === void 0 ? off : off > p.off ? off : p.off + (off - p.off) * 0.01;
        for (const e of m.l) {
          const g = p.things.get(e[0]);
          if (!g) continue;
          g.log.push({ t: m.t, v: e });
          if (g.log.length > 24) g.log.shift();
        }
        break;
      }
      case "new":
        this.add(p, m.t);
        break;
      case "del": {
        const g = p.things.get(m.i);
        if (g) this.gone(p, g);
        break;
      }
      case "upd": {
        const g = p.things.get(m.i);
        if (g) {
          Object.assign(g.data, m.d);
          this.makers[g.kind]?.change?.(g.t, m.d, p);
        }
        break;
      }
      case "msg":
        this.fire(m.y, m.d, p);
        break;
      case "set":
        for (const k in m.s)
          if (m.s[k] === null) delete this.shared[k];
          else this.shared[k] = m.s[k];
        this.fire("state", m.s, p);
        break;
      case "sdp":
      case "ice":
        p.signal(m).catch(() => {
        });
        break;
      case "bye":
        this.lost(p);
        break;
    }
    void direct;
  }
  lost(p) {
    if (!this.players.delete(p.id)) return;
    p.unlink();
    for (const g of [...p.things.values()]) this.gone(p, g);
    this.fire("leave", p);
    this.hosted();
  }
  hosted() {
    const h = this.host;
    if (h !== this.was) {
      this.was = h;
      this.fire("host", h === this.id);
    }
  }
  pack(s) {
    const t = s.t;
    if (t.gone) {
      this.mine.delete(s.id);
      this.post({ k: "del", i: s.id });
      return null;
    }
    if (t.v && t.layer !== void 0) return [s.id, r2(t.x), r2(t.y), r3(t.angle || 0), t.frame || 0, t.flip ? 1 : 0];
    const w = t.world, q = t.q;
    return [s.id, r3(w[0]), r3(w[1]), r3(w[2]), ...q.map(r3), t.playing || 0, t.speed === 1 || t.speed === void 0 ? 0 : r2(t.speed)];
  }
  tick(dt, raw) {
    this.clock += raw;
    const T2 = now();
    for (const p of [...this.players.values()]) if (T2 - p.heard > (this.o.timeout ?? 9)) this.lost(p);
    const all = this.players.size && [...this.players.values()].every((p) => p.direct), rate = all ? this.o.rate ?? 20 : Math.min(this.o.rate ?? 20, this.road.rate);
    if (this.clock > 1 / rate) {
      this.clock = 0;
      const l = [];
      for (const s of this.mine.values()) {
        const v = this.pack(s);
        if (!v) continue;
        const k = v.join();
        if (k !== s.last || this.n % 16 === 0) l.push(v);
        s.last = k;
      }
      this.n++;
      if (this.players.size && (l.length || this.n % 16 === 0)) {
        const m = { k: "mv", f: this.id, q: this.n, t: r3(T2), l };
        let relay = false;
        const txt = JSON.stringify(m);
        for (const p of this.players.values())
          if (p.direct) {
            try {
              p.dc.send(txt);
            } catch {
              relay = true;
            }
          } else relay = true;
        if (relay) this.road.send(m);
      }
    }
    for (const p of this.players.values()) {
      if (p.off === void 0) continue;
      const at = T2 + p.off - this.late - (p.direct ? 0 : 0.08);
      for (const g of p.things.values()) {
        const L = g.log, t = g.t;
        if (!t || !L.length || t.gone) continue;
        let i = L.length - 1;
        while (i > 0 && L[i].t > at) i--;
        const a = L[i], b = L[i + 1], k = b ? Math.max(0, Math.min(1, (at - a.t) / (b.t - a.t || 1))) : 0, A = a.v, B = b ? b.v : A;
        while (L.length > 2 && L[1].t < at - 0.5) L.shift();
        if (A.length < 8) {
          t.x = lerp(A[1], B[1], k);
          t.y = lerp(A[2], B[2], k);
          let d = B[3] - A[3];
          d -= Math.round(d / 6.2831853) * 6.2831853;
          t.angle = A[3] + d * k;
          if ("frame" in t) t.frame = A[4];
          if ("flip" in t) t.flip = !!A[5];
        } else {
          const far = Math.hypot(B[1] - A[1], B[2] - A[2], B[3] - A[3]) > 12;
          const f = far ? k > 0.5 ? 1 : 0 : k;
          t.at(lerp(A[1], B[1], f), lerp(A[2], B[2], f), lerp(A[3], B[3], f));
          t.q = quat.slerp(A.slice(4, 8), B.slice(4, 8), f);
          if (A[8] && t.play && t.playing !== A[8]) t.play(A[8], { fade: 0.15, speed: A[9] || 1 });
        }
      }
    }
  }
  leave() {
    if (this.left) return;
    this.left = true;
    try {
      this.post({ k: "bye" });
    } catch {
    }
    for (const p of [...this.players.values()]) {
      p.unlink();
      for (const g of [...p.things.values()]) this.gone(p, g);
    }
    this.players.clear();
    removeEventListener("pagehide", this.bye);
    this.road.close();
    this.app.extras.delete(this);
  }
  remove() {
    this.leave();
  }
};
var net = {
  // { name, max, supabase: { url, key } or socket: 'wss://...', data, rate, direct: false to always go through the server }
  async join(room, o = {}) {
    const R2 = new Room(
      this,
      String(room).toLowerCase().replace(/[^a-z0-9_-]+/g, "-").slice(0, 60),
      o
    );
    await R2.road.ok;
    this.extras.add(R2);
    R2.hello();
    await new Promise((r) => setTimeout(r, o.supabase || o.socket ? 700 : 160));
    if (R2.full) throw new Error("Tachyon: that room is full.");
    R2.hosted();
    return R2;
  }
};

// src/land.js
var spot3 = (t) => Array.isArray(t) ? t : t.world || [t.x, t.y, t.z || 0];
var Chunk = class {
  constructor(app, x, z, size, seed) {
    this.app = app;
    this.cx = x;
    this.cz = z;
    this.size = size;
    this.x = x * size;
    this.z = z * size;
    this.random = random((x * 73856093 ^ z * 19349663 ^ seed * 83492791) >>> 0);
    this.list = [];
  }
  keep(t) {
    this.list.push(t);
    return t;
  }
  put(k, o) {
    const a = o.at ? spot3(o.at) : [o.x || 0, o.y || 0, o.z || 0];
    return this.keep(this.app[k]({ ...o, at: [a[0] + this.x, a[1], a[2] + this.z], x: void 0, y: void 0, z: void 0 }));
  }
  add(what, o = {}) {
    const a = o.at ? spot3(o.at) : [o.x || 0, o.y || 0, o.z || 0];
    return this.keep(this.app.add(what, { ...o, at: [a[0] + this.x, a[1], a[2] + this.z] }));
  }
  light(o) {
    return this.keep(this.app.light({ ...o, x: (o.x || 0) + this.x, z: (o.z || 0) + this.z }));
  }
  ground(o = {}) {
    const h = o.height, s = this.size;
    return this.keep(
      this.app.ground({
        detail: h ? 24 : 1,
        ...o,
        size: s,
        at: [this.x + s / 2, o.y || 0, this.z + s / 2],
        height: h && ((x, z) => h(x + this.x + s / 2, z + this.z + s / 2))
      })
    );
  }
  // height gets world places, so squares join up
  many(what, n, init, o) {
    return this.keep(
      this.app.many(
        what,
        n,
        (s, i) => {
          init(s, i);
          s.x += this.x;
          s.z += this.z;
        },
        o
      )
    );
  }
  grass(o = {}) {
    return this.keep(this.app.grass({ size: this.size, at: [this.x + this.size / 2, 0, this.z + this.size / 2], ...o }));
  }
  remove() {
    for (const t of this.list) t.remove?.();
    this.list = [];
  }
};
for (const k of ["box", "sphere", "capsule", "cylinder", "cone", "torus", "plane", "card", "water", "mirror", "empty"])
  Chunk.prototype[k] = function(o = {}) {
    return this.put(k, o);
  };
Camera.prototype.fly = function(stops, o = {}) {
  this.mode = null;
  const S3 = stops.map((s) => Array.isArray(s) ? { at: s } : s), P = [{ at: o.from || [this.x, this.y, this.z], look: [...this.target], fov: this.fov }, ...S3.map((s) => ({ ...s }))];
  for (let i2 = 1; i2 < P.length; i2++) {
    P[i2].look = P[i2].look ? spot3(P[i2].look) : P[i2 - 1].look;
    P[i2].fov ||= P[i2 - 1].fov;
    P[i2].at = spot3(P[i2].at);
  }
  const cat = (a, b, c, d, t2) => 0.5 * (2 * b + (c - a) * t2 + (2 * a - 5 * b + 4 * c - d) * t2 * t2 + (3 * b - a - 3 * c + d) * t2 * t2 * t2), app = this.app, me = this;
  let i = 0, t = 0;
  this.flight?.stop(false);
  return new Promise((done) => {
    const F = this.flight = {
      stop(ok = true) {
        app.extras.delete(F);
        if (me.flight === F) me.flight = null;
        done(ok);
      },
      tick(dt) {
        const n = P.length - 1, T2 = P[i + 1].time ?? o.time ?? 2;
        t += dt / T2;
        if (t >= 1) {
          t = 0;
          i++;
          P[i].then?.();
          if (i >= n) {
            me.at(...P[n].at);
            me.target = [...P[n].look];
            me.fov = P[n].fov;
            return F.stop();
          }
        }
        const e = n === 1 || o.ease !== false && (i === 0 || i === n - 1) ? n === 1 ? t * t * (3 - 2 * t) : i === 0 ? t * t * (2 - t) : t + t * t * (1 - t) : t, q = (k) => {
          const g = (j) => P[clamp(j, 0, n)][k];
          return [0, 1, 2].map((c) => cat(g(i - 1)[c], g(i)[c], g(i + 1)[c], g(i + 2)[c], e));
        };
        const a = q("at");
        me.x = a[0];
        me.y = a[1];
        me.z = a[2];
        me.target = q("look");
        me.fov = lerp(P[i].fov, P[i + 1].fov, e);
        app.wake();
      }
    };
    app.extras.add(F);
  });
};
var Tiles = class {
  // a map made of small pictures, with walls you can't walk through
  constructor(app, o) {
    const M = this.map = typeof o.map === "string" ? o.map.trim().split("\n").map((l) => [...l]) : o.map.map((r) => [...r]), s = this.size = o.size || 32, img = o.image, cols = o.cols || (img ? Math.floor((img.width || img.bitmap.width) / (o.from || s)) : 1), rows = img ? Math.floor((img.height || img.bitmap.height) / (o.from || s)) : 1, look = o.tiles || {}, cells = [];
    this.app = app;
    this.x = o.x || 0;
    this.y = o.y || 0;
    this.walls = new Set((o.solid === void 0 ? Object.keys(look).filter((k) => look[k]?.solid) : [].concat(o.solid)).map(String));
    M.forEach(
      (r, y) => r.forEach((c, x) => {
        const L = look[c], n = L?.frame ?? (typeof c === "number" ? c : typeof L === "number" ? L : null);
        if (c === " " || c === "." && !L || c === -1 || n === null && !L) return;
        cells.push([x, y, n, L]);
      })
    );
    this.rows = M.length;
    this.cols = Math.max(...M.map((r) => r.length));
    const dot2 = img || (() => {
      const c = document.createElement("canvas");
      c.width = c.height = 8;
      const g = c.getContext("2d");
      g.fillStyle = "#fff";
      g.fillRect(0, 0, 8, 8);
      return c;
    })();
    this.cells = cells;
    this.g = cells.length ? app.sprites(
      cells.length,
      dot2,
      (q, i) => {
        const [x, y, n, L] = cells[i];
        q.x = this.x + (x + 0.5) * s;
        q.y = this.y + (y + 0.5) * s;
        q.w = q.h = s + (img ? 0 : 0.5);
        if (img && n !== null) {
          const a = n % cols, b = Math.floor(n / cols), e = 0.02;
          q.uv = [(a + e) / cols, (b + e) / rows, (a + 1 - e) / cols, (b + 1 - e) / rows];
        }
        if (L?.color || typeof L === "string") q.color = L.color || L;
      },
      { z: o.z ?? -10, pixel: o.pixel }
    ) : null;
  }
  at(x, y) {
    return this.map[Math.floor((y - this.y) / this.size)]?.[Math.floor((x - this.x) / this.size)];
  }
  solid(x, y) {
    const c = this.at(x, y);
    return c !== void 0 && this.walls.has(String(c));
  }
  // move something of size w by h, stopping at walls. Gives { x, y, left, right, up, down } saying what it touched
  move(t, dx, dy, w = t.w || 20, h = t.h || 20) {
    const s = this.size, hit = { left: false, right: false, up: false, down: false }, hw = w / 2 - 0.01, hh = h / 2 - 0.01, free = (x2, y2) => {
      for (let a = -hw; ; a = Math.min(hw, a + s * 0.9)) {
        for (let b = -hh; ; b = Math.min(hh, b + s * 0.9)) {
          if (this.solid(x2 + a, y2 + b)) return false;
          if (b >= hh) break;
        }
        if (a >= hw) break;
      }
      return true;
    };
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / (s * 0.45)));
    let x = t.x, y = t.y;
    for (let i = 0; i < n; i++) {
      const X = x + dx / n, Y = y + dy / n;
      if (free(X, y)) x = X;
      else {
        hit[dx > 0 ? "right" : "left"] = true;
        x = dx > 0 ? Math.floor((x + hw - this.x + dx / n) / s) * s + this.x - hw - 0.011 : Math.ceil((x - hw - this.x + dx / n) / s) * s + this.x + hw + 0.011;
        dx = 0;
      }
      if (free(x, Y)) y = Y;
      else {
        hit[dy > 0 ? "down" : "up"] = true;
        y = dy > 0 ? Math.floor((y + hh - this.y + dy / n) / s) * s + this.y - hh - 0.011 : Math.ceil((y - hh - this.y + dy / n) / s) * s + this.y + hh + 0.011;
        dy = 0;
      }
    }
    t.x = x;
    t.y = y;
    return hit;
  }
  find(c) {
    for (let y = 0; y < this.rows; y++)
      for (let x = 0; x < this.map[y].length; x++)
        if (String(this.map[y][x]) === String(c)) return { x: this.x + (x + 0.5) * this.size, y: this.y + (y + 0.5) * this.size };
    return null;
  }
  remove() {
    this.g?.remove();
    this.g = null;
  }
};
var land = {
  // app.endless({ size: 60, around: player, far: 2, make: c => { c.ground(); c.box({ at: [5, 1, 8] }) } }): squares appear ahead and go away behind
  endless(o) {
    const app = this, L = /* @__PURE__ */ new Map(), size = o.size || 60, far = o.far ?? 2, E = {
      chunks: L,
      get: (x, z) => L.get(Math.floor(x / size) + "," + Math.floor(z / size)),
      tick() {
        const p = o.around ? spot3(o.around) : [app.camera.x, 0, app.camera.z], X = Math.floor(p[0] / size), Z = Math.floor(p[2] / size), row = o.line;
        for (const [k, c] of L)
          if (Math.abs(c.cx - X) > far + (row === "x" ? o.behind ?? 1 : 1) || Math.abs(c.cz - Z) > far + 1) {
            o.gone?.(c);
            c.remove();
            L.delete(k);
          }
        let best = null, d = 1e9;
        for (let x = -far; x <= far; x++)
          for (let z = -far; z <= far; z++) {
            if (row === "x" && z || row === "z" && x) continue;
            const k = X + x + "," + (Z + z);
            if (L.has(k)) continue;
            const q = x * x + z * z;
            if (q < d) {
              d = q;
              best = [X + x, Z + z, k];
            }
          }
        if (best) {
          const c = new Chunk(app, best[0], best[1], size, o.seed ?? 1);
          L.set(best[2], c);
          o.make(c);
          return d;
        }
        return null;
      },
      remove() {
        for (const c of L.values()) c.remove();
        L.clear();
        app.extras.delete(E);
      }
    };
    this.extras.add(E);
    for (let i = 0; i < (o.first ?? 9); i++) if (E.tick() === null) break;
    return E;
  },
  // app.tiles({ map: '####\n#..#\n####', size: 32, tiles: { '#': { color: '#456', solid: true } } }), or a sheet: { image, map: [[0, 1, 2]], solid: [1] }
  tiles(o) {
    return new Tiles(this, o);
  }
};

// src/app.js
var MATERIAL = [
  "rough",
  "metal",
  "glow",
  "glowPower",
  "map",
  "normalMap",
  "roughMap",
  "glowMap",
  "aoMap",
  "bump",
  "ao",
  "cut",
  "see",
  "sides",
  "unlit",
  "toon",
  "leaf",
  "coat",
  "coatRough",
  "tile",
  "offset",
  "surface",
  "shape",
  "values",
  "wet"
];
var EASE = {
  linear: (t) => t,
  in: (t) => t ** 3,
  out: (t) => 1 - (1 - t) ** 3,
  inOut: (t) => t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2,
  back: (t) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2,
  elastic: (t) => t <= 0 ? 0 : t >= 1 ? 1 : 2 ** (-10 * t) * Math.sin((t * 10 - 0.75) * 2.0944) + 1,
  bounce: (t) => {
    const n = 7.5625, d = 2.75;
    return t < 1 / d ? n * t * t : t < 2 / d ? n * (t -= 1.5 / d) * t + 0.75 : t < 2.5 / d ? n * (t -= 2.25 / d) * t + 0.9375 : n * (t -= 2.625 / d) * t + 0.984375;
  }
};
var KIND = { glow: 0, dot: 1, smoke: 2, sparkle: 3, ring: 4, square: 5, star: 6 };
var FX = {
  sparks: {
    count: 26,
    life: [0.25, 0.7],
    speed: [3, 9],
    size: [0.09, 0.02],
    gravity: 12,
    drag: 1,
    color: ["#fff3c4", "#ff7a1a"],
    kind: "dot",
    add: 1,
    stretch: 1,
    bright: 5
  },
  dust: {
    count: 14,
    life: [0.4, 0.9],
    speed: [0.4, 1.8],
    size: [0.25, 0.8],
    gravity: -0.4,
    drag: 3,
    color: ["#cbb9a2aa", "#cbb9a200"],
    kind: "smoke",
    spread: 0.9
  },
  smoke: {
    count: 10,
    life: [1, 2.4],
    speed: [0.5, 1.6],
    size: [0.5, 2.2],
    gravity: -1,
    drag: 1.2,
    color: ["#5a5a60cc", "#8a8a9000"],
    kind: "smoke",
    spread: 0.5,
    spin: 0.2
  },
  fire: {
    count: 16,
    life: [0.3, 0.8],
    speed: [0.8, 2.4],
    size: [0.55, 0.08],
    gravity: -3,
    drag: 0.6,
    color: ["#ffb040", "#ff2a00"],
    kind: "glow",
    add: 1,
    bright: 3,
    spread: 0.35,
    radius: 0.15
  },
  magic: {
    count: 22,
    life: [0.5, 1.2],
    speed: [0.6, 3],
    size: [0.26, 0.02],
    gravity: -1,
    drag: 1.6,
    color: ["#9ff0ff", "#7a5cff"],
    kind: "sparkle",
    add: 1,
    bright: 4,
    spin: 0.5
  },
  confetti: {
    count: 60,
    life: [1.4, 2.8],
    speed: [4, 9],
    size: [0.16, 0.14],
    gravity: 7,
    drag: 1.6,
    color: "party",
    kind: "square",
    spin: 1
  },
  stars: {
    count: 16,
    life: [0.5, 1],
    speed: [2, 5],
    size: [0.3, 0.05],
    gravity: 5,
    drag: 1,
    color: ["#ffe066", "#ffb020"],
    kind: "star",
    spin: 0.6,
    bright: 1.5
  },
  splash: {
    count: 26,
    life: [0.35, 0.9],
    speed: [2, 6],
    size: [0.12, 0.04],
    gravity: 14,
    drag: 0.4,
    color: ["#dff6ff", "#8fd3ff"],
    kind: "dot",
    spread: 0.45
  },
  ring: {
    count: 1,
    life: [0.5, 0.5],
    speed: [0, 0],
    size: [0.3, 5],
    gravity: 0,
    drag: 0,
    color: ["#ffffffcc", "#ffffff00"],
    kind: "ring",
    add: 1,
    bright: 1
  },
  bubbles: {
    count: 10,
    life: [1, 2.2],
    speed: [0.3, 1],
    size: [0.1, 0.22],
    gravity: -1.4,
    drag: 1,
    color: ["#ffffff66", "#ffffff22"],
    kind: "ring"
  },
  snow: {
    count: 1,
    life: [7, 10],
    speed: [0.1, 0.5],
    size: [0.09, 0.09],
    gravity: 0.1,
    drag: 0.2,
    color: ["#ffffff", "#ffffffcc"],
    kind: "dot",
    radius: 14,
    down: true
  },
  rain: {
    count: 3,
    life: [0.8, 1.1],
    speed: [16, 20],
    size: [0.03, 0.03],
    gravity: 4,
    drag: 0,
    color: ["#bcd6ea88", "#bcd6ea55"],
    kind: "dot",
    stretch: 1,
    radius: 13,
    down: true,
    spread: 0.02
  }
};
var SKIES = {
  day: { sun: [38, 55], clouds: 0.42 },
  morning: { sun: [13, 80], clouds: 0.4, haze: 1.6 },
  sunset: { sun: [5.5, 250], clouds: 0.52, haze: 2.4 },
  dusk: { sun: [0.4, 255], clouds: 0.4, haze: 1.8, exposure: 1.5 },
  night: { night: true, sun: [42, 140], clouds: 0.3 },
  overcast: { sun: [50, 60], clouds: 1.05, sunPower: 0.25, haze: 5 },
  clear: { sun: [48, 40], clouds: 0 },
  space: { space: true, sun: [30, 60] },
  studio: { studio: true }
};
var VERSION = "2.1.0";
var wait = (s) => new Promise((r) => setTimeout(r, s * 1e3));
var base = import.meta.url;
async function create(target, o = {}) {
  if (target && typeof target === "object" && !(target instanceof HTMLElement)) {
    o = target;
    target = o.canvas || o.in;
  }
  if (typeof target === "string") target = document.querySelector(target);
  let c = target;
  if (!(c instanceof HTMLCanvasElement)) {
    c = document.createElement("canvas");
    c.style.cssText = target ? "display:block;width:100%;height:100%" : "display:block;position:fixed;inset:0;width:100%;height:100%";
    if (!target) document.body.style.margin = 0;
    (target || document.body).append(c);
  }
  const phone = matchMedia("(pointer: coarse)").matches && Math.min(screen.width, screen.height) < 1100, q = o.quality && o.quality !== "auto" ? o.quality : phone ? "medium" : "high", S3 = { ...PRESET[q] };
  for (const k of [
    "shadows",
    "shadowSize",
    "cascades",
    "shadowDistance",
    "shadowEvery",
    "softShadows",
    "msaa",
    "post",
    "hdr",
    "ao",
    "capacity",
    "transparent",
    "lowPower",
    "dpr",
    "lodBias",
    "minSize",
    "occlusion",
    "squeeze",
    "small",
    "scale",
    "crisp"
  ])
    if (o[k] !== void 0) S3[k] = o[k];
  if (o.transparent && o.post === void 0) S3.post = false;
  const fell = phone && (!o.quality || o.quality === "auto") && o.guard !== false ? await guard() : 0;
  if (fell) {
    S3.dpr = Math.min(S3.dpr, [2, 1.5, 1.25, 1][fell]);
    S3.shadowSize = Math.min(S3.shadowSize, 1024);
    S3.cascades = 1;
    if (fell > 1) {
      S3.msaa = 1;
      S3.squeeze = true;
    }
    if (fell > 2) S3.shadows = false;
    console.info(`Tachyon: the page did not close properly last time, so it starts lighter (step ${fell} of 3).`);
  }
  const want = o.backend || "auto";
  let r = null, why = "";
  const gpu = async () => {
    try {
      r = await GPU.make(c, S3);
    } catch (e) {
      why = " " + e.message;
    }
  };
  if (want === "webgpu" || want === "auto" && !APPLE) await gpu();
  if (!r && want !== "webgpu") r = GL.make(c, S3);
  if (!r && want === "auto" && APPLE) await gpu();
  if (!r) throw new Error("Tachyon: this browser has neither WebGPU nor WebGL 2, so it cannot draw." + why);
  const app = new App(c, r, S3, { ...o, quality: o.quality || "auto", preset: q });
  app.fell = fell;
  if (o.sky !== void 0) app.sky(o.sky);
  if (o.physics) await app.usePhysics(o.physics === true ? {} : o.physics);
  if (o.start !== false) app.start();
  return app;
}
async function guard() {
  if (guard.fell !== void 0) return guard.fell;
  guard.fell = 0;
  try {
    const K = "tachyon:alive:" + location.pathname, L = navigator.locks, id = "tachyon:" + Math.random().toString(36).slice(2), put = (o) => localStorage.setItem(K, JSON.stringify(o)), g = JSON.parse(localStorage.getItem(K) || "null"), now2 = Date.now();
    if (g?.open && L?.query && (await L.query()).held.some((l) => l.name === g.id)) return 0;
    const quick = g?.open && now2 - g.t < 36e5, fell = guard.fell = Math.min(3, Math.max(0, (g?.fell || 0) + (quick ? 1 : g && !g.open && g.long ? -1 : 0)));
    let from = now2, let_go = null;
    const hold = () => {
      if (L?.request && !let_go)
        L.request(
          id,
          () => new Promise((r) => {
            let_go = r;
          })
        ).catch(() => {
        });
    }, beat = (open) => put({ open, id, t: Date.now(), fell, long: Date.now() - from > 18e4 }), bye = () => {
      beat(false);
      let_go?.();
      let_go = null;
    };
    hold();
    beat(true);
    let timer = setInterval(() => {
      if (!document.hidden) beat(true);
    }, 5e3);
    addEventListener("pagehide", () => {
      clearInterval(timer);
      timer = 0;
      bye();
    });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) beat(false);
      else {
        hold();
        beat(true);
      }
    });
    addEventListener("pageshow", (e) => {
      if (e.persisted) {
        from = Date.now();
        hold();
        beat(true);
        timer ||= setInterval(() => {
          if (!document.hidden) beat(true);
        }, 5e3);
      }
    });
    return fell;
  } catch {
    return 0;
  }
}
var APPLE = typeof navigator !== "undefined" && (/iP(hone|ad|od)/.test(navigator.userAgent) || navigator.maxTouchPoints > 1 && /Mac/.test(navigator.platform));
var PRESET = {
  low: {
    shadowSize: 1024,
    cascades: 1,
    shadowDistance: 45,
    shadowEvery: [2],
    softShadows: false,
    ao: false,
    msaa: 1,
    dpr: 1.5,
    hdr: false
  },
  medium: {
    shadowSize: 1536,
    cascades: 2,
    shadowDistance: 60,
    shadowEvery: [1, 3],
    softShadows: false,
    ao: false,
    msaa: 4,
    dpr: 2,
    hdr: false
  },
  high: { shadowSize: 2048, cascades: 3, shadowDistance: 80, shadowEvery: [1, 2, 3], ao: true, msaa: 4, dpr: 2 },
  ultra: { shadowSize: 4096, cascades: 4, shadowDistance: 140, shadowEvery: [1, 1, 2, 2], ao: true, msaa: 4, dpr: 3 }
};
var App = class {
  constructor(canvas2, renderer, set, opt) {
    this.canvas = canvas2;
    this.renderer = renderer;
    this.opt = opt;
    this.base = base;
    this.world = new World(set, opt.core === false ? null : Core.make());
    this.maxTexture = 4096;
    this.time = 0;
    this.dt = 0;
    this.frames = 0;
    this.fps = 60;
    this.speed = 1;
    this.paused = false;
    this.calls = [];
    this.fixedCalls = [];
    this.byEntity = /* @__PURE__ */ new Map();
    this.family = /* @__PURE__ */ new Set();
    this.familyOrder = null;
    this.ending = /* @__PURE__ */ new Set();
    this.tweens = /* @__PURE__ */ new Set();
    this.timers = /* @__PURE__ */ new Set();
    this.emitters = /* @__PURE__ */ new Set();
    this.labels = /* @__PURE__ */ new Set();
    this.extras = /* @__PURE__ */ new Set();
    this.cache = /* @__PURE__ */ new Map();
    this.mcache = /* @__PURE__ */ new Map();
    this.meshes = {};
    this.dirty = 3;
    this.loading = { done: 0, total: 0 };
    this.assets = /* @__PURE__ */ new Map();
    this.view = { x: 0, y: 0, zoom: 1, angle: 0 };
    this.dpr = 1;
    this.width = 1;
    this.height = 1;
    this.physics = null;
    this.cost = 0;
    this.sheet = new Sheet(this.world);
    this.sheet.app = this;
    this.flat = new Layer(this, false);
    this.top = new Layer(this, true);
    this.top.order = 1e3;
    this.world.lists = [];
    const d = this.dot = typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(64, 64) : Object.assign(document.createElement("canvas"), { width: 64, height: 64 }), g = d.getContext("2d"), G = g.createRadialGradient(32, 32, 0, 32, 32, 31);
    G.addColorStop(0, "#fff");
    G.addColorStop(0.4, "rgba(255,255,255,.8)");
    G.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = G;
    g.fillRect(0, 0, 64, 64);
    this.camera = new Camera(this);
    this.sound = new Sound(this);
    this.input = new Input(this);
    this.ui = new UI(this);
    this.shapes = shapes;
    this.sky("day", true);
    this.world.force3D = false;
    this.watch();
    this.resize();
    this.ro = new ResizeObserver(() => {
      this.resize();
      this.wake();
    });
    this.ro.observe(canvas2);
    this.hid = () => {
      this.last = 0;
    };
    document.addEventListener("visibilitychange", this.hid);
  }
  watch() {
    this.renderer.wake = () => this.wake();
    this.renderer.lostCall = async () => {
      console.warn("Tachyon: the graphics device was reset. Rebuilding the picture.");
      for (let i = 0; i < 5; i++) {
        await wait(0.3 * (i + 1));
        try {
          const r = this.renderer.kind === "WebGPU" ? await GPU.make(this.canvas, this.world.set) : GL.make(this.canvas, this.world.set);
          if (r) {
            this.renderer.lostCall = null;
            for (const e of this.world.eyes) e.gl = e.gpu = null;
            for (const q of this.world.splats) q.gl = q.gpu = null;
            this.renderer = r;
            this.watch();
            this.world.resend();
            this.dirty = 3;
            return;
          }
        } catch {
        }
      }
      console.error("Tachyon: the graphics device did not come back.");
    };
  }
  get backend() {
    return this.renderer.kind;
  }
  // how it is running here, in a few lines of text you can copy
  report() {
    const S3 = this.world.set, R2 = this.renderer, n = navigator;
    return [
      `Tachyon ${VERSION}, ${R2.kind}, ${R2.chip || "chip not told"}`,
      `${this.width}x${this.height} at ${this.dpr}, picture ${Math.round((S3.scale || 1) * 100)}%, ${this.opt.quality === "auto" ? "auto " + this.opt.preset : this.opt.quality}${this.fell ? ", lighter start " + this.fell : ""}`,
      `${Math.round(this.fps)} a second, ${this.cost.toFixed(2)} ms of processor, about ${this.memory} MB, late ${Math.round((R2.late || 0) * 100)}%`,
      `${this.world.items} things, ${R2.stats?.draws ?? this.world.draws} draws, shadows ${S3.shadows ? S3.cascades + "x" + S3.shadowSize : "off"}, smooth edges ${S3.msaa}, core ${this.world.core ? "on" : "off"}`,
      n.userAgent
    ].join("\n");
  }
  get memory() {
    return Math.round((this.renderer.memory + (this.world.core?.memory.buffer.byteLength || 0)) / 1e6);
  }
  // about how much is in use, in megabytes
  resize() {
    const c = this.canvas, w = c.clientWidth || c.width, h = c.clientHeight || c.height, d = this.opt.pixels ? 1 : Math.min(devicePixelRatio || 1, this.world.set.dpr || 2);
    const W = this.opt.pixels ? c.width : Math.max(1, Math.round(w * d)), H = this.opt.pixels ? c.height : Math.max(1, Math.round(h * d));
    if (c.width !== W) c.width = W;
    if (c.height !== H) c.height = H;
    const changed = this.width !== w || this.height !== h || this.dpr !== d;
    this.width = this.opt.pixels ? c.width : w;
    this.height = this.opt.pixels ? c.height : h;
    this.dpr = this.world.dpr = d;
    this.dirty = 2;
    if (changed) this.calls_("resize");
  }
  calls_(n) {
    this.hooks?.[n]?.forEach((f) => f());
  }
  onResize(f) {
    ((this.hooks ||= {}).resize ||= []).push(f);
    f();
    return this;
  }
  // ---------- the loop ----------
  start() {
    if (this.running) return this;
    this.running = true;
    this.last = 0;
    const tick = (now2) => {
      if (!this.running) return;
      this.raf = requestAnimationFrame(tick);
      if (document.hidden) {
        this.last = 0;
        return;
      }
      if (!this.renderer.ready()) {
        this.held = (this.held || 0) + 1;
        return;
      }
      const raw = this.last ? (now2 - this.last) / 1e3 : 1 / 60;
      if (this.opt.maxFps && raw < 1 / this.opt.maxFps - 2e-3) return;
      this.last = now2;
      this.adapt(raw);
      this.frame(Math.min(raw, 0.1));
      this.renderer.track?.();
    };
    this.raf = requestAnimationFrame(tick);
    return this;
  }
  stop() {
    this.running = false;
    cancelAnimationFrame(this.raf);
    return this;
  }
  pause() {
    this.paused = true;
    return this;
  }
  resume() {
    this.paused = false;
    return this;
  }
  update(f) {
    this.calls.push(f);
    return () => {
      this.calls = this.calls.filter((x) => x !== f);
    };
  }
  // f(dt, time) before every picture
  fixed(f) {
    this.fixedCalls.push(f);
    return () => {
      this.fixedCalls = this.fixedCalls.filter((x) => x !== f);
    };
  }
  // f(1/60) with every physics step
  wake() {
    this.dirty = Math.max(this.dirty, 2);
  }
  frame(raw = 1 / 60) {
    const t0 = performance.now(), W = this.world, dt = this.dt = this.paused ? 0 : raw * this.speed;
    this.time += dt;
    W.time = this.time;
    W.dt = dt;
    this.frames++;
    this.input.begin();
    if (this.timers.size && dt) {
      for (const t of [...this.timers])
        if (this.time >= t.at) {
          if (t.every) {
            t.at += t.every;
            if (t.at < this.time) t.at = this.time + t.every;
          } else this.timers.delete(t);
          t.f();
        }
    }
    if (this.tweens.size) for (const t of [...this.tweens]) t.tick(t.real ? raw : dt);
    for (const f of this.calls) f(dt, this.time);
    if (this.physics) {
      if (dt) this.physics.update(dt);
    } else if (this.fixedCalls.length && dt) {
      this.fa = (this.fa || 0) + Math.min(dt, 0.1);
      while (this.fa >= 1 / 60) {
        this.fa -= 1 / 60;
        for (const f of this.fixedCalls) f(1 / 60);
      }
    }
    if (this.extras.size) for (const e of this.extras) e.tick(dt, raw);
    if (this.family.size) {
      if (!this.familyOrder) {
        const deep = (t) => {
          let n = 0;
          for (let p = t.up; p; p = p.up) n++;
          return n;
        };
        this.familyOrder = [...this.family].sort((a, b) => deep(a) - deep(b));
      }
      for (const t of this.familyOrder) t.settle();
    }
    for (const l of W.lights) if (l.up) l.settle();
    if (this.emitters.size && dt) for (const e of [...this.emitters]) e.tick(dt);
    if (this.ending.size) {
      for (const t of [...this.ending])
        if (this.time >= t.ends) {
          this.ending.delete(t);
          if (t.ends) t.fire("end", t.playing);
        }
    }
    for (const n of this.flat.nodes) if (n.anim) n.tick(dt);
    this.camera.update(raw);
    if (this.labels.size) for (const l of this.labels) l.place();
    this.flat.flush();
    this.top.flush();
    const L = W.lists;
    L.length = 0;
    if (this.groups2?.length) L.push(...this.groups2);
    if (this.flat.n) L.push(this.flat);
    if (this.top.n) L.push(this.top);
    if (L.length > 1) L.sort((a, b) => a.order - b.order);
    const busy = !this.opt.lazy || this.dirty > 0 || W.moved || W.itHi >= W.itLo || W.matHi >= W.matLo || L.some((l) => l.dirty) || this.tweens.size || W.fns.some((f) => f.on) || W.anims.some((a) => a.speed > 1e-3) || W.partEnd > this.time || this.moving();
    if (busy && !this.skip) {
      this.renderer.frame(W, this.canvas.width, this.canvas.height);
      if (this.dirty > 0) this.dirty--;
    }
    this.sound.ears();
    if (!W.keepLines) W.lineCount = 0;
    this.input.end();
    this.cost += (performance.now() - t0 - this.cost) * 0.1;
    return this;
  }
  moving() {
    const c = this.world.camera, k = c.eye.join() + c.target.join() + c.fov + this.view.x + "," + this.view.y + "," + this.view.zoom + this.view.angle, m = k !== this.seen;
    this.seen = k;
    return m;
  }
  // Keep it smooth. When the graphics chip can't keep up, the 3D picture gets a little smaller and is sharpened back up, one small
  // step at a time. If that isn't enough, the dearest extras go first. A step that turned out too much is not tried again for a while.
  adapt(raw) {
    this.fps += (1 / Math.max(raw, 1e-3) - this.fps) * 0.06;
    if (this.opt.quality !== "auto" || this.opt.lazy) return;
    const S3 = this.world.set, R2 = this.renderer, A = this.pace ||= { slow: 0, quick: 0, rest: 90, wait: 300, top: 1, log: [] }, s = S3.scale || 1;
    if (A.rest-- > 0) return;
    const behind = raw > 1 / 50 && (this.cost < 9 || R2.late > 0.5);
    A.slow = behind ? A.slow + 1 : Math.max(0, A.slow - 0.6);
    A.quick = raw < 1 / 56 && R2.late < 0.4 ? A.quick + 1 : Math.max(0, A.quick - 4);
    if (A.slow > 18) {
      A.slow = 0;
      A.quick = 0;
      A.rest = 30;
      if (A.rose) {
        A.top = A.rose;
        A.wait = Math.min(A.wait * 2, 7200);
        A.rose = 0;
      }
      if (s > 0.61) S3.scale = Math.max(0.6, Math.round((s - (R2.late > 0.8 ? 0.14 : 0.08)) * 100) / 100);
      else if (S3.ao) S3.ao = false;
      else if (this.world.air) this.world.air = null;
      else if (S3.softShadows !== false) S3.softShadows = false;
      else if (S3.cascades > 1) {
        S3.cascades--;
        this.world.shadowAge++;
      } else if (S3.msaa > 1 && s <= 0.61 && R2.late > 0.7) S3.msaa = 1;
    } else if (A.quick > A.wait && s < 1) {
      A.quick = 0;
      A.rest = 20;
      A.rose = s;
      S3.scale = Math.min(1, Math.round((s + 0.08) * 100) / 100);
    } else if (A.rose && A.quick > 120) A.rose = 0;
  }
  // ---------- things ----------
  mesh(geo) {
    return this.world.addMesh(geo);
  }
  material(props2) {
    return this.world.addMaterial(this.maps(props2));
  }
  maps(p) {
    const o = { ...p };
    for (const [k, data] of [
      ["map", false],
      ["glowMap", false],
      ["normalMap", true],
      ["roughMap", true],
      ["aoMap", true]
    ])
      if (o[k]) {
        const had = o[k].srgb !== void 0;
        o[k] = this.texture(o[k], { data, pixel: p.pixel, wrap: p.wrap });
        if (!had && o[k].loose === void 0) o[k].loose = true;
      }
    delete o.pixel;
    delete o.wrap;
    return o;
  }
  materialFor(p) {
    const key = MATERIAL.filter((k) => p[k] !== void 0 && p[k] !== null).map((k) => {
      const v = p[k];
      return k + ":" + (typeof v === "function" || v && typeof v === "object" && !Array.isArray(v) ? this.idOf(v) : v);
    }).join("|") || "plain";
    let m = this.mcache.get(key);
    if (!m) {
      const o = {};
      for (const k of [...MATERIAL, "pixel", "wrap"]) if (p[k] !== void 0 && p[k] !== null) o[k] = p[k];
      this.mcache.set(key, m = this.material(o));
    }
    return m;
  }
  idOf(o) {
    const m = this.ids ||= /* @__PURE__ */ new WeakMap();
    let i = m.get(o);
    if (!i) m.set(o, i = "#" + (this.idn = (this.idn || 0) + 1));
    return i;
  }
  seeThrough(m) {
    return m.ghost ||= this.world.addMaterial({ ...m.v, see: true });
  }
  texture(src, o = {}) {
    if (src && src.id !== void 0 && "srgb" in src) return src;
    if (src?.texture?.eye) return src.texture;
    const W = this.world, key = (typeof src === "string" ? src : this.idOf(src)) + (o.data ? "d" : "") + (o.pixel ? "p" : "") + (o.wrap || "");
    let t = this.cache.get(key);
    if (t) return t;
    if (src instanceof Picture) src = src.bitmap;
    if (typeof src !== "string") {
      t = W.addTexture(src, o);
      this.cache.set(key, t);
      return t;
    }
    t = W.addTexture({ data: new Uint8Array(o.data ? [128, 128, 255, 255] : [190, 190, 190, 255]), width: 1, height: 1 }, o);
    this.cache.set(key, t);
    this.load(src).then((p) => {
      mean(Object.assign(t, { source: p.bitmap }));
      W.setTexture(t, p.bitmap);
      this.wake();
    }).catch((e) => console.error(e.message));
    return t;
  }
  place(t, o) {
    if (o.at) [t.x, t.y, t.z] = o.at.world || o.at;
    else {
      if (o.x) t.x = o.x;
      if (o.y) t.y = o.y;
      if (o.z) t.z = o.z;
    }
    if (o.scale !== void 0) t.scale = o.scale;
    if (o.turnX || o.turnY || o.turnZ) {
      t._r = [o.turnX || 0, o.turnY || 0, o.turnZ || 0];
      t.wr();
    }
    if (o.q) t.q = o.q;
    if (o.color !== void 0) t.color = o.color;
    if (o.alpha !== void 0) t.alpha = o.alpha;
    if (o.shadow === false) t.shadow = false;
    if (o.visible === false) t.visible = false;
    if (o.name) t.name = o.name;
    if (o.up) o.up.add(t);
    for (const k of ["tap", "press", "over", "out", "hit", "drag"]) if (o["on" + k]) t.on(k, o["on" + k]);
    if (o.body) {
      if (this.physics) this.physics.add(t, o.body);
      else {
        this.waitBodies ||= [];
        this.waitBodies.push([t, o.body]);
        if (!this.warned) {
          this.warned = true;
          queueMicrotask(
            () => this.physics || console.warn("Tachyon: a thing has a body, but physics is off. Use create({ physics: true }).")
          );
        }
      }
    }
    return t;
  }
  // app.add(mesh, { material... }) or app.add(model, {...}), or a list of parts
  add(what, o = {}) {
    if (what instanceof Thing) return what;
    if (typeof what === "string") {
      if (shapes[what] && this[what]) return this[what](o);
      throw new Error(
        `Tachyon: add() needs a loaded model or a shape, not "${what.slice(0, 40)}". Load the file first: app.add(await app.load('tree.glb')).`
      );
    }
    if (!what) throw new Error("Tachyon: add() was given nothing. Did the model finish loading? Use await app.load(...).");
    const W = this.world, t = new Thing(this, W.entity());
    this.byEntity.set(t.e, t);
    const s = Array.isArray(o.size) ? o.size : [o.size ?? 1, o.size ?? 1, o.size ?? 1], own2 = MATERIAL.some((k) => o[k] !== void 0);
    if (what instanceof Model) {
      t.model = what;
      t.kind = "model";
      let j = 0;
      if (what.skin) {
        const a = t.anim = {
          clip: what.clips.get("rest"),
          start: this.time,
          speed: 1,
          loop: true,
          at: W.addJoints(what.skin.joints),
          joints: what.skin.joints,
          fade: 0,
          fadeStart: 0,
          from: null
        };
        W.anims.push(a);
        W.animDirty = true;
        j = a.at + 1;
      }
      let k = 1;
      if (o.height) k = o.height / what.height;
      else if (o.fit) k = o.fit / Math.max(what.width, what.height, what.depth);
      if (o.height || o.fit) {
        t.fitted = k;
      }
      for (const p of what.parts)
        t.items.push(
          W.item(
            t.e,
            p.mesh,
            o.material || (own2 ? this.materialFor(o) : p.mat),
            s.map((v) => v * k),
            4294967295,
            j
          )
        );
      if (o.play) t.play(o.play === true ? [...what.clips.keys()][1] || "rest" : o.play, { fade: 0 });
    } else {
      const parts = Array.isArray(what) ? what : [{ mesh: what, mat: o.material || this.materialFor(o) }];
      for (const p of parts) t.items.push(W.item(t.e, p.mesh, p.mat || p.material, s));
      t.kind = parts[0].mesh.kind || "model";
    }
    return this.place(t, o);
  }
  make(name, key, build, o) {
    const id = name + key, m = this.meshes[id] ||= Object.assign(this.mesh(build()), { kind: name });
    return this.add(m, o);
  }
  // round: soft corners as a share of the box. bevel: soft edges of a real width, for long or flat boxes.
  box(o = {}) {
    if (o.bevel) {
      const z = Array.isArray(o.size) ? o.size : [o.size ?? 1, o.size ?? 1, o.size ?? 1];
      return this.make("box", "b" + z + "|" + o.bevel, () => shapes.bevel(z, o.bevel), o);
    }
    const r = o.round || 0, t = this.make("box", r, () => shapes.box(r), o);
    t.round = r;
    return t;
  }
  sphere(o = {}) {
    return this.make("sphere", o.detail || "", () => shapes.sphere(o.detail, o.detail && Math.round(o.detail * 0.65)), o);
  }
  capsule(o = {}) {
    const h = o.tall ?? 2, t = this.make("capsule", h, () => shapes.capsule(h), { ...o, body: void 0 });
    t.tall = h;
    if (o.body) this.place(t, { body: o.body });
    return t;
  }
  cylinder(o = {}) {
    return this.make("cylinder", (o.top ?? 1) + (o.sides ? "|" + o.sides : ""), () => shapes.cylinder(o.sides || 48, o.top ?? 1), o);
  }
  cone(o = {}) {
    return this.make("cone", o.sides || "", () => shapes.cone(o.sides || 48), o);
  }
  torus(o = {}) {
    return this.make("torus", o.tube || "", () => shapes.torus(o.tube), o);
  }
  plane(o = {}) {
    return this.make("plane", "", () => shapes.plane(), o);
  }
  card(o = {}) {
    return this.make("card", "", () => shapes.card(), { sides: 2, ...o });
  }
  ground(o = {}) {
    const { height, ...rest } = o, size = typeof o.size === "number" ? o.size : 100, t = this.add(Object.assign(this.mesh(shapes.ground(size, o.detail || (height ? 120 : 1), height || (() => 0))), { auto: true }), {
      ...rest,
      size: 1
    });
    t.height = height;
    return t;
  }
  // height: (x, z) => y
  shape(geo, o = {}) {
    return this.add(geo.lods && geo.pool !== void 0 ? geo : Object.assign(this.mesh(geo), { auto: true }), o);
  }
  // your own: { p: [x, y, z...], i: [...], n, uv, c }
  empty(o = {}) {
    const t = new Thing(this, this.world.entity());
    this.byEntity.set(t.e, t);
    return this.place(t, o);
  }
  // Thousands of copies that share a shape or model. init(o, i) places each one.
  many(what, n, init, o = {}) {
    const W = this.world;
    if (typeof what === "string") {
      const k = what;
      if (!shapes[k]) throw new Error(`Tachyon: no shape called "${k}".`);
      what = this.meshes["m" + k + (o.round || "")] ||= Object.assign(this.mesh(k === "box" ? shapes.box(o.round || 0) : shapes[k]()), {
        kind: k
      });
    }
    const model = what instanceof Model, own2 = MATERIAL.some((k) => o[k] !== void 0), list = Array.isArray(what) && !what[0].mat, parts = model ? what.parts.map((p) => ({ mesh: p.mesh, mat: o.material || (own2 ? this.materialFor(o) : p.mat) })) : Array.isArray(what) && !list ? what : [{ mesh: what, mat: o.material || this.materialFor(o) }], g = new Group(this, n, parts, init, o);
    if (model && what.skin) {
      const J = what.skin.joints, v = Math.min(n, o.variety || 48), pals = g.pals = [];
      for (let i = 0; i < v; i++) {
        const c = [].concat(o.play || [...what.clips.keys()][1] || "rest"), clip = [...what.clips.values()].find((k) => k.name.toLowerCase().includes(String(c[i % c.length]).toLowerCase())) || what.clips.get("rest"), a = {
          clip,
          start: this.time - Math.random() * (clip.duration || 1) * 7,
          speed: (o.speed || 1) * (1 + (Math.random() - 0.5) * (o.vary ?? 0.15)),
          loop: true,
          at: W.addJoints(J),
          joints: J,
          fade: 0,
          fadeStart: 0,
          from: null
        };
        W.anims.push(a);
        pals.push(a);
      }
      W.animDirty = true;
      for (const a of g.itemSets) for (let i = 0; i < n; i++) W.it[(a + i) * 8 + 7] = pals[i % v].at + 1;
    }
    this.groups ||= /* @__PURE__ */ new Set();
    this.groups.add(g);
    return g;
  }
  light(o = {}) {
    const l = new Light(this, o);
    this.world.lights.push(l);
    return l;
  }
  // ---------- sky, sun, fog, finishing ----------
  // 'day', 'morning', 'sunset', 'dusk', 'night', 'overcast', 'clear', 'space', 'studio', a colour, a .hdr file, or { time: 17.5, haze, clouds, sun: [height, direction] in degrees }
  sky(s = "day", quiet) {
    const W = this.world;
    if (!quiet && s !== false) W.force3D = true;
    let p;
    if (s && s.data && s.width) {
      W.set.sky = true;
      W.background = null;
      W.skyImage = s;
      W.skyDirty = true;
      this.wake();
      return this;
    }
    if (typeof s === "string" && SKIES[s]) p = SKIES[s];
    else if (typeof s === "string" && /\.hdr($|\?)/i.test(s)) {
      this.load(s).then((h) => {
        W.skyImage = h;
        W.skyDirty = true;
        this.wake();
      });
      return this;
    } else if (typeof s === "string") {
      W.set.sky = false;
      W.background = linear(s);
      return this;
    } else if (s === false) {
      W.set.sky = false;
      W.background = null;
      return this;
    } else p = { ...SKIES[s.name] || (s.studio || s.sun || s.time !== void 0 ? {} : SKIES.day), ...s };
    W.set.sky = true;
    W.background = null;
    W.skyImage = null;
    if (p.time !== void 0) {
      const h = (p.time - 6) / 12 * Math.PI, e2 = Math.sin(h) * 62, night = e2 < -5;
      p = {
        clouds: 0.4,
        haze: 1 + 1.6 * Math.exp(-Math.max(e2, 0) / 9),
        ...p,
        night,
        sun: night ? [40 + 15 * Math.sin(h), 140] : [Math.max(e2, -1), 90 + (p.time - 12) * 13]
      };
    }
    const [el2, az] = p.sun || [40, 50], e = el2 * Math.PI / 180, a = az * Math.PI / 180, dir = norm([Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a)]), haze = p.haze ?? 1, T2 = sunlight(Math.max(dir[1], 0.012), haze), up = clamp((el2 + 1) / 8), power = p.sunPower ?? 1, D = W.skyData, put = (i, x, y, z, w = 0) => {
      D[i * 4] = x;
      D[i * 4 + 1] = y;
      D[i * 4 + 2] = z;
      D[i * 4 + 3] = w;
    }, L = W.look;
    W.sunDir = dir;
    W.sunSize = 0.99985;
    const mul = (c, k) => c.map((v) => v * k), tint2 = linear(p.tint || "#fff");
    if (p.studio) {
      W.sunDir = norm([0.45, 0.8, 0.5]);
      W.sunCol = [1.75, 1.68, 1.58];
      put(0, ...W.sunDir, 1);
      put(1, 1, 1, 0, 0);
      put(2, 0.3, 0.34, 0.42);
      put(3, 0.46, 0.455, 0.45);
      put(4, 0.17, 0.16, 0.155);
      put(5, 0, 0, 0, 0);
      put(6, 2.2, 2.1, 1.95);
      put(7, 1.1, 1.35, 1.75);
      Object.assign(W.fog, { color: [0.62, 0.615, 0.605], density: quiet ? 0 : 0.05, height: 0, start: 9, sun: 0 });
      L.exposure = 0.74;
    } else if (p.space) {
      W.sunCol = [4, 3.9, 3.7];
      W.sunSize = 0.9998;
      put(0, ...dir, 0);
      put(1, 1, 0, 1.4, 2);
      put(2, 0, 0, 0);
      put(3, 0.012, 0.012, 0.02);
      put(4, 0.012, 0.012, 0.02);
      put(5, 0, 1, 0, 0);
      put(6, 0.3, 0.3, 0.4);
      put(7, 0, 0, 0);
      Object.assign(W.fog, { color: [0.01, 0.01, 0.02], density: 0 });
      L.exposure = 1;
    } else if (p.night) {
      W.sunCol = [0.36, 0.5, 0.85].map((v) => v * 0.75 * power);
      W.sunSize = 0.9997;
      put(0, ...dir, 0.55);
      put(1, 1, 0, 1, 0);
      put(2, 1, 1.05, 1.15);
      put(3, 6e-3, 0.012, 0.032);
      put(4, 0.05, 0.05, 0.06);
      put(5, p.clouds ?? 0.3, 1.1, 6e-3, 0);
      put(6, 0.02, 0.035, 0.08);
      put(7, 0.06, 0.085, 0.15);
      Object.assign(W.fog, { color: [0.018, 0.035, 0.08] });
      L.exposure = 1.75;
    } else {
      W.sunCol = mul(T2, 2.75 * up * power);
      put(0, ...dir, 12.5);
      put(1, haze, 0, dir[1] < 0.05 ? 0.25 : 0, 0);
      put(2, ...tint2.slice(0, 3));
      const am = smoothstep2(-0.02, 0.5, dir[1]);
      put(3, 4e-3, 7e-3, 0.014);
      put(4, ...linear(p.ground || "#8a8578").slice(0, 3));
      put(5, p.clouds ?? 0.4, 1.15, 0.012, 0);
      put(6, 0.11 + 0.2 * am, 0.14 + 0.26 * am, 0.21 + 0.33 * am);
      put(7, ...T2.map((v, i) => v * (0.92 * up * power) + [0.07, 0.085, 0.12][i] * (0.3 + am)));
      const w = 1 - smoothstep2(0.05, 0.5, dir[1]);
      W.fog.color = [
        lerp(0.36, 0.56, w) * (0.45 + 0.55 * up),
        lerp(0.47, 0.35, w) * (0.45 + 0.55 * up),
        lerp(0.6, 0.27, w) * (0.45 + 0.55 * up)
      ];
      L.exposure = p.exposure ?? lerp(1.32, 0.94, smoothstep2(0.05, 0.5, dir[1]));
    }
    if (!p.studio) W.fog.start = this.fogged?.start ?? 0;
    if (!quiet && !this.fogged && !p.studio && !p.space) W.fog.density = 3e-3;
    if (p.exposure !== void 0) L.exposure = p.exposure;
    if (p.fog !== void 0) W.fog.density = p.fog;
    W.skyDirty = true;
    this.wake();
    return this;
  }
  get sun() {
    const W = this.world, me = this;
    return {
      get direction() {
        return W.sunDir;
      },
      set direction(d) {
        W.sunDir = norm(d);
        W.skyData.set(W.sunDir, 0);
        W.skyDirty = true;
        me.wake();
      },
      get color() {
        return W.sunCol;
      },
      set color(c) {
        W.sunCol = Array.isArray(c) ? c : linear(c).slice(0, 3).map((v) => v * 3);
        me.wake();
      },
      set shadow(v) {
        W.sunShadow = v;
      }
    };
  }
  fog(density = 0.01, o = {}) {
    this.fogged = o;
    const F = this.world.fog;
    F.density = density;
    if (o.color) F.color = linear(o.color).slice(0, 3);
    if (o.height !== void 0) F.height = o.height;
    if (o.base !== void 0) F.base = o.base;
    if (o.start !== void 0) F.start = o.start;
    if (o.sun !== void 0) F.sun = o.sun;
    this.wake();
    return this;
  }
  // exposure, contrast, saturation, warmth, bloom, vignette, grain, ao, fringe, sharpen, tone: 'film' | 'agx' | 'neutral' | 'none'
  look(o) {
    const L = this.world.look;
    for (const k in o)
      if (k === "tone") L.tone = { film: 0, agx: 1, neutral: 2, none: 3, aces: 4, reinhard: 5 }[o.tone] ?? 0;
      else if (k in L) L[k] = o[k];
      else console.warn(`Tachyon: look has no "${k}". Try ${Object.keys(L).join(", ")}.`);
    this.wake();
    return this;
  }
  get background() {
    return this.world.background;
  }
  set background(c) {
    const W = this.world;
    if (c) W.set.sky = false;
    W.background = c ? W.items || W.force3D ? linear(c) : color(c) : null;
    this.wake();
  }
  // ---------- loading ----------
  // One file or a list. Gives back models, pictures, sounds, skies, or data, by file ending.
  async load(src, o) {
    if (Array.isArray(src) || src instanceof (window.FileList || Array)) return Promise.all([...src].map((s) => this.load(s, o)));
    const key = typeof src === "string" ? src + (o ? JSON.stringify(o) : "") : null;
    if (key && this.assets.has(key)) return this.assets.get(key);
    const L = this.loading;
    L.total++;
    const end = (s) => s.split(/[?#]/)[0].split(".").pop().toLowerCase(), text = typeof src === "string";
    let ext = text ? /^data:(\w+)\/([\w.+-]+)/.exec(src)?.slice(1).join("/") || end(src) : "glb", file = src instanceof Blob ? src : null;
    const get = async (f) => {
      if (file) return f === "json" ? JSON.parse(await file.text()) : file[f]();
      const r = await fetch(src);
      if (!r.ok) throw new Error(`Tachyon: could not load ${src} (${r.status}). Is the path right?`);
      return r[f]();
    }, job = (async () => {
      if (text && src.startsWith("blob:")) file = await get("blob");
      if (file)
        ext = String(
          o?.type || (/\.\w+$/.test(file.name || "") ? end(file.name) : file.type.split(";")[0]) || (text ? end(src) : "glb")
        ).toLowerCase();
      if (/^(glb|gltf|model\/gltf.*)$/.test(ext)) return loadGLTF(this, file ? await get("arrayBuffer") : src, o);
      if (/^(png|jpe?g|webp|avif|gif|bmp|svg|image\/.*)$/.test(ext)) return Picture.from(file || src, this.maxTexture, /svg/.test(ext));
      if (/^(mp3|ogg|wav|m4a|aac|flac|opus|audio\/.*)$/.test(ext)) return this.sound.load(file ? await get("arrayBuffer") : src);
      if (ext === "hdr") return parseHDR(await get("arrayBuffer"));
      if (/^(application\/)?json$/.test(ext)) return get("json");
      if (/^(font\/)?(woff2?|ttf|otf)$/.test(ext)) {
        const name = o?.name || (file?.name || src).split("/").pop().split(".")[0], f = new FontFace(name, file ? await get("arrayBuffer") : `url(${src})`);
        await f.load();
        document.fonts.add(f);
        this.sheet.forgetFont();
        return name;
      }
      return get("text");
    })();
    if (key) this.assets.set(key, job);
    try {
      return await job;
    } catch (e) {
      if (key) this.assets.delete(key);
      throw e;
    } finally {
      L.done++;
      this.wake();
    }
  }
  async model(src, o = {}) {
    const m = src instanceof Model ? src : await this.load(src, o.load);
    return this.add(m, o);
  }
  // load and place in one go
  async usePhysics(o) {
    this.physics = await loadPhysics(this, o);
    for (const [t, b] of this.waitBodies || []) if (!t.gone) this.physics.add(t, b);
    this.waitBodies = null;
    return this.physics;
  }
  async simplify(geo) {
    return simplify(geo, 200);
  }
  // ---------- 2D ----------
  sprite(img, o = {}) {
    if (typeof img === "string") {
      const s2 = new Pic(this.sheet, null, o);
      this.layerOf(o).add(s2);
      this.load(img).then((p) => {
        s2.image = p.bitmap;
        const r = s2.region, w = r.fullW / s2.cols, h = r.fullH / s2.rows;
        if (!o.w && !o.h) {
          s2.w = w;
          s2.h = h;
        } else if (!o.h) s2.h = o.w * h / w;
        else if (!o.w) s2.w = o.h * w / h;
        this.wake();
      }).catch((e) => console.error(e.message));
      return s2;
    }
    const s = new Pic(this.sheet, img instanceof Picture ? img.bitmap : img, o);
    return this.join2(s, o);
  }
  rect(o = {}) {
    return this.join2(new Box2(o), o);
  }
  circle(o = {}) {
    const r = o.r ?? 20, { r: _, ...q } = o;
    return this.join2(new Box2({ ...q, w: r * 2, h: r * 2, radius: r }), o);
  }
  line(points, o = {}) {
    return this.join2(new Line2({ points: points.flat(), ...o }), o);
  }
  text(t, o = {}) {
    return this.join2(new Label(this.sheet, t, o), o);
  }
  layerOf(o) {
    return o.screen ? this.top : this.flat;
  }
  join2(n, o) {
    this.layerOf(o).add(n);
    if (o.body && this.physics) this.physics.add(n, o.body);
    if (o.ontap) n.on("tap", o.ontap);
    return n;
  }
  sprites(n, img, init, o = {}) {
    const g = new Sprites(this, n, img instanceof Picture ? img.bitmap : img, init);
    g.order = o.z ?? -1;
    g.pixel = !!o.pixel;
    (this.groups2 ||= []).push(g);
    const rm = g.remove.bind(g);
    g.remove = () => {
      this.groups2.splice(this.groups2.indexOf(g), 1);
      rm();
    };
    return g;
  }
  label(thing, t, o = {}) {
    const { above = 1.2, far = 0, shrink = 0, ...rest } = o, n = new Label(this.sheet, t, { size: 18, outline: 2, ...rest });
    this.top.add(n);
    const app = this;
    n.place = () => {
      if (thing.gone) {
        app.labels.delete(n);
        n.remove();
        return;
      }
      const w = thing.world || thing, s = app.camera.screen([w[0], w[1] + above, w[2]]);
      n.x = s.x;
      n.y = s.y;
      n.visible = s.visible && (!far || s.depth < far);
      if (shrink) n.scale = clamp(shrink / s.depth, 0.2, 2);
    };
    this.labels.add(n);
    return n;
  }
  // text that floats above a thing
  // ---------- particles ----------
  burst(fx, at, o = {}) {
    const p = this.fx(fx, o), w = Array.isArray(at) ? at : at?.world || [0, 0, 0];
    for (let i = 0, n = p.count; i < n; i++) this.spark(p, w, o.dir);
    return this;
  }
  emitter(fx, at, o = {}) {
    const p = this.fx(fx, o), E = {
      on: true,
      rate: o.rate ?? p.count * 2,
      left: 0,
      at,
      p,
      tick: (dt) => {
        const w = Array.isArray(E.at) ? E.at : E.at.world;
        if (E.at.gone) {
          this.emitters.delete(E);
          return;
        }
        if (!E.on) return;
        E.left += E.rate * dt;
        const f = o.up || [0, 0, 0];
        while (E.left >= 1) {
          E.left--;
          this.spark(p, [w[0] + f[0], w[1] + f[1], w[2] + f[2]], o.dir);
        }
      },
      remove: () => this.emitters.delete(E)
    };
    this.emitters.add(E);
    return E;
  }
  fx(fx, o) {
    const b = typeof fx === "string" ? FX[fx] : fx;
    if (!b) throw new Error(`Tachyon: no effect called "${fx}". Try ${Object.keys(FX).join(", ")}.`);
    const p = {
      count: 20,
      life: [0.5, 1],
      speed: [1, 3],
      size: [0.2, 0],
      gravity: 0,
      drag: 0,
      color: ["#fff", "#fff"],
      kind: "glow",
      add: 0,
      stretch: 0,
      spin: 0,
      bright: 0,
      spread: 1,
      radius: 0,
      ...FX.none,
      ...b,
      ...o
    };
    if (p.color !== "party") {
      const c = Array.isArray(p.color) ? p.color : [p.color, p.color];
      p.c0 = pack8(color(c[0]));
      p.c1 = pack8(color(c[1]));
    }
    if (!Array.isArray(p.life)) p.life = [p.life, p.life];
    if (!Array.isArray(p.speed)) p.speed = [p.speed, p.speed];
    if (!Array.isArray(p.size)) p.size = [p.size, p.size];
    return p;
  }
  spark(p, w, dir) {
    const R2 = Math.random, a = R2() * 6.2832, z = dir || p.down ? 1 - R2() * (p.spread ?? 1) : p.spread < 1 ? 1 - R2() * p.spread * 2 : R2() * 2 - 1, r = Math.sqrt(Math.max(0, 1 - z * z));
    let v = [r * Math.cos(a), z, r * Math.sin(a)];
    if (p.down) v[1] = -v[1];
    else if (dir) v = quat.rotate(quat.look(dir), [v[0], v[2], v[1]]);
    const s = lerp(p.speed[0], p.speed[1], R2()), q = p.radius, k = 0.7 + R2() * 0.6, c = p.color === "party" ? pack8(color(`hsl(${R2() * 360 | 0} 90% 60%)`)) : p.c0, S3 = p.scale || 1;
    this.world.particle(
      w[0] + (R2() - 0.5) * 2 * q,
      w[1] + (p.down ? 0 : (R2() - 0.5) * 2 * q),
      w[2] + (R2() - 0.5) * 2 * q,
      v[0] * s,
      v[1] * s,
      v[2] * s,
      lerp(p.life[0], p.life[1], R2()),
      p.size[0] * k * S3,
      p.size[1] * k * S3,
      p.gravity,
      p.drag,
      c,
      p.color === "party" ? c : p.c1,
      pack8([0.5 + (R2() - 0.5) * p.spin, R2(), p.stretch * 0.5, p.bright / 15]),
      KIND[p.kind] | clamp(p.add) * 255 << 8
    );
  }
  // ---------- time ----------
  // app.tween(thing, { y: 3, color: 'red' }, .5) or { time, ease, delay, loop, yoyo, real }
  tween(target, to, o = 0.4) {
    if (typeof o === "number") o = { time: o };
    const ease = typeof o.ease === "function" ? o.ease : EASE[o.ease || "out"] || EASE.out, time = o.time ?? 0.4;
    let t = -(o.delay || 0), from = null, dir = 1, loops = o.loop === true ? Infinity : o.loop || (o.yoyo ? 2 : 1), done, app = this;
    const read = () => {
      from = {};
      for (const k in to) from[k] = /color/i.test(k) ? color(target[k]) : target[k];
    }, end = {};
    for (const k in to) end[k] = /color/i.test(k) ? color(to[k]) : to[k];
    const T2 = {
      real: o.real,
      promise: new Promise((r) => {
        done = r;
      }),
      tick(dt) {
        if (target.gone) return T2.stop();
        t += dt;
        if (t < 0) return;
        if (!from) read();
        let k = time ? Math.min(t / time, 1) : 1;
        const e = ease(dir > 0 ? k : 1 - k);
        for (const p in to) target[p] = Array.isArray(end[p]) ? end[p].map((v, i) => lerp(from[p][i], v, e)) : lerp(from[p], end[p], e);
        app.wake();
        if (k >= 1) {
          if (--loops > 0) {
            t -= time;
            if (o.yoyo) dir = -dir;
          } else {
            app.tweens.delete(T2);
            o.done?.();
            done(target);
          }
        }
      },
      stop() {
        app.tweens.delete(T2);
        done(target);
      },
      then(a, b) {
        return T2.promise.then(() => a?.()).catch(b);
      }
    };
    this.tweens.add(T2);
    return T2;
  }
  spring(target, to, o = {}) {
    const v = {}, st = o.stiff ?? 170, da = o.damp ?? 16, T2 = {
      goal: { ...to },
      tick(dt) {
        let live = false;
        for (let n = 0; n < 2; n++)
          for (const k in T2.goal) {
            v[k] = (v[k] || 0) + ((T2.goal[k] - target[k]) * st - (v[k] || 0) * da) * dt / 2;
            target[k] += v[k] * dt / 2;
            if (Math.abs(v[k]) > 1e-3 || Math.abs(T2.goal[k] - target[k]) > 1e-3) live = true;
          }
        if (!live && !o.keep) T2.stop();
      },
      to(g) {
        Object.assign(T2.goal, g);
        app.tweens.add(T2);
      },
      stop() {
        app.tweens.delete(T2);
      }
    }, app = this;
    this.tweens.add(T2);
    return T2;
  }
  after(s, f) {
    const t = { at: this.time + s, f };
    this.timers.add(t);
    return () => this.timers.delete(t);
  }
  every(s, f) {
    const t = { at: this.time + s, every: s, f };
    this.timers.add(t);
    return () => this.timers.delete(t);
  }
  wait(s) {
    return new Promise((r) => this.after(s, r));
  }
  sfx(name, o) {
    return this.sound.make(name).play(o);
  }
  // ---------- finding, saving, tidying ----------
  pick(x, y) {
    const inv = this.view, hit2 = (L, px, py) => {
      for (let i = L.nodes.length - 1; i >= 0; i--) {
        const n2 = L.nodes[i];
        if (n2.events && n2.hit(px, py)) return n2;
      }
    };
    let n = hit2(this.top, x, y);
    if (n) return { thing: n, x, y };
    if (this.flat.nodes.length) {
      const cx = this.width / 2, cy = this.height / 2, dx = (x - cx) / inv.zoom, dy = (y - cy) / inv.zoom, c = Math.cos(-inv.angle), s = Math.sin(-inv.angle), px = dx * c - dy * s + cx + inv.x, py = dx * s + dy * c + cy + inv.y;
      n = hit2(this.flat, px, py);
      if (n) return { thing: n, x: px, y: py };
    }
    if (!this.world.items) return null;
    const { from, dir } = this.camera.ray(x, y);
    return this.raycast(from, dir, 1e5, (t) => {
      for (let p = t; p; p = p.up) if (p.events) return true;
      return false;
    });
  }
  raycast(from, dir, max = 1e5, filter) {
    const h = this.world.raycast(
      from,
      norm(dir),
      max,
      filter ? (e) => {
        const t2 = this.byEntity.get(e);
        return !!t2 && filter(t2);
      } : null
    );
    if (!h) return null;
    let t = this.byEntity.get(h.entity);
    if (filter) {
      for (let p = t; p; p = p.up)
        if (p.events) {
          t = p;
          break;
        }
    }
    return { ...h, thing: t };
  }
  at2D(x, y) {
    const v = this.view, cx = this.width / 2, cy = this.height / 2, dx = (x - cx) / v.zoom, dy = (y - cy) / v.zoom, c = Math.cos(-v.angle), s = Math.sin(-v.angle);
    return [dx * c - dy * s + cx + v.x, dx * s + dy * c + cy + v.y];
  }
  draw3D(a, b, c = "#fff", width = 2) {
    this.world.line(a, b, pack8(color(c)), width);
  }
  // a line for this picture only
  save(key, value) {
    try {
      localStorage.setItem("tachyon:" + key, JSON.stringify(value));
      return true;
    } catch {
      return false;
    }
  }
  saved(key, fallback = null) {
    try {
      const v = localStorage.getItem("tachyon:" + key);
      return v === null ? fallback : JSON.parse(v);
    } catch {
      return fallback;
    }
  }
  clear() {
    this.world.layoutDirty = true;
    for (const t of [...this.byEntity.values()]) t.remove();
    for (const g of this.groups || []) g.remove();
    this.groups?.clear();
    for (const l of [this.flat, this.top]) for (const n of [...l.nodes]) n.remove();
    for (const g of [...this.groups2 || []]) g.remove();
    this.world.lights.length = 0;
    this.tweens.clear();
    this.timers.clear();
    this.emitters.clear();
    this.labels.clear();
    for (const e of [...this.extras]) e.remove?.();
    this.extras.clear();
    this.lit = this.sky_ = null;
    this.ways?.remove();
    this.world.wet = 0;
    if (this.marks) this.marks.length = 0;
    this.world.partEnd = -1;
    this.calls = [];
    this.fixedCalls = [];
    this.input.calls = {};
    this.input.tappable = false;
    this.camera.free();
    this.ui._r && this.ui.clear();
    this.view = { x: 0, y: 0, zoom: 1, angle: 0 };
    this.tidy();
    return this;
  }
  // Give back the memory of shapes, looks and pictures that nothing uses any more. Models you loaded stay until model.free().
  tidy() {
    const W = this.world;
    for (const [k, m] of this.mcache)
      if (!m.uses && !m.ghost?.uses) {
        this.mcache.delete(k);
        W.dropMaterial(m);
      }
    for (const k in this.meshes)
      if (!this.meshes[k].uses) {
        W.dropMesh(this.meshes[k]);
        delete this.meshes[k];
      }
    const used = /* @__PURE__ */ new Set();
    for (const m of W.mats) if (m) {
      for (const k of ["map", "normalMap", "roughMap", "glowMap", "aoMap"]) if (m.v[k]) used.add(m.v[k]);
    }
    for (const [k, t] of this.cache)
      if (t.loose && !used.has(t)) {
        this.cache.delete(k);
        W.dropTexture(t);
      }
    this.wake();
    return this;
  }
  async screenshot() {
    this.dirty = 1;
    this.renderer.frame(this.world, this.canvas.width, this.canvas.height);
    return new Promise((r) => this.canvas.toBlob(r));
  }
  destroy() {
    this.stop();
    for (const e of [...this.extras])
      try {
        (e.remove || e.leave)?.call(e);
      } catch {
      }
    this.ro.disconnect();
    document.removeEventListener("visibilitychange", this.hid);
    this.input.destroy();
    this.ui.destroy();
    this.sound.stopMusic();
    this.sound._c?.close();
    this.renderer.destroy();
  }
};
Object.assign(App.prototype, looks, ways, heroes, net, land);
function sunlight(y, haze) {
  const R2 = 636e4, A = 644e4, d = [Math.sqrt(1 - y * y), y], o = R2 + 200, b = o * d[1], len = -b + Math.sqrt(b * b - o * o + A * A), st = len / 24;
  let r = 0, m = 0;
  for (let i = 0; i < 24; i++) {
    const t = st * (i + 0.5), h = Math.hypot(d[0] * t, o + d[1] * t) - R2;
    r += Math.exp(-h / 8e3) * st;
    m += Math.exp(-h / 1200) * st;
  }
  return [
    [58e-7, 65e-8],
    [135e-7, 188e-8],
    [331e-7, 85e-9]
  ].map(([a, z]) => Math.exp(-(a * r + 8e-6 * haze * 1.1 * m + z * r)));
}
var Picture = class _Picture {
  constructor(b) {
    this.bitmap = b;
    this.width = b.width;
    this.height = b.height;
  }
  static async from(src, max, svg) {
    let b;
    const file = src instanceof Blob;
    if (svg || /\.svg($|\?)|^data:image\/svg/.test(src)) {
      const i = new Image();
      i.crossOrigin = "anonymous";
      i.src = file ? URL.createObjectURL(new Blob([src], { type: "image/svg+xml" })) : src;
      await i.decode();
      const c = Object.assign(document.createElement("canvas"), { width: i.naturalWidth || 256, height: i.naturalHeight || 256 });
      c.getContext("2d").drawImage(i, 0, 0, c.width, c.height);
      b = c;
    } else {
      const r = file ? null : await fetch(src);
      if (r && !r.ok) throw new Error(`Tachyon: could not load ${src} (${r.status}). Is the path right?`);
      b = await fit(await createImageBitmap(r ? await r.blob() : src, { premultiplyAlpha: "none", colorSpaceConversion: "none" }), max);
    }
    return new _Picture(b);
  }
};

// src/index.js
/*! Tachyon 2.0 - a 2D and 3D engine for the web. MIT licence. */
var version = "2.0.0";
export {
  App,
  Group,
  Light,
  Model,
  Picture,
  Thing,
  clamp,
  color,
  create,
  half,
  lerp,
  lightFor,
  linear,
  meshTools,
  noise2 as noise,
  norm,
  parseSplats,
  quat,
  random,
  shapes,
  smoothstep2 as smoothstep,
  toLinear,
  toneOf,
  version
};
