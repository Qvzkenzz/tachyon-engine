// Turns an update function into machine code that moves four things at a time, for browsers where the graphics chip can't do it.
// Every branch keeps a mask of the lanes that are in it, so ifs and loops work as they do in JavaScript.
const F = 0x43,
  V = 0x7b,
  I = 0x7f,
  leb = n => {
    const o = [];
    do {
      let b = n & 127;
      n >>>= 7;
      if (n) b |= 128;
      o.push(b);
    } while (n);
    return o;
  },
  sleb = n => {
    const o = [];
    for (;;) {
      const b = n & 127;
      n >>= 7;
      if ((n === 0 && !(b & 64)) || (n === -1 && b & 64)) {
        o.push(b);
        return o;
      }
      o.push(b | 128);
    }
  };
const fb = v => [...new Uint8Array(new Float32Array([v]).buffer)],
  str = s => [...leb(s.length), ...[...s].map(c => c.charCodeAt(0))],
  sec = (id, b) => [id, ...leb(b.length), ...b],
  vec = a => [...leb(a.length), ...a.flat()];
const S = op => [0xfd, ...leb(op)],
  C4 = v => {
    const b = fb(v);
    return [...S(12), ...b, ...b, ...b, ...b];
  },
  ONES = [...S(12), ...Array(16).fill(255)];
const OP = {
  add: S(0xe4),
  sub: S(0xe5),
  mul: S(0xe6),
  div: S(0xe7),
  min: S(0xe8),
  max: S(0xe9),
  abs: S(0xe0),
  neg: S(0xe1),
  sqrt: S(0xe3),
  ceil: S(0x67),
  floor: S(0x68),
  trunc: S(0x69),
  eq: S(0x41),
  ne: S(0x42),
  lt: S(0x43),
  gt: S(0x44),
  le: S(0x45),
  ge: S(0x46),
  not: S(0x4d),
  and: S(0x4e),
  andnot: S(0x4f),
  or: S(0x50),
  xor: S(0x51),
  sel: S(0x52),
  any: S(0x53),
  toI: S(0xf8),
  toF: S(0xfa),
  toFu: S(0xfb),
  iand: S(0x4e),
  shl: S(0xab),
  shr: S(0xac),
  shru: S(0xad),
};
// helpers that live in the core, and how many numbers they take
const HELPERS = {
    sin: 1,
    cos: 1,
    tan: 1,
    asin: 1,
    acos: 1,
    atan: 1,
    sinh: 1,
    cosh: 1,
    tanh: 1,
    exp: 1,
    log: 1,
    log2: 1,
    sign: 1,
    fract: 1,
    hash: 1,
    atan2: 2,
    pow: 2,
    mod: 2,
    noise: 3,
    random: 0,
  },
  CONST = { PI: Math.PI, E: Math.E, SQRT2: Math.SQRT2, SQRT1_2: Math.SQRT1_2, LN2: Math.LN2, LN10: Math.LN10 };
const TINT = { r: 0, g: 1, b: 2, alpha: 3 },
  TURN = ['turnX', 'turnY', 'turnZ'];

