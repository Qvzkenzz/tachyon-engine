// Loads .glb and .gltf models: shapes, pictures, materials, skeletons and animation.
// Animation is baked to frames when the model loads, so playing it costs the CPU nothing.
import { mul4, invert4, quat, clamp } from './math.js';
import { normals } from './world.js';
import { mean } from './looks.js';

const SIZE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16, MAT3: 9, MAT2: 4 },
  TYPE = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array },
  DIV = { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535, 5125: 4294967295 };
const srgb = v => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055),
  trs = (t, r, s) => {
    const [x, y, z, w] = r,
      a = x * x,
      b = y * y,
      c = z * z;
    return [
      (1 - 2 * (b + c)) * s[0],
      2 * (x * y + z * w) * s[0],
      2 * (x * z - y * w) * s[0],
      0,
      2 * (x * y - z * w) * s[1],
      (1 - 2 * (a + c)) * s[1],
      2 * (y * z + x * w) * s[1],
      0,
      2 * (x * z + y * w) * s[2],
      2 * (y * z - x * w) * s[2],
      (1 - 2 * (a + b)) * s[2],
      0,
      t[0],
      t[1],
      t[2],
      1,
    ];
  };
const I4 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
export class Model {
  constructor(o) {
    Object.assign(this, { parts: [], clips: new Map(), skin: null, lo: [0, 0, 0], hi: [0, 0, 0], name: '' }, o);
  }
  get width() {
    return this.hi[0] - this.lo[0];
  }
  get height() {
    return this.hi[1] - this.lo[1];
  }
  get depth() {
    return this.hi[2] - this.lo[2];
  }
  // Give its memory back. Things made from it have to be removed first.
  free() {
    const W = this.world,
      T = new Set();
    for (const p of this.parts) {
      if (p.mesh.uses) {
        console.warn(`Tachyon: "${this.name}" is still in use, so its memory can't be given back yet.`);
        return false;
      }
    }
    for (const p of this.parts) {
      W.dropMesh(p.mesh);
      for (const k of ['map', 'normalMap', 'roughMap', 'glowMap', 'aoMap']) if (p.mat.v[k]) T.add(p.mat.v[k]);
      W.dropMaterial(p.mat);
    }
    const kept = new Set(W.mats.filter(Boolean).flatMap(m => [m.v.map, m.v.normalMap, m.v.roughMap, m.v.glowMap, m.v.aoMap]));
    for (const t of T) if (!kept.has(t)) W.dropTexture(t);
    for (const c of this.clips.values()) W.freeClips.push({ at: c.at * 4, n: c.frames * c.joints * 12 });
    for (const [k, v] of this.app.assets)
      v.then?.(m => {
        if (m === this) this.app.assets.delete(k);
      });
    this.parts = [];
    this.clips.clear();
    return true;
  }
}
let tools;
export const meshTools = () =>
  (tools ||= import(meshTools.url || './tachyon-mesh.js')
    .then(async m => {
      await Promise.all([m.simplifier.ready, m.decoder.ready]);
      return m;
    })
    .catch(() => null));

