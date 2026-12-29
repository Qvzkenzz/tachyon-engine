// Tachyon's core: the work that has to be done on the processor, four at a time.
// Built by core/build.mjs with clang, straight to WebAssembly. No library is used.
#include <wasm_simd128.h>
typedef unsigned char u8; typedef unsigned short u16; typedef unsigned int u32; typedef int i32; typedef float f32;
#define OUT(n) __attribute__((export_name(#n)))
#define IN static inline __attribute__((always_inline))
#define F4(x) wasm_f32x4_splat(x)
#define I4(x) wasm_i32x4_splat(x)
#define ADD wasm_f32x4_add
#define SUB wasm_f32x4_sub
#define MUL wasm_f32x4_mul
#define DIV wasm_f32x4_div
#define SEL(a, b, m) wasm_v128_bitselect(a, b, m) /* m ? a : b */
#define LD wasm_v128_load
#define ST wasm_v128_store
IN f32 fmin_(f32 a, f32 b) { return a < b ? a : b; } IN f32 fmax_(f32 a, f32 b) { return a > b ? a : b; } IN f32 abs_(f32 a) { return __builtin_fabsf(a); } IN f32 sqrt_(f32 a) { return __builtin_sqrtf(a); }
IN i32 imin(i32 a, i32 b) { return a < b ? a : b; } IN i32 imax(i32 a, i32 b) { return a > b ? a : b; }
void* memset(void* d, int c, __SIZE_TYPE__ n) { return __builtin_memset(d, c, n); } void* memcpy(void* d, const void* s, __SIZE_TYPE__ n) { return __builtin_memcpy(d, s, n); }

// ---------- maths, four at a time ----------
OUT(sin) v128_t v_sin(v128_t x) {
  v128_t n = wasm_f32x4_nearest(MUL(x, F4(0.31830988618f))), r = SUB(SUB(x, MUL(n, F4(3.140625f))), MUL(n, F4(9.67653589793e-4f))), q = MUL(r, r);
  v128_t odd = wasm_i32x4_shl(wasm_i32x4_trunc_sat_f32x4(n), 31), p = ADD(F4(-1.98412698e-4f), MUL(q, F4(2.75573192e-6f - 2.5e-8f)));
  p = ADD(F4(8.33333333e-3f), MUL(q, p)); p = ADD(F4(-1.66666667e-1f), MUL(q, p)); return wasm_v128_xor(ADD(r, MUL(MUL(r, q), p)), odd);
}
OUT(cos) v128_t v_cos(v128_t x) { return v_sin(ADD(x, F4(1.57079632679f))); }
OUT(tan) v128_t v_tan(v128_t x) { return DIV(v_sin(x), v_cos(x)); }
OUT(exp2) v128_t v_exp2(v128_t x) {
  x = wasm_f32x4_max(wasm_f32x4_min(x, F4(127.9f)), F4(-126.0f)); v128_t f = wasm_f32x4_floor(x), r = SUB(x, f), e = wasm_i32x4_shl(wasm_i32x4_add(wasm_i32x4_trunc_sat_f32x4(f), I4(127)), 23);
  v128_t p = ADD(F4(1.3333558e-3f), MUL(r, F4(1.5469e-4f + 1.5e-5f))); p = ADD(F4(9.6181291e-3f), MUL(r, p)); p = ADD(F4(5.5504109e-2f), MUL(r, p)); p = ADD(F4(2.4022651e-1f), MUL(r, p)); p = ADD(F4(6.9314718e-1f), MUL(r, p)); p = ADD(F4(1.0f), MUL(r, p)); return MUL(p, e);
}
OUT(log2) v128_t v_log2(v128_t x) {
  v128_t i = wasm_i32x4_sub(x, I4(0x3f3504f3)), e = wasm_i32x4_shr(i, 23), m = wasm_i32x4_sub(x, wasm_i32x4_shl(e, 23)), t = DIV(SUB(m, F4(1)), ADD(m, F4(1))), q = MUL(t, t);
  v128_t p = ADD(F4(0.41219858f), MUL(q, F4(0.3205989f + 0.014f))); p = ADD(F4(0.57707802f), MUL(q, p)); p = ADD(F4(0.96179669f), MUL(q, p)); p = ADD(F4(2.88539808f), MUL(q, p)); v128_t r = ADD(MUL(t, p), wasm_f32x4_convert_i32x4(e));
  return SEL(F4(-1e30f), r, wasm_f32x4_le(x, F4(0)));
}
OUT(exp) v128_t v_exp(v128_t x) { return v_exp2(MUL(x, F4(1.44269504f))); }
OUT(log) v128_t v_log(v128_t x) { return MUL(v_log2(x), F4(0.69314718f)); }
OUT(pow) v128_t v_pow(v128_t a, v128_t b) { // like Math.pow: a negative number can be raised to a whole power
  v128_t r = v_exp2(MUL(b, v_log2(wasm_f32x4_abs(a)))), odd = wasm_f32x4_gt(wasm_f32x4_abs(SUB(b, MUL(F4(2), wasm_f32x4_floor(MUL(b, F4(0.5f)))))), F4(0.5f));
  r = SEL(wasm_f32x4_neg(r), r, wasm_v128_and(wasm_f32x4_lt(a, F4(0)), odd)); return SEL(F4(1), SEL(F4(0), r, wasm_f32x4_eq(a, F4(0))), wasm_f32x4_eq(b, F4(0)));
}
OUT(atan) v128_t v_atan(v128_t x) {
  v128_t a = wasm_f32x4_abs(x), big = wasm_f32x4_gt(a, F4(1)), z = SEL(DIV(F4(1), a), a, big), q = MUL(z, z), p = ADD(F4(-0.0161657367f), MUL(q, F4(0.0028662257f)));
  p = ADD(F4(0.0429096138f), MUL(q, p)); p = ADD(F4(-0.0752896400f), MUL(q, p)); p = ADD(F4(0.1065626393f), MUL(q, p)); p = ADD(F4(-0.1420889944f), MUL(q, p)); p = ADD(F4(0.1999355085f), MUL(q, p)); p = ADD(F4(-0.3333314528f), MUL(q, p));
  v128_t r = ADD(z, MUL(MUL(z, q), p)); r = SEL(SUB(F4(1.57079632679f), r), r, big); return wasm_v128_or(r, wasm_v128_and(x, I4(0x80000000)));
}
OUT(atan2) v128_t v_atan2(v128_t y, v128_t x) {
  v128_t r = v_atan(DIV(y, x)), neg = wasm_f32x4_lt(x, F4(0)), pi = wasm_v128_or(F4(3.14159265f), wasm_v128_and(y, I4(0x80000000)));
  r = SEL(ADD(r, pi), r, neg); v128_t both = wasm_v128_and(wasm_f32x4_eq(x, F4(0)), wasm_f32x4_eq(y, F4(0))); return SEL(F4(0), r, both);
}
OUT(asin) v128_t v_asin(v128_t x) { return v_atan2(x, wasm_f32x4_sqrt(wasm_f32x4_max(SUB(F4(1), MUL(x, x)), F4(0)))); }
OUT(acos) v128_t v_acos(v128_t x) { return SUB(F4(1.57079632679f), v_asin(x)); }
OUT(sinh) v128_t v_sinh(v128_t x) { v128_t e = v_exp(x); return MUL(F4(0.5f), SUB(e, DIV(F4(1), e))); }
OUT(cosh) v128_t v_cosh(v128_t x) { v128_t e = v_exp(x); return MUL(F4(0.5f), ADD(e, DIV(F4(1), e))); }
OUT(tanh) v128_t v_tanh(v128_t x) { v128_t e = v_exp(MUL(F4(2), x)); return SEL(F4(1), DIV(SUB(e, F4(1)), ADD(e, F4(1))), wasm_f32x4_gt(x, F4(20))); }
OUT(sign) v128_t v_sign(v128_t x) { return wasm_v128_and(wasm_v128_or(wasm_v128_and(x, I4(0x80000000)), F4(1)), wasm_f32x4_ne(x, F4(0))); }
IN v128_t fract(v128_t x) { return SUB(x, wasm_f32x4_floor(x)); }
OUT(fract) v128_t v_fract(v128_t x) { return fract(x); }
OUT(mod) v128_t v_mod(v128_t a, v128_t b) { return SUB(a, MUL(b, wasm_f32x4_trunc(DIV(a, b)))); } // the sign follows a, like % in JavaScript
OUT(hash) v128_t v_hash(v128_t n) { return fract(MUL(v_sin(MUL(n, F4(12.9898f))), F4(43758.5453f))); }
IN v128_t hash3(v128_t x, v128_t y, v128_t z) { x = fract(MUL(x, F4(0.1031f))); y = fract(MUL(y, F4(0.1031f))); z = fract(MUL(z, F4(0.1031f))); v128_t d = ADD(ADD(MUL(x, ADD(z, F4(31.32f))), MUL(y, ADD(y, F4(31.32f)))), MUL(z, ADD(x, F4(31.32f)))); x = ADD(x, d); y = ADD(y, d); z = ADD(z, d); return fract(MUL(ADD(x, y), z)); }
IN v128_t mix(v128_t a, v128_t b, v128_t t) { return ADD(a, MUL(SUB(b, a), t)); }
OUT(noise) v128_t v_noise(v128_t x, v128_t y, v128_t z) { // the same noise the graphics chip uses
  v128_t ix = wasm_f32x4_floor(x), iy = wasm_f32x4_floor(y), iz = wasm_f32x4_floor(z), fx = SUB(x, ix), fy = SUB(y, iy), fz = SUB(z, iz), one = F4(1), jx = ADD(ix, one), jy = ADD(iy, one), jz = ADD(iz, one);
#define EASE(f) MUL(MUL(f, f), SUB(F4(3), MUL(F4(2), f)))
  v128_t u = EASE(fx), v = EASE(fy), w = EASE(fz);
  return mix(mix(mix(hash3(ix, iy, iz), hash3(jx, iy, iz), u), mix(hash3(ix, jy, iz), hash3(jx, jy, iz), u), v), mix(mix(hash3(ix, iy, jz), hash3(jx, iy, jz), u), mix(hash3(ix, jy, jz), hash3(jx, jy, jz), u), v), w);
}
static u32 seed4[4] = { 123456789u, 362436069u, 521288629u, 88675123u };
OUT(random) v128_t v_random(void) { v128_t s = LD(seed4); s = wasm_v128_xor(s, wasm_i32x4_shl(s, 13)); s = wasm_v128_xor(s, wasm_u32x4_shr(s, 17)); s = wasm_v128_xor(s, wasm_i32x4_shl(s, 5)); ST(seed4, s); return SUB(wasm_v128_or(wasm_u32x4_shr(s, 9), I4(0x3f800000)), F4(1)); }
static u32 rs = 2463534242u; IN f32 rnd(void) { rs ^= rs << 13; rs ^= rs >> 17; rs ^= rs << 5; return (rs >> 8) * (1.0f / 16777216.0f); }
IN f32 sin1(f32 x) { return wasm_f32x4_extract_lane(v_sin(F4(x)), 0); } IN f32 cos1(f32 x) { return wasm_f32x4_extract_lane(v_cos(F4(x)), 0); }

