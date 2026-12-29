// The eye of the 3D world. Place it by hand, or let it orbit, follow or sit in someone's head.
import { basis, clamp, norm, quat, dot, sub } from './math.js';
export class Camera {
  constructor(app) {
    this.app = app;
    this.x = 0;
    this.y = 4;
    this.z = 9;
    this.target = [0, 0, 0];
    this.fov = 55;
    this.near = 0.1;
    this.far = 1000;
    this.ortho = 0;
    this.roll = 0;
    this.mode = null;
    this.yaw = 0;
    this.tilt = 0.3;
    this.dist = 9;
    this.kick = 0;
    this.kickT = 0;
    this.push = [0, 0, 0];
  }
  at(x, y, z) {
    this.x = x;
    this.y = y;
    this.z = z;
    this.mode = null;
    return this;
  }
  look(x, y, z) {
    this.target = Array.isArray(x) ? [...x] : typeof x === 'object' ? [...x.world] : [x, y, z];
    this.mode = this.mode === 'free' ? this.mode : null;
    return this;
  }
  // drag to turn, pinch or scroll to zoom
  orbit(target = [0, 0, 0], o = {}) {
    this.mode = 'orbit';
    this.of = target;
    const p = this.point(target),
      d = [this.x - p[0], this.y - p[1], this.z - p[2]],
      l = Math.hypot(...d) || 9;
    this.dist = this.want = o.distance ?? l;
    this.yaw = o.yaw ?? Math.atan2(d[0], d[2]);
    this.tilt = o.tilt ?? Math.asin(clamp(d[1] / l, -1, 1));
    this.o = { min: this.dist * 0.3, max: this.dist * 4, low: -0.1, high: 1.5, auto: 0, zoom: true, ...o };
    this.zooms = this.o.zoom;
    this.fresh = true;
    return this;
  }
  // stay behind something. drag: true lets the player look around it
  follow(thing, o = {}) {
    this.mode = 'follow';
    this.of = thing;
    this.o = { distance: 7, height: 3, smooth: 6, up: 1, drag: false, behind: !o.drag, avoid: true, min: 2, max: 14, zoom: !!o.drag, ...o };
    this.dist = this.want = this.o.distance;
    this.tilt = o.tilt ?? Math.atan2(this.o.height, this.o.distance);
    this.yaw = o.yaw ?? (this.o.behind && thing.turnY !== undefined ? thing.turnY + Math.PI : 0);
    this.zooms = this.o.zoom;
    this.fresh = true;
    return this;
  }
  first(thing, o = {}) {
    this.mode = 'first';
    this.of = thing;
    this.o = { height: 1.6, speed: 1, ...o };
    this.yaw = o.yaw ?? (thing.turnY || 0) + Math.PI;
    this.tilt = 0;
    this.zooms = false;
    return this;
  }
  free() {
    this.mode = null;
    this.zooms = false;
    return this;
  }
  shake(power = 0.3, time = 0.35) {
    this.kick = Math.max(this.kick * (this.kickT > 0 ? 1 : 0), power);
    this.kickT = this.kickL = time;
    return this;
  }
  point(t) {
    return Array.isArray(t) ? t : t.world || [t.x, t.y, t.z];
  }
  // turn stick or key movement into world directions as seen from here: [x, z]
  relative(m = this.app.input.move) {
    const s = Math.sin(this.yaw),
      c = Math.cos(this.yaw);
    return [m.x * c - m.y * s, -m.x * s - m.y * c];
  }
  update(dt) {
    const I = this.app.input,
      o = this.o,
      L = I.look,
      S = 0.0052;
    if (this.zooms) {
      this.want = clamp((this.want * (1 + I.wheel * 0.12)) / (1 + I.pinch), o.min, o.max);
      this.dist += (this.want - this.dist) * Math.min(1, dt * 12);
    }
    if (this.mode === 'orbit') {
      const free = !I.hot?.thing.events?.drag;
      if (free) {
        this.yaw -= L.x * S;
        this.tilt = clamp(this.tilt + L.y * S, o.low, o.high);
      }
      if (o.auto && !I.pointer.down) this.yaw += o.auto * dt;
      const p = this.point(this.of),
        c = Math.cos(this.tilt);
      this.target = [...p];
      this.x = p[0] + Math.sin(this.yaw) * c * this.dist;
      this.y = p[1] + Math.sin(this.tilt) * this.dist;
      this.z = p[2] + Math.cos(this.yaw) * c * this.dist;
    } else if (this.mode === 'follow') {
      const t = this.of,
        p = [...this.point(t)],
        k = this.fresh ? 1 : 1 - Math.exp(-o.smooth * dt);
      p[1] += o.up;
      if (o.drag) {
        this.yaw -= L.x * S;
        this.tilt = clamp(this.tilt + L.y * S, -0.25, 1.35);
      } else if (o.behind) {
        let d = Math.atan2(t.forward[0], t.forward[2]) + Math.PI - this.yaw;
        d -= Math.round(d / (Math.PI * 2)) * Math.PI * 2;
        this.yaw += d * k;
      }
      for (let i = 0; i < 3; i++) this.target[i] += (p[i] - this.target[i]) * (this.fresh ? 1 : Math.min(1, k * 2.2));
      let D = Math.hypot(this.dist, o.drag ? 0 : 0),
        T = this.tilt;
      const c = Math.cos(T),
        d = [Math.sin(this.yaw) * c, Math.sin(T), Math.cos(this.yaw) * c];
      if (o.avoid && this.app.physics && !this.app.physics.flat) {
        const h = this.app.physics.ray(this.target, d, D + 0.4, t);
        if (h && h.distance < D + 0.4 && !h.thing?.b?.o.sensor && h.thing?.b?.type === 'fixed') D = Math.max(0.8, h.distance - 0.35);
      } else if (o.avoid && !this.app.physics && t.e !== undefined && this.app.world.items) {
        const W = this.app.world,
          h = W.raycast(
            this.target,
            d,
            D + 0.3,
            (e, i) =>
              e !== t.e &&
              !(W.itemMat[i].flags & 136) &&
              !W.held.has(i) &&
              W.itemMesh[i].radius * W.itF[i * 8 + 1] > 0.35 &&
              !W.itemMesh[i].skin &&
              this.app.byEntity.get(e)?.solid !== false &&
              this.app.byEntity.get(e)?.up !== t,
          );
        if (h) D = Math.max(0.8, h.distance - 0.3);
      }
      this.gap = this.fresh ? D : D < this.gap ? D : this.gap + (D - this.gap) * Math.min(1, dt * 5);
      this.x = this.target[0] + d[0] * this.gap;
      this.y = this.target[1] + d[1] * this.gap;
      this.z = this.target[2] + d[2] * this.gap;
      this.fresh = false;
    } else if (this.mode === 'first') {
      this.yaw -= L.x * S * 0.5 * o.speed;
      this.tilt = clamp(this.tilt - L.y * S * 0.5 * o.speed, -1.5, 1.5);
      const p = this.point(this.of),
        c = Math.cos(this.tilt);
      this.x = p[0];
      this.y = p[1] + o.height;
      this.z = p[2];
      this.target = [this.x - Math.sin(this.yaw) * c, this.y + Math.sin(this.tilt), this.z - Math.cos(this.yaw) * c];
    }
    this.apply(dt);
  }
  apply(dt = 0) {
    const C = this.app.world.camera;
    let a = 0,
      b = 0;
    if (this.kickT > 0) {
      this.kickT -= dt;
      const k = this.kick * Math.max(this.kickT / this.kickL, 0) ** 2,
        t = this.app.time * 37;
      a = (Math.sin(t * 1.7) + Math.sin(t * 2.9)) * 0.5 * k;
      b = (Math.sin(t * 2.3 + 1) + Math.sin(t * 3.7)) * 0.5 * k;
    }
    C.eye[0] = this.x + a;
    C.eye[1] = this.y + b;
    C.eye[2] = this.z;
    C.target[0] = this.target[0] + a * 0.4;
    C.target[1] = this.target[1] + b * 0.4;
    C.target[2] = this.target[2];
    C.fov =
      this.app.width < this.app.height && !this.ortho
        ? (2 * Math.atan(Math.tan((this.fov * Math.PI) / 360) * Math.min(1.35, Math.sqrt(this.app.height / this.app.width))) * 180) /
          Math.PI
        : this.fov;
    C.near = this.near;
    C.far = this.far;
    C.ortho = this.ortho;
    C.roll = this.roll + a * 0.02;
  }
  get axes() {
    const C = this.app.world.camera;
    return basis([this.x, this.y, this.z], this.target, C.roll);
  }
  get forward() {
    return this.axes[2];
  }
  ray(px, py) {
    const [r, u, f] = this.axes,
      a = this.app,
      asp = a.width / a.height,
      x = (px / a.width) * 2 - 1,
      y = 1 - (py / a.height) * 2;
    if (this.ortho) {
      const h = this.ortho / 2;
      return { from: [0, 1, 2].map(i => this.app.world.camera.eye[i] + r[i] * x * h * asp + u[i] * y * h), dir: f };
    }
    const t = Math.tan((a.world.camera.fov * Math.PI) / 360);
    return { from: [this.x, this.y, this.z], dir: norm([0, 1, 2].map(i => f[i] + r[i] * x * t * asp + u[i] * y * t)) };
  }
  ground(px, py, h = 0) {
    const { from, dir } = this.ray(px, py),
      t = (h - from[1]) / dir[1];
    return t > 0 && t < 1e5 ? [from[0] + dir[0] * t, h, from[2] + dir[2] * t] : null;
  } // the spot on the floor under a finger
  screen(p) {
    const w = this.point(p),
      [r, u, f] = this.axes,
      d = sub(w, [this.x, this.y, this.z]),
      z = dot(d, f),
      a = this.app,
      t = this.ortho ? this.ortho / 2 / Math.max(z, 1e-3) : Math.tan((a.world.camera.fov * Math.PI) / 360),
      k = 1 / (Math.max(z, 1e-3) * t);
    return {
      x: (((dot(d, r) * k) / (a.width / a.height)) * 0.5 + 0.5) * a.width,
      y: (0.5 - dot(d, u) * k * 0.5) * a.height,
      depth: z,
      visible: z > this.near,
    };
  }
}
