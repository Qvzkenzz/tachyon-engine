// Puts the editor together: the bar, the panels, the menus and the keys.
import { h, icon, $, menu, toast, ask, dialog, keys, mac, pref, follow, coarse, shut, iconOf, PART_ICON, fill, openLink } from './dom.js';
import {
  S,
  on,
  emit,
  view,
  get,
  main,
  tops,
  run,
  select,
  open,
  nice,
  set,
  undo,
  redo,
  history,
  versions,
  flush,
  store,
  useStore,
  web,
  blobOf,
  breakUndo,
  enter,
} from './store.js';
import { V, makeView, setMode, focus, lookFrom, flip, addThing, toFloor, held, touchDirty } from './scene.js';
import { hierarchy, rename, fold } from './hierarchy.js';
import { inspector } from './inspector.js';
import { assets, newScript, toPrefab, pickFiles, bring, showKind, useReady } from './assets.js';
import { consolePanel, consoleTools, counts, lastLine } from './console.js';
import { codePanel, show as showCode, close as closeCode, codeOpen } from './code.js';
import { timeline, showTimeline, removeKeys, togglePlay as playClip } from './timeline.js';
import { Play, tryOut } from './play.js';
import * as files from './files.js';
import * as templates from '../core/templates.js';
import { sculpt } from './brush.js';
import { openAi, closeAi, aiOpen, aiInto } from './ai.js';
import { linkBox, linked } from './link.js';
import { hub, closeHub, openGame, hubOpen, logo, keepPicture, games } from './hub.js';
import { account, canSignIn, signPage } from './account.js';
import { getApp } from './get.js';
import { exportBox, saveProject, openProject, versionBox, saveFile } from './files.js';
import { PARTS, SHAPES } from '../core/schema.js';
import { PROPS } from '../core/library.js';
import { isPrefabSpace, spaceOf, freeName } from '../core/doc.js';

const desk = window.desk || null,
  phone = () => innerWidth <= 760,
  tb = (ic, label, run2, o = {}) =>
    h(
      'button.tb',
      { title: o.key ? `${label} (${keys(o.key)})` : label, 'aria-label': label, onclick: e => run2(e.currentTarget), ...o.props },
      icon(ic),
      o.text,
    );
let sheetWas = '',
  app,
  bar,
  tree,
  viewEl,
  side,
  dock,
  pane,
  nav,
  strip,
  tab = pref.get('dock', 'assets'),
  dockOpen = pref.get('dockOpen', true);
const panes = {};

// ---------- menus ----------
const SHAPE_ICON = { sphere: 'sphere' },
  make = (spec, o) => () => addThing(typeof spec === 'function' ? spec() : spec, o),
  shapes = () =>
    Object.keys(SHAPES).map(s => ({
      label: SHAPES[s],
      icon: SHAPE_ICON[s] || 'cube',
      run: make({
        name: SHAPES[s],
        mesh: {
          ...(s === 'box' ? {} : { shape: s }),
          ...({
            plane: { size: [10, 1, 10] },
            card: { size: [1, 1, 1] },
            capsule: { size: [0.8, 1.8, 0.8] },
            stairs: { size: [2, 1.5, 3] },
            wedge: { size: [2, 1, 3] },
            pipe: { size: [1, 2, 1] },
            torus: { size: [1.6, 1.6, 0.4] },
          }[s] || {}),
        },
      }),
    }));
const effect = (n, p, o) => ({ label: n, icon: 'particles', run: make({ name: n, particles: p, ...o }) }),
  screen = (n, ui, ic = 'ui') => ({
    label: n,
    icon: ic,
    run: () => {
      addThing({ name: n, ui });
      if (!S.screen) setScreen(true);
    },
  });
