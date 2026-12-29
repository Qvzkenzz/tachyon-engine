// The scene as flat arrays. Nothing here touches the graphics API, so both renderers share it,
// and everything needed to rebuild the picture after a lost graphics device lives here.
import { mul4, viewM, basis, norm, dot, cross, clamp, pack8, linear, quat } from './math.js';
import { AT, FRAME_FLOATS } from './shaders.js';
import { HELP, compileSurface, compileShape } from './fn.js';
import { Nums } from './core.js';
import { Tree, trianglesOf, faceNormal } from './rays.js';

// material and mesh features; bits 8+ hold a custom function's number. MAPS: more pictures than just the colour. WATER: sees what is behind it
export const SKIN = 1,
  TEX = 2,
  MASK = 4,
  BLEND = 8,
  DOUBLE = 16,
  UNLIT = 32,
  MAPS = 64,
  WATER = 128,
  MW = 28; // MW: numbers for each material
// what an item is, in its own flags: 1 shown, 2 casts a shadow, 4 outlined, 8 in your hands (drawn in front), 16 left out of mirrors
const grow = (a, n) => {
  const b = new a.constructor(n);
  b.set(a);
  return b;
};
const CELLS = 16 * 9 * 24;

export class World {
  constructor(set = {}, core = null) {
    this.core = core;
    const list = (name, type, n, more) => {
      const a = new Nums(core, type, n);
      a.on = v => {
        this[name] = v;
        more?.(v);
      };
      a.on(a.v);
      return a;
    };
    this.set = {
      shadows: true,
      shadowSize: 2048,
      cascades: 3,
      shadowDistance: 80,
      shadowDepth: 120,
      msaa: 4,
      post: true,
      ao: true,
      sky: true,
      lodBias: 1,
      ...set,
    };
    const n = (this.cap = Math.max(64, set.capacity || 1024));
    // entities: [x, y, z, scale, qx, qy, qz, qw]. qw = 2 means "turned by qy around the vertical axis"
    this.N = { xf: list('xf', 'f32', n * 8) };
    this.blocks = new Uint8Array((n >> 6) + 1);
    this.moved = true;
    this.ents = 0;
    this.freeEnts = [];
    // items (things to draw): [size x, y, z, entity] [batch | flags << 16, material, tint, joints + 1]
    this.icap = n;
    this.N.it = list('it', 'u32', n * 8, v => {
      this.itF = new Float32Array(v.buffer, v.byteOffset, v.length);
    });
    this.items = 0;
    this.freeItems = [];
    this.itLo = Infinity;
    this.itHi = -1;
    this.itemMesh = [];
    this.itemMat = [];
    this.meshes = [];
    this.newMeshes = [];
    this.pools = [
      { v: 0, i: 0, fv: [], fi: [] },
      { v: 0, i: 0, fv: [], fi: [] },
    ];
    this.oldMeshes = [];
    this.freeMeshes = [];
    this.N.info = list('info', 'f32', 12 * 64, v => {
      this.infoU = new Uint32Array(v.buffer, v.byteOffset, v.length);
    });
    this.textures = [];
    this.newTextures = [];
    this.texsets = [];
    this.texsetMap = new Map();
    this.mats = [];
    this.freeMats = [];
    this.oldTextures = [];
    this.freeTextures = [];
    this.matData = new Float32Array(MW * 64);
    this.matLo = Infinity;
    this.matHi = -1;
    this.hooks = [null, { matte: true }]; // 1: plain things that aren't shiny, which get a much shorter program
    this.batches = [];
    this.freeBatches = [];
    this.batchMap = new Map();
    this.order = [];
    this.layoutDirty = true;
    this.layoutId = 0;
    this.visSize = 0;
    this.draws = 0;
    this.blendItems = new Set();
    this.blendIds = new Uint32Array(256);
    this.blendRuns = [];
    this.N.clips = list('clips', 'f32', 64);
    this.freeClips = [];
    this.clipLen = 0;
    this.clipSent = 0;
    this.anims = [];
    this.animDirty = false;
    this.joints = 0;
    this.freeJoints = [];
    this.poses = new Map();
    this.lights = [];
    this.lightData = new Float32Array(16 * 16);
    this.cells = new Uint32Array(CELLS * 4);
    this.lightCount = 0;
    this.clustered = false;
    this.parts = new Uint32Array(16 * 1024);
    this.partsF = new Float32Array(this.parts.buffer);
    this.partHead = 0;
    this.partMax = 0;
    this.partLo = Infinity;
    this.partHi = -1;
    this.partEnd = -1;
    this.lines = new Uint32Array(8 * 256);
    this.linesF = new Float32Array(this.lines.buffer);
    this.lineCount = 0;
    this.linesOnTop = false;
    this.lists = [];
    this.fns = [];
    this.atlas = { size: 2048, layers: 0, uploads: [], version: 0, sheets: [] };
    this.camera = { eye: [0, 4, 9], target: [0, 0, 0], fov: 55, near: 0.1, far: 1000, ortho: 0, roll: 0 };
    this.sunDir = norm([0.45, 0.8, 0.35]);
    this.sunCol = [3, 2.85, 2.6];
    this.sunShadow = true;
    this.sunSize = 0.9996;
    this.fog = { color: [0.7, 0.75, 0.8], density: 0, height: 0, base: 0, start: 0, sun: 0.6 };
    this.env = { light: 1, background: 1, blur: 0 };
    this.gi = null;
    this.wet = 0;
    this.wind = [0.8, 0, 0.6, 0.35];
    this.air = null;
    this.eyes = [];
    this.held = new Set();
    this.lined = new Set();
    this.lineColor = [1, 1, 1, 1];
    this.lineWidth = 3;
    this.splats = [];
    this.trees = new WeakMap();
    this.casts = [];
    this.shadowAge = 0;
    this.tick = 0;
    this.look = {
      exposure: 1,
      tone: 0,
      contrast: 1.04,
      saturation: 1.1,
      warmth: 0,
      bloom: 0.06,
      threshold: 1,
      vignette: 0.25,
      grain: 0,
      ao: 0.9,
      aoRadius: 0.7,
      fringe: 0,
      sharpen: 0,
    };
    this.skyData = new Float32Array(32);
    this.skyDirty = true;
    this.skyImage = null;
    this.background = null;
    this.time = 0;
    this.frame = new Float32Array(FRAME_FLOATS);
    this.vp = this.frame.subarray(0, 16);
    this.views = [];
    this.viewCount = 1;
    this.white = this.addTexture({ data: new Uint8Array([255, 255, 255, 255]), width: 1, height: 1 });
    this.flat = this.addTexture({ data: new Uint8Array([128, 128, 255, 255]), width: 1, height: 1 }, { data: true });
  }

  // ---------- entities ----------
  entity(x = 0, y = 0, z = 0, scale = 1) {
    let e = this.freeEnts.pop();
    if (e === undefined) {
      e = this.ents++;
      if (e >= this.cap) this.reserve(this.cap * 2);
    }
    const k = e * 8,
      f = this.xf;
    f[k] = x;
    f[k + 1] = y;
    f[k + 2] = z;
    f[k + 3] = scale;
    f[k + 4] = f[k + 5] = f[k + 6] = 0;
    f[k + 7] = 1;
    this.touch(e);
    return e;
  }
  entities(n) {
    const a = this.ents;
    this.ents += n;
    if (this.ents > this.cap) this.reserve(Math.max(this.ents, this.cap * 2));
    const f = this.xf;
    for (let k = a * 8, z = this.ents * 8; k < z; k += 8) {
      f[k + 3] = 1;
      f[k + 7] = 1;
    }
    this.touchRange(a, this.ents - 1);
    return a;
  }
  reserve(n) {
    if (n <= this.cap) return;
    this.cap = n;
    this.N.xf.grow(n * 8);
    this.blocks = new Uint8Array((n >> 6) + 1).fill(1);
    this.moved = true;
  }
  freeEntity(e) {
    this.freeEnts.push(e);
  }
  touch(e) {
    this.blocks[e >> 6] = 1;
    this.moved = true;
  }
  touchRange(a, b) {
    if (b >= a) {
      this.blocks.fill(1, a >> 6, (b >> 6) + 1);
      this.moved = true;
    }
  }
  // calls send(first, count) for each run of changed entities
  flushEntities(send) {
    if (!this.moved) return;
    const b = this.blocks,
      end = (this.ents + 63) >> 6;
    let i = 0;
    while (i < end) {
      if (!b[i]) {
        i++;
        continue;
      }
      let j = i + 1,
        gap = 0,
        last = i;
      while (j < end && gap < 8) {
        if (b[j]) {
          last = j;
          gap = 0;
        } else gap++;
        j++;
      }
      send(i << 6, Math.min((last + 1) << 6, this.ents) - (i << 6));
      i = last + 1;
    }
    b.fill(0);
    this.moved = false;
  }

