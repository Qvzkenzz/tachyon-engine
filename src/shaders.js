// Shaders are written once, in a small typed subset of WGSL, and translated to GLSL for the WebGL 2 backend.

// ---------- the bridge ----------
export function pre(src, defs = {}) {
  // #if NAME / #if !NAME / #else / #endif
  const out = [],
    stack = [];
  let on = true;
  for (const line of src.split('\n')) {
    const m = /^\s*#(if|else|endif)\s*(!?)\s*(\w*)/.exec(line);
    if (!m) {
      if (on) out.push(line);
      continue;
    }
    if (m[1] === 'if') {
      const c = !!defs[m[3]] !== !!m[2];
      stack.push([on, c]);
      on = on && c;
    } else if (m[1] === 'else') {
      const t = stack[stack.length - 1];
      on = t[0] && !t[1];
    } else on = stack.pop()[0];
  }
  return out.join('\n');
}
const T = {
  vec2f: 'vec2',
  vec3f: 'vec3',
  vec4f: 'vec4',
  vec2u: 'uvec2',
  vec3u: 'uvec3',
  vec4u: 'uvec4',
  vec2i: 'ivec2',
  vec3i: 'ivec3',
  f32: 'float',
  u32: 'uint',
  i32: 'int',
  mat4x4f: 'mat4',
  mat3x3f: 'mat3',
  dpdx: 'dFdx',
  dpdy: 'dFdy',
  inverseSqrt: 'inversesqrt',
  atan2: 'atan',
};
export function toGLSL(src) {
  return src
    .replace(
      /struct (\w+) \{([^}]*)\};/g,
      (_, n, b) =>
        `struct ${n} {${b
          .split(',')
          .map(f => f.trim())
          .filter(Boolean)
          .map(f => {
            const [k, t] = f.split(':');
            return ` ${t.trim()} ${k.trim()};`;
          })
          .join('')} };`,
    )
    .replace(
      /\bfn (\w+)\(([^)]*)\)\s*(?:->\s*(\w+))?\s*\{/g,
      (_, n, a, r) =>
        `${r || 'void'} ${n}(${a
          .split(',')
          .map(p => p.trim())
          .filter(Boolean)
          .map(p => {
            const [k, t] = p.split(':');
            return `${t.trim()} ${k.trim()}`;
          })
          .join(', ')}) {`,
    )
    .replace(/\bconst (\w+): (\w+)/g, 'const $2 $1')
    .replace(/\b(?:let|var) (\w+): (\w+)/g, '$2 $1')
    .replace(/\b(vec[234][fui]|[fui]32|mat[34]x[34]f|dpdx|dpdy|inverseSqrt|atan2)\b/g, m => T[m]);
}

// ---------- shared uniforms ----------
export const FIELDS = [
  'cam',
  'right',
  'up',
  'fwd',
  'sunDir',
  'sunCol',
  'fogCol',
  'fog',
  'misc',
  'env',
  'light',
  'splits',
  'shadow',
  'texels',
  'look',
  'grade',
  'wind',
  'air',
  'gi0',
  'gi1',
  'gi2',
  'clip',
];
export const FRAME_FLOATS = 16 + FIELDS.length * 4 + 128; // vp, fields, 8 shadow matrices
export const AT = Object.fromEntries(FIELDS.map((f, i) => [f, 16 + i * 4]));
AT.shadowVP = 16 + FIELDS.length * 4;
const FRAME_WGSL = `struct Frame { vp: mat4x4f, ${FIELDS.map(f => f + ': vec4f').join(', ')}, shadowVP: array<mat4x4f, 8> };`;
const FRAME_GLSL = `layout(std140) uniform Frame { mat4 vp; ${FIELDS.map(f => `vec4 ${f};`).join(' ')} mat4 shadowVP[8]; } F;`;

export const SKY_FIELDS = ['sun', 'par', 'zenith', 'horizon', 'ground', 'cloud', 'a', 'b'];
const SKY_WGSL = `struct Sky { ${SKY_FIELDS.map(f => f + ': vec4f').join(', ')} };`;
const SKY_GLSL = `layout(std140) uniform Sky { ${SKY_FIELDS.map(f => `vec4 ${f};`).join(' ')} } S;`;

// ---------- code used by both languages ----------
export const BASE = /* wgsl */ `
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
`;

export const TONE = /* wgsl */ `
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
`;

// Vertex work: transforms, skinning, custom shape functions.
export const VERTEX = /* wgsl */ `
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
`;

export const LIGHTING = /* wgsl */ `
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
`;
// The last step of every pixel. Numbers that are not numbers would spread through the glow and turn the screen white, so they stop here.
export const ENDING = /* wgsl */ `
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
`;

// Sky: a physically based atmosphere, or a soft studio. Baked to a cube that lights the scene; sun, clouds and stars are drawn per pixel.
export const SKY = /* wgsl */ `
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
`;

// ---------- water ----------
// your values: [wave height, wave size, speed, clearness in metres] [foam, ripples, mirror, reach of the waves]
const OWN_WGSL = 'var<private> W0: vec4f; var<private> W1: vec4f;';
export const WAVES = /* wgsl */ `
fn swell(p0: vec2f, t: f32, n: i32) -> vec3f { // height and slope of sharp-topped waves that push each other along
  var p: vec2f = p0 / max(W0.y, 0.01); var h: f32 = 0.0; var w: f32 = 0.0; var a: f32 = 1.0; var f: f32 = 1.0; var sp: f32 = t * W0.z; var g: vec2f = vec2f(0.0); var an: f32 = 0.7;
  for (var i: i32 = 0; i < n; i += 1) { let d: vec2f = vec2f(sin(an), cos(an)); let x: f32 = dot(d, p) * f + sp; let e: f32 = exp(sin(x) - 1.0); let k: f32 = e * cos(x); h += e * a; g += d * (k * a * f); w += a; p -= d * (k * a * 0.35); a *= 0.78; f *= 1.21; sp *= 1.07; an += 12.0 * 0.61803; }
  return vec3f(h / w - 0.35, g / (w * max(W0.y, 0.01))) * W0.x;
}
`;
export const WATER = /* wgsl */ `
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
`;

// ---------- WGSL wrappers ----------
export const GROUP0 = /* wgsl */ `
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
`;
const GROUP1 = /* wgsl */ `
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
`;
const GROUP2 = /* wgsl */ `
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
`;
const GROUP3 = ms => `
@group(3) @binding(0) var behindT: texture_2d<f32>;
@group(3) @binding(1) var behindDT: ${ms ? 'texture_depth_multisampled_2d' : 'texture_depth_2d'};
@group(3) @binding(2) var mirrorT: texture_2d<f32>;
fn behind(uv: vec2f) -> vec3f { return textureSampleLevel(behindT, linSmp, uv, 0.0).rgb; }
fn mirrorAt(uv: vec2f) -> vec4f { return textureSampleLevel(mirrorT, linSmp, uv, 0.0); }
fn behindZ(uv: vec2f) -> f32 { let s = vec2f(textureDimensions(behindDT)); let d = textureLoad(behindDT, vec2i(clamp(uv * s, vec2f(0.0), s - 1.0)), 0); if (F.right.w < 0.0) { return F.grade.w - d * (F.grade.w - F.fwd.w); } return F.fwd.w / max(d, 1e-7); }
`;
const VS_IN = d =>
  `@location(0) p: vec3f, @location(1) no: vec2f, @location(2) uv: vec2f, @location(3) col: vec4f, ${d.SKIN ? '@location(4) j: vec4u, @location(5) w: vec4f, ' : ''}@location(6) id: u32`;
