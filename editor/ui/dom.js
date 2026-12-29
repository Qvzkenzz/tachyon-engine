// Small building blocks for the interface: elements, icons, menus, dialogs, dragging.
export const $ = s => document.querySelector(s);
export function h(tag, props, ...kids) {
  // h('button.go', { onclick }, 'Play')
  const [t, ...cls] = tag.split('.'),
    e = document.createElement(t || 'div');
  if (cls.length) e.className = cls.join(' ');
  if (props instanceof Node || typeof props === 'string' || Array.isArray(props)) {
    kids.unshift(props);
    props = null;
  }
  for (const k in props || {}) {
    const v = props[k];
    if (v === undefined || v === null || (v === false && !k.startsWith('aria'))) continue;
    if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v);
    else if (k === 'style' && typeof v === 'object') Object.assign(e.style, v);
    else if (k === 'data') Object.assign(e.dataset, v);
    else if (k in e && !/^(list|form|type|width|height|spellcheck)$/.test(k) && typeof v !== 'string') e[k] = v;
    else if (k === 'value' || k === 'className' || k === 'textContent' || k === 'hidden') e[k] = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(3)) if (c !== null && c !== undefined && c !== false) e.append(c);
  if (t === 'button' && !props?.type) e.type = 'button';
  return e;
}
export const fill = (e, ...kids) => {
  e.replaceChildren(...kids.flat(4).filter(k => k !== null && k !== undefined && k !== false));
  return e;
};
const P = {
  // drawn on a 20 by 20 grid
  play: '<path d="M6 3.6v12.8L16.6 10z" fill="currentColor" stroke-linejoin="round"/>',
  stop: '<rect x="4.6" y="4.6" width="10.8" height="10.8" rx="1.2" fill="currentColor"/>',
  pause: '<path d="M6.8 4.4v11.2M13.2 4.4v11.2" stroke-width="2.6"/>',
  step: '<path d="M5 4.4v11.2L13 10z" fill="currentColor"/><path d="M15.4 4.4v11.2" stroke-width="2"/>',
  hand: '<path d="M6.6 10.4V5.2a1.2 1.2 0 0 1 2.4 0V9m0-4.8a1.2 1.2 0 0 1 2.4 0V9m0-3.7a1.2 1.2 0 0 1 2.4 0v5.9c0 3.3-1.9 5.6-4.9 5.6-2.4 0-3.7-1.1-4.9-3.3l-1.5-2.7c-.8-1.5 1.1-2.5 2.1-1.3l2 2.3"/>',
  cursor: '<path d="M5 3.4l10.4 6-4.5 1.2-2.2 4.2z" fill="currentColor"/>',
  move: '<path d="M10 2.6v14.8M2.6 10h14.8M7.8 4.8L10 2.6l2.2 2.2M7.8 15.2l2.2 2.2 2.2-2.2M4.8 7.8L2.6 10l2.2 2.2M15.2 7.8l2.2 2.2-2.2 2.2"/>',
  turn: '<path d="M15.9 7.4A6.5 6.5 0 1 0 16.5 10"/><path d="M16.6 3.6v4.1h-4.1"/>',
  size: '<path d="M8.4 11.6L16 4M11.2 4H16v4.8"/><rect x="3.4" y="10" width="6.6" height="6.6" rx=".6"/>',
  plus: '<path d="M10 4v12M4 10h12"/>',
  minus: '<path d="M4 10h12"/>',
  search: '<circle cx="8.8" cy="8.8" r="5"/><path d="M12.6 12.6l4 4"/>',
  menu: '<path d="M3 6h14M3 10h14M3 14h14"/>',
  more: '<circle cx="4.4" cy="10" r="1.2" fill="currentColor" stroke="none"/><circle cx="10" cy="10" r="1.2" fill="currentColor" stroke="none"/><circle cx="15.6" cy="10" r="1.2" fill="currentColor" stroke="none"/>',
  down: '<path d="M5.4 7.8L10 12.4l4.6-4.6"/>',
  right: '<path d="M7.8 5.4l4.6 4.6-4.6 4.6"/>',
  left: '<path d="M12.2 5.4L7.6 10l4.6 4.6"/>',
  up: '<path d="M5.4 12.2L10 7.6l4.6 4.6"/>',
  close: '<path d="M5 5l10 10M15 5L5 15"/>',
  check: '<path d="M4 10.6l4 4 8-9"/>',
  undo: '<path d="M4 8h8.2a4 4 0 0 1 0 8H8"/><path d="M7.4 4.6L4 8l3.4 3.4"/>',
  redo: '<path d="M16 8H7.8a4 4 0 0 0 0 8H12"/><path d="M12.6 4.6L16 8l-3.4 3.4"/>',
  eye: '<path d="M2.4 10S5.2 5 10 5s7.6 5 7.6 5-2.8 5-7.6 5-7.6-5-7.6-5z"/><circle cx="10" cy="10" r="2"/>',
  noeye: '<path d="M3.4 8.4c1.4 2 3.7 3.4 6.6 3.4s5.2-1.4 6.6-3.4M10 11.8v2.5M5.4 10.700l-1.300 2M14.600 10.700l1.300 2"/>',
  lock: '<rect x="4.600" y="9" width="10.800" height="7.400" rx="1.200"/><path d="M7 9V6.600a3 3 0 0 1 6 0V9"/>',
  trash: '<path d="M4 5.800h12M8 5.800V4h4v1.800M5.600 5.800l.7 10.400h7.400l.7-10.400"/>',
  copy: '<rect x="7" y="7" width="9.400" height="9.400" rx="1.200"/><path d="M4.400 13H3.600V4.800A1.200 1.200 0 0 1 4.800 3.600H13v.8"/>',
  pin: '<circle cx="10" cy="10" r="6.400"/><circle cx="10" cy="10" r="1.800" fill="currentColor" stroke="none"/><path d="M10 1.800v3M10 15.200v3M1.800 10h3M15.200 10h3"/>',
  cube: '<path d="M10 2.800l6.300 3.600v7.200L10 17.200l-6.300-3.600V6.400z"/><path d="M3.700 6.400L10 10l6.300-3.600M10 10v7.200"/>',
  empty: '<path d="M10 4v12M4 10h12" stroke-dasharray="1.500 2"/>',
  sphere: '<circle cx="10" cy="10" r="6.800"/><path d="M3.200 10c0 1.500 3 2.700 6.800 2.700s6.800-1.200 6.800-2.700"/>',
  light: '<path d="M7.400 13.300a5 5 0 1 1 5.200 0v1.500H7.400zM8.200 17.200h3.600"/>',
  camera: '<rect x="2.800" y="6" width="10" height="8.400" rx="1.400"/><path d="M12.800 9.200l4.400-2.400v6.800l-4.400-2.400"/>',
  sound:
    '<path d="M3.400 7.800v4.400h2.800l3.800 3.200V4.600L6.200 7.800zM12.800 7.400a3.700 3.700 0 0 1 0 5.200M15 5.200a6.800 6.800 0 0 1 0 9.600"/>',
  mute: '<path d="M3.400 7.800v4.400h2.800l3.800 3.200V4.600L6.200 7.800zM13 8l4 4M17 8l-4 4"/>',
  particles:
    '<circle cx="6" cy="13" r="2.400"/><circle cx="13" cy="8" r="3"/><circle cx="6.600" cy="5.600" r="1.200"/><circle cx="14.600" cy="15.400" r="1.200"/>',
  terrain: '<path d="M2.400 15.600l5-8.600 3.600 5.600 2-2.800 4.600 5.800z"/>',
  water:
    '<path d="M2.600 8c1.900-1.800 3.700-1.800 5.500 0s3.600 1.800 5.400 0 2.800-1.400 3.900-.4M2.600 13c1.900-1.800 3.700-1.800 5.500 0s3.600 1.800 5.400 0 2.800-1.400 3.900-.4"/>',
  grass:
    '<path d="M10 16.600c0-5-1-8-3.400-11M10 16.600c0-4 1.200-7 4-9.200M6 16.600c0-3-.6-4.700-2.200-6.400M14.400 16.600c0-2 .6-3.600 1.800-4.800"/>',
  person: '<circle cx="10" cy="5.800" r="2.700"/><path d="M4.600 16.800c0-3.900 2-6 5.400-6s5.400 2.100 5.400 6"/>',
  model: '<path d="M10 2.800l6.300 3.600v7.200L10 17.200l-6.300-3.600V6.400z"/><circle cx="10" cy="10" r="2.400"/>',
  text: '<path d="M4.400 5.200h11.200M10 5.200v10.400M8 15.600h4"/>',
  image:
    '<rect x="3" y="4" width="14" height="12" rx="1.400"/><circle cx="7.200" cy="8" r="1.300"/><path d="M3.400 14.400l4.200-3.600 2.800 2.400 3-3 3.400 3.400"/>',
  ui: '<rect x="3" y="4" width="14" height="12" rx="1.400"/><rect x="6" y="9.600" width="8" height="3.600" rx="1"/>',
  script: '<path d="M7.200 6L3.200 10l4 4M12.800 6l4 4-4 4"/>',
  folder: '<path d="M2.800 15V5.400h5l1.600 2h7.800V15z"/>',
  material: '<circle cx="10" cy="10" r="6.800"/><path d="M6.600 8.400A4 4 0 0 1 9.400 6" />',
  prefab: '<path d="M10 2.800l6.300 3.600v7.200L10 17.200l-6.300-3.600V6.400z" fill="currentColor"/>',
  animation:
    '<path d="M3 14.800c4 0 4-9.600 7-9.600s3 9.600 7 9.600"/><circle cx="10" cy="5.200" r="1.400" fill="currentColor" stroke="none"/>',
  scene: '<path d="M3 7.200h14v8.600H3zM3 7.200l2-3.200h3L6.200 7.200M10 4l-1.800 3.200M10 4h3.200l-1.800 3.200M13.200 4H17v3.200"/>',
  body: '<path d="M10 3v9M6.600 8.800L10 12.200l3.400-3.400M3.600 16.200h12.800"/>',
  car: '<path d="M3.400 12.600V10l2-1 1.600-3.200h6L14.600 9l2 1v2.600zM3.400 12.600h13.200"/><circle cx="6.200" cy="13.600" r="1.600" fill="#000"/><circle cx="13.800" cy="13.600" r="1.600" fill="#000"/>',
  agent: '<path d="M4 15.600c0-4 3-3.600 3-6.600S4 6 4 4.400M4 15.600h.1"/><path d="M9 14.400h6.600M13 11.600l2.800 2.800L13 17.200"/>',
  trail: '<path d="M3 15.600C8 15.600 6.600 6 15.400 5"/><circle cx="15.800" cy="4.900" r="1.700" fill="currentColor" stroke="none"/>',
  mirror: '<rect x="5" y="2.800" width="10" height="14.400" rx="5"/><path d="M7.800 9.400l3.400-3.400M8.600 12.600L13 8.200"/>',
  scatter: '<path d="M4 13.400l2-4 2 4zM11.600 16.400l2-4 2 4zM9.400 8l1.700-3.400L12.800 8z"/>',
  player:
    '<rect x="2.800" y="6" width="14.400" height="8.600" rx="4.300"/><path d="M7 8.600v3.400M5.300 10.300h3.400"/><circle cx="13" cy="10.300" r="1.100" fill="currentColor" stroke="none"/>',
  animator:
    '<circle cx="5" cy="10" r="2.200"/><circle cx="15" cy="5.600" r="2.200"/><circle cx="15" cy="14.400" r="2.200"/><path d="M7 9l6-2.600M7 11l6 2.600"/>',
  magnet: '<path d="M4.600 4v6.200a5.400 5.400 0 0 0 10.800 0V4h-3.200v6.200a2.200 2.200 0 0 1-4.400 0V4zM4.600 7h3.200M12.200 7h3.200"/>',
  world:
    '<circle cx="10" cy="10" r="6.800"/><path d="M3.200 10h13.600M10 3.200c2.400 2.200 2.400 11.400 0 13.600M10 3.200c-2.400 2.200-2.400 11.400 0 13.600"/>',
  local: '<path d="M5 15V5M5 15h10M5 15l6.400-6.400M3.200 6.600L5 4.600l1.800 2M13.400 13.200l2 1.800-2 1.800"/>',
  two: '<rect x="4" y="4" width="12" height="12" rx="1"/><path d="M4 10h12M10 4v12"/>',
  warn: '<path d="M10 3.400l7 12.400H3z"/><path d="M10 8v3.800M10 13.600v.1"/>',
  error: '<circle cx="10" cy="10" r="6.800"/><path d="M10 6.400v4.400M10 13.400v.1"/>',
  info: '<circle cx="10" cy="10" r="6.800"/><path d="M10 9.200v4.400M10 6.500v.1"/>',
  rec: '<circle cx="10" cy="10" r="5" fill="currentColor" stroke="none"/>',
  loop: '<path d="M4 9.500V8.600a3 3 0 0 1 3-3h8M12.800 3.200L15.200 5.600l-2.400 2.400M16 10.500v.900a3 3 0 0 1-3 3H5M7.200 16.800L4.800 14.400l2.400-2.400"/>',
  save: '<path d="M4 3.600h9.600L16.400 6.400v10H4z"/><path d="M7 3.600v4h5.600v-4M6.800 16.400v-5.200h6.800v5.200"/>',
  ai: '<path d="M10 2.600c.6 4.400 2.400 6.400 7.200 7.400-4.800 1-6.600 3-7.200 7.400-.6-4.400-2.400-6.400-7.200-7.400 4.800-1 6.600-3 7.200-7.400z" fill="currentColor" stroke-width="1"/>',
  import: '<path d="M10 3v9.400M6.400 9l3.600 3.600L13.600 9M3.600 13.400v3h12.800v-3"/>',
  export: '<path d="M10 12.600V3.200M6.400 6.600L10 3l3.600 3.600M3.600 13.400v3h12.800v-3"/>',
  gear: '<circle cx="10" cy="10" r="2.500"/><path d="M10 2.800v2.400M10 14.800v2.400M2.800 10h2.400M14.800 10h2.400M4.900 4.900l1.700 1.700M13.400 13.400l1.700 1.700M4.900 15.100l1.700-1.700M13.400 6.600l1.700-1.700"/>',
  sun: '<circle cx="10" cy="10" r="3.200"/><path d="M10 2.600v2M10 15.400v2M2.600 10h2M15.400 10h2M4.800 4.800l1.400 1.400M13.800 13.800l1.400 1.400M4.800 15.200l1.400-1.400M13.800 6.200l1.400-1.400"/>',
  full: '<path d="M3.600 7.600v-4h4M16.400 7.600v-4h-4M3.600 12.400v4h4M16.400 12.400v4h-4"/>',
  link: '<path d="M8.400 11.600l3.200-3.200M9.200 6.200l1.600-1.600a3.200 3.200 0 0 1 4.600 4.600l-1.600 1.600M10.800 13.800l-1.600 1.600a3.200 3.200 0 0 1-4.600-4.600l1.600-1.600"/>',
  record: '<circle cx="10" cy="10" r="5" fill="currentColor"/>',
  key: '<path d="M10 4l6 6-6 6-6-6z" fill="currentColor"/>',
  brush: '<path d="M16.600 3.400L9 11M7.400 10.600c-2.600 0-3 2.200-3.200 3.600-.1.900-.8 1.500-1.600 1.700 1 .8 6.400 1.700 7-2.500"/>',
  home: '<path d="M3.400 9.200L10 3.600l6.600 5.600M5.200 8v8.400h9.600V8"/>',
  send: '<path d="M10 16.400V4M5 9l5-5 5 5"/>',
  hash: '<path d="M7.600 3.400l-1.200 13.200M13.600 3.400l-1.200 13.200M3.600 7.400h13.200M3.200 12.600h13.200"/>',
  layers: '<path d="M10 3.200l7 3.800-7 3.800L3 7zM3 10.600l7 3.800 7-3.800M3 13.600l7 3.800 7-3.800"/>',
  phone: '<rect x="5.600" y="2.600" width="8.800" height="14.800" rx="1.800"/><path d="M9 15h2"/>',
  clock: '<circle cx="10" cy="10" r="6.800"/><path d="M10 6v4.200l2.800 1.800"/>',
  flag: '<path d="M5 17V3.400h9.600L12.400 7l2.200 3.600H5"/>',
  sculpt: '<path d="M2.600 15.400c3.400 0 3.600-7 7.400-7s4 7 7.400 7"/><path d="M10 2.600v3.800M8.200 4.600L10 6.400l1.800-1.800"/>',
};
export const icon = (n, s = 18) => {
  const t = document.createElement('template');
  t.innerHTML = `<svg viewBox="0 0 20 20" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n] || P.cube}</svg>`;
  return t.content.firstChild;
};
export const iconPath = n => P[n];
export const PART_ICON = {
  mesh: 'cube',
  model: 'model',
  person: 'person',
  sprite: 'image',
  text: 'text',
  light: 'light',
  camera: 'camera',
  body: 'body',
  player: 'player',
  car: 'car',
  agent: 'agent',
  sound: 'sound',
  particles: 'particles',
  trail: 'trail',
  animator: 'animator',
  water: 'water',
  terrain: 'terrain',
  grass: 'grass',
  scatter: 'scatter',
  mirror: 'mirror',
  ui: 'ui',
  scripts: 'script',
};
export const iconOf = o => {
  if (o.prefab || o.inside) return 'prefab';
  for (const k of [
    'player',
    'car',
    'camera',
    'light',
    'person',
    'model',
    'terrain',
    'water',
    'grass',
    'scatter',
    'mirror',
    'ui',
    'sprite',
    'text',
    'mesh',
    'particles',
    'sound',
    'agent',
  ])
    if (o[k]) return PART_ICON[k];
  return o.scripts ? 'script' : 'empty';
};

