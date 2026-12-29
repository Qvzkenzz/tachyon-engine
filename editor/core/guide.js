// The manual for AIs, made from the same lists the editor uses, so it can't get out of date.
import { PARTS, WORLD, SETTINGS, SHAPES, EFFECTS, SOUNDS, GROUPS, LOOK, BASE, MOVES, SPOTS } from './schema.js';
import { API, EVENTS, HELPERS, HABITS } from './api.js';
import { PROPS, SCRIPTS } from './library.js';

const val = d =>
  d.t === 'pick'
    ? (Array.isArray(d.of) ? d.of : Object.keys(d.of)).join('|')
    : d.t === 'num'
      ? `number${d.min !== undefined ? ` ${d.min} to ${d.max}` : ''}${d.unit ? ' ' + d.unit : ''}`
      : d.t === 'vec' || d.t === 'range'
        ? `[${Array(d.n || 3)
            .fill('n')
            .join(', ')}]${d.unit ? ' ' + d.unit : ''}`
        : d.t === 'bool'
          ? 'true|false'
          : d.t === 'ref'
            ? `name of ${/^[aeiou]/.test(d.to) ? 'an' : 'a'} ${d.to}`
            : d.t === 'list'
              ? `list of ${d.to}s`
              : d.t === 'color'
                ? 'color'
                : 'text';
const line = (k, d) =>
  `  ${k}: ${val(d)}${d.d !== null && d.d !== '' && d.d !== undefined && !Array.isArray(d.d) ? ` (${d.d})` : Array.isArray(d.d) && d.d.length ? ` (${JSON.stringify(d.d)})` : ''}${d.tip ? `. ${d.tip}` : ''}`;
const fields = (F, skip = []) =>
  Object.keys(F)
    .filter(k => !skip.includes(k) && F[k].t !== 'data')
    .map(k => line(k, F[k]))
    .join('\n');

