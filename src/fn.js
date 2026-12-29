// Turns plain JavaScript functions into programs for the graphics chip.
//   crowd.update((o, t) => { o.y = o.home.y + Math.sin(t + o.i) * .5; o.turnY = t; })
// If a function uses something the chip can't do, it runs as normal JavaScript instead, so it always works.
import { BASE } from './shaders.js';
import { quat, pack8 } from './math.js';
import { compile } from './simd.js';
import { Nums } from './core.js';

// ---------- reading the function ----------
const TOKEN =
  /\s+|\/\/[^\n]*|\/\*[\s\S]*?\*\/|(0x[\da-f]+|(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)|([A-Za-z_$][\w$]*)|(=>|===|!==|==|!=|<=|>=|\*\*=|\*\*|&&|\|\||\+\+|--|[-+*\/%]=|<<|>>>|>>|[-+*\/%=<>!?:;,.(){}\[\]&|^~])/giy;
function tokens(src) {
  const out = [];
  TOKEN.lastIndex = 0;
  while (TOKEN.lastIndex < src.length) {
    const at = TOKEN.lastIndex,
      m = TOKEN.exec(src);
    if (!m) throw new Error(`can't read "${src.slice(at, at + 12)}"`);
    if (m[1]) out.push(['n', Number(m[1])]);
    else if (m[2]) out.push(['w', m[2]]);
    else if (m[3]) out.push(['p', m[3]]);
  }
  return out;
}
const PREC = {
  '||': 1,
  '&&': 2,
  '|': 3,
  '^': 4,
  '&': 5,
  '==': 6,
  '!=': 6,
  '===': 6,
  '!==': 6,
  '<': 7,
  '>': 7,
  '<=': 7,
  '>=': 7,
  '<<': 8,
  '>>': 8,
  '>>>': 8,
  '+': 9,
  '-': 9,
  '*': 10,
  '/': 10,
  '%': 10,
  '**': 11,
};
export function parse(fn) {
  const T = tokens(fn.toString());
  let i = 0;
  const peek = (v, k = 0) => T[i + k] && T[i + k][1] === v && T[i + k][0] !== 'n',
    eat = v => peek(v) && ++i,
    need = v => {
      if (!eat(v))
        throw new Error(
          `expected "${v}" near "${T.slice(i, i + 4)
            .map(t => t[1])
            .join(' ')}"`,
        );
    },
    word = () => {
      const t = T[i++];
      if (!t || t[0] !== 'w') throw new Error('expected a name');
      return t[1];
    };
  if (peek('async')) throw new Error('async functions are not supported');
  eat('function');
  const params = [];
  if (T[i][0] === 'w' && peek('=>', 1)) params.push(word());
  else {
    if (T[i][0] === 'w') i++;
    need('(');
    while (!eat(')')) {
      params.push(word());
      if (!peek(')')) need(',');
    }
  }
  const arrow = eat('=>');
  const primary = () => {
    const t = T[i++];
    if (!t) throw new Error('it ends too early');
    if (t[0] === 'n') return ['num', t[1]];
    if (t[0] === 'w') {
      if (t[1] === 'true' || t[1] === 'false') return ['bool', t[1]];
      if (/^(new|function|await|this|typeof|null|undefined)$/.test(t[1])) throw new Error(`"${t[1]}" only works in normal JavaScript`);
      return ['id', t[1]];
    }
    if (t[1] === '(') {
      const e = expr();
      need(')');
      return e;
    }
    throw new Error(`"${t[1]}" only works in normal JavaScript`);
  };
  const postfix = () => {
    let e = primary();
    for (;;) {
      if (eat('.')) e = ['mem', e, word()];
      else if (eat('(')) {
        const a = [];
        while (!eat(')')) {
          a.push(assign());
          if (!peek(')')) need(',');
        }
        e = ['call', e, a];
      } else if (peek('[')) throw new Error('lists like a[i] live outside the function');
      else if (peek('++') || peek('--')) return ['set', T[i++][1] === '++' ? '+=' : '-=', e, ['num', 1]];
      else return e;
    }
  };
  const unary = () => {
    for (const op of ['-', '+', '!', '~']) if (eat(op)) return ['un', op, unary()];
    if (peek('++') || peek('--')) {
      const op = T[i++][1];
      return ['set', op === '++' ? '+=' : '-=', unary(), ['num', 1]];
    }
    return postfix();
  };
  const binary = min => {
    let a = unary();
    for (;;) {
      const t = T[i],
        p = t && t[0] === 'p' ? PREC[t[1]] : 0;
      if (!p || p < min) return a;
      i++;
      a = ['bin', t[1], a, binary(t[1] === '**' ? p : p + 1)];
    }
  };
  const assign = () => {
      const a = binary(1);
      if (eat('?')) {
        const b = assign();
        need(':');
        return ['if', a, b, assign()];
      }
      const t = T[i];
      if (t && t[0] === 'p' && /^(=|\+=|-=|\*=|\/=|%=|\*\*=)$/.test(t[1])) {
        i++;
        return ['set', t[1], a, assign()];
      }
      return a;
    },
    expr = () => {
      let e = assign();
      while (eat(',')) e = ['seq', e, assign()];
      return e;
    };
  const decl = () => {
      const l = [];
      do {
        const n = word();
        l.push([n, eat('=') ? assign() : ['num', 0]]);
      } while (eat(','));
      return ['let', l];
    },
    isDecl = () => (peek('const') || peek('let') || peek('var')) && ++i;
  const stmt = () => {
    if (eat('{')) {
      const l = [];
      while (!eat('}')) l.push(stmt());
      return ['block', l];
    }
    if (eat(';')) return ['block', []];
    if (isDecl()) {
      const d = decl();
      eat(';');
      return d;
    }
    if (eat('if')) {
      need('(');
      const c = expr();
      need(')');
      const a = stmt();
      return ['when', c, a, eat('else') ? stmt() : null];
    }
    if (eat('for')) {
      need('(');
      const a = eat(';') ? null : isDecl() ? decl() : ['do', expr()];
      if (a) need(';');
      const c = peek(';') ? null : expr();
      need(';');
      const u = peek(')') ? null : expr();
      need(')');
      return ['for', a, c, u, stmt()];
    }
    if (eat('while')) {
      need('(');
      const c = expr();
      need(')');
      return ['for', null, c, null, stmt()];
    }
    if (eat('return')) {
      if (!peek(';') && !peek('}') && i < T.length) expr();
      eat(';');
      return ['return'];
    }
    if (eat('break')) {
      eat(';');
      return ['break'];
    }
    if (eat('continue')) {
      eat(';');
      return ['continue'];
    }
    const e = expr();
    eat(';');
    return ['do', e];
  };
  const body = arrow && !peek('{') ? ['do', expr()] : stmt();
  return { params, body };
}

// ---------- writing it in the chip's language (the subset shared by WGSL and GLSL) ----------
export const HELP = `
fn jmod(a: f32, b: f32) -> f32 { return a - b * trunc(a / b); }
fn jpow(a: f32, b: f32) -> f32 { if (a >= 0.0) { return pow(a, b); } let r: f32 = pow(-a, b); if (abs(b - 2.0 * floor(b * 0.5)) > 0.5) { return -r; } return r; }
fn jsq(a: f32) -> f32 { return a * a; }
fn jhash(n: f32) -> f32 { return fract(sin(n * 12.9898) * 43758.5453); }
fn jbool(b: bool) -> f32 { if (b) { return 1.0; } return 0.0; }
`;
const ONE = {
    sin: 1,
    cos: 1,
    tan: 1,
    asin: 1,
    acos: 1,
    atan: 1,
    sinh: 1,
    cosh: 1,
    tanh: 1,
    abs: 1,
    floor: 1,
    ceil: 1,
    sqrt: 1,
    exp: 1,
    log: 1,
    log2: 1,
    sign: 1,
    trunc: 1,
  },
  CONST = { PI: Math.PI, E: Math.E, SQRT2: Math.SQRT2, SQRT1_2: Math.SQRT1_2, LN2: Math.LN2, LN10: Math.LN10 };
const lit = v => (Number.isInteger(v) && Math.abs(v) < 1e15 ? v + '.0' : String(v));
function emitter(ast, env, objs) {
  // objs: param index -> { get(prop), set(prop) }
  const scope = [new Map()],
    names = ast.params,
    find = n => {
      for (let k = scope.length - 1; k >= 0; k--) if (scope[k].has(n)) return scope[k].get(n);
    };
  let uid = 0;
  const num = e => {
      const [c, t] = ex(e);
      return t === 'b' ? `jbool(${c})` : c;
    },
    bool = e => {
      const [c, t] = ex(e);
      return t === 'b' ? c : `(${c} != 0.0)`;
    };
  const path = e => {
    if (e[0] === 'mem' && e[1][0] === 'id') {
      const k = names.indexOf(e[1][1]);
      if (k >= 0 && objs[k] && !find(e[1][1])) {
        if (typeof objs[k] === 'string')
          throw new Error(`"${e[1][1]}" is a plain number there. Your own values come fourth: (o, t, dt, values)`);
        return [objs[k], e[2]];
      }
    }
    if (e[0] === 'mem' && e[1][0] === 'mem' && e[1][1][0] === 'id') {
      const k = names.indexOf(e[1][1][1]);
      if (k >= 0 && objs[k]) return [objs[k], e[1][2] + '.' + e[2]];
    }
    return null;
  };
  const call = (n, a) => {
    const A = a.map(num),
      miss = () => {
        throw new Error(`Math.${n} is not supported`);
      };
    if (n === 'random') return env.random || miss();
    if (ONE[n]) return `${n}(${A[0]})`;
    if (n === 'round') return `floor(${A[0]} + 0.5)`;
    if (n === 'pow') return a[1][0] === 'num' && a[1][1] === 2 ? `jsq(${A[0]})` : `jpow(${A})`;
    if (n === 'atan2') return `atan2(${A})`;
    if (n === 'min' || n === 'max') return A.reduce((x, y) => `${n}(${x}, ${y})`);
    if (n === 'hypot') return A.length > 3 ? miss() : `length(vec${Math.max(A.length, 2)}f(${A.length < 2 ? A[0] + ', 0.0' : A}))`;
    if (n === 'cbrt') return `(sign(${A[0]}) * pow(abs(${A[0]}), 0.33333333))`;
    if (n === 'log10') return `(log(${A[0]}) * 0.43429448)`;
    if (n === 'fround') return A[0];
    if (n === 'lerp' || n === 'mix') return `mix(${A})`;
    if (n === 'clamp') return `clamp(${A[0]}, ${A[1] || '0.0'}, ${A[2] || '1.0'})`;
    if (n === 'smoothstep') return `smoothstep(${A})`;
    if (n === 'noise') return `noise(vec3f(${A[0]}, ${A[1] || '0.0'}, ${A[2] || '0.0'}))`;
    if (n === 'fract') return `fract(${A[0]})`;
    if (n === 'mod') return `(${A[0]} - ${A[1]} * floor(${A[0]} / ${A[1]}))`;
    if (n === 'hash') return `jhash(${A[0]})`;
    return miss();
  };
  const ex = e => {
    switch (e[0]) {
      case 'num':
        return [lit(e[1]), 'f'];
      case 'bool':
        return [e[1], 'b'];
      case 'id': {
        const v = find(e[1]);
        if (v) return [v, 'f'];
        const k = names.indexOf(e[1]);
        if (k >= 0 && typeof objs[k] === 'string') return [objs[k], 'f'];
        if (k >= 0) throw new Error(`use a property of "${e[1]}", like ${e[1]}.x`);
        throw new Error(`"${e[1]}" lives outside the function`);
      }
      case 'mem': {
        if (e[1][0] === 'id' && e[1][1] === 'Math' && e[2] in CONST) return [lit(CONST[e[2]]), 'f'];
        const p = path(e);
        if (!p) throw new Error(`"${e[1][1]}.${e[2]}" lives outside the function`);
        return [p[0].get(p[1]), 'f'];
      }
      case 'call': {
        const f = e[1];
        if (f[0] === 'mem' && f[1][0] === 'id' && !names.includes(f[1][1])) return [call(f[2], e[2]), 'f'];
        if (f[0] === 'id' && /^(lerp|mix|clamp|smoothstep|noise|fract|mod|hash)$/.test(f[1])) return [call(f[1], e[2]), 'f'];
        throw new Error(`the function "${f[1]?.[1] || f[1]}" lives outside`);
      }
      case 'un':
        return e[1] === '!'
          ? [`!${bool(e[2])}`, 'b']
          : e[1] === '-'
            ? [`(-${num(e[2])})`, 'f']
            : e[1] === '~'
              ? [`(-${num(e[2])} - 1.0)`, 'f']
              : [num(e[2]), 'f'];
      case 'bin': {
        const op = e[1];
        if (op === '&&' || op === '||') {
          const [a, x] = ex(e[2]),
            [b, y] = ex(e[3]);
          if (x === 'f' && y === 'f') return [op === '||' ? `select(${a}, ${b}, ${a} == 0.0)` : `select(${b}, ${a}, ${a} == 0.0)`, 'f'];
          return [`(${bool(e[2])} ${op} ${bool(e[3])})`, 'b'];
        }
        const a = num(e[2]),
          b = num(e[3]);
        if (op === '%') return [`jmod(${a}, ${b})`, 'f'];
        if (op === '**') return [e[3][0] === 'num' && e[3][1] === 2 ? `jsq(${a})` : `jpow(${a}, ${b})`, 'f'];
        if (op === '|' && e[3][0] === 'num' && e[3][1] === 0) return [`trunc(${a})`, 'f'];
        if (/^[&|^]$|^<<$|^>>/.test(op))
          return /</.test(op) || />/.test(op)
            ? [`f32(i32(${a}) ${op === '>>>' ? '>>' : op} u32(${b}))`, 'f']
            : [`f32(i32(${a}) ${op} i32(${b}))`, 'f'];
        if (/^[<>=!]/.test(op)) return [`(${a} ${op.length === 3 ? op.slice(0, 2) : op} ${b})`, 'b'];
        return [`(${a} ${op} ${b})`, 'f'];
      }
      case 'if':
        return [`select(${num(e[3])}, ${num(e[2])}, ${bool(e[1])})`, 'f'];
      case 'set':
        throw new Error('put each assignment on its own line');
      default:
        throw new Error('that kind of code only works in normal JavaScript');
    }
  };
  const act = e => {
    // expression used as a statement
    if (e[0] === 'seq') return act(e[1]) + ' ' + act(e[2]);
    if (e[0] === 'if') return `if (${bool(e[1])}) { ${act(e[2])} } else { ${act(e[3])} }`;
    if (e[0] === 'bin' && e[1] === '&&') return `if (${bool(e[2])}) { ${act(e[3])} }`;
    if (e[0] !== 'set') {
      if (e[0] === 'call') throw new Error('it calls something outside the function');
      return '';
    }
    const [, op, target, value] = e;
    let pre = '',
      v = value;
    if (v[0] === 'set') {
      pre = act(v) + ' ';
      v = v[2];
    }
    let slot, cur;
    if (target[0] === 'id') {
      slot = cur = find(target[1]);
      if (!slot) throw new Error(`"${target[1]}" lives outside the function`);
    } else {
      const p = path(target);
      if (!p) throw new Error('it changes something outside the function');
      if (op !== '=') cur = p[0].get(p[1]);
      slot = p[0].set(p[1]);
    }
    const x = num(v),
      o = op.slice(0, -1);
    return `${pre}${slot} = ${op === '=' ? x : o === '%' ? `jmod(${cur}, ${x})` : o === '**' ? `jpow(${cur}, ${x})` : `${cur} ${o} ${x}`};`;
  };
  const st = s => {
    switch (s[0]) {
      case 'block': {
        scope.push(new Map());
        const c = s[1].map(st).join('\n');
        scope.pop();
        return `{\n${c}\n}`;
      }
      case 'let':
        return s[1]
          .map(([n, v]) => {
            const c = num(v),
              id = `v${uid++}_${n.replace(/\W/g, '')}`;
            scope[scope.length - 1].set(n, id);
            return `var ${id}: f32 = ${c};`;
          })
          .join(' ');
      case 'when':
        return `if (${bool(s[1])}) { ${st(s[2])} }${s[3] ? ` else { ${st(s[3])} }` : ''}`;
      case 'for': {
        scope.push(new Map());
        const a = s[1] ? st(s[1]) : '',
          g = `g${uid++}`,
          c = s[2] ? bool(s[2]) : 'true',
          u = s[3] ? act(s[3]) : '',
          b = st(s[4]);
        scope.pop();
        if (/\bcontinue\b/.test(b) && u) throw new Error('"continue" is not supported');
        return `{ ${a} for (var ${g}: i32 = 0; ${g} < 4096; ${g} += 1) { if (!(${c})) { break; } ${b} ${u} } }`;
      }
      case 'return':
        return env.ret;
      case 'break':
        return 'break;';
      case 'continue':
        return 'continue;';
      default:
        return act(s[1]);
    }
  };
  return st(ast.body);
}

// ---------- movement for whole groups ----------
const WORLD3 = { x: 'x', y: 'y', z: 'z', scale: 'scale' },
  FLAT2 = { x: 'x', y: 'y', angle: 'angle', scale: 'scale' },
  TURN = ['turnX', 'turnY', 'turnZ'],
  TINT = { r: 0, g: 1, b: 2, alpha: 3 };
export function compileUpdate(fn, names, flat) {
  const ast = parse(fn),
    F = flat ? FLAT2 : WORLD3,
    used = new Set(),
    wrote = new Set(),
    state = [...names],
    extra = new Set();
  let tint = false;
  const values = [];
  const o = {
    get(p) {
      if (p in F) return 'o_' + p;
      if (p.startsWith('home.')) {
        const k = p.slice(5);
        if (!(k in F)) throw new Error(`"home" has ${Object.keys(F).join(', ')}`);
        return 'h_' + k;
      }
      if (p === 'i') return 'o_i';
      if (p === 'n') return 'f32(P.b.x)';
      if (p in TINT) {
        tint = true;
        return `o_c[${TINT[p]}]`;
      }
      if (!flat && TURN.includes(p)) {
        used.add(p);
        if (!wrote.has(p) && !state.includes(p)) {
          state.push(p);
          extra.add(p);
        }
        return 'o_' + p;
      }
      if (!state.includes(p)) {
        state.push(p);
        extra.add(p);
      }
      return 's_' + p;
    },
    set(p) {
      if (p === 'i' || p === 'n' || p.startsWith('home')) throw new Error(`"${p}" can't be changed`);
      if (p in F) {
        wrote.add(p);
        return 'o_' + p;
      }
      if (p in TINT) {
        tint = true;
        return `o_c[${TINT[p]}]`;
      }
      if (!flat && TURN.includes(p)) {
        used.add(p);
        wrote.add(p);
        return 'o_' + p;
      }
      if (!state.includes(p)) {
        state.push(p);
        extra.add(p);
      }
      return 's_' + p;
    },
  };
  const v = {
    get(p) {
      let i = values.indexOf(p);
      if (i < 0) i = values.push(p) - 1;
      if (i > 23) throw new Error('at most 24 values');
      return `P.v[${i >> 2}][${i & 3}]`;
    },
    set() {
      throw new Error('values can only be changed from outside');
    },
  };
  const body = emitter(ast, { random: 'rnd()', ret: 'return;' }, [o, 'P.a.x', 'P.a.y', v]),
    n = state.length,
    turns = TURN.filter(k => used.has(k)),
    sv = k => (TURN.includes(k) ? 'o_' + k : 's_' + k);
  const priv = [
    ...Object.keys(F).flatMap(k => ['o_' + k, 'h_' + k]),
    'o_i',
    ...TURN.map(k => 'o_' + k),
    ...state.filter(k => !TURN.includes(k)).map(k => 's_' + k),
  ]
    .map(k => `var<private> ${k}: f32;`)
    .join(' ');
  const S = flat ? 1 : 2,
    wgsl = `struct Par { a: vec4f, b: vec4u, v: array<vec4f, 6> };
@group(0) @binding(0) var<uniform> P: Par;
@group(0) @binding(1) var<storage, read_write> xf: array<vec4f>;
@group(0) @binding(2) var<storage, read> home: array<vec4f>;
@group(0) @binding(3) var<storage, read_write> st: array<f32>;
${tint ? '@group(0) @binding(4) var<storage, read_write> it: array<u32>;' : ''}
${priv} var<private> o_c: vec4f; var<private> seed: u32;
fn rnd() -> f32 { seed = seed * 747796405u + 2891336453u; let w = ((seed >> ((seed >> 28u) + 4u)) ^ seed) * 277803737u; return f32((w >> 22u) ^ w) / 4294967296.0; }
${BASE}${HELP}
fn body() { ${body} }
@compute @workgroup_size(64) fn cs(@builtin(global_invocation_id) g: vec3u) {
  let i = g.x; if (i >= P.b.x) { return; } let e = (P.b.y + i) * ${S}u; o_i = f32(i); seed = (i * 1664525u + u32(P.a.z) * 1013904223u) ^ 2654435769u; let a = xf[e]; let h = home[i * ${S}u];
  ${Object.keys(F)
    .map((k, j) => `o_${k} = a[${j}]; h_${k} = h[${j}];`)
    .join(' ')} ${state.map((k, j) => `${sv(k)} = st[i * ${n}u + ${j}u];`).join(' ')}
  ${tint ? `let ti = ${flat ? 'i * 8u + 4u' : '(u32(P.a.w) + i) * 8u + 6u'}; o_c = unpack4x8unorm(it[ti]);` : ''}
  body();
  xf[e] = vec4f(${Object.keys(F)
    .map(k => 'o_' + k)
    .join(', ')});
  ${turns.length ? (turns.length === 1 && turns[0] === 'turnY' ? 'let hy = o_turnY * 0.5; xf[e + 1u] = vec4f(0.0, sin(hy), 0.0, cos(hy));' : 'let sx = sin(o_turnX * 0.5); let cx = cos(o_turnX * 0.5); let sy = sin(o_turnY * 0.5); let cy = cos(o_turnY * 0.5); let sz = sin(o_turnZ * 0.5); let cz = cos(o_turnZ * 0.5); xf[e + 1u] = vec4f(sx * cy * cz + cx * sy * sz, cx * sy * cz - sx * cy * sz, cx * cy * sz - sx * sy * cz, cx * cy * cz + sx * sy * sz);') : ''}
  ${state.map((k, j) => `st[i * ${n}u + ${j}u] = ${sv(k)};`).join(' ')} ${tint ? 'it[ti] = pack4x8unorm(o_c);' : ''}
}`;
  return { wgsl, state, tint, values, ast };
}
export class Motion {
  // a running update function
  constructor(W, fn, { base, n, list, itemBase, names, init, values, on }) {
    Object.assign(this, {
      W,
      fn,
      base,
      n,
      list,
      itemBase,
      on: true,
      fresh: true,
      rev: (Motion.id = (Motion.id || 0) + 1),
      frame: 0,
      given: values || {},
    });
    this.values = new Float32Array(24);
    this.vals = [];
    let c = null,
      why = '';
    try {
      c = compileUpdate(fn, names, !!list);
    } catch (e) {
      why = e.message;
    }
    const st = c ? c.state : names;
    this.names = st;
    this.stride = st.length;
    this.state = new Float32Array(Math.max(1, st.length * n));
    st.forEach((k, j) => {
      const a = init[k];
      if (a) for (let i = 0; i < n; i++) this.state[i * st.length + j] = a[i];
    });
    if (c && on !== 'cpu') {
      this.made = c;
      this.wgsl = c.wgsl;
      this.tint = c.tint;
      this.vals = c.values;
    } else if (why && on !== 'cpu') {
      this.why = why;
      console.info(
        `Tachyon: this update function runs as normal JavaScript because ${why}. It works, but the graphics chip would be faster.`,
      );
    }
    this.sync();
    this.home = (list ? list.xf : W.xf).slice(base * (list ? 4 : 8), (base + n) * (list ? 4 : 8));
  }
  sync() {
    this.vals.forEach((k, i) => {
      this.values[i] = +this.given[k] || 0;
    });
  }
  // Where the graphics chip can't run it, the core does, four things at a time.
  quick(W) {
    const { list, n, made: c } = this,
      C = W.core;
    if (!c || !C) return null;
    try {
      const f = compile(C, c.ast, { flat: !!list, state: c.state, values: c.values, tint: c.tint }).run,
        N = Math.ceil(n / 4) * 4,
        S = list ? 4 : 8,
        own = new Nums(C, 'f32', Math.max(4, c.state.length * N)),
        home = new Nums(C, 'f32', N * S, this.home),
        vals = new Nums(C, 'f32', 24);
      c.state.forEach((_, j) => {
        for (let i = 0; i < n; i++) own.v[j * N + i] = this.state[i * c.state.length + j];
      });
      return { f, own, home, vals, step: N * 4 };
    } catch (e) {
      console.info('Tachyon: this update function runs as normal JavaScript here.', e.message);
      return null;
    }
  }
  free() {
    const q = this.fast;
    if (q) {
      q.own.free();
      q.home.free();
      q.vals.free();
    }
    this.fast = null;
  }
  run(W) {
    // the same function without the graphics chip
    if (this.fast === undefined) this.fast = this.quick(W);
    const Q = this.fast;
    if (Q) {
      const { list } = this;
      Q.vals.v.set(this.values);
      Q.f(
        (list ? list.N.xf.at : W.N.xf.at) + this.base * (list ? 16 : 32),
        Q.home.at,
        Q.own.at,
        list ? list.N.fixed.at + 16 : W.N.it.at + (this.itemBase * 8 + 6) * 4,
        Q.vals.at,
        this.n,
        W.time,
        W.dt || 0,
        Q.step,
      );
      if (list) {
        list.dirty = true;
        if (this.made.tint) list.fixedDirty = true;
      } else {
        W.touchRange(this.base, this.base + this.n - 1);
        if (this.made.tint) {
          W.touchItem(this.itemBase);
          W.touchItem(this.itemBase + this.n - 1);
        }
      }
      return;
    }
    const { list, n, stride, state, home } = this,
      F = list ? list.xf : W.xf,
      S = list ? 4 : 8,
      b = this.base * S;
    let k = 0,
      i = 0,
      turned = 0;
    const T = (this.turn ||= new Float32Array(n * 3)),
      me = this;
    if (!this.ptr || this.ptrF !== F) {
      this.ptrF = F;
      const o = (this.ptr = {}),
        def = (name, get, set) => Object.defineProperty(o, name, { get, set, enumerable: true });
      (list ? ['x', 'y', 'angle', 'scale'] : ['x', 'y', 'z', 'scale']).forEach((p, j) =>
        def(
          p,
          () => F[b + me._i * S + j],
          v => {
            F[b + me._i * S + j] = v;
          },
        ),
      );
      const h = {};
      (list ? ['x', 'y', 'angle', 'scale'] : ['x', 'y', 'z', 'scale']).forEach((p, j) =>
        Object.defineProperty(h, p, { get: () => home[me._i * S + j] }),
      );
      o.home = h;
      def('i', () => me._i);
      def('n', () => n);
      if (!list)
        TURN.forEach((p, j) =>
          def(
            p,
            () => T[me._i * 3 + j],
            v => {
              T[me._i * 3 + j] = v;
              me._t |= 1 << j;
            },
          ),
        );
      this.names.forEach((p, j) => {
        if (!(p in o))
          def(
            p,
            () => state[me._i * stride + j],
            v => {
              state[me._i * stride + j] = v;
            },
          );
      });
      const col = list ? list.fixed : W.it,
        at = list ? q => q * 8 + 4 : q => (me.itemBase + q) * 8 + 6;
      Object.entries(TINT).forEach(([p, j]) =>
        def(
          p,
          () => ((col[at(me._i)] >>> (j * 8)) & 255) / 255,
          v => {
            const a = at(me._i);
            col[a] = ((col[a] & ~(255 << (j * 8))) | (Math.max(0, Math.min(255, (v * 255 + 0.5) | 0)) << (j * 8))) >>> 0;
            me._c = true;
          },
        ),
      );
    }
    this._c = false;
    for (i = 0; i < n; i++) {
      this._i = i;
      this._t = 0;
      this.fn(this.ptr, W.time, W.dt, this.given);
      if (this._t) {
        k = b + i * 8 + 4;
        if (this._t === 2 && !T[i * 3] && !T[i * 3 + 2]) {
          F[k] = F[k + 2] = 0;
          F[k + 1] = T[i * 3 + 1];
          F[k + 3] = 2;
        } else {
          const q = quat.euler(T[i * 3], T[i * 3 + 1], T[i * 3 + 2]);
          F[k] = q[0];
          F[k + 1] = q[1];
          F[k + 2] = q[2];
          F[k + 3] = q[3];
        }
      }
    }
    if (list) {
      list.dirty = true;
      if (this._c) list.fixedDirty = true;
    } else {
      W.touchRange(this.base, this.base + n - 1);
      if (this._c) {
        W.touchItem(this.itemBase);
        W.touchItem(this.itemBase + n - 1);
      }
    }
  }
}

// ---------- custom materials ----------
const SURF = {
    r: 's.c.r',
    g: 's.c.g',
    b: 's.c.b',
    a: 's.a',
    rough: 's.rough',
    metal: 's.metal',
    glowR: 's.glow.r',
    glowG: 's.glow.g',
    glowB: 's.glow.b',
    ao: 's.ao',
    nx: 's.n.x',
    ny: 's.n.y',
    nz: 's.n.z',
  },
  READ = { x: 'p.x', y: 'p.y', z: 'p.z', u: 'uv.x', v: 'uv.y', i: 'f32(id)' };
const own = names => ({
  get(k) {
    const i = names.indexOf(k);
    if (i < 0) throw new Error(`"${k}" isn't in the material's values`);
    return `W${i >> 2}[${i & 3}]`;
  },
  set() {
    throw new Error('values can only be changed from outside');
  },
}); // up to 8 numbers of your own per material
export function compileSurface(fn, names = []) {
  const ast = parse(fn);
  let glow = false;
  const s = {
    get(k) {
      if (k in SURF) return SURF[k];
      if (k in READ) return READ[k];
      throw new Error(`a surface has ${Object.keys({ ...SURF, ...READ, glow: 1 }).join(', ')}, not "${k}"`);
    },
    set(k) {
      if (k === 'glow') {
        glow = true;
        return 'gl_';
      }
      if (k in SURF) return SURF[k];
      throw new Error(`"${k}" can't be changed in a surface`);
    },
  };
  const body = emitter(ast, { ret: 'return s;' }, [s, 'F.cam.w', own(names)]);
  return `fn userSurface(s0: Surf, p: vec3f, uv: vec2f, id: u32) -> Surf { var s: Surf = s0; var gl_: f32 = -1.0;\n${body}\n if (gl_ >= 0.0) { s.glow = s.c * gl_; } s.n = normalize(s.n); return s; }`
    .replace(/gl_/g, 'gw')
    .replace(/ if \(gw >= 0\.0\) \{ s\.glow = s\.c \* gw; \}/, glow ? ' if (gw >= 0.0) { s.glow = s.c * gw; }' : '');
}
export function compileShape(fn, names = []) {
  const ast = parse(fn),
    P = { x: 'p.x', y: 'p.y', z: 'p.z' },
    R = { nx: 'n.x', ny: 'n.y', nz: 'n.z', u: 'uv.x', v: 'uv.y', i: 'f32(id)' },
    o = {
      get(k) {
        if (k in P) return P[k];
        if (k in R) return R[k];
        throw new Error(`a shape has ${Object.keys({ ...P, ...R }).join(', ')}, not "${k}"`);
      },
      set(k) {
        if (k in P) return P[k];
        throw new Error(`"${k}" can't be changed in a shape`);
      },
    };
  return `fn userShape(p0: vec3f, n: vec3f, uv: vec2f, id: u32) -> vec3f { var p: vec3f = p0;\n${emitter(ast, { ret: 'return p;' }, [o, 'F.cam.w', own(names)])}\n return p; }`;
}
