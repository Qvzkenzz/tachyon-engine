// WebGPU renderer. The CPU uploads what changed; the graphics chip moves, animates, culls and draws.
import { SKIN, TEX, MASK, BLEND, DOUBLE, UNLIT, MAPS, WATER, MW } from './world.js';
import {
  FRAME_FLOATS,
  sceneWGSL,
  depthWGSL,
  skyWGSL,
  bakeWGSL,
  NINE,
  postWGSL,
  quadWGSL,
  spriteWGSL,
  particleWGSL,
  lineWGSL,
  cullWGSL,
  hzbWGSL,
  airWGSL,
  blitWGSL,
  splatWGSL,
  FIX,
  POSE,
  MIPS,
  toneOf,
} from './shaders.js';

const VERT = 32,
  INDEX = 16,
  UNI = 64,
  STORE = 128,
  DST = 8,
  SRC = 4,
  IND = 256,
  HDR = 'rgba16float',
  EYES = 4,
  V0 = (EYES + 1) * 1024,
  VF = V0 / 4; // uniforms: a kilobyte per camera, then half a one per view
const PRE = {
    color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' },
    alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' },
  },
  ADD = { color: { srcFactor: 'one', dstFactor: 'one' }, alpha: { srcFactor: 'one', dstFactor: 'one' } },
  LEAN = { color: PRE.color, alpha: { srcFactor: 'zero', dstFactor: 'one-minus-src-alpha' } },
  TIMES = { color: { srcFactor: 'dst', dstFactor: 'zero' }, alpha: { srcFactor: 'zero', dstFactor: 'one' } };
export const roughForMip = k => (1.7 - Math.sqrt(Math.max(2.89 - (2.8 * k) / 5, 0))) / 1.4;

