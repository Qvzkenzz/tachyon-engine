// The Inspector: everything about the chosen object, file or scene.
import { h, icon, menu, PART_ICON, iconOf, pref, toast, ask, drop, sure, fill } from './dom.js';
import { S, on, emit, view, get, run, select, open, commit, nice } from './store.js';
import { field } from './fields.js';
import { PARTS, BASE, WORLD, SETTINGS, LOOK, GROUPS } from '../core/schema.js';
import { getAt, same, overridden, spaceOf, isPrefabSpace, own } from '../core/doc.js';
import { read, label } from '../core/script.js';
import { change } from '../core/ops.js';
import { Play } from './play.js';
import { chooseRef } from './fields.js';
import { thumb } from './thumbs.js';

let root,
  body,
  items = [],
  sig = '',
  shut = new Set(pref.get('shut', []));
const mult = f => ({ v: undefined, mixed: false, ...f });
export function inspector(el) {
  root = el;
  body = h('div.insp');
  root.append(body);
  on('sel asset space', draw);
  on('doc', draw);
  on('playing', draw);
  on('live', live);
  draw();
  drop(root, {
    takes: w => (w.kind === 'script' || w.kind === 'material') && S.sel.length,
    over: () => {},
    drop: w => {
      import('./scene.js').then(m => S.sel.forEach(id => m.give(id, w)));
    },
  });
}
const refresh = () => items.forEach(i => i.refresh());

// read and write one setting on everything that is chosen
function io(ids, path, def) {
  return {
    get() {
      const l = ids.map(id => getAt(liveOr(id), path)),
        d = def.d,
        a = l[l.length - 1] ?? undefined,
        n = v => v ?? d;
      const mixed = l.some(v => !same(n(v), n(a)));
      return mult({ v: a, mixed, mixedAt: Array.isArray(n(a)) && mixed ? n(a).map((_, k) => l.some(v => n(v)?.[k] !== n(a)[k])) : null });
    },
    set(v, key, axis) {
      if (S.playing) {
        for (const id of ids) Play.poke(id, path, v);
        return;
      }
      run(
        ids.map(id => {
          if (axis !== undefined && ids.length > 1 && Array.isArray(v)) {
            const cur = [...(getAt(get(id), path) || def.d || v)];
            cur[axis] = v[axis];
            return { set: id, to: { [path]: cur } };
          }
          return { set: id, to: { [path]: v } };
        }),
        { label: 'Change ' + (def.label || path), key: key && key + path },
      );
    },
    mine: () => !S.playing && ids.length === 1 && overridden(S.doc, S.space, ids[0], path),
    reset: () =>
      run(
        ids.map(id => (get(id)?.prefab || get(id)?.inside ? { revert: id, path } : { set: id, to: { [path]: null } })),
        { label: 'Reset' },
      ),
  };
}
let liveNow = {};
const liveOr = id => (S.playing && liveNow[id] ? liveNow[id] : get(id) || Play.object(id) || {});
function live(d) {
  // values from the running game
  liveNow = d || {};
  if (S.playing) {
    const id = S.sel[0];
    if (id && !get(id) && sig !== sign()) return draw();
    refresh();
  }
}
const sign = () => {
  if (S.asset)
    return JSON.stringify([
      S.asset,
      S.asset.kind === 'material' ? Object.keys(S.doc.materials[S.asset.name] || {}).length : S.doc.files[S.asset.name],
    ]);
  if (!S.sel.length) return 'scene' + S.space + JSON.stringify(shape(WORLD, spaceOf(S.doc, S.space)?.world || {})) + S.settings;
  const l = S.sel.map(liveOr),
    parts = Object.keys(PARTS).filter(p => l.every(o => o[p]));
  return [
    S.playing,
    S.sel.join(),
    parts.map(p => p + shape(PARTS[p].fields, l[0][p])).join(),
    Object.keys(l[0].scripts || {})
      .map(n => n + (S.doc.scripts[n + '.js'] ? JSON.stringify(read(S.doc.scripts[n + '.js'], n + '.js').fields) : '?'))
      .join(),
    l[0].prefab,
    l[0].inside,
    l[0].missing,
    l[0].model && S.doc.files[l[0].model.file]?.clips?.length,
  ].join('|');
};
const shape = (fields, v) =>
  Object.keys(fields)
    .filter(k => !fields[k].when || fields[k].when(v || {}))
    .join(); // which settings show

