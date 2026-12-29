// Playing together. Everyone in a room sees everyone else's things move, smoothly, and can send each other messages.
//   const room = await app.join('my-room', { name: 'Sam', supabase: { url, key } })
// Without supabase or socket, rooms work between tabs of the same browser, which is handy while you build.
import { quat, lerp } from './math.js';

const now = () => performance.now() / 1000,
  id6 = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), b => (b % 36).toString(36)).join(''),
  r3 = v => Math.round(v * 1000) / 1000,
  r2 = v => Math.round(v * 100) / 100;

// ---------- roads between players ----------
class Tabs {
  constructor(name) {
    this.c = new BroadcastChannel('tachyon:' + name);
    this.c.onmessage = e => this.got?.(e.data);
    this.rate = 20;
    this.ok = Promise.resolve();
  }
  send(m) {
    this.c.postMessage(m);
  }
  close() {
    this.c.close();
  }
}
class Socket {
  // Supabase Realtime (any project's address and public key), or your own relay that repeats each message to everyone else
  constructor(name, o) {
    this.o = o;
    this.name = name;
    const S = (this.sb = o.supabase);
    this.topic = 'realtime:tachyon-' + name;
    this.url = S
      ? S.url
          .replace(/^http/, 'ws')
          .replace(/\/+$/, '')
          .replace(/\/realtime\/v1.*$/, '') + `/realtime/v1/websocket?apikey=${encodeURIComponent(S.key)}&vsn=1.0.0`
      : o.socket + (o.socket.includes('?') ? '&' : '?') + 'room=' + encodeURIComponent(name);
    this.rate = 8;
    this.ref = 1;
    this.tries = 0;
    this.wait = [];
    this.ok = new Promise((y, n) => {
      this.yes = y;
      this.no = n;
    });
    this.open();
    this.beat = setInterval(() => {
      if (!this.live) return;
      if (S) this.raw('phoenix', 'heartbeat', {});
      if (now() - (this.heard || now()) > 50) this.again();
    }, 20000);
    this.back = () => {
      if (!document.hidden && (!this.ws || this.ws.readyState !== 1 || now() - (this.heard || 0) > 45)) this.again();
    };
    document.addEventListener('visibilitychange', this.back);
    addEventListener('online', this.back);
  }
  raw(topic, event, payload) {
    try {
      this.ws.send(JSON.stringify({ topic, event, payload, ref: String(this.ref++) }));
    } catch {
      /* it reconnects by itself */
    }
  }
  open() {
    let ws;
    try {
      ws = this.ws = new WebSocket(this.url);
    } catch (e) {
      return this.no(e);
    }
    ws.onopen = () => {
      this.heard = now();
      if (this.sb)
        this.raw(this.topic, 'phx_join', {
          config: { broadcast: { ack: false, self: false }, presence: { key: '' }, postgres_changes: [], private: false },
          access_token: this.sb.key,
        });
      else this.ready();
    };
    ws.onmessage = e => {
      if (ws !== this.ws) return;
      this.heard = now();
      let m;
      try {
        m = JSON.parse(e.data);
      } catch {
        return;
      }
      if (!this.sb) return this.got?.(m);
      if (m.topic !== this.topic) return;
      if (m.event === 'phx_reply' && !this.live) {
        if (m.payload?.status === 'ok') this.ready();
        else if (this.tries > 3)
          this.no(new Error('Tachyon: the room server said no: ' + JSON.stringify(m.payload?.response || {}).slice(0, 200)));
      } else if (m.event === 'broadcast' && m.payload?.event === 't') this.got?.(m.payload.payload);
    };
    ws.onclose = ws.onerror = () => {
      if (ws !== this.ws || this.shut) return;
      this.live = false;
      this.ws = null;
      if (++this.tries > 8 && !this.once)
        this.no(new Error('Tachyon: could not reach the room server. Check the address, the key and the network.'));
      clearTimeout(this.t);
      this.t = setTimeout(() => this.open(), Math.min(6000, 300 * 1.8 ** this.tries));
    };
  }
  ready() {
    this.live = true;
    this.once = true;
    this.tries = 0;
    this.yes();
    for (const m of this.wait.splice(0)) this.send(m);
    this.up?.();
  }
  again() {
    const w = this.ws;
    this.ws = null;
    this.live = false;
    if (w) {
      w.onclose = w.onerror = w.onmessage = null;
      try {
        w.close();
      } catch {
        /* gone already */
      }
    }
    if (!this.shut) this.open();
  }
  send(m) {
    if (!this.live) {
      if (this.wait.length < 60) this.wait.push(m);
      return;
    }
    if (this.sb) this.raw(this.topic, 'broadcast', { type: 'broadcast', event: 't', payload: m });
    else
      try {
        this.ws.send(JSON.stringify(m));
      } catch {
        /* it reconnects by itself */
      }
  }
  close() {
    this.shut = true;
    clearInterval(this.beat);
    clearTimeout(this.t);
    document.removeEventListener('visibilitychange', this.back);
    removeEventListener('online', this.back);
    if (this.sb && this.live) this.raw(this.topic, 'phx_leave', {});
    const w = this.ws;
    setTimeout(() => w?.close(), 60);
  }
}

