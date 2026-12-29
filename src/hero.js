// People: a ready-made character, a ready-made player, looking at things, talking, reaching, faces and ragdolls.
import { Model } from './gltf.js';
import { shapes } from './shapes.js';
import { Thing } from './thing.js';
import { quat, clamp, lerp, norm, cross, dot, linear, smoothstep } from './math.js';
import { BLEND, WATER } from './world.js';

const S = Math.sin,
  spot = t => (Array.isArray(t) ? t : t.world || t.point || [t.x, t.y, t.z]),
  arc = (a, b) => {
    const A = norm(a),
      B = norm(b),
      d = dot(A, B);
    if (d > 0.99999) return [0, 0, 0, 1];
    if (d < -0.9999) return quat.axis(Math.abs(A[0]) < 0.9 ? cross(A, [1, 0, 0]) : cross(A, [0, 1, 0]), Math.PI);
    const c = cross(A, B);
    return quat.normalize([c[0], c[1], c[2], 1 + d]);
  };

// ---------- a person, built from soft shapes ----------
const BONES = [
  ['hips', -1, 0, 0.88, 0],
  ['spine', 0, 0, 1, 0],
  ['chest', 1, 0, 1.18, 0],
  ['head', 2, 0, 1.45, 0],
  ['arm left', 2, 0.235, 1.37, 0],
  ['forearm left', 4, 0.235, 1.13, 0],
  ['hand left', 5, 0.235, 0.9, 0],
  ['arm right', 2, -0.235, 1.37, 0],
  ['forearm right', 7, -0.235, 1.13, 0],
  ['hand right', 8, -0.235, 0.9, 0],
  ['leg left', 0, 0.1, 0.86, 0],
  ['shin left', 10, 0.1, 0.47, 0],
  ['foot left', 11, 0.1, 0.09, 0],
  ['leg right', 0, -0.1, 0.86, 0],
  ['shin right', 13, -0.1, 0.47, 0],
  ['foot right', 14, -0.1, 0.09, 0],
  ['mouth', 3, 0, 1.555, 0.17],
  ['eyes', 3, 0, 1.66, 0.17],
];
const N = Object.fromEntries(BONES.map((b, i) => [b[0], i]));
// how each move turns the bones: [forward, sideways twist, lean] in radians, and where the hips go
const walk = (p, a, b, c, lean, bob) => {
  const s = S(p * 6.2832),
    k = q => Math.max(0, S(p * 6.2832 + q));
  return {
    'leg left': [-s * a, 0, 0],
    'leg right': [s * a, 0, 0],
    'shin left': [k(2.2) * b + 0.08, 0, 0],
    'shin right': [k(2.2 + Math.PI) * b + 0.08, 0, 0],
    'foot left': [-k(1.2) * 0.25, 0, 0],
    'foot right': [-k(1.2 + Math.PI) * 0.25, 0, 0],
    'arm left': [s * a * 0.85, 0, 0.1],
    'arm right': [-s * a * 0.85, 0, -0.1],
    'forearm left': [-c - k(Math.PI) * 0.25, 0, 0],
    'forearm right': [-c - k(0) * 0.25, 0, 0],
    spine: [lean, s * 0.1, 0],
    chest: [0, -s * 0.16, 0],
    head: [-lean * 0.7, s * 0.06, 0],
    at: [0, Math.abs(S(p * 6.2832 + 0.4)) * bob - bob * 0.6, 0],
  };
};
const MOVES = {
  idle: [
    2.6,
    p => {
      const b = S(p * 6.2832);
      return {
        spine: [b * 0.012, 0, 0],
        chest: [-b * 0.02, 0, 0],
        head: [b * 0.014, S(p * 6.2832 + 1) * 0.03, 0],
        'arm left': [0, 0, 0.12 + b * 0.015],
        'arm right': [0, 0, -0.12 - b * 0.015],
        'forearm left': [-0.16, 0, 0],
        'forearm right': [-0.16, 0, 0],
        at: [0, b * 0.004 - 0.004, 0],
      };
    },
  ],
  walk: [0.96, p => walk(p, 0.55, 0.95, 0.22, 0.04, 0.035)],
  run: [0.6, p => walk(p, 0.95, 1.65, 1.35, 0.24, 0.085)],
  jump: [
    0.45,
    p => {
      const k = smoothstep(0, 0.35, p),
        d = 1 - smoothstep(0, 0.25, p);
      return {
        'leg left': [-0.95 * k - d * 0.7, 0, 0],
        'leg right': [-0.25 * k - d * 0.7, 0, 0],
        'shin left': [1.25 * k + d * 1.3, 0, 0],
        'shin right': [0.75 * k + d * 1.3, 0, 0],
        'arm left': [-2.3 * k + d * 0.6, 0, 0.3 * k],
        'arm right': [-1.9 * k + d * 0.6, 0, -0.3 * k],
        'forearm left': [-0.35, 0, 0],
        'forearm right': [-0.35, 0, 0],
        spine: [0.1 - k * 0.15, 0, 0],
        at: [0, -d * 0.12, 0],
      };
    },
    1,
  ],
  fall: [
    0.7,
    p => {
      const w = S(p * 6.2832);
      return {
        'arm left': [-0.5 + w * 0.25, 0, 1.35 + w * 0.2],
        'arm right': [-0.5 - w * 0.25, 0, -1.35 + w * 0.2],
        'forearm left': [-0.5, 0, 0],
        'forearm right': [-0.5, 0, 0],
        'leg left': [-0.35 + w * 0.2, 0, 0.08],
        'leg right': [0.15 - w * 0.2, 0, -0.08],
        'shin left': [0.6, 0, 0],
        'shin right': [0.5, 0, 0],
        spine: [0.12, 0, 0],
      };
    },
  ],
  wave: [
    1.3,
    p => ({ ...MOVES.idle[1](p), 'arm right': [0, 0, -2.55], 'forearm right': [0, 0, -0.35 - S(p * 12.566) * 0.45], head: [0, 0, 0.08] }),
  ],
  punch: [
    0.42,
    p => {
      const k = smoothstep(0.12, 0.38, p) * (1 - smoothstep(0.5, 1, p)),
        w = 1 - smoothstep(0, 0.3, p);
      return {
        'arm right': [-1.5 * k + w * 0.5, 0, -0.15],
        'forearm right': [-1.7 * (1 - k), 0, 0],
        'arm left': [-0.7, 0, 0.2],
        'forearm left': [-1.7, 0, 0],
        chest: [0, k * 0.55 - w * 0.3, 0],
        spine: [0.08 + k * 0.12, k * 0.25, 0],
        'leg left': [-0.35, 0, 0],
        'leg right': [0.3, 0, 0],
        'shin left': [0.35, 0, 0],
        'shin right': [0.2, 0, 0],
        at: [0, -0.05, k * 0.08],
      };
    },
    1,
  ],
  dance: [
    1.1,
    p => {
      const s = S(p * 6.2832),
        d = S(p * 12.566);
      return {
        'arm left': [-1.2 + s * 0.8, 0, 0.7],
        'arm right': [-1.2 - s * 0.8, 0, -0.7],
        'forearm left': [-1.3, 0, 0],
        'forearm right': [-1.3, 0, 0],
        hips: [0, s * 0.3, s * 0.1],
        chest: [0, -s * 0.45, -s * 0.12],
        head: [d * 0.1, s * 0.2, 0],
        'leg left': [-0.2 - d * 0.15, 0, 0.1],
        'leg right': [-0.2 + d * 0.15, 0, -0.1],
        'shin left': [0.35 + d * 0.2, 0, 0],
        'shin right': [0.35 - d * 0.2, 0, 0],
        at: [s * 0.06, Math.abs(d) * -0.05, 0],
      };
    },
  ],
  cheer: [
    0.7,
    p => {
      const b = Math.abs(S(p * 6.2832));
      return {
        'arm left': [-2.9, 0, 0.25 + b * 0.2],
        'arm right': [-2.9, 0, -0.25 - b * 0.2],
        'forearm left': [-0.3, 0, 0],
        'forearm right': [-0.3, 0, 0],
        head: [-0.15, 0, 0],
        'shin left': [0.3 * (1 - b), 0, 0],
        'shin right': [0.3 * (1 - b), 0, 0],
        'leg left': [-0.15 * (1 - b), 0, 0],
        'leg right': [-0.15 * (1 - b), 0, 0],
        at: [0, b * 0.09, 0],
      };
    },
  ],
  sit: [
    3,
    p => ({
      'leg left': [-1.5, 0, 0.08],
      'leg right': [-1.5, 0, -0.08],
      'shin left': [1.5, 0, 0],
      'shin right': [1.5, 0, 0],
      'arm left': [-0.55, 0, 0.12],
      'arm right': [-0.55, 0, -0.12],
      'forearm left': [-0.7, 0, 0],
      'forearm right': [-0.7, 0, 0],
      head: [S(p * 6.2832) * 0.02, S(p * 6.2832) * 0.08, 0],
      at: [0, -0.42, 0],
    }),
  ],
  aim: [
    2.2,
    p => ({
      ...MOVES.idle[1](p),
      'arm left': [-1.35, -0.45, 0],
      'arm right': [-1.45, 0.05, 0],
      'forearm left': [-0.25, 0, 0],
      'forearm right': [-0.12, 0, 0],
      chest: [0, 0.12, 0],
      head: [0, -0.12, 0],
    }),
  ],
  hit: [
    0.35,
    p => {
      const k = S(p * 3.1416);
      return {
        spine: [-0.35 * k, 0, 0],
        head: [-0.3 * k, 0, 0],
        'arm left': [0.4 * k, 0, 0.5 * k + 0.1],
        'arm right': [0.4 * k, 0, -0.5 * k - 0.1],
        'forearm left': [-0.4, 0, 0],
        'forearm right': [-0.4, 0, 0],
        at: [0, 0, -0.06 * k],
      };
    },
    1,
  ],
  die: [
    0.9,
    p => {
      const k = smoothstep(0, 0.8, p);
      return {
        hips: [-1.5 * k, 0, 0],
        'arm left': [-0.3, 0, 0.2 + k * 1.1],
        'arm right': [-0.3, 0, -0.2 - k * 1.1],
        'leg left': [-0.25 * k, 0, 0.15 * k],
        'leg right': [0.05 * k, 0, -0.12 * k],
        'shin left': [0.6 * k, 0, 0],
        head: [0.2 * k, 0.3 * k, 0],
        at: [0, -0.76 * k * k, -0.25 * k],
      };
    },
    1,
  ],
};
export function person(app, o = {}) {
  const key = 'person' + JSON.stringify(o),
    had = app.people?.get(key);
  if (had) return had;
  const W = app.world,
    col = { skin: '#e8b48a', shirt: '#3b82f6', trousers: '#2f3b52', shoes: '#f4f4f5', hair: '#3a2417', eyes: '#20242c', ...o },
    J = BONES.length;
  const build = d => {
    // d: 2 all of it, 1 fewer corners, 0 a few boxes
    const g = { p: [], n: [], uv: [], c: [], j: [], w: [], i: [] },
      put = (bone, geo, z, at, color, tilt) => {
        const c = linear(color),
          b = g.p.length / 3,
          q = tilt && quat.euler(...tilt);
        for (let k = 0; k < geo.p.length; k += 3) {
          let v = [geo.p[k] * z[0], geo.p[k + 1] * z[1], geo.p[k + 2] * z[2]],
            m = norm([geo.n[k] / z[0], geo.n[k + 1] / z[1], geo.n[k + 2] / z[2]]);
          if (q) {
            v = quat.rotate(q, v);
            m = quat.rotate(q, m);
          }
          g.p.push(v[0] + at[0], v[1] + at[1], v[2] + at[2]);
          g.n.push(...m);
          g.uv.push(0, 0);
          g.c.push(c[0], c[1], c[2], 1);
          g.j.push(N[bone], 0, 0, 0);
          g.w.push(1, 0, 0, 0);
        }
        for (const i of geo.i) g.i.push(i + b);
      };
    const ball = d > 1 ? shapes.sphere(16, 11) : d ? shapes.sphere(8, 6) : shapes.box(0),
      soft = d > 1 ? shapes.box(0.3) : shapes.box(0),
      limb = (h, r) => (d > 1 ? shapes.sphere(12, 8) : d ? shapes.cylinder(7, 1) : shapes.box(0));
    put('hips', soft, [0.33, 0.2, 0.22], [0, 0.91, 0], col.trousers);
    put('spine', soft, [0.33, 0.24, 0.215], [0, 1.06, 0], col.shirt);
    put('chest', soft, [0.4, 0.32, 0.245], [0, 1.27, 0], col.shirt);
    if (d) put('chest', ball, [0.13, 0.16, 0.13], [0, 1.43, 0], col.skin);
    put('head', d > 1 ? shapes.box(0.42) : soft, [0.36, 0.37, 0.34], [0, 1.64, 0], col.skin);
    put('head', d > 1 ? shapes.box(0.45) : soft, [0.39, 0.2, 0.37], [0, 1.765, -0.012], col.hair);
    put('head', soft, [0.385, 0.26, 0.12], [0, 1.68, -0.135], col.hair);
    if (d) {
      put('eyes', ball, [0.05, 0.078, 0.02], [0.082, 1.655, 0.168], col.eyes);
      put('eyes', ball, [0.05, 0.078, 0.02], [-0.082, 1.655, 0.168], col.eyes);
      put('mouth', ball, [0.1, 0.026, 0.02], [0, 1.555, 0.169], '#7a2e2a');
    }
    if (d > 1) {
      put('eyes', ball, [0.017, 0.022, 0.01], [0.093, 1.674, 0.177], '#fff');
      put('eyes', ball, [0.017, 0.022, 0.01], [-0.071, 1.674, 0.177], '#fff');
      for (const s of [1, -1]) put('head', ball, [0.05, 0.09, 0.06], [s * 0.185, 1.635, 0], col.skin);
    }
    for (const [side, s] of [
      ['left', 1],
      ['right', -1],
    ]) {
      const rod = (bone, h, r, x, y, z, c) =>
        put(bone, d > 1 ? shapes.capsule(h / (r * 2)) : limb(), d > 1 ? [r * 2, r * 2, r * 2] : [r * 2, h, r * 2], [x * s, y, z], c);
      rod('arm ' + side, 0.33, 0.066, 0.235, 1.255, 0, col.shirt);
      rod('forearm ' + side, 0.29, 0.054, 0.235, 1.015, 0, col.skin);
      if (d) put('hand ' + side, ball, [0.115, 0.125, 0.115], [0.235 * s, 0.875, 0], col.skin);
      rod('leg ' + side, 0.47, 0.086, 0.1, 0.665, 0, col.trousers);
      rod('shin ' + side, 0.44, 0.07, 0.1, 0.28, 0, col.trousers);
      put('foot ' + side, soft, [0.14, 0.1, 0.27], [0.1 * s, 0.055, 0.05], col.shoes);
    }
    return g;
  };
  const g = build(2);
  g.lods = [build(1), build(0)];
  g.lodAt = [0.2, 0.06, 0];
  g.center = [0, 0.9, 0];
  g.radius = 1.45;
  g.name = 'person';
  const mesh = W.addMesh(g),
    mat = W.addMaterial({ rough: 0.7 });
  mesh.lo = [-0.35, 0, -0.25];
  mesh.hi = [0.35, 1.87, 0.25];
  const clips = new Map(),
    pose = (f, out, at) => {
      const G = [];
      for (let j = 0; j < J; j++) {
        const [name, up, x, y, z] = BONES[j],
          r = f[name] || [0, 0, 0],
          q = quat.euler(...r);
        let Q = q,
          P;
        if (up < 0) {
          const a = f.at || [0, 0, 0];
          P = [x + a[0], y + a[1], z + a[2]];
        } else {
          const u = G[up],
            b = BONES[up],
            v = quat.rotate(u.Q, [x - b[2], y - b[3], z - b[4]]);
          P = [u.P[0] + v[0], u.P[1] + v[1], u.P[2] + v[2]];
          Q = quat.mul(u.Q, q);
        }
        G[j] = { Q, P };
        const X = quat.rotate(Q, [1, 0, 0]),
          Y = quat.rotate(Q, [0, 1, 0]),
          Z = quat.rotate(Q, [0, 0, 1]),
          t = quat.rotate(Q, [x, y, z]),
          o = at + j * 12;
        for (let r2 = 0; r2 < 3; r2++) {
          out[o + r2 * 4] = X[r2];
          out[o + r2 * 4 + 1] = Y[r2];
          out[o + r2 * 4 + 2] = Z[r2];
          out[o + r2 * 4 + 3] = P[r2] - t[r2];
        }
      }
    };
  const rest = new Float32Array(J * 12);
  pose({}, rest, 0);
  clips.set('rest', { name: 'rest', at: W.addClip(rest), frames: 1, fps: 1, joints: J, duration: 0 });
  for (const n in MOVES) {
    const [time, f, once] = MOVES[n],
      frames = Math.max(8, Math.round(time * 30)) + 1,
      data = new Float32Array(frames * J * 12);
    for (let k = 0; k < frames; k++) pose(f(k / (frames - 1)), data, k * J * 12);
    clips.set(n, { name: n, at: W.addClip(data), frames, fps: (frames - 1) / time, joints: J, duration: time, once: !!once });
  }
  const m = new Model({
    parts: [{ mesh, mat }],
    clips,
    skin: {
      joints: J,
      names: BONES.map(b => b[0]),
      up: BONES.map(b => b[1]),
      bind: BONES.map(b => [1, 0, 0, b[2], 0, 1, 0, b[3], 0, 0, 1, b[4]]),
    },
    lo: [-0.35, 0, -0.25],
    hi: [0.35, 1.87, 0.25],
    name: 'person',
    world: W,
    app,
  });
  (app.people ||= new Map()).set(key, m);
  return m;
}

