// Reads game scripts without running them: finds mistakes, finds the values to show in the Inspector, and turns a
// script into something the running game can start. Used by the code editor, by every AI and by the game itself.
import { parse } from 'acorn';
import { API, EVENT_NAMES, HELPER_NAMES, HABITS, SELF } from './api.js';
import { hex, mean, closest } from './doc.js';

const GLOBALS = new Set(
  'Math JSON Object Array String Number Boolean Map Set WeakMap WeakSet WeakRef Date RegExp Promise Symbol Error TypeError RangeError BigInt Proxy Reflect Intl Infinity NaN undefined parseInt parseFloat isNaN isFinite encodeURIComponent decodeURIComponent encodeURI decodeURI structuredClone queueMicrotask console window document self globalThis navigator performance location history screen localStorage sessionStorage fetch URL URLSearchParams Blob File FileReader FormData Headers Request Response WebSocket Worker Image Audio AudioContext OffscreenCanvas HTMLCanvasElement HTMLElement Path2D ImageData createImageBitmap setTimeout clearTimeout setInterval clearInterval requestAnimationFrame cancelAnimationFrame addEventListener removeEventListener dispatchEvent CustomEvent Event KeyboardEvent MouseEvent TextEncoder TextDecoder AbortController crypto btoa atob matchMedia getComputedStyle devicePixelRatio innerWidth innerHeight alert confirm prompt arguments Float32Array Float64Array Int8Array Int16Array Int32Array Uint8Array Uint8ClampedArray Uint16Array Uint32Array ArrayBuffer DataView Atomics Iterator speechSynthesis SpeechSynthesisUtterance'.split(
    ' ',
  ),
);
const HANDLERS = {
  Update: 'update',
  Start: 'start',
  Awake: 'start',
  awake: 'start',
  init: 'start',
  setup: 'start',
  ready: 'start',
  onStart: 'start',
  onUpdate: 'update',
  FixedUpdate: 'fixed',
  fixedUpdate: 'fixed',
  LateUpdate: 'late',
  lateUpdate: 'late',
  onHit: 'hit',
  onCollision: 'hit',
  onCollisionEnter: 'hit',
  OnCollisionEnter: 'hit',
  onTriggerEnter: 'hit',
  OnTriggerEnter: 'hit',
  onCollisionExit: 'leave',
  onTriggerExit: 'leave',
  onLeave: 'leave',
  onTap: 'tap',
  onClick: 'tap',
  onPointerDown: 'press',
  OnMouseDown: 'press',
  onDestroy: 'removed',
  OnDestroy: 'removed',
  destroy: 'removed',
  onLand: 'land',
  onJump: 'jump',
  onRemove: 'removed',
};
const REFS = {
  object: 'object',
  thing: 'object',
  target: 'object',
  prefab: 'prefab',
  sound: 'sound',
  image: 'image',
  picture: 'image',
  texture: 'image',
  material: 'material',
  scene: 'scene',
  model: 'model',
  animation: 'animation',
};

export function walk(node, f, up = null) {
  if (!node || typeof node.type !== 'string') return;
  if (f(node, up) === false) return;
  for (const k in node) {
    if (k === 'loc' || k === 'range') continue;
    const v = node[k];
    if (Array.isArray(v)) {
      for (const x of v) if (x && typeof x.type === 'string') walk(x, f, node);
    } else if (v && typeof v.type === 'string') walk(v, f, node);
  }
}