  // ---------- shapes ----------
  // geo: { p, n, uv, c, j, w, i, lods }. lods is a list of simpler versions, each { i } (same corners) or a full geo.
  addMesh(geo) {
    const all = [geo, ...(geo.lods || []).filter(l => l.p)],
      P = [],
      N = [],
      U = [],
      C = [],
      base = [];
    let nv = 0;
    const skinned = !!geo.j;
    for (const g of all) {
      base.push(nv);
      if (!g.n) g.n = normals(g.p, g.i);
      if (!g.i) g.i = Uint32Array.from({ length: g.p.length / 3 }, (_, k) => k);
      nv += g.p.length / 3;
    }
    const pos = new Float32Array(nv * 3),
      attr = new ArrayBuffer(nv * 16),
      aI = new Int16Array(attr),
      aF = new Float32Array(attr),
      aU = new Uint8Array(attr),
      skin = skinned ? new Uint8Array(nv * 8) : null;
    all.forEach((g, k) => {
      const b = base[k],
        n = g.p.length / 3;
      pos.set(g.p, b * 3);
      for (let v = 0; v < n; v++) {
        let x = g.n[v * 3],
          y = g.n[v * 3 + 1],
          z = g.n[v * 3 + 2];
        const s = 1 / (Math.abs(x) + Math.abs(y) + Math.abs(z) || 1);
        x *= s;
        y *= s;
        z *= s;
        if (z < 0) {
          const a = (1 - Math.abs(y)) * (x >= 0 ? 1 : -1),
            c = (1 - Math.abs(x)) * (y >= 0 ? 1 : -1);
          x = a;
          y = c;
        }
        const o = (b + v) * 8,
          q = (b + v) * 4,
          r = (b + v) * 16;
        aI[o] = Math.round(clamp(x, -1, 1) * 32767);
        aI[o + 1] = Math.round(clamp(y, -1, 1) * 32767);
        aF[q + 1] = g.uv ? g.uv[v * 2] : 0;
        aF[q + 2] = g.uv ? g.uv[v * 2 + 1] : 0;
        if (g.c) {
          const m = g.c.length / n;
          for (let e = 0; e < 4; e++) aU[r + 12 + e] = e < m ? clamp(g.c[v * m + e]) * 255 + 0.5 : 255;
        } else aU[r + 12] = aU[r + 13] = aU[r + 14] = aU[r + 15] = 255;
      }
      if (skinned)
        for (let v = 0; v < n; v++) {
          let sum = 0;
          for (let e = 0; e < 4; e++) {
            skin[(b + v) * 8 + e] = g.j[v * 4 + e];
            const w = e < 3 ? Math.round(g.w[v * 4 + e] * 255) : 255 - sum;
            skin[(b + v) * 8 + 4 + e] = clamp(w, 0, 255);
            sum += w;
          }
        }
    });
    const lists = [Uint32Array.from(geo.i)];
    let m = 1;
    for (const l of geo.lods || []) (lists.push(l.p ? Uint32Array.from(l.i, x => x + base[m]) : Uint32Array.from(l.i)), l.p && m++);
    const ni = lists.reduce((a, l) => a + l.length, 0),
      idx = new Uint32Array(ni),
      lods = [];
    let at = 0;
    for (const l of lists.slice(0, 4)) {
      idx.set(l, at);
      lods.push({ first: at, count: l.length });
      at += l.length;
    }
    let lo = [1e30, 1e30, 1e30],
      hi = [-1e30, -1e30, -1e30];
    for (let k = 0; k < geo.p.length; k++) {
      const a = k % 3,
        v = geo.p[k];
      if (v < lo[a]) lo[a] = v;
      if (v > hi[a]) hi[a] = v;
    }
    if (!geo.p.length) lo = hi = [0, 0, 0];
    const center = geo.center || [0, 1, 2].map(a => (lo[a] + hi[a]) / 2);
    let r = 0;
    for (let k = 0; k < geo.p.length; k += 3)
      r = Math.max(r, (geo.p[k] - center[0]) ** 2 + (geo.p[k + 1] - center[1]) ** 2 + (geo.p[k + 2] - center[2]) ** 2);
    const pool = skinned ? 1 : 0,
      P0 = this.pools[pool],
      id = this.freeMeshes.length ? this.freeMeshes.pop() : this.meshes.length,
      room = (free, n, k) => {
        let b = -1;
        free.forEach((f, i) => {
          if (f.n >= n && (b < 0 || f.n < free[b].n)) b = i;
        });
        if (b < 0) {
          const a = P0[k];
          P0[k] += n;
          return a;
        }
        const f = free[b],
          a = f.at;
        f.at += n;
        f.n -= n;
        if (!f.n) free.splice(b, 1);
        return a;
      },
      mesh = {
        id,
        uses: 0,
        pool,
        base: room(P0.fv, nv, 'v'),
        first: room(P0.fi, ni, 'i'),
        nv,
        ni,
        lods,
        lodAt: geo.lodAt || [0.28, 0.1, 0.035],
        center,
        radius: geo.radius || Math.sqrt(r),
        lo,
        hi,
        p: pos,
        i: idx,
        attr,
        skin,
        name: geo.name,
        cube: !!geo.cube,
      };
    this.meshes[id] = mesh;
    this.newMeshes.push(mesh);
    return mesh;
  }
  // Give a shape's memory back. Things that still use it are left alone, so call this after removing them.
  dropMesh(m) {
    if (!m || m.gone || this.meshes[m.id] !== m) return;
    m.gone = true;
    const P = this.pools[m.pool],
      back = (l, at, n) => {
        l.push({ at, n });
        l.sort((a, b) => a.at - b.at);
        for (let i = l.length - 1; i > 0; i--)
          if (l[i - 1].at + l[i - 1].n === l[i].at) {
            l[i - 1].n += l[i].n;
            l.splice(i, 1);
          }
      };
    back(P.fv, m.base, m.nv);
    back(P.fi, m.first, m.ni);
    const q = this.newMeshes.indexOf(m);
    if (q >= 0) this.newMeshes.splice(q, 1);
    for (const [k, b] of this.batchMap) if (b.mesh === m) this.dropBatch(k, b);
    this.meshes[m.id] = null;
    this.freeMeshes.push(m.id);
    this.oldMeshes.push(m);
    this.trees.get(m)?.free();
    this.trees.delete(m);
    m.p = m.i = m.attr = m.skin = null;
  }
  dropBatch(k, b) {
    this.batchMap.delete(k);
    b.n = b.cap = 0;
    b.gone = true;
    this.freeBatches.push(b.id);
    this.layoutDirty = true;
  }
  // Replace the corners of a mesh in place (same count), for terrain and other shapes that change.
  updateMesh(mesh, p, n) {
    if (p !== mesh.p) mesh.p.set(p.subarray ? p.subarray(0, mesh.p.length) : p);
    const seen = () => {
      mesh.live = true;
      this.trees.get(mesh)?.free();
      this.trees.delete(mesh);
      if (!this.newMeshes.includes(mesh)) this.newMeshes.push(mesh);
    };
    if (n === false) return seen();
    const nn = n || normals(mesh.p, mesh.i.subarray(mesh.lods[0].first, mesh.lods[0].first + mesh.lods[0].count)),
      a = new Int16Array(mesh.attr);
    for (let v = 0; v < mesh.nv; v++) {
      let x = nn[v * 3],
        y = nn[v * 3 + 1],
        z = nn[v * 3 + 2];
      const s = 1 / (Math.abs(x) + Math.abs(y) + Math.abs(z) || 1);
      x *= s;
      y *= s;
      z *= s;
      if (z < 0) {
        const q = (1 - Math.abs(y)) * (x >= 0 ? 1 : -1);
        y = (1 - Math.abs(x)) * (y >= 0 ? 1 : -1);
        x = q;
      }
      a[v * 8] = x * 32767;
      a[v * 8 + 1] = y * 32767;
    }
    seen();
  }