// ---------- what can be seen ----------
// batch, 12 words: [centre x y z, radius] [sizes for simpler versions x3, 1 = goes in every strip] [first, room, draw, versions]
// view, 32 words: six planes, [camera x y z, scale], items, mask, smallest, bias
// cnt: how many of each draw, then where each one starts in vis. tmp: room for three numbers per item and strip.
// Within a draw, near things come first, so what they hide costs nothing. (bands + 256 leaves that out, for chips that sort by themselves.)
static u32 deep[1024 * 32];
// What the graphics chip needs for each thing that is seen, 13 numbers: [place, scale] [size, colour] [turn packed small, material, number, skeleton]
IN void tell(const f32* xf, const u32* it, u32 i, u32* o) {
  const u32* t = it + i * 8; const f32* a = xf + t[3] * 8; ST(o, LD(a)); ST(o + 4, wasm_v128_load32_lane(t + 6, LD(t), 3)); v128_t r = LD(a + 4);
  if (a[7] > 1.5f) { v128_t s = v_sin(wasm_f32x4_make(a[5] * 0.5f, a[5] * 0.5f + 1.57079632679f, 0, 0)); r = wasm_i32x4_shuffle(s, F4(0), 4, 0, 4, 1); }
  v128_t w = wasm_i32x4_trunc_sat_f32x4(wasm_f32x4_nearest(MUL(r, F4(32767.0f)))); wasm_v128_store64_lane(o + 8, wasm_i16x8_narrow_i32x4(w, w), 0); o[10] = t[5]; o[11] = i; o[12] = t[7];
}
OUT(stream) void stream(const f32* xf, const u32* it, const u32* vis, u32 n, u32* o) { for (u32 q = 0; q < n; q++) tell(xf, it, vis[q], o + q * 13); }
OUT(cull) u32 cull(const f32* xf, const u32* it, u32 n, const f32* batch, const f32* view, u32* out, u32* cnt, u32 draws, u32* tmp, u32 bands, const f32* edges, u32 room) {
  const u32* vu = (const u32*)view; u32 plain = bands >> 8; bands &= 255; u32 mask = vu[29], bias = vu[31], total = 0, slots = draws * bands; __builtin_memset(cnt, 0, slots * 8);
  v128_t P[6][4]; for (int p = 0; p < 6; p++) for (int q = 0; q < 4; q++) P[p][q] = F4(view[p * 4 + q]);
  v128_t cx = F4(view[24]), cy = F4(view[25]), cz = F4(view[26]), k2 = F4(view[27] * view[27]), m2 = F4(view[30] * view[30]), zero = F4(0), vm = I4(mask);
  for (u32 i = 0; i < n; i += 4) {
    const u32* t = it + i * 8; u32 f0 = t[4], f1 = i + 1 < n ? t[12] : 0, f2 = i + 2 < n ? t[20] : 0, f3 = i + 3 < n ? t[28] : 0;
    v128_t on = wasm_i32x4_eq(wasm_v128_and(wasm_i32x4_make(f0, f1, f2, f3), vm), vm); if (!wasm_v128_any_true(on)) continue;
    const f32 *a = xf + t[3] * 8, *b = f1 ? xf + t[11] * 8 : a, *c = f2 ? xf + t[19] * 8 : a, *d = f3 ? xf + t[27] * 8 : a;
#define FOUR(A, B, C, D, X, Y, Z, W) { v128_t p_ = LD(A), q_ = LD(B), r_ = LD(C), s_ = LD(D), l1_ = wasm_i32x4_shuffle(p_, q_, 0, 4, 1, 5), h1_ = wasm_i32x4_shuffle(p_, q_, 2, 6, 3, 7), l2_ = wasm_i32x4_shuffle(r_, s_, 0, 4, 1, 5), h2_ = wasm_i32x4_shuffle(r_, s_, 2, 6, 3, 7); X = wasm_i64x2_shuffle(l1_, l2_, 0, 2); Y = wasm_i64x2_shuffle(l1_, l2_, 1, 3); Z = wasm_i64x2_shuffle(h1_, h2_, 0, 2); W = wasm_i64x2_shuffle(h1_, h2_, 1, 3); }
    v128_t x, y, z, s, sx, sy, sz, sw, ox, oy, oz, r; FOUR(a, b, c, d, x, y, z, s) FOUR(t, t + 8, t + 16, t + 24, sx, sy, sz, sw)
    u32 b0 = f0 & 65535, b1 = f1 & 65535, b2 = f2 & 65535, b3 = f3 & 65535; const f32 *g0 = batch + b0 * 12, *g1 = f1 ? batch + b1 * 12 : g0, *g2 = f2 ? batch + b2 * 12 : g0, *g3 = f3 ? batch + b3 * 12 : g0; int same = g0 == g1 && g0 == g2 && g0 == g3;
    if (same) { ox = F4(g0[0]); oy = F4(g0[1]); oz = F4(g0[2]); r = F4(g0[3]); } else FOUR(g0, g1, g2, g3, ox, oy, oz, r)
    v128_t ax = wasm_f32x4_abs(sx), ay = wasm_f32x4_abs(sy), az = wasm_f32x4_abs(sz); r = MUL(r, MUL(wasm_f32x4_abs(s), wasm_f32x4_pmax(wasm_f32x4_pmax(ax, ay), az)));
    if (!same || g0[0] != 0 || g0[1] != 0 || g0[2] != 0) { // the middle of the shape is not where the thing stands
      v128_t qx, qy, qz, qw; FOUR(a + 4, b + 4, c + 4, d + 4, qx, qy, qz, qw) v128_t yaw = wasm_f32x4_gt(qw, F4(1.5f)); if (wasm_v128_any_true(yaw)) { v128_t h = MUL(qy, F4(0.5f)); qw = SEL(v_cos(h), qw, yaw); qy = SEL(v_sin(h), qy, yaw); }
      ox = MUL(ox, MUL(sx, s)); oy = MUL(oy, MUL(sy, s)); oz = MUL(oz, MUL(sz, s)); v128_t two = F4(2), px = MUL(two, SUB(MUL(qy, oz), MUL(qz, oy))), py = MUL(two, SUB(MUL(qz, ox), MUL(qx, oz))), pz = MUL(two, SUB(MUL(qx, oy), MUL(qy, ox)));
      x = ADD(x, ADD(ADD(ox, MUL(qw, px)), SUB(MUL(qy, pz), MUL(qz, py)))); y = ADD(y, ADD(ADD(oy, MUL(qw, py)), SUB(MUL(qz, px), MUL(qx, pz)))); z = ADD(z, ADD(ADD(oz, MUL(qw, pz)), SUB(MUL(qx, py), MUL(qy, px))));
    }
    on = wasm_v128_and(on, wasm_f32x4_gt(r, zero)); v128_t nr = wasm_f32x4_neg(r);
    for (int p = 0; p < 6; p++) on = wasm_v128_and(on, wasm_f32x4_ge(ADD(ADD(MUL(P[p][0], x), MUL(P[p][1], y)), ADD(MUL(P[p][2], z), P[p][3])), nr)); if (!wasm_v128_any_true(on)) continue;
    v128_t dx = SUB(x, cx), dy = SUB(y, cy), dz = SUB(z, cz), d2 = wasm_f32x4_max(ADD(ADD(MUL(dx, dx), MUL(dy, dy)), MUL(dz, dz)), F4(1e-6f)), s2 = DIV(MUL(MUL(r, r), k2), d2); on = wasm_v128_and(on, wasm_f32x4_ge(s2, m2)); u32 bits = wasm_i32x4_bitmask(on); if (!bits) continue;
    f32 S[4], X[4], Y[4], Z[4], R[4]; u32 D[4]; ST(S, s2); ST(D, d2); if (bands > 1) { ST(X, x); ST(Y, y); ST(Z, z); ST(R, r); } u32 B[4] = { b0, b1, b2, b3 };
    while (bits) {
      u32 e = __builtin_ctz(bits); bits &= bits - 1; const f32* g = batch + B[e] * 12; const u32* gu = (const u32*)g; u32 l = 0; if (gu[11] > 1) { f32 q = S[e]; l = (q < g[4] * g[4]) + (q < g[5] * g[5]) + (q < g[6] * g[6]) + bias; if (l >= gu[11]) l = gu[11] - 1; }
      u32 slot = gu[10] + l, far = (D[e] >> 22) - 250; if ((i32)far < 0) far = 0; if (far > 31) far = 31; if (bands == 1) { cnt[slot]++; tmp[total++] = slot; tmp[total++] = i + e; tmp[total++] = far; continue; }
      u32 from = 0, to = bands - 1; if (!gu[7]) { f32 w = R[e] * 1.02f; while (from < to && edges[from * 4] * X[e] + edges[from * 4 + 1] * Y[e] + edges[from * 4 + 2] * Z[e] + edges[from * 4 + 3] > w) from++; while (to > from && edges[to * 4 - 4] * X[e] + edges[to * 4 - 3] * Y[e] + edges[to * 4 - 2] * Z[e] + edges[to * 4 - 1] < -w) to--; }
      for (; from <= to; from++) { cnt[from * draws + slot]++; tmp[total++] = from * draws + slot; tmp[total++] = i + e; tmp[total++] = far; }
    }
  }
  // everything is read once, in the order it lies in memory, and written straight to its place
  u32 at = 0, *off = cnt + slots; for (u32 q = 0; q < slots; q++) { off[q] = at; at += cnt[q]; } if (at > room) return at; // the caller makes more room and asks again
  if (total < 768 || plain || slots > 1024) { for (u32 q = 0; q < total; q += 3) tell(xf, it, tmp[q + 1], out + off[tmp[q]]++ * 13); for (u32 q = 0; q < slots; q++) off[q] -= cnt[q]; return at; }
  __builtin_memset(deep, 0, slots * 128); for (u32 q = 0; q < total; q += 3) deep[tmp[q] * 32 + tmp[q + 2]]++; for (u32 q = 0, sum = 0; q < slots * 32; q++) { u32 c = deep[q]; deep[q] = sum; sum += c; }
  for (u32 q = 0; q < total; q += 3) tell(xf, it, tmp[q + 1], out + deep[tmp[q] * 32 + tmp[q + 2]]++ * 13); return at;
}
// The four corners of every sprite, four sprites at a time. xf: x y angle scale. fix: 8 numbers each, wide and high first
OUT(corners) void corners(const f32* xf, const f32* fix, u32 n, f32* out) {
  for (u32 i = 0; i < n; i += 4, xf += 16, fix += 32, out += 32) {
    v128_t x, y, a, s; FOUR(xf, xf + 4, xf + 8, xf + 12, x, y, a, s) v128_t w = wasm_f32x4_make(fix[0], fix[8], fix[16], fix[24]), h = wasm_f32x4_make(fix[1], fix[9], fix[17], fix[25]); s = MUL(s, F4(0.5f)); v128_t c = MUL(v_cos(a), s), q = MUL(v_sin(a), s), ax = MUL(c, w), ay = MUL(q, w), bx = MUL(q, h), by = MUL(c, h), xa = ADD(x, ax), xb = SUB(x, ax), ya = ADD(y, ay), yb = SUB(y, ay);
    v128_t x0 = ADD(xb, bx), y0 = SUB(yb, by), x1 = ADD(xa, bx), y1 = SUB(ya, by), x2 = SUB(xb, bx), y2 = ADD(yb, by), x3 = SUB(xa, bx), y3 = ADD(ya, by);
    v128_t l0 = wasm_i32x4_shuffle(x0, y0, 0, 4, 1, 5), l1 = wasm_i32x4_shuffle(x1, y1, 0, 4, 1, 5), l2 = wasm_i32x4_shuffle(x2, y2, 0, 4, 1, 5), l3 = wasm_i32x4_shuffle(x3, y3, 0, 4, 1, 5), h0 = wasm_i32x4_shuffle(x0, y0, 2, 6, 3, 7), h1 = wasm_i32x4_shuffle(x1, y1, 2, 6, 3, 7), h2 = wasm_i32x4_shuffle(x2, y2, 2, 6, 3, 7), h3 = wasm_i32x4_shuffle(x3, y3, 2, 6, 3, 7);
    ST(out, wasm_i64x2_shuffle(l0, l1, 0, 2)); ST(out + 4, wasm_i64x2_shuffle(l2, l3, 0, 2)); ST(out + 8, wasm_i64x2_shuffle(l0, l1, 1, 3)); ST(out + 12, wasm_i64x2_shuffle(l2, l3, 1, 3)); ST(out + 16, wasm_i64x2_shuffle(h0, h1, 0, 2)); ST(out + 20, wasm_i64x2_shuffle(h2, h3, 0, 2)); ST(out + 24, wasm_i64x2_shuffle(h0, h1, 1, 3)); ST(out + 28, wasm_i64x2_shuffle(h2, h3, 1, 3));
  }
}
// ... and what each corner shows: [spot in the picture] [colour] [sheet]
OUT(faces) void faces(const u32* fix, u32 n, u32* o) { for (u32 i = 0; i < n; i++, fix += 8, o += 12) { u32 a = fix[2], b = fix[3], x0 = a & 0xffff, y0 = a & 0xffff0000u, x1 = b & 0xffff, y1 = b & 0xffff0000u; o[0] = x0 | y0; o[3] = x1 | y0; o[6] = x0 | y1; o[9] = x1 | y1; for (int k = 1; k < 12; k += 3) { o[k] = fix[4]; o[k + 1] = fix[5]; } } }
// ---------- animation ----------
// o = (a + (b - a) * w) faded with (c + (d - c) * w2)
OUT(blend) void blend(const f32* a, const f32* b, f32 w, const f32* c, const f32* d, f32 w2, f32 x, f32* o, u32 n) {
  v128_t W = F4(w), V = F4(w2), X = F4(x); if (x >= 1) { for (u32 i = 0; i < n; i += 4) { v128_t p = LD(a + i); ST(o + i, ADD(p, MUL(SUB(LD(b + i), p), W))); } return; }
  for (u32 i = 0; i < n; i += 4) { v128_t p = LD(a + i), q = LD(c + i); p = ADD(p, MUL(SUB(LD(b + i), p), W)); q = ADD(q, MUL(SUB(LD(d + i), q), V)); ST(o + i, ADD(q, MUL(SUB(p, q), X))); }
}
// face shapes: o += d * w
OUT(morph) void morph(f32* o, const f32* d, f32 w, u32 n) { v128_t W = F4(w); for (u32 i = 0; i < n; i += 4) ST(o + i, ADD(LD(o + i), MUL(LD(d + i), W))); }
IN u16 half(f32 v) { union { f32 f; u32 u; } q = { v }; u32 s = q.u >> 16 & 0x8000; i32 e = (i32)(q.u >> 23 & 255) - 112; u32 m = q.u & 0x7fffff; if (e <= 0) return s; if (e > 30) return s | 0x7bff; return s | e << 10 | m >> 13; }
OUT(halves) void halves(const f32* a, u16* o, u32 n) { for (u32 i = 0; i < n; i++) o[i] = half(a[i]); }