const VS_ARGS = d => `p, no, uv, col, ${d.STREAM ? 'inC.w' : 'id'}${d.SKIN ? ', j, w' : ''}`;

export function sceneWGSL(d, hooks = {}) {
  let s =
    'diagnostic(off, derivative_uniformity);\n' +
    GROUP0 +
    (d.TEX || d.MAPS ? GROUP1 : '') +
    GROUP2 +
    (d.WATER ? GROUP3(d.MS) : '') +
    pre(
      BASE +
        TONE +
        ENDING +
        VERTEX.replace('/*OWN*/', OWN_WGSL).replace('/*SHAPE*/', (d.WATER ? WAVES : '') + (hooks.shape || '')) +
        LIGHTING.replace('/*OWN2*/', '').replace('/*SURFACE*/', hooks.surface || '') +
        (d.WATER ? WATER : ''),
      d,
    );
  s += `
struct Vary { @builtin(position) clip: vec4f, @location(0) world: vec3f, @location(1) n: vec3f, @location(2) uv: vec2f, @location(3) col: vec4f, @location(4) @interpolate(flat) mat: u32, @location(5) @interpolate(flat) id: u32 };
@vertex fn vs(${VS_IN(d)}) -> Vary { let o = vertex(${VS_ARGS(d)}); return Vary(o.clip, o.world, o.n, o.uv, o.col, o.mat, o.id); }
@fragment fn fs(i: Vary, @builtin(front_facing) front: bool) -> @location(0) vec4f { return ${d.WATER ? 'water(i.world, i.n, i.mat, i.clip.xy)' : 'surface(i.world, i.n, i.uv, i.col, i.mat, i.id, i.clip.xy, front)'}; }`;
  return s;
}
export function depthWGSL(d, hooks = {}) {
  // shadow maps and depth-only passes
  return (
    GROUP0 +
    (d.MASK ? GROUP1 : '') +
    pre(BASE + VERTEX.replace('/*OWN*/', OWN_WGSL).replace('/*SHAPE*/', (d.WATER ? WAVES : '') + (hooks.shape || '')), d) +
    (d.MASK
      ? `
struct Vary { @builtin(position) clip: vec4f, @location(0) uv: vec2f, @location(1) a: f32, @location(2) @interpolate(flat) mat: u32 };
@vertex fn vs(${VS_IN(d)}) -> Vary { let o = vertex(${VS_ARGS(d)}); return Vary(o.clip, o.uv, o.col.a, o.mat); }
@fragment fn fs(i: Vary) { let m = matAt(i.mat * 7u + 3u); if (texBase(i.uv * m.xy + m.zw).a * i.a * matAt(i.mat * 7u).a < matAt(i.mat * 7u + 1u).w) { discard; } }`
      : `
@vertex fn vs(${VS_IN(d)}) -> @builtin(position) vec4f { return vertex(${VS_ARGS(d)}).clip; }`)
  );
}
const FULL_WGSL = `
struct Q { @builtin(position) clip: vec4f, @location(0) uv: vec2f };
@vertex fn vs(@builtin(vertex_index) i: u32) -> Q { let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u)); return Q(vec4f(p * 2.0 - 1.0, Z, 1.0), vec2f(p.x, 1.0 - p.y)); }`;
export const skyWGSL = d =>
  FRAME_WGSL +
  SKY_WGSL +
  `
@group(0) @binding(4) var cloudT: texture_2d<f32>;
fn cloudTex(uv: vec2f) -> vec2f { return textureSampleLevel(cloudT, smp, uv, 0.0).xy; }
@group(0) @binding(0) var<uniform> F: Frame;
@group(0) @binding(1) var<uniform> S: Sky;
@group(0) @binding(2) var cube: texture_cube<f32>;
@group(0) @binding(3) var smp: sampler;
const Z: f32 = 0.0;` +
  FULL_WGSL +
  pre(BASE + TONE + ENDING + SKY + BACKDROP, d) +
  `
@fragment fn fs(q: Q) -> @location(0) vec4f { let p = vec2f(q.uv.x, 1.0 - q.uv.y) * 2.0 - 1.0; return backdrop(p); }
fn cubeAt(d: vec3f, l: f32) -> vec3f { return textureSampleLevel(cube, smp, d, l).rgb; }`;
export const BACKDROP = /* wgsl */ `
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
}`;
export const FACE = /* wgsl */ `
fn faceDir(f: f32, p: vec2f) -> vec3f { // p in -1..1, y down, matches cube map faces in both APIs
  if (f < 0.5) { return vec3f(1.0, -p.y, -p.x); } if (f < 1.5) { return vec3f(-1.0, -p.y, p.x); } if (f < 2.5) { return vec3f(p.x, 1.0, p.y); }
  if (f < 3.5) { return vec3f(p.x, -1.0, -p.y); } if (f < 4.5) { return vec3f(p.x, -p.y, 1.0); } return vec3f(-p.x, -p.y, -1.0);
}
fn radical(i: u32) -> f32 { var b: u32 = (i << 16u) | (i >> 16u); b = ((b & 1431655765u) << 1u) | ((b & 2863311530u) >> 1u); b = ((b & 858993459u) << 2u) | ((b & 3435973836u) >> 2u); b = ((b & 252645135u) << 4u) | ((b & 4042322160u) >> 4u); b = ((b & 16711935u) << 8u) | ((b & 4278255360u) >> 8u); return f32(b) * 2.3283064365386963e-10; }
`;
// B = face, roughness, source lod scale, mode (0 sky function, 1 equirectangular picture, 2 blur for reflections, 3 blur for soft light, 4 copy down one size)
export const BAKE = /* wgsl */ `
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
}`;
export const bakeWGSL = () =>
  FRAME_WGSL +
  SKY_WGSL +
  `
@group(0) @binding(0) var<uniform> B: vec4f;
@group(0) @binding(1) var<uniform> S: Sky;
@group(0) @binding(2) var cube: texture_cube<f32>;
@group(0) @binding(3) var smp: sampler;
@group(0) @binding(4) var flat_: texture_2d<f32>;
const Z: f32 = 0.0;` +
  FULL_WGSL +
  BASE +
  SKY +
  FACE +
  BAKE +
  `
fn cubeAt(d: vec3f, l: f32) -> vec3f { return textureSampleLevel(cube, smp, d, l).rgb; }
fn flatAt(uv: vec2f) -> vec3f { return textureSampleLevel(flat_, smp, uv, 0.0).rgb; }
@fragment fn fs(q: Q) -> @location(0) vec4f { return bake(q.uv); }`;

