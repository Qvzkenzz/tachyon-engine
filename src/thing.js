// Handles for things in the 3D world. Each is a thin view onto the flat arrays, so reading and writing x, y, z is cheap.
import { quat, color, pack8, norm } from './math.js';
import { Motion } from './fn.js';

export class Thing {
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
    this.name = '';
  }
  // position (relative to the parent, if it has one)
  get x() {
    return this.l ? this.l[0] : this.W.xf[this.k];
  }
  set x(v) {
    this.l ? (this.l[0] = v) : ((this.W.xf[this.k] = v), this.W.touch(this.e));
    if (this.b) this.b.moved = true;
  }
  get y() {
    return this.l ? this.l[1] : this.W.xf[this.k + 1];
  }
  set y(v) {
    this.l ? (this.l[1] = v) : ((this.W.xf[this.k + 1] = v), this.W.touch(this.e));
    if (this.b) this.b.moved = true;
  }
  get z() {
    return this.l ? this.l[2] : this.W.xf[this.k + 2];
  }
  set z(v) {
    this.l ? (this.l[2] = v) : ((this.W.xf[this.k + 2] = v), this.W.touch(this.e));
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
    this.l ? (this.l[3] = v) : ((this.W.xf[this.k + 3] = v), this.W.touch(this.e));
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
    const f = this.W.xf,
      k = this.k;
    return [f[k], f[k + 1], f[k + 2]];
  } // position in the world, whatever the parent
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
    const r = (this._r ||= quat.toEuler(this.q));
    r[1] = v;
    if (this.l !== null || r[0] !== 0 || r[2] !== 0) return this.wr();
    const a = this.W.xf,
      k = this.k;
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
    return (this._r ||= quat.toEuler(this.q));
  } // so that r is free for you to use
  wr() {
    const r = this._r,
      a = this.l || this.W.xf,
      k = this.l ? 4 : this.k + 4;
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
    const a = this.l || this.W.xf,
      k = this.l ? 4 : this.k + 4;
    return a[k + 3] > 1.5 ? [0, Math.sin(a[k + 1] / 2), 0, Math.cos(a[k + 1] / 2)] : [a[k], a[k + 1], a[k + 2], a[k + 3]];
  }
  set q(q) {
    const a = this.l || this.W.xf,
      k = this.l ? 4 : this.k + 4;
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
    const p = Array.isArray(t) ? t : t.world || [t.x, t.y ?? this.y, t.z],
      w = this.world,
      d = [p[0] - w[0], flat ? 0 : p[1] - w[1], p[2] - w[2]];
    if (Math.hypot(...d) > 1e-6) {
      if (flat) {
        this._r = [0, 0, 0];
        this.turnY = Math.atan2(d[0], d[2]);
      } else this.q = quat.look(d);
    }
    return this;
  } // +z ends up pointing at the target
  get forward() {
    return quat.rotate(this.q, [0, 0, 1]);
  }
  get right() {
    return quat.rotate(this.q, [-1, 0, 0]);
  }
  move(forward = 0, right = 0, up = 0) {
    const f = this.forward,
      r = this.right;
    return this.at(
      this.x + f[0] * forward + r[0] * right,
      this.y + f[1] * forward + r[1] * right + up,
      this.z + f[2] * forward + r[2] * right,
    );
  }
  distanceTo(o) {
    const a = this.world,
      b = Array.isArray(o) ? o : o.world || [o.x, o.y, o.z];
    return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  }
  stretch([x, y, z]) {
    const B = (this._base ||= this.items.map(i => [...this.W.itF.subarray(i * 8, i * 8 + 3)]));
    this.items.forEach((i, k) => {
      this.W.itF.set([B[k][0] * x, B[k][1] * y, B[k][2] * z], i * 8);
      this.W.touchItem(i);
    });
    if (this.b) this.b.moved = true;
    return this;
  } // wider, taller, deeper than it was made
  // look
  get size() {
    const i = this.items[0] * 8,
      f = this.W.itF;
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
    return this._c || '#fff';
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
    const c = pack8(v),
      W = this.W;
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
  paint(props) {
    const { color: c, alpha: a, ...rest } = props;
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
      const f = this.W.xf,
        k = child.k;
      child.l = new Float64Array(8);
      for (let i = 0; i < 8; i++) child.l[i] = f[k + i];
    }
    child.up = this;
    (this.kids ||= new Set()).add(child);
    if (x !== undefined) child.at(x, y ?? 0, z ?? 0);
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
  } // put something in a character's hand
  settle() {
    // work out the world position from the parent's
    const f = this.W.xf,
      l = this.l,
      c = this.k;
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
    const v = quat.rotate(Q, [l[0] * s, l[1] * s, l[2] * s]),
      q = quat.mul(Q, l[7] > 1.5 ? [0, Math.sin(l[5] / 2), 0, Math.cos(l[5] / 2)] : [l[4], l[5], l[6], l[7]]);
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
      c =
        [...M.clips.values()].find(k => k.name.toLowerCase() === want) ||
        [...M.clips.values()].find(k => k.name.toLowerCase().includes(want));
      if (!c) {
        console.warn(`Tachyon: no animation "${name}". This model has ${this.clips.join(', ')}.`);
        return this;
      }
    }
    const a = this.anim,
      t = this.W.time;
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
    const a = this.anim,
      t = this.W.time;
    if (!a) return;
    a.start = t - ((t - a.start) * a.speed) / Math.max(s, 1e-4);
    a.speed = s;
    this.W.animDirty = true;
  }
  get speed() {
    return this.anim?.speed ?? 1;
  }
  bone(name) {
    // where a bone is right now, in the world
    const M = this.model,
      S = M?.skin,
      w = this.world,
      f = this.W.xf,
      sc = f[this.k + 3],
      Q =
        this.up || f[this.k + 7] <= 1.5
          ? [f[this.k + 4], f[this.k + 5], f[this.k + 6], f[this.k + 7]]
          : [0, Math.sin(f[this.k + 5] / 2), 0, Math.cos(f[this.k + 5] / 2)];
    if (!S) return { x: w[0], y: w[1], z: w[2], q: Q, scale: sc };
    let j = S.names.indexOf(name);
    if (j < 0) j = S.names.findIndex(n => n.toLowerCase().includes(String(name).toLowerCase()));
    if (j < 0) {
      if (!(S.told ||= new Set()).has(name)) {
        S.told.add(name);
        console.warn(`Tachyon: no bone "${name}". Bones: ${S.names.slice(0, 60).join(', ')}`);
      }
      j = 0;
    }
    const a = this.anim,
      c = a.clip,
      C = this.W.clips,
      J = a.joints * 12,
      last = Math.max(c.frames - 1, 1);
    let fr = (this.W.time - a.start) * c.fps * a.speed;
    fr = a.loop ? fr - Math.floor(fr / last) * last : Math.max(0, Math.min(fr, c.frames - 1));
    const k = Math.floor(fr),
      i = c.at * 4 + k * J + j * 12,
      e = c.at * 4 + Math.min(k + 1, c.frames - 1) * J + j * 12,
      t = fr - k,
      m = new Float64Array(12);
    for (let n = 0; n < 12; n++) m[n] = C[i + n] + (C[e + n] - C[i + n]) * t;
    const B = S.bind[j],
      r = [0, 1, 2].map(y =>
        [0, 1, 2, 3].map(x => m[y * 4] * B[x] + m[y * 4 + 1] * B[4 + x] + m[y * 4 + 2] * B[8 + x] + (x === 3 ? m[y * 4 + 3] : 0)),
      ),
      ax = [0, 1, 2].map(x => [r[0][x], r[1][x], r[2][x]]),
      l = ax.map(v => Math.hypot(...v) || 1),
      q = quat.fromAxes(...ax.map((v, n) => v.map(z => z / l[n]))),
      p = quat.rotate(Q, [r[0][3] * sc, r[1][3] * sc, r[2][3] * sc]);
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
    const A = this.app,
      W = this.W;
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
}
const diff = m => {
  const o = {};
  for (const k in m.v) o[k] = m.v[k];
  return o;
};