// ---------- a tree of triangles, for rays ----------
typedef struct { f32 lo0[3]; i32 c0; f32 hi0[3]; i32 n0; f32 lo1[3]; i32 c1; f32 hi1[3]; i32 n1; } Node;       // n > 0: a leaf with pack number c. n = 0: child number c
typedef struct { v128_t ax, ay, az, ux, uy, uz, vx, vy, vz; i32 id[4]; } Pack;                                  // four triangles: a corner and two edges
typedef struct { Node* nodes; Pack* packs; f32* info; u32 count; } Tree;                                          // info, 8 per triangle: [normal, light of its own r] [colour r g b, packed glow g b]
IN f32 area(const f32* a, const f32* b) { f32 x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2]; return x * y + y * z + z * x; }
IN void wide(f32* lo, f32* hi) { lo[0] = lo[1] = lo[2] = 1e30f; hi[0] = hi[1] = hi[2] = -1e30f; }
IN void take(f32* lo, f32* hi, const f32* a, const f32* b) { for (int k = 0; k < 3; k++) { lo[k] = fmin_(lo[k], a[k]); hi[k] = fmax_(hi[k], b[k]); } }
#define BINS 12
// tri: 9 numbers each. ids and box (6 numbers each) are room to work in. Gives the number of nodes; leaves are numbered in order.
OUT(tree_build) u32 tree_build(const f32* tri, u32 n, u32* ids, f32* box, Node* nodes, u32* leaves) {
  for (u32 i = 0; i < n; i++) { ids[i] = i; f32* b = box + i * 6; wide(b, b + 3); for (int c = 0; c < 3; c++) take(b, b + 3, tri + i * 9 + c * 3, tri + i * 9 + c * 3); }
  struct { u32 a, b; i32 node, side; } stack[128]; int top = 0; u32 count = 0, packs = 0; stack[top].a = 0; stack[top].b = n; stack[top].node = -1; stack[top++].side = 0;
  while (top) {
    u32 a = stack[--top].a, b = stack[top].b; i32 node = stack[top].node, side = stack[top].side; f32 lo[3], hi[3], cl[3], ch[3]; wide(lo, hi); wide(cl, ch);
    for (u32 i = a; i < b; i++) { const f32* q = box + ids[i] * 6; take(lo, hi, q, q + 3); f32 c[3] = { q[0] + q[3], q[1] + q[4], q[2] + q[5] }; take(cl, ch, c, c); }
    if (node >= 0) { Node* N = nodes + node; for (int k = 0; k < 3; k++) { if (side) { N->lo1[k] = lo[k]; N->hi1[k] = hi[k]; } else { N->lo0[k] = lo[k]; N->hi0[k] = hi[k]; } } }
    u32 m = b - a; if (m <= 4 && node >= 0) { Node* N = nodes + node; if (side) { N->c1 = packs; N->n1 = m; } else { N->c0 = packs; N->n0 = m; } leaves[packs * 2] = a; leaves[packs * 2 + 1] = m; packs++; continue; }
    int best = -1, cut = 0; f32 cost = 1e30f;
    for (int k = 0; k < 3; k++) {
      f32 w = ch[k] - cl[k]; if (w < 1e-7f) continue; f32 sc = BINS / w * 0.9999f; u32 nb[BINS] = { 0 }; f32 bl[BINS][3], bh[BINS][3]; for (int q = 0; q < BINS; q++) wide(bl[q], bh[q]);
      for (u32 i = a; i < b; i++) { const f32* q = box + ids[i] * 6; int z = (int)((q[k] + q[k + 3] - cl[k]) * sc); nb[z]++; take(bl[z], bh[z], q, q + 3); }
      f32 ra[BINS], l[3], h[3]; u32 rn[BINS], c = 0; wide(l, h); for (int q = BINS - 1; q > 0; q--) { take(l, h, bl[q], bh[q]); c += nb[q]; ra[q] = c ? area(l, h) : 0; rn[q] = c; } wide(l, h); c = 0;
      for (int q = 0; q < BINS - 1; q++) { take(l, h, bl[q], bh[q]); c += nb[q]; if (!c || !rn[q + 1]) continue; f32 e = area(l, h) * ((c + 3) >> 2) + ra[q + 1] * ((rn[q + 1] + 3) >> 2); if (e < cost) { cost = e; best = k; cut = q + 1; } }
    }
    u32 mid; if (best < 0) mid = a + m / 2; else { f32 sc = BINS / (ch[best] - cl[best]) * 0.9999f; u32 i = a, j = b; while (i < j) { const f32* q = box + ids[i] * 6; if ((int)((q[best] + q[best + 3] - cl[best]) * sc) < cut) i++; else { u32 t = ids[i]; ids[i] = ids[--j]; ids[j] = t; } } mid = i; if (mid == a || mid == b) mid = a + m / 2; }
    i32 me = count++; Node* N = nodes + me; N->n0 = N->n1 = 0; if (node >= 0) { if (side) { nodes[node].c1 = me; nodes[node].n1 = 0; } else { nodes[node].c0 = me; nodes[node].n0 = 0; } }
    if (top > 124) return 0; stack[top].a = a; stack[top].b = mid; stack[top].node = me; stack[top++].side = 0; stack[top].a = mid; stack[top].b = b; stack[top].node = me; stack[top++].side = 1;
  }
  leaves[packs * 2] = 0xffffffffu; return count;
}
OUT(tree_leaves) u32 tree_leaves(const u32* leaves) { u32 n = 0; while (leaves[n * 2] != 0xffffffffu) n++; return n; }
OUT(tree_pack) void tree_pack(const f32* tri, const u32* ids, const u32* leaves, Pack* out) {
  for (u32 k = 0; leaves[k * 2] != 0xffffffffu; k++) { u32 a = leaves[k * 2], m = leaves[k * 2 + 1]; Pack* P = out + k; f32 q[9][4]; for (u32 e = 0; e < 4; e++) { u32 i = ids[a + (e < m ? e : 0)]; const f32* t = tri + i * 9; P->id[e] = e < m ? (i32)i : -1; for (int c = 0; c < 3; c++) { q[c][e] = t[c]; q[3 + c][e] = t[3 + c] - t[c]; q[6 + c][e] = t[6 + c] - t[c]; } } v128_t* v = (v128_t*)P; for (int c = 0; c < 9; c++) v[c] = LD(q[c]); }
}
typedef struct { f32 t, u, v; i32 id; } Hit;
IN f32 slab(const f32* lo, v128_t o, v128_t inv, f32 max) { // where a ray enters a box, or a huge number
  v128_t a = MUL(SUB(LD(lo), o), inv), b = MUL(SUB(LD(lo + 4), o), inv), n = wasm_f32x4_pmin(a, b), f = wasm_f32x4_pmax(a, b);
  f32 t0 = fmax_(fmax_(wasm_f32x4_extract_lane(n, 0), wasm_f32x4_extract_lane(n, 1)), fmax_(wasm_f32x4_extract_lane(n, 2), 0)), t1 = fmin_(fmin_(wasm_f32x4_extract_lane(f, 0), wasm_f32x4_extract_lane(f, 1)), fmin_(wasm_f32x4_extract_lane(f, 2), max)); return t0 <= t1 ? t0 : 1e30f;
}
static int shoot(const Tree* T, const f32* o, const f32* d, f32 max, Hit* h, int any) {
  if (!T->count) return 0; v128_t O = wasm_f32x4_make(o[0], o[1], o[2], 0), I = wasm_f32x4_make(1 / (abs_(d[0]) < 1e-9f ? 1e-9f : d[0]), 1 / (abs_(d[1]) < 1e-9f ? 1e-9f : d[1]), 1 / (abs_(d[2]) < 1e-9f ? 1e-9f : d[2]), 0);
  v128_t ox = F4(o[0]), oy = F4(o[1]), oz = F4(o[2]), dx = F4(d[0]), dy = F4(d[1]), dz = F4(d[2]); i32 stack[96]; f32 far[96]; int top = 0, found = 0; i32 at = 0; h->t = max;
  for (;;) {
    const Node* N = T->nodes + at; f32 a = slab(N->lo0, O, I, h->t), b = slab(N->lo1, O, I, h->t); i32 next = -1, late = -1; f32 lt = 0;
    for (int s = 0; s < 2; s++) { // the nearer side first
      int one = (a <= b) == (s == 0) ? 0 : 1; f32 e = one ? b : a; if (e >= 1e29f || e > h->t) continue; i32 n = one ? N->n1 : N->n0, c = one ? N->c1 : N->c0;
      if (!n) { if (next < 0) next = c; else { late = c; lt = e; } continue; }
      const Pack* P = T->packs + c; v128_t px = SUB(MUL(dy, P->vz), MUL(dz, P->vy)), py = SUB(MUL(dz, P->vx), MUL(dx, P->vz)), pz = SUB(MUL(dx, P->vy), MUL(dy, P->vx)), det = ADD(ADD(MUL(P->ux, px), MUL(P->uy, py)), MUL(P->uz, pz)), inv = DIV(F4(1), det), tx = SUB(ox, P->ax), ty = SUB(oy, P->ay), tz = SUB(oz, P->az);
      v128_t u = MUL(ADD(ADD(MUL(tx, px), MUL(ty, py)), MUL(tz, pz)), inv), qx = SUB(MUL(ty, P->uz), MUL(tz, P->uy)), qy = SUB(MUL(tz, P->ux), MUL(tx, P->uz)), qz = SUB(MUL(tx, P->uy), MUL(ty, P->ux)), v = MUL(ADD(ADD(MUL(dx, qx), MUL(dy, qy)), MUL(dz, qz)), inv), t = MUL(ADD(ADD(MUL(P->vx, qx), MUL(P->vy, qy)), MUL(P->vz, qz)), inv);
      v128_t ok = wasm_v128_and(wasm_v128_and(wasm_f32x4_ge(u, F4(0)), wasm_f32x4_ge(v, F4(0))), wasm_v128_and(wasm_f32x4_le(ADD(u, v), F4(1)), wasm_v128_and(wasm_f32x4_gt(t, F4(1e-4f)), wasm_f32x4_lt(t, F4(h->t))))); ok = wasm_v128_and(ok, wasm_i32x4_ge(LD(P->id), I4(0))); u32 bits = wasm_i32x4_bitmask(ok);
      if (bits) { if (any) return 1; f32 tt[4], uu[4], vv[4]; ST(tt, t); ST(uu, u); ST(vv, v); while (bits) { u32 e = __builtin_ctz(bits); bits &= bits - 1; if (tt[e] < h->t) { h->t = tt[e]; h->u = uu[e]; h->v = vv[e]; h->id = P->id[e]; found = 1; } } }
    }
    if (late >= 0 && top < 95) { stack[top] = late; far[top++] = lt; }
    if (next < 0) { do { if (!top) return found; next = stack[--top]; } while (far[top] > h->t); } at = next;
  }
}
OUT(ray) int ray(const Tree* T, f32 ox, f32 oy, f32 oz, f32 dx, f32 dy, f32 dz, f32 max, Hit* h) { f32 o[3] = { ox, oy, oz }, d[3] = { dx, dy, dz }; return shoot(T, o, d, max, h, 0); }
OUT(blocked) int blocked(const Tree* T, f32 ox, f32 oy, f32 oz, f32 dx, f32 dy, f32 dz, f32 max) { f32 o[3] = { ox, oy, oz }, d[3] = { dx, dy, dz }; Hit h; return shoot(T, o, d, max, &h, 1); }

