// 2D: pictures, shapes and text. Everything in a layer is one draw, in the order you added it (or by z).
import { Nums } from './core.js';
import { color, pack8, clamp } from './math.js';
import { Motion } from './fn.js';

const canvas = (w, h) =>
    typeof OffscreenCanvas !== 'undefined'
      ? new OffscreenCanvas(w, h)
      : Object.assign(document.createElement('canvas'), { width: w, height: h }),
  u16 = v => (clamp(v) * 65535 + 0.5) | 0;

// ---------- the picture sheet shared by all 2D drawing ----------
export class Sheet {
  constructor(W) {
    this.W = W;
    this.pages = [];
    this.glyphs = new Map();
    this.adv = new Map();
    this.size = W.atlas.size;
    this.known = new WeakMap();
  }
  room(w, h, glyph) {
    // shelves of similar height
    const S = this.size,
      pad = glyph ? 1 : 6;
    w += pad * 2;
    h += pad * 2;
    for (const p of this.pages) {
      if (p.glyph !== glyph) continue;
      for (const s of p.shelves)
        if (h <= s.h && h > s.h * 0.6 && s.x + w <= S) {
          const x = s.x;
          s.x += w;
          return { layer: p.layer, x: x + pad, y: s.y + pad };
        }
      if (p.y + h <= S) {
        const s = { y: p.y, h, x: w };
        p.shelves.push(s);
        p.y += h;
        return { layer: p.layer, x: pad, y: s.y + pad };
      }
    }
    const p = { layer: this.W.atlas.layers++, shelves: [], y: 0, glyph };
    this.pages.push(p);
    return this.room(w - pad * 2, h - pad * 2, glyph);
  }
  put(source, w, h, glyph) {
    const r = this.room(w, h, glyph),
      S = this.size,
      u = { source, w, h, x: r.x, y: r.y, layer: r.layer, glyph };
    this.W.atlas.uploads.push(u);
    this.W.atlas.sheets.push(u);
    const e = glyph ? 0 : 0.5;
    return { w, h, layer: r.layer + (glyph ? 256 : 0), uv: [(r.x + e) / S, (r.y + e) / S, (r.x + w - e) / S, (r.y + h - e) / S] };
  }
  picture(src) {
    let r = this.known.get(src);
    if (r) return r;
    let w = src.width,
      h = src.height,
      s = src;
    const m = this.size - 16,
      k = Math.min(1, m / Math.max(w, h));
    if (k < 1) {
      const c = canvas(Math.round(w * k), Math.round(h * k));
      c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
      s = c;
    }
    r = this.put(s, s.width, s.height, false);
    r.fullW = w;
    r.fullH = h;
    this.known.set(src, r);
    return r;
  }
  // Small text uses letters drawn at the exact size (sharp). Big, turned or outlined text uses distance fields (sharp at any size).
  glyph(font, weight, ch, px, field) {
    const key = `${font}|${weight}|${field ? 'f' : px}|${ch}`;
    let g = this.glyphs.get(key);
    if (g) return g;
    const size = field ? 56 : px,
      pad = field ? 9 : 2,
      ctx = (this.ctx ||= canvas(8, 8).getContext('2d')),
      f = `${weight} ${size}px ${font}`;
    ctx.font = f;
    ctx.textBaseline = 'alphabetic';
    const m = ctx.measureText(ch),
      l = Math.ceil(m.actualBoundingBoxLeft ?? 0) + pad,
      r = Math.ceil(m.actualBoundingBoxRight ?? m.width) + pad,
      up = Math.ceil(m.actualBoundingBoxAscent ?? size) + pad,
      dn = Math.ceil(m.actualBoundingBoxDescent ?? size * 0.3) + pad,
      w = Math.max(1, l + r),
      h = Math.max(1, up + dn);
    g = { x: -l, y: -up, w, h, size, k: 1 };
    if (/^\s*$/.test(ch) || w <= pad * 2 || h <= pad * 2) g.empty = true;
    else {
      const c = canvas(w, h),
        x = c.getContext('2d', { willReadFrequently: field }),
        emoji = /\p{Extended_Pictographic}/u.test(ch);
      x.font = f;
      x.textBaseline = 'alphabetic';
      x.fillStyle = '#fff';
      x.fillText(ch, l, up);
      if (field && !emoji) distance(x, w, h, pad - 1);
      g.region = this.put(c, w, h, true);
      g.color = emoji;
    }
    this.glyphs.set(key, g);
    return g;
  }
  advance(font, weight, a, b) {
    const key = `${font}|${weight}|${a}${b ? '|' + b : ''}`;
    let v = this.adv.get(key);
    if (v !== undefined) return v;
    const c = (this.ctx ||= canvas(8, 8).getContext('2d'));
    c.font = `${weight} 100px ${font}`;
    v = c.measureText(a + (b || '')).width / 100 - (b ? this.advance(font, weight, b) : 0);
    this.adv.set(key, v);
    return v;
  }
  forgetFont() {
    this.glyphs.clear();
    this.adv.clear();
  }
}
function distance(ctx, w, h, r) {
  // exact distance to the edge, stored in the alpha channel
  const im = ctx.getImageData(0, 0, w, h),
    d = im.data,
    n = w * h,
    out = new Float64Array(n),
    inn = new Float64Array(n),
    F = 1e20;
  for (let i = 0; i < n; i++) {
    const a = d[i * 4 + 3] / 255;
    out[i] = a === 1 ? 0 : a === 0 ? F : Math.max(0, 0.5 - a) ** 2;
    inn[i] = a === 1 ? F : a === 0 ? 0 : Math.max(0, a - 0.5) ** 2;
  }
  const L = Math.max(w, h),
    f = new Float64Array(L),
    v = new Uint16Array(L),
    z = new Float64Array(L + 1),
    row = (g, o, s, m) => {
      v[0] = 0;
      z[0] = -F;
      z[1] = F;
      f[0] = g[o];
      for (let q = 1, k = 0, t = 0; q < m; q++) {
        f[q] = g[o + q * s];
        const q2 = q * q;
        do {
          const p = v[k];
          t = (f[q] - f[p] + q2 - p * p) / (q - p) / 2;
        } while (t <= z[k] && --k > -1);
        k++;
        v[k] = q;
        z[k] = t;
        z[k + 1] = F;
      }
      for (let q = 0, k = 0; q < m; q++) {
        while (z[k + 1] < q) k++;
        const p = v[k],
          e = q - p;
        g[o + q * s] = f[p] + e * e;
      }
    };
  for (const g of [out, inn]) {
    for (let x = 0; x < w; x++) row(g, x, w, h);
    for (let y = 0; y < h; y++) row(g, y * w, 1, w);
  }
  for (let i = 0; i < n; i++) {
    const t = Math.sqrt(out[i]) - Math.sqrt(inn[i]);
    d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = 255;
    d[i * 4 + 3] = clamp(0.5 - t / (2 * r)) * 255 + 0.5;
  }
  ctx.putImageData(im, 0, 0);
}