// ---------- picture finishing: ambient shadows, glow, grading ----------
export const POST = /* wgsl */ `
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
`;
// Light you can see in the air: sun rays through windows and trees, and a halo around lamps. A quarter of the size, then smoothed.
export const AIR = /* wgsl */ `
fn airPass(uv: vec2f, frag: vec2f) -> vec4f {
  let p: vec2f = vec2f(uv.x, 1.0 - uv.y) * 2.0 - 1.0; let rd0: vec3f = F.fwd.xyz + F.right.xyz * p.x * abs(F.right.w) + F.up.xyz * p.y * F.up.w; let k: f32 = length(rd0); let rd: vec3f = rd0 / k; let end: f32 = min(airZ(uv) * k, F.air.y); let j: f32 = ign(frag); let st: f32 = end / 20.0; var sum: f32 = 0.0; let many: i32 = i32(F.sunCol.w);
  for (var i: i32 = 0; i < 20; i += 1) { let t: f32 = (f32(i) + j) * st; let w: vec3f = F.cam.xyz + rd * t; let z: f32 = t / k; var sh: f32 = 1.0; var c: i32 = 0; if (z > F.splits.x) { c = 1; } if (z > F.splits.y) { c = 2; } if (z > F.splits.z) { c = 3; } if (c < many && z < F.shadow.w) { let q: vec4f = F.shadowVP[c] * vec4f(w, 1.0); sh = tap(ndcUV(q.xy), c, q.z - 0.001); } sum += sh * exp(-max(w.y - F.fog.y, 0.0) * F.air.z); }
  let mu: f32 = dot(rd, F.sunDir.xyz); let g: f32 = 0.72; let ph: f32 = mix((1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * mu, 1.5) * 0.5, 1.0, F.air.w); var o: vec3f = F.sunCol.rgb * (sum * st * ph * F.air.x * 0.012); let n: i32 = min(i32(F.light.x), 16);
  for (var i: i32 = 0; i < n; i += 1) { let l0: vec4f = lightAt(u32(i) * 4u); let l1: vec4f = lightAt(u32(i) * 4u + 1u); if (l1.w > 0.5) { continue; } let q: vec3f = F.cam.xyz - l0.xyz; let b: f32 = dot(rd, q); let h: f32 = sqrt(max(dot(q, q) - b * b, 0.02)); let far: f32 = sat(1.0 - h * h * l0.w); o += l1.rgb * ((atan((end + b) / h) - atan(b / h)) / h * far * far * F.air.x * 0.006); }
  return vec4f(min(o, vec3f(40.0)), sat(1.0 - exp(-end * F.air.x * 0.004)));
}
`;
export const airWGSL = ms =>
  FRAME_WGSL +
  `
@group(0) @binding(0) var<uniform> F: Frame;
@group(0) @binding(1) var shadowMap: texture_depth_2d_array;
@group(0) @binding(2) var shadowCmp: sampler_comparison;
@group(0) @binding(3) var<storage, read> lightB: array<vec4f>;
@group(0) @binding(4) var tDepth: ${ms ? 'texture_depth_multisampled_2d' : 'texture_depth_2d'};
fn ndcUV(p: vec2f) -> vec2f { return vec2f(p.x * 0.5 + 0.5, 0.5 - p.y * 0.5); }
fn tap(uv: vec2f, layer: i32, z: f32) -> f32 { return textureSampleCompareLevel(shadowMap, shadowCmp, uv, layer, z); }
fn lightAt(i: u32) -> vec4f { return lightB[i]; }
fn airZ(uv: vec2f) -> f32 { let s = vec2f(textureDimensions(tDepth)); return F.fwd.w / max(textureLoad(tDepth, vec2i(uv * s), 0), 1e-7); }
const Z: f32 = 0.0;` +
  FULL_WGSL +
  BASE +
  AIR +
  `
@fragment fn fs(q: Q) -> @location(0) vec4f { return airPass(q.uv, q.clip.xy); }`;
export const postWGSL = (d, ms) =>
  FRAME_WGSL +
  `
@group(0) @binding(0) var<uniform> P: vec4f;
@group(0) @binding(1) var<uniform> P2: vec4f;
@group(0) @binding(2) var smp: sampler;
@group(0) @binding(3) var tSrc: texture_2d<f32>;
@group(0) @binding(4) var<uniform> F: Frame;
${d.FINAL || d.FINALL ? '@group(0) @binding(5) var tBloom: texture_2d<f32>; @group(0) @binding(6) var tAO: texture_2d<f32>; @group(0) @binding(8) var tAir: texture_2d<f32>;' : ''}
${
  d.AO || d.AOBLUR || d.AIRBLUR
    ? `@group(0) @binding(7) var tDepth: ${ms ? 'texture_depth_multisampled_2d' : 'texture_depth_2d'};
fn depthSize() -> vec2f { return vec2f(textureDimensions(tDepth)); }
fn depthAt(t: vec2f) -> f32 { return F.fwd.w / max(textureLoad(tDepth, vec2i(t), 0), 1e-7); }`
    : ''
}
const Z: f32 = 0.0;` +
  FULL_WGSL +
  `
fn src(uv: vec2f) -> vec3f { return textureSampleLevel(tSrc, smp, uv, 0.0).rgb; }
fn src4(uv: vec2f) -> vec4f { return textureSampleLevel(tSrc, smp, uv, 0.0); }
fn srcSize() -> vec2f { return vec2f(textureDimensions(tSrc)); }
fn dot1(p: vec2f) -> vec3f { return textureLoad(tSrc, vec2i(clamp(p, vec2f(0.0), srcSize() - 1.0)), 0).rgb; }
${d.FINAL || d.FINALL ? 'fn airAt(uv: vec2f) -> vec4f { return textureSampleLevel(tAir, smp, uv, 0.0); } fn bloomAt(uv: vec2f) -> vec3f { return textureSampleLevel(tBloom, smp, uv, 0.0).rgb; } fn aoAt(uv: vec2f) -> f32 { return textureSampleLevel(tAO, smp, uv, 0.0).r; }' : ''}
` +
  pre(BASE + TONE + POST, d) +
  `
@fragment fn fs(q: Q) -> @location(0) vec4f { return post(q.uv, q.clip.xy); }`;