export function draw() {
  if (!S.doc) return;
  const s = sign();
  if (s === sig && body.childElementCount) {
    refresh();
    const nm = body.querySelector('.nm');
    if (nm && document.activeElement !== nm && S.sel.length === 1) nm.value = liveOr(S.sel[0]).name || '';
    return;
  }
  const same2 = sig.split('|')[1] === s.split('|')[1],
    top = same2 ? body.scrollTop : 0;
  sig = s;
  items = [];
  const out = S.asset ? asset() : S.sel.length ? object() : S.settings ? game() : scene();
  fill(body, ...out.flat().filter(Boolean));
  body.scrollTop = top;
  emit('inspected');
}
const add = f => {
  items.push(f);
  return f.el;
};
function section(id, title, kids, o = {}) {
  const s = h(
    'section.sec',
    { class: 'sec' + (shut.has(id) ? ' shut' : '') },
    h(
      'header',
      {
        onclick: e => {
          if (e.target.closest('.nodrag,.tb')) return;
          s.classList.toggle('shut');
          s.classList.contains('shut') ? shut.add(id) : shut.delete(id);
          pref.set('shut', [...shut]);
        },
      },
      icon('down', 16),
      o.icon ? icon(o.icon) : null,
      h('h3', title),
      o.tools || null,
    ),
    h('div.fs', kids),
  );
  return s;
}
function fields(defs, vals, make, o = {}) {
  // the main settings, then the rest behind "More"
  const show = Object.keys(defs).filter(k => !defs[k].hide && !(o.skip || []).includes(k) && (!defs[k].when || defs[k].when(vals || {}))),
    one = k => add(field(defs[k], make(k, defs[k]), { name: k, ...(o.opts?.(k) || {}) })),
    first = show.filter(k => !defs[k].more),
    rest = show.filter(k => defs[k].more),
    id = 'more:' + o.id,
    on2 = (!shut.has(id + ':off') && rest.some(k => vals?.[k] !== undefined && !same(vals[k], defs[k].d))) || shut.has(id);
  const box = h('div', { hidden: !on2 }, on2 ? rest.map(one) : null);
  return [
    first.map(one),
    rest.length
      ? h(
          'button.mb.nodrag',
          {
            'aria-expanded': String(on2),
            onclick: e => {
              const b = e.currentTarget;
              if (!box.childElementCount) box.append(...rest.map(one));
              box.hidden = !box.hidden;
              b.setAttribute('aria-expanded', String(!box.hidden));
              b.firstChild.replaceWith(icon(box.hidden ? 'right' : 'down', 14));
              if (box.hidden) {
                shut.delete(id);
                shut.add(id + ':off');
              } else {
                shut.add(id);
                shut.delete(id + ':off');
              }
            },
          },
          icon(on2 ? 'down' : 'right', 14),
          'More',
        )
      : null,
    box,
  ];
}