// ---------- a layer ----------
let ids = 0;
const V = new Float32Array(16);
export class Layer {
  constructor(app, screen) {
    this.app = app;
    this.W = app.world;
    this.screen = screen;
    this.id = ids++;
    this.kind = 'quads';
    this.data = new Uint32Array(16 * 64);
    this.F = new Float32Array(this.data.buffer);
    this.n = 0;
    this.clips = new Uint32Array(4 * 16);
    this.nodes = [];
    this.redo = false;
    this.changed = new Set();
    this.dirty = true;
    this.fixedDirty = true;
    this.order = 0;
  }
  view(w, h) {
    const d = this.app.dpr,
      c = this.app.view,
      s = this.screen;
    V[0] = s ? 0 : c.x + w / d / 2;
    V[1] = s ? 0 : c.y + h / d / 2;
    V[2] = s ? 0 : w / 2;
    V[3] = s ? 0 : h / 2;
    const k = s ? d : d * c.zoom,
      a = s ? 0 : c.angle;
    V[4] = Math.cos(a) * k;
    V[5] = Math.sin(a) * k;
    V[8] = w;
    V[9] = h;
    return V;
  }
  add(n) {
    n.layer = this;
    n.seq = ids++;
    this.nodes.push(n);
    this.redo = true;
    return n;
  }
  remove(n) {
    const i = this.nodes.indexOf(n);
    if (i >= 0) this.nodes.splice(i, 1);
    n.layer = null;
    this.redo = true;
    for (const k of n.kids || []) k.remove();
  }
  flush() {
    if (this.redo) {
      this.nodes.sort((a, b) => a.v.z - b.v.z || a.seq - b.seq);
      let n = 0;
      for (const q of this.nodes) {
        q.at = n;
        n += q.count();
      }
      while (n * 16 > this.data.length) {
        const d = new Uint32Array(this.data.length * 2);
        this.data = d;
        this.F = new Float32Array(d.buffer);
      }
      this.n = n;
      for (const q of this.nodes) q.write();
      this.dirty = true;
      this.redo = false;
      this.changed.clear();
    } else if (this.changed.size) {
      for (const q of this.changed) if (q.layer) q.write();
      this.changed.clear();
      this.dirty = true;
    }
  }
  quad(i, x, y, w, h, angle, corner, border, soft, uv, c0, c1, kind) {
    const k = i * 16,
      f = this.F,
      d = this.data;
    f[k] = x;
    f[k + 1] = y;
    f[k + 2] = w;
    f[k + 3] = h;
    f[k + 4] = angle;
    f[k + 5] = corner;
    f[k + 6] = border;
    f[k + 7] = soft;
    f[k + 8] = uv[0];
    f[k + 9] = uv[1];
    f[k + 10] = uv[2];
    f[k + 11] = uv[3];
    d[k + 12] = c0;
    d[k + 13] = c1;
    d[k + 14] = kind;
    d[k + 15] = 0;
    if ((kind & 255) === 1) this.pics = true;
  }
}
const tint = (c, a) => {
    const v = color(c);
    return pack8([v[0], v[1], v[2], v[3] * a]);
  },
  UV0 = [0, 0, 1, 1];