// ---------- 2D: pictures, shapes and text in one ordered draw ----------
// A quad is 4 vec4: [x, y, w, h] [angle, corner, border, softness] [u0, v0, u1, v1] [colour, colour 2, kind | layer << 8, clip]
export const QUAD = /* wgsl */ `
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
`;
const VIEW2_WGSL = `struct View2 { a: vec4f, b: vec4f, c: vec4f, d: vec4f };`;
export const quadWGSL = () =>
  VIEW2_WGSL +
  `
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
fn atlas(uv: vec2f, l: i32) -> vec4f { let s = vec2f(textureDimensions(tex)); let a = dpdx(uv) * s; let b = dpdy(uv) * s; let m = 0.5 * log2(max(max(dot(a, a), dot(b, b)), 1e-8)); return textureSampleLevel(tex, smp, uv, l & 255, select(clamp(m - 0.25, 0.0, 3.0), 0.0, l > 255)); }` +
  BASE +
  QUAD +
  `
struct QV { @builtin(position) clip: vec4f, @location(0) uv: vec2f, @location(1) loc: vec2f, @location(2) @interpolate(flat) half: vec2f, @location(3) @interpolate(flat) par: vec4f, @location(4) @interpolate(flat) c0: vec4f, @location(5) @interpolate(flat) c1: vec4f, @location(6) @interpolate(flat) kind: u32, @location(7) scr: vec2f, @location(8) @interpolate(flat) cl: vec4f };
@vertex fn vs(@builtin(vertex_index) v: u32) -> QV { let o = quad(v); return QV(o.clip, o.uv, o.loc, o.half, o.par, o.c0, o.c1, o.kind, o.scr, o.cl); }
@fragment fn fs(i: QV) -> @location(0) vec4f { return quadColor(i.uv, i.loc, i.half, i.par, i.c0, i.c1, i.kind, i.scr, i.cl); }`;
export const spriteWGSL = () =>
  VIEW2_WGSL +
  `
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

// ---------- particles: written once when they are born, then the chip works out where they are ----------
// 4 vec4: [position, birth] [velocity, life] [size 0, size 1, gravity, drag] [colour 0, colour 1, spin | stretch, layer/uv index]
export const PARTICLE = /* wgsl */ `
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
`;
export const particleWGSL = d =>
  FRAME_WGSL +
  `
@group(0) @binding(0) var<uniform> F: Frame;
@group(0) @binding(1) var<storage, read> pB: array<vec4u>;
fn partAt(i: u32) -> vec4f { return bitcast<vec4f>(pB[i]); }
fn partU(i: u32) -> vec4u { return pB[i]; }
fn unpack8(u: u32) -> vec4f { return unpack4x8unorm(u); }
fn decode8(c: vec3f) -> vec3f { return c * (c * (c * 0.305306011 + 0.682171111) + 0.012522878); }` +
  pre(BASE + TONE + PARTICLE, d) +
  `
struct PV { @builtin(position) clip: vec4f, @location(0) uv: vec2f, @location(1) col: vec4f, @location(2) @interpolate(flat) kind: u32, @location(3) @interpolate(flat) seed: f32 };
@vertex fn vs(@builtin(vertex_index) v: u32) -> PV { let o = particle(v); return PV(o.clip, o.uv, o.col, o.kind, f32((v >> 2u) & 1023u)); }
@fragment fn fs(i: PV) -> @location(0) vec4f { let c = particleColor(i.uv, i.col, i.kind, i.seed); ${d.DIRECT ? 'return vec4f(encode(clamp(c.rgb, vec3f(0), vec3f(1))), c.a);' : 'return c;'} }`;

// ---------- lines in the 3D world ----------
// 2 vec4 per line: [a, width px | colour in b.w]
export const LINE = /* wgsl */ `
struct LO { clip: vec4f, col: vec4f };
fn lineV(v: u32) -> LO {
  let i: u32 = v >> 2u; let a: vec4f = partAt(i * 2u); let b: vec4f = partAt(i * 2u + 1u); let bu: vec4u = partU(i * 2u + 1u); var c0: vec4f = F.vp * vec4f(a.xyz, 1.0); var c1: vec4f = F.vp * vec4f(b.xyz, 1.0);
  let nz: f32 = 0.02; if (c0.w < nz) { c0 = mix(c0, c1, (nz - c0.w) / max(c1.w - c0.w, 1e-5)); } if (c1.w < nz) { c1 = mix(c1, c0, (nz - c1.w) / max(c0.w - c1.w, 1e-5)); }
  let s: vec2f = F.misc.xy * 0.5; let d: vec2f = (c1.xy / c1.w - c0.xy / c0.w) * s; let n: vec2f = normalize(vec2f(-d.y, d.x) + vec2f(1e-6, 0.0)) * a.w * 0.5 / s; var c: vec4f = c0; if ((v & 1u) == 1u) { c = c1; } var side: f32 = 1.0; if ((v & 2u) == 2u) { side = -1.0; }
  return LO(vec4f(c.xy + n * side * c.w, c.z, c.w), unpack8(bu.w));
}`;
export const lineWGSL = d =>
  FRAME_WGSL +
  `
@group(0) @binding(0) var<uniform> F: Frame;
@group(0) @binding(1) var<storage, read> pB: array<vec4u>;
fn partAt(i: u32) -> vec4f { return bitcast<vec4f>(pB[i]); }
fn partU(i: u32) -> vec4u { return pB[i]; }
fn unpack8(u: u32) -> vec4f { return unpack4x8unorm(u); }
fn decode8(c: vec3f) -> vec3f { return c * (c * (c * 0.305306011 + 0.682171111) + 0.012522878); }` +
  LINE +
  `
struct LV { @builtin(position) clip: vec4f, @location(0) @interpolate(flat) col: vec4f };
@vertex fn vs(@builtin(vertex_index) v: u32) -> LV { let o = lineV(v); return LV(o.clip, o.col); }
@fragment fn fs(i: LV) -> @location(0) vec4f { return vec4f(${d.DIRECT ? 'i.col.rgb' : 'decode8(i.col.rgb)'} * i.col.a, i.col.a); }`;

// ---------- compute ----------
// kind '' = in view; 'A' = in view and seen last time (drawn first, to find out what they cover); 'B' = in view and not covered
export const cullWGSL = kind =>
  pre(
    /* wgsl */ `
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
    { SEEN: kind, FIRST: kind === 'A', TEST: kind === 'B' },
  );
