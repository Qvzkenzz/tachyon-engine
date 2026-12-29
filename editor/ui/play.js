// The Play button. The game runs in a page of its own, shut off from the editor, and answers by message.
import { h, icon, toast, pref } from './dom.js';
import { S, emit, set, run, blobOf, get, versions } from './store.js';
import { V } from './scene.js';

const SIZES = {
  'Fill the view': null,
  '16:9': [1280, 720],
  iPhone: [844, 390],
  'iPhone upright': [390, 844],
  iPad: [1180, 820],
  'iPad upright': [820, 1180],
  '1080p': [1920, 1080],
};
const texts = new Map(),
  text = f => {
    let t = texts.get(f);
    if (!t)
      texts.set(
        f,
        (t = fetch(new URL(f, document.baseURI))
          .then(r => (r.ok ? r.text() : null))
          .catch(() => null)),
      );
    return t;
  };
export function frame(host, on = {}) {
  // a page with a game in it -> { el, job(name, ...args), close() }
  let port = null,
    n = 0,
    closed = false;
  const wait = new Map(),
    el = h('iframe', {
      title: 'Game',
      allow: 'autoplay; fullscreen; gamepad; accelerometer; gyroscope; xr-spatial-tracking; focus-without-user-activation',
    });
  let sealed = true;
  const F = {
    el,
    beat: performance.now(),
    job: (name, ...args) =>
      new Promise((ok, no) => {
        if (closed) return no(new Error('The game has stopped'));
        const id = ++n;
        wait.set(id, [ok, no]);
        F.ready.then(() => port.postMessage({ do: name, args, id }));
      }),
    close() {
      if (closed) return;
      closed = true;
      removeEventListener('message', hear);
      for (const [, no] of wait.values()) no(new Error('The game has stopped'));
      wait.clear();
      port?.close();
      el.remove();
    },
  };
  let go;
  F.ready = new Promise(ok => {
    go = ok;
  });
  const hear = e => {
    if (e.source !== el.contentWindow || e.data?.tachyon !== 'frame' || port) return;
    const c = new MessageChannel();
    port = c.port1;
    port.onmessage = ({ data: m }) => {
      if (m.reply) {
        const w = wait.get(m.reply);
        wait.delete(m.reply);
        if (w) m.error ? w[1](new Error(m.error)) : w[0](m.value);
        return;
      }
      if (m.ask) {
        const f = m.ask === 'blob' ? blobOf(m.args[0]) : m.ask === 'file' ? text(m.args[0]) : Promise.resolve(null);
        f.then(
          v => port.postMessage({ reply: m.id, value: v }),
          x => port.postMessage({ reply: m.id, error: x.message }),
        );
        return;
      }
      if (m.event === 'ready') return go();
      if (m.event === 'beat') F.beat = performance.now();
      on[m.event]?.(m.data);
    };
    el.contentWindow.postMessage({ tachyon: 'hello' }, '*', [c.port2]);
  };
  addEventListener('message', hear);
  const load = () => {
    if (sealed) el.setAttribute('sandbox', 'allow-scripts allow-pointer-lock allow-popups allow-popups-to-escape-sandbox');
    else el.removeAttribute('sandbox');
    el.src = 'play.html';
    host.append(el);
  };
  load();
  setTimeout(() => {
    if (!port && !closed) {
      sealed = false;
      el.remove();
      load();
    }
  }, 12000);
  return F;
}
let F = null,
  box = null,
  poll = 0,
  changed = new Map(),
  list = [],
  watch = null;
