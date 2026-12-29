// One control for each kind of value: numbers you can drag, sliders, colors, choices, and links to other things.
import { h, icon, float, menu, follow, drop, coarse, pref, iconOf, PART_ICON, fill } from './dom.js';
import { S, view, get, run } from './store.js';
import { hex, hsl, tidy, same } from '../core/doc.js';
import { SOUNDS } from '../core/schema.js';

// ---------- sums in number boxes: 2*3, 10/4, +5 ----------
export function calc(s, cur = 0) {
  s = String(s).trim().replace(/,/g, '.');
  if (!s) return null;
  const m = /^([+*/])=?\s*(.+)$/.exec(s);
  if ((m && m[1] !== '+') || (m && /^\+=/.test(s))) {
    const v = calc(m[2]);
    return v === null ? null : m[1] === '+' ? cur + v : m[1] === '*' ? cur * v : cur / v;
  }
  let i = 0;
  const sp = () => {
      while (s[i] === ' ') i++;
    },
    num = () => {
      sp();
      if (s[i] === '(') {
        i++;
        const v = sum();
        sp();
        if (s[i] === ')') i++;
        return v;
      }
      if (s[i] === '-') {
        i++;
        return -num();
      }
      if (s[i] === '+') {
        i++;
        return num();
      }
      const r = /^\d*\.?\d+(e-?\d+)?|^\d+\.?/i.exec(s.slice(i));
      if (!r) return NaN;
      i += r[0].length;
      return parseFloat(r[0]);
    },
    mul = () => {
      let v = num();
      for (;;) {
        sp();
        if (s[i] === '*') {
          i++;
          v *= num();
        } else if (s[i] === '/') {
          i++;
          v /= num();
        } else return v;
      }
    },
    sum = () => {
      let v = mul();
      for (;;) {
        sp();
        if (s[i] === '+') {
          i++;
          v += mul();
        } else if (s[i] === '-') {
          i++;
          v -= mul();
        } else return v;
      }
    };
  const v = sum();
  sp();
  return (i < s.length && !/^[a-z°/]+$/i.test(s.slice(i))) || !Number.isFinite(v) ? null : v;
}
const fmt = v => (v === null || v === undefined ? '' : String(Math.round(v * 1000) / 1000)),
  lim = (d, v) => {
    if (d.min !== undefined) v = Math.max(d.min, v);
    if (d.max !== undefined) v = Math.min(d.max, v);
    return d.whole ? Math.round(v) : tidy(v);
  };
const speed = (d, v) =>
  d.step
    ? d.step
    : d.min !== undefined && d.max !== undefined && d.max - d.min <= 400
      ? (d.max - d.min) / 260
      : d.unit === '°'
        ? 0.5
        : Math.max(Math.abs(v || 0) * 0.008, 0.01);
let n = 0;
const key = () => 'f' + ++n;

