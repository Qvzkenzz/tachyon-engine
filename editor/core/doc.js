// The project as plain data. Nothing here ever changes a project in place: every change gives a new one that shares
// the untouched parts with the old one. That makes undo free and lets the editor see what changed by comparing.
import { quat } from '../../src/math.js';
import { PARTS, BASE, LOOK } from './schema.js';

export const FORMAT = 3;
export class Problem extends Error {
  constructor(message, fix) {
    super(message);
    this.fix = fix;
  }
}
export const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
export const own = (o, k) => !!o && Object.prototype.hasOwnProperty.call(o, k);
export const RAD = Math.PI / 180;
export const tidy = v => Math.round(v * 10000) / 10000 + 0;
export const same = (a, b) => {
  if (a === b) return true;
  if (typeof a !== typeof b || a === null || b === null || typeof a !== 'object') return false;
  if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((v, i) => same(v, b[i]));
  const k = Object.keys(a);
  return !Array.isArray(b) && k.length === Object.keys(b).length && k.every(x => own(b, x) && same(a[x], b[x]));
};

export const newScene = (world = {}) => ({ world, objects: {} });
export const newDoc = (name = 'My game') => ({
  tachyon: FORMAT,
  name,
  start: 'Main',
  settings: {},
  scenes: { Main: newScene() },
  prefabs: {},
  materials: {},
  animations: {},
  scripts: {},
  files: {},
});

// ---------- names and ids ----------
export const slug = s =>
  String(s)
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40) || 'object';
export function freeId(objects, name, also) {
  const s = slug(name);
  let id = s,
    i = 2;
  while (own(objects, id) || also?.has(id)) id = `${s}-${i++}`;
  return id;
}
export function freeName(taken, name) {
  if (!taken(name)) return name;
  const m = /^(.*?)[ _]?(\d+)$/.exec(name),
    stem = m ? m[1] : name;
  let i = m ? +m[2] + 1 : 2;
  while (taken(`${stem} ${i}`)) i++;
  return `${stem} ${i}`;
}

// ---------- one space: a scene or a prefab ----------
// space is 'Main' for a scene and 'prefab:Coin' for a prefab. Both hold { objects } in the same form.
export const isPrefabSpace = s => s.startsWith('prefab:');
export const spaceOf = (doc, space) => (isPrefabSpace(space) ? doc.prefabs[space.slice(7)] : doc.scenes[space]);
export function withSpace(doc, space, S) {
  return isPrefabSpace(space)
    ? { ...doc, prefabs: { ...doc.prefabs, [space.slice(7)]: S } }
    : { ...doc, scenes: { ...doc.scenes, [space]: S } };
}
export const withObjects = (doc, space, objects) => withSpace(doc, space, { ...spaceOf(doc, space), objects });

export const byOrder = (a, b) => (a.order ?? 0) - (b.order ?? 0) || (a.id < b.id ? -1 : 1);

// Lay changes over an object: null removes a part or puts a field back to normal
export function lay(base, over) {
  const out = { ...base };
  for (const k in over) {
    const v = over[k];
    if (k === 'kids' || k === 'prefab') continue;
    if (v === null) {
      delete out[k];
      continue;
    }
    if (k === 'scripts' && isObj(v)) {
      const s = { ...out.scripts };
      for (const n in v) {
        if (v[n] === null) delete s[n];
        else s[n] = strip({ ...s[n], ...v[n] });
      }
      out.scripts = s;
      continue;
    }
    out[k] = isObj(v) && own(PARTS, k) ? strip({ ...(isObj(out[k]) ? out[k] : {}), ...v }) : v;
  }
  return out;
}
const strip = o => {
  for (const k in o) if (o[k] === null || o[k] === undefined) delete o[k];
  return o;
};

// ---------- the view: what is really in a space once prefabs are opened up ----------
// Children that come from a prefab have ids like 'coin-3/face'.
const views = new WeakMap(),
  opened = new WeakMap();