const memo = new Map();
export function read(code, name = 'Script.js') {
  // everything there is to know about one script
  const key = name + '\n' + code;
  let r = memo.get(key);
  if (r) return r;
  if (memo.size > 300) memo.clear();
  r = look(String(code), name);
  memo.set(key, r);
  return r;
}
function look(code, name) {
  const out = {
      name,
      ok: true,
      kind: 'module',
      errors: [],
      warnings: [],
      fields: [],
      methods: [],
      events: [],
      imports: [],
      exports: [],
      calls: [],
      title: name.replace(/\.js$/, ''),
      about: '',
    },
    comments = [];
  let ast;
  try {
    ast = parse(code, { ecmaVersion: 'latest', sourceType: 'module', locations: true, onComment: comments, allowHashBang: true });
  } catch (e) {
    const line = e.loc?.line || 1,
      text = code.split('\n')[line - 1] || '',
      m = e.message.replace(/\s*\(\d+:\d+\)$/, '');
    out.ok = false;
    out.errors.push({
      line,
      column: (e.loc?.column || 0) + 1,
      message:
        SAY[m] ||
        (m === 'Unexpected token'
          ? text.trim()
            ? `Didn't expect "${(text.slice(e.loc.column).match(/^\w+|^\S/) || ['the end of the line'])[0]}" here`
            : 'Something is missing before this line, often a } or )'
          : m),
      text: text.trim(),
    });
    return out;
  }
  const warn = (n, message, fix) => out.warnings.push({ line: n.loc.start.line, column: n.loc.start.column + 1, message, fix }),
    top = comments.find(c => c.start < (ast.body[0]?.start ?? 0));
  if (top) out.about = clean(top.value);
  let cls = null;
  const classes = new Map();
  for (const n of ast.body) {
    if (n.type === 'ImportDeclaration') out.imports.push(n.source.value);
    if (n.type === 'ClassDeclaration') classes.set(n.id.name, n);
    if (n.type === 'ExportNamedDeclaration') {
      if (n.source) out.imports.push(n.source.value);
      const d = n.declaration;
      if (d?.id) {
        out.exports.push(d.id.name);
        if (d.type === 'ClassDeclaration') classes.set(d.id.name, d);
      } else if (d) for (const v of d.declarations) names(v.id, out.exports);
      for (const s of n.specifiers) out.exports.push(s.exported.name);
    }
    if (n.type === 'ExportDefaultDeclaration') {
      out.exports.push('default');
      if (/Class/.test(n.declaration.type)) cls = n.declaration;
      else if (n.declaration.type === 'Identifier') cls = classes.get(n.declaration.name) || { late: n.declaration.name };
    }
  }
  if (cls?.late) cls = classes.get(cls.late) || null;
  if (!cls && !out.exports.length && classes.size) {
    const [n, c] = [...classes][0];
    warn(c, `Nothing uses class ${n} yet`, `Write "export default class ${n}" so objects can have it`);
  }
  if (cls) {
    out.kind = 'script';
    readClass(cls, code, comments, out, warn);
  }
  scope(ast, warn, out);
  members(ast, cls, warn, out);
  return out;
}
const SAY = {
  'Unterminated string constant': 'This text never closes. Add the missing quote',
  'Unterminated template': 'This `text` never closes. Add the missing `',
  'Unterminated comment': 'This comment never closes. Add */',
  'Unterminated regular expression': 'This pattern never closes',
  "'return' outside of function": 'return only works inside a function',
};
const clean = s =>
  s
    .split('\n')
    .map(l => l.replace(/^\s*\*?\s?/, '').trim())
    .filter(l => l && !l.startsWith('@'))
    .join(' ')
    .trim();
const names = (p, out) => {
  if (!p) return out;
  if (p.type === 'Identifier') out.push(p.name);
  else if (p.type === 'ObjectPattern') p.properties.forEach(q => names(q.value || q.argument, out));
  else if (p.type === 'ArrayPattern') p.elements.forEach(q => names(q, out));
  else if (p.type === 'AssignmentPattern') names(p.left, out);
  else if (p.type === 'RestElement') names(p.argument, out);
  return out;
};

