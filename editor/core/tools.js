// The tools an AI gets. The helper inside the editor, the server in the desktop app and the online server all use this
// one file, so every AI works the same way and gets the same checks.
import { change, scriptName } from './ops.js';
import { spaceOf, Problem, closest, isObj } from './doc.js';
import { outline, detail, code, search } from './outline.js';
import { help, START, TOPIC_NAMES } from './guide.js';

const str = (description, more) => ({ type: 'string', description, ...more }),
  num = description => ({ type: 'number', description }),
  at3 = description => ({ type: 'array', items: { type: 'number' }, description });
export const TOOLS = [
  {
    name: 'see',
    title: 'See the game',
    reads: true,
    description:
      'Read the game that is open in the editor, as short text. With nothing given: every object with its id, place and parts, plus the scripts, prefabs, materials and files, and anything that needs fixing. Give "what" for a closer look at one object, script, prefab, scene or material. If you have not used Tachyon before, call help first.',
    input: {
      what: str('An id, a name, tag:enemy, a script, a prefab or a scene'),
      find: str('Search everything for a word'),
      space: str('Which scene to list, or prefab:Name. Leave it out for the open one'),
    },
  },
  {
    name: 'change',
    title: 'Change the game',
    description: `Change the game with a list of commands. They happen together: if one is wrong nothing changes, and you get the reason and the fix. Put as many commands in one call as you can. Commands: add, set, remove, move, copy, prefab, material, animation, script, world, settings, scene, library, rename. Examples: {"add": {"name": "Crate", "at": [0, 0.5, 0], "mesh": {"shape": "box", "size": [1, 1, 1], "color": "#b8844f"}, "body": {}}}, {"set": "crate", "to": {"mesh.color": "red"}}, {"copy": "crate", "times": 4, "step": [1.2, 0, 0]}, {"remove": "crate-3"}. Call help for all of them.`,
    input: {
      do: { type: 'array', items: { type: 'object' }, description: 'The commands, in order' },
      why: str('A few words for the undo list, like "Add a bridge"'),
      space: str('Work in another scene, or in prefab:Name'),
    },
    need: ['do'],
  },
  {
    name: 'code',
    title: 'Read or write a script',
    description:
      'Read or write one script. Only "script": gives its text with line numbers. With "code": replaces the whole script or makes a new one. With "edit": changes parts of it. The script is checked for mistakes before it is saved. To put a script on an object, use change: {"set": id, "to": {"scripts": ["Name"]}}. Call help("scripts") first to see what scripts can use.',
    input: {
      script: str('Its name, like Spin'),
      code: str('The whole new text'),
      edit: {
        type: 'array',
        items: {
          type: 'object',
          properties: { find: str('Text that is in the script now, exactly'), put: str('What to put there') },
          required: ['find', 'put'],
        },
        description: 'Small changes',
      },
      on: str('Also put it on this object'),
    },
    need: ['script'],
  },
  {
    name: 'try',
    title: 'Playtest',
    live: true,
    description:
      'Play the game very fast without drawing it, and hear what happened: errors with the script and line, where the player went, what was heard and seen, and game.state. Steps: {"wait": 2}, {"hold": "w", "for": 1}, {"press": "jump"}, {"goto": "coin-3"}, {"tap": "Button"}, {"click": "Play again"}, {"until": "game.state.score > 3", "max": 20}, {"check": "game.state.score === 6"}, {"run": "game.player.y"}, {"shot": true}. Do this after changing scripts or rules.',
    input: {
      do: { type: 'array', items: { type: 'object' }, description: 'The steps. Leave it out to just run the game for 3 seconds' },
      scene: str('Which scene to play'),
    },
  },
  {
    name: 'look',
    title: 'Take a picture',
    live: true,
    reads: true,
    description: 'See a picture of the scene as it is in the editor. Leave everything out to see what the user sees.',
    input: {
      of: str('Frame this object'),
      from: at3('Where the camera is, [x, y, z]'),
      to: at3('What it looks at, [x, y, z]'),
      view: str('A straight view', { enum: ['top', 'front', 'side', 'back'] }),
      labels: { type: 'boolean', description: 'Write the ids on the picture' },
      space: str('A scene, or prefab:Name'),
    },
  },
  {
    name: 'blender',
    title: 'Make a 3D model',
    live: true,
    description:
      'Make a detailed 3D model with a Blender Python script (bpy). Blender runs hidden, and the model goes into the game\'s Assets as a .glb file, with a picture of it for you. Use it for anything the ready shapes can\'t do well: props, furniture, vehicles, creatures, buildings, rigged and animated models. Call help("blender") once before the first one.',
    input: {
      name: str('A name for the model, like barrel. The same name replaces it'),
      code: str(
        "The script. The scene starts empty. z is up, metres, the front faces -y, the floor is z = 0. Don't save or export, that happens by itself",
      ),
      from: str('Start from this model in Assets, to change it'),
    },
    need: ['name', 'code'],
  },
  { name: 'undo', title: 'Undo', description: 'Take back your last changes.', input: { steps: num('How many. 1 when left out') } },
  {
    name: 'help',
    title: 'Manual',
    reads: true,
    description: `The manual. Pages: ${TOPIC_NAMES.join(', ')}, and every part by name, like mesh or player. Start with no page.`,
    input: { page: str('Which page') },
  },
];
// only for AI apps outside the editor: they follow the game that is open, and can open another one
export const GAMES = {
  name: 'games',
  title: 'Your games',
  live: true,
  description:
    'All the games in this editor, and which one is open. Every other tool works on the open game. With "open": opens another game. With "new": makes a new game and opens it. Only open or make a game when the user asks for that.',
  input: {
    open: str('The name of the game to open, or the https address of a .tachyon file to add and open'),
    new: str('A name for a new game'),
    from: str('What the new game starts from. Call games with nothing given to see the choices. Empty 3D when left out'),
  },
};
// The user can open another game while an AI is working. The first change after that is held back, so that nothing meant
// for one game ends up in another
export const writes = (name, a) =>
  name === 'change' || name === 'undo' || name === 'blender' || (name === 'code' && (a?.code !== undefined || !!a?.edit));