  // ---------- pictures and materials ----------
  addTexture(source, o = {}) {
    const t = {
      id: this.freeTextures.length ? this.freeTextures.pop() : this.textures.length,
      source,
      srgb: !o.data,
      wrap: o.wrap || 'repeat',
      pixel: !!o.pixel,
      mips: o.mips !== false && !o.pixel,
      w: source.width || 1,
      h: source.height || 1,
      version: 0,
    };
    this.textures[t.id] = t;
    this.newTextures.push(t);
    return t;
  }
  dropTexture(t) {
    if (!t || this.textures[t.id] !== t || t === this.white || t === this.flat) return;
    this.textures[t.id] = null;
    this.oldTextures.push(t.id);
    t.source = null;
    t.again = null;
    const q = this.newTextures.indexOf(t);
    if (q >= 0) this.newTextures.splice(q, 1);
    for (const [k, s] of this.texsetMap) if (s.list.includes(t)) this.texsetMap.delete(k);
    this.freeTextures.push(t.id);
  }
  setTexture(t, source) {
    if (t.again && !t.busy) t.again = null;
    t.source = source;
    t.w = source.width;
    t.h = source.height;
    t.version++;
    if (!this.newTextures.includes(t)) this.newTextures.push(t);
    this.layoutDirty = true;
  }
  texset(list) {
    const key = list.map(t => t.id).join();
    let s = this.texsetMap.get(key);
    if (!s) {
      s = { id: this.texsets.length, list };
      this.texsets.push(s);
      this.texsetMap.set(key, s);
    }
    return s;
  }
  addMaterial(props = {}) {
    const m = new Material(this, this.freeMats.length ? this.freeMats.pop() : this.mats.length);
    this.mats[m.id] = m;
    if (this.matData.length < this.mats.length * MW)
      ((this.matData = grow(this.matData, this.matData.length * 2)), (this.matLo = 0), (this.matHi = this.mats.length - 1));
    m.set(props);
    return m;
  }
  dropMaterial(m) {
    if (!m || this.mats[m.id] !== m || m.uses > 0) return;
    this.mats[m.id] = null;
    this.freeMats.push(m.id);
    if (m.ghost) this.dropMaterial(m.ghost);
  }
  writeMaterial(m) {
    const k = m.id * MW,
      V = m.values,
      d = this.matData,
      c = linear(m.color),
      g = linear(m.glow || [0, 0, 0]),
      p = m.glow ? m.glowPower : 0;
    d.set(
      [
        c[0],
        c[1],
        c[2],
        c[3] * m.alpha,
        m.rough,
        m.metal,
        m.normalMap ? m.bump : 0,
        m.cut || (m.flat ? 1 : 0),
        g[0] * p,
        g[1] * p,
        g[2] * p,
        m.ao,
        m.tile[0],
        m.tile[1],
        m.offset[0],
        m.offset[1],
        m.wet,
        m.coat,
        m.coatRough,
        m.leaf > 0 ? -m.leaf : m.toon,
        0,
        0,
        0,
        0,
        0,
        0,
        0,
        0,
      ],
      k,
    );
    if (m.flags >> 8 === 1) {
      d[k + 20] = c[0];
      d[k + 21] = c[1];
      d[k + 22] = c[2];
      d[k + 23] = m.rough;
    } else if (V && m.names)
      m.names.forEach((n, i) => {
        d[k + 20 + i] = +V[n] || 0;
      });
    if (m.id < this.matLo) this.matLo = m.id;
    if (m.id > this.matHi) this.matHi = m.id;
  }

  // Custom surface(s, t) and shape(p, t) functions, written in JavaScript. Returns a number that becomes part of the pipeline key.
  hook(surface, shape, m) {
    const vals = (m.names = m.v.values ? Object.keys(m.v.values).slice(0, 8) : []);
    const old = this.hooks.findIndex(h => h && h.s === surface && h.h === shape && h.v === vals.join());
    if (old > 0) return old;
    const make = (f, c, what) => {
      if (!f) return null;
      try {
        return c(f);
      } catch (e) {
        console.error(`Tachyon: this ${what} function can't run on the graphics chip because ${e.message}.`);
        return null;
      }
    };
    const a = make(surface, f => compileSurface(f, vals), 'surface'),
      b = make(shape, f => compileShape(f, vals), 'shape');
    if (!a && !b) return 0;
    this.hooks.push({
      s: surface,
      h: shape,
      v: vals.join(),
      moves: b && /F\.cam\.w/.test(b),
      surface: a && { wgsl: (b ? '' : HELP) + a, glsl: HELP + a },
      shape: b && { wgsl: HELP + b, glsl: HELP + b },
    });
    return this.hooks.length - 1;
  }

