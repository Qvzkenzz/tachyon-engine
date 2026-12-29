// The live scene on the index page, made with the public engine.
import { create } from './tachyon.min.js';

export async function demo(canvas, mode, n) {
  if (mode === '2d') {
    const app = await create(canvas, { scroll: true }); app.background = '#14222b'; const dot = document.createElement('canvas'); dot.width = dot.height = 64; const g = dot.getContext('2d'); g.fillStyle = '#fff'; g.beginPath(); g.arc(32, 32, 30, 0, 7); g.fill();
    app.sprites(n, dot, (o, i) => { o.far = Math.sqrt(i / n); o.start = i * 2.39996; o.w = o.h = 5 + Math.random() * 7; o.color = ['#ff5a36', '#ffc02e', '#12a59d', '#fff4e2'][i * 7 % 4]; o.alpha = .85; })
      .update((o, t, dt, v) => { const a = o.start + t * (.25 - o.far * .2), r = o.far * v.size * (1 + Math.sin(o.far * 14 - t * 1.6) * .13); o.x = v.x + Math.cos(a) * r; o.y = v.y + Math.sin(a) * r * .8; }, { values: { x: 300, y: 200, size: 300 } });
    const fit = () => app.groups2[0]?.set({ x: app.width / 2, y: app.height / 2, size: Math.max(app.width, app.height) * .52 }); app.onResize(fit); return app;
  }
  const app = await create(canvas, { sky: { sun: [16, 238], clouds: .5, haze: 1.7 }, scroll: true }); app.fog(.007, { color: '#e9b99a', height: .05 }); app.look({ vignette: .18 });
  const side = Math.ceil(Math.sqrt(n)); app.many('box', n, (o, i) => { const x = i % side - side / 2, z = Math.floor(i / side) - side / 2; o.x = x * 1.08; o.z = z * 1.08; o.far = Math.hypot(x, z); o.size = [1, 6, 1]; o.color = o.far % 9 < 1.4 ? '#ff5a36' : i % 11 === 0 ? '#12a59d' : '#f7ead9'; }, { rough: .55, round: .04 })
    .update((o, t) => { const w = Math.sin(o.far * .32 - t * 1.4) * 1.1 + Math.sin(o.home.x * .21 + t * .7) * Math.cos(o.home.z * .17 - t * .5) * 1.3; o.y = w - 3 - Math.max(0, 6 - o.far) * .9; });
  const ball = app.sphere({ y: 4.4, size: 6.2, color: '#fff', metal: 1, rough: .07, detail: 96 }), ring = [0, 1, 2, 3, 4].map(i => app.sphere({ size: 1.4, color: '#ffb36b', glow: '#ff7a3a', glowPower: 2.4, shadow: false })); const lamps = ring.map(() => app.light({ color: '#ff8a4c', power: 26, radius: 12 }));
  app.update((dt, t) => { ball.y = 4.4 + Math.sin(t * .8) * .5; ring.forEach((b, i) => { const a = t * .35 + i * 1.2566; b.at(Math.cos(a) * 9, 3.4 + Math.sin(t * 1.3 + i * 2) * .8, Math.sin(a) * 9); Object.assign(lamps[i], { x: b.x, y: b.y, z: b.z }); }); });
  const far = canvas.clientWidth < 600 ? 34 : 27; app.camera.fov = 50; app.camera.orbit([0, 2, 0], { distance: far, tilt: .34, yaw: .7, auto: matchMedia('(prefers-reduced-motion:reduce)').matches ? 0 : .05, zoom: false, low: .06, high: 1.3 }); return app;
}
