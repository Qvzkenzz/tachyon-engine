// The running game: opens scenes, starts scripts, moves things. The editor's Play button and exported games both use this.
import * as Tachyon from '../../src/index.js';
import { PARTS, SETTINGS } from '../core/schema.js';
import { viewOf, spaceOf, boxOf, RAD, isOff, under, worldOf } from '../core/doc.js';
import { compile } from '../core/script.js';
import { valueAt } from '../core/anim.js';
import { Files, visual, put, lamp, sparks, growGrass, spread, surroundings, screenPart, soundOf, frameAt, mainPart } from './build.js';

const { Thing, quat, lerp, clamp, smoothstep, noise, color } = Tachyon;
const nodeOf = new WeakMap(),
  now = () => performance.now();
const spot = t => (Array.isArray(t) ? t : t?.world || (t ? [t.x ?? 0, t.y ?? 0, t.z ?? 0] : null));
const need = (t, what) => {
  if (t === null || t === undefined) throw new Error(`${what} was given nothing. Is the object there, and is its name right?`);
  return t;
};

// ---------- what scripts can do with an object, on top of everything the engine already gives it ----------
const extra = {
  get id() {
    return nodeOf.get(this)?.id;
  },
  get tag() {
    return nodeOf.get(this)?.tag || '';
  },
  set tag(v) {
    const n = nodeOf.get(this);
    if (n) n.tag = v;
  },
  get parent() {
    return nodeOf.get(this)?.up?.thing || null;
  },
  get children() {
    return (nodeOf.get(this)?.kids || []).filter(k => !k.thing.gone).map(k => k.thing);
  },
  get active() {
    return nodeOf.get(this)?.active !== false;
  },
  set active(v) {
    const n = nodeOf.get(this);
    if (n) n.game.wake(n, !!v);
  },
  get(name) {
    const n = nodeOf.get(this);
    return n?.scripts.get(String(name).replace(/\.js$/, '')) || null;
  },
  send(message, data) {
    const n = nodeOf.get(this);
    if (n) n.game.tell(n, message, data);
    return this;
  },
};
for (const [k, d] of Object.entries(Object.getOwnPropertyDescriptors(extra)))
  if (!(k in Thing.prototype)) Object.defineProperty(Thing.prototype, k, { ...d, configurable: true });
const distance = Thing.prototype.distanceTo;
Thing.prototype.distanceTo = function (o) {
  return distance.call(this, need(o, 'distanceTo()'));
};
const face = Thing.prototype.face;
Thing.prototype.face = function (t, f) {
  return face.call(this, need(t, 'face()'), f);
};

export class Game {
  // o: { doc, app, blobOf, log, memory, guard, touch }
  constructor(o) {
    this.o = o;
    this.doc = o.doc;
    this.app = o.app;
    this.nodes = new Map();
    this.list = [];
    this.state = {};
    this.scene = null;
    this.ready = false;
    this.started = 0;
    this.count = 0;
    this.guard = o.guard !== false;
    this.files = new Files(o.app, o.blobOf, n => this.doc.files[n]?.kind);
    this.code = new Map();
    this.clips = new Set();
    this.binds = [];
    this.events = [];
    this.log = o.log || ((kind, text) => (console[kind] || console.log)(text));
    const A = this.app;
    this.input = A.input;
    this.camera = A.camera;
    this.sound = A.sound;
    this.ui = A.ui;
    A.ui.theme({ color: this.set('uiColor'), round: this.set('uiRound'), font: this.set('uiFont')?.replace(/\.\w+$/, '') || undefined });
    this.lastTick = now();
  }
  set(k) {
    return this.doc.settings[k] ?? SETTINGS[k].d;
  }
  get physics() {
    return this.app.physics;
  }
  get time() {
    return this.app.time - this.began;
  }
  get dt() {
    return this.app.dt;
  }
  get speed() {
    return this.app.speed;
  }
  set speed(v) {
    this.app.speed = v;
  }
  get paused() {
    return this.app.paused;
  }
  get player() {
    const n = this.list.find(n => !n.thing.gone && n.active && (n.o.player || (n.o.car && n.o.car.drive !== false)));
    return n ? n.thing : null;
  }

  // ---------- scripts ----------
  async loadCode() {
    const defs = (this.defs = {}),
      names = Object.keys(this.doc.scripts),
      bad = [];
    for (const n of names) {
      let body;
      try {
        body = compile(this.doc.scripts[n], { guard: this.guard });
      } catch (e) {
        bad.push(n);
        this.note('error', `${n} line ${e.loc?.line || 1}: ${e.message.replace(/\s*\(\d+:\d+\)$/, '')}`, { script: n, line: e.loc?.line });
        continue;
      }
      const key = '__tachyon_' + Math.random().toString(36).slice(2),
        s = document.createElement('script');
      globalThis[key] = f => {
        defs[n] = f;
      };
      s.textContent = `${key}(async function ($import, $exports, $loop, console, rad, deg, random, pick, lerp, clamp, smoothstep, noise, quat, color) { "use strict"; ${body}\n});\n//# sourceURL=${n}`;
      document.head.append(s);
      s.remove();
      delete globalThis[key];
    }
    const run = async (n, from) => {
      let m = this.code.get(n);
      if (m) {
        if (!m.done && from) throw new Error(`${from} and ${n} import each other, so neither can start`);
        return m.exports;
      }
      const f = defs[n];
      if (!f)
        throw new Error(
          this.doc.scripts[n] === undefined
            ? `${from} imports ${n}, which does not exist`
            : `${n} has a mistake in it, so ${from} can't use it`,
        );
      m = { exports: {}, done: false };
      this.code.set(n, m);
      await f(
        async s => {
          if (s === 'tachyon' || /tachyon(\.min)?\.js$/.test(s)) return Tachyon;
          const t = s.replace(/^\.\//, '');
          return run(/\.js$/.test(t) ? t : t + '.js', n);
        },
        m.exports,
        this.loop,
        this.console(n),
        d => d * RAD,
        r => r / RAD,
        (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a)),
        l => l[Math.floor(Math.random() * l.length)],
        lerp,
        clamp,
        smoothstep,
        noise,
        quat,
        color,
      );
      m.done = true;
      return m.exports;
    };
    for (const n of names)
      if (defs[n])
        try {
          await run(n);
        } catch (e) {
          this.code.delete(n);
          this.fail(e, n);
        }
  }
  loop = (() => {
    let n = 0;
    return line => {
      if (++n & 1023) return;
      if (now() - this.lastTick > 4000) {
        this.lastTick = now();
        throw new Error(`The loop on line ${line} never ends`);
      }
    };
  })();
  console(script) {
    const say =
      kind =>
      (...a) => {
        this.note(kind, a.map(show).join(' '), { script, line: lineOf(new Error().stack, script) });
        (console[kind] || console.log)(...a);
      };
    return { ...console, log: say('log'), info: say('log'), debug: say('log'), warn: say('warn'), error: say('error') };
  }
  note(kind, text, where = {}) {
    this.log(kind, text, where);
  }
  fail(e, script, n, event) {
    const line = lineOf(e?.stack, script),
      m = String(e?.message || e).replace(/^Tachyon: /, '');
    this.note('error', `${script}${line ? ` line ${line}` : ''}: ${plain(m)}`, { script, line, object: n?.id, event });
  }
  call(n, s, event, ...a) {
    if (s.$off?.has(event)) return;
    const f = s[event];
    if (typeof f !== 'function') return;
    try {
      const r = f.apply(s, a);
      if (r && typeof r.catch === 'function')
        r.catch(e => {
          if (e !== GONE) this.fail(e, s.$file, n, event);
        });
      return r;
    } catch (e) {
      if (e === GONE) return;
      this.fail(e, s.$file, n, event);
      if (event === 'update' || event === 'fixed' || event === 'late') {
        (s.$off ||= new Set()).add(event);
        this.note('warn', `${s.$file} stopped its ${event}() on "${n.thing.name}" so the error does not repeat`, {
          script: s.$file,
          object: n.id,
        });
      }
    }
  }
  tell(n, message, data) {
    for (const s of n.scripts.values()) this.call(n, s, 'on_' + message, data);
  }
  fire(n, event, ...a) {
    for (const s of n.scripts.values()) this.call(n, s, event, ...a);
    const h = n.heard?.[event];
    if (h)
      for (const f of h)
        try {
          f(...a);
        } catch (e) {
          this.fail(e, scriptIn(e?.stack, this.doc) || 'Script', n, event);
        }
  }

