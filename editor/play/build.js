// Turns one object of a project into things in the engine. The editor's view and the running game both use this,
// so what you see while editing is what you get.
import { quat, shapes, clamp, random, color as rgba } from '../../src/index.js';
import { PARTS, SOUNDS, VISUALS } from '../core/schema.js';
import { lookOf, RAD, hex, viewOf, worldOf, isOff } from '../core/doc.js';
import { terrainOf, terrainColors } from '../core/terrain.js';
import { shapeOf } from './shapes.js';

// ---------- files of the project: models, pictures, sounds ----------
export class Files {
  constructor(app, blobOf, kindOf) {
    this.app = app;
    this.blobOf = blobOf;
    this.kindOf = kindOf;
    this.have = new Map();
    this.urls = new Map();
    this.wants = new Map();
    this.onload = null;
  }
  get(name) {
    const h = this.have.get(name);
    if (h) return h.value;
    this.load(name).catch(() => {});
    return undefined;
  } // undefined while it is loading, null when it can't be used
  load(name) {
    let h = this.have.get(name);
    if (h) return h.job;
    h = { value: undefined };
    this.have.set(name, h);
    h.job = (async () => {
      try {
        const b = await this.blobOf(name);
        if (!b) throw new Error(`the file "${name}" is not in this project`);
        const ext = name.split('.').pop().toLowerCase(),
          kind = this.kindOf(name);
        if (kind === 'image' && ext === 'svg') h.value = await this.app.load(new File([b], name, { type: 'image/svg+xml' }));
        else h.value = await this.app.load(new File([b], name), { type: ext });
        if (kind === 'font') h.value = name.replace(/\.\w+$/, '');
      } catch (e) {
        h.value = null;
        h.error = e.message;
        console.error(`"${name}" could not be opened: ${String(e.message).replace(/^Tachyon: /, '')}`);
      }
      this.onload?.(name);
      return h.value;
    })();
    return h.job;
  }
  async url(name) {
    let u = this.urls.get(name);
    if (!u) {
      const b = await this.blobOf(name);
      if (!b) return null;
      const t = {
        png: 'image/png',
        jpg: 'image/jpeg',
        jpeg: 'image/jpeg',
        webp: 'image/webp',
        gif: 'image/gif',
        svg: 'image/svg+xml',
        mp3: 'audio/mpeg',
        ogg: 'audio/ogg',
        wav: 'audio/wav',
        m4a: 'audio/mp4',
      }[name.split('.').pop().toLowerCase()];
      u = URL.createObjectURL(b.type || !t ? b : b.slice(0, b.size, t));
      this.urls.set(name, u);
    }
    return u;
  }
  forget(name) {
    this.have.delete(name);
    const u = this.urls.get(name);
    if (u) URL.revokeObjectURL(u);
    this.urls.delete(name);
  }
  close() {
    for (const u of this.urls.values()) URL.revokeObjectURL(u);
    this.urls.clear();
    this.have.clear();
  }
}

// ---------- looks ----------
const shaders = new Map(); // the engine reads the text of these functions and runs it on the graphics chip
const shader = code => {
  let f = shaders.get(code);
  if (!f) {
    f = () => {};
    f.toString = () => `(s, t) => {\n${code}\n}`;
    shaders.set(code, f);
  }
  return f;
};
export function matOf(L, files) {
  // settings from the project -> settings for the engine, without the color
  const o = { rough: L.rough ?? 0.6, metal: L.metal || undefined };
  if (L.glow > 0) {
    o.glow = L.glowColor || L.color || '#e8e8e8';
    o.glowPower = L.glow;
  }
  for (const k of ['map', 'normalMap', 'roughMap', 'glowMap'])
    if (L[k]) {
      const p = files.get(L[k]);
      if (p) o[k] = p;
    }
  if (L.tile && (L.tile[0] !== 1 || L.tile[1] !== 1)) o.tile = L.tile;
  if (L.bump !== undefined && L.normalMap) o.bump = L.bump;
  for (const k of ['coat', 'toon', 'leaf', 'cut']) if (L[k]) o[k] = L[k];
  if (L.toon) o.toon = L.toon;
  if (L.unlit) o.unlit = true;
  if (L.sides) o.sides = 2;
  if (L.pixel) o.pixel = true;
  if (L.code && L.code.trim()) o.surface = shader(L.code);
  return o;
}
const filesOf = L => ['map', 'normalMap', 'roughMap', 'glowMap'].filter(k => L[k]).map(k => L[k]);

