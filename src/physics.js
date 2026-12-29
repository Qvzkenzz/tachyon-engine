// Physics, by Rapier (Apache 2.0): a Rust engine compiled to WebAssembly. This file connects it to things in the scene.
import { quat, clamp } from './math.js';
import { Thing } from './thing.js';

const STEP = 1 / 60,
  V = (x, y, z) => ({ x, y, z });
export async function loadPhysics(app, o = {}) {
  const flat = !!o.flat,
    name = flat ? 'rapier2d' : 'rapier3d',
    tries = [].concat(
      o.url || [new URL(`./${name}.js`, app.base).href, `https://cdn.jsdelivr.net/npm/@dimforge/${name}-compat@0.21.0/dist/rapier.mjs`],
    );
  let R, err;
  for (const u of tries)
    try {
      R = await import(u);
      break;
    } catch (e) {
      err = e;
    }
  if (!R) throw new Error(`Tachyon: physics could not load. Put ${name}.js next to the engine. (${err?.message})`);
  R = R.World ? R : R.default;
  await R.init({}).catch(() => R.init());
  return new Physics(app, R, flat, o);
}
export class Physics {
  constructor(app, R, flat, o) {
    this.app = app;
    this.R = R;
    this.flat = flat;
    this.unit = flat ? o.unit || 50 : 1;
    const g = o.gravity ?? (flat ? 20 : -14),
      G = Array.isArray(g) ? g : [0, g, 0];
    this.world = new R.World(flat ? { x: G[0], y: G[1] } : V(...G));
    this.world.timestep = STEP;
    this.events = new R.EventQueue(true);
    this.of = new Map();
    this.bodies = new Set();
    this.acc = 0;
    this.walkers = new Set();
    this.cars = new Set();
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
    this.world.gravity = this.flat ? { x: a[0], y: a[1] } : V(...a);
    for (const b of this.bodies) b.rb.wakeUp();
  }
  // o: 'fixed' | 'moving' | true | { type, shape, mass, bounce, friction, drag, spinDrag, gravity, sensor, fast, upright, lock, group, hits }
  add(t, o = true) {
    if (typeof o === 'string') o = { type: o };
    else if (o === true) o = {};
    const R = this.R,
      type = o.type || 'dynamic',
      D = R.RigidBodyDesc,
      d = type === 'fixed' ? D.fixed() : type === 'moving' ? D.kinematicPositionBased() : D.dynamic(),
      U = this.unit;
    t.b?.remove();
    if (t.up) t.detach();
    if (this.flat) d.setTranslation(t.x / U, t.y / U).setRotation(t.angle || 0);
    else {
      const q = t.q;
      d.setTranslation(t.x, t.y, t.z).setRotation({ x: q[0], y: q[1], z: q[2], w: q[3] });
    }
    d.setLinearDamping(o.drag || 0)
      .setAngularDamping(o.spinDrag ?? (this.flat ? 0 : 0.05))
      .setGravityScale(o.gravity ?? 1)
      .setCcdEnabled(!!o.fast);
    if (o.upright) this.flat ? d.lockRotations() : d.enabledRotations(false, o.upright !== 'fully', false);
    if (o.lock && !this.flat) d.enabledTranslations(!o.lock.includes('x'), !o.lock.includes('y'), !o.lock.includes('z'));
    if (o.flat && !this.flat)
      d.enabledTranslations(!o.lock?.includes('x'), !o.lock?.includes('y'), false).enabledRotations(false, false, !o.upright);
    const rb = this.world.createRigidBody(d),
      b = new Body(this, t, rb, type, o);
    for (const c of [].concat(this.shape(t, o, type))) {
      if (!c) continue;
      c.setFriction(o.friction ?? 0.7)
        .setRestitution(o.bounce ?? 0)
        .setSensor(!!o.sensor)
        .setActiveEvents(R.ActiveEvents.COLLISION_EVENTS);
      if (o.bounce > 0.3) c.setRestitutionCombineRule(R.CoefficientCombineRule.Max);
      if (o.group !== undefined || o.hits !== undefined)
        c.setCollisionGroups(
          (((1 << (o.group ?? 0)) << 16) | (o.hits === undefined ? 0xffff : [].concat(o.hits).reduce((a, g) => a | (1 << g), 0))) >>> 0,
        );
      if (o.mass && type === 'dynamic') c.setMass(o.mass);
      if (type !== 'dynamic' || o.sensor) c.setActiveCollisionTypes(R.ActiveCollisionTypes.ALL);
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
    const R = this.R,
      B = b.t,
      iq = quat.inverse(B.q),
      w = t.world,
      W = B.world,
      f = t.W.xf,
      k = t.k,
      Q = f[k + 7] > 1.5 ? [0, Math.sin(f[k + 5] / 2), 0, Math.cos(f[k + 5] / 2)] : [f[k + 4], f[k + 5], f[k + 6], f[k + 7]],
      p = quat.rotate(iq, [w[0] - W[0], w[1] - W[1], w[2] - W[2]]),
      q = quat.mul(iq, Q),
      was = t.l,
      scale = f[k + 3];
    t.l = null;
    let list;
    try {
      list = [].concat(this.shape(t, o, b.type));
    } finally {
      t.l = was;
    }
    for (const c of list) {
      if (!c) continue;
      const d = quat.rotate(q, [c.translation.x, c.translation.y, c.translation.z]),
        r = quat.mul(q, [c.rotation.x, c.rotation.y, c.rotation.z, c.rotation.w]);
      c.setTranslation(p[0] + d[0], p[1] + d[1], p[2] + d[2])
        .setRotation({ x: r[0], y: r[1], z: r[2], w: r[3] })
        .setFriction(o.friction ?? 0.7)
        .setRestitution(o.bounce ?? 0)
        .setSensor(!!o.sensor)
        .setActiveEvents(R.ActiveEvents.COLLISION_EVENTS);
      if (o.mass && b.type === 'dynamic') c.setMass(o.mass);
      if (b.type !== 'dynamic' || o.sensor) c.setActiveCollisionTypes(R.ActiveCollisionTypes.ALL);
      const col = this.world.createCollider(c, b.rb);
      this.of.set(
        col.handle,
        as
          ? {
              t: as,
              get pre() {
                return b.pre;
              },
              cols: b.cols,
              rb: b.rb,
              type: b.type,
              o,
            }
          : b,
      );
      b.cols.push(col);
    }
    return b;
  }
  shape(t, o, type) {
    const R = this.R,
      C = R.ColliderDesc,
      U = this.unit;
    if (this.flat) {
      const v = t.v,
        s = (v.scale || 1) / U,
        w = ((o.w || v.w || t.bounds[0]) * s) / 2,
        h = ((o.h || v.h || t.bounds[1]) * s) / 2,
        k = o.shape || (v.radius && v.radius >= Math.min(v.w, v.h) / 2 - 0.5 && Math.abs(v.w - v.h) < 1 ? 'circle' : 'box');
      return k === 'circle' || k === 'sphere'
        ? C.ball(o.radius ? o.radius / U : Math.min(w, h))
        : k === 'capsule'
          ? C.capsule(Math.max(0.01, h - w), w)
          : Array.isArray(k)
            ? C.convexHull(Float32Array.from(k, x => x * s))
            : v.radius
              ? C.roundCuboid(Math.max(0.01, w - v.radius * s), Math.max(0.01, h - v.radius * s), v.radius * s)
              : C.cuboid(w, h);
    }
    const s = t.scale,
      z = t.size.map(v => Math.abs(v) * s),
      k = o.shape || t.kind || (t.items.length ? 'model' : 'none'),
      big = Math.max(z[0], z[2]);
    if (o.size && k !== 'model') {
      const q = Array.isArray(o.size) ? o.size : [o.size, o.size, o.size];
      z[0] = q[0];
      z[1] = q[1];
      z[2] = q[2];
    }
    switch (k) {
      case 'none':
        return [];
      case 'box':
        return t.round
          ? C.roundCuboid(...z.map(v => Math.max(0.005, v / 2 - t.round * Math.min(...z))), t.round * Math.min(...z))
          : C.cuboid(z[0] / 2, z[1] / 2, z[2] / 2);
      case 'sphere':
        return C.ball(o.radius || Math.max(...z) / 2);
      case 'cylinder':
        return C.cylinder(z[1] / 2, big / 2);
      case 'cone':
        return C.cone(z[1] / 2, big / 2);
      case 'capsule': {
        const r = o.radius || big / 2,
          h = o.height || z[1] * (t.tall || 1);
        return C.capsule(Math.max(0.01, h / 2 - r), r).setTranslation(0, o.up || 0, 0);
      }
      case 'plane':
        return C.cuboid(z[0] / 2, 0.05, z[2] / 2).setTranslation(0, -0.05, 0);
      default: {
        // from the real corners: exact for fixed things, a tight wrap for moving ones
        const W = this.app.world,
          out = [];
        if (k === 'fit' || t.anim) {
          const m = t.model,
            L = m ? m.lo : W.itemMesh[t.items[0]].lo,
            H = m ? m.hi : W.itemMesh[t.items[0]].hi;
          return C.cuboid(...[0, 1, 2].map(i => Math.max(0.01, ((H[i] - L[i]) / 2) * z[i]))).setTranslation(
            ...[0, 1, 2].map(i => ((H[i] + L[i]) / 2) * z[i]),
          );
        }
        const P = [],
          I = [];
        for (const i of t.items) {
          const m = W.itemMesh[i],
            l = m.lods[0],
            b = P.length / 3;
          for (let v = 0; v < m.p.length; v += 3) P.push(m.p[v] * z[0], m.p[v + 1] * z[1], m.p[v + 2] * z[2]);
          for (let v = 0; v < l.count; v++) I.push(m.i[l.first + v] + b);
        }
        const F = Float32Array.from(P),
          Q = Uint32Array.from(I);
        if (type === 'fixed' || (type === 'moving' && k !== 'hull')) return C.trimesh(F, Q, R.TriMeshFlags?.FIX_INTERNAL_EDGES);
        if (k === 'pieces' && C.convexDecomposition) return C.convexDecomposition(F, Q);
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
    for (const b of this.bodies) if (b.type === 'dynamic' || b.type === 'moving') b.show(a);
  }
  step() {
    for (const b of this.bodies) if (b.moved) b.follow();
    for (const f of this.app.fixedCalls) f(STEP);
    for (const c of this.cars) c.step();
    for (const w of this.walkers) w.step(STEP);
    this.world.step(this.events);
    this.time += STEP;
    for (const b of this.bodies) if (b.type !== 'fixed') b.save();
    this.events.drainCollisionEvents((h1, h2, on) => {
      const a = this.of.get(h1),
        b = this.of.get(h2);
      if (!a || !b) return;
      const x = a.pre,
        y = b.pre,
        speed = Math.hypot((x.x || 0) - (y.x || 0), (x.y || 0) - (y.y || 0), (x.z || 0) - (y.z || 0)) * this.unit,
        name = on ? 'hit' : 'leave';
      if (!a.t.gone) (a.t.fire?.(name, b.t, speed), a.t.events?.[name]);
      if (!b.t.gone) b.t.fire?.(name, a.t, speed);
    });
  }
  ray(from, dir, max = 100, ignore) {
    const R = this.R,
      U = this.unit,
      l = Math.hypot(dir[0], dir[1], dir[2] || 0) || 1,
      D = dir.map(v => v / l),
      r = this.flat ? new R.Ray({ x: from[0] / U, y: from[1] / U }, { x: D[0], y: D[1] }) : new R.Ray(V(...from), V(...D)),
      h = this.world.castRayAndGetNormal(r, max / U, true, undefined, undefined, undefined, ignore?.b?.rb);
    if (!h) return null;
    const d = (h.timeOfImpact ?? h.toi) * U;
    return {
      thing: this.of.get(h.collider.handle)?.t,
      distance: d,
      point: from.map((v, i) => v + D[i] * d),
      normal: [h.normal.x, h.normal.y, h.normal.z || 0],
    };
  }
  near(p, radius) {
    const out = new Set(),
      R = this.R,
      U = this.unit;
    this.world.intersectionsWithShape(
      this.flat ? { x: p[0] / U, y: p[1] / U } : V(...p),
      this.flat ? 0 : { x: 0, y: 0, z: 0, w: 1 },
      new R.Ball(radius / U),
      c => {
        const b = this.of.get(c.handle);
        if (b) out.add(b.t);
        return true;
      },
    );
    return [...out];
  }
  blast(p, radius, power) {
    for (const t of this.near(p, radius)) {
      if (t.b.type !== 'dynamic') continue;
      const d = [t.x - p[0], t.y - p[1], (t.z || 0) - (p[2] || 0)],
        l = Math.hypot(...d) || 1,
        k = power * (1 - Math.min(l / radius, 1));
      t.b.push((d[0] / l) * k, (d[1] / l) * k + k * (this.flat ? -0.3 : 0.3), (d[2] / l) * k);
    }
  }
  join(a, b, o = {}) {
    // type: ball, hinge, fixed, slide, rope, spring. at: the meeting point in the world
    const J = this.R.JointData,
      U = this.unit,
      f = this.flat,
      p = o.at || (f ? [a.x, a.y] : a.world),
      loc = t => {
        if (f) {
          const c = Math.cos(-t.angle),
            s = Math.sin(-t.angle),
            x = (p[0] - t.x) / U,
            y = (p[1] - t.y) / U;
          return { x: x * c - y * s, y: x * s + y * c };
        }
        return V(...quat.rotate(quat.inverse(t.q), [p[0] - t.x, p[1] - t.y, p[2] - t.z]));
      },
      A = loc(a),
      B = loc(b),
      w = o.axis || [0, 1, 0],
      ax = f ? null : V(...quat.rotate(quat.inverse(a.q), w)),
      rel = f ? null : quat.mul(quat.inverse(b.q), a.q),
      k = o.type || 'ball',
      id = V(0, 0, 0);
    let d;
    if (k === 'fixed')
      d = f ? J.fixed(A, 0, B, a.angle - b.angle) : J.fixed(A, { ...id, w: 1 }, B, { x: rel[0], y: rel[1], z: rel[2], w: rel[3] });
    else if (k === 'hinge') d = f ? J.revolute(A, B) : J.revolute(A, B, ax);
    else if (k === 'slide') d = f ? J.prismatic(A, B, { x: w[0], y: w[1] }) : J.prismatic(A, B, ax);
    else if (k === 'rope') d = J.rope((o.length ?? 1) / U, A, B);
    else if (k === 'spring')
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
      remove: () => this.world.removeImpulseJoint(j, true),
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
}
class Body {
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
    const { a, c, rb } = this,
      p = rb.translation(),
      r = rb.rotation();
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
    if (this.type === 'dynamic') {
      this.pre = this.now || this.pre;
      this.now = rb.linvel();
    }
  }
  show(k) {
    // blend between the last two steps so motion is smooth at any frame rate
    const { a, c, t, P } = this;
    if (this.rb.isSleeping() && this.still > 2) return;
    this.still = this.rb.isSleeping() ? this.still + 1 : 0;
    if (this.walks ? t.gone || (this.moved && this.far()) : this.moved || t.gone) return;
    if (this.walks && !P.flat) {
      const f = t.W.xf,
        i = t.k;
      for (let e = 0; e < 3; e++) f[i + e] = a[e] + (c[e] - a[e]) * k;
      this.here();
      t.W.touch(t.e);
      return;
    }
    if (P.flat) {
      const U = P.unit,
        v = t.v;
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
    const f = t.W.xf,
      i = t.k,
      s = a[3] * c[3] + a[4] * c[4] + a[5] * c[5] + a[6] * c[6] < 0 ? -1 : 1;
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
    return P.flat
      ? Math.abs(t.v.x - at[0]) + Math.abs(t.v.y - at[1]) > 0.05
      : (f => Math.abs(f[t.k] - at[0]) + Math.abs(f[t.k + 1] - at[1]) + Math.abs(f[t.k + 2] - at[2]) > 1e-3)(t.W.xf);
  }
  here() {
    const { t, at, P } = this;
    if (P.flat) {
      at[0] = t.v.x;
      at[1] = t.v.y;
    } else for (let e = 0; e < 3; e++) at[e] = t.W.xf[t.k + e];
  }
  follow() {
    // the scene moved the thing: tell physics
    const { t, rb, P } = this,
      U = P.unit;
    this.moved = false;
    if (this.walks) {
      if (this.far()) {
        const c = rb.translation(),
          n = P.flat ? { x: t.v.x / U, y: t.v.y / U } : V(t.x, t.y, t.z);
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
        const q = t.q;
        rb.setNextKinematicRotation({ x: q[0], y: q[1], z: q[2], w: q[3] });
      }
      return;
    }
    const p = P.flat ? { x: t.v.x / U, y: t.v.y / U } : V(t.x, t.y, t.z),
      q = P.flat ? t.v.angle : (q => ({ x: q[0], y: q[1], z: q[2], w: q[3] }))(t.q);
    if (this.type === 'moving') {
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
    return this.P.flat ? { x: x / U, y: y / U } : V(x, y, z);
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
    this.rb.setLinvel(this.P.flat ? { x: l.x, y: -v / this.P.unit } : V(l.x, v, l.z), true);
  }
  spin(x = 0, y = 0, z = 0) {
    this.rb.applyTorqueImpulse(this.P.flat ? x : V(x, y, z), true);
  }
  get velocity() {
    const l = this.rb.linvel(),
      U = this.P.unit;
    return { x: l.x * U, y: l.y * U, z: (l.z || 0) * U };
  }
  set velocity(v) {
    this.rb.setLinvel(this.v3(v.x, v.y, v.z || 0), true);
  }
  get spinning() {
    const a = this.rb.angvel();
    return typeof a === 'number' ? a : [a.x, a.y, a.z];
  }
  set spinning(a) {
    this.rb.setAngvel(this.P.flat ? a : V(...a), true);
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
}
// A person: walks, climbs steps, slides down steep slopes, jumps. Set .move = [x, z] each frame (metres a second).
class Walker {
  constructor(P, t, o) {
    this.P = P;
    this.t = t;
    const R = P.R,
      U = P.unit;
    Object.assign(this, {
      move: [0, 0],
      vy: 0,
      grounded: false,
      gravity: o.gravity ?? (P.flat ? 1500 : 24),
      jumpSpeed: o.jump ?? (P.flat ? 620 : 8.5),
      coyote: 0,
      wants: 0,
      push: o.push ?? true,
    });
    if (!t.b) P.add(t, { type: 'moving', shape: 'capsule', upright: true, ...o.body });
    t.b.walks = this;
    t.b.at = new Float64Array(3);
    t.b.here();
    this.on = null;
    this.c = P.world.createCharacterController((o.skin ?? (P.flat ? 1 : 0.03)) / U);
    this.c.setUp(P.flat ? { x: 0, y: -1 } : V(0, 1, 0));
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
    const { P, t, c } = this,
      U = P.unit;
    if (t.gone) {
      P.walkers.delete(this);
      return;
    }
    this.coyote = this.grounded ? 0.1 : this.coyote - dt;
    this.wants -= dt;
    if (this.wants > 0 && this.coyote > 0) {
      this.vy = this.jv;
      this.wants = this.coyote = 0;
      this.t.fire?.('jump');
    }
    this.vy -= this.gravity * dt;
    if (this.grounded && this.vy < 0) this.vy = P.flat ? -30 : -1;
    const m = this.move,
      d = P.flat ? { x: (m[0] * dt) / U, y: (-this.vy * dt) / U } : V(m[0] * dt, this.vy * dt, m[1] * dt),
      rb = t.b.rb;
    c.computeColliderMovement(t.b.cols[0], d, P.R.QueryFilterFlags.EXCLUDE_SENSORS, undefined, q => q.parent()?.handle !== rb.handle);
    const r = c.computedMovement(),
      was = this.grounded;
    this.grounded = c.computedGrounded();
    if (was && !this.grounded && this.vy <= 0) this.stick(r);
    const p = rb.translation(),
      k = this.under(p, r);
    if (this.grounded && !was && this.vy < (P.flat ? -120 : -3)) t.fire?.('land', -this.vy);
    if (this.vy > 0 && Math.abs(r.y) < Math.abs(d.y) * 0.3) this.vy = 0;
    if (this.grounded && this.vy < 0) this.vy = 0;
    rb.setNextKinematicTranslation(
      P.flat ? { x: p.x + r.x + k[0], y: p.y + r.y + k[1] } : V(p.x + r.x + k[0], p.y + r.y + k[1], p.z + r.z + k[2]),
    );
    this.going = [(r.x / dt) * U, r.z / dt || 0];
  }
  stick(r) {
    // walking down a slope or stairs: stay on the ground instead of falling off every step
    const { P, t } = this,
      col = t.b.cols[0],
      q = col.translation(),
      h = P.world.castShape(
        P.flat ? { x: q.x + r.x, y: q.y + r.y } : V(q.x + r.x, q.y + r.y, q.z + r.z),
        col.rotation(),
        P.flat ? { x: 0, y: 1 } : V(0, -1, 0),
        col.shape,
        this.skin,
        (P.flat ? 8 : 0.3) / P.unit,
        false,
        P.R.QueryFilterFlags.EXCLUDE_SENSORS,
        undefined,
        undefined,
        t.b.rb,
      );
    if (!h || h.time_of_impact <= 0) return;
    const n = h.normal1,
      up = P.flat ? -n.y : n.y;
    if (Math.abs(up) < this.steep) return;
    r.y += (P.flat ? 1 : -1) * h.time_of_impact;
    this.grounded = true;
  }
  // What is under the feet? Two jobs: keep exactly on top of it, because the physics library slowly sinks a body that
  // starts a hair too low, and ride along with lifts and moving platforms.
  under(p, r) {
    const { P, t } = this,
      F = P.flat,
      col = t.b.cols[0],
      R = col.radius?.();
    if (this.vy > 0 || !(R > 0)) {
      this.on = null;
      return NO;
    }
    const q = col.translation(),
      h = col.halfHeight?.() ?? 0,
      hit = P.world.castRayAndGetNormal(
        new P.R.Ray(F ? { x: q.x + r.x, y: q.y + r.y } : V(q.x + r.x, q.y + r.y, q.z + r.z), F ? { x: 0, y: 1 } : V(0, -1, 0)),
        h + R + (F ? 12 / P.unit : 0.3),
        true,
        P.R.QueryFilterFlags.EXCLUDE_SENSORS,
        undefined,
        undefined,
        t.b.rb,
      ),
      up = hit && Math.abs(hit.normal.y);
    this.on = null;
    if (!hit || up < this.steep) return NO;
    const gap = hit.timeOfImpact - h - (R + this.skin) / up,
      low = this.skin * 0.15;
    if (gap < low) {
      this.grounded = true;
      if (gap < -low) r.y += (F ? -1 : 1) * Math.min(-gap, (0.1 / P.unit) * (F ? 100 : 1));
    }
    const g = hit.collider.parent();
    if (!this.grounded || !g?.isKinematic()) return NO;
    this.on = g;
    const a = g.translation(),
      b = g.nextTranslation();
    if (F) return [b.x - a.x, b.y - a.y, 0];
    const w = g.rotation(),
      n = g.nextRotation(),
      o = [p.x - a.x, p.y - a.y, p.z - a.z],
      e =
        Math.abs(w.x * n.x + w.y * n.y + w.z * n.z + w.w * n.w) > 0.9999999
          ? o
          : quat.rotate(quat.mul([n.x, n.y, n.z, n.w], quat.inverse([w.x, w.y, w.z, w.w])), o);
    return [b.x - a.x + e[0] - o[0], b.y - a.y + e[1] - o[1], b.z - a.z + e[2] - o[2]];
  }
  remove() {
    this.P.walkers.delete(this);
    if (this.t.b) this.t.b.walks = null;
    this.P.world.removeCharacterController(this.c);
  }
}
const NO = [0, 0, 0];
// A car: a body on springs. drive(throttle -1..1, steer -1..1, brake 0..1)
class Car {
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
      ...o,
    });
    if (!t.b) P.add(t, { mass: o.mass ?? 1000, friction: 0.3, spinDrag: 0.6, ...o.body });
    const c = (this.c = P.world.createVehicleController(t.b.rb)),
      s = t.size.map(v => v * t.scale),
      r = o.radius ?? 0.35,
      w =
        o.wheels ||
        [
          [-1, 1],
          [1, 1],
          [-1, -1],
          [1, -1],
        ].map(([x, z]) => [x * s[0] * 0.46, -s[1] * 0.35, z * s[2] * 0.33]);
    this.r = r;
    this.w = w;
    w.forEach((p, i) => {
      c.addWheel(V(...p), V(0, -1, 0), V(-1, 0, 0), o.spring ?? 0.3, r);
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
  show(
    make = () => {
      const A = this.P.app,
        r = this.r,
        w = A.empty(),
        t = Math.PI / 2;
      w.add(A.cylinder({ size: [r * 2, r * 0.72, r * 2], turnZ: t, color: '#17191c', rough: 0.9 }));
      w.add(A.cylinder({ size: [r * 1.15, r * 0.76, r * 1.15], turnZ: t, color: '#dfe5ea', metal: 1, rough: 0.3 }));
      return w;
    },
  ) {
    this.shown = this.w.map((p, i) => {
      const m = make(i, p);
      this.t.add(m);
      return m;
    });
    return this;
  } // wheels you can see
  step() {
    const { c, w, t } = this;
    if (t.gone) {
      this.P.cars.delete(this);
      return;
    }
    const m = t.b.mass,
      v = this.speed,
      fade = Math.max(0, 1 - Math.abs(v) / this.top),
      F = ((this.throttle * this.power * m * STEP * 60) / w.length) * 0.28 * (Math.sign(this.throttle) !== Math.sign(v) ? 1.4 : fade),
      limit = this.turn / (1 + Math.abs(v) * 0.045);
    this.st += (this.steer * limit - this.st) * 0.18;
    w.forEach((p, i) => {
      const front = p[2] > 0;
      c.setWheelEngineForce(i, F);
      c.setWheelSteering(i, front ? -this.st : 0);
      c.setWheelBrake(
        i,
        this.brake * this.brakes * m * 0.02 + (!front ? this.hand * m * 0.03 : 0) + (this.throttle || Math.abs(v) > 1.5 ? 0 : m * 0.004),
      );
      c.setWheelFrictionSlip(i, this.grip * (!front && this.hand ? 0.45 : 1));
    });
    c.updateVehicle(STEP, undefined, undefined, q => q.parent()?.handle !== t.b.rb.handle && !q.isSensor());
    this.shown.forEach((s, i) => {
      const l = c.wheelSuspensionLength(i) ?? 0.3;
      s.l[0] = w[i][0];
      s.l[1] = w[i][1] - l;
      s.l[2] = w[i][2];
      s.q = quat.mul(quat.axis([0, 1, 0], w[i][2] > 0 ? -this.st : 0), quat.axis([1, 0, 0], c.wheelRotation(i) || 0));
    });
  }
  get speed() {
    const v = this.t.b.velocity,
      f = this.t.forward;
    return v.x * f[0] + v.y * f[1] + v.z * f[2];
  }
  get grounded() {
    return this.w.some((_, i) => this.c.wheelIsInContact(i));
  }
  get sliding() {
    const v = this.t.b.velocity,
      r = this.t.right;
    return Math.abs(v.x * r[0] + v.y * r[1] + v.z * r[2]);
  }
}