export const coarse = () => matchMedia('(pointer: coarse)').matches;
export const mac = /Mac|iP(hone|ad|od)/.test(navigator.platform || navigator.userAgent);
export const keys = s =>
  mac
    ? s
        .replace(/Ctrl\+/g, '⌘')
        .replace(/Shift\+/g, '⇧')
        .replace(/Alt\+/g, '⌥')
    : s;

// ---------- floating things ----------
let open = null; // the menu or popover on screen
export function shut() {
  const o = open;
  open = null;
  if (o) {
    o.el.remove();
    o.off?.();
    o.from?.setAttribute?.('aria-expanded', 'false');
  }
}
addEventListener(
  'pointerdown',
  e => {
    if (open && !open.el.contains(e.target) && !open.from?.contains?.(e.target)) shut();
  },
  true,
);
addEventListener(
  'keydown',
  e => {
    if (e.key === 'Escape' && open) {
      e.stopPropagation();
      e.preventDefault();
      const f = open.from;
      shut();
      f?.focus?.();
    }
  },
  true,
);
addEventListener('resize', () => {
  if (open && !open.stay) shut();
});
export function float(content, at, o = {}) {
  // at: an element or [x, y]
  shut();
  const el = h('div.pop', { role: o.role || 'dialog', 'aria-label': o.label }, content);
  if (o.cls) el.classList.add(...o.cls.split(' '));
  document.body.append(el);
  const r = at instanceof Element ? at.getBoundingClientRect() : { left: at[0], right: at[0], top: at[1], bottom: at[1], width: 0 },
    place = () => {
      const w = el.offsetWidth,
        H = el.offsetHeight,
        W = innerWidth,
        V = innerHeight;
      let x = o.side === 'left' ? r.left - w - 8 : o.end ? r.right - w : r.left,
        y = o.side === 'left' ? r.top : r.bottom + 6;
      if (o.side === 'left' && x < 8) {
        x = Math.min(r.right + 8, W - w - 8);
      }
      if (y + H > V - 8) y = o.side === 'left' ? V - H - 8 : r.top - H - 6 > 8 ? r.top - H - 6 : V - H - 8;
      el.style.left = Math.max(8, Math.min(x, W - w - 8)) + 'px';
      el.style.top = Math.max(8, y) + 'px';
    };
  place();
  open = { el, from: at instanceof Element ? at : null, off: o.off, stay: o.stay };
  open.from?.setAttribute('aria-expanded', 'true');
  return { el, place, close: shut };
}
// items: [{ label, icon, key, run, off, on, sub }] or '-' for a line. A long list gets a search box
export function menu(items, at, o = {}) {
  const list = h('div.menu', { role: 'menu' });
  let rows = [];
  const draw = (all, q = '') => {
    rows = [];
    list.replaceChildren();
    let line = false;
    const want = q.trim().toLowerCase();
    for (const i of all) {
      if (!i) continue;
      if (i === '-') {
        line = list.childElementCount > 0;
        continue;
      }
      if (i.title) {
        if (!want) list.append(h('div.mt', i.title));
        continue;
      }
      if (want && !(i.label + ' ' + (i.about || '') + ' ' + (i.words || '')).toLowerCase().includes(want)) continue;
      if (line && !want) list.append(h('hr'));
      line = false;
      const b = h(
        'button',
        {
          role: i.on === undefined ? 'menuitem' : 'menuitemcheckbox',
          disabled: !!i.off,
          'aria-checked': i.on === undefined ? undefined : String(!!i.on),
          onclick: () => {
            if (i.sub) return draw([{ label: 'Back', icon: 'left', run: null, back: true }, '-', ...i.sub]);
            if (i.back) return draw(items);
            shut();
            i.run?.();
          },
        },
        i.icon !== undefined || i.on !== undefined
          ? h('i', i.on === undefined ? (i.icon ? icon(i.icon) : null) : i.on ? icon('check') : null)
          : null,
        h('span', i.label, i.about ? h('small', i.about) : null),
        i.key ? h('kbd', keys(i.key)) : i.sub ? icon('right', 14) : null,
      );
      if (i.drag) i.drag(b);
      rows.push(b);
      list.append(b);
    }
    if (!rows.length) list.append(h('p.none', 'Nothing found'));
  };
  const find = o.search
    ? h('input.find', {
        type: 'search',
        placeholder: o.search,
        'aria-label': o.search,
        oninput: () => {
          draw(flat(items), find.value);
          f.place();
        },
        onkeydown: e => {
          if (e.key === 'Enter') {
            e.preventDefault();
            rows.find(r => !r.disabled)?.click();
          }
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            rows[0]?.focus();
          }
        },
      })
    : null;
  draw(items);
  const f = float([find, list], at, { role: 'presentation', cls: o.wide ? 'wide' : '', ...o });
  list.addEventListener('keydown', e => {
    const i = rows.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      rows[(i + 1) % rows.length]?.focus();
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (i <= 0 && find) find.focus();
      else rows[(i - 1 + rows.length) % rows.length]?.focus();
    }
  });
  if (find && !coarse()) find.focus();
  else if (!coarse()) rows[0]?.focus({ preventScroll: true });
  return f;
}
const flat = l => l.flatMap(i => (i?.sub ? flat(i.sub) : [i]));

