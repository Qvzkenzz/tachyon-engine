// Worlds without an edge, camera flights and tile maps.
import { quat, clamp, lerp, random } from './math.js';
import { Camera } from './camera.js';

const spot = t => (Array.isArray(t) ? t : t.world || [t.x, t.y, t.z || 0]);
// One square of an endless world. It makes things like app does, but counted from its own corner, and takes them away together.
class Chunk {
  constructor(app, x, z, size, seed) {
    this.app = app;
    this.cx = x;
    this.cz = z;
    this.size = size;
    this.x = x * size;
    this.z = z * size;
    this.random = random(((x * 73856093) ^ (z * 19349663) ^ (seed * 83492791)) >>> 0);
    this.list = [];
  }
  keep(t) {
    this.list.push(t);
    return t;
  }
  put(k, o) {
    const a = o.at ? spot(o.at) : [o.x || 0, o.y || 0, o.z || 0];
    return this.keep(this.app[k]({ ...o, at: [a[0] + this.x, a[1], a[2] + this.z], x: undefined, y: undefined, z: undefined }));
  }
  add(what, o = {}) {
    const a = o.at ? spot(o.at) : [o.x || 0, o.y || 0, o.z || 0];
    return this.keep(this.app.add(what, { ...o, at: [a[0] + this.x, a[1], a[2] + this.z] }));
  }
  light(o) {
    return this.keep(this.app.light({ ...o, x: (o.x || 0) + this.x, z: (o.z || 0) + this.z }));
  }
  ground(o = {}) {
    const h = o.height,
      s = this.size;
    return this.keep(
      this.app.ground({
        detail: h ? 24 : 1,
        ...o,
        size: s,
        at: [this.x + s / 2, o.y || 0, this.z + s / 2],
        height: h && ((x, z) => h(x + this.x + s / 2, z + this.z + s / 2)),
      }),
    );
  } // height gets world places, so squares join up
  many(what, n, init, o) {
    return this.keep(
      this.app.many(
        what,
        n,
        (s, i) => {
          init(s, i);
          s.x += this.x;
          s.z += this.z;
        },
        o,
      ),
    );
  }
  grass(o = {}) {
    return this.keep(this.app.grass({ size: this.size, at: [this.x + this.size / 2, 0, this.z + this.size / 2], ...o }));
  }
  remove() {
    for (const t of this.list) t.remove?.();
    this.list = [];
  }
}
for (const k of ['box', 'sphere', 'capsule', 'cylinder', 'cone', 'torus', 'plane', 'card', 'water', 'mirror', 'empty'])
  Chunk.prototype[k] = function (o = {}) {
    return this.put(k, o);
  };

Camera.prototype.fly = function (stops, o = {}) {
  // app.camera.fly([{ at: [x, y, z], look: [x, y, z], time: 2 }, ...]): a smooth flight past every stop. Gives a promise
  this.mode = null;
  const S = stops.map(s => (Array.isArray(s) ? { at: s } : s)),
    P = [{ at: o.from || [this.x, this.y, this.z], look: [...this.target], fov: this.fov }, ...S.map(s => ({ ...s }))];
  for (let i = 1; i < P.length; i++) {
    P[i].look = P[i].look ? spot(P[i].look) : P[i - 1].look;
    P[i].fov ||= P[i - 1].fov;
    P[i].at = spot(P[i].at);
  }
  const cat = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t),
    app = this.app,
    me = this;
  let i = 0,
    t = 0;
  this.flight?.stop(false);
  return new Promise(done => {
    const F = (this.flight = {
      stop(ok = true) {
        app.extras.delete(F);
        if (me.flight === F) me.flight = null;
        done(ok);
      },
      tick(dt) {
        const n = P.length - 1,
          T = P[i + 1].time ?? o.time ?? 2;
        t += dt / T;
        if (t >= 1) {
          t = 0;
          i++;
          P[i].then?.();
          if (i >= n) {
            me.at(...P[n].at);
            me.target = [...P[n].look];
            me.fov = P[n].fov;
            return F.stop();
          }
        }
        const e =
            n === 1 || (o.ease !== false && (i === 0 || i === n - 1))
              ? n === 1
                ? t * t * (3 - 2 * t)
                : i === 0
                  ? t * t * (2 - t)
                  : t + t * t * (1 - t)
              : t,
          q = k => {
            const g = j => P[clamp(j, 0, n)][k];
            return [0, 1, 2].map(c => cat(g(i - 1)[c], g(i)[c], g(i + 1)[c], g(i + 2)[c], e));
          };
        const a = q('at');
        me.x = a[0];
        me.y = a[1];
        me.z = a[2];
        me.target = q('look');
        me.fov = lerp(P[i].fov, P[i + 1].fov, e);
        app.wake();
      },
    });
    app.extras.add(F);
  });
};

