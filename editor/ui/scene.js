// The Scene view: the 3D picture, looking round in it, choosing things, and the handles that move, turn and size them.
import { create, quat, norm, clamp } from '../../src/index.js';
import { Stage } from '../play/stage.js';
import { S, on, emit, view, get, main, tops, run, select, open, set, breakUndo, undo, shownDoc, blobOf } from './store.js';
import { h, icon, iconPath, iconOf, drop, menu, coarse, pref, toast, $ } from './dom.js';
import { worldOf, toLocal, bounds, footOf, boxOf, tidy, under, isOff, spaceOf, qOf, turnOf } from '../core/doc.js';
import { floorAt } from '../core/ops.js';
import { terrainOf } from '../core/terrain.js';

const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k],
  sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  AX = [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ];
export const V = {
  app: null,
  stage: null,
  cam: { at: [0, 1, 0], yaw: 0.7, tilt: 0.42, dist: 14, flat: false },
  hover: null,
  mode: null,
  fly: null,
  ready: null,
}; // mode: a brush or another tool that takes over the pointer
let el,
  over,
  g,
  W = 1,
  H = 1,
  dirty = true,
  drag = null,
  eye = null,
  busyUntil = 0,
  box = null,
  note = null,
  picks = [];
export const touchDirty = () => {
  dirty = true;
  V.app?.wake();
};

export async function makeView(host) {
  el = host;
  const canvas = h('canvas.gl', { 'aria-hidden': 'true' });
  over = h('canvas.over', { tabindex: '0', 'aria-label': 'Scene view' });
  el.prepend(canvas, over);
  g = over.getContext('2d');
  const app = (V.app = await create(canvas, { lazy: true, scroll: true, quality: 'auto', guard: false }));
  app.fov = 55;
  V.stage = new Stage(app, blobOf, n => S.doc.files[n]?.kind);
  V.stage.onfile = () => {
    dirty = true;
    emit('thumb');
  };
  app.outlines({ color: '#ffffff', width: 3 });
  app.world.linesOnTop = false;
  app.sound.muted = true;
  app.update(tick);
  app.onResize(size);
  input();
  drops();
  app.renderer.lostCall_ = null;
  on('doc', e => {
    if (e?.space) {
      eye?.remove();
      eye = null;
      restoreCam();
    }
    V.stage.show(shownDoc(), S.space);
    after();
  });
  on('pose', () => {
    if (!S.doc) return;
    V.stage.show(shownDoc(), S.space);
    lens();
  });
  on('sel tool local snap grid icons playing', after);
  on('sel', () => {
    V.stage.preview_(S.sel.filter(id => get(id)?.particles));
    if (V.mode?.leave && !V.mode.keep?.()) setMode(null);
  });
  return app;
}
function after() {
  if (!S.doc) return;
  V.stage.mark(S.playing ? [] : S.sel.flatMap(id => [id, ...under(view(), id)]));
  lens();
  dirty = true;
  V.app.wake();
}
export function setMode(m) {
  V.mode?.leave?.();
  V.mode = m;
  m?.enter?.();
  emit('mode', m);
  dirty = true;
  V.app.wake();
}
function size() {
  W = V.app.width;
  H = V.app.height;
  const d = Math.min(devicePixelRatio || 1, 2);
  over.width = Math.round(W * d);
  over.height = Math.round(H * d);
  g.setTransform(d, 0, 0, d, 0, 0);
  dirty = true;
  emit('viewsize');
}

// ---------- the editor's own camera ----------
function aim() {
  const c = V.cam,
    C = V.app.camera,
    k = Math.cos(c.tilt),
    d = [Math.sin(c.yaw) * k, Math.sin(c.tilt), Math.cos(c.yaw) * k];
  C.fov = 55;
  C.near = Math.max(0.02, Math.min(0.3, c.dist * 0.02));
  C.far = Math.max(2000, c.dist * 40);
  C.ortho = c.flat ? c.dist * 1.04 : 0;
  const l = c.flat ? Math.max(c.dist, 60) : c.dist;
  C.x = c.at[0] + d[0] * l;
  C.y = c.at[1] + d[1] * l;
  C.z = c.at[2] + d[2] * l;
  C.target = [...c.at];
  C.mode = null;
  const w = V.app.world.camera;
  w.eye[0] = C.x;
  w.eye[1] = C.y;
  w.eye[2] = C.z;
  w.target[0] = c.at[0];
  w.target[1] = c.at[1];
  w.target[2] = c.at[2];
  w.fov = W < H ? (2 * Math.atan(Math.tan((55 * Math.PI) / 360) * Math.min(1.35, Math.sqrt(H / W))) * 180) / Math.PI : 55;
  w.ortho = C.ortho;
  dirty = true;
}
export function moveCam(c) {
  Object.assign(V.cam, c);
  V.cam.tilt = clamp(V.cam.tilt, -1.5707, 1.5707);
  V.cam.dist = clamp(V.cam.dist, 0.15, 20000);
  aim();
  V.app.wake();
  keepCam();
}
let glide = null;
export function glideTo(c, ms = 260) {
  const from = { ...V.cam, at: [...V.cam.at] },
    to = { ...from, ...c };
  if (to.flat !== undefined) V.cam.flat = to.flat;
  let dy = to.yaw - from.yaw;
  dy -= Math.round(dy / (Math.PI * 2)) * Math.PI * 2;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) ms = 1;
  const t0 = performance.now();
  glide = () => {
    const k = Math.min(1, (performance.now() - t0) / ms),
      e = 1 - (1 - k) ** 3;
    moveCam({
      at: from.at.map((v, i) => v + (to.at[i] - v) * e),
      yaw: from.yaw + dy * e,
      tilt: from.tilt + (to.tilt - from.tilt) * e,
      dist: from.dist * (to.dist / from.dist) ** e,
    });
    if (k >= 1) glide = null;
  };
  V.app.wake();
}
let camT;
function keepCam() {
  clearTimeout(camT);
  camT = setTimeout(() => pref.set('cam:' + S.id + ':' + S.space, V.cam), 400);
}
function restoreCam() {
  const c = pref.get('cam:' + S.id + ':' + S.space, null),
    flat = spaceOf(S.doc, S.space)?.world?.flat;
  glide = null;
  if (c && c.at) V.cam = c;
  else {
    const b = all();
    V.cam = flat
      ? { at: b ? [0, 1, 2].map(i => (b.lo[i] + b.hi[i]) / 2) : [0, 2, 0], yaw: 0, tilt: 0, dist: 14, flat: true }
      : {
          at: b ? [0, 1, 2].map(i => clamp((b.lo[i] + b.hi[i]) / 2, -40, 40)) : [0, 0.5, 0],
          yaw: 0.72,
          tilt: 0.44,
          dist: b ? clamp(Math.hypot(...sub(b.hi, b.lo).map(v => Math.min(v, 34))) * 0.95, 3, 60) : 12,
          flat: false,
        };
    if (!flat && b) V.cam.at[1] = Math.min(V.cam.at[1], b.lo[1] + 3);
  }
  aim();
}
const all = ids => {
  const v = view();
  let lo = [1e9, 1e9, 1e9],
    hi = [-1e9, -1e9, -1e9],
    any = false;
  for (const id of ids ||
    v.order.filter(i => {
      const o = v.get(i);
      return !o.water && !o.scatter && !o.grass && !isOff(v, i);
    })) {
    const b = bounds(v, id, S.doc, !!ids);
    const B = b || (ids ? (p => ({ lo: add(p, [-1, -1, -1]), hi: add(p, [1, 1, 1]) }))(worldOf(v, id).p) : null);
    if (!B) continue;
    any = true;
    for (let i = 0; i < 3; i++) {
      lo[i] = Math.min(lo[i], B.lo[i]);
      hi[i] = Math.max(hi[i], B.hi[i]);
    }
  }
  return any ? { lo, hi } : null;
};
export function focus(ids = S.sel) {
  const b = all(ids.length ? ids : undefined);
  if (!b) return;
  const s = Math.hypot(...sub(b.hi, b.lo));
  glideTo({ at: [0, 1, 2].map(i => (b.lo[i] + b.hi[i]) / 2), dist: clamp(s * 1.15 + 0.7, 1.4, 4000) });
}
export function lookFrom(axis) {
  const s = axis[0] === '-' ? -1 : 1,
    k = axis[axis.length - 1];
  glideTo(
    k === 'x'
      ? { yaw: (Math.PI / 2) * s, tilt: 0 }
      : k === 'z'
        ? { yaw: s > 0 ? 0 : Math.PI, tilt: 0 }
        : { tilt: (Math.PI / 2) * s, yaw: (Math.round(V.cam.yaw / (Math.PI / 2)) * Math.PI) / 2 },
  );
}
export const flip = () => {
  V.cam.flat = !V.cam.flat;
  aim();
  V.app.wake();
  keepCam();
};
const ray = (x, y) => {
    const r = V.app.camera.ray(x, y);
    return r;
  },
  at2 = p => {
    const s = V.app.camera.screen(p);
    return s.visible || V.cam.flat ? [s.x, s.y, s.depth] : null;
  };
const perPx = p =>
  V.cam.flat
    ? V.app.camera.ortho / H
    : (Math.max(0.01, dot(sub(p, [V.app.camera.x, V.app.camera.y, V.app.camera.z]), V.app.camera.forward)) *
        2 *
        Math.tan((V.app.world.camera.fov * Math.PI) / 360)) /
      H;

