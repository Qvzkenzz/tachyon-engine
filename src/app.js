// The one object you talk to.
import { World } from './world.js';
import { Core } from './core.js';
import './squeeze.js';
import { GPU } from './gpu.js';
import { GL } from './gl.js';
import { Thing, Group, Light } from './thing.js';
import { shapes } from './shapes.js';
import { Camera } from './camera.js';
import { Input } from './input.js';
import { Sound } from './sound.js';
import { UI } from './ui.js';
import { Sheet, Layer, Pic, Box, Line2, Label, Sprites } from './two.js';
import { loadGLTF, simplify, parseHDR, Model, fit } from './gltf.js';
import { loadPhysics } from './physics.js';
import { looks, mean } from './looks.js';
import { ways } from './ways.js';
import { heroes } from './hero.js';
import { net } from './net.js';
import { land } from './land.js';
import { color, linear, norm, clamp, lerp, smoothstep, pack8, quat, toLinear } from './math.js';

const MATERIAL = [
  'rough',
  'metal',
  'glow',
  'glowPower',
  'map',
  'normalMap',
  'roughMap',
  'glowMap',
  'aoMap',
  'bump',
  'ao',
  'cut',
  'see',
  'sides',
  'unlit',
  'toon',
  'leaf',
  'coat',
  'coatRough',
  'tile',
  'offset',
  'surface',
  'shape',
  'values',
  'wet',
];
const EASE = {
  linear: t => t,
  in: t => t ** 3,
  out: t => 1 - (1 - t) ** 3,
  inOut: t => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2),
  back: t => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2,
  elastic: t => (t <= 0 ? 0 : t >= 1 ? 1 : 2 ** (-10 * t) * Math.sin((t * 10 - 0.75) * 2.0944) + 1),
  bounce: t => {
    const n = 7.5625,
      d = 2.75;
    return t < 1 / d
      ? n * t * t
      : t < 2 / d
        ? n * (t -= 1.5 / d) * t + 0.75
        : t < 2.5 / d
          ? n * (t -= 2.25 / d) * t + 0.9375
          : n * (t -= 2.625 / d) * t + 0.984375;
  },
};
const KIND = { glow: 0, dot: 1, smoke: 2, sparkle: 3, ring: 4, square: 5, star: 6 };
// ready-made particle effects
const FX = {
  sparks: {
    count: 26,
    life: [0.25, 0.7],
    speed: [3, 9],
    size: [0.09, 0.02],
    gravity: 12,
    drag: 1,
    color: ['#fff3c4', '#ff7a1a'],
    kind: 'dot',
    add: 1,
    stretch: 1,
    bright: 5,
  },
  dust: {
    count: 14,
    life: [0.4, 0.9],
    speed: [0.4, 1.8],
    size: [0.25, 0.8],
    gravity: -0.4,
    drag: 3,
    color: ['#cbb9a2aa', '#cbb9a200'],
    kind: 'smoke',
    spread: 0.9,
  },
  smoke: {
    count: 10,
    life: [1, 2.4],
    speed: [0.5, 1.6],
    size: [0.5, 2.2],
    gravity: -1,
    drag: 1.2,
    color: ['#5a5a60cc', '#8a8a9000'],
    kind: 'smoke',
    spread: 0.5,
    spin: 0.2,
  },
  fire: {
    count: 16,
    life: [0.3, 0.8],
    speed: [0.8, 2.4],
    size: [0.55, 0.08],
    gravity: -3,
    drag: 0.6,
    color: ['#ffb040', '#ff2a00'],
    kind: 'glow',
    add: 1,
    bright: 3,
    spread: 0.35,
    radius: 0.15,
  },
  magic: {
    count: 22,
    life: [0.5, 1.2],
    speed: [0.6, 3],
    size: [0.26, 0.02],
    gravity: -1,
    drag: 1.6,
    color: ['#9ff0ff', '#7a5cff'],
    kind: 'sparkle',
    add: 1,
    bright: 4,
    spin: 0.5,
  },
  confetti: {
    count: 60,
    life: [1.4, 2.8],
    speed: [4, 9],
    size: [0.16, 0.14],
    gravity: 7,
    drag: 1.6,
    color: 'party',
    kind: 'square',
    spin: 1,
  },
  stars: {
    count: 16,
    life: [0.5, 1],
    speed: [2, 5],
    size: [0.3, 0.05],
    gravity: 5,
    drag: 1,
    color: ['#ffe066', '#ffb020'],
    kind: 'star',
    spin: 0.6,
    bright: 1.5,
  },
  splash: {
    count: 26,
    life: [0.35, 0.9],
    speed: [2, 6],
    size: [0.12, 0.04],
    gravity: 14,
    drag: 0.4,
    color: ['#dff6ff', '#8fd3ff'],
    kind: 'dot',
    spread: 0.45,
  },
  ring: {
    count: 1,
    life: [0.5, 0.5],
    speed: [0, 0],
    size: [0.3, 5],
    gravity: 0,
    drag: 0,
    color: ['#ffffffcc', '#ffffff00'],
    kind: 'ring',
    add: 1,
    bright: 1,
  },
  bubbles: {
    count: 10,
    life: [1, 2.2],
    speed: [0.3, 1],
    size: [0.1, 0.22],
    gravity: -1.4,
    drag: 1,
    color: ['#ffffff66', '#ffffff22'],
    kind: 'ring',
  },
  snow: {
    count: 1,
    life: [7, 10],
    speed: [0.1, 0.5],
    size: [0.09, 0.09],
    gravity: 0.1,
    drag: 0.2,
    color: ['#ffffff', '#ffffffcc'],
    kind: 'dot',
    radius: 14,
    down: true,
  },
  rain: {
    count: 3,
    life: [0.8, 1.1],
    speed: [16, 20],
    size: [0.03, 0.03],
    gravity: 4,
    drag: 0,
    color: ['#bcd6ea88', '#bcd6ea55'],
    kind: 'dot',
    stretch: 1,
    radius: 13,
    down: true,
    spread: 0.02,
  },
};
const SKIES = {
  day: { sun: [38, 55], clouds: 0.42 },
  morning: { sun: [13, 80], clouds: 0.4, haze: 1.6 },
  sunset: { sun: [5.5, 250], clouds: 0.52, haze: 2.4 },
  dusk: { sun: [0.4, 255], clouds: 0.4, haze: 1.8, exposure: 1.5 },
  night: { night: true, sun: [42, 140], clouds: 0.3 },
  overcast: { sun: [50, 60], clouds: 1.05, sunPower: 0.25, haze: 5 },
  clear: { sun: [48, 40], clouds: 0 },
  space: { space: true, sun: [30, 60] },
  studio: { studio: true },
};
const VERSION = '2.1.0',
  wait = s => new Promise(r => setTimeout(r, s * 1000)),
  base = import.meta.url;