export const moved = name => ({
  text: `Nothing was changed, because the user has opened another game: "${name}" is open now. Call see to look at it. If the change is meant for this game, send it again. If it was meant for the other one, ask the user, or open that one with games.`,
  bad: true,
});
export const inGame = (r, name, tool, a) =>
  tool === 'help' || tool === 'games' || (tool === 'see' && !a?.what && !a?.find)
    ? r
    : { ...r, text: `${r.text}\n(In the game "${name}")` };
export const schemaOf = t => ({ type: 'object', properties: t.input, ...(t.need ? { required: t.need } : {}) });
export const forMcp = (off = []) =>
  [...TOOLS, GAMES]
    .filter(t => !off.includes(t.name))
    .map(t => ({
      name: t.name,
      title: t.title,
      description: t.description,
      inputSchema: schemaOf(t),
      annotations: { title: t.title, readOnlyHint: !!t.reads, destructiveHint: false, openWorldHint: false },
    }));
export { START };

const list = v => {
    if (typeof v === 'string') {
      try {
        v = JSON.parse(v);
      } catch {
        throw new Problem('"do" is not valid JSON', 'Send a list of commands, like [{"remove": "crate"}]');
      }
    }
    return v === undefined || v === null ? [] : Array.isArray(v) ? v : [v];
  },
  some = (l, n = 14) => l.slice(0, n).join(', ') + (l.length > n ? ` and ${l.length - n} more` : '');
export function told(r) {
  // what a change did, in a few lines
  const out = [];
  if (r.added.length) out.push(`Added ${some(r.added)}`);
  if (r.touched.length) out.push(`Changed ${some(r.touched)}`);
  if (r.removed.length) out.push(`Removed ${some(r.removed)}`);
  if (r.made.length) out.push(`Made ${some(r.made)}`);
  if (!out.length) out.push('Done');
  return (
    out.join('. ') +
    '.' +
    (r.notes.length
      ? `\nWorth a look:\n${r.notes
          .slice(0, 10)
          .map(n => '- ' + n)
          .join('\n')}`
      : '')
  );
}
const wrong = errors =>
  'Nothing was changed.\n' +
  errors.map(e => `Command ${e.command}${e.did ? ` (${e.did})` : ''}: ${e.problem}${e.fix ? `\n  ${e.fix}` : ''}`).join('\n');