// the picture of a selected camera, in the corner
function lens() {
  const o = main(),
    on_ = o?.camera && !S.playing && W > 520;
  if (!on_) {
    if (eye) {
      eye.remove();
      eye = null;
    }
    emit('lens', null);
    return;
  }
  const T = worldOf(view(), o.id),
    f = quat.rotate(T.q, [0, 0, 1]),
    w = Math.min(260, W * 0.3),
    K = o.camera;
  let to = add(T.p, f, 10);
  const t = K.target && get(K.target);
  let from = T.p;
  if (t && K.mode === 'look') to = worldOf(view(), K.target).p;
  if (t && (K.mode === 'follow' || K.mode === 'orbit')) {
    const P = worldOf(view(), K.target),
      b = quat.rotate(P.q, [0, 0, -1]);
    from = add(add(P.p, b, K.distance ?? 8), [0, K.mode === 'follow' ? (K.height ?? 4) : 3, 0]);
    to = add(P.p, [0, 1, 0]);
  }
  const cfg = { from, to, fov: K.fov ?? 55, far: K.far ?? 1000, ortho: K.flat ? (K.tall ?? 12) : 0 };
  if (!eye)
    try {
      eye = V.app.eye({
        ...cfg,
        size: [Math.round(w * 2), Math.round(w * 1.125)],
        place: { x: -14, y: -14, w: Math.round(w), h: Math.round(w * 0.5625), round: 6, border: 1.5, line: [1, 1, 1, 1] },
      });
    } catch {
      return;
    }
  Object.assign(eye.camera, { eye: from, target: to, fov: cfg.fov, ortho: cfg.ortho, far: cfg.far });
  emit('lens', { w: Math.round(w), h: Math.round(w * 0.5625), name: o.name });
}

// ---------- every frame ----------
function tick(dt) {
  if (S.playing || !S.doc) return;
  glide?.();
  fly(dt);
  const now = performance.now();
  if (V.stage.busy || (V.stage.lively && document.hasFocus() && now < busyUntil)) V.app.wake();
  if (S.grid && !(V.stage.world?.sky === 'image' && 0)) grid();
  if (dirty) {
    dirty = false;
    paint();
  }
}
export const stir = () => {
  busyUntil = performance.now() + 20000;
  V.app?.wake();
};
function grid() {
  const c = V.cam,
    app = V.app,
    flat = spaceOf(S.doc, S.space)?.world?.flat,
    s = 10 ** Math.floor(Math.log10(Math.max(c.dist, 0.5) / 3)),
    w = V.stage.world || {},
    dark = ['night', 'space', 'dusk'].includes(w.sky) || (w.sky === 'color' && lum(w.color) < 0.35),
    C = dark ? '#ffffff' : '#000000',
    n = 20;
  const a = flat ? [c.at[0], c.at[1]] : [c.at[0], c.at[2]],
    k = Math.log10(Math.max(c.dist, 0.5) / 3) % 1,
    f = k < 0 ? k + 1 : k;
  for (const [step, base] of [
    [s, 0.2 * (1 - f)],
    [s * 10, 0.24],
  ]) {
    if (base < 0.02) continue;
    const x0 = Math.round(a[0] / step),
      y0 = Math.round(a[1] / step),
      L = n * step;
    for (let i = -n; i <= n; i++)
      for (const q of [0, 1]) {
        const v = (q ? y0 : x0) + i,
          main0 = v === 0,
          al = (main0 ? 0.5 : base) * Math.max(0, 1 - Math.abs(i) / n);
        if (al < 0.012) continue;
        const hx = Math.round(al * 255)
            .toString(16)
            .padStart(2, '0'),
          m = 2;
        for (let j = 0; j < m; j++) {
          const from = (q ? x0 : y0) * step,
            p = from - L + j * L,
            r = p + L,
            P = (u, v2) => (flat ? [u, v2, -0.02] : [u, Math.max(0.003, c.dist * 0.0007), v2]);
          const A = q ? P(p, v * step) : P(v * step, p),
            B = q ? P(r, v * step) : P(v * step, r);
          app.draw3D(A, B, C + hx, main0 ? 1.6 : 1);
        }
      }
  }
}
const lum = c => {
  const v = parseInt((c || '#c9d6df').slice(1, 7), 16);
  return ((v >> 16) * 0.3 + ((v >> 8) & 255) * 0.59 + (v & 255) * 0.11) / 255;
};

// ---------- drawing on top: white with a dark edge, so it shows on any picture ----------
const edge = (path, w = 2, a = 1, dash) => {
  g.save();
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.globalAlpha = a;
  g.beginPath();
  path();
  if (dash) g.setLineDash(dash);
  g.lineWidth = w + (dash ? 1 : 2.6);
  g.strokeStyle = dash ? 'rgba(0,0,0,.35)' : 'rgba(0,0,0,.5)';
  g.stroke();
  g.lineWidth = w;
  g.strokeStyle = '#fff';
  g.stroke();
  g.restore();
};
const blob = (path, a = 1, fill = '#fff') => {
  g.save();
  g.globalAlpha = a;
  g.beginPath();
  path();
  g.lineWidth = 2.6;
  g.strokeStyle = 'rgba(0,0,0,.55)';
  g.lineJoin = 'round';
  g.stroke();
  g.fillStyle = fill;
  g.fill();
  g.restore();
};
const line3 = (a, b, w, al, dash) => {
  const p = clip(a, b);
  if (p)
    edge(
      () => {
        g.moveTo(p[0][0], p[0][1]);
        g.lineTo(p[1][0], p[1][1]);
      },
      w,
      al,
      dash,
    );
};
function clip(a, b) {
  const C = V.app.camera,
    e = [C.x, C.y, C.z],
    f = C.forward,
    n = 0.05,
    da = dot(sub(a, e), f),
    db = dot(sub(b, e), f);
  if (!V.cam.flat) {
    if (da < n && db < n) return null;
    if (da < n) a = add(a, sub(b, a), (n - da) / (db - da));
    else if (db < n) b = add(b, sub(a, b), (n - db) / (da - db));
  }
  const p = C.screen(a),
    q = C.screen(b);
  return [
    [p.x, p.y],
    [q.x, q.y],
  ];
}
const ring3 = (p, n, r, w, al, half) => {
  const [u, v] = sides(n),
    pts = [];
  const toEye = norm(sub([V.app.camera.x, V.app.camera.y, V.app.camera.z], p));
  for (let i = 0; i <= 64; i++) {
    const a = (i / 64) * Math.PI * 2,
      d = add(
        u.map(x => x * Math.cos(a)),
        v,
        Math.sin(a),
      );
    pts.push([add(p, d, r), dot(d, toEye) > -0.03]);
  }
  const run2 = (front, W2, A) =>
    edge(
      () => {
        let on2 = false;
        for (const [q, f] of pts) {
          const s = (half ? f === front : true) && at2(q);
          if (s) {
            on2 ? g.lineTo(s[0], s[1]) : g.moveTo(s[0], s[1]);
            on2 = true;
          } else on2 = false;
        }
      },
      W2,
      A,
    );
  if (half) run2(false, 1, al * 0.22);
  run2(true, w, al);
};
const sides = n => {
  const a = Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0],
    u = norm(cross(a, n));
  return [u, cross(n, u)];
};
const boxLines = (b, T, w = 1, al = 0.7, dash) => {
  const c = (x, y, z) =>
    add(
      T.p,
      quat.rotate(
        T.q,
        [x ? b.hi[0] : b.lo[0], y ? b.hi[1] : b.lo[1], z ? b.hi[2] : b.lo[2]].map(v => v * T.s),
      ),
    );
  for (const i of [0, 1])
    for (const j of [0, 1]) {
      line3(c(0, i, j), c(1, i, j), w, al, dash);
      line3(c(i, 0, j), c(i, 1, j), w, al, dash);
      line3(c(i, j, 0), c(i, j, 1), w, al, dash);
    }
};
const label = (t, x, y, a = 'left', big) => {
  g.save();
  g.font = `600 ${big ? 13 : 12}px Archivo, system-ui, sans-serif`;
  const w = g.measureText(t).width + 14,
    H2 = big ? 24 : 21;
  const X = a === 'center' ? x - w / 2 : a === 'right' ? x - w : x;
  g.fillStyle = '#000';
  g.beginPath();
  g.roundRect(X, y - H2 / 2, w, H2, 5);
  g.fill();
  g.fillStyle = '#fff';
  g.textBaseline = 'middle';
  g.fillText(t, X + 7, y + 0.5);
  g.restore();
};
const pictures = new Map(),
  picture = n => {
    let i = pictures.get(n);
    if (!i) {
      i = new Image();
      i.onload = () => {
        i.ok = true;
        touchDirty();
      };
      i.src =
        'data:image/svg+xml,' +
        encodeURIComponent(
          `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" width="40" height="40" fill="none" color="#fff" stroke="#fff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${iconPath(n).replaceAll('currentColor', '#fff')}</svg>`,
        );
      pictures.set(n, i);
    }
    return i.ok ? i : null;
  },
  dark = new Map(),
  darkPicture = n => {
    let i = dark.get(n);
    if (!i) {
      i = new Image();
      i.onload = () => {
        i.ok = true;
        touchDirty();
      };
      i.src =
        'data:image/svg+xml,' +
        encodeURIComponent(
          `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" width="40" height="40" fill="none" stroke="#000" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${iconPath(n).replaceAll('currentColor', '#000')}</svg>`,
        );
      dark.set(n, i);
    }
    return i.ok ? i : null;
  };