export async function create(target, o = {}) {
  if (target && typeof target === 'object' && !(target instanceof HTMLElement)) {
    o = target;
    target = o.canvas || o.in;
  }
  if (typeof target === 'string') target = document.querySelector(target);
  let c = target;
  if (!(c instanceof HTMLCanvasElement)) {
    c = document.createElement('canvas');
    c.style.cssText = target ? 'display:block;width:100%;height:100%' : 'display:block;position:fixed;inset:0;width:100%;height:100%';
    if (!target) document.body.style.margin = 0;
    (target || document.body).append(c);
  }
  const phone = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 1100,
    q = o.quality && o.quality !== 'auto' ? o.quality : phone ? 'medium' : 'high',
    S = { ...PRESET[q] };
  for (const k of [
    'shadows',
    'shadowSize',
    'cascades',
    'shadowDistance',
    'shadowEvery',
    'softShadows',
    'msaa',
    'post',
    'hdr',
    'ao',
    'capacity',
    'transparent',
    'lowPower',
    'dpr',
    'lodBias',
    'minSize',
    'occlusion',
    'squeeze',
    'small',
    'scale',
    'crisp',
  ])
    if (o[k] !== undefined) S[k] = o[k];
  if (o.transparent && o.post === undefined) S.post = false;
  const fell = phone && (!o.quality || o.quality === 'auto') && o.guard !== false ? await guard() : 0;
  if (fell) {
    S.dpr = Math.min(S.dpr, [2, 1.5, 1.25, 1][fell]);
    S.shadowSize = Math.min(S.shadowSize, 1024);
    S.cascades = 1;
    if (fell > 1) {
      S.msaa = 1;
      S.squeeze = true;
    }
    if (fell > 2) S.shadows = false;
    console.info(`Tachyon: the page did not close properly last time, so it starts lighter (step ${fell} of 3).`);
  }
  // iPads and iPhones start with WebGL 2, because Safari's WebGPU lost memory with every picture until late 2026 (WebKit bugs 303203 and 329399). backend: 'webgpu' asks for it anyway.
  const want = o.backend || 'auto';
  let r = null,
    why = '';
  const gpu = async () => {
    try {
      r = await GPU.make(c, S);
    } catch (e) {
      why = ' ' + e.message;
    }
  };
  if (want === 'webgpu' || (want === 'auto' && !APPLE)) await gpu();
  if (!r && want !== 'webgpu') r = GL.make(c, S);
  if (!r && want === 'auto' && APPLE) await gpu();
  if (!r) throw new Error('Tachyon: this browser has neither WebGPU nor WebGL 2, so it cannot draw.' + why);
  const app = new App(c, r, S, { ...o, quality: o.quality || 'auto', preset: q });
  app.fell = fell;
  if (o.sky !== undefined) app.sky(o.sky);
  if (o.physics) await app.usePhysics(o.physics === true ? {} : o.physics);
  if (o.start !== false) app.start();
  return app;
}
// If a phone or tablet closed the page because it ran out of memory, there was no goodbye. The next start then asks for less.
// Each open page holds a lock with its own name, so a page that is still open somewhere is never taken for one that died.
async function guard() {
  if (guard.fell !== undefined) return guard.fell;
  guard.fell = 0; // one answer for each page, however many apps it makes
  try {
    const K = 'tachyon:alive:' + location.pathname,
      L = navigator.locks,
      id = 'tachyon:' + Math.random().toString(36).slice(2),
      put = o => localStorage.setItem(K, JSON.stringify(o)),
      g = JSON.parse(localStorage.getItem(K) || 'null'),
      now = Date.now();
    if (g?.open && L?.query && (await L.query()).held.some(l => l.name === g.id)) return 0;
    const quick = g?.open && now - g.t < 36e5,
      fell = (guard.fell = Math.min(3, Math.max(0, (g?.fell || 0) + (quick ? 1 : g && !g.open && g.long ? -1 : 0))));
    let from = now,
      let_go = null;
    const hold = () => {
        if (L?.request && !let_go)
          L.request(
            id,
            () =>
              new Promise(r => {
                let_go = r;
              }),
          ).catch(() => {});
      },
      beat = open => put({ open, id, t: Date.now(), fell, long: Date.now() - from > 18e4 }),
      bye = () => {
        beat(false);
        let_go?.();
        let_go = null;
      };
    hold();
    beat(true);
    let timer = setInterval(() => {
      if (!document.hidden) beat(true);
    }, 5000);
    addEventListener('pagehide', () => {
      clearInterval(timer);
      timer = 0;
      bye();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) beat(false);
      else {
        hold();
        beat(true);
      }
    });
    addEventListener('pageshow', e => {
      if (e.persisted) {
        from = Date.now();
        hold();
        beat(true);
        timer ||= setInterval(() => {
          if (!document.hidden) beat(true);
        }, 5000);
      }
    });
    return fell;
  } catch {
    return 0;
  } // storage is switched off
}
const APPLE =
  typeof navigator !== 'undefined' &&
  (/iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.platform)));
const PRESET = {
  low: {
    shadowSize: 1024,
    cascades: 1,
    shadowDistance: 45,
    shadowEvery: [2],
    softShadows: false,
    ao: false,
    msaa: 1,
    dpr: 1.5,
    hdr: false,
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
    hdr: false,
  },
  high: { shadowSize: 2048, cascades: 3, shadowDistance: 80, shadowEvery: [1, 2, 3], ao: true, msaa: 4, dpr: 2 },
  ultra: { shadowSize: 4096, cascades: 4, shadowDistance: 140, shadowEvery: [1, 1, 2, 2], ao: true, msaa: 4, dpr: 3 },
};