// Each step keeps the farthest of four depths. One run makes up to four sizes at once.
export const hzbWGSL = (first, n) => /* wgsl */ `
@group(0) @binding(0) var src: ${first ? 'texture_depth_2d' : 'texture_2d<f32>'};
${Array.from({ length: n }, (_, k) => `@group(0) @binding(${k + 1}) var d${k}: texture_storage_2d<r32float, write>;`).join('\n')}
var<workgroup> g: array<f32, 64>;
@compute @workgroup_size(8, 8) fn cs(@builtin(workgroup_id) w: vec3u, @builtin(local_invocation_id) l: vec3u, @builtin(local_invocation_index) i: u32) {
  let m = vec2i(textureDimensions(src)) - 1; let p = vec2i(w.xy * 8u + l.xy); var v = 1.0; for (var k = 0; k < 4; k++) { v = min(v, textureLoad(src, min(p * 2 + vec2i(k & 1, k >> 1), m), 0)${first ? '' : '.x'}); } textureStore(d0, p, vec4f(v, 0, 0, 1)); g[i] = v;
${Array.from({ length: n - 1 }, (_, k) => `  workgroupBarrier(); if (((l.x | l.y) & ${(2 << k) - 1}u) == 0u) { v = min(min(g[i], g[i + ${1 << k}u]), min(g[i + ${8 << k}u], g[i + ${9 << k}u])); textureStore(d${k + 1}, p >> vec2u(${k + 1}u), vec4f(v, 0, 0, 1)); g[i] = v; }`).join('\n')}
}`;
// Turning set from JavaScript arrives as a plain angle; the chip makes the rotation once per thing.
export const FIX = /* wgsl */ `
@group(0) @binding(0) var<uniform> r: vec4u;
@group(0) @binding(1) var<storage, read_write> xf: array<vec4f>;
@compute @workgroup_size(64) fn cs(@builtin(global_invocation_id) g: vec3u) { if (g.x >= r.y) { return; } let k = (r.x + g.x) * 2u + 1u; let q = xf[k]; if (q.w > 1.5) { let h = q.y * 0.5; xf[k] = vec4f(0, sin(h), 0, cos(h)); } }`;
// One thread per joint: blend two frames of a baked clip, and two clips while fading.
export const POSE = /* wgsl */ `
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
}`;
export const blitWGSL = () => `
@group(0) @binding(0) var<uniform> U: array<vec4f, 2>;
@group(0) @binding(1) var t: texture_2d<f32>;
@group(0) @binding(2) var s: sampler;
const Z: f32 = 0.0;${FULL_WGSL}
@fragment fn fs(q: Q) -> @location(0) vec4f { let P = U[0]; let e = abs(q.uv - 0.5) * P.xy - P.xy * 0.5 + P.z; let d = length(max(e, vec2f(0))) + min(max(e.x, e.y), 0.0) - P.z; let a = clamp(0.5 - d, 0.0, 1.0); let b = U[1].w * clamp(d + P.w + 0.5, 0.0, 1.0); return vec4f(mix(textureSampleLevel(t, s, q.uv, 0.0).rgb, U[1].rgb, b), 1.0) * a; }`;
export const NINE = () => /* wgsl */ `
@group(0) @binding(0) var cube: texture_cube<f32>;
@group(0) @binding(1) var lin: sampler;
@group(0) @binding(2) var<storage, read_write> out9: array<vec4f, 9>;
fn cubeAt(d: vec3f, l: f32) -> vec3f { return textureSampleLevel(cube, lin, d, l).rgb; }
${/fn nine[\s\S]*?\n}\n/.exec(BAKE)[0]}
@compute @workgroup_size(9) fn cs(@builtin(local_invocation_index) k: u32) { out9[k] = vec4f(nine(k), 1.0); }`;
export const MIPS = /* wgsl */ `
@group(0) @binding(0) var t: texture_2d<f32>;
@group(0) @binding(1) var s: sampler;
const Z: f32 = 0.0;${FULL_WGSL}
@fragment fn fs(q: Q) -> @location(0) vec4f { return textureSampleLevel(t, s, q.uv, 0.0); }`;

// ---------- GLSL wrappers ----------
export const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; precision highp usampler2D; precision highp samplerCube; precision highp sampler2DArray; precision highp sampler2DArrayShadow;
#define select(a,b,c) ((c)?(b):(a))
`;
const DATA_GLSL = `${FRAME_GLSL}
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
const TEX_GLSL = `uniform sampler2D tBase, tNorm, tMR, tGlow, tAO;
vec4 texBase(vec2 uv) { return texture(tBase, uv); } vec4 texNorm(vec2 uv) { return texture(tNorm, uv); } vec4 texMR(vec2 uv) { return texture(tMR, uv); } vec4 texGlow(vec2 uv) { return texture(tGlow, uv); } vec4 texAO(vec2 uv) { return texture(tAO, uv); }
`;
const LIT_GLSL = `uniform sampler2DArrayShadow shadowMap; uniform samplerCube envCube; layout(std140) uniform Round { vec4 sh[9]; } R9; uniform highp sampler3D giT; vec4 giAt(vec3 p) { return textureLod(giT, p, 0.0); } uniform sampler2D lightB; uniform usampler2D cellB;
float tap(vec2 uv, int layer, float z) { return texture(shadowMap, vec4(uv, float(layer), z)); }
vec3 envSpec(vec3 d, float lod) { return textureLod(envCube, d, lod).rgb; }
vec3 round9(vec3 d, float a, float b) { return max(R9.sh[0].rgb + (R9.sh[1].rgb * d.y + R9.sh[2].rgb * d.z + R9.sh[3].rgb * d.x) * a + (R9.sh[4].rgb * (d.x * d.y) + R9.sh[5].rgb * (d.y * d.z) + R9.sh[6].rgb * (3.0 * d.z * d.z - 1.0) + R9.sh[7].rgb * (d.x * d.z) + R9.sh[8].rgb * (d.x * d.x - d.y * d.y)) * b, vec3(0.0)); }
vec3 envDiff(vec3 d) { return round9(d, 1.0, 1.0); } vec3 envRough(vec3 d, float r) { return round9(d, 1.45 - 0.55 * r, 2.9 - 1.9 * r); }
vec4 lightAt(uint i) { return texelFetch(lightB, at(i), 0); } uvec4 cellAt(uint i) { return texelFetch(cellB, at(i), 0); }
`;
const IN_GLSL = d =>
  `layout(location=0) in vec3 p; layout(location=1) in vec2 no; layout(location=2) in vec2 uv; layout(location=3) in vec4 col; ${d.SKIN ? 'layout(location=4) in uvec4 j; layout(location=5) in vec4 w; ' : ''}layout(location=6) in vec4 inA; layout(location=7) in uvec4 inB; layout(location=8) in uvec4 inC; ${d.SKIN ? 'layout(location=9) in uint inJ;' : 'const uint inJ = 0u;'}\n`;