export const addItems = () => {
  const flat = spaceOf(S.doc, S.space).world?.flat;
  return [
    { label: 'Empty', icon: 'empty', run: make({ name: 'Empty' }) },
    { label: 'Shape', icon: 'cube', sub: shapes() },
    {
      label: 'Light',
      icon: 'light',
      sub: [
        { label: 'Point light', icon: 'light', run: make({ name: 'Light', light: {} }, { lift: 2.5 }) },
        {
          label: 'Spotlight',
          icon: 'light',
          run: make({ name: 'Spotlight', turn: [90, 0, 0], light: { kind: 'spot', shadow: true, power: 120, radius: 20 } }, { lift: 5 }),
        },
      ],
    },
    {
      label: 'Player',
      icon: 'player',
      sub: [
        { label: 'Third person', icon: 'person', run: make({ name: 'Player', person: {}, player: {} }) },
        { label: 'First person', icon: 'player', run: make({ name: 'Player', person: {}, player: { view: 'first' } }) },
        { label: 'From above', icon: 'player', run: make({ name: 'Player', person: {}, player: { view: 'top' } }) },
        { label: 'From the side', icon: 'player', run: make({ name: 'Player', person: {}, player: { view: 'side' } }) },
        { label: 'Car', icon: 'car', run: () => useReady('Car') },
      ],
    },
    {
      label: 'Person',
      icon: 'person',
      run: make({ name: 'Person', person: { shirt: ['#3f8ee0', '#35b45a', '#b45cff', '#ff9f2e'][Math.floor(Math.random() * 4)] } }),
    },
    { label: 'Camera', icon: 'camera', run: make({ name: 'Camera', camera: {} }, { lift: 2 }) },
    {
      label: 'World',
      icon: 'terrain',
      sub: [
        { label: 'Terrain', icon: 'terrain', run: make({ name: 'Terrain', terrain: {} }, { at: { p: [0, 0, 0], floor: false } }) },
        { label: 'Water', icon: 'water', run: make({ name: 'Water', water: {} }, { at: { p: [0, 0, 0], floor: false } }) },
        { label: 'Grass', icon: 'grass', run: make({ name: 'Grass', grass: {} }) },
        {
          label: 'Scatter',
          icon: 'scatter',
          about: 'Hundreds of copies of a prefab',
          run: make({ name: 'Scatter', scatter: Object.keys(S.doc.prefabs)[0] ? { prefab: Object.keys(S.doc.prefabs)[0] } : {} }),
        },
        { label: 'Mirror', icon: 'mirror', run: make({ name: 'Mirror', mirror: {} }) },
        {
          label: 'Physics floor',
          icon: 'body',
          run: make(
            { name: 'Ground', at: [0, -0.5, 0], mesh: { size: [40, 1, 40], color: '#c9ccd1' }, body: 'fixed' },
            { at: { p: [0, -0.5, 0], floor: false } },
          ),
        },
      ],
    },
    {
      label: 'Effects',
      icon: 'particles',
      sub: [
        effect('Fire', 'fire'),
        effect('Smoke', 'smoke'),
        effect('Sparks', 'sparks'),
        effect('Magic', 'magic'),
        effect('Snow', 'snow', { at: [0, 6, 0] }),
        effect('Bubbles', 'bubbles'),
        effect('Stars', 'stars'),
      ],
    },
    { label: 'Sound', icon: 'sound', run: make({ name: 'Sound', sound: { clip: 'ring' } }) },
    { label: 'Text 3D', icon: 'text', run: make({ name: 'Text', text: { text: 'Hello' } }, { lift: 1 }) },
    {
      label: 'Screen UI',
      icon: 'ui',
      sub: [
        screen('Text', { text: 'Score {score}' }, 'text'),
        screen('Button', { kind: 'button', text: 'Play', spot: 'center' }),
        screen('Bar', { kind: 'bar', spot: 'top', width: 220, show: 'healthBar' }),
        screen('Image', { kind: 'image' }, 'image'),
        screen('Slider', { kind: 'slider', text: 'Volume', spot: 'center' }),
        screen('Toggle', { kind: 'toggle', text: 'Sound', spot: 'center' }),
        screen('Touch button', { kind: 'key', text: 'Jump', key: 'jump', spot: 'bottom right' }),
      ],
    },
    { label: 'Ready-made', icon: 'flag', sub: Object.keys(PROPS).map(n => ({ label: n, icon: 'prefab', run: () => useReady(n) })) },
    Object.keys(S.doc.prefabs).length
      ? {
          label: 'My prefabs',
          icon: 'prefab',
          sub: Object.keys(S.doc.prefabs).map(n => ({ label: n, icon: 'prefab', run: () => addThing({ prefab: n }) })),
        }
      : null,
    flat ? { label: 'Sprite', icon: 'image', run: make({ name: 'Sprite', sprite: {} }) } : null,
  ];
};
const addMenu = at => menu(addItems(), at, { search: 'What do you want to add?', wide: true, end: true });
const clip = { list: [], from: null },
  dup = () => {
    const t = tops();
    if (t.length)
      run(
        t.map(id => ({ copy: id, times: 1 })),
        { label: 'Duplicate', sel: 'added' },
      );
  },
  copy = () => {
    clip.list = tops();
    clip.space = S.space;
    clip.doc = S.doc;
    if (clip.list.length) toast(clip.list.length === 1 ? 'Copied' : `Copied ${clip.list.length} objects`);
  },
  paste = () => {
    if (!clip.list.length) return toast('Nothing to paste');
    if (clip.space === S.space && clip.list.every(get)) {
      run(
        clip.list.map(id => ({ copy: id, times: 1 })),
        { label: 'Paste', sel: 'added' },
      );
      return;
    }
    const specs = clip.list.map(id => specOf(clip.doc, clip.space, id)).filter(Boolean);
    run([{ add: specs }], { label: 'Paste', sel: 'added' });
  };
