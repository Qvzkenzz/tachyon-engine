// The page a game runs in. Inside the editor it takes orders by message. On its own it just starts the game.
import { create, meshTools, quat, clamp } from '../../src/index.js';
import { Game, nodeOf, pose } from './game.js';
import { SETTINGS, PARTS, BASE } from '../core/schema.js';
import { read } from '../core/script.js';
import { getAt, RAD, tidy, viewOf } from '../core/doc.js';
import { surroundings } from './build.js';
import { test } from './test.js';

const $ = document,
  fieldsOf = doc => file => {
    const code = doc.scripts[file];
    return code === undefined ? {} : Object.fromEntries(read(code, file).fields.map(f => [f.name, f]));
  };
function curtain(doc) {
  // the loading screen
  const S = k => doc.settings[k] ?? SETTINGS[k].d,
    d = $.createElement('div'),
    t = $.createElement('b'),
    b = $.createElement('i');
  d.style.cssText = `position:fixed;inset:0;z-index:20;display:grid;place-content:center;gap:18px;justify-items:center;background:${S('back')};color:${S('ink')};font:600 17px/1.3 system-ui,sans-serif;transition:opacity .35s;text-align:center;padding:24px`;
  t.textContent = doc.name;
  b.style.cssText =
    'width:min(220px,60vw);height:3px;border-radius:2px;background:currentColor;opacity:.95;transform:scaleX(.02);transform-origin:0 50%;transition:transform .2s';
  d.append(t, b);
  $.body.append(d);
  return {
    to: v => {
      b.style.transform = `scaleX(${Math.max(0.02, v)})`;
    },
    off: () => {
      d.style.opacity = 0;
      d.style.pointerEvents = 'none';
      setTimeout(() => d.remove(), 380);
    },
    say: m => {
      t.textContent = m;
      b.remove();
    },
  };
}
export async function run(o) {
  // o: { doc, blobOf, scene, physicsUrl, meshUrl, log, memory, guard, quiet, quality, opened }
  const doc = o.doc;
  if (o.meshUrl) meshTools.url = o.meshUrl;
  const cover = o.quiet ? null : curtain(doc);
  const app = await create({
    quality: o.quality || doc.settings.quality || 'auto',
    guard: o.guard === false,
    ...(o.pixels ? { dpr: o.pixels } : {}),
  });
  app.camera.at(0, 4, 9).look(0, 1, 0);
  const game = new Game({
    ...o,
    app,
    fields: fieldsOf(doc),
    physics: o.physicsUrl ? { url: [o.physicsUrl, 'https://cdn.jsdelivr.net/npm/@dimforge/rapier3d-compat@0.21.0/dist/rapier.mjs'] } : {},
    progress: v => {
      cover?.to(v);
      o.progress?.(v);
    },
    opened: o.opened,
  });
  window.game = game;
  window.app = app;
  try {
    await game.open(o.scene && doc.scenes[o.scene] ? o.scene : doc.start);
    cover?.off();
  } catch (e) {
    cover?.say('This game could not start. ' + String(e.message).replace(/^Tachyon: /, ''));
    throw e;
  }
  return game;
}

// ---------- on its own: a finished game ----------
async function alone(G) {
  const files = G.files || {},
    blobOf = async n => {
      const u = files[n];
      if (!u) return null;
      if (u.startsWith('data:')) {
        const [h, b] = u.split(','),
          s = atob(b),
          a = new Uint8Array(s.length);
        for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i);
        return new Blob([a], { type: /:(.*?);/.exec(h)?.[1] || '' });
      }
      const r = await fetch(u);
      if (!r.ok) throw new Error(`could not load ${u} (${r.status})`);
      return r.blob();
    };
  const inline = id => {
      const e = $.getElementById(id);
      return e ? URL.createObjectURL(new Blob([e.textContent], { type: 'text/javascript' })) : null;
    },
    here = f => new URL(f, $.baseURI).href;
  await run({
    doc: G.doc,
    blobOf,
    guard: false,
    physicsUrl: inline('physics') || here('rapier3d.js'),
    meshUrl: inline('mesh') || here('tachyon-mesh.js'),
  });
}