const SEE_GLSL = `uniform sampler2D behindT, behindDT, mirrorT; uniform vec4 R;
ivec2 dotOf(vec2 uv) { vec2 p = vec2(uv.x, 1.0 - uv.y) * F.misc.xy - vec2(0.0, Y); return ivec2(clamp(p, vec2(0.0), R.xy - 1.0)); }
vec3 behind(vec2 uv) { vec2 p = vec2(uv.x, 1.0 - uv.y) * F.misc.xy - vec2(0.0, Y); return textureLod(behindT, clamp(p, vec2(0.5), R.xy - 0.5) / R.zw, 0.0).rgb; }
vec4 mirrorAt(vec2 uv) { return textureLod(mirrorT, vec2(uv.x, 1.0 - uv.y), 0.0); }
float behindZ(vec2 uv) { float z = texelFetch(behindDT, dotOf(uv), 0).r, n = F.fwd.w, f = F.grade.w; return F.right.w < 0.0 ? n + z * (f - n) : n * f / (f - z * (f - n)); }
`;
// Nothing about a mesh is handed on "flat". Safari on iPad and iPhone draws flat shading by first writing out a fresh copy of the
// index buffer, for every single draw, and that buffer holds many models: a big game could ask for a gigabyte a frame and be shut
// down. All three corners of a triangle carry the same numbers here, so handing them on smoothly gives exactly the same picture.
export function sceneGLSL(d, hooks = {}) {
  d = { ...d, STREAM: true };
  const v =
    HEAD +
    DATA_GLSL +
    IN_GLSL(d) +
    toGLSL(pre(BASE + VERTEX.replace('/*OWN*/', '').replace('/*SHAPE*/', (d.WATER ? WAVES : '') + (hooks.shape || '')), d)) +
    `
out vec3 vW; out vec3 vN; out vec2 vU; out vec4 vC; out vec3 vI;
void main() { VO o = vertex(${VS_ARGS(d)}); gl_Position = vec4(o.clip.xy, o.clip.z * 2.0 - o.clip.w, o.clip.w); vW = o.world; vN = o.n; vU = o.uv; vC = o.col; vI = vec3(o.mat, o.id & 1023u, o.id >> 10u); }`;
  const f =
    HEAD +
    DATA_GLSL +
    (d.TEX || d.MAPS ? TEX_GLSL : '') +
    LIT_GLSL +
    'uniform float Y;\n' +
    (d.WATER ? SEE_GLSL : '') +
    toGLSL(
      pre(
        BASE +
          TONE +
          ENDING +
          LIGHTING.replace('/*OWN2*/', '').replace('/*SURFACE*/', hooks.surface || '') +
          (d.WATER ? WAVES + WATER : ''),
        d,
      ),
    ) +
    `
in vec3 vW; in vec3 vN; in vec2 vU; in vec4 vC; in vec3 vI; out vec4 o;
void main() { uvec3 k = uvec3(vI + 0.5); vec2 at = vec2(gl_FragCoord.x, F.misc.y - gl_FragCoord.y - Y); o = ${d.WATER ? 'water(vW, vN, k.x, at)' : 'surface(vW, vN, vU, vC, k.x, k.y + (k.z << 10u), at, gl_FrontFacing)'}; }`;
  return [v, f];
}
export function depthGLSL(d, hooks = {}) {
  d = { ...d, STREAM: true };
  const v =
    HEAD +
    DATA_GLSL +
    IN_GLSL(d) +
    toGLSL(pre(BASE + VERTEX.replace('/*OWN*/', '').replace('/*SHAPE*/', (d.WATER ? WAVES : '') + (hooks.shape || '')), d)) +
    `
out vec2 vU; out float vA; out float vI;
void main() { VO o = vertex(${VS_ARGS(d)}); gl_Position = vec4(o.clip.xy, o.clip.z * 2.0 - o.clip.w, o.clip.w); vU = o.uv; vA = o.col.a; vI = float(o.mat); }`;
  return [
    v,
    HEAD +
      (d.MASK
        ? DATA_GLSL +
          TEX_GLSL +
          `in vec2 vU; in float vA; in float vI; void main() { uint vM = uint(vI + 0.5); vec4 m = matAt(vM * 7u + 3u); if (texBase(vU * m.xy + m.zw).a * vA * matAt(vM * 7u).a < matAt(vM * 7u + 1u).w) discard; }`
        : 'void main() {}'),
  ];
}
export const FULL_GLSL =
  HEAD +
  `out vec2 vUv; uniform float Z; void main() { vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); gl_Position = vec4(p * 2.0 - 1.0, Z, 1.0); vUv = p; }`;
