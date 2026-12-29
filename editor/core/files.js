// A project as a folder of small text files: easy to read, easy to keep in Git, easy for an AI to change.
//   project.json  scenes/Main.json  prefabs/Coin.json  materials.json  animations.json  scripts/Spin.js  files/hero.glb
import { FORMAT, newDoc, repair, byOrder, Problem } from './doc.js';

const line = v => JSON.stringify(v);
const rows = o => {
  const k = Object.keys(o);
  return k.length ? '{\n' + k.map(n => `${line(n)}: ${line(o[n])}`).join(',\n') + '\n}\n' : '{}\n';
};
function tree(objects) {
  const by = new Map(),
    out = [];
  for (const id in objects) {
    const o = objects[id],
      k = o.in !== undefined && objects[String(o.in).split('/')[0]] ? String(o.in).split('/')[0] : '';
    (by.get(k) || by.set(k, []).get(k)).push(o);
  }
  const go = k => {
    for (const o of (by.get(k) || []).sort(byOrder)) {
      out.push(o);
      go(o.id);
    }
  };
  go('');
  return out;
}
const FIRST = ['id', 'name', 'in', 'prefab', 'at', 'turn', 'scale', 'on', 'tag'];
const plain = o => {
  const r = {};
  for (const k of FIRST) if (o[k] !== undefined) r[k] = o[k];
  for (const k in o) if (!(k in r) && k !== 'order') r[k] = o[k];
  return r;
};
export const spaceText = (kind, name, S) =>
  `{\n${line(kind)}: ${line(name)},\n${kind === 'scene' ? `"world": ${line(S.world || {})},\n` : `"root": ${line(S.root)},\n`}"objects": [\n${tree(
    S.objects,
  )
    .map(o => line(plain(o)))
    .join(',\n')}\n]\n}\n`;
const file = n =>
    encodeURIComponent(n)
      .replace(/%20/g, ' ')
      .replace(/%(2C|27|26|2B|40|3D|28|29|21)/gi, m => decodeURIComponent(m)),
  unfile = n => {
    try {
      return decodeURIComponent(n);
    } catch {
      return n;
    }
  };

// [path, text] for everything, or only for what is different from an older version. A null text means: delete it
export function toFiles(doc, old) {
  const out = [],
    put = (p, t) => out.push([p, t]);
  if (!old || ['name', 'start', 'settings', 'files'].some(k => doc[k] !== old[k]))
    put(
      'project.json',
      JSON.stringify({ tachyon: FORMAT, name: doc.name, start: doc.start, settings: doc.settings, files: doc.files }, null, 1) + '\n',
    );
  const many = (box, dir, ext, text) => {
    if (old && old[box] === doc[box]) return;
    for (const n in doc[box]) if (!old || old[box]?.[n] !== doc[box][n]) put(`${dir}/${file(n)}${ext}`, text(n, doc[box][n]));
    if (old) for (const n in old[box]) if (doc[box][n] === undefined) put(`${dir}/${file(n)}${ext}`, null);
  };
  many('scenes', 'scenes', '.json', (n, s) => spaceText('scene', n, s));
  many('prefabs', 'prefabs', '.json', (n, s) => spaceText('prefab', n, s));
  many('scripts', 'scripts', '', (n, c) => c);
  for (const k of ['materials', 'animations']) if (!old || old[k] !== doc[k]) put(k + '.json', rows(doc[k]));
  return out;
}
// path -> text back into a project. With `into`, only the given files are replaced
export function fromFiles(list, into) {
  const doc = into ? { ...into } : newDoc();
  if (!into) {
    doc.scenes = {};
  }
  const json = (p, t) => {
      try {
        return JSON.parse(t);
      } catch (e) {
        throw new Problem(`${p} is not valid JSON: ${e.message}`);
      }
    },
    box = (k, n, v) => {
      doc[k] = { ...doc[k] };
      if (v === null) delete doc[k][n];
      else doc[k][n] = v;
    };
  let any = !!into;
  for (const [path, text] of list) {
    const p = path.replace(/^\.?\//, '');
    let m;
    if (p === 'project.json') {
      if (text === null) continue;
      const j = json(p, text);
      any = true;
      for (const k of ['name', 'start', 'settings', 'files']) if (j[k] !== undefined) doc[k] = j[k];
    } else if (p === 'materials.json' || p === 'animations.json') doc[p.slice(0, -5)] = text === null ? {} : json(p, text);
    else if ((m = /^(scenes|prefabs)\/(.+)\.json$/.exec(p))) {
      if (text === null) {
        box(m[1], unfile(m[2]), null);
        continue;
      }
      const j = json(p, text),
        objects = {};
      (Array.isArray(j.objects) ? j.objects : Object.values(j.objects || {})).forEach((o, i) => {
        if (!o || !o.id) throw new Problem(`${p}: object ${i + 1} has no "id"`);
        if (objects[o.id]) throw new Problem(`${p}: two objects have the id "${o.id}"`);
        objects[o.id] = { ...o, order: i + 1 };
      });
      box(
        m[1],
        j[m[1].slice(0, -1)] || unfile(m[2]),
        m[1] === 'scenes' ? { world: j.world || {}, objects } : { root: j.root || Object.keys(objects)[0], objects },
      );
      any = true;
    } else if ((m = /^scripts\/(.+\.js)$/.exec(p))) box('scripts', unfile(m[1]), text);
  }
  if (!any) throw new Problem('There is no Tachyon project here. It needs a project.json');
  return repair(doc);
}
export const KINDS = {
  glb: 'model',
  gltf: 'model',
  png: 'image',
  jpg: 'image',
  jpeg: 'image',
  webp: 'image',
  gif: 'image',
  svg: 'image',
  avif: 'image',
  bmp: 'image',
  mp3: 'sound',
  ogg: 'sound',
  wav: 'sound',
  m4a: 'sound',
  aac: 'sound',
  flac: 'sound',
  opus: 'sound',
  hdr: 'hdr',
  ttf: 'font',
  otf: 'font',
  woff: 'font',
  woff2: 'font',
};
export const kindOf = n => KINDS[String(n).split('.').pop().toLowerCase()];
export const cleanName = n =>
  String(n)
    .split(/[/\\]/)
    .pop()
    .normalize('NFC')
    .replace(/[^\p{L}\p{N} ._()-]+/gu, '-')
    .replace(/^[-. ]+/, '') || 'file';
