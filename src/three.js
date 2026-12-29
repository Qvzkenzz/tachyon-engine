// Runs a Three.js project on Tachyon. Your code stays as it is; only the line that makes the renderer changes:
//
//   import { TachyonRenderer } from './tachyon-three.js';
//   const renderer = new TachyonRenderer({ antialias: true });      // was: new THREE.WebGLRenderer({ antialias: true })
//
// renderer.report() says, in plain words, what it could not carry over. renderer.app is the whole of Tachyon, so its water,
// grass, bounced light and crowds can be added to the same scene.
import * as T from './tachyon.js';

const PI = Math.PI,
  srgb = v => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055),
  SR = (c, k = 1) => [srgb(c.r * k), srgb(c.g * k), srgb(c.b * k), 1],
  none = () => {};
const clampR = r => Math.min(400, Math.max(1, r)),
  pack = (r, g, b, a = 1) => {
    const q = v => Math.min(255, Math.max(0, (srgb(v) * 255 + 0.5) | 0));
    return (q(r) | (q(g) << 8) | (q(b) << 16) | (Math.min(255, (a * 255 + 0.5) | 0) << 24)) >>> 0;
  };
const mul = (a, b, o) => {
  for (let c = 0; c < 16; c += 4)
    for (let r = 0; r < 4; r++) o[c + r] = a[r] * b[c] + a[4 + r] * b[c + 1] + a[8 + r] * b[c + 2] + a[12 + r] * b[c + 3];
  return o;
};
// place, turn and size out of a matrix: writes 4 + 4 numbers for the thing, and gives the size
const S3 = [1, 1, 1];
function split(m, f, k, at = 0) {
  let sx = Math.hypot(m[at], m[at + 1], m[at + 2]),
    sy = Math.hypot(m[at + 4], m[at + 5], m[at + 6]),
    sz = Math.hypot(m[at + 8], m[at + 9], m[at + 10]);
  if (
    m[at] * (m[at + 5] * m[at + 10] - m[at + 6] * m[at + 9]) -
      m[at + 4] * (m[at + 1] * m[at + 10] - m[at + 2] * m[at + 9]) +
      m[at + 8] * (m[at + 1] * m[at + 6] - m[at + 2] * m[at + 5]) <
    0
  )
    sx = -sx;
  const ix = sx ? 1 / sx : 0,
    iy = sy ? 1 / sy : 0,
    iz = sz ? 1 / sz : 0,
    a = m[at] * ix,
    b = m[at + 1] * ix,
    c = m[at + 2] * ix,
    d = m[at + 4] * iy,
    e = m[at + 5] * iy,
    g = m[at + 6] * iy,
    h = m[at + 8] * iz,
    i = m[at + 9] * iz,
    j = m[at + 10] * iz,
    t = a + e + j;
  let x, y, z, w, s;
  if (t > 0) {
    s = Math.sqrt(t + 1) * 2;
    w = s / 4;
    x = (g - i) / s;
    y = (h - c) / s;
    z = (b - d) / s;
  } else if (a > e && a > j) {
    s = Math.sqrt(1 + a - e - j) * 2;
    w = (g - i) / s;
    x = s / 4;
    y = (d + b) / s;
    z = (h + c) / s;
  } else if (e > j) {
    s = Math.sqrt(1 + e - a - j) * 2;
    w = (h - c) / s;
    x = (d + b) / s;
    y = s / 4;
    z = (i + g) / s;
  } else {
    s = Math.sqrt(1 + j - a - e) * 2;
    w = (b - d) / s;
    x = (h + c) / s;
    y = (i + g) / s;
    z = s / 4;
  }
  f[k] = m[at + 12];
  f[k + 1] = m[at + 13];
  f[k + 2] = m[at + 14];
  f[k + 3] = 1;
  f[k + 4] = x || 0;
  f[k + 5] = y || 0;
  f[k + 6] = z || 0;
  f[k + 7] = Math.min(1, w || 0);
  S3[0] = sx;
  S3[1] = sy;
  S3[2] = sz;
  return S3;
}
const flat3 = (a, n) => {
  // an attribute as plain numbers
  if (!a) return null;
  const c = a.itemSize;
  if (!a.isInterleavedBufferAttribute && a.array instanceof Float32Array && c === n && !a.normalized) return a.array;
  const o = new Float32Array(a.count * n),
    g = ['getX', 'getY', 'getZ', 'getW'];
  for (let i = 0; i < a.count; i++) for (let k = 0; k < n; k++) o[i * n + k] = k < c ? a[g[k]](i) : 1;
  return o;
};

export class TachyonRenderer {
  constructor(o = {}) {
    const c = (this.domElement = o.canvas || document.createElement('canvas'));
    c.style.display ||= 'block';
    Object.assign(this, {
      o,
      isTachyonRenderer: true,
      autoClear: true,
      autoClearColor: true,
      autoClearDepth: true,
      autoClearStencil: true,
      sortObjects: true,
      clippingPlanes: [],
      localClippingEnabled: false,
      toneMapping: 0,
      toneMappingExposure: 1,
      outputColorSpace: 'srgb',
      transmissionResolutionScale: 1,
      debug: { checkShaderErrors: true, onShaderError: null },
      notes: new Map(),
      recs: new Map(),
      geos: new WeakMap(),
      shared: new Map(),
      mats: new WeakMap(),
      texs: new WeakMap(),
      lamps: new Map(),
      tick: 0,
      target: null,
      clear_: [0, 0, 0, o.alpha ? 0 : 1],
      pr: 1,
      size: [c.width || 300, c.height || 150],
    });
    this.shadowMap = { enabled: false, autoUpdate: true, needsUpdate: false, type: 1 };
    this.info = {
      memory: { geometries: 0, textures: 0 },
      render: { frame: 0, calls: 0, triangles: 0, points: 0, lines: 0 },
      programs: [],
      autoReset: true,
      reset: none,
    };
    const yes = () => true;
    this.capabilities = {
      isWebGL2: true,
      precision: 'highp',
      maxTextures: 16,
      maxVertexTextures: 16,
      maxTextureSize: 4096,
      maxCubemapSize: 4096,
      maxAttributes: 16,
      maxSamples: 4,
      logarithmicDepthBuffer: false,
      reversedDepthBuffer: false,
      getMaxAnisotropy: () => 8,
      getMaxPrecision: p => p,
      textureFormatReadable: yes,
      textureTypeReadable: yes,
    };
    this.extensions = { has: () => false, get: () => null, init: none };
    this.properties = { get: () => ({}), remove: none, update: none, dispose: none, has: () => false };
    this.state = {
      buffers: {
        color: { setMask: none, setClear: none, setLocked: none },
        depth: { setTest: none, setMask: none, setFunc: none, setClear: none, setLocked: none, getReversed: () => false },
        stencil: { setTest: none, setMask: none, setFunc: none, setOp: none },
      },
      enable: none,
      disable: none,
      reset: none,
      viewport: none,
      scissor: none,
    };
    this.xr = {
      enabled: false,
      isPresenting: false,
      addEventListener: none,
      removeEventListener: none,
      dispatchEvent: none,
      setAnimationLoop: none,
      setSession: async () => this.note('VR and AR'),
      getSession: () => null,
      getController: () => ({ addEventListener: none, removeEventListener: none, add: none }),
      getControllerGrip: () => ({ add: none }),
      setReferenceSpaceType: none,
      getCamera: () => null,
      updateCamera: none,
      dispose: none,
    };
    this.ready = T.create({
      canvas: c,
      start: false,
      backend: o.backend || 'auto',
      quality: o.quality || 'auto',
      transparent: !!o.alpha,
      sky: undefined,
      msaa: o.antialias === false ? 1 : undefined,
      ...(o.tachyon || {}),
    }).then(app => {
      this.app = app;
      app.input.destroy();
      app.camera.update = none;
      const L = app.world.look;
      Object.assign(L, { contrast: 1, saturation: 1, vignette: 0, bloom: 0, ao: 0, warmth: 0 });
      if (this.wants) app.look(this.wants);
      this.fit();
      if (this.last) {
        const [s, k] = this.last;
        this.last = null;
        this.render(s, k);
      }
      return this;
    });
  }
  async init() {
    await this.ready;
    return this;
  }
  get backend() {
    return this.app?.backend;
  }
  // finishing touches: renderer.look({ bloom: .08, ao: .8, vignette: .2 })
  look(o) {
    this.wants = { ...this.wants, ...o };
    this.app?.look(o);
    return this;
  }
  note(what, more = '') {
    const n = this.notes.get(what);
    if (n) {
      n.times++;
      return;
    }
    this.notes.set(what, { times: 1, more });
    if (this.o.quiet !== true) console.info(`Tachyon: ${what} ${more || 'is not carried over'}.`);
  }
  // what could not be carried over from Three.js: [{ what, note }]
  report() {
    return [...this.notes].map(([what, n]) => ({ what, note: n.more || 'is not carried over' }));
  }

