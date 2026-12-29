// The Assets panel: prefabs, scenes, scripts, materials and files. Drag them into the scene or onto something.
import { h, icon, menu, carry, ask, sure, toast, coarse, fill } from './dom.js';
import { S, on, emit, get, run, open, nice, putBlob, dropBlob, blobOf } from './store.js';
import { thumb } from './thumbs.js';
import { kindOf, cleanName } from '../core/files.js';
import { usesPrefab, scriptName } from '../core/ops.js';
import { read, STARTER } from '../core/script.js';
import { hex, freeName, tidy } from '../core/doc.js';
import { PROPS, SCRIPTS } from '../core/library.js';
import { V } from './scene.js';

const KINDS = [
  ['all', 'All', 'layers'],
  ['prefab', 'Prefabs', 'prefab'],
  ['script', 'Scripts', 'script'],
  ['material', 'Materials', 'material'],
  ['model', 'Models', 'model'],
  ['image', 'Pictures', 'image'],
  ['sound', 'Sounds', 'sound'],
  ['animation', 'Animations', 'animation'],
  ['scene', 'Scenes', 'scene'],
  ['ready', 'Ready-made', 'flag'],
];
let kind = 'all',
  side,
  tiles,
  find,
  title,
  sig = '';
const BOX = { prefab: 'prefabs', script: 'scripts', material: 'materials', animation: 'animations', scene: 'scenes' };
const items = k =>
  k === 'ready'
    ? [
        ...Object.keys(PROPS).map(name => ({ kind: 'ready', name, icon: 'prefab' })),
        ...Object.keys(SCRIPTS).map(name => ({ kind: 'readyscript', name, icon: 'script' })),
      ]
    : BOX[k]
      ? Object.keys(S.doc[BOX[k]]).map(name => ({ kind: k, name }))
      : Object.keys(S.doc.files)
          .filter(f => S.doc.files[f].kind === k || (k === 'image' && S.doc.files[f].kind === 'hdr'))
          .map(name => ({ kind: S.doc.files[name].kind, name }));