// ---------- inside the editor ----------
function inside() {
  let game = null,
    port = null,
    free = null,
    sent = 0,
    waiting = new Map(),
    n = 0;
  const logs = [],
    out = (name, data, move) => port?.postMessage({ event: name, data }, move || []),
    ask = (name, ...args) =>
      new Promise((ok, no) => {
        const id = ++n;
        waiting.set(id, [ok, no]);
        port.postMessage({ ask: name, args, id });
      });
  const memory = {
    map: new Map(),
    get: k => memory.map.get(k),
    set: (k, v) => {
      memory.map.set(k, v);
      out('save', [k, v]);
    },
  };
  const log = (kind, text, where) => {
    const e = { kind, text, t: game ? Math.round(game.time * 100) / 100 : 0, ...where };
    logs.push(e);
    if (logs.length > 2000) logs.shift();
    if (++sent < 4000) out('log', e);
  };
  addEventListener('error', e => {
    if (e.message && !/ResizeObserver/.test(e.message)) log('error', e.message.replace(/^Uncaught (Error: )?/, ''));
  });
  addEventListener('unhandledrejection', e => {
    const m = e.reason?.message || String(e.reason);
    if (e.reason && typeof e.reason !== 'symbol')
      log('error', m.replace(/^Tachyon: /, ''), {
        script: Object.keys(game?.doc.scripts || {}).find(s => e.reason?.stack?.includes(s + ':')),
      });
  });
  const warn = console.warn;
  console.warn = (...a) => {
    warn(...a);
    const s = a.map(String).join(' ');
    if (/^Tachyon: /.test(s)) log('warn', s.slice(9));
  };
  const live = n => {
    const t = n.thing,
      w = {
        id: n.id,
        name: t.name,
        up: n.up?.id,
        at: t.pos.map(tidy),
        turn: quat.toEuler(t.q).map(v => tidy(v / RAD)),
        scale: tidy(t.scale),
        on: n.active && t.visible,
        prefab: n.o.prefab,
      };
    return w;
  };
  const jobs = {
    async start(o) {
      for (const [k, v] of Object.entries(o.memory || {})) memory.map.set(k, v);
      const url = async f => {
          const s = await ask('file', f);
          return s ? URL.createObjectURL(new Blob([s], { type: 'text/javascript' })) : null;
        },
        needs =
          Object.values(o.doc.scenes)
            .concat(Object.values(o.doc.prefabs))
            .some(s => Object.values(s.objects).some(q => q.body || q.car)) ||
          Object.values(o.doc.scripts).some(c => /\bphysics\b/.test(c)),
        models = Object.values(o.doc.files).some(f => f.kind === 'model');
      game = await run({
        ...o,
        memory,
        log,
        guard: true,
        blobOf: name => ask('blob', name),
        physicsUrl: needs ? await url('rapier3d.js') : undefined,
        meshUrl: models ? await url('tachyon-mesh.js') : undefined,
        opened: s => {
          out('scene', s);
        },
      });
      game.seen = (k, v) => out('seen', [k, v]);
      if (o.mute) game.app.sound.muted = true;
      hook();
      return { backend: game.app.backend };
    },
    pause() {
      game.app.pause();
    },
    resume() {
      game.app.resume();
    },
    step() {
      game.app.resume();
      game.app.frame(1 / 60);
      game.app.pause();
    },
    mute(v) {
      game.app.sound.muted = v;
    },
    speed(v) {
      game.app.speed = v;
    },
    list() {
      return game.list
        .filter(n => !n.thing.gone)
        .map(n => ({
          id: n.id,
          name: n.thing.name,
          up: n.up?.id,
          on: n.active,
          prefab: n.o.prefab,
          kind: Object.keys(PARTS).find(p => n.o[p]),
        }));
    },
    read(id) {
      const n = game?.nodes.get(id);
      if (!n || n.thing.gone) return null;
      const s = {};
      for (const [k, v] of n.scripts) {
        s[k] = {};
        for (const f of Object.keys(v)) {
          const x = v[f];
          if (x === null || ['number', 'string', 'boolean'].includes(typeof x) || (Array.isArray(x) && x.every(q => typeof q === 'number')))
            s[k][f] = typeof x === 'number' ? tidy(x) : x;
          else if (nodeOf.has(x)) s[k][f] = nodeOf.get(x).id;
        }
      }
      return { ...live(n), scripts: s, speed: n.thing.b ? tidy(n.thing.b.speed) : undefined };
    },
    poke(id, path, value) {
      const n = game?.nodes.get(id);
      if (!n) return false;
      const [a, b, c] = path.split('.');
      if (a === 'scripts') {
        const s = n.scripts.get(b);
        if (s) s[c] = game.link(n, value, null, c, b);
        return !!s;
      }
      if (a === 'name' || a === 'tag') {
        n[a] = value;
        n.thing[a] = value;
        return true;
      }
      if (a === 'on') {
        game.wake(n, value !== false);
        return true;
      }
      if (value === undefined || value === null) value = b ? PARTS[a]?.fields[b]?.d : BASE[a]?.d;
      if (a === 'at' || a === 'turn' || a === 'scale') {
        if (a === 'at' && n.thing.b?.type === 'dynamic') n.thing.velocity = { x: 0, y: 0, z: 0 };
        pose(n, { path: a, keys: [[0, value]] }, 0, false);
        return true;
      }
      if (a === 'agent' || a === 'camera' || a === 'player') n.o = { ...n.o, [a]: { ...n.o[a], [b]: value } };
      if (a === 'camera') game.look(n);
      else pose(n, { path, keys: [[0, value]] }, 0, false);
      return true;
    },
    world(w) {
      return surroundings(game.app, game.doc, w, game.files, false);
    },
    stats() {
      const A = game.app,
        R = A.renderer;
      return {
        fps: Math.round(A.fps),
        ms: Math.round(A.cost * 100) / 100,
        things: A.world.items,
        draws: R.stats?.draws ?? A.world.draws,
        memory: A.memory,
        scene: game.scene,
        time: Math.round(game.time * 10) / 10,
        state: plain(game.state),
        w: A.width,
        h: A.height,
        backend: A.backend,
      };
    },
    async shot(o = {}) {
      return picture(o);
    },
    run(code) {
      return evaluate(code);
    },
    logs(n = 50) {
      return logs.slice(-n);
    },
    free(on) {
      look(on);
    },
    frame(id) {
      if (free) {
        const n = game.nodes.get(id);
        if (n) free.go(n.thing.world);
      }
    },
    async test(o) {
      return test(game, o, { evaluate, picture, logs, free: look });
    },
  };
  const plain = v => {
    try {
      return JSON.parse(JSON.stringify(v, (k, x) => (nodeOf.has(x) ? `[${x.name}]` : typeof x === 'number' ? tidy(x) : x)));
    } catch {
      return {};
    }
  };
  async function evaluate(code) {
    const key = '__tachyon_' + Math.random().toString(36).slice(2),
      s = $.createElement('script');
    let f = null,
      oops = null;
    globalThis[key] = g => {
      f = g;
    };
    const err = e => {
      oops = e.message.replace(/^Uncaught /, '');
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    addEventListener('error', err, true);
    const wrap = b => {
      s.textContent = `${key}(async (game, app, player, find) => { ${b}\n})`;
      const q = s.cloneNode(true);
      $.head.append(q);
      q.remove();
    };
    wrap(`return (${code}\n)`);
    if (!f) {
      oops = null;
      wrap(code);
    }
    removeEventListener('error', err, true);
    delete globalThis[key];
    if (!f) throw new Error(oops || 'That could not be read');
    const v = await f(game, game.app, game.player, n => game.find(n));
    return v === undefined
      ? null
      : nodeOf.has(v)
        ? live(nodeOf.get(v))
        : typeof v === 'object' && v !== null
          ? plain(v)
          : typeof v === 'function'
            ? '[function]'
            : v;
  }
  async function picture({ wide = 960, high, ui = true } = {}) {
    // what the player sees, with the buttons and text on top
    const A = game.app,
      c = A.canvas,
      was = A.skip;
    A.skip = false;
    A.wake();
    A.dirty = 2;
    A.renderer.frame(A.world, c.width, c.height);
    const k = Math.min(1, wide / A.width),
      W = Math.round(A.width * k),
      H = high || Math.round(A.height * k),
      o = new OffscreenCanvas(W, H),
      g = o.getContext('2d');
    g.drawImage(c, 0, 0, W, H);
    A.skip = was;
    if (ui) {
      g.scale(k, k);
      paintUi(g, $.querySelector('.ty-ui'));
    }
    return o.convertToBlob({ type: 'image/jpeg', quality: 0.82 });
  }
  function hook() {
    let last = 0;
    game.app.onResize(() => out('size', [game.app.width, game.app.height]));
    setInterval(() => {
      if (game) out('beat', jobs.stats());
    }, 500);
    addEventListener('keydown', e => {
      if (e.key === 'Escape' || ((e.ctrlKey || e.metaKey) && /^[ps]$/i.test(e.key)) || e.key === 'F5') {
        if (e.key !== 'Escape') e.preventDefault();
        out('key', { key: e.key, ctrl: e.ctrlKey || e.metaKey, shift: e.shiftKey });
      }
    });
    void last;
  }
  function look(on) {
    // look round freely while the game goes on
    const C = game.app.camera;
    if (!on) {
      free?.off();
      free = null;
      return;
    }
    if (free) return;
    const W = game.app.world.camera,
      d = W.eye.map((v, i) => v - W.target[i]),
      l = Math.hypot(...d) || 8,
      S = { at: [...W.target], yaw: Math.atan2(d[0], d[2]), tilt: Math.asin(clamp(d[1] / l, -1, 1)), dist: l },
      apply = C.apply,
      pane = $.createElement('div');
    pane.style.cssText = 'position:fixed;inset:0;z-index:15;touch-action:none;cursor:grab';
    C.apply = dt => {
      apply.call(C, dt);
      const c = Math.cos(S.tilt),
        e = [Math.sin(S.yaw) * c, Math.sin(S.tilt), Math.cos(S.yaw) * c];
      for (let i = 0; i < 3; i++) {
        W.eye[i] = S.at[i] + e[i] * S.dist;
        W.target[i] = S.at[i];
      }
      W.fov = 55;
      W.ortho = 0;
      W.roll = 0;
    };
    const P = new Map();
    let gap = 0,
      moved = 0;
    pane.onpointerdown = e => {
      pane.setPointerCapture(e.pointerId);
      P.set(e.pointerId, [e.clientX, e.clientY]);
      moved = 0;
      if (P.size === 2) {
        const [a, b] = [...P.values()];
        gap = Math.hypot(a[0] - b[0], a[1] - b[1]);
      }
    };
    pane.onpointermove = e => {
      const p = P.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p[0],
        dy = e.clientY - p[1];
      moved += Math.abs(dx) + Math.abs(dy);
      p[0] = e.clientX;
      p[1] = e.clientY;
      const pan = P.size > 1 || e.buttons & 4 || e.shiftKey;
      if (P.size === 2) {
        const [a, b] = [...P.values()],
          g = Math.hypot(a[0] - b[0], a[1] - b[1]);
        S.dist = clamp((S.dist * gap) / Math.max(g, 1), 0.3, 2000);
        gap = g;
      }
      if (pan) {
        const k = (S.dist / innerHeight) * (P.size > 1 ? 0.5 : 1),
          s = Math.sin(S.yaw),
          c = Math.cos(S.yaw),
          t = Math.sin(S.tilt);
        S.at[0] -= (c * dx + s * t * -dy * -1) * k;
        S.at[2] -= (-s * dx + c * t * -dy * -1) * k;
        S.at[1] += Math.cos(S.tilt) * dy * k;
      } else {
        S.yaw -= dx * 0.006;
        S.tilt = clamp(S.tilt + dy * 0.006, -1.5, 1.5);
      }
      game.app.wake();
    };
    pane.onpointerup = pane.onpointercancel = e => {
      if (P.delete(e.pointerId) && moved < 8 && e.type === 'pointerup') {
        const f = 2 * Math.tan((55 * Math.PI) / 360),
          a = innerWidth / innerHeight,
          x = (e.clientX / innerWidth - 0.5) * f * a,
          y = (0.5 - e.clientY / innerHeight) * f,
          fw = W.target.map((v, i) => (v - W.eye[i]) / S.dist),
          q = quat.look(fw.map(v => -v)),
          dir = quat.rotate(q, [x, y, -1]),
          h = game.app.raycast([...W.eye], dir);
        let t = h?.thing;
        while (t && !nodeOf.has(t)) t = t.up;
        out('pick', t ? nodeOf.get(t).id : null);
      }
    };
    pane.onwheel = e => {
      e.preventDefault();
      S.dist = clamp(S.dist * Math.exp(e.deltaY * 0.0012), 0.3, 2000);
      game.app.wake();
    };
    $.body.append(pane);
    free = {
      go: p => {
        S.at = [...p];
      },
      off: () => {
        delete C.apply;
        pane.remove();
      },
    };
    if (Object.prototype.hasOwnProperty.call(C, 'apply') === false) C.apply = apply;
  }
  addEventListener('message', e => {
    if (e.source !== parent || e.data?.tachyon !== 'hello' || port) return;
    port = e.ports[0];
    port.onmessage = async ({ data: m }) => {
      if (m.reply) {
        const w = waiting.get(m.reply);
        waiting.delete(m.reply);
        m.error ? w?.[1](new Error(m.error)) : w?.[0](m.value);
        return;
      }
      try {
        if (!jobs[m.do]) throw new Error(`no job "${m.do}"`);
        port.postMessage({ reply: m.id, value: await jobs[m.do](...(m.args || [])) });
      } catch (x) {
        port.postMessage({ reply: m.id, error: String(x?.message || x).replace(/^Tachyon: /, '') });
      }
    };
    port.postMessage({ event: 'ready' });
  });
  parent.postMessage({ tachyon: 'frame' }, '*');
}
// draws the HTML buttons and text into a picture
export function paintUi(g, root) {
  if (!root) return;
  const walk = e => {
    const s = getComputedStyle(e);
    if (s.display === 'none' || s.visibility === 'hidden' || +s.opacity === 0) return;
    const r = e.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) {
      [...e.children].forEach(walk);
      return;
    }
    g.save();
    g.globalAlpha *= +s.opacity;
    const bg = s.backgroundColor,
      rad = Math.min(parseFloat(s.borderTopLeftRadius) || 0, r.width / 2, r.height / 2);
    if (bg && !/, 0\)$|transparent/.test(bg)) {
      g.fillStyle = bg;
      g.beginPath();
      g.roundRect(r.x, r.y, r.width, r.height, rad);
      g.fill();
    }
    if (e.tagName === 'IMG' && e.complete && e.naturalWidth > 1)
      try {
        g.drawImage(e, r.x, r.y, r.width, r.height);
      } catch {
        /* from elsewhere */
      }
    for (const c of e.childNodes)
      if (c.nodeType === 3 && c.textContent.trim()) {
        const q = $.createRange();
        q.selectNodeContents(c);
        const b = q.getBoundingClientRect();
        g.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
        g.fillStyle = s.color;
        g.textBaseline = 'middle';
        const L = c.textContent.split('\n'),
          h = b.height / L.length;
        if (s.textShadow !== 'none') {
          g.shadowColor = 'rgba(0,0,0,.45)';
          g.shadowBlur = 4;
        }
        L.forEach((l, i) => g.fillText(l, b.x, b.y + h * (i + 0.5)));
        g.shadowColor = 'transparent';
      }
    g.restore();
    [...e.children].forEach(walk);
  };
  walk(root);
}
void getAt;
void viewOf;
if (window.TACHYON_GAME) alone(window.TACHYON_GAME);
else if (parent !== window) inside();