function specOf(doc, space, id) {
  const O = spaceOf(doc, space)?.objects,
    o = O?.[id];
  if (!o) return null;
  const { id: _, in: _i, order, prefab, kids, ...r } = o,
    inner = Object.values(O)
      .filter(x => x.in === id)
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
      .map(x => specOf(doc, space, x.id));
  return { ...r, ...(prefab ? { prefab } : {}), ...(inner.length ? { children: inner } : {}) };
}
const del = () => {
  if (removeKeys()) return;
  const t = tops().filter(id => !(isPrefabSpace(S.space) && spaceOf(S.doc, S.space).root === id));
  if (t.length) run([{ remove: t }], { label: t.length === 1 ? 'Delete ' + get(t[0]).name : `Delete ${t.length} objects` });
};
const group = async () => {
  const t = tops();
  if (!t.length) return;
  const v = view(),
    up = v.up(t[0]),
    r = run(
      [
        {
          add: {
            name: 'Group',
            id: undefined,
            at: [0, 1, 2].map(i => Math.round((t.reduce((s, id) => s + (get(id).at?.[i] || 0), 0) / t.length) * 100) / 100),
          },
          ...(up !== undefined ? { in: up } : {}),
        },
      ],
      { label: 'Group', key: 'group' },
    );
  if (r) run([{ move: t, in: r.added[0] }], { label: 'Group', key: 'group', sel: r.added });
};
const allOff = () => S.sel.every(id => get(id).on === false),
  objectMenu = (x, y) => {
    const n = S.sel.length,
      o = main(),
      pf = o?.prefab;
    return n
      ? [
          {
            label: 'Rename',
            icon: 'text',
            key: 'F2',
            off: n > 1,
            run: () => {
              showTree();
              requestAnimationFrame(() => rename());
            },
          },
          { label: 'Duplicate', icon: 'copy', key: 'Ctrl+D', run: dup },
          { label: 'Copy', key: 'Ctrl+C', icon: 'copy', run: copy },
          clip.list.length ? { label: 'Paste', key: 'Ctrl+V', icon: 'import', run: paste } : null,
          {
            label: allOff() ? 'Turn on' : 'Turn off',
            icon: allOff() ? 'eye' : 'noeye',
            run: () => run([{ set: S.sel, to: { on: allOff() } }], { label: 'Turn on or off' }),
          },
          '-',
          { label: 'Look at it', icon: 'pin', key: 'F', run: () => focus() },
          { label: 'Drop to the floor', icon: 'down', key: 'End', run: toFloor },
          { label: 'Group', icon: 'folder', key: 'Ctrl+G', run: group },
          o && !o.inside
            ? {
                label: 'Add inside',
                icon: 'plus',
                sub: addItems()
                  .filter(i => i && !i.sub)
                  .concat(shapes())
                  .map(i => ({
                    ...i,
                    run: () => {
                      const id = S.sel[0];
                      const was = S.doc;
                      i.run();
                      if (S.doc !== was && S.sel[0] !== id) run([{ move: S.sel, in: id }], { label: 'Add inside', key: 'inside' });
                    },
                  })),
              }
            : null,
          '-',
          pf ? { label: 'Open the prefab', icon: 'prefab', run: () => open('prefab:' + pf) } : null,
          pf
            ? { label: 'Unpack the prefab', icon: 'prefab', run: () => run([{ unpack: S.sel[0] }], { label: 'Unpack' }) }
            : n === 1 && !o.inside
              ? { label: 'Make a prefab', icon: 'prefab', run: () => toPrefab(S.sel[0]) }
              : null,
          o?.prefab || o?.inside
            ? { label: 'Undo changes on this copy', icon: 'undo', run: () => run([{ revert: S.sel[0] }], { label: 'Revert' }) }
            : null,
          '-',
          { label: 'Delete', icon: 'trash', key: 'Del', run: del },
        ]
      : [
          { label: 'Add', icon: 'plus', sub: addItems() },
          clip.list.length ? { label: 'Paste', icon: 'import', key: 'Ctrl+V', run: paste } : null,
          {
            label: 'Select everything',
            key: 'Ctrl+A',
            icon: 'layers',
            run: () => select(view().order.filter(id => view().up(id) === undefined)),
          },
          '-',
          { label: 'Show everything', icon: 'pin', key: 'F', run: () => focus([]) },
        ];
  };
const newScene = async () => {
  const n = await ask(
    'New scene',
    freeName(x => S.doc.scenes[x], 'Level 2'),
    'Name',
    'Create',
  );
  if (n)
    run([{ scene: n }, { add: { name: 'Ground', mesh: { size: [40, 1, 40], color: '#c9ccd1' }, body: 'fixed', at: [0, -0.5, 0] } }], {
      label: 'New scene',
      follow: true,
      sel: [],
    });
};
const sceneMenu = at =>
  menu(
    [
      ...Object.keys(S.doc.scenes).map(n => ({
        label: n,
        icon: 'scene',
        on: n === S.space,
        about: S.doc.start === n && Object.keys(S.doc.scenes).length > 1 ? 'The game starts here' : undefined,
        run: () => open(n),
      })),
      '-',
      { label: 'New scene', icon: 'plus', run: newScene },
      isPrefabSpace(S.space)
        ? null
        : {
            label: 'Rename this scene',
            icon: 'text',
            run: async () => {
              const v = await ask('Rename scene', S.space, 'Name', 'Rename');
              if (v) run([{ rename: S.space, kind: 'scene', to: v }], { label: 'Rename scene', follow: true });
            },
          },
      Object.keys(S.doc.scenes).length > 1 && !isPrefabSpace(S.space)
        ? {
            label: 'Delete this scene',
            icon: 'trash',
            run: () => run([{ scene: S.space, remove: true }], { label: 'Delete scene', follow: true }),
          }
        : null,
    ],
    at,
  );
const flipLook = () => {
  const w = document.documentElement.dataset.look !== 'white';
  document.documentElement.dataset.look = w ? 'white' : '';
  pref.set('white', w);
  desk?.look(w);
  $('meta[name=theme-color]')?.setAttribute('content', w ? '#ffffff' : '#000000');
  emit('look', w);
};
const mainMenu = at =>
  menu(
    [
      { label: 'All games', icon: 'home', run: hub },
      { label: 'Save', icon: 'save', key: 'Ctrl+S', about: S.saved ? 'Everything is saved as you work' : 'Saving', run: save },
      { label: 'Save as a file', icon: 'export', run: saveProject },
      { label: 'Earlier versions', icon: 'clock', run: versionBox },
      '-',
      { label: 'Export the game', icon: 'world', key: 'Ctrl+B', run: exportBox },
      { label: 'Import files', icon: 'import', run: pickFiles },
      { label: 'Game settings', icon: 'gear', run: () => emit('settings', true) },
      '-',
      { label: 'Connect an AI app', icon: 'link', run: linkBox },
      { label: 'Find anything', icon: 'search', key: 'Ctrl+K', run: palette },
      { label: 'Keys and gestures', icon: 'info', run: keyBox },
      {
        label: 'Read the guide',
        icon: 'script',
        run: () => openLink('https://github.com/Qvzkenzz/tachyon-engine/blob/main/docs/editor.md'),
      },
      '-',
      { label: document.documentElement.dataset.look === 'white' ? 'Black' : 'White', icon: 'sun', run: flipLook },
      install
        ? {
            label: 'Install as an app',
            icon: 'import',
            run: () => {
              install.prompt();
              install = null;
            },
          }
        : null,
      desk ? null : { label: 'Get the desktop app', icon: 'import', run: getApp },
    ],
    at,
    { wide: true },
  );