  // ---------- opening a scene ----------
  async open(name, keep) {
    const D = this.doc;
    if (!D.scenes[name]) throw new Error(`There is no scene "${name}"`);
    this.ready = false;
    this.close();
    this.scene = name;
    this.fresh = keep ? this.fresh : { ...this.state };
    const view = viewOf(D, name),
      app = this.app,
      S = spaceOf(D, name),
      files = new Set();
    const all = [
      ...view.order.map(i => view.get(i)),
      ...Object.keys(D.prefabs).flatMap(p => {
        const v = viewOf(D, 'prefab:' + p);
        return v.order.map(i => v.get(i));
      }),
    ];
    for (const o of all) for (const f of fileRefs(D, o)) files.add(f);
    if (S.world.image) files.add(S.world.image);
    if (D.settings.uiFont && D.files[D.settings.uiFont]) files.add(D.settings.uiFont);
    for (const code of Object.values(D.scripts)) for (const f in D.files) if (D.files[f].kind !== 'model' && code.includes(f)) files.add(f);
    let done = 0;
    const total = files.size + 2,
      tick = () => this.o.progress?.(++done / total);
    await Promise.all([...files].filter(f => D.files[f]).map(f => this.files.load(f).then(tick, tick)));
    const wants = all.some(o => o.body || o.car) || Object.values(D.scripts).some(c => /\bphysics\b/.test(c));
    if (wants && !app.physics) await app.usePhysics({ gravity: S.world.gravity ?? this.set('gravity'), ...(this.o.physics || {}) });
    if (app.physics) app.physics.gravity = S.world.gravity ?? this.set('gravity');
    tick();
    if (!this.defs) await this.loadCode();
    await surroundings(app, D, S.world, this.files, false);
    this.began = app.time;
    this.world = S.world;
    app.speed = 1;
    if (app.paused) app.resume();
    this.camera.free();
    this.camera.at(9, 7, 13).look(0, 1, 0);
    this.camera.fov = 55;
    this.camera.ortho = 0;
    this.camera.roll = 0;
    app.update(dt => this.tick(dt));
    app.fixed(dt => this.each('fixed', dt));
    app.extras.add(
      (this.latest = {
        tick: dt => {
          if (dt) this.each('late', dt);
          this.lens();
        },
      }),
    );
    const made = this.make(view, view.order, null);
    this.settle();
    this.finish(made);
    this.aim();
    if (S.world.bounce) app.bounce({ power: S.world.bouncePower ?? 1 });
    if (S.world.music) {
      const u = await this.files.url(S.world.music);
      if (u && this.scene === name) app.sound.music(u, { volume: S.world.musicVolume ?? 0.6 });
    }
    if (
      made.some(n => n.o.agent) ||
      Object.values(D.prefabs).some(p => Object.values(p.objects).some(o => o.agent)) ||
      Object.values(D.scripts).some(c => /\.goTo\s*\(/.test(c))
    )
      this.ways();
    this.ready = true;
    this.lastTick = now();
    tick();
    this.begin(made);
    this.o.opened?.(name);
    return this;
  }
  close() {
    for (const n of [...this.list]) this.bye(n, true);
    this.list = [];
    this.nodes.clear();
    this.clips.clear();
    this.binds = [];
    if (this.scene !== null) {
      this.app.clear();
      this.app.sound.stopMusic();
      for (const h of [...this.app.sound.playing]) h.stop?.();
    }
  }
  ways() {
    const skip = this.list.filter(n => !n.thing.gone && (moves(n) || n.o.body?.trigger)).map(n => n.thing);
    try {
      this.app.nav({ skip, climb: 0.5 });
    } catch (e) {
      this.note('warn', String(e.message).replace(/^Tachyon: /, ''));
    }
  }
  settle() {
    const A = this.app;
    if (!A.family.size) return;
    const deep = t => {
      let n = 0;
      for (let p = t.up; p; p = p.up) n++;
      return n;
    };
    for (const t of [...A.family].sort((a, b) => deep(a) - deep(b))) t.settle();
  }

  // things first, then everything that needs to know where they are
  make(view, ids, holder, tag) {
    const made = [],
      local = new Map();
    for (const id of ids) {
      const o = view.get(id),
        up = local.get(view.up(id)) || holder || null,
        v = visual(this.app, this.doc, o, this.files, false),
        t = v.thing,
        n = {
          id: tag ? id + tag : id,
          o,
          thing: t,
          up,
          kids: [],
          scripts: new Map(),
          game: this,
          tag: o.tag || '',
          parts: {},
          timers: new Set(),
          active: true,
          was: o,
          off: o.on === false,
        };
      nodeOf.set(t, n);
      local.set(id, n);
      if (up) {
        up.kids.push(n);
        up.thing.add(t);
      }
      put(t, o);
      t.name = o.name;
      this.nodes.set(n.id, n);
      this.list.push(n);
      made.push(n);
      n.first = { at: [...(o.at || [0, 0, 0])], turn: [...(o.turn || [0, 0, 0])], scale: o.scale ?? 1 };
      const rm = t.remove;
      t.remove = () => {
        if (t.gone) return;
        this.bye(n);
        for (const k of [...n.kids]) k.thing.remove();
        rm.call(t);
      };
      const box = boxOf(o, this.doc),
        s = o.scale ?? 1;
      n.foot = o.person || (o.model && !box) ? 0 : box ? -box.lo[1] * s : 0;
      n.tall = box ? (box.hi[1] - box.lo[1]) * s : 1.8;
      n.wide = box ? Math.max(box.hi[0] - box.lo[0], 0.1) * s : 0.7;
      if (moves(n)) t.still = false;
      const play = t.play;
      t.play = (c, q) => {
        if (this.doc.animations[c]) {
          this.timeline(n, c, q);
          return t;
        }
        return play.call(t, c, q);
      };
      t.on = (name, f) => {
        ((n.heard ||= {})[name] ||= []).push(f);
        this.listen(n, name);
        return t;
      };
    }
    return made;
  }
  listen(n, name) {
    if ((n.listens ||= new Set()).has(name)) return;
    n.listens.add(name);
    Thing.prototype.on.call(n.thing, name, (...a) => {
      const x = a[0];
      if (x instanceof Thing && !nodeOf.has(x)) {
        let u = x;
        while (u && !nodeOf.has(u)) u = u.up;
        if (u) a[0] = u;
      }
      this.fire(n, name, ...a);
    });
  }
  finish(made) {
    const app = this.app;
    for (const n of made) {
      if (hiddenBy(n)) {
        n.active = false;
        n.thing.visible = false;
        continue;
      }
      this.equip(n);
    }
    if (app.physics) for (const n of made) if (n.o.water && n.o.water.float !== false) (this.pools ||= new Set()).add(n);
    if (app.physics && this.pools) for (const n of this.list) this.floats(n);
  }
  equip(n) {
    // everything an object has besides its looks
    const { o, thing: t } = n,
      app = this.app;
    if (n.ready_) return;
    n.ready_ = true;
    if (o.light) t.light = n.parts.light = lamp(app, o.light, t);
    if (o.particles) {
      const P = o.particles,
        e = (n.parts.particles = t.particles = sparks(app, P, t));
      e.on = P.on !== false;
      e.burst = (k = 20) => {
        app.burst(P.preset || 'fire', t, { ...e.p, count: k });
        return e;
      };
      if (P.burst) e.burst(P.burst);
    }
    if (o.trail)
      t.trail = n.parts.trail = app.trail(t, {
        color: o.trail.color || '#ffffff',
        end: o.trail.end || '#ffffff00',
        width: o.trail.width ?? 0.15,
        time: o.trail.time ?? 0.6,
      });
    if (o.sound) this.speaker(n);
    if (o.animator?.play && this.doc.animations[o.animator.play]) {
      t.animator = { play: (c = o.animator.play, q) => this.timeline(n, c, q), stop: () => this.stopClip(n) };
      if (o.animator.auto !== false) this.timeline(n, o.animator.play, { speed: o.animator.speed ?? 1 });
    }
    if (o.ui) this.screen(n);
    if (o.grass || o.scatter) {
      const g = o.grass || o.scatter,
        on = this.nodes.get(g.on)?.thing || this.land(n);
      try {
        if (o.grass)
          n.parts.grass = growGrass(
            app,
            o.grass,
            t,
            on,
            o.grass.bend === false ? [] : [this.nodes.get(this.list.find(q => q.o.player || q.o.car)?.id)?.thing].filter(Boolean),
          );
        if (o.scatter) n.parts.scatter = spread(app, this.doc, o.scatter, t, on, this.files, o.scatter.solid);
      } catch (e) {
        this.note('warn', `${o.name}: ${e.message}`);
      }
    }
    if (o.terrain && o.terrain.solid !== false && app.physics) app.physics.add(t, { type: 'fixed', shape: 'model' });
    if (o.player) this.steer(n);
    else if (o.car) this.wheels(n);
    else if (o.body && app.physics) this.solid(n);
    if (o.agent) {
      t.lift = n.foot;
      n.home = [...t.world];
      n.wait = Math.random() * 0.3;
    }
    for (const e of ['jump', 'land', 'end', 'arrive']) this.listen(n, e);
  }
  land(n) {
    for (let q = n; q; q = q.up) if (q.o.terrain) return q.thing;
    if (n.up?.o.mesh) return n.up.thing;
    return this.list.find(q => q.o.terrain && !q.thing.gone)?.thing || null;
  }
  solid(n) {
    const { o, thing: t } = n,
      P = this.app.physics,
      B = o.body,
      type = B.type || 'dynamic',
      q = {
        type,
        shape: SHAPE[B.shape] ?? B.shape,
        sensor: !!B.trigger,
        bounce: B.bounce ?? 0,
        friction: B.friction ?? 0.7,
        drag: B.drag || 0,
        spinDrag: B.spinDrag ?? 0.05,
        gravity: B.gravity ?? 1,
        upright: B.upright || undefined,
        lock: B.lock || undefined,
        fast: !!B.fast,
        flat: B.flat || this.world.flat || undefined,
        ...(B.mass ? { mass: B.mass } : {}),
        ...(B.size ? { size: B.size } : {}),
        ...(B.layer ? { group: B.layer } : {}),
        ...(B.hits?.length ? { hits: B.hits } : {}),
      };
    if (q.shape === undefined) delete q.shape;
    let top = null;
    for (let u = n.up; u; u = u.up) if (u.thing.b && !u.thing.gone) top = u;
    if (top && type !== 'dynamic' && top.thing.b.type !== 'fixed') {
      P.attach(top.thing.b, t, q, t);
      n.part_ = true;
      return;
    }
    const kids = n.kids.length > 0,
      parts = [];
    if (kids && !B.shape) {
      const walk = m => {
        for (const k of m.kids) {
          if ((k.o.body && (k.o.body.type || 'dynamic') === 'dynamic') || k.o.player || k.off) continue;
          if (!k.o.body && !t.items.length && k.thing.items.length && !k.o.text && !k.o.sprite) parts.push(k);
          walk(k);
        }
      };
      walk(n);
    }
    const b = P.add(t, q);
    for (const k of parts) P.attach(b, k.thing, { bounce: q.bounce, friction: q.friction, sensor: q.sensor });
    this.floats(n);
    this.listen(n, 'hit');
    this.listen(n, 'leave');
  }
  floats(n) {
    const t = n.thing;
    if (!this.pools || t.gone || t.b?.type !== 'dynamic') return;
    for (const w of this.pools) {
      if (w.thing.gone || (n.pools ||= new Set()).has(w)) continue;
      n.pools.add(w);
      const s = w.o.water.size || [200, 200],
        box = boxOf(n.o, this.doc);
      w.thing.float(t, {
        deep: box ? Math.max(0.2, (box.hi[1] - box.lo[1]) * (n.o.scale ?? 1)) : 0.5,
        inside: p => Math.abs(p[0] - w.thing.world[0]) < s[0] / 2 && Math.abs(p[2] - w.thing.world[2]) < s[1] / 2,
      });
    }
  }
  steer(n) {
    // the player
    const { o, thing: t } = n,
      P = o.player,
      app = this.app,
      view = P.view || 'third',
      sprite = !!o.sprite,
      tall = Math.max(0.2, n.tall),
      touch = P.touch !== false && this.o.touch !== false;
    if (t.up) t.detach();
    n.start = [...t.world];
    const D = P.distance || 0;
    app.player({
      model: t,
      height: tall,
      foot: n.foot,
      radius: Math.min(n.wide / 2, tall * 0.3) || undefined,
      speed: P.speed ?? 4.5,
      run: P.run ?? 7.5,
      jump: P.jump ?? 8.5,
      step: P.step ?? 0.35,
      slope: (P.slope ?? 50) * RAD,
      push: P.push !== false,
      view: view === 'side' ? 'third' : view === 'none' ? 'third' : view,
      lane: view === 'side',
      turn: !sprite,
      touch,
      camera:
        view === 'side' || view === 'none'
          ? false
          : D
            ? view === 'top'
              ? { height: D, distance: D }
              : view === 'first'
                ? {}
                : { distance: D, height: D * 0.42 }
            : {},
    });
    if (view === 'first') t.visible = false;
    if (view === 'side') this.side = { t, d: D || 14, flat: null };
    const act = t.act;
    t.act = (m, q) => (t.model?.clips ? act(m, q) : Promise.resolve());
    this.listen(n, 'hit');
    this.listen(n, 'leave');
  }
  wheels(n) {
    const { o, thing: t } = n,
      C = o.car,
      app = this.app;
    if (t.up) t.detach();
    if (!app.physics) return;
    n.start = [...t.world];
    const parts = [];
    const walk = m => {
      for (const k of m.kids) {
        if (!t.items.length && k.thing.items.length && k.o.mesh && !k.o.body) parts.push(k);
        walk(k);
      }
    };
    walk(n);
    let size = null;
    if (!t.items.length && parts.length) {
      const lo = [9e9, 9e9, 9e9],
        hi = [-9e9, -9e9, -9e9];
      for (const k of parts) {
        const b = boxOf(k.o, this.doc),
          w = k.thing.world;
        if (b)
          for (let i = 0; i < 3; i++) {
            lo[i] = Math.min(lo[i], w[i] + b.lo[i] - t.world[i]);
            hi[i] = Math.max(hi[i], w[i] + b.hi[i] - t.world[i]);
          }
      }
      size = hi.map((v, i) => v - lo[i]);
      n.mid = hi.map((v, i) => (v + lo[i]) / 2);
    }
    const s = size || t.size.map(v => v * t.scale),
      mid = n.mid || [0, 0, 0],
      r = C.radius ?? 0.35,
      W = [
        [-1, 1],
        [1, 1],
        [-1, -1],
        [1, -1],
      ].map(([x, z]) => [mid[0] + x * s[0] * 0.46, mid[1] - s[1] * 0.35, mid[2] + z * s[2] * 0.33]);
    if (size) {
      const b = app.physics.add(t, { shape: 'none', mass: C.mass ?? 1000, spinDrag: 0.6 });
      for (const k of parts) app.physics.attach(b, k.thing, { friction: 0.3, mass: (C.mass ?? 1000) / parts.length });
    }
    const c = (t.car = app.physics.car(t, {
      power: C.power ?? 28,
      top: C.top ?? 45,
      grip: C.grip ?? 1.6,
      turn: (C.turn ?? 32) * RAD,
      brakes: C.brakes ?? 0.9,
      radius: r,
      mass: C.mass ?? 1000,
      wheels: W,
    }));
    if (C.wheels !== false) c.show();
    if (C.camera !== false && C.drive !== false)
      this.camera.follow(t, { distance: C.distance ?? 8, height: (C.distance ?? 8) * 0.38, up: 0.8, smooth: 5 });
    if (C.drive !== false && C.touch !== false && this.o.touch !== false && this.input.touch) {
      app.ui.stick();
      app.ui.key('brake', { label: 'Brake' });
    }
    this.input.map({ brake: ['space', 'pad b', ...(this.input.actions.brake || []).filter(k => /^touch/.test(k))] });
    this.listen(n, 'hit');
    this.listen(n, 'leave');
  }
  speaker(n) {
    const S = n.o.sound,
      t = n.thing,
      clip = () => S.clip && soundOf(this.app, S.clip, this.files),
      go = (q = {}) => {
        const c = clip();
        if (!c) return null;
        n.voice?.stop?.();
        return (n.voice = c.play({
          volume: S.volume ?? 1,
          rate: S.pitch ?? 1,
          loop: !!S.loop,
          vary: S.vary || 0,
          ...(S.space !== false ? { at: t, near: S.near ?? 2, far: S.far ?? 40 } : {}),
          ...q,
        }));
      };
    t.sound = {
      play: q => {
        go(q);
        return t.sound;
      },
      stop: f => {
        n.voice?.stop(f);
        return t.sound;
      },
      set volume(v) {
        if (n.voice) n.voice.volume = v;
      },
    };
    if (S.auto !== false && S.clip) {
      if (this.sound.open || S.loop) go();
      else
        this.sound.waiting.push(() => {
          if (!t.gone) go();
        });
    }
  }
  screen(n) {
    const U = n.o.ui,
      t = n.thing,
      h = screenPart(this.app, U, this.files, {
        tap: () => {
          if (U.message) this.send(U.message, t);
          this.fire(n, 'tap');
          if (U.scene) this.load(U.scene);
        },
        change: v => {
          if (U.message) this.send(U.message, v);
          this.fire(n, 'change', v);
        },
      });
    if (!h) return;
    t.ui = h;
    n.parts.ui = h;
    const text = U.text ?? '',
      live = (U.kind || 'text') === 'text' && /\{[\w.]+\}/.test(text);
    if (live)
      this.binds.push({
        n,
        h,
        was: null,
        f: s => text.replace(/\{([\w.]+)\}/g, (_, k) => showValue(k.split('.').reduce((o, q) => o?.[q], s))),
        put: v => h.set(v),
      });
    else if (U.show)
      this.binds.push({
        n,
        h,
        was: null,
        f: s => U.show.split('.').reduce((o, q) => o?.[q], s),
        put: v => {
          if (v === undefined) return;
          if (U.kind === 'bar') h.value = +v || 0;
          else h.set((text && text !== 'Text' ? text + ' ' : '') + showValue(v));
        },
      });
  }
  aim() {
    // which camera is used
    if (
      this.player &&
      (nodeOf.get(this.player).o.player
        ? (nodeOf.get(this.player).o.player.view || 'third') !== 'none'
        : nodeOf.get(this.player).o.car?.camera !== false)
    )
      return;
    const n = this.list.find(n => n.active && n.o.camera && n.o.camera.main !== false) || this.list.find(n => n.active && n.o.camera);
    if (n) this.look(n);
  }
  look(n) {
    const K = n.o.camera,
      C = this.camera,
      w = n.thing.world,
      target = this.nodes.get(K.target)?.thing || (K.mode && K.mode !== 'fixed' ? this.player : null);
    this.eye = n;
    this.eyeAt = null;
    C.fov = K.fov ?? 55;
    C.ortho = K.flat ? (K.tall ?? 12) : 0;
    C.near = K.near ?? 0.1;
    C.far = K.far ?? 1000;
    if (K.mode === 'follow' && target)
      C.follow(target, { distance: K.distance ?? 8, height: K.height ?? 4, smooth: K.smooth ?? 6, drag: !!K.drag });
    else if (K.mode === 'orbit') C.orbit(target || [0, 1, 0], { distance: K.distance ?? 8 });
    else {
      C.free();
      C.at(...w);
    }
  }
  lens() {
    // cameras that sit still, look at something, or move because their object does
    const S = this.side;
    if (S && !S.t.gone) {
      const w = S.t.world,
        C = this.camera;
      S.x = S.x === undefined ? w[0] : S.x + (w[0] - S.x) * Math.min(1, this.app.dt * 7);
      S.y = S.y === undefined ? w[1] : S.y + (w[1] - S.y) * Math.min(1, this.app.dt * 4);
      if (!C.mode) {
        C.x = S.x;
        C.y = S.y + S.d * 0.12;
        C.z = w[2] + S.d;
        C.target = [S.x, S.y + S.d * 0.06, w[2]];
      }
      return;
    }
    const n = this.eye;
    if (!n || n.thing.gone) return;
    const K = n.o.camera,
      C = this.camera,
      t = n.thing,
      m = K.mode || 'fixed';
    if (C.mode || m === 'follow' || m === 'orbit') return;
    const w = t.world,
      target = m === 'look' && (this.nodes.get(K.target)?.thing || this.player),
      W = this.app.world.xf,
      k = t.k,
      Q = W[k + 7] > 1.5 ? [0, Math.sin(W[k + 5] / 2), 0, Math.cos(W[k + 5] / 2)] : [W[k + 4], W[k + 5], W[k + 6], W[k + 7]],
      at = [...w, ...(target ? target.world : Q)].join();
    if (at === this.eyeAt) return;
    this.eyeAt = at;
    const f = target && !target.gone ? target.world : quat.rotate(Q, [0, 0, 1]).map((v, i) => w[i] + v * 10);
    C.x = w[0];
    C.y = w[1];
    C.z = w[2];
    C.target = [...f];
    const r = quat.rotate(Q, [1, 0, 0]);
    C.roll = target ? 0 : Math.asin(clamp(-r[1], -1, 1)) * -1;
  }
  // ---------- scripts on objects ----------
  begin(made) {
    const fresh = [];
    for (const n of made) {
      if (!n.active || n.begun) continue;
      n.begun = true;
      for (const name in n.o.scripts || {}) {
        const m = this.code.get(name + '.js'),
          K = m?.exports?.default;
        if (!K) {
          if (this.doc.scripts[name + '.js'] === undefined)
            this.note('error', `"${n.thing.name}" uses the script ${name}, which does not exist`, { object: n.id });
          else if (m && typeof K !== 'function') this.note('error', `${name}.js has no "export default class"`, { script: name + '.js' });
          continue;
        }
        let s;
        try {
          s = new K();
        } catch (e) {
          this.fail(e, name + '.js', n, 'start');
          continue;
        }
        Object.defineProperties(s, { $file: { value: name + '.js' }, $off: { value: undefined, writable: true } });
        this.give(s, n);
        const set = n.o.scripts[name];
        for (const k in set) s[k] = this.link(n, set[k], K, k, name);
        n.scripts.set(name, s);
        fresh.push([n, s]);
        for (const e of HEARD) if (typeof s[e] === 'function') this.listen(n, e);
      }
    }
    for (const [n, s] of fresh) if (!n.thing.gone) this.call(n, s, 'start');
  }
  give(s, n) {
    const G = Object.create(this);
    G.owner = n;
    for (const k of ['object', 'game', 'input', 'camera', 'sound', 'ui', 'app'])
      Object.defineProperty(s, k, {
        value: { object: n.thing, game: G, input: this.input, camera: this.camera, sound: this.sound, ui: this.ui, app: this.app }[k],
        configurable: true,
        writable: true,
      });
    Object.defineProperty(s, 'physics', { get: () => this.app.physics, configurable: true });
    Object.defineProperty(s, 'name', { value: n.thing.name, writable: true, configurable: true });
  }
  link(n, v, K, k, script) {
    // names of objects become the objects themselves
    const F = (this.fields ||= new Map()),
      key = script;
    let f = F.get(key);
    if (!f) F.set(key, (f = this.o.fields?.(script + '.js') || {}));
    const def = f[k];
    if (!def || (def.t !== 'ref' && def.t !== 'list') || def.to !== 'object') return structuredClone(v);
    const one = r => {
      if (!r) return null;
      let up = n;
      while (up.up) up = up.up;
      const tag = /#\d+$/.exec(n.id)?.[0] || '',
        q =
          this.nodes.get(r + tag) || this.nodes.get(r) || this.list.find(x => x.id === r || x.id.endsWith('/' + r + tag) || x.o.own === r);
      return q ? q.thing : null;
    };
    return Array.isArray(v) ? v.map(one).filter(Boolean) : one(v);
  }
  each(event, ...a) {
    if (!this.ready) return;
    for (const n of [...this.list])
      if (n.active && n.begun && !n.thing.gone) for (const s of n.scripts.values()) if (s[event]) this.call(n, s, event, ...a);
  }
  tick(dt) {
    this.lastTick = now();
    if (!this.ready || !dt) return;
    for (const s of this.clips) this.play(s, dt);
    this.each('update', dt);
    for (const n of [...this.list]) {
      const t = n.thing;
      if (t.gone || !n.active) continue;
      if (n.o.agent) this.think(n, dt);
      const P = n.o.player || n.o.car;
      if (P) {
        if (n.o.car && t.car) {
          const m = P.drive === false ? null : this.input.move;
          if (m) t.car.drive(m.y, m.x, 0, this.input.down('brake') ? 1 : 0);
        }
        if (n.start && t.y < (P.respawn ?? -20)) this.back(n);
      }
      const S = t.sheet;
      if (S) {
        const v = n.o.player ? t.walker?.move?.[0] || 0 : 0;
        if (n.o.player && Math.abs(v) > 0.1 && S.left !== v < 0) {
          S.left = v < 0;
          this.frame(t, S.now ?? S.frame);
        }
        if (S.fps) {
          S.t += (n.o.player && Math.abs(v) < 0.1 ? 0 : dt) * S.fps;
          const f = n.o.player && Math.abs(v) < 0.1 ? S.frame : Math.floor(S.t) % (S.cols * S.rows);
          if (f !== S.now) {
            S.now = f;
            this.frame(t, f);
          }
        }
      }
      if (n.o.sprite?.face || n.o.text?.face) this.facing(t);
    }
    for (const b of this.binds) {
      if (b.n.thing.gone) continue;
      const v = b.f(this.state);
      if (v !== b.was) {
        b.was = v;
        b.put(v);
      }
    }
  }
  frame(t, f) {
    const S = t.sheet,
      flip = S.flip !== !!S.left;
    t.material.set({ tile: [(flip ? -1 : 1) / S.cols, 1 / S.rows], offset: frameAt(f, S.cols, S.rows, flip) });
  }
  facing(t) {
    const c = this.camera,
      w = t.world;
    t.q = quat.look([c.x - w[0], c.y - w[1], c.z - w[2]]);
  }
  back(n) {
    const t = n.thing;
    t.at(...n.start);
    if (t.b && t.b.type === 'dynamic') {
      t.velocity = { x: 0, y: 0, z: 0 };
      t.b.spinning = [0, 0, 0];
      const r = n.first.turn;
      t.q = quat.euler(r[0] * RAD, r[1] * RAD, r[2] * RAD);
    }
    if (t.walker) t.walker.vy = 0;
    this.send('respawn', t);
  }
  think(n, dt) {
    // walking by itself
    const A = n.o.agent,
      t = n.thing,
      does = A.does || 'chase',
      speed = A.speed ?? 3;
    if (t.poser?.doll) return;
    n.wait -= dt;
    if (does === 'chase') {
      const goal = this.nodes.get(A.target)?.thing || this.player;
      if (!goal || goal.gone) return;
      const d = t.distanceTo(goal),
        near = A.near ?? 1.2,
        sees = !A.sees || d <= A.sees * (n.after ? 1.3 : 1);
      if (sees && !n.after) {
        n.after = goal;
        t.goTo(goal, { speed, near }).catch(() => {});
      } else if (!sees && n.after) {
        n.after = null;
        t.stopWalking();
      }
      if (n.after && d <= near + 0.35) {
        if (!n.there) {
          n.there = true;
          this.fire(n, 'arrive');
        }
      } else n.there = false;
      return;
    }
    if (does === 'stay' || t.walk || n.wait > 0 || n.going) return;
    const W = this.app.ways,
      go = to => {
        if (!to) {
          n.wait = 1;
          return;
        }
        n.going = true;
        t.goTo(to, { speed, near: Math.min(A.near ?? 0.3, 0.6), once: true }).then(() => {
          n.going = false;
          n.wait = (A.wait ?? 1) * (0.6 + Math.random() * 0.8);
        });
      };
    if (does === 'wander')
      go(W ? W.random(n.home, A.range ?? 10) : n.home.map((v, i) => (i === 1 ? v : v + (Math.random() - 0.5) * (A.range ?? 10))));
    else {
      const l = (A.points || []).map(p => this.nodes.get(p)?.thing).filter(p => p && !p.gone);
      if (!l.length) return;
      n.leg = ((n.leg ?? -1) + 1) % l.length;
      go(l[n.leg].world);
    }
  }
  // ---------- timeline animations ----------
  timeline(n, name, q = {}) {
    const A = this.doc.animations[name];
    this.stopClip(n);
    const s = { n, name, A, t: q.from || 0, speed: q.speed ?? 1, loop: q.loop ?? A.loop !== false, ends: null, from: {} };
    s.done = new Promise(r => {
      s.ends = r;
    });
    s.on = A.tracks.map(k => ({ k, n: this.child(n, k.on), base: null }));
    this.clips.add(s);
    n.clip = s;
    this.play(s, 0);
    return s.done;
  }
  stopClip(n) {
    const s = n.clip;
    if (s) {
      this.clips.delete(s);
      n.clip = null;
      s.ends();
    }
  }
  child(n, path) {
    if (!path) return n;
    let c = n;
    for (const p of path.split('/')) {
      c = c.kids.find(k => k.o.name === p || k.o.own === p || k.id === p);
      if (!c) return null;
    }
    return c;
  }
  play(s, dt) {
    s.t += dt * s.speed;
    const L = s.A.length || 1;
    let end = false;
    if (s.loop) s.t %= L;
    else if (s.t >= L) {
      s.t = L;
      end = true;
    }
    for (const c of s.on) if (c.n && !c.n.thing.gone) pose(c.n, c.k, s.t, c.n === s.n);
    if (end) {
      this.clips.delete(s);
      if (s.n.clip === s) s.n.clip = null;
      s.ends();
      this.fire(s.n, 'end', s.name);
    }
  }

  // ---------- what scripts call ----------
  find(name) {
    const w = String(name),
      n =
        this.nodes.get(w) ||
        this.list.find(n => !n.thing.gone && n.thing.name === w) ||
        this.list.find(n => !n.thing.gone && n.o.name.toLowerCase() === w.toLowerCase());
    return n && !n.thing.gone ? n.thing : null;
  }
  findAll(tag) {
    return this.list.filter(n => !n.thing.gone && n.active && (n.tag === tag || n.o.name === tag || n.o.prefab === tag)).map(n => n.thing);
  }
  get objects() {
    return this.list.filter(n => !n.thing.gone).map(n => n.thing);
  }
  spawn(prefab, at, o = {}) {
    const P = this.doc.prefabs[prefab];
    if (!P) throw new Error(`There is no prefab "${prefab}"`);
    const view = viewOf(this.doc, 'prefab:' + prefab),
      tag = '#' + ++this.count,
      made = this.make(view, view.order, o.parent ? nodeOf.get(o.parent) : null, tag),
      n = made[0],
      t = n.thing;
    if (at) {
      const p = spot(at);
      t.at(p[0], p[1], p[2]);
      n.first.at = [...p];
    }
    if (o.turnY !== undefined) t.turnY = o.turnY;
    if (o.scale) t.scale = o.scale;
    if (o.name) t.name = o.name;
    n.o = { ...n.o, prefab };
    this.settle();
    this.finish(made);
    if (o.set) for (const k in o.set) t[k] = o.set[k];
    if (o.velocity) t.velocity = o.velocity;
    this.begin(made);
    this.seen?.('spawn', prefab);
    return t;
  }
  async load(scene) {
    if (this.going_) return;
    if (!this.doc.scenes[scene]) throw new Error(`There is no scene "${scene}"`);
    this.going_ = true;
    try {
      this.seen?.('scene', scene);
      const up = this.app.skip ? null : await this.ui.fade('#000', 0.25);
      await this.open(scene);
      if (up) up();
    } finally {
      this.going_ = false;
    }
  }
  async restart() {
    if (this.going_) return;
    this.going_ = true;
    try {
      for (const k in this.state) delete this.state[k];
      Object.assign(this.state, this.fresh);
      this.seen?.('scene', this.scene);
      await this.open(this.scene, true);
    } finally {
      this.going_ = false;
    }
  }
  send(message, data) {
    for (const n of [...this.list]) if (!n.thing.gone && n.active) this.tell(n, message, data);
    return this;
  }
  timer(f) {
    const n = this.owner;
    if (n) n.timers.add(f);
    return () => {
      f();
      n?.timers.delete(f);
    };
  }
  after(s, f) {
    const n = this.owner;
    let stop;
    const go = () => {
      n?.timers.delete(stop);
      try {
        const r = f();
        r?.catch?.(e => {
          if (e !== GONE) this.fail(e, scriptIn(e?.stack, this.doc) || 'Script', n);
        });
      } catch (e) {
        if (e !== GONE) this.fail(e, scriptIn(e?.stack, this.doc) || 'Script', n);
      }
    };
    stop = this.app.after(s, go);
    n?.timers.add(stop);
    return stop;
  }
  every(s, f) {
    const n = this.owner;
    let bad = false;
    const stop = this.app.every(Math.max(s, 0.001), () => {
      if (bad) return;
      try {
        f();
      } catch (e) {
        bad = true;
        if (e !== GONE) this.fail(e, scriptIn(e?.stack, this.doc) || 'Script', n);
      }
    });
    n?.timers.add(stop);
    return stop;
  }
  wait(s) {
    const n = this.owner;
    return new Promise((ok, no) => {
      this.app.after(s, () => (n && n.thing.gone ? no(GONE) : ok()));
    });
  }
  burst(fx, at, o) {
    this.app.burst(fx, need(at, 'burst()'), o);
    return this;
  }
  sfx(name, o) {
    const c = soundOf(this.app, name, this.files);
    this.seen?.('sound', name);
    return c ? c.play(o) : null;
  }
  shake(p, s) {
    this.camera.shake(p, s);
    return this;
  }
  toast(t, s) {
    this.seen?.('toast', t);
    return this.ui.toast(String(t), s);
  }
  menu(t, i, o) {
    this.seen?.('menu', t);
    return this.ui.menu(t, i, o);
  }
  pause() {
    this.app.pause();
    return this;
  }
  resume() {
    this.app.resume();
    return this;
  }
  raycast(from, dir, max) {
    const h = this.app.raycast(spot(from), dir, max);
    if (h) {
      let t = h.thing;
      while (t && !nodeOf.has(t)) t = t.up;
      h.thing = t || h.thing;
    }
    return h;
  }
  near(p, r, tag) {
    const q = spot(p);
    return this.list
      .filter(
        n =>
          !n.thing.gone &&
          n.active &&
          (!tag || n.tag === tag || n.o.name === tag || n.o.prefab === tag) &&
          Math.hypot(...n.thing.world.map((v, i) => v - q[i])) <= r,
      )
      .map(n => n.thing);
  }
  save(k, v) {
    const m = this.o.memory;
    if (m) {
      m.set(k, v);
      return true;
    }
    return this.app.save(this.doc.name + ':' + k, v);
  }
  saved(k, d = null) {
    const m = this.o.memory;
    if (m) {
      const v = m.get(k);
      return v === undefined ? d : v;
    }
    return this.app.saved(this.doc.name + ':' + k, d);
  }
  fade(c, s) {
    return this.ui.fade(c, s);
  }
  music(f, o) {
    this.files.url(f).then(u => u && this.app.sound.music(u, o));
  }
  stopMusic() {
    this.app.sound.stopMusic();
  }
  join(room, o = {}) {
    const u = this.set('roomUrl'),
      k = this.set('roomKey');
    return this.app.join(room, { ...(u && k ? { supabase: { url: u, key: k } } : {}), ...o }).then(r => (this.room = r));
  }

  bye(n, closing) {
    if (n.byed) return;
    n.byed = true;
    if (!closing) for (const s of n.scripts.values()) this.call(n, s, 'removed');
    for (const f of n.timers) f();
    n.timers.clear();
    if (n.clip) this.stopClip(n);
    n.voice?.stop?.();
    const p = n.parts;
    p.light?.calm?.();
    p.light?.remove();
    p.particles?.remove?.();
    if (p.trail) {
      p.trail.on = false;
      this.app.after(1.5, () => p.trail.remove());
    }
    p.grass?.remove?.();
    p.scatter?.remove?.();
    p.ui?.remove?.();
    this.pools?.delete(n);
    if (n.thing.walker?.remove && n.thing.walker.P) n.thing.walker.remove();
    if (!closing) {
      this.list = this.list.filter(q => q !== n);
      this.nodes.delete(n.id);
      if (n.up) n.up.kids = n.up.kids.filter(k => k !== n);
    }
  }
  wake(n, on) {
    if (n.active === on) return;
    n.off = !on;
    const go = m => {
      const show = !hiddenBy(m);
      if (m.active === show) {
        m.kids.forEach(go);
        return;
      }
      m.active = show;
      m.thing.visible = show;
      if (m.thing.b) m.thing.b.enabled = show;
      if (m.parts.light) m.parts.light.on = show;
      if (m.parts.ui) m.parts.ui.visible = show;
      if (m.parts.particles) m.parts.particles.on = show && m.o.particles?.on !== false;
      m.kids.forEach(go);
    };
    go(n);
    if (on) {
      const l = [];
      const all = m => {
        if (m.active) l.push(m);
        m.kids.forEach(all);
      };
      all(n);
      this.settle();
      for (const m of l) this.equip(m);
      this.begin(l);
    }
  }
}
export function pose(n, track, t, root) {
  // put one track's value on an object
  const v = valueAt(track.keys, t),
    T = n.thing,
    F = n.first;
  if (v === undefined) return;
  const p = track.path;
  if (p === 'at' || p === 'turn') {
    const v0 = root ? valueAt(track.keys, 0) : null,
      w = v.map((x, i) => (v0 ? F[p][i] + x - v0[i] : x));
    if (p === 'at') T.at(w[0], w[1], w[2]);
    else {
      T._r = w.map(x => x * RAD);
      T.wr();
    }
    return;
  }
  if (p === 'scale') {
    T.scale = root ? (F.scale * v) / (valueAt(track.keys, 0) || 1) : v;
    return;
  }
  if (p === 'on') {
    T.visible = v;
    return;
  }
  const [a, b] = p.split('.'),
    L = n.parts.light;
  if (a === 'light' && L) {
    if (b === 'angle') L.angle = v * RAD;
    else if (b in L) L[b] = v;
    return;
  }
  if (a === 'camera' && n.game) {
    if (n.game.eye === n && b === 'fov') n.game.camera.fov = v;
    return;
  }
  if (b === 'color') {
    T.color = v;
    return;
  }
  if (b === 'size') {
    T.size = Array.isArray(v) ? (v.length === 2 ? [v[0], v[1], 1] : v) : v;
    return;
  }
  if (b === 'alpha') {
    T.alpha = v;
    return;
  }
  if (b === 'volume' && n.voice) {
    n.voice.volume = v;
    return;
  }
  if (b === 'rate' && n.parts.particles) {
    n.parts.particles.rate = v;
    return;
  }
  if (a === 'mesh' && b === 'glow') T.paint({ glowPower: v });
  else if (a === 'mesh' && ['rough', 'metal'].includes(b)) T.paint({ [b]: v });
  else if (n.parts.ui && b === 'value') n.parts.ui.value = v;
}
const GONE = Symbol('gone'),
  HEARD = ['hit', 'leave', 'tap', 'press', 'release', 'over', 'out'],
  SHAPE = { auto: undefined, mesh: 'model' };
const moves = n =>
  !!(n.o.player || n.o.car || n.o.agent || (n.o.body && n.o.body.type !== 'fixed') || n.o.animator || (n.up && moves(n.up)));
const hiddenBy = n => {
  for (let q = n; q; q = q.up) if (q.off) return true;
  return false;
};
const showValue = v =>
  typeof v === 'number'
    ? Number.isInteger(v)
      ? String(v)
      : String(Math.round(v * 10) / 10)
    : v === undefined || v === null
      ? '0'
      : String(v);
const show = v => {
  if (typeof v === 'string') return v;
  if (v instanceof Error) return v.message;
  if (v instanceof Thing) return `[${v.name} at ${v.world.map(x => Math.round(x * 100) / 100).join(', ')}]`;
  try {
    const s = JSON.stringify(v, (k, x) => (x instanceof Thing ? `[${x.name}]` : typeof x === 'number' ? Math.round(x * 1000) / 1000 : x));
    return s === undefined ? String(v) : s.length > 600 ? s.slice(0, 600) + '...' : s;
  } catch {
    return String(v);
  }
};
const lineOf = (stack, script) => {
  if (!stack || !script) return undefined;
  const m = new RegExp(script.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ':(\\d+)').exec(stack);
  return m ? +m[1] : undefined;
};
const scriptIn = (stack, doc) => stack && Object.keys(doc.scripts).find(n => stack.includes(n + ':'));
const plain = m => {
  let k;
  if (
    (k =
      /Cannot read properties of (null|undefined) \(reading '(\w+)'\)/.exec(m) ||
      /(?:null|undefined) is not an object \(evaluating '(?:[\w.]+\.)?(\w+)'\)/.exec(m))
  )
    return `tried to use .${k[2] || k[1]} of something that is empty (${/undefined/.test(m) ? 'undefined' : 'null'})`;
  if ((k = /Cannot set properties of (null|undefined) \(setting '(\w+)'\)/.exec(m)))
    return `tried to set .${k[2]} on something that is empty (${k[1]})`;
  return m;
};
export function fileRefs(doc, o) {
  const out = [];
  const see = (fields, v) => {
    for (const k in fields) if (v?.[k] && ['model', 'image', 'sound', 'hdr'].includes(fields[k].to) && doc.files[v[k]]) out.push(v[k]);
  };
  for (const p in PARTS)
    if (o[p]) {
      see(PARTS[p].fields, o[p]);
      const m = o[p].material && doc.materials[o[p].material];
      if (m) see(PARTS.mesh.fields, m);
    }
  return out;
}
export { nodeOf, Tachyon, under, isOff, worldOf, mainPart };