const everything = () => ['prefab', 'script', 'material', 'model', 'image', 'sound', 'animation', 'scene'].flatMap(items);
export function assets(el) {
  el.classList.add('assets');
  side = h('div.kinds', { role: 'toolbar', 'aria-label': 'Kinds' });
  find = h('input.find', { type: 'search', placeholder: 'Search', 'aria-label': 'Search assets', oninput: draw });
  tiles = h('div.tiles');
  title = h('button.tb', { 'aria-label': 'New asset', title: 'New', onclick: () => menu(fresh(), title, { end: true }) }, icon('plus'));
  el.append(
    side,
    h(
      'div.shelf',
      h(
        'div.head',
        find,
        h('button.tb', { title: 'Import files', 'aria-label': 'Import files', onclick: pickFiles }, icon('import')),
        title,
      ),
      tiles,
    ),
  );
  on('look', () => {
    sig = '';
    draw();
  });
  on('doc', e => {
    const s = [...['prefabs', 'scripts', 'materials', 'animations', 'scenes', 'files'].map(b => Object.keys(S.doc[b]).join())].join('|');
    if (e?.project || s !== sig || kind === 'prefab' || kind === 'material' || kind === 'all') {
      sig = s;
      later();
    }
  });
  on('asset', marks);
  tiles.addEventListener('contextmenu', e => {
    if (e.target === tiles) {
      e.preventDefault();
      menu(fresh(), [e.clientX, e.clientY]);
    }
  });
  draw();
}
export const showKind = k => {
  kind = k;
  draw();
};
let due = 0;
const later = () => {
  clearTimeout(due);
  due = setTimeout(draw, 60);
};
function draw() {
  if (!S.doc || !side) return;
  fill(
    side,
    ...KINDS.map(([k, n, ic]) =>
      h(
        'button',
        {
          'aria-pressed': String(k === kind),
          onclick: () => {
            kind = k;
            draw();
          },
        },
        icon(ic, 16),
        h('span', n),
        h('small', k === 'ready' ? '' : String(k === 'all' ? everything().length : items(k).length)),
      ),
    ),
  );
  const q = find.value.trim().toLowerCase(),
    l = (q && kind === 'all' ? [...everything(), ...items('ready')] : kind === 'all' ? everything() : items(kind)).filter(
      i => !q || i.name.toLowerCase().includes(q),
    ),
    keep = tiles.scrollTop;
  fill(
    tiles,
    ...(l.length
      ? l.map(tile)
      : [
          h(
            'p.none',
            { style: 'grid-column:1/-1' },
            q
              ? 'Nothing found.'
              : kind === 'all'
                ? 'Files you import and things you make are kept here. Drop files anywhere, or look in Ready-made.'
                : EMPTY[kind] || 'None yet.',
          ),
        ]),
  );
  tiles.scrollTop = keep;
  marks();
}
const EMPTY = {
  prefab: 'A prefab is an object you can use again and again. Drag one from the Hierarchy to here.',
  model: 'Drop .glb files here.',
  image: 'Drop pictures here.',
  sound: 'Drop sounds here. There are 16 built-in sounds too.',
  script: 'Scripts make things move and react. Press + to write one.',
  material: 'A material is a look you can share. Press + to make one.',
  animation: 'Press + to make an animation.',
};
const marks = () => {
  for (const t of tiles?.children || [])
    if (t.it) t.setAttribute('aria-pressed', String(S.asset?.name === t.it.name && S.asset?.kind === t.it.kind));
};
function tile(it) {
  const pic = h('div.pic'),
    n = it.name.replace(/\.js$/, ''),
    e = h(
      'button.tile',
      { 'aria-pressed': 'false', title: it.kind === 'readyscript' ? SCRIPTS[it.name].about : undefined },
      pic,
      h('span.n', n),
    );
  e.it = it;
  const ic = icon(
    {
      script: 'script',
      readyscript: 'script',
      animation: 'animation',
      scene: 'scene',
      sound: 'sound',
      prefab: 'prefab',
      ready: 'prefab',
      model: 'model',
      material: 'material',
      image: 'image',
      hdr: 'image',
    }[it.kind],
    28,
  );
  pic.append(ic);
  if (['prefab', 'model', 'image', 'material', 'ready'].includes(it.kind)) {
    const go = () =>
      thumb(it.kind, it.name).then(u => {
        if (u && pic.isConnected) fill(pic, h('img', { src: u, alt: '', draggable: 'false' }));
      });
    seen(e, go);
  }
  if (it.kind === 'script' && !read(S.doc.scripts[it.name], it.name).ok) e.append(h('span.bad', '!'));
  if (it.kind === 'scene' && S.doc.start === it.name) e.append(h('span.bad', 'Start'));
  let last = 0;
  e.addEventListener('click', () => {
    const now = performance.now(),
      twice = now - last < 380;
    last = now;
    if (it.kind === 'ready') {
      if (twice || coarse()) useReady(it.name);
      else toast('Drag it into the scene, or double-click to add it');
      return;
    }
    if (it.kind === 'readyscript') {
      const f = getScript(it.name);
      if (twice) emit('code', f);
      else toast(`${it.name} is in your scripts now`);
      return;
    }
    if (twice) return openIt(it);
    S.asset = { kind: it.kind === 'hdr' ? 'image' : it.kind, name: it.name };
    if (it.kind === 'sound') emit('hear', it.name);
    if (['material', 'model', 'image', 'sound'].includes(it.kind)) emit('asset');
    else {
      S.asset = null;
      if (coarse() && it.kind !== 'prefab') openIt(it);
      marks();
    }
  });
  e.addEventListener('contextmenu', q => {
    q.preventDefault();
    menu(options(it), [q.clientX, q.clientY]);
  });
  carry(e, () =>
    it.kind === 'scene' || it.kind === 'animation' || it.kind === 'hdr'
      ? null
      : it.kind === 'ready'
        ? { kind: 'new', name: it.name, icon: 'prefab', spec: readySpec(it.name) }
        : it.kind === 'readyscript'
          ? { kind: 'script', name: getScript(it.name), icon: 'script' }
          : {
              kind: it.kind,
              name: it.name,
              label: n,
              icon: { prefab: 'prefab', model: 'model', image: 'image', sound: 'sound', material: 'material', script: 'script' }[it.kind],
            },
  );
  return e;
}
let eyes = null;
const seen = (e, f) => {
  eyes ||= new IntersectionObserver(l => {
    for (const x of l)
      if (x.isIntersecting) {
        eyes.unobserve(x.target);
        x.target.see?.();
      }
  });
  e.see = f;
  eyes.observe(e);
};
export function openIt(it) {
  if (it.kind === 'prefab') open('prefab:' + it.name);
  else if (it.kind === 'scene') open(it.name);
  else if (it.kind === 'script') emit('code', it.name);
  else if (it.kind === 'animation') emit('timeline', it.name);
  else if (it.kind === 'sound') emit('hear', it.name);
  else {
    S.asset = { kind: it.kind, name: it.name };
    emit('asset');
  }
}
function options(it) {
  const k = it.kind,
    file = !BOX[k],
    n = it.name;
  if (k === 'ready') return [{ label: 'Add to the scene', icon: 'plus', run: () => useReady(n) }];
  if (k === 'readyscript') return [{ label: 'Add to my scripts', icon: 'plus', run: () => getScript(n) }];
  return [
    { label: 'Open', icon: 'right', run: () => openIt(it) },
    k === 'prefab'
      ? { label: 'Add to the scene', icon: 'plus', run: () => import('./scene.js').then(m => m.addThing({ prefab: n })) }
      : null,
    k === 'scene' && S.doc.start !== n
      ? { label: 'Start the game here', icon: 'flag', run: () => run([{ scene: n, start: true }], { label: 'Start here' }) }
      : null,
    {
      label: 'Rename',
      icon: 'text',
      run: async () => {
        const v = await ask('Rename', n.replace(/\.js$/, ''), 'Name', 'Rename');
        if (!v) return;
        if (file) {
          const ext = n.split('.').pop(),
            to = cleanName(/\.\w+$/.test(v) ? v : `${v}.${ext}`);
          const b = await blobOf(n);
          if (run([{ rename: n, kind: 'file', to }], { label: 'Rename' })) {
            await putBlob(to, b);
            await dropBlob(n);
          }
        } else run([{ rename: n, kind: k, to: v }], { label: 'Rename' });
      },
    },
    !file
      ? { label: 'Duplicate', icon: 'copy', run: () => twin(k, n) }
      : { label: 'Save to this device', icon: 'export', run: async () => emit('save', [n, await blobOf(n)]) },
    '-',
    { label: 'Delete', icon: 'trash', run: () => kill(it) },
  ];
}
function twin(k, n) {
  const box = S.doc[BOX[k]],
    taken = x => box[k === 'script' ? scriptName(x) : x] !== undefined,
    v = freeName(taken, n.replace(/\.js$/, ''));
  if (k === 'script')
    run([{ script: v, code: box[n].replace(new RegExp(`class ${n.replace(/\.js$/, '')}\\b`), `class ${v.replace(/\W/g, '')}`) }], {
      label: 'Duplicate',
    });
  else if (k === 'material') run([{ material: v, to: box[n] }], { label: 'Duplicate' });
  else if (k === 'animation') run([{ animation: v, to: box[n] }], { label: 'Duplicate' });
  else if (k === 'scene') run([{ scene: v, from: n, open: false }], { label: 'Duplicate' });
  else import('./store.js').then(m => m.commit({ ...S.doc, prefabs: { ...S.doc.prefabs, [v]: S.doc.prefabs[n] } }, { label: 'Duplicate' }));
}
async function kill(it) {
  const { kind: k, name: n } = it,
    used = k === 'prefab' ? usesPrefab(S.doc, n).length : 0;
  if (
    !(await sure(
      `Delete ${n.replace(/\.js$/, '')}?`,
      used
        ? `${used} ${used === 1 ? 'copy' : 'copies'} in your scenes will stay as normal objects.`
        : BOX[k]
          ? 'You can undo this.'
          : 'The file is removed from this project.',
      'Delete',
    ))
  )
    return;
  if (BOX[k]) run([{ [k]: n, remove: true, force: true }], { label: 'Delete ' + n });
  else run([{ file: n, remove: true }], { label: 'Delete ' + n });
  if (S.asset?.name === n) {
    S.asset = null;
    emit('asset');
  }
}
const fresh = () => [
  { label: 'Script', icon: 'script', run: () => newScript() },
  {
    label: 'Material',
    icon: 'material',
    run: async () => {
      const n = await ask(
        'New material',
        freeName(x => S.doc.materials[x], 'Material'),
        'Name',
        'Create',
      );
      if (n && run([{ material: n, to: {} }], { label: 'New material' })) {
        S.asset = { kind: 'material', name: n };
        emit('asset');
      }
    },
  },
  {
    label: 'Scene',
    icon: 'scene',
    run: async () => {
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
    },
  },
  { label: 'Prefab from selection', icon: 'prefab', off: !S.sel.length || !get(S.sel[0]), run: () => toPrefab(S.sel[0]) },
  { label: 'Animation', icon: 'animation', run: () => emit('newclip', S.sel[0]) },
  '-',
  { label: 'Import files', icon: 'import', run: pickFiles },
];
export async function toPrefab(id) {
  const o = get(id);
  if (!o) return;
  const n = freeName(x => S.doc.prefabs[x], o.name);
  if (run([{ prefab: n, from: id }], { label: 'Make prefab', sel: [id] })) toast(`${n} is a prefab now. It is in Assets`);
}
export async function newScript(ids) {
  const n = await ask('New script', freeName(x => S.doc.scripts[scriptName(x)], 'MyScript').replace(/ /g, ''), 'Name', 'Create');
  if (!n) return;
  const f = scriptName(n.replace(/\.js$/, '').replace(/[^\p{L}\p{N}_ -]/gu, ''));
  if (S.doc.scripts[f]) return toast(`There already is a script called ${n}`);
  run([{ script: f, code: STARTER(f) }, ...(ids || []).map(id => ({ set: id, to: { scripts: { [f.replace(/\.js$/, '')]: {} } } }))], {
    label: 'New script',
  });
  emit('code', f);
}
export function getScript(n) {
  const f = scriptName(n);
  if (S.doc.scripts[f] === undefined) run([{ script: f, code: SCRIPTS[n].code }], { label: 'Add ' + n });
  return f;
}
function readySpec(n) {
  if (!S.doc.prefabs[n]) {
    const need = PROPS[n].needs || [];
    run(
      [
        ...need.filter(s => S.doc.scripts[scriptName(s)] === undefined).map(s => ({ script: s, code: SCRIPTS[s].code })),
        { prefab: n, make: PROPS[n].make },
      ],
      { label: 'Add ' + n },
    );
  }
  return { prefab: n };
}
export const useReady = n => import('./scene.js').then(m => m.addThing(readySpec(n)));

