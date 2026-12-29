// Blender without its window. In the desktop app it is the Blender on this computer, on the web it runs on a server.
// It takes a modelling script and gives back a .glb file, which goes into Assets.
import { S, blobOf } from './store.js';
import { bring } from './assets.js';
import { thumb } from './thumbs.js';
import { cloudInfo, myKey } from './link.js';
import { cleanName } from '../core/files.js';

const desk = window.desk || null,
  no = text => ({ text, bad: true });
const b64 = u => {
  let s = '';
  for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192));
  return btoa(s);
};
async function online(code, from) {
  const c = await cloudInfo(),
    key = myKey();
  if (!c?.blender) throw new Error('Blender is not switched on for this copy of the editor.');
  if (!key)
    throw new Error(
      'Blender on the web needs the AI link. Ask the user to open the menu, choose Connect an AI app, and press Make the link.',
    );
  if (from && from.length > 3e6) throw new Error('That model is too big to change online. The desktop app can do it.');
  const r = await fetch(c.blender, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ key, code, ...(from ? { from: b64(from) } : {}) }),
  });
  if (!r.ok) throw new Error((await r.json().catch(() => null))?.error || `The server answered with error ${r.status}`);
  return { glb: await r.arrayBuffer(), info: JSON.parse(decodeURIComponent(r.headers.get('x-model'))) };
}
export async function blender(a) {
  if (typeof a.code !== 'string' || !a.code.trim()) return no('Give "code": a Python script for Blender. help("blender") shows how.');
  const id = S.id,
    name = (cleanName(String(a.name || 'model')).replace(/\.\w+$/, '') || 'model') + '.glb';
  let from = null;
  if (a.from) {
    const f = Object.keys(S.doc.files).find(f => S.doc.files[f].kind === 'model' && [f, f.replace(/\.\w+$/, '')].includes(a.from)),
      b = f && (await blobOf(f));
    if (!b)
      return no(
        `There is no model "${a.from}". There are: ${
          Object.keys(S.doc.files)
            .filter(f => S.doc.files[f].kind === 'model')
            .join(', ') || 'none yet'
        }`,
      );
    from = new Uint8Array(await b.arrayBuffer());
  }
  const t = performance.now(),
    here = desk ? await desk.blender() : null;
  let r;
  try {
    if (here?.on && here.found) r = await desk.blender({ code: a.code, from });
    else if (here && !(myKey() && (await cloudInfo())?.blender))
      return no(
        here.found
          ? 'Blender is switched off. Ask the user to open Connect an AI app in the menu and turn on Blender.'
          : 'Blender was not found on this computer. Ask the user to install it from blender.org (4.2 or newer), then turn it on under Connect an AI app in the menu.',
      );
    else r = await online(a.code, from);
  } catch (e) {
    return no(`Nothing was made. ${e.message}`);
  }
  if (!r.info.ok) return no(`Nothing was made. ${r.info.error}`);
  if (S.id !== id) return no('The user opened another game while the model was being made, so it was not added.');
  const got = await bring([new File([r.glb], name, { type: 'model/gltf-binary' })], { quiet: true, still: true });
  if (!got.length) return no('The model was made, but the engine could not open it. Try a simpler one.');
  const i = r.info,
    pic = await thumb('model', name).catch(() => null);
  return {
    text: [
      `Made "${name}" in ${((performance.now() - t) / 1000).toFixed(1)} seconds: ${i.triangles} triangles, ${i.size.join(' × ')} metres (wide, high, deep).`,
      i.animations.length
        ? `Animations: ${i.animations.join(', ')}. Play one with "model": {"file": "${name}", "play": "${i.animations[0]}"}`
        : '',
      ...i.notes.map(n => 'Worth a look: ' + n),
      `It is in Assets, not in the scene yet. Use it: {"add": {"name": "${name.replace(/\.glb$/, '')}", "model": "${name}", "at": [0, 0, 0]}}. Making it again with the same name replaces it everywhere.`,
    ]
      .filter(Boolean)
      .join('\n'),
    images: pic ? [await (await fetch(pic)).blob()] : [],
  };
}