function number(d, get, set, o = {}) {
  // -> { el, box, refresh }
  const i = h('input.in', {
    inputmode: 'decimal',
    autocomplete: 'off',
    spellcheck: 'false',
    'aria-label': o.label,
    placeholder: d.d === null ? 'Auto' : undefined,
  });
  let was;
  const show = () => {
    const g = get(),
      v = g.v ?? (d.d === null ? null : d.d);
    was = v;
    if (document.activeElement !== i || i.dataset.quiet) i.value = g.mixed ? '' : fmt(v);
    i.placeholder = g.mixed ? (o.bare ? '–' : 'Mixed') : d.d === null ? 'Auto' : '';
    if (sl) {
      const k = ((v ?? d.min) - d.min) / (d.max - d.min);
      sl.value = v ?? d.min;
      sl.style.setProperty('--k', Math.max(0, Math.min(1, k)));
    }
  };
  const put = (v, k) => set(v === null ? null : lim(d, v), k),
    enter = () => {
      if (i.value.trim() === '' && !get().mixed) {
        if (d.d === null) put(null);
        else show();
        return;
      }
      const v = calc(i.value, was ?? 0);
      if (v === null) {
        show();
        return;
      }
      if (lim(d, v) !== was || get().mixed) put(v);
      else i.value = fmt(was);
    };
  i.addEventListener('change', enter);
  i.addEventListener('focus', () => {
    if (!coarse()) i.select();
    else setTimeout(() => i.select(), 30);
  });
  i.addEventListener('keydown', e => {
    if (e.key === 'Enter') {
      enter();
      i.blur();
    } else if (e.key === 'Escape') {
      i.value = fmt(was);
      i.blur();
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      const s =
        (d.whole ? 1 : d.unit === '°' ? 1 : Math.abs(was || 0) < 1 && (d.max ?? 9) <= 3 ? 0.01 : 0.1) *
        (e.shiftKey ? 10 : e.altKey ? 0.1 : 1);
      put((was || 0) + (e.key === 'ArrowUp' ? s : -s), 'arrow' + i.id_);
      i.dataset.quiet = 1;
      show();
      delete i.dataset.quiet;
    }
  });
  i.id_ = key();
  let sl = null;
  const range =
    d.min !== undefined &&
    d.max !== undefined &&
    (d.max - d.min <= 3 ||
      (o.slide && d.max - d.min <= 400) ||
      (d.t === 'num' && d.unit === '°' && d.max <= 180) ||
      (d.whole && d.max <= 12));
  if (range && !o.bare) {
    let k;
    sl = h('input.sl', {
      type: 'range',
      min: d.min,
      max: d.max,
      step: d.whole ? 1 : (d.max - d.min) / 400,
      'aria-label': o.label,
      onpointerdown: () => {
        k = key();
      },
      oninput: () => {
        sl.style.setProperty('--k', (sl.value - d.min) / (d.max - d.min));
        put(+sl.value, k || (k = key()));
      },
      onchange: () => {
        k = null;
      },
    });
  }
  const unit = d.unit && !o.bare ? h('div.unit', { data: { u: d.unit }, style: `--u:${d.unit.length}` }, i) : i;
  return {
    el: sl ? h('div.c', sl, unit) : unit,
    box: i,
    refresh: show,
    scrub: el =>
      follow(el, {
        slack: 3,
        begin() {
          el.k = key();
          el.v = was ?? d.min ?? 0;
        },
        move(dx, dy, e) {
          const s = speed(d, el.v) * (e.shiftKey ? 10 : e.altKey ? 0.1 : 1);
          let v = el.v + dx * s;
          if (S.snap && o.snap) v = Math.round(v / o.snap()) * o.snap();
          put(v, el.k);
        },
      }),
  };
}
const XYZ = ['X', 'Y', 'Z'];
function vector(d, get, set, o) {
  // three numbers in a row
  const n2 = d.n || 3,
    names = d.t === 'range' ? ['Min', 'Max'] : d.names || (n2 === 2 && o.flat ? ['X', 'Z'] : XYZ),
    wrap = h('div.v', { style: `--n:${n2}` }),
    parts = [];
  for (let k = 0; k < n2; k++) {
    const f = number(
        { ...d, t: 'num', d: d.d ? d.d[k] : null },
        () => {
          const g = get();
          return { v: g.v ? g.v[k] : undefined, mixed: g.mixedAt ? g.mixedAt[k] : g.mixed };
        },
        (v, key2) => {
          const g = get(),
            a = [...(g.v || d.d || Array(n2).fill(v ?? 0))];
          if (v === null) {
            set(null, key2);
            return;
          }
          a[k] = v;
          set(a, key2, k);
        },
        { bare: true, label: `${o.label} ${names[k]}`, snap: o.snap },
      ),
      s = h('span', names[k][0] === 'M' ? names[k] : names[k]);
    f.scrub(s);
    if (d.t === 'range') f.box.style.paddingLeft = '34px';
    wrap.append(h('label', s, f.box));
    parts.push(f);
  }
  return { el: wrap, refresh: () => parts.forEach(p => p.refresh()) };
}

// ---------- colors ----------
const toHsv = c => {
    const v = [1, 3, 5].map(i => parseInt(c.substr(i, 2), 16) / 255),
      M = Math.max(...v),
      m = Math.min(...v),
      d = M - m;
    let H = 0;
    if (d) H = M === v[0] ? ((v[1] - v[2]) / d + 6) % 6 : M === v[1] ? (v[2] - v[0]) / d + 2 : (v[0] - v[1]) / d + 4;
    return [H * 60, M ? d / M : 0, M, c.length > 7 ? parseInt(c.substr(7, 2), 16) / 255 : 1];
  },
  fromHsv = ([H, s, v, a]) => {
    const l = v * (1 - s / 2),
      q = l === 0 || l === 1 ? 0 : (v - l) / Math.min(l, 1 - l);
    return hsl(H, q, l, a);
  };