// words drawn on a picture, for text in the world
const words = new Map();
export function wordPicture(t, font) {
  const key = JSON.stringify([t.text, t.weight, t.outline, t.outlineColor, t.align, font]);
  let w = words.get(key);
  if (w) return w;
  const c = document.createElement('canvas'),
    g = c.getContext('2d'),
    px = 96,
    lines = String(t.text ?? 'Text').split('\n'),
    F = `${t.weight || 700} ${px}px ${font ? `"${font}", ` : ''}Archivo, system-ui, sans-serif`,
    o = (t.outline || 0) * px * 0.22,
    pad = Math.ceil(o + 8);
  g.font = F;
  const wide = Math.max(4, ...lines.map(l => g.measureText(l).width));
  c.width = Math.min(2048, Math.ceil(wide + pad * 2));
  c.height = Math.min(2048, Math.ceil(lines.length * px * 1.2 + pad * 2));
  const k = Math.min(1, c.width / (wide + pad * 2));
  g.scale(k, 1);
  g.font = F;
  g.textBaseline = 'middle';
  const a = t.align || 'center';
  g.textAlign = a;
  const x = a === 'left' ? pad : a === 'right' ? wide + pad : wide / 2 + pad;
  lines.forEach((l, i) => {
    const y = pad + (i + 0.5) * px * 1.2;
    if (o) {
      g.lineJoin = 'round';
      g.lineWidth = o * 2;
      g.strokeStyle = t.outlineColor || '#000';
      g.strokeText(l, x, y);
    }
    g.fillStyle = '#fff';
    g.fillText(l, x, y);
  });
  w = { canvas: c, wide: (wide + pad * 2) / px, high: c.height / px, tinted: !o };
  if (words.size > 200) words.clear();
  words.set(key, w);
  return w;
}

