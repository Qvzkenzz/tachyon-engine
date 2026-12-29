// Finding a way round things, and crowds of thousands that chase, spread out and don't walk through each other.
import { Nums } from './core.js';
import { Tree } from './rays.js';
import { Thing } from './thing.js';
import { gather } from './looks.js';
import { clamp } from './math.js';

const spot = t => (Array.isArray(t) ? (t.length > 2 ? t : [t[0], 0, t[1]]) : t.world || t.point || [t.x, t.y, t.z || 0]);

// Where can you walk? Made from the solid things in the scene as they are now. { cell, tall, radius, climb, slope, box, skip, only }
export class Ways {
  constructor(app, o = {}) {
    this.app = app;
    this.o = o;
    this.C = app.world.core;
    this.build();
  }
  build() {
    const C = this.C,
      o = this.o,
      g = gather(this.app, { big: 1e9, ...o, simple: false, floors: true }),
      B = o.box,
      lo = B ? B[0] : g.lo,
      hi = B ? B[1] : g.hi,
      r = o.radius ?? 0.4;
    let cell = o.cell || clamp(r * 1.1, 0.2, 1);
    const most = o.most || 160000;
    while (((hi[0] - lo[0]) / cell) * ((hi[2] - lo[2]) / cell) > most) cell *= 1.15;
    const nx = (this.nx = Math.max(1, Math.ceil((hi[0] - lo[0]) / cell))),
      nz = (this.nz = Math.max(1, Math.ceil((hi[2] - lo[2]) / cell))),
      N = (this.total = nx * nz * 4);
    this.cell = cell;
    this.lo = [...lo];
    this.empty();
    const tree = new Tree(C, g.tri, g.info),
      H = (k, t, n) => (this.mem[k] = new Nums(C, t, n)).at;
    this.mem = {};
    this.S = new Nums(C, 'f32', 24);
    const at = [
      H('h', 'f32', N),
      H('link', 'u32', N),
      H('edge', 'u8', N),
      H('cost', 'f32', N * 2),
      H('from', 'i32', N),
      H('heap', 'i32', N + 8),
      0,
      H('flow', 'f32', N),
    ];
    H('out', 'f32', 3 * 1024);
    const f = this.S.v,
      i = new Int32Array(C.memory.buffer, this.S.at, 24);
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
    if (!this.open) console.warn('Tachyon: no floor to walk on was found. Is there a ground, and is it flat enough?');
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
    return [this.lo[0] + ((c % this.nx) + 0.5) * this.cell, this.mem.h.v[id], this.lo[2] + (Math.floor(c / this.nx) + 0.5) * this.cell];
  }
  // corners to walk to, or null. If there is no way all the way, you get the nearest it can get, with .near = true
  path(from, to) {
    const a = this.square(from),
      b = this.square(to, 24),
      n = this.C.x.nav_path(this.S.at, a, b, this.mem.out.at, 1024);
    if (!n) return null;
    const o = this.mem.out.v,
      l = [];
    for (let i = 1; i < Math.abs(n); i++) l.push([o[i * 3], o[i * 3 + 1], o[i * 3 + 2]]);
    const T = spot(to),
      e = l[l.length - 1];
    if (n > 0 && e && Math.hypot(e[0] - T[0], e[2] - T[2]) < this.cell * 1.5) l[l.length - 1] = [T[0], e[1], T[2]];
    if (!l.length) l.push([T[0], this.spotOf(b)[1], T[2]]);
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
    const main = s => this.mem.link.v[s] & 0x40000000,
      from = p ? this.square(p) : -1,
      pick = !p || (from >= 0 && main(from));
    for (let i = 0; i < 60; i++) {
      const c = p ? spot(p) : [this.lo[0] + this.nx * this.cell * Math.random(), 0, this.lo[2] + this.nz * this.cell * Math.random()],
        a = Math.random() * 6.283,
        r = p ? Math.sqrt(Math.random()) * radius : 0,
        s = this.square([c[0] + Math.cos(a) * r, c[1], c[2] + Math.sin(a) * r], 3);
      if (s < 0) continue;
      if (!pick || main(s)) return this.spotOf(s);
      any ??= s;
    }
    return any === null ? null : this.spotOf(any);
  }
  flow(goals, max = 1e6) {
    const l = goals.map(g => this.square(g, 16)).filter(v => v >= 0);
    if (!l.length) return false;
    const b = (this.mem.goals ||= new Nums(this.C, 'i32', 64));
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
}

// One thing that walks somewhere by itself.
class Walk {
  constructor(app, t, to, o) {
    Object.assign(this, { app, t, o, speed: o.speed ?? t.walkSpeed ?? 3, wait: 0, path: null });
    this.promise = new Promise(r => {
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
    const p = spot(this.to),
      W = this.app.ways;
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
    if (!this.path || (this.wait <= 0 && Math.hypot(goal[0] - this.was[0], goal[2] - this.was[2]) > 0.4)) this.find();
    const w = t.world,
      d0 = Math.hypot(goal[0] - w[0], goal[2] - w[2]),
      moving = !Array.isArray(this.to);
    if (d0 < (o.near ?? (moving ? 1.2 : 0.15)) || !this.path.length) {
      if (!moving || o.once) return this.end(!this.path.near || d0 < 0.5);
      this.go(0, 0, dt);
      this.face(goal, dt);
      return;
    }
    let p = this.path[0],
      dx = p[0] - w[0],
      dz = p[2] - w[2],
      d = Math.hypot(dx, dz);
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
    this.go((dx / d) * this.speed, (dz / d) * this.speed, dt);
    this.face(p, dt);
  }
  go(vx, vz, dt) {
    const t = this.t,
      o = this.o;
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
      const s = Math.hypot(vx, vz),
        n = s < 0.1 ? 'idle' : s > 3.6 ? 'run' : 'walk',
        has = t.clips.find(c => c.toLowerCase().includes(n)) || (n === 'run' ? t.clips.find(c => /walk/i.test(c)) : null);
      if (has) t.play(has, { fade: 0.18 });
    }
  }
  face(p, dt) {
    const t = this.t;
    if (this.o.turn === false) return;
    const w = t.world,
      want = Math.atan2(p[0] - w[0], p[2] - w[2]);
    let d = want - t.turnY;
    d -= Math.round(d / 6.2831853) * 6.2831853;
    t.turnY += d * Math.min(1, dt * 10);
  }
  end(ok) {
    if (this.t.walk === this) this.t.walk = null;
    this.app.extras.delete(this);
    if (!this.t.gone) this.go(0, 0, 0);
    this.done(ok);
    if (ok) this.t.fire('arrive');
  }
}
// thing.goTo(place or thing, { speed, near }) walks there, round walls if app.nav() was called. Gives a promise: true when it got there.
Thing.prototype.goTo = function (to, o = {}) {
  if (this.walk) {
    if (to && !Array.isArray(to) && this.walk.to === to) return this.walk.promise;
    this.walk.end(false);
  }
  if (!to) return Promise.resolve(false);
  const w = (this.walk = new Walk(this.app, this, to, o));
  this.app.extras.add(w);
  return w.promise;
};
Thing.prototype.stopWalking = function () {
  this.walk?.end(false);
  return this;
};

// ---------- crowds ----------
export class Horde {
  constructor(app, g, n, flat, o, start) {
    const C = (this.C = app.world.core);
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
      ways: null,
    });
    const G = n > 3000 ? 128 : n > 600 ? 64 : 32;
    this.A = new Nums(C, 'f32', n * 12);
    this.S = new Nums(C, 'f32', 16);
    this.grid = new Nums(C, 'i32', G * G);
    this.next = new Nums(C, 'i32', n);
    this.list = new Nums(C, 'i32', n);
    this.G = G;
    this.lift = o.lift ?? 0;
    let big = this.radius;
    for (let i = 0; i < n; i++) {
      const s = start[i],
        k = i * 12,
        a = this.A.v;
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
  walkOn(ways) {
    this.ways = ways;
    this.wv = ways?.version;
    const I = new Int32Array(this.C.memory.buffer, this.A.at, this.n * 12),
      a = this.A.v;
    for (let i = 0; i < this.n; i++) I[i * 12 + 10] = ways ? this.C.x.nav_find(ways.S.at, a[i * 12], a[i * 12 + 1], a[i * 12 + 2], 12) : -1;
    this.flowAt = -1;
    return this;
  }
  // everyone heads for this thing or place. Several at once: whoever is nearest
  chase(...to) {
    this.target = to.flat().length && typeof to[0] !== 'number' ? to.filter(Boolean) : null;
    this.flowAt = -1;
    const a = this.A.v;
    for (let i = 0; i < this.n; i++) if (a[i * 12 + 11]) a[i * 12 + 11] = this.target ? (this.target.length > 1 ? 2 : 1) : 3;
    return this;
  }
  // send one of them somewhere, or make it stand still
  send(i, to) {
    const a = this.A.v,
      k = i * 12;
    if (!a[k + 11]) return this;
    if (!to) {
      a[k + 11] = 3;
      return this;
    }
    const p = spot(to);
    a[k + 8] = p[0];
    a[k + 9] = this.flat ? (to.y ?? to[1]) : p[2];
    a[k + 11] = 2;
    return this;
  }
  tick(dt) {
    if (!dt) return;
    const C = this.C,
      S = this.S,
      W = this.app.world,
      t = this.target,
      f = S.v,
      flat = this.flat;
    let ax = 0,
      az = 0;
    if (this.ways && (!this.ways.S || this.wv !== this.ways.version)) this.walkOn(this.ways.S ? this.ways : null);
    const at = q => (flat ? (Array.isArray(q) ? q : [q.x, q.y]) : ((q = spot(q)), [q[0], q[2]]));
    if (t) {
      const p = at(t[0]);
      ax = p[0];
      az = p[1];
      if (t.length > 1) {
        const P = t.filter(q => !q.gone).map(at),
          a = this.A.v;
        for (let i = this.app.frames % 6; i < this.n; i += 6) {
          const k = i * 12;
          if (a[k + 11] !== 2) continue;
          let b = 1e30,
            m = P[0];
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
    const I = new Int32Array(C.memory.buffer, S.at, 16);
    I[0] = this.A.at;
    I[1] = this.n;
    I[2] = flat ? this.g.N.xf.at : W.N.xf.at + this.g.first * 32;
    I[3] = flat ? 4 : 8;
    I[4] = flat ? (this.o.turn === false ? 2 : 1) : 0;
    I[5] = this.ways?.S && (!t || t.length === 1) ? this.ways.S.at : 0;
    S.v[6] = this.o.push ?? 0.5;
    S.v[7] = this.o.turnSpeed ?? 9;
    S.v[8] = this.reach;
    I[9] = this.grid.at;
    I[10] = this.next.at;
    I[11] = this.G;
    S.v[12] = ax;
    S.v[13] = az;
    S.v[14] = this.cell;
    this.there = C.x.crowd(S.at, Math.min(dt, 0.05));
    if (flat) this.g.dirty = true;
    else {
      if (this.lift) {
        const x = W.xf,
          b = this.g.first8;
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
  } // 'reach': one of them got to its target (every frame it is there), 'kill'
  near(p, r) {
    const q = this.flat ? (Array.isArray(p) ? p : [p.x, p.y]) : ((p = spot(p)), [p[0], p[2]]),
      n = this.C.x.crowd_near(this.S.at, q[0], q[1], r, this.list.at, this.n);
    return Array.from(this.list.v.subarray(0, n));
  }
  at(i) {
    const a = this.A.v,
      k = i * 12;
    return this.flat ? [a[k], a[k + 2]] : [a[k], a[k + 1] + this.lift, a[k + 2]];
  }
  // throw everyone near a point away from it
  blast(p, r, power) {
    const q = this.flat
        ? Array.isArray(p)
          ? p
          : [p.x, p.y]
        : (() => {
            const s = spot(p);
            return [s[0], s[2]];
          })(),
      l = this.near(p, r),
      a = this.A.v;
    for (const i of l) {
      const k = i * 12,
        dx = a[k] - q[0],
        dz = a[k + 2] - q[1],
        d = Math.hypot(dx, dz) || 1,
        f = power * (1 - Math.min(1, d / r) * 0.7);
      a[k + 4] += (dx / d) * f;
      a[k + 5] += (dz / d) * f;
    }
    return l;
  }
  hide(i, on) {
    if (this.flat) {
      const x = this.g.xf,
        k = i * 4;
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
    const a = this.A.v,
      I = new Int32Array(a.buffer, a.byteOffset, a.length);
    let i = this.free ?? 0,
      n = 0;
    while (n < this.n && a[i * 12 + 11]) {
      i = (i + 1) % this.n;
      n++;
    }
    if (n >= this.n) return -1;
    this.free = (i + 1) % this.n;
    const k = i * 12,
      q = this.flat ? (Array.isArray(p) ? [p[0], 0, p[1]] : [p.x, 0, p.y]) : spot(p);
    a[k] = q[0];
    a[k + 1] = q[1];
    a[k + 2] = q[2];
    a[k + 4] = a[k + 5] = 0;
    a[k + 11] = this.target ? (this.target.length > 1 ? 2 : 1) : 3;
    I[k + 10] = this.ways?.S ? this.C.x.nav_find(this.ways.S.at, q[0], q[1], q[2], 12) : -1;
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
    for (const k of ['A', 'S', 'grid', 'next', 'list']) this[k].free();
    this.g.remove();
  }
}

export const ways = {
  // Work out where can be walked. Call it once the level is built, and app.nav().update() after walls change.
  nav(o) {
    if (this.ways && !o) return this.ways;
    if (!this.world.core) throw new Error('Tachyon: path-finding needs WebAssembly, which this page does not allow.');
    this.ways?.remove();
    return (this.ways = new Ways(this, o));
  },
  // app.horde('capsule' or a mesh, model or picture, how many, (s, i) => { s.x, s.z, s.speed... }, { speed, radius, near, ...looks })
  horde(what, n, init, o = {}) {
    if (!this.world.core) throw new Error('Tachyon: hordes need WebAssembly, which this page does not allow.');
    const flat =
        what &&
        ((typeof HTMLImageElement !== 'undefined' && what instanceof HTMLImageElement) ||
          (typeof ImageBitmap !== 'undefined' && what instanceof ImageBitmap) ||
          what.getContext ||
          what.bitmap),
      start = [],
      keep = f => (s, i) => {
        f?.(s, i);
        start.push({ x: s.x || 0, y: s.y || 0, z: s.z || 0, turnY: s.turnY, angle: s.angle, speed: s.speed, radius: s.radius, off: s.off });
        delete s.speed;
        delete s.radius;
        delete s.off;
      };
    const { speed, radius, near, nav, push, turnSpeed, lift, far, ...look } = o,
      g = flat ? this.sprites(n, what, keep(init), look) : this.many(what, n, keep(init), look);
    return new Horde(this, g, n, !!flat, o, start);
  },
};