class Node {
  constructor(o, base) {
    this.v = { x: 0, y: 0, angle: 0, scale: 1, alpha: 1, color: '#fff', z: 0, visible: true, ...base };
    this.kids = null;
    this.up = null;
    this.events = null;
    for (const k in o) this[k] = o[k];
  }
  touch() {
    if (this.layer) this.layer.changed.add(this);
    if (this.kids) for (const k of this.kids) k.touch();
  }
  at2() {
    let { x, y, angle, scale, alpha, visible } = this.v;
    for (let p = this.up; p; p = p.up) {
      const c = Math.cos(p.v.angle),
        s = Math.sin(p.v.angle),
        q = p.v.scale;
      [x, y] = [p.v.x + (x * c - y * s) * q, p.v.y + (x * s + y * c) * q];
      angle += p.v.angle;
      scale *= q;
      alpha *= p.v.alpha;
      visible &&= p.v.visible;
    }
    return { x, y, angle, scale, alpha: visible ? alpha : 0 };
  }
  attach(child) {
    child.up?.kids?.delete(child);
    child.up = this;
    (this.kids ||= new Set()).add(child);
    child.touch();
    return child;
  }
  on(name, f) {
    (this.events ||= {})[name] = f;
    if (this.layer) this.layer.app.input.tappable = true;
    else Node.tap = true;
    return this;
  }
  count() {
    return 1;
  }
  get bounds() {
    return [this.v.w || 0, this.v.h || 0];
  }
  hit(px, py) {
    const t = this.at2();
    if (t.alpha <= 0) return false;
    const dx = px - t.x,
      dy = py - t.y,
      c = Math.cos(-t.angle),
      s = Math.sin(-t.angle),
      [w, h] = this.bounds;
    return (
      Math.abs(dx * c - dy * s) <= (w * t.scale) / 2 + (this.v.reach || 0) &&
      Math.abs(dx * s + dy * c) <= (h * t.scale) / 2 + (this.v.reach || 0)
    );
  }
  remove() {
    this.up?.kids?.delete(this);
    this.layer?.remove(this);
  }
  distanceTo(o) {
    return Math.hypot(this.x - o.x, this.y - o.y);
  }
}
const props = (C, list, re) => {
  for (const k of list)
    Object.defineProperty(C.prototype, k, {
      get() {
        return this.v[k];
      },
      set(x) {
        if (this.v[k] === x) return;
        this.v[k] = x;
        if (re?.includes(k)) this.changed?.(k);
        else if (k === 'z' && this.layer) this.layer.redo = true;
        else this.touch();
      },
      enumerable: true,
      configurable: true,
    });
};
props(Node, ['x', 'y', 'angle', 'scale', 'alpha', 'color', 'z', 'visible', 'reach']);