// ---------- an object ----------
let clip = null; // a copied part
function object() {
  const ids = S.sel,
    l = ids.map(liveOr),
    o = l[l.length - 1],
    many = ids.length > 1,
    one = ids[0],
    snap = k => () => S.steps[k],
    playing = S.playing;
  const name = h('input.nm', {
    value: many ? `${ids.length} objects` : o.name || '',
    disabled: many,
    spellcheck: 'false',
    autocomplete: 'off',
    'aria-label': 'Name',
    onchange: () => {
      const v = name.value.trim();
      if (v && v !== o.name) run([{ set: one, to: { name: v } }], { label: 'Rename' });
      else name.value = o.name;
    },
    onkeydown: e => {
      if (e.key === 'Enter') name.blur();
    },
  });
  const onSw = h('input.sw', {
    type: 'checkbox',
    role: 'switch',
    title: 'Active',
    'aria-label': 'Active',
    checked: o.on !== false,
    onchange: () => io(ids, 'on', BASE.on).set(onSw.checked),
  });
  items.push({
    refresh: () => {
      onSw.checked = liveOr(one).on !== false;
    },
  });
  const out = [h('div.who', icon(iconOf(o), 20), name, onSw)];
  if (o.missing) out.push(h('div.warnbox', `This was made from the prefab "${o.missing}", which is gone.`));
  const src = o.prefab && !many ? one : o.inside && !many ? o.inside : null;
  if (src && !playing) {
    const p = get(src).prefab;
    out.push(
      h(
        'div.pfb',
        icon('prefab', 15),
        h('span', p),
        h('button', { onclick: () => open('prefab:' + p) }, 'Open'),
        h(
          'button',
          {
            title: 'Give these changes to every copy',
            onclick: () => run([{ apply: src }], { label: 'Apply to prefab' }) && toast(`Every ${p} has changed`),
          },
          'Apply',
        ),
        h(
          'button',
          { title: 'Undo the changes on this copy', onclick: () => run([{ revert: src }], { label: 'Back to prefab' }) },
          'Revert',
        ),
      ),
    );
  }
  out.push(
    section(
      'transform',
      'Transform',
      [
        add(field(BASE.at, io(ids, 'at', BASE.at), { snap: snap('move') })),
        add(field(BASE.turn, io(ids, 'turn', BASE.turn), { snap: snap('turn') })),
        add(field(BASE.scale, io(ids, 'scale', BASE.scale))),
        add(field(BASE.tag, io(ids, 'tag', BASE.tag), { hint: 'None' })),
      ],
      { icon: 'move' },
    ),
  );
  for (const p of Object.keys(PARTS)) {
    if (!l.every(x => x[p])) continue;
    out.push(part(p, ids, o[p]));
  }
  const sc = Object.keys(o.scripts || {}).filter(n => l.every(x => x.scripts?.[n]));
  for (const n of sc) out.push(script(n, ids, o));
  if (!playing) out.push(h('div.pad', h('button.big', { onclick: e => addMenu(e.currentTarget, ids) }, icon('plus'), 'Add component')));
  else out.push(h('p.none', 'Changes made while playing are lost when you stop, unless you keep them.'));
  return out;
}
function part(p, ids, vals) {
  const P = PARTS[p],
    tools = S.playing
      ? null
      : h(
          'button.tb',
          {
            'aria-label': `${P.label} options`,
            onclick: e => {
              e.stopPropagation();
              menu(
                [
                  {
                    label: 'Reset',
                    icon: 'undo',
                    run: () =>
                      run(
                        ids.map(id => ({ set: id, to: Object.fromEntries(Object.keys(P.fields).map(k => [`${p}.${k}`, null])) })),
                        { label: 'Reset ' + P.label },
                      ),
                  },
                  {
                    label: 'Copy settings',
                    icon: 'copy',
                    run: () => {
                      clip = { p, v: get(ids[0])[p] };
                    },
                  },
                  clip?.p === p
                    ? {
                        label: 'Paste settings',
                        icon: 'import',
                        run: () =>
                          run(
                            ids.map(id => ({ set: id, to: { [p]: clip.v } })),
                            { label: 'Paste' },
                          ),
                      }
                    : null,
                  p === 'mesh' && !vals.material
                    ? { label: 'Make a material from this', icon: 'material', run: () => toMaterial(ids) }
                    : null,
                  '-',
                  {
                    label: 'Remove',
                    icon: 'trash',
                    run: () =>
                      run(
                        ids.map(id => ({ set: id, to: { [p]: null } })),
                        { label: 'Remove ' + P.label },
                      ),
                  },
                ],
                e.currentTarget,
                { end: true },
              );
            },
          },
          icon('more'),
        );
  const extra = [],
    mat = P.lookFrom && vals.material,
    skip = mat ? Object.keys(LOOK) : [];
  if (mat)
    extra.push(
      h(
        'button.mb',
        {
          onclick: () => {
            S.asset = { kind: 'material', name: vals.material };
            emit('asset');
          },
        },
        `Edit ${vals.material}`,
        icon('right', 14),
      ),
    );
  if (p === 'terrain' && !S.playing)
    extra.push(
      h(
        'div',
        { style: 'padding:8px 0 2px' },
        h('button.big', { onclick: () => emit('sculpt', ids[0]) }, icon('sculpt'), 'Shape and paint'),
      ),
    );
  if (p === 'animator' && vals.play)
    extra.push(h('button.mb', { onclick: () => emit('timeline', vals.play) }, 'Open in the timeline', icon('right', 14)));
  const defs =
    p === 'model' && S.doc.files[vals.file]?.clips?.length
      ? {
          ...P.fields,
          play: { ...P.fields.play, t: 'pick', of: { '': 'None', ...Object.fromEntries(S.doc.files[vals.file].clips.map(c => [c, c])) } },
        }
      : P.fields;
  return section(
    p,
    P.label,
    [
      fields(defs, vals, (k, d) => io(ids, `${p}.${k}`, d), {
        id: p,
        skip,
        opts: k => ({
          flat: ['water', 'grass', 'scatter'].includes(p) && k === 'size',
          extra:
            k === 'material'
              ? () => [{ label: 'New material', icon: 'plus', run: () => toMaterial(ids) }, '-']
              : k === 'play' && p === 'animator'
                ? () => [{ label: 'New animation', icon: 'plus', run: () => emit('newclip', ids[0]) }, '-']
                : undefined,
        }),
      }),
      extra,
    ],
    { icon: PART_ICON[p], tools },
  );
}
function toMaterial(ids) {
  const o = get(ids[0]),
    m = {};
  for (const k in LOOK) if (o.mesh?.[k] !== undefined) m[k] = o.mesh[k];
  ask('New material', 'Material', 'Name', 'Create').then(n => {
    if (!n) return;
    if (S.doc.materials[n]) return toast(`There already is a material called ${n}`);
    run(
      [
        { material: n, to: m },
        ...ids.map(id => ({ set: id, to: { 'mesh.material': n, ...Object.fromEntries(Object.keys(m).map(k => ['mesh.' + k, null])) } })),
      ],
      { label: 'New material' },
    );
  });
}
function script(n, ids, o) {
  const f = n + '.js',
    code = S.doc.scripts[f],
    r = code !== undefined && read(code, f),
    tools = h(
      'button.tb',
      {
        'aria-label': `${n} options`,
        onclick: e => {
          e.stopPropagation();
          menu(
            [
              { label: 'Edit script', icon: 'script', run: () => emit('code', f) },
              S.playing
                ? null
                : {
                    label: 'Reset',
                    icon: 'undo',
                    run: () =>
                      run(
                        ids.map(id => ({ set: id, to: Object.fromEntries((r.fields || []).map(q => [`scripts.${n}.${q.name}`, null])) })),
                        { label: 'Reset' },
                      ),
                  },
              S.playing
                ? null
                : {
                    label: 'Remove',
                    icon: 'trash',
                    run: () =>
                      run(
                        ids.map(id => ({ set: id, to: { [`scripts.${n}`]: null } })),
                        { label: 'Remove ' + n },
                      ),
                  },
            ],
            e.currentTarget,
            { end: true },
          );
        },
      },
      icon('more'),
    );
  if (!r) return section('s:' + n, n, h('p.none', { style: 'padding:0' }, `${f} is missing.`), { icon: 'script', tools });
  const defs = Object.fromEntries(r.fields.map(q => [q.name, q]));
  return section(
    's:' + n,
    label(n),
    [
      r.ok
        ? null
        : h(
            'button.warnbox',
            { style: 'margin:0 0 8px;text-align:left;width:100%', onclick: () => emit('code', f) },
            `Line ${r.errors[0].line}: ${r.errors[0].message}`,
          ),
      r.fields.length
        ? fields(defs, o.scripts[n], (k, d) => io(ids, `scripts.${n}.${k}`, d), {
            id: 's:' + n,
            opts: k => ({ slide: defs[k].min !== undefined }),
          })
        : h('button.mb', { onclick: () => emit('code', f) }, 'Edit script', icon('right', 14)),
    ],
    { icon: 'script', tools },
  );
}
export function addMenu(at, ids) {
  const l = ids.map(get),
    have = p => l.every(o => o[p]),
    sc = Object.keys(S.doc.scripts).filter(f => read(S.doc.scripts[f], f).kind === 'script'),
    put = to => {
      run(
        ids.map(id => ({ set: id, to })),
        { label: 'Add component' },
      );
    };
  menu(
    [
      ...GROUPS.flatMap(g => {
        const ps = Object.keys(PARTS).filter(p => PARTS[p].group === g && !have(p));
        return ps.length
          ? [
              { title: g },
              ...ps.map(p => ({ label: PARTS[p].label, about: PARTS[p].about, icon: PART_ICON[p], run: () => put({ [p]: start(p) }) })),
            ]
          : [];
      }),
      { title: 'Scripts' },
      ...sc
        .filter(f => !l.every(o => o.scripts?.[f.replace(/\.js$/, '')]))
        .map(f => ({
          label: f.replace(/\.js$/, ''),
          about: read(S.doc.scripts[f], f).about || undefined,
          icon: 'script',
          run: () => put({ scripts: { [f.replace(/\.js$/, '')]: {} } }),
        })),
      { label: 'New script', icon: 'plus', run: () => emit('newscript', ids) },
      { label: 'Ready-made scripts', icon: 'plus', run: () => emit('library', 'scripts') },
    ],
    at,
    { search: 'Search components', wide: true },
  );
}
const start = p => (p === 'light' ? {} : p === 'sound' ? { clip: 'coin' } : p === 'body' ? {} : {});

