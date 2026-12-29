// The Animation window: tracks and keys for one animation. While it is open the scene shows the moment under the line,
// and moving something makes a key there.
import { h, icon, menu, follow, ask, toast, pref, coarse, fill } from './dom.js';
import { S, on, emit, get, run, select, usePose, breakUndo, useRecorder, view } from './store.js';
import { setAt, getAt, freeName, viewOf, under, isObj, same, normal } from '../core/doc.js';
import { valueAt, EASES } from '../core/anim.js';
import { PARTS, BASE } from '../core/schema.js';
import { label } from '../core/script.js';
import { V, touchDirty } from './scene.js';

let root,
  head,
  body,
  ruler,
  names,
  lanes,
  name = null,
  owner = null,
  t = 0,
  px = 120,
  playing = false,
  last = 0,
  picked = [],
  record = false,
  shown = false,
  memo = { doc: null, t: -1, out: null };
const A = () => name && S.doc.animations[name],
  EL = {
    linear: 'Steady',
    inOut: 'Smooth',
    in: 'Slow start',
    out: 'Slow end',
    back: 'Overshoot',
    elastic: 'Springy',
    bounce: 'Bounce',
    hold: 'Jump',
  };
export function timeline(el) {
  root = el;
  el.append(
    (head = h('div.head')),
    (body = h('div.tl', h('div.corner'), (ruler = h('div.ruler')), (names = h('div.names')), (lanes = h('div.lanes')))),
  );
  body.firstChild.append(h('span', { style: 'color:var(--dim)' }, 'Tracks'));
  lanes.addEventListener('scroll', () => {
    names.scrollTop = lanes.scrollTop;
    ruler.scrollLeft = lanes.scrollLeft;
  });
  on('doc', () => {
    if (shown) draw();
  });
  on('sel', () => {
    if (shown) {
      adopt();
      draw();
    }
  });
  on('timeline', n => {
    emit('dock', 'timeline');
    pick(n);
  });
  on('newclip', id => create(id));
  on('playing', p => {
    if (p) stop();
  });
  const seek = e => {
    const r = ruler.getBoundingClientRect();
    go(Math.max(0, (e.clientX - r.left + ruler.scrollLeft - 10) / px));
  };
  ruler.addEventListener('pointerdown', e => {
    ruler.setPointerCapture(e.pointerId);
    stop();
    seek(e);
    ruler.onpointermove = seek;
  });
  ruler.addEventListener('pointerup', () => {
    ruler.onpointermove = null;
  });
  lanes.addEventListener(
    'wheel',
    e => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      zoom(Math.exp(-e.deltaY * 0.004));
    },
    { passive: false },
  );
  lanes.addEventListener('pointerdown', e => {
    if (e.target.closest('.key')) return;
    picked = [];
    draw();
  });
}
export function showTimeline(v) {
  shown = v;
  if (v) {
    adopt();
    if (!name) name = Object.keys(S.doc.animations)[0] || null;
    draw();
  } else {
    stop();
    record = false;
  }
  pose();
}
const zoom = k => {
  px = Math.max(20, Math.min(900, px * k));
  draw();
};
function adopt() {
  // which object plays this animation
  const v = view();
  for (let id = S.sel[S.sel.length - 1]; id !== undefined; id = v.up(id)) {
    const a = v.get(id)?.animator;
    if (a) {
      owner = id;
      if (a.play && S.doc.animations[a.play] && a.play !== name) {
        name = a.play;
        t = Math.min(t, A().length);
        picked = [];
      }
      return;
    }
  }
  if (owner && !v.get(owner)) owner = null;
  if (name && (!owner || v.get(owner)?.animator?.play !== name)) owner = v.order.find(id => v.get(id).animator?.play === name) || null;
}
function pick(n) {
  name = n && S.doc.animations[n] ? n : Object.keys(S.doc.animations)[0] || null;
  t = 0;
  picked = [];
  adopt();
  draw();
  pose();
}
export async function create(id) {
  id ||= S.sel[0];
  if (!id || !get(id)) return toast('Pick the object to animate first');
  const n = await ask(
    'New animation',
    freeName(x => S.doc.animations[x], `${get(id).name} move`),
    'Name',
    'Create',
  );
  if (!n) return;
  if (S.doc.animations[n]) return toast(`There already is an animation called ${n}`);
  run(
    [
      { animation: n, to: { length: 2, tracks: [{ path: 'at', keys: [[0, get(id).at || [0, 0, 0]]] }] } },
      { set: id, to: { animator: { play: n } } },
    ],
    { label: 'New animation' },
  );
  name = n;
  owner = id;
  t = 0;
  record = true;
  emit('dock', 'timeline');
  draw();
  pose();
  toast('Recording. Move the line, then move the object');
}

