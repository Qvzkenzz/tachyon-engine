// Looks beyond a plain scene: light that bounces, sun rays, water, grass, weather, mirrors, other cameras, outlines, trails, marks and splats.
import { Nums, program } from './core.js';
import { Tree, trianglesOf, faceNormal } from './rays.js';
import { linear, color, pack8, norm, quat, clamp, lerp, cross, dot, toLinear } from './math.js';
import { BLEND, WATER, UNLIT } from './world.js';
import { shapes } from './shapes.js';

const R = Math.random,
  arr = v => (v === undefined || v === null ? [] : Array.isArray(v) ? v : [v]),
  spotOf = t => (Array.isArray(t) ? t : t.world || t.point || [t.x, t.y, t.z]);
const items = l => new Set(arr(l).flatMap(t => t.items || t.itemSets?.flatMap(a => Array.from({ length: t.n }, (_, i) => a + i)) || []));

// The average colour of a picture, for light that bounces off it.
export function mean(t) {
  if (!t) return [1, 1, 1];
  if (t.mean) return t.mean;
  const s = t.source;
  if (!s || s.data)
    return t.again ? [0.4, 0.4, 0.4] : s?.data && s.width === 1 ? [0, 1, 2].map(k => toLinear(s.data[k] / 255)) : [0.5, 0.5, 0.5];
  try {
    const c =
        typeof OffscreenCanvas !== 'undefined'
          ? new OffscreenCanvas(8, 8)
          : Object.assign(document.createElement('canvas'), { width: 8, height: 8 }),
      g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(s, 0, 0, 8, 8);
    const d = g.getImageData(0, 0, 8, 8).data,
      o = [0, 0, 0];
    let w = 1e-6;
    for (let i = 0; i < 256; i += 4) {
      const a = d[i + 3] / 255;
      w += a;
      for (let k = 0; k < 3; k++) o[k] += toLinear(d[i + k] / 255) * a;
    }
    return (t.mean = o.map(v => v / w));
  } catch {
    return [0.5, 0.5, 0.5];
  }
}