export const START = `Tachyon is a 2D and 3D game engine for the web. You change the game with commands, the same ones the editor's own buttons use.
Every change is checked before it happens. If one command in a list is wrong, nothing changes and you get the reason and the fix, so just send it again corrected.

Work like this: see (once) → change (many commands in one go) → try (play it) → look (a picture) → done.
Metres, seconds, degrees. y is up, the floor is y = 0. An object's "at" is the middle of a mesh, and the feet of a person, model or prefab.
Objects have ids like coin-3. You can also use a name, a path like "House/Door", or tag:enemy for every object with a tag.

An object has a name, a place, and parts:
{"add": {"name": "Crate", "at": [0, 0.5, 0], "mesh": {"shape": "box", "size": [1, 1, 1], "color": "#b8844f"}, "body": {}}}
Parts: ${Object.keys(PARTS)
  .map(p => `${p} (${PARTS[p].about.toLowerCase()})`)
  .join(', ')}.
A part can be written short: "body": "fixed", "light": true, "scripts": ["Spin"], "mesh": "sphere".

Commands:
{"add": object or [objects], "in": parent, "onto": "ground"}   children go in "children": [...]. onto stands it on what is below
{"set": id, "to": {"mesh.color": "red", "at": [1, 0, 2], "body": null}}   null takes a part away. "set" may be a list or "tag:enemy"
{"remove": id}   {"move": id, "in": parent or null}
{"copy": id, "times": 5, "step": [2, 0, 0]}   or "grid": [4, 1, 3], "gap": 2   or "ring": {"count": 8, "radius": 5}   or "at": [[x, y, z], ...]
{"script": "Spin", "code": "..."}   {"script": "Spin", "edit": [{"find": "old text", "put": "new text"}]}
{"prefab": "Tree", "make": object}   {"prefab": "Tree", "from": id}   use one with {"add": {"prefab": "Tree", "at": [3, 0, 0]}}
{"material": "Gold", "to": {"color": "#ffc72e", "metal": 1, "rough": 0.2}}   use it with "mesh.material": "Gold"
{"animation": "Open", "to": {"length": 1, "loop": false, "tracks": [{"path": "at", "keys": [[0, [0, 0, 0]], [1, [0, 3, 0], "out"]]}]}}   play it with "animator": {"play": "Open"}
{"world": {"sky": "sunset", "fog": 0.01, "weather": "rain"}}   {"settings": {"gravity": -20}}
{"scene": "Level 2"}   {"scene": "Level 2", "start": true}   {"project": "New name"}   {"rename": "old", "to": "new"}
{"library": "Tree"}   copies a ready-made prefab or script into the project. See help("library")
Any command can have "space": "Level 2" or "prefab:Tree" to work there instead of in the open scene.

A good small game: a floor or terrain with "body": "fixed", one object with "player": {} (it walks, runs, jumps and has a camera and touch controls by itself), things to do, a "ui" text for the score, and a way to win. Call help("scripts") before writing code and help("examples") for whole games.`;
const EX = [
  [
    'A 3D game: collect every coin',
    [
      { world: { sky: 'morning', fog: 0.006 } },
      { library: 'Coin' },
      { library: 'Tree' },
      {
        add: [
          { name: 'Ground', mesh: { size: [40, 1, 40], color: '#7fae5a' }, at: [0, -0.5, 0], body: 'fixed' },
          { name: 'Player', person: { shirt: '#ff5a36' }, player: {}, at: [0, 0, 6] },
          { name: 'Coins' },
          { name: 'Score', ui: { text: 'Coins {score} / 6', spot: 'top left', size: 26 } },
          { name: 'Trees', scatter: { prefab: 'Tree', count: 30, size: [38, 38], clear: 10, solid: true } },
        ],
      },
      { add: { name: 'Coin 1', prefab: 'Coin', in: 'coins', at: [5, 1, 0] } },
      { copy: 'coin-1', ring: { count: 6, radius: 5 } },
      {
        script: 'Rules',
        code: 'export default class Rules {\n  goal = 6; // 1 to 100, whole\n  start() { this.game.state.score = 0; }\n  update() {\n    if (this.done || this.game.state.score < this.goal) return;\n    this.done = true;\n    this.game.sfx("win");\n    this.game.menu("You got them all!", { "Play again": () => this.game.restart() });\n  }\n}',
      },
      { add: { name: 'Game rules', scripts: ['Rules'] } },
    ],
  ],
  [
    'A 2D platform game',
    [
      { world: { flat: true, sky: 'color', color: '#8fd3ff', fog: 0 } },
      {
        add: [
          {
            name: 'Player',
            mesh: { shape: 'capsule', size: [0.8, 1.4, 0.8], color: '#ff5a36' },
            player: { view: 'side', distance: 14 },
            at: [0, 1, 0],
          },
          { name: 'Ground', mesh: { size: [30, 1, 4], color: '#5fa04e' }, at: [8, -0.5, 0], body: 'fixed' },
          { name: 'Ledge', mesh: { size: [4, 0.5, 4], color: '#c98b4e' }, at: [8, 2, 0], body: 'fixed' },
        ],
      },
      { copy: 'ledge', times: 3, step: [6, 1.2, 0] },
    ],
  ],
];
const TOPICS = {
  start: () => START,
  parts: () =>
    GROUPS.map(
      g =>
        `${g}: ${Object.keys(PARTS)
          .filter(p => PARTS[p].group === g)
          .join(', ')}`,
    ).join('\n') +
    '\nAsk for one by name to see its settings, like help("mesh").\nEvery object also has:\n' +
    fields(BASE),
  scripts: () => `A script is a class. Values at the top show in the Inspector, and a comment sets their limits:

// Turns round and round
export default class Spin {
  speed = 90; // 0 to 360, degrees a second
  target = null; // object
  bullet = null; // prefab
  color = '#ff8800';
  mode = 'slow'; // slow, fast

  start() { }
  update(dt) { this.object.turnY += rad(this.speed) * dt; }
  hit(other) { if (other === this.game.player) this.object.remove(); }
}

Called by the game: ${EVENTS.map(e => `${e.sig} ${e.about}`).join('. ')}. on_name(data) hears game.send('name', data).
Helpers: ${HELPERS.map(e => e.sig).join(', ')}.
${Object.entries(API)
  .map(([k, a]) => `\nthis.${k}: ${a.about}\n${a.list.map(e => `  ${e.sig}  ${e.about}`).join('\n')}`)
  .join('\n')}

Code turns are in radians, so use rad(90). Multiply speeds by dt. Things can be gone: check find() and player for null.
Other scripts: import { helper } from './Tools.js'. The engine: import { shapes } from 'tachyon'.`,
  world: () => 'The world of a scene, set with {"world": {...}}:\n' + fields(WORLD),
  settings: () => 'The whole game, set with {"settings": {...}}:\n' + fields(SETTINGS),
  material: () => 'How things look. In "mesh", or shared with {"material": name, "to": {...}}:\n' + fields(LOOK),
  library: () =>
    `Ready-made prefabs, added with {"library": name} and then {"add": {"prefab": name, "at": [x, y, z]}}:\n${Object.keys(PROPS).join(', ')}\n\nReady-made scripts, added the same way and then put in "scripts":\n${Object.entries(
      SCRIPTS,
    )
      .map(([k, s]) => `${k}: ${s.about}`)
      .join('\n')}`,
  lists: () =>
    `Shapes: ${Object.keys(SHAPES).join(' ')}\nEffects: ${EFFECTS.join(' ')}\nSounds: ${SOUNDS.join(' ')}\nPerson animations: ${MOVES.join(' ')}\nPlaces on the screen: ${SPOTS.join(', ')}`,
  examples: () => EX.map(([t, c]) => `${t}:\n${JSON.stringify(c)}`).join('\n\n'),
  try: () => `try plays the game very fast without drawing it, and says what happened. Give it steps:
{"wait": 2}   {"hold": "w", "for": 1.5}   {"press": "jump"}   {"goto": "coin-3"} walks or drives the player there, or [x, y, z]
{"tap": "Button"} an object   {"click": "Play again"} a button on the screen   {"until": "game.state.score > 3", "max": 20}
{"check": "game.state.score === 6"}   {"run": "game.player.y"} any code   {"look": [90, 0]} turns the camera   {"shot": true} a picture
You get where the player was, errors with the script and line, what was seen (sounds, effects, scenes) and game.state.`,
  look: () =>
    `look takes a picture of the scene as it is being edited. {"from": [x, y, z], "to": [x, y, z]} places the camera, or {"of": "house"} frames one object, or {"view": "top"}. "labels": true writes the ids on it.`,
  blender: () => `blender makes a 3D model from a Python script. bpy, bmesh, math, random, Vector and mathutils are there already.
The scene starts empty. z is up, 1 = 1 metre, the front faces -y. Stand the model on z = 0 with its middle at x = 0, y = 0. It is exported by itself at the end.
Ready helpers:
  mat(name, "#8a5a2b", metal=0, rough=0.6, glow=0, alpha=1)   a material that looks the same in the game
  paint(obj, material)   bevel(obj, size=0.02, steps=2)   smooth(obj, angle=40)   solid(obj) applies modifiers
  join([a, b, c], "Barrel")   lighter(obj, 3000) fewer triangles
  bake(obj, size=1024, normal=True, high=None)   needed for materials made of nodes (noise, bricks, wood): games only show pictures. With high=detailed_object it copies fine detail onto a simple shape
Make it look good: real proportions, a bevel on every hard edge, 3 to 6 matching materials, small parts that tell what it is (handles, bolts, trims, seams), slightly uneven where nature is. Break big flat areas up.
Keep it light: 500 to 5000 triangles for props, up to 20000 for a main character or a vehicle. Join parts that never move apart.
Animation: rig with an armature or animate objects, 24 frames a second. Each action becomes an animation with its name.
Not possible: files, the internet, other programs, bpy.ops.wm, and import or export commands.
Example: {"name": "crate", "code": "wood = mat('Wood', '#9a6a3c', rough=.8)\\ndark = mat('Dark wood', '#6b4526', rough=.85)\\nbpy.ops.mesh.primitive_cube_add(size=.9, location=(0,0,.5))\\nparts = [bevel(paint(bpy.context.object, wood), .01)]\\nfor x in (-.45,.45):\\n  for y in (-.45,.45):\\n    bpy.ops.mesh.primitive_cube_add(size=1, location=(x,y,.5))\\n    o = bpy.context.object; o.scale = (.12,.12,1); bpy.ops.object.transform_apply(scale=True)\\n    parts.append(bevel(paint(o, dark), .015))\\njoin(parts, 'Crate')"}`,
  unity: () =>
    'If you know another engine:\n' +
    Object.entries(HABITS)
      .map(([k, v]) => `${k}: ${v}`)
      .join('\n'),
};
export const TOPIC_NAMES = Object.keys(TOPICS);
export function help(topic) {
  const t = String(topic || 'start')
    .trim()
    .toLowerCase()
    .replace(/^this\./, '');
  if (TOPICS[t]) return TOPICS[t]();
  const p = Object.keys(PARTS).find(k => k === t || PARTS[k].label.toLowerCase() === t);
  if (p) return `${p}: ${PARTS[p].about}\n${fields(PARTS[p].fields, p === 'mesh' ? [] : [])}`;
  const a = Object.keys(API).find(k => k === t);
  if (a) return `this.${a}: ${API[a].about}\n${API[a].list.map(e => `  ${e.sig}  ${e.about}`).join('\n')}`;
  const s = Object.keys(SCRIPTS).find(k => k.toLowerCase() === t);
  if (s) return SCRIPTS[s].code;
  const h = Object.keys(HABITS).find(k => k.toLowerCase() === t);
  if (h) return `${h}: ${HABITS[h]}`;
  return `There is no page "${topic}". Pages: ${TOPIC_NAMES.join(', ')}, and every part: ${Object.keys(PARTS).join(', ')}`;
}