let install = null;
addEventListener('beforeinstallprompt', e => {
  e.preventDefault();
  install = e;
});
const save = async () => {
  breakUndo();
  await flush();
  await versions.add('Saved by hand');
  toast('Saved');
};

// ---------- finding anything ----------
const commands = () =>
  [
    ['Play or stop', 'play', () => Play.toggle(), 'Ctrl+P'],
    ['Undo', 'undo', undo, 'Ctrl+Z'],
    ['Redo', 'redo', redo, 'Ctrl+Shift+Z'],
    ['Duplicate', 'copy', dup, 'Ctrl+D'],
    ['Delete', 'trash', del, 'Del'],
    ['Group', 'folder', group, 'Ctrl+G'],
    ['Drop to the floor', 'down', toFloor, 'End'],
    ['Look at the selection', 'pin', () => focus(), 'F'],
    ['View from the top', 'camera', () => lookFrom('y')],
    ['View from the front', 'camera', () => lookFrom('z')],
    ['View from the right', 'camera', () => lookFrom('x')],
    ['Perspective on or off', 'camera', flip],
    ['Snapping on or off', 'magnet', () => set('snap', !S.snap, true)],
    ['Grid on or off', 'grid', () => set('grid', !S.grid, true)],
    ['New script', 'script', () => newScript()],
    ['New scene', 'scene', newScene],
    ['Import files', 'import', pickFiles],
    ['Export the game', 'world', exportBox, 'Ctrl+B'],
    ['Game settings', 'gear', () => emit('settings', true)],
    [
      'World and sky',
      'world',
      () => {
        emit('settings', false);
        select([]);
        showSide();
      },
    ],
    ['Ask the AI', 'ai', () => openAi(aiPlace()), 'Ctrl+J'],
    ['Connect an AI app', 'link', linkBox],
    ['All games', 'home', hub],
    ['Earlier versions', 'clock', versionBox],
    ['Animation', 'animation', () => dockTo('timeline')],
    ['Console', 'info', () => dockTo('console')],
    ['Black or white', 'sun', flipLook],
    ['Keys and gestures', 'info', keyBox],
  ].map(([label, ic, run2, key]) => ({ label, icon: ic, run: run2, key }));
function palette() {
  if (!S.doc) return;
  const v = view(),
    at = [innerWidth / 2 - 150, Math.max(60, innerHeight * 0.16)];
  menu(
    [
      { title: 'Do' },
      ...commands(),
      { title: 'Add' },
      ...addItems().flatMap(i =>
        i?.sub
          ? i.sub.map(s => ({ ...s, label: 'Add ' + s.label.toLowerCase(), words: i.label }))
          : i
            ? [{ ...i, label: 'Add ' + i.label.toLowerCase() }]
            : [],
      ),
      { title: 'Go to' },
      ...v.order.slice(0, 1500).map(id => ({
        label: get(id).name,
        about: id,
        icon: iconOf(get(id)),
        run: () => {
          select([id]);
          focus();
        },
      })),
      ...Object.keys(S.doc.scripts).map(f => ({ label: f, icon: 'script', run: () => showCode(f) })),
      ...Object.keys(S.doc.prefabs).map(p => ({ label: p, about: 'Prefab', icon: 'prefab', run: () => open('prefab:' + p) })),
      ...Object.keys(S.doc.scenes).map(p => ({ label: p, about: 'Scene', icon: 'scene', run: () => open(p) })),
    ],
    at,
    { search: 'Find or do anything', wide: true, cls: 'palette' },
  );
}
const KEYS = [
    ['Play, stop', 'Ctrl+P'],
    ['Move, turn, size, hand', 'W, E, R, Q'],
    ['Look at the selection', 'F'],
    ['Fly', 'Right button + W A S D'],
    ['Look round', 'Alt + drag'],
    ['Pan', 'Middle button'],
    ['Duplicate', 'Ctrl+D, or Alt while dragging'],
    ['Pick several', 'Shift + click, or drag a box'],
    ['Snap or not', 'Hold Ctrl while dragging'],
    ['Drop to the floor', 'End'],
    ['Find anything', 'Ctrl+K'],
    ['Ask the AI', 'Ctrl+J'],
    ['Undo, redo', 'Ctrl+Z, Ctrl+Shift+Z'],
    ['Group', 'Ctrl+G'],
    ['Save', 'Ctrl+S'],
  ],
  TOUCH = [
    ['Look round', 'One finger'],
    ['Move the view, zoom, turn it', 'Two fingers'],
    ['Pick', 'Tap'],
    ['Look at something', 'Double tap'],
    ['Move what is picked', 'Drag it, or drag the arrows'],
    ['More', 'Press and hold'],
    ['Change a number', 'Slide on its name'],
  ];
const keyBox = () => {
  const t = l =>
    h(
      'div',
      { style: 'display:grid;grid-template-columns:1fr auto;gap:7px 20px' },
      l.flatMap(([a, b]) => [h('span', a), h('b', { style: 'text-align:right' }, keys(b))]),
    );
  return dialog(
    'Keys and gestures',
    h('div', { style: 'display:grid;gap:18px' }, ...(coarse() ? [t(TOUCH), t(KEYS)] : [t(KEYS), t(TOUCH)])),
    null,
  );
};