// Many copies at once. update(fn) moves them all on the graphics chip.
export class Group {
  constructor(app, n, parts, init, o = {}) {
    const W = (this.W = app.world);
    this.app = app;
    this.n = n;
    W.ents = Math.ceil(W.ents / 64) * 64;
    this.first = W.entities(Math.ceil(n / 64) * 64);
    this.itemSets = parts.map(p => W.itemsFor(this.first, n, p.mesh, p.mat, 0xffffffff, o.shadow === false ? 1 : 3));
    this.extra = {};
    const s = {},
      base = {};
    this.first8 = this.first * 8;
    for (let i = 0; i < n; i++) {
      for (const k in s) if (!(k in this.extra)) delete s[k];
      s.x = s.y = s.z = s.turnX = s.turnY = s.turnZ = 0;
      s.scale = 1;
      s.size = null;
      s.color = null;
      s.alpha = 1;
      s.i = i;
      s.n = n;
      init?.(s, i);
      const f = W.xf,
        k = this.first8 + i * 8;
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
        const c = color(s.color),
          v = pack8([c[0], c[1], c[2], c[3] * s.alpha]);
        for (const a of this.itemSets) W.it[(a + i) * 8 + 6] = v;
      }
      if (s.size) {
        const z = Array.isArray(s.size) ? s.size : [s.size, s.size, s.size];
        for (const a of this.itemSets) W.itF.set(z, (a + i) * 8);
      }
      for (const p in s)
        if (!/^(x|y|z|scale|size|color|alpha|i|n)$/.test(p) && typeof s[p] === 'number' && (!/^turn/.test(p) || s[p]))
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
      on: o.on,
    });
    if (this.extra.turnY || this.extra.turnX || this.extra.turnZ) {
      const t = (this.motion.turn = new Float32Array(this.n * 3));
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
  } // numbers your update function reads as its 4th argument
  stop() {
    if (this.motion) {
      this.W.fns.splice(this.W.fns.indexOf(this.motion), 1);
      this.motion.free();
      this.motion = null;
    }
    return this;
  }
  each(fn) {
    const W = this.W,
      me = this,
      o = {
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
          const f = W.xf,
            k = o.k;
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
        k: 0,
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
}

export class Light {
  constructor(app, o) {
    this.app = app;
    Object.assign(this, {
      type: o.dir || o.angle || o.at ? 'spot' : 'point',
      x: 0,
      y: 3,
      z: 0,
      _col: '#fff',
      power: 10,
      radius: 12,
      angle: 0.6,
      soft: 0.4,
      dir: [0, -1, 0],
      shadow: false,
      on: true,
      up: null,
      off: [0, 0, 0],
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
    this.type = 'spot';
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
    const f = t.W.xf,
      k = t.k,
      Q = f[k + 7] > 1.5 ? [0, Math.sin(f[k + 5] / 2), 0, Math.cos(f[k + 5] / 2)] : [f[k + 4], f[k + 5], f[k + 6], f[k + 7]],
      p = quat.rotate(Q, this.off);
    this.x = f[k] + p[0];
    this.y = f[k + 1] + p[1];
    this.z = f[k + 2] + p[2];
    if (this.type === 'spot') this.dir = quat.rotate(Q, this.dir0);
  }
  remove() {
    const l = this.app.world.lights,
      i = l.indexOf(this);
    if (i >= 0) l.splice(i, 1);
  }
}
