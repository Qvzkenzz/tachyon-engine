// The state of the editor, undo, and where projects are kept.
import { viewOf, spaceOf, under, newDoc, repair, isPrefabSpace } from '../core/doc.js';
import { change } from '../core/ops.js';
import { toast, pref, debounce } from './dom.js';

export const S = {
  doc: null,
  id: null,
  space: 'Main',
  sel: [],
  tool: 'move',
  local: pref.get('local', false),
  snap: pref.get('snap', true),
  steps: pref.get('steps', { move: 0.25, turn: 15, size: 0.25 }),
  playing: false,
  paused: false,
  tab: 'scene',
  grid: pref.get('grid', true),
  icons: pref.get('icons', true),
  saved: true,
};
const subs = new Map();
export const on = (names, f) => {
  for (const n of names.split(' ')) (subs.get(n) || subs.set(n, new Set()).get(n)).add(f);
  return () => {
    for (const n of names.split(' ')) subs.get(n).delete(f);
  };
};
export const emit = (name, v) => {
  for (const f of [...(subs.get(name) || [])]) f(v);
};

// while the timeline is open the scene shows one moment of an animation instead of the resting place of things
let posed = null,
  recorder = null;
export const usePose = f => {
    posed = f;
  },
  useRecorder = f => {
    recorder = f;
  };
export const shownDoc = () => (posed ? posed(S.doc) : S.doc);
export const view = () => viewOf(shownDoc(), S.space);
export const get = id => view().get(id);
export const chosen = () => S.sel.map(get).filter(Boolean);
export const main = () => (S.sel.length ? get(S.sel[S.sel.length - 1]) : null);
export const tops = (ids = S.sel) => {
  const v = view(),
    set = new Set(ids);
  return ids.filter(id => {
    for (let u = v.up(id); u !== undefined; u = v.up(u)) if (set.has(u)) return false;
    return !!v.get(id);
  });
};

// ---------- changes and undo ----------
let past = [],
  future = [],
  last = { key: null, t: 0 };
export function commit(doc, o = {}) {
  // o: { label, key: joins changes made in one go, sel, space }
  if (doc === S.doc && o.sel === undefined && o.space === undefined) return;
  const now = performance.now(),
    join = o.key && last.key === o.key && now - last.t < (o.stay ?? 900) && past.length;
  if (doc !== S.doc) {
    if (!join) {
      past.push({ doc: S.doc, space: S.space, sel: S.sel, label: o.label || 'Change' });
      if (past.length > 300) past.shift();
    }
    future = [];
    last = { key: o.key || null, t: now };
  }
  const old = S.doc;
  S.doc = doc;
  if (o.space !== undefined) S.space = o.space;
  settle(o.sel);
  if (doc !== old) {
    S.saved = false;
    keep();
  }
  emit('doc', { old });
  if (o.sel !== undefined) emit('sel');
}
function settle(sel) {
  if (!spaceOf(S.doc, S.space)) S.space = S.doc.start;
  const v = view(),
    was = S.sel;
  S.sel = (sel ?? S.sel).filter(id => v.map.has(id));
  if (sel === undefined && S.sel.length !== was.length) queueMicrotask(() => emit('sel'));
}
// run commands, the same ones AIs use. Shows a message and changes nothing when one is wrong
export function run(ops, o = {}) {
  if (recorder && !o.raw) {
    ops = recorder([].concat(ops));
    if (!ops.length) return null;
  }
  const r = change(S.doc, ops, { space: S.space, loose: true, review: false });
  if (!r.ok) {
    const e = r.errors[0];
    if (!o.quiet) toast(e.problem + (e.fix ? ' ' + e.fix : ''));
    return null;
  }
  commit(r.doc, { ...o, sel: o.sel === 'added' ? r.added : o.sel, ...(o.follow && r.space !== S.space ? { space: r.space } : {}) });
  return r;
}
export function jump(from, to, word) {
  if (!from.length) {
    toast(`Nothing to ${word}`);
    return;
  }
  const e = from.pop();
  to.push({ doc: S.doc, space: S.space, sel: S.sel, label: e.label });
  S.doc = e.doc;
  S.space = e.space;
  last.key = null;
  settle(e.sel);
  S.saved = false;
  keep();
  emit('doc', { undo: true });
  emit('sel');
}
export const undo = () => jump(past, future, 'undo'),
  redo = () => jump(future, past, 'redo');