export class Pic extends Node {
  // a picture
  constructor(sheet, img, o) {
    super({}, { w: 0, h: 0, frame: 0, cols: 1, rows: 1, flip: false, flipY: false });
    this.sheet = sheet;
    this.image = img;
    for (const k in o) this[k] = o[k];
    const r = this.region;
    if (r) {
      const w = r.fullW / this.v.cols,
        h = r.fullH / this.v.rows;
      if (!o.w && !o.h) {
        this.v.w = w;
        this.v.h = h;
      } else if (!o.h) this.v.h = (o.w * h) / w;
      else if (!o.w) this.v.w = (o.h * w) / h;
    }
  }
  set image(img) {
    this.img = img;
    this.region = img ? this.sheet.picture(img) : null;
    this.touch();
  }
  get image() {
    return this.img;
  }
  play(frames, fps = 12, loop = true) {
    this.anim = { frames, fps, loop, t: 0 };
    return this;
  }
  tick(dt) {
    const a = this.anim;
    if (!a) return;
    a.t += dt;
    const n = (a.t * a.fps) | 0;
    if (!a.loop && n >= a.frames.length) {
      this.frame = a.frames[a.frames.length - 1];
      this.anim = null;
      this.events?.end?.();
      return;
    }
    this.frame = a.frames[n % a.frames.length];
  }
  write() {
    const v = this.v,
      t = this.at2(),
      r = this.region;
    if (!r) return this.layer.quad(this.at, 0, 0, 0, 0, 0, 0, 0, 0, UV0, 0, 0, 1);
    let [a, b, c, d] = r.uv;
    if (v.cols > 1 || v.rows > 1) {
      const cw = (c - a) / v.cols,
        ch = (d - b) / v.rows,
        i = v.frame % v.cols,
        j = Math.floor(v.frame / v.cols) % v.rows,
        e = 0.5 / this.sheet.size;
      [a, b, c, d] = [a + i * cw + e, b + j * ch + e, a + (i + 1) * cw - e, b + (j + 1) * ch - e];
    }
    if (v.flip) [a, c] = [c, a];
    if (v.flipY) [b, d] = [d, b];
    this.layer.quad(
      this.at,
      t.x,
      t.y,
      v.w * t.scale,
      v.h * t.scale,
      t.angle,
      0,
      0,
      0,
      [a, b, c, d],
      tint(v.color, t.alpha),
      0,
      1 | (r.layer << 8),
    );
  }
}
props(Pic, ['w', 'h', 'frame', 'cols', 'rows', 'flip', 'flipY']);
export class Box extends Node {
  // rectangles, circles, pills, with border, gradient and shadow
  constructor(o) {
    super(o, {
      w: 100,
      h: 100,
      radius: 0,
      border: 0,
      borderColor: '#000',
      color2: null,
      shadow: 0,
      shadowColor: 'rgba(0,0,0,.35)',
      shadowY: 0,
    });
  }
  count() {
    return this.v.shadow > 0 ? 2 : 1;
  }
  write() {
    const v = this.v,
      t = this.at2(),
      k = t.scale;
    let i = this.at;
    if (v.shadow > 0) {
      this.layer.quad(
        i++,
        t.x,
        t.y + v.shadowY * k,
        v.w * k,
        v.h * k,
        t.angle,
        (v.radius + v.shadow * 0.5) * k,
        0,
        v.shadow * k,
        UV0,
        tint(v.shadowColor, t.alpha),
        0,
        0,
      );
    }
    this.layer.quad(
      i,
      t.x,
      t.y,
      v.w * k,
      v.h * k,
      t.angle,
      v.radius * k,
      v.border ? v.border * k : v.color2 ? -1 : 0,
      0,
      UV0,
      tint(v.color, t.alpha),
      v.border ? tint(v.borderColor, t.alpha) : tint(v.color2 || v.color, t.alpha),
      0,
    );
  }
  changed() {
    if (this.layer) this.layer.redo = true;
  }
}
props(Box, ['w', 'h', 'radius', 'border', 'borderColor', 'color2', 'shadowColor', 'shadowY']);
props(Box, ['shadow'], ['shadow']);
export class Line2 extends Node {
  // points: [x, y, x, y, ...]
  constructor(o) {
    super(o, { points: [0, 0, 1, 1], width: 3, closed: false });
  }
  count() {
    const p = this.v.points;
    return Math.max(0, p.length / 2 - (this.v.closed ? 0 : 1));
  }
  write() {
    const v = this.v,
      t = this.at2(),
      p = v.points,
      n = p.length / 2,
      c = tint(v.color, t.alpha),
      cs = Math.cos(t.angle) * t.scale,
      sn = Math.sin(t.angle) * t.scale,
      q = i => [t.x + p[i * 2] * cs - p[i * 2 + 1] * sn, t.y + p[i * 2] * sn + p[i * 2 + 1] * cs];
    for (let i = 0, m = this.count(); i < m; i++) {
      const [a, b] = q(i),
        [d, e] = q((i + 1) % n),
        w = v.width * t.scale;
      this.layer.quad(
        this.at + i,
        (a + d) / 2,
        (b + e) / 2,
        Math.hypot(d - a, e - b) + w,
        w,
        Math.atan2(e - b, d - a),
        w / 2,
        0,
        0,
        UV0,
        c,
        0,
        0,
      );
    }
  }
  changed() {
    if (this.layer) this.layer.redo = true;
  }
}
props(Line2, ['width']);
props(Line2, ['points', 'closed'], ['points', 'closed']);
const split =
  typeof Intl !== 'undefined' && Intl.Segmenter
    ? (s => t => (/^[\x20-\x7e\n]*$/.test(t) ? [...t] : [...s.segment(t)].map(x => x.segment)))(new Intl.Segmenter())
    : t => Array.from(t);