// ---------- light that bounces ----------
// A box of points. Each remembers, for six directions, the light that arrives from surfaces and how much of the sky it can see.
typedef struct { f32 lo[3], step[3]; i32 n[3]; i32 rays, passes, at, pass; f32 sun[3], sunCol[3], sky[18]; f32* lamps; i32 lampN; f32 *now, *old; u8* bad; f32 far; } Bounce; // lamps, 8 each: x y z 1/r2, r g b 0
IN f32* cellOf(const Bounce* G, f32* a, i32 x, i32 y, i32 z) { return a + ((z * G->n[1] + y) * G->n[0] + x) * 24; }
static void sample(const Bounce* G, const f32* p, const f32* n, f32* out) { // light at a point, from the last round
  f32 q[3]; i32 i[3]; for (int k = 0; k < 3; k++) { f32 v = (p[k] + n[k] * G->step[k] * 0.4f - G->lo[k]) / G->step[k]; v = fmax_(0, fmin_(v, G->n[k] - 1.001f)); if (G->n[k] < 2) v = 0; i[k] = (i32)v; q[k] = v - i[k]; } f32 s[4] = { 0, 0, 0, 0 }, W = 0;
  for (int c = 0; c < 8; c++) { i32 x = i[0] + (c & 1), y = i[1] + (c >> 1 & 1), z = i[2] + (c >> 2); if (x >= G->n[0] || y >= G->n[1] || z >= G->n[2]) continue; f32 w = (c & 1 ? q[0] : 1 - q[0]) * (c & 2 ? q[1] : 1 - q[1]) * (c & 4 ? q[2] : 1 - q[2]) + 1e-5f; i32 id = (z * G->n[1] + y) * G->n[0] + x; if (G->bad[id]) continue; const f32* e = G->old + id * 24; W += w;
    for (int k = 0; k < 3; k++) { const f32* a = e + (k * 2 + (n[k] < 0)) * 4; f32 m = n[k] * n[k] * w; const f32* sky = G->sky + (k * 2 + (n[k] < 0)) * 3; for (int j = 0; j < 3; j++) s[j] += (a[j] + a[3] * sky[j]) * m; } } W = W > 0 ? 1 / W : 0; out[0] = s[0] * W; out[1] = s[1] * W; out[2] = s[2] * W;
}
// Traces some points and says how many are left. Called a little every picture, so nothing stops while light is worked out.
OUT(bounce) i32 bounce(const Tree* T, Bounce* G, i32 budget) {
  i32 total = G->n[0] * G->n[1] * G->n[2];
  while (budget-- > 0 && G->pass < G->passes) {
    i32 id = G->at, x = id % G->n[0], y = id / G->n[0] % G->n[1], z = id / G->n[0] / G->n[1]; f32 o[3] = { G->lo[0] + x * G->step[0], G->lo[1] + y * G->step[1], G->lo[2] + z * G->step[2] }, acc[24] = { 0 }, wt[6] = { 0 }; int back = 0; f32 spin = G->pass * 2.3999632f, lift = G->pass * 0.61803399f + 0.5f; lift -= (i32)lift; // every point looks the same ways in one round, so what is still rough comes out smooth
    for (int r = 0; r < G->rays; r++) {
      f32 cz = 1 - 2 * (r + lift) / G->rays, sz = sqrt_(fmax_(0, 1 - cz * cz)), ph = r * 2.39996323f + spin, d[3] = { cos1(ph) * sz, cz, sin1(ph) * sz }, L[4] = { 0, 0, 0, 0 }; Hit h;
      if (!shoot(T, o, d, G->far, &h, 0)) L[3] = 1;
      else {
        const f32* I = T->info + h.id * 8; f32 n[3] = { I[0], I[1], I[2] }, fd = n[0] * d[0] + n[1] * d[1] + n[2] * d[2]; u32 g = ((const u32*)I)[7]; if (fd > 0) { if (!(g >> 31)) { back++; continue; } n[0] = -n[0]; n[1] = -n[1]; n[2] = -n[2]; }
        f32 p[3] = { o[0] + d[0] * h.t + n[0] * 2e-3f, o[1] + d[1] * h.t + n[1] * 2e-3f, o[2] + d[2] * h.t + n[2] * 2e-3f }, E[3]; sample(G, p, n, E);
        f32 nl = n[0] * G->sun[0] + n[1] * G->sun[1] + n[2] * G->sun[2]; Hit q; if (nl > 0 && G->sunCol[0] + G->sunCol[1] + G->sunCol[2] > 0 && !shoot(T, p, G->sun, G->far, &q, 1)) for (int j = 0; j < 3; j++) E[j] += G->sunCol[j] * nl;
        for (int k = 0; k < G->lampN; k++) { const f32* l = G->lamps + k * 8; f32 t[3] = { l[0] - p[0], l[1] - p[1], l[2] - p[2] }, d2 = t[0] * t[0] + t[1] * t[1] + t[2] * t[2], rr = d2 * l[3]; if (rr >= 1) continue; f32 di = sqrt_(d2) + 1e-5f; t[0] /= di; t[1] /= di; t[2] /= di; f32 c = n[0] * t[0] + n[1] * t[1] + n[2] * t[2]; if (c <= 0 || shoot(T, p, t, di - 0.02f - l[7], &q, 1)) continue; f32 f = 1 - rr * rr; f = f * f / (d2 + 0.05f) * c; for (int j = 0; j < 3; j++) E[j] += l[4 + j] * f; }
        f32 gl = I[3]; L[0] = I[4] * E[0] + gl * ((g >> 16 & 255) / 255.0f); L[1] = I[5] * E[1] + gl * ((g & 255) / 255.0f); L[2] = I[6] * E[2] + gl * ((g >> 8 & 255) / 255.0f);
      }
      for (int k = 0; k < 3; k++) { int s = k * 2 + (d[k] < 0); f32 w = abs_(d[k]); wt[s] += w; for (int j = 0; j < 4; j++) acc[s * 4 + j] += L[j] * w; }
    }
    // small things that glow would be missed by most rays, so their light is worked out exactly
    f32 sure[24] = { 0 }; for (int k = 0; k < G->lampN; k++) { const f32* l = G->lamps + k * 8; if (l[7] <= 0) continue; f32 t[3] = { l[0] - o[0], l[1] - o[1], l[2] - o[2] }, d2 = t[0] * t[0] + t[1] * t[1] + t[2] * t[2], di = sqrt_(d2) + 1e-5f; if (d2 * l[3] >= 1) continue; Hit q; for (int j = 0; j < 3; j++) t[j] /= di; if (di > l[7] + 0.03f && shoot(T, o, t, di - l[7] - 0.02f, &q, 1)) continue; f32 f = 1 / fmax_(d2, l[7] * l[7]); for (int a = 0; a < 3; a++) { int s = a * 2 + (t[a] < 0); for (int j = 0; j < 3; j++) sure[s * 4 + j] += l[4 + j] * f * abs_(t[a]); } }
    f32* to = G->now + id * 24; G->bad[id] = back * 5 > G->rays; f32 keep = G->pass > 1 ? (G->pass - 1.0f) / G->pass : 0; const f32* was = G->old + id * 24; for (int s = 0; s < 6; s++) for (int j = 0; j < 4; j++) { f32 v = (wt[s] > 0 ? acc[s * 4 + j] / wt[s] : 0) + sure[s * 4 + j]; to[s * 4 + j] = v + (was[s * 4 + j] - v) * keep; }
    if (++G->at >= total) { // a round is finished: points inside walls borrow from their neighbours
      for (int again = 0; again < 3; again++) for (i32 i = 0; i < total; i++) if (G->bad[i] == 1) { i32 X = i % G->n[0], Y = i / G->n[0] % G->n[1], Z = i / G->n[0] / G->n[1], c = 0; f32 s[24] = { 0 }; for (int k = 0; k < 6; k++) { i32 a = X + (k == 0) - (k == 1), b = Y + (k == 2) - (k == 3), e = Z + (k == 4) - (k == 5); if (a < 0 || b < 0 || e < 0 || a >= G->n[0] || b >= G->n[1] || e >= G->n[2]) continue; i32 j = (e * G->n[1] + b) * G->n[0] + a; if (G->bad[j] == 1) continue; c++; for (int m = 0; m < 24; m++) s[m] += G->now[j * 24 + m]; } if (c) { for (int m = 0; m < 24; m++) G->now[i * 24 + m] = s[m] / c; G->bad[i] = 2; } }
      __builtin_memcpy(G->old, G->now, total * 96); G->at = 0; G->pass++; if (G->pass < G->passes) for (i32 i = 0; i < total; i++) if (G->bad[i] == 2) G->bad[i] = 1; return total * (G->passes - G->pass);
    }
  }
  return total * (G->passes - G->pass) - G->at;
}

