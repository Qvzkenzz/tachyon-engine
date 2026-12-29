// Sky Marble: a small finished game made with Tachyon.
// Everything here uses the public engine, so it is also a good place to learn from.
import { create, shapes, random } from '../tachyon.min.js';

const app = await create({ sky: 'morning', physics: { gravity: -24 }, sound: true });
const { ui, input, camera, sound } = app;
ui.theme({ font: "Archivo, system-ui, sans-serif", color: '#ff5a36', round: 16, panel: 'rgba(20,32,44,.86)' });
input.map({ jump: ['space', 'pad a'], restart: ['r', 'pad y'], pause: ['escape', 'p', 'pad start'] });

const DEG = Math.PI / 180, rnd = random(11);
const say = s => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;

// ---------- looks ----------
// A material can run your own code for every pixel. This one lays a soft checker over anything that faces up.
const tiles = s => { if (s.ny > .6 && (Math.floor(s.x * .5) + Math.floor(s.z * .5)) % 2 == 0) { s.r *= .84; s.g *= .84; s.b *= .84; } };
const swirl = s => { const w = Math.sin(s.u * 12.566 + Math.sin(s.v * 9) * 2.4); if (w > .35) { s.r = .95; s.g = .11; s.b = .04; } else if (w < -.45) { s.r = .02; s.g = .3; s.b = .38; } };
const chevrons = (s, t) => { const k = Math.abs(s.u - .5) * 1.4 + s.v * 3 + t * 1.6; if (k - Math.floor(k) < .5) { s.r = 1; s.g = .75; s.b = .2; s.glow = 1.6; } };
const billow = (p, t) => { p.y += noise(p.x * .045 + t * .05, t * .06, p.z * .045) * 9 + noise(p.x * .13, t * .1, p.z * .13 - t * .08) * 2.4; };
const noise = () => 0; // only here so editors don't complain: on the graphics chip, noise() is built in

const GEM = app.mesh(shapes.facet(shapes.sphere(4, 2)));
const ROCK = app.mesh(shapes.facet(shapes.lathe([[0, -1], [.13, -.82], [.24, -.5], [.4, -.24], [.5, 0], [0, .01]], 9)));
const TREE = [
  { mesh: app.mesh(shapes.facet(shapes.lathe([[0, -.9], [.5, -.55], [.95, -.18], [1.1, .1], [.9, .26], [0, .3]], 8))), mat: app.material({ color: '#8c6a55', rough: .95 }) },
  { mesh: app.mesh(shapes.facet(shapes.lathe([[1.12, .1], [1.05, .3], [.6, .42], [0, .46]], 8))), mat: app.material({ color: '#7fb04a', rough: .9 }) },
  { mesh: app.mesh(shapes.facet(shapes.lathe([[.09, .3], [.07, .95], [0, 1]], 6))), mat: app.material({ color: '#6b4a35', rough: 1 }) },
  { mesh: app.mesh(shapes.facet(shapes.join(cone(.55, .75, 1.35), cone(.44, 1.1, 1.65), cone(.3, 1.45, 2)))), mat: app.material({ color: '#3f8f5f', rough: .9 }) },
];
function cone(r, y0, y1) { return shapes.lathe([[0, y0], [r, y0], [0, y1]].reverse().map(([a, b]) => [a, b]), 7); }