// ast: from parse(). flat: sprites instead of things. state: names of your own numbers, in order. values: names read from outside.
export function compile(core, ast, { flat, state, values, tint }) {
  const FIELD = flat ? ['x', 'y', 'angle', 'scale'] : ['x', 'y', 'z', 'scale'],
    used = [],
    fid = n => {
      let i = used.indexOf(n);
      if (i < 0) i = used.push(n) - 1;
      return i;
    };
  let code = [];
  const put = (...a) => {
    for (const x of a) Array.isArray(x) ? code.push(...x) : code.push(x);
  };
  // parameters: 0 things, 1 homes, 2 your numbers, 3 colours, 4 values, 5 count, 6 time, 7 dt, 8 step between your numbers | 9 i | 10.. scratch
  let locals = 0;
  const local = () => 14 + locals++,
    get = l => [0x20, ...leb(l)],
    set = l => [0x21, ...leb(l)],
    tee = l => [0x22, ...leb(l)],
    call = n => {
      put(0x10, leb(fid(n)));
    };
  const vars = {},
    home = {},
    own = {},
    lane = local(),
    live = local(),
    t4 = local(),
    dt4 = local(),
    n4 = local();
  FIELD.forEach(k => {
    vars[k] = local();
  });
  const needHome = new Set(),
    wrote = new Set(),
    turned = new Set();
  state.forEach(k => {
    own[k] = local();
  });
  const col = tint ? [local(), local(), local(), local()] : null,
    val = values.map(() => local());
  const names = ast.params,
    scope = [new Map()],
    find = n => {
      for (let k = scope.length - 1; k >= 0; k--) if (scope[k].has(n)) return scope[k].get(n);
    },
    masks = [null]; // null: every lane takes part
  const mask = () => masks[masks.length - 1],
    loops = [];
  const slot = e => {
    // o.x, o.home.x, v.speed, or one of your own numbers
    if (e[0] !== 'mem') return null;
    const m = e[1];
    if (m[0] === 'id') {
      const k = names.indexOf(m[1]);
      if (k < 0 || find(m[1])) return null;
      if (k === 3) return { l: val[values.indexOf(e[2])], fixed: true };
      if (k) return null;
      const p = e[2];
      if (p in vars) return { l: vars[p], p };
      if (p === 'i') return { l: lane, fixed: true };
      if (p === 'n') return { l: n4, fixed: true };
      if (p in TINT) return { l: col[TINT[p]], p };
      if (!flat && TURN.includes(p)) {
        turned.add(p);
        own[p] ??= local();
      }
      return { l: own[p], p };
    }
    if (m[0] === 'mem' && m[1][0] === 'id' && names.indexOf(m[1][1]) === 0 && m[2] === 'home') {
      needHome.add(e[2]);
      return { l: (home[e[2]] ??= local()), fixed: true };
    }
    return null;
  };
  const num = e => {
      if (ex(e) === 'b') put(C4(1), OP.and);
    },
    bool = e => {
      if (ex(e) !== 'b') put(C4(0), OP.ne);
    },
    fail = w => {
      throw new Error(w);
    };
  const math = (n, a) => {
    const all = () => a.forEach(num);
    if (n === 'random') return call('random');
    if (n === 'round') {
      num(a[0]);
      put(C4(0.5), OP.add, OP.floor);
      return;
    }
    if (['abs', 'floor', 'ceil', 'trunc', 'sqrt'].includes(n)) {
      num(a[0]);
      put(OP[n]);
      return;
    }
    if (n === 'min' || n === 'max') {
      num(a[0]);
      a.slice(1).forEach(x => {
        num(x);
        put(OP[n]);
      });
      return;
    }
    if (n === 'pow' && a[1][0] === 'num' && a[1][1] === 2) {
      const l = local();
      num(a[0]);
      put(tee(l), get(l), OP.mul);
      return;
    }
    if (n === 'hypot') {
      a.forEach((x, i) => {
        const l = local();
        num(x);
        put(tee(l), get(l), OP.mul);
        if (i) put(OP.add);
      });
      put(OP.sqrt);
      return;
    }
    if (n === 'cbrt') {
      const l = local();
      num(a[0]);
      put(tee(l), OP.abs, C4(1 / 3));
      call('pow');
      put(get(l));
      call('sign');
      put(OP.mul);
      return;
    }
    if (n === 'log10') {
      num(a[0]);
      call('log');
      put(C4(0.43429448), OP.mul);
      return;
    }
    if (n === 'fround') return num(a[0]);
    if (n === 'lerp' || n === 'mix') {
      const l = local();
      num(a[0]);
      put(tee(l));
      num(a[1]);
      put(get(l), OP.sub);
      num(a[2]);
      put(OP.mul, OP.add);
      return;
    }
    if (n === 'clamp') {
      num(a[0]);
      a[1] ? num(a[1]) : put(C4(0));
      put(OP.max);
      a[2] ? num(a[2]) : put(C4(1));
      put(OP.min);
      return;
    }
    if (n === 'smoothstep') {
      const l = local(),
        q = local();
      num(a[0]);
      put(set(q));
      num(a[2]);
      put(get(q), OP.sub);
      num(a[1]);
      put(get(q), OP.sub, OP.div, C4(0), OP.max, C4(1), OP.min, tee(l), get(l), OP.mul, C4(3), get(l), get(l), OP.add, OP.sub, OP.mul);
      return;
    }
    if (n === 'noise') {
      num(a[0]);
      a[1] ? num(a[1]) : put(C4(0));
      a[2] ? num(a[2]) : put(C4(0));
      return call('noise');
    }
    if (n === 'mod') {
      const x = local(),
        y = local();
      num(a[0]);
      put(tee(x));
      num(a[1]);
      put(tee(y), get(x), get(y), OP.div, OP.floor, OP.mul, OP.sub);
      return;
    }
    if (n in HELPERS && a.length >= HELPERS[n]) {
      a.slice(0, HELPERS[n]).forEach(num);
      return call(n);
    }
    fail('Math.' + n);
  };
  const ex = e => {
    switch (e[0]) {
      case 'raw':
        put(get(e[1]));
        return 'f';
      case 'num':
        put(C4(e[1]));
        return 'f';
      case 'bool':
        put(e[1] === 'true' ? ONES : C4(0));
        return 'b';
      case 'id': {
        const l = find(e[1]);
        if (l !== undefined) {
          put(get(l));
          return 'f';
        }
        const k = names.indexOf(e[1]);
        if (k === 1) {
          put(get(t4));
          return 'f';
        }
        if (k === 2) {
          put(get(dt4));
          return 'f';
        }
        return fail(e[1]);
      }
      case 'mem': {
        if (e[1][0] === 'id' && e[1][1] === 'Math' && e[2] in CONST) {
          put(C4(CONST[e[2]]));
          return 'f';
        }
        const s = slot(e);
        if (!s || s.l === undefined) fail(e[2]);
        put(get(s.l));
        return 'f';
      }
      case 'call': {
        const f = e[1];
        if (f[0] === 'mem') math(f[2], e[2]);
        else math(f[1], e[2]);
        return 'f';
      }
      case 'un':
        if (e[1] === '!') {
          bool(e[2]);
          put(OP.not);
          return 'b';
        }
        num(e[2]);
        if (e[1] === '-') put(OP.neg);
        else if (e[1] === '~') put(OP.neg, C4(1), OP.sub);
        return 'f';
      case 'bin': {
        const op = e[1];
        if (op === '&&' || op === '||') {
          const a = local(),
            b = local(),
            x = ex(e[2]);
          put(set(a));
          const y = ex(e[3]);
          put(set(b));
          if (x === 'f' && y === 'f') {
            const v = op === '||' ? [a, b] : [b, a];
            put(get(v[0]), get(v[1]), get(a), C4(0), OP.ne, OP.sel);
            return 'f';
          }
          put(get(a));
          if (x === 'f') put(C4(0), OP.ne);
          put(get(b));
          if (y === 'f') put(C4(0), OP.ne);
          put(op === '&&' ? OP.and : OP.or);
          return 'b';
        }
        if (op === '%') {
          num(e[2]);
          num(e[3]);
          call('mod');
          return 'f';
        }
        if (op === '**') {
          math('pow', [e[2], e[3]]);
          return 'f';
        }
        if (op === '|' && e[3][0] === 'num' && e[3][1] === 0) {
          num(e[2]);
          put(OP.trunc);
          return 'f';
        }
        if (/^[&|^]$/.test(op)) {
          num(e[2]);
          put(OP.toI);
          num(e[3]);
          put(OP.toI, op === '&' ? OP.and : op === '|' ? OP.or : OP.xor, OP.toF);
          return 'f';
        }
        if (/^(<<|>>|>>>)$/.test(op)) {
          if (e[3][0] !== 'num') fail('shift');
          num(e[2]);
          put(OP.toI, 0x41, sleb(e[3][1] & 31), op === '<<' ? OP.shl : OP.shr, OP.toF);
          return 'f';
        }
        const k = {
          '+': 'add',
          '-': 'sub',
          '*': 'mul',
          '/': 'div',
          '<': 'lt',
          '>': 'gt',
          '<=': 'le',
          '>=': 'ge',
          '==': 'eq',
          '===': 'eq',
          '!=': 'ne',
          '!==': 'ne',
        }[op];
        if (!k) fail(op);
        num(e[2]);
        num(e[3]);
        put(OP[k]);
        return k.length === 2 ? 'b' : 'f';
      }
      case 'if': {
        const a = local(),
          b = local();
        num(e[2]);
        put(set(a));
        num(e[3]);
        put(set(b));
        const c = local();
        bool(e[1]);
        put(set(c), get(a), get(b), get(c), OP.sel);
        return 'f';
      }
      default:
        return fail(e[0]);
    }
  };
  const store = (l, m = mask()) => {
      if (m === null) put(set(l));
      else put(get(l), get(m), OP.sel, set(l));
    },
    within = (m, f) => {
      masks.push(m);
      f();
      masks.pop();
    };
  const drop = (from, m) => {
    const q = local();
    put(m === null ? ONES : get(m), set(q));
    for (let k = masks.length - 1; k >= from; k--) if (masks[k] !== null) put(get(masks[k]), get(q), OP.andnot, set(masks[k]));
    return q;
  }; // these lanes have left
  const branch = (c, a, b) => {
    const m = mask(),
      q = local(),
      y = local();
    bool(c);
    put(set(q), get(q));
    if (m !== null) put(get(m), OP.and);
    put(tee(y), OP.any, 0x04, 0x40);
    within(y, a);
    if (b) {
      put(0x0b);
      const z = local();
      if (m !== null) put(get(m));
      else put(ONES);
      put(get(q), OP.andnot, tee(z), OP.any, 0x04, 0x40);
      within(z, b);
    }
    put(0x0b);
  };
  const act = e => {
    if (e[0] === 'seq') {
      act(e[1]);
      act(e[2]);
      return;
    }
    if (e[0] === 'if')
      return branch(
        e[1],
        () => act(e[2]),
        () => act(e[3]),
      );
    if (e[0] === 'bin' && e[1] === '&&') return branch(e[2], () => act(e[3]));
    if (e[0] === 'bin' && e[1] === '||') return branch(['un', '!', e[2]], () => act(e[3]));
    if (e[0] !== 'set') return;
    let [, op, target, v] = e;
    if (v[0] === 'set') {
      act(v);
      v = v[2];
    }
    let l;
    if (target[0] === 'id') l = find(target[1]);
    else {
      const s = slot(target);
      if (!s || s.fixed) fail('set');
      l = s.l;
      wrote.add(s.p);
    }
    if (l === undefined) fail('set');
    if (op === '=') num(v);
    else {
      const o = op.slice(0, -1);
      ex(['bin', o, ['raw', l], v]);
    }
    store(l);
  };
  const st = s => {
    switch (s[0]) {
      case 'block':
        scope.push(new Map());
        s[1].forEach(st);
        scope.pop();
        break;
      case 'let':
        for (const [n, v] of s[1]) {
          num(v);
          const l = local();
          put(set(l));
          scope[scope.length - 1].set(n, l);
        }
        break;
      case 'when':
        branch(s[1], () => st(s[2]), s[3] ? () => st(s[3]) : null);
        break;
      case 'do':
        act(s[1]);
        break;
      case 'for': {
        scope.push(new Map());
        if (s[1]) st(s[1]);
        const on = local(),
          body = local(),
          n = local(),
          m = mask();
        put(m === null ? ONES : get(m), set(on), C4(0), set(n), 0x02, 0x40, 0x03, 0x40);
        masks.push(on);
        if (s[2]) {
          bool(s[2]);
          put(get(on), OP.and, set(on));
        }
        put(get(on), OP.any, 0x45, 0x0d, 1, get(n), C4(1), OP.add, tee(n), C4(4096), OP.gt, OP.any, 0x0d, 1, get(on), set(body));
        loops.push(masks.length - 1);
        masks.push(body);
        st(s[4]);
        masks.pop();
        if (s[3]) act(s[3]);
        masks.pop();
        loops.pop();
        put(0x0c, 0, 0x0b, 0x0b);
        scope.pop();
        break;
      }
      case 'return':
        if (mask() === null) fail('return');
        drop(0, mask());
        break;
      case 'break':
        drop(loops[loops.length - 1], mask());
        break;
      case 'continue':
        drop(loops[loops.length - 1] + 1, mask());
        break;
      default:
        act(s[1]);
    }
  };
  // a plain "return" at the very end does nothing; anywhere else it needs a mask from the start
  const early = JSON.stringify(ast.body).includes('["return"]');
  if (early) masks[0] = live;
  code = [];
  if (early) put(ONES, set(live));
  st(ast.body);
  const body = code;
  code = [];
  // reading four things side by side, and writing them back
  const shuf = (...i) => [...S(13), ...i.flatMap(k => [k * 4, k * 4 + 1, k * 4 + 2, k * 4 + 3])],
    turnFour = (a, r) => {
      const q = [local(), local(), local(), local()];
      put(
        get(a[0]),
        get(a[1]),
        shuf(0, 4, 1, 5),
        set(q[0]),
        get(a[0]),
        get(a[1]),
        shuf(2, 6, 3, 7),
        set(q[1]),
        get(a[2]),
        get(a[3]),
        shuf(0, 4, 1, 5),
        set(q[2]),
        get(a[2]),
        get(a[3]),
        shuf(2, 6, 3, 7),
        set(q[3]),
      );
      [
        [0, 2, 0, 1, 4, 5],
        [0, 2, 2, 3, 6, 7],
        [1, 3, 0, 1, 4, 5],
        [1, 3, 2, 3, 6, 7],
      ].forEach(([x, y, ...i], k) => {
        if (r[k] !== undefined) put(get(q[x]), get(q[y]), shuf(...i), set(r[k]));
      });
    };
  const step = flat ? 16 : 32,
    load = (p, off) => [...get(p), ...S(0), 0, ...leb(off)],
    save = (p, off, l) => [...get(p), ...get(l), ...S(11), 0, ...leb(off)];
  put(get(6), S(19), set(t4), get(7), S(19), set(dt4), get(5), 0xb2, S(19), set(n4));
  values.forEach((_, i) => put(get(4), S(9), 2, leb(i * 4), set(val[i])));
  put(S(12), fb(0), fb(1), fb(2), fb(3), set(lane), 0x02, 0x40, get(5), 0x45, 0x0d, 0, 0x03, 0x40);
  {
    const a = [local(), local(), local(), local()];
    a.forEach((l, k) => put(load(0, k * step), set(l)));
    turnFour(
      a,
      FIELD.map(k => vars[k]),
    );
    if (needHome.size) {
      a.forEach((l, k) => put(load(1, k * step), set(l)));
      turnFour(
        a,
        FIELD.map(k => home[k]),
      );
    }
  }
  if (state.length) {
    put(get(2), set(10));
    state.forEach(k => put(load(10, 0), set(own[k]), get(10), get(8), 0x6a, set(10)));
  }
  TURN.forEach(k => {
    if (own[k] !== undefined && !state.includes(k)) put(C4(0), set(own[k]));
  });
  const cs = 32,
    cw = local();
  if (tint) {
    put(get(3), S(9), 2, 0, set(cw));
    for (let k = 1; k < 4; k++) put(get(3), get(cw), S(0x56), 2, leb(k * cs), k, set(cw));
    for (let k = 0; k < 4; k++)
      put(
        get(cw),
        0x41,
        sleb(k * 8),
        OP.shru,
        [...S(12), 255, 0, 0, 0, 255, 0, 0, 0, 255, 0, 0, 0, 255, 0, 0, 0],
        OP.and,
        OP.toFu,
        C4(1 / 255),
        OP.mul,
        set(col[k]),
      );
  }
  put(body);
  {
    const a = [local(), local(), local(), local()];
    turnFour(
      FIELD.map(k => vars[k]),
      a,
    );
    a.forEach((l, k) => put(save(0, k * step, l)));
  }
  if (!flat && turned.size) {
    const q = [local(), local(), local(), local()],
      a = [local(), local(), local(), local()],
      T = k => (own[k] === undefined ? C4(0) : get(own[k]));
    if (turned.size === 1 && turned.has('turnY'))
      put(
        C4(0),
        tee(q[0]),
        set(q[2]),
        get(own.turnY),
        get(own.turnY),
        C4(0.15915494309189535),
        OP.mul,
        OP.floor,
        C4(6.283185307179586),
        OP.mul,
        OP.sub,
        set(q[1]),
        C4(2),
        set(q[3]),
      );
    else {
      const sn = [],
        cn = [];
      TURN.forEach((k, i) => {
        put(T(k), C4(0.5), OP.mul);
        const h = local();
        put(tee(h));
        call('sin');
        put(set((sn[i] = local())), get(h));
        call('cos');
        put(set((cn[i] = local())));
      });
      const m = (x, y, z) => {
          put(get(x), get(y), OP.mul, get(z), OP.mul);
        },
        [sx, sy, sz] = sn,
        [cx, cy, cz] = cn;
      m(sx, cy, cz);
      m(cx, sy, sz);
      put(OP.add, set(q[0]));
      m(cx, sy, cz);
      m(sx, cy, sz);
      put(OP.sub, set(q[1]));
      m(cx, cy, sz);
      m(sx, sy, cz);
      put(OP.sub, set(q[2]));
      m(cx, cy, cz);
      m(sx, sy, sz);
      put(OP.add, set(q[3]));
    }
    turnFour(q, a);
    a.forEach((l, k) => put(save(0, k * 32 + 16, l)));
  }
  if (state.length) {
    put(get(2), set(10));
    state.forEach(k => put(save(10, 0, own[k]), get(10), get(8), 0x6a, set(10)));
  }
  if (tint) {
    for (let k = 0; k < 4; k++) {
      put(get(col[k]), C4(0), OP.max, C4(1), OP.min, C4(255), OP.mul, C4(0.5), OP.add, OP.toI, 0x41, sleb(k * 8), OP.shl);
      if (k) put(OP.or);
    }
    put(set(cw));
    for (let k = 0; k < 4; k++) put(get(3), get(cw), S(0x5a), 2, leb(k * cs), k);
  }
  const next = (p, by) => put(get(p), 0x41, sleb(by), 0x6a, set(p));
  next(0, step * 4);
  next(1, step * 4);
  next(2, 16);
  next(3, cs * 4);
  put(get(lane), C4(4), OP.add, set(lane), get(9), 0x41, 4, 0x6a, tee(9), get(5), 0x49, 0x0d, 0, 0x0b, 0x0b, 0x0b);
  const type = [
      [0x60, ...vec([I, I, I, I, I, I, 0x7d, 0x7d, I].map(x => [x])), 0],
      ...[0, 1, 2, 3].map(n => [0x60, ...vec(Array(n).fill([V])), 1, V]),
    ],
    imports = [[...str('m'), ...str('m'), 2, 0, 1], ...used.map(n => [...str('c'), ...str(n), 0, 1 + HELPERS[n]])],
    fn = [
      ...vec(
        [
          [5, I],
          [locals, V],
        ].map(([n, t]) => [...leb(n), t]),
      ),
      ...code,
    ];
  const wasm = new Uint8Array([
    0,
    97,
    115,
    109,
    1,
    0,
    0,
    0,
    ...sec(1, vec(type)),
    ...sec(2, vec(imports)),
    ...sec(3, vec([[0]])),
    ...sec(7, vec([[...str('f'), 0, ...leb(used.length)]])),
    ...sec(10, vec([[...leb(fn.length), ...fn]])),
  ]);
  return {
    run: new WebAssembly.Instance(new WebAssembly.Module(wasm), { m: { m: core.memory }, c: core.x }).exports.f,
    bytes: wasm.length,
  };
}