const SW = [
  '#ffffff',
  '#c9ccd1',
  '#7d8288',
  '#2b2e33',
  '#000000',
  '#ff5a36',
  '#ff9f2e',
  '#ffd23f',
  '#b98a52',
  '#6b4a2f',
  '#e8483f',
  '#ff7fa8',
  '#b45cff',
  '#5b6cff',
  '#2f9bff',
  '#29c4c0',
  '#35b45a',
  '#9ccf4a',
  '#5f7d3a',
  '#1f5f4a',
];
export function pickColor(at, start, set, o = {}) {
  let c = toHsv(hex(start) || '#ffffff');
  const k = key(),
    sq = h('div.sq', h('div.dot')),
    hue = h('div.bar2', { style: 'background:linear-gradient(90deg,#f00,#ff0,#0f0,#0ff,#00f,#f0f,#f00)' }, h('div.dot')),
    al = o.alpha ? h('div.bar2', h('div.dot')) : null,
    code = h('input.in', {
      'aria-label': 'Color code',
      spellcheck: 'false',
      autocomplete: 'off',
      onchange: () => {
        const v = hex(code.value);
        if (v) {
          c = toHsv(v);
          out();
        }
        draw();
      },
      onkeydown: e => {
        if (e.key === 'Enter') {
          e.preventDefault();
          code.blur();
        }
      },
    });
  const draw = () => {
      sq.style.background = `linear-gradient(0deg,#000,transparent),linear-gradient(90deg,#fff,hsl(${c[0]} 100% 50%))`;
      sq.firstChild.style.left = c[1] * 100 + '%';
      sq.firstChild.style.top = (1 - c[2]) * 100 + '%';
      hue.firstChild.style.left = c[0] / 3.6 + '%';
      if (al) {
        const s = fromHsv([c[0], c[1], c[2], 1]);
        al.style.background = `linear-gradient(90deg,transparent,${s}),repeating-conic-gradient(#888 0 25%,#ccc 0 50%) 0/10px 10px`;
        al.firstChild.style.left = c[3] * 100 + '%';
      }
      if (document.activeElement !== code) code.value = fromHsv(c);
    },
    out = () => {
      set(fromHsv(o.alpha ? c : [c[0], c[1], c[2], 1]), k);
      draw();
    };
  const track = (el, f) => {
    const go = e => {
      const r = el.getBoundingClientRect();
      f(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), Math.max(0, Math.min(1, (e.clientY - r.top) / r.height)));
      out();
    };
    el.addEventListener('pointerdown', e => {
      el.setPointerCapture(e.pointerId);
      go(e);
      el.onpointermove = go;
    });
    el.addEventListener('pointerup', () => {
      el.onpointermove = null;
    });
    el.addEventListener('pointercancel', () => {
      el.onpointermove = null;
    });
  };
  track(sq, (x, y) => {
    c[1] = x;
    c[2] = 1 - y;
  });
  track(hue, x => {
    c[0] = Math.min(359.9, x * 360);
  });
  if (al)
    track(al, x => {
      c[3] = x;
    });
  const recent = pref.get('colors', []),
    box = h(
      'div.pick',
      sq,
      hue,
      al,
      code,
      h(
        'div.sws',
        [...recent.slice(0, 10), ...SW].slice(0, 30).map(x =>
          h('button', {
            style: `background:${x}`,
            'aria-label': x,
            onclick: () => {
              c = toHsv(x);
              out();
            },
          }),
        ),
      ),
    );
  draw();
  float(box, at, {
    side: 'left',
    label: 'Color',
    stay: true,
    off: () => {
      const v = fromHsv([c[0], c[1], c[2], 1]);
      pref.set('colors', [v, ...recent.filter(x => x !== v && !SW.includes(x))].filter(x => !SW.includes(x)).slice(0, 10));
    },
  });
}
function colorField(d, get, set, o) {
  const i = h('i'),
    sw = h(
      'button.cw',
      { 'aria-label': 'Pick a color', onclick: () => pickColor(sw, get().v || d.d || '#ffffff', set, { alpha: d.alpha }) },
      i,
    ),
    t = h('input.in', {
      spellcheck: 'false',
      autocomplete: 'off',
      'aria-label': o.label,
      onchange: () => {
        if (!t.value.trim() && d.d === null) return set(null);
        const v = hex(t.value);
        if (v) set(v);
        else refresh();
      },
      onkeydown: e => {
        if (e.key === 'Enter') t.blur();
      },
    }),
    refresh = () => {
      const g = get(),
        v = g.v ?? d.d;
      sw.classList.toggle('no', !v);
      i.style.background = v || 'none';
      if (document.activeElement !== t) t.value = g.mixed ? '' : v || '';
      t.placeholder = g.mixed ? 'Mixed' : v ? '' : 'Auto';
    };
  return { el: h('div.c', sw, t), refresh };
}