// ---------- the bar ----------
function drawBar() {
  if (!S.doc) return;
  const [u, r] = history().can,
    pf = isPrefabSpace(S.space),
    many = Object.keys(S.doc.scenes).length > 1 || pf;
  fill(
    bar,
    h('button.tb', { 'aria-label': 'Menu', title: 'Menu', onclick: e => mainMenu(e.currentTarget) }, logo(20)),
    h(
      'button.tb.name',
      {
        title: 'Rename the game',
        onclick: async () => {
          const v = await ask('Name of the game', S.doc.name, 'Name', 'Rename');
          if (v) run([{ project: v }], { label: 'Rename game' });
        },
      },
      S.doc.name,
    ),
    h(
      'button.tb.sc',
      { class: 'tb sc' + (many ? '' : ' wide'), title: 'Scenes', onclick: e => sceneMenu(e.currentTarget) },
      pf ? icon('prefab', 16) : icon('right', 15),
      nice(S.space),
      icon('down', 13),
    ),
    pf ? h('button.tb', { onclick: () => open(S.doc.start) }, 'Done') : null,
    h(
      'div.mid',
      S.playing ? tb('step', 'One step', () => Play.step(), { props: { class: 'tb wide' } }) : null,
      h(
        'button',
        {
          id: 'play',
          class: S.playing ? 'live' : '',
          'aria-label': S.playing ? 'Stop' : 'Play',
          title: `${S.playing ? 'Stop' : 'Play'} (${keys('Ctrl+P')})`,
          style: 'display:grid;place-items:center',
          onclick: () => Play.toggle(),
        },
        icon(S.playing ? 'stop' : 'play', 19),
      ),
      S.playing ? tb('pause', 'Pause', () => Play.pause(), { props: { 'aria-pressed': String(S.paused) } }) : null,
      S.playing
        ? tb('camera', 'Look round freely', () => Play.look(!Play.free), { props: { 'aria-pressed': String(Play.free), class: 'tb wide' } })
        : null,
      S.playing ? tb(pref.get('mute', false) ? 'mute' : 'sound', 'Sound', () => Play.mute(), { props: { class: 'tb wide' } }) : null,
      S.playing
        ? h(
            'button.tb.wide',
            {
              title: 'Try another screen size',
              onclick: e =>
                menu(
                  Object.keys(Play.SIZES).map(n => ({
                    label: n,
                    on: n === Play.size,
                    run: () => {
                      Play.resize(n);
                      drawBar();
                    },
                  })),
                  e.currentTarget,
                ),
            },
            icon('phone'),
            Play.size === 'Fill the view' ? '' : Play.size,
          )
        : null,
    ),
    h(
      'div.end',
      linked() ? h('button.tb.wide', { title: 'An AI app can edit this game', onclick: linkBox }, icon('link')) : null,
      tb('undo', 'Undo', undo, { key: 'Ctrl+Z', props: { disabled: !u } }),
      tb('redo', 'Redo', redo, { key: 'Ctrl+Shift+Z', props: { disabled: !r, class: 'tb wide' } }),
      tb('ai', 'AI', () => (aiOpen() ? closeAi() : openAi(aiPlace())), {
        key: 'Ctrl+J',
        text: phone() ? '' : 'AI',
        props: { 'aria-pressed': String(aiOpen()) },
      }),
      h('button.tb.wide', { onclick: exportBox, title: `Export (${keys('Ctrl+B')})` }, icon('export'), innerWidth > 1100 ? 'Export' : ''),
    ),
  );
}
function drawStrip() {
  if (!strip) return;
  strip.hidden = S.playing || codeOpen();
  const T = (t, ic, n, k) => tb(ic, n, () => set('tool', t), { key: k, props: { 'aria-pressed': String(S.tool === t) } });
  fill(
    strip,
    T('hand', 'hand', 'Hand', 'Q'),
    T('move', 'move', 'Move', 'W'),
    T('turn', 'turn', 'Turn', 'E'),
    T('size', 'size', 'Size', 'R'),
    h('hr'),
    tb('magnet', 'Snap', at => set('snap', !S.snap, true), {
      props: {
        'aria-pressed': String(S.snap),
        oncontextmenu: e => {
          e.preventDefault();
          snapMenu(e.currentTarget);
        },
      },
    }),
    tb('more', 'View options', viewMenu),
  );
}
const snapMenu = at =>
  menu(
    [
      { title: 'Snap moving to' },
      ...[0.05, 0.1, 0.25, 0.5, 1].map(v => ({
        label: v + ' m',
        on: S.steps.move === v,
        run: () => set('steps', { ...S.steps, move: v, size: v }, true),
      })),
      { title: 'Snap turning to' },
      ...[5, 15, 45, 90].map(v => ({ label: v + '°', on: S.steps.turn === v, run: () => set('steps', { ...S.steps, turn: v }, true) })),
    ],
    at,
  );