// the finished light as half floats: one block per direction, the way a 3D picture wants it
// Points lean on their neighbours a little, more so in the first rounds. Not across walls: there the light is too different.
OUT(bounce_out) void bounce_out(const Bounce* G, u16* o) {
  const i32 X = G->n[0], Y = G->n[1], Z = G->n[2], n = X * Y * Z, go[3] = { 1, X, X * Y }; f32 k = G->pass > 0 ? 1.5f / G->pass : 1; k = fmax_(0.18f, fmin_(k, 0.6f));
  for (i32 i = 0; i < n; i++) {
    const f32* a = G->old + i * 24; f32 v[24], sum[24] = { 0 }, l = 1e-4f; int c = 0; for (int m = 0; m < 24; m++) if ((m & 3) != 3) l += a[m]; i32 p[3] = { i % X, i / X % Y, i / X / Y };
    for (int d = 0; d < 3; d++) for (int e = -1; e < 2; e += 2) { i32 q = p[d] + e; if (q < 0 || q >= G->n[d]) continue; const f32* b = a + e * go[d] * 24; f32 h = 1e-4f; for (int m = 0; m < 24; m++) if ((m & 3) != 3) h += b[m]; if (h > l * 2.5f || l > h * 2.5f || abs_(a[3] + a[7] + a[11] + a[15] + a[19] + a[23] - b[3] - b[7] - b[11] - b[15] - b[19] - b[23]) > 1.5f) continue; c++; for (int m = 0; m < 24; m++) sum[m] += b[m]; }
    f32 w = c ? k / c : 0, own = c ? 1 - k : 1; for (int m = 0; m < 24; m++) v[m] = a[m] * own + sum[m] * w; for (int s = 0; s < 6; s++) for (int j = 0; j < 4; j++) o[(s * n + i) * 4 + j] = half(v[s * 4 + j]);
  }
}

