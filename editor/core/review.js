// Looks over a game and says what would not work when it runs. Quick enough to run after every change.
import { PARTS, SOUNDS, EFFECTS } from './schema.js';
import { viewOf, spaceOf, isObj, bounds, worldOf, isOff, find, mean, own, under } from './doc.js';
import { read } from './script.js';
import { floorAt } from './ops.js';

const list = (a, n = 4) => a.slice(0, n).join(', ') + (a.length > n ? ` and ${a.length - n} more` : '');
export function review(doc, space, { ids = null, scripts = null, before = null } = {}) {
  const out = [],
    view = viewOf(doc, space),
    on = view.order.filter(id => !isOff(view, id)),
    mine = id => !ids || ids.has(id) || ids.has(id.split('/')[0]),
    scene = !!doc.scenes[space],
    say = m => {
      if (!out.includes(m)) out.push(m);
    };
  const group = {};
  const add = (k, id) => (group[k] ||= []).push(id);
  for (const id of on) {
    const o = view.get(id);
    if (o.missing) say(`${id} is a copy of the prefab "${o.missing}", which is gone`);
    for (const n in o.scripts || {}) {
      const code = doc.scripts[n + '.js'];
      if (code === undefined) {
        add(`Script ${n}.js is missing, but it is on`, id);
        continue;
      }
      const r = read(code, n + '.js');
      if (mine(id) || scripts?.has(n + '.js')) {
        if ((r.events.includes('hit') || r.events.includes('leave')) && !o.body && !o.player && !o.car && !inBody(view, id))
          add(`${n}.js has hit(), which needs a Rigidbody. Missing on`, id);
        if (
          (r.events.includes('tap') || r.events.includes('press')) &&
          !['mesh', 'model', 'person', 'sprite'].some(p => o[p]) &&
          !under(view, id).some(k => view.get(k).mesh || view.get(k).model)
        )
          add(`${n}.js has tap(), but there is nothing to tap on`, id);
        for (const F of r.fields) {
          const v = o.scripts[n][F.name] ?? F.d;
          if (F.t === 'ref' && v === null && /\b(needed|required)\b/i.test(F.tip || '')) add(`${n}.${F.name} is still empty on`, id);
        }
      }
    }
    if (!mine(id)) continue;
    for (const p in PARTS)
      if (isObj(o[p]))
        for (const k in PARTS[p].fields) {
          const F = PARTS[p].fields[k],
            v = o[p][k];
          if (!v || F.t !== 'ref') continue;
          if (F.to === 'object' && !view.map.has(v)) add(`${PARTS[p].label} points at "${v}", which is not in ${space}. On`, id);
          else if (F.to === 'material' && !doc.materials[v]) add(`Material "${v}" is gone. Used by`, id);
          else if (['model', 'image', 'sound'].includes(F.to) && !own(doc.files, v) && !(F.to === 'sound' && SOUNDS.includes(v)))
            add(`File "${v}" is not in the project. Used by`, id);
        }
    if (o.model && !o.model.file) add('No file is chosen for the model on', id);
    if (o.sprite && !o.sprite.image) add('No picture is chosen for the sprite on', id);
    if (o.scatter && !o.scatter.prefab) add('No prefab is chosen for the scatter on', id);
  }
  if (scene) {
    const players = on.filter(id => view.get(id).player);
    if (players.length > 1) say(`${players.length} objects have a Character Controller (${list(players)}), and the keys steer all of them`);
    for (const id of players.concat(on.filter(id => view.get(id).car)))
      if (mine(id)) {
        const W = worldOf(view, id),
          f = floorAt(doc, space, W.p[0], W.p[2], new Set([id, ...under(view, id)]), W.p[1] + 0.6);
        if (!f) say(`${id} starts with no ground under it, so it will fall`);
        else if (view.get(id).car && !view.get(f.id).body && !view.get(f.id).terrain)
          say(`The car ${id} will fall through ${f.id}, which has no Rigidbody. Give it "body": "fixed"`);
        else if (view.get(id).player && hasPhysics(doc, view, on) && !view.get(f.id).body && !view.get(f.id).terrain && !inBody(view, f.id))
          say(`${id} will fall through ${f.id}, which has no Rigidbody. Give it "body": "fixed"`);
      }
    if (ids)
      for (const id of ids) {
        const o = view.get(id);
        if (!o || isOff(view, id) || o.body?.type === 'moving' || o.player || o.ui) continue;
        if (o.body && (o.body.type || 'dynamic') === 'dynamic' && !o.car) {
          const b = bounds(view, id, doc),
            W = worldOf(view, id);
          if (b && !floorAt(doc, space, W.p[0], W.p[2], new Set([id, ...under(view, id)]), b.lo[1] + 0.3))
            add('Nothing is under these, so they will fall forever:', id);
        }
        if ((o.mesh || o.model || o.person) && !o.body) {
          const b = bounds(view, id, doc);
          if (b && b.hi[1] < -0.05) {
            const W = worldOf(view, id),
              f = floorAt(doc, space, W.p[0], W.p[2], new Set([id, ...under(view, id)]));
            if (f && f.y > b.hi[1]) add('Completely under the ground:', id);
          }
        }
      }
    const cams = on.filter(id => view.get(id).camera && view.get(id).camera.main !== false);
    if (
      ids &&
      on.length > 1 &&
      !cams.length &&
      !players.some(p => view.get(p).player.view !== 'none') &&
      !on.some(id => view.get(id).car?.camera !== false && view.get(id).car) &&
      [...ids].some(id => view.get(id)?.camera || view.get(id)?.player)
    )
      say('This scene has no main camera, so the game looks at the middle of the scene');
    const spots = on.filter(id => view.get(id).light?.kind === 'spot' && view.get(id).light.shadow);
    if (spots.length > 4) say(`Only 4 spotlights can cast shadows at once, and there are ${spots.length}`);
  }
  for (const k in group) say(`${k} ${list(group[k])}`);
  // names inside scripts that don't match anything in the game
  for (const f of scripts || (ids ? [] : Object.keys(doc.scripts))) {
    const code = doc.scripts[f];
    if (code === undefined) continue;
    const r = read(code, f),
      names = new Set(),
      tags = new Set();
    for (const s of Object.values(doc.scenes).concat(Object.values(doc.prefabs)))
      for (const o of Object.values(s.objects)) {
        names.add(o.name);
        names.add(o.id);
        if (o.tag) tags.add(o.tag);
      }
    for (const c of r.calls) {
      const at = `${f} line ${c.line}`;
      if (c.on !== 'game') {
        if (c.on === 'object' && c.name === 'get' && doc.scripts[c.value + '.js'] === undefined)
          say(
            `${at}: there is no script "${c.value}". ${mean(
              c.value,
              Object.keys(doc.scripts).map(s => s.slice(0, -3)),
            )}`.trim(),
          );
        continue;
      }
      if (c.name === 'spawn' && !doc.prefabs[c.value])
        say(`${at}: there is no prefab "${c.value}". ${mean(c.value, Object.keys(doc.prefabs))}`.trim());
      if (c.name === 'load' && !doc.scenes[c.value])
        say(`${at}: there is no scene "${c.value}". ${mean(c.value, Object.keys(doc.scenes))}`.trim());
      if (c.name === 'sfx' && !SOUNDS.includes(c.value) && !doc.files[c.value])
        say(`${at}: there is no sound "${c.value}". ${mean(c.value, [...SOUNDS, ...Object.keys(doc.files)])}`.trim());
      if (c.name === 'burst' && !EFFECTS.includes(c.value)) say(`${at}: there is no effect "${c.value}". ${mean(c.value, EFFECTS)}`.trim());
      if (c.name === 'find' && !names.has(c.value) && !doc.prefabs[c.value])
        say(`${at}: no object is called "${c.value}". ${mean(c.value, [...names])}`.trim());
      if (c.name === 'findAll' && !tags.has(c.value) && !names.has(c.value)) say(`${at}: nothing has the tag "${c.value}" yet`);
    }
    for (const i of r.imports)
      if (i.startsWith('./') && doc.scripts[i.slice(2)] === undefined)
        say(`${f} imports ${i}, which does not exist. ${mean(i.slice(2), Object.keys(doc.scripts))}`.trim());
  }
  return out;
}
const inBody = (view, id) => {
  for (let o = view.get(id); o; o = view.get(o.in)) if (o.body) return true;
  return false;
};
export const hasPhysics = (doc, view, ids) =>
  ids.some(id => {
    const o = view.get(id);
    return o.body || o.car;
  });
// everything worth knowing about the whole project
export const reviewAll = doc => [
  ...new Set(
    Object.keys(doc.scenes)
      .flatMap(s => review(doc, s).map(m => (Object.keys(doc.scenes).length > 1 ? `${s}: ${m}` : m)))
      .concat(
        Object.keys(doc.scripts).flatMap(f => {
          const r = read(doc.scripts[f], f);
          return r.errors
            .map(e => `${f} line ${e.line}: ${e.message}`)
            .concat(r.warnings.map(w => `${f} line ${w.line}: ${w.message}${w.fix ? '. ' + w.fix : ''}`));
        }),
      ),
  ),
];
