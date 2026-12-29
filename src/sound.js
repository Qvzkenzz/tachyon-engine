// Sound effects, music and 3D sound. Also makes its own effects and tunes, so a game can have sound without any files.
const EFFECTS = {
  // wave, start pitch, end pitch, seconds, extras
  jump: ['square', 260, 620, 0.16, { v: 0.35 }],
  coin: ['square', 988, 988, 0.28, { v: 0.3, step: [0.07, 1.335] }],
  hit: ['noise', 900, 120, 0.18, { v: 0.6, mix: 0.5, low: 220 }],
  explosion: ['noise', 420, 30, 0.9, { v: 0.9, mix: 0.35, low: 70 }],
  laser: ['sawtooth', 1400, 180, 0.2, { v: 0.3 }],
  power: ['square', 330, 990, 0.5, { v: 0.3, step: [0.1, 1.26] }],
  click: ['sine', 720, 480, 0.05, { v: 0.4 }],
  step: ['noise', 380, 160, 0.07, { v: 0.25 }],
  land: ['noise', 300, 60, 0.14, { v: 0.5, mix: 0.5, low: 90 }],
  lose: ['triangle', 420, 90, 0.8, { v: 0.5, vib: 6 }],
  win: ['square', 523, 523, 0.8, { v: 0.3, step: [0.13, 1.26] }],
  whoosh: ['noise', 300, 1500, 0.35, { v: 0.3, bell: true }],
  splash: ['noise', 1800, 300, 0.5, { v: 0.4 }],
  pop: ['sine', 300, 900, 0.08, { v: 0.5 }],
  ring: ['sine', 1320, 1318, 0.9, { v: 0.35, over: 2.76 }],
  boing: ['sine', 160, 420, 0.35, { v: 0.5, vib: 14 }],
};
const NOTE = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 },
  pitch = n => {
    const m = /^([a-g])([#b]?)(\d)$/i.exec(n);
    return m ? 440 * 2 ** ((NOTE[m[1].toLowerCase()] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + (+m[3] + 1) * 12 - 69) / 12) : 0;
  };
export class Sound {
  constructor(app) {
    this.app = app;
    this.vol = { all: 1, sfx: 1, music: 0.6 };
    this.made = new Map();
    this.playing = new Set();
    this.muted_ = false;
    this.waiting = [];
  }
  get ctx() {
    if (!this._c) {
      const C = window.AudioContext || window.webkitAudioContext;
      if (!C) return null;
      const c = (this._c = new C({ latencyHint: 'interactive' }));
      this.out = c.createGain();
      const l = c.createDynamicsCompressor();
      l.threshold.value = -10;
      l.ratio.value = 8;
      this.out.connect(l);
      l.connect(c.destination);
      this.bus = { sfx: c.createGain(), music: c.createGain() };
      this.bus.sfx.connect(this.out);
      this.bus.music.connect(this.out);
      this.levels();
    }
    return this._c;
  }
  levels() {
    if (!this._c) return;
    const t = this._c.currentTime;
    this.out.gain.setTargetAtTime(this.muted_ ? 0 : this.vol.all, t, 0.02);
    this.bus.sfx.gain.setTargetAtTime(this.vol.sfx, t, 0.02);
    this.bus.music.gain.setTargetAtTime(this.vol.music, t, 0.02);
  }
  set volume(v) {
    this.vol.all = v;
    this.levels();
  }
  get volume() {
    return this.vol.all;
  }
  set effects(v) {
    this.vol.sfx = v;
    this.levels();
  }
  set musicVolume(v) {
    this.vol.music = v;
    this.levels();
  }
  set muted(v) {
    this.muted_ = v;
    this.levels();
    if (this.song_) this.song_.el && (this.song_.el.muted = v);
  }
  get muted() {
    return this.muted_;
  }
  unlock() {
    if (this._c?.state === 'suspended') this._c.resume().catch(() => {});
    if (!this.open) {
      this.open = true;
      const w = this.waiting;
      this.waiting = [];
      for (const f of w) f();
    }
  } // browsers only allow sound after the first tap or key
  async load(src) {
    const c = this.ctx;
    if (!c) return new Clip(this, null);
    const b =
      typeof src === 'string'
        ? await fetch(src).then(r => {
            if (!r.ok) throw new Error(`Tachyon: could not load ${src}.`);
            return r.arrayBuffer();
          })
        : src;
    return new Clip(this, await c.decodeAudioData(b));
  }
  // app.sfx('coin'), or your own: { wave, from, to, time, volume, vibrato }
  make(name) {
    const key = typeof name === 'string' ? name : JSON.stringify(name);
    let clip = this.made.get(key);
    if (clip) return clip;
    const c = this.ctx;
    if (!c) return new Clip(this, null);
    const s =
      typeof name === 'string'
        ? EFFECTS[name]
        : [
            name.wave || 'square',
            name.from || 440,
            name.to || name.from || 440,
            name.time || 0.2,
            { v: name.volume ?? 0.4, vib: name.vibrato, low: name.low, mix: name.mix, over: name.over, step: name.step },
          ];
    if (!s) {
      console.warn(`Tachyon: no sound called "${name}". Try ${Object.keys(EFFECTS).join(', ')}.`);
      return new Clip(this, null);
    }
    const [wave, f0, f1, time, o] = s,
      R = c.sampleRate,
      n = Math.ceil(R * time),
      b = c.createBuffer(1, n, R),
      d = b.getChannelData(0);
    let ph = 0,
      lp = 0,
      bp = 0,
      p2 = 0,
      p3 = 0;
    for (let i = 0; i < n; i++) {
      const t = i / R,
        k = t / time;
      let f = f0 * (f1 / f0) ** k;
      if (o.step) f = f0 * o.step[1] ** Math.min(Math.floor(t / o.step[0]), 3);
      if (o.vib) f *= 1 + Math.sin(t * o.vib * 6.28) * 0.06;
      ph += f / R;
      const x = ph % 1;
      let v =
        wave === 'square'
          ? (x < 0.5 ? 1 : -1) * 0.7
          : wave === 'sawtooth'
            ? x * 2 - 1
            : wave === 'triangle'
              ? Math.abs(x * 4 - 2) - 1
              : wave === 'sine'
                ? Math.sin(x * 6.2832)
                : 0;
      if (wave === 'noise') {
        const w = Math.random() * 2 - 1,
          g = Math.min((f / R) * 6.28, 0.9);
        lp += g * (w - lp);
        bp += g * (lp - bp);
        v = (lp * 1.6 + bp) * Math.min(3, 1 / Math.sqrt(g));
        if (o.low) {
          p2 += (o.low * (1 - k * 0.6)) / R;
          v = v * (1 - (o.mix || 0.4)) + Math.sin(p2 * 6.2832) * (o.mix || 0.4) * 1.3;
        }
      }
      if (o.over) {
        p3 += (f * o.over) / R;
        v = v * 0.7 + Math.sin(p3 * 6.2832) * 0.3 * Math.exp(-k * 9);
      }
      const env = o.bell ? Math.sin(k * Math.PI) ** 1.5 : Math.min(1, t * 400) * (1 - k) ** (o.step ? 0.8 : 1.8);
      d[i] = Math.tanh(v * env * (o.v ?? 0.4) * 1.2);
    }
    clip = new Clip(this, b);
    this.made.set(key, clip);
    return clip;
  }
  // a looping tune from note names: song({ bpm: 120, tracks: [{ wave: 'triangle', notes: 'c3 . g3 . a3 . e3 .' }] })
  song(o) {
    this.stopMusic();
    const go = () => {
      const c = this.ctx;
      if (!c) return;
      const beat = 60 / (o.bpm || 110) / 2,
        T = o.tracks.map(t => ({ ...t, n: t.notes.trim().split(/\s+/) })),
        S = (this.song_ = {
          stop() {
            clearInterval(this.id);
            this.dead = true;
          },
        });
      let next = c.currentTime + 0.08,
        i = 0;
      const tick = () => {
        while (next < c.currentTime + 0.35) {
          for (const t of T) {
            const v = t.n[i % t.n.length];
            if (v === '.' || v === '-') continue;
            if (/^[xosh]$/.test(v)) {
              this.drum(v, next, t.volume ?? 0.5);
              continue;
            }
            let len = 1;
            while (t.n[(i + len) % t.n.length] === '-' && len < 32) len++;
            for (const nt of v.split('+')) {
              const f = pitch(nt);
              if (!f) continue;
              const a = c.createOscillator(),
                g = c.createGain(),
                l = c.createBiquadFilter();
              a.type = t.wave || 'triangle';
              a.frequency.value = f;
              l.type = 'lowpass';
              l.frequency.value = t.bright || 2400;
              const V = (t.volume ?? 0.5) * 0.28,
                e = next + beat * len * (t.hold ?? 0.9);
              g.gain.setValueAtTime(0, next);
              g.gain.linearRampToValueAtTime(V, next + 0.012);
              g.gain.setTargetAtTime(V * 0.5, next + 0.03, 0.12);
              g.gain.setTargetAtTime(0, e, 0.05);
              a.connect(l);
              l.connect(g);
              g.connect(this.bus.music);
              a.start(next);
              a.stop(e + 0.4);
            }
          }
          next += beat;
          i++;
        }
      };
      tick();
      S.id = setInterval(tick, 100);
    };
    this.open ? go() : this.waiting.push(go);
    return this;
  }
  // a steady noise, like rain, wind or a far-off engine: { volume, low: nothing above this pitch, high: nothing below this one }
  hiss(o = {}) {
    const H = {
      v: o.volume ?? 0.2,
      stop() {
        H.dead = true;
        H.set(0);
        if (H.s)
          setTimeout(() => {
            try {
              H.s.stop();
            } catch {}
          }, 2500);
      },
      set(v) {
        H.v = v;
        if (H.g) H.g.gain.setTargetAtTime(v, H.g.context.currentTime, 0.5);
      },
      get volume() {
        return H.v;
      },
      set volume(v) {
        H.set(v);
      },
    };
    const go = () => {
      const c = this.ctx;
      if (H.dead || !c) return;
      const n = c.createBuffer(1, c.sampleRate * 3, c.sampleRate),
        d = n.getChannelData(0);
      let l = 0;
      for (let i = 0; i < d.length; i++) {
        l = l * 0.4 + (Math.random() * 2 - 1) * 0.6;
        d[i] = l * (0.8 + Math.random() * 0.2);
      }
      const s = (H.s = c.createBufferSource()),
        f = c.createBiquadFilter(),
        g = (H.g = c.createGain());
      s.buffer = n;
      s.loop = true;
      f.type = o.high ? 'bandpass' : 'lowpass';
      f.frequency.value = o.high ? Math.sqrt(o.high * (o.low || 4000)) : o.low || 1200;
      g.gain.value = 0;
      s.connect(f);
      f.connect(g);
      g.connect(this.bus.sfx);
      s.start();
      H.set(H.v);
    };
    this.open ? go() : this.waiting.push(go);
    return H;
  }
  drum(k, t, v) {
    const c = this.ctx,
      g = c.createGain();
    g.connect(this.bus.music);
    if (k === 'x') {
      const o = c.createOscillator();
      o.frequency.setValueAtTime(150, t);
      o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
      g.gain.setValueAtTime(v, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
      o.connect(g);
      o.start(t);
      o.stop(t + 0.22);
    } else {
      const b = c.createBufferSource();
      b.buffer = this.noise ||= (() => {
        const n = c.createBuffer(1, c.sampleRate / 2, c.sampleRate),
          d = n.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        return n;
      })();
      const f = c.createBiquadFilter(),
        len = k === 's' ? 0.14 : k === 'o' ? 0.22 : 0.04;
      f.type = 'highpass';
      f.frequency.value = k === 's' ? 1400 : 7000;
      g.gain.setValueAtTime(v * (k === 's' ? 0.5 : 0.22), t);
      g.gain.exponentialRampToValueAtTime(0.001, t + len);
      b.connect(f);
      f.connect(g);
      b.start(t);
      b.stop(t + len + 0.02);
    }
  }
  music(url, o = {}) {
    this.stopMusic();
    const go = () => {
      const el = new Audio(url);
      el.loop = o.loop !== false;
      el.crossOrigin = 'anonymous';
      el.volume = 0;
      el.muted = this.muted_;
      const S = (this.song_ = {
        el,
        stop() {
          el.pause();
          el.src = '';
        },
      });
      el.play().catch(() => {});
      let v = 0;
      const top = (o.volume ?? 1) * this.vol.music * this.vol.all,
        id = setInterval(
          () => {
            v = Math.min(v + 0.05, 1);
            el.volume = Math.min(1, top * v);
            if (v >= 1 || S !== this.song_) clearInterval(id);
          },
          (o.fade ?? 0.8) * 50,
        );
    };
    this.open ? go() : this.waiting.push(go);
  }
  stopMusic() {
    this.song_?.stop();
    this.song_ = null;
  }
  ears() {
    const c = this._c,
      k = this.app.world.camera;
    if (!c || !this.spatial) return;
    const l = c.listener,
      F = this.app.world.frame,
      set = (a, v) => {
        if (a) a.value = v;
      };
    if (l.positionX) {
      set(l.positionX, k.eye[0]);
      set(l.positionY, k.eye[1]);
      set(l.positionZ, k.eye[2]);
      set(l.forwardX, F[28]);
      set(l.forwardY, F[29]);
      set(l.forwardZ, F[30]);
      set(l.upX, F[24]);
      set(l.upY, F[25]);
      set(l.upZ, F[26]);
    } else {
      l.setPosition(...k.eye);
      l.setOrientation(F[28], F[29], F[30], F[24], F[25], F[26]);
    }
    for (const p of this.playing)
      if (p.thing) {
        const w = p.thing.world;
        set(p.pan.positionX, w[0]);
        set(p.pan.positionY, w[1]);
        set(p.pan.positionZ, w[2]);
        if (p.thing.gone && !p.src.loop) p.thing = null;
        else if (p.thing.gone) p.stop();
      }
  }
}
class Clip {
  constructor(S, buffer) {
    this.S = S;
    this.buffer = buffer;
  }
  // { volume, rate, loop, at: thing or [x, y, z], vary: random pitch amount, delay }
  play(o = {}) {
    const S = this.S,
      c = S.ctx,
      none = { stop() {}, set volume(v) {}, set rate(v) {} };
    if (!c || !this.buffer) return none;
    if (!S.open && !o.loop) return none;
    const s = c.createBufferSource(),
      g = c.createGain();
    s.buffer = this.buffer;
    s.loop = !!o.loop;
    s.playbackRate.value = (o.rate ?? 1) * (o.vary ? 1 + (Math.random() - 0.5) * 2 * o.vary : 1);
    g.gain.value = o.volume ?? 1;
    s.connect(g);
    const h = {
      src: s,
      stop(fade = 0.03) {
        g.gain.setTargetAtTime(0, c.currentTime, fade);
        try {
          s.stop(c.currentTime + fade * 5);
        } catch {}
      },
      set volume(v) {
        g.gain.setTargetAtTime(v, c.currentTime, 0.03);
      },
      set rate(v) {
        s.playbackRate.setTargetAtTime(v, c.currentTime, 0.03);
      },
    };
    if (o.meter) {
      const an = c.createAnalyser(),
        bf = new Uint8Array(256);
      an.fftSize = 256;
      s.connect(an);
      h.level = () => {
        an.getByteTimeDomainData(bf);
        let e = 0;
        for (const v of bf) e += (v - 128) ** 2;
        return Math.sqrt(e / 256) / 128;
      };
    }
    if (o.at) {
      S.spatial = true;
      const p = (h.pan = c.createPanner());
      p.panningModel = 'HRTF';
      p.distanceModel = 'inverse';
      p.refDistance = o.near ?? 4;
      p.maxDistance = o.far ?? 200;
      const w = Array.isArray(o.at) ? o.at : o.at.world;
      if (p.positionX) {
        p.positionX.value = w[0];
        p.positionY.value = w[1];
        p.positionZ.value = w[2];
      } else p.setPosition(...w);
      if (!Array.isArray(o.at) && p.positionX) h.thing = o.at;
      g.connect(p);
      p.connect(S.bus.sfx);
    } else g.connect(S.bus.sfx);
    s.start(c.currentTime + (o.delay || 0));
    S.playing.add(h);
    s.onended = () => {
      S.playing.delete(h);
      g.disconnect();
      h.pan?.disconnect();
    };
    return h;
  }
}