  // ---------- things to draw ----------
  batch(mesh, mat) {
    const flags = (mesh.pool ? SKIN : 0) | mat.flags,
      key = mesh.id + ':' + mat.texset.id + ':' + flags;
    let b = this.batchMap.get(key);
    if (!b) {
      b = {
        id: this.freeBatches.length ? this.freeBatches.pop() : this.batches.length,
        mesh,
        texset: mat.texset,
        flags,
        n: 0,
        cap: 0,
        first: 0,
        draw: 0,
        blend: !!(flags & (BLEND | WATER)),
      };
      this.batches[b.id] = b;
      this.batchMap.set(key, b);
      this.layoutDirty = true;
    }
    return b;
  }
  need(b, n) {
    b.n += n;
    if (b.n > b.cap) {
      b.cap = Math.max(16, b.n, Math.ceil(b.cap * 1.6));
      this.layoutDirty = true;
    }
  }
  item(ent, mesh, mat, size, tint = 0xffffffff, joints = 0, flags = 3) {
    let i = this.freeItems.pop();
    if (i === undefined) {
      i = this.items++;
      if (i >= this.icap) this.reserveItems(this.icap * 2);
    }
    const b = this.batch(mesh, mat),
      k = i * 8;
    this.need(b, 1);
    this.itF[k] = size[0];
    this.itF[k + 1] = size[1];
    this.itF[k + 2] = size[2];
    const t = this.it;
    t[k + 3] = ent;
    t[k + 4] = b.id | (flags << 16);
    t[k + 5] = mat.id;
    t[k + 6] = tint;
    t[k + 7] = joints;
    this.itemMesh[i] = mesh;
    this.itemMat[i] = mat;
    mesh.uses++;
    mat.uses++;
    if (b.blend) this.blendItems.add(i);
    this.touchItem(i);
    return i;
  }
  itemsFor(first, n, mesh, mat, tint = 0xffffffff, flags = 3) {
    // many at once, one entity each
    const a = this.items;
    this.items += (n + 3) & ~3;
    if (this.items > this.icap) this.reserveItems(Math.max(this.items, this.icap * 2));
    const list = Array.isArray(mesh) || Array.isArray(mat),
      M = [].concat(mesh),
      T = [].concat(mat),
      B = M.flatMap(m => T.map(t => this.batch(m, t))),
      cnt = new Uint32Array(B.length);
    for (let i = 0; i < n; i++) {
      const mi = i % M.length,
        ti = i % T.length,
        b = B[mi * T.length + ti],
        k = (a + i) * 8,
        t = this.it;
      cnt[mi * T.length + ti]++;
      this.itF[k] = this.itF[k + 1] = this.itF[k + 2] = 1;
      t[k + 3] = first + i;
      t[k + 4] = b.id | (flags << 16);
      t[k + 5] = T[ti].id;
      t[k + 6] = tint;
      t[k + 7] = 0;
      this.itemMesh[a + i] = M[mi];
      this.itemMat[a + i] = T[ti];
      M[mi].uses++;
      T[ti].uses++;
      if (b.blend) this.blendItems.add(a + i);
    }
    B.forEach((b, i) => cnt[i] && this.need(b, cnt[i]));
    this.itLo = Math.min(this.itLo, a);
    this.itHi = Math.max(this.itHi, a + n - 1);
    return a;
  }
  reserveItems(n) {
    if (n <= this.icap) return;
    this.icap = n;
    this.N.it.grow(n * 8);
    this.itLo = 0;
    this.itHi = this.items - 1;
  }
  touchItem(i) {
    if (i < this.itLo) this.itLo = i;
    if (i > this.itHi) this.itHi = i;
  }
  itemFlags(i, set, clear) {
    const k = i * 8 + 4;
    this.it[k] = ((this.it[k] & ~(clear << 16)) | (set << 16)) >>> 0;
    this.touchItem(i);
    if ((set | clear) & 2) this.swayId = -1;
  }
  itemMaterial(i, mat) {
    const k = i * 8,
      old = this.batches[this.it[k + 4] & 65535],
      f = this.it[k + 4] >>> 16,
      b = this.batch(this.itemMesh[i], mat);
    if (b !== old) {
      old.n--;
      this.need(b, 1);
      this.it[k + 4] = (b.id | (f << 16)) >>> 0;
      if (b.blend) this.blendItems.add(i);
      else this.blendItems.delete(i);
    }
    this.it[k + 5] = mat.id;
    const was = this.itemMat[i];
    if (was !== mat) {
      was.uses--;
      mat.uses++;
      this.itemMat[i] = mat;
    }
    this.touchItem(i);
  }
  removeItem(i) {
    const k = i * 8 + 4,
      m = this.itemMesh[i];
    this.batches[this.it[k] & 65535].n--;
    this.it[k] = 0;
    this.blendItems.delete(i);
    this.held.delete(i);
    this.lined.delete(i);
    const w = this.itemMat[i];
    m.uses--;
    w.uses--;
    this.itemMesh[i] = this.itemMat[i] = null;
    if (m.auto && !m.uses) this.dropMesh(m);
    if (w.auto && !w.uses) this.dropMaterial(w);
    this.freeItems.push(i);
    this.touchItem(i);
  }
  itemShape(i, mesh) {
    const k = i * 8,
      old = this.batches[this.it[k + 4] & 65535],
      f = this.it[k + 4] >>> 16,
      was = this.itemMesh[i],
      b = this.batch(mesh, this.itemMat[i]);
    if (was === mesh) return;
    old.n--;
    this.need(b, 1);
    this.it[k + 4] = (b.id | (f << 16)) >>> 0;
    this.itemMesh[i] = mesh;
    mesh.uses++;
    if (--was.uses <= 0 && was.auto) this.dropMesh(was);
    this.touchItem(i);
  }
  rebatch(mat) {
    for (let i = 0; i < this.items; i++) if (this.itemMat[i] === mat) this.itemMaterial(i, mat);
  }
  layout() {
    for (const b of this.batches) if (b && !b.n) b.cap = 0;
    this.order = this.batches
      .filter(b => b && b.cap)
      .sort((a, b) => (a.flags & MASK) - (b.flags & MASK) || a.flags - b.flags || a.texset.id - b.texset.id || a.mesh.id - b.mesh.id);
    let first = 0,
      draw = 0;
    for (const b of this.order) {
      b.first = first;
      b.draw = draw;
      first += b.cap * b.mesh.lods.length;
      draw += b.mesh.lods.length;
    }
    this.visSize = first;
    this.draws = draw;
    this.layoutId++;
    this.layoutDirty = false;
    // what the sorting-out needs to know about each group of the same shape and look: 12 numbers
    for (const b of this.order)
      b.half =
        this.set.half !== false &&
        b.mesh.cube &&
        b.n > 63 &&
        b.flags >> 8 < 2 &&
        !(b.flags & (SKIN | TEX | MASK | BLEND | DOUBLE | MAPS | WATER)); // plenty of plain boxes: draw only the three sides you can see
    this.N.info.grow(this.batches.length * 12);
    const f = this.info,
      u = this.infoU;
    for (const b of this.order) {
      const k = b.id * 12,
        m = b.mesh;
      f[k] = m.center[0];
      f[k + 1] = m.center[1];
      f[k + 2] = m.center[2];
      f[k + 3] = m.radius;
      f[k + 4] = m.lodAt[0];
      f[k + 5] = m.lodAt[1];
      f[k + 6] = m.lodAt[2];
      u[k + 7] = m.pool || m.live || this.hooks[b.flags >> 8]?.shape ? 1 : 0;
      u[k + 8] = b.first;
      u[k + 9] = b.cap;
      u[k + 10] = b.draw;
      u[k + 11] = m.lods.length;
    }
  }
  // See-through things are drawn far to near. Returns runs of neighbours that share a batch.
  sortBlend() {
    const S = this.blendItems,
      runs = this.blendRuns;
    runs.length = 0;
    if (!S.size) return runs;
    const list = (this._bl ||= []),
      f = this.xf,
      t = this.it,
      F = this.frame,
      a = AT.fwd,
      c = AT.cam;
    let n = 0;
    for (const i of S) {
      const k = i * 8;
      if (!(t[k + 4] & 65536)) continue;
      const e = t[k + 3] * 8,
        m = this.itemMesh[i],
        d =
          (f[e] + m.center[0] * f[e + 3] - F[c]) * F[a] +
          (f[e + 1] + m.center[1] * f[e + 3] - F[c + 1]) * F[a + 1] +
          (f[e + 2] + m.center[2] * f[e + 3] - F[c + 2]) * F[a + 2];
      const o = (list[n] ||= { i: 0, d: 0 });
      o.i = i;
      o.d = d + (this.itemMat[i].order || 0) * -1e4;
      n++;
    }
    list.length = n;
    list.sort((x, y) => y.d - x.d);
    if (this.blendIds.length < n) this.blendIds = new Uint32Array(n * 2);
    let run = null;
    for (let q = 0; q < n; q++) {
      const i = list[q].i,
        b = this.batches[t[i * 8 + 4] & 65535];
      this.blendIds[q] = i;
      if (run && run.b === b) run.n++;
      else runs.push((run = { b, first: q, n: 1 }));
    }
    return runs;
  }

  // ---------- animation ----------
  addClip(data) {
    const n = data.length,
      f = this.freeClips.findIndex(c => c.n === n);
    if (f >= 0) {
      const { at } = this.freeClips.splice(f, 1)[0];
      this.clips.set(data, at);
      this.clipSent = Math.min(this.clipSent, at);
      return at / 4;
    }
    const a = this.clipLen;
    if (a + n > this.clips.length) (this.N.clips.grow(Math.max(a + n, this.clips.length * 2)), (this.clipSent = 0));
    this.clips.set(data, a);
    this.clipLen += data.length;
    return a / 4;
  }
  addJoints(n) {
    const i = this.freeJoints.findIndex(f => f.n === n);
    if (i >= 0) return this.freeJoints.splice(i, 1)[0].at;
    const a = this.joints;
    this.joints += n;
    return a;
  }