const setScreen = v => {
    S.screen = v;
    V.stage.showScreen(v);
    touchDirty();
  },
  viewMenu = at =>
    menu(
      [
        { label: 'Snap', icon: 'magnet', on: S.snap, run: () => set('snap', !S.snap, true) },
        {
          label: 'Snap size',
          icon: 'magnet',
          sub: [
            { title: 'Moving' },
            ...[0.05, 0.1, 0.25, 0.5, 1].map(v => ({
              label: v + ' m',
              on: S.steps.move === v,
              run: () => set('steps', { ...S.steps, move: v, size: v }, true),
            })),
            { title: 'Turning' },
            ...[5, 15, 45, 90].map(v => ({
              label: v + '°',
              on: S.steps.turn === v,
              run: () => set('steps', { ...S.steps, turn: v }, true),
            })),
          ],
        },
        { label: 'Arrows turn with the object', icon: 'local', on: S.local, run: () => set('local', !S.local, true) },
        '-',
        { label: 'Grid', icon: 'grid', on: S.grid, run: () => set('grid', !S.grid, true) },
        { label: 'Icons', icon: 'light', on: S.icons, run: () => set('icons', !S.icons, true) },
        { label: 'Screen UI', icon: 'ui', on: !!S.screen, run: () => setScreen(!S.screen) },
        { label: 'No perspective', icon: 'camera', on: V.cam.flat, run: flip },
        '-',
        { label: 'From the top', icon: 'down', run: () => lookFrom('y') },
        { label: 'From the front', icon: 'camera', run: () => lookFrom('z') },
        { label: 'From the right', icon: 'camera', run: () => lookFrom('x') },
        { label: 'Show everything', icon: 'pin', run: () => focus([]) },
      ],
      at,
    );

// ---------- panels ----------
const aiPlace = () => (phone() || pref.get('noright', false) ? viewEl : side); // the chat sits under the inspector when there is room
const layout = () => {
  app.classList.toggle('noleft', pref.get('noleft', false));
  app.classList.toggle('noright', pref.get('noright', false));
  const L = pref.get('left', 0),
    R = pref.get('right', 0),
    D = pref.get('dockH', 0);
  if (L) app.style.setProperty('--left', L + 'px');
  if (R) app.style.setProperty('--right', R + 'px');
  if (D) app.style.setProperty('--dock', D + 'px');
  if (aiOpen()) aiInto(aiPlace());
};
const sheet = n => {
    app.dataset.sheet = app.dataset.sheet === n ? '' : n;
    drawDock();
  },
  showTree = () => {
    if (phone()) {
      app.dataset.sheet = 'tree';
      drawDock();
    } else if (pref.get('noleft', false)) {
      pref.set('noleft', false);
      layout();
    }
  },
  showSide = () => {
    if (phone()) {
      app.dataset.sheet = 'side';
      drawDock();
    } else if (pref.get('noright', false)) {
      pref.set('noright', false);
      layout();
    }
  };
function dockTo(n, toggle) {
  if (phone()) {
    if (toggle && app.dataset.sheet === 'dock' && tab === n) app.dataset.sheet = '';
    else app.dataset.sheet = 'dock';
    dockOpen = true;
  } else dockOpen = toggle && tab === n ? !dockOpen : true;
  tab = n;
  pref.set('dock', n);
  pref.set('dockOpen', dockOpen);
  drawDock();
}
function drawDock() {
  const c = counts(),
    last = lastLine(),
    T = (k, n, ic) =>
      h(
        'button.tb',
        {
          role: 'tab',
          'aria-selected': String(dockOpen && tab === k && (!phone() || app.dataset.sheet === 'dock')),
          onclick: () => dockTo(k, true),
        },
        phone() ? icon(ic, 19) : null,
        n,
        k === 'console' && c.error ? h('b', String(c.error)) : null,
      ),
    P = (k, n, ic) => h('button.tb.phone', { 'aria-selected': String(app.dataset.sheet === k), onclick: () => sheet(k) }, icon(ic, 19), n);
  fill(
    nav,
    P('tree', 'Objects', 'layers'),
    P('side', 'Inspector', 'gear'),
    T('assets', 'Assets', 'folder'),
    T('console', 'Console', 'info'),
    T('timeline', phone() ? 'Animate' : 'Animation', 'animation'),
    dockOpen && tab === 'console' && !phone()
      ? h('span', { style: 'flex:1' })
      : h(
          'button.last',
          { class: 'last' + (last?.kind === 'error' ? ' bad' : ''), onclick: () => dockTo('console') },
          last ? [icon({ error: 'error', warn: 'warn' }[last.kind] || 'info', 15), h('span', last.text.split('\n')[0])] : null,
        ),
    ...(dockOpen && tab === 'console' && !phone() ? consoleTools() : []),
    phone()
      ? null
      : h(
          'button.tb',
          {
            'aria-label': dockOpen ? 'Close the panel' : 'Open the panel',
            title: dockOpen ? 'Close the panel' : 'Open the panel',
            onclick: () => {
              dockOpen = !dockOpen;
              pref.set('dockOpen', dockOpen);
              drawDock();
            },
          },
          icon(dockOpen ? 'down' : 'up', 16),
        ),
  );
  const shown = phone() ? app.dataset.sheet === 'dock' : dockOpen;
  pane.hidden = !shown;
  pane.style.display = shown ? '' : 'none';
  for (const k in panes) {
    panes[k].hidden = k !== tab;
    panes[k].style.display = k === tab ? '' : 'none';
  }
  showTimeline(shown && tab === 'timeline');
}
const grip = (host, cls, key, dir, min, max) => {
  const g = h('div', { class: 'grip ' + cls, 'aria-hidden': 'true' });
  host.append(g);
  let w = 0;
  follow(g, {
    slack: 0,
    start(e) {
      w = dir === 'y' ? pane.offsetHeight : host.offsetWidth;
      e.preventDefault();
    },
    move(dx, dy) {
      const v = Math.max(min, Math.min(max(), dir === 'y' ? w - dy : dir === 'l' ? w + dx : w - dx));
      app.style.setProperty(key === 'dockH' ? '--dock' : '--' + key, v + 'px');
      pref.set(key, Math.round(v));
      if (key === 'dockH' && !dockOpen) {
        dockOpen = true;
        drawDock();
      }
    },
  });
  g.addEventListener('dblclick', () => {
    app.style.removeProperty(key === 'dockH' ? '--dock' : '--' + key);
    pref.set(key, 0);
  });
};