export class GPU {
  static async make(canvas, set) {
    if (!navigator.gpu) return null;
    const ad = await navigator.gpu.requestAdapter({ powerPreference: set.lowPower ? 'low-power' : 'high-performance' }).catch(() => null);
    if (!ad) return null;
    const requiredLimits = {};
    for (const k of ['maxStorageBufferBindingSize', 'maxBufferSize']) if (ad.limits[k]) requiredLimits[k] = ad.limits[k];
    const requiredFeatures = ['rg11b10ufloat-renderable'].filter(f => ad.features.has(f)),
      dev = await ad
        .requestDevice({ requiredLimits, requiredFeatures })
        .catch(() => ad.requestDevice())
        .catch(() => null);
    if (!dev) return null;
    const ctx = canvas.getContext('webgpu');
    return ctx ? new GPU(canvas, dev, ctx, set) : null;
  }
  constructor(canvas, dev, ctx, set) {
    this.kind = 'WebGPU';
    this.small = navigator.maxTouchPoints > 0;
    this.apple = /iP(hone|ad|od)|Macintosh.*Version\/\d+.*Safari/.test(navigator.userAgent);
    this.packs = dev.features.has('rg11b10ufloat-renderable');
    this.late = 0;
    this.fly = 0;
    const nfo = dev.adapterInfo || {};
    this.chip = [nfo.vendor, nfo.architecture, nfo.description].filter(Boolean).join(' ');
    this.canvas = canvas;
    this.dev = dev;
    this.ctx = ctx;
    this.fmt = navigator.gpu.getPreferredCanvasFormat();
    ctx.configure({ device: dev, format: this.fmt, alphaMode: set.transparent ? 'premultiplied' : 'opaque' });
    this.B = {};
    this.bindId = 0;
    this.pipes = new Map();
    this.view = [];
    this.tex = [];
    this.sets = new Map();
    this.stats = { draws: 0 };
    this.lost = false;
    this.lostCall = null;
    dev.lost.then(i => {
      this.lost = true;
      if (i.reason !== 'destroyed') this.lostCall?.(i.message);
    });
    dev.addEventListener?.('uncapturederror', e => {
      if ((this.errs = (this.errs || 0) + 1) < 6) console.error('Tachyon graphics error:', e.error.message);
    });
    const L = (...e) =>
      dev.createBindGroupLayout({
        entries: e.map(([binding, visibility, kind, extra]) => ({
          binding,
          visibility,
          ...(kind === 'u'
            ? { buffer: {} }
            : kind === 'r'
              ? { buffer: { type: 'read-only-storage' } }
              : kind === 'w'
                ? { buffer: { type: 'storage' } }
                : kind === 's'
                  ? { sampler: { type: extra || 'filtering' } }
                  : { texture: { sampleType: 'float', ...extra } }),
        })),
      });
    this.L = L;
    this.g0 = L([0, 3, 'u'], [1, 1, 'u'], [2, 1, 'r'], [3, 1, 'r'], [4, 3, 'r'], [5, 1, 'r']);
    this.g1 = L([0, 2, 's'], ...[1, 2, 3, 4, 5].map(b => [b, 2, 't']));
    this.g2 = L(
      [0, 2, 't', { sampleType: 'depth', viewDimension: '2d-array' }],
      [1, 2, 's', 'comparison'],
      [2, 2, 't', { viewDimension: 'cube' }],
      [3, 2, 'u'],
      [4, 2, 's'],
      [5, 2, 'r'],
      [6, 2, 'r'],
      [7, 2, 't', { viewDimension: '3d' }],
    );
    this.g3 = [false, true].map(multisampled => L([0, 2, 't'], [1, 2, 't', { sampleType: 'depth', multisampled }], [2, 2, 't']));
    const PL = (...g) => dev.createPipelineLayout({ bindGroupLayouts: g });
    this.PL = PL;
    this.mainPL = PL(this.g0, this.g1, this.g2);
    this.depthPL = PL(this.g0, this.g1);
    this.cullL = L([0, 4, 'u'], [1, 4, 'r'], [2, 4, 'r'], [3, 4, 'r'], [4, 4, 'w'], [5, 4, 'w']);
    this.seenL = L([0, 4, 'u'], [1, 4, 'r'], [2, 4, 'r'], [3, 4, 'r'], [4, 4, 'w'], [5, 4, 'w'], [6, 4, 'w'], [8, 4, 'w']);
    this.testL = L(
      [0, 4, 'u'],
      [1, 4, 'r'],
      [2, 4, 'r'],
      [3, 4, 'r'],
      [4, 4, 'w'],
      [5, 4, 'w'],
      [6, 4, 'w'],
      [7, 4, 't', { sampleType: 'unfilterable-float' }],
      [8, 4, 'w'],
    );
    this.fixL = L([0, 4, 'u'], [1, 4, 'w']);
    this.fixLo = Infinity;
    this.fixHi = 0;
    this.poseL = L([0, 4, 'u'], [1, 4, 'r'], [2, 4, 'r'], [3, 4, 'r'], [4, 4, 'w']);
    this.linear = dev.createSampler({ magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear' });
    this.cmp = dev.createSampler({ compare: 'less', magFilter: 'linear', minFilter: 'linear' });
    this.smps = {};
    this.uni = new Float32Array(VF + (9 + EYES) * 128);
    this.B.frame = this.make('frame', this.uni.byteLength, UNI | DST);
    this.B.sky = this.make('sky', 128, UNI | DST);
    this.B.round = this.make('round', 144, UNI | STORE | DST);
    this.cu = { time: this.make('time', 16, UNI | DST) };
    this.fnBuf = new Map();
    this.listBuf = new Map();
    this.quadN = 0;
    this.atlas = null;
    this.spec = dev.createTexture({ size: [128, 128, 6], format: HDR, usage: 20, mipLevelCount: 6 });
    this.irr = dev.createTexture({ size: [16, 16, 6], format: HDR, usage: 21 });
    this.source = dev.createTexture({ size: [256, 256, 6], format: HDR, usage: 20, mipLevelCount: 8 });
    this.shadowTex = null;
    this.layers = 0;
    this.giT = dev.createTexture({ size: [1, 1, 1], dimension: '3d', format: HDR, usage: 6 });
    this.none = dev.createTexture({ size: [1, 1], format: 'rgba8unorm', usage: 6 });
    this.few = new Uint32Array(64);
    this.held_ = 0;
  }
  make(label, size, usage) {
    return this.dev.createBuffer({ label, size: Math.max(16, Math.ceil(size / 4) * 4), usage });
  }
  // Grow-only buffers. A new buffer means the recorded draws are out of date.
  need(name, size, usage, keep) {
    const b = this.B[name];
    if (b && b.size >= size) return false;
    const n = this.make(name, b ? Math.max(size, b.size * 1.5) : size, usage | DST | (keep ? SRC : 0));
    if (b) {
      if (keep) {
        const e = this.dev.createCommandEncoder();
        e.copyBufferToBuffer(b, 0, n, 0, b.size);
        this.dev.queue.submit([e.finish()]);
      }
      b.destroy();
    }
    this.B[name] = n;
    this.bindId++;
    this.lit = null;
    return true;
  }
  bg(layout, ...r) {
    return this.dev.createBindGroup({
      layout,
      entries: r.map(([binding, x]) => ({ binding, resource: x instanceof GPUBuffer ? { buffer: x } : x })),
    });
  }
  module(code, label) {
    return this.dev.createShaderModule({ code, label });
  }

  // ---------- uploads ----------
  sync(W) {
    const q = this.dev.queue,
      B = this.B;
    W.oldMeshes.length = 0;
    for (const id of W.oldTextures) {
      this.tex[id]?.destroy();
      this.tex[id] = null;
      this.sets.clear();
      this.bindId++;
    }
    W.oldTextures.length = 0;
    if (W.newMeshes.length) {
      W.pools.forEach((p, k) => {
        if (!p.v) return;
        this.need('p' + k, p.v * 12, VERT, true);
        this.need('a' + k, p.v * 16, VERT, true);
        this.need('i' + k, p.i * 4, INDEX, true);
        if (k) this.need('s1', p.v * 8, VERT, true);
      });
      for (const m of W.newMeshes) {
        const k = m.pool;
        q.writeBuffer(B['p' + k], m.base * 12, m.p);
        q.writeBuffer(B['a' + k], m.base * 16, m.attr);
        q.writeBuffer(B['i' + k], m.first * 4, m.i);
        if (k) q.writeBuffer(B.s1, m.base * 8, m.skin);
      }
      W.newMeshes.length = 0;
    }
    if (W.newTextures.length) {
      for (const t of W.newTextures) this.texture(t);
      W.newTextures.length = 0;
    }
    if (this.need('mat', W.matData.byteLength, STORE)) {
      W.matLo = 0;
      W.matHi = W.mats.length - 1;
    }
    if (W.matHi >= W.matLo) {
      q.writeBuffer(B.mat, W.matLo * MW * 4, W.matData, W.matLo * MW, (W.matHi - W.matLo + 1) * MW);
      W.matLo = Infinity;
      W.matHi = -1;
    }
    if (this.need('xf', W.cap * 32, STORE)) W.touchRange(0, W.ents - 1);
    W.flushEntities((a, n) => {
      q.writeBuffer(B.xf, a * 32, W.xf, a * 8, n * 8);
      if (a < this.fixLo) this.fixLo = a;
      if (a + n > this.fixHi) this.fixHi = a + n;
    });
    if (this.need('it', W.icap * 32, STORE)) {
      W.itLo = 0;
      W.itHi = W.items - 1;
    }
    if (W.itHi >= W.itLo) {
      q.writeBuffer(B.it, W.itLo * 32, W.it, W.itLo * 8, (W.itHi - W.itLo + 1) * 8);
      W.itLo = Infinity;
      W.itHi = -1;
    }
    if (this.need('clip', Math.max(64, W.clips.byteLength), STORE)) W.clipSent = 0;
    if (W.clipLen > W.clipSent) {
      q.writeBuffer(B.clip, W.clipSent * 4, W.clips, W.clipSent, W.clipLen - W.clipSent);
      W.clipSent = W.clipLen;
    }
    if (this.need('pal', Math.max(1, W.joints) * 48, STORE)) W.animDirty = true;
    if (W.animDirty) this.syncAnims(W);
    for (const [at, data] of W.poses) q.writeBuffer(B.pal, at * 48, data);
    this.need('light', W.lightData.byteLength, STORE);
    this.need('cell', W.cells.byteLength, STORE);
    if (W.lightCount) {
      q.writeBuffer(B.light, 0, W.lightData, 0, W.lightCount * 16);
      if (W.clustered) q.writeBuffer(B.cell, 0, W.cells);
    }
    if (W.layoutDirty) W.layout();
    if (W.gi?.fresh) {
      const G = W.gi,
        [x, y, z] = G.n;
      if (this.giKey !== G.n.join()) {
        this.giKey = G.n.join();
        this.giT.destroy();
        this.giT = this.dev.createTexture({ size: [x, y, z * 6], dimension: '3d', format: HDR, usage: 6 });
        this.lit = null;
        this.bindId++;
      }
      q.writeTexture({ texture: this.giT }, G.half.v, { bytesPerRow: x * 8, rowsPerImage: y }, [x, y, z * 6]);
      G.fresh = false;
    }
  }
  syncAnims(W) {
    const list = W.anims.filter(a => a && !a.cpu);
    let jobs = 0;
    for (const a of list) jobs += a.joints;
    const A = new ArrayBuffer(Math.max(1, list.length) * 64),
      u = new Uint32Array(A),
      f = new Float32Array(A),
      J = new Uint32Array(Math.max(1, jobs) * 2);
    let n = 0;
    list.forEach((a, i) => {
      const k = i * 16,
        c = a.clip,
        o = a.from;
      u[k] = c.at;
      u[k + 1] = c.frames;
      u[k + 2] = a.at;
      u[k + 3] = a.joints;
      f[k + 4] = a.start;
      f[k + 5] = c.fps * a.speed;
      f[k + 6] = a.loop ? 1 : 0;
      f[k + 7] = a.fadeStart;
      if (o) {
        u[k + 8] = o.clip.at;
        u[k + 9] = o.clip.frames;
        f[k + 12] = o.start;
        f[k + 13] = o.clip.fps * o.speed;
        f[k + 14] = o.loop ? 1 : 0;
      }
      f[k + 15] = o ? a.fade : 0;
      for (let j = 0; j < a.joints; j++) {
        J[n++] = i;
        J[n++] = j;
      }
    });
    this.need('anim', A.byteLength, STORE);
    this.need('jobs', J.byteLength, STORE);
    this.dev.queue.writeBuffer(this.B.anim, 0, A);
    this.dev.queue.writeBuffer(this.B.jobs, 0, J);
    this.jobs = jobs;
    W.animDirty = false;
  }
  texture(t) {
    const d = this.dev,
      s = t.source,
      w = t.w,
      h = t.h,
      old = this.tex[t.id];
    if (!s && t.again) return t.again();
    if (!s || !w) return;
    if (old && old.width === w && old.height === h && !s.data) {
      d.queue.copyExternalImageToTexture({ source: s }, { texture: old }, [w, h]);
      if (old.mipLevelCount > 1) this.mips(old, old.format, old.mipLevelCount);
      return;
    }
    const mipLevelCount = t.mips ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1,
      format = t.srgb ? 'rgba8unorm-srgb' : 'rgba8unorm',
      x = d.createTexture({ size: [w, h], format, usage: 22, mipLevelCount });
    if (s.data) d.queue.writeTexture({ texture: x }, s.data, { bytesPerRow: w * 4 }, [w, h]);
    else d.queue.copyExternalImageToTexture({ source: s }, { texture: x }, [w, h]);
    if (mipLevelCount > 1) this.mips(x, format, mipLevelCount);
    old?.destroy();
    this.tex[t.id] = x;
    this.sets.clear();
    this.bindId++;
    if (t.again && s.close) {
      s.close();
      t.source = null;
    }
  }
  mips(tex, format, n, layer = 0, enc) {
    const p = this.cached('mip' + format, () => {
        const m = this.module(MIPS);
        return this.dev.createRenderPipeline({ layout: 'auto', vertex: { module: m }, fragment: { module: m, targets: [{ format }] } });
      }),
      e = enc || this.dev.createCommandEncoder(),
      v = k => tex.createView({ dimension: '2d', baseMipLevel: k, mipLevelCount: 1, baseArrayLayer: layer, arrayLayerCount: 1 });
    for (let k = 1; k < n; k++) {
      const r = e.beginRenderPass({ colorAttachments: [{ view: v(k), loadOp: 'clear', storeOp: 'store' }] });
      r.setPipeline(p);
      r.setBindGroup(0, this.bg(p.getBindGroupLayout(0), [0, v(k - 1)], [1, this.linear]));
      r.draw(3);
      r.end();
    }
    if (!enc) this.dev.queue.submit([e.finish()]);
  }
  cached(k, f) {
    let p = this.pipes.get(k);
    if (!p) this.pipes.set(k, (p = f()));
    return p;
  }
  set(s, W) {
    // the pictures of one material
    let b = this.sets.get(s.id);
    if (b) return b;
    const t = s.list[0],
      k = t.wrap + t.pixel,
      sm = (this.smps[k] ||= this.dev.createSampler({
        addressModeU: t.wrap === 'clamp' ? 'clamp-to-edge' : t.wrap === 'mirror' ? 'mirror-repeat' : 'repeat',
        addressModeV: t.wrap === 'clamp' ? 'clamp-to-edge' : t.wrap === 'mirror' ? 'mirror-repeat' : 'repeat',
        magFilter: t.pixel ? 'nearest' : 'linear',
        minFilter: t.pixel ? 'nearest' : 'linear',
        mipmapFilter: t.pixel ? 'nearest' : 'linear',
        maxAnisotropy: t.pixel ? 1 : 8,
      }));
    b = this.bg(
      this.g1,
      [0, sm],
      ...s.list.map((x, i) => [
        i + 1,
        ((x.eye ? x.eye.gpu?.t : this.tex[x.id]) || this.tex[i === 1 ? W.flat.id : W.white.id]).createView(),
      ]),
    );
    this.sets.set(s.id, b);
    return b;
  }

  // ---------- pipelines ----------
  // what: 0 the picture, 1 shadows, 2 finding out what is hidden, 3 another camera, 4 a mirror, 5 the mask for lines round things
  pipe(W, flags, what = 0, later, half) {
    if (flags >> 8 === 1 && W.wet > 0 && (what === 0 || (what > 2 && what < 5))) {
      const p = this.pipe(W, flags & 255, what, true, half);
      if (p) return p;
    }
    const key = 'mdoxyz'[what] + flags + (half ? 'b' : ''),
      had = this.pipes.get(key);
    if (had !== undefined) return had;
    const h = W.hooks[flags >> 8],
      hooks = h ? { surface: h.surface?.wgsl, shape: h.shape?.wgsl } : {},
      depth = what === 1 || what === 2 || what === 5,
      eye = what === 3 || what === 4,
      lean = this.lean || eye,
      wet = flags & WATER,
      ms = eye ? 4 : this.msaa;
    const D = {
      SKIN: flags & SKIN,
      TEX: flags & TEX,
      MAPS: flags & MAPS,
      MASK: flags & MASK,
      BLEND: flags & BLEND && !wet,
      UNLIT: flags & UNLIT,
      WATER: wet,
      MS: this.msaa > 1,
      SURFACE: h?.surface,
      SHAPE: h?.shape,
      FOG: true,
      DIRECT: !this.post || lean,
      LEAN: (this.post && lean) || eye,
      PACKED: this.packed && !eye,
      FAST: !this.fine,
      GI: this.gi,
      EYE: eye,
      CLIP: what === 4,
      MATTE: h?.matte,
      HALF: half,
    };
    if (h && depth && !h.shape) {
      const p = this.pipe(W, flags & 255, what, false, half);
      this.pipes.set(key, p);
      return p;
    }
    const code = depth
        ? depthWGSL(D, hooks) + (what === 5 ? '\n@fragment fn one() -> @location(0) vec4f { return vec4f(1.0); }' : '')
        : sceneWGSL(D, hooks),
      module = this.module(code, depth ? 'depth' : 'scene'),
      A = (shaderLocation, format, offset = 0) => ({ shaderLocation, format, offset });
    const buffers = [
        { arrayStride: 12, attributes: [A(0, 'float32x3')] },
        { arrayStride: 16, attributes: [A(1, 'snorm16x2'), A(2, 'float32x2', 4), A(3, 'unorm8x4', 12)] },
        flags & SKIN ? { arrayStride: 8, attributes: [A(4, 'uint8x4'), A(5, 'unorm8x4', 4)] } : null,
        { arrayStride: 4, stepMode: 'instance', attributes: [A(6, 'uint32')] },
      ],
      primitive = { cullMode: flags & DOUBLE || what === 5 ? 'none' : 'back' },
      vertex = { module, entryPoint: 'vs', buffers };
    const desc =
      what === 5
        ? {
            layout: this.depthPL,
            vertex,
            fragment: { module, entryPoint: 'one', targets: [{ format: 'r8unorm' }] },
            primitive,
            multisample: { count: 4 },
          }
        : depth
          ? {
              layout: this.depthPL,
              vertex,
              fragment: flags & MASK ? { module, entryPoint: 'fs', targets: [] } : undefined,
              primitive,
              depthStencil:
                what === 2
                  ? { format: 'depth32float', depthWriteEnabled: true, depthCompare: 'greater' }
                  : { format: 'depth32float', depthWriteEnabled: true, depthCompare: 'less', depthBias: 1, depthBiasSlopeScale: 1.6 },
            }
          : {
              layout: wet ? (this.wetPL ||= this.PL(this.g0, this.g1, this.g2, this.g3[+(this.msaa > 1)])) : this.mainPL,
              vertex,
              fragment: {
                module,
                entryPoint: 'fs',
                targets: [
                  {
                    format: eye ? 'rgba8unorm' : this.target,
                    blend: D.BLEND ? (D.LEAN ? LEAN : PRE) : undefined,
                    writeMask: D.LEAN && flags & MASK ? 7 : 15,
                  },
                ],
              },
              primitive,
              depthStencil: { format: 'depth32float', depthWriteEnabled: !D.BLEND, depthCompare: wet ? 'greater-equal' : 'greater' },
              multisample: { count: ms, alphaToCoverageEnabled: !!(flags & MASK) && ms > 1 },
            };
    if (h ? h.matte : !later) {
      const p = this.dev.createRenderPipeline(desc);
      this.pipes.set(key, p);
      return p;
    }
    const cfg = this.cfg;
    this.pipes.set(key, null);
    this.busy = (this.busy || 0) + 1; // your own code is built in the background: until then the thing isn't drawn, and if it fails it gets its plain look
    this.dev
      .createRenderPipelineAsync(desc)
      .then(p => {
        if (cfg === this.cfg) {
          this.pipes.set(key, p);
          this.bindId++;
          W.shadowAge++;
          this.wake?.();
        }
      })
      .catch(async e => {
        if (cfg === this.cfg) {
          this.pipes.set(key, this.pipe(W, flags & 255, what));
          this.bindId++;
          this.wake?.();
        }
        const m = await module.getCompilationInfo?.().catch(() => null),
          x = m?.messages.find(q => q.type === 'error');
        console.error(
          'Tachyon: a custom material could not be built, so it has its plain look.',
          x
            ? x.message +
                '\n' +
                code
                  .split('\n')
                  .slice(Math.max(0, x.lineNum - 1), x.lineNum)
                  .join('\n')
                  .slice(0, 400)
            : e.message,
        );
      })
      .finally(() => {
        this.busy--;
      });
    return null;
  }
  simple(key, code, o) {
    return this.cached(key, () => {
      const module = this.module(code(), key);
      return this.dev.createRenderPipeline({
        layout: 'auto',
        vertex: { module, entryPoint: o.vs || 'vs', buffers: o.buffers || [] },
        fragment: { module, entryPoint: o.fs || 'fs', targets: [{ format: o.format, blend: o.blend }] },
        primitive: { topology: 'triangle-list' },
        depthStencil: o.depth && { format: 'depth32float', depthWriteEnabled: false, depthCompare: o.depth },
        multisample: { count: o.count || 1 },
      });
    });
  }

  // ---------- recorded draws ----------
  prepare(W) {
    // one set of buffers and one recording per view: the camera, each shadow map, then the other cameras
    const d = this.dev,
      q = d.queue,
      B = this.B,
      eyes = W.eyes.filter(e => e.live).slice(0, EYES),
      count = (this.count = W.viewCount + eyes.length);
    this.eyes = eyes;
    if (this.layoutId !== W.layoutId || this.argViews < count) {
      const args = (this.args = new Uint32Array(Math.max(1, W.draws) * 5));
      for (const b of W.order) {
        const m = b.mesh;
        m.lods.forEach((l, i) => args.set([b.half ? 18 : l.count, 0, m.first + l.first, m.base, 0], (b.draw + i) * 5));
      }
      this.need('batch', W.info.byteLength, STORE);
      q.writeBuffer(B.batch, 0, W.info);
      const vn = (this.argViews = Math.max(count, this.argViews || 1)),
        slot = (this.argSlot = Math.ceil(args.byteLength / 256) * 256),
        all = new Uint32Array((slot * (vn + 1)) / 4);
      for (let i = 0; i <= vn; i++) all.set(args, (i * slot) / 4);
      this.need('args0', all.byteLength, SRC);
      this.need('args', all.byteLength, IND | STORE);
      q.writeBuffer(B.args0, 0, all);
      this.layoutId = W.layoutId;
      for (const V of this.view) if (V) V.lay = -1;
      if (this.occ) this.occ.id = -1;
    }
    for (let i = 0; i < count; i++) {
      const e = i < W.viewCount ? null : eyes[i - W.viewCount],
        what = e ? (e.mirror ? 4 : 3) : i ? 1 : 0;
      let V = (this.view[i] ||= {});
      if (V.what !== what) {
        V.id = -1;
        V.what = what;
      }
      V.skip = !e && i > 0 && W.views[i].skip;
      if (V.id === this.bindId && V.lay === W.layoutId) continue;
      const at = V0 + i * 512,
        slot = this.argSlot;
      V.argAt = i * slot;
      if (!V.vis || V.vis.size < W.visSize * 4) {
        V.vis?.destroy();
        V.vis = this.make('vis', Math.max(1, W.visSize) * 4, VERT | STORE);
      }
      V.cull = this.bg(
        this.cullL,
        [0, { buffer: B.frame, offset: at, size: 336 }],
        [1, B.xf],
        [2, B.it],
        [3, B.batch],
        [4, { buffer: B.args, offset: V.argAt, size: this.args.byteLength }],
        [5, V.vis],
      );
      V.data = this.bg(
        this.g0,
        [0, { buffer: B.frame, offset: e ? (i - W.viewCount + 1) * 1024 : 0, size: FRAME_FLOATS * 4 }],
        [1, { buffer: B.frame, offset: at + 256, size: 96 }],
        [2, B.xf],
        [3, B.it],
        [4, B.mat],
        [5, B.pal],
      );
      const n = d.createRenderBundleEncoder(
        what === 1
          ? { colorFormats: [], depthStencilFormat: 'depth32float' }
          : { colorFormats: [what ? 'rgba8unorm' : this.target], depthStencilFormat: 'depth32float', sampleCount: what ? 4 : this.msaa },
      );
      this.scene(n, V, what === 1);
      let p, t, pool;
      for (const b of W.order) {
        if (b.blend) continue;
        const m = b.mesh,
          P = this.pipe(W, b.flags, what, false, b.half);
        if (!P) continue;
        if (P !== p) n.setPipeline((p = P));
        if (b.texset !== t) n.setBindGroup(1, this.set((t = b.texset), W));
        if (m.pool !== pool) this.geometry(n, (pool = m.pool));
        m.lods.forEach((l, k) => {
          n.setVertexBuffer(3, V.vis, (b.first + k * b.cap) * 4, b.cap * 4);
          n.drawIndexedIndirect(B.args, V.argAt + (b.draw + k) * 20);
        });
      }
      V.bundle = n.finish();
      V.id = this.bindId;
      V.lay = W.layoutId;
    }
  }
  // ---------- skipping what is hidden ----------
  // Big scenes only: draw what was visible last time into a small depth picture, then ask it which things are covered. If little is covered, it switches itself off for a while.
  hiding(W, w, h) {
    const S = W.set,
      B = this.B,
      d = this.dev,
      O = (this.occ ||= { id: -1, off: 0, n: 0 });
    if (S.occlusion === false || W.items < (S.occlusionMin ?? 1500) || W.camera.ortho || --O.off > 0) return null;
    if (O.fw !== w || O.fh !== h) {
      const pot = v => 2 ** Math.max(3, Math.min(10, Math.floor(Math.log2(v / 2))));
      O.fw = w;
      O.fh = h;
      O.pw = pot(w);
      O.ph = pot(h);
    }
    const pw = O.pw,
      ph = O.ph;
    if (O.w !== pw || O.h !== ph) {
      O.depth?.destroy();
      O.hzb?.destroy();
      O.w = pw;
      O.h = ph;
      O.id = -1;
      O.depth = d.createTexture({ size: [pw, ph], format: 'depth32float', usage: 20 });
      O.dv = O.depth.createView();
      const n = (O.levels = Math.log2(Math.max(pw, ph)));
      O.hzb = d.createTexture({ size: [pw / 2, ph / 2], format: 'r32float', mipLevelCount: n, usage: 12 });
      O.all = O.hzb.createView();
      const mip = k => O.hzb.createView({ baseMipLevel: k, mipLevelCount: 1 });
      O.steps = [];
      for (let k = 0; k < n; k += 4) {
        const c = Math.min(4, n - k),
          p = this.cached('hzb' + !k + c, () =>
            d.createComputePipeline({ layout: 'auto', compute: { module: this.module(hzbWGSL(!k, c), 'hzb') } }),
          );
        O.steps.push([
          p,
          this.bg(p.getBindGroupLayout(0), [0, k ? mip(k - 1) : O.dv], ...Array.from({ length: c }, (_, j) => [j + 1, mip(k + j)])),
          Math.ceil(Math.max(1, pw >> (k + 1)) / 8),
          Math.ceil(Math.max(1, ph >> (k + 1)) / 8),
        ]);
      }
    }
    this.need('seen', W.icap * 4, STORE);
    if (!B.stat) {
      this.need('stat', 16, STORE | SRC);
      O.back = d.createBuffer({ size: 16, usage: 9 });
    }
    if (O.id !== this.bindId) {
      O.id = this.bindId;
      const slot = this.argSlot,
        at = (O.at = this.argViews * slot),
        u = [0, { buffer: B.frame, offset: V0, size: 336 }],
        base = [
          [1, B.xf],
          [2, B.it],
          [3, B.batch],
        ];
      if (!O.vis || O.vis.size < W.visSize * 4) {
        O.vis?.destroy();
        O.vis = this.make('vis', Math.max(1, W.visSize) * 4, VERT | STORE);
      }
      O.a = this.bg(
        this.seenL,
        u,
        ...base,
        [4, { buffer: B.args, offset: at, size: this.args.byteLength }],
        [5, O.vis],
        [6, B.seen],
        [8, B.stat],
      );
      O.b = this.bg(
        this.testL,
        u,
        ...base,
        [4, { buffer: B.args, offset: 0, size: this.args.byteLength }],
        [5, this.view[0].vis],
        [6, B.seen],
        [7, O.all],
        [8, B.stat],
      );
      const e = d.createRenderBundleEncoder({ colorFormats: [], depthStencilFormat: 'depth32float' });
      e.setBindGroup(0, this.view[0].data);
      let p, t, pool;
      for (const b of W.order) {
        if (b.blend || b.flags & MASK || W.hooks[b.flags >> 8]?.shape) continue;
        const m = b.mesh,
          P = this.pipe(W, b.flags & 255, 2, false, b.half);
        if (P !== p) e.setPipeline((p = P));
        if (b.texset !== t) e.setBindGroup(1, this.set((t = b.texset), W));
        if (m.pool !== pool) this.geometry(e, (pool = m.pool));
        m.lods.forEach((l, k) => {
          e.setVertexBuffer(3, O.vis, (b.first + k * b.cap) * 4, b.cap * 4);
          e.drawIndexedIndirect(B.args, at + (b.draw + k) * 20);
        });
      }
      O.bundle = e.finish();
    }
    const U = this.uni;
    U[VF + 80] = W.camera.near;
    U[VF + 81] = pw / 2;
    U[VF + 82] = ph / 2;
    U[VF + 83] = O.levels;
    return O;
  }
  // Is it worth it? Compare what was skipped with the extra drawing it took. If it doesn't pay, stop and try again later, waiting longer each time.
  // The first two frames don't count, because nothing has been seen yet.
  gain(O, enc) {
    if (++O.n === 3) this.dev.queue.writeBuffer(this.B.stat, 0, new Uint32Array(4));
    if (O.busy || (O.n !== 6 && O.n % 40)) return null;
    O.busy = true;
    enc.copyBufferToBuffer(this.B.stat, 0, O.back, 0, 16);
    return () =>
      O.back
        .mapAsync(1)
        .then(() => {
          const [all, gone, first] = new Uint32Array(O.back.getMappedRange());
          O.back.unmap();
          this.dev.queue.writeBuffer(this.B.stat, 0, new Uint32Array(4));
          O.busy = false;
          if (!all) return;
          O.saved = (gone - first * 0.55) / all;
          if (O.saved < 0.1) {
            O.wait = Math.min((O.wait || 60) * 2, 1200);
            O.off = O.wait;
            O.n = 0;
          } else O.wait = 60;
        })
        .catch(() => {
          O.busy = false;
        });
  }
  scene(e, V, depth) {
    e.setBindGroup(0, V.data);
    if (!depth)
      e.setBindGroup(
        2,
        (this.lit ||= this.bg(
          this.g2,
          [0, this.shadowTex.createView({ dimension: '2d-array' })],
          [1, this.cmp],
          [2, this.spec.createView({ dimension: 'cube' })],
          [3, this.B.round],
          [4, this.linear],
          [5, this.B.light],
          [6, this.B.cell],
          [7, this.giT.createView()],
        )),
      );
  }
  geometry(e, k) {
    const B = this.B;
    e.setVertexBuffer(0, B['p' + k]);
    e.setVertexBuffer(1, B['a' + k]);
    if (k) e.setVertexBuffer(2, B.s1);
    e.setIndexBuffer(B['i' + k], 'uint32');
  }
  shadowMaps(W) {
    const S = W.set,
      on = Math.max(W.layers, 1),
      size = S.shadows ? S.shadowSize : 1;
    if (this.shadowTex && this.shadowSize === size && this.layers >= on) return false;
    this.shadowTex?.destroy();
    this.layers = Math.max(on, S.shadows ? S.cascades : 1);
    this.shadowSize = size;
    this.shadowTex = this.dev.createTexture({ size: [size, size, this.layers], format: 'depth32float', usage: 20 });
    this.shadowV = Array.from({ length: this.layers }, (_, i) =>
      this.shadowTex.createView({ dimension: '2d', baseArrayLayer: i, arrayLayerCount: 1 }),
    );
    this.lit = null;
    this.bindId++;
    W.shadowAge++;
    return true;
  }
  size(w, h, W) {
    const key = [w, h, this.ao, this.airy, this.wet, this.mode].join();
    if (this.sized === key) return;
    this.sized = key;
    const d = this.dev;
    this.tx?.forEach(t => t.destroy());
    this.tx = [];
    this.held_ = 0;
    const T = (size, format, usage = 20, sampleCount = 1, mipLevelCount = 1) => {
      const t = d.createTexture({ size, format, usage, sampleCount, mipLevelCount });
      this.tx.push(t);
      this.held_ += size[0] * size[1] * sampleCount * ({ [HDR]: 8, r8unorm: 1 }[format] || 4) * (mipLevelCount > 1 ? 1.33 : 1);
      return t;
    };
    const read = this.ao || this.airy || this.wet;
    this.depthT = T([w, h], 'depth32float', (read ? 20 : 16) | (this.wet ? 1 : 0), this.msaa);
    this.depthV = this.depthT.createView();
    this.depthR = read ? this.depthT.createView({ aspect: 'depth-only' }) : null;
    this.msV = this.msaa > 1 ? T([w, h], this.target, 16, this.msaa).createView() : null;
    this.postBG = {};
    this.wetBG = new Map();
    this.seeT = this.maskV = null;
    if (this.wet) {
      this.seeT = T([w, h], this.target, 6);
      this.deepT = T([w, h], 'depth32float', 22, this.msaa);
    }
    if (!this.post) return;
    this.hdrT = T([w, h], this.target, 21);
    this.hdrV = this.hdrT.createView();
    const bw = Math.max(1, w >> 1),
      bh = Math.max(1, h >> 1),
      n = (this.levels = Math.max(1, Math.min(6, Math.floor(Math.log2(Math.min(bw, bh))) - 1))),
      G = (this.glowF = this.packs ? 'rg11b10ufloat' : HDR),
      b = T([bw, bh], G, 20, 1, n);
    this.bloomV = Array.from({ length: n }, (_, k) => b.createView({ baseMipLevel: k, mipLevelCount: 1 }));
    this.midV = T([w, h], 'rgba8unorm').createView();
    if (this.ao) {
      this.aoV = [0, 1].map(() => T([bw, bh], 'r8unorm').createView());
      this.aoSize = [bw, bh];
    }
    if (this.airy) this.airV = [0, 1].map(() => T([Math.max(1, w >> 2), Math.max(1, h >> 2)], HDR).createView());
    this.full_ = [w, h];
  }

  // ---------- light from the sky ----------
  bake(W) {
    const d = this.dev,
      p = this.cached('bake', () => {
        const m = this.module(bakeWGSL()),
          L = this.L([0, 2, 'u'], [1, 2, 'u'], [2, 2, 't', { viewDimension: 'cube' }], [3, 2, 's'], [4, 2, 't']);
        this.bakeL = L;
        return d.createRenderPipeline({ layout: this.PL(L), vertex: { module: m }, fragment: { module: m, targets: [{ format: HDR }] } });
      }),
      e = d.createCommandEncoder(),
      K = (6 * 256 * 256) / (4 * Math.PI);
    if (!this.dot) {
      this.dot = d.createTexture({ size: [1, 1, 6], format: HDR, usage: 20 });
      this.dotV = this.dot.createView({ dimension: 'cube' });
    }
    const img = W.skyImage;
    let flat = this.tex[W.white.id];
    if (img) {
      if (this.skyFor !== img) {
        this.skyTex?.destroy();
        this.skyTex = d.createTexture({ size: [img.width, img.height], format: HDR, usage: 22 });
        if (img.half) d.queue.writeTexture({ texture: this.skyTex }, img.half, { bytesPerRow: img.width * 8 }, [img.width, img.height]);
        else d.queue.copyExternalImageToTexture({ source: img }, { texture: this.skyTex }, [img.width, img.height]);
        this.skyFor = img;
      }
      flat = this.skyTex;
    }
    const jobs = [];
    for (let f = 0; f < 6; f++) jobs.push([this.source, 0, [f, 0, 0, img ? 1 : 0], this.dotV]);
    for (let k = 1; k < 8; k++) for (let f = 0; f < 6; f++) jobs.push([this.source, k, [f, 0, 2 / (256 >> (k - 1)), 4], k - 1]);
    for (let k = 0; k < 6; k++) for (let f = 0; f < 6; f++) jobs.push([this.spec, k, [f, Math.max(roughForMip(k), 0.03), K, 2], 'all']);
    for (let f = 0; f < 6; f++) jobs.push([this.irr, 0, [f, 0, K, 3], 'all']);
    const U = new Float32Array(jobs.length * 64);
    jobs.forEach((j, i) => U.set(j[2], i * 64));
    this.bakeU ||= this.make('bake', U.byteLength, UNI | DST);
    d.queue.writeBuffer(this.bakeU, 0, U);
    d.queue.writeBuffer(this.B.sky, 0, W.skyData);
    const all = this.source.createView({ dimension: 'cube' });
    jobs.forEach(([t, mip, b, s], i) => {
      const src =
          s === 'all' ? all : typeof s === 'number' ? this.source.createView({ dimension: 'cube', baseMipLevel: s, mipLevelCount: 1 }) : s,
        r = e.beginRenderPass({
          colorAttachments: [
            {
              view: t.createView({ dimension: '2d', baseMipLevel: mip, mipLevelCount: 1, baseArrayLayer: b[0], arrayLayerCount: 1 }),
              loadOp: 'clear',
              storeOp: 'store',
            },
          ],
        });
      r.setPipeline(p);
      r.setBindGroup(
        0,
        d.createBindGroup({
          layout: this.bakeL,
          entries: [
            { binding: 0, resource: { buffer: this.bakeU, offset: i * 256, size: 16 } },
            { binding: 1, resource: { buffer: this.B.sky } },
            { binding: 2, resource: src },
            { binding: 3, resource: this.linear },
            { binding: 4, resource: flat.createView() },
          ],
        }),
      );
      r.draw(3);
      r.end();
    });
    const q = this.cached('nine', () => d.createComputePipeline({ layout: 'auto', compute: { module: this.module(NINE(), 'nine') } })),
      c = e.beginComputePass();
    c.setPipeline(q);
    c.setBindGroup(
      0,
      this.bg(q.getBindGroupLayout(0), [0, this.irr.createView({ dimension: 'cube' })], [1, this.linear], [2, this.B.round]),
    );
    c.dispatchWorkgroups(1);
    c.end();
    d.queue.submit([e.finish()]);
    W.skyDirty = false;
    this.skyBG = null;
    this.domeAt = -1;
    W.skySeen = null;
  }
  // The colour of the sky from six sides, read back once, for the light that bounces (see light.js)
  skyColors(done) {
    const d = this.dev,
      b = d.createBuffer({ size: 256 * 16 * 6, usage: 9 }),
      e = d.createCommandEncoder();
    e.copyTextureToBuffer({ texture: this.irr }, { buffer: b, bytesPerRow: 256, rowsPerImage: 16 }, [16, 16, 6]);
    d.queue.submit([e.finish()]);
    b.mapAsync(1)
      .then(() => {
        const u = new Uint16Array(b.getMappedRange()),
          f = h => {
            const x = (h >> 10) & 31,
              m = h & 1023;
            return (h & 32768 ? -1 : 1) * (x ? 2 ** (x - 15) * (1 + m / 1024) : m * 2 ** -24);
          },
          o = new Float32Array(18);
        for (let k = 0; k < 6; k++) for (let c = 0; c < 3; c++) o[k * 3 + c] = f(u[(k * 16 + 8) * 128 + 8 * 4 + c]);
        b.unmap();
        b.destroy();
        done(o);
      })
      .catch(() => {});
  }
  // The clouds: a picture of the whole sky dome. One small tile of it is painted again with every picture, so they drift and change for free.
  clouds(W, enc) {
    const d = this.dev,
      n = 1024;
    if (!this.dome) {
      this.dome = d.createTexture({ size: [n, n], format: 'rgba8unorm', usage: 20 });
      this.domeV = this.dome.createView();
      this.domeAt = -1;
      this.skyBG = null;
    }
    if (!(W.skyData[20] > 0) || W.skyImage) return;
    const all = this.domeAt < 0,
      k = all ? 0 : this.domeAt,
      t = n / 8;
    if (!all && !W.skyData[22]) return;
    this.domeAt = (k + 1) % 64;
    const p = this.cached('dome', () => {
      const m = this.module(bakeWGSL());
      return d.createRenderPipeline({
        layout: this.PL(this.bakeL),
        vertex: { module: m },
        fragment: { module: m, targets: [{ format: 'rgba8unorm' }] },
      });
    });
    this.domeU ||= this.make('dome', 16, UNI | DST);
    d.queue.writeBuffer(this.domeU, 0, new Float32Array([0, W.time, 0, 5]));
    this.domeBG ||= this.bg(this.bakeL, [0, this.domeU], [1, this.B.sky], [2, this.dotV], [3, this.linear], [4, this.none.createView()]);
    const r = enc.beginRenderPass({ colorAttachments: [{ view: this.domeV, loadOp: all ? 'clear' : 'load', storeOp: 'store' }] });
    r.setPipeline(p);
    r.setBindGroup(0, this.domeBG);
    if (!all) r.setScissorRect((k & 7) * t, (k >> 3) * t, t, t);
    r.draw(3);
    r.end();
  }

  // ---------- a frame ----------
  frame(W, w, h) {
    if (this.lost) return;
    const d = this.dev,
      q = d.queue,
      S = W.set,
      L = W.look,
      three = W.items > 0 || W.force3D,
      flat = W.camera.ortho;
    this.post = !!S.post;
    this.msaa = S.msaa > 1 ? 4 : 1;
    this.lean = this.post && S.hdr === false;
    this.packed = this.post && !this.lean && this.packs;
    this.ao = this.post && !!S.ao && L.ao > 0 && !flat;
    this.airy = this.post && !!W.air && !flat;
    this.fine = S.softShadows !== false;
    this.gi = !!W.gi;
    const mode = [this.post, this.lean, this.msaa, this.fine, this.gi].join();
    if (this.wasWet !== W.wet > 0) {
      this.wasWet = W.wet > 0;
      this.bindId++;
    }
    if (mode !== this.mode) {
      this.mode = this.cfg = mode;
      this.target = !this.post ? this.fmt : this.lean ? 'rgba8unorm' : this.packed ? 'rg11b10ufloat' : HDR;
      this.pipes.clear();
      this.sized = '';
      this.bindId++;
      this.skyBG = this.partBG = this.lineBG = null;
      this.splatBG = null;
    }
    // Safari remembers something about every view it draws into, for ever, so there the views are made anew now and then (WebKit bug 329399)
    if (this.apple && three && W.tick && W.tick % 1800 === 0) {
      this.sized = '';
      this.shadowSize = 0;
    }
    const k = this.post ? S.scale || 1 : 1,
      rw = Math.max(2, Math.round(w * k)),
      rh = Math.max(2, Math.round(h * k));
    let occ = null,
      peek = null;
    const screen = this.ctx.getCurrentTexture().createView();
    for (const f of W.fns) if (f.on && !f.wgsl) f.run(W);
    if (three) {
      W.setup(rw, rh, false);
      if (W.sortBlend().length) {
        let n = 0;
        for (const r of W.blendRuns) n += r.n;
        this.need('blend', n * 4, VERT);
        q.writeBuffer(this.B.blend, 0, W.blendIds, 0, n);
      }
      this.wet = W.blendRuns.some(r => r.b.flags & WATER);
      if (this.shadowMaps(W)) W.setup(rw, rh, false);
      this.sync(W);
      if (W.skyDirty) this.bake(W);
      this.size(rw, rh, W);
      this.prepare(W);
      occ = this.hiding(W, rw, rh);
      const U = this.uni;
      U.set(W.frame, 0);
      this.eyes.forEach((e, i) => U.set(e.frame, (i + 1) * 256));
      for (let i = 0; i < this.count; i++) {
        const v = i < W.viewCount ? W.views[i] : this.eyes[i - W.viewCount].view;
        U.set(v.data, VF + i * 128);
        U.set(v.vp, VF + i * 128 + 64);
        U.set(v.eye, VF + i * 128 + 84);
      }
      q.writeBuffer(this.B.frame, 0, U, 0, VF + this.count * 128);
    } else {
      this.count = 0;
      if (W.newTextures.length) {
        for (const t of W.newTextures) this.texture(t);
        W.newTextures.length = 0;
      }
    }
    this.lists(W, w, h);
    {
      let n = Math.max(W.partMax, W.lineCount);
      for (const l of W.lists) if (l.n > n) n = l.n;
      this.quads(n);
    }
    const enc = d.createCommandEncoder();
    this.compute(enc, W, three, occ);
    if (occ) peek = this.gain(occ, enc);
    if (three) {
      if (S.sky || W.force3D) this.clouds(W, enc);
      for (let i = 1; i < W.viewCount; i++) {
        if (this.view[i].skip) continue;
        const r = enc.beginRenderPass({
          colorAttachments: [],
          depthStencilAttachment: { view: this.shadowV[W.views[i].layer], depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'store' },
        });
        r.executeBundles([this.view[i].bundle]);
        r.end();
      }
      this.eyes.forEach((e, i) => this.eye(enc, W, e, this.view[W.viewCount + i], i + 1));
      const out = this.post ? this.hdrV : screen,
        c0 = W.background || W.fog.color,
        c = this.lean ? shown(W, c0) : c0,
        read = this.depthR,
        more = this.wet;
      const pass = first =>
        enc.beginRenderPass({
          colorAttachments: [
            {
              view: this.msV || out,
              resolveTarget: this.msV ? out : undefined,
              clearValue: [c[0], c[1], c[2], this.lean ? 0 : (c0[3] ?? 1)],
              loadOp: first ? 'clear' : 'load',
              storeOp: this.msV && !(first && more) ? 'discard' : 'store',
            },
          ],
          depthStencilAttachment: {
            view: this.depthV,
            depthClearValue: 0,
            depthLoadOp: first ? 'clear' : 'load',
            depthStoreOp: read || (first && more) ? 'store' : 'discard',
          },
        });
      let p = pass(true);
      p.executeBundles([this.view[0].bundle]);
      if (W.held.size) {
        const [l, n] = listOf(W, W.held, this);
        this.need('few', Math.max(256, n * 4), VERT);
        q.writeBuffer(this.B.few, 0, this.few, 0, n);
        p.setViewport(0, 0, rw, rh, 0.97, 1);
        this.runs(p, W, l, this.B.few, 0, this.view[0]);
        p.setViewport(0, 0, rw, rh, 0, 1);
      }
      this.sky(p, W, 0);
      if (this.wet) {
        p.end();
        if (this.post) enc.copyTextureToTexture({ texture: this.hdrT }, { texture: this.seeT }, [rw, rh]);
        enc.copyTextureToTexture({ texture: this.depthT }, { texture: this.deepT }, [rw, rh]);
        p = pass(false);
      }
      this.extras(p, W, 0, this.view[0], W.blendRuns);
      p.end();
      if (this.post) this.finish(enc, W, screen, w, h, rw, rh);
      this.shows(enc, W, screen, w, h);
    }
    if (W.lists.length || !three) this.overlay(enc, W, screen, !three);
    q.submit([enc.finish()]);
    peek?.();
  }
  compute(enc, W, three, occ) {
    const d = this.dev,
      B = this.B,
      fns = (this._fns ||= []);
    fns.length = 0;
    for (const f of W.fns) if (f.on && f.wgsl) fns.push(f);
    if (!three && !fns.length) return;
    if (three) enc.copyBufferToBuffer(B.args0, 0, B.args, 0, this.argSlot * (occ ? this.argViews + 1 : this.count));
    for (const f of fns) this.fnData(enc, W, f);
    let c = enc.beginComputePass();
    if (three && this.fixHi > this.fixLo) {
      B.fix ||= this.make('fix', 16, UNI | DST);
      d.queue.writeBuffer(B.fix, 0, new Uint32Array([this.fixLo, this.fixHi - this.fixLo, 0, 0]));
      if (this.fixFor !== this.bindId) {
        this.fixBG = this.bg(this.fixL, [0, B.fix], [1, B.xf]);
        this.fixFor = this.bindId;
      }
      c.setPipeline(
        this.cached('fix', () => d.createComputePipeline({ layout: this.PL(this.fixL), compute: { module: this.module(FIX, 'fix') } })),
      );
      c.setBindGroup(0, this.fixBG);
      c.dispatchWorkgroups(Math.ceil((this.fixHi - this.fixLo) / 64));
      this.fixLo = Infinity;
      this.fixHi = 0;
    }
    for (const f of fns) {
      const b = this.fnBuf.get(f);
      c.setPipeline(b.pipe);
      c.setBindGroup(0, b.bg);
      c.dispatchWorkgroups(Math.ceil(f.n / 64));
    }
    if (three) {
      if (this.jobs) {
        const p = this.cached('pose', () =>
          d.createComputePipeline({ layout: this.PL(this.poseL), compute: { module: this.module(POSE, 'pose') } }),
        );
        d.queue.writeBuffer(this.cu.time, 0, new Float32Array([W.time, this.jobs, 0, 0]));
        if (this.poseFor !== this.bindId) {
          this.poseBG = this.bg(this.poseL, [0, this.cu.time], [1, B.anim], [2, B.clip], [3, B.jobs], [4, B.pal]);
          this.poseFor = this.bindId;
        }
        c.setPipeline(p);
        c.setBindGroup(0, this.poseBG);
        c.dispatchWorkgroups(Math.ceil(this.jobs / 64));
      }
      const cull = (kind, layout) =>
          this.cached('cull' + kind, () =>
            d.createComputePipeline({ layout: this.PL(layout), compute: { module: this.module(cullWGSL(kind), 'cull' + kind) } }),
          ),
        n = Math.ceil(W.items / 64);
      if (n) {
        if (this.count > 1 || !occ) c.setPipeline(cull('', this.cullL));
        for (let i = occ ? 1 : 0; i < this.count; i++) {
          if (this.view[i].skip) continue;
          c.setBindGroup(0, this.view[i].cull);
          c.dispatchWorkgroups(n);
        }
        if (occ) {
          c.setPipeline(cull('A', this.seenL));
          c.setBindGroup(0, occ.a);
          c.dispatchWorkgroups(n);
          c.end();
          const r = enc.beginRenderPass({
            colorAttachments: [],
            depthStencilAttachment: { view: occ.dv, depthClearValue: 0, depthLoadOp: 'clear', depthStoreOp: 'store' },
          });
          r.executeBundles([occ.bundle]);
          r.end();
          c = enc.beginComputePass();
          for (const [p, bg, x, y] of occ.steps) {
            c.setPipeline(p);
            c.setBindGroup(0, bg);
            c.dispatchWorkgroups(x, y);
          }
          c.setPipeline(cull('B', this.testL));
          c.setBindGroup(0, occ.b);
          c.dispatchWorkgroups(n);
        }
      }
    }
    c.end();
  }
  // another camera's picture (see World.look2)
  eye(enc, W, e, V, slot) {
    let G = e.gpu;
    if (!G || G.w !== e.w || G.h !== e.h || G.dev !== this.dev) {
      this.forgetEye(e);
      const T = (format, usage, sampleCount) => this.dev.createTexture({ size: [e.w, e.h], format, usage, sampleCount });
      G = e.gpu = { w: e.w, h: e.h, dev: this.dev, t: T('rgba8unorm', 20, 1), ms: T('rgba8unorm', 16, 4), z: T('depth32float', 16, 4) };
      G.v = G.t.createView();
      G.mv = G.ms.createView();
      G.zv = G.z.createView();
      this.sets.clear();
      this.bindId++;
      this.wetBG?.clear();
    }
    const c = shown(W, W.background || W.fog.color),
      p = enc.beginRenderPass({
        colorAttachments: [{ view: G.mv, resolveTarget: G.v, clearValue: [c[0], c[1], c[2], 1], loadOp: 'clear', storeOp: 'discard' }],
        depthStencilAttachment: { view: G.zv, depthClearValue: 0, depthLoadOp: 'clear', depthStoreOp: 'discard' },
      });
    p.executeBundles([V.bundle]);
    this.sky(p, W, slot);
    this.extras(p, W, slot, V, W.blendRuns, e.mirror ? 4 : 3);
    p.end();
  }
  runs(p, W, list, ids, what, V) {
    this.scene(p, V, false);
    let P, t, pool;
    p.setVertexBuffer(3, ids);
    for (const r of list) {
      const b = r.b,
        m = b.mesh,
        q = this.pipe(W, b.flags, what);
      if (!q) continue;
      if (q !== P) p.setPipeline((P = q));
      if (b.texset !== t) p.setBindGroup(1, this.set((t = b.texset), W));
      if (m.pool !== pool) this.geometry(p, (pool = m.pool));
      p.drawIndexed(m.lods[0].count, r.n, m.first + m.lods[0].first, m.base, r.first);
    }
  }
  // Movement functions that run on the chip (see fn.js)
  fnData(enc, W, f) {
    const d = this.dev,
      list = f.list,
      xf = list ? this.listBuf.get(list).a : this.B.xf,
      size = list ? 16 : 32;
    let b = this.fnBuf.get(f);
    if (!b) {
      this.fnBuf.set(f, (b = { u: this.make('fn', 128, UNI | DST), data: new Float32Array(32) }));
      b.ints = new Uint32Array(b.data.buffer);
    }
    if (f.fresh) {
      b.home?.destroy();
      b.state?.destroy();
      b.home = this.make('home', f.n * size, STORE | DST);
      d.queue.writeBuffer(b.home, 0, list ? list.xf : W.xf, (f.base * size) / 4, (f.n * size) / 4);
      b.state = this.make('state', Math.max(1, f.stride * f.n) * 4, STORE | DST);
      if (f.stride) d.queue.writeBuffer(b.state, 0, f.state);
      b.key = null;
      f.fresh = false;
    }
    const key = this.bindId + ':' + f.wgsl.length + f.rev;
    if (b.key !== key || b.xf !== xf) {
      const e = [
        [0, 'u'],
        [1, 'w'],
        [2, 'r'],
        [3, 'w'],
      ];
      if (f.tint) e.push([4, 'w']);
      const Lk = 'fnL' + (f.tint ? 1 : 0),
        lay = (this[Lk] ||= this.L(...e.map(([a, k]) => [a, 4, k])));
      b.pipe = this.cached('fn' + f.wgsl, () =>
        d.createComputePipeline({ layout: this.PL(lay), compute: { module: this.module(f.wgsl, 'your update function') } }),
      );
      b.bg = this.bg(
        lay,
        [0, b.u],
        [1, xf],
        [2, b.home],
        [3, b.state],
        ...(f.tint ? [[4, list ? this.listBuf.get(list).b : this.B.it]] : []),
      );
      b.key = key;
      b.xf = xf;
    }
    b.data[0] = W.time;
    b.data[1] = W.dt || 0;
    b.data[2] = f.frame = (f.frame || 0) + 1;
    b.data[3] = f.itemBase || 0;
    b.ints[4] = f.n;
    b.ints[5] = f.base;
    b.data.set(f.values, 8);
    d.queue.writeBuffer(b.u, 0, b.data);
  }
  sky(p, W, slot) {
    if (!W.set.sky) return;
    const lean = this.lean || slot,
      B = this.B,
      P = this.simple('sky' + (slot ? 'e' : ''), () => skyWGSL({ DIRECT: !this.post || lean, LEAN: lean, PACKED: this.packed && !slot }), {
        format: slot ? 'rgba8unorm' : this.target,
        count: slot ? 4 : this.msaa,
        depth: 'greater-equal',
      });
    if (!this.dome) return;
    this.skyBG ||= [];
    const g = (this.skyBG[slot] ||= this.bg(
      P.getBindGroupLayout(0),
      [0, { buffer: B.frame, offset: slot * 1024, size: FRAME_FLOATS * 4 }],
      [1, B.sky],
      [2, this.source.createView({ dimension: 'cube' })],
      [3, this.linear],
      [4, this.domeV],
    ));
    p.setPipeline(P);
    p.setBindGroup(0, g);
    p.draw(3);
  }
  // see-through things, water, splats, particles, lines: whatever can't be recorded ahead
  extras(p, W, slot, V, runs, what = 0) {
    const d = this.dev,
      B = this.B,
      lean = this.lean || slot,
      D = { DIRECT: !this.post || lean, LEAN: lean },
      tag = slot ? 'e' : '',
      o = { format: slot ? 'rgba8unorm' : this.target, count: slot ? 4 : this.msaa, blend: lean ? LEAN : PRE },
      F = { buffer: B.frame, offset: slot * 1024, size: FRAME_FLOATS * 4 };
    if (runs.length) {
      this.scene(p, V, false);
      let P, t, pool;
      p.setVertexBuffer(3, B.blend);
      for (const r of runs) {
        const b = r.b,
          m = b.mesh,
          wet = b.flags & WATER;
        if (wet && slot) continue;
        const q = this.pipe(W, b.flags, what);
        if (!q) continue;
        if (q !== P) p.setPipeline((P = q));
        if (b.texset !== t) p.setBindGroup(1, this.set((t = b.texset), W));
        if (wet) {
          const e = W.itemMat[W.blendIds[r.first]]?.eye,
            key = e?.id || 0;
          let g = this.wetBG.get(key);
          if (!g)
            this.wetBG.set(
              key,
              (g = this.bg(
                this.g3[+(this.msaa > 1)],
                [0, this.seeT.createView()],
                [1, this.deepT.createView({ aspect: 'depth-only' })],
                [2, (e?.gpu?.t || this.none).createView()],
              )),
            );
          p.setBindGroup(3, g);
        }
        if (m.pool !== pool) this.geometry(p, (pool = m.pool));
        p.drawIndexed(m.lods[0].count, r.n, m.first + m.lods[0].first, m.base, r.first);
      }
    }
    for (const s of W.splats) if (s.on && s.n) this.splats(p, W, s, D, o, F, slot);
    if (W.partEnd > W.time) {
      if (this.need('parts', W.parts.byteLength, STORE)) {
        W.partLo = 0;
        W.partHi = W.partMax - 1;
        this.partBG = null;
      }
      if (W.partHi >= W.partLo) {
        d.queue.writeBuffer(B.parts, W.partLo * 64, W.parts, W.partLo * 16, (W.partHi - W.partLo + 1) * 16);
        W.partLo = Infinity;
        W.partHi = -1;
      }
      const P = this.simple('part' + tag, () => particleWGSL(D), { ...o, depth: 'greater-equal' }),
        g = ((this.partBG ||= [])[slot] ||= this.bg(P.getBindGroupLayout(0), [0, F], [1, B.parts]));
      p.setPipeline(P);
      p.setBindGroup(0, g);
      p.setIndexBuffer(this.quads(W.partMax), 'uint32');
      p.drawIndexed(W.partMax * 6);
    }
    if (W.lineCount && !slot) {
      if (this.need('lines', W.lines.byteLength, STORE)) this.lineBG = null;
      d.queue.writeBuffer(B.lines, 0, W.lines, 0, W.lineCount * 8);
      const P = this.simple('line' + W.linesOnTop, () => lineWGSL(D), { ...o, depth: W.linesOnTop ? 'always' : 'greater-equal' });
      this.lineBG = this.bg(P.getBindGroupLayout(0), [0, F], [1, B.lines]);
      p.setPipeline(P);
      p.setBindGroup(0, this.lineBG);
      p.setIndexBuffer(this.quads(W.lineCount), 'uint32');
      p.drawIndexed(W.lineCount * 6);
    }
  }
  splats(p, W, s, D, o, F, slot) {
    const d = this.dev;
    let G = s.gpu;
    if (!G || G.dev !== d) {
      G = s.gpu = {
        dev: d,
        a: this.make('splats', s.data.byteLength, STORE | DST),
        o: this.make('order', s.n * 4, VERT | DST),
        m: this.make('place', 64, UNI | DST),
        i: this.make('corners', 12, INDEX | DST),
        at: -1,
        bg: [],
      };
      d.queue.writeBuffer(G.a, 0, s.data);
      d.queue.writeBuffer(G.i, 0, new Uint16Array([0, 1, 2, 2, 1, 3]));
    }
    if (G.at !== s.sorted) {
      G.at = s.sorted;
      d.queue.writeBuffer(G.o, 0, s.order, 0, s.show);
    }
    d.queue.writeBuffer(G.m, 0, s.matrix);
    const P = this.simple('splat' + (slot ? 'e' : ''), () => splatWGSL(D), {
        ...o,
        depth: 'greater-equal',
        buffers: [{ arrayStride: 4, stepMode: 'instance', attributes: [{ shaderLocation: 0, offset: 0, format: 'uint32' }] }],
      }),
      g = (G.bg[slot + this.mode] ||= this.bg(P.getBindGroupLayout(0), [0, F], [1, G.m], [2, G.a]));
    p.setPipeline(P);
    p.setBindGroup(0, g);
    p.setVertexBuffer(0, G.o);
    p.setIndexBuffer(G.i, 'uint16');
    p.drawIndexed(6, s.show);
  }
  quads(n) {
    if (n > this.quadN) {
      this.quadN = Math.max(n, this.quadN * 2, 1024);
      this.B.quad?.destroy();
      const I = new Uint32Array(this.quadN * 6);
      for (let i = 0, k = 0, v = 0; i < this.quadN; i++, v += 4) {
        I[k++] = v;
        I[k++] = v + 1;
        I[k++] = v + 2;
        I[k++] = v + 2;
        I[k++] = v + 1;
        I[k++] = v + 3;
      }
      this.B.quad = this.make('quad', I.byteLength, INDEX | DST);
      this.dev.queue.writeBuffer(this.B.quad, 0, I);
      for (const b of this.listBuf.values()) b.bundle = null;
    }
    return this.B.quad;
  }
  finish(enc, W, screen, w, h, rw, rh) {
    const d = this.dev,
      L = W.look,
      n = this.levels,
      G = this.postBG,
      small = rw !== w || rh !== h,
      U = (name, a, b) => {
        const u = (this.B['u' + name] ||= this.make(name, 272, UNI | DST)),
          D = (this.pd ||= new Float32Array(68));
        D.set(a, 0);
        D.set(b || [0, 0, 0, 0], 64);
        d.queue.writeBuffer(u, 0, D);
        return u;
      },
      none = () => (this.noneV ||= this.none.createView()),
      white = this.tex[W.white.id];
    const run = (name, kind, view, format, binds, blend) => {
      const P = this.simple(
          'post' + kind + format,
          () => postWGSL({ [kind]: true, SIMPLE: kind === 'SHARP' || kind === 'LINES' }, this.msaa > 1),
          { format, blend: blend === true ? ADD : blend },
        ),
        u = this.B['u' + name],
        g = (G[name] ||= d.createBindGroup({
          layout: P.getBindGroupLayout(0),
          entries: binds(u).map(([binding, resource]) => ({ binding, resource })),
        })),
        r = enc.beginRenderPass({ colorAttachments: [{ view, loadOp: blend ? 'load' : 'clear', storeOp: 'store' }] });
      r.setPipeline(P);
      r.setBindGroup(0, g);
      r.draw(3);
      r.end();
    };
    const P1 = u => [0, { buffer: u, size: 16 }],
      P2 = u => [1, { buffer: u, offset: 256, size: 16 }],
      F = [4, { buffer: this.B.frame, size: FRAME_FLOATS * 4 }],
      sm = [2, this.linear],
      dep = () => [7, this.depthR],
      glow = this.glowF;
    if (this.ao) {
      U('ao', [L.aoRadius, L.ao, 0, 180], [W.frame[23], W.frame[27], ...this.aoSize]);
      run('ao', 'AO', this.aoV[0], 'r8unorm', u => [P1(u), P2(u), F, dep()]);
      run('aob', 'AOBLUR', this.aoV[1], 'r8unorm', () => [sm, [3, this.aoV[0]], F, dep()]);
    }
    if (this.airy) {
      const P = this.simple('air', () => airWGSL(this.msaa > 1), { format: HDR }),
        g = (G.air ||= this.bg(
          P.getBindGroupLayout(0),
          [0, F[1]],
          [1, this.shadowTex.createView({ dimension: '2d-array' })],
          [2, this.cmp],
          [3, this.B.light],
          [4, this.depthR],
        )),
        r = enc.beginRenderPass({ colorAttachments: [{ view: this.airV[0], loadOp: 'clear', storeOp: 'store' }] });
      r.setPipeline(P);
      r.setBindGroup(0, g);
      r.draw(3);
      r.end();
      run('airb', 'AIRBLUR', this.airV[1], HDR, () => [sm, [3, this.airV[0]], F, dep()]);
    }
    if (L.bloom > 0) {
      U('br', [L.threshold, 0, 0, 0]);
      run('br', this.lean ? 'BRIGHTL' : 'BRIGHT', this.bloomV[0], glow, u =>
        this.lean ? [sm, [3, this.hdrV]] : [P1(u), sm, [3, this.hdrV]],
      );
      for (let k = 1; k < n; k++) run('dn' + k, 'DOWN', this.bloomV[k], glow, () => [sm, [3, this.bloomV[k - 1]]]);
      U('up', [1, 0, 0, 0]);
      for (let k = n - 1; k > 0; k--) run('up' + k, 'UP', this.bloomV[k - 1], glow, () => [P1(this.B.uup), sm, [3, this.bloomV[k]]], true);
    }
    const last = small ? this.midV : screen,
      lf = small ? 'rgba8unorm' : this.fmt,
      key = 'fin' + (small ? 's' : '') + (L.bloom > 0 ? 'b' : '') + (white ? white.label : '');
    U(key, [L.bloom, L.vignette, L.grain, this.ao ? 1 : 0], [L.fringe * 0.01, L.sharpen, this.airy ? 1 : 0, 0]);
    run(key, this.lean ? 'FINALL' : 'FINAL', last, lf, u => [
      P1(u),
      P2(u),
      sm,
      [3, this.hdrV],
      F,
      [5, L.bloom > 0 ? this.bloomV[0] : none()],
      [6, this.ao ? this.aoV[1] : white.createView()],
      [8, this.airy ? this.airV[1] : none()],
    ]);
    if (small) {
      U('sh', [W.set.crisp ?? 0.35, 0, 0, 0]);
      run('sh', 'SHARP', screen, this.fmt, u => [P1(u), [3, this.midV]]);
    }
    if (W.lined.size) {
      if (!this.maskV) {
        const T = c => {
          const t = d.createTexture({ size: [rw, rh], format: 'r8unorm', usage: c > 1 ? 16 : 20, sampleCount: c });
          this.tx.push(t);
          return t.createView();
        };
        this.maskV = T(1);
        this.maskM = T(4);
        G.ln = null;
      }
      const [l, c] = listOf(W, W.lined, this);
      this.need('few2', Math.max(256, c * 4), VERT);
      d.queue.writeBuffer(this.B.few2, 0, this.few, 0, c);
      const p = enc.beginRenderPass({
        colorAttachments: [{ view: this.maskM, resolveTarget: this.maskV, loadOp: 'clear', storeOp: 'discard' }],
      });
      p.setBindGroup(0, this.view[0].data);
      let pool;
      p.setVertexBuffer(3, this.B.few2);
      for (const r of l) {
        const b = r.b,
          m = b.mesh;
        const q = this.pipe(W, b.flags & (SKIN | ~255), 5);
        if (!q) continue;
        p.setPipeline(q);
        p.setBindGroup(1, this.set(b.texset, W));
        if (m.pool !== pool) this.geometry(p, (pool = m.pool));
        p.drawIndexed(m.lods[0].count, r.n, m.first + m.lods[0].first, m.base, r.first);
      }
      p.end();
      U('ln', W.lineColor, [((W.lineWidth * rw) / w) * (W.dpr || 1), 0, 0, 0]);
      run('ln', 'LINES', screen, this.fmt, u => [P1(u), P2(u), sm, [3, this.maskV]], PRE);
    }
  }
  // pictures from other cameras, laid over the screen
  shows(enc, W, screen, w, h) {
    const L = W.eyes.filter(e => e.on && e.gpu && e.place);
    if (!L.length) return;
    const P = this.simple('blit', blitWGSL, { format: this.fmt, blend: PRE }),
      r = enc.beginRenderPass({ colorAttachments: [{ view: screen, loadOp: 'load', storeOp: 'store' }] }),
      k = W.dpr || 1;
    r.setPipeline(P);
    for (const e of L) {
      const s = e.place,
        G = e.gpu;
      G.u ||= this.make('place', 32, UNI | DST);
      this.dev.queue.writeBuffer(
        G.u,
        0,
        new Float32Array([
          s.w * k,
          s.h * k,
          (s.round || 0) * k,
          (s.border || 0) * k,
          ...(s.line || [1, 1, 1]).slice(0, 3),
          s.border ? 1 : 0,
        ]),
      );
      G.b ||= this.bg(P.getBindGroupLayout(0), [0, G.u], [1, G.v], [2, this.linear]);
      const x = Math.max(0, Math.round(s.x * k)),
        y = Math.max(0, Math.round(s.y * k));
      r.setViewport(x, y, Math.min(w - x, s.w * k), Math.min(h - y, s.h * k), 0, 1);
      r.setBindGroup(0, G.b);
      r.draw(3);
    }
    r.end();
  }

  // ---------- 2D ----------
  sheet(W) {
    const A = W.atlas,
      d = this.dev;
    if (!A.layers) A.layers = 1;
    if (!this.atlas || this.atlas.depthOrArrayLayers < A.layers) {
      const old = this.atlas,
        n = Math.max(A.layers, old ? old.depthOrArrayLayers * 2 : 1),
        t = d.createTexture({ size: [A.size, A.size, n], format: 'rgba8unorm', usage: 23, mipLevelCount: 4 });
      if (old) {
        const e = d.createCommandEncoder();
        for (let m = 0; m < 4; m++)
          e.copyTextureToTexture({ texture: old, mipLevel: m }, { texture: t, mipLevel: m }, [
            A.size >> m,
            A.size >> m,
            old.depthOrArrayLayers,
          ]);
        d.queue.submit([e.finish()]);
        old.destroy();
      }
      this.atlas = t;
      this.atlasV = t.createView({ dimension: '2d-array' });
      for (const b of this.listBuf.values()) b.bundle = null;
    }
    if (!A.uploads.length) return;
    const redo = new Set();
    for (const u of A.uploads) {
      d.queue.copyExternalImageToTexture(
        { source: u.source },
        { texture: this.atlas, origin: [u.x, u.y, u.layer], premultipliedAlpha: true },
        [u.w, u.h],
      );
      if (!u.glyph) redo.add(u.layer);
    }
    A.uploads.length = 0;
    for (const l of redo) this.mips(this.atlas, 'rgba8unorm', 4, l);
  }
  lists(W, w, h) {
    if (!W.lists.length) return;
    this.sheet(W);
    const d = this.dev,
      q = d.queue;
    for (const l of W.lists) {
      let b = this.listBuf.get(l);
      if (!b) this.listBuf.set(l, (b = { u: this.make('view2', 64, UNI | DST) }));
      const sp = l.kind === 'sprites',
        data = sp ? l.xf : l.data,
        fixed = sp ? l.fixed : l.clips,
        cap = data.byteLength;
      if (!l.n) continue;
      if (!b.a || b.a.size < cap) {
        b.a?.destroy();
        b.a = this.make('quads', cap, STORE | DST);
        b.bundle = null;
        l.dirty = true;
      }
      if (!b.b || b.b.size < fixed.byteLength) {
        b.b?.destroy();
        b.b = this.make('fixed', fixed.byteLength, STORE | DST);
        b.bundle = null;
        l.fixedDirty = true;
      }
      if (l.dirty) {
        q.writeBuffer(b.a, 0, data, 0, l.n * (sp ? 4 : 16));
        l.dirty = false;
      }
      if (l.fixedDirty) {
        q.writeBuffer(b.b, 0, fixed);
        l.fixedDirty = false;
      }
      q.writeBuffer(b.u, 0, l.view(w, h));
    }
  }
  overlay(enc, W, screen, clear) {
    const c = W.background || [0, 0, 0, W.set.transparent ? 0 : 1],
      r = enc.beginRenderPass({
        colorAttachments: [{ view: screen, loadOp: clear ? 'clear' : 'load', clearValue: [c[0], c[1], c[2], c[3] ?? 1], storeOp: 'store' }],
      }),
      run = [];
    for (const l of W.lists) {
      if (!l.n || l.hidden) continue;
      const b = this.listBuf.get(l),
        sp = l.kind === 'sprites',
        px = !!l.pixel;
      const mip = sp ? l.mip() : 0;
      if (!b.bundle || b.n !== l.n || b.mip !== mip) {
        b.mip = mip;
        const P = this.simple('quad' + sp + (l.mode || ''), sp ? spriteWGSL : quadWGSL, {
            format: this.fmt,
            blend: l.mode === 'add' ? ADD : l.mode === 'multiply' ? TIMES : PRE,
          }),
          s = px
            ? (this.near ||= this.dev.createSampler())
            : sp && mip >= 0
              ? (this.one ||= this.dev.createSampler({ magFilter: 'linear', minFilter: 'linear', lodMaxClamp: 0 }))
              : this.linear,
          e = this.dev.createRenderBundleEncoder({ colorFormats: [this.fmt] });
        e.setPipeline(P);
        e.setBindGroup(
          0,
          this.bg(
            P.getBindGroupLayout(0),
            [0, b.u],
            [1, s],
            [
              2,
              sp
                ? this.atlas.createView({
                    dimension: '2d',
                    baseArrayLayer: l.fixed[5] & 255,
                    arrayLayerCount: 1,
                    ...(mip >= 0 ? { baseMipLevel: mip, mipLevelCount: 1 } : {}),
                  })
                : this.atlasV,
            ],
            [3, b.a],
            [4, b.b],
          ),
        );
        e.setIndexBuffer(this.B.quad, 'uint32');
        e.drawIndexed(l.n * 6);
        b.bundle = e.finish();
        b.n = l.n;
      }
      run.push(b.bundle);
    }
    if (run.length) r.executeBundles(run);
    r.end();
  }
  forget(l) {
    const b = this.listBuf.get(l);
    if (b) {
      b.a?.destroy();
      b.b?.destroy();
      b.u.destroy();
      this.listBuf.delete(l);
    }
  }
  forgetEye(e) {
    const G = e.gpu;
    if (G) for (const k of ['t', 'ms', 'z', 'u']) G[k]?.destroy();
    e.gpu = null;
    this.sets.clear();
    this.bindId++;
    this.wetBG?.clear();
  }
  forgetSplats(s) {
    const G = s.gpu;
    if (G) for (const k of ['a', 'o', 'm', 'i']) G[k].destroy();
    s.gpu = null;
  }
  ready() {
    this.late += ((this.fly > 1 ? 1 : 0) - this.late) * 0.08;
    return this.fly < 3;
  }
  get memory() {
    let b = this.held_;
    for (const t of this.tex) if (t) b += t.width * t.height * (t.mipLevelCount > 1 ? 5.33 : 4);
    for (const k in this.B) b += this.B[k].size;
    return b + (this.shadowSize || 0) ** 2 * this.layers * 4 + 1e7;
  }
  // the loop calls this after each picture, and waits when the chip falls behind
  track() {
    this.fly = (this.fly || 0) + 1;
    this.dev.queue.onSubmittedWorkDone().then(
      () => {
        this.fly--;
      },
      () => {},
    );
  }
  async done() {
    while (this.busy) await new Promise(r => setTimeout(r, 4));
    return this.dev.queue.onSubmittedWorkDone();
  }
  destroy() {
    this.ctx.unconfigure();
    this.dev.destroy();
  }
}

export function shown(W, c) {
  const e = W.look.exposure;
  return toneOf([c[0] * e, c[1] * e, c[2] * e], W.look.tone).map(y => (y <= 0.0031308 ? y * 12.92 : 1.055 * y ** (1 / 2.4) - 0.055));
}
// a short list of things in runs of the same kind, and their numbers in to.few
export function listOf(W, set, to) {
  const out = [];
  let n = 0;
  if (to.few.length < set.size) to.few = new Uint32Array(set.size * 2);
  for (const i of [...set].sort((a, b) => W.it[a * 8 + 4] - W.it[b * 8 + 4])) {
    const b = W.batches[W.it[i * 8 + 4] & 65535],
      l = out[out.length - 1];
    to.few[n] = i;
    if (l && l.b === b) l.n++;
    else out.push({ b, first: n, n: 1 });
    n++;
  }
  return [out, n];
}