// ---------- levels: a cursor walks forward and lays pieces down ----------
const LEVELS = [
  { name: 'First light', sky: { sun: [21, 128], clouds: .42, haze: 1.1 }, sea: '#f3f6fb', fog: '#cfe0ee', top: ['#ffd3a1', '#ffb98a', '#ffe6c9'], par: 28, song: ['c5 . e5 . g5 . e5 . a5 . g5 . e5 . d5 .', 'c3 - - - a2 - - - f2 - - - g2 - - -'],
    build: g => { g.slab(8, 12, { gems: 3 }); g.ramp(6, 7, 1.6); g.slab(7, 9, { gems: 3 }); g.turn(-50); g.slab(4.5, 12, { gems: 4 }); g.gap(2.4); g.slab(6, 8, { check: true }); g.turn(35); g.slider(4.4, 4.4, 3); g.slab(6, 7, { gems: 2 }); g.ramp(5, 9, -2.2, { gems: 3 }); g.slab(9, 10, { goal: true }); } },
  { name: 'Golden hour', sky: { sun: [6.5, 236], clouds: .55, haze: 2.2 }, sea: '#ffd9b8', fog: '#f0a878', top: ['#ffb27a', '#ff9d6e', '#ffcf9a'], par: 48, song: ['e5 . . g5 . . b5 . a5 . . g5 . . e5 .', 'e3 - - - c3 - - - g2 - - - d3 - - -'],
    build: g => { g.slab(8, 10, { gems: 3 }); g.boost(5, 9); g.gap(5.4, .4); g.slab(7, 12, { gems: 3 }); g.turn(60); g.slab(2.4, 13, { gems: 5 }); g.spinner(6.5); g.turn(-40); g.slab(5, 6, { check: true }); g.bumpers(9, 15); g.ramp(4, 9, 2.6, { gems: 3 }); g.turn(-45); g.slider(4.2, 4.2, 3.6); g.slider(4.2, 4.2, -3.6); g.slab(9, 10, { goal: true, gems: 2 }); } },
  { name: 'Night shift', sky: 'night', sea: '#5d6689', fog: '#141d38', top: ['#7280b4', '#6371a6', '#8390c2'], night: true, par: 75, song: ['a4 . c5 e5 . c5 . a4 g4 . b4 d5 . b4 . g4', 'a2 - - - f2 - - - c3 - - - g2 - - -'],
    build: g => { g.slab(8, 10, { gems: 2, lamp: '#ff8a4c' }); g.slab(2.2, 12, { gems: 4 }); g.spinner(7, 1.5); g.turn(45); g.gap(2.6); g.slab(5, 6, { check: true, lamp: '#4cc9ff' }); g.lift(4, 4, 5); g.turn(-70); g.slab(5, 9, { gems: 3 }); g.boost(4.5, 8); g.gap(6, .2); g.slab(6.5, 14, { lamp: '#ff4c8b', gems: 3 }); g.turn(-40); g.slider(3.8, 3.8, 4, 1.15); g.slab(2, 9, { gems: 3 }); g.slab(5, 5, { check: true, lamp: '#ffd34c' }); g.spinner(6, -2.1); g.ramp(4, 10, 3, { gems: 3 }); g.bumpers(8, 13); g.slab(9, 10, { goal: true, lamp: '#7dff9a' }); } },
];

let G = null, level = 0, best = app.saved('sky-marble', {});