// ---------- finding a way ----------
// The floor is found by dropping rays onto the level. Each square can have up to 4 floors above each other.
#define LAYERS 4
typedef struct { f32 lo[3], cell; i32 nx, nz; f32 climb, head, slope, radius, top, bottom; f32* h; u32* link; u8* edge; f32* cost; i32* from; i32* heap; i32 stamp; f32* flow; } Nav;
IN i32 idOf(const Nav* N, i32 x, i32 z, i32 l) { return (z * N->nx + x) * LAYERS + l; }
static const i32 DX[8] = { 1, 0, -1, 0, 1, -1, -1, 1 }, DZ[8] = { 0, 1, 0, -1, 1, 1, -1, -1 }; static const f32 STEP[8] = { 1, 1, 1, 1, 1.41421356f, 1.41421356f, 1.41421356f, 1.41421356f };
OUT(nav_floor) void nav_floor(const Tree* T, Nav* N, i32 z0, i32 z1) { // info[4] says which thing a triangle is from: above 0 when it is closed all round, so its inside is no place to stand
  for (i32 z = z0; z < z1; z++) for (i32 x = 0; x < N->nx; x++) {
    f32 o[3] = { N->lo[0] + (x + 0.5f) * N->cell, N->top, N->lo[2] + (z + 0.5f) * N->cell }, d[3] = { 0, -1, 0 }, above = 1e9f, in[16]; int l = 0, deep = 0; f32* h = N->h + idOf(N, x, z, 0); for (int k = 0; k < LAYERS; k++) h[k] = -1e9f;
    for (int go = 0; go < 32 && l < LAYERS; go++) {
      Hit q; if (o[1] <= N->bottom || !shoot(T, o, d, o[1] - N->bottom, &q, 0)) break; f32 y = o[1] - q.t; const f32* I = T->info + q.id * 8; f32 who = I[4];
      if (I[1] > 0) { if (I[1] > N->slope && above - y >= N->head && !deep) h[l++] = y; if (who > 0 && deep < 16) in[deep++] = who; } else for (int k = deep - 1; k >= 0; k--) if (in[k] == who) { in[k] = in[--deep]; break; }
      above = y; o[1] = y - 0.02f;
    }
  }
}
OUT(nav_link) i32 nav_link(Nav* N, const Tree* T) { // which squares lead to which, with no wall in between and room for the walker's shoulders
  i32 total = N->nx * N->nz * LAYERS, good = 0; i32 *queue = N->heap; i32 qa = 0, qb = 0;
  for (i32 z = 0; z < N->nz; z++) for (i32 x = 0; x < N->nx; x++) for (int l = 0; l < LAYERS; l++) {
    i32 id = idOf(N, x, z, l); f32 y = N->h[id]; u32 L = 0; N->edge[id] = 255; if (y < -1e8f) { N->link[id] = 0; N->edge[id] = 0; continue; }
    for (int k = 0; k < 4; k++) { i32 X = x + DX[k], Z = z + DZ[k]; u32 to = 0; if (X >= 0 && Z >= 0 && X < N->nx && Z < N->nz) { f32 best = N->climb; for (int m = 0; m < LAYERS; m++) { f32 e = abs_(N->h[idOf(N, X, Z, m)] - y); if (e <= best) { best = e; to = m + 1; } } } L |= to << k * 3; } N->link[id] = L;
  }
  f32 low = N->climb + 0.05f, high = N->head * 0.8f; for (i32 z = 0; z < N->nz; z++) for (i32 x = 0; x < N->nx; x++) for (int l = 0; l < LAYERS; l++) { i32 id = idOf(N, x, z, l); u32 L = N->link[id]; for (int k = 0; k < 2; k++) { u32 to = L >> k * 3 & 7; if (!to) continue; i32 j = idOf(N, x + DX[k], z + DZ[k], to - 1); f32 o[3] = { N->lo[0] + (x + 0.5f) * N->cell, N->h[id] + low, N->lo[2] + (z + 0.5f) * N->cell }, d[3] = { DX[k] * N->cell, N->h[j] - N->h[id], DZ[k] * N->cell }; Hit q; int wall = shoot(T, o, d, 1, &q, 1); if (!wall && high > low + 0.2f) { o[1] = N->h[id] + high; wall = shoot(T, o, d, 1, &q, 1); } if (!wall) continue; N->link[id] &= ~(7u << k * 3); if ((N->link[j] >> (k + 2) * 3 & 7) == (u32)l + 1) N->link[j] &= ~(7u << (k + 2) * 3); } }
  for (i32 id = 0; id < total; id++) { u32 L = N->link[id]; if (N->h[id] > -1e8f && !((L & 7) && (L & 7u << 3) && (L & 7u << 6) && (L & 7u << 9))) { N->edge[id] = 0; queue[qb++] = id; } }
  while (qa < qb) { i32 id = queue[qa++], x = id / LAYERS % N->nx, z = id / LAYERS / N->nx; u32 L = N->link[id]; int e = N->edge[id]; if (e >= 250) continue; for (int k = 0; k < 4; k++) { u32 to = L >> k * 3 & 7; if (!to) continue; i32 j = idOf(N, x + DX[k], z + DZ[k], to - 1); if (N->edge[j] > e + 1) { N->edge[j] = e + 1; queue[qb++] = j; } } if (qb > total - 8) break; }
  int need = (int)(N->radius / N->cell + 0.5f); for (i32 id = 0; id < total; id++) { if (N->h[id] < -1e8f) continue; if (N->edge[id] < need) N->link[id] |= 1u << 31; else good++; }
  for (i32 z = 0; z < N->nz; z++) for (i32 x = 0; x < N->nx; x++) for (int l = 0; l < LAYERS; l++) { // corners only when both sides are open too
    i32 id = idOf(N, x, z, l); u32 L = N->link[id] & ~(4095u << 12); for (int k = 4; k < 8; k++) { int a = k == 4 ? 0 : k == 5 ? 1 : k == 6 ? 2 : 3, b = (a + 1) & 3; u32 p = L >> a * 3 & 7, q = L >> b * 3 & 7; if (!p || !q) continue; i32 ja = idOf(N, x + DX[a], z + DZ[a], p - 1), jb = idOf(N, x + DX[b], z + DZ[b], q - 1); if ((N->link[ja] | N->link[jb]) >> 31) continue; u32 m = N->link[ja] >> b * 3 & 7, w = N->link[jb] >> a * 3 & 7; if (m && m == w) L |= m << k * 3; } N->link[id] = L;
  }
  // the biggest stretch you can walk without a gap gets bit 30, so nobody is placed on a roof
  i32 most = 0, main = -1; for (i32 i = 0; i < total; i++) N->from[i] = -1; for (i32 i = 0; i < total; i++) { if (N->h[i] < -1e8f || N->link[i] >> 31 || N->from[i] >= 0) continue; i32 a = 0, b = 0; queue[b++] = i; N->from[i] = i; while (a < b) { i32 id = queue[a++], x = id / LAYERS % N->nx, z = id / LAYERS / N->nx; u32 L = N->link[id]; for (int k = 0; k < 4; k++) { u32 to = L >> k * 3 & 7; if (!to) continue; i32 j = idOf(N, x + DX[k], z + DZ[k], to - 1); if (N->link[j] >> 31 || N->from[j] >= 0) continue; N->from[j] = i; queue[b++] = j; } } if (b > most) { most = b; main = i; } }
  for (i32 i = 0; i < total; i++) if (main >= 0 && N->from[i] == main) N->link[i] |= 1u << 30;
  return good;
}
OUT(nav_find) i32 nav_find(const Nav* N, f32 x, f32 y, f32 z, i32 reach) { // the nearest square you can stand on
  i32 cx = (i32)__builtin_floorf((x - N->lo[0]) / N->cell), cz = (i32)__builtin_floorf((z - N->lo[2]) / N->cell); f32 best = 1e30f; i32 found = -1;
  for (i32 r = 0; r <= reach; r++) { for (i32 dz = -r; dz <= r; dz++) for (i32 dx = -r; dx <= r; dx++) { if (imax(dx < 0 ? -dx : dx, dz < 0 ? -dz : dz) != r) continue; i32 X = cx + dx, Z = cz + dz; if (X < 0 || Z < 0 || X >= N->nx || Z >= N->nz) continue; for (int l = 0; l < LAYERS; l++) { i32 id = idOf(N, X, Z, l); f32 h = N->h[id]; if (h < -1e8f || N->link[id] >> 31) continue; f32 e = (dx * dx + dz * dz) * N->cell * N->cell + (h - y) * (h - y); if (h > y + N->climb * 2) e += 4; if (e < best) { best = e; found = id; } } } if (found >= 0 && r > 0) break; } return found;
}
IN void nav_xz(const Nav* N, i32 id, f32* o) { i32 c = id / LAYERS; o[0] = N->lo[0] + (c % N->nx + 0.5f) * N->cell; o[1] = N->h[id]; o[2] = N->lo[2] + (c / N->nx + 0.5f) * N->cell; }
IN void up(f32* key, i32* H, i32 i) { i32 v = H[i]; f32 k = key[v]; while (i) { i32 p = (i - 1) >> 1; if (key[H[p]] <= k) break; H[i] = H[p]; i = p; } H[i] = v; }
IN i32 pop(f32* key, i32* H, i32* n) { i32 top = H[0], v = H[--*n]; f32 k = key[v]; i32 i = 0; for (;;) { i32 c = i * 2 + 1; if (c >= *n) break; if (c + 1 < *n && key[H[c + 1]] < key[H[c]]) c++; if (key[H[c]] >= k) break; H[i] = H[c]; i = c; } H[i] = v; return top; }
// a straight walk between two squares, without leaving the floor
static int clear(const Nav* N, i32 a, i32 b) {
  i32 x = a / LAYERS % N->nx, z = a / LAYERS / N->nx, X = b / LAYERS % N->nx, Z = b / LAYERS / N->nx, l = a % LAYERS, dx = X > x ? X - x : x - X, dz = Z > z ? Z - z : z - Z, sx = X > x ? 0 : 2, sz = Z > z ? 1 : 3, e = dx - dz; i32 id = a;
  while (x != X || z != Z) { int k; i32 e2 = e * 2; if (e2 > -dz && e2 < dx) { k = sx == 0 ? (sz == 1 ? 4 : 7) : (sz == 1 ? 5 : 6); e += dx - dz; } else if (e2 >= dx || !dx) { k = sz; e += dx; if (!dz) { k = sx; e -= dx; } } else { k = sx; e -= dz; } u32 to = N->link[id] >> k * 3 & 7; if (!to) return 0; x += DX[k]; z += DZ[k]; id = idOf(N, x, z, to - 1); if (N->link[id] >> 31) return 0; } return id == b;
}
// The quickest way from one square to another. Gives the number of corners written to out (x y z each); 0 means there is no way.
OUT(nav_path) i32 nav_path(Nav* N, i32 a, i32 b, f32* out, i32 max) {
  if (a < 0 || b < 0) return 0; i32 total = N->nx * N->nz * LAYERS, n = 0; f32 *g = N->cost, *f = g + total; for (i32 i = 0; i < total; i++) g[i] = 1e30f; i32 bx = b / LAYERS % N->nx, bz = b / LAYERS / N->nx, near = a; f32 close = 1e30f;
  g[a] = 0; f[a] = 0; N->from[a] = -1; N->heap[n++] = a; i32 done = 0;
  while (n) { i32 id = pop(f, N->heap, &n); if (id == b) { near = b; break; } if (f[id] < 0) continue; i32 x = id / LAYERS % N->nx, z = id / LAYERS / N->nx; f32 gi = g[id]; f[id] = -1; done++; f32 hx = abs_(x - bx), hz = abs_(z - bz), left = hx + hz; if (left < close) { close = left; near = id; }
    for (int k = 0; k < 8; k++) { u32 to = N->link[id] >> k * 3 & 7; if (!to) continue; i32 X = x + DX[k], Z = z + DZ[k], j = idOf(N, X, Z, to - 1); if (N->link[j] >> 31) continue; int e = N->edge[j]; f32 c = gi + STEP[k] * (e < 4 ? 1.6f - e * 0.15f : 1) + abs_(N->h[j] - N->h[id]) * 0.5f; if (c >= g[j] - 1e-4f || (g[j] < 1e29f && f[j] < 0)) continue; int in = g[j] < 1e29f; g[j] = c; N->from[j] = id; f32 ax = abs_(X - bx), az = abs_(Z - bz); f[j] = c + (ax > az ? ax + az * 0.41421f : az + ax * 0.41421f) * 1.001f; if (in) { i32 i = 0; while (i < n && N->heap[i] != j) i++; if (i < n) { up(f, N->heap, i); continue; } } N->heap[n++] = j; up(f, N->heap, n - 1); } }
  i32 m = 0; i32* way = N->heap; for (i32 i = near; i >= 0; i = N->from[i]) way[m++] = i; i32 c = 0, i = m - 1; if (m < 1) return 0; nav_xz(N, way[i], out); c = 1; // then pull the string tight
  while (i > 0 && c < max) { i32 j = 0; if (i > 60) j = i - 60; while (j < i - 1 && !clear(N, way[i], way[j])) j++; nav_xz(N, way[j], out + c * 3); c++; i = j; } return near == b ? c : -c;
}
// How far every square is from one place, so any number of walkers can head there. Distances are true ones, not counted in
// squares, so a crowd comes from every side instead of queueing up along eight lines.
IN f32 wave(const Nav* N, i32 id) {
  i32 x = id / LAYERS % N->nx, z = id / LAYERS / N->nx; f32 a[2] = { 1e30f, 1e30f }; u32 L = N->link[id]; for (int k = 0; k < 4; k++) { u32 to = L >> k * 3 & 7; if (!to) continue; f32 f = N->flow[idOf(N, x + DX[k], z + DZ[k], to - 1)]; if (f < a[k & 1]) a[k & 1] = f; }
  int e = N->edge[id]; f32 c = e < 3 ? 1.5f - e * 0.15f : 1, lo = fmin_(a[0], a[1]), hi = fmax_(a[0], a[1]), d = hi - lo; return d >= c ? lo + c : (lo + hi + sqrt_(2 * c * c - d * d)) * 0.5f;
}
OUT(nav_flow) void nav_flow(Nav* N, const i32* goals, i32 ng, f32 max) {
  i32 total = N->nx * N->nz * LAYERS, qa = 0, qb = 0; f32* g = N->flow; for (i32 i = 0; i < total; i++) g[i] = 1e30f; i32* Q = N->heap; max /= N->cell; for (i32 i = 0; i < ng; i++) if (goals[i] >= 0) { g[goals[i]] = 0; Q[qb++] = goals[i]; }
  while (qa != qb) { i32 id = Q[qa]; qa = qa + 1 == total ? 0 : qa + 1; if (g[id] > max) continue; i32 x = id / LAYERS % N->nx, z = id / LAYERS / N->nx; for (int k = 0; k < 4; k++) { u32 to = N->link[id] >> k * 3 & 7; if (!to) continue; i32 j = idOf(N, x + DX[k], z + DZ[k], to - 1); if (N->link[j] >> 31) continue; f32 c = wave(N, j); if (c < g[j] - 2e-2f) { g[j] = c; Q[qb] = j; qb = qb + 1 == total ? 0 : qb + 1; if (qb == qa) return; } } }
}

