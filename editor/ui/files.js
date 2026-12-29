// Saving, opening and exporting: a project as one .tachyon file, a finished game as a website or as a single page.
import { zip, unzip, strToU8, strFromU8 } from 'fflate';
import { h, icon, dialog, toast, sure } from './dom.js';
import { S, store, enter, newId, flush, blobOf, versions, commit } from './store.js';
import { toFiles, fromFiles, cleanName } from '../core/files.js';
import { reviewAll } from '../core/review.js';
import { TYPES } from './types.js';

const desk = window.desk || null,
  zipUp = files => new Promise((ok, no) => zip(files, { level: 6 }, (e, d) => (e ? no(e) : ok(d)))),
  unzipIt = u => new Promise((ok, no) => unzip(u, (e, d) => (e ? no(e) : ok(d)))),
  bytes = async b => new Uint8Array(await b.arrayBuffer());
export const typeOf = n => TYPES[n.split('.').pop().toLowerCase()] || 'application/octet-stream';
export async function saveFile(name, data, type) {
  // hand a file to the person, however this place allows it
  const blob = data instanceof Blob ? data : new Blob([data], { type: type || typeOf(name) });
  if (desk) return desk.save(name, await bytes(blob));
  if (window.claude?.use) {
    const d = await Promise.race([window.claude.use('downloads'), new Promise(r => setTimeout(() => r(null), 6000))]);
    if (d) {
      try {
        await d.save({ filename: name, data: blob });
        return true;
      } catch (e) {
        if (e?.code !== 'declined' && e?.code !== 'cancelled') toast('That could not be saved here');
        return false;
      }
    }
  }
  if (/iP(ad|hone|od)/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.platform))) {
    const f = new File([blob], name, { type: blob.type });
    if (navigator.canShare?.({ files: [f] }) && matchMedia('(display-mode: standalone)').matches)
      try {
        await navigator.share({ files: [f] });
        return true;
      } catch {
        return false;
      }
  }
  const u = URL.createObjectURL(blob),
    a = h('a', { href: u, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 60000);
  return true;
}
const nameOf = doc => cleanName(doc.name).replace(/\.+$/, '') || 'game';
export async function packProject(doc = S.doc, blob = blobOf) {
  const out = {};
  for (const [p, t] of toFiles(doc)) if (t !== null) out[p] = strToU8(t);
  for (const f in doc.files) {
    const b = await blob(f);
    if (b) out['files/' + f] = [await bytes(b), { level: /\.(png|jpe?g|webp|mp3|ogg|m4a|glb|woff2)$/i.test(f) ? 0 : 6 }];
  }
  return zipUp(out);
}
export async function saveProject() {
  await flush();
  if ((await saveFile(nameOf(S.doc) + '.tachyon', await packProject(), 'application/zip')) !== false)
    toast('Saved as a file. Open it on any device');
}
export async function openProject(file) {
  // a .tachyon or .zip file -> a new project
  try {
    const all = await unzipIt(await bytes(file)),
      keys = Object.keys(all).filter(k => !k.endsWith('/') && !k.startsWith('__MACOSX')),
      top = keys.find(k => /(^|\/)project\.json$/.test(k));
    if (!top) throw new Error('There is no Tachyon project in that file');
    const cut = top.slice(0, -12),
      text = [],
      blobs = [];
    for (const k of keys) {
      if (!k.startsWith(cut)) continue;
      const p = k.slice(cut.length);
      if (p.startsWith('files/')) blobs.push([p.slice(6), all[k]]);
      else if (/\.(json|js)$/.test(p)) text.push([p, strFromU8(all[k])]);
    }
    const doc = fromFiles(text),
      id = newId();
    for (const [n, u] of blobs) await store().putBlob(id, n, new Blob([u], { type: typeOf(n) }));
    await enter(id, doc, { fresh: true });
    toast(`${doc.name} is open`);
    return true;
  } catch (e) {
    toast(e.message || 'That file could not be opened');
    return false;
  }
}

// ---------- a finished game ----------
const part = async f => {
    const r = await fetch(new URL(f, document.baseURI));
    if (!r.ok) throw new Error(`Could not load ${f}`);
    return r.text();
  },
  esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]),
  safe = s => s.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--');
export const needs = doc => {
  const all = Object.values(doc.scenes)
    .concat(Object.values(doc.prefabs))
    .flatMap(s => Object.values(s.objects));
  return {
    physics: all.some(o => o.body || o.car) || Object.values(doc.scripts).some(c => /\bphysics\b/.test(c)),
    mesh: Object.values(doc.files).some(f => f.kind === 'model'),
  };
};
const page = (doc, inside) =>
  `<!DOCTYPE html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<title>${esc(doc.name)}</title>\n<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,viewport-fit=cover">\n<meta name="apple-mobile-web-app-capable" content="yes">\n<meta name="mobile-web-app-capable" content="yes">\n<meta name="theme-color" content="${doc.settings.back || '#000000'}">${doc.settings.author ? `\n<meta name="author" content="${esc(doc.settings.author)}">` : ''}${doc.settings.icon ? `\n<link rel="icon" href="${inside.icon}">\n<link rel="apple-touch-icon" href="${inside.icon}">` : ''}\n<style>html,body{margin:0;height:100%;overflow:hidden;background:${doc.settings.back || '#000'}}</style>\n</head>\n<body>\n${inside.body}\n</body>\n</html>\n`;
const lean = doc => {
    const { files, ...d } = doc;
    return {
      ...d,
      files: Object.fromEntries(
        Object.entries(files).map(([k, v]) => {
          const { bytes: _, ...m } = v;
          return [k, m];
        }),
      ),
    };
  },
  gameJson = doc => safe(JSON.stringify(lean(doc)));
