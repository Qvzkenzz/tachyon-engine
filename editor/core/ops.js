// Every change to a game, whoever makes it, is a list of small commands that goes through change(). Each one is checked
// first. If any of them is wrong, nothing at all happens and the answer says what to fix.
import { PARTS, BASE, WORLD, SETTINGS, LOOK, ALIASES, SOUNDS, SHAPES } from './schema.js';
import {
  Problem,
  isObj,
  own,
  viewOf,
  spaceOf,
  withSpace,
  withObjects,
  isPrefabSpace,
  find,
  mean,
  closest,
  hex,
  COLOR_NAMES,
  freeId,
  freeName,
  slug,
  setAt,
  getAt,
  worldOf,
  toLocal,
  bounds,
  footOf,
  under,
  byOrder,
  tidy,
  same,
  newScene,
  lay,
} from './doc.js';
import { quat } from '../../src/math.js';
import { read } from './script.js';
import { terrainOf } from './terrain.js';
import { review } from './review.js';
import { PROPS, SCRIPTS, addProp, addScript } from './library.js';

export const KIND_OF = {
  material: 'materials',
  prefab: 'prefabs',
  animation: 'animations',
  script: 'scripts',
  scene: 'scenes',
  file: 'files',
};
const FILE_KINDS = { model: 'model', image: 'image', sound: 'sound', hdr: 'hdr', font: 'font' };
const key = k =>
  String(k)
    .toLowerCase()
    .replace(/[\s_-]/g, '');
export const scriptName = n => {
  const s = String(n)
    .trim()
    .replace(/^\.?\/?(scripts\/)?/, '');
  return /\.js$/.test(s) ? s : s + '.js';
};

// ---------- one value ----------
export function check(def, v, C, where = '') {
  const no = (m, fix) => {
      throw new Problem(`${where ? where + ': ' : ''}${m}`, fix);
    },
    n = x => (typeof x === 'string' && x.trim() !== '' && Number.isFinite(+x) ? +x : x);
  if (v === null || v === undefined) return null;
  const lim = x => {
    let y = x;
    if (def.min !== undefined && y < def.min) y = def.min;
    if (def.max !== undefined && y > def.max) y = def.max;
    if (def.whole) y = Math.round(y);
    if (y !== x && !(def.whole && Math.round(x) === y)) C?.notes?.push(`${where}: ${x} was out of range, so ${y} is used`);
    return y;
  };
  switch (def.t) {
    case 'num': {
      v = n(v);
      if (typeof v !== 'number' || !Number.isFinite(v)) no(`needs a number, not ${say(v)}`);
      return tidy(lim(v));
    }
    case 'bool':
      if (v === 'true' || v === 1) return true;
      if (v === 'false' || v === 0) return false;
      if (typeof v !== 'boolean') no(`needs true or false, not ${say(v)}`);
      return v;
    case 'text':
      if (isObj(v) || Array.isArray(v)) no(`needs text, not ${say(v)}`);
      return String(v);
    case 'color': {
      const h = hex(v);
      if (!h) no(`${say(v)} is not a color`, mean(v, COLOR_NAMES) || 'Use a name like "tomato" or a code like "#ff5a36"');
      return h;
    }
    case 'pick': {
      const l = Array.isArray(def.of) ? def.of : Object.keys(def.of),
        k = key(v);
      if (l.includes(v)) return v;
      const f =
        l.find(x => key(x) === k) ||
        (!Array.isArray(def.of) && l.find(x => key(def.of[x]) === k)) ||
        (ALIASES.value[k] && l.includes(ALIASES.value[k]) ? ALIASES.value[k] : null);
      if (!f) no(`${say(v)} is not a choice`, `${mean(v, l)} It can be ${l.join(', ')}`.trim());
      return f;
    }
    case 'vec':
    case 'range': {
      const N = def.n || 3;
      if (typeof n(v) === 'number') v = Array(N).fill(n(v));
      if (isObj(v)) v = [v.x ?? v.w ?? 0, v.y ?? v.h ?? 0, v.z ?? v.d ?? 0].slice(0, N);
      if (!Array.isArray(v) || !v.every(x => typeof n(x) === 'number' && Number.isFinite(n(x))))
        no(`needs ${N} numbers like [${Array(N).fill(1).join(', ')}], not ${say(v)}`);
      v = v.map(n);
      if (N === 2 && v.length === 3) v = [v[0], v[2]];
      if (v.length !== N) no(`needs ${N} numbers, but got ${v.length}`);
      return v.map(x => tidy(lim(x)));
    }
    case 'ref':
      return refTo(def, v, C, no);
    case 'list':
      if (!Array.isArray(v)) v = [v];
      return v
        .filter(x => x !== null && x !== '')
        .map(x => (def.to === 'number' ? check({ t: 'num', d: 0 }, x, C, where) : def.to === 'text' ? String(x) : refTo(def, x, C, no)));
    default:
      return v;
  }
}
const say = v => {
  const s = JSON.stringify(v);
  return s === undefined ? 'nothing' : s.length > 60 ? s.slice(0, 57) + '...' : s;
};
function refTo(def, v, C, no) {
  if (v === '' || v === null) return null;
  if (typeof v !== 'string') no(`needs a name, not ${say(v)}`);
  const doc = C.doc;
  if (def.to === 'object') {
    if (C.pending?.has(v)) return v;
    const l = find(viewOf(doc, C.space), v);
    if (l.length) {
      if (l.length > 1) C.notes?.push(`${l.length} objects are called "${v}", so ${l[0]} is used`);
      return l[0];
    }
    if (C.later) {
      C.later.push([v]);
      return v;
    }
    no(`there is no object "${v}"`, mean(v, namesIn(doc, C.space)));
  }
  if (KIND_OF[def.to]) {
    const all = Object.keys(doc[KIND_OF[def.to]]),
      w = def.to === 'script' ? scriptName(v) : v,
      f = all.includes(w) ? w : all.find(x => key(x) === key(w));
    if (f) return f;
    if (C.loose) return v;
    no(
      `there is no ${def.to} "${v}"`,
      mean(v, all) || (all.length ? `There are: ${all.slice(0, 12).join(', ')}` : `Make it first with {"${def.to}": "${v}", ...}`),
    );
  }
  const files = Object.keys(doc.files).filter(f => doc.files[f].kind === FILE_KINDS[def.to]);
  if (files.includes(v)) return v;
  if (def.to === 'sound' && def.effects !== false) {
    const k = key(v);
    if (SOUNDS.includes(k)) return k;
  }
  const near = files.find(f => key(f) === key(v) || key(f.replace(/\.\w+$/, '')) === key(v));
  if (near) return near;
  if (C.loose) return v;
  no(
    `there is no ${def.to} file "${v}"`,
    mean(v, [...files, ...(def.to === 'sound' && def.effects !== false ? SOUNDS : [])]) ||
      (def.to === 'sound' && def.effects !== false
        ? `Built-in sounds: ${SOUNDS.join(', ')}`
        : files.length
          ? `There are: ${files.slice(0, 12).join(', ')}`
          : `No ${def.to} files have been added to this project yet`),
  );
}
const namesIn = (doc, space) => {
  const v = viewOf(doc, space);
  return v.order.flatMap(id => [id, v.get(id).name]);
};