function paint() {
  g.clearRect(0, 0, W, H);
  picks = [];
  if (!S.doc) return;
  const v = view(),
    sel = new Set(S.sel);
  if (S.icons)
    for (const id of v.order) {
      const o = v.get(id);
      if (o.mesh || o.model || o.person || o.sprite || o.text || o.terrain || o.water || o.ui || o.mirror) continue;
      if (!(o.light || o.camera || o.sound || o.particles || o.scatter || o.grass) || isOff(v, id) || o.hide) continue;
      const p = worldOf(v, id).p,
        s = at2(p);
      if (!s || s[0] < -20 || s[1] < -20 || s[0] > W + 20 || s[1] > H + 20) continue;
      picks.push({ id, x: s[0], y: s[1], d: s[2], n: iconOf(o) });
    }
  picks.sort((a, b) => b.d - a.d);
  for (const p of picks) {
    const s = sel.has(p.id),
      k = V.cam.flat ? 1 : clamp(22 / Math.max(p.d, 1), 0.62, 1),
      r = 15 * k;
    g.save();
    g.globalAlpha = s ? 1 : 0.55 + 0.45 * k;
    g.beginPath();
    g.arc(p.x, p.y, r, 0, 7);
    g.fillStyle = s ? '#fff' : '#000';
    g.fill();
    if (!s) {
      g.lineWidth = 1;
      g.strokeStyle = 'rgba(255,255,255,.28)';
      g.stroke();
    }
    const i = s ? darkPicture(p.n) : picture(p.n);
    if (i) g.drawImage(i, p.x - 10 * k, p.y - 10 * k, 20 * k, 20 * k);
    g.restore();
  }
  for (const id of S.sel) helpers(v, id);
  if (V.mode?.paint) V.mode.paint({ g, edge, ring3, line3, label, at2 });
  else gizmo();
  compass();
  if (box) {
    g.save();
    g.fillStyle = 'rgba(255,255,255,.12)';
    g.strokeStyle = '#fff';
    g.lineWidth = 1;
    const [a, b, c, d] = box;
    g.fillRect(a, b, c - a, d - b);
    g.strokeRect(a + 0.5, b + 0.5, c - a, d - b);
    g.restore();
  }
  if (note) label(note.t, note.x, note.y, 'left', true);
  emit('painted');
}
function helpers(v, id) {
  // shapes that show how far a light, a sound or an area reaches
  const o = v.get(id);
  if (!o) return;
  const T = worldOf(v, id),
    f = quat.rotate(T.q, [0, 0, 1]);
  if (o.light) {
    const L = o.light,
      r = L.radius ?? 12;
    if (L.kind === 'spot') {
      const R = Math.tan((Math.min(80, L.angle ?? 35) * Math.PI) / 180) * r,
        e = add(T.p, f, r),
        [a, b] = sides(f);
      ring3(e, f, R, 1, 0.7);
      for (const d of [a, b, a.map(x => -x), b.map(x => -x)]) line3(T.p, add(e, d, R), 1, 0.5);
    } else {
      ring3(T.p, [0, 1, 0], r, 1, 0.55);
      ring3(T.p, [1, 0, 0], r, 1, 0.3);
      ring3(T.p, [0, 0, 1], r, 1, 0.3);
    }
  }
  if (o.sound && o.sound.space !== false) {
    ring3(T.p, [0, 1, 0], o.sound.far ?? 40, 1, 0.4);
    ring3(T.p, [0, 1, 0], o.sound.near ?? 2, 1, 0.8);
  }
  if (o.camera) {
    const K = o.camera,
      d = Math.min(K.far ?? 1000, 3),
      a = 16 / 9,
      k = K.flat ? (K.tall ?? 12) / 2 : Math.tan(((K.fov ?? 55) * Math.PI) / 360) * d,
      q = (x, y, z) => add(T.p, quat.rotate(T.q, [-x, y, z])),
      c = [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ].map(([x, y]) => q(x * k * a, y * k, d));
    c.forEach((p, i) => {
      line3(p, c[(i + 1) % 4], 1.4, 0.9);
      line3(K.flat ? q((i === 1 || i === 2 ? 1 : -1) * k * a, (i > 1 ? 1 : -1) * k, 0) : T.p, p, 1.2, 0.7);
    });
  }
  if (o.grass || o.scatter) {
    const s = (o.grass || o.scatter).size || (o.grass ? [30, 30] : [40, 40]);
    boxLines({ lo: [-s[0] / 2, 0, -s[1] / 2], hi: [s[0] / 2, 0, s[1] / 2] }, { p: T.p, q: [0, 0, 0, 1], s: 1 }, 1.2, 0.8, [5, 5]);
    if (o.scatter?.clear) ring3(T.p, [0, 1, 0], o.scatter.clear, 1, 0.6);
  }
  if (o.particles?.radius) ring3(T.p, [0, 1, 0], o.particles.radius, 1, 0.6);
  if (o.agent) {
    const A = o.agent;
    if (A.does === 'patrol') {
      const P = (A.points || []).map(i => v.get(i) && worldOf(v, i).p).filter(Boolean);
      P.forEach((p, i) => {
        line3(add(p, [0, 0.1, 0]), add(P[(i + 1) % P.length], [0, 0.1, 0]), 1.4, 0.8, [6, 5]);
      });
    } else if (A.does === 'wander') ring3(T.p, [0, 1, 0], A.range ?? 10, 1, 0.6);
    else if (A.sees) ring3(T.p, [0, 1, 0], A.sees, 1, 0.6);
  }
  if (o.body && (o.body.size || o.body.trigger) && !o.terrain) {
    const b = o.body.size ? { lo: o.body.size.map(x => -x / 2), hi: o.body.size.map(x => x / 2) } : boxOf(o, S.doc);
    if (b) boxLines(b, T, 1, 0.75, [4, 4]);
  }
  if (
    !o.mesh &&
    !o.model &&
    !o.person &&
    !o.sprite &&
    !o.text &&
    !o.light &&
    !o.camera &&
    !o.sound &&
    !o.particles &&
    !o.grass &&
    !o.scatter &&
    !o.terrain &&
    !o.water
  ) {
    const b = bounds(v, id, S.doc);
    if (b && v.childrenOf(id).length) boxLines(b, { p: [0, 0, 0], q: [0, 0, 0, 1], s: 1 }, 1, 0.5, [3, 4]);
  }
}

// ---------- handles ----------
const LEN = () => (coarse() ? 104 : 88);
function place() {
  if (S.tool === 'hand' || S.playing || V.mode) return null;
  const ids = tops().filter(id => !locked(id));
  if (!ids.length) return null;
  const v = view(),
    o = v.get(ids[ids.length - 1]);
  if (o.ui && !boxOf(o, S.doc)) return null;
  const T = worldOf(v, o.id),
    q = S.local || S.tool === 'size' ? T.q : [0, 0, 0, 1],
    u = perPx(T.p);
  return { ids, id: o.id, o, p: T.p, q, u, L: LEN() * u, ax: AX.map(a => quat.rotate(q, a)) };
}
export const locked = id => {
  const v = view();
  for (let o = v.get(id); o; o = v.get(o.in)) if (o.lock) return true;
  return false;
};
const LET = ['X', 'Y', 'Z'];
function gizmo() {
  const G = place();
  if (!G) return;
  const c = at2(G.p);
  if (!c) return;
  const hot = drag?.handle || V.hover,
    t = S.tool,
    dim = k => (hot && hot !== k ? 0.32 : 1),
    flat = spaceOf(S.doc, S.space).world?.flat,
    eyeDir = norm(V.cam.flat ? V.app.camera.forward.map(x => -x) : sub([V.app.camera.x, V.app.camera.y, V.app.camera.z], G.p));
  G.show = [0, 1, 2].map(k => !(flat && k === 2) && Math.abs(dot(G.ax[k], eyeDir)) < 0.985);
  if (drag && !drag.done && drag.handle === 'free') {
    if (note) return;
  }
  if (t === 'move' || t === 'cursor') {
    if (!drag || drag.handle.length === 2)
      for (const [k, a, b] of [
        ['yz', 1, 2],
        ['xz', 0, 2],
        ['xy', 0, 1],
      ]) {
        const n = 3 - a - b;
        if ((flat && k !== 'xy') || Math.abs(dot(G.ax[n], eyeDir)) < 0.2) continue;
        const s = [sgn(G.ax[a], eyeDir), sgn(G.ax[b], eyeDir)],
          q = [
            [0.24, 0.24],
            [0.44, 0.24],
            [0.44, 0.44],
            [0.24, 0.44],
          ].map(([x, y]) => at2(add(add(G.p, G.ax[a], x * G.L * s[0]), G.ax[b], y * G.L * s[1])));
        if (q.every(Boolean))
          blob(
            () => {
              q.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
              g.closePath();
            },
            hot === k ? 0.95 : dim(k) * 0.34,
          );
      }
    for (const k of order(G)) {
      if (!G.show[k]) continue;
      if (drag && drag.handle !== 'xyz'[k] && !drag.handle.includes('xyz'[k])) continue;
      const e = add(G.p, G.ax[k], G.L),
        s = at2(e),
        n = 'xyz'[k],
        al = dim(n);
      if (!s) continue;
      line3(add(G.p, G.ax[k], G.L * 0.1), add(G.p, G.ax[k], G.L * 0.88), hot === n ? 3.4 : 2.2, al);
      arrow(c, s, hot === n ? 9 : 7.5, al);
      tag(LET[k], c, s, al);
    }
    blob(() => g.arc(c[0], c[1], hot === 'free' ? 7.5 : 5.5, 0, 7), dim('free'));
  } else if (t === 'turn') {
    const R = LEN();
    edge(() => g.arc(c[0], c[1], R * 1.16, 0, 7), hot === 'rv' ? 2.6 : 1.2, dim('rv') * 0.75);
    for (let k = 0; k < 3; k++) {
      if (flat && k !== 2) continue;
      const n = 'r' + 'xyz'[k];
      if (drag && drag.handle !== n) continue;
      ring3(G.p, G.ax[k], G.L, hot === n ? 3.4 : 2.1, dim(n), true);
      const [a, b] = sides(G.ax[k]);
      let best = null,
        bd = -9;
      for (let i = 0; i < 24; i++) {
        const d = add(
            a.map(x => x * Math.cos((i / 24) * 6.283)),
            b,
            Math.sin((i / 24) * 6.283),
          ),
          z = dot(d, eyeDir) + (i % 24 === [3, 9, 15][k] ? 0.3 : 0);
        if (z > bd) {
          bd = z;
          best = d;
        }
      }
      const s = at2(add(G.p, best, G.L));
      if (s && !drag) tagAt(LET[k], s[0], s[1], dim(n));
    }
    if (drag?.turn) {
      const a = drag.a0,
        b = a + drag.turn * drag.sign;
      g.save();
      g.globalAlpha = 0.22;
      g.fillStyle = '#fff';
      g.beginPath();
      g.moveTo(c[0], c[1]);
      g.arc(c[0], c[1], R * 0.82, a, b, b < a);
      g.fill();
      g.restore();
    }
  } else if (t === 'size') {
    for (const k of order(G)) {
      if (!G.show[k]) continue;
      const n = 's' + 'xyz'[k],
        al = dim(n),
        m = drag?.handle === n ? (drag.k ?? 1) : 1,
        s = at2(add(G.p, G.ax[k], G.L * m));
      if (!s || (drag && drag.handle !== n && drag.handle !== 's')) continue;
      line3(add(G.p, G.ax[k], G.L * 0.1), add(G.p, G.ax[k], G.L * m), hot === n ? 3.4 : 2.2, al);
      const r = hot === n ? 7 : 5.5;
      blob(() => g.rect(s[0] - r, s[1] - r, r * 2, r * 2), al);
      tag(LET[k], c, s, al);
    }
    const r = hot === 's' ? 9 : 7;
    blob(() => g.rect(c[0] - r, c[1] - r, r * 2, r * 2), dim('s'));
  }
}
const sgn = (a, e) => (dot(a, e) < -0.001 ? -1 : 1),
  order = G => [0, 1, 2].sort((a, b) => (at2(add(G.p, G.ax[b], G.L))?.[2] || 0) - (at2(add(G.p, G.ax[a], G.L))?.[2] || 0));
