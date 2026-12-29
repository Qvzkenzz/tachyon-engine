// Short, complete programs. The Learn section runs them, and the download has each one as a page.
export const examples = [
  { id: 'meadow', name: 'Meadow', about: 'A player, grass that bends round your feet, water, trees and a small map.', code: `import { create, noise } from 'tachyon';

const app = await create({ sky: 'morning' });
const hill = (x, z) => noise(x * 0.06, 0, z * 0.06) * 5 - Math.max(0, x - 10) * 0.3 - 1.4;

const land = app.ground({ size: 160, height: hill, color: '#7f9a4c', rough: 1 });
const hero = app.player({ at: [-12, 4, 12], speed: 4.5, look: { shirt: '#ff5a36' } });

app.water({ at: [0, -0.4, 0], size: 300, color: '#0b5568', waves: 0.18, clear: 4 });
app.grass({ on: land, size: 60, tall: 0.5, bend: [hero], where: (x, z, y) => y > 0.1 });

for (let i = 0; i < 40; i++) {
  const x = Math.sin(i * 2.4) * (12 + i * 1.2), z = Math.cos(i * 2.4) * (12 + i * 1.2), y = hill(x, z);
  if (y < 0.4) continue;
  app.cylinder({ at: [x, y + 0.9, z], size: [0.45, 2, 0.45], color: '#6b4a2f' });
  app.cone({ at: [x, y + 3.2, z], size: [2.6, 3.6, 2.6], color: '#2f6b3a' });
}

app.minimap(hero, { wide: 60 });
app.ui.text('WASD or stick to walk, Shift to run, Space to jump', { at: 'bottom' });
` },
  { id: 'horde', name: 'Horde', about: 'A thousand walkers find their way round the walls to you.', code: `import { create } from 'tachyon';

const app = await create({ sky: { sun: [14, 60], haze: 2 } });
app.ground({ size: 90, color: '#b39f7c', rough: 1 });
for (let i = 0; i < 26; i++) app.box({
  at: [Math.sin(i * 2.4) * (7 + i), 1.2, Math.cos(i * 2.4) * (7 + i)], size: [6, 2.4, 0.8],
  turnY: i * 1.3, color: i % 3 ? '#8d6a52' : '#a9744f',
});
app.nav();                                      // works out where can be walked

const hero = app.player({ speed: 6, look: { shirt: '#ff5a36' }, camera: { distance: 11, height: 8 } });
const undead = app.person({ skin: '#94b86b', shirt: '#4b5563', trousers: '#3b2f2f', hair: '#1f2937' });

const horde = app.horde(undead, 1000, (s, i) => {
  const [x, y, z] = app.ways.random();
  s.x = x; s.y = y; s.z = z; s.speed = 1.5 + Math.random() * 1.5;
}, { play: 'walk', radius: 0.35 }).chase(hero);

const count = app.ui.text('', { at: 'top', size: 22, weight: 800 });
app.input.on('tap', () => blast());
app.ui.key('blast', { label: 'Blast' });
const blast = () => {
  for (const i of horde.near(hero, 5)) horde.kill(i);
  app.burst('sparks', [hero.x, 1, hero.z], { count: 60 });
  app.camera.shake(0.4);
  app.sfx('explosion');
};
app.update(() => {
  if (app.input.pressed('blast') || app.input.pressed('e')) blast();
  count.set(horde.alive + ' left. Tap or press E to blast');
});
` },
  { id: 'boat', name: 'Boats in a storm', about: 'Real waves, things that float, rain and lightning.', code: `import { create } from 'tachyon';

const app = await create({ sky: 'overcast' });
const sea = app.water({ size: 400, color: '#0a3d4c', waves: 1.1, long: 18, speed: 1.2, foam: 0.6, clear: 3 });
app.fog(0.012);

const boats = [];
for (let i = 0; i < 6; i++) {
  const hull = app.box({ at: [Math.sin(i * 2) * 9, 0, i * -7 + 6], size: [2, 1.1, 5], bevel: 0.3, color: ['#c2410c', '#f5f5f4', '#1d4ed8'][i % 3] });
  hull.add(app.box({ size: [1.4, 1.2, 1.6], bevel: 0.1, color: '#fef3c7' }), 0, 1.1, 0.6);
  hull.add(app.cylinder({ size: [0.14, 3, 0.14], color: '#78350f' }), 0, 2, -1);
  sea.float(hull, { up: 0.15, yaw: () => i + Math.sin(app.time * 0.2 + i) * 0.4 });
  boats.push(hull);
}
app.light({ color: '#ffd28a', power: 14, radius: 14 }).follow(boats[0], 0, 2, 0);

app.weather('storm');
app.camera.orbit(boats[0], { distance: 15, tilt: 0.22, yaw: 0.6, low: 0.08 });
` },
  { id: 'room', name: 'Bounced light', about: 'Sun comes in at the window and bounces round the whole room. Switch it off to see the difference.', code: `import { create } from 'tachyon';

const app = await create({ sky: { sun: [34, 38], clouds: 0.2 } });
const wall = (at, size, color) => app.box({ at, size, color, rough: 0.95 });
wall([0, -0.1, 0], [9, 0.2, 9], '#c7a583');                         // floor
wall([0, 4.1, 0], [9, 0.2, 9], '#f6f1ea');                        // ceiling
wall([-4.1, 2, 0], [0.2, 4.4, 8.4], '#dd7760');                   // left
wall([0, 2, -4.1], [8.4, 4.4, 0.2], '#f3ece2');                   // back
for (const [y, h] of [[0.35, 0.9], [3.75, 0.9]]) wall([4.1, y, 0], [0.2, h, 8.4], '#2f9c86');  // right, with a long window
for (const z of [-3.6, -1.2, 1.2, 3.6]) wall([4.1, 2, z], [0.2, 2.6, z % 3.6 ? 0.15 : 1.2], '#2f9c86');

app.box({ at: [-1.9, 0.36, -2.4], size: [2.6, 0.72, 1.2], round: 0.2, color: '#f0e7d8' });  // sofa
app.box({ at: [-1.9, 0.75, -3.05], size: [2.6, 1.5, 0.4], round: 0.3, color: '#f0e7d8' });
app.cylinder({ at: [0.9, 0.55, -0.9], size: [1.5, 0.12, 1.5], color: '#fbfaf7' });          // table
app.cylinder({ at: [0.9, 0.25, -0.9], size: [0.2, 0.5, 0.2], color: '#5b4636' });
app.sphere({ at: [0.9, 0.97, -0.9], size: 0.72, color: '#ffb52e', rough: 0.3 });
app.sphere({ at: [-3.3, 0.35, -0.9], size: 0.7, color: '#ffffff', glow: '#ffb46b', glowPower: 1.6 }); // lamp

app.bounce({ box: [[-3.95, 0.05, -3.95], [3.95, 3.95, 3.95]], step: 0.6 });
app.look({ ao: 1, exposure: 1.25 });
app.camera.fov = 62;
app.camera.orbit([-0.4, 1.5, -1.2], { distance: 5, tilt: 0.1, yaw: 0.1, min: 2, max: 5 });

let on = true;
app.ui.button('Bounced light: on', function () {
  on = !on;
  app.world.gi = on ? app.lit.gi : null;
  this.textContent = 'Bounced light: ' + (on ? 'on' : 'off');
}, { at: 'top' });
` },
  { id: 'first', name: 'First scene', about: 'A sky, some ground and a box you can tap.', code: `import { create } from 'tachyon';

const app = await create({ sky: 'morning' });
app.ground({ size: 600, color: '#9cbf73', rough: 1 });

const box = app.box({ at: [0, 1, 0], size: 1.6, round: 0.1, color: '#ff5a36' });
app.sphere({ at: [-2.6, 0.8, -1], size: 1.6, color: 'white', metal: 1, rough: 0.08 });
app.torus({ at: [2.6, 1.1, -1], size: 2, color: '#12a59d', coat: 1 });

box.on('tap', () => {
  app.tween(box, { y: 3 }, { time: 0.35, yoyo: true });
  app.burst('stars', box);
  app.sfx('boing');
});

app.camera.orbit([0, 1, 0], { distance: 9, tilt: 0.35, yaw: 0.5 });
app.update(dt => { box.turnY += dt; });
` },
  { id: 'crowd', name: '20,000 fish', about: 'One plain function moves them all on the graphics chip.', code: `import { create } from 'tachyon';

const app = await create({ sky: { sun: [40, 60], tint: '#7fd0ff' } });
app.fog(0.02, { color: '#1c7ea6' });
app.look({ saturation: 1.2 });

const fish = app.many('cone', 20000, (o, i) => {
  o.ring = 6 + Math.random() * 26;       // your own numbers, kept for each fish
  o.start = Math.random() * 6.28;
  o.high = (Math.random() - 0.5) * 16;
  o.speed = 0.15 + Math.random() * 0.25;
  o.size = [0.22, 0.7, 0.1];
  o.color = ['#ff7a4d', '#ffd24d', '#ffffff', '#34c3b5'][i % 4];
}, { rough: 0.3 });

fish.update((o, t, dt, v) => {
  const a = o.start + t * o.speed, wide = o.ring + Math.sin(a * 3 + o.high) * v.wave;
  o.x = Math.cos(a) * wide;
  o.z = Math.sin(a) * wide;
  o.y = o.high + Math.sin(a * 5 + o.i) * 0.6;
  o.turnZ = -1.57;                       // nose forward
  o.turnY = -a - 1.57;
}, { values: { wave: 3 } });

app.ui.slider('Wave', { at: 'bottom', min: 0, max: 12, value: 3, change: wave => fish.set({ wave }) });
app.camera.orbit([0, 0, 0], { distance: 44, tilt: 0.25, auto: 0.06 });
` },
  { id: 'walk', name: 'Walk and jump', about: 'A character with physics, a follow camera and touch controls.', code: `import { create } from 'tachyon';

const app = await create({ sky: { sun: [24, 130], haze: 1.2 }, physics: { gravity: -20 } });
app.ground({ size: 600, color: '#e2bf8f', rough: 1, body: 'fixed' });

const hero = app.capsule({ at: [0, 1, 8], tall: 2, size: 0.8, color: '#12a59d', coat: 1 });
const legs = app.physics.walker(hero, { jump: 9 });

for (let i = 0; i < 9; i++) app.box({
  at: [Math.sin(i * 0.9) * 4, 0.4 + i * 0.8, 2 - i * 2.4], size: [3, 0.6, 3], bevel: 0.12,
  color: i % 2 ? '#fff1dc' : '#ff5a36', body: 'fixed',
});
for (let i = 0; i < 14; i++) app.box({ at: [6 + i % 4, 0.5 + (i >> 2), 3], size: 0.96, round: 0.06, color: '#ffc02e', body: true });

app.camera.follow(hero, { distance: 8, height: 4, drag: true });
app.ui.stick();
app.ui.key('jump', { label: 'Jump' });
app.ui.text('WASD or stick to walk, Space to jump', { at: 'top' });
hero.on('land', speed => app.burst('dust', [hero.x, hero.y - 0.8, hero.z]));

app.update(() => {
  const [x, z] = app.camera.relative();
  legs.move = [x * 6, z * 6];
  if (x || z) hero.turnY = Math.atan2(x, z);
  if (app.input.pressed('jump')) { legs.jump(); app.sfx('jump'); }
  if (hero.y < -10) hero.at(0, 2, 8);
});
` },
  { id: 'drive', name: 'Drive a car', about: 'Suspension, steering and things to crash into.', code: `import { create } from 'tachyon';

const app = await create({ sky: 'day', physics: { gravity: -16 } });
app.ground({ size: 900, color: '#6f7b83', rough: 0.95, body: 'fixed', surface: s => {
  if (Math.abs(s.x % 10) < 0.12 || Math.abs(s.z % 10) < 0.12) { s.r = 0.75; s.g = 0.78; s.b = 0.8; }
} });

const body = app.box({ at: [0, 1.2, 0], size: [1.8, 0.6, 3.8], bevel: 0.2, color: '#ff5a36', coat: 1, body: { mass: 900 } });
body.add(app.box({ size: [1.5, 0.55, 1.8], bevel: 0.18, color: '#18242e', rough: 0.1 }), 0, 0.5, -0.2);
const car = app.physics.car(body, { power: 34, radius: 0.42 });
car.show(); // ready-made wheels, or give it a function that makes your own

for (let i = 0; i < 40; i++) app.box({ at: [-3 + i % 8, 0.5 + (i >> 3), 24], size: 0.98, color: i % 2 ? '#ffc02e' : '#fff', body: { mass: 20 } });
app.box({ at: [0, 0.6, 46], size: [8, 0.4, 14], turnX: -0.22, color: '#12a59d', body: 'fixed' });

app.camera.follow(body, { distance: 9, height: 3.6, smooth: 5 });
app.ui.stick();
app.ui.key('run', { label: 'Drift' });
const speed = app.ui.text('0', { at: 'top right', size: 34 });

app.update(() => {
  const { x, y } = app.input.move;
  car.drive(y, x, app.input.down('space') ? 1 : 0, app.input.down('run') ? 1 : 0);
  speed.set(Math.round(Math.abs(car.speed) * 3.6) + ' km/h');
  if (body.y < -5) body.at(0, 2, 0);
});
` },
  { id: 'flat', name: '2D game', about: 'Catch the stars. Shapes, text, tweens and touch, with no 3D at all.', code: `import { create } from 'tachyon';

const app = await create();
app.background = '#12384a';
const W = () => app.width, H = () => app.height;

const basket = app.rect({ x: W() / 2, y: H() - 60, w: 110, h: 30, radius: 15, color: '#ff5a36', color2: '#ff8a5c', shadow: 18 });
const score = app.text('0', { x: W() / 2, y: 60, size: 64, weight: 900 });
let points = 0, lives = 3, stars = [];
const hearts = app.text('♥♥♥', { x: 24, y: 34, size: 26, align: 'left', color: '#ff8a8a' });

app.input.on('move', p => { basket.x = p.x; });
app.input.on('down', p => { basket.x = p.x; });

function drop() {
  const s = app.circle({ x: 30 + Math.random() * (W() - 60), y: -20, r: 14, color: '#ffd24d', border: 3, borderColor: '#fff' });
  s.fall = 160 + points * 6;
  stars.push(s);
}
const stop = app.every(0.8, drop);

app.update(dt => {
  basket.x += app.input.move.x * 600 * dt;
  for (const s of [...stars]) {
    s.y += s.fall * dt;
    const caught = Math.abs(s.x - basket.x) < 66 && Math.abs(s.y - basket.y) < 24;
    if (!caught && s.y < H() + 20) continue;
    stars = stars.filter(q => q !== s);
    if (caught) {
      score.text = String(++points); app.sfx('coin', { vary: 0.1 });
      app.tween(s, { scale: 2.4, alpha: 0 }, { time: 0.25, done: () => s.remove() });
      score.scale = 1.4; app.tween(score, { scale: 1 }, { time: 0.4, ease: 'elastic' });
    } else {
      s.remove(); hearts.text = '♥'.repeat(--lives); app.sfx('lose', { volume: 0.4 });
      if (!lives) { stop(); stars.forEach(q => q.remove()); stars = []; score.text = 'Game over\\n' + points; }
    }
  }
});
` },
  { id: 'paint', name: 'Write a material', about: 'Change the numbers. The code runs for every pixel.', code: `import { create } from 'tachyon';

const app = await create({ sky: 'studio' });

app.sphere({
  size: 3, detail: 120, color: 'white', rough: 0.25, coat: 1,
  surface: (s, t) => {
    const n = noise(s.x * 1.6, s.y * 1.6 + t * 0.2, s.z * 1.6);
    const bands = Math.sin(n * 26);
    if (bands > 0.2) { s.r = 1; s.g = 0.12; s.b = 0.04; }
    else if (bands < -0.6) { s.r = 0.02; s.g = 0.32; s.b = 0.34; s.metal = 1; s.rough = 0.2; }
  },
  shape: (p, t) => {
    const k = 1 + noise(p.x * 0.9, p.y * 0.9 + t * 0.3, p.z * 0.9) * 0.35;
    p.x *= k; p.y *= k; p.z *= k;
  },
});

app.ground({ size: 200, y: -2.2, color: '#e8e4dc', rough: 0.7 });
app.camera.orbit([0, 0, 0], { distance: 8, tilt: 0.2, auto: 0.15 });
` },
  { id: 'app', name: 'Not a game', about: 'A product viewer. It only draws when something changes, to save battery.', code: `import { create } from 'tachyon';

const app = await create({ sky: 'studio', lazy: true });
app.ground({ size: 200, color: '#efece6', rough: 0.8 });

// a lamp made from a turned outline, a pole and a bulb
const shade = app.shape(app.shapes.lathe([[0.35, 2.75], [0.95, 1.95], [0.9, 1.93], [0.3, 2.7]], 64), { color: '#ff5a36', rough: 0.45, sides: 2 });
app.cylinder({ at: [0, 1.35, 0], size: [0.07, 2.6, 0.07], metal: 1, rough: 0.25, color: '#d9b26a' });
app.cylinder({ at: [0, 0.05, 0], size: [1.1, 0.1, 1.1], metal: 1, rough: 0.3, color: '#d9b26a' });
const bulb = app.sphere({ at: [0, 2.15, 0], size: 0.36, color: '#fff', glow: '#ffcf8a', glowPower: 2 });
const light = app.light({ x: 0, y: 2, z: 0, color: '#ffc27a', power: 14, radius: 7 });

const panel = app.ui.panel({ at: 'bottom', style: 'flex-direction:row;flex-wrap:wrap;justify-content:center' });
for (const [name, color] of [['Coral', '#ff5a36'], ['Teal', '#12a59d'], ['Ink', '#22303a'], ['Cream', '#f4e6cf']])
  panel.button(name, () => app.tween(shade, { color }, 0.4), { back: color, color: name === 'Cream' ? '#222' : '#fff' });
panel.toggle('Light on', { value: true, change: on => { light.on = on; bulb.paint({ glowPower: on ? 2 : 0 }); app.wake(); } });

app.camera.fov = 40;
app.camera.orbit([0, 1.3, 0], { distance: 7, tilt: 0.2, yaw: 0.5, low: 0.02, high: 1.2 });
` },
  { id: 'together', name: 'Play together', about: 'Open this example in a second tab, and you both show up.', code: `import { create } from 'tachyon';

const app = await create({ sky: 'day' });
app.ground({ size: 60, color: '#94b86a', rough: 1 });
for (let i = 0; i < 12; i++) app.box({ at: [Math.sin(i) * 14, 0.75, Math.cos(i) * 14], size: 1.5, round: 0.1, color: '#ffc02e' });

// Without an address, rooms join tabs of this browser. For friends anywhere, add your Supabase project:
// app.join('beach', { supabase: { url: 'https://....supabase.co', key: 'your public key' } })
const room = await app.join('beach', { name: 'Player ' + Math.floor(Math.random() * 90 + 10) });
const color = 'hsl(' + Math.floor(Math.random() * 360) + ' 75% 50%)';

room.show('hero', (player, data) => {              // how someone else looks here
  const them = app.add(app.person({ shirt: data.color }), { play: 'idle' });
  app.label(them, player.name, { above: 2.2 });
  return them;
});
const me = app.player({ look: { shirt: color } });
room.share(me, 'hero', { color });                 // everyone else sees me

room.on('wave', (_, player) => app.ui.toast(player.name + ' waves'));
app.ui.button('Wave', () => { me.act('wave'); room.send('wave'); }, { at: 'bottom' });
const list = app.ui.text('', { at: 'top left' });
app.update(() => list.set(room.count + ' here: ' + [room.me.name + ' (you)', ...[...room.players.values()].map(p => p.name)].join(', ')));
` },
  { id: 'road', name: 'Endless road', about: 'Pieces of world appear ahead and vanish behind, for ever.', code: `import { create, noise } from 'tachyon';

const app = await create({ sky: 'sunset' });
app.fog(0.009);
const car = app.box({ size: [1.8, 0.7, 3.8], bevel: 0.25, color: '#ff5a36', coat: 1 });
car.add(app.box({ size: [1.5, 0.6, 1.8], bevel: 0.2, color: '#1f2937', rough: 0.2 }), 0, 0.55, -0.1);
app.trail(car, { at: [-0.7, 0, -1.9], color: '#ff3020', width: 0.12, time: 0.35 });
app.trail(car, { at: [0.7, 0, -1.9], color: '#ff3020', width: 0.12, time: 0.35 });

app.endless({
  size: 60, around: car, far: 4, line: 'z',
  make(piece) {
    piece.ground({ color: '#c08a5a', y: -0.05 });
    piece.box({ at: [30, 0, 30], size: [9, 0.1, 60], color: '#3a3f47', rough: 0.9 });
    for (let i = 0; i < 6; i++) piece.box({ at: [30, 0.06, i * 10 + 3], size: [0.2, 0.02, 4], color: 'white' });
    for (let i = 0; i < 14; i++) {
      const x = piece.random() * 60, tall = 2 + piece.random() * 9;
      if (Math.abs(x - 30) < 8) continue;
      piece.cone({ at: [x, tall / 2 - 0.3, piece.random() * 60], size: [tall * 0.8, tall, tall * 0.8], sides: 5, color: piece.random() > 0.5 ? '#a86a42' : '#d99a63' });
    }
  },
});

app.camera.follow(car, { distance: 8, height: 3.4, up: 1.2 });
app.ui.stick();
let speed = 0;
app.update(dt => {
  speed += (34 - speed) * dt * 0.4;
  const steer = app.input.move.x;
  car.x = Math.max(26.5, Math.min(33.5, (car.x || 30) - steer * dt * 9));
  car.z += speed * dt;
  car.y = 0.6;
  car.turnY = -steer * 0.12;
});
` },
  { id: 'three', name: 'Three.js scene', about: 'Ordinary Three.js code. Only the line that makes the renderer is different.', code: `import * as THREE from 'three';
import { TachyonRenderer } from 'tachyon-three';

// Was: const renderer = new THREE.WebGLRenderer({ antialias: true });
const renderer = new TachyonRenderer({ antialias: true });
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
document.body.append(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color('#9cc3d8');
const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 200);
camera.position.set(9, 8, 13);
camera.lookAt(0, 1, 0);

scene.add(new THREE.HemisphereLight('#dcebff', '#7a6a55', 1.6));
const sun = new THREE.DirectionalLight('#fff1d6', 3);
sun.position.set(5, 9, 4);
sun.castShadow = true;
scene.add(sun);

const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshStandardMaterial({ color: '#8fb573' }));
floor.rotation.x = -Math.PI / 2;
scene.add(floor);

// 1,600 separate meshes, each with its own geometry and material. Tachyon joins them up by itself.
const boxes = [];
for (let i = 0; i < 1600; i++) {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.3, 0.3 + Math.random(), 0.3),
    new THREE.MeshStandardMaterial({ color: new THREE.Color().setHSL(i / 1600, 0.7, 0.55) }));
  mesh.position.set((i % 40 - 20) * 0.45, 0, (Math.floor(i / 40) - 20) * 0.45);
  mesh.castShadow = true;
  scene.add(mesh);
  boxes.push(mesh);
}

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});
renderer.setAnimationLoop(ms => {
  for (const b of boxes) b.position.y = 0.7 + Math.sin(ms / 500 + b.position.x + b.position.z) * 0.5;
  renderer.render(scene, camera);
});
` },
];
