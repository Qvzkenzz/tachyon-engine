// The Hierarchy: every object in the scene as a tree. Only the rows you can see are made, so big scenes stay quick.
import { h, icon, iconOf, menu, carry, drop, pref, coarse, PART_ICON } from './dom.js';
import { S, on, emit, view, get, run, select, open, tops, nice } from './store.js';
import { Play } from './play.js';
import { PARTS } from '../core/schema.js';
import { isOff } from '../core/doc.js';

let root,
  rows,
  all,
  find,
  list = [],
  shut = new Set(),
  RH = 28,
  base = null,
  hot = null,
  editing = null;
const drawn = new Map();
export function hierarchy(el, addMenu, objectMenu) {
  root = el;
  find = h('input.find', {
    type: 'search',
    placeholder: 'Search',
    'aria-label': 'Search objects',
    oninput: () => {
      build();
    },
    onkeydown: e => {
      if (e.key === 'Escape') {
        find.value = '';
        build();
        find.blur();
      }
      if (e.key === 'Enter' && list[0]) {
        select(list.filter(r => r.hit).map(r => r.id));
      }
    },
  });
  const add = h('button.tb', { 'aria-label': 'Add an object', title: 'Add an object', onclick: () => addMenu(add) }, icon('plus'));
  rows = h('div.rows', { role: 'tree', 'aria-label': 'Objects', tabindex: '0' }, (all = h('div.all')));
  root.append(h('div.head', find, add), rows);
  rows.addEventListener('scroll', paint, { passive: true });
  new ResizeObserver(() => {
    RH = parseFloat(getComputedStyle(root).getPropertyValue('--row')) || 28;
    paint();
  }).observe(rows);
  rows.addEventListener('contextmenu', e => {
    e.preventDefault();
    const r = at(e.clientY);
    if (r && !S.sel.includes(r.id)) select([r.id]);
    if (!r) select([]);
    if (!S.playing) menu(objectMenu(), [e.clientX, e.clientY]);
  });
  rows.addEventListener('click', e => {
    if (e.target === rows || e.target === all) select([]);
  });
  rows.addEventListener('keydown', nav);
  drop(rows, {
    takes: w => ['object', 'prefab', 'model', 'image', 'sound', 'script', 'material'].includes(w.kind) && !S.playing,
    over(w, x, y) {
      hot = place(w, y);
      paint();
      const r = rows.getBoundingClientRect();
      if (y < r.top + 26) rows.scrollTop -= 9;
      if (y > r.bottom - 26) rows.scrollTop += 9;
    },
    out() {
      hot = null;
      paint();
    },
    drop(w, x, y) {
      const p = place(w, y);
      hot = null;
      put(w, p);
      paint();
    },
  });
  on('doc', e => {
    if (e?.project) shut = new Set(pref.get('shut:' + S.id, []));
    if (e?.space || (S.doc && view().order !== last)) build();
    else refresh();
  });
  on('playing livelist', build);
  on('sel', () => {
    reveal();
    paint();
  });
  on('project', () => {
    find.value = '';
  });
}
const isShut = id => !!get(id)?.prefab !== shut.has(id); // copies of prefabs start closed, everything else open
let last = null,
  names = '';