// ---------- the thing you see ----------
export const mainPart = o => VISUALS.find(p => o[p]);
export function visual(app, doc, o, files, edit) {
  // -> { thing, uses: [files], wait }
  const k = mainPart(o),
    base = { name: o.name },
    uses = [];
  let t,
    wait = false;
  const add = (kind, key, build, opts) => app.make(kind, key, build, { ...base, ...opts });
  if (k === 'person') {
    const P = o.person,
      look = {};
    for (const c of ['skin', 'shirt', 'trousers', 'shoes', 'hair', 'eyes']) look[c] = P[c] || PARTS.person.fields[c].d;
    t = app.add(app.person(look), { ...base, height: P.height ?? 1.8, play: P.play || 'idle' });
    t.tallness = P.height ?? 1.8;
    if (edit) t.speed = 0;
  } else if (k === 'model') {
    const m = o.model;
    if (m.file) uses.push(m.file);
    const f = m.file && files.get(m.file);
    if (f) {
      const own = m.material && doc.materials[m.material],
        L = own ? matOf(own, files) : {};
      if (own) uses.push(...filesOf(own));
      t = app.add(f, {
        ...base,
        ...L,
        ...(m.height ? { height: m.height } : {}),
        ...(own ? { color: own.color || '#e8e8e8' } : m.color ? { color: m.color } : {}),
        ...(m.shadow === false ? { shadow: false } : {}),
      });
      t.tallness = m.height || f.height;
      if (t.clips.length > 1) {
        if (m.play) {
          t.play(m.play, { fade: 0 });
          t.speed = edit ? 0 : (m.speed ?? 1);
        }
      } else if (edit && t.anim) t.speed = 0;
    } else {
      wait = !!m.file && f === undefined;
      t = add('box', '', () => shapes.box(0), { color: '#9a9a9a', alpha: 0.35, shadow: false, size: [0.6, m.height || 1, 0.6] });
    }
  } else if (k === 'mesh') {
    const L = lookOf(doc, o.mesh),
      s = shapeOf(o.mesh);
    uses.push(...filesOf(L));
    const M = matOf(L, files);
    if (s.kind === 'card' || s.kind === 'plane') M.sides = 2;
    t = add(s.kind, s.key, s.build, {
      ...M,
      size: s.size,
      color: L.color || '#e8e8e8',
      alpha: L.alpha ?? 1,
      ...(o.mesh.shadow === false ? { shadow: false } : {}),
    });
    if (s.tall) t.tall = s.tall;
  } else if (k === 'sprite') {
    const S = o.sprite,
      z = S.size || [1, 1];
    if (S.image) uses.push(S.image);
    const p = S.image && files.get(S.image),
      cols = S.cols || 1,
      rows = S.rows || 1,
      many = cols * rows > 1,
      M = {
        map: p || undefined,
        unlit: !S.lit,
        rough: 0.9,
        sides: 2,
        see: true,
        pixel: S.pixel || undefined,
        tile: many || S.flip ? [(S.flip ? -1 : 1) / cols, 1 / rows] : undefined,
        offset: many || S.flip ? frameAt(S.frame || 0, cols, rows, S.flip) : undefined,
      };
    if (many) M.values = { id: ++spriteId };
    t = add('card', '', () => shapes.card(), {
      ...M,
      size: [z[0], z[1], 1],
      color: S.color || '#ffffff',
      alpha: p ? (S.alpha ?? 1) : 0.25,
      shadow: !!S.lit,
    });
    t.sheet = { cols, rows, flip: !!S.flip, frame: S.frame || 0, fps: S.fps || 0, t: 0 };
  } else if (k === 'text') {
    const T = o.text,
      f = doc.settings.uiFont,
      w = wordPicture(T, f && doc.files[f] ? files.get(f) : f),
      s = T.size ?? 0.6,
      c = T.color || '#ffffff';
    if (f && doc.files[f]) uses.push(f);
    t = add('card', '', () => shapes.card(), {
      map: w.canvas,
      unlit: true,
      sides: 2,
      see: true,
      ...(T.glow ? { glow: c, glowPower: T.glow } : {}),
      size: [w.wide * s, w.high * s, 1],
      color: w.tinted ? c : '#ffffff',
      shadow: false,
    });
  } else if (k === 'water') {
    const W = o.water;
    t = app.water({
      ...base,
      size: W.size || [200, 200],
      color: W.color || '#0b4a63',
      waves: W.waves ?? 0.25,
      long: W.long ?? 9,
      speed: W.speed ?? 1,
      clear: W.clear ?? 5,
      foam: W.foam ?? 0.5,
      ripples: W.ripples ?? 0.5,
      mirror: W.mirror && !edit,
    });
  } else if (k === 'terrain') {
    t = terrainThing(app, o.terrain, base);
  } else if (k === 'mirror') {
    const M = o.mirror;
    t = edit
      ? add(M.floor ? 'plane' : 'card', '', () => shapes[M.floor ? 'plane' : 'card'](), {
          color: M.tint || '#dfe6ea',
          metal: 1,
          rough: 0.03,
          alpha: M.floor ? 0.5 : 1,
          sides: 2,
          shadow: false,
          size: M.floor ? [...(M.size || [2, 3])].flatMap((v, i) => (i ? [1, v] : [v])) : [...(M.size || [2, 3]), 1],
        })
      : app.mirror({
          ...base,
          size: M.size || [2, 3],
          floor: !!M.floor,
          strength: M.strength ?? 0.95,
          ...(M.tint ? { tint: M.tint } : {}),
        });
  } else t = app.empty(base);
  return { thing: t, uses, wait };
}
let spriteId = 0;
export const frameAt = (f, cols, rows, flip) => [((f % cols) + (flip ? 1 : 0)) / cols, (Math.floor(f / cols) % rows) / rows];
export function terrainThing(app, t, base = {}) {
  const T = terrainOf(t),
    g = shapes.ground(T.size, T.n, (x, z) => T.height(x, z));
  g.c = terrainColors(t).map((v, i) => ((i & 3) === 3 ? v : v ** 2.2));
  const th = app.shape(g, { ...base, rough: 0.95, color: '#ffffff' });
  th.height = T.height;
  th.ground = t;
  th.kind = 'model';
  return th;
}