// ctx: { doc, space, selected, commit(result, label), undo(n), try_(o), look(o) }. Gives { text, images, bad }
export async function runTool(name, a, ctx) {
  a = isObj(a) ? a : {};
  try {
    const space = a.space ? spaceName(ctx.doc, a.space) : ctx.space;
    switch (name) {
      case 'see':
        return {
          text: a.find
            ? search(ctx.doc, String(a.find))
            : a.what
              ? detail(ctx.doc, space, a.what)
              : outline(ctx.doc, space, { selected: ctx.selected }),
        };
      case 'help':
        return { text: help(a.page ?? a.topic) };
      case 'change': {
        const cmds = list(a.do ?? a.commands ?? a.ops);
        if (!cmds.length) throw new Problem('There is nothing to do', 'Give "do": a list of commands');
        const r = change(ctx.doc, cmds, { space });
        if (!r.ok) return { text: wrong(r.errors), bad: true };
        await ctx.commit(r, a.why || nameFor(cmds), space !== ctx.space && r.space === space);
        return { text: told(r) };
      }
      case 'code': {
        if (!a.script) throw new Problem('Which script?', `Scripts: ${Object.keys(ctx.doc.scripts).join(', ') || 'none yet'}`);
        if (a.code === undefined && !a.edit)
          return { text: code(ctx.doc, a.script) + (a.on ? '\n(Nothing was changed. To put it on an object use change)' : '') };
        const n = scriptName(a.script),
          cmds = [a.code !== undefined ? { script: n, code: a.code } : { script: n, edit: list(a.edit) }];
        if (a.on) cmds.push({ set: a.on, to: { scripts: { [n.replace(/\.js$/, '')]: {} } } });
        const r = change(ctx.doc, cmds, { space });
        if (!r.ok) return { text: wrong(r.errors), bad: true };
        await ctx.commit(r, `Write ${n}`);
        return { text: told(r) };
      }
      case 'undo':
        return { text: await ctx.undo(Math.max(1, Math.min(50, Math.round(a.steps || 1)))) };
      case 'try': {
        const steps = list(a.do ?? a.steps),
          r = await ctx.try_({ ...(steps.length ? { do: steps } : { seconds: a.seconds ?? 3 }), scene: a.scene, max: a.max });
        const { pictures = [], ...rest } = r;
        return { text: played(rest), images: pictures, bad: rest.errors.length > 0 };
      }
      case 'blender':
        if (!ctx.blender) throw new Problem('Blender is not available here', 'Build it from the ready shapes with change');
        return await ctx.blender(a);
      case 'look': {
        const r = await ctx.look({ ...a, space });
        return { text: r.text || 'Here it is.', images: [r.picture] };
      }
      default:
        throw new Problem(`There is no tool "${name}"`, `Tools: ${TOOLS.map(t => t.name).join(', ')}`);
    }
  } catch (e) {
    if (!(e instanceof Problem) && !e.plain) console.warn(e);
    return { text: `${e.message}${e.fix ? `\n${e.fix}` : ''}`, bad: true };
  }
}
function spaceName(doc, s) {
  s = String(s);
  if (spaceOf(doc, s)) return s;
  if (doc.prefabs[s]) return 'prefab:' + s;
  const all = [...Object.keys(doc.scenes), ...Object.keys(doc.prefabs).map(p => 'prefab:' + p)],
    c = closest(s, all);
  throw new Problem(`There is no scene or prefab "${s}"`, c ? `Did you mean "${c}"?` : `There are: ${all.join(', ')}`);
}
const nameFor = c => {
  const k = Object.keys(c[0])[0];
  return c.length > 1 ? `${c.length} changes` : k[0].toUpperCase() + k.slice(1);
};
function played(r) {
  // a playtest as short text
  const L = [`Played ${r.played} seconds of ${r.scene} in ${r.took}.`];
  for (const s of r.steps) {
    const { step, at, player, picture, ...more } = s,
      m = Object.entries(more)
        .map(([k, v]) => `${k.replace(/_/g, ' ')}: ${typeof v === 'string' ? v : JSON.stringify(v)}`)
        .join(', ');
    L.push(
      `${at}s ${step}${m ? ` → ${m}` : ''}${player ? ` · player at ${player.join(', ')}` : ''}${picture ? ` · picture ${picture}` : ''}`,
    );
  }
  if (r.errors.length) L.push('Errors:', ...r.errors.map(e => '- ' + e));
  else L.push('No errors.');
  if (r.warnings.length) L.push('Warnings:', ...r.warnings.map(e => '- ' + e));
  if (r.logs.length) L.push('Messages:', ...r.logs.map(e => '- ' + e));
  if (r.happened.length) L.push('Heard and seen: ' + r.happened.join(', '));
  if (Object.keys(r.state || {}).length) L.push('game.state: ' + JSON.stringify(r.state));
  return L.join('\n');
}