function build() {
  // which rows there are
  list = [];
  const q = find.value.trim().toLowerCase();
  if (S.playing) {
    const L = Play.list(),
      kids = new Map();
    for (const o of L) (kids.get(o.up || '') || kids.set(o.up || '', []).get(o.up || '')).push(o);
    const walk = (k, d) => {
      for (const o of kids.get(k) || []) {
        const more = kids.has(o.id);
        if (!q || o.name.toLowerCase().includes(q)) list.push({ id: o.id, d: q ? 0 : d, more, o: get(o.id) || o, live: o });
        if (more && (q || !isShut(o.id))) walk(o.id, d + 1);
      }
    };
    walk('', 0);
  } else {
    const v = view();
    last = v.order;
    const m = /^(\w+):(.*)$/.exec(q),
      fits = o => {
        if (m && (m[1] === 't' || m[1] === 'has'))
          return (
            Object.keys(PARTS).some(p => o[p] && (p.startsWith(m[2]) || PARTS[p].label.toLowerCase().includes(m[2]))) ||
            Object.keys(o.scripts || {}).some(s => s.toLowerCase().includes(m[2]))
          );
        if (m && m[1] === 'tag') return (o.tag || '').toLowerCase().includes(m[2]);
        return o.name.toLowerCase().includes(q) || o.id.includes(q);
      };
    const walk = (k, d) => {
      for (const id of v.childrenOf(k)) {
        const o = v.get(id),
          more = v.childrenOf(id).length > 0;
        if (!q) list.push({ id, d, more, o });
        else if (fits(o)) list.push({ id, d: 0, more: false, o, hit: true });
        if (more && (q || !isShut(id))) walk(id, d + 1);
      }
    };
    walk('', 0);
  }
  names = '';
  all.style.height = list.length * RH + 'px';
  for (const e of drawn.values()) e.remove();
  drawn.clear();
  paint();
}
function refresh() {
  const v = view();
  let s = '';
  for (const r of list) {
    const o = v.get(r.id);
    if (o) {
      r.o = o;
    }
  }
  for (const r of list) s += r.o.name + (r.o.on === false) + r.o.hide + r.o.lock;
  if (s === names && drawn.size) return;
  names = s;
  for (const e of drawn.values()) if (e !== editing) e.remove();
  drawn.clear();
  paint();
}
function paint() {
  if (!S.doc) return;
  const top = rows.scrollTop,
    H = rows.clientHeight || 400,
    a = Math.max(0, Math.floor(top / RH) - 4),
    b = Math.min(list.length, Math.ceil((top + H) / RH) + 4),
    sel = new Set(S.sel),
    v = S.playing ? null : view();
  for (const [i, e] of drawn)
    if (i < a || i >= b) {
      e.remove();
      drawn.delete(i);
    }
  for (let i = a; i < b; i++) {
    const r = list[i];
    let e = drawn.get(i);
    if (!e) {
      e = row(r, i);
      drawn.set(i, e);
      all.append(e);
    }
    const c = e.classList;
    c.toggle('sel', sel.has(r.id));
    e.setAttribute('aria-selected', String(sel.has(r.id)));
    c.toggle('off', S.playing ? !r.live.on : isOff(v, r.id));
    c.toggle('into', hot?.i === i && hot.w === 'in');
    c.toggle('before', hot?.i === i && hot.w === 'before');
    c.toggle('after', hot?.i === i && hot.w === 'after');
  }
  if (!list.length && !all.querySelector('.none'))
    all.append(h('p.none', find.value ? 'Nothing found.' : S.playing ? 'Starting.' : 'Nothing here yet. Press + to add something.'));
  else if (list.length) all.querySelector('.none')?.remove();
}
const ind = d => 6 + d * (coarse() ? 18 : 14);
function row(r, i) {
  const o = r.o,
    e = h(
      'div.row',
      {
        role: 'treeitem',
        'aria-level': r.d + 1,
        'aria-expanded': r.more ? String(!isShut(r.id)) : undefined,
        style: `top:${i * RH}px;padding-left:${ind(r.d)}px;--in:${ind(r.d) + 18}px`,
      },
      r.more
        ? h(
            'button.tw.nodrag',
            {
              'aria-label': isShut(r.id) ? 'Open' : 'Close',
              tabindex: '-1',
              onclick: q => {
                q.stopPropagation();
                fold(r.id);
              },
            },
            icon(isShut(r.id) ? 'right' : 'down', 13),
          )
        : h('span.tw'),
      icon(iconOf(o), 16),
      h('span.n', o.name),
    );
  if (o.inside) e.classList.add('part');
  if (!S.playing) {
    const eye = h(
        'button.act.nodrag',
        {
          class: 'act nodrag' + (o.hide ? ' keep' : ''),
          tabindex: '-1',
          'aria-label': o.hide ? 'Show in the editor' : 'Hide in the editor',
          title: o.hide ? 'Show' : 'Hide in the editor',
          onclick: q => {
            q.stopPropagation();
            run([{ set: r.id, to: { hide: !o.hide } }], { label: 'Hide' });
          },
        },
        icon(o.hide ? 'noeye' : 'eye', 15),
      ),
      lock = h(
        'button.act.nodrag',
        {
          class: 'act nodrag' + (o.lock ? ' keep' : ''),
          tabindex: '-1',
          'aria-label': o.lock ? 'Unlock' : 'Lock',
          title: o.lock ? 'Unlock' : 'Lock, so it can’t be picked in the scene',
          onclick: q => {
            q.stopPropagation();
            run([{ set: r.id, to: { lock: !o.lock } }], { label: 'Lock' });
          },
        },
        icon('lock', 15),
      );
    e.append(lock, eye);
  }
  e.addEventListener('click', q => {
    rows.focus({ preventScroll: true });
    if (q.shiftKey && base !== null) {
      const a = list.findIndex(x => x.id === base),
        b = i;
      select(list.slice(Math.min(a, b), Math.max(a, b) + 1).map(x => x.id));
    } else if (q.ctrlKey || q.metaKey) {
      select([r.id], { add: true });
      base = r.id;
    } else {
      select([r.id]);
      base = r.id;
      if (S.playing && Play.free) Play.frame(r.id);
    }
  });
  e.addEventListener('dblclick', q => {
    if (q.target.closest('button')) return;
    if (S.playing) return;
    emit('focus');
  });
  if (!S.playing)
    carry(e, () => {
      if (editing) return null;
      if (!S.sel.includes(r.id)) select([r.id]);
      const ids = tops();
      return { kind: 'object', ids, name: ids.length > 1 ? `${ids.length} objects` : o.name, icon: iconOf(o) };
    });
  return e;
}
export function fold(id, to) {
  const c = to ?? !isShut(id);
  if (c !== isShut(id)) shut.has(id) ? shut.delete(id) : shut.add(id);
  pref.set('shut:' + S.id, [...shut].slice(-400));
  build();
}
const at = y => {
  const r = rows.getBoundingClientRect(),
    i = Math.floor((y - r.top + rows.scrollTop) / RH);
  return list[i] ? { ...list[i], i, f: ((y - r.top + rows.scrollTop) / RH) % 1 } : null;
};
function place(w, y) {
  const r = at(y);
  if (!r) return { i: -1, w: 'end' };
  if (w.kind === 'script' || w.kind === 'material') return { ...r, w: 'in' };
  if (r.o.inside && w.kind === 'object') return { ...r, w: 'in' };
  return { ...r, w: r.f < 0.27 ? 'before' : r.f > 0.73 && !(r.more && !isShut(r.id)) ? 'after' : 'in' };
}
function put(w, p) {
  if (w.kind === 'script' || w.kind === 'material') {
    if (p.id) import('./scene.js').then(m => m.give(p.id, w));
    return;
  }
  if (w.kind === 'object') {
    const ids = w.ids.filter(id => id !== p.id);
    if (!ids.length) return;
    run([p.i < 0 ? { move: ids, in: null } : p.w === 'in' ? { move: ids, in: p.id } : { move: ids, [p.w]: p.id }], {
      label: 'Move in the tree',
      sel: ids,
    });
    if (p.w === 'in' && isShut(p.id)) fold(p.id, false);
    return;
  }
  import('./scene.js').then(m => {
    const s = m.specFor(w);
    m.addThing(s, p.w === 'in' && p.id ? { in: p.id, at: { p: [0, 0, 0], floor: false } } : {});
  });
}
function reveal() {
  const id = S.sel[S.sel.length - 1];
  if (!id || S.playing) return;
  const v = view();
  let ch = false;
  for (let u = v.up(id); u !== undefined; u = v.up(u))
    if (isShut(u)) {
      shut.has(u) ? shut.delete(u) : shut.add(u);
      ch = true;
    }
  if (ch) build();
  const i = list.findIndex(r => r.id === id);
  if (i < 0) return;
  const t = i * RH,
    H = rows.clientHeight;
  if (t < rows.scrollTop) rows.scrollTop = t - RH;
  else if (t + RH > rows.scrollTop + H) rows.scrollTop = t - H + RH * 2;
}
function nav(e) {
  if (e.target !== rows) return;
  const i = list.findIndex(r => r.id === S.sel[S.sel.length - 1]),
    go = k => {
      const r = list[Math.max(0, Math.min(list.length - 1, k))];
      if (r) {
        e.shiftKey ? select([r.id], { add: true, toggle: false }) : select([r.id]);
        base = r.id;
      }
    };
  if (e.key === 'ArrowDown') {
    go(i + 1);
    e.preventDefault();
    e.stopPropagation();
  } else if (e.key === 'ArrowUp') {
    go(i - 1);
    e.preventDefault();
    e.stopPropagation();
  } else if (e.key === 'ArrowRight' && i >= 0) {
    if (list[i].more && isShut(list[i].id)) fold(list[i].id, false);
    else go(i + 1);
    e.preventDefault();
    e.stopPropagation();
  } else if (e.key === 'ArrowLeft' && i >= 0) {
    if (list[i].more && !isShut(list[i].id)) fold(list[i].id, true);
    else {
      const u = view().up(list[i].id);
      if (u !== undefined) select([u]);
    }
    e.preventDefault();
    e.stopPropagation();
  } else if (e.key === 'Enter' || e.key === 'F2') {
    rename();
    e.preventDefault();
    e.stopPropagation();
  }
}
export function rename(id = S.sel[0]) {
  const i = list.findIndex(r => r.id === id);
  if (i < 0 || S.playing) return;
  reveal();
  paint();
  const e = drawn.get(i),
    o = get(id);
  if (!e) return;
  const n = e.querySelector('.n'),
    q = h('input', {
      value: o.name,
      spellcheck: 'false',
      autocomplete: 'off',
      'aria-label': 'Name',
      onblur: () => done(true),
      onkeydown: k => {
        k.stopPropagation();
        if (k.key === 'Enter') done(true);
        if (k.key === 'Escape') done(false);
      },
      onclick: k => k.stopPropagation(),
    });
  let over = false;
  const done = ok => {
    if (over) return;
    over = true;
    editing = null;
    const v = q.value.trim();
    if (ok && v && v !== o.name) run([{ set: id, to: { name: v } }], { label: 'Rename' });
    names = '';
    refresh();
    rows.focus({ preventScroll: true });
  };
  editing = e;
  n.replaceWith(q);
  q.focus();
  q.select();
}
void open;
void nice;
void PART_ICON;