export const Play = {
  get on() {
    return S.playing;
  },
  stats: null,
  free: false,
  size: pref.get('size', 'Fill the view'),
  SIZES,
  async start(scene) {
    if (S.playing) return;
    S.asset = null;
    changed = new Map();
    list = [];
    this.stats = null;
    this.free = false;
    box = h('div', { id: 'game' });
    V.app.stop();
    set('playing', true);
    set('paused', false);
    V.app.canvas.parentElement.append(box);
    const doc = S.doc;
    emit('clearlog', 'play');
    versions.add('Before playing', doc).catch(() => {});
    F = frame(box, {
      log: e => emit('log', e),
      beat: d => {
        this.stats = d;
        emit('stats', d);
      },
      scene: s => {
        emit('playscene', s);
        this.sync();
      },
      pick: id => {
        S.sel = id ? [id] : [];
        emit('sel');
        this.sync();
      },
      save: ([k, v]) => {
        const m = pref.get('save:' + S.id, {});
        m[k] = v;
        pref.set('save:' + S.id, m);
      },
      key: k => {
        if (k.key !== 'Escape') emit('gamekey', k);
      },
    });
    this.fit();
    const me = F;
    try {
      await F.job('start', {
        doc,
        scene: scene || (doc.scenes[S.space] ? S.space : doc.start),
        memory: pref.get('save:' + S.id, {}),
        mute: pref.get('mute', false),
      });
      if (F === me) {
        me.el.focus();
        poll = setInterval(() => this.sync(), 220);
        watch = setInterval(() => {
          if (F === me && !S.paused && !document.hidden && performance.now() - me.beat > 6000) {
            clearInterval(watch);
            toast('The game stopped answering. A script may be stuck', 'Stop it', () => this.stop());
          }
        }, 1500);
      }
    } catch (e) {
      if (F === me) emit('log', { kind: 'error', text: e.message, t: 0 });
    }
  },
  stop() {
    if (!S.playing) return;
    clearInterval(poll);
    clearInterval(watch);
    F?.close();
    F = null;
    box?.remove();
    box = null;
    this.stats = null;
    list = [];
    const keep = [...changed.values()].filter(c => get(c.id));
    S.playing = false;
    S.paused = false;
    S.sel = S.sel.filter(id => get(id));
    V.app.last = 0;
    V.app.start();
    emit('playing', false);
    emit('sel');
    emit('stats', null);
    emit('live', {});
    V.app.wake();
    if (keep.length)
      toast(`Keep the ${keep.length === 1 ? 'change' : keep.length + ' changes'} you made while playing?`, 'Keep', () =>
        run(
          keep.map(c => ({ set: c.id, to: { [c.path]: c.v } })),
          { label: 'Keep changes' },
        ),
      );
  },
  toggle() {
    S.playing ? this.stop() : this.start();
  },
  pause() {
    if (!S.playing) return;
    set('paused', !S.paused);
    F.job(S.paused ? 'pause' : 'resume');
  },
  step() {
    if (!S.playing) return;
    if (!S.paused) set('paused', true);
    F.job('step');
    this.sync();
  },
  mute() {
    const m = !pref.get('mute', false);
    pref.set('mute', m);
    if (S.playing) F.job('mute', m);
    emit('mute', m);
  },
  look(on) {
    this.free = on;
    F?.job('free', on);
    emit('free', on);
  },
  frame(id) {
    F?.job('frame', id);
  },
  poke(id, path, v) {
    changed.set(id + path, { id, path, v });
    F?.job('poke', id, path, v).then(ok => {
      if (!ok) toast('That can only change while the game is stopped');
      this.sync();
    });
  },
  object: id => list.find(o => o.id === id) || null,
  list: () => list,
  job: (...a) => (F ? F.job(...a) : Promise.reject(new Error('Nothing is playing'))),
  async sync() {
    if (!F || this.syncing) return;
    this.syncing = true;
    try {
      const l = await F.job('list');
      const k = l.map(o => o.id + o.on + o.name).join();
      if (k !== this.key) {
        this.key = k;
        list = l;
        emit('livelist');
      }
      const id = S.sel[0];
      if (id) {
        const o = await F.job('read', id);
        const e = get(id) || {};
        emit(
          'live',
          o
            ? {
                [id]: {
                  ...e,
                  ...o,
                  inside: undefined,
                  scripts: Object.fromEntries(Object.entries(o.scripts || {}).map(([n, v]) => [n, { ...e.scripts?.[n], ...v }])),
                },
              }
            : {},
        );
      }
    } catch {
      /* it closed */
    }
    this.syncing = false;
  },
  fit() {
    if (!box) return;
    const s = SIZES[this.size],
      f = F.el;
    box.classList.toggle('sized', !!s);
    if (!s) {
      f.style.cssText = '';
      return;
    }
    const k = Math.min(1, (box.clientWidth - 20) / s[0], (box.clientHeight - 20) / s[1]);
    f.style.cssText = `width:${s[0]}px;height:${s[1]}px;transform:scale(${k});flex:none;position:absolute;left:50%;top:50%;margin:${-s[1] / 2}px 0 0 ${-s[0] / 2}px`;
  },
  resize(n) {
    this.size = n;
    pref.set('size', n);
    this.fit();
  },
};
addEventListener('resize', () => Play.fit());
// a quiet copy of the game for trying things out, used by the AI and by "Test"
export async function tryOut(doc, o = {}) {
  const host = h('div', { style: 'position:fixed;left:-4000px;top:0;width:960px;height:540px;pointer-events:none', 'aria-hidden': 'true' });
  document.body.append(host);
  const logs = [],
    f = frame(host, { log: e => logs.push(e) });
  try {
    await Promise.race([
      f.job('start', { doc, scene: o.scene, memory: {}, mute: true, quiet: true, pixels: 1, quality: 'medium' }),
      new Promise((_, no) => setTimeout(() => no(new Error('The game took too long to start')), 45000)),
    ]);
    const r = await Promise.race([
      f.job('test', o),
      new Promise((_, no) =>
        setTimeout(() => no(new Error('The playtest took too long, so it was stopped. A script may never end')), 60000),
      ),
    ]);
    const early = logs.filter(l => l.kind === 'error' && !r.errors.some(e => e.startsWith(l.text))).map(l => l.text);
    r.errors = [...new Set([...early, ...r.errors])];
    return r;
  } finally {
    f.close();
    host.remove();
  }
}
void icon;