// ---------- what plays on top of the scene ----------
let stats = null,
  graph = [];
const showStats = d => {
  if (!d || !pref.get('stats', false)) {
    stats?.remove();
    stats = null;
    if (!d) graph = [];
    return;
  }
  graph.push(d.fps);
  if (graph.length > 60) graph.shift();
  if (!stats) viewEl.append((stats = h('div.stats')));
  const m = Math.max(60, ...graph);
  stats.innerHTML = '';
  stats.append(
    h('b', String(d.fps)),
    ' frames a second',
    h('div', `${d.ms} ms a frame, ${d.things} things, ${d.draws} draws`),
    h('div', `${d.w} × ${d.h}, ${d.backend === 'webgpu' ? 'WebGPU' : 'WebGL 2'}`),
  );
  const t = document.createElement('template');
  t.innerHTML = `<svg viewBox="0 0 60 20" preserveAspectRatio="none"><polyline fill="none" stroke="currentColor" stroke-width="1.5" vector-effect="non-scaling-stroke" points="${graph.map((v, i) => `${i},${20 - (v / m) * 19}`).join(' ')}"/></svg>`;
  stats.append(t.content);
};
let sounder = null;
const hear = async n => {
  sounder?.pause();
  const b = await blobOf(n);
  if (!b) return;
  const u = URL.createObjectURL(b);
  sounder = new Audio(u);
  sounder.play().catch(() => toast('That sound could not be played'));
};

// ---------- keys ----------
function onKey(e) {
  const k = e.key.toLowerCase(),
    C = e.ctrlKey || e.metaKey,
    typing = e.target.closest?.('input:not([type=range]):not([type=checkbox]),textarea,select,[contenteditable=true],.cm-editor');
  if (document.querySelector('dialog[open]') || !S.doc || hubOpen()) return;
  const go = f => {
    e.preventDefault();
    f();
  };
  if (C && k === 'p') return go(() => Play.toggle());
  if (C && k === 's') return go(save);
  if (C && k === 'k') return go(palette);
  if (C && k === 'j') return go(() => (aiOpen() ? closeAi() : openAi(aiPlace())));
  if (C && k === 'b' && !typing) return go(exportBox);
  if (e.key === 'F5') return go(() => Play.toggle());
  if (S.playing) {
    if (k === 'escape') return;
    if (C && e.altKey) return;
    return;
  }
  if (e.target.closest?.('.cm-editor')) return;
  if (C && k === 'z') {
    if (
      typing &&
      !e.target.matches('input[type=search]') &&
      e.target.value !== e.target.defaultValue &&
      document.activeElement === e.target &&
      e.target.tagName === 'TEXTAREA'
    )
      return;
    return go(e.shiftKey ? redo : undo);
  }
  if (C && k === 'y') return go(redo);
  if (typing) return;
  if (V.fly) {
    if ('wasdqe'.includes(k) || k === 'shift') {
      held.add(k);
      touchDirty();
      e.preventDefault();
    }
    return;
  }
  if (C) {
    const f = {
      d: dup,
      c: copy,
      v: paste,
      x: () => {
        copy();
        del();
      },
      a: () => select(view().order.filter(id => view().up(id) === undefined)),
      g: group,
      e: () => focus(),
    }[k];
    if (f && !(k === 'c' && String(getSelection()))) go(f);
    return;
  }
  if (e.altKey) return;
  const step = e.shiftKey ? S.steps.move * 10 : S.steps.move,
    nudge = (i, s) => {
      const t = tops();
      if (!t.length) return;
      run(
        t.map(id => {
          const a = [...(get(id).at || [0, 0, 0])];
          a[i] = Math.round((a[i] + s) * 1e4) / 1e4;
          return { set: id, to: { at: a } };
        }),
        { label: 'Move', key: 'nudge' },
      );
    },
    flat = spaceOf(S.doc, S.space).world?.flat;
  const f = {
    q: () => set('tool', 'hand'),
    w: () => set('tool', 'move'),
    e: () => set('tool', 'turn'),
    r: () => set('tool', 'size'),
    f: () => focus(),
    x: () => set('local', !S.local, true),
    g: () => set('grid', !S.grid, true),
    delete: del,
    backspace: del,
    f2: () => {
      showTree();
      requestAnimationFrame(() => rename());
    },
    end: toFloor,
    escape: () => {
      if (V.mode) setMode(null);
      else if (codeOpen()) closeCode();
      else if (S.sel.length) select([]);
      else if (isPrefabSpace(S.space)) open(S.doc.start);
    },
    ' ': () => (tab === 'timeline' && dockOpen ? playClip() : set('snap', !S.snap, true)),
    '[': () => V.mode?.bigger?.(0.85),
    ']': () => V.mode?.bigger?.(1.18),
    arrowleft: () => nudge(0, -step),
    arrowright: () => nudge(0, step),
    arrowup: () => (flat ? nudge(1, step) : nudge(2, -step)),
    arrowdown: () => (flat ? nudge(1, -step) : nudge(2, step)),
    pageup: () => nudge(1, step),
    pagedown: () => nudge(1, -step),
    1: () => lookFrom('z'),
    3: () => lookFrom('x'),
    7: () => lookFrom('y'),
    5: flip,
  }[k];
  if (f) go(f);
}