export function put(t, o) {
  const a = o.at || ZERO;
  t.at(a[0], a[1], a[2]);
  const r = o.turn || ZERO;
  if (r[0] || r[1] || r[2]) {
    t._r = [r[0] * RAD, r[1] * RAD, r[2] * RAD];
    t.wr();
  } else if (t._r === null || t._r[0] || t._r[1] || t._r[2]) {
    t._r = [0, 0, 0];
    t.wr();
  }
  const s = o.scale ?? 1;
  if (t.scale !== s) t.scale = s;
}
const ZERO = [0, 0, 0];

const shade = (c, k) => {
  const v = rgba(c);
  return (
    '#' +
    v
      .slice(0, 3)
      .map(x =>
        Math.round(clamp(x * k) * 255)
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  );
};
// ---------- light, particles, grass, copies ----------
export function lamp(app, L, thing) {
  const spot = L.kind === 'spot',
    l = app.light({
      x: 0,
      y: 0,
      z: 0,
      color: L.color || '#ffe2b8',
      power: L.power ?? 20,
      radius: L.radius ?? 12,
      ...(spot ? { dir: [0, 0, 1], angle: (L.angle ?? 35) * RAD, soft: L.soft ?? 0.4, shadow: !!L.shadow } : {}),
    });
  l.follow(thing);
  if (L.flicker) {
    const p = l.power,
      k = L.flicker,
      E = {
        tick() {
          if (!app.world.lights.includes(l)) return app.extras.delete(E);
          const T = app.time * 9 + (thing.e || 0) * 7;
          l.power = p * (1 - k * (0.5 + 0.5 * Math.sin(T) * Math.sin(T * 1.7 + 1) + 0.3 * Math.sin(T * 5.1)) * 0.8);
        },
      };
    app.extras.add(E);
    l.calm = () => app.extras.delete(E);
  }
  return l;
}
export function sparks(app, P, thing, o = {}) {
  const s = {};
  for (const k of ['life', 'speed', 'size', 'gravity', 'drag', 'spread', 'radius', 'kind', 'bright', 'stretch', 'spin'])
    if (P[k] !== undefined && P[k] !== null) s[k] = P[k];
  if (P.add !== undefined && P.add !== null) s.add = P.add ? 1 : 0;
  if (P.color || P.end) {
    const c = P.color || '#ffffff';
    s.color = [c, P.end || (c.length > 7 ? c : c + '00')];
  }
  if (P.rate !== undefined && P.rate !== null) s.rate = P.rate;
  const up = thing.up ? null : undefined;
  void up;
  const e = app.emitter(P.preset || 'fire', thing, { ...s, dir: s.spread !== undefined && s.spread < 1 ? [0, 1, 0] : undefined, ...o });
  return e;
}
export function growGrass(app, G, thing, on, bend) {
  const s = G.size || [30, 30],
    w = thing.world,
    steep = Math.cos((G.steep ?? 45) * RAD),
    low = G.low;
  return app.grass({
    on: on || undefined,
    at: w,
    size: s,
    thick: G.thick ?? 1.2,
    tall: G.tall ?? 0.45,
    wind: G.wind ?? 1,
    steep,
    colors: [G.dark || shade(on?.ground?.mid || '#7f9a4c', 0.62), G.light || shade(on?.ground?.mid || '#7f9a4c', 1.18)],
    ...(low !== undefined && low !== null ? { where: (x, z, y) => y > low } : {}),
    bend: bend || [],
  });
}
// many copies of a prefab's meshes at once
export function spread(app, doc, S, thing, on, files, solid) {
  const P = doc.prefabs[S.prefab];
  if (!P) return null;
  const view = viewOf(doc, 'prefab:' + S.prefab),
    z = S.size || [40, 40],
    R = random((S.seed ?? 1) * 977 + 3),
    w = thing.world,
    spots = [],
    n = Math.round(S.count ?? 100),
    sc = S.scale || [0.8, 1.3],
    steep = Math.cos((S.steep ?? 35) * RAD),
    W = app.world,
    hits = on && !on.height && new Set(on.items || []);
  for (let i = 0, k = 0; i < n && k < n * 8; k++) {
    const x = w[0] + (R() - 0.5) * z[0],
      q = w[2] + (R() - 0.5) * z[1];
    if (S.clear && Math.hypot(x - w[0], q - w[2]) < S.clear) continue;
    let y = w[1],
      ny = 1;
    if (on?.height) {
      const b = on.world;
      y = b[1] + on.height(x - b[0], q - b[2]);
      const e = 0.4;
      ny =
        1 /
        Math.sqrt(
          1 +
            ((on.height(x - b[0] + e, q - b[2]) - on.height(x - b[0] - e, q - b[2])) / (2 * e)) ** 2 +
            ((on.height(x - b[0], q - b[2] + e) - on.height(x - b[0], q - b[2] - e)) / (2 * e)) ** 2,
        );
    } else if (hits) {
      const h = W.raycast([x, w[1] + 200, q], [0, -1, 0], 1000, (_, j) => hits.has(j));
      if (!h) continue;
      y = h.point[1];
      ny = h.normal[1];
    }
    if (ny < steep || (S.low !== undefined && S.low !== null && y < S.low)) continue;
    spots.push([x, y, q, R() * Math.PI * 2, sc[0] + R() * (sc[1] - sc[0])]);
    i++;
  }
  const groups = [];
  if (!spots.length) return { groups, spots, remove() {} };
  const root = view.order[0],
    R0 = worldOf(view, root),
    inv = quat.inverse(R0.q);
  for (const id of view.order) {
    const o = view.get(id);
    if (isOff(view, id) || (!o.mesh && !(o.model && files.get(o.model.file)))) continue;
    const T = worldOf(view, id),
      lp = quat.rotate(
        inv,
        T.p.map((v, i) => v - R0.p[i]),
      ),
      lq = quat.mul(inv, T.q),
      each = (c, i) => {
        const s = spots[i],
          q = quat.mul(quat.axis([0, 1, 0], s[3]), lq),
          p = quat.rotate(
            quat.axis([0, 1, 0], s[3]),
            lp.map(v => v * s[4]),
          ),
          e = quat.toEuler(q);
        c.x = s[0] + p[0];
        c.y = s[1] + p[1];
        c.z = s[2] + p[2];
        c.turnX = e[0];
        c.turnY = e[1];
        c.turnZ = e[2];
        c.scale = s[4] * T.s;
      };
    if (o.mesh) {
      const L = lookOf(doc, o.mesh),
        s = shapeOf(o.mesh),
        id2 = s.kind + s.key,
        mesh = (app.meshes[id2] ||= Object.assign(app.mesh(s.build()), { kind: s.kind })),
        c0 = rgba(L.color || '#e8e8e8');
      groups.push(
        app.many(
          mesh,
          spots.length,
          (c, i) => {
            each(c, i);
            c.size = s.size;
            const v = 0.9 + (((i * 7919) % 13) / 13) * 0.2;
            c.color = [clamp(c0[0] * v), clamp(c0[1] * v), clamp(c0[2] * v), 1];
          },
          { ...matOf(L, files), shadow: o.mesh.shadow !== false },
        ),
      );
    } else {
      const m = files.get(o.model.file),
        k = o.model.height ? o.model.height / m.height : 1;
      groups.push(
        app.many(
          m,
          spots.length,
          (c, i) => {
            each(c, i);
            c.scale *= k;
          },
          {},
        ),
      );
    }
  }
  const walls = [];
  if (solid && app.physics) {
    let lo = null;
    for (const id of view.order) {
      const o = view.get(id);
      if (o.body && o.mesh) {
        const T = worldOf(view, id);
        lo = { size: o.mesh.size || [1, 1, 1], p: T.p };
        break;
      }
    }
    for (const s of spots) {
      const t = app.empty({ at: [s[0], s[1] + (lo ? lo.p[1] : 0.75) * s[4], s[2]] });
      app.physics.add(t, { type: 'fixed', shape: 'cylinder', size: (lo ? lo.size : [0.5, 1.5, 0.5]).map(v => v * s[4]) });
      walls.push(t);
    }
  }
  return {
    groups,
    spots,
    remove() {
      for (const g of groups) {
        app.groups?.delete(g);
        g.remove();
      }
      for (const t of walls) t.remove();
    },
  };
}

// ---------- the world round it ----------
export async function surroundings(app, doc, w, files, edit) {
  const W = app.world,
    k = w.sky || 'day',
    L = {};
  app.fogged = null;
  if (k === 'color') {
    app.sky(w.color || '#c9d6df');
    W.look.exposure = 1;
  } else if (k === 'image') {
    if (w.image) {
      const h = await files.load(w.image);
      if (h && h.data) app.sky(h);
    }
  } else {
    const s = k === 'time' ? { time: w.time ?? 10 } : { name: k };
    if (w.sunHeight !== undefined || w.sunTurn !== undefined) {
      const d = SUN[k] || [40, 50];
      s.sun = [w.sunHeight ?? d[0], w.sunTurn ?? d[1]];
    }
    if (w.clouds !== undefined) s.clouds = w.clouds;
    if (w.haze !== undefined) s.haze = w.haze;
    if (w.sunPower !== undefined) s.sunPower = w.sunPower;
    app.sky(s);
  }
  if (k === 'color' || k === 'image') {
    W.sunDir = SUNDIR;
    W.sunCol = [2.4, 2.3, 2.15].map(v => v * (w.sunPower ?? 1));
    if (k === 'color') {
      const c = rgba(w.color || '#c9d6df');
      W.fog.color = [c[0] ** 2.2, c[1] ** 2.2, c[2] ** 2.2];
    }
  }
  W.sunShadow = w.shadows !== false;
  if (w.far) W.set.shadowDistance = w.far;
  app.fog(w.fog ?? 0.003, { ...(w.fogColor ? { color: w.fogColor } : {}), height: (w.fogLow || 0) * 0.4 });
  for (const q of ['exposure', 'contrast', 'saturation', 'warmth', 'bloom', 'vignette', 'ao', 'grain', 'fringe', 'sharpen']) {
    const v = w[q];
    if (v !== undefined && v !== null) L[q] = v;
    else if (q !== 'exposure') L[q] = { contrast: 1.04, saturation: 1.1, bloom: 0.06, vignette: 0.25, ao: 0.9 }[q] ?? 0;
  }
  L.tone = w.tone || 'film';
  app.look(L);
  app.air(w.rays || 0);
  app.weather(w.weather || 'clear', { power: w.weatherPower ?? 1, sound: !edit, quiet: edit });
  if (!w.weather || w.weather === 'clear') W.wet = 0;
  app.wake();
}
const SUN = {
    day: [38, 55],
    morning: [13, 80],
    sunset: [5.5, 250],
    dusk: [0.4, 255],
    night: [42, 140],
    overcast: [50, 60],
    clear: [48, 40],
  },
  SUNDIR = [0.45, 0.8, 0.4];
export { SUN };

// ---------- buttons and words on the screen ----------
export function screenPart(app, U, files, act = {}) {
  const k = U.kind || 'text',
    c = U.color,
    o = { at: U.spot || 'top left', ...(U.width ? { width: U.width } : {}) };
  let h;
  if (k === 'text') h = app.ui.text(U.text ?? 'Text', { ...o, size: U.size ?? 20, color: c || '#ffffff' });
  else if (k === 'button')
    h = app.ui.button(U.text ?? 'Button', act.tap, {
      ...o,
      size: U.size,
      ...(U.fill ? { style: `background:${U.fill}` } : {}),
      ...(c ? { color: c } : {}),
    });
  else if (k === 'bar') h = app.ui.bar({ ...o, value: U.value ?? 1, ...(U.fill || c ? { color: U.fill || c, fill: U.fill || c } : {}) });
  else if (k === 'slider') h = app.ui.slider(U.text ?? 'Slider', { ...o, value: U.value ?? 1, change: act.change });
  else if (k === 'toggle') h = app.ui.toggle(U.text ?? 'Toggle', { ...o, value: (U.value ?? 1) > 0.5, change: act.change });
  else if (k === 'key') h = app.ui.key(U.key || 'jump', { ...o, label: U.text || 'Jump', always: act.edit });
  else if (k === 'stick') h = app.ui.stick({ ...o, always: act.edit });
  else if (k === 'image') {
    h = app.ui.image('data:image/gif;base64,R0lGODlhAQABAAAAACw=', { ...o, alt: '' });
    if (U.image)
      files.url(U.image).then(u => {
        if (u && h.el) (h.el.tagName === 'IMG' ? h.el : h.el.querySelector('img') || h.el).src = u;
      });
  }
  if (h && U.hidden && !act.edit) h.visible = false;
  return h;
}
export function soundOf(app, name, files) {
  return SOUNDS.includes(name) ? app.sound.make(name) : files.get(name);
}
export { hex };