// ---------- one part of an object ----------
const SHORT = {
  mesh: 'shape',
  model: 'file',
  body: 'type',
  sprite: 'image',
  text: 'text',
  light: 'color',
  sound: 'clip',
  particles: 'preset',
  agent: 'does',
  player: 'view',
  animator: 'play',
  ui: 'text',
  person: 'play',
  camera: 'mode',
  water: 'color',
  scatter: 'prefab',
  grass: 'on',
};
export function checkPart(part, v, C, where) {
  // full or partial settings -> clean settings
  const P = PARTS[part];
  if (v === true) return {};
  if (typeof v === 'string' || typeof v === 'number') {
    if (!SHORT[part]) throw new Problem(`${where}: needs settings like { }, not ${say(v)}`);
    v = { [SHORT[part]]: v };
  }
  if (Array.isArray(v) || !isObj(v)) throw new Problem(`${where}: needs settings like { }, not ${say(v)}`);
  const out = {};
  for (const k0 in v) {
    let k = k0;
    if (!P.fields[k]) {
      const a = key(k),
        f =
          Object.keys(P.fields).find(x => key(x) === a || key(P.fields[x].label) === a) ||
          (P.fields[ALIASES.field[a]] ? ALIASES.field[a] : null);
      if (!f)
        throw new Problem(
          `${where} has no setting "${k0}"`,
          `${mean(k0, Object.keys(P.fields))} It has: ${Object.keys(P.fields).join(', ')}`.trim(),
        );
      k = f;
    }
    let x = v[k0];
    if (k === 'glow' && typeof x === 'string' && !Number.isFinite(+x) && hex(x)) {
      out.glowColor = hex(x);
      if (v.glowPower === undefined && out.glow === undefined) out.glow = 1.5;
      continue;
    }
    if (k === 'glow' && typeof x === 'boolean') x = x ? 1.5 : 0;
    if (k === 'type' && part === 'body' && x === false) x = 'fixed';
    out[k] = check(P.fields[k], x, C, `${where}.${k}`);
  }
  return out;
}
export function checkScripts(v, C, where) {
  // 'Spin', ['Spin', ...] or { Spin: { speed: 3 } }
  if (typeof v === 'string') v = { [v]: {} };
  if (Array.isArray(v))
    v = Object.assign(
      {},
      ...v.map(x => (typeof x === 'string' ? { [x]: {} } : x.name || x.script ? { [x.name || x.script]: x.set || x.values || {} } : x)),
    );
  if (!isObj(v)) throw new Problem(`${where}: needs script names`);
  const out = {},
    all = Object.keys(C.doc.scripts);
  for (const n0 in v) {
    const f = scriptName(n0),
      name = all.find(x => x === f) || all.find(x => key(x) === key(f));
    if (!name) {
      if (v[n0] === null) {
        out[n0.replace(/\.js$/, '')] = null;
        continue;
      }
      if (C.loose) {
        out[n0] = v[n0];
        continue;
      }
      throw new Problem(
        `${where}: there is no script "${n0}"`,
        mean(f, all) || 'Write it first with {"script": "Name", "code": "..."} earlier in the same list',
      );
    }
    const id = name.replace(/\.js$/, '');
    if (v[n0] === null) {
      out[id] = null;
      continue;
    }
    const info = read(C.doc.scripts[name], name),
      set = {};
    if (info.kind !== 'script') throw new Problem(`${where}: ${name} has no "export default class", so objects can't use it`);
    const vals = v[n0] === true ? {} : v[n0] || {};
    for (const k0 in vals) {
      const F = info.fields.find(q => q.name === k0) || info.fields.find(q => key(q.name) === key(k0));
      if (!F) {
        if (info.private?.includes(k0) || C.loose) {
          set[k0] = vals[k0];
          continue;
        }
        throw new Problem(
          `${where}.${id} has no setting "${k0}"`,
          info.fields.length
            ? `${mean(
                k0,
                info.fields.map(q => q.name),
              )} It has: ${info.fields.map(q => q.name).join(', ')}`.trim()
            : `${name} has no values to set`,
        );
      }
      set[F.name] = check(F, vals[k0], C, `${where}.${id}.${F.name}`);
    }
    out[id] = set;
  }
  return out;
}

// ---------- a new object written as one piece ----------
const MESHY = new Set(['shape', 'size', 'bevel', ...Object.keys(LOOK), 'material', 'shadow', 'hole', 'detail', 'seed']);
export function partKey(k) {
  if (own(PARTS, k)) return k;
  const a = key(k),
    f = Object.keys(PARTS).find(p => key(PARTS[p].label) === a);
  return f || (own(ALIASES.part, a) ? ALIASES.part[a] : undefined);
}
function build(spec, parent, C, out) {
  // adds to C.objects, gives the new id
  if (typeof spec === 'string') spec = C.doc.prefabs[spec] ? { prefab: spec } : { name: spec };
  if (!isObj(spec)) throw new Problem(`An object is written like {"name": "Crate", "mesh": {...}}, not ${say(spec)}`);
  const o = {},
    S = { ...spec };
  let kids = null;
  if (Array.isArray(S.components)) {
    for (const c of S.components) {
      const { type, name, ...rest } = c;
      S[type || name] = rest.props || rest;
    }
    delete S.components;
  } else if (isObj(S.components)) {
    Object.assign(S, S.components);
    delete S.components;
  }
  if (isObj(S.transform)) {
    Object.assign(S, S.transform);
    delete S.transform;
  }
  const label = S.name || S.id || 'object',
    at = `"${label}"`;
  for (const k0 in S) {
    let k = k0;
    const v = S[k0];
    if (v === undefined) continue;
    if (k === 'id') continue;
    if (k === 'prefab') {
      const all = Object.keys(C.doc.prefabs),
        f = all.includes(v) ? v : all.find(x => key(x) === key(v));
      if (!f)
        throw new Problem(
          `${at}: there is no prefab "${v}"`,
          mean(v, all) || (all.length ? `There are: ${all.slice(0, 20).join(', ')}` : 'There are no prefabs yet'),
        );
      o.prefab = f;
      continue;
    }
    if (k === 'children' || k === 'kids') {
      kids = Array.isArray(v) ? v : Object.entries(v).map(([name, c]) => ({ name, ...c }));
      continue;
    }
    if (k === 'scripts' || k === 'script') {
      o.scripts = { ...o.scripts, ...checkScripts(v, C, at) };
      continue;
    }
    if (!own(BASE, k) && !own(PARTS, k)) {
      const a = key(k);
      if (own(ALIASES.base, a)) k = ALIASES.base[a];
      else if (MESHY.has(k) || (ALIASES.field[a] && MESHY.has(ALIASES.field[a]) && !partKey(k))) {
        const to = S.sprite ? 'sprite' : S.text ? 'text' : S.model ? 'model' : 'mesh';
        o[to] = { ...o[to], ...checkPart(to, { [k]: v }, C, `${at} ${to}`) };
        continue;
      } else if (partKey(k)) k = partKey(k);
      else
        throw new Problem(
          `${at} has no "${k0}"`,
          `${mean(k0, [...Object.keys(PARTS), ...Object.keys(BASE), 'scripts', 'children', 'prefab'])} Parts are: ${Object.keys(PARTS).join(', ')}`.trim(),
        );
    }
    if (own(BASE, k)) {
      if (k === 'scale' && Array.isArray(v)) {
        if (same(v[0], v[1]) && same(v[1], v[2])) o.scale = check(BASE.scale, v[0], C, `${at} scale`);
        else {
          o.mesh = { ...o.mesh, size: check(PARTS.mesh.fields.size, v, C, `${at} scale`) };
          C.notes.push(`${at}: scale is one number, so the three were used as the mesh size`);
        }
      } else o[k] = check(BASE[k], v, C, `${at} ${k}`);
    } else if (k === 'scripts') o.scripts = { ...o.scripts, ...checkScripts(v, C, at) };
    else o[k] = { ...o[k], ...checkPart(k, v, C, `${at} ${k}`) };
  }
  for (const p in PARTS) if (isObj(o[p])) o[p] = plain(p, o[p]);
  if (!o.name) o.name = o.prefab || guess(o);
  const view = viewOf(C.doc, C.space),
    sib = view.childrenOf(parent).map(i => view.get(i).name);
  if (!S.name) o.name = freeName(n => sib.includes(n), o.name);
  const id = freeId(C.objects(), S.id || o.name, new Set(view.map.keys())),
    sibs = view.childrenOf(parent),
    last = sibs.length ? (view.get(sibs[sibs.length - 1]).order ?? 0) : 0;
  o.id = id;
  if (parent !== undefined) o.in = parent;
  o.order = C.order !== undefined ? C.order : last + 1;
  C.put(id, clean(o));
  out.push(id);
  if (kids) {
    const was = C.order;
    C.order = undefined;
    for (const c of kids) build(c, id, C, []);
    C.order = was;
  }
  return id;
}
const plain = (p, v) => {
  const out = {};
  for (const k in v) if (v[k] !== null && v[k] !== undefined && !same(v[k], PARTS[p].fields[k]?.d)) out[k] = v[k];
  return out;
}; // leave out what is already the normal value
const clean = o => {
  for (const k in o) if (o[k] === undefined || o[k] === null) delete o[k];
  if (o.on === true) delete o.on;
  if (o.lock === false) delete o.lock;
  if (o.hide === false) delete o.hide;
  if (o.scale === 1) delete o.scale;
  if (o.tag === '') delete o.tag;
  for (const k of ['at', 'turn']) if (o[k] && o[k].every(v => v === 0)) delete o[k];
  return o;
};
export function guess(o) {
  if (o.mesh) return SHAPES[o.mesh.shape || 'box'];
  if (o.model) return (o.model.file || 'Model').replace(/\.\w+$/, '');
  for (const p in PARTS)
    if (o[p])
      return p === 'ui'
        ? { button: 'Button', bar: 'Bar', image: 'Image', slider: 'Slider', toggle: 'Toggle', key: 'Touch button', stick: 'Stick' }[
            o.ui.kind
          ] || 'Text'
        : PARTS[p].label;
  if (o.scripts) return Object.keys(o.scripts)[0] || 'Object';
  return 'Object';
}