  // ---------- particles and lines ----------
  particle(px, py, pz, vx, vy, vz, life, s0, s1, gravity, drag, c0, c1, extra, kind) {
    const cap = this.parts.length / 16;
    if (this.partHead >= cap) {
      if (cap < 65536 && this.partsF[3] + this.partsF[7] > this.time) {
        this.parts = grow(this.parts, this.parts.length * 2);
        this.partsF = new Float32Array(this.parts.buffer);
        this.partLo = 0;
        this.partHi = cap;
      } else this.partHead = 0;
    }
    const i = this.partHead++,
      k = i * 16,
      f = this.partsF,
      u = this.parts;
    f[k] = px;
    f[k + 1] = py;
    f[k + 2] = pz;
    f[k + 3] = this.time;
    f[k + 4] = vx;
    f[k + 5] = vy;
    f[k + 6] = vz;
    f[k + 7] = life;
    f[k + 8] = s0;
    f[k + 9] = s1;
    f[k + 10] = gravity;
    f[k + 11] = drag;
    u[k + 12] = c0;
    u[k + 13] = c1;
    u[k + 14] = extra;
    u[k + 15] = kind;
    if (i < this.partLo) this.partLo = i;
    if (i > this.partHi) this.partHi = i;
    if (i >= this.partMax) this.partMax = i + 1;
    const end = this.time + life;
    if (end > this.partEnd) this.partEnd = end;
  }
  line(a, b, c = 0xffffffff, width = 2) {
    if ((this.lineCount + 1) * 8 > this.lines.length) {
      this.lines = grow(this.lines, this.lines.length * 2);
      this.linesF = new Float32Array(this.lines.buffer);
    }
    const k = this.lineCount++ * 8,
      f = this.linesF;
    f[k] = a[0];
    f[k + 1] = a[1];
    f[k + 2] = a[2];
    f[k + 3] = width;
    f[k + 4] = b[0];
    f[k + 5] = b[1];
    f[k + 6] = b[2];
    this.lines[k + 7] = c;
  }