// ---------- another player ----------
class Player {
  constructor(room, id, name, born) {
    this.room = room;
    this.id = id;
    this.name = name;
    this.born = born;
    this.heard = now();
    this.things = new Map();
    this.data = {};
    this.ping = 0;
  }
  get direct() {
    return this.dc?.readyState === 'open';
  }
  // a straight connection between two players: faster, and it spares the server. If a network won't allow it, the room carries on without
  link(first) {
    if (this.pc || this.room.o.direct === false || typeof RTCPeerConnection === 'undefined') return;
    const R = this.room;
    let pc;
    try {
      pc = this.pc = new RTCPeerConnection({
        iceServers: R.o.ice || [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }],
      });
    } catch {
      return;
    }
    pc.onicecandidate = e => {
      if (e.candidate) R.post({ k: 'ice', to: this.id, c: e.candidate.toJSON() });
    };
    const dc = (this.dc = pc.createDataChannel('t', { negotiated: true, id: 1, ordered: false, maxRetransmits: 0 }));
    dc.onmessage = e => {
      try {
        R.take(JSON.parse(e.data), true);
      } catch {
        /* not ours */
      }
    };
    pc.onconnectionstatechange = () => {
      if (/failed|closed/.test(pc.connectionState)) {
        this.unlink();
        if (first && this.tries++ < 2) setTimeout(() => R.players.has(this.id) && this.link(true), 4000);
      }
    };
    this.tries ??= 0;
    if (first)
      pc.createOffer()
        .then(o => pc.setLocalDescription(o))
        .then(() => R.post({ k: 'sdp', to: this.id, d: { type: pc.localDescription.type, sdp: pc.localDescription.sdp } }))
        .catch(() => this.unlink());
  }
  async signal(m) {
    if (m.k === 'sdp') {
      if (m.d.type === 'offer') {
        this.unlink();
        this.link(false);
      }
      const pc = this.pc;
      if (!pc) return;
      await pc.setRemoteDescription(m.d);
      for (const c of this.early?.splice(0) || []) pc.addIceCandidate(c).catch(() => {});
      if (m.d.type === 'offer') {
        await pc.setLocalDescription(await pc.createAnswer());
        this.room.post({ k: 'sdp', to: this.id, d: { type: 'answer', sdp: pc.localDescription.sdp } });
      }
    } else if (this.pc?.remoteDescription) this.pc.addIceCandidate(m.c).catch(() => {});
    else (this.early ||= []).push(m.c);
  }
  unlink() {
    const pc = this.pc;
    this.pc = this.dc = null;
    if (pc) {
      pc.onconnectionstatechange = pc.onicecandidate = null;
      try {
        pc.close();
      } catch {
        /* closed already */
      }
    }
  }
}