// Every solid triangle that stays where it is, for light and for finding a way. { only, skip, simple, box }
export function gather(app, o = {}) {
  const W = app.world,
    skip = items(o.skip),
    only = o.only && items(o.only),
    pick = [],
    moving = W.fns.filter(f => f.on && !f.list),
    lo = [1e30, 1e30, 1e30],
    hi = [-1e30, -1e30, -1e30];
  let n = 0;
  for (let i = 0; i < W.items; i++) {
    const k = i * 8,
      m = W.itemMesh[i],
      mat = W.itemMat[i],
      ent = W.it[k + 3];
    if (!m || !(W.it[k + 4] & 65536) || m.skin || !m.p || skip.has(i) || (only && !only.has(i))) continue;
    const e = ent * 8,
      f = W.xf,
      I = W.itF,
      s = Math.abs(f[e + 3]) * Math.max(Math.abs(I[k]), Math.abs(I[k + 1]), Math.abs(I[k + 2]));
    if (!only) {
      if (mat.flags & (BLEND | WATER) || (mat.flags & UNLIT && m.radius * s > 150) || mat.v.shape) continue;
      const t = app.byEntity.get(ent);
      if ((t && (t.still === false || (t.b && t.b.type !== 'fixed') || t.anim)) || moving.some(q => ent >= q.base && ent < q.base + q.n))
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
  const tri = new Float32Array(n * 9),
    info = new Float32Array(n * 8),
    U = new Uint32Array(info.buffer),
    P = new Float64Array(9);
  let q = 0;
  const lamps = [];
  for (const [i, L] of pick) {
    const k = i * 8,
      m = W.itemMesh[i],
      v = W.itemMat[i].v,
      e = W.it[k + 3] * 8,
      f = W.xf,
      s = f[e + 3],
      sx = W.itF[k] * s,
      sy = W.itF[k + 1] * s,
      sz = W.itF[k + 2] * s,
      Q = f[e + 7] > 1.5 ? [0, Math.sin(f[e + 5] / 2), 0, Math.cos(f[e + 5] / 2)] : [f[e + 4], f[e + 5], f[e + 6], f[e + 7]],
      [a, b, c, d] = Q,
      M = [
        1 - 2 * (b * b + c * c),
        2 * (a * b - c * d),
        2 * (a * c + b * d),
        2 * (a * b + c * d),
        1 - 2 * (a * a + c * c),
        2 * (b * c - a * d),
        2 * (a * c - b * d),
        2 * (b * c + a * d),
        1 - 2 * (a * a + b * b),
      ];
    const t = W.it[k + 6],
      base = linear(v.color),
      mp = mean(v.map),
      tn = [t & 255, (t >>> 8) & 255, (t >>> 16) & 255].map(x => toLinear(x / 255)),
      col = [0, 1, 2].map(z => Math.min(0.92, base[z] * mp[z] * tn[z] * (1 - v.metal * 0.5))),
      g0 = v.glow
        ? linear(v.glow)
            .slice(0, 3)
            .map(x => x * v.glowPower)
        : [0, 0, 0],
      size = Math.cbrt(Math.abs(sx * sy * sz) * (m.hi[0] - m.lo[0]) * (m.hi[1] - m.lo[1]) * (m.hi[2] - m.lo[2])) / 2,
      spark = o.simple && Math.max(...g0) > 0 && size < 1.2 && size > 0 && lamps.length < 24,
      g = spark ? [0, 0, 0] : g0,
      top = Math.max(...g),
      pack = top > 0 ? Math.round((g[1] / top) * 255) | (Math.round((g[2] / top) * 255) << 8) | (Math.round((g[0] / top) * 255) << 16) : 0,
      two = v.sides > 1 ? 0x80000000 : 0,
      mid = [0, 1, 2].map(a => (m.hi[a] + m.lo[a]) / 2),
      vc = new Uint8Array(m.attr),
      X = m.i,
      p = m.p,
      flip = sx * sy * sz < 0;
    if (spark) {
      const c = quat.rotate(Q, [mid[0] * sx, mid[1] * sy, mid[2] * sz]),
        pw = g0.map(x => x * size * size);
      lamps.push([c[0] + f[e], c[1] + f[e + 1], c[2] + f[e + 2], 1 / Math.max(4, Math.max(...pw) * 400), ...pw, size * 1.15]);
    }
    const from = q,
      sum = [0, 0, 0];
    let area = 0;
    for (let z = L.first; z < L.first + L.count; z += 3, q++) {
      let r0 = 0,
        r1 = 0,
        r2 = 0;
      for (let j = 0; j < 3; j++) {
        const w = X[z + (flip ? 2 - j : j)],
          x = p[w * 3] * sx,
          y = p[w * 3 + 1] * sy,
          h = p[w * 3 + 2] * sz,
          o2 = j * 3;
        P[o2] = M[0] * x + M[1] * y + M[2] * h + f[e];
        P[o2 + 1] = M[3] * x + M[4] * y + M[5] * h + f[e + 1];
        P[o2 + 2] = M[6] * x + M[7] * y + M[8] * h + f[e + 2];
        r0 += vc[w * 16 + 12];
        r1 += vc[w * 16 + 13];
        r2 += vc[w * 16 + 14];
      }
      tri.set(P, q * 9);
      const N = faceNormal(P, 0),
        I = q * 8;
      info[I] = N[0];
      info[I + 1] = N[1];
      info[I + 2] = N[2];
      info[I + 3] = top;
      info[I + 4] = (col[0] * r0) / 765;
      info[I + 5] = (col[1] * r1) / 765;
      info[I + 6] = (col[2] * r2) / 765;
      U[I + 7] = (pack | two) >>> 0;
      if (o.floors) {
        const ax = P[3] - P[0],
          ay = P[4] - P[1],
          az = P[5] - P[2],
          bx = P[6] - P[0],
          by = P[7] - P[1],
          bz = P[8] - P[2],
          cx = ay * bz - az * by,
          cy = az * bx - ax * bz,
          cz = ax * by - ay * bx;
        sum[0] += cx;
        sum[1] += cy;
        sum[2] += cz;
        area += Math.hypot(cx, cy, cz);
      }
    }
    if (o.floors) {
      const id = (i + 1) * (Math.hypot(...sum) < area * 0.002 ? 1 : -1);
      for (let z = from; z < q; z++) info[z * 8 + 4] = id;
    } // closed all round? Then the sides cancel out
  }
  if (lo[0] > hi[0])
    for (let a = 0; a < 3; a++) {
      lo[a] = -20;
      hi[a] = 20;
    }
  return { tri, info, n, lo, hi, lamps };
}

// ---------- light that bounces ----------
// The heavy part of bounced light runs on a processor core of its own, so the game never waits for it.
const HELPER = `let x,M,T,S,H,n,busy=0,id=0,line=Promise.resolve();const C=new MessageChannel,next=()=>C.port2.postMessage(0),I=()=>new Int32Array(M.buffer,S,48);
C.port1.onmessage=()=>{if(!busy)return;const t=performance.now(),was=I()[12];let left;do left=x.bounce(T,S,8);while(left>0&&I()[12]===was&&performance.now()-t<25);if(I()[12]!==was||left<=0){x.bounce_out(S,H);const b=M.buffer.slice(H,H+n*48);postMessage({id,half:b,done:left<=0},[b])}if(left>0)next();else busy=0};
onmessage=e=>{line=line.then(async()=>{const m=e.data;if(m.code){M=new WebAssembly.Memory({initial:m.pages});x=(await WebAssembly.instantiate(m.code,{env:{memory:M}})).instance.exports;T=m.T;S=m.S;H=m.H;n=m.n;postMessage({hello:1})}for(const[a,b]of m.put)new Uint8Array(M.buffer,a,b.byteLength).set(new Uint8Array(b));id=m.id;if(!busy){busy=1;next()}})}`;
class Bounced {
  constructor(app, o) {
    const W = app.world,
      C = W.core,
      g = gather(app, { ...o, simple: true });
    Object.assign(this, { app, o, C, sparks: g.lamps, tree: new Tree(C, g.tri, g.info), key: '', shown: false, wait: 0 });
    let lo, hi;
    if (o.box) [lo, hi] = o.box;
    else {
      lo = [...g.lo];
      hi = [...g.hi];
    }
    const most = o.points || 7000;
    let step = o.step || Math.max(1, Math.max(hi[0] - lo[0], hi[2] - lo[2]) / 26),
      n;
    for (; ; step *= 1.12) {
      n = [0, 1, 2].map(a => Math.max(2, Math.ceil((hi[a] - lo[a]) / (a === 1 ? step * 0.8 : step)) + 1));
      if (n[0] * n[1] * n[2] <= most && n.every(v => v <= 64)) break;
    }
    const st = [0, 1, 2].map(a => (hi[a] - lo[a]) / (n[a] - 1)),
      N = (this.total = n[0] * n[1] * n[2]),
      S = (this.S = new Nums(C, 'f32', 48));
    this.lamps = new Nums(C, 'f32', 8 * 56);
    this.half = new Nums(C, 'u16', N * 24);
    S.v.set([...lo, ...st]);
    this.ints({
      6: n[0],
      7: n[1],
      8: n[2],
      9: o.rays || Math.round(clamp(260000 / N, 48, 192)),
      10: o.passes || 6,
      11: 0,
      12: 0,
      37: this.lamps.at,
    });
    S.v[42] = o.far || 200;
    this.gi = { on: 0, lo, step: st, n, power: o.power ?? 1, half: this.half, fresh: false };
    if (!this.hire()) this.local();
  }
  local() {
    const C = this.C,
      N = this.total;
    this.now = new Nums(C, 'f32', N * 24);
    this.old = new Nums(C, 'f32', N * 24);
    this.bad = new Nums(C, 'u8', N);
    this.ints({ 39: this.now.at, 40: this.old.at, 41: this.bad.at });
  }
  hire() {
    if (this.o.now || this.o.helper === false || typeof Worker === 'undefined') return false;
    try {
      const { C, tree } = this,
        N = this.total;
      let at = (C.x.__heap_base.value + 63) & ~63;
      const room = b => {
          const a = at;
          at = (at + b + 63) & ~63;
          return a;
        },
        put = [],
        copy = v => {
          const a = room(v.byteLength);
          put.push([a, v.slice().buffer]);
          return a;
        },
        T = copy(new Uint32Array([copy(tree.nodes.v), copy(tree.packs.v), copy(tree.info.v), tree.count])),
        L = (this.there = { 37: room(8 * 56 * 4), 39: room(N * 96), 40: room(N * 96), 41: room(N) }),
        s = room(192),
        H = room(N * 48);
      const w = (this.help = new Worker((this.url = URL.createObjectURL(new Blob([HELPER], { type: 'text/javascript' })))));
      this.first = { code: program(), pages: Math.ceil(at / 65536) + 1, T, S: s, H, n: N, put };
      this.where = s;
      this.turn = 0;
      this.hired = performance.now();
      if (!this.o.rays) this.ints({ 9: Math.round(clamp(420000 / N, 64, 192)) });
      if (!this.o.passes) this.ints({ 10: 12 });
      w.onmessage = e => {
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
      w.onerror = e => {
        e.preventDefault?.();
        this.alone();
      };
      return true;
    } catch {
      this.help = null;
      return false;
    } // this page doesn't allow helpers: a little of the work is done in every picture instead
  }
  send() {
    const s = this.S.v.slice(),
      i = new Int32Array(s.buffer),
      f = this.first;
    for (const k in this.there) i[k] = this.there[k];
    const put = [...(f?.put || []), [this.where, s.buffer], [this.there[37], this.lamps.v.slice().buffer]];
    this.help.postMessage(
      { ...f, id: ++this.turn, put },
      put.map(p => p[1]),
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
    const l = this.app.world.lights.filter(l => l.on && l.power > 0 && !l.up && l.type === 'point').slice(0, 32);
    l.forEach((q, i) => {
      const c = linear(q.color);
      this.lamps.v.set([q.x, q.y, q.z, 1 / (q.radius * q.radius), c[0] * q.power, c[1] * q.power, c[2] * q.power, 0], i * 8);
    });
    this.sparks.forEach((q, i) => this.lamps.v.set(q, (l.length + i) * 8));
    return l.length + this.sparks.length;
  }
  tick(dt) {
    const W = this.app.world,
      S = this.S,
      on = W.sunShadow === false ? 1 : 1;
    if (this.asking) return;
    const k =
      [...W.sunDir, ...W.sunCol].map(v => v.toFixed(2)).join() +
      W.lights.map(l => (l.on && !l.up ? [l.x, l.y, l.z, l.power].map(v => (+v).toFixed(1)).join() + l.color : '')).join(';');
    if (k !== this.key || W.skySeen === null) {
      if (this.key && this.o.live === false) return;
      this.key = k;
      W.skySeen = this;
      this.asking = true;
      this.sky(c => {
        this.asking = false;
        if (this.gone) return;
        const e = W.env.light;
        S.v.set([...W.sunDir, ...W.sunCol.map(v => v * on)], 13);
        S.v.set(
          Array.from(c, v => v * e),
          19,
        );
        this.ints({ 38: this.lights(), 11: 0, 12: this.shown ? 1 : 0 });
        if (this.help) this.send();
        else this.busy = true;
      });
      return;
    }
    if (this.gi.on < 1 && this.shown) this.gi.on = Math.min(1, this.gi.on + dt * 1.6);
    if (this.help && !this.met && performance.now() - this.hired > 8000) this.alone();
    if (!this.busy) return;
    const t = performance.now(),
      most = this.o.now && !this.shown ? 1e9 : this.shown ? this.o.time || 2.5 : 6,
      rounds = this.pass();
    let left = 1;
    do left = this.C.x.bounce(this.tree.at, S.at, 12);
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
    for (const k of ['S', 'now', 'old', 'bad', 'lamps', 'half', 'tree']) this[k]?.free();
    this.app.wake();
  }
}

// ---------- water ----------
export function swell(x, z, t, v, n = 10) {
  // the same waves the graphics chip draws: height and slope at a spot
  const L = Math.max(v[1], 0.01);
  let px = x / L,
    pz = z / L,
    h = 0,
    w = 0,
    a = 1,
    f = 1,
    sp = t * v[2],
    gx = 0,
    gz = 0,
    an = 0.7;
  for (let i = 0; i < n; i++) {
    const dx = Math.sin(an),
      dz = Math.cos(an),
      X = (dx * px + dz * pz) * f + sp,
      e = Math.exp(Math.sin(X) - 1),
      k = e * Math.cos(X);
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
  return [(h / w - 0.35) * v[0], (gx / (w * L)) * v[0], (gz / (w * L)) * v[0]];
}
let eyes = 1;
class Eye {
  // another camera, whose picture can be put on a surface or over the screen
  constructor(app, o) {
    this.app = app;
    this.id = eyes++;
    this.on = true;
    this.every = o.every || 1;
    this.o = o;
    this.mirror = null;
    this.camera = {
      eye: [...(o.from || [0, 5, 10])],
      target: [...(o.to || [0, 0, 0])],
      fov: o.fov || 50,
      near: o.near || 0.1,
      far: o.far || 300,
      ortho: o.ortho || 0,
      roll: 0,
    };
    const s = arr(o.size || 512);
    this.w = s[0];
    this.h = s[1] || s[0];
    if (app.world.eyes.length >= 4) throw new Error('Tachyon: there can be 4 other cameras at once, mirrors included.');
    app.world.eyes.push(this);
    app.extras.add(this);
    if (o.tiny) this.minSize = o.tiny;
    if (o.place) this.place = { round: 0, border: 0, line: [1, 1, 1, 1], ...o.place };
    if (o.follow) this.of = o.follow;
  }
  get texture() {
    return (this.tex ||= Object.assign(
      this.app.world.addTexture({ data: new Uint8Array([20, 20, 24, 255]), width: 1, height: 1 }, { mips: false, wrap: 'clamp' }),
      { eye: this },
    ));
  }
  tick() {
    const o = this.o,
      f = this.of;
    if (this.plane) {
      const p = this.plane();
      this.mirror = p;
      this.on = dot(p.n, this.app.world.camera.eye) + p.d > 0 && this.show !== false;
      const k = this.app.world.set.scale || 1,
        q = o.quality || 0.5;
      const w = Math.max(64, Math.round((this.app.canvas.width * k * q) / 32) * 32),
        h = Math.max(64, Math.round((this.app.canvas.height * k * q) / 32) * 32);
      if (Math.abs(w - this.w) > 96 || Math.abs(h - this.h) > 96 || !this.sized) {
        this.w = w;
        this.h = h;
        this.sized = true;
      }
    }
    if (f) {
      const p = spotOf(f),
        a = o.above ?? 30;
      this.camera.target = [...p];
      this.camera.eye = o.behind
        ? [p[0] - f.forward[0] * o.behind, p[1] + (o.above ?? 3), p[2] - f.forward[2] * o.behind]
        : [p[0], p[1] + a, p[2] + 0.01];
      if (o.turn && !o.behind) {
        const d = f.forward;
        this.camera.roll = Math.atan2(d[0], -d[2]);
      }
    }
    if (this.place) {
      const W = this.app.width,
        H = this.app.height,
        P = o.place,
        z = (v, m) => (v < 0 ? m + v : v);
      this.place.x = z(P.x ?? 16, W - this.place.w);
      this.place.y = z(P.y ?? 16, H - this.place.h);
    }
  }
  remove() {
    const l = this.app.world.eyes,
      i = l.indexOf(this);
    if (i >= 0) l.splice(i, 1);
    this.app.extras.delete(this);
    if (this.tex) this.app.world.dropTexture(this.tex);
    this.gl = this.gpu = null;
  }
}

const bladeShape = (p, t, v) => {
  const k = p.v * p.v,
    w =
      noise(p.x * 0.16 - t * v.pace, p.z * 0.16 - t * v.pace * 0.6, t * 0.25) * 1.3 -
      0.3 +
      (noise(p.x * 1.1, p.z * 1.1 - t * 1.4, 3) - 0.5) * 0.35;
  p.x += w * v.lean * k;
  p.z += w * v.lean * 0.7 * k;
  p.y -= w * w * v.lean * 0.35 * k;
  const ax = p.x - v.ax,
    az = p.z - v.az,
    a = Math.sqrt(ax * ax + az * az) + 0.001,
    m = smoothstep(v.wide, v.wide * 0.35, a) * p.v;
  const bx = p.x - v.bx,
    bz = p.z - v.bz,
    b = Math.sqrt(bx * bx + bz * bz) + 0.001,
    m2 = smoothstep(v.wide, v.wide * 0.35, b) * p.v;
  p.x += ((ax / a) * m + (bx / b) * m2) * v.wide * 0.6;
  p.z += ((az / a) * m + (bz / b) * m2) * v.wide * 0.6;
  p.y -= (m + m2) * v.tall * 0.62;
};
// without colours of its own, grass goes with the ground it stands on: the roots match it and the tips are lighter
const meadow = on => {
  const c = on?.color ? color(on.color) : color('#6f9a3e');
  return [
    [0.88, 0.98, 0.84, 1],
    [1.24, 1.32, 1.02, 1],
  ].map(k => k.map((v, i) => clamp(v * (c[i] ?? 1))));
};
function clump(n, tall, wide, spread, seed = 1) {
  // a tuft of blades: the full one, single triangles for the middle distance, and half as many far away
  let s = seed * 9301 + 49297;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647,
    B = Array.from({ length: n }, () => ({
      x: (rnd() - 0.5) * spread,
      z: (rnd() - 0.5) * spread,
      a: rnd() * 6.283,
      h: tall * (0.55 + rnd() * 0.6),
      w: wide * (0.7 + rnd() * 0.6),
      l: rnd() * 0.35 * tall,
    })),
    geo = (list, seg, fat) => {
      const g = { p: [], n: [], uv: [], c: [], i: [] };
      for (const b of list) {
        const c = Math.cos(b.a),
          d = Math.sin(b.a),
          at = g.p.length / 3;
        for (let y = 0; y <= seg; y++) {
          const k = y / seg,
            W = b.w * fat * (1 - k * k * 0.9),
            ox = -d * b.l * k * k,
            oz = c * b.l * k * k,
            sh = lerp(0.6, 1, k ** 0.8);
          for (const e of y === seg ? [0] : [-1, 1]) {
            g.p.push(b.x + c * W * e * 0.5 + ox, b.h * k, b.z + d * W * e * 0.5 + oz);
            const N = norm([-d * 0.2 + c * e * 0.22, 1, c * 0.2 + d * e * 0.22]);
            g.n.push(...N);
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
      2.6,
    ),
  ];
  G.lodAt = [0.16, 0.045, 0];
  return G;
}

export const half = v => splatHalf(v),
  splatHalf = v => {
    const f = (splatHalf.f ||= new Float32Array(1)),
      u = (splatHalf.u ||= new Uint32Array(f.buffer));
    f[0] = v;
    const x = u[0],
      s = (x >>> 16) & 32768,
      e = ((x >>> 23) & 255) - 112;
    return e <= 0 ? s : e >= 31 ? s | 31743 : s | (e << 10) | ((x >>> 13) & 1023);
  };
export function parseSplats(buf) {
  // .ply from gaussian splatting tools, or .splat -> the numbers the chip needs, 8 for each
  const b = new Uint8Array(buf),
    head = new TextDecoder().decode(b.subarray(0, 4));
  let n, get;
  const D = new DataView(buf);
  if (head.startsWith('ply')) {
    const txt = new TextDecoder().decode(b.subarray(0, Math.min(b.length, 12000))),
      end = txt.indexOf('end_header') + 11,
      L = txt.slice(0, end).split('\n');
    if (!/binary_little_endian/.test(txt))
      throw new Error('Tachyon: this .ply is not in the little-endian binary form that splat tools write.');
    const S = { float: 4, float32: 4, double: 8, uchar: 1, uint8: 1, char: 1, short: 2, ushort: 2, int: 4, uint: 4, int32: 4, uint32: 4 };
    let at = 0,
      on = false;
    const F = {};
    for (const l of L) {
      const w = l.trim().split(/\s+/);
      if (w[0] === 'element') {
        on = w[1] === 'vertex';
        if (on) n = +w[2];
      } else if (on && w[0] === 'property') {
        F[w[2]] = [at, w[1]];
        at += S[w[1]];
      }
    }
    if (!F.x || (!F.scale_0 && !F.f_dc_0)) throw new Error('Tachyon: this .ply holds a plain shape, not splats.');
    const rd = (o, k, d) => {
        const f = F[k];
        if (!f) return d;
        return f[1].startsWith('u') && f[1] !== 'uint' ? D.getUint8(o + f[0]) : D.getFloat32(o + f[0], true);
      },
      C0 = 0.28209479;
    get = i => {
      const o = end + i * at,
        sg = 1 / (1 + Math.exp(-rd(o, 'opacity', 10)));
      return {
        p: [rd(o, 'x'), rd(o, 'y'), rd(o, 'z')],
        s: [Math.exp(rd(o, 'scale_0', -4)), Math.exp(rd(o, 'scale_1', -4)), Math.exp(rd(o, 'scale_2', -4))],
        q: [rd(o, 'rot_1', 0), rd(o, 'rot_2', 0), rd(o, 'rot_3', 0), rd(o, 'rot_0', 1)],
        c: F.f_dc_0
          ? [0.5 + C0 * rd(o, 'f_dc_0'), 0.5 + C0 * rd(o, 'f_dc_1'), 0.5 + C0 * rd(o, 'f_dc_2'), sg]
          : [rd(o, 'red', 255) / 255, rd(o, 'green', 255) / 255, rd(o, 'blue', 255) / 255, sg],
      };
    };
  } else {
    n = Math.floor(b.length / 32);
    get = i => {
      const o = i * 32;
      return {
        p: [D.getFloat32(o, true), D.getFloat32(o + 4, true), D.getFloat32(o + 8, true)],
        s: [D.getFloat32(o + 12, true), D.getFloat32(o + 16, true), D.getFloat32(o + 20, true)],
        c: [b[o + 24] / 255, b[o + 25] / 255, b[o + 26] / 255, b[o + 27] / 255],
        q: [(b[o + 29] - 128) / 128, (b[o + 30] - 128) / 128, (b[o + 31] - 128) / 128, (b[o + 28] - 128) / 128],
      };
    };
  }
  const d = new Uint32Array(n * 8),
    f = new Float32Array(d.buffer),
    lo = [1e30, 1e30, 1e30],
    hi = [-1e30, -1e30, -1e30];
  for (let i = 0; i < n; i++) {
    const g = get(i),
      k = i * 8,
      [x, y, z, w] = quat.normalize(g.q),
      M = [
        1 - 2 * (y * y + z * z),
        2 * (x * y - z * w),
        2 * (x * z + y * w),
        2 * (x * y + z * w),
        1 - 2 * (x * x + z * z),
        2 * (y * z - x * w),
        2 * (x * z - y * w),
        2 * (y * z + x * w),
        1 - 2 * (x * x + y * y),
      ],
      s2 = g.s.map(v => v * v),
      V = (a, c) => M[a * 3] * M[c * 3] * s2[0] + M[a * 3 + 1] * M[c * 3 + 1] * s2[1] + M[a * 3 + 2] * M[c * 3 + 2] * s2[2];
    f[k] = g.p[0];
    f[k + 1] = g.p[1];
    f[k + 2] = g.p[2];
    for (let a = 0; a < 3; a++) {
      lo[a] = Math.min(lo[a], g.p[a]);
      hi[a] = Math.max(hi[a], g.p[a]);
    }
    d[k + 3] = pack8(g.c.map(v => clamp(v)));
    d[k + 4] = splatHalf(V(0, 0)) | (splatHalf(V(0, 1)) << 16);
    d[k + 5] = splatHalf(V(0, 2)) | (splatHalf(V(1, 1)) << 16);
    d[k + 6] = splatHalf(V(1, 2)) | (splatHalf(V(2, 2)) << 16);
  }
  return { n, data: d, lo, hi };
}
class Splats {
  // a scanned place or thing, made of soft dots
  constructor(app, S, o) {
    this.app = app;
    this.n = S.n;
    this.lo = S.lo;
    this.hi = S.hi;
    this.data =
      S.data.length % 8192
        ? (() => {
            const d = new Uint32Array(Math.ceil(S.data.length / 8192) * 8192);
            d.set(S.data);
            return d;
          })()
        : S.data;
    const C = app.world.core;
    this.P = new Nums(C, 'f32', S.n * 8, new Float32Array(S.data.buffer));
    this.O = new Nums(C, 'u32', S.n + 1);
    this.room = new Nums(C, 'u32', 65536 + S.n + 4);
    this.order = this.O.v.subarray(0, S.n);
    for (let i = 0; i < S.n; i++) this.O.v[i] = i;
    this.show = Math.round(S.n * (o.show ?? 1));
    this.on = true;
    this.sorted = 1;
    this.matrix = new Float32Array(16);
    this.t = app.empty(o);
    if (o.height) this.t.scale = o.height / Math.max(1e-3, S.hi[1] - S.lo[1]);
    this.was = [0, 0, 0];
    app.world.splats.push(this);
    app.extras.add(this);
    this.tick();
  }
  tick() {
    const t = this.t,
      W = this.app.world,
      f = W.xf,
      k = t.k,
      s = f[k + 3],
      q = f[k + 7] > 1.5 ? [0, Math.sin(f[k + 5] / 2), 0, Math.cos(f[k + 5] / 2)] : [f[k + 4], f[k + 5], f[k + 6], f[k + 7]],
      X = quat.rotate(q, [s, 0, 0]),
      Y = quat.rotate(q, [0, s, 0]),
      Z = quat.rotate(q, [0, 0, s]);
    this.matrix.set([...X, 0, ...Y, 0, ...Z, 0, f[k], f[k + 1], f[k + 2], 1]);
    const c = W.camera,
      F = norm([c.target[0] - c.eye[0], c.target[1] - c.eye[1], c.target[2] - c.eye[2]]),
      d = [dot(X, F), dot(Y, F), dot(Z, F)].map(v => v / (s * s || 1)),
      l = Math.hypot(...d) || 1,
      n = d.map(v => v / l);
    if (dot(n, this.was) > 0.9996 && this.app.frames % 60) return;
    this.was = n;
    const C = W.core;
    if (C) {
      C.x.sort_far(this.P.at, 8, this.n, n[0], n[1], n[2], this.O.at, this.room.at);
      this.order = this.O.v.subarray(0, this.n);
    } else {
      const p = this.P.v,
        z = i => p[i * 8] * n[0] + p[i * 8 + 1] * n[1] + p[i * 8 + 2] * n[2];
      this.order.sort((a, b) => z(b) - z(a));
    }
    this.sorted++;
    this.app.wake();
  }
  remove() {
    const l = this.app.world.splats,
      i = l.indexOf(this);
    if (i >= 0) l.splice(i, 1);
    this.app.extras.delete(this);
    this.t.remove();
    for (const k of ['P', 'O', 'room']) this[k].free();
  }
}
for (const k of ['x', 'y', 'z', 'scale', 'turnX', 'turnY', 'turnZ', 'world', 'q'])
  Object.defineProperty(Splats.prototype, k, {
    get() {
      return this.t[k];
    },
    set(v) {
      this.t[k] = v;
    },
  });

export const looks = {
  // Light that bounces off walls and floors. Works out in the background; await app.bounce().ready to have it finished before you start.
  // { box: [[x, y, z], [x, y, z]] the space to light, step: metres between points, power, rays, live: false to never update, now: true to finish at once, skip: [things] }
  bounce(o = {}) {
    this.lit?.remove();
    this.lit = null;
    if (o === false) return null;
    if (!this.world.core) {
      console.warn('Tachyon: bounced light needs WebAssembly, which this page does not allow.');
      return null;
    }
    this.frames || this.renderer.frame(this.world, this.canvas.width, this.canvas.height);
    const b = (this.lit = new Bounced(this, o));
    this.extras.add(b);
    const done = new Promise(r => {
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
        b.key = '';
      },
      remove: () => b.remove(),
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
    const s = arr(o.size ?? 200),
      w = s[0],
      d = s[1] ?? w,
      V = {
        h: o.waves ?? 0.25,
        l: (o.long ?? 9) / 6.283,
        s: o.speed ?? 1,
        c: o.clear ?? 5,
        f: o.foam ?? 0.5,
        r: o.ripples ?? 0.5,
        m: 0,
        e: 0,
      },
      n = o.detail || clamp(Math.round(Math.max(w, d) / Math.max(V.l * 1.2, 0.4)), 2, 160),
      mesh = Object.assign(this.mesh(shapes.ground(1, V.h > 0.002 ? n : 1, () => 0)), { auto: true }),
      mat = this.world.addMaterial({ color: o.color || '#0b4a63', water: true, rough: o.rough ?? 0.04, sides: 2, values: V }),
      t = this.add([{ mesh, mat }], { shadow: false, ...o, size: [w, 1, d], color: undefined }),
      app = this;
    t.kind = 'water';
    mat.auto = true;
    t.set = p => {
      for (const [k, i] of [
        ['waves', 'h'],
        ['speed', 's'],
        ['clear', 'c'],
        ['foam', 'f'],
        ['ripples', 'r'],
      ])
        if (p[k] !== undefined) V[i] = p[k];
      if (p.long !== undefined) V.l = p.long / 6.283;
      if (p.color) mat.color = p.color;
      mat.set({ values: V });
      return t;
    };
    t.heightAt = (x, z) => t.world[1] + swell(x, z, app.time, [V.h, V.l, V.s])[0];
    t.slopeAt = (x, z) => {
      const [, a, b] = swell(x, z, app.time, [V.h, V.l, V.s]);
      return norm([-a, 1, -b]);
    };
    // things that float: with a body they get pushed up, without one they just ride the waves
    t.float = (thing, q = {}) => {
      const F = {
        tick(dt) {
          if (thing.gone || t.gone) return app.extras.delete(F);
          const p = thing.world;
          if (q.inside && !q.inside(p)) return;
          const y = t.heightAt(p[0], p[2]) + (q.up ?? 0),
            N = t.slopeAt(p[0], p[2]);
          if (thing.b && thing.b.type === 'dynamic') {
            const deep = clamp((y - p[1]) / (q.deep ?? 0.5) + 0.5, 0, 1.6),
              v = thing.velocity,
              m = thing.b.mass,
              g = -app.physics.gravity[1];
            if (deep > 0 && dt) {
              const k = Math.min(1, dt * 60);
              thing.push(-v.x * 0.9 * deep * m * dt, (g * 2 * deep - v.y * 3 * deep) * m * dt, -v.z * 0.9 * deep * m * dt);
              const up = quat.rotate(thing.q, [0, 1, 0]),
                c = cross(up, N),
                a = thing.b.spinning;
              thing.b.spinning = [0, 1, 2].map(i => a[i] * (1 - 0.04 * k) + c[i] * dt * 6 * deep);
            }
          } else {
            thing.y = y;
            const yaw = q.yaw?.() ?? F.yaw ?? (F.yaw = thing.turnY || 0),
              tilt = quat.from(N, q.steady ?? 0.7);
            thing.q = quat.mul(tilt, quat.axis([0, 1, 0], yaw));
          }
        },
      };
      app.extras.add(F);
      return { stop: () => app.extras.delete(F) };
    };
    if (o.mirror) {
      const e = (mat.eye = new Eye(this, { quality: o.quality || 0.5, every: o.every || 1 }));
      e.plane = () => ({ n: [0, 1, 0], d: -t.world[1] });
      e.tick();
      V.m = 1;
      mat.set({ values: V });
      t.eye = e;
    }
    return t;
  },
  // A flat mirror, or a shiny floor (floor: true). { size: [wide, high], strength, tint, quality }
  mirror(o = {}) {
    const s = arr(o.size ?? [2, 3]),
      g = o.floor ? shapes.plane() : shapes.card(),
      mesh = Object.assign(this.mesh(g), { auto: true }),
      mat = this.world.addMaterial({
        color: o.tint || o.color || '#fff',
        water: true,
        rough: 0.05,
        values: { h: -1, l: o.strength ?? (o.floor ? 0.55 : 0.95), s: o.floor ? 0.75 : 0, c: o.tint ? 0.8 : 0, f: 0, r: 0, m: 1, e: 0 },
      }),
      t = this.add([{ mesh, mat }], {
        shadow: false,
        ...o,
        color: undefined,
        size: o.floor ? [s[0], 1, s[1] ?? s[0]] : [s[0], s[1] ?? s[0], 1],
      }),
      e = (mat.eye = new Eye(this, { quality: o.quality || 0.6, every: o.every || 1 }));
    mat.auto = true;
    e.plane = () => {
      const n = o.floor ? quat.rotate(t.q, [0, 1, 0]) : quat.rotate(t.q, [0, 0, 1]),
        p = t.world;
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
        line: linear(o.color || '#ffffff'),
      },
    });
  },
  // A field of grass that sways and bends away from whoever walks through it.
  // { on: a ground or any thing, at, size, count, tall, colors: [dark, light], where: (x, z, y, normal) => true or false, bend: [things], wind }
  grass(o = {}) {
    const s = arr(o.size ?? 30),
      w = s[0],
      d = s[1] ?? w,
      at = o.at ? spotOf(o.at) : [0, 0, 0],
      tall = o.tall ?? 0.45,
      spread = o.spread ?? 0.7,
      blades = o.blades || 14,
      n = o.count ? Math.ceil(o.count / blades) : Math.min(12000, Math.ceil(((w * d) / (spread * spread)) * (o.thick ?? 1.2))),
      spots = [],
      on = o.on,
      W = this.world,
      c = arr(o.colors || meadow(on)).map(v => color(v)),
      hits = on && !on.height && new Set(on.items || []);
    for (let i = 0, tries = 0; i < n && tries < n * 4; tries++) {
      const x = at[0] + (R() - 0.5) * w,
        z = at[2] + (R() - 0.5) * d;
      let y = at[1],
        N = [0, 1, 0];
      if (on?.height) {
        const b = on.world;
        y = b[1] + on.height(x - b[0], z - b[2]);
        const e = 0.2;
        N = norm([
          (on.height(x - b[0] - e, z - b[2]) - on.height(x - b[0] + e, z - b[2])) / (2 * e),
          1,
          (on.height(x - b[0], z - b[2] - e) - on.height(x - b[0], z - b[2] + e)) / (2 * e),
        ]);
      } else if (hits) {
        const h = W.raycast([x, at[1] + 200, z], [0, -1, 0], 1000, (_, k) => hits.has(k));
        if (!h) continue;
        y = h.point[1];
        N = h.normal;
      }
      if (N[1] < (o.steep ?? 0.7) || (o.where && !o.where(x, z, y, N))) continue;
      spots.push([x, y, z, N]);
      i++;
    }
    const V = {
        pace: 0.9 * (o.speed ?? 1),
        lean: tall * 0.75 * (o.wind ?? 1),
        tall,
        wide: o.reach ?? 0.8,
        ax: 1e6,
        az: 1e6,
        bx: 1e6,
        bz: 1e6,
      },
      mat = W.addMaterial({ color: '#fff', rough: 0.8, leaf: 0.8, shape: bladeShape, values: V, wet: 0.5 }),
      meshes = [1, 2, 3].map(k => Object.assign(this.mesh(clump(blades, tall, o.wide ?? 0.05, spread, k)), { auto: true }));
    mat.auto = true;
    const g = this.many(
        meshes,
        spots.length,
        (b, i) => {
          const [x, y, z, N] = spots[i],
            q = quat.mul(quat.from(N, 1), quat.axis([0, 1, 0], R() * 6.283));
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
        { material: mat, shadow: false },
      ),
      app = this,
      bend = arr(o.bend);
    g.blades = spots.length * blades;
    if (bend.length) {
      const T = {
        tick() {
          if (g.gone) return app.extras.delete(T);
          const [a, b] = bend.map(t => (t && !t.gone ? spotOf(t) : null));
          V.ax = a ? a[0] : 1e6;
          V.az = a ? a[2] : 1e6;
          V.bx = b ? b[0] : 1e6;
          V.bz = b ? b[2] : 1e6;
          mat.sync();
        },
      };
      app.extras.add(T);
    }
    const rm = g.remove.bind(g);
    g.remove = () => {
      g.gone = true;
      rm();
    };
    return g;
  },
  // 'rain', 'storm', 'snow' or 'clear'. Rain makes things wet and shiny, with puddles. { power, sound: false, wet }
  weather(kind = 'clear', o = {}) {
    this.sky_?.remove();
    this.sky_ = null;
    const W = this.world,
      app = this,
      k = o.power ?? 1,
      rain = kind === 'rain' || kind === 'storm',
      snow = kind === 'snow',
      S = { goal: rain ? (o.wet ?? clamp(0.55 + k * 0.35)) : 0, bolt: 0, next: 3 + R() * 5, light: W.env.light, back: W.env.background };
    const over = {
      get world() {
        const c = W.camera,
          f = norm([c.target[0] - c.eye[0], 0, c.target[2] - c.eye[2]]);
        return [c.eye[0] + f[0] * 9, c.eye[1] + (snow ? 6 : 9), c.eye[2] + f[2] * 9];
      },
    };
    if (rain || snow)
      S.drops = this.emitter(
        snow
          ? {
              count: 1,
              life: [5, 8],
              speed: [0.6, 1.4],
              size: [0.07, 0.07],
              gravity: 0.1,
              drag: 0.3,
              color: ['#ffffff', '#ffffffdd'],
              kind: 'dot',
              radius: 14,
              down: true,
              spread: 0.4,
            }
          : 'rain',
        over,
        { rate: (snow ? 160 : 620) * k },
      );
    if (rain && o.sound !== false && !o.quiet) S.noise = this.sound.hiss({ volume: 0.16 * k, low: 900 });
    S.tick = dt => {
      W.wet += clamp(S.goal - W.wet, -dt * 0.06, dt * 0.1);
      if (rain && dt) {
        S.t = (S.t || 0) + dt * 26 * k;
        while (S.t > 1) {
          S.t--;
          const p = over.world,
            x = p[0] + (R() - 0.5) * 18,
            z = p[2] + (R() - 0.5) * 18,
            h = W.raycast([x, p[1] + 20, z], [0, -1, 0], 80);
          if (h)
            app.burst({ count: 1, life: [0.2, 0.3], speed: [0, 0], size: [0.02, 0.22], color: ['#dcecf8aa', '#dcecf800'], kind: 'ring' }, [
              h.point[0],
              h.point[1] + 0.03,
              h.point[2],
            ]);
        }
      }
      if (kind === 'storm') {
        S.next -= dt;
        if (S.next <= 0) {
          S.next = 5 + R() * 9;
          S.bolt = 1;
          app.after(0.5 + R() * 2, () => {
            if (o.sound !== false)
              app.sound.make({ wave: 'noise', from: 160, to: 30, time: 2.6, volume: 0.8 }).play({ rate: 0.6 + R() * 0.4 });
          });
        }
        if (S.bolt > 0) {
          S.bolt = Math.max(0, S.bolt - dt * 3.2);
          const f = S.bolt > 0.75 || (S.bolt < 0.5 && S.bolt > 0.3) ? S.bolt : 0;
          W.env.light = S.light * (1 + f * 2.4);
          W.env.background = S.back * (1 + f * 2);
        }
      }
      if (!rain && !snow && W.wet <= 0) app.extras.delete(S);
    };
    S.remove = () => {
      S.drops?.remove();
      S.noise?.stop();
      W.env.light = S.light;
      W.env.background = S.back;
      app.extras.delete(S);
    };
    this.extras.add(S);
    this.sky_ = S;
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
    const W = this.world,
      app = this,
      pts = [],
      c0 = color(o.color || '#8fe3ff'),
      c1 = color(o.end || o.color || '#8fe3ff'),
      time = o.time ?? 0.5,
      wide = o.width ?? 0.12,
      T = {
        on: true,
        tick() {
          if (T.on && !thing.gone) {
            let p = spotOf(thing);
            if (o.at) {
              const v = quat.rotate(thing.q, o.at);
              p = [p[0] + v[0], p[1] + v[1], p[2] + v[2]];
            }
            const l = pts[0];
            if (!l || Math.hypot(p[0] - l.p[0], p[1] - l.p[1], p[2] - l.p[2]) > (o.step ?? 0.06)) pts.unshift({ p: [...p], t: app.time });
            else l.t = app.time;
          } else if (!pts.length && thing.gone) app.extras.delete(T);
          while (pts.length && app.time - pts[pts.length - 1].t > time) pts.pop();
          const C = W.camera,
            f = norm([C.target[0] - C.eye[0], C.target[1] - C.eye[1], C.target[2] - C.eye[2]]),
            H = app.height / (2 * Math.tan((C.fov * Math.PI) / 360));
          for (let i = 0; i < pts.length - 1; i++) {
            const a = pts[i],
              b = pts[i + 1],
              k = clamp((app.time - a.t) / time),
              z = (a.p[0] - C.eye[0]) * f[0] + (a.p[1] - C.eye[1]) * f[1] + (a.p[2] - C.eye[2]) * f[2];
            if (z < 0.2) continue;
            const w = (wide * (1 - k) * H) / z;
            if (w > 0.3) W.line(a.p, b.p, pack8([lerp(c0[0], c1[0], k), lerp(c0[1], c1[1], k), lerp(c0[2], c1[2], k), c0[3] * (1 - k)]), w);
          }
          if (pts.length) app.wake();
        },
        clear() {
          pts.length = 0;
        },
        remove() {
          app.extras.delete(T);
        },
      };
    this.extras.add(T);
    return T;
  },
  // A flat mark on a surface: bullet holes, footprints, blob shadows. hit: what app.raycast gives, or { point, normal }. { map, color, size, time, turn }
  mark(hit, o = {}) {
    const N = hit.normal || [0, 1, 0],
      p = hit.point || spotOf(hit),
      M = (this.marks ||= []),
      q = quat.mul(quat.from(N, 1), quat.axis([0, 1, 0], o.turn ?? R() * 6.283)),
      s = arr(o.size ?? 0.3),
      t = this.plane({
        map: o.map || this.dot,
        color: o.color || '#101014',
        see: true,
        rough: o.rough ?? 0.9,
        unlit: o.unlit,
        shadow: false,
        size: [s[0], 1, s[1] ?? s[0]],
        at: [p[0] + N[0] * 0.012, p[1] + N[1] * 0.012, p[2] + N[2] * 0.012],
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
    const S =
      src?.data && src.n
        ? src
        : parseSplats(
            typeof src === 'string'
              ? await fetch(src).then(r => {
                  if (!r.ok) throw new Error(`Tachyon: could not load ${src} (${r.status}).`);
                  return r.arrayBuffer();
                })
              : src,
          );
    return new Splats(this, S, o);
  },
};