  // ---------- the parts of WebGLRenderer that projects call ----------
  setPixelRatio(v) {
    this.pr = v;
    this.fit();
  }
  getPixelRatio() {
    return this.pr;
  }
  setSize(w, h, style = true) {
    this.size = [w, h];
    if (style !== false) {
      this.domElement.style.width = w + 'px';
      this.domElement.style.height = h + 'px';
    }
    this.fit();
  }
  getSize(v) {
    v.x = this.size[0];
    v.y = this.size[1];
    return v;
  }
  getDrawingBufferSize(v) {
    v.x = Math.floor(this.size[0] * this.pr);
    v.y = Math.floor(this.size[1] * this.pr);
    return v;
  }
  setDrawingBufferSize(w, h, r) {
    this.pr = r;
    this.setSize(w, h);
  }
  fit() {
    const a = this.app;
    if (!a) return;
    const c = this.domElement;
    if (!c.isConnected || !c.clientWidth) {
      a.opt.pixels = true;
      c.width = Math.max(1, Math.round(this.size[0] * this.pr));
      c.height = Math.max(1, Math.round(this.size[1] * this.pr));
    } else a.opt.pixels = false;
    a.world.set.dpr = this.pr;
    a.resize();
  }
  setAnimationLoop(f) {
    cancelAnimationFrame(this.raf);
    this.loop = f;
    if (!f) return;
    const go = t => {
      if (this.loop !== f) return;
      this.raf = requestAnimationFrame(go);
      if (this.app && !this.app.renderer.ready()) return;
      f(t, null);
    };
    this.raf = requestAnimationFrame(go);
  }
  setClearColor(c, a = 1) {
    const v = c?.isColor ? [c.r, c.g, c.b] : T.linear(typeof c === 'number' ? '#' + c.toString(16).padStart(6, '0') : c).slice(0, 3);
    this.clear_ = [...v, a];
  }
  getClearColor(t) {
    return t.setRGB(...this.clear_.slice(0, 3));
  }
  setClearAlpha(a) {
    this.clear_[3] = a;
  }
  getClearAlpha() {
    return this.clear_[3];
  }
  setRenderTarget(t) {
    this.target = t;
  }
  getRenderTarget() {
    return this.target;
  }
  getActiveCubeFace() {
    return 0;
  }
  getActiveMipmapLevel() {
    return 0;
  }
  clear() {}
  clearColor() {}
  clearDepth() {}
  clearStencil() {}
  compile() {
    return new Set();
  }
  async compileAsync(s) {
    await this.ready;
    return s;
  }
  initTexture() {}
  initRenderTarget() {}
  resetState() {}
  copyTextureToTexture() {
    this.note('copyTextureToTexture');
  }
  copyFramebufferToTexture() {
    this.note('copyFramebufferToTexture');
  }
  readRenderTargetPixels() {
    this.note('Reading pixels back from a render target');
  }
  async readRenderTargetPixelsAsync() {
    this.note('Reading pixels back from a render target');
  }
  getContext() {
    return {
      getExtension: () => null,
      getContextAttributes: () => ({ alpha: !!this.o.alpha, antialias: true }),
      getParameter: () => 0,
      isContextLost: () => false,
      canvas: this.domElement,
    };
  }
  getContextAttributes() {
    return { alpha: !!this.o.alpha, antialias: true, xrCompatible: false };
  }
  forceContextLoss() {}
  forceContextRestore() {}
  setViewport(x, y, w, h) {
    const v = x?.isVector4 ? [x.x, x.y, x.z, x.w] : [x, y, w, h];
    this.view = v;
  }
  getViewport(v) {
    return v.set(0, 0, ...this.size);
  }
  getCurrentViewport(v) {
    return v.set(0, 0, ...this.size);
  }
  setScissor() {}
  getScissor(v) {
    return v.set(0, 0, ...this.size);
  }
  setScissorTest(v) {
    if (v) this.note('Scissor views (split screen)', 'are not carried over: use renderer.app.eye() for a second view');
  }
  getScissorTest() {
    return false;
  }
  setOpaqueSort() {}
  setTransparentSort() {}
  getMaxAnisotropy() {
    return 8;
  }
  addEventListener() {}
  removeEventListener() {}
  dispose() {
    this.setAnimationLoop(null);
    this.app?.destroy();
    this.app = null;
  }

  // ---------- one picture ----------
  render(scene, camera) {
    if (!this.app) {
      this.last = [scene, camera];
      return;
    }
    const full = this.target && scene?.isScene && this.target.width >= this.size[0] * 0.5;
    if (!scene?.isScene) {
      if (scene?.material && !scene.isGroup) {
        this.note('Finishing passes (EffectComposer)', 'are skipped: use renderer.look({ bloom: .08, ao: .8 }) instead');
        return;
      }
    }
    if (this.target && !full) {
      this.note('Drawing into a texture (WebGLRenderTarget)', 'is not carried over: renderer.app.eye().texture does the same');
      return;
    }
    const app = this.app,
      W = app.world,
      G = app.renderer;
    if (!G.ready()) return;
    const now = performance.now(),
      raw = Math.min(0.1, Math.max(0.001, (now - (this.was || now - 16)) / 1000));
    this.was = now;
    this.tick++;
    this.scene = scene;
    this.camera = camera;
    this.changed = false;
    if (scene.matrixWorldAutoUpdate !== false) scene.updateMatrixWorld();
    if (!camera.parent && camera.matrixWorldAutoUpdate !== false) camera.updateMatrixWorld();
    const m = camera.matrixWorld.elements,
      C = W.camera;
    C.eye = [m[12], m[13], m[14]];
    const f = [-m[8], -m[9], -m[10]],
      l = Math.hypot(...f) || 1;
    C.target = [0, 1, 2].map(i => C.eye[i] + f[i] / l);
    const F = f.map(v => v / l),
      up = [m[4], m[5], m[6]],
      R0 = Math.abs(F[1]) > 0.9999 ? null : T.norm([-F[2], 0, F[0]]);
    C.roll = 0;
    if (R0) {
      const U0 = [R0[1] * F[2] - R0[2] * F[1], R0[2] * F[0] - R0[0] * F[2], R0[0] * F[1] - R0[1] * F[0]],
        a = up[0] * R0[0] + up[1] * R0[1] + up[2] * R0[2],
        b = up[0] * U0[0] + up[1] * U0[1] + up[2] * U0[2];
      C.roll = Math.atan2(a, b);
      if (Math.abs(C.roll) < 1e-5) C.roll = 0;
    }
    if (camera.isOrthographicCamera) {
      C.ortho = (camera.top - camera.bottom) / camera.zoom;
      const cx = (camera.right + camera.left) / 2,
        cy = (camera.top + camera.bottom) / 2;
      if (cx || cy) for (const t of [C.eye, C.target]) for (let i = 0; i < 3; i++) t[i] += m[i] * cx + m[4 + i] * cy;
    } else {
      C.ortho = 0;
      C.fov = camera.zoom === 1 ? camera.fov : (2 * Math.atan(Math.tan((camera.fov * PI) / 360) / camera.zoom) * 180) / PI;
    }
    C.near = Math.max(1e-3, camera.near);
    C.far = camera.far;
    if (camera.isArrayCamera) this.note('Several cameras at once (ArrayCamera)');
    this.suns = [];
    this.amb = [0, 0, 0];
    this.sky_ = [0, 0, 0];
    this.gnd = [0, 0, 0];
    this.lit = 0;
    for (const o of scene.children) this.visit(o);
    this.tidy();
    const L = W.look;
    L.tone = [3, 3, 5, 0, 4, 3, 1, 2][this.toneMapping] ?? 0;
    L.exposure = this.toneMapping ? this.toneMappingExposure : 1;
    this.lights(W);
    this.air(scene, W);
    W.set.shadows = !!this.shadowMap.enabled;
    if (![0, 1, 2, 4, 6, 7].includes(this.toneMapping)) this.note('This tone mapping', 'is drawn with the film curve instead');
    if (this.o.quality === undefined || this.o.quality === 'auto') app.adapt(raw);
    app.wake();
    app.frame(raw);
    G.track?.();
    const I = this.info.render;
    I.frame++;
    I.calls = G.stats?.draws || W.draws;
    this.info.memory.geometries = W.meshes.filter(Boolean).length;
  }
  visit(o) {
    if (o.visible === false) return;
    if (o.isLOD && o.autoUpdate) o.update(this.camera);
    if (o.layers.mask & this.camera.layers.mask) {
      if (o.isLight) this.light(o);
      else if (o.isMesh) o.isInstancedMesh ? this.many(o) : o.isBatchedMesh ? this.note('BatchedMesh') : this.mesh(o);
      else if (o.isSprite) this.sprite(o);
      else if (o.isLine) this.line(o);
      else if (o.isPoints) this.points(o);
    }
    const k = o.children;
    for (let i = 0, n = k.length; i < n; i++) this.visit(k[i]);
  }
  // things that were not met this time are hidden, and let go after a while
  tidy() {
    const W = this.app.world;
    for (const [o, r] of this.recs) {
      if (r.seen === this.tick) {
        if (r.off) {
          r.off = false;
          r.show(true);
        }
        continue;
      }
      if (!r.off) {
        r.off = true;
        r.gone = this.tick;
        r.show(false);
      } else if (this.tick - r.gone > 90 && !this.inScene(o)) {
        r.free();
        this.recs.delete(o);
      }
    }
    for (const [o, l] of this.lamps)
      if (l.seen !== this.tick) {
        l.l.remove();
        this.lamps.delete(o);
      }
    void W;
  }
  inScene(o) {
    for (let p = o; p; p = p.parent) if (p === this.scene) return true;
    return false;
  }