  sway() {
    // does anything that casts a shadow change shape by itself?
    if (!this.hooks.some(q => q?.moves)) return false;
    if (this.swayId !== this.layoutId) {
      this.swayId = this.layoutId;
      this.sways = false;
      for (let i = 0; i < this.items && !this.sways; i++)
        if (this.it[i * 8 + 4] & 131072 && this.hooks[this.batches[this.it[i * 8 + 4] & 65535].flags >> 8]?.moves) this.sways = true;
    }
    return this.sways;
  }
  // ---------- one frame's numbers: camera, shadows, lights ----------
  lens(c, asp, gl, B) {
    // camera -> clip space. WebGPU keeps near things at 1 and far things at 0, which stays exact far away
    const near = c.near,
      far = c.far,
      O = c.ortho,
      t = Math.tan((c.fov * Math.PI) / 360),
      P = (this._P ||= new Float32Array(16));
    if (O) {
      const y = 2 / O;
      P.set([
        y / asp,
        0,
        0,
        0,
        0,
        y,
        0,
        0,
        0,
        0,
        gl ? -1 / (far - near) : 1 / (far - near),
        0,
        0,
        0,
        gl ? -near / (far - near) : far / (far - near),
        1,
      ]);
    } else
      P.set([
        1 / (t * asp),
        0,
        0,
        0,
        0,
        1 / t,
        0,
        0,
        0,
        0,
        gl ? far / (near - far) : 0,
        -1,
        0,
        0,
        gl ? (near * far) / (near - far) : near,
        0,
      ]);
    return P;
  }
  planes(v, m, c, f, lodCam) {
    // the six sides of what a camera sees
    const pl = v.data;
    for (let i = 0; i < 4; i++) {
      const k = i & 1 ? -1 : 1,
        a = i >> 1,
        o = i * 4;
      for (let q = 0; q < 4; q++) pl[o + q] = m[q * 4 + 3] + k * m[q * 4 + a];
      const l = 1 / Math.hypot(pl[o], pl[o + 1], pl[o + 2]);
      for (let q = 0; q < 4; q++) pl[o + q] *= l;
    }
    const de = dot(f, c.eye);
    pl[16] = f[0];
    pl[17] = f[1];
    pl[18] = f[2];
    pl[19] = -de - c.near;
    pl[20] = -f[0];
    pl[21] = -f[1];
    pl[22] = -f[2];
    pl[23] = de + c.far;
    pl.set(lodCam, 24);
  }
  setup(w, h, gl) {
    const F = this.frame,
      c = this.camera,
      asp = w / h,
      B = basis(c.eye, c.target, c.roll),
      [r, u, f] = B,
      t = Math.tan((c.fov * Math.PI) / 360),
      near = c.near,
      far = c.far,
      O = c.ortho;
    this.tick++;
    mul4(this.vp, this.lens(c, asp, gl), viewM(c.eye, B));
    const put = (k, x, y, z, q) => {
        F[k] = x;
        F[k + 1] = y;
        F[k + 2] = z;
        F[k + 3] = q;
      },
      L = this.look,
      S = this.set,
      s = this.sunDir,
      G = this.fog,
      on = S.shadows && this.sunShadow && this.sunCol[0] + this.sunCol[1] + this.sunCol[2] > 0,
      n = on ? S.cascades : 0,
      I = this.gi,
      A = this.air,
      Wd = this.wind;
    put(AT.cam, ...c.eye, this.time);
    put(AT.right, ...r, O ? (-O * asp) / 2 : t * asp);
    put(AT.up, ...u, O ? O / 2 : t);
    put(AT.fwd, ...f, near);
    put(AT.sunDir, ...s, this.sunSize);
    put(AT.sunCol, ...this.sunCol, n);
    put(AT.fogCol, ...G.color, G.density);
    put(AT.fog, G.height, G.base, G.start, G.sun);
    put(AT.misc, w, h, L.exposure, this.wet);
    put(AT.env, this.env.light, 5, this.env.background, this.env.blur);
    put(AT.look, L.tone, L.contrast, L.saturation, L.warmth);
    put(AT.grade, L.bloom > 0 ? L.threshold : 9, 0, 0, far);
    put(AT.shadow, 1 / S.shadowSize, 1, 1, S.shadowDistance);
    put(AT.wind, ...Wd);
    if (I?.on) {
      put(AT.gi0, ...I.lo, I.on);
      put(AT.gi1, 1 / I.step[0], 1 / I.step[1], 1 / I.step[2], I.power);
      put(AT.gi2, ...I.n, 0);
    } else put(AT.gi0, 0, 0, 0, 0);
    if (A) put(AT.air, A.power, A.far, A.height, A.even);
    else put(AT.air, 0, 0, 0, 0);
    put(AT.clip, 0, 0, 0, 0);
    const V = this.views,
      cam = (V[0] ||= { data: new Float32Array(32), vp: this.vp, bias: 0, layer: -1 });
    cam.vp = this.vp;
    cam.eye = O ? [-f[0], -f[1], -f[2], 0] : [...c.eye, 1];
    this.viewCount = 1;
    const lodCam = O ? [c.eye[0] - f[0] * 1e5, c.eye[1] - f[1] * 1e5, c.eye[2] - f[2] * 1e5, 2e5 / O] : [...c.eye, 1 / t];
    const px = Math.max(0.5, (h * (S.scale || 1)) / 360);
    lodCam[3] *= S.lodBias * px;
    this.planes(cam, this.vp, c, f, lodCam);
    this.flags(cam, 65536, S.minSize ?? Math.min(0.0033, 0.0012 * px), 0); // sizes are in real pixels, so sharper screens get rounder shapes
    // Has anything that casts a shadow changed? If not, last picture's shadows are still right.
    const busy =
      this.moved ||
      this.itHi >= this.itLo ||
      this.layoutDirty ||
      this.anims.length > 0 ||
      this.poses.size > 0 ||
      this.fns.some(q => q.on && !q.list) ||
      this.sway();
    if (busy) this.stirred = this.tick;
    this.castN = n;
    if (n) {
      // cascades: steady boxes around slices of the view, snapped to whole shadow pixels
      const D = Math.min(S.shadowDistance, far),
        z0 = Math.max(near, 0.3),
        fL = [-s[0], -s[1], -s[2]],
        lr = norm(cross(fL, Math.abs(s[1]) > 0.99 ? [0, 0, 1] : [0, 1, 0])),
        lu = cross(lr, fL),
        k2 = (1 + asp * asp) * t * t,
        sp = [D, D, D, D],
        tx = [0, 0, 0, 0],
        every = S.shadowEvery || [1, 2, 3, 4];
      let a = z0;
      for (let i = 0; i < n; i++) {
        const q = (i + 1) / n,
          b = i === n - 1 ? D : 0.8 * z0 * (D / z0) ** q + 0.2 * (z0 + (D - z0) * q);
        let R, d;
        if (O) {
          d = (a + b) / 2;
          R = Math.hypot((b - a) / 2, O / 2, (O * asp) / 2);
        } else if (k2 * (b + a) >= b - a) {
          d = b;
          R = b * Math.sqrt(k2);
        } else {
          d = 0.5 * (a + b) * (1 + k2);
          R = 0.5 * Math.sqrt((b - a) ** 2 + 2 * (b * b + a * a) * k2 + (b + a) ** 2 * k2 * k2);
        }
        R = Math.ceil(R * 16) / 16;
        const C = [0, 1, 2].map(j => c.eye[j] + f[j] * d),
          X = dot(lr, C),
          Y = dot(lu, C),
          Zc = dot(fL, C),
          K = (this.casts[i] ||= { x: 1e9, y: 0, z: 0, R: 0, age: -1, at: -1, s: [0, 0, 0] }); // a little room to spare, so the box can stay put while the camera moves inside it
        const big = Math.ceil(R * (i ? 1.12 : 1.06) * 16) / 16,
          spare = K.R - R,
          turn = K.s[0] !== s[0] || K.s[1] !== s[1] || K.s[2] !== s[2],
          out =
            turn ||
            K.R !== big ||
            Math.abs(X - K.x) > spare ||
            Math.abs(Y - K.y) > spare ||
            Math.abs(Zc - K.z) > R * 0.5 + 4 ||
            K.age !== this.shadowAge;
        if (out) {
          const px = (2 * big) / S.shadowSize;
          K.R = big;
          K.x = Math.round(X / px) * px;
          K.y = Math.round(Y / px) * px;
          K.z = Zc;
          K.s = [...s];
          K.age = this.shadowAge;
        }
        const due = (K.due = out || (this.stirred > K.at && (this.tick + i) % (every[i] || 1) === 0)),
          Z = 2 * big + S.shadowDepth,
          zc = K.z - big - S.shadowDepth,
          M = this.shadowMatrix(i);
        if (due) K.at = this.tick;
        M.set([
          lr[0] / big,
          lu[0] / big,
          fL[0] / Z,
          0,
          lr[1] / big,
          lu[1] / big,
          fL[1] / Z,
          0,
          lr[2] / big,
          lu[2] / big,
          fL[2] / Z,
          0,
          -K.x / big,
          -K.y / big,
          -zc / Z,
          1,
        ]);
        this.boxView(M, i, lodCam, !due, [...s, 0]);
        sp[i] = b;
        tx[i] = (2 * big) / S.shadowSize;
        a = b;
      }
      put(AT.splits, ...sp);
      put(AT.texels, ...tx);
    }
    this.packLights(f, r, u, t, asp, n, lodCam, O);
    for (const e of this.eyes)
      if (e.on && (e.every < 2 || this.tick % e.every === 0 || !e.drawn)) this.look2(e, gl);
      else e.live = false;
  }
  // Another camera: a mirror, a small map, a second player. It shares the sun, the shadows and the lamps.
  look2(e, gl) {
    const F = (e.frame ||= new Float32Array(FRAME_FLOATS));
    F.set(this.frame);
    const c = e.camera,
      asp = e.w / e.h;
    let B = basis(c.eye, c.target, c.roll || 0),
      eye = c.eye;
    const P = this.lens(c, asp, gl);
    if (e.mirror) {
      // seen in a mirror: everything is flipped over its surface. The picture comes out left-right reversed, so shapes keep their front side
      const M = this.camera,
        N = e.mirror.n,
        D = e.mirror.d,
        flip = p => {
          const k = 2 * dot(p, N);
          return [p[0] - N[0] * k, p[1] - N[1] * k, p[2] - N[2] * k];
        },
        k = 2 * (dot(M.eye, N) + D),
        B0 = basis(M.eye, M.target, M.roll);
      eye = [0, 1, 2].map(i => M.eye[i] - N[i] * k);
      const fw = flip(B0[2]),
        up = flip(B0[1]);
      B = [cross(fw, up), up, fw];
      c.eye = eye;
      c.fov = M.fov;
      c.near = M.near;
      c.far = M.far;
      c.ortho = M.ortho;
      this.lens(c, this.frame[AT.misc] / this.frame[AT.misc + 1], gl);
      F.set([...N, D], AT.clip);
    }
    const [r, u, f] = B,
      t = Math.tan((c.fov * Math.PI) / 360),
      a2 = e.mirror ? this.frame[AT.misc] / this.frame[AT.misc + 1] : asp;
    mul4(F.subarray(0, 16), P, viewM(eye, B));
    const put = (k, x, y, z, q) => {
      F[k] = x;
      F[k + 1] = y;
      F[k + 2] = z;
      F[k + 3] = q;
    };
    put(AT.cam, ...eye, this.time);
    put(AT.right, ...r, c.ortho ? (-c.ortho * a2) / 2 : t * a2);
    put(AT.up, ...u, c.ortho ? c.ortho / 2 : t);
    put(AT.fwd, ...f, c.near);
    F[AT.misc] = e.w;
    F[AT.misc + 1] = e.h;
    F[AT.light] = Math.min(F[AT.light], 24);
    F[AT.light + 1] = 0;
    F[AT.grade] = 9;
    const v = (e.view ||= { data: new Float32Array(32) });
    v.vp = F.subarray(0, 16);
    v.eye = c.ortho ? [-f[0], -f[1], -f[2], 0] : [...eye, 1];
    this.planes(
      v,
      v.vp,
      { eye, near: c.near, far: c.far },
      f,
      c.ortho
        ? [eye[0] - f[0] * 1e5, eye[1] - f[1] * 1e5, eye[2] - f[2] * 1e5, (2e5 / c.ortho) * Math.max(0.5, e.h / 360)]
        : [...eye, Math.max(0.5, e.h / 360) / t],
    );
    this.flags(v, 65536 | (e.mirror ? 0 : 0), e.minSize ?? 0.004, e.mirror ? 1 : 0);
    e.live = true;
    e.drawn = true;
  }
  flags(v, mask, min, bias) {
    const u = (v.u ||= new Uint32Array(v.data.buffer));
    u[28] = this.items;
    u[29] = mask;
    v.data[30] = min;
    u[31] = bias;
  }
  shadowMatrix(i) {
    return this.frame.subarray(AT.shadowVP + i * 16, AT.shadowVP + i * 16 + 16);
  }
  boxView(M, layer, lodCam, skip, eye) {
    const v = (this.views[this.viewCount++] ||= { data: new Float32Array(32) }),
      p = v.data;
    v.vp = M;
    v.eye = eye;
    v.layer = layer;
    v.skip = !!skip;
    for (let i = 0; i < 6; i++) {
      const k = i & 1 ? -1 : 1,
        a = i >> 1,
        o = i * 4;
      for (let q = 0; q < 4; q++) p[o + q] = i === 4 ? M[q * 4 + 2] : M[q * 4 + 3] + k * M[q * 4 + a];
      const l = 1 / (Math.hypot(p[o], p[o + 1], p[o + 2]) || 1);
      for (let q = 0; q < 4; q++) p[o + q] *= l;
    }
    p.set(lodCam, 24);
    this.flags(v, 3 << 16, 0.003, 1);
  }
  packLights(f, r, u, t, asp, layers, lodCam, ortho) {
    const F = this.frame,
      eye = this.camera.eye,
      A = this.lights;
    if (!A.length) {
      this.lightCount = 0;
      this.layers = layers;
      this.clustered = false;
      F[AT.light] = F[AT.light + 1] = 0;
      return;
    }
    let n = 0,
      sh = layers;
    if (this.lightData.length < A.length * 16) this.lightData = new Float32Array(A.length * 32);
    const D = this.lightData,
      vis = (this._lv ||= []);
    for (const l of A) {
      if (!l.on || l.power <= 0 || n >= 255) continue;
      const d = [l.x - eye[0], l.y - eye[1], l.z - eye[2]],
        z = dot(d, f),
        R = l.radius;
      if (z + R < 0 || z - R > this.camera.far) continue;
      if (!ortho) {
        const x = Math.abs(dot(d, r)),
          y = Math.abs(dot(d, u));
        if (x - R * Math.hypot(1, t * asp) > Math.max(z, 0) * t * asp + R * 0.2 || y - R * Math.hypot(1, t) > Math.max(z, 0) * t + R * 0.2)
          continue;
      }
      const k = n * 16,
        c = l._c || (l._c = linear(l.color)),
        spot = l.type === 'spot';
      D[k] = l.x;
      D[k + 1] = l.y;
      D[k + 2] = l.z;
      D[k + 3] = 1 / (R * R);
      D[k + 4] = c[0] * l.power;
      D[k + 5] = c[1] * l.power;
      D[k + 6] = c[2] * l.power;
      D[k + 7] = spot ? 1 : 0;
      D[k + 13] = 0;
      if (spot) {
        const o = Math.cos(l.angle),
          q = Math.cos(l.angle * (1 - l.soft)),
          v = norm(l.dir);
        D[k + 8] = v[0];
        D[k + 9] = v[1];
        D[k + 10] = v[2];
        D[k + 11] = o;
        D[k + 12] = 1 / Math.max(q - o, 1e-3);
        if (l.shadow && this.set.shadows && sh < 8 && sh < layers + 4) {
          const p = [l.x, l.y, l.z],
            B = basis(p, [p[0] + v[0], p[1] + v[1], p[2] + v[2]]),
            e = 1 / Math.tan(Math.min(l.angle * 1.05, 1.5)),
            nr = Math.max(0.05, R * 0.01),
            M = this.shadowMatrix(sh);
          mul4(M, [e, 0, 0, 0, 0, e, 0, 0, 0, 0, R / (nr - R), -1, 0, 0, (nr * R) / (nr - R), 0], viewM(p, B));
          const key = p.join() + v.join() + R + l.angle + this.shadowAge + sh,
            due = l._key !== key || (this.stirred > (l._at ?? -1) && (this.tick + sh) % 2 === 0);
          if (due) {
            l._key = key;
            l._at = this.tick;
          }
          this.boxView(M, sh, lodCam, !due, [...p, 1]);
          D[k + 13] = sh++;
        }
      }
      const o = (vis[n] ||= {});
      o.z = z;
      o.x = dot(d, r);
      o.y = dot(d, u);
      o.R = R;
      n++;
    }
    this.lightCount = n;
    this.layers = sh;
    const near = 0.5,
      zf = Math.min(this.camera.far, 250),
      sc = 24 / Math.log2(zf / near),
      bi = -Math.log2(near) * sc,
      use = (this.clustered = n > 6 && !ortho);
    const a = AT.light;
    F[a] = n;
    F[a + 1] = use ? 1 : 0;
    F[a + 2] = sc;
    F[a + 3] = bi;
    if (!use) return;
    const cells = new Uint8Array(this.cells.buffer);
    cells.fill(0);
    for (let i = 0; i < n; i++) {
      const { x, y, z, R } = vis[i],
        z0 = Math.max(z - R, near),
        z1 = Math.max(z + R, near),
        s0 = clamp(Math.floor(Math.log2(z0) * sc + bi), 0, 23),
        s1 = clamp(Math.floor(Math.log2(z1) * sc + bi), 0, 23);
      for (let s = s0; s <= s1; s++) {
        const a = s ? 2 ** ((s - bi) / sc) : 1e-3,
          b = 2 ** ((s + 1 - bi) / sc),
          q = clamp(z, a, b) - z,
          e = R * R - q * q;
        if (e <= 0) continue;
        const g = Math.sqrt(e),
          lo = v => Math.min(v / a, v / b),
          hi = v => Math.max(v / a, v / b),
          tx = t * asp;
        const x0 = clamp(Math.floor(((lo(x - g) / tx) * 0.5 + 0.5) * 16), 0, 15),
          x1 = clamp(Math.floor(((hi(x + g) / tx) * 0.5 + 0.5) * 16), 0, 15),
          y0 = clamp(Math.floor((0.5 - (hi(y + g) / t) * 0.5) * 9), 0, 8),
          y1 = clamp(Math.floor((0.5 - (lo(y - g) / t) * 0.5) * 9), 0, 8);
        for (let v = y0; v <= y1; v++)
          for (let w = x0; w <= x1; w++) {
            const k = ((s * 9 + v) * 16 + w) * 16,
              m = cells[k];
            if (m < 15) {
              cells[k + 1 + m] = i;
              cells[k] = m + 1;
            }
          }
      }
    }
  }