// ---------- links to other things ----------
const LISTS = { material: 'materials', prefab: 'prefabs', script: 'scripts', animation: 'animations', scene: 'scenes' },
  KICON = {
    object: 'cube',
    material: 'material',
    prefab: 'prefab',
    script: 'script',
    animation: 'animation',
    scene: 'scene',
    model: 'model',
    image: 'image',
    sound: 'sound',
    hdr: 'image',
  };
export const choices = (to, d = {}) =>
  to === 'object'
    ? view().order.map(id => ({
        v: id,
        label: get(id).name,
        about: id !== get(id).name.toLowerCase() ? id : undefined,
        icon: iconOf(get(id)),
      }))
    : LISTS[to]
      ? Object.keys(S.doc[LISTS[to]]).map(v => ({ v, label: v.replace(/\.js$/, ''), icon: KICON[to] }))
      : [
          ...Object.keys(S.doc.files)
            .filter(f => S.doc.files[f].kind === to)
            .map(v => ({ v, label: v, icon: KICON[to] })),
          ...(to === 'sound' && d.effects !== false
            ? SOUNDS.map(v => ({ v, label: v[0].toUpperCase() + v.slice(1), icon: 'sound', words: 'built in effect' }))
            : []),
        ];
export function chooseRef(at, to, d, set, extra = []) {
  menu(
    [
      ...extra,
      { label: 'None', icon: 'close', run: () => set(d.d ? '' : null) },
      '-',
      ...choices(to, d).map(c => ({ ...c, run: () => set(c.v) })),
    ],
    at,
    { search: 'Search', end: true, wide: true },
  );
}
function refField(d, get, set, o) {
  const t = h('span'),
    ic = h('i'),
    b = h('button.rf', { 'aria-label': o.label, onclick: () => chooseRef(b, d.to, d, set, o.extra?.() || []) }, ic, t),
    refresh = () => {
      const g = get(),
        v = g.v ?? d.d,
        c = v && choices(d.to, d).find(x => x.v === v);
      b.classList.toggle('no', !v || g.mixed);
      b.classList.toggle('gone', !!v && !c);
      t.textContent = g.mixed ? 'Mixed' : v ? c?.label || v : d.empty || 'None';
      const n2 = c?.icon || KICON[d.to] || 'link';
      if (ic.n !== n2) {
        ic.n = n2;
        fill(ic, icon(n2, 16));
      }
    };
  drop(b, {
    takes: w => w.kind === d.to || (w.kind === 'object' && d.to === 'object'),
    over: () => b.classList.add('into'),
    out: () => b.classList.remove('into'),
    drop: w => {
      b.classList.remove('into');
      set(w.kind === 'object' ? w.ids[0] : w.name);
    },
  });
  return { el: b, refresh };
}
function listField(d, get, set, o) {
  const wrap = h('div.lst');
  let was;
  const refresh = () => {
    const v = get().v || [],
      s = JSON.stringify(v);
    if (s === was) return;
    was = s;
    fill(
      wrap,
      ...v.map((x, k) =>
        h(
          'div.c',
          d.to === 'number'
            ? h('input.in', {
                value: x,
                inputmode: 'numeric',
                'aria-label': `${o.label} ${k + 1}`,
                onchange: e => {
                  const q = [...v];
                  q[k] = +e.target.value || 0;
                  set(q);
                },
              })
            : d.to === 'text'
              ? h('input.in', {
                  value: x,
                  'aria-label': `${o.label} ${k + 1}`,
                  onchange: e => {
                    const q = [...v];
                    q[k] = e.target.value;
                    set(q);
                  },
                })
              : h(
                  'button.rf',
                  {
                    onclick: e =>
                      chooseRef(e.currentTarget, d.to, d, y => {
                        const q = [...v];
                        if (y === null) q.splice(k, 1);
                        else q[k] = y;
                        set(q);
                      }),
                  },
                  icon(KICON[d.to] || 'link', 16),
                  h('span', choices(d.to, d).find(c => c.v === x)?.label || x),
                ),
          h('button.tb', { 'aria-label': 'Remove', onclick: () => set(v.filter((_, j) => j !== k)) }, icon('close', 14)),
        ),
      ),
      h(
        'button.rf',
        {
          onclick: e =>
            d.to === 'number'
              ? set([...v, 0])
              : d.to === 'text'
                ? set([...v, 'text'])
                : chooseRef(e.currentTarget, d.to, d, y => y !== null && set([...v, y])),
        },
        icon('plus', 16),
        h('span', 'Add'),
      ),
    );
  };
  drop(wrap, {
    takes: w => w.kind === d.to,
    over: () => wrap.lastChild?.classList.add('into'),
    out: () => wrap.lastChild?.classList.remove('into'),
    drop: w => {
      wrap.lastChild?.classList.remove('into');
      set([...(get().v || []), ...(w.ids || [w.name])]);
    },
  });
  return { el: wrap, refresh };
}

