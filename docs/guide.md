# Tachyon guide

Tachyon is a 2D and 3D engine for the web. You write ordinary JavaScript. The engine draws with WebGPU or WebGL 2, whichever suits the device, and a small WebAssembly program does the sorting, light and crowds.

## Start

Put the engine files next to your page, then write this:

```html
<script type="module">
import { create } from './tachyon.js';

const app = await create({ sky: 'morning' });
app.ground({ size: 600, color: '#8fb56a' });

const box = app.box({ at: [0, 1, 0], size: 1.5, round: 0.1, color: 'tomato' });
app.camera.at(4, 3, 7).look(0, 1, 0).orbit();

app.update(dt => { box.turnY += dt; });
</script>
```

Pages that load modules must come from a web server, not from a double-clicked file. `npx serve` in the folder is enough while you work. Any static host works when you publish.

### create(where, options)

`where` can be left out for a full-page app, or be an element, a canvas, or a selector like `'#game'`.

| Option | What it does | Normal value |
|---|---|---|
| `sky` | A sky name, colour or settings. See Sky and light. | `'day'` once there is something 3D |
| `physics` | `true`, or `{ gravity: -14 }`, or `{ flat: true }` for 2D | off |
| `quality` | `'auto'`, `'low'`, `'medium'`, `'high'`, `'ultra'` | `'auto'`: medium on phones and tablets, high elsewhere. If pictures run late, the 3D picture gets a little smaller and is sharpened back up |
| `backend` | `'auto'`, `'webgpu'`, `'webgl'` | `'auto'`: WebGL 2 on iPhone and iPad, WebGPU elsewhere if there is one |
| `guard` | If a phone closed the page because it ran out of memory, start lighter next time | `true` |
| `squeeze` | On phones and tablets, once pictures take more than 96 MB, pack the rest to a quarter of the memory | `true` |
| `lazy` | Only draw when something changed. Good for apps, saves battery. | `false` |
| `scroll` | Let the page scroll when a finger drags up and down on the canvas | `false` |
| `transparent` | Let the page show through | `false` |
| `maxFps` | Cap the frame rate | none |
| `start` | `false` to call `app.start()` yourself | `true` |

You can also set `shadows`, `shadowSize`, `cascades`, `shadowDistance`, `msaa`, `post`, `ao`, `dpr`, `lodBias` and `occlusion` one by one.

## Things

Every call gives back a thing you can move, turn, colour and remove.

```js
app.box({ at: [0, 1, 0], size: [2, 1, 4], color: '#ff5a36' });
app.box({ size: [8, 1, 3], bevel: 0.15 });      // soft edges of a real width
app.sphere({ size: 2 });  app.capsule({ tall: 2 });  app.cylinder();  app.cone();
app.torus({ tube: 0.1 }); app.plane();  app.card();  app.empty();
app.ground({ size: 100, detail: 120, height: (x, z) => Math.sin(x * 0.1) * 3 });
app.shape({ p: [/* x, y, z */], i: [/* triangles */] });   // your own
```

Everything you can set in the options you can also change later:

| Property | Meaning |
|---|---|
| `x`, `y`, `z`, `at(x, y, z)`, `pos` | Place, relative to the parent if it has one |
| `world` | Place in the world, `[x, y, z]` |
| `turnX`, `turnY`, `turnZ`, `q` | Turn in radians, or as a quaternion |
| `turn(x, y, z)`, `spin(axis, angle)`, `face(target)` | Turn by an amount, round an axis, or towards something |
| `move(forward, right, up)`, `forward`, `right` | Move the way it faces |
| `scale`, `size` | One number for all, or `[w, h, d]` |
| `color`, `alpha`, `visible`, `shadow` | Looks |
| `paint({ rough, metal, glow … })` | Change its material |
| `add(child, x, y, z)`, `detach()` | Children move with their parent |
| `hold(bone, child)` | Put something in a character's hand |
| `distanceTo(other)`, `remove()`, `gone` | Useful in games |

Units are metres and `y` is up. A thing faces along its own `+z`.

### Thousands of things

