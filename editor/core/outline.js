// A game as short text. This is what an AI reads instead of the whole project, so it stays small however big the game is.
import { PARTS, WORLD, BASE } from './schema.js';
import { viewOf, spaceOf, isPrefabSpace, find, worldOf, bounds, same, tidy, pathOf, under, closest, Problem, own } from './doc.js';
import { read } from './script.js';
import { usesPrefab, scriptName } from './ops.js';
import { reviewAll } from './review.js';

const n = v =>
  typeof v === 'number'
    ? String(Math.round(v * 1000) / 1000)
    : Array.isArray(v)
      ? v.map(n).join(',')
      : typeof v === 'string'
        ? /^[\w#./-]+$/.test(v)
          ? v
          : JSON.stringify(v.length > 70 ? v.slice(0, 67) + '...' : v)
        : JSON.stringify(v);
const set = (v, fields, skip = []) =>
  Object.keys(v || {})
    .filter(k => !skip.includes(k) && v[k] !== undefined && v[k] !== null && !(fields?.[k] && same(v[k], fields[k].d)))
    .map(k =>
      fields?.[k]?.t === 'data' ? `${k}=(${String(v[k]).length > 0 ? 'made by hand' : 'none'})` : v[k] === true ? k : `${k}=${n(v[k])}`,
    )
    .join(' ');
export function partText(o, p) {
  const v = o[p];
  if (p === 'mesh')
    return [v.shape || 'box', v.size ? n(v.size) : '1,1,1', set(v, PARTS.mesh.fields, ['shape', 'size'])].filter(Boolean).join(' ');
  const s = set(v, PARTS[p].fields);
  return s ? `${p}(${s})` : p;
}
export function objectText(o, over) {
  // one line for one object
  const b = [o.id];
  if (o.name && o.name !== o.id && o.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') !== o.id) b.push(JSON.stringify(o.name));
  if (o.at && o.at.some(Boolean)) b.push(`at ${n(o.at)}`);
  if (o.turn && o.turn.some(Boolean)) b.push(`turn ${n(o.turn)}`);
  if (o.scale !== undefined && o.scale !== 1) b.push(`scale ${n(o.scale)}`);
  if (o.on === false) b.push('OFF');
  if (o.tag) b.push(`tag ${n(o.tag)}`);
  if (o.lock) b.push('locked');
  if (o.prefab && !over) b.push(`= prefab ${n(o.prefab)}`);
  if (!o.prefab || over) {
    for (const p in PARTS) if (o[p]) b.push(p === 'mesh' ? partText(o, p) : partText(o, p));
  }
  for (const s in o.scripts || {}) {
    if (o.prefab && !over) break;
    const v = set(o.scripts[s]);
    b.push(`script ${s}${v ? `(${v})` : ''}`);
  }
  return b.join('  ');
}
const like = o =>
  JSON.stringify([
    o.prefab,
    Object.keys(PARTS)
      .filter(p => o[p])
      .map(p => [p, o[p]]),
    o.scripts,
    o.scale,
    o.tag,
  ]); // the same but for its place
export function tree(doc, space, { from, deep = 99, lines = 220 } = {}) {
  const v = viewOf(doc, space),
    out = [],
    left = { n: 0 };
  const walk = (id, d) => {
      const o = v.get(id),
        kids = v.childrenOf(id),
        own2 = o.prefab ? kids.filter(k => !k.includes('/')) : kids;
      out.push('  '.repeat(d) + objectText(o));
      if (!own2.length) return;
      if (d >= deep) {
        out.push('  '.repeat(d + 1) + `(${under(v, id).length} inside)`);
        return;
      }
      group(own2, d + 1);
    },
    group = (ids, d) => {
      for (let i = 0; i < ids.length; i++) {
        if (out.length > lines) {
          left.n += ids.length - i;
          return;
        }
        let j = i;
        if (!v.childrenOf(ids[i]).some(k => !k.includes('/'))) {
          const a = like(v.get(ids[i]));
          while (j + 1 < ids.length && like(v.get(ids[j + 1])) === a && !v.childrenOf(ids[j + 1]).some(k => !k.includes('/'))) j++;
        }
        if (j - i >= 3) {
          walk(ids[i], d);
          const rest = ids.slice(i + 1, j + 1);
          out.push(
            '  '.repeat(d) +
              `${rest.length} more like that: ${rest
                .slice(0, 12)
                .map(q => `${q} ${n(v.get(q).at || [0, 0, 0])}`)
                .join('; ')}${rest.length > 12 ? '; ...' : ''}`,
          );
          i = j;
        } else walk(ids[i], d);
      }
    };
  if (from !== undefined) walk(from, 0);
  else group(v.childrenOf(undefined), 0);
  if (left.n) out.push(`(${left.n} more. Look closer with {"what": "an id"} or {"find": "a word"})`);
  return out.join('\n');
}
const scriptLine = (doc, f) => {
  const r = read(doc.scripts[f], f);
  return `${f.replace(/\.js$/, '')}${r.fields.length ? `(${r.fields.map(q => `${q.name}=${n(q.d)}`).join(', ')})` : ''}${r.about ? '  ' + r.about : ''}${r.ok ? '' : `  BROKEN line ${r.errors[0].line}: ${r.errors[0].message}`}`;
};
const lib = (t, l) => (l.length ? `${t}: ${l.join(', ')}` : null);
export function outline(doc, space, o = {}) {
  // the whole game on one page
  const S = spaceOf(doc, space),
    v = viewOf(doc, space),
    pf = isPrefabSpace(space),
    scenes = Object.keys(doc.scenes),
    notes = reviewAll(doc).slice(0, 8);
  return [
    `Game ${JSON.stringify(doc.name)}. ${pf ? `Inside prefab ${JSON.stringify(space.slice(7))}` : `Open scene: ${space}${doc.start === space ? ' (the game starts here)' : `. The game starts in ${doc.start}`}`}${scenes.length > 1 ? `. All scenes: ${scenes.join(', ')}` : ''}`,
    pf ? null : `World: ${set(S.world, WORLD) || 'the usual (sky day)'}`,
    Object.keys(doc.settings).length ? `Settings: ${set(doc.settings)}` : null,
    o.selected?.length ? `Chosen in the editor: ${o.selected.join(', ')}` : null,
    `\nObjects (${v.order.length}). Metres, y is up, turn in degrees:\n${tree(doc, space) || '(none yet)'}\n`,
    lib(
      'Prefabs',
      Object.keys(doc.prefabs).map(p => `${n(p)} (${usesPrefab(doc, p).length} used)`),
    ),
    Object.keys(doc.scripts).length
      ? `Scripts:\n${Object.keys(doc.scripts)
          .map(f => '  ' + scriptLine(doc, f))
          .join('\n')}`
      : null,
    lib(
      'Materials',
      Object.entries(doc.materials).map(([k, m]) => `${n(k)} (${set(m) || 'plain'})`),
    ),
    lib(
      'Animations',
      Object.entries(doc.animations).map(([k, a]) => `${n(k)} (${a.length} s, ${a.tracks.map(t => t.path).join(' ')})`),
    ),
    lib(
      'Files',
      Object.entries(doc.files).map(
        ([k, f]) =>
          `${n(k)} (${f.kind}${f.high ? `, ${n([f.wide, f.high, f.deep])} m` : ''}${f.w ? `, ${f.w}x${f.h}` : ''}${f.clips?.length ? `, animations: ${f.clips.join(' ')}` : ''})`,
      ),
    ),
    notes.length ? `To fix:\n${notes.map(t => '  ' + t).join('\n')}` : null,
  ]
    .filter(x => x !== null)
    .join('\n');
}
// a closer look at one thing: an object, a script, a prefab, a scene, a material, an animation
export function detail(doc, space, ref) {
  const key = String(ref).trim(),
    v = viewOf(doc, space),
    ids = find(v, key),
    sc = scriptName(key);
  if (ids.length > 1 && !v.map.has(key))
    return (
      `${ids.length} objects:\n` +
      ids
        .slice(0, 60)
        .map(id => objectText(v.get(id), true))
        .join('\n')
    );
  if (ids.length) {
    const id = ids[0],
      o = v.get(id),
      W = worldOf(v, id),
      b = bounds(v, id, doc),
      { inside, own: _, order, missing, ...rest } = o;
    const cut = JSON.parse(JSON.stringify(rest, (k, x) => (typeof x === 'string' && x.length > 400 ? `(${x.length} letters)` : x)));
    return [
      JSON.stringify(cut),
      `In the world at ${n(W.p.map(tidy))}${b ? `. Its box goes from ${n(b.lo.map(tidy))} to ${n(b.hi.map(tidy))}, so it is ${n([0, 1, 2].map(i => tidy(b.hi[i] - b.lo[i])))} metres` : ''}. Path: ${pathOf(v, id)}`,
      v.childrenOf(id).length
        ? 'Inside it:\n' +
          v
            .childrenOf(id)
            .map(k => '  ' + objectText(v.get(k), true))
            .join('\n')
        : null,
      inside
        ? `Part of the prefab copy ${inside}. Changing it here changes only this copy. Use "space": "prefab:${v.get(inside).prefab}" to change every copy`
        : null,
    ]
      .filter(Boolean)
      .join('\n');
  }
  if (doc.scripts[sc] !== undefined) return code(doc, sc);
  if (own(doc.prefabs, key) || (key.startsWith('prefab:') && own(doc.prefabs, key.slice(7)))) {
    const p = key.replace(/^prefab:/, '');
    return `Prefab ${JSON.stringify(p)}, used by ${usesPrefab(doc, p).join(', ') || 'nothing yet'}:\n${tree(doc, 'prefab:' + p)}`;
  }
  if (own(doc.scenes, key)) return `Scene ${key}. World: ${set(doc.scenes[key].world, WORLD) || 'the usual'}\n${tree(doc, key)}`;
  for (const [box, w] of [
    ['materials', 'Material'],
    ['animations', 'Animation'],
    ['files', 'File'],
  ])
    if (own(doc[box], key)) return `${w} ${JSON.stringify(key)}: ${JSON.stringify(doc[box][key])}`;
  const all = [
      ...v.order,
      ...Object.keys(doc.scripts),
      ...Object.keys(doc.prefabs),
      ...Object.keys(doc.scenes),
      ...Object.keys(doc.materials),
    ],
    c = closest(key, all);
  throw new Problem(`There is nothing called "${key}"`, c ? `Did you mean "${c}"?` : 'Call see with nothing to get the whole list');
}
export function code(doc, f, from, to) {
  const name = scriptName(f),
    t = doc.scripts[name];
  if (t === undefined) throw new Problem(`There is no script "${name}"`, `Scripts: ${Object.keys(doc.scripts).join(', ') || 'none'}`);
  const r = read(t, name),
    L = t.split('\n'),
    a = Math.max(1, from || 1),
    b = Math.min(L.length, to || L.length),
    W = Object.keys(doc.scenes)
      .flatMap(s =>
        Object.values(doc.scenes[s].objects)
          .filter(o => o.scripts?.[name.replace(/\.js$/, '')])
          .map(o => o.id),
      )
      .concat(
        Object.keys(doc.prefabs)
          .filter(p => Object.values(doc.prefabs[p].objects).some(o => o.scripts?.[name.replace(/\.js$/, '')]))
          .map(p => 'prefab ' + p),
      );
  return `${name}, used by ${W.slice(0, 12).join(', ') || 'nothing yet'}${r.ok ? '' : `\nBROKEN: ${r.errors.map(e => `line ${e.line}: ${e.message}`).join('; ')}`}\n${L.slice(
    a - 1,
    b,
  )
    .map((l, i) => `${String(a + i).padStart(3)}| ${l}`)
    .join('\n')}`;
}
export function search(doc, word) {
  // find a word anywhere in the project
  const w = word.toLowerCase(),
    out = [];
  for (const s of [...Object.keys(doc.scenes), ...Object.keys(doc.prefabs).map(p => 'prefab:' + p)]) {
    const v = viewOf(doc, s);
    for (const id of v.order) {
      if (id.includes('/') || out.length > 60) continue;
      const o = v.get(id),
        t = objectText(o, true);
      if (t.toLowerCase().includes(w)) out.push(`${s}: ${t}`);
    }
  }
  for (const f in doc.scripts)
    doc.scripts[f].split('\n').forEach((l, i) => {
      if (l.toLowerCase().includes(w) && out.length < 90) out.push(`${f} line ${i + 1}: ${l.trim()}`);
    });
  return out.length ? out.join('\n') : `Nothing has "${word}" in it.`;
}
void BASE;