  // ---------- finding things with a ray ----------
  raycast(o, d, max = 1e9, filter) {
    let best = null,
      dist = max,
      N = this.items,
      list = null;
    if (this.core && N > 64) {
      if (this.layoutDirty) this.layout();
      const out = (this.N.near ||= new Nums(this.core, 'u32', 65536)),
        x = this.core.x;
      N = x.touched(
        this.N.xf.at,
        this.N.it.at,
        this.items,
        this.N.info.at,
        o[0],
        o[1],
        o[2],
        d[0],
        d[1],
        d[2],
        Math.min(max, 1e8),
        out.at,
        65536,
      );
      list = out.v;
    }
    for (let q0 = 0; q0 < N; q0++) {
      if (list) list = this.N.near.v;
      const f = this.xf,
        t = this.it,
        i = list ? list[q0] : q0,
        k = i * 8;
      if (!(t[k + 4] & 65536)) continue;
      const e = t[k + 3],
        m = this.itemMesh[i];
      if (!m || (filter && !filter(e, i))) continue;
      const q = e * 8,
        s = f[q + 3],
        sx = this.itF[k] * s,
        sy = this.itF[k + 1] * s,
        sz = this.itF[k + 2] * s;
      if (!(sx && sy && sz)) continue;
      let Q = [f[q + 4], f[q + 5], f[q + 6], f[q + 7]];
      if (Q[3] > 1.5) Q = [0, Math.sin(Q[1] / 2), 0, Math.cos(Q[1] / 2)];
      const c = quat.rotate(Q, [m.center[0] * sx, m.center[1] * sy, m.center[2] * sz]),
        R = m.radius * Math.max(Math.abs(sx), Math.abs(sy), Math.abs(sz)),
        px = o[0] - f[q] - c[0],
        py = o[1] - f[q + 1] - c[1],
        pz = o[2] - f[q + 2] - c[2],
        b = px * d[0] + py * d[1] + pz * d[2],
        h = b * b - (px * px + py * py + pz * pz - R * R);
      if (h < 0 || -b - Math.sqrt(h) > dist || -b + Math.sqrt(h) < 0) continue;
      const I = [-Q[0], -Q[1], -Q[2], Q[3]],
        lo = quat.rotate(I, [o[0] - f[q], o[1] - f[q + 1], o[2] - f[q + 2]]),
        ld = quat.rotate(I, d),
        O = [lo[0] / sx, lo[1] / sy, lo[2] / sz],
        Dv = [ld[0] / sx, ld[1] / sy, ld[2] / sz],
        hit = m.skin ? rayBox(O, Dv, m.lo, m.hi, dist) : this.rayShape(m, O, Dv, dist);
      if (hit) {
        dist = hit.t;
        const n = hit.n && quat.rotate(Q, [hit.n[0] / sx, hit.n[1] / sy, hit.n[2] / sz]);
        best = {
          entity: e,
          item: i,
          distance: hit.t,
          point: [o[0] + d[0] * hit.t, o[1] + d[1] * hit.t, o[2] + d[2] * hit.t],
          normal: n ? norm(n) : [0, 1, 0],
        };
        if (dot(best.normal, d) > 0) best.normal = best.normal.map(v => -v);
      }
    }
    return best;
  }
  rayShape(m, O, D, dist) {
    // big shapes get a tree the first time they are touched
    if (!this.core || m.lods[0].count < 192 || !m.p) return rayMesh(m, O, D, dist);
    let T = this.trees.get(m);
    if (!T) this.trees.set(m, (T = new Tree(this.core, trianglesOf(m))));
    const h = T.ray(O, D, dist);
    if (!h) return null;
    const p = m.p,
      x = m.i,
      k = m.lods[0].first + h.id * 3,
      tri = [0, 1, 2].flatMap(c => [...p.subarray(x[k + c] * 3, x[k + c] * 3 + 3)]);
    return { t: h.t, n: faceNormal(tri, 0) };
  }
  // Ask both renderers to send everything again (used after the graphics device was lost).
  resend() {
    this.newMeshes = this.meshes.filter(Boolean);
    this.newTextures = this.textures.filter(Boolean);
    this.oldMeshes.length = this.oldTextures.length = 0;
    this.shadowAge++;
    if (this.gi) this.gi.fresh = true;
    for (const e of this.eyes) e.drawn = false;
    this.matLo = 0;
    this.matHi = this.mats.length - 1;
    this.itLo = 0;
    this.itHi = this.items - 1;
    this.touchRange(0, this.ents - 1);
    this.clipSent = 0;
    this.animDirty = true;
    this.partLo = 0;
    this.partHi = this.partMax - 1;
    this.skyDirty = true;
    this.layoutDirty = true;
    this.atlas.uploads = [...this.atlas.sheets];
    this.atlas.version++;
    for (const f of this.fns) f.fresh = true;
    for (const l of this.lists) l.dirty = l.fixedDirty = true;
  }
}