function builder(L, G) {
  let x = 0, y = 0, z = 0, a = 0, k = 0; const S = 1; // the cursor: where the next piece starts, and which way it faces
  const ahead = (d, side = 0, up = 0) => [x - Math.sin(a) * d + Math.cos(a) * side, y + up, z - Math.cos(a) * d - Math.sin(a) * side];
  const step = (d, up = 0) => { [x, y, z] = ahead(d, 0, up); }, tint = () => L.top[k++ % L.top.length], mark = (d, jump) => G.path.push({ at: ahead(d, 0, 1), jump }); // the route, also used to keep islands off the course
  const block = (p, size, o = {}) => app.box({ at: p, size, bevel: .16, turnY: a, color: tint(), rough: .7, surface: tiles, body: { type: 'fixed', friction: 1 }, ...o });
  const under = (p, w, l) => app.add(ROCK, { at: [p[0], p[1] - .5, p[2]], size: [w * .96, 2 + Math.min(w, l) * .5, l * .96], turnY: a, color: L.night ? '#2b3566' : '#a5806a', rough: .95, shadow: false });
  const gem = p => G.gems.push(app.add(GEM, { at: p, size: [.56, .8, .56], color: L.night ? '#7df0ff' : '#ffc02e', glow: L.night ? '#7df0ff' : '#ff9d00', glowPower: L.night ? 1.6 : .7, rough: .15, metal: .2 }));
  const row = (n, l, up = 0) => { for (let i = 0; i < n; i++) { const t = (i + 1) / (n + 1); gem(ahead(l * t, Math.sin(i * 1.3) * .5, .95 + up * t)); } };
  const g = {
    slab(w, l, o = {}) {
      const p = ahead(l / 2, 0, -.4); block(p, [w, .8, l]); under(p, w, l); if (o.gems) row(o.gems, l); mark(l * .5); mark(l * .92);
      if (o.lamp) { const q = ahead(l * .5, w / 2 - .5, 0); app.cylinder({ at: [q[0], q[1] + 1.1, q[2]], size: [.12, 2.2, .12], color: '#20284a', rough: .5 }); app.sphere({ at: [q[0], q[1] + 2.4, q[2]], size: .5, color: o.lamp, glow: o.lamp, glowPower: 3, shadow: false }); app.light({ x: q[0], y: q[1] + 2.4, z: q[2], color: o.lamp, power: 26, radius: 15 }); }
      if (o.check) { const c = ahead(l / 2, 0, .03), pad = app.cylinder({ at: c, size: [2.4, .06, 2.4], color: '#19b8b0', glow: '#19b8b0', glowPower: .35, rough: .4 }); G.checks.push({ at: ahead(l / 2, 0, 1), yaw: a, pad }); }
      if (o.goal) { const c = ahead(l * .62, 0, 1.75); G.goal = app.torus({ at: c, size: 3.1, tube: .07, turnX: Math.PI / 2, turnY: a, color: '#fff', glow: '#ff5a36', glowPower: 2.6 }); G.goalAt = c; app.emitter('magic', G.goal, { rate: 16, radius: 1.1, color: ['#ffd08a', '#ff5a36'] }); app.light({ x: c[0], y: c[1], z: c[2], color: '#ff7a4c', power: 14, radius: 9 }); mark(l * .62); }
      step(l);
    },
    ramp(w, l, rise, o = {}) { const len = Math.hypot(l, rise), p = ahead(l / 2, 0, rise / 2 - .4); app.box({ at: p, size: [w, .8, len + .5], bevel: .16, color: tint(), rough: .7, surface: tiles, turnX: Math.atan2(rise, l), turnY: a, body: { type: 'fixed', friction: 1 } }); if (o.gems) row(o.gems, l, rise); mark(l * .5); step(l, rise); mark(0); },
    gap(l, up = 0) { mark(-.35, l); step(l, up); },
    turn(d) { step(-1.2); a -= d * DEG; y -= .02; step(1.0); G.turns++; },
    slider(w, l, range, time = 1) { step(.5); const c = ahead(l / 2, 0, -.3), s = [Math.cos(a), 0, -Math.sin(a)], t = app.box({ at: c, size: [w, .6, l], bevel: .16, turnY: a, color: '#ff5a36', rough: .5, body: { type: 'moving', friction: 1.2 } }); G.movers.push({ t, c, s, range, speed: .75 * time, off: range > 0 ? 0 : 1.6 }); mark(l / 2); G.path[G.path.length - 1].ride = t; step(l + .5); },
    lift(w, l, rise) { step(.3); const c = ahead(l / 2, 0, rise / 2 - .3), t = app.box({ at: c, size: [w, .6, l], bevel: .16, turnY: a, color: '#ff5a36', rough: .5, body: { type: 'moving', friction: 1.2 } }); G.movers.push({ t, c, s: [0, 1, 0], range: rise / 2, speed: .8, off: -1.57 }); mark(l / 2); Object.assign(G.path[G.path.length - 1], { ride: t, wait: rise }); step(l + .3, rise); },
    spinner(r, speed = 1.2) { const c = ahead(r, 0, -.4); app.cylinder({ at: c, size: [r * 2, .8, r * 2], sides: 40, color: tint(), rough: .7, surface: tiles, body: { type: 'fixed', friction: 1 } }); under(c, r * 2, r * 2); const bar = app.box({ at: [c[0], c[1] + .95, c[2]], size: [r * 1.86, .55, .6], bevel: .2, color: '#ff5a36', rough: .4, body: { type: 'moving', friction: .2, bounce: .4 } }); app.cylinder({ at: [c[0], c[1] + 1, c[2]], size: [1, 1.2, 1], color: '#fff2e2', body: 'fixed' }); G.spins.push({ t: bar, speed }); mark(r * .3); G.path.push({ at: ahead(r, r * .52, 1) }); mark(r * 1.75); step(r * 2 - .3); },
    bumpers(w, l) { const p = ahead(l / 2, 0, -.4); block(p, [w, .8, l]); under(p, w, l); for (let i = 0; i < 6; i++) { const q = ahead(l * (.16 + i * .135), (i % 2 ? 1 : -1) * w * (.14 + (i % 3) * .1), .45), b = app.cylinder({ at: q, size: [1.3, .9, 1.3], color: '#fff2e2', rough: .4, body: { type: 'fixed', bounce: 1.15, friction: 0 } }), hat = app.cylinder({ at: [q[0], q[1] + .5, q[2]], size: [1.42, .22, 1.42], color: '#ff5a36', glow: '#ff5a36', glowPower: .5 }); b.on('hit', () => { app.sfx('boing', { vary: .12, volume: .6 }); hat.scale = 1.35; app.tween(hat, { scale: 1 }, { time: .5, ease: 'elastic' }); }); } for (const t of [.3, .6, .9]) gem(ahead(l * t, 0, 1)); mark(l * .5); mark(l * .95); step(l); },
    boost(w, l) { const p = ahead(l / 2, 0, -.4); block(p, [w, .8, l]); under(p, w, l); const q = ahead(l * .62, 0, .03); app.plane({ at: q, size: [w * .62, 1, l * .55], turnY: a, color: '#3a2418', rough: .6, surface: chevrons, shadow: false }); G.boosts.push({ at: q, r: l * .3, dir: [-Math.sin(a), -Math.cos(a)] }); mark(l * .3); mark(l * .96); step(l); },
  }; return g;
}