// ---------- choosing objects ----------
// An id, a name, a path like 'House/Door', a list, or a filter: { tag }, { name: 'Crate*' }, { has: 'light' }, { under: 'house' }
export function some(doc, space, ref, what = 'object') {
  const view = viewOf(doc, space);
  if (Array.isArray(ref)) return [...new Set(ref.flatMap(r => some(doc, space, r, what)))];
  if (isObj(ref)) {
    let l = ref.under !== undefined ? under(view, one(doc, space, ref.under)) : view.order;
    if (ref.tag !== undefined) l = l.filter(i => view.get(i).tag === ref.tag);
    if (ref.name !== undefined) {
      const r = wild(ref.name);
      l = l.filter(i => r.test(view.get(i).name) || r.test(i));
    }
    if (ref.has !== undefined) {
      const p = partKey(ref.has);
      l = l.filter(i => (p ? view.get(i)[p] : view.get(i).scripts?.[ref.has]));
    }
    if (!l.length) throw new Problem(`No ${what} matches ${say(ref)}`);
    return l;
  }
  if (typeof ref === 'string' && ref.includes('*')) {
    const r = wild(ref),
      l = view.order.filter(i => r.test(i) || r.test(view.get(i).name));
    if (!l.length) throw new Problem(`No ${what} matches "${ref}"`);
    return l;
  }
  return [one(doc, space, ref, what)];
}
const wild = s =>
  new RegExp(
    '^' +
      String(s)
        .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
        .replace(/\*/g, '.*') +
      '$',
    'i',
  );
export function one(doc, space, ref, what = 'object') {
  if (typeof ref !== 'string') throw new Problem(`Which ${what}? Got ${say(ref)}`);
  const view = viewOf(doc, space),
    l = find(view, ref);
  if (l.length === 1) return l[0];
  if (l.length > 1)
    throw new Problem(
      `${l.length} objects are called "${ref}"`,
      `Use an id: ${l.slice(0, 8).join(', ')}${l.length > 8 ? '...' : ''}. Or {"name": "${ref}"} for all of them`,
    );
  const other = [...Object.keys(doc.scenes), ...Object.keys(doc.prefabs).map(p => 'prefab:' + p)].find(
    s => s !== space && find(viewOf(doc, s), ref).length,
  );
  throw new Problem(
    `There is no ${what} "${ref}" in ${space}`,
    other ? `It is in ${other}. Add "space": "${other}" to this command` : mean(ref, namesIn(doc, space)),
  );
}
// height of whatever is under a spot
export function floorAt(doc, space, x, z, skip = new Set(), below = Infinity) {
  const view = viewOf(doc, space);
  let y = -Infinity,
    id = null;
  for (const i of view.order) {
    if (skip.has(i)) continue;
    const o = view.get(i);
    if (o.on === false || o.water || o.grass || o.ui || o.light || o.sprite || o.text) continue;
    if (o.terrain) {
      const W = worldOf(view, i),
        p = quat.rotate(quat.inverse(W.q), [x - W.p[0], 0, z - W.p[2]]),
        T = terrainOf(o.terrain);
      if (Math.abs(p[0]) <= T.half && Math.abs(p[2]) <= T.half) {
        const h = W.p[1] + T.height(p[0], p[2]);
        if (h > y && h <= below + 1e-3) {
          y = h;
          id = i;
        }
      }
      continue;
    }
    const b = bounds(view, i, doc, false);
    if (b && x >= b.lo[0] && x <= b.hi[0] && z >= b.lo[2] && z <= b.hi[2] && b.hi[1] > y && b.hi[1] <= below + 1e-3) {
      y = b.hi[1];
      id = i;
    }
  }
  return id ? { y, id } : null;
}
function restOn(C, id, target) {
  // put an object's bottom on top of something
  let view = viewOf(C.doc, C.space);
  const b = bounds(view, id, C.doc),
    W = worldOf(view, id),
    skip = new Set([id, ...under(view, id)]);
  let y;
  if (target === true || target === 'ground') {
    const f = floorAt(C.doc, C.space, W.p[0], W.p[2], skip);
    if (!f) {
      C.notes.push(`${id}: there is nothing under it to stand on`);
      return;
    }
    y = f.y;
  } else {
    const t = one(C.doc, C.space, target),
      o = view.get(t);
    if (o.terrain) {
      const f = floorAt(C.doc, C.space, W.p[0], W.p[2], new Set(view.order.filter(i => i !== t)));
      if (!f) return;
      y = f.y;
    } else {
      const T = bounds(view, t, C.doc);
      if (!T) throw new Problem(`"${target}" has no shape to stand on`);
      y = T.hi[1];
    }
  }
  const drop = y - footOf(view, id, C.doc);
  W.p[1] += drop;
  const L = toLocal(view, view.up(id), W);
  C.doc = setAt(C.doc, C.space, id, 'at', L.at);
}