const EMPTY = { objects: {} };
function openUp(doc, entry, depth = 0) {
  // -> [root, ...children] for an object made from a prefab
  const P = doc.prefabs[entry.prefab];
  let hit = opened.get(entry);
  if (hit && hit.P === P && hit.all === doc.prefabs) return hit.out;
  if (hit && hit.P === P && !hit.deep) {
    hit.all = doc.prefabs;
    return hit.out;
  }
  const out = [];
  let deep = false;
  if (!P || depth > 8) out.push({ ...entry, missing: P ? undefined : entry.prefab });
  else {
    const kids = entry.kids || {},
      root = P.objects[P.root],
      gone = new Set();
    const { kids: _, ...rest } = entry,
      top = lay(root, rest);
    top.id = entry.id;
    top.name = entry.name;
    top.in = entry.in;
    top.order = entry.order;
    top.prefab = entry.prefab;
    if (root.prefab) {
      deep = true;
    }
    if (entry.in === undefined) delete top.in;
    out.push(top);
    const inside = list => {
      for (const o of list) {
        const over = kids[o.id],
          from = o.in === P.root || o.in === undefined ? entry.id : `${entry.id}/${o.in}`;
        if (over === null || gone.has(o.in)) {
          gone.add(o.id);
          continue;
        }
        const c = over ? lay(o, over) : { ...o };
        c.id = `${entry.id}/${o.id}`;
        c.in = from;
        c.inside = entry.id;
        c.own = o.id;
        if (o.prefab) {
          deep = true;
          for (const n of openUp(doc, { ...c, kids: { ...o.kids, ...sub(kids, o.id) } }, depth + 1)) {
            n.inside = entry.id;
            if (n.id !== c.id) n.own = n.id.slice(entry.id.length + 1);
            out.push(n);
          }
        } else out.push(c);
      }
    };
    if (root.prefab)
      for (const n of openUp(doc, { ...root, kids: { ...root.kids } }, depth + 1).slice(1))
        out.push({
          ...n,
          id: `${entry.id}/${n.id.split('/').slice(1).join('/')}`,
          in: n.in === root.id ? entry.id : `${entry.id}/${n.in.split('/').slice(1).join('/')}`,
          inside: entry.id,
          own: n.id.split('/').slice(1).join('/'),
        });
    inside(viewList(P).filter(o => o.id !== P.root));
  }
  opened.set(entry, { P, all: doc.prefabs, out, deep });
  return out;
}
const sub = (kids, id) => {
  const o = {};
  for (const k in kids) if (k.startsWith(id + '/')) o[k.slice(id.length + 1)] = kids[k];
  return o;
};
// objects of a prefab in tree order, without opening nested prefabs
function viewList(S) {
  const by = new Map();
  for (const id in S.objects) {
    const o = S.objects[id],
      k = o.in ?? '';
    (by.get(k) || by.set(k, []).get(k)).push(o);
  }
  const out = [],
    walk = k => {
      for (const o of (by.get(k) || []).sort(byOrder)) {
        out.push(o);
        walk(o.id);
      }
    };
  walk('');
  return out;
}

export function viewOf(doc, space) {
  const S = spaceOf(doc, space) || EMPTY,
    had = views.get(S.objects);
  if (had && had.prefabs === doc.prefabs) return had.view;
  const map = new Map(),
    by = new Map();
  for (const id in S.objects) {
    const o = S.objects[id];
    if (o.prefab) for (const n of openUp(doc, o)) map.set(n.id, n);
    else map.set(id, o);
  }
  for (const o of map.values()) {
    const k = o.in !== undefined && map.has(o.in) ? o.in : '';
    (by.get(k) || by.set(k, []).get(k)).push(o);
  }
  const kids = new Map(),
    order = [];
  for (const [k, l] of by)
    kids.set(
      k,
      l.sort(byOrder).map(o => o.id),
    );
  const walk = k => {
    for (const id of kids.get(k) || []) {
      order.push(id);
      walk(id);
    }
  };
  walk('');
  const view = {
    map,
    kids,
    order,
    get: id => map.get(id),
    childrenOf: id => kids.get(id ?? '') || NONE,
    up: id => {
      const o = map.get(id);
      return o && o.in !== undefined && map.has(o.in) ? o.in : undefined;
    },
  };
  views.set(S.objects, { prefabs: doc.prefabs, view });
  return view;
}
const NONE = [];
export function under(view, id, out = []) {
  for (const k of view.childrenOf(id)) {
    out.push(k);
    under(view, k, out);
  }
  return out;
} // everything below
export function pathOf(view, id) {
  const p = [];
  for (let o = view.get(id); o; o = view.get(o.in)) p.unshift(o.name);
  return p.join('/');
}
export const isOff = (view, id) => {
  for (let o = view.get(id); o; o = view.get(o.in)) if (o.on === false) return true;
  return false;
};

