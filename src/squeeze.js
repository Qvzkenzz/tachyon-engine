import { GL } from './gl.js';
import { FULL_GLSL, HEAD } from './shaders.js';
// ---------------------------------------------------------------------------------------------
// Pictures that shrink themselves. A picture normally takes four bytes a dot on the graphics chip,
// which adds up to hundreds of megabytes. iPads, iPhones, newer Macs and most Android phones can read
// ASTC pictures: same size in dots, a quarter of the memory. Once a game's pictures pass 96 MB, the graphics chip packs each picture
// (and every smaller step of it) itself as it loads, so there is nothing extra to download.
// One 4 x 4 block at a time: the best line through its colours is found, refined three times against
// what the chip will really show, and stored as two end colours and sixteen steps between them. Where three
// or more colours meet in one block (lettering, thin lines) it is split in two, each half with its own line.
// Blocks of one flat colour are stored exactly.
// ---------------------------------------------------------------------------------------------
const SQ_FS = `#version 300 es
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
}`,
  SQ_VS = `#version 300 es
void main() { gl_Position = vec4(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0, 0.0, 1.0); }`;
// Tables the shader looks things up in. Row 0: for every wanted value 0..255 the nearest one a block can hold (192 of them);
// row 1: five base-3 digits packed together; rows 2 and 3: the same for 40 values and base-5 digits; row 4: ways of splitting
// a block in two, as sixteen bits and the number that asks for it. ASTC has 437 different ones; these 128 do nearly all the
// good.
var SPLITS = [
  28, 17, 78, 39, 20, 16, 107, 43, 72, 116, 149, 204, 359, 210, 156, 246, 29, 8, 2, 976, 476, 198, 877, 993, 62, 325, 10, 389, 324, 183,
  194, 48, 24, 766, 553, 53, 836, 529, 888, 50, 478, 293, 479, 36, 137, 232, 684, 161, 833, 253, 131, 307, 66, 114, 818, 249, 44, 30, 812,
  329, 567, 601, 89, 61, 207, 828, 695, 639, 471, 511, 799, 47, 534, 339, 987, 37, 475, 171, 988, 280, 68, 404, 593, 594, 418, 91, 262, 703,
  373, 99, 264, 69, 756, 484, 578, 619, 273, 807, 9, 899, 124, 959, 211, 181, 504, 143, 100, 281, 881, 666, 344, 441, 245, 625, 73, 542,
  773, 351, 999, 726, 716, 605, 226, 673, 184, 890, 90, 94,
];
var sqTable = () => {
  const pat = new Map(),
    hash = p => {
      p = (p ^ (p >>> 15)) >>> 0;
      p = (p - (p << 17)) >>> 0;
      p = (p + (p << 7)) >>> 0;
      p = (p + (p << 4)) >>> 0;
      p = (p ^ (p >>> 5)) >>> 0;
      p = (p + (p << 16)) >>> 0;
      p = (p ^ (p >>> 7)) >>> 0;
      p = (p ^ (p >>> 3)) >>> 0;
      p = (p ^ (p << 6)) >>> 0;
      return (p ^ (p >>> 17)) >>> 0;
    };
  for (const n of SPLITS) {
    const seed = n + 1024,
      r = hash(seed),
      k = s => {
        const v = (r >>> s) & 15;
        return v * v;
      },
      a1 = seed & 1 ? (seed & 2 ? 4 : 5) : 5,
      a2 = seed & 1 ? 5 : seed & 2 ? 4 : 5,
      s1 = k(0) >> a1,
      s2 = k(4) >> a2,
      s3 = k(8) >> a1,
      s4 = k(12) >> a2;
    let m = 0;
    for (let i = 0; i < 16; i++) {
      const x = (i & 3) * 2,
        y = (i >> 2) * 2;
      if (((s1 * x + s2 * y + (r >>> 14)) & 63) < ((s3 * x + s4 * y + (r >>> 10)) & 63)) m |= 1 << i;
    }
    pat.set(m, n);
  }
  const near = (o, at, n, real) => {
      const R = Array.from({ length: n }, (_, q) => real(q));
      for (let v = 0; v < 256; v++) {
        let k = 0;
        for (let q = 1; q < n; q++) if (Math.abs(R[q] - v) < Math.abs(R[k] - v)) k = q;
        o[at + v] = k | (R[k] << 8);
      }
    },
    fin = (t, a) => {
      const A2 = a ? 511 : 0;
      return (A2 & 128) | ((t ^ A2) >> 2);
    };
  const rows = 4 + Math.ceil(pat.size / 256),
    o = new Uint32Array(256 * rows);
  near(o, 0, 192, q => {
    const x = (q >> 1) & 31;
    return fin((q >> 6) * 5 + ((x << 4) | (x >> 4)), q & 1);
  });
  near(o, 512, 40, q => {
    const x = (q >> 1) & 3,
      c = x >> 1;
    return fin((q >> 3) * 26 + ((x << 7) | (x << 1) | c), q & 1);
  });
  for (let T2 = 255; T2 >= 0; T2--) {
    let C, t0, t1, t2, t3, t4;
    if (((T2 >> 2) & 7) === 7) {
      C = ((T2 >> 5) << 2) | (T2 & 3);
      t4 = t3 = 2;
    } else {
      C = T2 & 31;
      if (((T2 >> 5) & 3) === 3) {
        t4 = 2;
        t3 = T2 >> 7;
      } else {
        t4 = T2 >> 7;
        t3 = (T2 >> 5) & 3;
      }
    }
    if ((C & 3) === 3) {
      t2 = 2;
      t1 = C >> 4;
      t0 = (((C >> 3) & 1) << 1) | ((C >> 2) & 1 & ~((C >> 3) & 1));
    } else if (((C >> 2) & 3) === 3) {
      t2 = 2;
      t1 = 2;
      t0 = C & 3;
    } else {
      t2 = C >> 4;
      t1 = (C >> 2) & 3;
      t0 = (((C >> 1) & 1) << 1) | (C & 1 & ~((C >> 1) & 1));
    }
    o[256 + t0 + 3 * t1 + 9 * t2 + 27 * t3 + 81 * t4] = T2;
  }
  for (let q = 127; q >= 0; q--) {
    let a, b, c;
    const lo = q & 1;
    if (((q >> 1) & 3) === 3 && !(q >> 5)) {
      c = (lo << 2) | (((q >> 4) & 1 & ~lo) << 1) | ((q >> 3) & 1 & ~lo);
      a = b = 4;
    } else {
      let C;
      if (((q >> 1) & 3) === 3) {
        c = 4;
        C = (((q >> 3) & 3) << 3) | ((~(q >> 5) & 3) << 1) | lo;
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
  for (const [m, n] of pat) o[i++] = (m | (n << 16)) >>> 0;
  return { o, rows, n: pat.size };
};
// Reads the picture in `from` size by size and hands the packed result over in slices: put(level, first row, width, rows, bytes).
// A slice is at most 65,536 blocks, so even a slow graphics chip is never kept busy for long.
GL.prototype.squeezed = function (from, w, h, levels, srgb, put) {
  const gl = this.gl,
    T2 = gl.TEXTURE_2D,
    bw = (w + 3) >> 2,
    slice = Math.max(16, Math.min(256, ((65536 / bw) >> 4) << 4)),
    K = (this.sq ||= {}),
    still = () => {
      for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(T2, k, gl.NEAREST);
    };
  K.idle = 0;
  if (!K.p) {
    const p = (K.p = gl.createProgram());
    for (const [t, s] of [
      [gl.VERTEX_SHADER, SQ_VS],
      [gl.FRAGMENT_SHADER, SQ_FS],
    ]) {
      const x = gl.createShader(t);
      gl.shaderSource(x, s);
      gl.compileShader(x);
      if (!gl.getShaderParameter(x, gl.COMPILE_STATUS) && !gl.isContextLost()) console.warn('Tachyon squeeze:', gl.getShaderInfoLog(x));
      gl.attachShader(p, x);
      gl.deleteShader(x);
    }
    gl.linkProgram(p);
    K.ok = gl.getProgramParameter(p, gl.LINK_STATUS);
    if (!K.ok) return false;
    K.u = {};
    for (const n of ['S', 'Q', 'R', 'O', 'N']) K.u[n] = gl.getUniformLocation(p, n);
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
    const a = Math.max(1, w >> l),
      b = Math.max(1, h >> l),
      W = (a + 3) >> 2,
      H = (b + 3) >> 2;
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
      gl.uniform4i(K.u.R, l, a, b, srgb ? 1 : 0);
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
// Packs one picture. Gives back the packed one, or nothing if this graphics chip can't do it or got it wrong.
GL.prototype.squeeze = function (from, w, h, levels, srgb) {
  if (!this.astc || this.noSqueeze) return null;
  const gl = this.gl,
    T2 = gl.TEXTURE_2D,
    F = srgb ? 0x93d0 : 0x93b0,
    y = gl.createTexture();
  for (let i = 0; i < 9 && gl.getError(); i++);
  this.bind(15, T2, y);
  gl.texStorage2D(T2, levels, F, w, h);
  const ok =
    this.squeezed(from, w, h, levels, srgb, (l, at, a, b, d) => {
      this.bind(15, T2, y);
      gl.compressedTexSubImage2D(T2, l, 0, at, a, b, F, d);
    }) &&
    !gl.getError() &&
    this.alike(from, y, w, h, levels);
  if (!ok) {
    gl.deleteTexture(y);
    this.noSqueeze = true;
    console.warn("Tachyon: this graphics chip can't pack pictures, so they stay as they are.");
    return null;
  }
  return y;
};
// Do these two show the same thing? Looks at the middle of the full size, and at the whole picture at about 64 dots.
GL.prototype.alike = function (a, b, w, h, levels) {
  const gl = this.gl,
    T2 = gl.TEXTURE_2D,
    K = this.sq,
    p = this.prog('peek', () => [
      FULL_GLSL,
      HEAD + 'uniform sampler2D S; uniform ivec3 A; out vec4 o; void main() { o = texelFetch(S, ivec2(gl_FragCoord.xy) + A.xy, A.z); }',
    ]),
    n = 64;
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
  for (const l of new Set([0, Math.min(levels - 1, Math.max(0, Math.ceil(Math.log2(Math.max(w, h) / n))))])) {
    const lw = Math.max(1, w >> l),
      lh = Math.max(1, h >> l),
      W = Math.min(n, lw),
      H = Math.min(n, lh),
      x = (lw - W) >> 1,
      y = (lh - H) >> 1,
      A = see(a, l, x, y, W, H),
      B = see(b, l, x, y, W, H);
    let d = 0;
    for (let i = 0; i < A.length; i++) d += Math.abs(A[i] - B[i]);
    if (d / A.length > 8) good = false;
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return good;
};
// the working buffers are only needed while loading
GL.prototype.squeezeDone = function () {
  const gl = this.gl,
    K = this.sq;
  if (!K) return;
  for (const t of [K.t, K.q, K.s]) if (t) gl.deleteTexture(t);
  for (const f of [K.f, K.g]) if (f) gl.deleteFramebuffer(f);
  if (K.p) gl.deleteProgram(K.p);
  this.sq = null;
};