// ---------- start ----------
export async function start() {
  window.tachyon = { S, V, run, Play, view, enter, select, emit, open, hub, addThing, keepPicture, store, web, tryOut, templates, files, games }; // for the console, and for checks
  if (pref.get('white', false)) document.documentElement.dataset.look = 'white';
  app = $('#app');
  fill(
    app,
    (bar = h('header', { id: 'bar' })),
    (tree = h('nav', { id: 'tree', 'aria-label': 'Objects' })),
    (viewEl = h('main', { id: 'view' })),
    (side = h('aside', { id: 'side', 'aria-label': 'Inspector' })),
    (dock = h('section', { id: 'dock' }, (nav = h('nav', { role: 'tablist' })), (pane = h('div', { id: 'pane' })))),
  );
  app.dataset.sheet = '';
  layout();
  if (desk) {
    document.documentElement.classList.add('desk', desk.platform);
    desk.look(pref.get('white', false));
    const { files } = await import('./disk.js');
    useStore(files);
  }
  viewEl.append((strip = h('div.strip', { role: 'toolbar', 'aria-label': 'Tools' })));
  await makeView(viewEl);
  hierarchy(tree, addMenu, objectMenu);
  inspector(side);
  for (const k of ['assets', 'console', 'timeline']) pane.append((panes[k] = h('section')));
  assets(panes.assets);
  consolePanel(panes.console);
  timeline(panes.timeline);
  codePanel(viewEl);
  grip(tree, 'v', 'left', 'l', 170, () => Math.min(480, innerWidth * 0.4));
  grip(side, 'v', 'right', 'r', 230, () => Math.min(560, innerWidth * 0.5));
  grip(dock, 'h', 'dockH', 'y', 110, () => innerHeight * 0.65);
  drawDock();
  drawStrip();
  on('doc playing paused free mute aiopen link', drawBar);
  on('tool snap playing codeopen local', drawStrip);
  on('logged', () => requestAnimationFrame(drawDock));
  on('dock', n => dockTo(n));
  on('settings', v => {
    S.settings = v;
    S.asset = null;
    select([]);
    emit('asset');
    if (v) showSide();
  });
  on('asset', () => {
    if (S.asset) {
      S.settings = false;
      if (S.sel.length) {
        const a = S.asset;
        select([]);
        S.asset = a;
        emit('inspected');
      }
      showSide();
    }
  });
  on('sel', () => {
    if (S.sel.length) {
      S.settings = false;
      if (S.asset) {
        S.asset = null;
        emit('asset');
      }
    }
  });
  on('focus', () => focus());
  on('viewmenu', ({ x, y }) => menu(objectMenu(), [x, y]));
  on('sculpt', id => sculpt(id, viewEl));
  on('newscript', ids => newScript(Array.isArray(ids) ? ids : null));
  on('library', () => {
    dockTo('assets');
    showKind('ready');
  });
  on('hear', hear);
  on('save', ([n, b]) => b && saveFile(n, b));
  on('openfile', f => openProject(f));
  on('stats', showStats);
  on('stopplay', () => Play.stop());
  on('nostore', () => toast('This browser is not keeping your work. Save it as a file before you close the page'));
  on('playing', p => {
    if (p) {
      shut();
      closeCode();
      setMode(null);
      sheetWas = app.dataset.sheet;
      if (phone()) app.dataset.sheet = '';
    } else if (phone() && !app.dataset.sheet) app.dataset.sheet = sheetWas || '';
    drawDock();
  });
  on('gamekey', k => {
    if ((k.ctrl && /p/i.test(k.key)) || k.key === 'F5') Play.toggle();
    if (k.ctrl && /s/i.test(k.key)) save();
  });
  on('mode', drawStrip);
  on('livelist', () => {});
  on('project', () => {
    document.title = `${S.doc.name} · Tachyon`;
    S.settings = false;
    S.asset = null;
    S.opened = Date.now();
    emit('asset');
  });
  on('saved', () => bar.querySelector('.name')?.classList.remove('wait'));
  addEventListener('keydown', onKey);
  addEventListener('keyup', e => held.delete(e.key.toLowerCase()));
  addEventListener('blur', () => held.clear());
  addEventListener('resize', () => {
    drawBar();
    drawDock();
  });
  document.addEventListener('gesturestart', e => e.preventDefault());
  addEventListener('dragover', e => {
    if (e.dataTransfer?.types.includes('Files')) e.preventDefault();
  });
  addEventListener('drop', e => {
    if (!e.dataTransfer?.files.length) return;
    e.preventDefault();
    const f = [...e.dataTransfer.files],
      p = f.find(x => /\.tachyon$/i.test(x.name));
    if (p) openProject(p).then(ok => ok && closeHub());
    else if (S.doc && !hubOpen()) bring(f);
  });
  setInterval(() => {
    if (S.doc && !S.playing && !document.hidden) versions.add('While you worked').catch(() => {});
  }, 300000);
  if ('serviceWorker' in navigator && location.protocol === 'https:' && !desk && !window.claude)
    navigator.serviceWorker.register('sw.js').catch(() => {});
  // the web version asks who you are first. Once: after that it goes straight to your games
  if (!desk && !account() && !pref.get('guest', false) && (await canSignIn())) await signPage('new', { logo: () => logo(24) });
  const want = new URLSearchParams(location.search).get('open') || (desk ? await desk.opening() : null),
    last = pref.get('last', null);
  if (want && (await openGame(want))) return;
  if (!want && last && !desk && pref.get('resume', false) && (await openGame(last))) return;
  await hub();
}
void PARTS;
void PART_ICON;
void mac;
void fold;