export const skyGLSL = d => [
  FULL_GLSL,
  HEAD +
    FRAME_GLSL +
    SKY_GLSL +
    `uniform samplerCube cube; uniform sampler2D cloudT; vec2 cloudTex(vec2 uv) { return textureLod(cloudT, uv, 0.0).xy; } vec3 cubeAt(vec3 d, float l) { return textureLod(cube, d, l).rgb; }` +
    toGLSL(pre(BASE + TONE + ENDING + SKY + BACKDROP, d)) +
    `in vec2 vUv; out vec4 o; void main() { o = backdrop(vUv * 2.0 - 1.0); }`,
];
export const bakeGLSL = () => [
  FULL_GLSL,
  HEAD +
    SKY_GLSL +
    `uniform vec4 B; uniform samplerCube cube; uniform sampler2D flat_; vec3 cubeAt(vec3 d, float l) { return textureLod(cube, d, l).rgb; } vec3 flatAt(vec2 uv) { return textureLod(flat_, uv, 0.0).rgb; }` +
    toGLSL(BASE + SKY + FACE + BAKE).replace('i >> 1u', 'i >> 1') +
    `in vec2 vUv; out vec4 o; void main() { o = bake(vUv); }`,
]; // GL cube faces are stored y down, like the uv here
export const postGLSL = d => [
  FULL_GLSL,
  HEAD +
    FRAME_GLSL +
    `uniform vec4 P, P2; uniform float Y; uniform sampler2D tSrc, tBloom, tAO, tDepth, tAir; in vec2 vUv; out vec4 o;
vec4 src4(vec2 uv) { return textureLod(tSrc, vec2(uv.x, 1.0 - uv.y), 0.0); } vec3 dot1(vec2 p) { ivec2 s = textureSize(tSrc, 0), q = clamp(ivec2(p), ivec2(0), s - 1); return texelFetch(tSrc, ivec2(q.x, s.y - 1 - q.y), 0).rgb; } vec4 airAt(vec2 uv) { return textureLod(tAir, vec2(uv.x, 1.0 - uv.y), 0.0); }
vec3 src(vec2 uv) { return textureLod(tSrc, vec2(uv.x, 1.0 - uv.y), 0.0).rgb; } vec2 srcSize() { return vec2(textureSize(tSrc, 0)); } vec3 bloomAt(vec2 uv) { return textureLod(tBloom, vec2(uv.x, 1.0 - uv.y), 0.0).rgb; } float aoAt(vec2 uv) { return textureLod(tAO, vec2(uv.x, 1.0 - uv.y), 0.0).r; }
vec2 depthSize() { return vec2(textureSize(tDepth, 0)); } float depthAt(vec2 t) { float z = texelFetch(tDepth, ivec2(int(t.x), textureSize(tDepth, 0).y - 1 - int(t.y)), 0).r; float n = F.fwd.w, f = F.grade.w; return n * f / (f - z * (f - n)); }` +
    toGLSL(pre(BASE + TONE + POST, d)) +
    `
void main() { o = post(vec2(vUv.x, 1.0 - vUv.y), vec2(gl_FragCoord.x, F.misc.y - gl_FragCoord.y - Y)); }`,
];
export const layGLSL = deep => [
  FULL_GLSL,
  HEAD +
    `uniform sampler2D tSrc${deep ? ', tDepth' : ''}; uniform float Y; out vec4 o; void main() { ivec2 p = ivec2(gl_FragCoord.xy) - ivec2(0, int(Y)); o = texelFetch(tSrc, p, 0);${deep ? ' gl_FragDepth = texelFetch(tDepth, p, 0).r;' : ''} }`,
];
export const airGLSL = () => [
  FULL_GLSL,
  HEAD +
    FRAME_GLSL +
    `uniform sampler2DArrayShadow shadowMap; uniform sampler2D lightB, tDepth; in vec2 vUv; out vec4 o; float tap(vec2 uv, int layer, float z) { return texture(shadowMap, vec4(uv, float(layer), z)); } vec4 lightAt(uint i) { return texelFetch(lightB, ivec2(int(i & 1023u), int(i >> 10u)), 0); } vec2 ndcUV(vec2 p) { return p * 0.5 + 0.5; }
float airZ(vec2 uv) { ivec2 s = textureSize(tDepth, 0); float z = texelFetch(tDepth, clamp(ivec2(vec2(uv.x, 1.0 - uv.y) * vec2(s)), ivec2(0), s - 1), 0).r, n = F.fwd.w, f = F.grade.w; return n * f / (f - z * (f - n)); }` +
    toGLSL(BASE + AIR) +
    ` void main() { o = airPass(vec2(vUv.x, 1.0 - vUv.y), gl_FragCoord.xy); }`,
];
export const blitGLSL = () => [
  FULL_GLSL,
  HEAD +
    `uniform sampler2D tSrc; uniform vec4 P, P2; in vec2 vUv; out vec4 o; void main() { vec2 q = abs(vUv - 0.5) * P.xy - P.xy * 0.5 + P.z; float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - P.z, a = clamp(0.5 - d, 0.0, 1.0), b = P2.w * clamp(d + P.w + 0.5, 0.0, 1.0); o = vec4(mix(textureLod(tSrc, vUv, 0.0).rgb, P2.rgb, b), 1.0) * a; }`,
];
const QUAD_HEAD =
  HEAD +
  `uniform View2 { vec4 a, b, c, d; } U; uniform usampler2D qB; uniform usampler2D qU;
ivec2 at(uint i) { return ivec2(int(i & 1023u), int(i >> 10u)); }
vec4 quadAt(uint i) { return uintBitsToFloat(texelFetch(qB, at(i), 0)); } uvec4 quadU(uint i) { return texelFetch(qB, at(i), 0); } vec4 clipAt(uint i) { return uintBitsToFloat(texelFetch(qU, at(i), 0)); } uvec4 spA(uint i) { return texelFetch(qU, at(i), 0); }
float asf(uint u) { return uintBitsToFloat(u); } vec4 unpack8(uint u) { return vec4(float(u & 255u), float((u >> 8u) & 255u), float((u >> 16u) & 255u), float(u >> 24u)) / 255.0; } vec2 unpackUV(uint u) { return vec2(float(u & 65535u), float(u >> 16u)) / 65535.0; }
`.replace('uniform View2', 'layout(std140) uniform View2');
const halfFix = s => s.replace(/\bhalf\b/g, 'half_');
export const quadGLSL = () => {
  const q = halfFix(toGLSL(BASE + QUAD)),
    cut = q.indexOf('vec4 quadColor'),
    end = q.indexOf('struct SO');
  return [
    QUAD_HEAD +
      q.slice(0, cut) +
      q.slice(end) +
      `
out vec2 vU; out vec2 vL; flat out vec2 vH; flat out vec4 vP; flat out vec4 vA; flat out vec4 vB; flat out uint vK; out vec2 vS; flat out vec4 vCl;
void main() { QO o = quad(uint(gl_VertexID)); gl_Position = o.clip; vU = o.uv; vL = o.loc; vH = o.half_; vP = o.par; vA = o.c0; vB = o.c1; vK = o.kind; vS = o.scr; vCl = o.cl; }`,
    QUAD_HEAD +
      'uniform sampler2DArray tex; vec4 atlas(vec2 uv, int l) { vec2 s = vec2(textureSize(tex, 0).xy); vec2 a = dFdx(uv) * s; vec2 b = dFdy(uv) * s; float m = 0.5 * log2(max(max(dot(a, a), dot(b, b)), 1e-8)); return textureLod(tex, vec3(uv, float(l & 255)), l > 255 ? 0.0 : clamp(m - 0.25, 0.0, 3.0)); }' +
      halfFix(toGLSL(BASE)) +
      q.slice(cut, end) +
      `
in vec2 vU; in vec2 vL; flat in vec2 vH; flat in vec4 vP; flat in vec4 vA; flat in vec4 vB; flat in uint vK; in vec2 vS; flat in vec4 vCl; out vec4 o; void main() { o = quadColor(vU, vL, vH, vP, vA, vB, vK, vS, vCl); }`,
  ];
};
export const spriteGLSL = own => [
  HEAD +
    `uniform vec4 R; layout(std140) uniform View2 { vec4 a, b, c, d; } U; layout(location=0) in vec2 m; layout(location=1) in vec2 uv; layout(location=2) in vec4 col; layout(location=3) in uint l; out vec2 vU; out vec4 vC; out float vL;
void main() { vec2 q = m - U.a.xy, w = vec2(q.x * U.b.x - q.y * U.b.y, q.x * U.b.y + q.y * U.b.x) + U.a.zw; gl_Position = vec4(w.x / U.c.x * 2.0 - 1.0, 1.0 - w.y / U.c.y * 2.0, 0.0, 1.0); vU = uv${own ? ' * R.xy + R.zw' : ''}; vC = vec4(col.rgb * col.a, col.a); vL = float(l & 255u); }`,
  own
    ? HEAD + 'uniform sampler2D tex; in vec2 vU; in vec4 vC; out vec4 o; void main() { o = texture(tex, vU) * vC; }'
    : HEAD +
      'uniform sampler2DArray tex; uniform float L; in vec2 vU; in vec4 vC; in float vL; out vec4 o; void main() { o = (L < 0.0 ? texture(tex, vec3(vU, floor(vL + 0.5))) : textureLod(tex, vec3(vU, floor(vL + 0.5)), L)) * vC; }',
];
const PART_HEAD = `${FRAME_GLSL} uniform usampler2D pB; ivec2 at(uint i) { return ivec2(int(i & 1023u), int(i >> 10u)); } vec4 partAt(uint i) { return uintBitsToFloat(texelFetch(pB, at(i), 0)); } uvec4 partU(uint i) { return texelFetch(pB, at(i), 0); }
vec4 unpack8(uint u) { return vec4(float(u & 255u), float((u >> 8u) & 255u), float((u >> 16u) & 255u), float(u >> 24u)) / 255.0; } vec3 decode8(vec3 c) { return c * (c * (c * 0.305306011 + 0.682171111) + 0.012522878); }
`;
export const particleGLSL = d => {
  const q = toGLSL(BASE + TONE + PARTICLE),
    cut = q.indexOf('vec4 particleColor');
  return [
    HEAD +
      PART_HEAD +
      q.slice(0, cut) +
      `out vec2 vU; out vec4 vC; flat out uint vK; flat out float vS; void main() { PO o = particle(uint(gl_VertexID)); gl_Position = vec4(o.clip.xy, o.clip.z * 2.0 - o.clip.w, o.clip.w); vU = o.uv; vC = o.col; vK = o.kind; vS = float((gl_VertexID >> 2) & 1023); }`,
    HEAD +
      FRAME_GLSL +
      toGLSL(BASE + TONE) +
      q.slice(cut) +
      `in vec2 vU; in vec4 vC; flat in uint vK; flat in float vS; out vec4 o; void main() { vec4 c = particleColor(vU, vC, vK, vS); o = ${d.DIRECT ? 'vec4(encode(clamp(c.rgb, 0.0, 1.0)), c.a)' : 'c'}; }`,
  ];
};
export const lineGLSL = d => [
  HEAD +
    PART_HEAD +
    toGLSL(LINE) +
    `flat out vec4 vC; void main() { LO o = lineV(uint(gl_VertexID)); gl_Position = vec4(o.clip.xy, o.clip.z * 2.0 - o.clip.w, o.clip.w); vC = vec4(${d.DIRECT ? 'o.col.rgb' : 'decode8(o.col.rgb)'} * o.col.a, o.col.a); }`,
  HEAD + `flat in vec4 vC; out vec4 o; void main() { o = vC; }`,
];