// Simpler versions for when a shape is far away.
export async function simplify(geo, min = 1200) {
  if (geo.lods || geo.i.length / 3 < min) return geo;
  const m = await meshTools();
  if (!m) return geo;
  const n = geo.p.length / 3,
    P = Float32Array.from(geo.p),
    I = Uint32Array.from(geo.i),
    A = new Float32Array(n * 5),
    N = geo.n || normals(P, I);
  for (let k = 0; k < n; k++) {
    A.set([N[k * 3], N[k * 3 + 1], N[k * 3 + 2], geo.uv ? geo.uv[k * 2] : 0, geo.uv ? geo.uv[k * 2 + 1] : 0], k * 5);
  }
  geo.lods = [];
  geo.lodAt = [0, 0, 0];
  let cur = I;
  [0.45, 0.16, 0.05].forEach((f, k) => {
    try {
      const [i, e] = m.simplifier.simplifyWithAttributes(
        cur,
        P,
        3,
        A,
        5,
        [0.5, 0.5, 0.5, 0.2, 0.2],
        null,
        Math.max(36, Math.floor((I.length * f) / 3) * 3),
        0.12,
      );
      if (i.length < cur.length * 0.85) {
        cur = i;
        geo.lods.push({ i });
        geo.lodAt[geo.lods.length - 1] = clamp(0.0026 / Math.max(e, 1e-4), 0.012, 0.55);
      }
    } catch {}
  });
  for (let k = 1; k < 3; k++) geo.lodAt[k] = Math.min(geo.lodAt[k], geo.lodAt[k - 1] * 0.6);
  if (!geo.lods.length) delete geo.lods;
  return geo;
}