// ---------- the commands ----------
function copyTree(C, id, parent, place, name, last = id) {
  // a copy of an object and everything under it
  const view = viewOf(C.doc, C.space),
    S = spaceOf(C.doc, C.space),
    src = view.get(id),
    ids = new Map(),
    list = [id, ...under(view, id)],
    out = {};
  const taken = new Set(view.map.keys());
  const sib = new Set(view.childrenOf(parent).map(i => view.get(i).name));
  for (const i of list) {
    const o = i.includes('/') ? null : S.objects[i];
    if (!o && i !== id) continue;
    const v = o || flatOf(src),
      n = i === id ? name || freeName(x => sib.has(x), src.name) : v.name,
      nid = freeId({ ...S.objects, ...out }, n, taken);
    ids.set(i, nid);
    taken.add(nid);
    out[nid] = { ...v, id: nid, name: n };
    if (i === id) {
      const o2 = out[nid];
      if (parent === undefined) delete o2.in;
      else o2.in = parent;
    }
  }
  for (const k in out) {
    const o = out[k];
    if (o.in !== undefined && ids.has(o.in)) o.in = ids.get(o.in);
    else if (o.in?.includes?.('/') && ids.has(o.in.split('/')[0])) o.in = ids.get(o.in.split('/')[0]) + o.in.slice(o.in.indexOf('/'));
    refs(o, r => ids.get(r) || r, C.doc);
  }
  const nid = ids.get(id),
    sibs = view.childrenOf(parent),
    at = sibs.indexOf(last),
    next = at >= 0 && sibs[at + 1] ? (view.get(sibs[at + 1]).order ?? 0) : null,
    me = view.get(last)?.order ?? src.order ?? 0;
  out[nid].order = next === null ? me + 1 : me + (next - me) / 2;
  if (place) Object.assign(out[nid], place);
  clean(out[nid]);
  C.doc = withObjects(C.doc, C.space, { ...S.objects, ...out });
  return nid;
}
const flatOf = o => {
  const { inside, own: _, missing, ...r } = o;
  return r;
};
// change every reference to another object inside one object
function refs(o, f, doc) {
  for (const p in PARTS)
    if (isObj(o[p]))
      for (const k in PARTS[p].fields) {
        const F = PARTS[p].fields[k];
        if (o[p][k] && F.to === 'object') o[p] = { ...o[p], [k]: Array.isArray(o[p][k]) ? o[p][k].map(f) : f(o[p][k]) };
      }
  if (o.scripts)
    for (const n in o.scripts) {
      const code = doc.scripts[n + '.js'];
      if (!code) continue;
      for (const F of read(code, n + '.js').fields)
        if (F.to === 'object' && o.scripts[n][F.name])
          o.scripts = {
            ...o.scripts,
            [n]: { ...o.scripts[n], [F.name]: Array.isArray(o.scripts[n][F.name]) ? o.scripts[n][F.name].map(f) : f(o.scripts[n][F.name]) },
          };
    }
  return o;
}
const places = (c, n) => {
  // where copies go
  if (Array.isArray(c.at) && Array.isArray(c.at[0])) return c.at.map(a => ({ at: check(BASE.at, a) }));
  const out = [],
    times = Math.max(1, Math.min(2000, Math.round(c.times ?? 1)));
  if (c.grid) {
    const g = check({ t: 'vec', n: 3 }, c.grid.length === 2 ? [c.grid[0], 1, c.grid[1]] : c.grid),
      p = check({ t: 'vec', n: 3 }, c.gap ?? c.step ?? 2);
    for (let y = 0; y < g[1]; y++)
      for (let z = 0; z < g[2]; z++) for (let x = 0; x < g[0]; x++) if (x || y || z) out.push({ by: [x * p[0], y * p[1], z * p[2]] });
    return out;
  }
  if (c.ring) {
    const r = c.ring.radius ?? 5,
      k = Math.round(c.ring.count ?? times);
    for (let i = 1; i < k; i++) out.push({ ring: (i / k) * Math.PI * 2, r, face: c.ring.face !== false });
    return out;
  }
  for (let i = 1; i <= times; i++)
    out.push({
      by: (c.step ? check({ t: 'vec', n: 3 }, c.step) : [0, 0, 0]).map(v => v * i),
      turn: c.turnStep ? check({ t: 'vec', n: 3 }, c.turnStep).map(v => v * i) : null,
      first: !c.step,
    });
  return out;
};