// ---------- finding things by id, name or path ----------
export function find(view, ref) {
  // -> list of ids
  if (view.map.has(ref)) return [ref];
  const want = String(ref).trim().toLowerCase(),
    out = [];
  if (!want) return out;
  for (const id of view.order) {
    const o = view.get(id);
    if (o.name.toLowerCase() === want || slug(o.name) === want) out.push(id);
  }
  if (out.length) return out;
  if (want.includes('/')) for (const id of view.order) if (pathOf(view, id).toLowerCase().endsWith(want)) out.push(id);
  return out;
}
export function closest(word, list, most = 3) {
  // did you mean
  const w = String(word).toLowerCase();
  let best = null,
    bd = 1e9;
  for (const x of list) {
    const v = String(x).toLowerCase(),
      d = v === w ? 0 : v.startsWith(w) || (w.startsWith(v) && v.length > 2) ? 1 : v.includes(w) && w.length > 2 ? 1.5 : dist(w, v);
    if (d < bd) {
      bd = d;
      best = x;
    }
  }
  return bd <= Math.min(most, Math.max(1.5, w.length * 0.45)) ? best : null;
}
function dist(a, b) {
  if (Math.abs(a.length - b.length) > 4) return 99;
  const n = b.length,
    p = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let last = p[0];
    p[0] = i;
    for (let j = 1; j <= n; j++) {
      const t = p[j];
      p[j] = Math.min(p[j] + 1, p[j - 1] + 1, last + (a[i - 1] === b[j - 1] ? 0 : 1));
      last = t;
    }
  }
  return p[n];
}
export const mean = (word, list) => {
  const c = closest(word, list);
  return c ? `Did you mean "${c}"?` : '';
};

// ---------- reading and writing one value ----------
// Paths look like 'mesh.color', 'at', 'scripts.Spin.speed'. id may be inside a prefab copy ('coin-3/face').
export function getAt(o, path) {
  let v = o;
  for (const k of path.split('.')) {
    if (v == null) return undefined;
    v = v[k];
  }
  return v;
}
export function normal(path) {
  const [a, b] = path.split('.');
  return own(PARTS, a) ? (b && PARTS[a].fields[b] ? PARTS[a].fields[b].d : undefined) : BASE[a]?.d;
} // the value when nothing is set
const put = (o, ks, v) => {
  const [k, ...rest] = ks,
    out = { ...(isObj(o) ? o : {}) };
  if (!rest.length) {
    if (v === undefined) delete out[k];
    else out[k] = v;
  } else out[k] = put(out[k], rest, v);
  return out;
};
export function setAt(doc, space, id, path, value) {
  const S = spaceOf(doc, space),
    slash = id.indexOf('/'),
    ks = path.split('.');
  if (slash < 0) {
    const e = S.objects[id];
    if (!e) throw new Problem(`There is no object "${id}".`);
    let v = value;
    if (e.prefab && ks[0] !== 'name' && ks[0] !== 'at' && ks[0] !== 'in' && ks[0] !== 'order') {
      const P = doc.prefabs[e.prefab],
        base = P && P.objects[P.root];
      const was = base && getAt(base, path);
      if (value === undefined && was !== undefined && was !== null) v = null;
      else if (value !== undefined && base && same(value, was ?? undefined)) v = undefined;
    } else if (v === null) v = undefined;
    const next = put(e, ks, v);
    prune(next, ks, e.prefab);
    return next === e || same(next, e) ? doc : withObjects(doc, space, { ...S.objects, [id]: next });
  }
  const root = id.slice(0, slash),
    kid = id.slice(slash + 1),
    e = S.objects[root];
  if (!e?.prefab) throw new Problem(`There is no object "${id}".`);
  const over = put((e.kids || {})[kid] || {}, ks, value === undefined ? null : value);
  const next = { ...e, kids: { ...e.kids, [kid]: over } };
  // drop changes that say the same as the prefab does
  const plain = viewOf(withObjects(doc, space, { ...S.objects, [root]: { ...e, kids: undefined } }), space).get(id);
  if (plain && same(getAt(plain, path) ?? undefined, value ?? undefined)) {
    const c = put(over, ks, undefined);
    prune(c, ks, true);
    next.kids = { ...e.kids, [kid]: c };
    if (!Object.keys(c).length) delete next.kids[kid];
  }
  if (!Object.keys(next.kids).length) delete next.kids;
  return withObjects(doc, space, { ...S.objects, [root]: next });
}
function prune(o, ks, keepEmpty) {
  if (ks.length > 1 && ks[0] !== 'scripts' && isObj(o[ks[0]]) && !Object.keys(o[ks[0]]).length && keepEmpty) delete o[ks[0]];
}
// is this value different from the prefab it came from?
export function overridden(doc, space, id, path) {
  const S = spaceOf(doc, space),
    slash = id.indexOf('/');
  if (slash < 0) {
    const e = S?.objects[id];
    if (!e?.prefab || /^(at|name|in|order|turn)$/.test(path)) return false;
    return getAt(e, path) !== undefined;
  }
  const e = S?.objects[id.slice(0, slash)];
  return getAt(e?.kids?.[id.slice(slash + 1)], path) !== undefined;
}