// ---------- the scene, the game, files ----------
const spaceIo = (k, d) => ({
  get: () => ({ v: spaceOf(S.doc, S.space).world[k] }),
  set: (v, key) => run([{ world: { [k]: v } }], { label: 'Change ' + d.label, key: key && key + k }),
  reset: () => run([{ world: { [k]: null } }], { label: 'Reset' }),
});
function scene() {
  if (isPrefabSpace(S.space))
    return [
      h('div.who', icon('prefab', 20), h('b', { style: 'font-size:18px;flex:1' }, nice(S.space))),
      h('p.none', 'You are inside a prefab. Every copy of it changes as you work here.'),
      h('div.pad', h('button.big', { onclick: () => open(S.doc.start) }, icon('left'), 'Back to the scene')),
    ];
  const w = spaceOf(S.doc, S.space).world,
    groups = new Map();
  for (const k in WORLD) {
    const g = WORLD[k].group || 'Sky';
    (groups.get(g) || groups.set(g, {}).get(g))[k] = WORLD[k];
  }
  const start2 = S.doc.start === S.space;
  return [
    h(
      'div.who',
      icon('scene', 20),
      h('b', { style: 'font-size:18px;flex:1;overflow:hidden;text-overflow:ellipsis' }, S.space),
      h('button.tb', { onclick: () => emit('settings', true) }, 'Game settings'),
    ),
    start2
      ? null
      : h(
          'div.pfb',
          h('span', 'The game does not start here'),
          h('button', { onclick: () => run([{ scene: S.space, start: true }], { label: 'Start here' }) }, 'Start here'),
        ),
    [...groups].map(([g, defs]) => section('w:' + g, g, fields(defs, w, spaceIo, { id: 'w:' + g }), {})),
  ];
}
function game() {
  const groups = new Map();
  for (const k in SETTINGS) {
    if (SETTINGS[k].hide) continue;
    const g = SETTINGS[k].group;
    (groups.get(g) || groups.set(g, {}).get(g))[k] = SETTINGS[k];
  }
  const nm = h('input.nm', {
    value: S.doc.name,
    'aria-label': 'Game name',
    onchange: () => run([{ project: nm.value }], { label: 'Rename game' }),
  });
  return [
    h('div.who', icon('gear', 20), nm, h('button.tb', { 'aria-label': 'Close', onclick: () => emit('settings', false) }, icon('close'))),
    [...groups].map(([g, defs]) =>
      section(
        'g:' + g,
        g,
        fields(
          defs,
          S.doc.settings,
          (k, d) => ({
            get: () => ({ v: S.doc.settings[k] }),
            set: (v, key) => run([{ settings: { [k]: v } }], { label: 'Change ' + d.label, key: key && key + k }),
          }),
          { id: 'g:' + g },
        ),
        {},
      ),
    ),
  ];
}
function asset() {
  const { kind, name } = S.asset,
    back = h(
      'button.tb',
      {
        'aria-label': 'Close',
        onclick: () => {
          S.asset = null;
          emit('asset');
        },
      },
      icon('close'),
    );
  if (kind === 'material') {
    const m = S.doc.materials[name];
    if (!m) {
      S.asset = null;
      return [];
    }
    const pic = h('img.ball', { alt: '' }),
      show = () =>
        thumb('material', name).then(u => {
          if (u) pic.src = u;
        });
    items.push({ refresh: show });
    show();
    const nm = h('input.nm', {
      value: name,
      'aria-label': 'Material name',
      onchange: () => {
        const v = nm.value.trim();
        if (v && run([{ rename: name, kind: 'material', to: v }], { label: 'Rename' })) {
          S.asset = { kind, name: v };
          emit('asset');
        } else nm.value = name;
      },
    });
    return [
      h('div.who', icon('material', 20), nm, back),
      h('div.pad', { style: 'padding-top:0' }, pic),
      section(
        'mat',
        'Look',
        fields(
          LOOK,
          m,
          (k, d) => ({
            get: () => ({ v: S.doc.materials[name]?.[k] }),
            set: (v, key) => run([{ material: name, to: { [k]: v } }], { label: 'Change ' + d.label, key: key && key + k }),
          }),
          { id: 'mat' },
        ),
      ),
    ];
  }
  const f = S.doc.files[name],
    out = [
      h(
        'div.who',
        icon({ model: 'model', image: 'image', sound: 'sound' }[f?.kind] || 'script', 20),
        h('b', { style: 'flex:1;overflow:hidden;text-overflow:ellipsis;font-size:16px' }, name),
        back,
      ),
    ];
  if (f) {
    const pic = h('img.ball', { alt: '', style: 'object-fit:contain' });
    if (f.kind !== 'sound' && f.kind !== 'font') {
      thumb(f.kind, name).then(u => {
        if (u) pic.src = u;
        else pic.remove();
      });
      out.push(h('div.pad', { style: 'padding-top:0' }, pic));
    }
    const rows = [
      ['Size', f.bytes > 1e6 ? (f.bytes / 1e6).toFixed(1) + ' MB' : Math.max(1, Math.round((f.bytes || 0) / 1e3)) + ' KB'],
      f.w ? ['Pixels', `${f.w} × ${f.h}`] : null,
      f.high ? ['Metres', [f.wide, f.high, f.deep].map(v => Math.round(v * 100) / 100).join(' × ')] : null,
      f.clips?.length ? ['Animations', f.clips.join(', ')] : null,
      f.time ? ['Length', f.time.toFixed(1) + ' s'] : null,
    ].filter(Boolean);
    out.push(
      h(
        'div.pad',
        rows.map(([a, b]) => h('div.f', h('span.l', a), h('span', b))),
      ),
      f.kind === 'sound' ? h('div.pad', h('button.big', { onclick: () => emit('hear', name) }, icon('play'), 'Listen')) : null,
    );
  }
  return out;
}
void commit;
void change;
void own;
void chooseRef;
void sure;
void select;
void view;