export async function loadGLTF(app, src, o = {}) {
  const W = app.world;
  let bin = src,
    base = '';
  if (typeof src === 'string') {
    base = new URL(src, location.href).href;
    const r = await fetch(src);
    if (!r.ok) throw new Error(`Tachyon: could not load ${src} (${r.status}).`);
    bin = await r.arrayBuffer();
  }
  let J,
    chunk = null;
  const dv = new DataView(bin);
  if (dv.getUint32(0, true) === 0x46546c67) {
    let at = 12;
    while (at < bin.byteLength) {
      const n = dv.getUint32(at, true),
        t = dv.getUint32(at + 4, true);
      if (t === 0x4e4f534a) J = JSON.parse(new TextDecoder().decode(new Uint8Array(bin, at + 8, n)));
      else if (t === 0x004e4942) chunk = new Uint8Array(bin, at + 8, n);
      at += 8 + n;
    }
  } else J = JSON.parse(new TextDecoder().decode(bin));
  for (const x of J.extensionsRequired || [])
    if (/draco|basisu/i.test(x))
      throw new Error(
        `Tachyon: this model uses ${x}, which isn't supported. Export it without Draco or KTX2 compression (meshopt compression is fine).`,
      );
  const get = async u => {
      const r = await fetch(u.startsWith('data:') ? u : new URL(u, base).href);
      if (!r.ok) throw new Error(`Tachyon: could not load ${u}.`);
      return new Uint8Array(await r.arrayBuffer());
    },
    buffers = await Promise.all(
      (J.buffers || []).map(b => (b.uri ? get(b.uri) : b.extensions?.EXT_meshopt_compression?.fallback ? null : chunk)),
    );
  const packed = (J.bufferViews || []).some(v => v.extensions?.EXT_meshopt_compression || v.extensions?.KHR_meshopt_compression),
    dec = packed ? (await meshTools())?.decoder : null;
  if (packed && !dec) throw new Error('Tachyon: this model is compressed and needs tachyon-mesh.js next to the engine.');
  const views = (J.bufferViews || []).map(v => {
    const c = v.extensions?.EXT_meshopt_compression || v.extensions?.KHR_meshopt_compression;
    if (c) {
      const out = new Uint8Array(c.count * c.byteStride),
        s = buffers[c.buffer];
      dec.decodeGltfBuffer(out, c.count, c.byteStride, s.subarray(c.byteOffset || 0, (c.byteOffset || 0) + c.byteLength), c.mode, c.filter);
      return out;
    }
    const b = buffers[v.buffer];
    return b.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength);
  });
  const read = (i, int) => {
    // accessor -> tightly packed array
    const a = J.accessors[i],
      n = SIZE[a.type],
      T = TYPE[a.componentType],
      out = new (int ? Uint32Array : Float32Array)(a.count * n),
      d = a.normalized ? 1 / DIV[a.componentType] : 1,
      pull = (view, off, count, stride, put) => {
        const v = views[view],
          w = T.BYTES_PER_ELEMENT,
          D = new DataView(v.buffer, v.byteOffset, v.byteLength),
          g = { 5120: 'getInt8', 5121: 'getUint8', 5122: 'getInt16', 5123: 'getUint16', 5125: 'getUint32', 5126: 'getFloat32' }[
            a.componentType
          ],
          s = stride || w * n;
        for (let k = 0; k < count; k++)
          for (let c = 0; c < n; c++) put(k, c, Math.max(D[g](off + k * s + c * w, true) * d, a.normalized ? -1 : -Infinity));
      };
    if (a.bufferView != null)
      pull(a.bufferView, a.byteOffset || 0, a.count, J.bufferViews[a.bufferView].byteStride, (k, c, v) => {
        out[k * n + c] = v;
      });
    if (a.sparse) {
      const s = a.sparse,
        iv = views[s.indices.bufferView],
        S = TYPE[s.indices.componentType],
        idx = new S(iv.slice(s.indices.byteOffset || 0, (s.indices.byteOffset || 0) + s.count * S.BYTES_PER_ELEMENT).buffer);
      pull(s.values.bufferView, s.values.byteOffset || 0, s.count, 0, (k, c, v) => {
        out[idx[k] * n + c] = v;
      });
    }
    return out;
  };
  // pictures: loaded once per use as colour or data
  const texs = new Map(),
    tex = (t, data) => {
      if (!t) return null;
      const key = t.index + (data ? 'd' : 'c');
      if (!texs.has(key)) {
        const d = J.textures[t.index],
          im = J.images[d.source ?? d.extensions?.EXT_texture_webp?.source],
          s = J.samplers?.[d.sampler] || {},
          T = W.addTexture(
            { data: new Uint8Array(data ? [128, 128, 255, 255] : [200, 200, 200, 255]), width: 1, height: 1 },
            { data, wrap: { 33071: 'clamp', 33648: 'mirror' }[s.wrapS] || 'repeat', pixel: s.magFilter === 9728 },
          );
        texs.set(key, T);
        jobs.push(
          (async () => {
            const bytes = im.uri ? await get(im.uri) : views[im.bufferView],
              file = new Blob([bytes], { type: im.mimeType || 'image/png' }),
              open = async () => {
                const b = await fit(
                  await createImageBitmap(file, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }),
                  app.maxTexture,
                );
                if (!data) mean(Object.assign(T, { source: b }));
                T.busy = true;
                W.setTexture(T, b);
                T.busy = false;
                T.version = 1;
                app.wake();
              };
            T.again = () => {
              if (T.going) return;
              T.going = true;
              open()
                .catch(e => console.warn('Tachyon: a picture in the model could not be read again.', e))
                .finally(() => {
                  T.going = false;
                });
            };
            await open();
          })().catch(e => console.warn('Tachyon: a picture in the model failed to load.', e)),
        );
      }
      return texs.get(key);
    },
    jobs = [];
  const mats = (J.materials || []).map(m => {
    const p = m.pbrMetallicRoughness || {},
      x = m.extensions || {},
      f = p.baseColorFactor || [1, 1, 1, 1],
      tr = (p.baseColorTexture || m.normalTexture || {}).extensions?.KHR_texture_transform,
      g = m.emissiveFactor || [0, 0, 0],
      glass = x.KHR_materials_transmission?.transmissionFactor || 0,
      gs = Math.max(...g);
    return W.addMaterial({
      color: [srgb(f[0]), srgb(f[1]), srgb(f[2]), 1],
      alpha: glass ? Math.min(f[3], 1 - glass * 0.8) : m.alphaMode === 'BLEND' ? f[3] : 1,
      see: m.alphaMode === 'BLEND' || glass > 0,
      cut: m.alphaMode === 'MASK' ? (m.alphaCutoff ?? 0.5) : 0,
      rough: p.roughnessFactor ?? 1,
      metal: p.metallicFactor ?? 1,
      map: tex(p.baseColorTexture),
      roughMap: tex(p.metallicRoughnessTexture, true),
      normalMap: tex(m.normalTexture, true),
      bump: m.normalTexture?.scale ?? 1,
      aoMap: tex(m.occlusionTexture, true),
      ao: m.occlusionTexture?.strength ?? 1,
      glow: gs > 0 ? g.map(srgb) : null,
      glowMap: tex(m.emissiveTexture),
      glowPower: x.KHR_materials_emissive_strength?.emissiveStrength ?? 1,
      sides: m.doubleSided ? 2 : 1,
      unlit: !!x.KHR_materials_unlit,
      coat: x.KHR_materials_clearcoat?.clearcoatFactor || 0,
      coatRough: x.KHR_materials_clearcoat?.clearcoatRoughnessFactor || 0,
      tile: tr?.scale || [1, 1],
      offset: tr?.offset || [0, 0],
    });
  });
  let plain;
  const matOf = i => mats[i] || (plain ||= W.addMaterial({ rough: 0.8 }));

  // the family tree of nodes
  const N = (J.nodes || []).map(n => {
    let t = n.translation || [0, 0, 0],
      r = n.rotation || [0, 0, 0, 1],
      s = n.scale || [1, 1, 1];
    if (n.matrix) {
      const m = n.matrix,
        l = [0, 4, 8].map(k => Math.hypot(m[k], m[k + 1], m[k + 2]));
      if (m[0] * (m[5] * m[10] - m[6] * m[9]) - m[4] * (m[1] * m[10] - m[2] * m[9]) + m[8] * (m[1] * m[6] - m[2] * m[5]) < 0) l[0] = -l[0];
      t = [m[12], m[13], m[14]];
      s = l;
      r = quat.fromAxes(...[0, 4, 8].map((k, i) => [m[k] / l[i], m[k + 1] / l[i], m[k + 2] / l[i]]));
    }
    return { t, r, s, up: -1, n };
  });
  N.forEach((n, i) =>
    (n.n.children || []).forEach(c => {
      N[c].up = i;
    }),
  );
  const order = [],
    seen = new Set(),
    visit = i => {
      order.push(i);
      seen.add(i);
      (N[i].n.children || []).forEach(visit);
    };
  ((J.scenes || [])[J.scene || 0]?.nodes || N.map((_, i) => i).filter(i => N[i].up < 0)).forEach(visit);
  const pose = (T, R, S) => {
      const G = [];
      for (const i of order) {
        const L = trs(T[i] || N[i].t, R[i] || N[i].r, S[i] || N[i].s);
        G[i] = N[i].up >= 0 && G[N[i].up] ? mul4(new Float64Array(16), G[N[i].up], L) : L;
      }
      return G;
    },
    rest = pose([], [], []);
  const animated = !!(J.animations?.length || J.skins?.length) && o.still !== true,
    joints = [],
    jointOf = new Map(),
    joint = (node, ibm, key) => {
      if (!jointOf.has(key)) {
        jointOf.set(key, joints.length);
        joints.push({ node, ibm });
      }
      return jointOf.get(key);
    };
  const moving = new Set();
  if (animated) {
    for (const a of J.animations || []) for (const c of a.channels) moving.add(c.target.node);
  }
  const lead = i => {
    let r = -1;
    for (let k = i; k >= 0; k = N[k].up)
      if (moving.has(k)) {
        r = i;
        break;
      }
    return r;
  };
  // gather corners, one bucket per material
  const buckets = new Map(),
    lo = [1e30, 1e30, 1e30],
    hi = [-1e30, -1e30, -1e30];
  for (const i of order) {
    const nd = N[i].n;
    if (nd.mesh == null) continue;
    const sk = animated && nd.skin != null ? J.skins[nd.skin] : null,
      G = rest[i];
    let map = null,
      still = 0;
    if (sk) {
      const ib = sk.inverseBindMatrices != null ? read(sk.inverseBindMatrices) : null;
      map = sk.joints.map((j, k) => joint(j, ib ? Array.from(ib.subarray(k * 16, k * 16 + 16)) : I4, nd.skin + ':' + k));
    } else if (animated) {
      const q = lead(i);
      still = q >= 0 ? joint(i, I4, 'n' + i) : joint(-1, I4, 'root');
      if (q < 0) map = null;
    }
    for (const pr of J.meshes[nd.mesh].primitives) {
      if ((pr.mode ?? 4) !== 4) continue;
      const A = pr.attributes,
        p = read(A.POSITION),
        idx = pr.indices != null ? read(pr.indices, true) : Uint32Array.from({ length: p.length / 3 }, (_, k) => k),
        nr = A.NORMAL != null ? read(A.NORMAL) : normals(p, idx),
        uv = A.TEXCOORD_0 != null ? read(A.TEXCOORD_0) : null,
        col = A.COLOR_0 != null ? read(A.COLOR_0) : null,
        cn = col ? SIZE[J.accessors[A.COLOR_0].type] : 0,
        jj = map && A.JOINTS_0 != null ? read(A.JOINTS_0, true) : null,
        ww = map && A.WEIGHTS_0 != null ? read(A.WEIGHTS_0) : null,
        n = p.length / 3,
        bake = !animated || (!sk && lead(i) < 0);
      if (bake) {
        const M = G,
          Q = invert4(M);
        for (let k = 0; k < n; k++) {
          const [x, y, z] = [p[k * 3], p[k * 3 + 1], p[k * 3 + 2]],
            [a, b, c] = [nr[k * 3], nr[k * 3 + 1], nr[k * 3 + 2]];
          p[k * 3] = M[0] * x + M[4] * y + M[8] * z + M[12];
          p[k * 3 + 1] = M[1] * x + M[5] * y + M[9] * z + M[13];
          p[k * 3 + 2] = M[2] * x + M[6] * y + M[10] * z + M[14];
          const u = Q[0] * a + Q[1] * b + Q[2] * c,
            v = Q[4] * a + Q[5] * b + Q[6] * c,
            w = Q[8] * a + Q[9] * b + Q[10] * c,
            l = Math.hypot(u, v, w) || 1;
          nr[k * 3] = u / l;
          nr[k * 3 + 1] = v / l;
          nr[k * 3 + 2] = w / l;
        }
        if (M[0] * (M[5] * M[10] - M[6] * M[9]) - M[4] * (M[1] * M[10] - M[2] * M[9]) + M[8] * (M[1] * M[6] - M[2] * M[5]) < 0)
          for (let k = 0; k < idx.length; k += 3) {
            const t = idx[k];
            idx[k] = idx[k + 1];
            idx[k + 1] = t;
          }
      }
      let B = buckets.get(pr.material ?? -1);
      if (!B) buckets.set(pr.material ?? -1, (B = { p: [], n: [], uv: [], c: [], j: [], w: [], i: [], v: 0, col: false }));
      B.p.push(p);
      B.n.push(nr);
      B.uv.push(uv || new Float32Array(n * 2));
      if (col) B.col = true;
      const C = new Float32Array(n * 4).fill(1);
      if (col) for (let k = 0; k < n; k++) for (let c = 0; c < cn; c++) C[k * 4 + c] = col[k * cn + c];
      B.c.push(C);
      (pr.targets || []).forEach((t, q) => {
        if (t.POSITION == null) return;
        const D = read(t.POSITION),
          nm = J.meshes[nd.mesh].extras?.targetNames?.[q] || 'shape ' + (q + 1),
          I = [],
          V = [];
        for (let k = 0; k < n; k++) {
          let x = D[k * 3],
            y = D[k * 3 + 1],
            z = D[k * 3 + 2];
          if (Math.abs(x) + Math.abs(y) + Math.abs(z) < 1e-6) continue;
          if (bake) [x, y, z] = [G[0] * x + G[4] * y + G[8] * z, G[1] * x + G[5] * y + G[9] * z, G[2] * x + G[6] * y + G[10] * z];
          I.push(k + B.v);
          V.push(x, y, z);
        }
        const T = (B.t ||= new Map()).get(nm) || { name: nm, i: [], d: [] };
        T.i.push(...I);
        T.d.push(...V);
        B.t.set(nm, T);
      });
      if (animated) {
        const jo = new Uint16Array(n * 4),
          we = new Float32Array(n * 4);
        for (let k = 0; k < n; k++) {
          if (jj) {
            let s = 0;
            for (let c = 0; c < 4; c++) {
              jo[k * 4 + c] = map[jj[k * 4 + c]] ?? 0;
              we[k * 4 + c] = ww[k * 4 + c];
              s += we[k * 4 + c];
            }
            if (s > 0) for (let c = 0; c < 4; c++) we[k * 4 + c] /= s;
            else we[k * 4] = 1;
          } else {
            jo[k * 4] = still;
            we[k * 4] = 1;
          }
        }
        B.j.push(jo);
        B.w.push(we);
      }
      B.i.push(idx.map(x => x + B.v));
      B.v += n;
    }
  }
  const flat = (l, T) => {
    const o = new T(l.reduce((a, x) => a + x.length, 0));
    let k = 0;
    for (const x of l) {
      o.set(x, k);
      k += x.length;
    }
    return o;
  };
  // joints -> baked frames, 12 numbers each
  const JN = joints.length;
  if (JN > 256) console.warn(`Tachyon: this model has ${JN} moving parts; only 256 are supported, so some may look wrong.`);
  const skinM = G => {
    const d = new Float32Array(JN * 12),
      M = new Float64Array(16);
    joints.forEach((j, k) => {
      const m = j.node < 0 ? I4 : mul4(M, G[j.node], j.ibm);
      for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) d[k * 12 + r * 4 + c] = m[c * 4 + r];
    });
    return d;
  };
  const clips = new Map();
  let skin = null,
    restM = null,
    radius = 0,
    center = null;
  if (animated && JN) {
    restM = skinM(rest);
    clips.set('rest', { name: 'rest', at: W.addClip(restM), frames: 1, fps: 1, joints: JN, duration: 0 });
    const far = [];
    for (const [ai, a] of (J.animations || []).entries()) {
      const ch = a.channels
          .filter(c => c.target.node != null && c.target.path !== 'weights')
          .map(c => {
            const s = a.samplers[c.sampler];
            return {
              node: c.target.node,
              path: c.target.path,
              t: read(s.input),
              v: read(s.output),
              mode: s.interpolation || 'LINEAR',
              n: c.target.path === 'rotation' ? 4 : 3,
              k: 0,
            };
          }),
        end = Math.max(...ch.map(c => c.t[c.t.length - 1]), 1e-3),
        fps = Math.min(30, Math.max(12, o.fps || 30)),
        frames = Math.max(2, Math.round(end * fps) + 1),
        data = new Float32Array(frames * JN * 12);
      for (let f = 0; f < frames; f++) {
        const time = (f / (frames - 1)) * end,
          T = [],
          R = [],
          S = [];
        for (const c of ch) {
          const t = c.t,
            L = t.length;
          while (c.k < L - 2 && t[c.k + 1] <= time) c.k++;
          const k0 = c.k,
            k1 = Math.min(k0 + 1, L - 1),
            dt = t[k1] - t[k0],
            u = dt > 0 ? clamp((time - t[k0]) / dt) : 0,
            n = c.n;
          let v;
          if (c.mode === 'CUBICSPLINE') {
            const at = (k, w) => Array.from(c.v.subarray((k * 3 + w) * n, (k * 3 + w) * n + n)),
              p0 = at(k0, 1),
              m0 = at(k0, 2),
              p1 = at(k1, 1),
              m1 = at(k1, 0),
              u2 = u * u,
              u3 = u2 * u;
            v = p0.map(
              (_, i) => (2 * u3 - 3 * u2 + 1) * p0[i] + (u3 - 2 * u2 + u) * dt * m0[i] + (3 * u2 - 2 * u3) * p1[i] + (u3 - u2) * dt * m1[i],
            );
            if (n === 4) v = quat.normalize(v);
          } else {
            const A = Array.from(c.v.subarray(k0 * n, k0 * n + n)),
              B = Array.from(c.v.subarray(k1 * n, k1 * n + n));
            v = c.mode === 'STEP' ? A : n === 4 ? quat.slerp(A, B, u) : A.map((x, i) => x + (B[i] - x) * u);
          }
          (c.path === 'translation' ? T : c.path === 'rotation' ? R : S)[c.node] = v;
        }
        const G = pose(T, R, S);
        data.set(skinM(G), f * JN * 12);
        if (f % 3 === 0) for (const j of joints) if (j.node >= 0) far.push([G[j.node][12], G[j.node][13], G[j.node][14]]);
      }
      let nm = a.name || 'clip ' + ai;
      while (clips.has(nm)) nm += '+';
      clips.set(nm, { name: nm, at: W.addClip(data), frames, fps: (frames - 1) / end, joints: JN, duration: end });
    }
    skin = {
      joints: JN,
      names: joints.map(j => (j.node < 0 ? 'root' : J.nodes[j.node].name || 'bone ' + j.node)),
      bind: joints.map(j => {
        const m = invert4(j.ibm);
        return [m[0], m[4], m[8], m[12], m[1], m[5], m[9], m[13], m[2], m[6], m[10], m[14]];
      }),
    };
    skin.far = far;
    const seat = new Map(joints.map((j, k) => [j.node, k]).reverse());
    skin.up = joints.map(j => {
      for (let n = j.node < 0 ? -1 : N[j.node].up; n >= 0; n = N[n].up) if (seat.has(n)) return seat.get(n);
      return -1;
    });
  }
  const parts = [],
    geos = [];
  for (const [mi, B] of buckets) {
    const g = { p: flat(B.p, Float32Array), n: flat(B.n, Float32Array), uv: flat(B.uv, Float32Array), i: flat(B.i, Uint32Array) };
    if (B.col) g.c = flat(B.c, Float32Array);
    if (animated && JN) {
      g.j = flat(B.j, Uint16Array);
      g.w = flat(B.w, Float32Array);
    }
    const n = g.p.length / 3;
    let reach = 0;
    for (let k = 0; k < n; k++) {
      let [x, y, z] = [g.p[k * 3], g.p[k * 3 + 1], g.p[k * 3 + 2]];
      if (g.j) {
        const r = [0, 0, 0];
        for (let c = 0; c < 4; c++) {
          const w = g.w[k * 4 + c],
            q = g.j[k * 4 + c] * 12;
          if (w)
            for (let e = 0; e < 3; e++)
              r[e] += w * (restM[q + e * 4] * x + restM[q + e * 4 + 1] * y + restM[q + e * 4 + 2] * z + restM[q + e * 4 + 3]);
        }
        [x, y, z] = r;
        const jn = joints[g.j[k * 4]].node;
        if (jn >= 0) reach = Math.max(reach, Math.hypot(x - rest[jn][12], y - rest[jn][13], z - rest[jn][14]));
      }
      if (x < lo[0]) lo[0] = x;
      if (y < lo[1]) lo[1] = y;
      if (z < lo[2]) lo[2] = z;
      if (x > hi[0]) hi[0] = x;
      if (y > hi[1]) hi[1] = y;
      if (z > hi[2]) hi[2] = z;
    }
    g.reach = reach;
    if (B.t) g.morphs = [...B.t.values()];
    g.name = (typeof src === 'string' ? src.split('/').pop() : 'model') + ':' + mi;
    geos.push([g, matOf(mi)]);
  }
  center = [0, 1, 2].map(k => (lo[k] + hi[k]) / 2);
  radius = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2;
  for (const [g] of geos)
    if (g.j) {
      let r = radius;
      for (const f of skin.far) r = Math.max(r, Math.hypot(f[0] - center[0], f[1] - center[1], f[2] - center[2]) + g.reach);
      g.center = center;
      g.radius = r;
    }
  for (const [g, m] of geos) {
    if (o.lod !== false) await simplify(g);
    const mesh = W.addMesh(g);
    if (g.morphs) mesh.morphs = g.morphs.map(m => ({ name: m.name, i: Uint32Array.from(m.i), d: Float32Array.from(m.d) }));
    if (g.j) {
      mesh.lo = [...lo];
      mesh.hi = [...hi];
    }
    parts.push({ mesh, mat: m });
  }
  await Promise.all(jobs);
  return new Model({
    parts,
    clips,
    skin,
    lo,
    hi,
    name:
      typeof src === 'string'
        ? src
            .split('/')
            .pop()
            .replace(/\.\w+$/, '')
        : 'model',
    world: W,
    app,
  });
}
export async function fit(bmp, max = 4096) {
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  if (k === 1) return bmp;
  const b = await createImageBitmap(bmp, {
    resizeWidth: Math.round(bmp.width * k),
    resizeHeight: Math.round(bmp.height * k),
    resizeQuality: 'high',
    premultiplyAlpha: 'none',
  });
  bmp.close?.();
  return b;
}

