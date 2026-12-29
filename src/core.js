// The processor's side of the engine: a small WebAssembly program (core/core.c) and the memory it shares with JavaScript.
import bytes from './core-bytes.js';

const TYPES = { f32: Float32Array, u32: Uint32Array, i32: Int32Array, u8: Uint8Array, u16: Uint16Array };
export const program = () => Uint8Array.from(atob(bytes), c => c.charCodeAt(0));
export class Core {
  static make() {
    try {
      const memory = new WebAssembly.Memory({ initial: 256 }),
        x = new WebAssembly.Instance(new WebAssembly.Module(program()), { env: { memory } }).exports;
      return new Core(memory, x);
    } catch {
      return null;
    } // an old browser, or a page that doesn't allow WebAssembly: plain JavaScript does the work instead
  }
  constructor(memory, x) {
    this.memory = memory;
    this.x = x;
    this.top = (x.__heap_base.value + 63) & ~63;
    this.spare = new Map();
    this.live = new Set();
    this.used = 0;
  }
  // Memory is handed out in sizes of 64, 128, 256... so that what is given back fits the next one who asks.
  take(size) {
    const s = 64 << Math.max(0, 32 - Math.clz32(Math.max(0, Math.ceil(size / 64) - 1))),
      bin = this.spare.get(s);
    this.used += s;
    if (bin?.length) return bin.pop();
    const at = this.top;
    this.top += s;
    const have = this.memory.buffer.byteLength;
    if (this.top > have) {
      this.memory.grow(Math.ceil(Math.max(this.top - have, Math.min(have, 1 << 27)) / 65536));
      for (const v of this.live) v.look();
    }
    return at;
  }
  give(at, size) {
    const s = 64 << Math.max(0, 32 - Math.clz32(Math.max(0, Math.ceil(size / 64) - 1)));
    this.used -= s;
    let b = this.spare.get(s);
    if (!b) this.spare.set(s, (b = []));
    b.push(at);
  }
}
// A list of numbers that the core can reach. When memory grows, every view on it is made again, so always read it as .v
export class Nums {
  constructor(core, type, n, keep) {
    this.core = core;
    this.T = TYPES[type];
    this.n = n;
    this.at = 0;
    if (core) {
      this.at = core.take(n * this.T.BYTES_PER_ELEMENT);
      core.live.add(this);
      this.look();
      this.v.fill(0);
    } else this.v = new this.T(n);
    if (keep) this.v.set(keep.length > n ? keep.subarray(0, n) : keep);
  }
  look() {
    this.v = new this.T(this.core.memory.buffer, this.at, this.n);
    this.on?.(this.v);
  }
  grow(n) {
    if (n <= this.n) return this;
    if (!this.core) {
      const b = new this.T(n);
      b.set(this.v);
      this.v = b;
      this.n = n;
      this.on?.(b);
      return this;
    }
    const old = this.at,
      was = this.n,
      at = this.core.take(n * this.T.BYTES_PER_ELEMENT);
    this.at = at;
    this.n = n;
    const o = this.core.memory.buffer;
    new Uint8Array(o, at, n * this.T.BYTES_PER_ELEMENT).fill(0).set(new Uint8Array(o, old, was * this.T.BYTES_PER_ELEMENT));
    this.core.give(old, was * this.T.BYTES_PER_ELEMENT);
    this.look();
    return this;
  }
  free() {
    if (this.core && this.at) {
      this.core.give(this.at, this.n * this.T.BYTES_PER_ELEMENT);
      this.core.live.delete(this);
      this.at = 0;
    }
    this.v = null;
  }
}