const data = async b => {
  const u = await bytes(b);
  let s = '';
  for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192));
  return `data:${b.type || 'application/octet-stream'};base64,${btoa(s)}`;
};
export async function buildSite(doc = S.doc, blob = blobOf) {
  // a folder to put on any web host
  const N = needs(doc),
    out = { 'play.js': strToU8(await part('play.js')) },
    url = {};
  if (N.physics) out['rapier3d.js'] = strToU8(await part('rapier3d.js'));
  if (N.mesh) out['tachyon-mesh.js'] = strToU8(await part('tachyon-mesh.js'));
  for (const f in doc.files) {
    const b = await blob(f);
    if (!b) continue;
    out['files/' + f] = [await bytes(b), { level: 0 }];
    url[f] = 'files/' + encodeURIComponent(f);
  }
  out['index.html'] = strToU8(
    page(doc, {
      icon: url[doc.settings.icon],
      body: `<script>window.TACHYON_GAME = { doc: ${gameJson(doc)}, files: ${safe(JSON.stringify(url))} };</script>\n<script src="play.js"></script>`,
    }),
  );
  return out;
}
export async function buildOne(doc = S.doc, blob = blobOf) {
  // everything in one page that even opens without the internet
  const N = needs(doc),
    url = {};
  for (const f in doc.files) {
    const b = await blob(f);
    if (b) url[f] = await data(b.type ? b : b.slice(0, b.size, typeOf(f)));
  }
  return page(doc, {
    icon: url[doc.settings.icon],
    body: `${N.physics ? `<script type="text/plain" id="physics">${safe(await part('rapier3d.js'))}</script>\n` : ''}${N.mesh ? `<script type="text/plain" id="mesh">${safe(await part('tachyon-mesh.js'))}</script>\n` : ''}<script>window.TACHYON_GAME = { doc: ${gameJson(doc)}, files: ${safe(JSON.stringify(url))} };</script>\n<script>${safe(await part('play.js'))}</script>`,
  });
}
const size = n => (n > 1e6 ? (n / 1e6).toFixed(1) + ' MB' : Math.round(n / 1e3) + ' KB');
export async function exportBox() {
  await flush();
  const bad = reviewAll(S.doc),
    note = h('p', { style: 'color:var(--dim)' }),
    big = (ic, t, about, run) =>
      h(
        'button',
        {
          type: 'button',
          style:
            'display:grid;grid-template-columns:34px 1fr;gap:2px 12px;text-align:left;padding:14px;border-radius:12px;box-shadow:inset 0 0 0 1px var(--fill2);width:100%',
          onclick: async e => {
            const b = e.currentTarget;
            b.disabled = true;
            note.textContent = 'Packing it';
            try {
              note.textContent = (await run()) || '';
            } catch (x) {
              note.textContent = x.message;
            }
            b.disabled = false;
          },
        },
        h('span', { style: 'grid-row:span 2;align-self:center' }, icon(ic, 26)),
        h('b', t),
        h('span', { style: 'color:var(--dim);line-height:1.4' }, about),
      );
  await dialog(
    'Export',
    h(
      'div',
      { style: 'display:grid;gap:10px' },
      ...(bad.length
        ? [h('div.warnbox', { style: 'margin:0' }, `Worth fixing first: ${bad[0]}${bad.length > 1 ? `, and ${bad.length - 1} more` : ''}`)]
        : []),
      big(
        'world',
        'Website',
        'A zip with your game in it. Put it on Netlify, Vercel, itch.io or any web host, then share the link.',
        async () => {
          const z = await zipUp(await buildSite());
          return (await saveFile(nameOf(S.doc) + ' website.zip', z, 'application/zip')) === false
            ? ''
            : `Done, ${size(z.length)}. Upload that zip, or the folder inside it.`;
        },
      ),
      big(
        'phone',
        'One file',
        'The whole game in a single page. It opens with a double-click and works without the internet.',
        async () => {
          const t = await buildOne();
          return (await saveFile(nameOf(S.doc) + '.html', t, 'text/html')) === false ? '' : `Done, ${size(t.length)}.`;
        },
      ),
      big(
        'folder',
        'Project file',
        'Everything you can edit, in one .tachyon file. Good for a backup or moving to another device.',
        async () => {
          const z = await packProject();
          return (await saveFile(nameOf(S.doc) + '.tachyon', z, 'application/zip')) === false ? '' : `Done, ${size(z.length)}.`;
        },
      ),
      note,
    ),
    null,
  );
}
export async function versionBox() {
  const l = await versions.list(),
    when = t => {
      const s = (Date.now() - t) / 1000;
      return s < 60
        ? 'just now'
        : s < 3600
          ? `${Math.round(s / 60)} min ago`
          : s < 86400
            ? `${Math.round(s / 3600)} h ago`
            : new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    };
  const v = await dialog(
    'Earlier versions',
    l.length
      ? h(
          'div.menu',
          l.map(x =>
            h(
              'button',
              { type: 'button', onclick: e => e.currentTarget.closest('dialog').end(x) },
              icon('clock'),
              h(
                'span',
                x.label,
                h('small', `${when(x.t)}, ${Object.values(x.doc.scenes).reduce((n, s) => n + Object.keys(s.objects).length, 0)} objects`),
              ),
            ),
          ),
        )
      : h('p', 'A copy is kept each time you press Play, and every few minutes while you work. There are none yet.'),
    null,
  );
  if (v?.doc && (await sure('Go back to this version?', 'You can undo it.', 'Go back')))
    commit(v.doc, { label: 'Go back to a version', sel: [] });
}