export class Label extends Node {
  // text
  constructor(sheet, text, o) {
    super(
      {},
      {
        text: String(text),
        size: 24,
        font: 'system-ui, sans-serif',
        weight: 600,
        align: 'center',
        width: 0,
        line: 1.25,
        space: 0,
        outline: 0,
        outlineColor: '#000',
      },
    );
    this.sheet = sheet;
    for (const k in o) this[k] = o[k];
    this.layout();
  }
  layout() {
    const v = this.v,
      S = this.sheet,
      dpr = S.app.dpr,
      sharp = v.size * dpr <= 44 && !v.outline && !v.angle && !this.up,
      px = sharp ? Math.max(6, Math.round(v.size * dpr)) : 56,
      k = sharp ? 1 / dpr : v.size / 56,
      lines = [];
    this.sharp = sharp;
    for (const para of v.text.split('\n')) {
      let line = [],
        x = 0,
        brk = -1,
        bx = 0;
      for (const ch of split(para)) {
        const p = line[line.length - 1];
        if (p) {
          const kern = S.advance(v.font, v.weight, p.ch, ch) - S.advance(v.font, v.weight, p.ch);
          x += kern * v.size;
        }
        const w = S.advance(v.font, v.weight, ch) * v.size + v.space;
        if (v.width && x + w > v.width && line.length && ch !== ' ') {
          if (brk >= 0) {
            const rest = line.splice(brk + 1);
            lines.push({ g: line.slice(0, brk), w: bx });
            const o = rest.length ? rest[0].x : x;
            line = rest.map(g => ({ ch: g.ch, x: g.x - o }));
            x -= o;
          } else {
            lines.push({ g: line, w: x });
            line = [];
            x = 0;
          }
          brk = -1;
        }
        if (ch === ' ') {
          brk = line.length;
          bx = x;
        }
        line.push({ ch, x });
        x += w;
      }
      lines.push({ g: line, w: x });
    }
    const W = v.width || Math.max(...lines.map(l => l.w), 0),
      lh = v.size * v.line,
      H = lh * lines.length;
    this.tw = W;
    this.th = H;
    this.g = [];
    lines.forEach((l, i) => {
      const ox = v.align === 'left' ? -W / 2 : v.align === 'right' ? W / 2 - l.w : -l.w / 2,
        y = -H / 2 + lh * i + lh / 2 + v.size * 0.35;
      for (const c of l.g) {
        const g = S.glyph(v.font, v.weight, c.ch, px, !sharp);
        if (!g.empty) this.g.push({ g, x: ox + c.x + g.x * k, y: y + g.y * k, w: g.w * k, h: g.h * k });
      }
    });
  }
  get bounds() {
    return [this.tw, this.th];
  }
  get w() {
    return this.tw;
  }
  get h() {
    return this.th;
  }
  count() {
    return this.g.length;
  }
  // For left- and right-aligned text without a width, x is that edge.
  write() {
    const v = this.v,
      t = this.at2(),
      c0 = tint(v.color, t.alpha),
      c1 = tint(v.outline ? v.outlineColor : v.color, t.alpha),
      cs = Math.cos(t.angle) * t.scale,
      sn = Math.sin(t.angle) * t.scale,
      D = this.sheet.app.dpr,
      ax = v.width ? 0 : v.align === 'left' ? this.tw / 2 : v.align === 'right' ? -this.tw / 2 : 0,
      snap = this.sharp && t.scale === 1 && (this.layer.screen || this.layer.app.view.zoom === 1),
      q = x => (snap ? Math.round(x * D) / D : x);
    let i = this.at;
    for (const e of this.g) {
      const x = e.x + ax + e.w / 2,
        y = e.y + e.h / 2,
        px = t.x + x * cs - y * sn,
        py = t.y + x * sn + y * cs;
      this.layer.quad(
        i++,
        q(px - e.w / 2) + e.w / 2,
        q(py - e.h / 2) + e.h / 2,
        e.w * t.scale,
        e.h * t.scale,
        t.angle,
        0,
        Math.min(((v.outline / v.size) * 56) / 16, 0.45),
        0,
        e.g.region.uv,
        e.g.color ? pack8([1, 1, 1, t.alpha]) : c0,
        c1,
        (e.g.color ? 1 : this.sharp ? 3 : 2) | (e.g.region.layer << 8),
      );
    }
  }
  changed() {
    this.layout();
    if (this.layer) this.layer.redo = true;
  }
}
props(Label, ['outlineColor']);
props(
  Label,
  ['text', 'size', 'font', 'weight', 'align', 'width', 'line', 'space', 'outline'],
  ['text', 'size', 'font', 'weight', 'align', 'width', 'line', 'space', 'outline'],
);

