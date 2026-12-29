// The scene behind the title: a stream of paper planes over dunes. One function flies all of them.
import { create, noise } from './tachyon.min.js';

export async function hero(canvas, count) {
  const app = await create(canvas, { sky: { sun: [11, 236], clouds: .5, haze: 1.9 }, scroll: true });
  app.fog(.006, { color: '#f0b48c', height: .03 }); app.look({ bloom: .05, vignette: .18 });
  app.ground({ size: 420, detail: 150, color: '#dd9a68', rough: 1, height: (x, z) => noise(x * .018, z * .018, 3) * 13 + noise(x * .06, z * .05, 9) * 2.2 - 9 });
  for (const [x, y, z, s] of [[-34, -3, -30, 9], [30, -4, -44, 14], [52, -4, -12, 7]]) app.sphere({ at: [x, y, z], size: s, color: '#fff3e2', rough: .16, coat: 1, detail: 64 });

  const plane = app.mesh({ p: [0, 0, 1, -.62, .06, -.7, 0, 0, -.56, 0, 0, 1, 0, 0, -.56, .62, .06, -.7, 0, 0, 1, 0, 0, -.56, 0, -.3, -.66], i: [0, 2, 1, 3, 5, 4, 6, 8, 7] });
  let flock; const fly = n => {
    flock?.remove(); flock = app.many(plane, n, (o, i) => { o.lag = Math.random() ** 1.3 * 5.6; o.off = Math.random() * 6.283; o.wide = .6 + Math.random() ** .6 * 7; o.scale = .42 + Math.random() * .3; o.color = i % 9 === 0 ? '#ff5a36' : i % 13 === 0 ? '#12a59d' : '#fffaf2'; }, { rough: .8, sides: 2 });
    flock.update((o, t) => {
      const a = t * .32 - o.lag, s = o.off + a * 2.2, w = o.wide * (1 + Math.sin(a * 2) * .35);
      const px = Math.sin(a) * 34, py = 9 + Math.sin(a * 2 + .6) * 6, pz = Math.cos(a) * 22 - 12;
      o.x = px + Math.cos(s) * w; o.y = py + Math.sin(s) * w * .55; o.z = pz + Math.sin(s * .7) * w;
      const dx = Math.cos(a) * 34, dy = Math.cos(a * 2 + .6) * 12, dz = -Math.sin(a) * 22;
      o.turnY = Math.atan2(dx, dz); o.turnX = -Math.atan2(dy, Math.hypot(dx, dz)); o.turnZ = -Math.sin(a) * .7 + Math.sin(t * 2 + o.i) * .12;
    });
  };
  fly(count); const wide = () => app.width / app.height; app.camera.fov = 52; let yaw = 0, tilt = 0;
  app.update(dt => { yaw -= app.input.look.x * .003; tilt += app.input.look.y * .002; yaw *= .995; tilt = Math.max(-.15, Math.min(.5, tilt * .99)); const r = wide() > 1 ? 40 : 52, a = Math.sin(app.time * .07) * .16 + yaw; app.camera.at(Math.sin(a) * r, 4 + tilt * 24, Math.cos(a) * r).look(wide() > 1 ? -7 : 0, wide() > 1 ? 7 : 5, -10); });
  return { app, fly };
}