const DO = {
  add(c, C) {
    const list = Array.isArray(c.add) ? c.add : [c.add],
      parent = c.in === undefined || c.in === null || c.in === '' ? undefined : one(C.doc, C.space, c.in, 'parent'),
      out = [];
    if (c.after || c.before) C.order = between(C, c);
    for (const s of list) {
      const p = isObj(s) && (s.in || s.parent) ? one(C.doc, C.space, s.in || s.parent, 'parent') : parent,
        spec = isObj(s) ? { ...s } : s;
      let onto = c.onto;
      if (isObj(spec)) {
        delete spec.in;
        delete spec.parent;
        if (spec.onto !== undefined) {
          onto = spec.onto;
          delete spec.onto;
        }
      }
      const id = build(spec, p, C, out);
      if (onto) restOn(C, id, onto);
      if (C.order !== undefined) C.order += 1e-4;
    }
    C.order = undefined;
    C.added.push(...out);
  },
  set(c, C) {
    const ids = some(C.doc, C.space, c.set),
      to = c.to || c.with || c.values;
    if (!isObj(to)) throw new Problem('set needs "to": {"mesh.color": "red"}');
    const later = {};
    for (const id of ids) {
      for (const k0 in to) {
        const v = to[k0],
          ks = k0.split('.');
        let k = ks[0];
        if (k === 'in' || k === 'parent') {
          later.in = v;
          continue;
        }
        if (k === 'onto') {
          later.onto = v;
          continue;
        }
        if (!own(BASE, k) && !own(PARTS, k) && k !== 'scripts' && k !== 'prefab') {
          const a = key(k),
            o = viewOf(C.doc, C.space).get(id);
          if (own(ALIASES.base, a) && ALIASES.base[a] !== 'children') k = ALIASES.base[a];
          else if (MESHY.has(k) || MESHY.has(ALIASES.field[a])) {
            ks.unshift(o.sprite ? 'sprite' : o.text ? 'text' : o.model ? 'model' : o.light ? 'light' : 'mesh');
            k = ks[0];
          } else if (partKey(k)) k = partKey(k);
          else if (C.doc.scripts[scriptName(k)] && ks.length > 1) {
            ks.unshift('scripts');
            k = 'scripts';
          } else
            throw new Problem(
              `Objects have no "${k0}"`,
              `${mean(k0, [...Object.keys(PARTS), ...Object.keys(BASE), 'scripts'])} Parts are: ${Object.keys(PARTS).join(', ')}`.trim(),
            );
        }
        ks[0] = k;
        setOne(C, id, ks, v);
      }
      C.touched.add(id);
      if (later.in !== undefined) DO.move({ move: id, in: later.in }, C);
      if (later.onto) restOn(C, id, later.onto);
    }
  },
  remove(c, C) {
    const ids = some(C.doc, C.space, c.remove),
      S = { ...spaceOf(C.doc, C.space).objects };
    for (const id of ids) {
      if (isPrefabSpace(C.space) && spaceOf(C.doc, C.space).root === id)
        throw new Problem(
          'A prefab needs its top object',
          `Remove the whole prefab with {"prefab": "${C.space.slice(7)}", "remove": true}`,
        );
      if (id.includes('/')) {
        const [r, ...k] = id.split('/'),
          e = S[r];
        if (e) S[r] = { ...e, kids: { ...e.kids, [k.join('/')]: null } };
      } else {
        const v = viewOf(withObjects(C.doc, C.space, S), C.space);
        for (const k of [id, ...under(v, id)]) if (own(S, k)) delete S[k];
      }
      C.removed.push(id);
    }
    C.doc = withObjects(C.doc, C.space, { ...S });
  }, // a fresh copy, because views are remembered by the object they were made from
  move(c, C) {
    const ids = some(C.doc, C.space, c.move);
    let order = c.after || c.before ? between(C, c) : undefined;
    for (const id of ids) {
      let view = viewOf(C.doc, C.space);
      if (id.includes('/'))
        throw new Problem(
          `${id} is part of a prefab copy, so it can't be moved to another parent`,
          'Unpack the copy first with {"unpack": ...}, or change the prefab',
        );
      let to;
      if (c.in !== undefined) to = c.in === null || c.in === '' ? undefined : one(C.doc, C.space, c.in, 'parent');
      else if (c.after || c.before) to = view.up(one(C.doc, C.space, c.after || c.before));
      else throw new Problem('move needs "in": the new parent, or null for the top');
      if (to === id || (to !== undefined && under(view, id).includes(to))) throw new Problem(`"${id}" can't go inside itself`);
      if (isPrefabSpace(C.space) && to === undefined && id !== spaceOf(C.doc, C.space).root) to = spaceOf(C.doc, C.space).root;
      const S = spaceOf(C.doc, C.space),
        e = { ...S.objects[id] };
      if (view.up(id) !== to && c.keep !== false) {
        const L = toLocal(view, to, worldOf(view, id));
        Object.assign(e, L);
      }
      if (to === undefined) delete e.in;
      else e.in = to;
      const sib = view.childrenOf(to).filter(i => i !== id);
      e.order = order ?? (sib.length ? (view.get(sib[sib.length - 1]).order ?? 0) + 1 : 1);
      if (order !== undefined) order += 1e-4;
      C.doc = withObjects(C.doc, C.space, { ...S.objects, [id]: clean(e) });
      C.touched.add(id);
    }
  },
  copy(c, C) {
    const ids = some(C.doc, C.space, c.copy);
    for (const id of ids) {
      const view = viewOf(C.doc, C.space),
        o = view.get(id),
        parent = c.in !== undefined ? (c.in === null ? undefined : one(C.doc, C.space, c.in, 'parent')) : view.up(id),
        at = o.at || [0, 0, 0],
        turn = o.turn || [0, 0, 0];
      let from = null,
        last = id;
      if (Array.isArray(c.at) && !Array.isArray(c.at[0])) from = check(BASE.at, c.at);
      for (const p of places(c)) {
        const pos = p.at
            ? p.at
            : p.ring !== undefined
              ? [at[0] - p.r + Math.cos(p.ring) * p.r, at[1], at[2] + Math.sin(p.ring) * p.r].map(tidy)
              : (from || at).map((v, i) => tidy(v + p.by[i])),
          T = p.turn
            ? turn.map((v, i) => tidy(v + p.turn[i]))
            : p.ring !== undefined && p.face
              ? [turn[0], tidy(turn[1] - (p.ring * 180) / Math.PI), turn[2]]
              : undefined,
          n = copyTree(C, id, parent, { at: pos, ...(T ? { turn: T } : {}) }, c.as && places(c).length === 1 ? c.as : undefined, last);
        last = n;
        if (c.as && places(c).length > 1)
          C.doc = setAt(
            C.doc,
            C.space,
            n,
            'name',
            freeName(
              x =>
                viewOf(C.doc, C.space)
                  .childrenOf(parent)
                  .some(i => viewOf(C.doc, C.space).get(i).name === x),
              c.as,
            ),
          );
        if (c.onto) restOn(C, n, c.onto);
        C.added.push(n);
      }
    }
  },
  prefab(c, C) {
    const n = String(c.prefab).trim();
    if (!n || /[/:\\]/.test(n)) throw new Problem(`"${n}" can't be the name of a prefab`);
    const all = C.doc.prefabs;
    if (c.remove) {
      if (!all[n]) throw new Problem(`There is no prefab "${n}"`, mean(n, Object.keys(all)));
      const used = usesPrefab(C.doc, n);
      if (used.length && !c.force)
        throw new Problem(
          `"${n}" is still used by ${used.slice(0, 4).join(', ')}${used.length > 4 ? ` and ${used.length - 4} more` : ''}`,
          'Remove those first, or add "force": true to unpack them',
        );
      if (used.length)
        for (const s of [...Object.keys(C.doc.scenes), ...Object.keys(all).map(p => 'prefab:' + p)])
          for (const id in spaceOf(C.doc, s).objects) if (spaceOf(C.doc, s).objects[id].prefab === n) unpack(C, s, id);
      const p = { ...C.doc.prefabs };
      delete p[n];
      C.doc = { ...C.doc, prefabs: p };
      return;
    }
    if (c.from !== undefined) {
      const id = one(C.doc, C.space, c.from);
      if (id.includes('/')) throw new Problem('That is already part of a prefab copy');
      const view = viewOf(C.doc, C.space),
        S = spaceOf(C.doc, C.space),
        list = [id, ...under(view, id).filter(i => !i.includes('/'))],
        top = S.objects[id];
      if (all[n] && !c.replace) throw new Problem(`There already is a prefab "${n}"`, 'Pick another name, or add "replace": true');
      const objects = {};
      for (const i of list) {
        const { ...o } = S.objects[i];
        if (i === id) {
          delete o.in;
          delete o.at;
          delete o.turn;
          delete o.order;
          o.name = n;
        }
        objects[i] = o;
      }
      C.doc = { ...C.doc, prefabs: { ...all, [n]: { root: id, objects } } };
      const rest = { ...S.objects };
      for (const i of list) delete rest[i];
      rest[id] = clean({ id, name: top.name, in: top.in, order: top.order, at: top.at, turn: top.turn, prefab: n });
      C.doc = withObjects(C.doc, C.space, rest);
      C.touched.add(id);
      return;
    }
    const spec = c.make || c.is;
    if (!spec) {
      if (all[n] && c.to) {
        const s = C.space;
        C.space = 'prefab:' + n;
        DO.set({ set: all[n].root, to: c.to }, C);
        C.space = s;
        return;
      }
      throw new Problem('prefab needs "from": an object, or "make": {...}');
    }
    if (all[n] && !c.replace)
      throw new Problem(
        `There already is a prefab "${n}"`,
        `Change it with "space": "prefab:${n}" on other commands, or add "replace": true`,
      );
    const was = C.space,
      tmp = 'prefab:' + n,
      had = all[n];
    C.doc = { ...C.doc, prefabs: { ...all, [n]: { root: '', objects: {} } } };
    C.space = tmp;
    const id = build({ name: n, ...spec }, undefined, C, []);
    C.doc = { ...C.doc, prefabs: { ...C.doc.prefabs, [n]: { ...C.doc.prefabs[n], root: id } } };
    const e = C.doc.prefabs[n].objects[id];
    if (e.at || e.turn) {
      const { at, turn, ...o } = e;
      C.doc = withObjects(C.doc, tmp, { ...C.doc.prefabs[n].objects, [id]: o });
    }
    C.space = was;
    C.made.push(had ? `prefab ${n} replaced` : `prefab ${n}`);
  },
  unpack(c, C) {
    for (const id of some(C.doc, C.space, c.unpack)) {
      const e = spaceOf(C.doc, C.space).objects[id];
      if (!e?.prefab) throw new Problem(`"${id}" is not a copy of a prefab`);
      unpack(C, C.space, id);
      C.touched.add(id);
    }
  },
  apply(c, C) {
    const id = one(C.doc, C.space, c.apply),
      e = spaceOf(C.doc, C.space).objects[id];
    if (!e?.prefab) throw new Problem(`"${id}" is not a copy of a prefab`);
    const P = C.doc.prefabs[e.prefab],
      { id: _, name, in: _i, order, at, turn, prefab, kids, ...mine } = e,
      objects = { ...P.objects };
    objects[P.root] = lay(objects[P.root], mine);
    for (const k in kids || {}) {
      if (k.includes('/')) continue;
      if (kids[k] === null) {
        for (const x of [k, ...Object.keys(objects).filter(i => objects[i].in === k)]) delete objects[x];
      } else if (objects[k]) objects[k] = lay(objects[k], kids[k]);
    }
    const deep = Object.fromEntries(Object.entries(kids || {}).filter(([k]) => k.includes('/')));
    C.doc = { ...C.doc, prefabs: { ...C.doc.prefabs, [prefab]: { ...P, objects } } };
    const S = spaceOf(C.doc, C.space);
    C.doc = withObjects(C.doc, C.space, {
      ...S.objects,
      [id]: clean({ id, name, in: _i, order, at, turn, prefab, ...(Object.keys(deep).length ? { kids: deep } : {}) }),
    });
    C.touched.add(id);
  },
  revert(c, C) {
    const id = one(C.doc, C.space, c.revert),
      root = id.split('/')[0],
      S = spaceOf(C.doc, C.space),
      e = S.objects[root];
    if (!e?.prefab) throw new Problem(`"${id}" is not a copy of a prefab`);
    if (c.path) {
      C.doc = setAt(
        C.doc,
        C.space,
        id,
        c.path,
        getAt(
          viewOf(
            withObjects(C.doc, C.space, { ...S.objects, [root]: { id: e.id, name: e.name, in: e.in, prefab: e.prefab } }),
            C.space,
          ).get(id),
          c.path,
        ),
      );
    } else if (id === root)
      C.doc = withObjects(C.doc, C.space, {
        ...S.objects,
        [root]: clean({ id: e.id, name: e.name, in: e.in, order: e.order, at: e.at, turn: e.turn, prefab: e.prefab }),
      });
    else {
      const kids = { ...e.kids };
      delete kids[id.slice(root.length + 1)];
      C.doc = withObjects(C.doc, C.space, { ...S.objects, [root]: { ...e, kids } });
    }
    C.touched.add(id);
  },
  material(c, C) {
    const n = String(c.material).trim(),
      all = { ...C.doc.materials };
    if (c.remove) {
      if (!all[n]) throw new Problem(`There is no material "${n}"`, mean(n, Object.keys(all)));
      delete all[n];
      C.doc = { ...C.doc, materials: all };
      return;
    }
    const v = {},
      to = c.to || c.is || {};
    for (const k0 in to) {
      const a = key(k0),
        k = LOOK[k0]
          ? k0
          : ALIASES.field[a] && LOOK[ALIASES.field[a]]
            ? ALIASES.field[a]
            : Object.keys(LOOK).find(x => key(x) === a || key(LOOK[x].label) === a);
      if (!k)
        throw new Problem(`Materials have no "${k0}"`, `${mean(k0, Object.keys(LOOK))} They have: ${Object.keys(LOOK).join(', ')}`.trim());
      v[k] = k === 'glow' && typeof to[k0] === 'boolean' ? (to[k0] ? 1.5 : 0) : check(LOOK[k], to[k0], C, `material ${n}.${k}`);
    }
    const m = { ...all[n] };
    for (const k in v)
      if (v[k] === null) delete m[k];
      else m[k] = v[k];
    if (!all[n]) C.made.push(`material ${n}`);
    all[n] = m;
    C.doc = { ...C.doc, materials: all };
  },
  animation(c, C) {
    const n = String(c.animation).trim(),
      all = { ...C.doc.animations };
    if (c.remove) {
      if (!all[n]) throw new Problem(`There is no animation "${n}"`, mean(n, Object.keys(all)));
      delete all[n];
      C.doc = { ...C.doc, animations: all };
      return;
    }
    const to = c.to || c.is || {},
      A = { length: 1, tracks: [], ...all[n], ...to };
    A.length = check({ t: 'num', d: 1, min: 0.05, max: 600 }, A.length, C, `animation ${n}.length`);
    if (!Array.isArray(A.tracks)) throw new Problem(`animation ${n}: tracks needs a list`);
    A.tracks = A.tracks.map((t, i) => {
      const w = `animation ${n} track ${i + 1}`,
        path = String(t.path || t.property || ''),
        ks = path.split('.'),
        base = ALIASES.base[key(ks[0])] || ks[0],
        def = own(BASE, base) && ks.length === 1 ? BASE[base] : own(PARTS, ks[0]) ? PARTS[ks[0]].fields[ks[1]] : null;
      if (!def) throw new Problem(`${w}: can't animate "${path}"`, 'Use at, turn, scale, or a part setting like mesh.color or light.power');
      const keys = (t.keys || [])
        .map(k => {
          const [time, v, ease] = Array.isArray(k) ? k : [k.time ?? k.t, k.value ?? k.v, k.ease];
          return [check({ t: 'num', d: 0, min: 0, max: 600 }, time, C, w), check(def, v, C, w), ...(ease ? [String(ease)] : [])];
        })
        .sort((a, b) => a[0] - b[0]);
      return { ...(t.on ? { on: String(t.on) } : {}), path: ks.length === 1 ? base : path, keys };
    });
    if (!all[n]) C.made.push(`animation ${n}`);
    all[n] = A;
    C.doc = { ...C.doc, animations: all };
  },
  script(c, C) {
    const n = scriptName(c.script),
      all = { ...C.doc.scripts };
    if (/[/\\:]/.test(n)) throw new Problem(`"${n}" can't be the name of a script`);
    if (c.remove) {
      if (all[n] === undefined) throw new Problem(`There is no script "${n}"`, mean(n, Object.keys(all)));
      delete all[n];
      C.doc = { ...C.doc, scripts: all };
      const id = n.replace(/\.js$/, '');
      everyObject(C, o => (o.scripts?.[id] ? ((o = { ...o, scripts: { ...o.scripts } }), delete o.scripts[id], o) : o));
      return;
    }
    let code = c.code;
    if (c.edit) {
      code = all[n];
      if (code === undefined) throw new Problem(`There is no script "${n}"`, mean(n, Object.keys(all)));
      for (const e of [].concat(c.edit)) {
        const f = e.find ?? e.old,
          p = e.put ?? e.replace ?? e.new;
        if (typeof f !== 'string' || typeof p !== 'string') throw new Problem('edit needs [{"find": "old text", "put": "new text"}]');
        const i = code.indexOf(f);
        if (i < 0) throw new Problem(`${n}: could not find ${say(f)}`, 'Read the script again. The text has to match exactly');
        if (code.indexOf(f, i + 1) >= 0 && !e.all)
          throw new Problem(`${n}: ${say(f)} is in there more than once`, 'Include more of the text round it, or add "all": true');
        code = e.all ? code.split(f).join(p) : code.slice(0, i) + p + code.slice(i + f.length);
      }
    }
    if (typeof code !== 'string') throw new Problem('script needs "code": the whole text, or "edit": [{"find", "put"}]');
    const r = read(code, n);
    if (!r.ok && !C.loose)
      throw new Problem(
        r.errors
          .slice(0, 6)
          .map(e => `${n} line ${e.line}: ${e.message}${e.fix ? `. ${e.fix}` : ''}`)
          .join('\n'),
      );
    for (const w of r.warnings) C.notes.push(`${n} line ${w.line}: ${w.message}${w.fix ? `. ${w.fix}` : ''}`);
    if (all[n] === undefined) C.made.push(`script ${n}`);
    all[n] = code;
    C.doc = { ...C.doc, scripts: all };
    C.scripts.add(n);
  },
  library(c, C) {
    // copy something ready-made into the project
    for (const n of [].concat(c.library)) {
      const a = key(n),
        P = c.kind === 'script' ? null : Object.keys(PROPS).find(k => key(k) === a),
        S = Object.keys(SCRIPTS).find(k => key(k) === a.replace(/\.js$/, ''));
      if (!P && !S)
        throw new Problem(
          `There is nothing ready-made called "${n}"`,
          `${mean(String(n), [...Object.keys(PROPS), ...Object.keys(SCRIPTS)])} Prefabs: ${Object.keys(PROPS).join(', ')}. Scripts: ${Object.keys(SCRIPTS).join(', ')}`.trim(),
        );
      const list = P ? addProp(C.doc, P) : C.doc.scripts[S + '.js'] === undefined ? [addScript(S)] : [];
      if (!list.length) C.notes.push(`${P || S} was already in the project`);
      for (const q of list) DO[q.script ? 'script' : 'prefab'](q, C);
    }
  },
  world(c, C) {
    const s = c.scene || C.space;
    if (isPrefabSpace(s) || !C.doc.scenes[s]) throw new Problem(`There is no scene "${s}"`, mean(s, Object.keys(C.doc.scenes)));
    const S = C.doc.scenes[s],
      w = { ...S.world };
    for (const k0 in c.world) {
      let k = k0;
      if (!WORLD[k]) {
        k = Object.keys(WORLD).find(x => key(x) === key(k0) || key(WORLD[x].label) === key(k0));
        if (!k)
          throw new Problem(`The world has no "${k0}"`, `${mean(k0, Object.keys(WORLD))} It has: ${Object.keys(WORLD).join(', ')}`.trim());
      }
      let v = c.world[k0];
      if (k === 'sky' && typeof v === 'string' && !own(WORLD.sky.of, v) && hex(v)) {
        w.sky = 'color';
        w.color = hex(v);
        continue;
      }
      v = check(WORLD[k], v, C, `world.${k}`);
      if (v === null || same(v, WORLD[k].d)) delete w[k];
      else w[k] = v;
    }
    C.doc = { ...C.doc, scenes: { ...C.doc.scenes, [s]: { ...S, world: w } } };
  },
  settings(c, C) {
    const s = { ...C.doc.settings };
    for (const k0 in c.settings) {
      const k = SETTINGS[k0] ? k0 : Object.keys(SETTINGS).find(x => key(x) === key(k0) || key(SETTINGS[x].label) === key(k0));
      if (!k)
        throw new Problem(
          `Settings have no "${k0}"`,
          `${mean(k0, Object.keys(SETTINGS))} They have: ${Object.keys(SETTINGS).join(', ')}`.trim(),
        );
      const v = check(SETTINGS[k], c.settings[k0], C, `settings.${k}`);
      if (v === null || same(v, SETTINGS[k].d)) delete s[k];
      else s[k] = v;
    }
    C.doc = { ...C.doc, settings: s };
  },
  scene(c, C) {
    const n = String(c.scene).trim(),
      all = { ...C.doc.scenes };
    if (!n || /[/:\\]/.test(n)) throw new Problem(`"${n}" can't be the name of a scene`);
    if (c.remove) {
      if (!all[n]) throw new Problem(`There is no scene "${n}"`, mean(n, Object.keys(all)));
      if (Object.keys(all).length < 2) throw new Problem('A game needs at least one scene');
      delete all[n];
      C.doc = { ...C.doc, scenes: all, start: C.doc.start === n ? Object.keys(all)[0] : C.doc.start };
      if (C.space === n) C.space = C.doc.start;
      return;
    }
    if (!all[n]) {
      const f = c.from ?? c.copy;
      if (f && !all[f]) throw new Problem(`There is no scene "${f}"`, mean(f, Object.keys(all)));
      all[n] = f ? { ...all[f] } : newScene(c.world ? {} : {});
      C.doc = { ...C.doc, scenes: all };
      C.made.push(`scene ${n}`);
    } else if (!c.start && !c.world && !c.open) throw new Problem(`There already is a scene "${n}"`);
    if (c.start) C.doc = { ...C.doc, start: n };
    if (c.world) {
      const s = C.space;
      C.space = n;
      DO.world({ world: c.world }, C);
      C.space = s;
    }
    if (c.open !== false && !c.start) C.space = n;
  },
  project(c, C) {
    C.doc = { ...C.doc, name: check({ t: 'text' }, c.project, C, 'name').slice(0, 80) || 'My game' };
    if (c.start) {
      if (!C.doc.scenes[c.start]) throw new Problem(`There is no scene "${c.start}"`, mean(c.start, Object.keys(C.doc.scenes)));
      C.doc = { ...C.doc, start: c.start };
    }
  },
  file(c, C) {
    const files = { ...C.doc.files };
    if (c.remove) delete files[c.file];
    else files[c.file] = { ...files[c.file], ...c.is };
    C.doc = { ...C.doc, files };
  },
  rename(c, C) {
    const kind = c.kind || Object.keys(KIND_OF).find(k => own(C.doc[KIND_OF[k]], k === 'script' ? scriptName(c.rename) : c.rename));
    const box = KIND_OF[kind];
    if (!box) throw new Problem(`Nothing is called "${c.rename}"`, 'For an object use {"set": id, "to": {"name": "..."}}');
    const a = kind === 'script' ? scriptName(c.rename) : c.rename,
      b = kind === 'script' ? scriptName(c.to) : String(c.to).trim(),
      all = C.doc[box];
    if (!own(all, a)) throw new Problem(`There is no ${kind} "${a}"`, mean(a, Object.keys(all)));
    if (a === b) return;
    if (!b || own(all, b)) throw new Problem(b ? `There already is a ${kind} "${b}"` : 'It needs a name');
    const next = {};
    for (const k in all) next[k === a ? b : k] = all[k];
    C.doc = { ...C.doc, [box]: next };
    if (kind === 'scene') {
      if (C.doc.start === a) C.doc = { ...C.doc, start: b };
      if (C.space === a) C.space = b;
    }
    if (kind === 'prefab' && C.space === 'prefab:' + a) C.space = 'prefab:' + b;
    if (kind === 'script') {
      const x = a.replace(/\.js$/, ''),
        y = b.replace(/\.js$/, ''),
        scripts = { ...C.doc.scripts };
      for (const s in scripts)
        scripts[s] = scripts[s].replace(new RegExp(`(from\\s*|import\\s*)(['"])\\./${a.replace(/\./g, '\\.')}\\2`, 'g'), `$1$2./${b}$2`);
      C.doc = { ...C.doc, scripts };
      everyObject(C, o =>
        own(o.scripts, x) ? { ...o, scripts: Object.fromEntries(Object.entries(o.scripts).map(([k, v]) => [k === x ? y : k, v])) } : o,
      );
      return;
    }
    const kinds = kind === 'file' ? ['model', 'image', 'sound', 'hdr'] : [kind],
      fixPart = (fields, v) => {
        let out = v;
        for (const k in fields)
          if (kinds.includes(fields[k].to) && out[k] !== undefined) {
            const w = Array.isArray(out[k]) ? out[k].map(q => (q === a ? b : q)) : out[k] === a ? b : out[k];
            if (!same(w, out[k])) out = { ...out, [k]: w };
          }
        return out;
      };
    everyObject(C, o => {
      let n = o;
      if (kind === 'prefab' && o.prefab === a) n = { ...n, prefab: b };
      for (const p in PARTS)
        if (isObj(n[p])) {
          const v = fixPart(PARTS[p].fields, n[p]);
          if (v !== n[p]) n = { ...n, [p]: v };
        }
      if (n.scripts)
        for (const s in n.scripts) {
          const code = C.doc.scripts[s + '.js'];
          if (!code) continue;
          const F = Object.fromEntries(read(code, s + '.js').fields.map(f => [f.name, f])),
            v = fixPart(F, n.scripts[s]);
          if (v !== n.scripts[s]) n = { ...n, scripts: { ...n.scripts, [s]: v } };
        }
      return n;
    });
    if (kind === 'file')
      C.doc = { ...C.doc, materials: Object.fromEntries(Object.entries(C.doc.materials).map(([k, m]) => [k, fixPart(LOOK, m)])) };
    C.doc = {
      ...C.doc,
      scenes: Object.fromEntries(
        Object.entries(C.doc.scenes).map(([k, s]) => {
          const w = fixPart(WORLD, s.world);
          return [k, w === s.world ? s : { ...s, world: w }];
        }),
      ),
    };
  },
};
function setOne(C, id, ks, v) {
  const [a, b, d] = ks,
    view = viewOf(C.doc, C.space),
    o = view.get(id),
    at = `${id}`;
  if (a === 'prefab') throw new Problem('To swap a prefab, remove the object and add the other one');
  if (own(BASE, a)) {
    if (b !== undefined) {
      const i = 'xyz'.indexOf(b),
        cur = [...(o[a] || BASE[a].d)];
      if (i < 0 || !Array.isArray(cur)) throw new Problem(`${at}: "${ks.join('.')}" is not a setting`);
      cur[i] = check({ t: 'num' }, v, C, `${at} ${ks.join('.')}`);
      v = cur;
    }
    if (a === 'scale' && Array.isArray(v) && !(v[0] === v[1] && v[1] === v[2])) return setOne(C, id, ['mesh', 'size'], v);
    if (a === 'scale' && Array.isArray(v)) v = v[0];
    const x = check(BASE[a], v, C, `${at} ${a}`);
    if (a === 'name' && !x) throw new Problem(`${at}: it needs a name`);
    C.doc = setAt(C.doc, C.space, id, a, x === null || same(x, BASE[a].d) ? undefined : x);
    return;
  }
  if (a === 'scripts') {
    if (b === undefined) {
      const s = v === null ? Object.fromEntries(Object.keys(o.scripts || {}).map(k => [k, null])) : checkScripts(v, C, at);
      for (const n in s) {
        if (s[n] === null) C.doc = setAt(C.doc, C.space, id, `scripts.${n}`, undefined);
        else {
          if (!viewOf(C.doc, C.space).get(id).scripts?.[n]) C.doc = setAt(C.doc, C.space, id, `scripts.${n}`, {});
          for (const k in s[n]) C.doc = setAt(C.doc, C.space, id, `scripts.${n}.${k}`, s[n][k] === null ? undefined : s[n][k]);
        }
      }
      return;
    }
    const n = b.replace(/\.js$/, '');
    return setOne(C, id, ['scripts'], { [n]: d === undefined ? v : { [d]: v } });
  }
  if (b === undefined) {
    if (v === null || v === false) {
      if (o[a] === undefined) throw new Problem(`${at} has no ${PARTS[a].label}`);
      C.doc = setAt(C.doc, C.space, id, a, undefined);
      return;
    }
    const s = checkPart(a, v, C, `${at} ${a}`);
    if (!isObj(o[a])) C.doc = setAt(C.doc, C.space, id, a, {});
    for (const k in s) C.doc = setAt(C.doc, C.space, id, `${a}.${k}`, s[k] === null || same(s[k], PARTS[a].fields[k].d) ? undefined : s[k]);
    return;
  }
  if (d !== undefined && 'xyz'.includes(d)) {
    const f = PARTS[a].fields[b],
      cur = [...(o[a]?.[b] || f?.d || [])];
    cur['xyz'.indexOf(d)] = v;
    v = cur;
  }
  return setOne(C, id, [a], { [b]: v });
}
function between(C, c) {
  const view = viewOf(C.doc, C.space),
    t = one(C.doc, C.space, c.after || c.before),
    sib = view.childrenOf(view.up(t)),
    i = sib.indexOf(t),
    me = view.get(t).order ?? 0,
    o = c.after ? sib[i + 1] : sib[i - 1];
  if (!o) return c.after ? me + 1 : me - 1;
  return (me + (view.get(o).order ?? 0)) / 2;
}
function unpack(C, space, id) {
  const S = spaceOf(C.doc, space),
    e = S.objects[id],
    view = viewOf(C.doc, space),
    P = C.doc.prefabs[e.prefab],
    list = [id, ...under(view, id).filter(i => i.startsWith(id + '/'))],
    ids = new Map([[id, id]]),
    out = { ...S.objects },
    taken = new Set(Object.keys(S.objects));
  for (const i of list.slice(1)) {
    const parts = i.slice(id.length + 1).split('/');
    if (parts.length > 1 && view.get([id, ...parts.slice(0, -1)].join('/'))?.prefab) continue;
    const n = freeId(out, view.get(i).name, taken);
    taken.add(n);
    ids.set(i, n);
  }
  for (const i of list) {
    if (!ids.has(i)) continue;
    const o = flatOf(view.get(i)),
      nested = P && i !== id && o.prefab;
    if (i === id) {
      delete o.prefab;
      delete o.kids;
    }
    const n = ids.get(i);
    let r;
    if (nested) {
      const raw = view.get(i);
      r = {
        id: n,
        name: raw.name,
        in: raw.in,
        order: raw.order,
        at: raw.at,
        turn: raw.turn,
        prefab: raw.prefab,
        ...(raw.kids ? { kids: raw.kids } : {}),
      };
    } else r = { ...o, id: n };
    if (i !== id) r.in = ids.get(o.in) || id;
    refs(r, q => ids.get(q) || q, C.doc);
    out[n] = clean(r);
  }
  for (const k in out) if (out[k].in && ids.has(out[k].in) && !ids.has(k)) out[k] = { ...out[k], in: ids.get(out[k].in) };
  C.doc = withObjects(C.doc, space, out);
}
export function everyObject(C, f) {
  const fix = S => {
    let ch = false;
    const objects = {};
    for (const id in S.objects) {
      const o = f(S.objects[id]);
      if (o !== S.objects[id]) ch = true;
      objects[id] = o;
    }
    return ch ? { ...S, objects } : S;
  };
  const map = m => Object.fromEntries(Object.entries(m).map(([k, s]) => [k, fix(s)]));
  C.doc = { ...C.doc, scenes: map(C.doc.scenes), prefabs: map(C.doc.prefabs) };
}
export function usesPrefab(doc, n) {
  const out = [];
  for (const s of [...Object.keys(doc.scenes), ...Object.keys(doc.prefabs).map(p => 'prefab:' + p)])
    for (const id in spaceOf(doc, s).objects) {
      const o = spaceOf(doc, s).objects[id];
      if (o.prefab === n || o.scatter?.prefab === n) out.push(s === doc.start ? id : `${id} (${s})`);
    }
  return out;
}