  // ---------- pictures, looks and shapes ----------
  tex(t, data) {
    if (!t) return null;
    let r = this.texs.get(t);
    const W = this.app.world,
      im = t.image ?? t.source?.data;
    if (!r) {
      const wrap = { 1000: 'repeat', 1001: 'clamp', 1002: 'mirror' }[t.wrapS] || 'clamp';
      r = {
        x: W.addTexture(
          { data: new Uint8Array(data ? [128, 128, 255, 255] : [160, 160, 160, 255]), width: 1, height: 1 },
          {
            data: data || (t.colorSpace === '' && !data) ? data : false,
            wrap,
            pixel: t.magFilter === 1003,
            mips: t.generateMipmaps !== false && t.minFilter !== 1006 && t.minFilter !== 1003,
          },
        ),
        v: -1,
      };
      this.texs.set(t, r);
      t.addEventListener?.('dispose', () => {
        W.dropTexture(r.x);
        this.texs.delete(t);
      });
      if (t.rotation) this.note('Turned textures (texture.rotation)');
    }
    const video = im && typeof HTMLVideoElement !== 'undefined' && im instanceof HTMLVideoElement;
    if (!im || (r.v === t.version && !video) || (video && im.readyState < 2)) return r.x;
    if ((im instanceof HTMLImageElement && !im.complete) || t.isRenderTargetTexture) return r.x;
    r.v = t.version;
    if (t.isCompressedTexture) {
      this.note('Compressed textures (KTX2, DDS)');
      return r.x;
    }
    if (Array.isArray(im)) return r.x;
    if (im.data) {
      const n = im.width * im.height,
        d = im.data,
        ch = d.length / n;
      let o = d;
      if (!(d instanceof Uint8Array || d instanceof Uint8ClampedArray) || ch !== 4) {
        o = new Uint8Array(n * 4);
        const top = d instanceof Uint16Array ? null : 1;
        for (let i = 0; i < n; i++)
          for (let c = 0; c < 4; c++) {
            const v = c < ch ? d[i * ch + c] : c === 3 ? 255 : ch === 1 ? d[i * ch] : 0;
            o[i * 4 + c] = d instanceof Float32Array ? srgb(Math.min(1, v)) * 255 : top ? v : v / 257;
          }
      }
      W.setTexture(r.x, { data: new Uint8Array(o.buffer, o.byteOffset, o.byteLength), width: im.width, height: im.height });
      r.data = true;
    } else {
      const w = im.videoWidth || im.naturalWidth || im.width,
        h = im.videoHeight || im.naturalHeight || im.height;
      if (!w) {
        r.v = -1;
        return r.x;
      }
      const big = Math.max(w, h) > this.app.maxTexture;
      if (video || big || im instanceof HTMLImageElement) {
        const k = big ? this.app.maxTexture / Math.max(w, h) : 1,
          c = (r.c ||= document.createElement('canvas'));
        c.width = Math.round(w * k);
        c.height = Math.round(h * k);
        c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
        W.setTexture(r.x, c);
      } else W.setTexture(r.x, im);
    }
    return r.x;
  }
  mat(m, kind = '') {
    let r = this.mats.get(m);
    const z = r && r[kind];
    if (z) {
      if (z.seen === this.tick) return z.x;
      const c = m.color,
        e = m.emissive,
        n = z.n,
        p = m.map;
      if (
        (this.tick + z.x.id) % 32 &&
        z.x &&
        n[24] === m.version &&
        z.t[0] === (p || m.matcap) &&
        n[3] === m.opacity &&
        (!c || (n[0] === c.r && n[1] === c.g && n[2] === c.b)) &&
        (!e || (n[9] === e.r && n[10] === e.g && n[11] === e.b && n[12] === m.emissiveIntensity)) &&
        (n[7] === m.roughness || m.roughness === undefined) &&
        (n[8] === m.metalness || m.metalness === undefined) &&
        (!p ||
          (n[21] === p.offset.x && n[22] === p.offset.y && n[19] === p.repeat.x && this.texs.get(p)?.v === p.version && !p.isVideoTexture))
      ) {
        z.seen = this.tick;
        return z.x;
      }
    }
    if (!r) {
      this.mats.set(m, (r = {}));
      m.addEventListener?.('dispose', () => {
        this.mats.delete(m);
      });
    }
    const q = (r[kind] ||= { n: [], t: [], x: null });
    q.seen = this.tick;
    const n = q.n,
      t = q.t,
      c = m.color,
      e = m.emissive,
      L = [
        c ? c.r : 1,
        c ? c.g : 1,
        c ? c.b : 1,
        m.opacity,
        m.transparent ? 1 : 0,
        m.alphaTest,
        m.side,
        m.roughness ?? -1,
        m.metalness ?? 0,
        e ? e.r : 0,
        e ? e.g : 0,
        e ? e.b : 0,
        m.emissiveIntensity ?? 1,
        m.normalScale?.x ?? 1,
        m.aoMapIntensity ?? 1,
        m.clearcoat ?? 0,
        m.clearcoatRoughness ?? 0,
        m.transmission ?? 0,
        m.shininess ?? 0,
        m.map?.repeat.x ?? 1,
        m.map?.repeat.y ?? 1,
        m.map?.offset.x ?? 0,
        m.map?.offset.y ?? 0,
        m.envMapIntensity ?? 1,
        m.version,
      ],
      X = [m.map || m.matcap, m.normalMap || (m.bumpMap && null), m.roughnessMap || m.metalnessMap, m.emissiveMap, m.aoMap, m.alphaMap];
    for (const y of X) if (y) this.tex(y, y !== m.map && y !== m.emissiveMap && y !== m.matcap);
    if (q.x && L.every((v, i) => v === n[i]) && X.every((v, i) => v === t[i])) return q.x;
    q.n = L;
    q.t = X;
    const type = m.type,
      odd = m.isShaderMaterial || m.isRawShaderMaterial || m.isNodeMaterial;
    if (odd)
      this.note(
        'A hand-written shader (' + (m.name || type) + ')',
        'is drawn in a plain colour: write it as a Tachyon surface function instead',
      );
    if (m.onBeforeCompile && Object.hasOwn(m, 'onBeforeCompile'))
      this.note('Changes to built-in shaders (onBeforeCompile)', 'are left out');
    if (m.wireframe) this.note('Wireframe materials', 'are drawn solid');
    if (m.displacementMap) this.note('Displacement maps');
    if (m.bumpMap) this.note('Bump maps', 'are left out: normal maps work');
    if (m.alphaMap && !m.map) this.note('Alpha maps without a colour map');
    if (m.envMap && !m.envMap.isRenderTargetTexture) this.note('A separate envMap on one material', 'uses the scene around it instead');
    if (m.blending === 2) this.note('Adding-up blending on meshes', 'is drawn as normal see-through');
    if (m.clippingPlanes?.length) this.note('Clipping planes');
    if (m.stencilWrite) this.note('Stencil effects');
    const u = odd ? m.uniforms || {} : {},
      uc = Object.values(u).find(z => z?.value?.isColor)?.value,
      basic =
        m.isMeshBasicMaterial || m.isSpriteMaterial || odd || m.isMeshMatcapMaterial || m.isMeshNormalMaterial || m.isMeshDepthMaterial,
      glassy = (m.transmission || 0) > 0,
      a = glassy ? Math.min(m.opacity, 1 - m.transmission * 0.8) : m.opacity,
      see = (m.transparent || glassy) && !m.alphaHash,
      fy = !m.map || m.map.flipY !== false,
      map = this.tex(m.map || (m.matcap && null));
    const p = {
      color: uc ? SR(uc) : SR(c || { r: 1, g: 1, b: 1 }),
      alpha: see ? a : 1,
      see: !!see,
      cut: m.alphaTest > 0 ? m.alphaTest : 0,
      sides: m.side === 2 || kind === 'back' ? 2 : 1,
      unlit: !!basic,
      rough:
        m.roughness ?? (m.isMeshPhongMaterial ? Math.sqrt(2 / (m.shininess + 2)) : m.isMeshLambertMaterial || m.isMeshToonMaterial ? 1 : 1),
      metal: m.metalness ?? 0,
      toon: m.isMeshToonMaterial ? 1 : 0,
      map,
      normalMap: this.tex(m.normalMap, true),
      bump: m.normalScale?.x ?? 1,
      roughMap: this.tex(m.roughnessMap || m.metalnessMap, true),
      glow: e && (e.r || e.g || e.b) ? SR(e).slice(0, 3) : null,
      glowPower: m.emissiveIntensity ?? 1,
      glowMap: this.tex(m.emissiveMap),
      aoMap: this.tex(m.aoMap, true),
      ao: m.aoMapIntensity ?? 1,
      coat: m.clearcoat || 0,
      coatRough: m.clearcoatRoughness || 0.08,
      wet: 0,
      flat: !glassy,
    };
    const rp = m.map ? [m.map.repeat.x, m.map.repeat.y] : [1, 1],
      of = m.map ? [m.map.offset.x, m.map.offset.y] : [0, 0];
    p.tile = fy ? [rp[0], -rp[1]] : rp;
    p.offset = fy ? [of[0], 1 - of[1]] : of;
    if (q.x) q.x.set(p);
    else q.x = this.app.world.addMaterial(p);
    return q.x;
  }
  // The same shape is only sent once, however many copies the project makes of it, and boxes of any size share one box.
  shape(g, m, group, skinned) {
    const P = g.attributes.position;
    if (!P) return null;
    let r = this.geos.get(g);
    const bits = (m.vertexColors ? 1 : 0) | (m.flatShading ? 2 : 0) | (m.side === 1 ? 4 : 0) | (skinned ? 8 : 0),
      A = g.attributes;
    if (
      r &&
      !group &&
      r.quick &&
      r.quick[bits] &&
      r.pv === P.version &&
      r.iv === (g.index ? g.index.version : 0) &&
      r.nv === (A.normal ? A.normal.version : 0) &&
      r.uv === (A.uv ? A.uv.version : 0) &&
      r.cv === (A.color ? A.color.version : 0) &&
      r.d0 === g.drawRange.start &&
      r.d1 === g.drawRange.count &&
      !P.data
    )
      return r.quick[bits];
    const x = this.shape_(g, m, group, skinned);
    r = this.geos.get(g);
    if (!group && x) {
      if (
        r.pv !== P.version ||
        r.iv !== (g.index ? g.index.version : 0) ||
        r.d0 !== g.drawRange.start ||
        r.d1 !== g.drawRange.count ||
        r.nv !== (A.normal ? A.normal.version : 0) ||
        r.uv !== (A.uv ? A.uv.version : 0) ||
        r.cv !== (A.color ? A.color.version : 0)
      )
        r.quick = [];
      (r.quick ||= [])[bits] = x;
      r.pv = P.version;
      r.iv = g.index ? g.index.version : 0;
      r.nv = A.normal ? A.normal.version : 0;
      r.uv = A.uv ? A.uv.version : 0;
      r.cv = A.color ? A.color.version : 0;
      r.d0 = g.drawRange.start;
      r.d1 = g.drawRange.count;
    }
    return x;
  }
  shape_(g, m, group, skinned) {
    const P = g.attributes.position;
    let r = this.geos.get(g);
    const v =
        P.version +
        (g.index?.version || 0) +
        (g.attributes.normal?.version || 0) +
        (g.attributes.uv?.version || 0) +
        (g.attributes.color?.version || 0) +
        (P.data?.version || 0),
      W = this.app.world;
    if (!r) {
      this.geos.set(g, (r = { v, k: new Map() }));
      g.addEventListener?.('dispose', () => {
        this.geos.delete(g);
        for (const x of r.k.values()) if (!x.uses) this.unshape(x);
      });
    }
    const colors = m.vertexColors && g.attributes.color,
      back = m.side === 1,
      dr = g.drawRange,
      from = Math.max(dr.start, group ? group.start : 0),
      to = Math.min(dr.start + dr.count, group ? group.start + group.count : Infinity),
      key = (colors ? 'c' : '') + (m.flatShading ? 'f' : '') + (back ? 'b' : '') + (skinned ? 's' : '') + from + ':' + to;
    if (r.v !== v) {
      r.v = v;
      for (const [k, x] of r.k) {
        const M = x.mesh;
        if (!x.own && !x.shareable && k[0] !== 'f' && M.nv === P.count && !skinned) {
          x.size = [1, 1, 1];
          W.updateMesh(M, flat3(P, 3), g.attributes.normal ? flat3(g.attributes.normal, 3) : undefined);
          x.moves = true;
        } else {
          r.k.delete(k);
          x.old = true;
        }
      }
    }
    let x = r.k.get(key);
    if (x) return x;
    let p = flat3(P, 3);
    const n0 = flat3(g.attributes.normal, 3),
      uv = flat3(g.attributes.uv, 2),
      c = colors ? flat3(g.attributes.color, 4) : null,
      all = g.index ? g.index.array : null,
      end = Math.min(to, all ? all.length : P.count);
    let i = new Uint32Array(Math.max(0, Math.floor((end - from) / 3)) * 3);
    for (let k = 0; k < i.length; k++) i[k] = all ? all[from + k] : from + k;
    if (back)
      for (let k = 0; k < i.length; k += 3) {
        const t = i[k];
        i[k] = i[k + 1];
        i[k + 1] = t;
      }
    let n = n0;
    if (back && n0) n = n0.map(q => -q);
    const pr = g.parameters,
      size = [1, 1, 1];
    let share = '';
    if (!skinned && !group && !colors && from === 0 && P.version === 0) {
      if (g.type === 'BoxGeometry' && P.count === 24 && pr) {
        let ok = pr.width > 0 && pr.height > 0 && pr.depth > 0;
        const h = [pr.width / 2, pr.height / 2, pr.depth / 2];
        for (let k = 0; ok && k < 72; k++) if (Math.abs(Math.abs(p[k]) - h[k % 3]) > 1e-4 * (1 + h[k % 3])) ok = false;
        if (ok) {
          size[0] = pr.width;
          size[1] = pr.height;
          size[2] = pr.depth;
          share = 'box';
        }
      }
      if (!share && P.count < 60000) {
        let R = 0;
        for (let k = 0; k < p.length; k += 3) R = Math.max(R, p[k] * p[k] + p[k + 1] * p[k + 1] + p[k + 2] * p[k + 2]);
        R = Math.sqrt(R);
        if (R > 0) {
          let h = 2166136261;
          const s = 1e4 / R,
            mix = q => {
              h = Math.imul(h ^ q, 16777619);
            };
          for (let k = 0; k < p.length; k++) mix(Math.round(p[k] * s));
          if (uv) for (let k = 0; k < uv.length; k++) mix(Math.round(uv[k] * 1e4));
          if (n) for (let k = 0; k < n.length; k += 5) mix(Math.round(n[k] * 1e3));
          for (let k = 0; k < i.length; k += 7) mix(i[k]);
          size[0] = size[1] = size[2] = R;
          share = P.count + '/' + i.length + '/' + (h >>> 0);
        }
      }
    }
    if (share) {
      share += key;
      const had = this.shared.get(share);
      if (had && !had.gone) {
        had.uses++;
        x = { mesh: had.mesh, size, shareable: had, uses: 0 };
        r.k.set(key, x);
        return x;
      }
      if (size.some(q => q !== 1)) p = p.map((q, k) => q / size[k % 3]);
    }
    let geo = { p: p.slice(), n: n && n.slice(), uv: uv && uv.slice(), c, i };
    if (m.flatShading && !skinned) geo = T.shapes.facet({ ...geo, uv: geo.uv || new Float32Array((p.length / 3) * 2) });
    if (share.startsWith('box') && !back && !m.flatShading && i.length === 36) {
      const o = geo.i.slice();
      [0, 2, 4, 1, 3, 5].forEach((f, k) => geo.i.set(o.subarray(f * 6, f * 6 + 6), k * 6));
      geo.cube = true;
    }
    if (skinned) {
      geo.j = flat3(g.attributes.skinIndex, 4);
      geo.w = flat3(g.attributes.skinWeight, 4).slice();
      for (let k = 0; k < geo.w.length; k += 4) {
        const s = geo.w[k] + geo.w[k + 1] + geo.w[k + 2] + geo.w[k + 3] || 1;
        for (let q = 0; q < 4; q++) geo.w[k + q] /= s;
      }
    }
    const mesh = W.addMesh(geo);
    if (skinned) mesh.radius *= 2.2;
    x = { mesh, size, uses: 0 };
    if (share) {
      x.shareable = { mesh, uses: 1 };
      this.shared.set(share, x.shareable);
    }
    r.k.set(key, x);
    return x;
  }
  unshape(x) {
    if (x.shareable) {
      if (--x.shareable.uses > 0) return;
      x.shareable.gone = true;
    }
    if (x.mesh.uses <= 0) this.app.world.dropMesh(x.mesh);
  }