// ---------- changing a pose by hand, on top of an animation ----------
class Poser {
  constructor(t) {
    this.t = t;
    this.app = t.app;
    const K = (this.K = t.model.skin);
    this.J = t.anim.joints;
    this.d = new Float32Array(this.J * 12);
    this.app.extras.add(this);
    this.subs = new Map();
    K.up ||= K.names.map(() => -1);
  }
  bone(re, not) {
    const n = this.K.names;
    let i = n.findIndex(x => re.test(x) && !(not && not.test(x)));
    return i;
  }
  under(j) {
    let l = this.subs.get(j);
    if (!l) {
      const up = this.K.up,
        U = new Set([j]);
      l = [j];
      for (let go = true; go;) {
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
    const d = this.d,
      B = this.K.bind[j],
      o = j * 12;
    return [0, 1, 2].map(r => d[o + r * 4] * B[3] + d[o + r * 4 + 1] * B[7] + d[o + r * 4 + 2] * B[11] + d[o + r * 4 + 3]);
  } // where the bone is, seen from the thing
  turn(j, q, p = this.at(j)) {
    const X = quat.rotate(q, [1, 0, 0]),
      Y = quat.rotate(q, [0, 1, 0]),
      Z = quat.rotate(q, [0, 0, 1]),
      d = this.d;
    for (const k of this.under(j)) {
      const o = k * 12;
      for (let c = 0; c < 4; c++) {
        const e = c === 3 ? 1 : 0,
          x = d[o + c] - p[0] * e,
          y = d[o + 4 + c] - p[1] * e,
          z = d[o + 8 + c] - p[2] * e;
        d[o + c] = X[0] * x + Y[0] * y + Z[0] * z + p[0] * e;
        d[o + 4 + c] = X[1] * x + Y[1] * y + Z[1] * z + p[1] * e;
        d[o + 8 + c] = X[2] * x + Y[2] * y + Z[2] * z + p[2] * e;
      }
    }
  }
  stretch(j, s) {
    const B = this.K.bind[j],
      b = [B[3], B[7], B[11]],
      d = this.d,
      o = j * 12;
    for (let r = 0; r < 3; r++) {
      const k = o + r * 4;
      d[k + 3] += [0, 1, 2].reduce((a, c) => a + d[k + c] * b[c] * (1 - s[c]), 0);
      for (let c = 0; c < 3; c++) d[k + c] *= s[c];
    }
  }
  base() {
    // what the animation says, as the graphics chip would work it out
    const W = this.app.world,
      a = this.t.anim,
      d = this.d,
      n = this.J * 12,
      one = (c, start, speed, loop, k, add) => {
        const last = Math.max(c.frames - 1, 1);
        let f = (W.time - start) * c.fps * speed;
        f = loop ? f - Math.floor(f / last) * last : clamp(f, 0, c.frames - 1);
        const i = Math.floor(f),
          e = f - i,
          A = c.at * 4 + i * n,
          B = c.at * 4 + Math.min(i + 1, c.frames - 1) * n,
          C = W.clips;
        for (let q = 0; q < n; q++) {
          const v = C[A + q] + (C[B + q] - C[A + q]) * e;
          d[q] = add ? d[q] + (v - d[q]) * k : v;
        }
      };
    const k = a.fade > 0 ? clamp((W.time - a.fadeStart) / a.fade) : 1;
    if (a.from && k < 1) {
      one(a.from.clip, a.from.start, a.from.speed, a.from.loop);
      one(a.clip, a.start, a.speed, a.loop, k, true);
    } else one(a.clip, a.start, a.speed, a.loop);
  }
  inside(p) {
    const t = this.t,
      w = t.world,
      s = this.app.world.xf[t.k + 3] * (t.fitted || 1),
      v = quat.rotate(quat.inverse(quatOf(t)), [p[0] - w[0], p[1] - w[1], p[2] - w[2]]);
    return v.map(x => x / s);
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
      const h = (this.head ??= this.bone(/head/i)),
        n = (this.neck ??= this.bone(/neck/i)),
        T = this.look;
      this.gaze = (this.gaze || 0) + ((T && !T.gone ? 1 : 0) - (this.gaze || 0)) * Math.min(1, dt * 7);
      if (T && !T.gone) {
        const p = spot(T);
        this.seen = T.model?.skin && T.anim ? [p[0], p[1] + T.height * 0.88, p[2]] : p;
      }
      if (h >= 0 && this.seen) {
        const P = this.at(h),
          q = this.inside(this.seen),
          d = [q[0] - P[0], q[1] - P[1] - 0.1, q[2] - P[2]],
          o = h * 12,
          f = [this.d[o + 2], this.d[o + 6], this.d[o + 10]];
        const A = arc(f, d),
          ang = 2 * Math.acos(clamp(A[3], -1, 1)),
          most = this.most ?? 1.15,
          k = Math.min(1, most / Math.max(ang, 1e-3)) * (ang > 2.4 ? 0 : 1);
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
      const m = (this.mouth ??= this.bone(/mouth/i)),
        j = (this.jaw ??= this.bone(/jaw/i));
      if (m >= 0) this.stretch(m, [1 - this.open * 0.25, 1 + this.open * 4.5, 1]);
      else if (j >= 0) this.turn(j, quat.axis([1, 0, 0], this.open * 0.32));
      else if (this.t.morphs)
        this.t.morph({ [this.t.morphs.find(q => /jaw.?open|mouth.?open|viseme_aa|^a+$/i.test(q)) || this.t.morphs[0]]: this.open });
    }
    if (this.blinks !== false && (this.lids ??= this.bone(/^eyes$/i)) >= 0) {
      const c = (this.app.time + (this.t.e % 7) * 0.73) % 3.7;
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
      if (r.to) r.p = spot(r.to);
      const c = r.j,
        b = this.K.up[c],
        a = this.K.up[b];
      if (a < 0) continue;
      const A = this.at(a),
        B = this.at(b),
        C = this.at(c),
        T = this.inside(r.p),
        G = C.map((v, i) => lerp(v, T[i], r.k)),
        l1 = Math.hypot(...B.map((v, i) => v - A[i])),
        l2 = Math.hypot(...C.map((v, i) => v - B[i])),
        D = G.map((v, i) => v - A[i]),
        d = clamp(Math.hypot(...D), Math.abs(l1 - l2) + 1e-3, l1 + l2 - 1e-3),
        u = norm(D),
        x = (l1 * l1 - l2 * l2 + d * d) / (2 * d),
        h = Math.sqrt(Math.max(0, l1 * l1 - x * x)),
        E = B.map((v, i) => v - A[i]),
        e = dot(E, u);
      let pole = norm(E.map((v, i) => v - u[i] * e));
      if (Math.hypot(...pole) < 0.5) pole = [0, 0, -1];
      const M = A.map((v, i) => v + u[i] * x + pole[i] * h);
      this.turn(
        a,
        arc(
          E,
          M.map((v, i) => v - A[i]),
        ),
        A,
      );
      const C2 = this.at(c),
        B2 = this.at(b);
      this.turn(
        b,
        arc(
          C2.map((v, i) => v - B2[i]),
          G.map((v, i) => v - B2[i]),
        ),
        B2,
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
}
const quatOf = t => {
    const f = t.W.xf,
      k = t.k;
    return f[k + 7] > 1.5 ? [0, S(f[k + 5] / 2), 0, Math.cos(f[k + 5] / 2)] : [f[k + 4], f[k + 5], f[k + 6], f[k + 7]];
  },
  poser = t => {
    if (!t.model?.skin) {
      if (!t.told) console.warn('Tachyon: this thing has no bones, so it cannot look, talk or reach.');
      t.told = true;
      return null;
    }
    return (t.poser ||= new Poser(t));
  };
const more = {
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
    const n = String(bone).toLowerCase(),
      j = p.K.names.findIndex(x => x.toLowerCase() === n),
      k = j >= 0 ? j : p.K.names.findIndex(x => n.split(' ').every(w => x.toLowerCase().includes(w)));
    if (k < 0) {
      console.warn(`Tachyon: no bone "${bone}". Bones: ${p.K.names.join(', ')}`);
      return this;
    }
    p.reach ||= new Map();
    const had = p.reach.get(k);
    if (had) had.to = to;
    else if (to) p.reach.set(k, { j: k, to, k: 0, p: null });
    return this;
  },
  // move the mouth: with a playing sound, a number from 0 to 1, true for made-up talking, or false to stop
  talk(v = true) {
    const p = poser(this);
    if (p)
      p.voice =
        v === false
          ? null
          : typeof v === 'number'
            ? () => v
            : typeof v === 'function'
              ? v
              : v?.level
                ? () => clamp(v.level() * 3.2)
                : t => clamp(Math.abs(S(t * 13.1) * 0.6 + S(t * 21.7) * 0.5) * (S(t * 2.3) > -0.75 ? 1 : 0));
    return this;
  },
  // a speech bubble that types itself while the mouth moves. Gives a promise
  async say(text, o = {}) {
    this.bubble?.remove();
    const A = this.app,
      n = A.label(this, '', {
        above: (this.height || 1.8) * (this.up ? 1 : 1) + 0.35,
        size: 19,
        color: '#fff',
        outline: 3,
        outlineColor: '#0b0d12',
        width: 280,
        ...o,
      }),
      rate = o.speed ?? 34;
    this.bubble = n;
    if (this.model?.skin) this.talk(true);
    for (let i = 1; i <= text.length && !this.gone && this.bubble === n; i++) {
      n.text = text.slice(0, i);
      if (o.blip && i % 3 === 0)
        A.sound.make({ wave: 'triangle', from: 300 + Math.random() * 120, to: 280, time: 0.05, volume: 0.12 }).play();
      await A.wait((1 / rate) * (/[.!?,]/.test(text[i - 1]) ? 5 : 1));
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
        const geo = { p: m.p.slice(), n: new Float32Array(m.nv * 3), i: m.i.slice(m.lods[0].first, m.lods[0].first + m.lods[0].count) },
          own = W.addMesh({
            ...geo,
            j: m.skin && Array.from({ length: m.nv * 4 }, (_, q) => m.skin[(q >> 2) * 8 + (q & 3)]),
            w: m.skin && Array.from({ length: m.nv * 4 }, (_, q) => m.skin[(q >> 2) * 8 + 4 + (q & 3)] / 255),
            center: m.center,
            radius: m.radius,
          });
        new Uint8Array(own.attr).set(new Uint8Array(m.attr));
        own.auto = true;
        own.lo = m.lo;
        own.hi = m.hi;
        W.itemShape(i, own);
        this.faces.push({ own, from: m.p.slice(), morphs: m.morphs, now: {} });
      });
    }
    for (const F of this.faces) {
      Object.assign(F.now, v);
      const p = F.own.p;
      p.set(F.from);
      for (const M of F.morphs) {
        const w = F.now[M.name];
        if (!w) continue;
        const I = M.i,
          D = M.d;
        for (let k = 0; k < I.length; k++) {
          const a = I[k] * 3,
            b = k * 3;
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
    const P = this.app.physics,
      p = poser(this);
    if (!P || P.flat || !p) {
      if (!P) console.warn('Tachyon: ragdolls need physics. Use create({ physics: true }).');
      return null;
    }
    if (p.doll) {
      if (o.push) p.doll.push(o.push, o.at);
      return p.doll;
    }
    this.walk?.end(false);
    return (p.doll = new Doll(this, p, o));
  },
  getUp() {
    const p = this.poser;
    if (p?.doll) {
      const a = p.doll.at,
        W = this.W,
        h = W.raycast([a[0], a[1] + 1, a[2]], [0, -1, 0], 6, e => e !== this.e);
      p.doll.remove();
      p.doll = null;
      this.x = a[0];
      this.z = a[2];
      this.y = h ? h.point[1] : a[1] - 0.15;
      if (this.newWalker) this.walker = this.newWalker();
    }
    return this;
  },
};
for (const k in more) Thing.prototype[k] = more[k];
Object.defineProperties(Thing.prototype, {
  morphs: {
    get() {
      const l = this.items.flatMap(i => this.W.itemMesh[i]?.morphs?.map(m => m.name) || []);
      return l.length ? [...new Set(l)] : null;
    },
  },
  height_: {
    get() {
      return this.model ? this.model.height * (this.fitted || 1) * this.scale : 1;
    },
  },
});

// ---------- ragdolls ----------
const LIMBS = [
  ['hips', /hips|pelvis/i],
  ['chest', /chest|spine.?2|spine.?1|spine/i],
  ['head', /head/i],
  ['armL', /(left|_l\b|\.l\b|^l).*(arm|shoulder)|(upper.?arm|arm).*(left|_l\b|\.l\b)/i, /fore|lower|hand|shoulder/i],
  ['foreL', /(left|_l\b|\.l\b|^l).*(fore|lower).?arm|(fore|lower).?arm.*(left|_l\b|\.l\b)/i],
  ['armR', /(right|_r\b|\.r\b|^r).*(arm|shoulder)|(upper.?arm|arm).*(right|_r\b|\.r\b)/i, /fore|lower|hand|shoulder/i],
  ['foreR', /(right|_r\b|\.r\b|^r).*(fore|lower).?arm|(fore|lower).?arm.*(right|_r\b|\.r\b)/i],
  ['legL', /(left|_l\b|\.l\b|^l).*(up.?leg|thigh|leg)|(thigh|up.?leg|leg).*(left|_l\b|\.l\b)/i, /shin|calf|lower|foot|toe/i],
  ['shinL', /(left|_l\b|\.l\b|^l).*(shin|calf|lower.?leg|leg$)|(shin|calf|lower.?leg).*(left|_l\b|\.l\b)/i, /up/i],
  ['legR', /(right|_r\b|\.r\b|^r).*(up.?leg|thigh|leg)|(thigh|up.?leg|leg).*(right|_r\b|\.r\b)/i, /shin|calf|lower|foot|toe/i],
  ['shinR', /(right|_r\b|\.r\b|^r).*(shin|calf|lower.?leg|leg$)|(shin|calf|lower.?leg).*(right|_r\b|\.r\b)/i, /up/i],
];
class Doll {
  constructor(t, P, o) {
    const A = t.app,
      H = A.physics,
      K = P.K;
    this.t = t;
    this.A = A;
    P.base();
    this.from = P.d.slice();
    const w = (this.p0 = t.world),
      q = (this.q0 = quatOf(t)),
      s = (this.s = A.world.xf[t.k + 3] * (t.fitted || 1)),
      out = p => {
        const v = quat.rotate(q, p);
        return v.map((x, i) => x * s + w[i]);
      };
    this.limbs = [];
    const used = new Set(),
      speed = t.b?.velocity;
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
      const kid = K.up.findIndex((u, i) => u === j && !/mouth|eye|jaw/i.test(K.names[i])),
        a = out(P.at(j));
      let b = kid >= 0 ? out(P.at(kid)) : null;
      const tall = t.height_;
      if (!b || name === 'head' || name === 'hips') {
        const u = quat.rotate(q, [P.d[j * 12 + 1], P.d[j * 12 + 5], P.d[j * 12 + 9]]),
          L = tall * (name === 'head' ? 0.2 : name === 'hips' ? 0.1 : 0.2);
        b = a.map((v, i) => v + u[i] * L);
      }
      const D = b.map((v, i) => v - a[i]),
        L = Math.max(0.05, Math.hypot(...D)),
        r = Math.min(L * 0.48, tall * ({ hips: 0.085, chest: 0.1, head: 0.095 }[name] || (/leg|shin/.test(name) ? 0.045 : 0.034)));
      const e = A.empty({ at: a.map((v, i) => (v + b[i]) / 2) });
      e.q = quat.from(norm(D), 1);
      H.add(e, {
        shape: 'capsule',
        radius: r,
        height: L * 1.02,
        mass: { hips: 10, chest: 14, head: 5 }[name] || (/leg|shin/.test(name) ? 6 : 2.5),
        spinDrag: 3.2,
        drag: 0.1,
        friction: 0.9,
        group: 14,
        hits: [0, 1, 2, 3, 4, 5, 6, 7],
      });
      if (speed) e.b.velocity = speed;
      this.limbs.push({ name, j, e, a, B: e.world, Q: e.q });
    }
    const by = Object.fromEntries(this.limbs.map(l => [l.name, l])),
      link = (a, b) => {
        if (by[a] && by[b]) H.join(by[b].e, by[a].e, { at: by[a].a, touch: false });
      };
    link('chest', 'hips');
    link('head', by.chest ? 'chest' : 'hips');
    for (const s2 of 'LR') {
      link('arm' + s2, by.chest ? 'chest' : 'hips');
      link('fore' + s2, 'arm' + s2);
      link('leg' + s2, 'hips');
      link('shin' + s2, 'leg' + s2);
    }
    this.of = K.names.map((_, i) => {
      for (let k = i; k >= 0; k = K.up[k]) {
        const l = this.limbs.findIndex(x => x.j === k);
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
    const { q0, p0, s, from } = this,
      h = this.limbs[0];
    if (!h) return;
    const hw = h.e.world,
      P = p0.map((v, i) => hw[i] - (h.B[i] - v)),
      t = this.t;
    t.x = P[0];
    t.y = P[1];
    t.z = P[2];
    const iq = quat.inverse(q0),
      M = this.limbs.map(l => {
        const D = quat.mul(l.e.q, quat.inverse(l.Q)),
          w = l.e.world,
          a = quat.rotate(
            D,
            p0.map((v, i) => v - l.B[i]),
          ),
          T = quat
            .rotate(
              iq,
              a.map((v, i) => v + w[i] - P[i]),
            )
            .map(v => v / s),
          R = quat.mul(iq, quat.mul(D, q0));
        return [quat.rotate(R, [1, 0, 0]), quat.rotate(R, [0, 1, 0]), quat.rotate(R, [0, 0, 1]), T];
      });
    for (let k = 0; k < this.of.length; k++) {
      const [X, Y, Z, T] = M[this.of[k]],
        o = k * 12;
      for (let c = 0; c < 4; c++) {
        const x = from[o + c],
          y = from[o + 4 + c],
          z = from[o + 8 + c],
          e = c === 3 ? 1 : 0;
        for (let r = 0; r < 3; r++) d[o + r * 4 + c] = X[r] * x + Y[r] * y + Z[r] * z + T[r] * e;
      }
    }
  }
  remove() {
    for (const l of this.limbs) l.e.remove();
    this.limbs = [];
  }
}

// ---------- the player ----------
class Feet {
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
      foot: o.foot || 0,
    });
    const W = app.world;
    this.solid = (e, i) => {
      const q = app.byEntity.get(e);
      return (
        e !== t.e &&
        !(W.itemMat[i].flags & (BLEND | WATER)) &&
        !(q && (q.solid === false || q.up === t || (q.still === false && q.solid !== true))) &&
        !W.held.has(i)
      );
    };
  }
  jump(v) {
    this.wants = 0.12;
    this.jv = v ?? this.jumpSpeed;
  }
  tick(dt) {
    const { t, r } = this,
      W = this.app.world;
    if (t.gone) return this.app.extras.delete(this);
    if (!dt) return;
    this.coyote = this.grounded ? 0.1 : this.coyote - dt;
    this.wants -= dt;
    if (this.wants > 0 && this.coyote > 0) {
      this.vy = this.jv;
      this.wants = this.coyote = 0;
      this.grounded = false;
      t.fire('jump');
    }
    this.vy -= this.gravity * dt;
    let m = [this.move[0] * dt, this.move[1] * dt];
    for (let go = 0; go < 2; go++) {
      const l = Math.hypot(...m);
      if (l < 1e-6) break;
      const d = [m[0] / l, 0, m[1] / l];
      let hit = null;
      for (const y of [this.up + 0.1, this.up + 0.9]) {
        const h = W.raycast([t.x, t.y - this.foot + y, t.z], d, r + l, this.solid);
        if (h && h.normal[1] < 0.6 && (!hit || h.distance < hit.distance)) hit = h;
      }
      if (!hit) break;
      const N = norm([hit.normal[0], 0, hit.normal[2]]),
        k = m[0] * N[0] + m[1] * N[2],
        over = Math.max(0, r - hit.distance);
      m = go ? [0, 0] : [m[0] - N[0] * k + N[0] * over * 0.5, m[1] - N[2] * k + N[2] * over * 0.5];
    }
    t.x += m[0];
    t.z += m[1];
    const fall = this.vy * dt,
      low = t.y - this.foot,
      h = W.raycast([t.x, low + this.up + 0.05, t.z], [0, -1, 0], this.up + 0.05 + Math.max(0.3, -fall + 0.05), this.solid),
      was = this.grounded;
    if (h && this.vy <= 0 && (was || low + fall <= h.point[1] + 0.02)) {
      if (!was && this.vy < -3) t.fire('land', -this.vy);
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
}
export const heroes = {
  // A soft-shaped person with idle, walk, run, jump, fall, wave, punch, dance, cheer, sit, aim, hit and die. Give it to add, many or horde.
  person(o) {
    return person(this, o);
  },
  // A player you can steer straight away with keys, a gamepad or an on-screen stick.
  // { model, at, height, speed, run, jump, view: 'third' | 'first' | 'top', camera: {...}, touch: false, look: colours of the person }
  player(o = {}) {
    const m = o.model || person(this, o.look),
      t = m instanceof Thing ? m : this.add(m, { at: o.at || [0, 0, 0], height: o.height, name: 'player', still: false }),
      app = this,
      tall = o.height || t.height_ || 1.8,
      first = o.view === 'first',
      top = o.view === 'top',
      I = this.input,
      C = this.camera;
    t.still = false;
    t.height = tall;
    t.newWalker = () => {
      if (this.physics && !this.physics.flat)
        return this.physics.walker(t, {
          jump: o.jump,
          body: { shape: 'capsule', height: tall, radius: o.radius ?? tall * 0.19, up: tall / 2 - (o.foot || 0) },
          step: o.step,
          slope: o.slope,
          push: o.push,
          gravity: o.gravity,
          ...o.walker,
        });
      const f = new Feet(this, t, {
        jump: o.jump,
        radius: o.radius ?? (o.foot ? tall * 0.19 : undefined),
        gravity: o.gravity,
        step: o.step,
        foot: o.foot,
      });
      this.extras.add(f);
      return f;
    };
    t.walker = t.newWalker();
    if (first) {
      C.first(t, { height: tall * 0.9, ...o.camera });
      t.visible = o.body === true;
      t.shadow = true;
      I.on('tap', () => I.touch || I.lock());
    } else if (o.camera !== false)
      C.follow(t, {
        drag: !top,
        yaw: (t.turnY || 0) + Math.PI,
        height: tall * (top ? 6 : 1.3),
        distance: tall * (top ? 6 : 3),
        up: tall * 0.75,
        min: tall * 1.2,
        max: tall * 9,
        ...(top ? { behind: false, tilt: 1.02, zoom: true } : {}),
        ...o.camera,
      });
    if (o.touch !== false && I.touch) {
      this.ui.stick();
      this.ui.key('jump', { label: 'Jump' });
      if (first) this.ui.stick({ side: 'right' });
    }
    if (!I.actions.jump) I.map({ jump: ['space', 'pad a'] });
    else if (!I.actions.jump.includes('space')) I.actions.jump.push('space', 'pad a');
    const v = [0, 0],
      P = (t.play_ = {
        t,
        tick(dt) {
          if (t.gone) return app.extras.delete(P);
          if (!dt || t.poser?.doll || !t.walker || t.walk) return;
          const i = t.frozen ? { x: 0, y: 0 } : o.lane ? { x: I.move.x, y: 0 } : I.move,
            d = o.lane ? [i.x, 0] : C.relative(i),
            l = Math.hypot(i.x, i.y),
            fast = I.down('shift') || I.down('pad ls') || (I.touch && l > 0.97),
            sp = (fast ? (o.run ?? (o.speed ?? 4.2) * 1.7) : (o.speed ?? 4.2)) * (t.slow ?? 1),
            k = 1 - Math.exp(-dt * (t.walker.grounded ? 14 : 4));
          v[0] += (d[0] * sp - v[0]) * k;
          v[1] += (d[1] * sp - v[1]) * k;
          t.walker.move = [v[0], v[1]];
          t.going = Math.hypot(...v);
          if (!t.frozen && I.pressed('jump')) t.walker.jump();
          if (first) t.turnY = C.yaw + Math.PI;
          else if (l > 0.05 && o.turn !== false) {
            let a = Math.atan2(v[0], v[1]) - t.turnY;
            a -= Math.round(a / 6.2831853) * 6.2831853;
            t.turnY += a * Math.min(1, dt * 14);
          }
          if (o.anim !== false && !t.busy && t.clips.length > 1) {
            const s = t.going,
              w = t.walker,
              n = w.grounded ? (s < 0.25 ? 'idle' : s > (o.speed ?? 4.2) * 1.25 ? 'run' : 'walk') : w.vy > 0 ? 'jump' : 'fall',
              has = q => t.clips.find(c => c.toLowerCase().includes(q)),
              c = has(n) || (n === 'run' ? has('walk') : n === 'fall' ? has('jump') : null);
            if (c && !(n === 'fall' && P.air < 0.12))
              t.play(c, {
                fade: 0.14,
                loop: n !== 'jump',
                speed: n === 'walk' ? clamp(s / 2.6, 0.6, 2) : n === 'run' ? clamp(s / 6.2, 0.7, 1.6) : 1,
              });
            P.air = w.grounded ? 0 : (P.air || 0) + dt;
          }
        },
      });
    this.extras.add(P);
    // play one move over the walking: hero.act('punch')
    t.act = (name, q = {}) => {
      t.play(name, { loop: false, fade: 0.08, restart: true, ...q });
      t.busy = true;
      return new Promise(r => {
        const c = t.model.clips.get(t.playing);
        app.after((c?.duration || 0.4) / (q.speed || 1), () => {
          t.busy = false;
          r();
        });
      });
    };
    return t;
  },
};
