// The start page: your games, and things to start from.
import { h, icon, menu, ask, sure, toast, coarse, fill } from './dom.js';
import { S, on, emit, web, store, enter, newId, flush, view } from './store.js';
import { openProject, packProject, saveFile } from './files.js';
import { getApp, latest, newer } from './get.js';
import { shot } from './scene.js';
import { TEMPLATES, build } from '../core/templates.js';
import { newDoc } from '../core/doc.js';
import { cleanName } from '../core/files.js';
import { account, accountBox, bringHere, canSignIn, games as mine, newerOnline, refresh, removeOnline, signPage, sync } from './account.js';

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
  await Promise.race([findReady, new Promise(r => setTimeout(r, 1500))]);
  if (S.doc) {
    await keepPicture();
    await flush();
  }
  box = h('main', { id: 'hub' });
  document.body.append(box);
  emit('hub', true);
  await draw();
  if (account())
    refresh()
      .then(draw)
      .catch(() => {});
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
  const list = await (desk ? store().list() : mine()).catch(() => []),
    who = account(),
    sign = !who && (await canSignIn());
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
        who ? h('button.btn', { onclick: accountBox }, icon('person', 17), who.name) : null,
        sign
          ? h('button.btn.main', { onclick: () => signPage('in', { logo: () => logo(24), back: true }).then(ok => ok && hub()) }, 'Sign in')
          : null,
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
        READY.map(g =>
          h(
            'button.card',
            { onclick: () => ready(g) },
            h('div.pic', h('img', { src: g.pic, alt: '', draggable: 'false' })),
            h('span.n', h('span', g.name)),
            h('small', g.about),
          ),
        ),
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
      if (!desk) await bringHere(p.id);
      const r = await store().load(p.id);
      const doc = { ...r.doc, name: n };
      await store().save(p.id, doc);
      if (p.id === S.id) S.doc = doc;
      emit('saved');
      draw();
    },
  },
  {
    label: 'Duplicate',
    icon: 'copy',
    run: async () => {
      if (!desk) await bringHere(p.id);
      const r = await store().load(p.id),
        id = desk ? await store().fresh(p.name + ' copy') : newId();
      for (const f in r.doc.files) {
        const b = await store().blob(p.id, f);
        if (b) await store().putBlob(id, f, b);
      }
      await store().save(id, { ...r.doc, name: p.name + ' copy' }, { pic: p.pic });
      emit('saved');
      draw();
    },
  },
  {
    label: 'Save as a file',
    icon: 'export',
    run: async () => {
      if (!desk) await bringHere(p.id);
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
      try {
        if (!desk) await removeOnline(p.id);
      } catch (e) {
        if (e.status !== 401) return toast('It could not be deleted. ' + e.message);
      }
      await store().remove(p.id);
      if (p.id === S.id) {
        S.doc = null;
        S.id = null;
      }
      draw();
    },
  },
];
// whole games that come with this copy of the editor. start/games.json lists them, and most copies have none
let READY = [];
const findReady = fetch('start/games.json')
  .then(r => (r.ok ? r.json() : []))
  .then(l => {
    READY = l;
  })
  .catch(() => {});
let opening = false;
async function ready(g) {
  // a new copy of the game, so the one that came with the editor stays as it is
  if (opening) return;
  opening = true;
  toast(`Opening ${g.name}`);
  try {
    const r = await fetch(g.file);
    if (!r.ok) throw new Error('That game could not be loaded');
    if (await openProject(await r.blob())) closeHub();
  } catch (e) {
    toast(e.message);
  }
  opening = false;
}
export async function openGame(id) {
  try {
    if (!desk) await bringHere(id);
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
    list = await (desk ? store().list() : mine()),
    same = (x, y) => String(x).trim().toLowerCase() === String(y).trim().toLowerCase(),
    kinds = Object.keys(TEMPLATES),
    all = () =>
      list.length
        ? `Games: ${list
            .slice(0, 60)
            .map(p => `"${p.name}"`)
            .join(', ')}`
        : 'There are no games yet';
  if (/^(https:\/\/|http:\/\/127\.0\.0\.1[:/])\S+$/.test(a.open || '')) {
    // the address of a .tachyon file: a whole game with its models, pictures and sounds
    let b;
    try {
      const r = await fetch(a.open, { credentials: 'omit' });
      if (!r.ok) throw new Error(`the address answered with error ${r.status}`);
      b = await r.blob();
    } catch (e) {
      return say(`The file could not be fetched: ${e.message}`, true);
    }
    if (b.size > 100e6) return say('That file is too big. The most is 100 MB.', true);
    if (S.doc) await keepPicture();
    if (!(await openProject(b))) return say('That is not a Tachyon game file.', true);
    closeHub();
    return say(
      `Added "${S.doc.name}" to the games and opened it, with ${Object.keys(S.doc.files).length} files. The other tools work on it now.`,
    );
  }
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
    if (pic.length > 2500) {
      if (desk) await store().save(S.id, S.doc, { pic });
      else {
        await web.patch(S.id, { pic, newPic: true });
        sync();
      }
    }
  } catch {
    /* no picture then */
  }
}
on('account', () => box && draw());
// coming back to this window: when the open game was changed on another device, show that version
document.addEventListener('visibilitychange', async () => {
  if (document.hidden || desk || !account() || !S.id || S.playing || box) return;
  try {
    await refresh();
    if (await newerOnline(S.id)) await openGame(S.id);
  } catch {
    /* no connection */
  }
});
on('saved', () => {
  clearTimeout(pt);
  pt = setTimeout(keepPicture, 6000);
});
void coarse;