export const history = () => ({ past, future, can: [past.length > 0, future.length > 0] });
export const breakUndo = () => {
  last.key = null;
};
export const mark = () => past.length; // a place to come back to
export function backTo(n) {
  while (past.length > n) jump(past, future, 'undo');
}

export function select(ids, o = {}) {
  const v = view();
  ids = [].concat(ids ?? []).filter(id => v.map.has(id));
  if (o.add) {
    const s = new Set(S.sel);
    for (const id of ids) s.has(id) && o.toggle !== false ? s.delete(id) : s.add(id);
    ids = [...s];
  }
  if (ids.length === S.sel.length && ids.every((x, i) => x === S.sel[i])) return;
  S.sel = ids;
  last.key = null;
  emit('sel', o);
}
export function open(space) {
  if (space === S.space || !spaceOf(S.doc, space)) return;
  S.space = space;
  S.sel = [];
  last.key = null;
  emit('doc', { space: true });
  emit('sel');
  pref.set('space:' + S.id, space);
}
export const nice = space => (isPrefabSpace(space) ? space.slice(7) : space);
export function set(k, v, save) {
  if (S[k] === v) return;
  S[k] = v;
  if (save) pref.set(k, v);
  emit(k, v);
}

// ---------- keeping projects ----------
// In the browser everything lives in IndexedDB. The desktop app swaps this for real folders.
let db = null,
  home = null;
const base = () =>
  (db ||= new Promise((ok, no) => {
    const q = indexedDB.open('tachyon-editor', 2);
    q.onupgradeneeded = () => {
      const d = q.result;
      for (const [n, o] of [
        ['projects', { keyPath: 'id' }],
        ['blobs', {}],
        ['versions', { keyPath: ['id', 't'] }],
      ])
        if (!d.objectStoreNames.contains(n)) d.createObjectStore(n, o);
    };
    q.onsuccess = () => ok(q.result);
    q.onerror = () => no(q.error);
    q.onblocked = () => no(new Error('blocked'));
  }));
const tx = async (store, mode, f) => {
  const d = await base();
  return new Promise((ok, no) => {
    const t = d.transaction(store, mode),
      r = f(t.objectStore(store));
    t.oncomplete = () => ok(r?.result);
    t.onerror = t.onabort = () => no(t.error);
  });
};
const mem = { projects: new Map(), blobs: new Map(), versions: [] };
let broken = false; // when the browser keeps nothing
const safe = async (f, g) => {
  if (!broken)
    try {
      return await f();
    } catch (e) {
      broken = true;
      console.warn('Storage is off here, so work is kept only until the page closes.', e?.message);
      emit('nostore');
    }
  return g();
};
let owner = null; // the account that is signed in. Each game belongs to one, or to nobody
export const setOwner = id => {
  owner = id;
};
export const sums = new Map(); // fingerprints of files, to know which ones are online already
const all = () =>
  safe(
    async () =>
      (await tx('projects', 'readonly', s => s.getAll())).map(({ doc, ...m }) => ({
        ...m,
        name: doc.name,
        scenes: Object.keys(doc.scenes).length,
      })),
    () => [...mem.projects.values()].map(({ doc, ...m }) => ({ ...m, name: doc.name })),
  );