export class App {
  constructor(canvas, renderer, set, opt) {
    this.canvas = canvas;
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
    this.byEntity = new Map();
    this.family = new Set();
    this.familyOrder = null;
    this.ending = new Set();
    this.tweens = new Set();
    this.timers = new Set();
    this.emitters = new Set();
    this.labels = new Set();
    this.extras = new Set();
    this.cache = new Map();
    this.mcache = new Map();
    this.meshes = {};
    this.dirty = 3;
    this.loading = { done: 0, total: 0 };
    this.assets = new Map();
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
    this.top.order = 1000;
    this.world.lists = [];
    const d = (this.dot =
        typeof OffscreenCanvas !== 'undefined'
          ? new OffscreenCanvas(64, 64)
          : Object.assign(document.createElement('canvas'), { width: 64, height: 64 })),
      g = d.getContext('2d'),
      G = g.createRadialGradient(32, 32, 0, 32, 32, 31);
    G.addColorStop(0, '#fff');
    G.addColorStop(0.4, 'rgba(255,255,255,.8)');
    G.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = G;
    g.fillRect(0, 0, 64, 64);
    this.camera = new Camera(this);
    this.sound = new Sound(this);
    this.input = new Input(this);
    this.ui = new UI(this);
    this.shapes = shapes;
    this.sky('day', true);
    this.world.force3D = false;
    this.watch();
    this.resize();
    this.ro = new ResizeObserver(() => {
      this.resize();
      this.wake();
    });
    this.ro.observe(canvas);
    this.hid = () => {
      this.last = 0;
    };
    document.addEventListener('visibilitychange', this.hid);
  }
  watch() {
    this.renderer.wake = () => this.wake();
    this.renderer.lostCall = async () => {
      console.warn('Tachyon: the graphics device was reset. Rebuilding the picture.');
      for (let i = 0; i < 5; i++) {
        await wait(0.3 * (i + 1));
        try {
          const r = this.renderer.kind === 'WebGPU' ? await GPU.make(this.canvas, this.world.set) : GL.make(this.canvas, this.world.set);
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
        } catch {}
      }
      console.error('Tachyon: the graphics device did not come back.');
    };
  }
  get backend() {
    return this.renderer.kind;
  }
  // how it is running here, in a few lines of text you can copy
  report() {
    const S = this.world.set,
      R = this.renderer,
      n = navigator;
    return [
      `Tachyon ${VERSION}, ${R.kind}, ${R.chip || 'chip not told'}`,
      `${this.width}x${this.height} at ${this.dpr}, picture ${Math.round((S.scale || 1) * 100)}%, ${this.opt.quality === 'auto' ? 'auto ' + this.opt.preset : this.opt.quality}${this.fell ? ', lighter start ' + this.fell : ''}`,
      `${Math.round(this.fps)} a second, ${this.cost.toFixed(2)} ms of processor, about ${this.memory} MB, late ${Math.round((R.late || 0) * 100)}%`,
      `${this.world.items} things, ${R.stats?.draws ?? this.world.draws} draws, shadows ${S.shadows ? S.cascades + 'x' + S.shadowSize : 'off'}, smooth edges ${S.msaa}, core ${this.world.core ? 'on' : 'off'}`,
      n.userAgent,
    ].join('\n');
  }
  get memory() {
    return Math.round((this.renderer.memory + (this.world.core?.memory.buffer.byteLength || 0)) / 1e6);
  } // about how much is in use, in megabytes
  resize() {
    const c = this.canvas,
      w = c.clientWidth || c.width,
      h = c.clientHeight || c.height,
      d = this.opt.pixels ? 1 : Math.min(devicePixelRatio || 1, this.world.set.dpr || 2);
    const W = this.opt.pixels ? c.width : Math.max(1, Math.round(w * d)),
      H = this.opt.pixels ? c.height : Math.max(1, Math.round(h * d));
    if (c.width !== W) c.width = W;
    if (c.height !== H) c.height = H;
    const changed = this.width !== w || this.height !== h || this.dpr !== d;
    this.width = this.opt.pixels ? c.width : w;
    this.height = this.opt.pixels ? c.height : h;
    this.dpr = this.world.dpr = d;
    this.dirty = 2;
    if (changed) this.calls_('resize');
  }
  calls_(n) {
    this.hooks?.[n]?.forEach(f => f());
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
    const tick = now => {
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
      const raw = this.last ? (now - this.last) / 1000 : 1 / 60;
      if (this.opt.maxFps && raw < 1 / this.opt.maxFps - 0.002) return;
      this.last = now;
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
      this.calls = this.calls.filter(x => x !== f);
    };
  } // f(dt, time) before every picture
  fixed(f) {
    this.fixedCalls.push(f);
    return () => {
      this.fixedCalls = this.fixedCalls.filter(x => x !== f);
    };
  } // f(1/60) with every physics step
  wake() {
    this.dirty = Math.max(this.dirty, 2);
  }
  frame(raw = 1 / 60) {
    const t0 = performance.now(),
      W = this.world,
      dt = (this.dt = this.paused ? 0 : raw * this.speed);
    this.time += dt;
    W.time = this.time;
    W.dt = dt;
    this.frames++;
    this.input.begin();
    if (this.timers.size && dt)
      for (const t of [...this.timers])
        if (this.time >= t.at) {
          if (t.every) {
            t.at += t.every;
            if (t.at < this.time) t.at = this.time + t.every;
          } else this.timers.delete(t);
          t.f();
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
        const deep = t => {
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
    if (this.ending.size)
      for (const t of [...this.ending])
        if (this.time >= t.ends) {
          this.ending.delete(t);
          if (t.ends) t.fire('end', t.playing);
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
    const busy =
      !this.opt.lazy ||
      this.dirty > 0 ||
      W.moved ||
      W.itHi >= W.itLo ||
      W.matHi >= W.matLo ||
      L.some(l => l.dirty) ||
      this.tweens.size ||
      W.fns.some(f => f.on) ||
      W.anims.some(a => a.speed > 0.001) ||
      W.partEnd > this.time ||
      this.moving();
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
    const c = this.world.camera,
      k = c.eye.join() + c.target.join() + c.fov + this.view.x + ',' + this.view.y + ',' + this.view.zoom + this.view.angle,
      m = k !== this.seen;
    this.seen = k;
    return m;
  }
  // Keep it smooth. When the graphics chip can't keep up, the 3D picture gets a little smaller and is sharpened back up, one small
  // step at a time. If that isn't enough, the dearest extras go first. A step that turned out too much is not tried again for a while.
  adapt(raw) {
    this.fps += (1 / Math.max(raw, 1e-3) - this.fps) * 0.06;
    if (this.opt.quality !== 'auto' || this.opt.lazy) return;
    const S = this.world.set,
      R = this.renderer,
      A = (this.pace ||= { slow: 0, quick: 0, rest: 90, wait: 300, top: 1, log: [] }),
      s = S.scale || 1;
    if (A.rest-- > 0) return;
    const behind = raw > 1 / 50 && (this.cost < 9 || R.late > 0.5);
    A.slow = behind ? A.slow + 1 : Math.max(0, A.slow - 0.6);
    A.quick = raw < 1 / 56 && R.late < 0.4 ? A.quick + 1 : Math.max(0, A.quick - 4);
    if (A.slow > 18) {
      A.slow = 0;
      A.quick = 0;
      A.rest = 30;
      if (A.rose) {
        A.top = A.rose;
        A.wait = Math.min(A.wait * 2, 7200);
        A.rose = 0;
      }
      if (s > 0.61) S.scale = Math.max(0.6, Math.round((s - (R.late > 0.8 ? 0.14 : 0.08)) * 100) / 100);
      else if (S.ao) S.ao = false;
      else if (this.world.air) this.world.air = null;
      else if (S.softShadows !== false) S.softShadows = false;
      else if (S.cascades > 1) {
        S.cascades--;
        this.world.shadowAge++;
      } else if (S.msaa > 1 && s <= 0.61 && R.late > 0.7) S.msaa = 1;
    } else if (A.quick > A.wait && s < 1) {
      A.quick = 0;
      A.rest = 20;
      A.rose = s;
      S.scale = Math.min(1, Math.round((s + 0.08) * 100) / 100);
    } else if (A.rose && A.quick > 120) A.rose = 0;
  }

  // ---------- things ----------
  mesh(geo) {
    return this.world.addMesh(geo);
  }
  material(props) {
    return this.world.addMaterial(this.maps(props));
  }
  maps(p) {
    const o = { ...p };
    for (const [k, data] of [
      ['map', false],
      ['glowMap', false],
      ['normalMap', true],
      ['roughMap', true],
      ['aoMap', true],
    ])
      if (o[k]) {
        const had = o[k].srgb !== undefined;
        o[k] = this.texture(o[k], { data, pixel: p.pixel, wrap: p.wrap });
        if (!had && o[k].loose === undefined) o[k].loose = true;
      }
    delete o.pixel;
    delete o.wrap;
    return o;
  }
  materialFor(p) {
    const key =
      MATERIAL.filter(k => p[k] !== undefined && p[k] !== null)
        .map(k => {
          const v = p[k];
          return k + ':' + (typeof v === 'function' || (v && typeof v === 'object' && !Array.isArray(v)) ? this.idOf(v) : v);
        })
        .join('|') || 'plain';
    let m = this.mcache.get(key);
    if (!m) {
      const o = {};
      for (const k of [...MATERIAL, 'pixel', 'wrap']) if (p[k] !== undefined && p[k] !== null) o[k] = p[k];
      this.mcache.set(key, (m = this.material(o)));
    }
    return m;
  }
  idOf(o) {
    const m = (this.ids ||= new WeakMap());
    let i = m.get(o);
    if (!i) m.set(o, (i = '#' + (this.idn = (this.idn || 0) + 1)));
    return i;
  }
  seeThrough(m) {
    return (m.ghost ||= this.world.addMaterial({ ...m.v, see: true }));
  }
  texture(src, o = {}) {
    // a file name, picture, canvas or video frame
    if (src && src.id !== undefined && 'srgb' in src) return src;
    if (src?.texture?.eye) return src.texture;
    const W = this.world,
      key = (typeof src === 'string' ? src : this.idOf(src)) + (o.data ? 'd' : '') + (o.pixel ? 'p' : '') + (o.wrap || '');
    let t = this.cache.get(key);
    if (t) return t;
    if (src instanceof Picture) src = src.bitmap;
    if (typeof src !== 'string') {
      t = W.addTexture(src, o);
      this.cache.set(key, t);
      return t;
    }
    t = W.addTexture({ data: new Uint8Array(o.data ? [128, 128, 255, 255] : [190, 190, 190, 255]), width: 1, height: 1 }, o);
    this.cache.set(key, t);
    this.load(src)
      .then(p => {
        mean(Object.assign(t, { source: p.bitmap }));
        W.setTexture(t, p.bitmap);
        this.wake();
      })
      .catch(e => console.error(e.message));
    return t;
  }
  place(t, o) {
    if (o.at) [t.x, t.y, t.z] = o.at.world || o.at;
    else {
      if (o.x) t.x = o.x;
      if (o.y) t.y = o.y;
      if (o.z) t.z = o.z;
    }
    if (o.scale !== undefined) t.scale = o.scale;
    if (o.turnX || o.turnY || o.turnZ) {
      t._r = [o.turnX || 0, o.turnY || 0, o.turnZ || 0];
      t.wr();
    }
    if (o.q) t.q = o.q;
    if (o.color !== undefined) t.color = o.color;
    if (o.alpha !== undefined) t.alpha = o.alpha;
    if (o.shadow === false) t.shadow = false;
    if (o.visible === false) t.visible = false;
    if (o.name) t.name = o.name;
    if (o.up) o.up.add(t);
    for (const k of ['tap', 'press', 'over', 'out', 'hit', 'drag']) if (o['on' + k]) t.on(k, o['on' + k]);
    if (o.body) {
      if (this.physics) this.physics.add(t, o.body);
      else {
        this.waitBodies ||= [];
        this.waitBodies.push([t, o.body]);
        if (!this.warned) {
          this.warned = true;
          queueMicrotask(
            () => this.physics || console.warn('Tachyon: a thing has a body, but physics is off. Use create({ physics: true }).'),
          );
        }
      }
    }
    return t;
  }
  // app.add(mesh, { material... }) or app.add(model, {...}), or a list of parts
  add(what, o = {}) {
    if (what instanceof Thing) return what;
    if (typeof what === 'string') {
      if (shapes[what] && this[what]) return this[what](o);
      throw new Error(
        `Tachyon: add() needs a loaded model or a shape, not "${what.slice(0, 40)}". Load the file first: app.add(await app.load('tree.glb')).`,
      );
    }
    if (!what) throw new Error('Tachyon: add() was given nothing. Did the model finish loading? Use await app.load(...).');
    const W = this.world,
      t = new Thing(this, W.entity());
    this.byEntity.set(t.e, t);
    const s = Array.isArray(o.size) ? o.size : [o.size ?? 1, o.size ?? 1, o.size ?? 1],
      own = MATERIAL.some(k => o[k] !== undefined);
    if (what instanceof Model) {
      t.model = what;
      t.kind = 'model';
      let j = 0;
      if (what.skin) {
        const a = (t.anim = {
          clip: what.clips.get('rest'),
          start: this.time,
          speed: 1,
          loop: true,
          at: W.addJoints(what.skin.joints),
          joints: what.skin.joints,
          fade: 0,
          fadeStart: 0,
          from: null,
        });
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
            o.material || (own ? this.materialFor(o) : p.mat),
            s.map(v => v * k),
            0xffffffff,
            j,
          ),
        );
      if (o.play) t.play(o.play === true ? [...what.clips.keys()][1] || 'rest' : o.play, { fade: 0 });
    } else {
      const parts = Array.isArray(what) ? what : [{ mesh: what, mat: o.material || this.materialFor(o) }];
      for (const p of parts) t.items.push(W.item(t.e, p.mesh, p.mat || p.material, s));
      t.kind = parts[0].mesh.kind || 'model';
    }
    return this.place(t, o);
  }
  make(name, key, build, o) {
    const id = name + key,
      m = (this.meshes[id] ||= Object.assign(this.mesh(build()), { kind: name }));
    return this.add(m, o);
  }
  // round: soft corners as a share of the box. bevel: soft edges of a real width, for long or flat boxes.
  box(o = {}) {
    if (o.bevel) {
      const z = Array.isArray(o.size) ? o.size : [o.size ?? 1, o.size ?? 1, o.size ?? 1];
      return this.make('box', 'b' + z + '|' + o.bevel, () => shapes.bevel(z, o.bevel), o);
    }
    const r = o.round || 0,
      t = this.make('box', r, () => shapes.box(r), o);
    t.round = r;
    return t;
  }
  sphere(o = {}) {
    return this.make('sphere', o.detail || '', () => shapes.sphere(o.detail, o.detail && Math.round(o.detail * 0.65)), o);
  }
  capsule(o = {}) {
    const h = o.tall ?? 2,
      t = this.make('capsule', h, () => shapes.capsule(h), { ...o, body: undefined });
    t.tall = h;
    if (o.body) this.place(t, { body: o.body });
    return t;
  }
  cylinder(o = {}) {
    return this.make('cylinder', (o.top ?? 1) + (o.sides ? '|' + o.sides : ''), () => shapes.cylinder(o.sides || 48, o.top ?? 1), o);
  }
  cone(o = {}) {
    return this.make('cone', o.sides || '', () => shapes.cone(o.sides || 48), o);
  }
  torus(o = {}) {
    return this.make('torus', o.tube || '', () => shapes.torus(o.tube), o);
  }
  plane(o = {}) {
    return this.make('plane', '', () => shapes.plane(), o);
  }
  card(o = {}) {
    return this.make('card', '', () => shapes.card(), { sides: 2, ...o });
  }
  ground(o = {}) {
    const { height, ...rest } = o,
      size = typeof o.size === 'number' ? o.size : 100,
      t = this.add(Object.assign(this.mesh(shapes.ground(size, o.detail || (height ? 120 : 1), height || (() => 0))), { auto: true }), {
        ...rest,
        size: 1,
      });
    t.height = height;
    return t;
  } // height: (x, z) => y
  shape(geo, o = {}) {
    return this.add(geo.lods && geo.pool !== undefined ? geo : Object.assign(this.mesh(geo), { auto: true }), o);
  } // your own: { p: [x, y, z...], i: [...], n, uv, c }
  empty(o = {}) {
    const t = new Thing(this, this.world.entity());
    this.byEntity.set(t.e, t);
    return this.place(t, o);
  }
  // Thousands of copies that share a shape or model. init(o, i) places each one.
  many(what, n, init, o = {}) {
    const W = this.world;
    if (typeof what === 'string') {
      const k = what;
      if (!shapes[k]) throw new Error(`Tachyon: no shape called "${k}".`);
      what = this.meshes['m' + k + (o.round || '')] ||= Object.assign(this.mesh(k === 'box' ? shapes.box(o.round || 0) : shapes[k]()), {
        kind: k,
      });
    }
    const model = what instanceof Model,
      own = MATERIAL.some(k => o[k] !== undefined),
      list = Array.isArray(what) && !what[0].mat,
      parts = model
        ? what.parts.map(p => ({ mesh: p.mesh, mat: o.material || (own ? this.materialFor(o) : p.mat) }))
        : Array.isArray(what) && !list
          ? what
          : [{ mesh: what, mat: o.material || this.materialFor(o) }],
      g = new Group(this, n, parts, init, o);
    if (model && what.skin) {
      const J = what.skin.joints,
        v = Math.min(n, o.variety || 48),
        pals = (g.pals = []);
      for (let i = 0; i < v; i++) {
        const c = [].concat(o.play || [...what.clips.keys()][1] || 'rest'),
          clip =
            [...what.clips.values()].find(k => k.name.toLowerCase().includes(String(c[i % c.length]).toLowerCase())) ||
            what.clips.get('rest'),
          a = {
            clip,
            start: this.time - Math.random() * (clip.duration || 1) * 7,
            speed: (o.speed || 1) * (1 + (Math.random() - 0.5) * (o.vary ?? 0.15)),
            loop: true,
            at: W.addJoints(J),
            joints: J,
            fade: 0,
            fadeStart: 0,
            from: null,
          };
        W.anims.push(a);
        pals.push(a);
      }
      W.animDirty = true;
      for (const a of g.itemSets) for (let i = 0; i < n; i++) W.it[(a + i) * 8 + 7] = pals[i % v].at + 1;
    }
    this.groups ||= new Set();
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
  sky(s = 'day', quiet) {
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
    if (typeof s === 'string' && SKIES[s]) p = SKIES[s];
    else if (typeof s === 'string' && /\.hdr($|\?)/i.test(s)) {
      this.load(s).then(h => {
        W.skyImage = h;
        W.skyDirty = true;
        this.wake();
      });
      return this;
    } else if (typeof s === 'string') {
      W.set.sky = false;
      W.background = linear(s);
      return this;
    } else if (s === false) {
      W.set.sky = false;
      W.background = null;
      return this;
    } else p = { ...(SKIES[s.name] || (s.studio || s.sun || s.time !== undefined ? {} : SKIES.day)), ...s };
    W.set.sky = true;
    W.background = null;
    W.skyImage = null;
    if (p.time !== undefined) {
      const h = ((p.time - 6) / 12) * Math.PI,
        e = Math.sin(h) * 62,
        night = e < -5;
      p = {
        clouds: 0.4,
        haze: 1 + 1.6 * Math.exp(-Math.max(e, 0) / 9),
        ...p,
        night,
        sun: night ? [40 + 15 * Math.sin(h), 140] : [Math.max(e, -1), 90 + (p.time - 12) * 13],
      };
    }
    const [el, az] = p.sun || [40, 50],
      e = (el * Math.PI) / 180,
      a = (az * Math.PI) / 180,
      dir = norm([Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a)]),
      haze = p.haze ?? 1,
      T = sunlight(Math.max(dir[1], 0.012), haze),
      up = clamp((el + 1) / 8),
      power = p.sunPower ?? 1,
      D = W.skyData,
      put = (i, x, y, z, w = 0) => {
        D[i * 4] = x;
        D[i * 4 + 1] = y;
        D[i * 4 + 2] = z;
        D[i * 4 + 3] = w;
      },
      L = W.look;
    W.sunDir = dir;
    W.sunSize = 0.99985;
    const mul = (c, k) => c.map(v => v * k),
      tint = linear(p.tint || '#fff');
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
      W.sunCol = [0.36, 0.5, 0.85].map(v => v * 0.75 * power);
      W.sunSize = 0.9997;
      put(0, ...dir, 0.55);
      put(1, 1, 0, 1, 0);
      put(2, 1, 1.05, 1.15);
      put(3, 0.006, 0.012, 0.032);
      put(4, 0.05, 0.05, 0.06);
      put(5, p.clouds ?? 0.3, 1.1, 0.006, 0);
      put(6, 0.02, 0.035, 0.08);
      put(7, 0.06, 0.085, 0.15);
      Object.assign(W.fog, { color: [0.018, 0.035, 0.08] });
      L.exposure = 1.75;
    } else {
      W.sunCol = mul(T, 2.75 * up * power);
      put(0, ...dir, 12.5);
      put(1, haze, 0, dir[1] < 0.05 ? 0.25 : 0, 0);
      put(2, ...tint.slice(0, 3));
      const am = smoothstep(-0.02, 0.5, dir[1]);
      put(3, 0.004, 0.007, 0.014);
      put(4, ...linear(p.ground || '#8a8578').slice(0, 3));
      put(5, p.clouds ?? 0.4, 1.15, 0.012, 0);
      put(6, 0.11 + 0.2 * am, 0.14 + 0.26 * am, 0.21 + 0.33 * am);
      put(7, ...T.map((v, i) => v * (0.92 * up * power) + [0.07, 0.085, 0.12][i] * (0.3 + am)));
      const w = 1 - smoothstep(0.05, 0.5, dir[1]);
      W.fog.color = [
        lerp(0.36, 0.56, w) * (0.45 + 0.55 * up),
        lerp(0.47, 0.35, w) * (0.45 + 0.55 * up),
        lerp(0.6, 0.27, w) * (0.45 + 0.55 * up),
      ];
      L.exposure = p.exposure ?? lerp(1.32, 0.94, smoothstep(0.05, 0.5, dir[1]));
    }
    if (!p.studio) W.fog.start = this.fogged?.start ?? 0;
    if (!quiet && !this.fogged && !p.studio && !p.space) W.fog.density = 0.003; // a little air, so the far edge of the ground fades away. app.fog(0) turns it off
    if (p.exposure !== undefined) L.exposure = p.exposure;
    if (p.fog !== undefined) W.fog.density = p.fog;
    W.skyDirty = true;
    this.wake();
    return this;
  }
  get sun() {
    const W = this.world,
      me = this;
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
        W.sunCol = Array.isArray(c)
          ? c
          : linear(c)
              .slice(0, 3)
              .map(v => v * 3);
        me.wake();
      },
      set shadow(v) {
        W.sunShadow = v;
      },
    };
  }
  fog(density = 0.01, o = {}) {
    this.fogged = o;
    const F = this.world.fog;
    F.density = density;
    if (o.color) F.color = linear(o.color).slice(0, 3);
    if (o.height !== undefined) F.height = o.height;
    if (o.base !== undefined) F.base = o.base;
    if (o.start !== undefined) F.start = o.start;
    if (o.sun !== undefined) F.sun = o.sun;
    this.wake();
    return this;
  }
  // exposure, contrast, saturation, warmth, bloom, vignette, grain, ao, fringe, sharpen, tone: 'film' | 'agx' | 'neutral' | 'none'
  look(o) {
    const L = this.world.look;
    for (const k in o)
      if (k === 'tone') L.tone = { film: 0, agx: 1, neutral: 2, none: 3, aces: 4, reinhard: 5 }[o.tone] ?? 0;
      else if (k in L) L[k] = o[k];
      else console.warn(`Tachyon: look has no "${k}". Try ${Object.keys(L).join(', ')}.`);
    this.wake();
    return this;
  }
  get background() {
    return this.world.background;
  }
  set background(c) {
    const W = this.world;
    if (c) W.set.sky = false;
    W.background = c ? (W.items || W.force3D ? linear(c) : color(c)) : null;
    this.wake();
  }

  // ---------- loading ----------
  // One file or a list. Gives back models, pictures, sounds, skies, or data, by file ending.
  async load(src, o) {
    if (Array.isArray(src) || src instanceof (window.FileList || Array)) return Promise.all([...src].map(s => this.load(s, o)));
    const key = typeof src === 'string' ? src + (o ? JSON.stringify(o) : '') : null;
    if (key && this.assets.has(key)) return this.assets.get(key);
    const L = this.loading;
    L.total++;
    const end = s => s.split(/[?#]/)[0].split('.').pop().toLowerCase(),
      text = typeof src === 'string';
    let ext = text ? /^data:(\w+)\/([\w.+-]+)/.exec(src)?.slice(1).join('/') || end(src) : 'glb',
      file = src instanceof Blob ? src : null; // file: one the player picked or dropped
    const get = async f => {
        if (file) return f === 'json' ? JSON.parse(await file.text()) : file[f]();
        const r = await fetch(src);
        if (!r.ok) throw new Error(`Tachyon: could not load ${src} (${r.status}). Is the path right?`);
        return r[f]();
      },
      job = (async () => {
        if (text && src.startsWith('blob:')) file = await get('blob');
        if (file)
          ext = String(
            o?.type || (/\.\w+$/.test(file.name || '') ? end(file.name) : file.type.split(';')[0]) || (text ? end(src) : 'glb'),
          ).toLowerCase();
        if (/^(glb|gltf|model\/gltf.*)$/.test(ext)) return loadGLTF(this, file ? await get('arrayBuffer') : src, o);
        if (/^(png|jpe?g|webp|avif|gif|bmp|svg|image\/.*)$/.test(ext)) return Picture.from(file || src, this.maxTexture, /svg/.test(ext));
        if (/^(mp3|ogg|wav|m4a|aac|flac|opus|audio\/.*)$/.test(ext)) return this.sound.load(file ? await get('arrayBuffer') : src);
        if (ext === 'hdr') return parseHDR(await get('arrayBuffer'));
        if (/^(application\/)?json$/.test(ext)) return get('json');
        if (/^(font\/)?(woff2?|ttf|otf)$/.test(ext)) {
          const name = o?.name || (file?.name || src).split('/').pop().split('.')[0],
            f = new FontFace(name, file ? await get('arrayBuffer') : `url(${src})`);
          await f.load();
          document.fonts.add(f);
          this.sheet.forgetFont();
          return name;
        }
        return get('text');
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
  } // load and place in one go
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
    if (typeof img === 'string') {
      const s = new Pic(this.sheet, null, o);
      this.layerOf(o).add(s);
      this.load(img)
        .then(p => {
          s.image = p.bitmap;
          const r = s.region,
            w = r.fullW / s.cols,
            h = r.fullH / s.rows;
          if (!o.w && !o.h) {
            s.w = w;
            s.h = h;
          } else if (!o.h) s.h = (o.w * h) / w;
          else if (!o.w) s.w = (o.h * w) / h;
          this.wake();
        })
        .catch(e => console.error(e.message));
      return s;
    }
    const s = new Pic(this.sheet, img instanceof Picture ? img.bitmap : img, o);
    return this.join2(s, o);
  }
  rect(o = {}) {
    return this.join2(new Box(o), o);
  }
  circle(o = {}) {
    const r = o.r ?? 20,
      { r: _, ...q } = o;
    return this.join2(new Box({ ...q, w: r * 2, h: r * 2, radius: r }), o);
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
    if (o.ontap) n.on('tap', o.ontap);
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
    const { above = 1.2, far = 0, shrink = 0, ...rest } = o,
      n = new Label(this.sheet, t, { size: 18, outline: 2, ...rest });
    this.top.add(n);
    const app = this;
    n.place = () => {
      if (thing.gone) {
        app.labels.delete(n);
        n.remove();
        return;
      }
      const w = thing.world || thing,
        s = app.camera.screen([w[0], w[1] + above, w[2]]);
      n.x = s.x;
      n.y = s.y;
      n.visible = s.visible && (!far || s.depth < far);
      if (shrink) n.scale = clamp(shrink / s.depth, 0.2, 2);
    };
    this.labels.add(n);
    return n;
  } // text that floats above a thing

  // ---------- particles ----------
  burst(fx, at, o = {}) {
    const p = this.fx(fx, o),
      w = Array.isArray(at) ? at : at?.world || [0, 0, 0];
    for (let i = 0, n = p.count; i < n; i++) this.spark(p, w, o.dir);
    return this;
  }
  emitter(fx, at, o = {}) {
    const p = this.fx(fx, o),
      E = {
        on: true,
        rate: o.rate ?? p.count * 2,
        left: 0,
        at,
        p,
        tick: dt => {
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
        remove: () => this.emitters.delete(E),
      };
    this.emitters.add(E);
    return E;
  }
  fx(fx, o) {
    const b = typeof fx === 'string' ? FX[fx] : fx;
    if (!b) throw new Error(`Tachyon: no effect called "${fx}". Try ${Object.keys(FX).join(', ')}.`);
    const p = {
      count: 20,
      life: [0.5, 1],
      speed: [1, 3],
      size: [0.2, 0],
      gravity: 0,
      drag: 0,
      color: ['#fff', '#fff'],
      kind: 'glow',
      add: 0,
      stretch: 0,
      spin: 0,
      bright: 0,
      spread: 1,
      radius: 0,
      ...FX.none,
      ...b,
      ...o,
    };
    if (p.color !== 'party') {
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
    const R = Math.random,
      a = R() * 6.2832,
      z = dir || p.down ? 1 - R() * (p.spread ?? 1) : p.spread < 1 ? 1 - R() * p.spread * 2 : R() * 2 - 1,
      r = Math.sqrt(Math.max(0, 1 - z * z));
    let v = [r * Math.cos(a), z, r * Math.sin(a)];
    if (p.down) v[1] = -v[1];
    else if (dir) v = quat.rotate(quat.look(dir), [v[0], v[2], v[1]]);
    const s = lerp(p.speed[0], p.speed[1], R()),
      q = p.radius,
      k = 0.7 + R() * 0.6,
      c = p.color === 'party' ? pack8(color(`hsl(${(R() * 360) | 0} 90% 60%)`)) : p.c0,
      S = p.scale || 1;
    this.world.particle(
      w[0] + (R() - 0.5) * 2 * q,
      w[1] + (p.down ? 0 : (R() - 0.5) * 2 * q),
      w[2] + (R() - 0.5) * 2 * q,
      v[0] * s,
      v[1] * s,
      v[2] * s,
      lerp(p.life[0], p.life[1], R()),
      p.size[0] * k * S,
      p.size[1] * k * S,
      p.gravity,
      p.drag,
      c,
      p.color === 'party' ? c : p.c1,
      pack8([0.5 + (R() - 0.5) * p.spin, R(), p.stretch * 0.5, p.bright / 15]),
      KIND[p.kind] | ((clamp(p.add) * 255) << 8),
    );
  }

  // ---------- time ----------
  // app.tween(thing, { y: 3, color: 'red' }, .5) or { time, ease, delay, loop, yoyo, real }
  tween(target, to, o = 0.4) {
    if (typeof o === 'number') o = { time: o };
    const ease = typeof o.ease === 'function' ? o.ease : EASE[o.ease || 'out'] || EASE.out,
      time = o.time ?? 0.4;
    let t = -(o.delay || 0),
      from = null,
      dir = 1,
      loops = o.loop === true ? Infinity : o.loop || (o.yoyo ? 2 : 1),
      done,
      app = this;
    const read = () => {
        from = {};
        for (const k in to) from[k] = /color/i.test(k) ? color(target[k]) : target[k];
      },
      end = {};
    for (const k in to) end[k] = /color/i.test(k) ? color(to[k]) : to[k];
    const T = {
      real: o.real,
      promise: new Promise(r => {
        done = r;
      }),
      tick(dt) {
        if (target.gone) return T.stop();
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
            app.tweens.delete(T);
            o.done?.();
            done(target);
          }
        }
      },
      stop() {
        app.tweens.delete(T);
        done(target);
      },
      then(a, b) {
        return T.promise.then(() => a?.()).catch(b);
      },
    };
    this.tweens.add(T);
    return T;
  }
  spring(target, to, o = {}) {
    const v = {},
      st = o.stiff ?? 170,
      da = o.damp ?? 16,
      T = {
        goal: { ...to },
        tick(dt) {
          let live = false;
          for (let n = 0; n < 2; n++)
            for (const k in T.goal) {
              v[k] = (v[k] || 0) + (((T.goal[k] - target[k]) * st - (v[k] || 0) * da) * dt) / 2;
              target[k] += (v[k] * dt) / 2;
              if (Math.abs(v[k]) > 1e-3 || Math.abs(T.goal[k] - target[k]) > 1e-3) live = true;
            }
          if (!live && !o.keep) T.stop();
        },
        to(g) {
          Object.assign(T.goal, g);
          app.tweens.add(T);
        },
        stop() {
          app.tweens.delete(T);
        },
      },
      app = this;
    this.tweens.add(T);
    return T;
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
    return new Promise(r => this.after(s, r));
  }
  sfx(name, o) {
    return this.sound.make(name).play(o);
  }

  // ---------- finding, saving, tidying ----------
  pick(x, y) {
    // what is under this spot? Top 2D first, then 2D in the world, then 3D
    const inv = this.view,
      hit2 = (L, px, py) => {
        for (let i = L.nodes.length - 1; i >= 0; i--) {
          const n = L.nodes[i];
          if (n.events && n.hit(px, py)) return n;
        }
      };
    let n = hit2(this.top, x, y);
    if (n) return { thing: n, x, y };
    if (this.flat.nodes.length) {
      const cx = this.width / 2,
        cy = this.height / 2,
        dx = (x - cx) / inv.zoom,
        dy = (y - cy) / inv.zoom,
        c = Math.cos(-inv.angle),
        s = Math.sin(-inv.angle),
        px = dx * c - dy * s + cx + inv.x,
        py = dx * s + dy * c + cy + inv.y;
      n = hit2(this.flat, px, py);
      if (n) return { thing: n, x: px, y: py };
    }
    if (!this.world.items) return null;
    const { from, dir } = this.camera.ray(x, y);
    return this.raycast(from, dir, 1e5, t => {
      for (let p = t; p; p = p.up) if (p.events) return true;
      return false;
    });
  }
  raycast(from, dir, max = 1e5, filter) {
    const h = this.world.raycast(
      from,
      norm(dir),
      max,
      filter
        ? e => {
            const t = this.byEntity.get(e);
            return !!t && filter(t);
          }
        : null,
    );
    if (!h) return null;
    let t = this.byEntity.get(h.entity);
    if (filter)
      for (let p = t; p; p = p.up)
        if (p.events) {
          t = p;
          break;
        }
    return { ...h, thing: t };
  }
  at2D(x, y) {
    const v = this.view,
      cx = this.width / 2,
      cy = this.height / 2,
      dx = (x - cx) / v.zoom,
      dy = (y - cy) / v.zoom,
      c = Math.cos(-v.angle),
      s = Math.sin(-v.angle);
    return [dx * c - dy * s + cx + v.x, dx * s + dy * c + cy + v.y];
  }
  draw3D(a, b, c = '#fff', width = 2) {
    this.world.line(a, b, pack8(color(c)), width);
  } // a line for this picture only
  save(key, value) {
    try {
      localStorage.setItem('tachyon:' + key, JSON.stringify(value));
      return true;
    } catch {
      return false;
    }
  }
  saved(key, fallback = null) {
    try {
      const v = localStorage.getItem('tachyon:' + key);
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
    for (const g of [...(this.groups2 || [])]) g.remove();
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
    const used = new Set();
    for (const m of W.mats) if (m) for (const k of ['map', 'normalMap', 'roughMap', 'glowMap', 'aoMap']) if (m.v[k]) used.add(m.v[k]);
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
    return new Promise(r => this.canvas.toBlob(r));
  }
  destroy() {
    this.stop();
    for (const e of [...this.extras])
      try {
        (e.remove || e.leave)?.call(e);
      } catch {
        /* already gone */
      }
    this.ro.disconnect();
    document.removeEventListener('visibilitychange', this.hid);
    this.input.destroy();
    this.ui.destroy();
    this.sound.stopMusic();
    this.sound._c?.close();
    this.renderer.destroy();
  }
}
Object.assign(App.prototype, looks, ways, heroes, net, land);
function sunlight(y, haze) {
  const R = 6360e3,
    A = 6440e3,
    d = [Math.sqrt(1 - y * y), y],
    o = R + 200,
    b = o * d[1],
    len = -b + Math.sqrt(b * b - o * o + A * A),
    st = len / 24;
  let r = 0,
    m = 0;
  for (let i = 0; i < 24; i++) {
    const t = st * (i + 0.5),
      h = Math.hypot(d[0] * t, o + d[1] * t) - R;
    r += Math.exp(-h / 8000) * st;
    m += Math.exp(-h / 1200) * st;
  }
  return [
    [5.8e-6, 0.65e-6],
    [13.5e-6, 1.88e-6],
    [33.1e-6, 0.085e-6],
  ].map(([a, z]) => Math.exp(-(a * r + 8e-6 * haze * 1.1 * m + z * r)));
}
export class Picture {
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
      i.crossOrigin = 'anonymous';
      i.src = file ? URL.createObjectURL(new Blob([src], { type: 'image/svg+xml' })) : src;
      await i.decode();
      const c = Object.assign(document.createElement('canvas'), { width: i.naturalWidth || 256, height: i.naturalHeight || 256 });
      c.getContext('2d').drawImage(i, 0, 0, c.width, c.height);
      b = c;
    } else {
      const r = file ? null : await fetch(src);
      if (r && !r.ok) throw new Error(`Tachyon: could not load ${src} (${r.status}). Is the path right?`);
      b = await fit(await createImageBitmap(r ? await r.blob() : src, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }), max);
    }
    return new Picture(b);
  }
}