// ---------- playing ----------
function load(n, menu) {
  level = n; app.clear(); const L = LEVELS[n]; G = { L, gems: [], movers: [], spins: [], boosts: [], checks: [], path: [], got: 0, turns: 0, time: 0, live: !menu, spawn: [0, 1.2, -2], spawnYaw: 0 };
  app.sky(L.sky); app.fog(L.night ? .008 : .005, { color: L.fog, height: .05, base: -10, sun: .25 }); app.look({ bloom: L.night ? .09 : .05, vignette: .22 });
  L.build(builder(L, G)); G.total = G.gems.length;
  // a sea of cloud, moved by the graphics chip
  app.ground({ size: 420, detail: 84, y: -17, z: -40, color: L.sea, rough: 1, shape: billow, shadow: false });
  // islands and balloons around the course, also moved by the chip
  const near = (x, z) => G.path.some(p => Math.hypot(p.at[0] - x, p.at[2] - z) < 13);
  app.many(TREE, 34, o => { do { const r = 16 + rnd() * 70, w = rnd() * 6.3; o.x = Math.sin(w) * r; o.z = -35 + Math.cos(w) * r; } while (near(o.x, o.z)); o.y = -7 + rnd() * 9; o.scale = 1.4 + rnd() * 2.6; o.turnY = rnd() * 6; }).update((o, t) => { o.y = o.home.y + Math.sin(t * .6 + o.i * 2.1) * .5; });
  const ball = G.ball = app.sphere({ at: G.spawn, size: 1, detail: 40, color: '#fff6ea', rough: .32, coat: 1, coatRough: .05, surface: swirl, body: { mass: 1, friction: 1.1, drag: .22, spinDrag: .5, fast: true, bounce: .12 } });
  G.dust = app.emitter({ life: [.3, .7], speed: [.1, .6], size: [.16, .5], drag: 2, gravity: -.4, color: ['#ffffff99', '#ffffff00'], kind: 'smoke' }, ball, { rate: 0, up: [0, -.4, 0] });
  let hitAt = 0; ball.on('hit', (what, speed) => { if (speed > 4 && app.time - hitAt > .12) { hitAt = app.time; app.sfx('land', { volume: Math.min(speed / 16, .8), vary: .1 }); app.burst('dust', [ball.x, ball.y - .4, ball.z], { count: Math.min(14, speed | 0) }); } });
  camera.fov = 58; camera.follow(ball, { distance: 9.5, height: 5, drag: true, up: .8, smooth: 9, min: 6, max: 16 }); camera.yaw = menu ? .7 : 0; camera.tilt = .46;
  app.fixed(push); app.update(tick); if (menu) title(); else hud(); sound.song({ bpm: L.night ? 92 : 104, tracks: [{ wave: 'triangle', volume: .26, notes: L.song[0] }, { wave: 'sine', volume: .5, notes: L.song[1] }, { notes: 'h . h . h . h h', volume: .12 }] });
}
function push() { // runs 60 times a second, in step with the physics
  const b = G.ball; if (!b || b.gone || !G.live) return; const down = app.physics.ray(b.world, [0, -1, 0], .72, b), on = G.on = !!down; G.air = on ? .1 : (G.air ?? 0) - 1 / 60;
  // on a moving platform, share its motion, so standing still means standing still on the platform
  const T = app.physics.time, m = G.movers.find(q => q.t === down?.thing), w = m ? T * m.speed + m.off : 0, pv = m ? m.s.map(s => s * Math.cos(w) * m.range * m.speed) : [0, 0, 0]; if (m) b.body.force(...m.s.map((s, i) => i === 1 ? 0 : -s * Math.sin(w) * m.range * m.speed ** 2)); G.carry = pv;
  const [mx, mz] = camera.relative(G.steer || input.move), v = b.velocity, k = on ? 21 : 9, top = 12, along = v.x * mx + v.z * mz; if (along < top) b.body.force(mx * k, 0, mz * k); if (on && !mx && !mz) b.body.force((pv[0] - v.x) * 2.4, 0, (pv[2] - v.z) * 2.4);
  G.wants = (G.jump ? .14 : (G.wants ?? 0) - 1 / 60); G.jump = false; if (G.wants > 0 && G.air > 0) { G.wants = 0; G.air = 0; b.hop(8.8); app.sfx('jump', { vary: .06, volume: .6 }); }
  for (const s of G.boosts) if (on && Math.hypot(b.x - s.at[0], b.z - s.at[2]) < s.r + .4) { b.body.force(s.dir[0] * 13, 0, s.dir[1] * 13); if (!G.fast) { G.fast = true; app.sfx('whoosh'); app.after(.8, () => { G.fast = false; }); } }
  for (const m of G.movers) { const q = Math.sin(T * m.speed + m.off) * m.range; m.t.at(m.c[0] + m.s[0] * q, m.c[1] + m.s[1] * q, m.c[2] + m.s[2] * q); } for (const s of G.spins) s.t.turnY = T * s.speed;
}
function tick(dt, t) {
  const b = G.ball; if (!b || b.gone) return; for (const g of G.gems) if (!g.gone) { g.turnY = t * 2.2 + g.x; }
  if (!G.live) { camera.yaw += dt * .12; return; } if (input.pressed('jump')) G.jump = true; if (input.pressed('pause')) return pause(); if (input.pressed('restart')) return drop();
  G.time += dt; const v = b.velocity, speed = Math.hypot(v.x, v.z); G.dust.rate = G.on ? Math.max(0, speed - 5) * 3 : 0;
  // the camera slowly swings behind the ball
  if (speed > 1.5) { let d = Math.atan2(-v.x, -v.z) - camera.yaw; d -= Math.round(d / 6.2832) * 6.2832; camera.yaw += d * Math.min(1, dt * speed * .13) * (Math.abs(d) > 2.4 ? 0 : 1); }
  for (const g of G.gems) if (!g.taken && b.distanceTo(g) < 1.15) { g.taken = true; G.got++; app.sfx('coin', { rate: 1 + (G.got % 6) * .06, volume: .5 }); app.burst('stars', g, { count: 10 }); app.tween(g, { y: g.y + 1.2, scale: 0 }, { time: .3, done: () => g.remove() }); G.count.set(`${G.got} / ${G.total}`); }
  for (const c of G.checks) if (!c.on && Math.hypot(b.x - c.at[0], b.y - c.at[1], b.z - c.at[2]) < 1.9) { c.on = true; G.spawn = c.at; G.spawnYaw = c.yaw; c.pad.paint({ glowPower: 2.2 }); app.sfx('power', { volume: .4 }); app.burst('ring', [c.at[0], c.at[1] - .8, c.at[2]]); ui.toast('Checkpoint', 1.2); }
  G.clock.set(say(G.time)); if (b.y < G.path.reduce((m, p) => Math.min(m, p.at[1]), 0) - 8) drop(); else if (G.goalAt && b.distanceTo(G.goalAt) < 1.7) win();
}
function drop() { const b = G.ball; app.sfx('lose', { volume: .3 }); G.falls = (G.falls || 0) + 1; b.at(...G.spawn); b.velocity = { x: 0, y: 0, z: 0 }; b.body.spinning = [0, 0, 0]; camera.yaw = G.spawnYaw; camera.fresh = true; app.burst('magic', G.spawn); }
function win() {
  G.live = false; const b = G.ball; app.sfx('win'); app.burst('confetti', G.goalAt, { count: 120 }); app.burst('sparks', G.goalAt, { count: 40 }); b.body.enabled = false; app.tween(b, { y: G.goalAt[1] + 1.4 }, { time: 1.2 }); G.dust.rate = 0;
  const stars = 1 + (G.got === G.total) + (G.time <= G.L.par), old = best[level], fresh = !old || G.time < old.time; best[level] = { time: Math.min(G.time, old?.time ?? 1e9), stars: Math.max(stars, old?.stars ?? 0) }; app.save('sky-marble', best); G.won = true;
  app.after(1.1, () => { const more = level + 1 < LEVELS.length, p = ui.menu(more ? 'Level clear' : 'You finished Sky Marble', { [more ? 'Next level' : 'Back to the start']: () => load(more ? level + 1 : 0, !more), 'Play again': () => load(level), Levels: () => { pickLevel(); } }, { text: `${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}\n${say(G.time)}${fresh ? ', your best yet' : ''}. Gems ${G.got} of ${G.total}.\nGold time ${say(G.L.par)}` }); });
}