// ---------- splats: a scene captured from photos, drawn as millions of soft ellipses ----------
// two rows each: [x y z, colour] [six numbers of its shape, packed in threes of half floats, -]
export const SPLAT = /* wgsl */ `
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
`;
const splatTone = d =>
  d.DIRECT
    ? 'fn TO(c: vec3f) -> vec3f { return c; }'
    : 'fn TO(c: vec3f) -> vec3f { let q: vec3f = decode(min(c, vec3f(0.98))); return q / max(1.3 - q, vec3f(0.14)) * 0.9 / F.misc.z; }';
export const splatWGSL = d =>
  FRAME_WGSL +
  `
@group(0) @binding(0) var<uniform> F: Frame;
@group(0) @binding(1) var<uniform> M: mat4x4f;
@group(0) @binding(2) var<storage, read> sB: array<vec4u>;
fn spl(i: u32) -> vec4u { return sB[i]; } fn asf(u: u32) -> f32 { return bitcast<f32>(u); } fn unpack8(u: u32) -> vec4f { return unpack4x8unorm(u); } fn halves(u: u32) -> vec2f { return unpack2x16float(u); }
` +
  BASE +
  TONE +
  splatTone(d) +
  SPLAT +
  `
struct V { @builtin(position) clip: vec4f, @location(0) uv: vec2f, @location(1) @interpolate(flat) col: vec4f };
@vertex fn vs(@builtin(vertex_index) v: u32, @location(0) i: u32) -> V { let o = splat(v, i); return V(o.clip, o.uv, o.col); }
@fragment fn fs(i: V) -> @location(0) vec4f { return splatColor(i.uv, i.col); }`;
export const splatGLSL = d => [
  HEAD +
    FRAME_GLSL +
    `uniform mat4 M; uniform usampler2D sB; layout(location=6) in uint id; uvec4 spl(uint i) { return texelFetch(sB, ivec2(int(i & 2047u), int(i >> 11u)), 0); } float asf(uint u) { return uintBitsToFloat(u); } vec2 halves(uint u) { return unpackHalf2x16(u); }
vec4 unpack8(uint u) { return vec4(float(u & 255u), float((u >> 8u) & 255u), float((u >> 16u) & 255u), float(u >> 24u)) / 255.0; }` +
    toGLSL(BASE + TONE + splatTone(d) + SPLAT) +
    `out vec2 vU; out vec4 vC; void main() { PS o = splat(uint(gl_VertexID), id); gl_Position = vec4(o.clip.xy, o.clip.z * 2.0 - o.clip.w, o.clip.w); vU = o.uv; vC = o.col; }`,
  HEAD +
    FRAME_GLSL +
    toGLSL(BASE + TONE + splatTone(d)) +
    `in vec2 vU; in vec4 vC; out vec4 o; void main() { float r = dot(vU, vU); if (r > 4.0) discard; float a = vC.a * exp(-r); o = vec4(TO(vC.rgb) * a, a); }`,
];

// The same tone curves for the processor: what a colour looks like on screen (0 to 1, still linear), and the light it takes to get there.
export function toneOf(c, kind) {
  if (kind < 0.5) return c.map(x => Math.max(0, Math.min(1, (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14))));
  if (kind > 3.5 && kind < 4.5) {
    const y = c.map(v => v / 0.6),
      d = (a, b, e, v = y) => a * v[0] + b * v[1] + e * v[2],
      v = [d(0.59719, 0.35458, 0.04823), d(0.076, 0.90834, 0.01566), d(0.0284, 0.13383, 0.83777)].map(
        v => (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.432951) + 0.238081),
      );
    return [d(1.60475, -0.53108, -0.07367, v), d(-0.10208, 1.10813, -0.00605, v), d(-0.00327, -0.07276, 1.07602, v)].map(v =>
      Math.max(0, Math.min(1, v)),
    );
  }
  if (kind > 4.5) return c.map(x => x / (1 + x));
  if (kind > 0.5 && kind < 1.5) {
    const d = (a, b, e, v) => a * v[0] + b * v[1] + e * v[2];
    let v = [d(0.842479, 0.0784336, 0.0792237, c), d(0.0423282, 0.878468, 0.0791661, c), d(0.0423756, 0.0784336, 0.879142, c)].map(x => {
      const z = Math.max(0, Math.min(1, (Math.log2(Math.max(x, 1e-10)) + 12.47393) / 16.5)),
        q = z * z,
        w = q * q;
      return 15.5 * w * q - 40.14 * w * z + 31.96 * w - 6.868 * q * z + 0.4298 * q + 0.1191 * z - 0.00232;
    });
    const l = d(0.2126, 0.7152, 0.0722, v);
    v = v.map(x => l + (x - l) * 1.25);
    return [d(1.196879, -0.0980208, -0.0990297, v), d(-0.0528968, 1.151903, -0.0989611, v), d(-0.0529716, -0.0980434, 1.151073, v)].map(
      x => Math.max(0, Math.min(1, x)) ** 2.2,
    );
  }
  if (kind < 2.5) {
    const m = Math.min(...c),
      o = m < 0.08 ? m - 6.25 * m * m : 0.04,
      v = c.map(x => x - o),
      p = Math.max(...v);
    if (p < 0.76) return v.map(x => Math.max(0, x));
    const n = 1 - 0.0576 / (p - 0.52),
      g = 1 - 1 / (0.15 * (p - n) + 1);
    return v.map(x => ((x * n) / p) * (1 - g) + n * g);
  }
  return c.map(x => Math.max(0, Math.min(1, x)));
}
export function lightFor(c, kind, exposure = 1) {
  if (kind > 2.5 && kind < 3.5) return c.map(v => v / exposure);
  let x = c.map(v => Math.max(1e-4, v));
  const t = c.map(v => Math.min(0.985, Math.max(1e-4, v)));
  for (let i = 0; i < 60; i++) {
    const y = toneOf(x, kind);
    x = x.map((v, k) => Math.max(1e-6, v * (t[k] / Math.max(1e-5, y[k])) ** 0.8));
  }
  return x.map(v => v / exposure);
}