class Tiles {
  // a map made of small pictures, with walls you can't walk through
  constructor(app, o) {
    const M = (this.map =
        typeof o.map === 'string'
          ? o.map
              .trim()
              .split('\n')
              .map(l => [...l])
          : o.map.map(r => [...r])),
      s = (this.size = o.size || 32),
      img = o.image,
      cols = o.cols || (img ? Math.floor((img.width || img.bitmap.width) / (o.from || s)) : 1),
      rows = img ? Math.floor((img.height || img.bitmap.height) / (o.from || s)) : 1,
      look = o.tiles || {},
      cells = [];
    this.app = app;
    this.x = o.x || 0;
    this.y = o.y || 0;
    this.walls = new Set((o.solid === undefined ? Object.keys(look).filter(k => look[k]?.solid) : [].concat(o.solid)).map(String));
    M.forEach((r, y) =>
      r.forEach((c, x) => {
        const L = look[c],
          n = L?.frame ?? (typeof c === 'number' ? c : typeof L === 'number' ? L : null);
        if (c === ' ' || (c === '.' && !L) || c === -1 || (n === null && !L)) return;
        cells.push([x, y, n, L]);
      }),
    );
    this.rows = M.length;
    this.cols = Math.max(...M.map(r => r.length));
    const dot =
      img ||
      (() => {
        const c = document.createElement('canvas');
        c.width = c.height = 8;
        const g = c.getContext('2d');
        g.fillStyle = '#fff';
        g.fillRect(0, 0, 8, 8);
        return c;
      })();
    this.cells = cells;
    this.g = cells.length
      ? app.sprites(
          cells.length,
          dot,
          (q, i) => {
            const [x, y, n, L] = cells[i];
            q.x = this.x + (x + 0.5) * s;
            q.y = this.y + (y + 0.5) * s;
            q.w = q.h = s + (img ? 0 : 0.5);
            if (img && n !== null) {
              const a = n % cols,
                b = Math.floor(n / cols),
                e = 0.02;
              q.uv = [(a + e) / cols, (b + e) / rows, (a + 1 - e) / cols, (b + 1 - e) / rows];
            }
            if (L?.color || typeof L === 'string') q.color = L.color || L;
          },
          { z: o.z ?? -10, pixel: o.pixel },
        )
      : null;
  }
  at(x, y) {
    return this.map[Math.floor((y - this.y) / this.size)]?.[Math.floor((x - this.x) / this.size)];
  }
  solid(x, y) {
    const c = this.at(x, y);
    return c !== undefined && this.walls.has(String(c));
  }
  // move something of size w by h, stopping at walls. Gives { x, y, left, right, up, down } saying what it touched
  move(t, dx, dy, w = t.w || 20, h = t.h || 20) {
    const s = this.size,
      hit = { left: false, right: false, up: false, down: false },
      hw = w / 2 - 0.01,
      hh = h / 2 - 0.01,
      free = (x, y) => {
        for (let a = -hw; ; a = Math.min(hw, a + s * 0.9)) {
          for (let b = -hh; ; b = Math.min(hh, b + s * 0.9)) {
            if (this.solid(x + a, y + b)) return false;
            if (b >= hh) break;
          }
          if (a >= hw) break;
        }
        return true;
      };
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / (s * 0.45)));
    let x = t.x,
      y = t.y;
    for (let i = 0; i < n; i++) {
      const X = x + dx / n,
        Y = y + dy / n;
      if (free(X, y)) x = X;
      else {
        hit[dx > 0 ? 'right' : 'left'] = true;
        x =
          dx > 0
            ? Math.floor((x + hw - this.x + dx / n) / s) * s + this.x - hw - 0.011
            : Math.ceil((x - hw - this.x + dx / n) / s) * s + this.x + hw + 0.011;
        dx = 0;
      }
      if (free(x, Y)) y = Y;
      else {
        hit[dy > 0 ? 'down' : 'up'] = true;
        y =
          dy > 0
            ? Math.floor((y + hh - this.y + dy / n) / s) * s + this.y - hh - 0.011
            : Math.ceil((y - hh - this.y + dy / n) / s) * s + this.y + hh + 0.011;
        dy = 0;
      }
    }
    t.x = x;
    t.y = y;
    return hit;
  }
  find(c) {
    for (let y = 0; y < this.rows; y++)
      for (let x = 0; x < this.map[y].length; x++)
        if (String(this.map[y][x]) === String(c)) return { x: this.x + (x + 0.5) * this.size, y: this.y + (y + 0.5) * this.size };
    return null;
  }
  remove() {
    this.g?.remove();
    this.g = null;
  }
}
export const land = {
  // app.endless({ size: 60, around: player, far: 2, make: c => { c.ground(); c.box({ at: [5, 1, 8] }) } }): squares appear ahead and go away behind
  endless(o) {
    const app = this,
      L = new Map(),
      size = o.size || 60,
      far = o.far ?? 2,
      E = {
        chunks: L,
        get: (x, z) => L.get(Math.floor(x / size) + ',' + Math.floor(z / size)),
        tick() {
          const p = o.around ? spot(o.around) : [app.camera.x, 0, app.camera.z],
            X = Math.floor(p[0] / size),
            Z = Math.floor(p[2] / size),
            row = o.line;
          for (const [k, c] of L)
            if (Math.abs(c.cx - X) > far + (row === 'x' ? (o.behind ?? 1) : 1) || Math.abs(c.cz - Z) > far + 1) {
              o.gone?.(c);
              c.remove();
              L.delete(k);
            }
          let best = null,
            d = 1e9;
          for (let x = -far; x <= far; x++)
            for (let z = -far; z <= far; z++) {
              if ((row === 'x' && z) || (row === 'z' && x)) continue;
              const k = X + x + ',' + (Z + z);
              if (L.has(k)) continue;
              const q = x * x + z * z;
              if (q < d) {
                d = q;
                best = [X + x, Z + z, k];
              }
            }
          if (best) {
            const c = new Chunk(app, best[0], best[1], size, o.seed ?? 1);
            L.set(best[2], c);
            o.make(c);
            return d;
          }
          return null;
        },
        remove() {
          for (const c of L.values()) c.remove();
          L.clear();
          app.extras.delete(E);
        },
      };
    this.extras.add(E);
    for (let i = 0; i < (o.first ?? 9); i++) if (E.tick() === null) break;
    return E;
  },
  // app.tiles({ map: '####\n#..#\n####', size: 32, tiles: { '#': { color: '#456', solid: true } } }), or a sheet: { image, map: [[0, 1, 2]], solid: [1] }
  tiles(o) {
    return new Tiles(this, o);
  },
};
void quat;