// ---------- where things are ----------
export const qOf = turn => {
  const t = turn || [0, 0, 0];
  return quat.euler(t[0] * RAD, t[1] * RAD, t[2] * RAD);
};
export const turnOf = q => quat.toEuler(q).map(v => tidy(v / RAD));
export function worldOf(view, id) {
  // { p, q, s } in the world
  let p = [0, 0, 0],
    q = [0, 0, 0, 1],
    s = 1;
  for (let o = view.get(id), n = 0; o && n < 64; o = view.get(o.in), n++) {
    const at = o.at || [0, 0, 0],
      Q = qOf(o.turn),
      k = o.scale ?? 1,
      r = quat.rotate(Q, [p[0] * k, p[1] * k, p[2] * k]);
    p = [r[0] + at[0], r[1] + at[1], r[2] + at[2]];
    q = quat.mul(Q, q);
    s *= k;
  }
  return { p, q, s };
}
export function toLocal(view, parent, W) {
  // a world place as seen from a parent
  if (parent === undefined || !view.get(parent)) return { at: W.p.map(tidy), turn: turnOf(W.q), scale: tidy(W.s) };
  const P = worldOf(view, parent),
    i = quat.inverse(P.q),
    d = quat.rotate(i, [W.p[0] - P.p[0], W.p[1] - P.p[1], W.p[2] - P.p[2]]);
  return { at: d.map(v => tidy(v / P.s)), turn: turnOf(quat.normalize(quat.mul(i, W.q))), scale: tidy(W.s / P.s) };
}
// the box an object's own look fills, before turning: { lo, hi } or null when it shows nothing
export function boxOf(o, doc) {
  if (o.mesh) {
    const m = o.mesh,
      s = m.size || [1, 1, 1],
      k = m.shape || 'box';
    if (k === 'plane') return { lo: [-s[0] / 2, 0, -s[2] / 2], hi: [s[0] / 2, 0, s[2] / 2] };
    const tall = s[1] / 2,
      deep = k === 'card' ? 0 : s[2] / 2,
      high = k === 'torus' ? s[1] * 0.16 : tall;
    return { lo: [-s[0] / 2, -high, -deep], hi: [s[0] / 2, high, deep] };
  }
  if (o.person) {
    const h = o.person.height ?? 1.8;
    return { lo: [-h * 0.2, 0, -h * 0.15], hi: [h * 0.2, h, h * 0.15] };
  }
  if (o.model) {
    const f = doc?.files?.[o.model.file],
      k = f?.high ? (o.model.height ? o.model.height / f.high : 1) : 1,
      w = (f?.wide || 1) * k,
      h = (f?.high || 1) * k,
      d = (f?.deep || 1) * k,
      L = f?.lo ? f.lo.map(v => v * k) : [-w / 2, 0, -d / 2];
    return { lo: L, hi: [L[0] + w, L[1] + h, L[2] + d] };
  }
  if (o.sprite) {
    const s = o.sprite.size || [1, 1];
    return { lo: [-s[0] / 2, -s[1] / 2, 0], hi: [s[0] / 2, s[1] / 2, 0] };
  }
  if (o.text) {
    const s = o.text.size ?? 0.6,
      l = String(o.text.text ?? 'Text').split('\n'),
      w = Math.max(...l.map(x => x.length)) * s * 0.56;
    return { lo: [-w / 2, -s * l.length * 0.62, 0], hi: [w / 2, s * l.length * 0.62, 0] };
  }
  if (o.terrain) {
    const s = o.terrain.size ?? 80,
      h = o.terrain.hills ?? 4;
    return { lo: [-s / 2, 0, -s / 2], hi: [s / 2, h, s / 2] };
  }
  if (o.water || (o.mirror && o.mirror.floor)) {
    const s = (o.water || o.mirror).size || (o.water ? [200, 200] : [2, 3]);
    return { lo: [-s[0] / 2, 0, -s[1] / 2], hi: [s[0] / 2, 0, s[1] / 2] };
  }
  if (o.mirror) {
    const s = o.mirror.size || [2, 3];
    return { lo: [-s[0] / 2, -s[1] / 2, 0], hi: [s[0] / 2, s[1] / 2, 0] };
  }
  if (o.grass) {
    const s = o.grass.size || [30, 30];
    return { lo: [-s[0] / 2, 0, -s[1] / 2], hi: [s[0] / 2, 0.4, s[1] / 2] };
  }
  return null;
}
export function bounds(view, id, doc, deep = true) {
  // straight box in the world round an object and its children
  let lo = [1e9, 1e9, 1e9],
    hi = [-1e9, -1e9, -1e9],
    any = false;
  for (const k of deep ? [id, ...under(view, id)] : [id]) {
    const o = view.get(k),
      b = o && o.on !== false && boxOf(o, doc);
    if (!b) continue;
    const W = worldOf(view, k);
    any = true;
    for (let c = 0; c < 8; c++) {
      const v = quat.rotate(
        W.q,
        [c & 1 ? b.hi[0] : b.lo[0], c & 2 ? b.hi[1] : b.lo[1], c & 4 ? b.hi[2] : b.lo[2]].map(x => x * W.s),
      );
      for (let i = 0; i < 3; i++) {
        const x = v[i] + W.p[i];
        if (x < lo[i]) lo[i] = x;
        if (x > hi[i]) hi[i] = x;
      }
    }
  }
  return any ? { lo, hi } : null;
}