export function toast(text, act, run) {
  let box = $('#toasts');
  if (!box) document.body.append((box = h('div', { id: 'toasts', role: 'status', 'aria-live': 'polite' })));
  const t = h(
    'div.toast',
    h('span', text),
    act
      ? h(
          'button',
          {
            onclick: () => {
              t.remove();
              run();
            },
          },
          act,
        )
      : null,
  );
  box.append(t);
  while (box.childElementCount > 3) box.firstChild.remove();
  setTimeout(
    () => {
      t.classList.add('out');
      setTimeout(() => t.remove(), 200);
    },
    act ? 7000 : 2600,
  );
  return t;
}

// a question or a form in the middle of the screen. Gives a promise with what was chosen
export function dialog(title, body, buttons, o = {}) {
  return new Promise(done => {
    const d = h('dialog', { 'aria-label': title, class: o.cls }),
      end = v => {
        d.close();
        d.remove();
        done(v);
      };
    const form = h(
      'form',
      {
        method: 'dialog',
        onsubmit: e => {
          e.preventDefault();
          const b = buttons?.find(b => b.main);
          if (b && !go.disabled) press(b);
        },
      },
      h('header', h('h2', title), h('button.x', { 'aria-label': 'Close', onclick: () => end(null) }, icon('close'))),
      h('div.body', body),
    );
    let go = null;
    const press = async b => {
      const v = b.run ? await b.run(form, d) : (b.value ?? true);
      if (v !== false) end(v);
    };
    if (buttons?.length)
      form.append(
        h(
          'footer',
          buttons.map(b => {
            const e = h(b.main ? 'button.main' : 'button', { onclick: () => press(b) }, b.label);
            if (b.main) go = e;
            return e;
          }),
        ),
      );
    d.append(form);
    d.addEventListener('cancel', e => {
      e.preventDefault();
      end(null);
    });
    d.addEventListener('pointerdown', e => {
      if (e.target === d) end(null);
    });
    d.addEventListener('keydown', e => e.stopPropagation());
    document.body.append(d);
    d.showModal();
    d.end = end;
    o.ready?.(d);
    const f = form.querySelector('input:not([type=checkbox]),textarea');
    if (f && !coarse()) {
      f.focus();
      f.select?.();
    }
  });
}
export const ask = (title, value = '', label = 'Name', ok = 'Done') => {
  const i = h('input', { value, 'aria-label': label, spellcheck: 'false', autocapitalize: 'off' });
  return dialog(title, h('label.f1', h('span', label), i), [
    { label: 'Cancel', value: null },
    { label: ok, main: true, run: () => i.value.trim() || false },
  ]);
};
export const sure = (title, text, ok) =>
  dialog(title, h('p', text), [
    { label: 'Cancel', value: null },
    { label: ok, main: true, value: true },
  ]);