// ---------- the room ----------
export class Room {
  constructor(app, name, o) {
    Object.assign(this, {
      app,
      name,
      o,
      calls: {},
      players: new Map(),
      mine: new Map(),
      makers: {},
      id: o.id || id6(),
      born: Date.now() + Math.random(),
      me: { name: o.name || 'Player', data: o.data || {} },
      clock: 0,
      sent: 0,
      n: 0,
      late: o.delay ?? 0.12,
    });
    this.me.id = this.id;
    const keep = {},
      room = this;
    this.shared = keep;
    // room.state.score = 5 is seen by everyone. Anyone can write to it, and people who join later get it too
    this.state = new Proxy(keep, {
      set(t, k, v) {
        if (Object.is(t[k], v)) return true;
        t[k] = v;
        room.post({ k: 'set', s: { [k]: v } });
        return true;
      },
      deleteProperty(t, k) {
        delete t[k];
        room.post({ k: 'set', s: { [k]: null } });
        return true;
      },
    });
    this.road = o.road || (o.supabase || o.socket ? new Socket(name, o) : new Tabs(name));
    this.road.got = m => this.take(m);
    this.road.up = () => this.hello();
    this.bye = () => this.leave();
    addEventListener('pagehide', this.bye);
  }
  get host() {
    let a = this;
    for (const p of this.players.values()) if (p.born < a.born || (p.born === a.born && p.id < a.id)) a = p;
    return a.id;
  } // the one who has been here longest
  get isHost() {
    return this.host === this.id;
  }
  get count() {
    return this.players.size + 1;
  }
  on(name, f) {
    (this.calls[name] ||= []).push(f);
    return this;
  } // 'join', 'leave', 'state', 'host', or your own messages
  fire(name, ...a) {
    for (const f of this.calls[name] || []) f(...a);
  }
  post(m) {
    m.f = this.id;
    this.road.send(m);
  }
  hello(to) {
    this.post({
      k: 'hi',
      to,
      n: this.me.name,
      b: this.born,
      d: this.me.data,
      s: to && (this.isHost || this.players.size === 1) ? this.shared : undefined,
      w: to ? 1 : 0,
      t: [...this.mine.values()].map(s => [s.id, s.kind, s.data]),
    });
  }
  // send('shoot', { x: 3 }) to everyone, or to one player
  send(type, data, to) {
    this.post({ k: 'msg', to: to?.id || to, y: type, d: data });
    return this;
  }
  // Everyone else gets to see this thing. kind: which maker they use, see room.show
  share(thing, kind = 'thing', data = {}) {
    const s = { id: id6(), t: thing, kind, data, last: '' };
    this.mine.set(s.id, s);
    this.post({ k: 'new', t: [[s.id, kind, data]] });
    return {
      data,
      set: d => {
        Object.assign(data, d);
        this.post({ k: 'upd', i: s.id, d });
      },
      stop: () => {
        this.mine.delete(s.id);
        this.post({ k: 'del', i: s.id });
      },
    };
  }
  // how to make someone else's thing when it appears: room.show('hero', (player, data) => app.add(model))
  show(kind, make, change) {
    this.makers[kind] = { make, change };
    for (const p of this.players.values()) for (const g of p.things.values()) if (g.kind === kind && !g.t) this.born_(p, g);
    return this;
  }
  born_(p, g) {
    const M = this.makers[g.kind];
    if (!M) return;
    g.t = M.make(p, g.data) || null;
    if (g.t) {
      g.t.still = false;
      g.t.owner = p;
    }
  }
  add(p, l) {
    for (const [id, kind, data] of l)
      if (!p.things.has(id)) {
        const g = { id, kind, data, t: null, log: [] };
        p.things.set(id, g);
        this.born_(p, g);
      }
  }
  gone(p, g) {
    p.things.delete(g.id);
    if (g.t && !g.t.gone) g.t.remove?.();
  }
  take(m, direct) {
    if (!m || m.f === this.id || (m.to && m.to !== this.id)) return;
    let p = this.players.get(m.f);
    if (m.k === 'hi') {
      const fresh = !p;
      if (fresh) {
        if (this.o.max && this.players.size + 1 >= this.o.max && !m.w && this.isHost) {
          this.post({ k: 'full', to: m.f });
          return;
        }
        this.players.set(m.f, (p = new Player(this, m.f, m.n, m.b)));
      }
      p.name = m.n;
      p.data = m.d || {};
      p.heard = now();
      if (!m.w) this.hello(m.f);
      if (m.s) {
        Object.assign(this.shared, m.s);
        this.fire('state', m.s);
      }
      this.add(p, m.t || []);
      if (fresh) {
        this.fire('join', p);
        this.hosted();
        if (this.id < p.id) setTimeout(() => this.players.get(p.id) === p && p.link(true), 300);
      }
      return;
    }
    if (m.k === 'full') {
      this.full = true;
      this.fire('full');
      return this.leave();
    }
    if (!p) {
      if (m.k === 'mv' && now() - (this.asked || 0) > 2) {
        this.asked = now();
        this.hello();
      }
      return;
    }
    p.heard = now();
    switch (m.k) {
      case 'mv': {
        if (p.seq && m.q <= p.seq && p.seq - m.q < 5000) return;
        p.seq = m.q;
        const at = now(),
          off = m.t - at;
        p.off = p.off === undefined ? off : off > p.off ? off : p.off + (off - p.off) * 0.01;
        for (const e of m.l) {
          const g = p.things.get(e[0]);
          if (!g) continue;
          g.log.push({ t: m.t, v: e });
          if (g.log.length > 24) g.log.shift();
        }
        break;
      }
      case 'new':
        this.add(p, m.t);
        break;
      case 'del': {
        const g = p.things.get(m.i);
        if (g) this.gone(p, g);
        break;
      }
      case 'upd': {
        const g = p.things.get(m.i);
        if (g) {
          Object.assign(g.data, m.d);
          this.makers[g.kind]?.change?.(g.t, m.d, p);
        }
        break;
      }
      case 'msg':
        this.fire(m.y, m.d, p);
        break;
      case 'set':
        for (const k in m.s)
          if (m.s[k] === null) delete this.shared[k];
          else this.shared[k] = m.s[k];
        this.fire('state', m.s, p);
        break;
      case 'sdp':
      case 'ice':
        p.signal(m).catch(() => {});
        break;
      case 'bye':
        this.lost(p);
        break;
    }
    void direct;
  }
  lost(p) {
    if (!this.players.delete(p.id)) return;
    p.unlink();
    for (const g of [...p.things.values()]) this.gone(p, g);
    this.fire('leave', p);
    this.hosted();
  }
  hosted() {
    const h = this.host;
    if (h !== this.was) {
      this.was = h;
      this.fire('host', h === this.id);
    }
  }
  pack(s) {
    // what others need to draw this thing
    const t = s.t;
    if (t.gone) {
      this.mine.delete(s.id);
      this.post({ k: 'del', i: s.id });
      return null;
    }
    if (t.v && t.layer !== undefined) return [s.id, r2(t.x), r2(t.y), r3(t.angle || 0), t.frame || 0, t.flip ? 1 : 0];
    const w = t.world,
      q = t.q;
    return [s.id, r3(w[0]), r3(w[1]), r3(w[2]), ...q.map(r3), t.playing || 0, t.speed === 1 || t.speed === undefined ? 0 : r2(t.speed)];
  }
  tick(dt, raw) {
    this.clock += raw;
    const T = now();
    for (const p of [...this.players.values()]) if (T - p.heard > (this.o.timeout ?? 9)) this.lost(p);
    const all = this.players.size && [...this.players.values()].every(p => p.direct),
      rate = all ? (this.o.rate ?? 20) : Math.min(this.o.rate ?? 20, this.road.rate);
    if (this.clock > 1 / rate) {
      this.clock = 0;
      const l = [];
      for (const s of this.mine.values()) {
        const v = this.pack(s);
        if (!v) continue;
        const k = v.join();
        if (k !== s.last || this.n % 16 === 0) l.push(v);
        s.last = k;
      }
      this.n++;
      if (this.players.size && (l.length || this.n % 16 === 0)) {
        const m = { k: 'mv', f: this.id, q: this.n, t: r3(T), l };
        let relay = false;
        const txt = JSON.stringify(m);
        for (const p of this.players.values())
          if (p.direct) {
            try {
              p.dc.send(txt);
            } catch {
              relay = true;
            }
          } else relay = true;
        if (relay) this.road.send(m);
      }
    }
    for (const p of this.players.values()) {
      if (p.off === undefined) continue;
      const at = T + p.off - this.late - (p.direct ? 0 : 0.08);
      for (const g of p.things.values()) {
        const L = g.log,
          t = g.t;
        if (!t || !L.length || t.gone) continue;
        let i = L.length - 1;
        while (i > 0 && L[i].t > at) i--;
        const a = L[i],
          b = L[i + 1],
          k = b ? Math.max(0, Math.min(1, (at - a.t) / (b.t - a.t || 1))) : 0,
          A = a.v,
          B = b ? b.v : A;
        while (L.length > 2 && L[1].t < at - 0.5) L.shift();
        if (A.length < 8) {
          t.x = lerp(A[1], B[1], k);
          t.y = lerp(A[2], B[2], k);
          let d = B[3] - A[3];
          d -= Math.round(d / 6.2831853) * 6.2831853;
          t.angle = A[3] + d * k;
          if ('frame' in t) t.frame = A[4];
          if ('flip' in t) t.flip = !!A[5];
        } else {
          const far = Math.hypot(B[1] - A[1], B[2] - A[2], B[3] - A[3]) > 12;
          const f = far ? (k > 0.5 ? 1 : 0) : k;
          t.at(lerp(A[1], B[1], f), lerp(A[2], B[2], f), lerp(A[3], B[3], f));
          t.q = quat.slerp(A.slice(4, 8), B.slice(4, 8), f);
          if (A[8] && t.play && t.playing !== A[8]) t.play(A[8], { fade: 0.15, speed: A[9] || 1 });
        }
      }
    }
  }
  leave() {
    if (this.left) return;
    this.left = true;
    try {
      this.post({ k: 'bye' });
    } catch {
      /* the road is gone */
    }
    for (const p of [...this.players.values()]) {
      p.unlink();
      for (const g of [...p.things.values()]) this.gone(p, g);
    }
    this.players.clear();
    removeEventListener('pagehide', this.bye);
    this.road.close();
    this.app.extras.delete(this);
  }
  remove() {
    this.leave();
  }
}
export const net = {
  // { name, max, supabase: { url, key } or socket: 'wss://...', data, rate, direct: false to always go through the server }
  async join(room, o = {}) {
    const R = new Room(
      this,
      String(room)
        .toLowerCase()
        .replace(/[^a-z0-9_-]+/g, '-')
        .slice(0, 60),
      o,
    );
    await R.road.ok;
    this.extras.add(R);
    R.hello();
    await new Promise(r => setTimeout(r, o.supabase || o.socket ? 700 : 160));
    if (R.full) throw new Error('Tachyon: that room is full.');
    R.hosted();
    return R;
  },
};