`many` makes lots of copies at once, and `update` moves them all. You write a plain function. The engine turns it into a program for the graphics chip, so 100,000 things cost your app about the same as ten.

```js
const birds = app.many('cone', 20000, (o, i) => {
  o.x = (Math.random() - 0.5) * 200; o.y = 10 + Math.random() * 20; o.z = (Math.random() - 0.5) * 200;
  o.color = i % 2 ? 'white' : 'coral';
  o.speed = 0.5 + Math.random();          // your own numbers are kept for each one
});

birds.update((o, t, dt, v) => {
  o.x = o.home.x + Math.sin(t * o.speed) * v.reach;
  o.turnY = t * o.speed;
}, { values: { reach: 6 } });

birds.set({ reach: 12 });                  // change a value from outside
```

Inside the function you have `o.x y z scale turnX turnY turnZ`, `o.r g b alpha`, `o.home` (where it started), `o.i`, `o.n`, any numbers you added, the time `t`, the step `dt` and your values `v`. You can use `Math`, `if`, `for`, `let` and `const`, plus `noise(x, y, z)`, `clamp`, `lerp`, `smoothstep` and `hash`. If you use something the chip can't do, the engine says so in the console and runs it as normal JavaScript.

`many` takes a shape name, a mesh, or a loaded model. `group.each(fn)` lets you change them one by one from normal code.

## Materials

```js
app.sphere({ color: '#fff', rough: 0.1, metal: 1 });          // mirror
app.box({ map: 'wood.jpg', normalMap: 'wood-n.jpg', tile: 2 }); // pictures
app.sphere({ color: 'red', coat: 1, coatRough: 0.05 });         // car paint
app.sphere({ glow: '#fa0', glowPower: 3 });                     // light it from inside
app.sphere({ toon: 3 });                                        // cartoon shading
```

All of them: `color`, `alpha`, `rough`, `metal`, `glow`, `glowPower`, `map`, `normalMap`, `roughMap`, `glowMap`, `aoMap`, `bump`, `ao`, `cut` (hide pixels below this alpha), `see` (see-through), `sides: 2`, `unlit`, `toon`, `leaf` (0 to 1, for leaves and grass: light shines through), `coat`, `coatRough`, `tile`, `offset`. Pictures can be file names, canvases, or things from `app.load`.

### Your own look

`surface` runs for every pixel and `shape` for every corner. They are plain functions, translated the same way as `update`.

```js
app.sphere({
  surface: (s, t) => { if (Math.sin(s.y * 20 + t * 3) > 0) { s.r = 1; s.g = 0.3; s.b = 0.1; s.glow = 1; } },
  shape: (p, t) => { p.x += Math.sin(p.y * 6 + t * 2) * 0.1; },
});
```

A surface has `x y z`, `u v`, `nx ny nz`, `r g b a`, `rough`, `metal`, `glow` (or `glowR glowG glowB`) and `ao`. A shape has `x y z`, and can read `nx ny nz`, `u v` and `i`.

Numbers you want to change while it runs go in `values`, and arrive as the third argument:

```js
const lava = app.material({ values: { heat: 1 }, surface: (s, t, v) => { s.r = v.heat; s.glow = v.heat * 2; } });
lava.set({ values: { heat: 0.3 } });
```

## Sky and light

```js
app.sky('sunset');     // day, morning, sunset, dusk, night, overcast, clear, space, studio
app.sky({ time: 17.5, clouds: 0.6, haze: 2 });
app.sky('studio.hdr'); // a photo of a place
app.sky('#1b2a3a');    // just a colour
app.fog(0.01, { color: '#cde', height: 0.05 });  // outdoor skies start with a little; 0 is none
app.light({ x: 2, y: 4, z: 1, color: 'orange', power: 30, radius: 15 });      // lamp
app.light({ x: 0, y: 6, z: 0, at: [0, 0, 0], angle: 0.5, shadow: true });     // spotlight
app.look({ exposure: 1, bloom: 0.06, vignette: 0.2, saturation: 1.1, contrast: 1.04, tone: 'film' });
```