export const COMMANDS = Object.keys(DO);
// change(doc, commands, { space, loose }) -> { ok, doc, space, added, touched, removed, notes } or { ok: false, errors }
export function change(doc, list, o = {}) {
  if (!Array.isArray(list)) list = [list];
  const C = {
      doc,
      space: o.space || doc.start,
      loose: !!o.loose,
      notes: [],
      added: [],
      removed: [],
      made: [],
      touched: new Set(),
      scripts: new Set(),
      objects: () => spaceOf(C.doc, C.space).objects,
      put: (id, e) => {
        C.doc = withObjects(C.doc, C.space, { ...spaceOf(C.doc, C.space).objects, [id]: e });
      },
    },
    errors = [],
    main = C.space;
  // names used before the thing they mean is made, like a target further down the list
  C.pending = new Set();
  const plan = s => {
    if (isObj(s)) {
      if (s.id) C.pending.add(s.id);
      if (s.name) C.pending.add(s.name);
      (Array.isArray(s.children) ? s.children : []).forEach(plan);
    }
  };
  for (const c of list) if (isObj(c) && c.add) [].concat(c.add).forEach(plan);
  const loose = new Set(C.pending);
  list.forEach((c, i) => {
    if (errors.length > 7) return;
    const before = C.doc,
      sp = C.space,
      n = { a: C.added.length, r: C.removed.length };
    try {
      if (!isObj(c)) throw new Problem(`A command is written like {"add": {...}}, not ${say(c)}`);
      const k = COMMANDS.find(k => own(c, k));
      if (!k) {
        const w = Object.keys(c)[0];
        throw new Problem(`There is no command "${w}"`, `${mean(w, COMMANDS)} Commands: ${COMMANDS.join(', ')}`.trim());
      }
      if (c.space) {
        const s = String(c.space);
        if (!spaceOf(C.doc, s)) {
          if (C.doc.prefabs[s]) c = { ...c, space: 'prefab:' + s };
          else
            throw new Problem(
              `There is no scene or prefab "${s}"`,
              mean(s, [...Object.keys(C.doc.scenes), ...Object.keys(C.doc.prefabs).map(p => 'prefab:' + p)]),
            );
        }
        C.space = c.space;
      }
      DO[k](c, C);
      if (c.space) C.space = sp;
    } catch (e) {
      C.doc = before;
      C.space = sp;
      C.added.length = n.a;
      C.removed.length = n.r;
      C.order = undefined;
      if (!(e instanceof Problem)) {
        console.error?.(e);
        e = new Problem('Could not do this: ' + e.message);
      }
      errors.push({ command: i + 1, did: c && COMMANDS.find(k => isObj(c) && own(c, k)), problem: e.message, fix: e.fix || undefined });
    }
  });
  if (errors.length) return { ok: false, doc, errors };
  if (loose.size) settle(C, errors);
  if (errors.length) return { ok: false, doc, errors };
  const res = {
    ok: true,
    doc: C.doc,
    space: C.space,
    added: C.added.filter(id => viewOf(C.doc, C.space).get(id) || true),
    touched: [...C.touched],
    removed: C.removed,
    made: C.made,
    notes: [...new Set(C.notes)],
  };
  if (o.review !== false && !C.loose) {
    const ids = new Set([...C.added, ...C.touched]);
    for (const n of review(C.doc, C.space, { ids, scripts: C.scripts, before: doc })) if (!res.notes.includes(n)) res.notes.push(n);
  }
  return res;
}
// turn names that were written before the object existed into ids
function settle(C, errors) {
  const bad = new Set();
  for (const s of [C.space]) {
    const S = spaceOf(C.doc, s),
      view = viewOf(C.doc, s);
    let objects = S.objects;
    for (const id in objects) {
      const o = { ...objects[id] },
        was = JSON.stringify(o);
      refs(
        o,
        r => {
          if (view.map.has(r)) return r;
          const f = find(view, r);
          if (f.length) return f[0];
          bad.add(r);
          return r;
        },
        C.doc,
      );
      if (JSON.stringify(o) !== was) objects = { ...objects, [id]: o };
    }
    if (objects !== S.objects) C.doc = withObjects(C.doc, s, objects);
  }
}