// follow a finger or the mouse from down to up. Works the same for touch
export function follow(el, f) {
  // f: { start(e), move(dx, dy, e), end(e, moved), hold }
  el.addEventListener('pointerdown', e => {
    if (e.button > 0 || (e.target.closest('input,select,textarea') && el !== e.target)) return;
    const x = e.clientX,
      y = e.clientY;
    let on = false;
    if (f.start?.(e) === false) return;
    const move = q => {
        if (q.pointerId !== e.pointerId) return;
        const dx = q.clientX - x,
          dy = q.clientY - y;
        if (!on && Math.hypot(dx, dy) < (f.slack ?? 4)) return;
        if (!on) {
          on = true;
          try {
            el.setPointerCapture(e.pointerId);
          } catch {
            /* it is gone */
          }
          f.begin?.(q);
        }
        f.move?.(dx, dy, q);
        q.preventDefault();
      },
      up = q => {
        if (q.pointerId !== e.pointerId) return;
        removeEventListener('pointermove', move);
        removeEventListener('pointerup', up);
        removeEventListener('pointercancel', up);
        f.end?.(q, on);
        if (on) {
          const stop = c => {
            c.stopPropagation();
            c.preventDefault();
          };
          addEventListener('click', stop, { capture: true, once: true });
          setTimeout(() => removeEventListener('click', stop, true), 0);
        }
      };
    addEventListener('pointermove', move, { passive: false });
    addEventListener('pointerup', up);
    addEventListener('pointercancel', up);
  });
}