The sky lights the scene and shows up in reflections. The sun casts soft shadows. Up to 255 lamps can shine at once, and up to 4 spotlights can cast shadows.

## Models and animation

```js
const hero = await app.model('hero.glb', { at: [0, 0, 0], height: 1.8, play: 'idle' });
hero.play('run', { fade: 0.2 });
hero.play('jump', { loop: false });
hero.on('end', () => hero.play('idle'));
console.log(hero.clips);                      // the animations in the file
const crowd = app.many(await app.load('hero.glb'), 500, o => { /* place each one */ }, { play: 'walk' });
```

`.glb` and `.gltf` files load, with skeletons, pictures, vertex colours and meshopt compression. Simpler versions for far away are made for you. Face shapes work too, see People. Not supported yet: Draco and KTX2. `model.free()` gives a model's memory back once its things are removed.

## A player in one line

```js
const hero = app.player({ at: [0, 0, 0], speed: 4.5, look: { shirt: 'tomato' } });
const mine = app.player({ model: await app.load('hero.glb'), height: 1.8, view: 'first' });
hero.act('punch');            // one move, then back to walking
hero.frozen = true;           // no steering for now
```

Keys, gamepad and touch controls, the camera, walking up steps, jumping and the right animation all come with it. `view` is `'third'`, `'first'` or `'top'`. It works without physics; with `physics: true` it also pushes things. Your own model needs clips with names like idle, walk, run and jump.

## People

```js
const guard = app.add(app.person({ shirt: '#334155', hair: '#111' }), { at: [3, 0, 0], play: 'idle' });
guard.watch(hero);                                 // turns the head to follow someone
guard.say('Halt! Who goes there?');                // speech bubble, and the mouth moves
guard.reach('hand right', lever);                  // puts a hand on something
guard.talk(sound.play({ meter: true }));           // mouth follows a recorded voice
guard.ragdoll({ push: [0, 2, -4] });               // goes limp, needs physics. guard.getUp() ends it
face.morph({ smile: 0.8, blink: 1 });              // shape keys in your own model. face.morphs lists them
```

`app.person()` is a ready-made character with idle, walk, run, jump, fall, wave, punch, dance, cheer, sit, aim, hit and die. Give it to `add`, `many`, `horde` or `player`. Looking, talking, reaching and ragdolls also work on your own models if the bones have usual names.

## Finding a way, and hordes

```js
app.nav({ radius: 0.4 });                          // once the level is built
await guard.goTo([10, 0, 4], { speed: 3 });        // walks there, round walls
guard.goTo(hero, { near: 2 });                     // keeps following
const spot = app.ways.random(hero, 12);            // somewhere to stand within 12 metres

const horde = app.horde(app.person({ skin: '#94b86b' }), 1000, s => {
  [s.x, s.y, s.z] = app.ways.random();
  s.speed = 1.5 + Math.random();
}, { play: 'walk', radius: 0.35 }).chase(hero);

for (const i of horde.near(hero, 3)) horde.kill(i);
horde.blast(hero, 6, 12);                          // throws them back
horde.spawn(spot);                                 // brings one back
horde.on('reach', i => hurt(1));
```

A horde can be shapes, models or pictures. With a picture it is flat, for 2D games: `app.horde(image, 2000, init, { speed: 60, radius: 14 }).chase(ship)`. Call `app.nav().update()` after walls come or go.

## Water, grass and weather

```js
const sea = app.water({ size: 400, waves: 0.8, long: 16, clear: 4, foam: 0.6 });
sea.float(boat);                                   // rides the waves, or is pushed up if it has a body
sea.heightAt(x, z);                                // for swimming and splashes
app.water({ size: [12, 6], waves: 0.02, mirror: true });          // a pool with real reflections

app.grass({ on: ground, size: 60, count: 80000, bend: [hero], where: (x, z, y) => y > 0.2 });
app.weather('storm');                              // rain, puddles, wet floors, lightning. Also 'rain', 'snow', 'clear'
```

## Light that bounces, sun rays, mirrors

