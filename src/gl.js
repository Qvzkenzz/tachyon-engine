// WebGL 2 renderer: what iPads, iPhones and older devices use. It draws the same picture as the WebGPU one.
// The core (WebAssembly) does the sorting-out here, and everything is arranged around how Apple's graphics chips like to work:
// no flat shading, no writing into buffers that are in use, no waiting for the chip, and as few bytes per dot as possible.
import { SKIN, TEX, MASK, BLEND, DOUBLE, UNLIT, MAPS, WATER, MW } from './world.js';
import { Nums } from './core.js';
import {
  FRAME_FLOATS,
  sceneGLSL,
  depthGLSL,
  skyGLSL,
  bakeGLSL,
  postGLSL,
  layGLSL,
  airGLSL,
  blitGLSL,
  quadGLSL,
  spriteGLSL,
  particleGLSL,
  lineGLSL,
  splatGLSL,
  toneOf,
} from './shaders.js';
import { roughForMip } from './gpu.js';

const UNITS = {
  matB: 2,
  palB: 3,
  tBase: 4,
  tNorm: 5,
  tMR: 6,
  tGlow: 7,
  tAO: 8,
  shadowMap: 9,
  envCube: 10,
  irrCube: 11,
  lightB: 12,
  cellB: 13,
  giT: 14,
  cube: 10,
  cloudT: 5,
  flat_: 4,
  tSrc: 4,
  tBloom: 5,
  tAir: 6,
  tDepth: 7,
  tex: 4,
  qB: 0,
  qU: 1,
  pB: 0,
  sB: 0,
  behindT: 5,
  behindDT: 6,
  mirrorT: 7,
};
export class GL {
  // The screen only gets its own smoothing and depth when things are drawn straight to it. Phones and tablets always draw in our own
  // buffers, a strip at a time (see size).
  static make(canvas, set) {
    const small = set.small ?? navigator.maxTouchPoints > 0,
      own = set.post === false && !small,
      gl = canvas.getContext('webgl2', {
        antialias: own && (set.msaa ?? 4) > 1,
        alpha: !!set.transparent,
        premultipliedAlpha: true,
        depth: own,
        stencil: false,
        powerPreference: set.lowPower ? 'low-power' : 'high-performance',
        preserveDrawingBuffer: false,
      });
    return gl ? new GL(canvas, gl, set, small) : null;
  }
  constructor(canvas, gl, set, small) {
    this.kind = 'WebGL';
    this.small = small;
    this.bare = !gl.getContextAttributes()?.depth;
    this.canvas = canvas;
    this.gl = gl;
    this.lost = false;
    this.stats = { draws: 0 };
    const ext = n => gl.getExtension(n);
    this.float = !!ext('EXT_color_buffer_float');
    this.half = this.float || !!ext('EXT_color_buffer_half_float');
    ext('OES_texture_float_linear');
    this.aniso = ext('EXT_texture_filter_anisotropic');
    this.later = ext('KHR_parallel_shader_compile');
    const first = ext('WEBGL_provoking_vertex');
    first?.provokingVertexWEBGL(first.FIRST_VERTEX_CONVENTION_WEBGL);
    this.astc = small && set.squeeze !== false ? ext('WEBGL_compressed_texture_astc') : null;
    this.samples = gl.getParameter(gl.MAX_SAMPLES);
    this.info = ext('WEBGL_debug_renderer_info');
    this.chip = String(gl.getParameter(this.info ? this.info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    this.tiled = /apple/i.test(this.chip);
    this.geo = new Map();
    this.picSize = [];
    this.picBytes = 0;
    this.HDR = this.half ? gl.RGBA16F : gl.RGBA8;
    this.progs = new Map();
    this.T = {};
    this.B = {};
    this.tex = [];
    this.listBuf = new Map();
    this.quadN = 0;
    this.fences = [];
    this.fly = 0;
    this.late = 0;
    this.held = new Uint32Array(64);
    this.onLost = e => {
      e.preventDefault();
      this.lost = true;
    };
    this.onBack = () => this.lostCall?.('restored');
    canvas.addEventListener('webglcontextlost', this.onLost);
    canvas.addEventListener('webglcontextrestored', this.onBack);
    const ubo = (name, size, i) => {
      const b = (this.B[name] = gl.createBuffer());
      gl.bindBuffer(gl.UNIFORM_BUFFER, b);
      gl.bufferData(gl.UNIFORM_BUFFER, size, gl.DYNAMIC_DRAW);
      gl.bindBufferBase(gl.UNIFORM_BUFFER, i, b);
    };
    ubo('Frame', FRAME_FLOATS * 4, 0);
    ubo('Sky', 128, 1);
    ubo('View2', 64, 2);
    ubo('Round', 144, 3);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    this.empty = gl.createVertexArray();
    gl.enable(gl.CULL_FACE);
    const cube = (size, mips) => {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_CUBE_MAP, t);
      gl.texStorage2D(gl.TEXTURE_CUBE_MAP, mips, this.HDR, size, size);
      this.para(gl.TEXTURE_CUBE_MAP, mips > 1 ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR, gl.LINEAR);
      return t;
    };
    this.source = cube(256, 8);
    this.spec = cube(128, 6);
    this.irr = cube(16, 1);
    this.fbo = gl.createFramebuffer();
    this.giT = gl.createTexture();
    this.bind(14, gl.TEXTURE_3D, this.giT);
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA8, 1, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    this.para(gl.TEXTURE_3D, gl.LINEAR, gl.LINEAR);
    this.none = gl.createTexture();
    this.bind(15, gl.TEXTURE_2D, this.none);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    this.para(gl.TEXTURE_2D, gl.LINEAR, gl.LINEAR);
  }
  para(T, min, mag) {
    const gl = this.gl;
    gl.texParameteri(T, gl.TEXTURE_MIN_FILTER, min);
    gl.texParameteri(T, gl.TEXTURE_MAG_FILTER, mag);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(T, k, gl.CLAMP_TO_EDGE);
  }
  // Programs are handed to the driver all at once and picked up when they are ready. In the middle of a game nothing waits for them:
  // a thing whose program isn't ready yet appears a few pictures later.
  start(key, make) {
    let p = this.progs.get(key);
    if (p) return p;
    const gl = this.gl,
      [v, f] = make(),
      id = gl.createProgram(),
      sh = [
        [gl.VERTEX_SHADER, v],
        [gl.FRAGMENT_SHADER, f],
      ].map(([t, s]) => {
        const h = gl.createShader(t);
        gl.shaderSource(h, s);
        gl.compileShader(h);
        gl.attachShader(id, h);
        return [h, s];
      });
    gl.linkProgram(id);
    this.progs.set(key, (p = { id, u: {}, sh, key, ready: false }));
    return p;
  }
  finishProg(p) {
    const gl = this.gl,
      id = p.id;
    p.ready = true;
    if (!gl.getProgramParameter(id, gl.LINK_STATUS) && !gl.isContextLost()) {
      p.bad = true;
      for (const [h, s] of p.sh)
        if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) {
          const log = gl.getShaderInfoLog(h),
            n = +(/0:(\d+)/.exec(log) || [])[1];
          console.error(
            'Tachyon shader error in ' + p.key + ':',
            log,
            '\n',
            s
              .split('\n')
              .slice(Math.max(0, n - 2), n + 1)
              .join('\n'),
          );
        }
      console.error('Tachyon could not link ' + p.key + ':', gl.getProgramInfoLog(id));
    }
    for (const [h] of p.sh) gl.deleteShader(h);
    p.sh = null;
    if (p.bad) return p;
    gl.useProgram(id);
    ['Frame', 'Sky', 'View2', 'Round'].forEach((n, i) => {
      const b = gl.getUniformBlockIndex(id, n);
      if (b !== gl.INVALID_INDEX) gl.uniformBlockBinding(id, b, i);
    });
    for (let i = 0, n = gl.getProgramParameter(id, gl.ACTIVE_UNIFORMS); i < n; i++) {
      const { name } = gl.getActiveUniform(id, i),
        l = gl.getUniformLocation(id, name);
      if (!l) continue;
      p.u[name] = l;
      if (name in UNITS) gl.uniform1i(l, UNITS[name]);
    }
    return p;
  }
  prog(key, make, patient) {
    const p = this.start(key, make);
    if (p.ready) return p;
    if (patient && this.later && !this.gl.getProgramParameter(p.id, this.later.COMPLETION_STATUS_KHR)) {
      this.busy = true;
      return null;
    }
    return this.finishProg(p);
  }
  bind(unit, target, t) {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(target, t);
  }
  // Data lives in 1024-wide textures. Only the rows that changed are sent.
  data(name, arr, texels, a, b, ints) {
    const gl = this.gl,
      rows = Math.max(1, Math.ceil(texels / 1024)),
      F = ints ? [gl.RGBA32UI, gl.RGBA_INTEGER, gl.UNSIGNED_INT] : [gl.RGBA32F, gl.RGBA, gl.FLOAT];
    let t = this.T[name];
    if (!t || t.rows < rows) {
      if (t) gl.deleteTexture(t.id);
      t = this.T[name] = { id: gl.createTexture(), rows: t ? Math.max(rows, Math.ceil(t.rows * 1.5)) : rows };
      this.bind(15, gl.TEXTURE_2D, t.id);
      gl.texStorage2D(gl.TEXTURE_2D, 1, F[0], 1024, t.rows);
      this.para(gl.TEXTURE_2D, gl.NEAREST, gl.NEAREST);
      a = 0;
      b = texels - 1;
    } else if (b < a) return t.id;
    else this.bind(15, gl.TEXTURE_2D, t.id);
    if (b < a) return t.id;
    const r0 = a >> 10,
      r1 = b >> 10,
      end = Math.min((r1 + 1) * 4096, arr.length),
      whole = Math.floor(end / 4096);
    this.plain();
    if (whole > r0) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, r0, 1024, whole - r0, F[1], F[2], arr, r0 * 4096);
    const rest = (end - whole * 4096) >> 2;
    if (rest > 0 && r1 >= whole) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, whole, rest, 1, F[1], F[2], arr, whole * 4096);
    return t.id;
  }
  plain() {
    this.gl.pixelStorei(this.gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    this.gl.pixelStorei(this.gl.UNPACK_FLIP_Y_WEBGL, false);
  }

  // ---------- uploads ----------
  sync(W) {
    const gl = this.gl;
    gl.bindVertexArray(null);
    for (const m of W.oldMeshes) this.drop(m);
    W.oldMeshes.length = 0;
    for (const id of W.oldTextures)
      if (this.tex[id]) {
        gl.deleteTexture(this.tex[id]);
        this.tex[id] = null;
        this.picBytes -= this.picSize[id] || 0;
        this.picSize[id] = 0;
      }
    W.oldTextures.length = 0;
    if (W.newMeshes.length) {
      const fresh = [[], []];
      for (const m of W.newMeshes) {
        const g = this.geo.get(m);
        if (!g) fresh[m.pool].push(m);
        else if (g.c.n > 1) {
          g.c.left--;
          this.geo.delete(m);
          this.chunk([m], gl.DYNAMIC_DRAW);
        } else this.reshape(m, g.c);
      }
      for (const l of fresh)
        if (l.length) {
          let part = [],
            nv = 0;
          for (const m of l) {
            if (nv && nv + m.nv > 4e5) {
              this.chunk(part, gl.STATIC_DRAW);
              part = [];
              nv = 0;
            }
            part.push(m);
            nv += m.nv;
          }
          this.chunk(part, gl.STATIC_DRAW);
        }
      W.newMeshes.length = 0;
    }
    if (W.newTextures.length) {
      for (const t of W.newTextures) this.texture(t);
      W.newTextures.length = 0;
    }
    if (W.layoutDirty) {
      W.layout();
      this.warm(W);
    }
    this.data('mat', W.matData, W.matData.length / 4, W.matLo * 7, W.matHi * 7 + 6);
    W.matLo = Infinity;
    W.matHi = -1;
    this.fresh = W.moved || W.itHi >= W.itLo || this.laid !== W.layoutId;
    this.laid = W.layoutId;
    W.blocks.fill(0);
    W.moved = false;
    W.itLo = Infinity;
    W.itHi = -1;
    if (W.lightCount) {
      this.data('light', W.lightData, W.lightData.length / 4, 0, W.lightCount * 4 - 1);
      this.data('cell', W.cells, W.cells.length / 4, 0, W.clustered ? W.cells.length / 4 - 1 : -1, true);
    }
    this.pose(W);
    if (W.gi?.fresh) this.bounced(W.gi);
  }
  warm(W) {
    for (const b of W.order) {
      this.pick(W, b.flags, 0);
      if (W.castN && !b.blend) this.pick(W, b.flags, 1);
    }
  } // start every program that this scene needs, before it is needed
  bounced(G) {
    const gl = this.gl,
      T = gl.TEXTURE_3D,
      [x, y, z] = G.n;
    this.bind(14, T, this.giT);
    this.plain();
    if (this.giKey !== G.n.join()) {
      this.giKey = G.n.join();
      gl.deleteTexture(this.giT);
      this.giT = gl.createTexture();
      gl.bindTexture(T, this.giT);
      gl.texStorage3D(T, 1, gl.RGBA16F, x, y, z * 6);
      this.para(T, gl.LINEAR, gl.LINEAR);
    }
    gl.texSubImage3D(T, 0, 0, 0, 0, x, y, z * 6, gl.RGBA, gl.HALF_FLOAT, G.half.v);
    G.fresh = false;
  }
  pose(W) {
    const n = Math.max(1, W.joints) * 12,
      C = W.core;
    let N = this.palN;
    if (!N || N.n < n || N.core !== C) {
      N?.free();
      N = this.palN = new Nums(C, 'f32', n * 2);
    }
    if (!W.anims.length && !W.poses.size && this.T.pal && this.T.pal.rows * 1024 >= N.n / 4) return;
    const P = N.v,
      K = W.clips,
      t = W.time,
      X = C?.x;
    const frame = (c, start, speed, loop) => {
      const n = c.frames,
        last = Math.max(n - 1, 1);
      let f = (t - start) * c.fps * speed;
      f = loop ? f - Math.floor(f / last) * last : Math.max(0, Math.min(f, n - 1));
      const k = Math.floor(f);
      return [k, Math.min(k + 1, n - 1), f - k];
    };
    for (const a of W.anims) {
      if (!a || a.cpu) continue;
      const J = a.joints * 12,
        [k, e, w] = frame(a.clip, a.start, a.speed, a.loop),
        i0 = a.clip.at * 4 + k * J,
        i1 = a.clip.at * 4 + e * J,
        o = a.at * 12,
        b = a.from,
        x = b && a.fade > 0 ? Math.max(0, Math.min((t - a.fadeStart) / a.fade, 1)) : 1;
      let j0 = i0,
        j1 = i1,
        w2 = 0;
      if (x < 1) {
        const [k2, e2, w3] = frame(b.clip, b.start, b.speed, b.loop);
        j0 = b.clip.at * 4 + k2 * J;
        j1 = b.clip.at * 4 + e2 * J;
        w2 = w3;
      }
      if (X) {
        const c = W.N.clips.at;
        X.blend(c + i0 * 4, c + i1 * 4, w, c + j0 * 4, c + j1 * 4, w2, x, N.at + o * 4, J);
      } else
        for (let q = 0; q < J; q++) {
          const p = K[i0 + q] + (K[i1 + q] - K[i0 + q]) * w,
            r = K[j0 + q] + (K[j1 + q] - K[j0 + q]) * w2;
          P[o + q] = r + (p - r) * x;
        }
    }
    for (const [at, d] of W.poses) P.set(d, at * 12);
    this.data('pal', P, P.length / 4, 0, W.joints ? W.joints * 3 - 1 : -1);
  }
  texture(t) {
    const gl = this.gl,
      s = t.source,
      T = gl.TEXTURE_2D;
    if (!s && t.again) return t.again();
    if (!s || !t.w) return;
    const key = t.w + 'x' + t.h;
    let x = this.tex[t.id];
    const W = { repeat: gl.REPEAT, clamp: gl.CLAMP_TO_EDGE, mirror: gl.MIRRORED_REPEAT }[t.wrap] || gl.REPEAT,
      f = t.srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8;
    if (x && t.key === key && t.version > 1 && !s.data) {
      this.bind(15, T, x);
      this.plain();
      gl.texSubImage2D(T, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, s);
      if (t.mips) gl.generateMipmap(T);
      return;
    } // a moving picture: write over the old one
    if (x) gl.deleteTexture(x);
    x = this.tex[t.id] = gl.createTexture();
    t.key = key;
    this.bind(15, T, x);
    this.plain();
    if (s.data)
      gl.texImage2D(T, 0, f, t.w, t.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, s.data instanceof Uint8Array ? s.data : new Uint8Array(s.data.buffer));
    else gl.texImage2D(T, 0, f, gl.RGBA, gl.UNSIGNED_BYTE, s);
    if (t.mips) gl.generateMipmap(T);
    let size = t.w * t.h * (t.mips ? 5.34 : 4);
    this.picBytes -= this.picSize[t.id] || 0;
    if (
      this.astc &&
      this.picBytes + size > 96e6 &&
      t.srgb &&
      !t.pixel &&
      t.version < 2 &&
      t.w * t.h >= 65536 &&
      (s instanceof ImageBitmap || s instanceof HTMLImageElement)
    ) {
      const y = this.squeeze(x, t.w, t.h, t.mips ? 32 - Math.clz32(Math.max(t.w, t.h)) : 1, true);
      gl.bindVertexArray(null);
      if (y) {
        gl.deleteTexture(x);
        x = this.tex[t.id] = y;
        size /= 4;
      }
      this.bind(15, T, x);
    }
    this.picBytes += this.picSize[t.id] = size;
    gl.texParameteri(T, gl.TEXTURE_WRAP_S, W);
    gl.texParameteri(T, gl.TEXTURE_WRAP_T, W);
    gl.texParameteri(T, gl.TEXTURE_MAG_FILTER, t.pixel ? gl.NEAREST : gl.LINEAR);
    gl.texParameteri(T, gl.TEXTURE_MIN_FILTER, t.pixel ? gl.NEAREST : t.mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    if (this.aniso && t.mips) gl.texParameterf(T, this.aniso.TEXTURE_MAX_ANISOTROPY_EXT, this.small ? 4 : 8);
    if (t.again && s.close) {
      s.close();
      t.source = null;
    }
  }
  // Meshes that arrive together share one set of buffers, and nothing is ever written into those again: changing part of a buffer
  // that is in use makes Safari copy the whole of it. A mesh that does change moves into small buffers of its own the first time.
  chunk(list, use) {
    const gl = this.gl,
      k = list[0].pool,
      A = gl.ARRAY_BUFFER,
      E = gl.ELEMENT_ARRAY_BUFFER,
      c = { n: list.length, left: list.length, k, v: gl.createVertexArray(), b: [], size: 0 };
    let nv = 0,
      ni = 0;
    for (const m of list) {
      this.geo.set(m, { c, base: nv, first: ni });
      nv += m.nv;
      ni += m.ni;
    }
    gl.bindVertexArray(c.v);
    const short = nv <= 65535;
    c.T = short ? gl.UNSIGNED_SHORT : gl.UNSIGNED_INT;
    c.S = short ? 2 : 4;
    const put = (t, size, from, step) => {
        const b = gl.createBuffer();
        c.b.push(b);
        c.size += size;
        gl.bindBuffer(t, b);
        if (list.length === 1) gl.bufferData(t, from(list[0]), use);
        else {
          gl.bufferData(t, size, use);
          for (const m of list) if (m.nv) gl.bufferSubData(t, step ? this.geo.get(m).base * step : this.geo.get(m).first * c.S, from(m));
        }
        return b;
      },
      on = (i, n, t, nrm, stride, at) => {
        gl.enableVertexAttribArray(i);
        gl.vertexAttribPointer(i, n, t, nrm, stride, at);
      };
    c.p = put(A, nv * 12, m => m.p, 12);
    on(0, 3, gl.FLOAT, false, 12, 0);
    c.a = put(A, nv * 16, m => new Uint8Array(m.attr), 16);
    on(1, 2, gl.SHORT, true, 16, 0);
    on(2, 2, gl.FLOAT, false, 16, 4);
    on(3, 4, gl.UNSIGNED_BYTE, true, 16, 12);
    if (k) {
      put(A, nv * 8, m => m.skin, 8);
      gl.enableVertexAttribArray(4);
      gl.vertexAttribIPointer(4, 4, gl.UNSIGNED_BYTE, 8, 0);
      on(5, 4, gl.UNSIGNED_BYTE, true, 8, 4);
    }
    for (const i of k ? [6, 7, 8, 9] : [6, 7, 8]) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribDivisor(i, 1);
    }
    put(E, ni * c.S, m => {
      const at = this.geo.get(m).base;
      return short ? Uint16Array.from(m.i, x => x + at) : at ? m.i.map(x => x + at) : m.i;
    });
    gl.bindVertexArray(null);
  }
  reshape(m, c) {
    const gl = this.gl,
      A = gl.ARRAY_BUFFER;
    gl.bindBuffer(A, c.p);
    gl.bufferData(A, m.p, gl.DYNAMIC_DRAW);
    gl.bindBuffer(A, c.a);
    gl.bufferData(A, new Uint8Array(m.attr), gl.DYNAMIC_DRAW);
  }
  drop(m) {
    const g = this.geo.get(m);
    if (!g) return;
    this.geo.delete(m);
    if (--g.c.left > 0) return;
    this.gl.deleteVertexArray(g.c.v);
    g.c.b.forEach(b => this.gl.deleteBuffer(b));
  }

  // ---------- what can be seen ----------
  // With more than one strip, every strip gets its own list of what touches it. The list is kept: if neither the camera nor the
  // things have moved, last picture's is still right and nothing is worked out or sent.
  cull(W, v, bands = 1) {
    const gl = this.gl,
      slots = W.draws * bands;
    let K = v.kept;
    if (!K || K.by !== this) K = v.kept = { by: this, id: gl.createBuffer(), data: new Float32Array(32), cnt: new Uint32Array(0) };
    this.now = K;
    if (
      !this.fresh &&
      K.tick &&
      K.bands === bands &&
      K.laid === W.layoutId &&
      K.stir === W.stirred &&
      v.data.every((x, i) => x === K.data[i] || i > 27)
    )
      return;
    K.data.set(v.data);
    K.bands = bands;
    K.laid = W.layoutId;
    K.tick = W.tick;
    K.stir = W.stirred;
    const H = bands > 1 ? this.slabs(W, v.vp, bands) : null;
    let total = 0;
    gl.bindVertexArray(null);
    if (K.cnt.length < slots * 2 + 4) K.cnt = new Uint32Array(slots * 2 + 64);
    if (W.core) {
      const C = W.core,
        L = (this.room ||= {
          cnt: new Nums(C, 'u32', 64),
          tmp: new Nums(C, 'u32', 2048),
          view: new Nums(C, 'f32', 32),
          out: new Nums(C, 'u32', 13 * 256),
        });
      L.cnt.grow(slots * 2 + 4);
      L.tmp.grow(W.items * bands * 3 + 8);
      L.view.v.set(v.data);
      const go = () =>
        C.x.cull(
          W.N.xf.at,
          W.N.it.at,
          W.items,
          W.N.info.at,
          L.view.at,
          L.out.at,
          L.cnt.at,
          W.draws,
          L.tmp.at,
          bands | (this.tiled ? 256 : 0),
          H?.at || 0,
          (L.out.v.length / 13) | 0,
        );
      total = go();
      if (total > ((L.out.v.length / 13) | 0)) {
        L.out.grow(((total * 1.25) | 0) * 13 + 13);
        total = go();
      }
      K.cnt.set(L.cnt.v.subarray(0, slots * 2));
      this.send(K.id, L.out.v, total);
    } else {
      total = this.cullJS(W, v, bands, H?.v);
      K.cnt.set(this.cnt.subarray(0, slots * 2));
      this.send(K.id, this.streamJS(W, this.vis, total), total);
    }
    K.off = slots;
    K.n = total;
  }
  send(id, out, n) {
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, id);
    gl.bufferData(gl.ARRAY_BUFFER, out.subarray(0, Math.max(1, n) * 13), gl.DYNAMIC_DRAW);
  }
  streamJS(W, vis, n) {
    const o = new Uint32Array(Math.max(1, n) * 13),
      f = new Float32Array(o.buffer),
      s = new Int16Array(o.buffer),
      t = W.it,
      x = W.xf;
    for (let q = 0; q < n; q++) {
      const i = vis[q],
        a = t[i * 8 + 3] * 8,
        k = q * 13;
      for (let e = 0; e < 4; e++) f[k + e] = x[a + e];
      o[k + 4] = t[i * 8];
      o[k + 5] = t[i * 8 + 1];
      o[k + 6] = t[i * 8 + 2];
      o[k + 7] = t[i * 8 + 6];
      const y = x[a + 7] > 1.5,
        Q = y ? [0, Math.sin(x[a + 5] / 2), 0, Math.cos(x[a + 5] / 2)] : x.subarray(a + 4, a + 8);
      for (let e = 0; e < 4; e++) s[k * 2 + 16 + e] = Math.round(Q[e] * 32767);
      o[k + 10] = t[i * 8 + 5];
      o[k + 11] = i;
      o[k + 12] = t[i * 8 + 7];
    }
    return o;
  }
  // point the drawing at the first of a run
  from(k, skin) {
    const gl = this.gl,
      at = k * 52;
    gl.vertexAttribPointer(6, 4, gl.FLOAT, false, 52, at);
    gl.vertexAttribIPointer(7, 4, gl.UNSIGNED_INT, 52, at + 16);
    gl.vertexAttribIPointer(8, 4, gl.UNSIGNED_INT, 52, at + 32);
    if (skin) gl.vertexAttribIPointer(9, 1, gl.UNSIGNED_INT, 52, at + 48);
  }
  cullJS(W, v, bands, H) {
    // the same in plain JavaScript, for browsers without WebAssembly
    const slots = W.draws * bands,
      cnt = (this.cnt = new Uint32Array(slots * 2 + 4)),
      d = v.data,
      u = v.u,
      mask = u[29],
      min = d[30],
      bias = u[31],
      t = W.it,
      g = W.itF,
      f = W.xf,
      cx = d[24],
      cy = d[25],
      cz = d[26],
      cw = d[27],
      S = [],
      I = [];
    for (let i = 0, n = W.items; i < n; i++) {
      const k = i * 8,
        fl = t[k + 4];
      if ((fl & mask) !== mask) continue;
      const b = W.batches[fl & 65535],
        m = b.mesh,
        e = t[k + 3] * 8,
        s = Math.abs(f[e + 3]),
        sx = g[k],
        sy = g[k + 1],
        sz = g[k + 2],
        c = m.center,
        off = Math.abs(c[0]) + Math.abs(c[1]) + Math.abs(c[2]),
        r = (m.radius + off) * Math.max(Math.abs(sx), Math.abs(sy), Math.abs(sz)) * s,
        x = f[e],
        y = f[e + 1],
        z = f[e + 2];
      if (!(r > 0)) continue;
      let ok = true;
      for (let p = 0; p < 24; p += 4)
        if (d[p] * x + d[p + 1] * y + d[p + 2] * z + d[p + 3] < -r) {
          ok = false;
          break;
        }
      if (!ok) continue;
      const size = (r / Math.max(Math.hypot(x - cx, y - cy, z - cz), 1e-3)) * cw;
      if (size < min) continue;
      const L = m.lodAt,
        q = b.draw + Math.min((size < L[2] ? 3 : size < L[1] ? 2 : size < L[0] ? 1 : 0) + bias, m.lods.length - 1);
      let from = 0,
        to = bands - 1;
      if (H && !W.infoU[b.id * 12 + 7]) {
        const R = r * 1.02;
        while (from < to && H[from * 4] * x + H[from * 4 + 1] * y + H[from * 4 + 2] * z + H[from * 4 + 3] > R) from++;
        while (to > from && H[to * 4 - 4] * x + H[to * 4 - 3] * y + H[to * 4 - 2] * z + H[to * 4 - 1] < -R) to--;
      }
      for (; from <= to; from++) {
        cnt[from * W.draws + q]++;
        S.push(from * W.draws + q);
        I.push(i);
      }
    }
    let at = 0;
    for (let q = 0; q < slots; q++) {
      cnt[slots + q] = at;
      at += cnt[q];
    }
    const vis = (this.vis = new Uint32Array(at + 4)),
      o = cnt.slice(slots, slots * 2);
    S.forEach((q, k) => {
      vis[o[q]++] = I[k];
    });
    return at;
  }
  // The edges between the strips, as planes that face up. Things that are close count as being on both sides.
  slabs(W, m, bands) {
    const n = (bands - 1) * 4,
      N = (this.edges ||= new Nums(W.core, 'f32', 64)),
      H = N.v;
    for (let o = 0; o < n; o += 4) {
      const y = (((o / 4 + 1) * this.rows) / this.high) * 2 - 1;
      for (let q = 0; q < 4; q++) H[o + q] = m[q * 4 + 1] - y * m[q * 4 + 3];
      const l = 1 / (Math.hypot(H[o], H[o + 1], H[o + 2]) || 1);
      for (let q = 0; q < 4; q++) H[o + q] *= l;
    }
    return N;
  }

  // ---------- drawing ----------
  // kind 0: the picture, 1: depth only, 2: another camera, 3: a mirror
  pick(W, flags, kind, patient, half) {
    const h = W.hooks[flags >> 8],
      hooks = h ? { surface: h.surface?.glsl, shape: h.shape?.glsl } : {},
      lean = this.lean || kind > 1,
      D = {
        SKIN: flags & SKIN,
        TEX: flags & TEX,
        MAPS: flags & MAPS,
        MASK: flags & MASK,
        BLEND: flags & BLEND && !(flags & WATER),
        UNLIT: flags & UNLIT,
        WATER: flags & WATER,
        SURFACE: h?.surface,
        SHAPE: h?.shape,
        FOG: true,
        DIRECT: !this.post || lean,
        LEAN: lean,
        PACKED: this.packed,
        FAST: !this.fine,
        GI: !!W.gi,
        EYE: kind > 1,
        CLIP: kind === 3,
        MATTE: h?.matte,
        HALF: half,
      },
      b = half ? 'b' : '';
    if (kind === 1) {
      const f = (flags & (SKIN | MASK | (flags & MASK ? TEX : 0))) | (h?.shape ? flags & ~255 : 0);
      return this.prog('depth ' + f + b, () => depthGLSL(D, h?.shape ? hooks : {}), patient);
    }
    return this.prog('scene ' + flags + this.mode + kind + b, () => sceneGLSL(D, hooks), patient);
  }
  use(W, flags, kind, v, half) {
    const gl = this.gl;
    const all = flags,
      late = W.tick > 3;
    if (flags >> 8 === 1 && W.wet > 0 && kind !== 1) flags &= 255;
    let p = half ? this.pick(W, flags, kind, late, true) : null;
    if (p && !p.bad) p.sides = 18;
    else {
      p = this.pick(W, flags, kind, late);
      if (!p && all !== flags) p = this.pick(W, all, kind, true);
      if (p?.bad || (!p && flags >> 8)) p = this.pick(W, flags & 255, kind, true);
    }
    if (!p || p.bad) return null;
    gl.useProgram(p.id);
    gl.uniformMatrix4fv(p.u.V, false, v.vp);
    if (p.u.eyeV) gl.uniform4fv(p.u.eyeV, v.eye);
    if (p.u.Y) gl.uniform1f(p.u.Y, this.y0);
    if (flags & DOUBLE || (kind === 1 && flags & MASK)) gl.disable(gl.CULL_FACE);
    else gl.enable(gl.CULL_FACE);
    if (flags & MASK && kind !== 1) {
      gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
      if (this.lean || kind > 1) gl.colorMask(true, true, true, false);
    } else {
      gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
      gl.colorMask(true, true, true, true);
    }
    return p;
  }
  set(s, W) {
    const gl = this.gl;
    s.list.forEach((t, i) =>
      this.bind(4 + i, gl.TEXTURE_2D, (t.eye ? t.eye.gl?.t : this.tex[t.id]) || this.tex[i === 1 ? W.flat.id : W.white.id]),
    );
  }
  draw(W, v, kind, band = 0) {
    const gl = this.gl,
      dr = band * W.draws,
      K = this.now,
      off = K.off,
      cnt = K.cnt;
    let prev = null,
      ts,
      c,
      p;
    for (const b of W.order) {
      if (b.blend) continue;
      const m = b.mesh,
        g = this.geo.get(m);
      if (!g) continue;
      for (let k = 0; k < m.lods.length; k++) {
        const q = dr + b.draw + k,
          n = cnt[q];
        if (!n) continue;
        const f = b.half ? ~b.flags : b.flags;
        if (f !== prev) {
          p = this.use(W, b.flags, kind, v, b.half);
          prev = f;
          ts = null;
        }
        if (!p) break;
        if (b.texset !== ts) this.set((ts = b.texset), W);
        if (g.c !== c) {
          gl.bindVertexArray((c = g.c).v);
          gl.bindBuffer(gl.ARRAY_BUFFER, K.id);
        }
        this.from(cnt[off + q], m.pool);
        gl.drawElementsInstanced(gl.TRIANGLES, p.sides || m.lods[k].count, c.T, (g.first + m.lods[k].first) * c.S, n);
        this.stats.draws++;
      }
    }
    gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    gl.colorMask(true, true, true, true);
  }
  // a short list of things, one by one: see-through ones, what is in your hands, what gets a line around it
  runs(W, list, ids, n, vp, before) {
    const gl = this.gl,
      C = W.core;
    gl.bindVertexArray(null);
    const B = (this.B.few ||= { id: gl.createBuffer() });
    if (C) {
      const L = (this.few ||= { ids: new Nums(C, 'u32', 256), out: new Nums(C, 'u32', 13 * 256) });
      L.ids.grow(n);
      L.out.grow(n * 13 + 13);
      L.ids.v.set(ids.subarray(0, n));
      C.x.stream(W.N.xf.at, W.N.it.at, L.ids.at, n, L.out.at);
      this.send(B.id, L.out.v, n);
    } else this.send(B.id, this.streamJS(W, ids, n), n);
    for (const r of list) {
      const b = r.b,
        m = b.mesh,
        l = m.lods[0],
        g = this.geo.get(m);
      if (!g || before(b) === false) continue;
      gl.bindVertexArray(g.c.v);
      gl.bindBuffer(gl.ARRAY_BUFFER, B.id);
      this.from(r.first, m.pool);
      gl.drawElementsInstanced(gl.TRIANGLES, l.count, g.c.T, (g.first + l.first) * g.c.S, r.n);
    }
  }
  listOf(W, set) {
    const out = [];
    let n = 0;
    if (this.held.length < set.size) this.held = new Uint32Array(set.size * 2);
    for (const i of [...set].sort((a, b) => W.it[a * 8 + 4] - W.it[b * 8 + 4])) {
      const b = W.batches[W.it[i * 8 + 4] & 65535],
        l = out[out.length - 1];
      this.held[n] = i;
      if (l && l.b === b) l.n++;
      else out.push({ b, first: n, n: 1 });
      n++;
    }
    return [out, n];
  }

  shadowMaps(W) {
    const gl = this.gl,
      S = W.set,
      n = Math.max(W.layers, S.shadows ? S.cascades : 1, 1),
      size = S.shadows ? S.shadowSize : 1,
      F = this.small ? gl.DEPTH_COMPONENT16 : gl.DEPTH_COMPONENT24;
    if (this.shadow && this.shadowSize === size && this.layers >= n) return false;
    if (this.shadow) gl.deleteTexture(this.shadow);
    this.layers = n;
    this.shadowSize = size;
    this.shadow = gl.createTexture();
    const A = gl.TEXTURE_2D_ARRAY;
    this.bind(9, A, this.shadow);
    gl.texStorage3D(A, 1, F, size, size, n);
    this.para(A, gl.LINEAR, gl.LINEAR);
    gl.texParameteri(A, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(A, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    W.shadowAge++;
    return true;
  }
  target(w, h, fmt, filter) {
    const gl = this.gl,
      t = gl.createTexture(),
      f = gl.createFramebuffer();
    this.bind(15, gl.TEXTURE_2D, t);
    gl.texStorage2D(gl.TEXTURE_2D, 1, fmt, w, h);
    this.para(gl.TEXTURE_2D, filter || gl.LINEAR, filter || gl.LINEAR);
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    if (fmt !== gl.DEPTH_COMPONENT24) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    const bytes = w * h * ({ [gl.RGBA16F]: 8, [gl.R8]: 1 }[fmt] || 4);
    this.held_ = (this.held_ || 0) + bytes;
    this.gone.push(() => {
      this.held_ -= bytes;
      gl.deleteTexture(t);
      gl.deleteFramebuffer(f);
    });
    return { t, f, w, h };
  }
  // Smoothed edges need four colours and four depths for every dot. For a whole iPad screen that is 180 MB, which is what gets a
  // page shut down. So phones and tablets use one strip of the screen, about two million dots, again and again: each strip is
  // drawn, smoothed and put in its place before the next one starts. The picture is the same, and small screens need one strip.
  strips(w, h) {
    return this.small ? Math.min(h, Math.ceil(h / Math.ceil((w * h) / 205e4) / 8) * 8) : h;
  }
  smooth(w, h, fmt, deep) {
    const gl = this.gl,
      f = gl.createFramebuffer(),
      n = Math.min(this.msaa, this.samples),
      R = [[fmt, gl.COLOR_ATTACHMENT0]].concat(deep ? [[gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]] : []).map(([F, a]) => {
        const r = gl.createRenderbuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, f);
        gl.bindRenderbuffer(gl.RENDERBUFFER, r);
        gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, F, w, h);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, a, gl.RENDERBUFFER, r);
        return r;
      }),
      bytes = w * h * n * ((fmt === gl.RGBA16F ? 8 : fmt === gl.R8 ? 1 : 4) + (deep ? 4 : 0)),
      free = () => {
        this.held_ -= bytes;
        gl.deleteFramebuffer(f);
        R.forEach(r => gl.deleteRenderbuffer(r));
      };
    this.held_ = (this.held_ || 0) + bytes;
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
      free();
      return null;
    }
    this.gone.push(free);
    return f;
  }
  size(w, h, W) {
    const see = this.wet,
      key = [w, h, this.ao, this.mode, this.msaa, see, this.airy].join();
    if (key === this.sized) return;
    this.sized = key;
    const gl = this.gl;
    this.gone?.forEach(f => f());
    this.gone = [];
    this.hdr = this.depth = this.strip = this.ms = this.over = this.see = this.mid = this.mask = this.bloom = this.airT = null;
    this.high = this.rows = h;
    this.bands = 1;
    if (!this.post && !this.bare) return;
    const H = this.fmt,
      pair = (h2, deep) => {
        const c = this.target(w, h2, H);
        if (deep) {
          c.z = this.target(w, h2, gl.DEPTH_COMPONENT24, gl.NEAREST);
          gl.bindFramebuffer(gl.FRAMEBUFFER, c.f);
          gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, c.z.t, 0);
        }
        return c;
      },
      deep = this.ao || this.airy;
    if (this.msaa > 1) {
      const rows = this.strips(w, h);
      if ((this.ms = this.smooth(w, rows, H, true))) {
        this.rows = rows;
        this.bands = Math.ceil(h / rows);
      }
    }
    if (this.ms && (this.bands > 1 || !this.post)) this.strip = pair(this.rows, deep);
    if (this.post || !this.ms) this.hdr = pair(h, deep || !this.ms);
    this.depth = this.hdr?.z;
    if (see) this.see = pair(this.rows, true);
    if (!this.post) return;
    const bw = Math.max(1, w >> 1),
      bh = Math.max(1, h >> 1),
      n = Math.max(1, Math.min(6, Math.floor(Math.log2(Math.min(bw, bh))) - 1)),
      G = this.half ? (this.float ? gl.R11F_G11F_B10F : gl.RGBA16F) : gl.RGBA8;
    this.bloom = Array.from({ length: n }, (_, k) => this.target(Math.max(1, bw >> k), Math.max(1, bh >> k), G));
    if (this.ao) this.aoT = [0, 1].map(() => this.target(bw, bh, gl.R8));
    if (this.airy) this.airT = [0, 1].map(() => this.target(Math.max(1, w >> 2), Math.max(1, h >> 2), this.HDR));
  }
  full(p, z = 0) {
    const gl = this.gl;
    gl.uniform1f(p.u.Z, z);
    gl.bindVertexArray(this.empty);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  calm() {
    const gl = this.gl;
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.SCISSOR_TEST);
  }
  solid() {
    const gl = this.gl;
    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.depthFunc(gl.LESS);
  }

  // ---------- light from the sky ----------
  bake(W) {
    const gl = this.gl,
      p = this.prog('bake', bakeGLSL),
      C = gl.TEXTURE_CUBE_MAP,
      K = (6 * 256 * 256) / (4 * Math.PI);
    gl.bindBuffer(gl.UNIFORM_BUFFER, this.B.Sky);
    gl.bufferSubData(gl.UNIFORM_BUFFER, 0, W.skyData);
    gl.useProgram(p.id);
    this.calm();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    const img = W.skyImage;
    let pic = null;
    if (img) {
      pic = gl.createTexture();
      this.bind(4, gl.TEXTURE_2D, pic);
      if (img.half) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, img.width, img.height, 0, gl.RGBA, gl.HALF_FLOAT, img.half);
      else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, img);
      this.para(gl.TEXTURE_2D, gl.LINEAR, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    } else this.bind(4, gl.TEXTURE_2D, this.tex[W.white.id] || this.none);
    const go = (t, mip, size, b, src, lo, hi) => {
      this.bind(10, C, src);
      if (src) {
        gl.texParameteri(C, gl.TEXTURE_BASE_LEVEL, lo);
        gl.texParameteri(C, gl.TEXTURE_MAX_LEVEL, hi);
      }
      gl.viewport(0, 0, size, size);
      for (let f = 0; f < 6; f++) {
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + f, t, mip);
        gl.uniform4f(p.u.B, f, b[0], b[1], b[2]);
        this.full(p);
      }
    };
    go(this.source, 0, 256, [0, 0, img ? 1 : 0], this.irr, 0, 0);
    for (let k = 1; k < 8; k++) go(this.source, k, 256 >> k, [0, 2 / (256 >> (k - 1)), 4], this.source, k - 1, k - 1);
    for (let k = 0; k < 6; k++) go(this.spec, k, 128 >> k, [Math.max(roughForMip(k), 0.03), K, 2], this.source, 0, 7);
    go(this.irr, 0, 16, [0, K, 3], this.source, 0, 7);
    this.allRound();
    W.skyDirty = false;
    if (pic) gl.deleteTexture(pic);
    this.domeAt = -1;
    W.skySeen = null;
  }
  // The light from all round as nine colours. They go straight from the chip into the numbers every program reads, so the page never waits.
  allRound() {
    const gl = this.gl,
      B = gl.UNIFORM_BUFFER;
    if (this.half && this.nine !== false) {
      const p = this.prog('bake', bakeGLSL),
        C = gl.TEXTURE_CUBE_MAP,
        t = (this.nine ||= (() => {
          const t = gl.createTexture(),
            f = gl.createFramebuffer();
          this.bind(15, gl.TEXTURE_2D, t);
          gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, 9, 1);
          gl.bindFramebuffer(gl.FRAMEBUFFER, f);
          gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
          this.proof = 0;
          return { t, f };
        })());
      gl.useProgram(p.id);
      this.calm();
      this.bind(10, C, this.irr);
      gl.texParameteri(C, gl.TEXTURE_BASE_LEVEL, 0);
      gl.texParameteri(C, gl.TEXTURE_MAX_LEVEL, 0);
      this.bind(4, gl.TEXTURE_2D, this.none);
      gl.bindFramebuffer(gl.FRAMEBUFFER, t.f);
      gl.viewport(0, 0, 9, 1);
      gl.uniform4f(p.u.B, 0, 0, 0, 6);
      this.full(p);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.B.Round);
      gl.readPixels(0, 0, 9, 1, gl.RGBA, gl.FLOAT, 0);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
      return;
    }
    const s = new Float32Array(36),
      n = 16,
      f32 = this.float,
      px = f32 ? new Float32Array(n * n * 4) : new Uint8Array(n * n * 4),
      k = f32 ? 1 : 1 / 255;
    let W = 0;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo); // very old chips: the page works it out
    for (let f = 0; f < 6; f++) {
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + f, this.irr, 0);
      gl.readPixels(0, 0, n, n, gl.RGBA, f32 ? gl.FLOAT : gl.UNSIGNED_BYTE, px);
      for (let i = 0; i < n * n; i++) {
        const a = (((i % n) + 0.5) / n) * 2 - 1,
          b = ((((i / n) | 0) + 0.5) / n) * 2 - 1,
          D = [
            [1, -b, -a],
            [-1, -b, a],
            [a, 1, b],
            [a, -1, -b],
            [a, -b, 1],
            [-a, -b, -1],
          ][f],
          q = Math.hypot(...D),
          w = 1 / q ** 3,
          [x, y, z] = D.map(v => v / q);
        W += w;
        [1, 3 * y, 3 * z, 3 * x, 15 * x * y, 15 * y * z, 1.25 * (3 * z * z - 1), 15 * x * z, 3.75 * (x * x - y * y)].forEach((v, j) => {
          for (let c = 0; c < 3; c++) s[j * 4 + c] += px[i * 4 + c] * k * v * w;
        });
      }
    }
    gl.bindBuffer(B, this.B.Round);
    gl.bufferSubData(
      B,
      0,
      s.map(v => v / W),
    );
  }
  // A while later, without holding anything up: did those nine colours really arrive? If a browser gets it wrong, the page works them out.
  prove() {
    if (++this.proof < 30) return;
    this.proof = -1;
    const gl = this.gl,
      a = new Float32Array(36);
    gl.bindBuffer(gl.UNIFORM_BUFFER, this.B.Round);
    gl.getBufferSubData(gl.UNIFORM_BUFFER, 0, a);
    if (a[3] > 0.9 && a[3] < 1.1 && a.every(v => Number.isFinite(v))) return;
    this.nine = false;
    this.allRound();
  }
  // The colour of the sky from six sides, read back once, for the light that bounces (see light.js)
  skyColors(done) {
    const gl = this.gl,
      o = new Float32Array(18),
      px = new Float32Array(4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    for (let f = 0; f < 6; f++) {
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + f, this.irr, 0);
      if (this.float) gl.readPixels(8, 8, 1, 1, gl.RGBA, gl.FLOAT, px);
      o.set(px.subarray(0, 3), f * 3);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    done(o);
  }
  // The clouds: a picture of the whole sky dome. One small tile of it is painted again with every picture, so they drift and change for free.
  clouds(W) {
    const gl = this.gl,
      n = this.small ? 512 : 1024;
    if (!(W.skyData[20] > 0) || W.skyImage) return;
    if (!this.dome) {
      this.dome = gl.createTexture();
      this.bind(15, gl.TEXTURE_2D, this.dome);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, n, n);
      this.para(gl.TEXTURE_2D, gl.LINEAR, gl.LINEAR);
      this.domeF = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.domeF);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.dome, 0);
      this.domeAt = -1;
    }
    const p = this.prog('bake', bakeGLSL),
      all = this.domeAt < 0,
      k = all ? 0 : this.domeAt,
      s = n / 8;
    if (!all && !W.skyData[22]) return;
    this.domeAt = (k + 1) % 64;
    gl.useProgram(p.id);
    this.calm();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.domeF);
    gl.viewport(0, 0, n, n);
    this.bind(10, gl.TEXTURE_CUBE_MAP, this.irr);
    this.bind(4, gl.TEXTURE_2D, this.none);
    if (!all) {
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor((k & 7) * s, (k >> 3) * s, s, s);
    }
    gl.uniform4f(p.u.B, 0, W.time, 0, 5);
    this.full(p);
    gl.disable(gl.SCISSOR_TEST);
  }

  // ---------- a frame ----------
  frame(W, w, h) {
    const gl = this.gl;
    if (this.lost || gl.isContextLost()) return;
    if (this.proof >= 0) this.prove();
    const S = W.set,
      L = W.look,
      three = W.items > 0 || W.force3D,
      t2 = gl.TEXTURE_2D;
    if (this.sq && ++this.sq.idle > 300) this.squeezeDone();
    this.busy = false;
    this.post = !!S.post;
    this.lean = this.post && (S.hdr === false || !this.half);
    this.packed = this.post && !this.lean && this.float;
    this.fmt = !this.post || this.lean ? gl.RGBA8 : this.packed ? gl.R11F_G11F_B10F : gl.RGBA16F;
    this.fine = S.softShadows !== false;
    this.mode = (this.post ? (this.lean ? 'l' : 'h') : 'd') + (this.fine ? 'f' : '') + (W.gi ? 'g' : '');
    this.msaa = S.msaa;
    this.ao = this.post && !!S.ao && L.ao > 0 && !W.camera.ortho;
    this.airy = this.post && !!W.air && !W.camera.ortho;
    const k = this.post ? S.scale || 1 : 1,
      rw = Math.max(2, Math.round(w * k)),
      rh = Math.max(2, Math.round(h * k));
    this.stats.draws = this.y0 = 0;
    let under = null;
    for (const f of W.fns) if (f.on) f.run(W);
    if (three) {
      W.setup(rw, rh, true);
      if (this.shadowMaps(W)) W.setup(rw, rh, true);
      W.sortBlend();
      this.wet = W.blendRuns.some(r => r.b.flags & WATER);
      this.sync(W);
      if (W.skyDirty) this.bake(W);
      if (S.sky) this.clouds(W);
      this.size(rw, rh, W);
      const T = this.T,
        send = F => {
          gl.bindBuffer(gl.UNIFORM_BUFFER, this.B.Frame);
          gl.bufferSubData(gl.UNIFORM_BUFFER, 0, F);
        };
      const data = () => {
          this.bind(2, t2, T.mat.id);
          this.bind(3, t2, T.pal.id);
        },
        light = () => {
          this.bind(9, gl.TEXTURE_2D_ARRAY, this.shadow);
          this.bind(10, gl.TEXTURE_CUBE_MAP, this.spec);
          this.bind(12, t2, (T.light || T.mat).id);
          this.bind(13, t2, (T.cell || this.zero()).id);
          this.bind(14, gl.TEXTURE_3D, this.giT);
        };
      send(W.frame);
      data();
      this.solid();
      this.bind(9, gl.TEXTURE_2D_ARRAY, null);
      if (W.views.some((v, i) => i && i < W.viewCount && !v.skip)) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, (this.shadowF ||= gl.createFramebuffer()));
        gl.drawBuffers([gl.NONE]);
        gl.enable(gl.POLYGON_OFFSET_FILL);
        gl.polygonOffset(1.6, this.small ? 1 : 2);
        gl.viewport(0, 0, this.shadowSize, this.shadowSize);
        for (let i = 1; i < W.viewCount; i++) {
          const v = W.views[i];
          if (v.skip) continue;
          gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, this.shadow, 0, v.layer);
          gl.clear(gl.DEPTH_BUFFER_BIT);
          this.cull(W, v);
          data();
          this.draw(W, v, 1);
        }
        gl.disable(gl.POLYGON_OFFSET_FILL);
      }
      for (const e of W.eyes)
        if (e.live) {
          send(e.frame);
          this.eye(W, e, data, light);
          if (e === W.eyes[W.eyes.length - 1]) send(W.frame);
        }
      if (W.eyes.length) send(W.frame);
      const own = this.post || this.bare,
        out = own ? this.ms || this.hdr.f : null,
        c = W.background || W.fog.color,
        v0 = W.views[0],
        n = this.bands,
        bg = this.lean && this.post ? this.shown(W, c) : c;
      this.cull(W, v0, n);
      for (let b = 0; b < n; b++) {
        const y = (this.y0 = b * this.rows);
        gl.bindFramebuffer(gl.FRAMEBUFFER, out);
        gl.viewport(0, -y, rw, rh);
        this.solid();
        gl.clearColor(bg[0], bg[1], bg[2], this.lean ? 0 : (c[3] ?? 1));
        gl.clearDepth(1);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        data();
        light();
        this.draw(W, v0, 0, b);
        this.extras(W, { out, y, rw, rh, data, light, kind: 0, vp: W.vp });
        if (!this.post && W.lists.length) this.overlay(W, w, h, out, y);
        if (own) this.settle(rw, rh, y);
      }
      this.y0 = 0;
      if (this.post) under = this.finish(W, w, h, rw, rh, data);
    } else {
      gl.bindVertexArray(null);
      for (const t of W.newTextures) this.texture(t);
      W.newTextures.length = 0;
      const c = W.background || [0, 0, 0, S.transparent ? 0 : 1];
      under = (out, y) => {
        gl.bindFramebuffer(gl.FRAMEBUFFER, out);
        gl.viewport(0, -y, w, h);
        gl.clearColor(c[0], c[1], c[2], c[3] ?? 1);
        gl.clear(gl.COLOR_BUFFER_BIT);
      };
    }
    if (under && !this.softly(W, w, h, under)) {
      under(null, 0);
      if (W.lists.length) this.overlay(W, w, h, null, 0);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.depthMask(true);
  }
  shown(W, c) {
    const e = W.look.exposure;
    return toneOf([c[0] * e, c[1] * e, c[2] * e], W.look.tone).map(y => (y <= 0.0031308 ? y * 12.92 : 1.055 * y ** (1 / 2.4) - 0.055));
  }
  // another camera's picture (see World.look2)
  eye(W, e, data, light) {
    const gl = this.gl;
    let G = e.gl;
    if (!G || G.w !== e.w || G.h !== e.h) {
      const was = this.gone;
      G?.free.forEach(f => f());
      this.gone = [];
      const m = this.msaa;
      this.msaa = 4;
      G = e.gl = this.target(e.w, e.h, gl.RGBA8);
      G.ms = this.smooth(e.w, e.h, gl.RGBA8, true);
      this.msaa = m;
      G.free = this.gone;
      this.gone = was;
    }
    const kind = e.mirror ? 3 : 2,
      c = this.shown(W, W.background || W.fog.color);
    this.cull(W, e.view);
    gl.bindFramebuffer(gl.FRAMEBUFFER, G.ms || G.f);
    gl.viewport(0, 0, e.w, e.h);
    this.solid();
    gl.clearColor(c[0], c[1], c[2], 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    data();
    light();
    this.draw(W, e.view, kind);
    this.extras(W, { kind, vp: e.view.vp, data, light });
    this.calm();
    if (G.ms) this.resolve(G.ms, G.f, e.w, e.h, false);
  }
  // Smooths what has just been drawn and puts it where it belongs.
  settle(w, h, y) {
    const deep = this.ao || this.airy;
    this.calm();
    if (this.ms) this.resolve(this.ms, (this.strip || this.hdr).f, w, this.rows, deep);
    const from = this.strip || (this.post ? null : this.hdr);
    if (from) this.lay(from, this.post ? this.hdr.f : null, y, w, Math.min(this.rows, h - y), deep);
  }
  resolve(ms, to, w, h, deep) {
    const gl = this.gl;
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, ms);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, to);
    gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    if (deep) gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.DEPTH_BUFFER_BIT, gl.NEAREST);
  }
  lay(from, to, y, w, n, deep) {
    const gl = this.gl,
      p = this.prog('lay' + !!deep, () => layGLSL(deep));
    gl.bindFramebuffer(gl.FRAMEBUFFER, to);
    gl.viewport(0, y, w, n);
    gl.useProgram(p.id);
    this.bind(4, gl.TEXTURE_2D, from.t);
    if (deep) {
      this.bind(7, gl.TEXTURE_2D, from.z.t);
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(true);
      gl.depthFunc(gl.ALWAYS);
    }
    gl.uniform1f(p.u.Y, y);
    this.full(p);
    gl.disable(gl.DEPTH_TEST);
  }
  // Pictures (sprites, images) have hard edges, so where the screen has no smoothing of its own they are drawn in a smoothed strip,
  // on top of what is under them. Words and shapes have soft edges already and go straight to the screen.
  softly(W, w, h, under) {
    if (!this.bare || !(W.set.msaa > 1) || !W.lists.some(l => l.n && !l.hidden && (l.pics || l.kind === 'sprites'))) return false;
    const gl = this.gl,
      id = w + ',' + h;
    this.gone ||= [];
    this.msaa = W.set.msaa;
    if (this.over?.id !== id) {
      this.over?.free.forEach(f => f());
      const was = this.gone,
        rows = this.strips(w, h),
        K = (this.over = { id, rows, free: (this.gone = []) });
      if ((K.ms = this.smooth(w, rows, gl.RGBA8))) K.s = this.target(w, rows, gl.RGBA8);
      this.gone = was;
      this.gone.push(() => this.over === K && K.free.forEach(f => f()));
    }
    const K = this.over;
    if (!K.ms) return false;
    for (let y = 0; y < h; y += K.rows) {
      this.y0 = y;
      under(K.ms, y);
      this.overlay(W, w, h, K.ms, y);
      this.resolve(K.ms, K.s.f, w, K.rows, false);
      this.calm();
      this.lay(K.s, null, y, w, Math.min(K.rows, h - y), false);
    }
    this.y0 = 0;
    return true;
  }
  // everything after the solid things: sky, water, see-through things, particles, splats, lines
  extras(W, o) {
    const gl = this.gl,
      t2 = gl.TEXTURE_2D,
      kind = o.kind,
      lean = this.lean || kind > 1,
      D = { DIRECT: !this.post || lean, LEAN: lean, PACKED: this.packed && !lean },
      tag = kind > 1 ? 'l' : this.mode[0],
      mix = () => {
        gl.enable(gl.BLEND);
        if (lean) gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE_MINUS_SRC_ALPHA);
        else gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      },
      S = W.set;
    if (W.held.size && kind < 1) {
      const [l, n] = this.listOf(W, W.held);
      gl.depthRange(0, 0.03);
      this.runs(W, l, this.held, n, o.vp, b => {
        if (!this.use(W, b.flags, 0, o)) return false;
        this.set(b.texset, W);
      });
      gl.depthRange(0, 1);
      gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
      gl.colorMask(true, true, true, true);
    }
    if (S.sky) {
      const p = this.prog('sky' + tag, () => skyGLSL(D));
      gl.useProgram(p.id);
      gl.depthMask(false);
      gl.depthFunc(gl.LEQUAL);
      gl.disable(gl.CULL_FACE);
      this.bind(10, gl.TEXTURE_CUBE_MAP, this.source);
      this.bind(5, t2, this.dome || this.none);
      this.full(p, 1);
      this.bind(10, gl.TEXTURE_CUBE_MAP, this.spec);
    }
    gl.depthMask(false);
    gl.depthFunc(gl.LEQUAL);
    if (W.blendRuns.length) {
      let n = 0,
        copied = false;
      for (const r of W.blendRuns) n += r.n;
      mix();
      this.runs(W, W.blendRuns, W.blendIds, n, o.vp, b => {
        const wet = b.flags & WATER;
        if (wet && kind) return false;
        if (wet && !copied && this.see) {
          copied = true;
          this.calm();
          if (this.ms) this.resolve(this.ms, this.see.f, o.rw, this.rows, true);
          else this.resolve(this.hdr.f, this.see.f, o.rw, o.rh, true);
          gl.bindFramebuffer(gl.FRAMEBUFFER, o.out);
          gl.viewport(0, -o.y, o.rw, o.rh);
          gl.enable(gl.DEPTH_TEST);
          gl.depthFunc(gl.LEQUAL);
          mix();
        }
        const p = this.use(W, b.flags, kind, o);
        if (!p) return false;
        if (wet) {
          const e = b.mesh.eye || (W.itemMat[W.blendIds[0]] && this.mirrorOf(W, b));
          gl.disable(gl.BLEND);
          gl.depthMask(true);
          this.bind(5, t2, this.see.t);
          this.bind(6, t2, this.see.z.t);
          this.bind(7, t2, e?.gl?.t || this.none);
          gl.uniform4f(p.u.R, o.rw, Math.min(this.rows, o.rh - o.y), o.rw, this.rows);
        } else {
          gl.enable(gl.BLEND);
          gl.depthMask(false);
          this.set(b.texset, W);
        }
      });
      gl.depthMask(false);
      mix();
      gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
      gl.colorMask(true, true, true, true);
    }
    gl.disable(gl.CULL_FACE);
    mix();
    for (const s of W.splats) if (s.on && s.n) this.splats(W, s, D, tag);
    if (W.partEnd > W.time) {
      const p = this.prog('part' + tag, () => particleGLSL(D));
      this.data('parts', W.parts, W.parts.length / 4, W.partLo * 4, W.partHi * 4 + 3, true);
      W.partLo = Infinity;
      W.partHi = -1;
      gl.useProgram(p.id);
      this.bind(0, t2, this.T.parts.id);
      this.quads(W.partMax);
      gl.drawElements(gl.TRIANGLES, W.partMax * 6, gl.UNSIGNED_INT, 0);
    }
    if (W.lineCount && !kind) {
      const p = this.prog('line' + tag, () => lineGLSL(D));
      this.data('lines', W.lines, W.lines.length / 4, 0, o.y ? -1 : W.lineCount * 2 - 1, true);
      gl.useProgram(p.id);
      this.bind(0, t2, this.T.lines.id);
      if (W.linesOnTop) gl.disable(gl.DEPTH_TEST);
      this.quads(W.lineCount);
      gl.drawElements(gl.TRIANGLES, W.lineCount * 6, gl.UNSIGNED_INT, 0);
      gl.enable(gl.DEPTH_TEST);
    }
  }
  zero() {
    const gl = this.gl;
    if (!this.nil) {
      this.nil = { id: gl.createTexture() };
      this.bind(15, gl.TEXTURE_2D, this.nil.id);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32UI, 1, 1);
      this.para(gl.TEXTURE_2D, gl.NEAREST, gl.NEAREST);
    }
    return this.nil;
  }
  mirrorOf(W, b) {
    for (const i of W.blendItems) if ((W.it[i * 8 + 4] & 65535) === b.id) return W.itemMat[i]?.eye;
    return null;
  }
  splats(W, s, D, tag) {
    const gl = this.gl,
      G = (s.gl ||= {});
    if (!G.t) {
      G.t = gl.createTexture();
      this.bind(15, gl.TEXTURE_2D, G.t);
      this.plain();
      const rows = Math.ceil((s.n * 2) / 2048);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32UI, 2048, rows);
      this.para(gl.TEXTURE_2D, gl.NEAREST, gl.NEAREST);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 2048, rows, gl.RGBA_INTEGER, gl.UNSIGNED_INT, s.data);
      G.v = gl.createVertexArray();
      G.o = gl.createBuffer();
      G.i = gl.createBuffer();
      gl.bindVertexArray(G.v);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, G.i);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array([0, 1, 2, 2, 1, 3]), gl.STATIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, G.o);
      gl.enableVertexAttribArray(6);
      gl.vertexAttribIPointer(6, 1, gl.UNSIGNED_INT, 4, 0);
      gl.vertexAttribDivisor(6, 1);
      G.at = -1;
    }
    if (G.at !== s.sorted) {
      G.at = s.sorted;
      gl.bindVertexArray(null);
      gl.bindBuffer(gl.ARRAY_BUFFER, G.o);
      gl.bufferData(gl.ARRAY_BUFFER, s.order, gl.DYNAMIC_DRAW);
    }
    const p = this.prog('splat' + tag, () => splatGLSL(D));
    gl.useProgram(p.id);
    gl.uniformMatrix4fv(p.u.M, false, s.matrix);
    this.bind(0, gl.TEXTURE_2D, G.t);
    gl.bindVertexArray(G.v);
    gl.drawElementsInstanced(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0, s.show);
    gl.bindVertexArray(null);
  }
  quads(n) {
    const gl = this.gl;
    gl.bindVertexArray((this.quadVao ||= gl.createVertexArray()));
    if (n > this.quadN) {
      this.quadN = Math.max(n, this.quadN * 2, 1024);
      const I = new Uint32Array(this.quadN * 6);
      for (let i = 0, k = 0, v = 0; i < this.quadN; i++, v += 4) {
        I[k++] = v;
        I[k++] = v + 1;
        I[k++] = v + 2;
        I[k++] = v + 2;
        I[k++] = v + 1;
        I[k++] = v + 3;
      }
      this.quadBuf ||= gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.quadBuf);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, I, gl.STATIC_DRAW);
    }
  }

  // ---------- finishing ----------
  finish(W, w, h, rw, rh, data) {
    const gl = this.gl,
      L = W.look,
      t2 = gl.TEXTURE_2D;
    this.calm();
    const run = (kind, out, src, P, P2, add, y = 0) => {
        const p = this.prog('post' + kind, () => postGLSL({ [kind]: true, SIMPLE: kind === 'SHARP' || kind === 'LINES' }));
        gl.useProgram(p.id);
        gl.bindFramebuffer(gl.FRAMEBUFFER, out ? out.f : null);
        gl.viewport(0, -y, out?.w || w, out?.h || h);
        if (p.u.Y) gl.uniform1f(p.u.Y, y);
        if (src) this.bind(4, t2, src.t);
        if (p.u.P) gl.uniform4fv(p.u.P, P);
        if (p.u.P2) gl.uniform4fv(p.u.P2, P2);
        if (add) {
          gl.enable(gl.BLEND);
          if (add === 1) gl.blendFunc(gl.ONE, gl.ONE);
          else gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        }
        this.full(p);
        gl.disable(gl.BLEND);
      },
      B = this.bloom,
      n = B.length;
    if (this.depth) this.bind(7, t2, this.depth.t);
    if (this.ao) {
      run('AO', this.aoT[0], null, [L.aoRadius, L.ao, 0, 180], [W.frame[23], W.frame[27], this.aoT[0].w, this.aoT[0].h]);
      run('AOBLUR', this.aoT[1], this.aoT[0]);
    }
    if (this.airy) {
      const p = this.prog('air', airGLSL),
        a = this.airT;
      gl.useProgram(p.id);
      gl.bindFramebuffer(gl.FRAMEBUFFER, a[0].f);
      gl.viewport(0, 0, a[0].w, a[0].h);
      this.bind(9, gl.TEXTURE_2D_ARRAY, this.shadow);
      this.bind(12, t2, (this.T.light || this.T.mat).id);
      this.full(p);
      run('AIRBLUR', a[1], a[0]);
    }
    const bloom = L.bloom > 0;
    if (bloom) {
      run(this.lean ? 'BRIGHTL' : 'BRIGHT', B[0], this.hdr, [L.threshold, 0, 0, 0]);
      for (let k = 1; k < n; k++) run('DOWN', B[k], B[k - 1]);
      for (let k = n - 1; k > 0; k--) run('UP', B[k - 1], B[k], [1, 0, 0, 0], null, 1);
    }
    let mask = null;
    if (W.lined.size) {
      mask = this.mask ||= Object.assign(this.target(rw, rh, gl.RGBA8), { ms: this.smooth(rw, rh, gl.RGBA8) });
      const [l, c] = this.listOf(W, W.lined);
      gl.bindFramebuffer(gl.FRAMEBUFFER, mask.ms || mask.f);
      gl.viewport(0, 0, rw, rh);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      data();
      this.runs(W, l, this.held, c, W.vp, b => {
        const sh = W.hooks[b.flags >> 8]?.shape,
          p = this.prog('mask' + (b.flags & SKIN) + (sh ? b.flags >> 8 : ''), () => {
            const [v] = depthGLSL({ SKIN: b.flags & SKIN, SHAPE: !!sh }, sh ? { shape: sh.glsl } : {});
            return [v, '#version 300 es\nprecision mediump float; out vec4 o; void main() { o = vec4(1.0); }'];
          });
        gl.useProgram(p.id);
        gl.uniformMatrix4fv(p.u.V, false, W.vp);
      });
      if (mask.ms) this.resolve(mask.ms, mask.f, rw, rh, false);
    }
    const small = rw !== w || rh !== h;
    if (small) this.mid ||= this.target(rw, rh, gl.RGBA8);
    const fin = (out, y) => {
      this.calm();
      this.bind(5, t2, bloom ? B[0].t : this.none);
      this.bind(6, t2, this.airy ? this.airT[1].t : this.none);
      this.bind(8, t2, this.ao ? this.aoT[1].t : this.tex[W.white.id]);
      run(
        this.lean ? 'FINALL' : 'FINAL',
        out,
        this.hdr,
        [bloom ? L.bloom : 0, L.vignette, L.grain, this.ao ? 1 : 0],
        [L.fringe * 0.01, L.sharpen, this.airy ? 1 : 0, 0],
        0,
        y,
      );
    };
    if (small) fin(this.mid, 0);
    return (out, y) => {
      if (small) {
        this.calm();
        run('SHARP', { f: out }, this.mid, [W.set.crisp ?? 0.35, 0, 0, 0], null, 0, y);
      } else fin({ f: out }, y);
      if (mask) {
        const c = W.lineColor;
        run('LINES', { f: out }, mask, c, [((W.lineWidth * rw) / w) * (W.dpr || 1), 0, 0, 0], 2, y);
      }
      this.shows(W, w, h, out, y);
    };
  }
  // pictures from other cameras, laid over the screen
  shows(W, w, h, out, y) {
    const gl = this.gl;
    for (const e of W.eyes) {
      const s = e.on && e.gl && e.place;
      if (!s) continue;
      const p = this.prog('blit', blitGLSL),
        d = W.dpr || 1;
      gl.useProgram(p.id);
      gl.bindFramebuffer(gl.FRAMEBUFFER, out);
      gl.viewport(s.x * d, h - (s.y + s.h) * d - y, s.w * d, s.h * d);
      this.bind(4, gl.TEXTURE_2D, e.gl.t);
      gl.uniform4f(p.u.P, s.w * d, s.h * d, (s.round || 0) * d, (s.border || 0) * d);
      gl.uniform4f(p.u.P2, ...(s.line || [1, 1, 1]).slice(0, 3), s.border ? 1 : 0);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      this.full(p);
      gl.disable(gl.BLEND);
    }
  }

  // ---------- 2D ----------
  sheet(W) {
    const gl = this.gl,
      A = W.atlas,
      X = gl.TEXTURE_2D_ARRAY;
    if (!A.layers) A.layers = 1;
    if (!this.atlas || this.sheets < A.layers) {
      if (this.atlas) gl.deleteTexture(this.atlas);
      this.atlas = gl.createTexture();
      this.sheets = Math.max(A.layers, (this.sheets || 0) * 2);
      this.bind(4, X, this.atlas);
      gl.texStorage3D(X, 4, gl.RGBA8, A.size, A.size, this.sheets);
      this.para(X, gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR);
      A.uploads = [...A.sheets];
    } else this.bind(4, X, this.atlas);
    if (!A.uploads.length) return;
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    let mip = false;
    for (const u of A.uploads) {
      gl.texSubImage3D(X, 0, u.x, u.y, u.layer, u.w, u.h, 1, gl.RGBA, gl.UNSIGNED_BYTE, u.source);
      mip ||= !u.glyph;
    }
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    A.uploads.length = 0;
    if (mip) gl.generateMipmap(X);
  }
  overlay(W, w, h, out, y) {
    const gl = this.gl;
    gl.bindVertexArray(null);
    this.sheet(W);
    gl.bindFramebuffer(gl.FRAMEBUFFER, out);
    gl.viewport(0, -y, w, h);
    this.calm();
    gl.enable(gl.BLEND);
    for (const l of W.lists) {
      if (!l.n || l.hidden) continue;
      if (l.mode === 'add') gl.blendFunc(gl.ONE, gl.ONE);
      else if (l.mode === 'multiply') gl.blendFunc(gl.DST_COLOR, gl.ZERO);
      else gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      const sp = l.kind === 'sprites',
        A = 'l' + l.id;
      if (sp) {
        this.sprites(l, w, h);
        continue;
      }
      const d = l.data,
        f = l.clips;
      gl.bindVertexArray(null);
      const a = this.data(A, d, d.length / 4, 0, l.dirty ? l.n * 4 - 1 : -1, true),
        b = this.data(A + 'f', f, f.length / 4, 0, l.fixedDirty ? f.length / 4 - 1 : -1, true);
      l.dirty = l.fixedDirty = false;
      const p = this.prog('quads', quadGLSL);
      gl.useProgram(p.id);
      this.bind(0, gl.TEXTURE_2D, a);
      this.bind(1, gl.TEXTURE_2D, b);
      this.bind(4, gl.TEXTURE_2D_ARRAY, this.atlas);
      gl.bindBuffer(gl.UNIFORM_BUFFER, this.B.View2);
      gl.bufferSubData(gl.UNIFORM_BUFFER, 0, l.view(w, h));
      this.quads(l.n);
      gl.drawElements(gl.TRIANGLES, l.n * 6, gl.UNSIGNED_INT, 0);
    }
    gl.disable(gl.BLEND);
  }
  sprites(l, w, h) {
    const gl = this.gl,
      A = gl.ARRAY_BUFFER,
      E = gl.ELEMENT_ARRAY_BUFFER,
      n = l.n,
      room = (n + 3) & ~3,
      C = l.W?.core?.x ? l.W.core : null;
    let b = this.listBuf.get(l),
      I = this.quadI;
    if (!n) return;
    if (!I || I.n < n) {
      gl.bindVertexArray(null);
      I = this.quadI ||= { id: gl.createBuffer() };
      I.n = Math.max(1024, Math.ceil(n * 1.3));
      const ix = new Uint32Array(I.n * 6);
      for (let i = 0, k = 0; i < I.n; i++) {
        const q = i * 4;
        ix[k++] = q;
        ix[k++] = q + 1;
        ix[k++] = q + 2;
        ix[k++] = q + 2;
        ix[k++] = q + 1;
        ix[k++] = q + 3;
      }
      gl.bindBuffer(E, I.id);
      gl.bufferData(E, ix, gl.STATIC_DRAW);
    }
    if (!b) {
      this.listBuf.set(l, (b = { v: gl.createVertexArray(), a: gl.createBuffer(), f: gl.createBuffer() }));
      gl.bindVertexArray(b.v);
      gl.bindBuffer(E, I.id);
      gl.bindBuffer(A, b.a);
      for (let i = 0; i < 4; i++) gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 8, 0);
      gl.bindBuffer(A, b.f);
      gl.vertexAttribPointer(1, 2, gl.UNSIGNED_SHORT, true, 12, 0);
      gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, 12, 4);
      gl.vertexAttribIPointer(3, 1, gl.UNSIGNED_INT, 12, 8);
      l.dirty = l.fixedDirty = true;
    }
    gl.bindVertexArray(null);
    if (l.fixedDirty) l.dirty = true;
    const O = C
      ? (this.corn ||= new Nums(C, 'u32', 1024 * 12))
      : this.cornJS?.length >= room * 12
        ? this.cornJS
        : (this.cornJS = new Uint32Array(room * 12));
    if (C) O.grow(room * 12);
    if (l.fixedDirty) {
      if (C) C.x.faces(l.N.fixed.at, n, O.at);
      else
        for (let i = 0; i < n; i++) {
          const f = l.fixed,
            k = i * 8,
            o = i * 12,
            a = f[k + 2],
            c = f[k + 3];
          O[o] = a;
          O[o + 3] = (c & 65535) | (a & 0xffff0000);
          O[o + 6] = (a & 65535) | (c & 0xffff0000);
          O[o + 9] = c;
          for (let e = 1; e < 12; e += 3) {
            O[o + e] = f[k + 4];
            O[o + e + 1] = f[k + 5];
          }
        }
      gl.bindBuffer(A, b.f);
      gl.bufferData(A, (C ? O.v : O).subarray(0, n * 12), gl.DYNAMIC_DRAW);
    }
    if (l.dirty) {
      if (C) C.x.corners(l.N.xf.at, l.N.fixed.at, n, O.at);
      else {
        const o = new Float32Array(O.buffer),
          x = l.xf,
          z = l.fixedF;
        for (let i = 0; i < n; i++) {
          const k = i * 4,
            X = x[k],
            Y = x[k + 1],
            s = x[k + 3] / 2,
            c = Math.cos(x[k + 2]) * s,
            q = Math.sin(x[k + 2]) * s,
            W = z[i * 8],
            H = z[i * 8 + 1],
            ax = c * W,
            ay = q * W,
            bx = q * H,
            by = c * H,
            p = i * 8;
          o[p] = X - ax + bx;
          o[p + 1] = Y - ay - by;
          o[p + 2] = X + ax + bx;
          o[p + 3] = Y + ay - by;
          o[p + 4] = X - ax - bx;
          o[p + 5] = Y - ay + by;
          o[p + 6] = X + ax - bx;
          o[p + 7] = Y + ay + by;
        }
      }
      gl.bindBuffer(A, b.a);
      gl.bufferData(A, (C ? O.v : O).subarray(0, n * 8), gl.DYNAMIC_DRAW);
    }
    l.dirty = l.fixedDirty = false;
    const mip = l.pixel ? 0 : l.mip(),
      X = gl.TEXTURE_2D_ARRAY,
      own = mip >= 0 && this.alone(l, b, mip),
      p = this.prog('sprites' + !!own, () => spriteGLSL(!!own));
    gl.useProgram(p.id);
    if (own) {
      this.bind(4, gl.TEXTURE_2D, b.t);
      gl.uniform4fv(p.u.R, own);
    } else this.bind(4, X, this.atlas);
    gl.uniform1f(p.u.L, mip);
    if (own) {
      /* its own picture */
    } else if (l.pixel) {
      gl.texParameteri(X, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(X, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    } else if (mip >= 0) gl.texParameteri(X, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_NEAREST);
    gl.bindBuffer(gl.UNIFORM_BUFFER, this.B.View2);
    gl.bufferSubData(gl.UNIFORM_BUFFER, 0, l.view(w, h));
    gl.bindVertexArray(b.v);
    gl.drawElements(gl.TRIANGLES, n * 6, gl.UNSIGNED_INT, 0);
    gl.bindVertexArray(null);
    if (!own) this.para(X, gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR);
  }
  // A big group of sprites gets its picture on its own, at just the size it is shown. Reading that is much quicker than reading the sheet.
  alone(l, b, mip) {
    const gl = this.gl,
      r = l.region,
      T = gl.TEXTURE_2D,
      S = 2048 >> mip,
      key = mip + ',' + this.sheets + l.pixel;
    if (!r || r.layer > 255) return null;
    const x = Math.max(0, Math.floor((r.uv[0] * 2048 - 0.5) / 2 ** mip) - 1),
      y = Math.max(0, Math.floor((r.uv[1] * 2048 - 0.5) / 2 ** mip) - 1),
      w = Math.min(S - x, Math.ceil(r.w / 2 ** mip) + 3),
      h = Math.min(S - y, Math.ceil(r.h / 2 ** mip) + 3);
    if (b.key !== key) {
      b.key = key;
      if (b.t) gl.deleteTexture(b.t);
      b.t = gl.createTexture();
      this.bind(4, T, b.t);
      gl.texStorage2D(T, 1, gl.RGBA8, w, h);
      this.para(T, l.pixel ? gl.NEAREST : gl.LINEAR, l.pixel ? gl.NEAREST : gl.LINEAR);
      const was = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, (this.readF ||= gl.createFramebuffer()));
      gl.framebufferTextureLayer(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, this.atlas, mip, r.layer & 255);
      gl.copyTexSubImage2D(T, 0, 0, 0, x, y, w, h);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, was);
      b.R = new Float32Array([S / w, S / h, -x / w, -y / h]);
    }
    return b.R;
  }
  forget(l) {
    const b = this.listBuf.get(l),
      gl = this.gl;
    if (b) {
      if (b.t) gl.deleteTexture(b.t);
      gl.deleteVertexArray(b.v);
      gl.deleteBuffer(b.a);
      gl.deleteBuffer(b.f);
      this.listBuf.delete(l);
    }
    for (const k of ['l' + l.id, 'l' + l.id + 'f'])
      if (this.T[k]) {
        this.gl.deleteTexture(this.T[k].id);
        delete this.T[k];
      }
  }
  forgetEye(e) {
    e.gl?.free?.forEach(f => f());
    e.gl = null;
  }
  forgetSplats(s) {
    const G = s.gl,
      gl = this.gl;
    if (G?.t) {
      gl.deleteTexture(G.t);
      gl.deleteBuffer(G.o);
      gl.deleteBuffer(G.i);
      gl.deleteVertexArray(G.v);
    }
    s.gl = null;
  }
  // Notes when each picture is really finished, so the loop can hold back instead of piling up work on a slow chip.
  track() {
    const gl = this.gl,
      F = this.fences;
    F.push(gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0));
    gl.flush();
    while (F.length > 8) gl.deleteSync(F.shift());
  }
  ready() {
    const gl = this.gl,
      F = this.fences;
    while (F.length && (!F[0] || gl.getSyncParameter(F[0], gl.SYNC_STATUS) === gl.SIGNALED)) gl.deleteSync(F.shift());
    this.fly = F.length;
    this.late += ((F.length > 1 ? 1 : 0) - this.late) * 0.08;
    return F.length < 3;
  }
  get memory() {
    let b = this.held_ || 0;
    b += this.picBytes;
    for (const k in this.T) b += this.T[k].rows * 16384;
    const seen = new Set();
    for (const g of this.geo.values())
      if (!seen.has(g.c)) {
        seen.add(g.c);
        b += g.c.size;
      }
    b += (this.shadowSize || 0) ** 2 * (this.layers || 0) * (this.small ? 2 : 4) + (this.sheets || 0) * 2048 * 2048 * 5.3 + 6e6;
    return b;
  }
  done() {
    const gl = this.gl;
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, (this.px ||= new Uint8Array(4)));
    for (const f of this.fences.splice(0)) gl.deleteSync(f);
    return Promise.resolve();
  }
  destroy() {
    this.canvas.removeEventListener('webglcontextlost', this.onLost);
    this.canvas.removeEventListener('webglcontextrestored', this.onBack);
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
}