const arrow = (a, b, r, al) => {
  const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
    x = (b[0] - a[0]) / d,
    y = (b[1] - a[1]) / d;
  blob(() => {
    g.moveTo(b[0] + x * r * 0.9, b[1] + y * r * 0.9);
    g.lineTo(b[0] - x * r - y * r * 0.72, b[1] - y * r + x * r * 0.72);
    g.lineTo(b[0] - x * r + y * r * 0.72, b[1] - y * r - x * r * 0.72);
    g.closePath();
  }, al);
};
const tag = (t, c, s, al) => {
  const d = Math.hypot(s[0] - c[0], s[1] - c[1]) || 1,
    k = 19;
  tagAt(t, s[0] + ((s[0] - c[0]) / d) * k, s[1] + ((s[1] - c[1]) / d) * k, al, true);
};
const tagAt = (t, x, y, al, bare) => {
  g.save();
  g.globalAlpha = al;
  g.font = '700 11.5px Archivo, system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  if (!bare) {
    g.beginPath();
    g.arc(x, y, 8.5, 0, 7);
    g.fillStyle = '#fff';
    g.fill();
    g.fillStyle = '#000';
  } else {
    g.lineWidth = 3;
    g.strokeStyle = 'rgba(0,0,0,.6)';
    g.strokeText(t, x, y + 0.5);
    g.fillStyle = '#fff';
  }
  g.fillText(t, x, y + 0.5);
  g.restore();
};
const seg = (p, a, b) => {
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    k = clamp(((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1));
  return Math.hypot(p[0] - a[0] - dx * k, p[1] - a[1] - dy * k);
};
function grab(x, y, fat = 1) {
  // which handle is under the pointer?
  const G = place();
  if (!G) return null;
  const c = at2(G.p);
  if (!c) return null;
  const P = [x, y],
    t = S.tool,
    flat = spaceOf(S.doc, S.space).world?.flat,
    eyeDir = norm(V.cam.flat ? V.app.camera.forward.map(q => -q) : sub([V.app.camera.x, V.app.camera.y, V.app.camera.z], G.p));
  let best = null,
    bd = 9 * fat;
  const see = (n, d, bias = 0) => {
    if (d - bias < bd) {
      bd = d - bias;
      best = n;
    }
  };
  if (t === 'turn') {
    for (let k = 0; k < 3; k++) {
      if (flat && k !== 2) continue;
      const [a, b] = sides(G.ax[k]);
      let last = null,
        d = 1e9;
      for (let i = 0; i <= 48; i++) {
        const q = add(
            a.map(v => v * Math.cos((i / 48) * 6.2832)),
            b,
            Math.sin((i / 48) * 6.2832),
          ),
          s = dot(q, eyeDir) > -0.05 && at2(add(G.p, q, G.L));
        if (s && last) d = Math.min(d, seg(P, last, s));
        last = s || null;
      }
      see('r' + 'xyz'[k], d, 1);
    }
    see('rv', Math.abs(Math.hypot(x - c[0], y - c[1]) - LEN() * 1.16));
    return best;
  }
  const pre = t === 'size' ? 's' : '';
  if (Math.hypot(x - c[0], y - c[1]) < 11 * fat) return t === 'size' ? 's' : 'free';
  for (let k = 0; k < 3; k++) {
    if ((flat && k === 2) || Math.abs(dot(G.ax[k], eyeDir)) >= 0.985) continue;
    const a = at2(add(G.p, G.ax[k], G.L * 0.14)),
      b = at2(add(G.p, G.ax[k], G.L * 1.08));
    if (a && b) see(pre + 'xyz'[k], seg(P, a, b));
  }
  if (!best && t !== 'size')
    for (const [n, a, b] of [
      ['yz', 1, 2],
      ['xz', 0, 2],
      ['xy', 0, 1],
    ]) {
      if ((flat && n !== 'xy') || Math.abs(dot(G.ax[3 - a - b], eyeDir)) < 0.2) continue;
      const q = [
        [0.2, 0.2],
        [0.48, 0.2],
        [0.48, 0.48],
        [0.2, 0.48],
      ].map(([u, v]) => at2(add(add(G.p, G.ax[a], u * G.L * sgn(G.ax[a], eyeDir)), G.ax[b], v * G.L * sgn(G.ax[b], eyeDir))));
      if (q.every(Boolean) && inside(P, q)) return n;
    }
  return best;
}
const inside = (p, q) => {
  let s = 0;
  for (let i = 0; i < 4; i++) {
    const a = q[i],
      b = q[(i + 1) % 4],
      k = (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
    if (k > 0) s++;
    else s--;
  }
  return Math.abs(s) === 4;
};
const along = (p, d, R) => {
  const w = sub(p, R.from),
    b = dot(d, R.dir),
    D = dot(d, w),
    E = dot(R.dir, w),
    n = 1 - b * b;
  return n < 1e-5 ? 0 : (b * E - D) / n;
};
const onPlane = (p, n, R) => {
  const k = dot(R.dir, n);
  if (Math.abs(k) < 1e-5) return null;
  const t = dot(sub(p, R.from), n) / k;
  return t > 0 || V.cam.flat ? add(R.from, R.dir, t) : null;
};

// what the size tool changes on each kind of object
export function sizeOf(o) {
  for (const p of ['mesh', 'sprite', 'water', 'mirror', 'grass', 'scatter'])
    if (o[p] && !(p === 'mesh' && o.inside && 0)) {
      const v = o[p].size || { mesh: [1, 1, 1], sprite: [1, 1], water: [200, 200], mirror: [2, 3], grass: [30, 30], scatter: [40, 40] }[p];
      return {
        path: p + '.size',
        v,
        map:
          v.length === 3
            ? [0, 1, 2]
            : ['water', 'grass', 'scatter'].includes(p) || (p === 'mirror' && o.mirror.floor)
              ? [0, -1, 1]
              : [0, 1, -1],
      };
    }
  if (o.terrain) return { path: 'terrain.size', v: [o.terrain.size ?? 80], map: [0, -1, 0] };
  if (o.text) return { path: 'text.size', v: [o.text.size ?? 0.6], map: [0, 0, 0] };
  if (o.person) return { path: 'person.height', v: [o.person.height ?? 1.8], map: [0, 0, 0] };
  if (o.model?.height) return { path: 'model.height', v: [o.model.height], map: [0, 0, 0] };
  return { path: 'scale', v: [o.scale ?? 1], map: [0, 0, 0] };
}

function begin(handle, x, y, e) {
  const G = place();
  if (!G) return;
  const v = view(),
    R = ray(x, y);
  breakUndo();
  drag = {
    handle,
    G,
    x,
    y,
    key: 'drag' + performance.now(),
    copy: e.altKey && handle.length < 3 && !/^r|^s/.test(handle),
    start: G.ids.map(id => {
      const o = v.get(id);
      return { id, W: worldOf(v, id), up: v.up(id), o, size: sizeOf(o) };
    }),
  };
  if (drag.copy) {
    const r = run(
      G.ids.map(id => ({ copy: id, times: 1 })),
      { label: 'Duplicate', key: drag.key, sel: 'added' },
    );
    if (r) {
      const nv = view();
      drag.G = { ...G, ids: r.added };
      drag.start = r.added.map(id => ({ id, W: worldOf(nv, id), up: nv.up(id), o: nv.get(id), size: sizeOf(nv.get(id)) }));
    }
  }
  const k = 'xyz'.indexOf(handle[handle.length - 1]);
  if (/^[xyz]$/.test(handle)) drag.t0 = along(G.p, G.ax[k], R);
  else if (/^(xy|xz|yz)$/.test(handle)) {
    drag.n = G.ax[3 - 'xyz'.indexOf(handle[0]) - 'xyz'.indexOf(handle[1])];
    drag.p0 = onPlane(G.p, drag.n, R) || G.p;
  } else if (handle === 'free') {
    const c = at2(G.p);
    drag.off = [c[0] - x, c[1] - y];
    const b = bounds(v, G.id, S.doc);
    drag.low = b ? G.p[1] - b.lo[1] : 0;
    drag.half = b ? sub(b.hi, b.lo).map(q => q / 2) : [0, 0, 0];
    const ids = new Set(G.ids.flatMap(id => [id, ...under(v, id)]));
    drag.skip = t => {
      const id = V.stage.idOf(t);
      return !!id && !ids.has(id) && V.stage.nodes.get(id)?.on;
    };
    drag.ids = ids;
  } else if (handle[0] === 'r') {
    const c = at2(G.p);
    drag.c = c;
    drag.axis =
      handle === 'rv' ? norm(V.cam.flat ? V.app.camera.forward : sub(G.p, [V.app.camera.x, V.app.camera.y, V.app.camera.z])) : G.ax[k];
    const f = dot(drag.axis, V.app.camera.forward);
    drag.sign = f > 0 ? 1 : -1;
    drag.edge = Math.abs(f) < 0.22;
    drag.a0 = Math.atan2(y - c[1], x - c[0]);
    drag.sum = 0;
    drag.last = drag.a0;
    if (drag.edge) {
      const s = at2(add(G.p, cross(drag.axis, norm(sub([V.app.camera.x, V.app.camera.y, V.app.camera.z], G.p))), G.L));
      drag.tan = norm([s[0] - c[0], s[1] - c[1], 0]);
    }
  } else if (handle[0] === 's' && k >= 0) drag.t0 = Math.max(G.L * 0.2, along(G.p, G.ax[k], R));
}
function pull(x, y, e) {
  const D = drag,
    G = D.G,
    R = ray(x, y),
    snap = S.snap !== (e.ctrlKey || e.metaKey),
    st = S.steps,
    ops = [],
    k = 'xyz'.indexOf(D.handle[D.handle.length - 1]);
  let say = '';
  const shift = (d, axes) => {
    const lead = D.start[D.start.length - 1];
    if (snap && axes) {
      if (!S.local) d = d.map((q, i) => (axes[i] ? Math.round((lead.W.p[i] + q) / st.move) * st.move - lead.W.p[i] : q));
      else {
        const l = G.ax.map(a => dot(d, a)),
          m = l.map((q, i) => (axes[i] ? Math.round(q / st.move) * st.move : 0));
        d = [0, 1, 2].map(i => G.ax[0][i] * m[0] + G.ax[1][i] * m[1] + G.ax[2][i] * m[2]);
      }
    }
    const v = view();
    for (const s of D.start) ops.push({ set: s.id, to: { at: toLocal(v, s.up, { p: add(s.W.p, d), q: s.W.q, s: s.W.s }).at } });
    say =
      axes && axes.filter(Boolean).length === 1
        ? `${LET[k]} ${fmt(S.local ? dot(d, G.ax[k]) : lead.W.p[k] + d[k])}`
        : add(lead.W.p, d).map(fmt).join('  ');
  };
  if (/^[xyz]$/.test(D.handle)) {
    const t = along(G.p, G.ax[k], R) - D.t0;
    if (Math.abs(t) > 1e5) return;
    shift(
      G.ax[k].map(q => q * t),
      [0, 1, 2].map(i => i === k),
    );
  } else if (/^(xy|xz|yz)$/.test(D.handle)) {
    const p = onPlane(G.p, D.n, R);
    if (!p) return;
    shift(
      sub(p, D.p0),
      [0, 1, 2].map(i => D.handle.includes('xyz'[i])),
    );
  } else if (D.handle === 'free') {
    const q = ray(x + D.off[0], y + D.off[1]),
      flat = spaceOf(S.doc, S.space).world?.flat;
    if (flat) {
      const p = onPlane(G.p, [0, 0, 1], q);
      if (p) shift(sub(p, G.p), [true, true, false]);
    } else {
      const hit = V.app.raycast(q.from, q.dir, 5000, D.skip);
      let p = null;
      if (hit) {
        const n = hit.normal;
        if (n[1] > 0.5) {
          p = [
            snap ? Math.round(hit.point[0] / st.move) * st.move : hit.point[0],
            0,
            snap ? Math.round(hit.point[2] / st.move) * st.move : hit.point[2],
          ];
          const h2 = V.app.raycast([p[0], hit.point[1] + 3, p[2]], [0, -1, 0], 12, D.skip);
          p[1] = (h2 ? h2.point[1] : hit.point[1]) + D.low;
        } else {
          const o = Math.abs(n[0]) * D.half[0] + Math.abs(n[1]) * D.half[1] + Math.abs(n[2]) * D.half[2];
          p = add(hit.point, n, o);
          if (snap) p = p.map((c, i) => (Math.abs(n[i]) > 0.7 ? c : Math.round(c / st.move) * st.move));
        }
      } else {
        p = onPlane([0, G.p[1], 0], [0, 1, 0], q);
        if (p && Math.hypot(...sub(p, V.cam.at)) > V.cam.dist * 12) p = null;
        if (p && snap) p = [Math.round(p[0] / st.move) * st.move, p[1], Math.round(p[2] / st.move) * st.move];
      }
      if (p) shift(sub(p, G.p), null);
    }
  } else if (D.handle[0] === 'r') {
    let a;
    if (D.edge) a = ((x - D.x) * D.tan[0] + (y - D.y) * D.tan[1]) / LEN();
    else {
      const now = Math.atan2(y - D.c[1], x - D.c[0]);
      let d = now - D.last;
      d -= Math.round(d / (Math.PI * 2)) * Math.PI * 2;
      D.sum += d;
      D.last = now;
      a = D.sum * D.sign;
    }
    if (snap) {
      const q = (st.turn * Math.PI) / 180;
      a = Math.round(a / q) * q;
    }
    D.turn = D.edge ? 0 : a;
    const dq = quat.axis(D.axis, a),
      v = view();
    for (const s of D.start) {
      const p = D.start.length > 1 ? add(G.p, quat.rotate(dq, sub(s.W.p, G.p))) : s.W.p,
        L = toLocal(v, s.up, { p, q: quat.normalize(quat.mul(dq, s.W.q)), s: s.W.s });
      const t = s.o.turn || [0, 0, 0],
        alone = k >= 0 && !S.local && s.up === undefined && [0, 1, 2].every(i => i === k || !t[i]);
      ops.push({
        set: s.id,
        to: {
          turn: alone ? t.map((q, i) => (i === k ? wrap(q + (a * 180) / Math.PI) : q)) : L.turn,
          ...(D.start.length > 1 ? { at: L.at } : {}),
        },
      });
    }
    say = `${fmt((a * 180) / Math.PI)}°`;
  } else {
    let m;
    if (k >= 0) m = Math.max(0.01, along(G.p, G.ax[k], R) / D.t0);
    else m = Math.exp((x - D.x - (y - D.y)) / 160);
    D.k = m;
    for (const s of D.start) {
      const z = s.size,
        i = k >= 0 ? z.map[k] : -1;
      let val;
      if (k >= 0 && i >= 0 && z.v.length > 1) {
        val = [...z.v];
        val[i] = z.v[i] * m;
        if (snap) val[i] = Math.max(st.size, Math.round(val[i] / st.size) * st.size);
        val[i] = tidy(Math.max(0.001, val[i]));
      } else if (k >= 0 && i < 0) continue;
      else
        val = z.v.map(q => {
          let r = q * m;
          if (snap) r = Math.max(st.size, Math.round(r / st.size) * st.size);
          return tidy(Math.max(0.001, r));
        });
      if (k < 0 && snap && z.v.length > 1) {
        const lead = z.v[0],
          r = Math.max(st.size, Math.round((lead * m) / st.size) * st.size) / lead;
        val = z.v.map(q => tidy(q * r));
      }
      ops.push({ set: s.id, to: { [z.path]: val.length === 1 ? val[0] : val } });
      say = val.map(fmt).join('  ×  ');
    }
  }
  note = { t: say, x: Math.min(x + 18, W - 160), y: Math.max(18, y - 26) };
  if (ops.length) run(ops, { label: { r: 'Rotate', s: 'Resize' }[D.handle[0]] || 'Move', key: D.key, stay: 1e9 });
  dirty = true;
}
const fmt = v => String(Math.round(v * 100) / 100),
  wrap = a => tidy(((((a + 180) % 360) + 360) % 360) - 180);

// ---------- the little axes in the corner ----------
const CX = () => W - 50,
  CY = () => 50;
function compass() {
  if (W < 380 && coarse()) return;
  const [r, u, f] = V.app.camera.axes,
    c = [CX(), CY()],
    R = 27,
    l = [];
  AX.forEach((a, k) => {
    for (const s of [1, -1]) l.push({ k, s, x: c[0] + dot(a, r) * s * R, y: c[1] - dot(a, u) * s * R, z: dot(a, f) * s });
  });
  l.sort((a, b) => b.z - a.z);
  g.save();
  for (const p of l) {
    const a = p.z > 0.2 ? 0.5 : 1;
    g.globalAlpha = a;
    if (p.s > 0) {
      edge(
        () => {
          g.moveTo(c[0], c[1]);
          g.lineTo(p.x, p.y);
        },
        1.6,
        a,
      );
      g.beginPath();
      g.arc(p.x, p.y, 9, 0, 7);
      g.fillStyle = '#fff';
      g.fill();
      g.font = '700 11px Archivo, system-ui, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = '#000';
      g.fillText(LET[p.k], p.x, p.y + 0.5);
    } else blob(() => g.arc(p.x, p.y, 4, 0, 7), a * 0.8, '#000');
  }
  g.restore();
  if (V.cam.flat) {
    g.save();
    g.font = '600 10.5px Archivo, system-ui, sans-serif';
    g.textAlign = 'center';
    g.fillStyle = '#fff';
    g.shadowColor = '#000';
    g.shadowBlur = 3;
    g.fillText('Flat', c[0], c[1] + 46);
    g.restore();
  }
}
function onCompass(x, y) {
  if ((W < 380 && coarse()) || Math.hypot(x - CX(), y - CY()) > 42) return null;
  const [r, u, f] = V.app.camera.axes;
  let best = 'mid',
    bd = 13;
  AX.forEach((a, k) => {
    for (const s of [1, -1]) {
      const d = Math.hypot(x - CX() - dot(a, r) * s * 27, y - CY() + dot(a, u) * s * 27) + (dot(a, f) * s > 0.2 ? 3 : 0);
      if (d < bd) {
        bd = d;
        best = (s < 0 ? '-' : '') + 'xyz'[k];
      }
    }
  });
  return best;
}

// ---------- choosing ----------
export function hitAt(x, y, fat = 1) {
  let near = null,
    nd = 15 * fat;
  for (const p of picks) {
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < nd) {
      nd = d;
      near = p;
    }
  }
  if (near) return near.id;
  const R = ray(x, y),
    hit = V.app.raycast(R.from, R.dir, 1e5, t => {
      const id = V.stage.idOf(t),
        n = id && V.stage.nodes.get(id);
      return !!n && n.on && !locked(id);
    });
  return hit ? V.stage.idOf(hit.thing) : null;
}
export function rootOf(id) {
  return id && id.includes('/') ? id.split('/')[0] : id;
}
function tap(x, y, e, fat) {
  let id = hitAt(x, y, fat);
  const r = rootOf(id),
    many = e.shiftKey || e.ctrlKey || e.metaKey;
  if (id && r !== id && !S.sel.includes(r) && !S.sel.some(s => s.startsWith(r + '/'))) id = r;
  if (!id) {
    if (!many) select([]);
    return;
  }
  select([id], { add: many, from: 'view' });
}
function under2(x, y) {
  const r = over.getBoundingClientRect();
  return [x - r.left, y - r.top];
}

function input() {
  const P = new Map();
  let mode = null,
    sx = 0,
    sy = 0,
    lx = 0,
    ly = 0,
    moved = false,
    t0 = 0,
    gap = 0,
    ang = 0,
    mid = null,
    hold = 0,
    lastTap = 0,
    down = null;
  over.addEventListener('contextmenu', e => e.preventDefault());
  const holdMenu = (x, y, e, handle) => {
    // a finger that stays where it is opens the menu
    hold = setTimeout(() => {
      if (moved || P.size !== 1) return;
      mode = drag = note = V.hover = null;
      navigator.vibrate?.(10);
      const q = handle ? S.sel[S.sel.length - 1] : hitAt(x, y, 1.9);
      if (q && !S.sel.includes(q)) tap(x, y, e, 1.9);
      emit('viewmenu', { x: e.clientX, y: e.clientY, id: q });
    }, 520);
  };
  over.addEventListener('pointerdown', e => {
    stir();
    emit('viewpress');
    if (S.playing) return;
    over.focus({ preventScroll: true });
    const [x, y] = under2(e.clientX, e.clientY),
      touch = e.pointerType === 'touch',
      fat = touch ? 1.9 : 1;
    P.set(e.pointerId, [x, y]);
    try {
      over.setPointerCapture(e.pointerId);
    } catch {
      /* gone */
    }
    glide = null;
    if (P.size === 2) {
      clearTimeout(hold);
      if (mode === 'drag' && drag && !moved) {
        drag = null;
        note = null;
      }
      if (mode !== 'drag' && mode !== 'tool') {
        mode = 'two';
        const [a, b] = [...P.values()];
        gap = Math.hypot(a[0] - b[0], a[1] - b[1]);
        ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
        mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        box = null;
      }
      return;
    }
    if (P.size > 2) return;
    sx = lx = x;
    sy = ly = y;
    moved = false;
    t0 = performance.now();
    down = e;
    const c = onCompass(x, y);
    if (c && e.button === 0) {
      mode = 'compass';
      return;
    }
    if (V.mode?.down && e.button === 0 && !e.altKey && V.mode.down(x, y, e) !== false) {
      mode = 'tool';
      return;
    }
    if (e.button === 1 || (e.button === 0 && S.tool === 'hand' && !e.altKey)) {
      mode = 'pan';
      return;
    }
    if (e.button === 2) {
      mode = e.altKey ? 'zoom' : 'fly';
      V.fly = { v: [0, 0, 0] };
      over.style.cursor = 'grabbing';
      return;
    }
    if (e.altKey && !grabbed(x, y, fat)) {
      mode = 'orbit';
      return;
    }
    const hd = grab(x, y, fat);
    if (hd) {
      mode = 'drag';
      V.hover = hd;
      begin(hd, x, y, e);
      if (touch) holdMenu(x, y, e, true);
      dirty = true;
      V.app.wake();
      return;
    }
    if (touch || e.pointerType === 'pen') {
      const id = S.sel.length && S.tool === 'move' ? hitAt(x, y, 1.2) : null,
        mine =
          id &&
          !locked(id) &&
          S.sel.some(s => s === id || id.startsWith(s + '/') || under(view(), s).includes(id)) &&
          !get(S.sel[S.sel.length - 1])?.terrain &&
          !get(S.sel[S.sel.length - 1])?.water;
      mode = mine ? 'grab' : spaceOf(S.doc, S.space).world?.flat || V.cam.flat ? 'pan' : 'orbit';
      holdMenu(x, y, e);
    } else mode = 'box';
  });
  over.addEventListener('pointermove', e => {
    const [x, y] = under2(e.clientX, e.clientY);
    if (!P.has(e.pointerId)) {
      if (S.playing || e.pointerType === 'touch') return;
      if (V.mode?.hover) {
        V.mode.hover(x, y, e);
        return;
      }
      const hv = S.sel.length ? grab(x, y) : null,
        c = onCompass(x, y);
      if (hv !== V.hover) {
        V.hover = hv;
        dirty = true;
        V.app.wake();
      }
      over.style.cursor = c ? 'pointer' : hv ? (hv[0] === 'r' ? 'grab' : 'move') : S.tool === 'hand' ? 'grab' : 'default';
      return;
    }
    P.set(e.pointerId, [x, y]);
    stir();
    if (mode === 'two' && P.size >= 2) {
      const [a, b] = [...P.values()],
        G2 = Math.hypot(a[0] - b[0], a[1] - b[1]),
        A = Math.atan2(b[1] - a[1], b[0] - a[0]),
        m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      pan(m[0] - mid[0], m[1] - mid[1]);
      let da = A - ang;
      da -= Math.round(da / 6.2832) * 6.2832;
      const flat = spaceOf(S.doc, S.space).world?.flat;
      moveCam({ dist: V.cam.dist * clamp(gap / Math.max(G2, 1), 0.5, 2), yaw: V.cam.yaw + (Math.abs(da) < 0.3 && !flat ? da : 0) });
      gap = G2;
      ang = A;
      mid = m;
      moved = true;
      return;
    }
    if (P.size > 1) return;
    const dx = x - lx,
      dy = y - ly;
    if (!moved && Math.hypot(x - sx, y - sy) < (e.pointerType === 'touch' ? 7 : 3)) return;
    if (!moved) {
      moved = true;
      clearTimeout(hold);
      if (mode === 'grab') {
        mode = 'drag';
        begin('free', sx, sy, e);
      }
    }
    lx = x;
    ly = y;
    if (mode === 'tool') V.mode?.move?.(x, y, e);
    else if (mode === 'drag' && drag) pull(x, y, e);
    else if (mode === 'orbit') moveCam({ yaw: V.cam.yaw - dx * 0.0065, tilt: V.cam.tilt + dy * 0.0065 });
    else if (mode === 'pan') pan(dx, dy);
    else if (mode === 'zoom') moveCam({ dist: V.cam.dist * Math.exp((dx - dy) * -0.006) });
    else if (mode === 'fly') look(dx, dy);
    else if (mode === 'box') {
      box = [Math.min(sx, x), Math.min(sy, y), Math.max(sx, x), Math.max(sy, y)];
      dirty = true;
      V.app.wake();
    } else if (mode === 'compass' && Math.hypot(x - sx, y - sy) > 6) mode = 'orbit';
  });
  const up = e => {
    if (!P.has(e.pointerId)) return;
    const [x, y] = under2(e.clientX, e.clientY);
    P.delete(e.pointerId);
    clearTimeout(hold);
    over.style.cursor = '';
    if (mode === 'two') {
      if (!P.size) mode = null;
      return;
    }
    if (P.size) return;
    const m = mode,
      now = performance.now();
    mode = null;
    V.fly = null;
    if (m === 'tool') {
      V.mode?.up?.(x, y, e);
      return;
    }
    if (m === 'drag') {
      drag = null;
      note = null;
      V.hover = null;
      breakUndo();
      dirty = true;
      V.app.wake();
      if (!moved && e.type === 'pointerup') tap(x, y, e, 1);
      emit('dragend');
      return;
    }
    if (e.type === 'pointercancel') {
      box = null;
      dirty = true;
      return;
    }
    if (m === 'compass') {
      const c = onCompass(x, y);
      if (c === 'mid') flip();
      else if (c) lookFrom(c);
      return;
    }
    if (m === 'box' && moved) {
      const [a, b, c, d] = box;
      box = null;
      dirty = true;
      const v = view(),
        l = v.order.filter(id => {
          if (id.includes('/') || isOff(v, id) || locked(id)) return false;
          const o = v.get(id);
          if (o.terrain || o.water || o.ui) return false;
          const bb = bounds(v, id, S.doc, !!o.prefab),
            p = at2(bb ? [0, 1, 2].map(i => (bb.lo[i] + bb.hi[i]) / 2) : worldOf(v, id).p);
          return (bb || o.light || o.camera || o.sound || o.particles) && p && p[0] >= a && p[0] <= c && p[1] >= b && p[1] <= d;
        });
      select(l, { add: down.shiftKey, toggle: false, from: 'view' });
      V.app.wake();
      return;
    }
    if (moved) return;
    if (m === 'fly') {
      const id = hitAt(x, y);
      if (id && !S.sel.includes(id) && !S.sel.includes(rootOf(id))) tap(x, y, e, 1);
      emit('viewmenu', { x: e.clientX, y: e.clientY, id });
      return;
    }
    if (m === 'box' || m === 'orbit' || m === 'pan' || m === 'grab') {
      const twice = now - lastTap < 340;
      lastTap = now;
      if (twice && S.sel.length) {
        const id = hitAt(x, y, 1.5);
        if (id && rootOf(id) !== id && S.sel[0] === rootOf(id)) select([id], { from: 'view' });
        else focus();
      } else tap(x, y, e, e.pointerType === 'touch' ? 1.9 : 1);
    }
  };
  over.addEventListener('pointerup', up);
  over.addEventListener('pointercancel', up);
  over.addEventListener(
    'wheel',
    e => {
      e.preventDefault();
      if (S.playing) return;
      stir();
      glide = null;
      const k = e.deltaMode === 1 ? 24 : 1;
      if (V.mode?.wheel?.(e.deltaY * k, e)) return;
      if (e.shiftKey && !e.ctrlKey) {
        pan(-(e.deltaX || e.deltaY) * 0.8, -(e.deltaX ? e.deltaY : 0) * 0.8);
        return;
      }
      const [x, y] = under2(e.clientX, e.clientY),
        f = Math.exp(clamp(e.deltaY * k, -160, 160) * (e.ctrlKey ? 0.009 : 0.0016)),
        old = V.cam.dist,
        u = (old / H) * (V.cam.flat ? 1.04 : 1.04),
        [r, uu] = V.app.camera.axes,
        sh = 1 - f;
      const ox = (x - W / 2) * u * sh,
        oy = (H / 2 - y) * u * sh;
      moveCam({ dist: old * f, at: add(add(V.cam.at, r, ox), uu, oy) });
    },
    { passive: false },
  );
  over.addEventListener('pointerleave', () => {
    if (V.hover && !drag) {
      V.hover = null;
      dirty = true;
      V.app.wake();
    }
    V.mode?.away?.();
  });
  over.addEventListener('lostpointercapture', () => {});
}
const grabbed = (x, y, f) => /^[xyz]{1,2}$|free/.test(grab(x, y, f) || '');
function pan(dx, dy) {
  const u = V.cam.flat ? V.app.camera.ortho / H : (V.cam.dist * 1.04) / H,
    [r, up] = V.app.camera.axes;
  moveCam({ at: add(add(V.cam.at, r, -dx * u), up, dy * u) });
}
function look(dx, dy) {
  const c = V.cam,
    C = V.app.camera,
    e = [C.x, C.y, C.z];
  if (c.flat) return pan(dx, dy);
  c.yaw -= dx * 0.0042;
  c.tilt = clamp(c.tilt + dy * 0.0042, -1.56, 1.56);
  const k = Math.cos(c.tilt),
    d = [Math.sin(c.yaw) * k, Math.sin(c.tilt), Math.cos(c.yaw) * k];
  moveCam({
    at: sub(
      e,
      d.map(v => v * c.dist),
    ),
  });
}
export const held = new Set(); // keys held while flying with the right button down
function fly(dt) {
  if (!V.fly) return;
  const k = n => (held.has(n) ? 1 : 0),
    [r, u, f] = V.app.camera.axes,
    m = [k('d') - k('a'), k('e') - k('q'), k('w') - k('s')],
    s = Math.max(2, V.cam.dist * 0.9) * (held.has('shift') ? 3 : 1),
    v = V.fly.v;
  for (let i = 0; i < 3; i++) v[i] += (m[i] * s - v[i]) * Math.min(1, dt * 9);
  if (Math.hypot(...v) < 0.01) return;
  moveCam({ at: add(add(add(V.cam.at, r, v[0] * dt), [0, 1, 0], v[1] * dt), f, v[2] * dt) });
  void u;
}

// ---------- putting new things in the picture ----------
export function spotFor(x = W / 2, y = H / 2) {
  // where something new should go
  const flat = spaceOf(S.doc, S.space).world?.flat,
    R = ray(x, y);
  if (flat) {
    const p = onPlane([0, 0, 0], [0, 0, 1], R);
    return { p: p ? p.map((v, i) => (i === 2 ? 0 : snapTo(v))) : [0, 0, 0], floor: false };
  }
  const hit = V.app.raycast(R.from, R.dir, 400, t => {
    const id = V.stage.idOf(t);
    return !!id && V.stage.nodes.get(id)?.on && !drag_?.has(id);
  });
  if (hit && hit.normal[1] > 0.3) {
    const X = snapTo(hit.point[0]),
      Z = snapTo(hit.point[2]),
      q = V.app.raycast([X, hit.point[1] + 2, Z], [0, -1, 0], 8, t => {
        const id = V.stage.idOf(t);
        return !!id && V.stage.nodes.get(id)?.on && !drag_?.has(id);
      });
    return { p: [X, (q || hit).point[1], Z], floor: true };
  }
  if (hit) return { p: hit.point.map(tidy), floor: false, n: hit.normal };
  const p = onPlane([0, 0, 0], [0, 1, 0], R);
  if (p && Math.hypot(...sub(p, R.from)) < V.cam.dist * 5 + 30) return { p: [snapTo(p[0]), 0, snapTo(p[2])], floor: true };
  return { p: add(R.from, R.dir, V.cam.dist).map(snapTo), floor: false };
}
const snapTo = v => (S.snap ? Math.round(v / S.steps.move) * S.steps.move : tidy(v));
let drag_ = null;
export function addThing(spec, o = {}) {
  // drop a new object into the scene, standing on what is there
  const list = [].concat(spec).map(s => (typeof s === 'string' ? { prefab: s } : s)),
    at = o.at || spotFor(o.x, o.y),
    first = list[0],
    loose = first.ui || first.terrain || first.water || first.at;
  breakUndo();
  const r = run([{ add: list.map(s => ({ ...s, ...(loose ? {} : { at: at.p }) })), ...(o.in !== undefined ? { in: o.in } : {}) }], {
    label: 'Add ' + (first.name || first.prefab || 'object'),
    sel: 'added',
    key: o.key,
  });
  if (!r) return null;
  if (at.floor && !loose && o.in === undefined) {
    const v = view(),
      id = r.added[0],
      b = bounds(v, id, S.doc),
      W0 = worldOf(v, id),
      oo = v.get(id),
      lift = (b ? at.p[1] - footOf(v, id, S.doc) : oo.light || oo.camera ? 3 : 0) + (o.lift && b ? o.lift : 0);
    if (Math.abs(lift) > 1e-4) run([{ set: id, to: { at: [W0.p[0], W0.p[1] + lift, W0.p[2]] } }], { key: o.key || 'add', stay: 1e9 });
  }
  breakUndo();
  emit('added', r.added);
  return r.added;
}
function drops() {
  let live = null;
  drop(el, {
    takes: w => ['object', 'prefab', 'model', 'image', 'sound', 'material', 'script', 'new'].includes(w.kind) && !S.playing,
    over(w, X, Y) {
      const [x, y] = under2(X, Y);
      if (w.kind === 'material' || w.kind === 'script' || w.kind === 'sound') {
        const id = hitAt(x, y);
        V.stage.mark(id ? [id, ...under(view(), id)] : S.sel);
        return;
      }
      if (w.kind === 'object') return;
      if (!live) {
        live = { key: 'dragin' + performance.now(), ids: null, ok: false };
        drag_ = null;
        live.ids = addThing(w.spec || specFor(w), { x, y, key: live.key });
        drag_ = new Set(live.ids?.flatMap(id => [id, ...under(view(), id)]));
        return;
      }
      const id = live.ids?.[0];
      if (!id || !get(id)) return;
      const at = spotFor(x, y),
        v = view(),
        b = bounds(v, id, S.doc),
        T = worldOf(v, id),
        o = get(id);
      if (o.ui || o.terrain || o.water) return;
      const lift = at.floor && b ? T.p[1] - footOf(v, id, S.doc) : 0,
        p = [...at.p];
      p[1] += lift;
      run([{ set: id, to: { at: p.map(tidy) } }], { key: live.key, stay: 1e9 });
    },
    out() {
      V.stage.mark(S.sel);
      if (live) {
        live = null;
        drag_ = null;
        undo();
      }
    },
    drop(w, X, Y) {
      const [x, y] = under2(X, Y);
      V.stage.mark(S.sel);
      drag_ = null;
      if (live) {
        live = null;
        breakUndo();
        over.focus({ preventScroll: true });
        return;
      }
      const id = hitAt(x, y);
      if (w.kind === 'object' || (!id && w.kind !== 'sound')) return;
      give(id, w);
    },
  });
}
export function specFor(w) {
  if (w.kind === 'prefab') return { prefab: w.name };
  if (w.kind === 'model') return { name: w.name.replace(/\.\w+$/, ''), model: { file: w.name, ...fitModel(w.name) } };
  if (w.kind === 'image') {
    const f = S.doc.files[w.name],
      a = f?.w && f?.h ? f.w / f.h : 1;
    return { name: w.name.replace(/\.\w+$/, ''), sprite: { image: w.name, size: a >= 1 ? [tidy(2), tidy(2 / a)] : [tidy(2 * a), 2] } };
  }
  if (w.kind === 'sound') return { name: w.name.replace(/\.\w+$/, ''), sound: { clip: w.name } };
  return { name: w.name || 'Object' };
}
const fitModel = n => {
  const f = S.doc.files[n];
  if (!f?.high) return {};
  const big = Math.max(f.wide, f.high, f.deep);
  return big > 60 || big < 0.05 ? { height: tidy((1.8 * f.high) / big) } : {};
}; // odd sizes are made person-sized
export function give(id, w) {
  // put a material, script, picture or sound on an object
  const o = get(id);
  if (!o) {
    if (w.kind === 'sound') addThing(specFor(w));
    return;
  }
  if (w.kind === 'material') {
    if (o.mesh || o.model)
      run([{ set: id, to: { [(o.mesh ? 'mesh' : 'model') + '.material']: w.name } }], { label: 'Give material', sel: [id] });
    else toast(`${o.name} has no Mesh to color`);
  } else if (w.kind === 'script') {
    const n = w.name.replace(/\.js$/, '');
    if (o.scripts?.[n]) toast(`${o.name} already has ${n}`);
    else run([{ set: id, to: { scripts: { [n]: {} } } }], { label: 'Add ' + n, sel: [id] });
  } else if (w.kind === 'image') {
    if (o.mesh) run([{ set: id, to: { 'mesh.map': w.name, 'mesh.color': '#ffffff' } }], { label: 'Give texture', sel: [id] });
    else if (o.sprite) run([{ set: id, to: { 'sprite.image': w.name } }], { sel: [id] });
  } else if (w.kind === 'sound') run([{ set: id, to: { 'sound.clip': w.name } }], { label: 'Give sound', sel: [id] });
}
export function toFloor() {
  const v = view(),
    ops = [];
  for (const id of tops()) {
    const T = worldOf(v, id),
      y0 = footOf(v, id, S.doc),
      mine = new Set([id, ...under(v, id)]),
      hit =
        V.app.raycast([T.p[0], y0 + 0.02, T.p[2]], [0, -1, 0], 2000, t => {
          const q = V.stage.idOf(t);
          return !!q && !mine.has(q);
        }) ||
        V.app.raycast([T.p[0], y0 + 400, T.p[2]], [0, -1, 0], 2000, t => {
          const q = V.stage.idOf(t);
          return !!q && !mine.has(q);
        }),
      f = hit ? hit.point[1] : (floorAt(S.doc, S.space, T.p[0], T.p[2], mine)?.y ?? 0);
    T.p[1] += f - y0;
    ops.push({ set: id, to: { at: toLocal(v, v.up(id), T).at } });
  }
  if (ops.length) run(ops, { label: 'Drop to floor' });
}

// ---------- pictures of the scene ----------
export function shot({ wide = 960, high, from, to, of, labels, clean = true, type = 'image/jpeg' } = {}) {
  // -> canvas
  const app = V.app,
    C = app.camera,
    w = app.world.camera,
    keepW = { eye: [...w.eye], target: [...w.target], fov: w.fov, ortho: w.ortho },
    was = { x: C.x, y: C.y, z: C.z, t: [...C.target], o: C.ortho, f: C.fov };
  if (of) {
    const b = all([].concat(of));
    if (b) {
      const s = Math.hypot(...sub(b.hi, b.lo)) || 2,
        m = [0, 1, 2].map(i => (b.lo[i] + b.hi[i]) / 2),
        d = from ? norm(sub(from, m)) : norm([0.7, 0.55, 1]);
      to = m;
      from = add(m, d, Math.max(1.2, s * 1.25));
    }
  }
  if (from) {
    const t = to || V.cam.at;
    C.x = from[0];
    C.y = from[1];
    C.z = from[2];
    C.target = [...t];
    C.ortho = 0;
    for (let i = 0; i < 3; i++) {
      w.eye[i] = from[i];
      w.target[i] = t[i];
    }
    w.ortho = 0;
    w.fov = 55;
  }
  const lined = [...app.world.lined],
    eyes = eye ? eye.on : false;
  if (clean) {
    app.world.lined.clear();
    app.world.lineCount = 0;
    if (eye) eye.on = false;
  }
  const n = [];
  if (labels) {
    const v = view();
    for (const id of v.order) {
      if (id.includes('/') || isOff(v, id)) continue;
      const o = v.get(id);
      if (o.ui || o.terrain || o.water || o.grass) continue;
      const b = bounds(v, id, S.doc, !!o.prefab),
        p = b ? [(b.lo[0] + b.hi[0]) / 2, b.hi[1], (b.lo[2] + b.hi[2]) / 2] : worldOf(v, id).p,
        s = C.screen(p);
      if (s.visible && s.x > 0 && s.y > 0 && s.x < W && s.y < H) n.push([id, s.x, s.y, s.depth]);
    }
  }
  for (let i = 0; i < (from ? 2 : 1); i++) {
    app.dirty = 2;
    app.renderer.frame(app.world, app.canvas.width, app.canvas.height);
  }
  const k = Math.min(1, wide / W),
    cw = Math.round(W * k),
    ch = high || Math.round(H * k),
    c = Object.assign(document.createElement('canvas'), { width: cw, height: ch }),
    q = c.getContext('2d');
  const sc = Math.max(cw / W, ch / H);
  q.drawImage(app.canvas, (cw - W * sc) / 2, (ch - H * sc) / 2, W * sc, H * sc);
  if (labels) {
    q.font = '600 12px Archivo, system-ui, sans-serif';
    q.textBaseline = 'middle';
    n.sort((a, b) => a[3] - b[3]);
    const used = [];
    for (const [id, x, y] of n.slice(0, 60)) {
      const X = x * sc + (cw - W * sc) / 2,
        tw = q.measureText(id).width + 8;
      let Y = y * sc + (ch - H * sc) / 2 - 8;
      while (used.some(u => Math.abs(u[0] - X) < (u[2] + tw) / 2 && Math.abs(u[1] - Y) < 16)) Y -= 16;
      if (Y < 8) continue;
      used.push([X, Y, tw]);
      q.fillStyle = 'rgba(0,0,0,.8)';
      q.fillRect(X - tw / 2, Y - 8, tw, 16);
      q.fillStyle = '#fff';
      q.fillText(id, X - tw / 2 + 4, Y + 0.5);
    }
  }
  for (const i of lined) app.world.lined.add(i);
  if (eye) eye.on = eyes;
  if (from) {
    Object.assign(C, { x: was.x, y: was.y, z: was.z, target: was.t, ortho: was.o, fov: was.f });
    for (let i = 0; i < 3; i++) {
      w.eye[i] = keepW.eye[i];
      w.target[i] = keepW.target[i];
    }
    w.fov = keepW.fov;
    w.ortho = keepW.ortho;
  }
  app.wake();
  void type;
  return c;
}
export const V2 = {
  add,
  sub,
  dot,
  cross,
  ray,
  at2,
  onPlane,
  perPx,
  under2,
  get W() {
    return W;
  },
  get H() {
    return H;
  },
  over: () => over,
};
void icon;
void menu;
void open;
void set;
void qOf;
void turnOf;
void terrainOf;
void $;