// ---------- values for the Inspector ----------
function value(n) {
  if (!n) return undefined;
  if (n.type === 'Literal' && (n.value === null || ['number', 'string', 'boolean'].includes(typeof n.value))) return n.value;
  if (n.type === 'UnaryExpression' && n.operator === '-' && typeof n.argument.value === 'number') return -n.argument.value;
  if (n.type === 'ArrayExpression') {
    const l = n.elements.map(value);
    return l.some(v => v === undefined) ? undefined : l;
  }
  if (n.type === 'TemplateLiteral' && !n.expressions.length) return n.quasis[0].value.cooked;
  return undefined;
}
function readClass(cls, code, comments, out, warn) {
  if (cls.id) out.className = cls.id.name;
  if (cls.superClass && cls.superClass.name === 'Script')
    warn(cls.superClass, 'Script is not needed', 'Write "export default class' + (cls.id ? ' ' + cls.id.name : '') + ' {"');
  for (const m of cls.body.body) {
    if (m.static || m.computed || m.key?.type === 'PrivateIdentifier') continue;
    const n = m.key?.name ?? m.key?.value;
    if (m.type === 'MethodDefinition') {
      if (m.kind === 'method') {
        out.methods.push(n);
        if (EVENT_NAMES.has(n) || n.startsWith('on_')) out.events.push(n);
        else if (HANDLERS[n] && !cls.body.body.some(x => x.key?.name === HANDLERS[n]))
          warn(m, `Nothing calls ${n}()`, `Name it ${HANDLERS[n]}()`);
      }
      continue;
    }
    if (m.type !== 'PropertyDefinition' || n.startsWith('_')) continue;
    if (SELF.includes(n)) {
      out.errors.push({
        line: m.loc.start.line,
        column: m.loc.start.column + 1,
        message: `"${n}" is already taken: this.${n} is ${API[n]?.about || 'the name of the object'}`,
        fix: `Pick another name, like my${n[0].toUpperCase()}${n.slice(1)}`,
      });
      out.ok = false;
      continue;
    }
    const d = m.value ? value(m.value) : undefined;
    (out.private ||= []).push(n);
    if (d === undefined) continue;
    const line = m.loc.end.line,
      after = comments.find(c => c.type === 'Line' && c.loc.start.line === line && c.start >= m.end),
      before = comments.find(c => c.type === 'Block' && c.loc.end.line === m.loc.start.line - 1 && c.value.startsWith('*')),
      note = after ? after.value.trim() : '',
      F = { name: n, d, label: label(n) };
    let tip = before ? clean(before.value) : '',
      rest = note;
    const kind =
      /^(objects?|things?|targets?|prefabs?|sounds?|images?|pictures?|textures?|materials?|scenes?|models?|animations?)\b[.,:]?\s*/i.exec(
        note,
      );
    if (typeof d === 'number') {
      F.t = 'num';
      const r = /(-?\d+(?:\.\d+)?)\s*(?:to|-|\.\.|–)\s*(-?\d+(?:\.\d+)?)/.exec(note);
      if (r) {
        F.min = +r[1];
        F.max = +r[2];
        rest = (note.slice(0, r.index) + note.slice(r.index + r[0].length)).replace(/^[\s,.:]+|[\s,:]+$/g, '');
      }
      if (/\b(degrees)\b/i.test(note)) F.unit = '°';
      if (/\bwhole\b/i.test(note)) F.whole = true;
    } else if (typeof d === 'boolean') F.t = 'bool';
    else if (typeof d === 'string') {
      const l = note
        .replace(/\.$/, '')
        .split(/\s*(?:,|\||\bor\b)\s*/)
        .filter(Boolean);
      if (kind) {
        F.t = 'ref';
        F.to = REFS[kind[1].toLowerCase().replace(/s$/, '')];
        rest = note.slice(kind[0].length);
      } else if (/^#[0-9a-f]{3,8}$/i.test(d) && hex(d)) F.t = 'color';
      else if (l.length > 1 && l.includes(d) && l.every(x => x.length < 24)) {
        F.t = 'pick';
        F.of = l;
        rest = '';
      } else F.t = 'text';
    } else if (d === null) {
      F.t = 'ref';
      F.to = kind ? REFS[kind[1].toLowerCase().replace(/s$/, '')] : 'object';
      if (kind) rest = note.slice(kind[0].length);
    } else if (Array.isArray(d)) {
      if ((d.length === 2 || d.length === 3) && d.every(v => typeof v === 'number')) {
        F.t = 'vec';
        F.n = d.length;
      } else if (kind && d.every(v => typeof v === 'string')) {
        F.t = 'list';
        F.to = REFS[kind[1].toLowerCase().replace(/s$/, '')];
        rest = note.slice(kind[0].length);
      } else if (d.every(v => typeof v === 'string') && d.length) {
        F.t = 'list';
        F.to = 'text';
      } else continue;
    }
    F.tip = [tip, rest.trim()].filter(Boolean).join(' ') || undefined;
    F.line = m.loc.start.line;
    out.fields.push(F);
  }
}
export const label = n => {
  const s = n.replace(/([a-z\d])([A-Z])/g, '$1 $2').replace(/_/g, ' ');
  return s[0].toUpperCase() + s.slice(1).toLowerCase();
};

// ---------- names that don't exist ----------
function scope(ast, warn, out) {
  const seen = new Set(),
    check = (id, S) => {
      for (let s = S; s; s = s.up) if (s.has.has(id.name)) return;
      if (GLOBALS.has(id.name) || HELPER_NAMES.has(id.name) || seen.has(id.name)) return;
      seen.add(id.name);
      const all = [...HELPER_NAMES];
      for (let s = S; s; s = s.up) all.push(...s.has);
      const self = SELF.includes(id.name) || id.name === 'player' || id.name === 'state';
      const e = {
        line: id.loc.start.line,
        column: id.loc.start.column + 1,
        message: `"${id.name}" is not defined`,
        fix:
          HABITS[id.name] ||
          (self
            ? id.name === 'player'
              ? 'Use this.game.player'
              : id.name === 'state'
                ? 'Use this.game.state'
                : `Use this.${id.name}`
            : mean(id.name, all)) ||
          undefined,
        name: id.name,
      };
      out.errors.push(e);
      out.ok = false;
    };
  const make = up => ({ up, has: new Set() }),
    hoist = (body, S) => {
      for (const n of body) {
        const d = n.type.startsWith('Export') ? n.declaration : n;
        if (!d) continue;
        if ((d.type === 'FunctionDeclaration' || d.type === 'ClassDeclaration') && d.id) S.has.add(d.id.name);
        if (d.type === 'VariableDeclaration') for (const v of d.declarations) names(v.id, []).forEach(x => S.has.add(x));
        if (d.type === 'ImportDeclaration') for (const s of d.specifiers) S.has.add(s.local.name);
      }
    };
  const vars = (n, S) =>
    walk(n, x => {
      if (/Function/.test(x.type) && x !== n) return false;
      if (x.type === 'VariableDeclaration' && x.kind === 'var') for (const v of x.declarations) names(v.id, []).forEach(q => S.has.add(q));
    });
  const go = (n, S) => {
      if (!n || typeof n.type !== 'string') return;
      switch (n.type) {
        case 'Identifier':
          return check(n, S);
        case 'Program':
        case 'BlockStatement':
        case 'StaticBlock': {
          const s = make(S);
          hoist(n.body, s);
          if (n.type === 'Program') vars(n, s);
          n.body.forEach(x => go(x, s));
          return;
        }
        case 'FunctionDeclaration':
        case 'FunctionExpression':
        case 'ArrowFunctionExpression': {
          const s = make(S);
          if (n.id) s.has.add(n.id.name);
          n.params.forEach(p => {
            names(p, []).forEach(x => s.has.add(x));
            defaults(p, s);
          });
          if (n.body.type === 'BlockStatement') {
            vars(n.body, s);
            go(n.body, s);
          } else go(n.body, s);
          return;
        }
        case 'ClassDeclaration':
        case 'ClassExpression': {
          const s = make(S);
          if (n.id) s.has.add(n.id.name);
          if (n.superClass) go(n.superClass, S);
          n.body.body.forEach(m => {
            if (m.computed) go(m.key, s);
            if (m.type === 'StaticBlock') go(m, s);
            else go(m.value, s);
          });
          return;
        }
        case 'VariableDeclaration':
          n.declarations.forEach(d => {
            defaults(d.id, S);
            go(d.init, S);
          });
          return;
        case 'CatchClause': {
          const s = make(S);
          names(n.param, []).forEach(x => s.has.add(x));
          return go(n.body, s);
        }
        case 'ForStatement':
        case 'ForInStatement':
        case 'ForOfStatement': {
          const s = make(S),
            d = n.init || n.left;
          if (d?.type === 'VariableDeclaration') d.declarations.forEach(v => names(v.id, []).forEach(x => s.has.add(x)));
          go(d, s);
          go(n.test, s);
          go(n.update, s);
          go(n.right, s);
          return go(n.body, s);
        }
        case 'SwitchStatement': {
          go(n.discriminant, S);
          const s = make(S);
          n.cases.forEach(c => hoist(c.consequent, s));
          n.cases.forEach(c => {
            go(c.test, s);
            c.consequent.forEach(x => go(x, s));
          });
          return;
        }
        case 'MemberExpression':
          go(n.object, S);
          if (n.computed) go(n.property, S);
          return;
        case 'Property':
          if (n.computed) go(n.key, S);
          return go(n.value, S);
        case 'LabeledStatement':
          return go(n.body, S);
        case 'BreakStatement':
        case 'ContinueStatement':
        case 'ImportDeclaration':
        case 'MetaProperty':
          return;
        case 'ExportNamedDeclaration':
          if (n.source) return;
          if (n.declaration) return go(n.declaration, S);
          n.specifiers.forEach(s => go(s.local, S));
          return;
        case 'ExportAllDeclaration':
          return;
        case 'UnaryExpression':
          if (n.operator === 'typeof' && n.argument.type === 'Identifier') return;
          return go(n.argument, S);
      }
      for (const k in n) {
        if (k === 'loc') continue;
        const v = n[k];
        if (Array.isArray(v)) v.forEach(x => x && go(x, S));
        else if (v && typeof v.type === 'string') go(v, S);
      }
    },
    defaults = (p, S) => {
      if (!p) return;
      if (p.type === 'AssignmentPattern') {
        go(p.right, S);
        defaults(p.left, S);
      } else if (p.type === 'ObjectPattern')
        p.properties.forEach(q => {
          if (q.computed) go(q.key, S);
          defaults(q.value || q.argument, S);
        });
      else if (p.type === 'ArrayPattern') p.elements.forEach(q => defaults(q, S));
      else if (p.type === 'MemberExpression') go(p, S);
    };
  go(ast, null);
}

// ---------- names on this.object, this.game and the rest ----------
const isThis = (n, k) =>
  n?.type === 'MemberExpression' && !n.computed && n.object.type === 'ThisExpression' && (!k || n.property.name === k);
const which = n => {
  if (isThis(n) && API[n.property.name]) return n.property.name;
  if (isThis(n, 'app')) return null;
  if (n?.type === 'MemberExpression' && !n.computed && isThis(n.object, 'game') && n.property.name === 'player') return 'object';
  return null;
};
function members(ast, cls, warn, out) {
  const told = new Set(),
    say = (n, m, f) => {
      if (told.has(m)) return;
      told.add(m);
      warn(n, m, f);
    },
    mine = new Set([...out.methods, ...(out.private || []), ...SELF, 'game', 'object', 'constructor']);
  if (cls) {
    for (const m of cls.body.body) if (m.key?.name) mine.add(m.key.name);
    walk(cls, n => {
      if (n.type === 'AssignmentExpression') {
        if (isThis(n.left)) mine.add(n.left.property.name);
        else if (n.left.type === 'ObjectPattern' || n.left.type === 'ArrayPattern')
          walk(n.left, x => {
            if (isThis(x)) mine.add(x.property.name);
          });
      }
    });
  }
  const inUpdate = new Set();
  if (cls)
    for (const m of cls.body.body)
      if (m.key?.name === 'update' && m.value?.body)
        walk(m.value.body, n => {
          if (n.type === 'AssignmentExpression') inUpdate.add(n);
        });
  walk(ast, (n, up) => {
    if (n.type === 'MemberExpression' && !n.computed) {
      const name = n.property.name,
        on = which(n.object);
      if (on && !API[on].names.has(name)) {
        const set = up?.type === 'AssignmentExpression' && up.left === n,
          near = closest(name, [...API[on].names], 2);
        if (HABITS[name]) say(n, `this.${on} has no ${name}`, HABITS[name][0].toUpperCase() + HABITS[name].slice(1));
        else if (!set && !(on === 'object' && set))
          say(n, `this.${on} has no ${name}`, near ? `Did you mean ${near}?` : `Look at help("scripts") for what there is`);
        else if (near && on !== 'object') say(n, `this.${on} has no ${name}`, `Did you mean ${near}?`);
      }
      if (cls && isThis(n) && !mine.has(name) && !name.startsWith('_') && !(up?.type === 'AssignmentExpression' && up.left === n)) {
        const isCall = up?.type === 'CallExpression' && up.callee === n;
        say(
          n,
          isCall ? `this.${name}() does not exist` : `this.${name} is never set`,
          HABITS[name]
            ? HABITS[name][0].toUpperCase() + HABITS[name].slice(1)
            : API.object.names.has(name)
              ? `Did you mean this.object.${name}?`
              : API.game.names.has(name)
                ? `Did you mean this.game.${name}?`
                : mean(name, [...mine]) || undefined,
        );
      }
    }
    if (n.type === 'AssignmentExpression' && n.left.type === 'MemberExpression' && !n.left.computed && which(n.left.object) === 'object') {
      const k = n.left.property.name,
        v = n.right;
      if (/^turn[XYZ]$/.test(k) && n.operator === '=' && Math.abs(value(v)) > 7)
        say(n, `${k} = ${value(v)} is in radians`, `Write ${k} = rad(${value(v)})`);
      if (/^turn[XYZ]$/.test(k) && /^[+-]=$/.test(n.operator)) {
        let big = 0;
        walk(v, x => {
          if (x.type === 'Literal' && typeof x.value === 'number') big = Math.max(big, Math.abs(x.value));
          if (x.type === 'CallExpression') big = -1e9;
        });
        if (big > 25) say(n, `${k} is in radians, so this spins very fast`, 'Wrap the degrees in rad()');
      }
      if (/^[xyz]$|^turn[XYZ]$/.test(k) && /^[+-]=$/.test(n.operator) && inUpdate.has(n)) {
        let safe = false;
        walk(v, x => {
          if (x.type === 'Identifier' || x.type === 'CallExpression' || x.type === 'ThisExpression') safe = true;
        });
        if (!safe && value(v) !== undefined)
          say(
            n,
            `${k} changes by ${value(v)} every frame, so it is faster on faster screens`,
            `Multiply by dt: ${k} ${n.operator} ${tidyNum(value(v) * 60)} * dt`,
          );
      }
    }
    if (n.type === 'CallExpression' && n.callee.type === 'MemberExpression' && !n.callee.computed) {
      const on = which(n.callee.object) || (isThis(n.callee.object, 'game') ? 'game' : null),
        a = n.arguments[0],
        v = a && value(a);
      if (on && typeof v === 'string') out.calls.push({ on, name: n.callee.property.name, value: v, line: n.loc.start.line });
    }
  });
}
const tidyNum = v => Math.round(v * 1000) / 1000;

// ---------- getting a script ready to run ----------
// Gives the body of: async ($import, $exports, $loop) => { ... }. Line numbers stay the same as in the script.
export function compile(code, { guard = true } = {}) {
  const ast = parse(code, { ecmaVersion: 'latest', sourceType: 'module', locations: true, allowHashBang: true }),
    edits = [],
    cut = (a, b, t = '') => edits.push([a, b, t]),
    lines = s => '\n'.repeat((s.match(/\n/g) || []).length),
    tail = [];
  if (code.startsWith('#!')) cut(0, 2, '//');
  for (const n of ast.body) {
    if (n.type === 'ImportDeclaration') {
      const src = JSON.stringify(n.source.value),
        all = n.specifiers.find(s => s.type === 'ImportNamespaceSpecifier'),
        rest = n.specifiers
          .filter(s => s !== all)
          .map(s =>
            s.type === 'ImportDefaultSpecifier'
              ? `default: ${s.local.name}`
              : (s.imported.name ?? JSON.stringify(s.imported.value)) + `: ${s.local.name}`,
          );
      cut(
        n.start,
        n.end,
        `${all ? `const ${all.local.name} = await $import(${src});` : ''}${rest.length ? `const { ${rest.join(', ')} } = await $import(${src});` : all ? '' : `await $import(${src});`}${lines(code.slice(n.start, n.end))}`,
      );
    } else if (n.type === 'ExportDefaultDeclaration') {
      const d = n.declaration,
        named = d.id?.name;
      cut(n.start, d.start, named && /Declaration/.test(d.type) ? '' : '$exports.default = ');
      edits.push([d.end, d.end, ';']);
      if (named && /Declaration/.test(d.type)) tail.push(`$exports.default = ${named};`);
    } else if (n.type === 'ExportNamedDeclaration') {
      if (n.source) {
        cut(
          n.start,
          n.end,
          `{ const $m = await $import(${JSON.stringify(n.source.value)}); ${n.specifiers.map(s => `$exports.${s.exported.name} = $m.${s.local.name};`).join(' ')} }${lines(code.slice(n.start, n.end))}`,
        );
      } else if (n.declaration) {
        cut(n.start, n.declaration.start);
        const d = n.declaration,
          l = d.id ? [d.id.name] : d.declarations.flatMap(v => names(v.id, []));
        for (const x of l) tail.push(`Object.defineProperty($exports, ${JSON.stringify(x)}, { get: () => ${x}, enumerable: true });`);
      } else {
        cut(n.start, n.end, lines(code.slice(n.start, n.end)));
        for (const s of n.specifiers)
          tail.push(
            `Object.defineProperty($exports, ${JSON.stringify(s.exported.name)}, { get: () => ${s.local.name}, enumerable: true });`,
          );
      }
    } else if (n.type === 'ExportAllDeclaration')
      cut(n.start, n.end, `Object.assign($exports, await $import(${JSON.stringify(n.source.value)}));`);
  }
  if (guard)
    walk(ast, n => {
      if (/^(For|ForIn|ForOf|While|DoWhile)Statement$/.test(n.type) && n.body) {
        const L = `$loop(${n.loc.start.line});`;
        if (n.body.type === 'BlockStatement') edits.push([n.body.start + 1, n.body.start + 1, L]);
        else {
          edits.push([n.body.start, n.body.start, `{${L}`]);
          edits.push([n.body.end, n.body.end, '}']);
        }
      }
    });
  edits.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  let out = '',
    at = 0;
  for (const [a, b, t] of edits) {
    if (a < at) continue;
    out += code.slice(at, a) + t;
    at = b;
  }
  return out + code.slice(at) + (tail.length ? '\n' + tail.join(' ') : '');
}

export const STARTER = name =>
  `// What this does, in one line\nexport default class ${
    name
      .replace(/\.js$/, '')
      .replace(/[^\w$]/g, '')
      .replace(/^\d/, 'S$&') || 'Script'
  } {\n  speed = 2; // 0 to 10, metres a second\n\n  start() {\n    \n  }\n\n  update(dt) {\n    \n  }\n}\n`;