```js
await app.bounce().ready;                          // light bounces off walls and floors
app.air(0.6);                                      // rays of sunlight in the mist
app.mirror({ at: [0, 1.5, -4], size: [3, 2] });
app.mirror({ floor: true, size: [10, 10], strength: 0.5 });       // a polished floor
app.minimap(hero, { wide: 60 });
const cam = app.eye({ from: [8, 5, 8], to: [0, 0, 0] });          // a second camera
app.plane({ map: cam, unlit: true, size: [3, 1, 2], turnX: Math.PI / 2 });        // its picture on a screen
door.outline = true;  app.outlines({ color: 'white', width: 3 });
app.trail(sword, { color: '#8fe3ff', at: [0, 1, 0] });
app.mark(app.raycast(from, dir), { size: 0.2 });   // a bullet hole
gun.inHands = true;                                // drawn in front, so it never pokes into walls
await app.splat('garden.ply', { height: 3 });      // a scanned place, as soft dots
```

Bounced light is worked out from the things that stand still, on a processor core of its own, so the game doesn't wait. It is worked out again when the sun or lamps change. Mirrors and extra cameras draw the scene once more, so use them sparingly on phones. There can be four at once.

## Playing together

```js
const room = await app.join('beach', { name: 'Sam', supabase: { url: 'https://xyz.supabase.co', key: 'public key' } });

room.show('hero', (player, data) => app.add(app.person({ shirt: data.color }), { play: 'idle' }));
room.share(hero, 'hero', { color: 'tomato' });     // everyone else sees mine move

room.send('shoot', { x: 3 });                      // to everyone, or room.send('hi', 1, player)
room.on('shoot', (data, player) => { });
room.on('join', player => app.ui.toast(player.name + ' is here'));
room.state.score = 5;                              // shared with everyone, and with people who join later
if (room.isHost) spawnEnemies();                   // one player at a time is the host
```

Any free Supabase project works: only its address and public key are needed, no tables. Players then connect straight to each other where their networks allow it. `socket: 'wss://...'` uses your own server instead, which only has to pass each message on to the others in the room. With neither, rooms join tabs of the same browser, which is handy for testing. Everyone's browser is trusted, so don't use this alone where cheating would matter.

## Worlds without an edge

```js
app.endless({
  size: 60, around: hero, far: 2,
  make(piece) {                                    // called for each new square
    piece.ground({ color: '#8fae6b' });
    piece.box({ at: [piece.random() * 60, 1, 20], size: 2 });
  },
});
```

`piece` makes the same things as `app`, counted from its own corner, and takes them away together. `piece.random()` gives the same numbers for the same square every time. `line: 'z'` makes a road instead of a field.

## Camera

```js
app.camera.at(0, 5, 10).look(0, 1, 0);
app.camera.orbit([0, 1, 0], { distance: 8 });                    // drag to turn, pinch or scroll to zoom
app.camera.follow(hero, { distance: 7, height: 3 });             // stays behind
app.camera.follow(hero, { distance: 7, drag: true });            // the player looks around
app.camera.first(hero, { height: 1.6 });                         // through their eyes
app.camera.shake(0.3);
await app.camera.fly([{ at: [20, 8, 0], look: [0, 0, 0], time: 3 }, { at: [0, 3, 8] }]);   // a flight past each stop
app.camera.fov = 50;  app.camera.ortho = 20;                     // ortho: height of a flat view
```

`camera.relative()` turns stick or key movement into world directions, `[x, z]`. `camera.screen(thing)` gives its place on screen. `camera.ground(px, py)` gives the floor under a finger.

## Input

```js
if (app.input.down('left')) …            // held now
if (app.input.pressed('jump')) …         // started this frame
const { x, y } = app.input.move;         // WASD, arrows, left stick or the on-screen stick
app.input.map({ jump: ['space', 'pad a'], dash: ['shift', 'pad x'] });
app.input.on('tap', e => { console.log(e.x, e.y, e.hit?.thing); });

box.on('tap', () => {});  box.on('drag', (dx, dy, p) => {});  box.on('over', () => {});
```

Built-in actions are `jump`, `fire`, `use`, `run` and `pause`. Things can listen for `tap`, `press`, `release`, `over`, `out`, `drag`, `hit`, `leave`, `jump`, `land` and `end`.