// ---------- the right control for a setting ----------
// io: { get() -> { v, mixed }, set(v, key), mine() -> differs from the prefab, reset() }
export function field(d, io, o = {}) {
  const name = d.label || o.name || '',
    get2 = io.get,
    set = io.set,
    q = { label: name, ...o };
  let f,
    tall = false;
  switch (d.t) {
    case 'num':
      f = number(d, get2, set, { ...q, slide: o.slide });
      break;
    case 'vec':
    case 'range':
      f = vector(d, get2, set, q);
      break;
    case 'color':
      f = colorField(d, get2, set, q);
      break;
    case 'ref':
      f = refField(d, get2, set, q);
      break;
    case 'list':
      f = listField(d, get2, set, q);
      break;
    case 'bool': {
      const c = h('input.sw', { type: 'checkbox', role: 'switch', 'aria-label': name, onchange: () => set(c.checked) });
      f = {
        el: h('div.c', c),
        refresh: () => {
          const g = get2();
          c.checked = !!(g.v ?? d.d);
          c.indeterminate = !!g.mixed;
        },
      };
      break;
    }
    case 'pick': {
      const l = Array.isArray(d.of) ? d.of.map(v => [v, v[0].toUpperCase() + v.slice(1)]) : Object.entries(d.of),
        s = h(
          'select.in',
          { 'aria-label': name, onchange: () => set(s.value === '' ? null : s.value) },
          d.d === null ? h('option', { value: '' }, 'Auto') : null,
          l.map(([v, t]) => h('option', { value: v }, t)),
        );
      f = {
        el: s,
        refresh: () => {
          const g = get2();
          s.value = g.mixed ? '' : (g.v ?? d.d ?? '');
        },
      };
      break;
    }
    default:
      if (d.axes) {
        const bs = ['x', 'y', 'z'].map(a =>
          h(
            'button.tb',
            {
              'aria-pressed': 'false',
              'aria-label': 'Freeze ' + a.toUpperCase(),
              onclick: () => {
                const v = get2().v || '';
                set(v.includes(a) ? v.replace(a, '') : [...(v + a)].sort().join(''));
              },
            },
            a.toUpperCase(),
          ),
        );
        f = {
          el: h('div.c', bs),
          refresh: () => bs.forEach((b, i) => b.setAttribute('aria-pressed', (get2().v || '').includes('xyz'[i]))),
        };
      } else {
        tall = !!d.long;
        const t = h(d.long ? `textarea.in${d.code ? '.code' : ''}` : 'input.in', {
          'aria-label': name,
          spellcheck: d.code ? 'false' : 'true',
          rows: d.code ? 4 : 2,
          autocomplete: 'off',
          onchange: () => set(t.value),
          onkeydown: e => {
            if (e.key === 'Enter' && (!d.long || e.metaKey || e.ctrlKey)) t.blur();
          },
        });
        f = {
          el: t,
          refresh: () => {
            const g = get2();
            if (document.activeElement !== t) t.value = g.mixed ? '' : (g.v ?? d.d ?? '');
            t.placeholder = g.mixed ? 'Mixed' : o.hint || '';
          },
        };
      }
  }
  const l = h('span.l', { title: d.tip }, name),
    row = h(`div.f${tall ? '.tall' : ''}`, l, f.el);
  if (d.t === 'num') {
    l.classList.add('num');
    f.scrub(l);
  }
  if (d.tip) {
    l.addEventListener('click', () => {
      if (coarse()) float(h('p', { style: 'padding:6px 9px;max-width:240px;line-height:1.45' }, d.tip), l);
    });
  }
  if (io.reset)
    l.addEventListener('contextmenu', e => {
      e.preventDefault();
      menu([{ label: io.mine?.() ? 'Back to the prefab' : 'Reset', icon: 'undo', run: io.reset }], [e.clientX, e.clientY]);
    });
  const refresh = () => {
    f.refresh();
    row.classList.toggle('mine', !!io.mine?.());
  };
  refresh();
  return { el: row, refresh, def: d };
}
export { KICON, same, run, PART_ICON };