// ---------- thousands of sprites that share one picture sheet ----------
export class Sprites {
  constructor(app, n, img, init) {
    this.app = app;
    this.W = app.world;
    this.id = ids++;
    this.kind = 'sprites';
    this.n = n;
    const C = this.W.core,
      N = (n + 3) & ~3;
    this.N = { xf: new Nums(C, 'f32', N * 4), fixed: new Nums(C, 'u32', N * 8) };
    this.N.xf.on = v => {
      this.xf = v;
      this.xfU = new Uint32Array(v.buffer, v.byteOffset, v.length);
    };
    this.N.fixed.on = v => {
      this.fixed = v;
      this.fixedF = new Float32Array(v.buffer, v.byteOffset, v.length);
    };
    this.N.xf.on(this.N.xf.v);
    this.N.fixed.on(this.N.fixed.v);
    this.dirty = this.fixedDirty = true;
    this.order = 0;
    const r = img ? app.sheet.picture(img) : app.sheet.picture(app.dot),
      init_ = {},
      o = {};
    let lo = 1e9,
      hi = 0;
    for (let i = 0; i < n; i++) {
      for (const k in o) if (!(k in init_)) delete o[k];
      o.x = o.y = o.angle = 0;
      o.scale = 1;
      o.w = r.fullW;
      o.h = r.fullH;
      o.color = null;
      o.alpha = 1;
      o.r = o.g = o.b = 1;
      o.uv = null;
      o.i = i;
      o.n = n;
      init?.(o, i);
      this.xf.set([o.x, o.y, o.angle, o.scale], i * 4);
      const q = o.uv || [0, 0, 1, 1],
        [a, b, c, d] = r.uv,
        k = i * 8,
        f = this.fixedF,
        u = (x, y) => u16(a + (c - a) * x) | (u16(b + (d - b) * y) << 16);
      f[k] = o.w;
      f[k + 1] = o.h;
      this.fixed[k + 2] = u(q[0], q[1]);
      this.fixed[k + 3] = u(q[2], q[3]);
      const e = o.color != null ? color(o.color) : [o.r, o.g, o.b, 1];
      this.fixed[k + 4] = pack8([e[0], e[1], e[2], e[3] * o.alpha]);
      this.fixed[k + 5] = r.layer;
      const e2 = Math.max(((q[2] - q[0]) * r.w) / Math.abs(o.w * o.scale || 1), ((q[3] - q[1]) * r.h) / Math.abs(o.h * o.scale || 1));
      if (Math.abs(e2) < lo) lo = Math.abs(e2);
      if (Math.abs(e2) > hi) hi = Math.abs(e2);
      for (const p in o)
        if (!/^(x|y|angle|scale|w|h|color|alpha|r|g|b|uv|i|n)$/.test(p) && typeof o[p] === 'number')
          (init_[p] ||= new Float32Array(n))[i] = o[p];
    }
    this.init = init_;
    this.lo = lo;
    this.hi = hi;
    this.region = r;
  }
  // The one picture size that suits every sprite in the group, or -1 if they differ too much (or change size as they move).
  mip() {
    if (this.motion && /\.scale\s*[-+*/]?=[^=]/.test(this.motion.fn)) return -1;
    const k = this.app.dpr * this.app.view.zoom,
      m = v => Math.max(0, Math.min(3, Math.round(Math.log2(Math.max(v / k, 1e-3)) - 0.1))),
      a = m(this.lo);
    return a === m(this.hi) ? a : -1;
  }
  view(w, h) {
    return Layer.prototype.view.call(this, w, h);
  }
  update(fn, o = {}) {
    this.stop();
    this.motion = new Motion(this.W, fn, {
      base: 0,
      n: this.n,
      list: this,
      names: Object.keys(this.init),
      init: this.init,
      values: o.values,
      on: o.on,
    });
    this.W.fns.push(this.motion);
    return this;
  }
  set(v) {
    Object.assign(this.motion.given, v);
    this.motion.sync();
    return this;
  }
  stop() {
    if (this.motion) {
      this.W.fns.splice(this.W.fns.indexOf(this.motion), 1);
      this.motion.free();
      this.motion = null;
    }
  }
  remove() {
    this.stop();
    this.N.xf.free();
    this.N.fixed.free();
    this.n = 0;
    const l = this.W.lists,
      i = l.indexOf(this);
    if (i >= 0) l.splice(i, 1);
    this.app.renderer.forget(this);
  }
}