// .hdr sky pictures (Radiance RGBE) -> half floats
export function parseHDR(buf, maxW = 2048) {
  const d = new Uint8Array(buf);
  let p = 0,
    line = '';
  const next = () => {
    line = '';
    while (d[p] !== 10) line += String.fromCharCode(d[p++]);
    p++;
    return line;
  };
  while (next() !== '') if (p > 4000) throw new Error('Tachyon: that is not a Radiance .hdr picture.');
  const m = /-Y (\d+) \+X (\d+)/.exec(next());
  if (!m) throw new Error('Tachyon: unusual .hdr layout.');
  const h = +m[1],
    w = +m[2],
    step = Math.max(1, Math.ceil(w / maxW)),
    W = Math.floor(w / step),
    H = Math.floor(h / step),
    out = new Uint16Array(W * H * 4),
    row = new Uint8Array(w * 4),
    f = new Float32Array(1),
    u = new Uint32Array(f.buffer),
    half = v => {
      if (v <= 0) return 0;
      f[0] = Math.min(v, 65000);
      const x = u[0],
        e = ((x >> 23) & 255) - 112;
      return e <= 0 ? 0 : (e << 10) | ((x >> 13) & 1023);
    };
  for (let y = 0; y < h; y++) {
    if (d[p] === 2 && d[p + 1] === 2 && ((d[p + 2] << 8) | d[p + 3]) === w) {
      p += 4;
      for (let c = 0; c < 4; c++)
        for (let x = 0; x < w;) {
          let n = d[p++];
          if (n > 128) {
            const v = d[p++];
            n -= 128;
            while (n--) row[x++ * 4 + c] = v;
          } else while (n--) row[x++ * 4 + c] = d[p++];
        }
    } else {
      for (let x = 0; x < w * 4; x++) row[x] = d[p++];
    }
    if (y % step || y / step >= H) continue;
    const Y = y / step;
    for (let X = 0; X < W; X++) {
      const k = X * step * 4,
        s = row[k + 3] ? 2 ** (row[k + 3] - 136) : 0,
        q = (Y * W + X) * 4;
      out[q] = half(row[k] * s);
      out[q + 1] = half(row[k + 1] * s);
      out[q + 2] = half(row[k + 2] * s);
      out[q + 3] = 15360;
    }
  }
  return { width: W, height: H, half: out };
}
