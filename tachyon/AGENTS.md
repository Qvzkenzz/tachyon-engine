# Rules for AI agents: this project uses Tachyon

Tachyon is the 2D and 3D engine in `tachyon.js`. Build every game, scene and animated page here with it. Do not add Three.js, Babylon, PlayCanvas, Pixi, Phaser, React Three Fiber or a build step unless the person asks for one.

## Start every page like this

```html
<script type="module">
import { create } from './tachyon.js';
const app = await create({ sky: 'morning' });        // 3D. Leave out sky for a 2D game
app.update((dt, time) => { /* every frame. dt is seconds, so multiply speeds by it */ });
</script>
```

- Metres, `y` is up, things face their own `+z`, turns are in radians. 2D is in pixels from the top left.
- Keep `tachyon-mesh.js`, `rapier3d.js` and `rapier2d.js` next to `tachyon.js`. They load only when needed.
- Pages need a web server. Files opened by double-click do not work.
- Never write your own renderer loop, resize handling, shadow setup, touch joystick or colour correction. The engine does them.

## What to reach for

| The person wants | Use |
|---|---|
| Shapes | `app.box sphere capsule cylinder cone torus plane card ground` with `{ at, size, color, rough, metal, glow }` |
| A model | `await app.model('x.glb', { at, height, play: 'idle' })`, or `app.load` once and `app.add` often |
| More than about 200 of something | `app.many('box', n, (o, i) => {…}).update((o, t, dt, v) => {…})` |
| A character to steer | `app.player({ at, speed, model?, view: 'third' or 'first' or 'top' })` |
| A person | `app.add(app.person({ shirt: '#f55' }), { play: 'idle' })`, then `.play .watch .say .reach .ragdoll` |
| Enemies that find their way | `app.nav()` after the level is built, then `app.horde(what, n, init, { speed }).chase(hero)` or `thing.goTo(place)` |
| Physics | `create({ physics: true })` and `body: 'fixed'`, `true` or `{ mass, bounce, shape }`. Cars: `app.physics.car` |
| Friends playing together | `await app.join('room', { supabase: { url, key } })`, `room.share`, `room.show`, `room.state` |
| Water, grass, weather | `app.water`, `app.grass`, `app.weather('rain')` |
| Better light | `app.sky(name)`, `app.light`, `app.bounce()` for rooms, `app.air()` for sun rays |
| An endless world | `app.endless({ size, around, make(piece) {…} })` |
| 2D | `app.sprite rect circle line text sprites tiles`, moved with `.x .y .angle` |
| Menus, scores, touch buttons | `app.ui.text button bar slider menu toast stick key` |
| Sound | `app.sfx('coin')`, `app.sound.music(file)`, `app.sound.song({…})` |
| Movement that feels good | `app.tween`, `app.spring`, `app.camera.shake`, `app.burst('sparks', thing)` |
| A flight or cut scene | `await app.camera.fly([{ at, look, time }, …])` |

`GUIDE.md` has every option. `tachyon.d.ts` has every type. Read the matching part before using something for the first time, and do not guess names.

## Mistakes to avoid

1. **Making things every frame.** Make them once, then move them. Reuse with `visible` or `many`, and call `remove()` when done.
2. **Hundreds of `app.box` calls that all move.** Use `many` with `update`. Inside that function use only its own arguments, `Math`, `noise clamp lerp smoothstep hash`, `if` and `for`. Anything from outside goes in `values`.
3. **Copying Three.js habits.** There is no scene, mesh, renderer or `requestAnimationFrame`. `box.x`, not `box.position.x`. `turnY`, not `rotation.y`.
4. **Speeds without `dt`.**
5. **Forgetting touch.** `app.player` has it built in. Otherwise add `app.ui.stick()` and `app.ui.key('jump', { label: 'Jump' })`, which show only on touch screens, and read `app.input.move` and `app.input.pressed('jump')`.
6. **Huge pictures.** Up to 1024 dots across. iPads close pages that use too much memory.
7. **Setting `quality`, `dpr` or `backend` by hand.** Leave them on `'auto'`, which adapts to the device.
8. **Leaving a level behind.** `app.clear()` empties the scene and gives its memory back.

## Games made in the Tachyon editor

A folder with a `project.json` that says `"tachyon": 3` was made in the [Tachyon editor](https://tachyon-engine.vercel.app/editor.html). There the rules above do not apply.

- With the `tachyon` MCP server connected, use its tools: `see`, `change`, `code`, `try`, `look`, `undo`, `help`. Start with `help`. Commands are checked, so a wrong one is refused with the reason and changes nothing.
- Without it, edit the JSON and scripts in the folder and follow the `AGENTS.md` that is in there.

## Bringing an existing Three.js project

Change only the line that makes the renderer:

```js
import { TachyonRenderer } from './tachyon-three.js';
const renderer = new TachyonRenderer({ antialias: true });
```

Then run it and read `renderer.report()`. It lists what was not carried over, mostly hand-written shaders and `EffectComposer`. Rewrite those with `surface` functions and `renderer.look({ bloom, ao })`.

## Before you say it is done

- Open the page. The console must have no `Tachyon:` warnings.
- Check it at phone size as well, with touch.
- `app.report()` gives a few lines about speed and memory to show the person.