// ---------- showing a moment in the scene ----------
const target = (v, on2) => {
  if (!on2) return owner;
  let id = owner;
  for (const p of on2.split('/')) {
    id = v.childrenOf(id).find(k => v.get(k).name === p || v.get(k).own === p || k === p);
    if (!id) return null;
  }
  return id;
};
function pose() {
  memo.doc = null;
  const a = shown && !S.playing && owner && A();
  usePose(
    a
      ? doc => {
          if (memo.doc === doc && memo.t === t) return memo.out;
          let out = doc;
          const v = viewOf(doc, S.space);
          if (v.get(owner) && doc.animations[name])
            for (const k of doc.animations[name].tracks) {
              const id = target(v, k.on),
                x = id && valueAt(k.keys, t);
              if (x !== undefined && id) out = setAt(out, S.space, id, k.path, x);
            }
          memo = { doc, t, out };
          return out;
        }
      : null,
  );
  useRecorder(a ? catchSet : null);
  if (V.stage) {
    emit('pose');
    touchDirty();
  }
}
function go(v) {
  t = Math.max(0, Math.min(A()?.length ?? 2, v));
  const s = 0.05;
  if (!playing) t = (Math.round((t / s) * 5) / 5) * s;
  pose();
  lines();
}
function stop() {
  if (playing) {
    playing = false;
    drawHead();
  }
}
function play() {
  if (!A() || !owner) return toast('Pick an object that plays this animation');
  playing = !playing;
  if (playing && t >= A().length) t = 0;
  last = performance.now();
  drawHead();
  const step = now => {
    if (!playing || !shown) return;
    t += (now - last) / 1000;
    last = now;
    const L = A()?.length || 1;
    if (t > L) {
      if (A().loop === false) {
        t = L;
        playing = false;
        drawHead();
      } else t %= L;
    }
    pose();
    lines();
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

// changes made in the scene or the Inspector turn into keys here
const can = p => {
  const [a, b] = p.split('.');
  if (b === undefined) return ['at', 'turn', 'scale'].includes(a);
  const f = PARTS[a]?.fields[b];
  return !!f && ['num', 'vec', 'color', 'range'].includes(f.t);
};
function catchSet(ops) {
  const v = view(),
    a = A();
  if (!a || !owner) return ops;
  const mine = new Map([[owner, undefined]]);
  for (const id of under(v, owner)) {
    let p = [];
    for (let i = id; i !== owner; i = v.up(i)) p.unshift(v.get(i).name);
    mine.set(id, p.join('/'));
  }
  let tracks = null;
  const out = [];
  for (const c of ops) {
    if (!c.set || typeof c.set !== 'string' || !mine.has(c.set) || !isObj(c.to)) {
      out.push(c);
      continue;
    }
    const rest = {};
    for (const p in c.to) {
      const on2 = mine.get(c.set),
        i = (tracks || a.tracks).findIndex(k => k.path === p && (k.on || undefined) === on2);
      if (!can(p) || c.to[p] === null || (i < 0 && !record)) {
        rest[p] = c.to[p];
        continue;
      }
      tracks ||= a.tracks.map(k => ({ ...k, keys: [...k.keys] }));
      let k = tracks[i];
      if (!k) {
        k = { ...(on2 ? { on: on2 } : {}), path: p, keys: [] };
        if (t > 0.001) k.keys.push([0, getAt(viewOf(S.doc, S.space).get(c.set), p) ?? normal(p)]);
        tracks.push(k);
      }
      put(k, t, c.to[p]);
    }
    if (Object.keys(rest).length) out.push({ set: c.set, to: rest });
  }
  if (tracks) out.push({ animation: name, to: { tracks } });
  return out;
}
function put(k, at, v, ease) {
  at = Math.round(at * 1000) / 1000;
  const i = k.keys.findIndex(q => Math.abs(q[0] - at) < 0.012),
    e = ease || k.keys[i]?.[2];
  if (i >= 0) k.keys[i] = [k.keys[i][0], v, ...(e ? [e] : [])];
  else k.keys.push([at, v, ...(e ? [e] : [])]);
  k.keys.sort((a, b) => a[0] - b[0]);
}
const edit = (f, what, key) => {
  const tracks = A().tracks.map(k => ({ ...k, keys: k.keys.map(q => [...q]) }));
  const r = f(tracks);
  run([{ animation: name, to: { tracks: r || tracks } }], { label: what, key, raw: true });
};
const title = k =>
  (k.on ? k.on.split('/').pop() + ' ' : '') +
  (BASE[k.path]?.label ||
    (() => {
      const [a, b] = k.path.split('.');
      return PARTS[a]?.fields[b]?.label || label(b || a);
    })());

// ---------- drawing ----------
function drawHead() {
  const list = Object.keys(S.doc.animations),
    a = A();
  fill(
    head,
    h(
      'button.tb',
      {
        onclick: e =>
          menu(
            [
              ...list.map(n => ({
                label: n,
                icon: 'animation',
                on: n === name,
                run: () => {
                  pick(n);
                  if (owner) select([owner]);
                },
              })),
              list.length ? '-' : null,
              { label: 'New animation', icon: 'plus', run: () => create() },
              a
                ? {
                    label: 'Delete this one',
                    icon: 'trash',
                    run: () => {
                      run([{ animation: name, remove: true }], { label: 'Delete animation' });
                      pick(null);
                    },
                  }
                : null,
            ],
            e.currentTarget,
          ),
      },
      icon('animation'),
      a ? name : 'Animations',
      icon('down', 13),
    ),
    ...(a
      ? [
          h(
            'button.tb',
            { 'aria-label': playing ? 'Stop' : 'Play', title: playing ? 'Stop' : 'Play', onclick: play },
            icon(playing ? 'pause' : 'play'),
          ),
          h(
            'button.tb',
            {
              'aria-pressed': String(record),
              title: 'Record: everything you change becomes a key',
              onclick: () => {
                record = !record;
                if (record && !owner) {
                  record = false;
                  toast('Pick an object that plays this animation first');
                }
                drawHead();
              },
            },
            icon('rec'),
            'Record',
          ),
          h('button.tb', { title: 'Add a key for every track here', onclick: addKeys }, icon('key'), 'Key'),
          h('span.time', { style: 'padding:0 8px;color:var(--dim)' }),
          h('span', { style: 'flex:1' }),
          h(
            'label',
            { style: 'display:flex;align-items:center;gap:7px;color:var(--dim)' },
            'Length',
            h('input.in', {
              style: 'width:64px',
              value: a.length,
              inputmode: 'decimal',
              'aria-label': 'Length in seconds',
              onchange: e => {
                const v = parseFloat(e.target.value);
                if (v > 0) run([{ animation: name, to: { length: v } }], { label: 'Length', raw: true });
              },
            }),
          ),
          h(
            'button.tb',
            {
              'aria-pressed': String(a.loop !== false),
              title: 'Starts again at the end',
              onclick: () => run([{ animation: name, to: { loop: a.loop === false } }], { label: 'Loop', raw: true }),
            },
            icon('loop'),
            'Loop',
          ),
        ]
      : [
          h('p.none', { style: 'padding:0 10px' }, list.length ? '' : 'Pick an object, then make an animation for it.'),
          h('button.btn', { style: 'height:30px', onclick: () => create() }, 'New animation'),
        ]),
  );
  clock();
}
const clock = () => {
  const c = head.querySelector('.time');
  if (c) c.textContent = `${t.toFixed(2)} s`;
};
function draw() {
  if (!shown || !S.doc) return;
  if (name && !S.doc.animations[name]) {
    name = Object.keys(S.doc.animations)[0] || null;
    owner = null;
    adopt();
    pose();
  }
  drawHead();
  const a = A();
  body.hidden = !a;
  body.style.display = a ? '' : 'none';
  if (!a) return;
  const W = Math.max(lanes.clientWidth - 2, a.length * px + 60),
    step = px > 300 ? 0.1 : px > 120 ? 0.25 : px > 50 ? 0.5 : px > 24 ? 1 : 2;
  const inner = h('div', { style: `position:relative;width:${W}px;height:100%` });
  for (let s = 0; s <= a.length + 1e-6; s += step)
    inner.append(
      h(
        'span.tick',
        { style: `left:${10 + s * px}px` },
        Math.abs(s - Math.round(s)) < 1e-6 || step < 1 ? String(Math.round(s * 100) / 100) : '',
      ),
    );
  inner.append(h('i.now'));
  const sl = lanes.scrollLeft,
    st = lanes.scrollTop;
  fill(ruler, inner);
  fill(
    names,
    ...a.tracks.map((k, i) =>
      h(
        'div',
        h('span', { title: title(k) }, title(k)),
        h(
          'button.tb',
          {
            'aria-label': 'Remove this track',
            style: 'height:26px;min-width:26px;opacity:.6',
            onclick: () => edit(T => T.filter((_, j) => j !== i), 'Remove track'),
          },
          icon('close', 13),
        ),
      ),
    ),
    h('div', h('button.mb', { onclick: e => trackMenu(e.currentTarget) }, icon('plus', 14), 'Track')),
    h('div', { style: 'height:20px' }),
  );
  const box = h(
    'div',
    { style: `position:relative;width:${W}px;min-height:100%` },
    a.tracks.map((k, i) =>
      h(
        'div.lane',
        k.keys.map((q, j) => key(k, i, q, j)),
      ),
    ),
    h('i.now'),
  );
  fill(lanes, box);
  lanes.scrollLeft = sl;
  lanes.scrollTop = st;
  ruler.scrollLeft = sl;
  names.scrollTop = st;
  lines();
}
function key(k, i, q, j) {
  const on2 = picked.some(p => p[0] === i && p[1] === j),
    e = h('button.key', { 'aria-pressed': String(on2), 'aria-label': `${title(k)} at ${q[0]} seconds`, style: `left:${10 + q[0] * px}px` });
  let from = 0,
    id = '';
  e.addEventListener('click', ev => {
    ev.stopPropagation();
    const has = picked.some(p => p[0] === i && p[1] === j);
    if (ev.shiftKey || ev.metaKey) picked = has ? picked.filter(p => !(p[0] === i && p[1] === j)) : [...picked, [i, j]];
    else {
      picked = [[i, j]];
      if (has || coarse()) keyMenu(e, i, j);
    }
    go(q[0]);
    draw();
  });
  e.addEventListener('contextmenu', ev => {
    ev.preventDefault();
    picked = [[i, j]];
    draw();
    keyMenu([ev.clientX, ev.clientY], i, j);
  });
  follow(e, {
    slack: 3,
    begin() {
      from = q[0];
      id = 'key' + performance.now();
      breakUndo();
      stop();
    },
    move(dx) {
      let v = Math.max(0, Math.min(A().length, from + dx / px));
      if (S.snap) v = Math.round(v / 0.05) * 0.05;
      v = Math.round(v * 1000) / 1000;
      e.style.left = 10 + v * px + 'px';
      e.to = v;
      go(v);
    },
    end(ev, moved) {
      if (moved && e.to !== undefined)
        edit(
          T => {
            const K = T[i].keys,
              m = K[j];
            m[0] = e.to;
            T[i].keys = K.filter((x, y) => y === j || Math.abs(x[0] - e.to) > 0.012).sort((a, b) => a[0] - b[0]);
          },
          'Move key',
          id,
        );
    },
  });
  return e;
}
function keyMenu(at, i, j) {
  const k = A().tracks[i]?.keys[j];
  if (!k) return;
  menu(
    [
      { title: 'To the next key' },
      ...Object.keys(EASES).map(e => ({
        label: EL[e] || e,
        on: (k[2] || 'inOut') === e,
        run: () =>
          edit(T => {
            for (const [a, b] of picked.length ? picked : [[i, j]]) T[a].keys[b][2] = e;
          }, 'Easing'),
      })),
      '-',
      { label: 'Copy to the line', icon: 'copy', run: () => edit(T => put(T[i], t, k[1], k[2]), 'Copy key') },
      { label: 'Delete', icon: 'trash', key: 'Del', run: removeKeys },
    ],
    at,
  );
}
export function removeKeys() {
  if (!picked.length || !A()) return false;
  const p = picked;
  picked = [];
  edit(
    T => T.map((k, i) => ({ ...k, keys: k.keys.filter((_, j) => !p.some(q => q[0] === i && q[1] === j)) })).filter(k => k.keys.length),
    'Delete keys',
  );
  return true;
}
function addKeys() {
  if (!A()) return;
  edit(T => {
    for (const k of T) put(k, t, valueAt(k.keys, t));
  }, 'Add keys');
}
function trackMenu(at) {
  if (!owner) return toast('Pick an object that plays this animation first');
  const v = view(),
    ids = [owner, ...under(v, owner)],
    list = ids.flatMap(id => {
      const o = v.get(id),
        path = [];
      for (let i = id; i !== owner; i = v.up(i)) path.unshift(v.get(i).name);
      const on2 = path.join('/') || undefined,
        all = [
          'at',
          'turn',
          'scale',
          ...Object.keys(PARTS)
            .filter(p => o[p])
            .flatMap(p =>
              Object.keys(PARTS[p].fields)
                .map(f => `${p}.${f}`)
                .filter(can),
            ),
        ];
      return [
        { title: o.name },
        ...all
          .filter(p => !A().tracks.some(k => k.path === p && (k.on || undefined) === on2))
          .map(p => ({
            label: title({ path: p }),
            words: o.name,
            run: () =>
              edit(T => {
                T.push({ ...(on2 ? { on: on2 } : {}), path: p, keys: [[Math.round(t * 1000) / 1000, getAt(o, p) ?? normal(p) ?? 0]] });
              }, 'Add track'),
          })),
      ];
    });
  menu(list, at, { search: 'What should change?', wide: true });
}
const lines = () => {
  for (const n of root.querySelectorAll('.now')) n.style.left = 10 + t * px + 'px';
  clock();
};
export const togglePlay = () => shown && play();
void pref;
void same;