  // ---------- things ----------
  parts(o, skinned) {
    const g = o.geometry,
      M = this.scene.overrideMaterial || o.material;
    if (Array.isArray(M))
      return g.groups
        .map(q =>
          M[q.materialIndex] && M[q.materialIndex].visible !== false
            ? [this.shape(g, M[q.materialIndex], q, skinned), M[q.materialIndex]]
            : null,
        )
        .filter(q => q && q[0]);
    if (!M || M.visible === false) return [];
    const s = this.shape(g, M, null, skinned);
    return s ? [[s, M]] : [];
  }
  mesh(o) {
    const W = this.app.world,
      sk = o.isSkinnedMesh && o.skeleton;
    let r = this.recs.get(o);
    if (Object.hasOwn(o, 'onBeforeRender')) o.onBeforeRender(this, this.scene, this.camera, o.geometry, o.material, null);
    const M1 = this.scene.overrideMaterial || o.material;
    if (r && r.plain && !sk && !Array.isArray(M1) && M1.visible !== false && !o.morphTargetInfluences) {
      const i = r.items[0],
        s = this.shape(o.geometry, M1, null, false),
        x = s === i.s && this.mat(M1, M1.side === 1 ? 'back' : '');
      if (x) {
        r.seen = this.tick;
        const cast = o.castShadow ? 2 : 0;
        if (x !== i.x) {
          i.x = x;
          W.itemMaterial(i.i, x);
        }
        if (cast !== i.cast) {
          i.cast = cast;
          W.itemFlags(i.i, cast, cast ^ 2);
        }
        return this.place(o, r, true);
      }
    }
    const list = this.parts(o, sk);
    if (!r) {
      r = {
        e: W.entity(),
        items: [],
        m: new Float64Array(16).fill(NaN),
        seen: 0,
        off: false,
        show: v => {
          for (const i of r.items) W.itemFlags(i.i, v ? 1 : 0, v ? 0 : 1);
        },
        free: () => {
          for (const i of r.items) {
            W.removeItem(i.i);
            i.s.uses--;
            if (i.s.old && !i.s.uses) this.unshape(i.s);
          }
          W.freeEntity(r.e);
          if (r.at !== undefined) {
            W.poses.delete(r.at);
            W.freeJoints.push({ at: r.at, n: r.J });
          }
          r.items = [];
        },
      };
      this.recs.set(o, r);
    }
    r.seen = this.tick;
    if (sk) {
      const S = o.skeleton,
        J = S.bones.length;
      if (J > 256) this.note('Skeletons with more than 256 bones');
      if (r.at === undefined) {
        r.J = J;
        r.at = W.addJoints(J);
        r.pal = new Float32Array(J * 12);
        r.t1 = new Float64Array(16);
        r.t2 = new Float64Array(16);
        r.t3 = new Float64Array(16);
      }
      const B = o.bindMatrix.elements,
        I = o.bindMatrixInverse.elements,
        P = r.pal;
      for (let j = 0; j < J; j++) {
        mul(S.bones[j].matrixWorld.elements, S.boneInverses[j].elements, r.t1);
        mul(I, r.t1, r.t2);
        mul(r.t2, B, r.t3);
        const a = r.t3,
          k = j * 12;
        for (let q = 0; q < 3; q++) for (let c = 0; c < 4; c++) P[k + q * 4 + c] = a[c * 4 + q];
      }
      W.poses.set(r.at, P);
    }
    const cast = o.castShadow ? 2 : 0;
    let same = r.items.length === list.length;
    for (let k = 0; same && k < list.length; k++) if (r.items[k].s !== list[k][0]) same = false;
    if (!same) {
      for (const i of r.items) {
        W.removeItem(i.i);
        i.s.uses--;
        if (i.s.old && !i.s.uses) this.unshape(i.s);
      }
      r.items = list.map(([s, m]) => {
        s.uses++;
        const x = this.mat(m, m.side === 1 ? 'back' : '');
        return { i: W.item(r.e, s.mesh, x, s.size, 0xffffffff, sk ? r.at + 1 : 0, 1 | cast), s, x, cast };
      });
      r.m.fill(NaN);
      if (r.off) r.off = false;
    } else
      for (let k = 0; k < list.length; k++) {
        const m = list[k][1],
          x = this.mat(m, m.side === 1 ? 'back' : ''),
          i = r.items[k];
        if (x !== i.x) {
          i.x = x;
          W.itemMaterial(i.i, x);
        }
        if (cast !== i.cast) {
          i.cast = cast;
          W.itemFlags(i.i, cast, cast ^ 2);
        }
      }
    r.plain = r.items.length === 1;
    const inf = o.morphTargetInfluences;
    if (inf && !sk && inf.length) this.morph(o, r, inf);
    this.place(o, r, same);
  }
  place(o, r, same) {
    const W = this.app.world,
      m = o.matrixWorld.elements,
      was = r.m;
    let moved = false;
    for (let k = 0; k < 16; k++)
      if (was[k] !== m[k]) {
        moved = true;
        was[k] = m[k];
      }
    if (!moved) return;
    const s = split(m, W.xf, r.e * 8);
    W.touch(r.e);
    if (r.sx !== s[0] || r.sy !== s[1] || r.sz !== s[2] || !same) {
      r.sx = s[0];
      r.sy = s[1];
      r.sz = s[2];
      for (const i of r.items) {
        W.itF[i.i * 8] = s[0] * i.s.size[0];
        W.itF[i.i * 8 + 1] = s[1] * i.s.size[1];
        W.itF[i.i * 8 + 2] = s[2] * i.s.size[2];
        W.touchItem(i.i);
      }
    }
  }
  morph(o, r, inf) {
    const g = o.geometry,
      T0 = g.morphAttributes.position;
    if (!T0) return;
    const k = inf.join();
    if (r.mk === k) return;
    r.mk = k;
    const W = this.app.world,
      it = r.items[0];
    if (!it) return;
    if (!r.own) {
      const M = it.s.mesh;
      r.own = W.addMesh({
        p: flat3(g.attributes.position, 3).slice(),
        n: g.attributes.normal && flat3(g.attributes.normal, 3).slice(),
        uv: g.attributes.uv && flat3(g.attributes.uv, 2).slice(),
        i: M.i.slice(M.lods[0].first, M.lods[0].first + M.lods[0].count),
      });
      r.own.auto = true;
      for (const q of r.items) {
        W.itemShape(q.i, r.own);
        W.itF.set([r.sx || 1, r.sy || 1, r.sz || 1], q.i * 8);
        q.s = { ...q.s, size: [1, 1, 1], uses: 1e9 };
      }
      r.m.fill(NaN);
    }
    const B = flat3(g.attributes.position, 3),
      p = r.own.p,
      rel = g.morphTargetsRelative;
    p.set(B);
    inf.forEach((w, q) => {
      if (!w || !T0[q]) return;
      const d = flat3(T0[q], 3);
      for (let z = 0; z < p.length; z++) p[z] += (rel ? d[z] : d[z] - B[z]) * w;
    });
    W.updateMesh(r.own, p);
  }
  many(o) {
    const W = this.app.world,
      n = o.instanceMatrix.count,
      list = this.parts(o);
    let r = this.recs.get(o);
    if (r && (r.n !== n || r.sets.length !== list.length || r.sets.some((q, k) => q.s !== list[k][0]))) {
      r.free();
      this.recs.delete(o);
      r = null;
    }
    if (!r) {
      W.ents = Math.ceil(W.ents / 64) * 64;
      const first = W.entities(Math.ceil(n / 64) * 64);
      r = {
        n,
        first,
        seen: 0,
        off: false,
        v: -1,
        cv: -1,
        count: -1,
        m: new Float64Array(16).fill(NaN),
        sets: list.map(([s, m]) => {
          s.uses++;
          const x = this.mat(m);
          return { s, x, a: W.itemsFor(first, n, s.mesh, x, 0xffffffff, 1 | (o.castShadow ? 2 : 0)) };
        }),
        show: v => {
          for (const q of r.sets) for (let i = 0; i < Math.min(n, o.count); i++) W.itemFlags(q.a + i, v ? 1 : 0, v ? 0 : 1);
        },
        free: () => {
          for (const q of r.sets) {
            for (let i = 0; i < n; i++) W.removeItem(q.a + i);
            q.s.uses--;
          }
        },
      };
      this.recs.set(o, r);
    }
    r.seen = this.tick;
    for (let k = 0; k < list.length; k++) {
      const x = this.mat(list[k][1]),
        q = r.sets[k];
      if (x !== q.x) {
        q.x = x;
        for (let i = 0; i < n; i++) W.itemMaterial(q.a + i, x);
      }
    }
    const M = o.matrixWorld.elements,
      was = r.m;
    let moved = r.v !== o.instanceMatrix.version;
    for (let k = 0; k < 16; k++)
      if (was[k] !== M[k]) {
        moved = true;
        was[k] = M[k];
      }
    if (r.count !== o.count) {
      for (const q of r.sets) for (let i = 0; i < n; i++) W.itemFlags(q.a + i, i < o.count ? 1 : 0, i < o.count ? 0 : 1);
      r.count = o.count;
    }
    if (moved) {
      r.v = o.instanceMatrix.version;
      const a = o.instanceMatrix.array,
        id = M[0] === 1 && M[5] === 1 && M[10] === 1 && !M[1] && !M[2] && !M[4] && !M[6] && !M[8] && !M[9] && !M[12] && !M[13] && !M[14],
        t = new Float64Array(16),
        b = new Float64Array(16),
        f = W.xf,
        F = W.itF,
        c = Math.min(n, o.count);
      for (let i = 0; i < c; i++) {
        let s;
        if (id) s = split(a, f, (r.first + i) * 8, i * 16);
        else {
          for (let k = 0; k < 16; k++) b[k] = a[i * 16 + k];
          s = split(mul(M, b, t), f, (r.first + i) * 8);
        }
        for (const q of r.sets) {
          const k = (q.a + i) * 8,
            x = s[0] * q.s.size[0],
            y = s[1] * q.s.size[1],
            z = s[2] * q.s.size[2];
          if (F[k] !== Math.fround(x) || F[k + 1] !== Math.fround(y) || F[k + 2] !== Math.fround(z)) {
            F[k] = x;
            F[k + 1] = y;
            F[k + 2] = z;
            W.touchItem(q.a + i);
          }
        }
      }
      W.touchRange(r.first, r.first + c - 1);
    }
    const C = o.instanceColor;
    if (C && r.cv !== C.version) {
      r.cv = C.version;
      const a = C.array;
      for (const q of r.sets) for (let i = 0; i < n; i++) W.it[(q.a + i) * 8 + 6] = pack(a[i * 3], a[i * 3 + 1], a[i * 3 + 2]);
      for (const q of r.sets) {
        W.touchItem(q.a);
        W.touchItem(q.a + n - 1);
      }
    }
  }
  sprite(o) {
    const W = this.app.world,
      x = this.mat(o.material);
    let r = this.recs.get(o);
    if (!r) {
      const mesh = (this.card ||= W.addMesh({ ...T.shapes.card(), uv: [0, 1, 1, 1, 0, 0, 1, 0] })),
        e = W.entity();
      r = {
        e,
        x,
        i: W.item(e, mesh, x, [1, 1, 1], 0xffffffff, 0, 1),
        show: v => W.itemFlags(r.i, v ? 1 : 0, v ? 0 : 1),
        free: () => {
          W.removeItem(r.i);
          W.freeEntity(e);
        },
      };
      this.recs.set(o, r);
    }
    r.seen = this.tick;
    if (r.x !== x) {
      r.x = x;
      W.itemMaterial(r.i, x);
    }
    const m = o.matrixWorld.elements,
      f = W.xf,
      k = r.e * 8,
      c = this.camera.matrixWorld.elements;
    split(c, f, k);
    const sx = Math.hypot(m[0], m[1], m[2]),
      sy = Math.hypot(m[4], m[5], m[6]);
    let d = 1;
    if (o.material.sizeAttenuation === false) d = Math.hypot(m[12] - c[12], m[13] - c[13], m[14] - c[14]);
    const ox = (0.5 - o.center.x) * sx * d,
      oy = (0.5 - o.center.y) * sy * d;
    for (let q = 0; q < 3; q++) f[k + q] = m[12 + q] + c[q] * ox + c[4 + q] * oy;
    if (o.material.rotation) {
      const q = T.quat.mul([f[k + 4], f[k + 5], f[k + 6], f[k + 7]], T.quat.axis([0, 0, 1], o.material.rotation));
      f.set(q, k + 4);
    }
    W.touch(r.e);
    W.itF.set([sx * d, sy * d, 1], r.i * 8);
    W.touchItem(r.i);
  }
  line(o) {
    const W = this.app.world,
      P = o.geometry.attributes.position;
    if (!P) return;
    let r = this.recs.get(o);
    if (!r) this.recs.set(o, (r = { v: -1, m: new Float64Array(16).fill(NaN), show: none, free: none }));
    r.seen = this.tick;
    const M = o.matrixWorld.elements;
    let moved = r.v !== P.version;
    for (let k = 0; k < 16; k++)
      if (r.m[k] !== M[k]) {
        moved = true;
        r.m[k] = M[k];
      }
    if (moved) {
      r.v = P.version;
      const p = flat3(P, 3),
        w = (r.w = new Float32Array(p.length));
      for (let k = 0; k < p.length; k += 3)
        for (let q = 0; q < 3; q++) w[k + q] = M[q] * p[k] + M[4 + q] * p[k + 1] + M[8 + q] * p[k + 2] + M[12 + q];
    }
    const m = Array.isArray(o.material) ? o.material[0] : o.material,
      a = m.transparent ? m.opacity : 1,
      c = pack(m.color.r, m.color.g, m.color.b, a),
      C = m.vertexColors && o.geometry.attributes.color,
      w = r.w,
      I = o.geometry.index?.array,
      dr = o.geometry.drawRange,
      n = Math.min(I ? I.length : P.count, dr.start + dr.count),
      step = o.isLineSegments ? 2 : 1,
      wide = Math.max(1, m.linewidth || 1),
      at = k => {
        const q = (I ? I[k] : k) * 3;
        return [w[q], w[q + 1], w[q + 2]];
      };
    for (let k = dr.start; k + 1 < n; k += step)
      W.line(at(k), at(k + 1), C ? pack(C.getX(I ? I[k] : k), C.getY(I ? I[k] : k), C.getZ(I ? I[k] : k), a) : c, wide);
    if (o.isLineLoop && n > 2) W.line(at(n - 1), at(dr.start), c, wide);
  }
  points(o) {
    const g = o.geometry,
      P = g.attributes.position;
    if (!P) return;
    let r = this.recs.get(o);
    const m = o.material;
    if (r && r.v !== P.version) {
      r.free();
      this.recs.delete(o);
      r = null;
    }
    if (!r) {
      const n = P.count,
        d = new Uint32Array(n * 8),
        f = new Float32Array(d.buffer),
        C = m.vertexColors && g.attributes.color,
        base = m.color || { r: 1, g: 1, b: 1 },
        s = (m.size || 1) * (m.sizeAttenuation === false ? 0.006 : 0.15),
        h = T.half(s * s),
        lo = [1e9, 1e9, 1e9],
        hi = [-1e9, -1e9, -1e9];
      if (m.isShaderMaterial) this.note('Points drawn with a hand-written shader', 'are drawn as soft dots');
      for (let i = 0; i < n; i++) {
        const k = i * 8,
          q = [P.getX(i), P.getY(i), P.getZ(i)];
        for (let a = 0; a < 3; a++) {
          f[k + a] = q[a];
          lo[a] = Math.min(lo[a], q[a]);
          hi[a] = Math.max(hi[a], q[a]);
        }
        d[k + 3] = pack(base.r * (C ? C.getX(i) : 1), base.g * (C ? C.getY(i) : 1), base.b * (C ? C.getZ(i) : 1), m.opacity ?? 1);
        d[k + 4] = h;
        d[k + 5] = h << 16;
        d[k + 6] = h << 16;
      }
      r = {
        v: P.version,
        s: null,
        m: null,
        dead: false,
        show: v => {
          if (r.s) r.s.on = v;
        },
        free: () => {
          r.dead = true;
          r.s?.remove();
        },
      };
      this.recs.set(o, r);
      this.app.splat({ n, data: d, lo, hi }).then(S => {
        if (r.dead) S.remove();
        else r.s = S;
      });
    }
    r.seen = this.tick;
    if (r.s) {
      const f = new Float32Array(8),
        s = split(o.matrixWorld.elements, f, 0),
        t = r.s.t;
      t.at(f[0], f[1], f[2]);
      t.q = [f[4], f[5], f[6], f[7]];
      t.scale = Math.abs(s[0]);
    }
  }