## Physics

```js
const app = await create({ physics: true });
app.ground({ size: 100, body: 'fixed' });
const ball = app.sphere({ y: 5, body: { bounce: 0.6, mass: 2 } });
ball.on('hit', (other, speed) => app.sfx('hit'));
ball.push(0, 5, 0);  ball.hop(6);  ball.velocity = { x: 0, y: 0, z: 0 };
```

`body` is `'fixed'`, `'moving'` (you move it, others react), `true` for falling, or settings: `type`, `shape` (`box`, `sphere`, `capsule`, `cylinder`, `cone`, `hull`, `pieces`, `fit`), `mass`, `bounce`, `friction`, `drag`, `spinDrag`, `gravity`, `sensor`, `fast`, `upright`, `lock`, `group`, `hits`. Move `'moving'` bodies inside `app.fixed(() => …)`, which runs with every physics step.

```js
const walker = app.physics.walker(hero, { jump: 9 });
app.update(() => {
  const [x, z] = app.camera.relative(); walker.move = [x * 5, z * 5];
  if (app.input.pressed('jump')) walker.jump();
});

const car = app.physics.car(body, { power: 30 });
app.update(() => car.drive(app.input.move.y, app.input.move.x));

app.physics.ray([0, 5, 0], [0, -1, 0], 20);        // { thing, distance, point, normal } or null
app.physics.near([0, 0, 0], 5);                    // things close by
app.physics.blast([0, 0, 0], 6, 20);               // an explosion
app.physics.join(door, wall, { type: 'hinge', at: [1, 1, 0] }); // also ball, fixed, slide, rope, spring
```

The physics file is about 1.7 MB zipped and only loads when you turn physics on.

## 2D

Pixels from the top left, drawn over any 3D. Leave out `sky` and everything 3D and the engine skips it.

```js
const hero = app.sprite('hero.png', { x: 200, y: 150, w: 64, cols: 6, rows: 2 });
hero.play([0, 1, 2, 3], 12);                                   // frames, frames a second
app.rect({ x: 100, y: 60, w: 160, h: 48, radius: 12, color: 'white', shadow: 14 });
app.circle({ x: 60, y: 60, r: 20, color: 'gold', border: 3, borderColor: 'brown' });
app.line([0, 0, 50, 80, 120, 40], { width: 6, color: 'teal' });
const score = app.text('0', { x: 200, y: 40, size: 40, outline: 3 });
score.text = '10';
app.view.x += 5;  app.view.zoom = 2;                           // the 2D camera
app.sprites(50000, picture, (o, i) => { o.x = …; }).update((o, t) => { o.x = o.home.x + Math.sin(t + o.i) * 20; });
app.label(thing, 'Shop');                                      // text that floats over a 3D thing
```

Add `screen: true` to keep something still while the view moves. 2D physics is `create({ physics: { flat: true } })`, with `body` on sprites, rectangles and circles.

### Tile maps

```js
const map = app.tiles({
  size: 32,
  map: `