// ---------- differences, for sending changes between places ----------
// A list of [path, value]. A missing value means it was taken away. Two people changing different things never clash.
// how high the feet of something are: its lowest point, or its own place when it is made to float above that, like a coin
export function footOf(view, id, doc) {
  const b = bounds(view, id, doc),
    y = worldOf(view, id).p[1];
  return !b ? y : view.childrenOf(id).length ? Math.min(b.lo[1], y) : b.lo[1];
}
export function diff(a, b, path = [], out = []) {
  if (a === b) return out;
  if (!isObj(a) || !isObj(b)) {
    out.push(b === undefined ? [path] : [path, b]);
    return out;
  }
  for (const k in b)
    if (!own(a, k)) out.push([[...path, k], b[k]]);
    else if (a[k] !== b[k]) {
      if (isObj(a[k]) && isObj(b[k])) diff(a[k], b[k], [...path, k], out);
      else if (!same(a[k], b[k])) out.push([[...path, k], b[k]]);
    }
  for (const k in a) if (!own(b, k)) out.push([[...path, k]]);
  return out;
}
export function patch(doc, list) {
  for (const [path, ...v] of list) {
    if (!path.length) {
      doc = v[0];
      continue;
    }
    if (path.some(k => k === '__proto__' || k === 'constructor')) continue;
    doc = write(doc, path, 0, v.length ? v[0] : undefined);
  }
  return doc;
}
const write = (o, p, i, v) => {
  const k = p[i],
    out = { ...(isObj(o) ? o : {}) };
  if (i === p.length - 1) {
    if (v === undefined) delete out[k];
    else out[k] = v;
  } else {
    if (v === undefined && !own(out, k)) return out;
    out[k] = write(out[k], p, i + 1, v);
  }
  return out;
};
// make sure a project that came from outside is whole
export function repair(d) {
  if (!isObj(d)) throw new Problem('This is not a Tachyon project.');
  const doc = { ...newDoc(), ...d, tachyon: FORMAT };
  for (const k of ['settings', 'scenes', 'prefabs', 'materials', 'animations', 'scripts', 'files']) if (!isObj(doc[k])) doc[k] = {};
  const fix = S => {
    const objects = {};
    for (const id in S.objects || {}) {
      const o = S.objects[id];
      if (isObj(o)) objects[id] = { ...o, id, name: String(o.name || id) };
    }
    for (const id in objects) {
      const seen = new Set([id]);
      let o = objects[id];
      while (o.in !== undefined) {
        const top = String(o.in).split('/')[0];
        if (!objects[top] || seen.has(top)) {
          objects[id] = { ...objects[id] };
          delete objects[id].in;
          break;
        }
        seen.add(top);
        o = objects[top];
      }
    }
    return { ...S, objects };
  };
  doc.scenes = Object.fromEntries(
    Object.entries(doc.scenes)
      .filter(([, s]) => isObj(s))
      .map(([n, s]) => [n, { world: {}, ...fix(s) }]),
  );
  doc.prefabs = Object.fromEntries(
    Object.entries(doc.prefabs)
      .filter(([, p]) => isObj(p) && isObj(p.objects) && p.objects[p.root])
      .map(([n, p]) => [n, fix(p)]),
  );
  if (!Object.keys(doc.scenes).length) doc.scenes = { Main: newScene() };
  if (!doc.scenes[doc.start]) doc.start = Object.keys(doc.scenes)[0];
  return doc;
}