const DEF = {
  flat: false,
  wet: 1,
  values: null,
  water: false,
  color: '#fff',
  alpha: 1,
  rough: 0.55,
  metal: 0,
  glow: null,
  glowPower: 1,
  map: null,
  normalMap: null,
  roughMap: null,
  glowMap: null,
  aoMap: null,
  bump: 1,
  ao: 1,
  cut: 0,
  see: false,
  sides: 1,
  unlit: false,
  toon: 0,
  leaf: 0,
  coat: 0,
  coatRough: 0.08,
  tile: [1, 1],
  offset: [0, 0],
  surface: null,
  shape: null,
};
export class Material {
  constructor(world, id) {
    Object.defineProperties(this, {
      world: { value: world },
      id: { value: id },
      v: { value: { ...DEF } },
      flags: { value: -1, writable: true },
      uses: { value: 0, writable: true },
      names: { value: null, writable: true },
      ghost: { value: null, writable: true },
      auto: { value: false, writable: true },
      eye: { value: null, writable: true },
      texset: { value: null, writable: true },
      hook: { value: 0, writable: true },
    });
  }
  set(p) {
    for (const k in p)
      if (k in DEF) this.v[k] = k === 'tile' || k === 'offset' ? (Array.isArray(p[k]) ? p[k] : [p[k], p[k]]) : p[k];
      else if (k !== 'name') console.warn(`Tachyon: materials have no "${k}". Try ${Object.keys(DEF).join(', ')}.`);
    this.sync();
    return this;
  }
  sync() {
    const v = this.v,
      w = this.world,
      t = [v.map || w.white, v.normalMap || w.flat, v.roughMap || w.white, v.glowMap || w.white, v.aoMap || w.white],
      tex = t.some((x, i) => x !== (i === 1 ? w.flat : w.white)),
      maps = t.some((x, i) => i && x !== (i === 1 ? w.flat : w.white)),
      nk = v.values ? Object.keys(v.values).join() : '';
    if (v.surface !== this._s || v.shape !== this._h || nk !== this._n) {
      this._s = v.surface;
      this._h = v.shape;
      this._n = nk;
      this.hook = v.surface || v.shape ? w.hook(v.surface, v.shape, this) : 0;
      if (!this.hook) this.names = v.values ? Object.keys(v.values).slice(0, 8) : null;
    }
    const see = v.see || v.alpha < 1 || ((typeof v.color === 'string' || Array.isArray(v.color)) && linear(v.color)[3] < 1),
      flags =
        (tex || v.cut > 0 ? TEX : 0) |
        (v.cut > 0 ? MASK : see ? BLEND : 0) |
        (v.sides > 1 || v.leaf > 0 ? DOUBLE : 0) |
        (v.unlit ? UNLIT : 0) |
        (maps ? MAPS : 0) |
        (v.water ? WATER | BLEND : 0) |
        ((this.hook ||
          +(
            !maps &&
            !see &&
            !(v.cut > 0) &&
            !v.unlit &&
            !v.water &&
            !v.flat &&
            !v.glow &&
            !v.values &&
            v.rough >= 0.5 &&
            !v.metal &&
            !v.coat &&
            !v.toon &&
            !(v.leaf > 0) &&
            v.ao === 1 &&
            v.wet === 1 &&
            !this.eye
          )) <<
          8),
      set = w.texset(t),
      moved = this.flags !== -1 && (flags !== this.flags || set !== this.texset);
    this.flags = flags;
    this.texset = set;
    w.writeMaterial(this);
    if (moved) w.rebatch(this);
  }
}
for (const k in DEF)
  Object.defineProperty(Material.prototype, k, {
    get() {
      return this.v[k];
    },
    set(x) {
      this.set({ [k]: x });
    },
    enumerable: true,
  });

export function normals(p, i) {
  const n = new Float32Array(p.length),
    m = i ? i.length : p.length / 3;
  for (let k = 0; k < m; k += 3) {
    const a = (i ? i[k] : k) * 3,
      b = (i ? i[k + 1] : k + 1) * 3,
      c = (i ? i[k + 2] : k + 2) * 3,
      x = p[b] - p[a],
      y = p[b + 1] - p[a + 1],
      z = p[b + 2] - p[a + 2],
      u = p[c] - p[a],
      v = p[c + 1] - p[a + 1],
      w = p[c + 2] - p[a + 2],
      q = y * w - z * v,
      r = z * u - x * w,
      s = x * v - y * u;
    for (const o of [a, b, c]) {
      n[o] += q;
      n[o + 1] += r;
      n[o + 2] += s;
    }
  }
  for (let k = 0; k < n.length; k += 3) {
    const l = Math.hypot(n[k], n[k + 1], n[k + 2]);
    if (l > 1e-12) {
      n[k] /= l;
      n[k + 1] /= l;
      n[k + 2] /= l;
    } else n[k + 1] = 1;
  }
  return n;
}
function rayBox(o, d, lo, hi, max) {
  let a = 0,
    b = max,
    ax = 1,
    sg = -1;
  for (let k = 0; k < 3; k++) {
    const i = 1 / d[k];
    let t0 = (lo[k] - o[k]) * i,
      t1 = (hi[k] - o[k]) * i,
      s = -1;
    if (t0 > t1) {
      [t0, t1] = [t1, t0];
      s = 1;
    }
    if (t0 > a) {
      a = t0;
      ax = k;
      sg = s;
    }
    b = Math.min(b, t1);
    if (a > b) return null;
  }
  const n = [0, 0, 0];
  n[ax] = sg;
  return { t: a, n };
}
function rayMesh(m, o, d, max) {
  const p = m.p,
    I = m.i,
    L = m.lods[0];
  let best = max,
    hit = null;
  if (L.count > 3000 && !rayBox(o, d, m.lo, m.hi, max)) return null;
  for (let k = L.first, z = L.first + L.count; k < z; k += 3) {
    const a = I[k] * 3,
      b = I[k + 1] * 3,
      c = I[k + 2] * 3,
      ex = p[b] - p[a],
      ey = p[b + 1] - p[a + 1],
      ez = p[b + 2] - p[a + 2],
      fx = p[c] - p[a],
      fy = p[c + 1] - p[a + 1],
      fz = p[c + 2] - p[a + 2],
      hx = d[1] * fz - d[2] * fy,
      hy = d[2] * fx - d[0] * fz,
      hz = d[0] * fy - d[1] * fx,
      det = ex * hx + ey * hy + ez * hz;
    if (det > -1e-12 && det < 1e-12) continue;
    const i = 1 / det,
      sx = o[0] - p[a],
      sy = o[1] - p[a + 1],
      sz = o[2] - p[a + 2],
      u = (sx * hx + sy * hy + sz * hz) * i;
    if (u < 0 || u > 1) continue;
    const qx = sy * ez - sz * ey,
      qy = sz * ex - sx * ez,
      qz = sx * ey - sy * ex,
      v = (d[0] * qx + d[1] * qy + d[2] * qz) * i;
    if (v < 0 || u + v > 1) continue;
    const t = (fx * qx + fy * qy + fz * qz) * i;
    if (t > 1e-5 && t < best) {
      best = t;
      hit = { t, n: [ey * fz - ez * fy, ez * fx - ex * fz, ex * fy - ey * fx] };
    }
  }
  return hit;
}