  // ---------- light and air ----------
  light(l) {
    const c = l.color,
      I = l.intensity / PI;
    if (!l.intensity) return;
    if (l.isAmbientLight) {
      this.amb[0] += c.r * I;
      this.amb[1] += c.g * I;
      this.amb[2] += c.b * I;
    } else if (l.isHemisphereLight) {
      const g = l.groundColor;
      this.sky_[0] += c.r * I;
      this.sky_[1] += c.g * I;
      this.sky_[2] += c.b * I;
      this.gnd[0] += g.r * I;
      this.gnd[1] += g.g * I;
      this.gnd[2] += g.b * I;
    } else if (l.isDirectionalLight) this.suns.push(l);
    else if (l.isPointLight || l.isSpotLight || l.isRectAreaLight) {
      if (l.isRectAreaLight) this.note('Area lights (RectAreaLight)', 'are drawn as point lights');
      if (l.map) this.note('Pictures projected by a spot light');
      this.lamp(l, I, l.isRectAreaLight ? Math.sqrt(l.width * l.height) * I * 2 : I);
    } else if (l.isLightProbe) this.note('Light probes', 'are left out: renderer.app.bounce() gives real bounced light');
  }
  lamp(l, I, power, far) {
    let r = this.lamps.get(l);
    if (!r) this.lamps.set(l, (r = { l: this.app.light({}) }));
    r.seen = this.tick;
    const q = r.l,
      m = l.matrixWorld.elements,
      c = l.color,
      k = c.r + ',' + c.g + ',' + c.b;
    q.power = power;
    q.x = m[12];
    q.y = m[13];
    q.z = m[14];
    if (r.c !== k) {
      r.c = k;
      q.color = SR(c);
    }
    q.radius = l.distance > 0 ? l.distance : clampR(Math.sqrt(power / 0.0015));
    q.type = l.isSpotLight ? 'spot' : 'point';
    if (l.isSpotLight) {
      const t = l.target.matrixWorld.elements;
      q.dir = T.norm([t[12] - m[12], t[13] - m[13], t[14] - m[14]]);
      q.angle = l.angle;
      q.soft = Math.max(0.02, l.penumbra);
      q.shadow = !!l.castShadow && this.shadowMap.enabled;
    }
    if (far) {
      q.x = far[0];
      q.y = far[1];
      q.z = far[2];
      q.radius = 1e5;
      q.type = 'point';
    }
  }
  lights(W) {
    const S = this.suns.sort((a, b) => (b.castShadow - a.castShadow) * 1e3 + (b.intensity - a.intensity)),
      dir = l => {
        const a = l.matrixWorld.elements,
          b = l.target.matrixWorld.elements;
        return T.norm([a[12] - b[12], a[13] - b[13], a[14] - b[14]]);
      };
    S.forEach((l, i) => {
      const d = dir(l),
        I = l.intensity / PI;
      if (!i) {
        W.sunDir = d;
        W.sunCol = [l.color.r * I, l.color.g * I, l.color.b * I];
        W.sunShadow = !!l.castShadow;
        const c = l.shadow?.camera;
        if (c && l.castShadow) W.set.shadowDistance = Math.min(140, Math.max(20, (c.right - c.left) * 1.1));
      } else {
        this.note('More than one DirectionalLight', 'works, but only the first one casts shadows');
        const e = W.camera.eye;
        this.lamp(l, I, I * 4e6, [e[0] + d[0] * 2000, e[1] + d[1] * 2000, e[2] + d[2] * 2000]);
      }
    });
    if (!S.length) {
      W.sunCol = [0, 0, 0];
      W.sunShadow = false;
    }
  }
  // colours of the background and fog are shown as they are, so work out the light that gives them
  back(c) {
    const L = this.app.world.look,
      k = c.r + ',' + c.g + ',' + c.b + ',' + L.tone + ',' + L.exposure,
      M = (this.backs ||= new Map());
    let v = M.get(k);
    if (!v) {
      if (M.size > 200) M.clear();
      M.set(k, (v = T.lightFor([c.r, c.g, c.b], L.tone, L.exposure)));
    }
    return [...v];
  }
  air(s, W) {
    const F = W.fog,
      f = s.fog;
    if (f) {
      F.color = this.back(f.color);
      F.sun = 0;
      if (f.isFogExp2) {
        F.height = -2;
        F.density = f.density;
        F.start = 0;
      } else {
        F.height = -1;
        F.density = 1 / Math.max(0.1, f.far - f.near);
        F.start = f.near;
      }
    } else F.density = 0;
    const E = s.environment,
      k = s.environmentIntensity ?? 1,
      b = s.background,
      picture = q =>
        q && q.isTexture && q.mapping !== 301 && q.mapping !== 302 && !q.isCubeTexture && q.image && !q.isRenderTargetTexture ? q : null,
      eq = picture(b) || picture(E);
    let a = this.amb,
      z = a.map((v, i) => v + this.sky_[i]),
      g = a.map((v, i) => v + this.gnd[i]);
    if (E && !eq) {
      if (E.isRenderTargetTexture || E.isCubeTexture || true) {
        z = z.map(v => v + 0.75 * k);
        g = g.map(v => v + 0.28 * k);
      }
      this.envy = true;
    }
    const h = z.map((v, i) => (v + g[i]) / 2),
      box = E && !eq ? 0.9 * k : 0;
    if (eq) {
      if (this.eq !== eq || this.eqv !== eq.version) {
        const im = half(eq);
        if (im) {
          this.eq = eq;
          this.eqv = eq.version;
          W.skyImage = im;
          W.skyDirty = true;
          W.set.sky = true;
        }
      }
    } else if (this.eq) {
      this.eq = null;
      W.skyImage = null;
      W.skyDirty = true;
    }
    const cube = b?.isCubeTexture && b.image?.length === 6 ? b : null;
    if (cube && this.cubed !== cube && cube.image.every(i => i && i.complete !== false)) {
      const im = fromCube(cube.image);
      if (im) {
        this.cubed = cube;
        W.skyImage = im;
        W.skyDirty = true;
        W.set.sky = true;
        this.eq = null;
      }
    }
    const pic = (eq && b === eq) || (cube && this.cubed === cube);
    W.set.sky = !!pic;
    if (!pic) {
      W.background = b?.isColor
        ? [...this.back(b), 1]
        : [...this.back({ r: this.clear_[0], g: this.clear_[1], b: this.clear_[2] }), this.clear_[3]];
      if (b && b.isTexture && !eq && !cube) this.note('This kind of background');
    } else W.background = null;
    if (s.backgroundBlurriness !== undefined) W.env.blur = s.backgroundBlurriness;
    W.env.background = s.backgroundIntensity ?? 1;
    const key = [...z, ...h, ...g, box].map(v => v.toFixed(3)).join();
    if (!W.skyImage && key !== this.skyKey) {
      this.skyKey = key;
      const D = W.skyData,
        put = (i, x, y, c2, w = 0) => D.set([x, y, c2, w], i * 4);
      put(0, 0.45, 0.8, 0.5, 1);
      put(1, 1, 1, 0, 0);
      put(2, ...z);
      put(3, ...h);
      put(4, ...g);
      put(5, 0, 0, 0, 0);
      put(6, box * 2, box * 2, box * 2);
      put(7, box, box, box);
      W.skyDirty = true;
    }
  }
}
// a sky picture as the engine wants it
function half(t) {
  const im = t.image,
    w = im.width,
    h = im.height;
  if (!w || (im instanceof HTMLImageElement && !im.complete)) return null;
  const o = new Uint16Array(w * h * 4);
  if (im.data) {
    const d = im.data,
      c = d.length / (w * h),
      hf = d instanceof Uint16Array,
      lin = d instanceof Float32Array;
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const s = ((t.flipY ? h - 1 - y : y) * w + x) * c,
          k = (y * w + x) * 4;
        for (let q = 0; q < 3; q++) o[k + q] = hf ? d[s + q] : T.half(lin ? d[s + q] : T.toLinear(d[s + q] / 255));
        o[k + 3] = 15360;
      }
    return { width: w, height: h, half: o };
  }
  const W = Math.min(2048, w),
    H = Math.round((W * h) / w),
    c = Object.assign(document.createElement('canvas'), { width: W, height: H }),
    g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(im, 0, 0, W, H);
  return bytes(g.getImageData(0, 0, W, H).data, W, H);
}
function bytes(d, w, h) {
  const L = Uint16Array.from({ length: 256 }, (_, i) => T.half(T.toLinear(i / 255))),
    o = new Uint16Array(w * h * 4);
  for (let k = 0; k < o.length; k += 4) {
    o[k] = L[d[k]];
    o[k + 1] = L[d[k + 1]];
    o[k + 2] = L[d[k + 2]];
    o[k + 3] = 15360;
  }
  return { width: w, height: h, half: o };
}
function fromCube(im) {
  // six pictures -> one wide one
  const s = 512,
    c = Object.assign(document.createElement('canvas'), { width: s, height: s }),
    g = c.getContext('2d', { willReadFrequently: true }),
    F = [];
  try {
    for (const i of im) {
      g.drawImage(i.image || i, 0, 0, s, s);
      F.push(g.getImageData(0, 0, s, s).data);
    }
  } catch {
    return null;
  }
  const W = 1536,
    H = 768,
    o = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) {
    const v = ((y + 0.5) / H) * PI,
      sy = Math.sin(v),
      cy = Math.cos(v);
    for (let x = 0; x < W; x++) {
      const u = ((x + 0.5) / W) * 2 * PI - PI,
        d = [-Math.sin(u) * sy, cy, -Math.cos(u) * sy],
        X = -d[0],
        Y = d[1],
        Z = d[2],
        ax = Math.abs(X),
        ay = Math.abs(Y),
        az = Math.abs(Z);
      let f, a, b, m;
      if (ax >= ay && ax >= az) {
        m = ax;
        f = X > 0 ? 0 : 1;
        a = X > 0 ? -Z : Z;
        b = -Y;
      } else if (ay >= az) {
        m = ay;
        f = Y > 0 ? 2 : 3;
        a = X;
        b = Y > 0 ? Z : -Z;
      } else {
        m = az;
        f = Z > 0 ? 4 : 5;
        a = Z > 0 ? X : -X;
        b = -Y;
      }
      const p = Math.min(s - 1, (((a / m) * 0.5 + 0.5) * s) | 0),
        q = Math.min(s - 1, (((b / m) * 0.5 + 0.5) * s) | 0),
        k = (q * s + p) * 4,
        z = (y * W + x) * 4,
        D = F[f];
      o[z] = D[k];
      o[z + 1] = D[k + 1];
      o[z + 2] = D[k + 2];
    }
  }
  return bytes(o, W, H);
}
export { TachyonRenderer as WebGLRenderer };