// ---------- crowds ----------
// 12 numbers each: x y z, how it faces | vx vz, speed, radius | aim x z, square it stands on, state (0 off, 1 chase, 2 go to its own aim, 3 stand)
typedef struct { f32* a; i32 n; f32* to; i32 step, kind; Nav* nav; f32 push, turn, near; i32* grid; i32* next; i32 gn; f32 aim[2]; f32 cell; } Crowd; // kind 0: things (yaw), 1: sprites (x y angle scale), 2: sprites that don't turn
OUT(crowd) i32 crowd(Crowd* C, f32 dt) {
  f32* A = C->a; i32 n = C->n, G = C->gn, mask = G * G - 1, there = 0; Nav* N = C->nav; f32 ic = 1 / C->cell; for (i32 i = 0; i < G * G; i++) C->grid[i] = -1;
#define KEY(x, z) ((((i32)__builtin_floorf((x) * ic) & (G - 1)) + ((i32)__builtin_floorf((z) * ic) & (G - 1)) * G) & mask)
  for (i32 i = 0; i < n; i++) { f32* a = A + i * 12; if (a[11] == 0) continue; i32 k = KEY(a[0], a[2]); C->next[i] = C->grid[k]; C->grid[k] = i; }
  for (i32 i = 0; i < n; i++) {
    f32* a = A + i * 12; if (a[11] == 0) continue; f32 x = a[0], z = a[2], wx = 0, wz = 0, sp = a[6]; i32 at = N ? ((i32*)a)[10] : -1;
    if (a[11] < 3) {
      f32 gx = a[11] == 1 ? C->aim[0] : a[8], gz = a[11] == 1 ? C->aim[1] : a[9], dx = gx - x, dz = gz - z, d = sqrt_(dx * dx + dz * dz); int done = d < C->near + a[7];
      if (done) there++; else if (N && a[11] == 1 && at >= 0 && N->flow[at] > 1.5f) { // go downhill on the distance map
        i32 cx = at / LAYERS % N->nx, cz = at / LAYERS / N->nx; f32 F = N->flow[at], g[2] = { 0, 0 }; for (int k = 0; k < 4; k++) { u32 to = N->link[at] >> k * 3 & 7; if (!to) continue; f32 e = F - N->flow[idOf(N, cx + DX[k], cz + DZ[k], to - 1)]; if (e > 0 && e < 1e9f && e > abs_(g[k & 1])) g[k & 1] = k < 2 ? e : -e; } f32 l = sqrt_(g[0] * g[0] + g[1] * g[1]);
        if (l > 1e-5f) { wx = g[0] / l * sp; wz = g[1] / l * sp; } }
      else { wx = dx / (d + 1e-6f) * sp; wz = dz / (d + 1e-6f) * sp; }
    }
    f32 px = 0, pz = 0; int close = 0; for (int oz = -1; oz <= 1; oz++) for (int ox = -1; ox <= 1; ox++) for (i32 j = C->grid[KEY(x + ox * C->cell, z + oz * C->cell)]; j >= 0; j = C->next[j]) { if (j == i) continue; if (++close > 40) break; f32* b = A + j * 12; f32 dx = x - b[0], dz = z - b[2], r = a[7] + b[7], d2 = dx * dx + dz * dz; if (d2 >= r * r || abs_(a[1] - b[1]) > 2.5f * r) continue; f32 d = sqrt_(d2); if (d < 1e-4f) { dx = (i & 1) ? 1 : -1; dz = (i & 2) ? 1 : -1; d = 1.4f; } f32 k = (r - d) / d; px += dx * k; pz += dz * k; }
    f32 ease = fmin_(1, dt * 8); a[4] += (wx - a[4]) * ease; a[5] += (wz - a[5]) * ease; f32 lim = a[7] * 0.5f, pl = sqrt_(px * px + pz * pz) * C->push; f32 pk = pl > lim ? lim / pl * C->push : C->push; f32 nx = x + a[4] * dt + px * pk, nz = z + a[5] * dt + pz * pk;
    if (N && at >= 0) { // stay on the floor, sliding along its edges
      for (int go = 0; go < 3; go++) { f32 tx = go == 2 ? x : nx, tz = go == 1 ? z : nz; i32 cx = at / LAYERS % N->nx, cz = at / LAYERS / N->nx, X = (i32)__builtin_floorf((tx - N->lo[0]) / N->cell), Z = (i32)__builtin_floorf((tz - N->lo[2]) / N->cell), id = at; int ok = 1, steps = 0; while ((cx != X || cz != Z) && steps++ < 6) { int k = X > cx ? (Z > cz ? 4 : Z < cz ? 7 : 0) : X < cx ? (Z > cz ? 5 : Z < cz ? 6 : 2) : Z > cz ? 1 : 3; u32 to = N->link[id] >> k * 3 & 7; if (!to) { ok = 0; break; } cx += DX[k]; cz += DZ[k]; id = idOf(N, cx, cz, to - 1); if (N->link[id] >> 31 && !(N->link[at] >> 31)) { ok = 0; break; } } if (ok && steps <= 6) { x = tx; z = tz; at = id; break; } } ((i32*)a)[10] = at; f32 y = N->h[at]; a[1] += (y - a[1]) * fmin_(1, dt * 14);
    } else { x = nx; z = nz; }
    a[0] = x; a[2] = z; f32 v2 = a[4] * a[4] + a[5] * a[5]; if (v2 > sp * sp * 0.02f + 1e-6f) { f32 want = wasm_f32x4_extract_lane(v_atan2(F4(C->kind ? a[5] : a[4]), F4(C->kind ? a[4] : a[5])), 0), d = want - a[3]; d -= __builtin_nearbyintf(d * 0.15915494f) * 6.2831853f; a[3] += d * fmin_(1, dt * C->turn); }
    f32* o = C->to + i * C->step; if (C->kind == 0) { o[0] = x; o[1] = a[1]; o[2] = z; o[4] = 0; o[5] = a[3] - __builtin_floorf(a[3] * 0.15915494f) * 6.2831853f; o[6] = 0; o[7] = 2; } else { o[0] = x; o[1] = z; if (C->kind == 1) o[2] = a[3]; }
  } return there;
}
// everyone within reach: writes their numbers and gives how many
OUT(crowd_near) i32 crowd_near(const Crowd* C, f32 x, f32 z, f32 r, i32* out, i32 max) { i32 c = 0; for (i32 i = 0; i < C->n && c < max; i++) { const f32* a = C->a + i * 12; if (a[11] == 0) continue; f32 dx = a[0] - x, dz = a[2] - z, R = r + a[7]; if (dx * dx + dz * dz < R * R) out[c++] = i; } return c; }

