// The scene as the editor shows it. Give it a project with show() and it changes only what is different from last time.
import { quat, Thing } from '../../src/index.js';
import { PARTS, VISUALS } from '../core/schema.js';
import { viewOf, spaceOf, isOff, same, under, worldOf } from '../core/doc.js';
import { terrainOf, terrainColors } from '../core/terrain.js';
import { Files, visual, mainPart, put, lamp, sparks, growGrass, spread, surroundings, screenPart, terrainThing } from './build.js';

const VIS = new Set(VISUALS);
export class Stage {
  constructor(app, blobOf, kindOf) {
    this.app = app;
    this.nodes = new Map();
    this.byThing = new Map();
    this.doc = null;
    this.space = null;
    this.preview = new Set();
    this.screen = false;
    this.files = new Files(app, blobOf, kindOf);
    this.files.onload = name => this.arrived(name);
    this.late = new Map();
  }
  get view() {
    return this.doc ? viewOf(this.doc, this.space) : null;
  }
  show(doc, space) {
    const old = this.doc,
      fresh = space !== this.space;
    if (fresh) this.empty();
    const was = this.doc;
    this.doc = doc;
    this.space = space;
    const view = viewOf(doc, space),
      S = spaceOf(doc, space);
    if (!S) return;
    if (!fresh && was) for (const [id, n] of this.nodes) if (!view.map.has(id)) this.drop(n);
    const mats =
        !fresh && was && was.materials !== doc.materials
          ? new Set(Object.keys({ ...was.materials, ...doc.materials }).filter(k => was.materials[k] !== doc.materials[k]))
          : null,
      prefabs = !fresh && was && was.prefabs !== doc.prefabs,
      font = !fresh && was && was.settings !== doc.settings;
    let shown = false;
    for (const id of view.order) {
      const o = view.get(id),
        n = this.nodes.get(id);
      if (!n) {
        this.make(id, o, view);
        shown = true;
      } else if (n.o !== o) shown = this.alter(n, o, view) || shown;
      if (mats && n && [n.o.mesh?.material, n.o.model?.material].some(m => mats.has(m))) this.look(n);
      if (prefabs && n?.o.scatter) this.later(n, 'scatter');
      if (font && n?.o.text) this.look(n);
    }
    if (shown) this.visibility(view);
    const w = S.world || NONE;
    if (fresh || w !== this.world) {
      this.world = w;
      surroundings(this.app, doc, space.startsWith('prefab:') ? STUDIO : w, this.files, true);
    }
    if (this.screen && (fresh || !old || shown || this.uiKey(view) !== this.uiWas)) this.drawScreen();
    this.app.wake();
  }
  empty() {
    for (const n of [...this.nodes.values()]) if (!this.view?.up(n.id)) this.drop(n);
    for (const n of [...this.nodes.values()]) this.drop(n);
    this.nodes.clear();
    this.byThing.clear();
    this.app.tidy();
    this.app.ui._r && this.app.ui.clear();
    this.world = null;
    this.uiWas = null;
  }
  make(id, o, view) {
    const n = { id, o, thing: null, parts: {}, uses: [] };
    this.nodes.set(id, n);
    this.look(n, true);
    const up = view.up(id);
    if (up !== undefined) this.nodes.get(up)?.thing.add(n.thing);
    put(n.thing, o);
    for (const p in PARTS) if (o[p] && !VIS.has(p)) this.part(n, p);
    return n;
  }
  look(n, first) {
    // make what you see again
    const v = visual(this.app, this.doc, n.o, this.files, true),
      t = v.thing,
      old = n.thing;
    n.thing = t;
    n.uses = v.uses;
    t.still = false;
    this.byThing.set(t, n);
    if (old) {
      const up = old.up,
        kids = old.kids ? [...old.kids] : [];
      t.settle_ = 0;
      if (up) up.add(t);
      put(t, n.o);
      for (const k of kids) {
        k.up.kids.delete(k);
        k.up = t;
        (t.kids ||= new Set()).add(k);
      }
      old.kids = null;
      this.app.familyOrder = null;
      this.byThing.delete(old);
      if (old.eye) old.eye.remove?.();
      old.remove();
      for (const p of ['light', 'particles', 'grass', 'scatter']) if (n.o[p]) this.part(n, p);
      if (n.marked) t.outline = true;
      if (!first) this.visibility(this.view, n.id);
    }
    this.after(n);
  }
  // grass and copies stand on other things, so they follow changes to those
  after(n) {
    if (!n.o.terrain && !n.o.mesh) return;
    for (const q of this.nodes.values())
      for (const p of ['grass', 'scatter'])
        if (q.o[p] && (q.o[p].on === n.id || (!q.o[p].on && (q === n || this.view?.up(q.id) === n.id || n.o.terrain)))) this.later(q, p);
  }
  later(n, p) {
    const k = n.id + p;
    clearTimeout(this.late.get(k));
    this.late.set(
      k,
      setTimeout(() => {
        this.late.delete(k);
        if (this.nodes.get(n.id) === n) this.part(n, p);
        this.app.wake();
      }, 140),
    );
  }
  alter(n, o, view) {
    const a = n.o;
    n.o = o;
    let shown = false;
    const up = view.up(o.id);
    if (up !== n.up_ && (n.thing.up ? this.byThing.get(n.thing.up)?.id : undefined) !== up) {
      if (up === undefined) n.thing.detach();
      else this.nodes.get(up)?.thing.add(n.thing);
      shown = true;
    }
    if (a.at !== o.at || a.turn !== o.turn || a.scale !== o.scale || shown) {
      put(n.thing, o);
      if (o.grass || o.scatter) for (const p of ['grass', 'scatter']) if (o[p]) this.later(n, p);
    }
    n.thing.name = o.name;
    if (a.on !== o.on || a.hide !== o.hide) shown = true;
    const m = mainPart(o),
      was = mainPart(a);
    if (m !== was) this.look(n);
    else if (m && a[m] !== o[m] && !same(a[m], o[m])) this.tweak(n, a[m], o[m], m);
    for (const p in PARTS) if (!VIS.has(p) && a[p] !== o[p] && !same(a[p], o[p])) this.part(n, p);
    return shown;
  }
  tweak(n, a, b, k) {
    // the quick way for things that change while a slider moves
    const keys = Object.keys({ ...a, ...b }).filter(q => !same(a[q], b[q])),
      t = n.thing;
    if (
      k === 'mesh' &&
      !b.material &&
      keys.every(
        q =>
          q === 'color' ||
          (q === 'size' && !b.bevel && b.shape !== 'capsule') ||
          (q === 'alpha' && (a.alpha ?? 1) < 1 && (b.alpha ?? 1) < 1),
      ) &&
      !b.glow
    ) {
      for (const q of keys)
        if (q === 'color') t.color = b.color || '#e8e8e8';
        else if (q === 'size') t.size = b.size || [1, 1, 1];
        else t.alpha = b.alpha ?? 1;
      if (keys.includes('size')) this.after(n);
      return;
    }
    if (k === 'water' && keys.every(q => ['waves', 'long', 'speed', 'clear', 'foam', 'ripples', 'color'].includes(q))) {
      t.set({
        waves: b.waves ?? 0.25,
        long: b.long ?? 9,
        speed: b.speed ?? 1,
        clear: b.clear ?? 5,
        foam: b.foam ?? 0.5,
        ripples: b.ripples ?? 0.5,
        color: b.color || '#0b4a63',
      });
      return;
    }
    this.look(n);
  }
  part(n, p) {
    const app = this.app,
      old = n.parts[p],
      v = n.o[p];
    if (old) {
      old.calm?.();
      old.remove?.();
      delete n.parts[p];
    }
    if (!v) return;
    if (p === 'light') {
      n.parts.light = lamp(app, v, n.thing);
      n.parts.light.on = !isOff(this.view, n.id) && !n.o.hide;
    } else if (p === 'particles') {
      if (this.preview.has(n.id)) n.parts.particles = sparks(app, v, n.thing);
    } else if (p === 'grass' || p === 'scatter') {
      const on = this.nodes.get(v.on)?.thing || this.standsOn(n);
      if (isOff(this.view, n.id) || n.o.hide) return;
      app.familyOrder;
      for (const q of [on, n.thing]) if (q?.up) q.settle();
      try {
        n.parts[p] = p === 'grass' ? growGrass(app, v, n.thing, on) : spread(app, this.doc, v, n.thing, on, this.files, false);
      } catch (e) {
        console.warn(`${n.o.name}: ${e.message}`);
      }
    }
  }
  standsOn(n) {
    for (let id = n.id; id !== undefined; id = this.view.up(id)) {
      const q = this.nodes.get(id);
      if (q?.o.terrain) return q.thing;
    }
    const up = this.nodes.get(this.view.up(n.id));
    if (up?.o.mesh) return up.thing;
    for (const q of this.nodes.values()) if (q.o.terrain) return q.thing;
    return null;
  }
  visibility(view, from) {
    for (const id of from !== undefined ? [from, ...under(view, from)] : view.order) {
      const n = this.nodes.get(id);
      if (!n) continue;
      let on = !isOff(view, id);
      for (let o = view.get(id); o && on; o = view.get(o.in)) if (o.hide) on = false;
      n.on = on;
      if (n.thing.visible !== on || !on) n.thing.visible = on;
      if (n.parts.light) n.parts.light.on = on;
      for (const p of ['grass', 'scatter']) if (n.o[p] && !!n.parts[p] !== on) this.later(n, p);
    }
    for (const id of from !== undefined ? [from, ...under(view, from)] : view.order) {
      const n = this.nodes.get(id);
      if (n?.on && n.thing.visible !== true) n.thing.visible = true;
    }
  }
  drop(n) {
    for (const p in n.parts) {
      n.parts[p].calm?.();
      n.parts[p].remove?.();
    }
    n.parts = {};
    this.nodes.delete(n.id);
    this.byThing.delete(n.thing);
    if (!n.thing.gone) {
      if (n.thing.kids)
        for (const k of [...n.thing.kids]) {
          const q = this.byThing.get(k);
          if (q) this.drop(q);
        }
      n.thing.eye?.remove?.();
      n.thing.remove();
    }
    this.after(n);
  }
  arrived(name) {
    for (const n of this.nodes.values()) {
      if (n.uses.includes(name)) this.look(n);
      if (n.o.scatter) this.later(n, 'scatter');
    }
    if (this.world?.image === name) surroundings(this.app, this.doc, this.world, this.files, true);
    this.onfile?.(name);
    this.app.wake();
  }
  preview_(ids) {
    const was = this.preview;
    this.preview = new Set(ids);
    for (const id of new Set([...was, ...ids])) {
      const n = this.nodes.get(id);
      if (n?.o.particles && was.has(id) !== this.preview.has(id)) this.part(n, 'particles');
    }
  }
  get busy() {
    return this.preview.size > 0 && [...this.preview].some(id => this.nodes.get(id)?.parts.particles);
  }
  get lively() {
    const w = this.world || NONE;
    return (w.weather && w.weather !== 'clear') || [...this.nodes.values()].some(n => n.on && (n.o.water || n.o.grass));
  }
  mark(ids) {
    const want = new Set(ids);
    for (const n of this.nodes.values()) {
      const v = want.has(n.id);
      if (n.marked !== v) {
        n.marked = v;
        if (n.thing.items?.length) {
          n.thing._ln = v;
          for (const i of n.thing.items) v ? this.app.world.lined.add(i) : this.app.world.lined.delete(i);
        }
      }
    }
    this.app.wake();
  }
  // live sculpting: only the heights change, the rest waits until the finger lifts
  sculpt(n, t) {
    const T = terrainOf(t),
      th = n.thing,
      i = th.items[0],
      m = this.app.world.itemMesh[i],
      p = m.p;
    for (let k = 0; k < T.grid.length; k++) p[k * 3 + 1] = T.grid[k];
    const c = terrainColors(t),
      a = new Uint8Array(m.attr);
    for (let k = 0; k < c.length; k++) a[(k >> 2) * 16 + 12 + (k & 3)] = ((k & 3) === 3 ? c[k] : c[k] ** 2.2) * 255 + 0.5;
    let hi = -1e9,
      lo = 1e9;
    for (const h of T.grid) {
      if (h > hi) hi = h;
      if (h < lo) lo = h;
    }
    m.lo[1] = lo;
    m.hi[1] = hi;
    m.center[1] = (lo + hi) / 2;
    m.radius = Math.hypot(T.half, T.half, (hi - lo) / 2);
    this.app.world.updateMesh(m, p);
    th.height = T.height;
    this.app.wake();
  }
  // ---------- screen UI, drawn over the scene ----------
  uiKey(view) {
    let s = '';
    for (const id of view.order) {
      const o = view.get(id);
      if (o.ui && !isOff(view, id)) s += id + JSON.stringify(o.ui);
    }
    return s + JSON.stringify([this.doc.settings.uiColor, this.doc.settings.uiRound, this.doc.settings.uiFont]);
  }
  showScreen(on) {
    this.screen = on;
    if (on) this.drawScreen();
    else if (this.app.ui._r) {
      this.app.ui.clear();
      this.uiWas = null;
    }
  }
  drawScreen() {
    const ui = this.app.ui,
      view = this.view,
      S = this.doc.settings;
    if (ui._r) ui.clear();
    this.uiWas = this.uiKey(view);
    this.screenOf = new Map();
    ui.theme({ color: S.uiColor || '#2f6df6', round: S.uiRound ?? 14, font: S.uiFont ? S.uiFont.replace(/\.\w+$/, '') : undefined });
    for (const id of view.order) {
      const o = view.get(id);
      if (!o.ui || isOff(view, id) || o.hide) continue;
      const h = screenPart(this.app, o.ui, this.files, { edit: true });
      if (h?.el) {
        h.el.dataset.id = id;
        this.screenOf.set(id, h.el);
      }
    }
  }
  // where an object is, as the engine has it right now
  place(id) {
    return worldOf(this.view, id);
  }
  idOf(thing) {
    for (let t = thing; t; t = t.up) {
      const n = this.byThing.get(t);
      if (n) return n.id;
    }
    return null;
  }
  size(id) {
    // the real box of one object's own look, before turning
    const n = this.nodes.get(id),
      t = n?.thing;
    if (!t?.items?.length) return null;
    const W = this.app.world;
    let lo = [1e9, 1e9, 1e9],
      hi = [-1e9, -1e9, -1e9];
    for (const i of t.items) {
      const m = W.itemMesh[i];
      if (!m) continue;
      const f = i * 8,
        L = t.model ? t.model.lo : m.lo,
        H = t.model ? t.model.hi : m.hi;
      for (let a = 0; a < 3; a++) {
        const s = W.itF[f + a];
        lo[a] = Math.min(lo[a], L[a] * s, H[a] * s);
        hi[a] = Math.max(hi[a], L[a] * s, H[a] * s);
      }
    }
    return { lo, hi };
  }
  close() {
    this.empty();
    this.files.close();
  }
}
const NONE = {},
  STUDIO = { sky: 'studio', fog: 0 };
export { quat, Thing };
