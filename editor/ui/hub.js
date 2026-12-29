// The start page: your games, and things to start from.
import { h, icon, menu, ask, sure, toast, coarse, fill } from './dom.js';
import { S, on, emit, store, enter, newId, flush, view } from './store.js';
import { openProject, packProject, saveFile } from './files.js';
import { getApp, latest, newer } from './get.js';
import { shot } from './scene.js';
import { TEMPLATES, build } from '../core/templates.js';
import { newDoc } from '../core/doc.js';
import { cleanName } from '../core/files.js';

let box = null,
  news = '';
const desk = window.desk || null;
export const hubOpen = () => !!box;
const ago = t => {
  const s = (Date.now() - t) / 1000;
  return s < 90
    ? 'Just now'
    : s < 5400
      ? `${Math.round(s / 60)} minutes ago`
      : s < 129600
        ? `${Math.round(s / 3600)} hours ago`
        : new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'long' });
};
export const logo = (s = 22) => {
  const t = document.createElement('template');
  t.innerHTML = `<svg viewBox="0 0 24 24" width="${s}" height="${s}" aria-hidden="true"><path d="M2 5.200h20l-3.300 4.300H14L9.500 21H5L9.500 9.500H2z" fill="currentColor"/></svg>`;
  return t.content.firstChild;
};
export async function hub() {
  if (box) return draw();
  if (S.doc) {
    await keepPicture();
    await flush();
  }
  box = h('main', { id: 'hub' });
  document.body.append(box);
  emit('hub', true);
  await draw();
  if (desk?.version && !news)
    latest().then(v => {
      if (v && newer(v.version, desk.version)) {
        news = v.version;
        draw();
      }
    });
}
export function closeHub() {
  if (!box) return;
  box.remove();
  box = null;
  emit('hub', false);
}
async function draw() {
  const list = await store()
    .list()
    .catch(() => []);
  if (!box) return;
  const pick = () => {
    const i = h('input', {
      type: 'file',
      accept: '.tachyon,.zip',
      onchange: async () => {
        if (i.files[0] && (await openProject(i.files[0]))) closeHub();
      },
    });
    i.click();
  };
  fill(
    box,
    h(
      'div.in2',
      h(
        'div.top',
        h('b', logo(24), 'Tachyon'),
        desk
          ? h(
              'button.btn',
              {
                onclick: async () => {
                  const p = await desk.pickFolder();
                  if (p) {
                    await store().openFolder(p);
                    await openGame(p);
                  }
                },
              },
              icon('folder', 17),
              'Open folder',
            )
          : null,
        news ? h('button.btn', { onclick: getApp }, icon('import', 17), `Update to ${news}`) : null,
        h('button.btn', { onclick: pick }, icon('import', 17), 'Open file'),
        S.doc ? h('button.tb', { 'aria-label': 'Back to the editor', onclick: closeHub }, icon('close')) : null,
      ),
      list.length
        ? [
            h('h2', { style: 'margin-top:0' }, 'Your games'),
            h(
              'div.g',
              list.map(p =>
                h(
                  'button.card',
                  {
                    onclick: () => openGame(p.id),
                    oncontextmenu: e => {
                      e.preventDefault();
                      menu(options(p), [e.clientX, e.clientY]);
                    },
                  },
                  h('div.pic', p.pic ? h('img', { src: p.pic, alt: '', draggable: 'false' }) : icon('cube', 34)),
                  h(
                    'span.n',
                    h('span', p.name),
                    h(
                      'span.more',
                      {
                        role: 'button',
                        tabindex: '0',
                        'aria-label': `Options for ${p.name}`,
                        onclick: e => {
                          e.stopPropagation();
                          menu(options(p), e.currentTarget, { end: true });
                        },
                        onkeydown: e => {
                          if (e.key === 'Enter') {
                            e.stopPropagation();
                            e.preventDefault();
                            menu(options(p), e.currentTarget);
                          }
                        },
                      },
                      icon('more', 18),
                    ),
                  ),
                  h('small', desk && p.folder ? p.folder : ago(p.updated)),
                ),
              ),
            ),
          ]
        : null,
      h('h2', { style: list.length ? '' : 'margin-top:0' }, list.length ? 'Start something new' : 'What do you want to make?'),
      h(
        'div.g',
        Object.keys(TEMPLATES).map(k =>
          h(
            'button.card',
            { onclick: () => fresh(k) },
            h(
              'div.pic',
              TEMPLATES[k].pic
                ? h('img', {
                    src: `start/${TEMPLATES[k].pic}.jpg`,
                    alt: '',
                    draggable: 'false',
                    onerror: e => {
                      e.target.replaceWith(icon(TEMPLATES[k].icon || 'cube', 34));
                    },
                  })
                : icon(TEMPLATES[k].icon || 'plus', 34),
            ),
            h('span.n', h('span', k)),
            h('small', TEMPLATES[k].about),
          ),
        ),
      ),
    ),
  );
}
const options = p => [
  { label: 'Open', icon: 'right', run: () => openGame(p.id) },
  {
    label: 'Rename',
    icon: 'text',
    run: async () => {
      const n = await ask('Rename', p.name, 'Name', 'Rename');
      if (!n) return;
      const r = await store().load(p.id);
      const doc = { ...r.doc, name: n };
      await store().save(p.id, doc);
      if (p.id === S.id) S.doc = doc;
      draw();
    },
  },
  {
    label: 'Duplicate',
    icon: 'copy',
    run: async () => {
      const r = await store().load(p.id),
        id = desk ? await store().fresh(p.name + ' copy') : newId();
      for (const f in r.doc.files) {
        const b = await store().blob(p.id, f);
        if (b) await store().putBlob(id, f, b);
      }
      await store().save(id, { ...r.doc, name: p.name + ' copy' }, { pic: p.pic });
      draw();
    },
  },
  {
    label: 'Save as a file',
    icon: 'export',
    run: async () => {
      const r = await store().load(p.id);
      await saveFile((cleanName(p.name) || 'game') + '.tachyon', await packProject(r.doc, f => store().blob(p.id, f)), 'application/zip');
    },
  },
  desk && p.folder ? { label: 'Show in folder', icon: 'folder', run: () => desk.show(p.id) } : null,
  '-',
  {
    label: desk ? 'Take off this list' : 'Delete',
    icon: 'trash',
    run: async () => {
      if (
        !(await sure(
          desk ? `Take ${p.name} off the list?` : `Delete ${p.name}?`,
          desk ? 'Its folder stays on your computer.' : 'This can’t be undone. Save it as a file first if you may want it back.',
          desk ? 'Take off' : 'Delete',
        ))
      )
        return;
      await store().remove(p.id);
      if (p.id === S.id) {
        S.doc = null;
        S.id = null;
      }
      draw();
    },
  },
];
export async function openGame(id) {
  try {
    const r = await store().load(id);
    if (!r?.doc) throw new Error('That game could not be found');
    await enter(id, r.doc, { link: r.link });
    closeHub();
    return true;
  } catch (e) {
    toast(e.message);
    return false;
  }
}
export async function fresh(k, name) {
  const T = TEMPLATES[k],
    doc = name ? { ...(T ? build(k) : newDoc()), name } : T ? build(k) : newDoc(),
    id = desk ? await store().fresh(doc.name) : newId();
  if (!id) return;
  await enter(id, doc, { fresh: true });
  closeHub();
  emit('fresh', k);
}
// the "games" tool: what an AI app uses to see your games, open one or make a new one
export async function games(a = {}) {
  const say = (text, bad) => ({ text, ...(bad ? { bad } : {}) }),
    list = await store().list(),
    same = (x, y) => String(x).trim().toLowerCase() === String(y).trim().toLowerCase(),
    kinds = Object.keys(TEMPLATES),
    all = () =>
      list.length
        ? `Games: ${list
            .slice(0, 60)
            .map(p => `"${p.name}"`)
            .join(', ')}`
        : 'There are no games yet';
  if (a.open) {
    const l = list.filter(p => same(p.name, a.open) || p.id === a.open);
    if (!l.length) return say(`There is no game "${a.open}".\n${all()}`, true);
    if (S.id === l[0].id && S.doc) {
      closeHub();
      return say(`"${l[0].name}" is open already.`);
    }
    if (S.doc) await keepPicture();
    if (!(await openGame(l[0].id))) return say(`"${l[0].name}" could not be opened.`, true);
    return say(
      `Opened "${S.doc.name}".${l.length > 1 ? ` There are ${l.length} games with this name, and this is the one that was changed last.` : ''} The other tools work on it now.`,
    );
  }
  if (a.new) {
    const k = kinds.find(k => same(k, a.from || 'Empty 3D'));
    if (!k) return say(`There is no start called "${a.from}". There are: ${kinds.join(', ')}`, true);
    if (S.doc) await keepPicture();
    await fresh(k, String(a.new).trim().slice(0, 60));
    return say(`Made "${S.doc.name}" from ${k} and opened it. The other tools work on it now.`);
  }
  return say(
    [
      S.doc ? `Open now: "${S.doc.name}"` : 'No game is open',
      ...(list.length
        ? [
            'Games:',
            ...list.slice(0, 60).map(p => `- ${p.name}${p.id === S.id ? ' (open)' : `, last changed ${ago(p.updated).toLowerCase()}`}`),
          ]
        : ['There are no games yet']),
      `A new game can start from: ${kinds.join(', ')}`,
    ].join('\n'),
  );
}
let pt = 0;
export async function keepPicture() {
  if (!S.doc || S.playing || !S.id) return;
  try {
    if (!view().order.length) return;
    const c = await shot({ wide: 480, high: 300 }),
      pic = c.toDataURL('image/jpeg', 0.72);
    if (pic.length > 2500) await store().save(S.id, S.doc, { pic });
  } catch {
    /* no picture then */
  }
}
on('saved', () => {
  clearTimeout(pt);
  pt = setTimeout(keepPicture, 6000);
});
void coarse;