#########
#...o...#
#..###..#
#########`,
  tiles: { '#': { color: '#475569', solid: true }, o: { color: 'gold' } },
});
const hit = map.move(hero, vx * dt, vy * dt, 24, 30);      // stops at walls
if (hit.down) onFloor = true;
map.find('o');  map.at(x, y);  map.solid(x, y);
```

With a picture sheet: `app.tiles({ image, cols: 8, from: 16, size: 32, map: [[0, 1, 1, 2]], solid: [1] })`.

## Buttons, text and touch controls

Real HTML on top of the picture, so it is sharp, works with screen readers and fits phones.

```js
const { ui } = app;
ui.theme({ color: '#ff5a36', round: 16, font: 'Archivo' });
const coins = ui.text('0', { at: 'top left', size: 24 });   coins.set('5');
ui.button('Pause', () => {}, { at: 'top right' });
const health = ui.bar({ at: 'top', value: 1 });             health.value = 0.4;
ui.slider('Volume', { at: 'left', change: v => { app.sound.volume = v; } });
ui.menu('Paused', { Resume: () => app.resume(), Quit: () => {} });
ui.toast('Saved');
ui.stick();  ui.key('jump', { label: 'Jump' });              // only shown on touch screens
```

Places are `top left`, `top`, `top right`, `left`, `center`, `right`, `bottom left`, `bottom` and `bottom right`. There is also `toggle`, `field`, `image`, `panel` and `fade`.

## Sound

```js
app.sfx('coin');   // jump coin hit explosion laser power click step land lose win whoosh splash pop ring boing
app.sfx({ wave: 'square', from: 200, to: 800, time: 0.2 });    // make your own
const bark = await app.load('bark.mp3');
bark.play({ at: dog, volume: 0.8, vary: 0.1 });                // comes from where the dog is
app.sound.music('theme.mp3');
app.sound.song({ bpm: 110, tracks: [{ wave: 'triangle', notes: 'c4 e4 g4 e4' }] });
app.sound.muted = true;
```

Browsers only allow sound after the first tap or key. The engine waits for that by itself.

## Effects and time

```js
app.burst('confetti', thing);   // sparks dust smoke fire magic confetti stars splash ring bubbles snow rain
const fire = app.emitter('fire', torch, { rate: 40 });        fire.on = false;
app.tween(box, { y: 3, color: 'gold' }, { time: 0.5, ease: 'back' });
app.spring(box, { scale: 1.2 });
app.after(2, () => {});   const stop = app.every(1, () => {});   await app.wait(0.5);
app.update((dt, t) => {});   app.pause();   app.resume();   app.speed = 0.3;   // slow motion
app.save('best', 120);   app.saved('best', 0);                 // kept in this browser
app.clear();                                                    // empty the scene, ready for the next level
```

Eases are `linear`, `in`, `out`, `inOut`, `back`, `elastic` and `bounce`.

## Loading

`app.load` takes one file or a list and picks the right reader: models, pictures, sounds, `.hdr` skies, fonts, JSON and text. `app.loading` has `done` and `total` for a progress bar. It also opens a file the player picked or dropped: `await app.load(input.files[0])`.

```js
const [level, music, map] = await app.load(['level.glb', 'theme.mp3', 'map.json']);
```

## Bringing a Three.js project

```js
import { TachyonRenderer } from './tachyon-three.js';
const renderer = new TachyonRenderer({ antialias: true });        // was: new THREE.WebGLRenderer(...)
```

Everything else stays as it is: your scene, models, controls, animation and raycasting still come from Three.js. Tachyon takes over the drawing and joins up matching things by itself, so a scene of thousands of meshes takes a handful of draws.

- `renderer.report()` lists what could not be carried over. Hand-written shaders, `EffectComposer` passes, render targets, wireframes and VR are the main ones.
- `renderer.look({ bloom: 0.08, ao: 0.8 })` replaces finishing passes.
- `renderer.app` is the whole of Tachyon, so `renderer.app.water()`, `grass()`, `bounce()` and `horde()` work in the same scene. Wait for `await renderer.ready` first.

## iPhones and iPads

- Leave `quality` on `'auto'`. Tablets and phones get a mode that uses about half the memory traffic.
- They start with WebGL 2, because Safari's WebGPU lost memory with every picture until late 2026. `backend: 'webgpu'` asks for it anyway.
- Pictures are what fill the memory. 1024 dots across is plenty for most things.
- `app.report()` gives a few lines about how it is running, and `check.html` tests a device in about a minute.
- `app.clear()` between levels also gives back unused shapes, looks and pictures. `app.tidy()` does only that.

## Going fast

- Use `many` for anything there are more than a few hundred of.
- Share materials: things with the same settings and pictures are drawn together. Colour can differ for free.
- Prefer `update` functions that run on the chip. The console tells you when one can't.
- `quality: 'auto'` is right for most games. For an app that mostly sits still, use `lazy: true`.
- Things hidden behind other things are skipped in big scenes when that saves time. `occlusion: false` turns it off.

## What it can't do yet

VR, Draco and KTX2 files, split screen, and native app builds are not included. You can wrap a page as an app with tools such as Capacitor.