// ---------- far to near, for splats ----------
OUT(sort_far) void sort_far(const f32* p, u32 step, u32 n, f32 x, f32 y, f32 z, u32* out, u32* room) { // counting sort on 16 bits of depth
  f32 lo = 1e30f, hi = -1e30f; f32* d = (f32*)(room + 65536); for (u32 i = 0; i < n; i++) { const f32* q = p + i * step; f32 v = q[0] * x + q[1] * y + q[2] * z; d[i] = v; lo = fmin_(lo, v); hi = fmax_(hi, v); } f32 k = hi > lo ? 65535.0f / (hi - lo) : 0; __builtin_memset(room, 0, 65536 * 4);
  u32* key = (u32*)d; for (u32 i = 0; i < n; i++) { u32 b = 65535 - (u32)((d[i] - lo) * k); key[i] = b; room[b]++; } u32 at = 0; for (u32 b = 0; b < 65536; b++) { u32 c = room[b]; room[b] = at; at += c; } for (u32 i = 0; i < n; i++) out[room[key[i]]++] = i;
}
// spheres a ray passes through: writes their numbers, for finding what was touched among thousands
OUT(touched) u32 touched(const f32* xf, const u32* it, u32 n, const f32* batch, f32 ox, f32 oy, f32 oz, f32 dx, f32 dy, f32 dz, f32 max, u32* out, u32 room) {
  u32 c = 0; for (u32 i = 0; i < n && c < room; i++) { const u32* t = it + i * 8; if (!(t[4] & 65536)) continue; const f32 *a = xf + t[3] * 8, *g = batch + (t[4] & 65535) * 12, *s = (const f32*)t; f32 big = fmax_(fmax_(abs_(s[0]), abs_(s[1])), abs_(s[2])) * abs_(a[3]), off = sqrt_(g[0] * g[0] + g[1] * g[1] + g[2] * g[2]), r = (g[3] + off) * big; f32 x = a[0] - ox, y = a[1] - oy, z = a[2] - oz, b = x * dx + y * dy + z * dz, d2 = x * x + y * y + z * z - b * b; if (d2 > r * r || b < -r || b > max + r) continue; out[c++] = i; } return c;
}