// ---------- screens ----------
function hud() {
  const box = ui.panel({ at: 'top left', style: 'flex-direction:row;align-items:center;gap:14px;padding:8px 14px;border-radius:14px' }); box.text('◆', { color: '#ffc02e', size: 18 }); G.count = box.text(`0 / ${G.total}`, { size: 17 }); G.clock = box.text('0:00.0', { size: 17, style: 'font-variant-numeric:tabular-nums;min-width:4em' });
  ui.button('Menu', pause, { at: 'top right', quiet: true }); ui.stick({ at: 'bottom left' }); ui.key('jump', { label: 'Jump', at: 'bottom right', style: 'width:92px;height:92px' });
  const tip = ui.text(input.touch ? 'Stick to roll. Drag the view to look around.' : 'Arrow keys or WASD to roll, Space to jump, drag to look.', { at: 'bottom', size: 15 }); if (level) tip.remove(); else app.after(6, () => tip.remove());
}
function title() {
  ui.text('Sky Marble', { at: 'top', size: Math.min(76, app.width * .15), weight: 900, style: 'margin-top:6vh;line-height:.95;font-stretch:125%;letter-spacing:-.02em' }); ui.text('Roll, jump and don’t look down.', { at: 'top', size: 17 });
  const p = ui.panel({ at: 'bottom', style: 'margin-bottom:5vh;padding:14px;min-width:220px' }); p.button('Play', () => load(0), { width: '100%' }); p.button('Levels', () => { p.visible = false; pickLevel(() => { p.visible = true; }); }, { quiet: true, width: '100%' }); const m = p.button(sound.muted ? 'Sound off' : 'Sound on', () => { sound.muted = !sound.muted; app.save('muted', sound.muted); m.set(sound.muted ? 'Sound off' : 'Sound on'); }, { quiet: true, width: '100%' });
}
function pickLevel(back) { ui.menu('Levels', { ...Object.fromEntries(LEVELS.map((L, i) => [`${L.name}   ${best[i] ? '★'.repeat(best[i].stars) + '  ' + say(best[i].time) : ''}`, () => load(i)])), Back: () => (back ? back() : load(level, true)) }); }
function pause() { if (!G.live || app.paused) return; app.pause(); ui.menu('Paused', { 'Keep going': () => { app.resume(); }, 'Restart level': () => { app.resume(); load(level); }, 'Sound on or off': () => { sound.muted = !sound.muted; app.save('muted', sound.muted); return true; }, 'Leave': () => { app.resume(); load(0, true); } }); }

sound.muted = app.saved('muted', false); load(0, true); window.game = { app, load, get state() { return G; }, LEVELS };