// ---------- colors ----------
const NAMES =
  'aliceblue f0f8ff antiquewhite faebd7 aqua 00ffff aquamarine 7fffd4 azure f0ffff beige f5f5dc bisque ffe4c4 black 000000 blanchedalmond ffebcd blue 0000ff blueviolet 8a2be2 brown a52a2a burlywood deb887 cadetblue 5f9ea0 chartreuse 7fff00 chocolate d2691e coral ff7f50 cornflowerblue 6495ed cornsilk fff8dc crimson dc143c cyan 00ffff darkblue 00008b darkcyan 008b8b darkgoldenrod b8860b darkgray a9a9a9 darkgrey a9a9a9 darkgreen 006400 darkkhaki bdb76b darkmagenta 8b008b darkolivegreen 556b2f darkorange ff8c00 darkorchid 9932cc darkred 8b0000 darksalmon e9967a darkseagreen 8fbc8f darkslateblue 483d8b darkslategray 2f4f4f darkslategrey 2f4f4f darkturquoise 00ced1 darkviolet 9400d3 deeppink ff1493 deepskyblue 00bfff dimgray 696969 dimgrey 696969 dodgerblue 1e90ff firebrick b22222 floralwhite fffaf0 forestgreen 228b22 fuchsia ff00ff gainsboro dcdcdc ghostwhite f8f8ff gold ffd700 goldenrod daa520 gray 808080 grey 808080 green 008000 greenyellow adff2f honeydew f0fff0 hotpink ff69b4 indianred cd5c5c indigo 4b0082 ivory fffff0 khaki f0e68c lavender e6e6fa lavenderblush fff0f5 lawngreen 7cfc00 lemonchiffon fffacd lightblue add8e6 lightcoral f08080 lightcyan e0ffff lightgray d3d3d3 lightgrey d3d3d3 lightgreen 90ee90 lightpink ffb6c1 lightsalmon ffa07a lightseagreen 20b2aa lightskyblue 87cefa lightslategray 778899 lightslategrey 778899 lightsteelblue b0c4de lightyellow ffffe0 lime 00ff00 limegreen 32cd32 linen faf0e6 magenta ff00ff maroon 800000 mediumaquamarine 66cdaa mediumblue 0000cd mediumorchid ba55d3 mediumpurple 9370db mediumseagreen 3cb371 mediumslateblue 7b68ee mediumspringgreen 00fa9a mediumturquoise 48d1cc mediumvioletred c71585 midnightblue 191970 mintcream f5fffa mistyrose ffe4e1 moccasin ffe4b5 navajowhite ffdead navy 000080 oldlace fdf5e6 olive 808000 olivedrab 6b8e23 orange ffa500 orangered ff4500 orchid da70d6 palegoldenrod eee8aa palegreen 98fb98 paleturquoise afeeee palevioletred db7093 papayawhip ffefd5 peachpuff ffdab9 peru cd853f pink ffc0cb plum dda0dd powderblue b0e0e6 purple 800080 rebeccapurple 663399 red ff0000 rosybrown bc8f8f royalblue 4169e1 saddlebrown 8b4513 salmon fa8072 sandybrown f4a460 seagreen 2e8b57 seashell fff5ee sienna a0522d silver c0c0c0 skyblue 87ceeb slateblue 6a5acd slategray 708090 slategrey 708090 snow fffafa springgreen 00ff7f steelblue 4682b4 tan d2b48c teal 008080 thistle d8bfd8 tomato ff6347 turquoise 40e0d0 violet ee82ee wheat f5deb3 white ffffff whitesmoke f5f5f5 yellow ffff00 yellowgreen 9acd32'.split(
    ' ',
  );