export const web = {
  kind: 'web',
  list: async () => (await all()).filter(p => (p.owner || null) === owner).sort((a, b) => b.updated - a.updated),
  loose: async () => (await all()).filter(p => !p.owner), // made before anybody signed in
  // change what is kept about a game, not the game
  patch: (id, more) =>
    safe(
      async () => {
        const d = await base();
        await new Promise((ok, no) => {
          const t = d.transaction('projects', 'readwrite'),
            s = t.objectStore('projects'),
            q = s.get(id);
          q.onsuccess = () => q.result && s.put({ ...q.result, ...more });
          t.oncomplete = ok;
          t.onerror = t.onabort = () => no(t.error);
        });
      },
      () => mem.projects.has(id) && mem.projects.set(id, { ...mem.projects.get(id), ...more }),
    ),
  load: id =>
    safe(
      () => tx('projects', 'readonly', s => s.get(id)),
      () => mem.projects.get(id),
    ),
  save: (id, doc, more) =>
    safe(
      async () => {
        const d = await base();
        await new Promise((ok, no) => {
          const t = d.transaction('projects', 'readwrite'),
            s = t.objectStore('projects'),
            q = s.get(id);
          q.onsuccess = () => s.put({ owner, ...q.result, ...more, id, doc, updated: Date.now() });
          t.oncomplete = ok;
          t.onerror = t.onabort = () => no(t.error);
        });
      },
      () => mem.projects.set(id, { owner, ...mem.projects.get(id), ...more, id, doc, updated: Date.now() }),
    ),
  blob: (id, name) =>
    safe(
      () => tx('blobs', 'readonly', s => s.get(id + '/' + name)),
      () => mem.blobs.get(id + '/' + name),
    ),
  putBlob: (id, name, b) => {
    sums.delete(id + '/' + name);
    return safe(
      () => tx('blobs', 'readwrite', s => s.put(b, id + '/' + name)),
      () => mem.blobs.set(id + '/' + name, b),
    );
  },
  dropBlob: (id, name) => {
    sums.delete(id + '/' + name);
    return safe(
      () => tx('blobs', 'readwrite', s => s.delete(id + '/' + name)),
      () => mem.blobs.delete(id + '/' + name),
    );
  },
  remove: id =>
    safe(
      async () => {
        await tx('projects', 'readwrite', s => s.delete(id));
        await tx('blobs', 'readwrite', s => s.delete(IDBKeyRange.bound(id + '/', id + '/\uffff')));
        await tx('versions', 'readwrite', s => s.delete(IDBKeyRange.bound([id, 0], [id, 1e15])));
      },
      () => mem.projects.delete(id),
    ),
};
export const versions = {
  // copies to go back to
  add: (label, doc = S.doc) =>
    safe(
      async () => {
        const id = S.id,
          l = await versions.list();
        if (l[0] && l[0].doc === doc) return;
        await tx('versions', 'readwrite', s => s.put({ id, t: Date.now(), label, doc }));
        for (const v of l.slice(39)) await tx('versions', 'readwrite', s => s.delete([id, v.t]));
      },
      () => mem.versions.unshift({ id: S.id, t: Date.now(), label, doc }),
    ),
  list: () =>
    safe(
      async () => (await tx('versions', 'readonly', s => s.getAll(IDBKeyRange.bound([S.id, 0], [S.id, 1e15])))).reverse(),
      () => mem.versions.filter(v => v.id === S.id),
    ),
};
export const store = () => home || web;
export const useStore = s => {
  home = s;
};
let written = null,
  writing = null;
export const writtenDoc = () => written;
export const setWritten = d => {
  written = d;
};
export const flush = async () => {
  if (!S.doc || S.doc === written) return;
  if (writing) {
    await writing;
    return flush();
  }
  const doc = S.doc,
    id = S.id;
  writing = (async () => {
    try {
      await store().save(id, doc, { ...(S.link ? { link: S.link } : {}) });
      written = doc;
      if (S.doc === doc) {
        S.saved = true;
        emit('saved');
      }
    } catch (e) {
      toast('Could not save. ' + e.message);
    }
    writing = null;
  })();
  return writing;
};
const keep = debounce(flush, 700);
addEventListener('pagehide', () => {
  flush();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) flush();
});

export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const cache = new Map(); // files of the open project
export const blobOf = async name => {
  const k = S.id + '/' + name;
  let b = cache.get(k);
  if (!b) {
    b = await store().blob(S.id, name);
    if (b) cache.set(k, b);
  }
  return b || null;
};
export const putBlob = async (name, b) => {
  cache.set(S.id + '/' + name, b);
  await store().putBlob(S.id, name, b);
};
export const dropBlob = async name => {
  cache.delete(S.id + '/' + name);
  await store().dropBlob(S.id, name);
};
export const forget = name => cache.delete(S.id + '/' + name);
export async function enter(id, doc, o = {}) {
  // make a project the open one
  posed = recorder = null;
  await flush();
  cache.clear();
  past = [];
  future = [];
  last.key = null;
  S.id = id;
  S.doc = repair(doc);
  S.link = o.link || null;
  const sp = pref.get('space:' + id, null);
  S.space = sp && spaceOf(S.doc, sp) ? sp : S.doc.start;
  S.sel = [];
  S.playing = false;
  S.saved = true;
  written = o.fresh ? null : S.doc;
  pref.set('last', id);
  if (o.fresh) await flush();
  emit('project');
  emit('doc', { space: true, project: true });
  emit('sel');
}
export const blank = name => newDoc(name);
export { under };
