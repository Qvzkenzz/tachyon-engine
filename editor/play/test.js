// Plays a game very fast without drawing it, following a list of steps, and says what happened. This is how an AI
// (or you) can check that a level can be finished, in a fraction of a second.
import { nodeOf } from './game.js';
import { tidy } from '../core/doc.js';

export async function test(game, o, { evaluate, picture, logs, free }) {
  const app = game.app,
    I = app.input,
    steps = o.do || o.steps || [{ wait: o.seconds ?? 2 }],
    out = [],
    seen = [],
    from = logs.length,
    t0 = game.time,
    limit = Math.min(o.max ?? 120, 300),
    real = performance.now();
  free?.(false);
  app.stop();
  app.skip = true;
  const wasSeen = game.seen;
  game.seen = (k, v) => {
    seen.push([tidy(game.time - 0), k, v]);
  };
  let used = 0,
    stuck = false;
  const pics = [];
  const alive = () => app.sound.muted,
    was = alive();
  app.sound.muted = true;
  const hold = new Set(),
    key = (k, on) => {
      for (const q of [].concat(k)) {
        const n = String(q).toLowerCase(),
          l = I.actions[n] ? I.actions[n][0].toLowerCase() : n;
        if (on) {
          if (!I.held.has(l)) {
            I.held.add(l);
            I.now.add(l);
          }
          hold.add(l);
        } else {
          I.held.delete(l);
          I.up_.add(l);
          hold.delete(l);
        }
      }
    };
  const frame = async () => {
    app.frame(1 / 60);
    used += 1 / 60;
    await null;
    await null;
    while (game.going_ || !game.ready) {
      await new Promise(r => setTimeout(r, 4));
      if (performance.now() - real > 40000) {
        stuck = true;
        break;
      }
    }
  };
  const go = async (s, each) => {
    const n = Math.max(1, Math.round(s * 60));
    for (let i = 0; i < n && used < limit && !stuck; i++) {
      if (each && (await each(i / 60)) === true) return true;
      await frame();
      if (i % 240 === 239) await new Promise(r => setTimeout(r));
    }
    return false;
  };
  const had = new Set();
  for (const n of game.list) for (const k of [n.id, n.o.name, n.o.name.toLowerCase()]) had.add(k);
  const thing = r => {
      const t = game.find(r);
      if (!t) {
        if (had.has(r)) throw new Error(`"${r}" is already gone by now (collected, hit or destroyed)`);
        throw new Error(`there is no object "${r}" in the running game`);
      }
      return t;
    },
    where = t => (t ? t.world.map(v => Math.round(v * 100) / 100) : null),
    done = (s, more) => out.push({ step: s, at: Math.round(game.time * 10) / 10, player: where(game.player) || undefined, ...more });
  try {
    for (const s of steps) {
      if (used >= limit || stuck) break;
      const label = JSON.stringify(s);
      try {
        if (s.wait !== undefined) {
          await go(+s.wait);
          done(label);
        } else if (s.hold !== undefined) {
          key(s.hold, true);
          await go(+(s.for ?? 1));
          key(s.hold, false);
          await frame();
          done(label);
        } else if (s.press !== undefined) {
          key(s.press, true);
          await frame();
          await frame();
          key(s.press, false);
          await go(+(s.for ?? 0.1));
          done(label);
        } else if (typeof s.goto === 'string' && !game.find(s.goto) && had.has(s.goto))
          done(label, { already_gone: `"${s.goto}" was collected, hit or destroyed before this step` });
        else if (s.goto !== undefined) {
          const to = Array.isArray(s.goto) ? { world: s.goto } : thing(s.goto),
            near = s.near ?? 1,
            st = I.sticks.left,
            my = (I.sticks.left = { x: 0, y: 0 });
          let last = null,
            still = 0;
          const ok = await go(+(s.within ?? s.max ?? 15), () => {
            const p = game.player;
            if (!p || to.gone) return true;
            const w = p.world,
              q = to.world,
              dx = q[0] - w[0],
              dz = q[2] - w[2],
              d = Math.hypot(dx, dz);
            if (d <= near) return true;
            const y = app.camera.yaw,
              S = Math.sin(y),
              C = Math.cos(y);
            if (p.car) {
              const f = p.forward,
                a = Math.atan2(dx, dz) - Math.atan2(f[0], f[2]),
                e = a - Math.round(a / 6.2832) * 6.2832;
              my.x = Math.max(-1, Math.min(1, -e * 2));
              my.y = 1;
            } else {
              my.x = (dx * C - dz * S) / d;
              my.y = (-dx * S - dz * C) / d;
              if (nodeOf.get(p)?.o.player?.view === 'side') {
                my.x = Math.sign(dx);
                my.y = 0;
              }
            }
            if (last && Math.hypot(w[0] - last[0], w[2] - last[2]) < 0.004) {
              if (++still === 20 && s.jump !== false) {
                I.now.add('space');
              }
              if (still > 50) still = 0;
            } else still = 0;
            last = [...w];
            return false;
          });
          if (st) I.sticks.left = st;
          else delete I.sticks.left;
          const p = game.player,
            d = p && !to.gone ? Math.round(Math.hypot(to.world[0] - p.world[0], to.world[2] - p.world[2]) * 10) / 10 : null;
          done(label, { got_there: ok, ...(ok ? {} : { metres_left: d }) });
        } else if (s.tap !== undefined) {
          const t = thing(s.tap),
            h = { thing: t, point: t.world, distance: 0 };
          let u = t;
          while (u && !u.events?.tap && !u.events?.press) u = u.up;
          if (!u) throw new Error(`"${s.tap}" does not react to taps. It needs a script with tap()`);
          u.fire('press', h);
          u.fire('release', h);
          u.fire('tap', h);
          await frame();
          done(label);
        } else if (s.click !== undefined) {
          const b =
            [...document.querySelectorAll('.ty-ui button')].find(
              b => b.textContent.trim().toLowerCase() === String(s.click).toLowerCase(),
            ) ||
            [...document.querySelectorAll('.ty-ui button')].find(b => b.textContent.toLowerCase().includes(String(s.click).toLowerCase()));
          if (!b)
            throw new Error(
              `there is no button "${s.click}" on the screen. Buttons: ${[...document.querySelectorAll('.ty-ui button')].map(b => b.textContent).join(', ') || 'none'}`,
            );
          b.click();
          await frame();
          done(label);
        } else if (s.until !== undefined) {
          const v = await go(+(s.max ?? 10), async i => i % 0.1 < 0.017 && !!(await evaluate(s.until)));
          done(label, { happened: v });
        } else if (s.check !== undefined) {
          const v = await evaluate(s.check);
          done(label, { ok: !!v, ...(v ? {} : { value: v }) });
        } else if (s.run !== undefined) {
          const v = await evaluate(s.run);
          await frame();
          done(label, { value: v });
        } else if (s.look !== undefined) {
          const [x, y] = [].concat(s.look);
          app.camera.yaw -= ((x || 0) * Math.PI) / 180;
          app.camera.tilt += ((y || 0) * Math.PI) / 180;
          await frame();
          done(label);
        } else if (s.shot !== undefined) {
          await frame();
          pics.push(await picture({ wide: s.wide || 960 }));
          done(label, { picture: pics.length });
        } else throw new Error(`unknown step. Steps: wait, hold, press, goto, tap, click, until, check, run, look, shot`);
      } catch (e) {
        done(label, { problem: String(e.message || e) });
        for (const k of [...hold]) key(k, false);
      }
    }
  } finally {
    for (const k of [...hold]) key(k, false);
    game.seen = wasSeen;
    app.skip = false;
    app.sound.muted = was;
    app.last = 0;
    app.start();
  }
  const count = {};
  for (const [, k, v] of seen) {
    const n = `${k} ${v}`;
    count[n] = (count[n] || 0) + 1;
  }
  const errs = logs.slice(from),
    group = k => {
      const m = new Map();
      for (const l of errs) if (l.kind === k) m.set(l.text, (m.get(l.text) || 0) + 1);
      return [...m].slice(0, 20).map(([t, c]) => (c > 1 ? `${t} (${c} times)` : t));
    };
  return {
    scene: game.scene,
    played: Math.round((game.time > t0 ? game.time - t0 : used) * 10) / 10,
    took: Math.round(performance.now() - real) + ' ms',
    steps: out,
    errors: group('error'),
    warnings: group('warn'),
    logs: group('log'),
    happened: Object.entries(count)
      .slice(0, 30)
      .map(([k, c]) => (c > 1 ? `${k} x${c}` : k)),
    state: JSON.parse(JSON.stringify(game.state, (k, v) => (v && nodeOf.has(v) ? v.name : v))),
    player: where(game.player),
    pictures: pics,
  };
}