const named = new Map();
for (let i = 0; i < NAMES.length; i += 2) named.set(NAMES[i], '#' + NAMES[i + 1]);
export const COLOR_NAMES = [...named.keys()];
const h2 = v =>
  Math.round(Math.max(0, Math.min(1, v)) * 255)
    .toString(16)
    .padStart(2, '0');
export function hex(c) {
  // any color -> '#rrggbb' or '#rrggbbaa', or null when it isn't one
  if (Array.isArray(c) && (c.length === 3 || c.length === 4) && c.every(v => typeof v === 'number')) {
    const k = c.slice(0, 3).some(v => v > 1) ? 255 : 1;
    return '#' + c.map((v, i) => h2(i < 3 ? v / k : v)).join('');
  }
  if (typeof c === 'number' && c >= 0 && c <= 0xffffff) return '#' + Math.round(c).toString(16).padStart(6, '0');
  if (typeof c !== 'string') return null;
  const s = c.trim().toLowerCase();
  if (named.has(s.replace(/[\s_-]/g, ''))) return named.get(s.replace(/[\s_-]/g, ''));
  let m = /^(?:#|0x)?([0-9a-f]{3,8})$/.exec(s);
  if (m && [3, 4, 6, 8].includes(m[1].length)) return '#' + (m[1].length < 5 ? [...m[1]].map(x => x + x).join('') : m[1]);
  m = /^rgba?\(([^)]+)\)$/.exec(s);
  if (m) {
    const v = m[1]
      .split(/[\s,/]+/)
      .filter(Boolean)
      .map((x, i) => (x.endsWith('%') ? parseFloat(x) / 100 : parseFloat(x) / (i < 3 ? 255 : 1)));
    if (v.length >= 3 && v.every(Number.isFinite)) return '#' + v.slice(0, 4).map(h2).join('');
  }
  m = /^hsla?\(([^)]+)\)$/.exec(s);
  if (m) {
    const v = m[1]
      .split(/[\s,/]+/)
      .filter(Boolean)
      .map(parseFloat);
    if (v.length >= 3 && v.every(Number.isFinite)) return hsl(v[0], v[1] / 100, v[2] / 100, v[3]);
  }
  return null;
}
export function hsl(h, s, l, a) {
  const f = n => {
    const k = (n + h / 30) % 12;
    return l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return '#' + [f(0), f(8), f(4)].map(h2).join('') + (a !== undefined && a < 1 ? h2(a) : '');
}

// the look of a mesh once its material is taken into account
export function lookOf(doc, part) {
  const m = part.material && doc.materials[part.material];
  if (!m) return part;
  const out = { ...part };
  for (const k in LOOK) delete out[k];
  return { ...out, ...m };
}
