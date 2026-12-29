// Little pictures of prefabs, models and materials, made by a small engine of their own.
import { create, clamp } from '../../src/index.js';
import { Stage } from '../play/stage.js';
import { S, blobOf } from './store.js';
import { newDoc, bounds, viewOf } from '../core/doc.js';
import { h } from './dom.js';
import { change } from '../core/ops.js';
import { addProp } from '../core/library.js';

let app = null,
  stage = null,
  idle = 0,
  chain = Promise.resolve();
const cache = new Map(),
  W = 200,
  H = 160;
async function start() {
  if (app) return;
  const c = h('canvas', { width: W, height: H, style: `position:fixed;left:-900px;top:0;width:${W}px;height:${H}px` });
  document.body.append(c);
  app = await create(c, { lazy: true, start: false, quality: 'low', msaa: 4, shadows: false, guard: false, dpr: 1.5, scroll: true });
  stage = new Stage(app, blobOf, n => S.doc.files[n]?.kind);
}
function stop() {
  if (!app) return;
  stage.close();
  const c = app.canvas;
  app.destroy();
  c.remove();
  app = stage = null;
}
const pale = () => document.documentElement.dataset.look === 'white',
  wait = ms => new Promise(r => setTimeout(r, ms));
async function take(doc, space, round) {
  // -> data address
  await start();
  clearTimeout(idle);
  idle = setTimeout(stop, 25000);
  stage.show(doc, space);
  app.grid = false;
  const files = new Set();
  for (const n of stage.nodes.values()) for (const f of n.uses) files.add(f);
  await Promise.all([...files].map(f => stage.files.load(f).catch(() => {})));
  const v = viewOf(doc, space);
  let lo = [1e9, 1e9, 1e9],
    hi = [-1e9, -1e9, -1e9];
  for (const id of v.order)
    if (v.up(id) === undefined) {
      const b = bounds(v, id, doc);
      if (b)
        for (let i = 0; i < 3; i++) {
          lo[i] = Math.min(lo[i], b.lo[i]);
          hi[i] = Math.max(hi[i], b.hi[i]);
        }
    }
  if (lo[0] > hi[0]) return null;
  const c = [0, 1, 2].map(i => (lo[i] + hi[i]) / 2),
    r = Math.max(0.02, Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2),
    d = round ? r * 1.45 : r * 2.15,
    C = app.camera;
  C.fov = 34;
  C.near = Math.max(0.005, d * 0.02);
  C.far = d * 20 + 50;
  const k = round ? 1.02 : 1.22;
  C.at(c[0] + d * 0.62 * k, c[1] + d * 0.5 * k, c[2] + d * 0.86 * k).look(...c);
  app.fog(0);
  app.world.camera.fov = 34;
  for (let i = 0; i < 3; i++) {
    app.frame(1 / 60);
    if (i < 2) await wait(i ? 24 : 60);
  }
  const Q = app.world;
  Q.set.sky = false;
  Q.background = pale() ? [1.75, 1.75, 1.75] : [0.021, 0.021, 0.021];
  Q.look.vignette = 0;
  Q.look.bloom = 0;
  app.dirty = 3;
  app.frame(1 / 60);
  const o = h('canvas', { width: W * 1.5, height: H * 1.5 }),
    g = o.getContext('2d');
  g.drawImage(app.canvas, 0, 0, o.width, o.height);
  Q.set.sky = true;
  Q.background = null;
  return o.toDataURL('image/jpeg', 0.82);
}
const seen = new WeakMap();
let ids = 0;
const idOf = o => {
  if (o === undefined) return 0;
  if (typeof o !== 'object') return String(o);
  let i = seen.get(o);
  if (!i) seen.set(o, (i = ++ids));
  return i;
};
export function thumb(kind, name) {
  const D = S.doc,
    look = pale(),
    old = k => look !== pale() && (cache.delete(k), true);
  if (kind === 'ready') {
    const k = `ready|${pale()}|${name}`,
      had = cache.get(k);
    if (had) return had;
    const p = chain
      .then(() => {
        if (old(k)) return null;
        const d = newDoc(),
          r = change(d, addProp(d, name));
        return r.ok ? take(r.doc, 'prefab:' + name) : null;
      })
      .catch(() => null);
    chain = p;
    cache.set(k, p);
    return p;
  }
  if (kind === 'image')
    return blobOf(name).then(b =>
      b
        ? new Promise(r => {
            const f = new FileReader();
            f.onload = () => r(f.result);
            f.readAsDataURL(b);
          })
        : null,
    );
  const box = { prefab: 'prefabs', material: 'materials', model: 'files' }[kind];
  if (!box || !D[box][name]) return Promise.resolve(null);
  const key = [pale(), S.id, kind, name, idOf(D[box][name]), kind === 'prefab' ? idOf(D.materials) : ''].join('|'),
    had = cache.get(key);
  if (had) return had;
  const p = chain
    .then(() => {
      if (old(key) || S.doc[box]?.[name] === undefined) return null;
      const doc = { ...newDoc(), files: D.files, materials: D.materials, prefabs: D.prefabs };
      if (kind === 'prefab') return take(doc, 'prefab:' + name);
      doc.scenes = {
        Main: {
          world: { sky: 'studio', fog: 0 },
          objects: {
            a: {
              id: 'a',
              name: 'a',
              ...(kind === 'material' ? { mesh: { shape: 'sphere', size: [1, 1, 1], material: name } } : { model: { file: name } }),
            },
          },
        },
      };
      return take(doc, 'Main', kind === 'material');
    })
    .catch(e => {
      console.warn(e.message);
      return null;
    });
  chain = p;
  cache.set(key, p);
  if (cache.size > 400) cache.delete(cache.keys().next().value);
  return p;
}
void clamp;