// Turns the text of a Three.js project into one that uses Tachyon, and says what to look at by hand.
export function convert(code, o = {}) {
  const notes = [],
    from = o.from || './tachyon-three.js';
  let n = 0;
  const out0 = code.replace(/new\s+(?:([A-Za-z_$][\w$]*)\.)?(WebGLRenderer|WebGPURenderer)\s*\(/g, () => {
    n++;
    return 'new TachyonRenderer(';
  });
  if (!n) notes.push({ what: 'No renderer was found', note: 'this file does not make a WebGLRenderer, so nothing was changed' });
  let out = out0;
  if (n && !/tachyon-three/.test(out)) {
    const line = `import { TachyonRenderer } from '${from}';\n`,
      m = /<script[^>]*type=["']module["'][^>]*>\s*\n?/i.exec(out);
    if (m) out = out.slice(0, m.index + m[0].length) + line + out.slice(m.index + m[0].length);
    else if (/^\s*import\s/m.test(out)) out = out.replace(/^(\s*import\s)/m, line + '$1');
    else {
      out = line + out;
      notes.push({ what: 'This is an old-style script', note: 'load it as <script type="module"> so that it can import Tachyon' });
    }
  }
  for (const [re, what, note] of [
    [
      /ShaderMaterial|RawShaderMaterial/,
      'Hand-written shaders',
      'are drawn in a plain colour. Rewrite each one as a Tachyon surface function',
    ],
    [
      /onBeforeCompile/,
      'Changes to built-in shaders (onBeforeCompile)',
      'are left out. A Tachyon surface or shape function does the same job',
    ],
    [
      /EffectComposer|UnrealBloomPass|RenderPass/,
      'Finishing passes (EffectComposer)',
      'are skipped. Use renderer.look({ bloom: .08, ao: .8 })',
    ],
    [
      /WebGLRenderTarget|WebGLCubeRenderTarget|CubeCamera|Reflector|Refractor/,
      'Drawing into textures',
      'is left out. renderer.app.eye(), .mirror() and .water() do this',
    ],
    [/WebXR|\.xr\.|VRButton|ARButton/, 'VR and AR', 'are not carried over'],
    [/wireframe\s*:\s*true/, 'Wireframe materials', 'are drawn solid'],
    [/setScissor/, 'Split screen (setScissor)', 'is left out. renderer.app.eye() gives a second view'],
    [/BatchedMesh/, 'BatchedMesh', 'is not needed: normal meshes are already joined up for you'],
    [/displacementMap/, 'Displacement maps', 'are left out'],
    [/getContext\(|\.getExtension\(/, 'Direct WebGL calls', 'do nothing here'],
    [/KTX2Loader|DDSLoader/, 'Compressed textures', 'are left out: use .webp or .jpg'],
    [/@react-three\/fiber/, 'React Three Fiber', 'takes the renderer as a setting: <Canvas gl={p => new TachyonRenderer(p)}>'],
    [/AnimationMixer/, 'Animation (AnimationMixer)', 'keeps working'],
  ])
    if (re.test(code)) notes.push({ what, note });
  return { code: out, changed: n, notes };
}
