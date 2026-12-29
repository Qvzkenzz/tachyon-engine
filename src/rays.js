// Triangles sorted into a tree, so a ray only looks at the few it could hit. Used for picking, bounced light and path-finding.
import { Nums } from './core.js';
import { norm } from './math.js';
export class Tree {
  // tri: 9 numbers per triangle. info: 8 per triangle (normal, glow, colour, packed glow colour), only for light and floors
  constructor(core, tri, info) {
    const n = (this.n = tri.length / 9),
      x = core.x;
    this.core = core;
    this.info = info ? new Nums(core, 'f32', n * 8, info) : null;
    const T = new Nums(core, 'f32', Math.max(9, tri.length), tri),
      ids = new Nums(core, 'u32', n + 1),
      box = new Nums(core, 'f32', n * 6 + 6),
      leaves = new Nums(core, 'u32', n * 2 + 4);
    this.nodes = new Nums(core, 'f32', Math.max(1, n) * 16);
    this.count = n > 0 ? x.tree_build(T.at, n, ids.at, box.at, this.nodes.at, leaves.at) : 0;
    const L = this.count ? x.tree_leaves(leaves.at) : 0;
    this.packs = new Nums(core, 'f32', Math.max(1, L) * 40);
    if (L) x.tree_pack(T.at, ids.at, leaves.at, this.packs.at);
    for (const b of [T, ids, box, leaves]) b.free();
    this.head = new Nums(core, 'u32', 4);
    this.hit = new Nums(core, 'f32', 4);
    this.head.v.set([this.nodes.at, this.packs.at, this.info?.at || 0, this.count]);
  }
  get at() {
    return this.head.at;
  }
  ray(o, d, max = 1e9) {
    const h = this.hit;
    if (!this.core.x.ray(this.head.at, o[0], o[1], o[2], d[0], d[1], d[2], max, h.at)) return null;
    return { t: h.v[0], id: new Int32Array(h.v.buffer, h.at + 12, 1)[0] };
  }
  blocked(o, d, max = 1e9) {
    return !!this.core.x.blocked(this.head.at, o[0], o[1], o[2], d[0], d[1], d[2], max);
  }
  free() {
    for (const k of ['nodes', 'packs', 'info', 'head', 'hit']) {
      this[k]?.free();
      this[k] = null;
    }
  }
}
// The corners of one shape (its full version, or a simpler one), nine numbers per triangle.
export function trianglesOf(m, lod = 0) {
  const l = m.lods[Math.min(lod, m.lods.length - 1)],
    o = new Float32Array(l.count * 3),
    p = m.p,
    x = m.i;
  for (let k = 0; k < l.count; k++) {
    const v = x[l.first + k] * 3;
    o[k * 3] = p[v];
    o[k * 3 + 1] = p[v + 1];
    o[k * 3 + 2] = p[v + 2];
  }
  return o;
}
export function faceNormal(p, k) {
  const a = [p[k + 3] - p[k], p[k + 4] - p[k + 1], p[k + 5] - p[k + 2]],
    b = [p[k + 6] - p[k], p[k + 7] - p[k + 1], p[k + 8] - p[k + 2]];
  return norm([a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]);
}