// ---------- bringing files in ----------
export function pickFiles() {
  const i = h('input', {
    type: 'file',
    multiple: true,
    accept: '.glb,.gltf,.png,.jpg,.jpeg,.webp,.gif,.svg,.avif,.mp3,.ogg,.wav,.m4a,.flac,.hdr,.ttf,.otf,.woff,.woff2,.js,.tachyon,.zip',
    onchange: () => bring([...i.files]),
  });
  i.click();
}
export async function bring(files, o = {}) {
  const out = [];
  let bad = [];
  for (const f of files) {
    const n0 = cleanName(f.name),
      ext = n0.split('.').pop().toLowerCase();
    if (ext === 'tachyon' || ext === 'zip') {
      emit('openfile', f);
      continue;
    }
    if (ext === 'js') {
      const n = scriptName(n0);
      run([{ script: n, code: await f.text() }], { label: 'Import ' + n });
      out.push({ kind: 'script', name: n });
      continue;
    }
    const kind2 = kindOf(n0);
    if (!kind2) {
      bad.push(
        /^(fbx|obj|blend|dae|stl|usdz)$/.test(ext) ? `${n0}: save it as a .glb file first` : `${n0}: this kind of file can't be used`,
      );
      continue;
    }
    const t = files.length > 1 || f.size > 3e6 ? toast(`Opening ${n0}`) : null;
    try {
      let b = f,
        meta = { kind: kind2, bytes: f.size };
      if (kind2 === 'image' && ext !== 'svg') {
        const p = await createImageBitmap(f);
        let w = p.width,
          H = p.height;
        if (Math.max(w, H) > 2048) {
          const k = 2048 / Math.max(w, H),
            c = new OffscreenCanvas(Math.round(w * k), Math.round(H * k));
          c.getContext('2d').drawImage(p, 0, 0, c.width, c.height);
          b = await c.convertToBlob({ type: ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : 'image/png', quality: 0.9 });
          w = c.width;
          H = c.height;
          toast(`${n0} was made smaller, to 2048 dots, so phones and iPads cope`);
        }
        Object.assign(meta, { w, h: H, bytes: b.size });
      }
      if (kind2 === 'gltf') {
        bad.push(n0);
        continue;
      }
      if (kind2 === 'model') {
        const m = await V.app.load(new File([b], n0), { type: ext });
        Object.assign(meta, {
          wide: tidy(m.width),
          high: tidy(m.height),
          deep: tidy(m.depth),
          lo: m.lo.map(tidy),
          clips: [...m.clips.keys()].filter(c => c !== 'rest'),
        });
        if (!m.parts.some(p => p.mesh.uses))
          try {
            m.free();
          } catch {
            /* the scene has it */
          }
      }
      if (kind2 === 'sound') {
        try {
          const a = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, 44100, 44100),
            d = await a.decodeAudioData(await b.arrayBuffer());
          meta.time = tidy(d.duration);
        } catch {
          throw new Error('this browser can’t read that sound');
        }
      }
      const again = S.doc.files[n0],
        n = n0;
      await putBlob(n, b);
      if (again) {
        V.stage.files.forget(n);
      }
      run([{ file: n, is: meta }], { label: 'Import ' + n });
      if (again) V.stage.arrived(n);
      out.push({ kind: kind2, name: n });
    } catch (e) {
      bad.push(`${n0}: ${String(e.message).replace(/^Tachyon: /, '')}`);
    }
    t?.remove();
  }
  if (bad.length) toast(bad.slice(0, 2).join('. ') + (bad.length > 2 ? `, and ${bad.length - 2} more` : ''));
  if (out.length && !o.still) {
    emit('dock', 'assets');
    if (!o.quiet && out.length === 1) {
      S.asset = { kind: out[0].kind === 'hdr' ? 'image' : out[0].kind, name: out[0].name };
      if (out[0].kind !== 'script') emit('asset');
    }
    if (!bad.length) toast(out.length === 1 ? `${out[0].name} is in Assets` : `${out.length} files are in Assets`);
  }
  return out;
}
void hex;
void nice;