// ---------- dragging things from one panel to another ----------
// source: carry(element, () => ({ kind, name, label })). target: drop(element, { over(what, x, y), out(), drop(what, x, y) })
const targets = new Set();
let load = null;
export const carried = () => load;
export function drop(el, t) {
  targets.add({ el, ...t });
}
export function carry(el, get, o = {}) {
  let timer = 0;
  el.addEventListener('pointerdown', e => {
    if (e.button > 0 || e.target.closest('input,.nodrag')) return;
    const x = e.clientX,
      y = e.clientY,
      touch = e.pointerType !== 'mouse';
    let on = false,
      ghost = null,
      at = null,
      armed = !touch;
    const stopScroll = q => {
      if (on) q.preventDefault();
    };
    const begin = q => {
        const w = get();
        if (!w) return finish(q, true);
        on = true;
        load = w;
        ghost = h('div.ghost', icon(w.icon || 'cube', 16), w.label || w.name);
        document.body.append(ghost);
        document.body.classList.add('dragging');
        shut();
        if (touch) navigator.vibrate?.(8);
      },
      move = q => {
        if (q.pointerId !== e.pointerId) return;
        const far = Math.hypot(q.clientX - x, q.clientY - y);
        if (!on) {
          if (!armed) {
            if (far > 9) finish(q, true);
            return;
          }
          if (far < 5) return;
          begin(q);
          if (!on) return;
        }
        ghost.style.transform = `translate(${q.clientX + 14}px,${q.clientY + (touch ? -44 : 10)}px)`;
        const under = document.elementFromPoint(q.clientX, q.clientY);
        let hit = null,
          deep = -1;
        for (const t of targets)
          if (t.el.isConnected && t.el.contains(under) && (!t.takes || t.takes(load))) {
            let d = 0;
            for (let p = t.el; p; p = p.parentElement) d++;
            if (d > deep) {
              deep = d;
              hit = t;
            }
          }
        if (at && at !== hit) at.out?.();
        at = hit;
        at?.over?.(load, q.clientX, q.clientY);
        ghost.classList.toggle('ok', !!hit);
      },
      finish = (q, off) => {
        clearTimeout(timer);
        removeEventListener('pointermove', move);
        removeEventListener('pointerup', up);
        removeEventListener('pointercancel', cancel);
        el.removeEventListener('touchmove', stopScroll);
        ghost?.remove();
        document.body.classList.remove('dragging');
        const w = load;
        load = null;
        if (!on) return;
        if (off) at?.out?.();
        else if (at) at.drop?.(w, q.clientX, q.clientY);
        const stop = c => {
          c.stopPropagation();
          c.preventDefault();
        };
        addEventListener('click', stop, { capture: true, once: true });
        setTimeout(() => removeEventListener('click', stop, true), 0);
      },
      up = q => {
        if (q.pointerId === e.pointerId) finish(q);
      },
      cancel = q => {
        if (q.pointerId === e.pointerId) finish(q, true);
      };
    el.addEventListener('touchmove', stopScroll, { passive: false });
    addEventListener('pointermove', move);
    addEventListener('pointerup', up);
    addEventListener('pointercancel', cancel);
    if (touch)
      timer = setTimeout(() => {
        armed = true;
        if (o.hold !== false) {
          begin(e);
          if (on) ghost.style.transform = `translate(${x + 14}px,${y - 44}px)`;
        }
      }, 320);
  });
}
// a menu on right click or a long press
export function context(el, make) {
  let t = 0,
    x = 0,
    y = 0;
  el.addEventListener('contextmenu', e => {
    e.preventDefault();
    const m = make(e);
    if (m) menu(m, [e.clientX, e.clientY]);
  });
  el.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse') return;
    x = e.clientX;
    y = e.clientY;
    clearTimeout(t);
  });
  void t;
  void x;
  void y;
}
export const pref = {
  get(k, d) {
    try {
      const v = localStorage.getItem('tachyon-editor:' + k);
      return v === null ? d : JSON.parse(v);
    } catch {
      return d;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem('tachyon-editor:' + k, JSON.stringify(v));
    } catch {
      /* storage is off */
    }
  },
};
export const safe = s => String(s ?? '');
export const debounce = (f, ms) => {
  let t;
  const g = (...a) => {
    clearTimeout(t);
    t = setTimeout(() => f(...a), ms);
  };
  g.now = (...a) => {
    clearTimeout(t);
    f(...a);
  };
  return g;
};
export const openLink = href => {
  const a = h('a', { href, target: '_blank', rel: 'noopener' });
  document.body.append(a);
  a.click();
  a.remove();
}; // window.open is blocked in some places, a link is not
