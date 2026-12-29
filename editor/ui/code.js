// The code editor: opens over the scene. It knows every name a script can use, and checks while you type.
import { EditorState, Compartment } from '@codemirror/state';
import {
  EditorView,
  keymap,
  lineNumbers,
  highlightActiveLine,
  highlightActiveLineGutter,
  drawSelection,
  highlightSpecialChars,
  hoverTooltip,
} from '@codemirror/view';
import { defaultKeymap, history, historyKeymap, indentWithTab, toggleComment } from '@codemirror/commands';
import { javascript } from '@codemirror/lang-javascript';
import {
  indentUnit,
  bracketMatching,
  indentOnInput,
  syntaxHighlighting,
  HighlightStyle,
  foldKeymap,
  syntaxTree,
} from '@codemirror/language';
import { autocompletion, completionKeymap, closeBrackets, closeBracketsKeymap, snippetCompletion } from '@codemirror/autocomplete';
import { searchKeymap, highlightSelectionMatches, search } from '@codemirror/search';
import { lintGutter, linter, lintKeymap } from '@codemirror/lint';
import { tags as t } from '@lezer/highlight';
import { h, icon, menu, float, coarse, debounce, fill } from './dom.js';
import { S, on, emit, run, breakUndo } from './store.js';
import { read } from '../core/script.js';
import { API, EVENTS, HELPERS, SELF } from '../core/api.js';

const ink = HighlightStyle.define([
  { tag: [t.keyword, t.modifier, t.operatorKeyword, t.controlKeyword], fontWeight: '750' },
  { tag: [t.comment, t.lineComment, t.blockComment], color: 'var(--dim)', fontStyle: 'italic' },
  {
    tag: [t.string, t.special(t.string), t.regexp],
    textDecoration: 'underline',
    textDecorationColor: 'var(--faint)',
    textUnderlineOffset: '3px',
  },
  { tag: [t.number, t.bool, t.null], fontWeight: '650' },
  {
    tag: [t.definition(t.variableName), t.definition(t.propertyName), t.function(t.definition(t.propertyName)), t.className],
    fontWeight: '750',
  },
  { tag: [t.punctuation, t.bracket, t.operator], color: 'var(--dim)' },
  { tag: t.invalid, textDecoration: 'line-through' },
]);
const look = EditorView.theme({
  '&': { height: '100%' },
  '.cm-scroller': { fontFamily: 'ui-monospace,SFMono-Regular,Menlo,Consolas,monospace', lineHeight: '1.6', overscrollBehavior: 'contain' },
  '.cm-content': { padding: '10px 0 40vh', caretColor: 'var(--ink)' },
  '.cm-gutters': { background: 'transparent', color: 'var(--faint)', border: 0, paddingLeft: '6px' },
  '.cm-activeLineGutter': { background: 'transparent', color: 'var(--ink)' },
  '.cm-activeLine': { background: 'rgba(var(--rgb),.05)' },
  '.cm-cursor': { borderLeftColor: 'var(--ink)', borderLeftWidth: '2px' },
  '&.cm-focused .cm-selectionBackground,.cm-selectionBackground': { background: 'rgba(var(--rgb),.24)!important' },
  '.cm-matchingBracket': { background: 'rgba(var(--rgb),.2)!important', outline: 'none' },
  '.cm-lintRange-error': { backgroundImage: 'none', textDecoration: 'underline wavy var(--ink) 1.5px', textUnderlineOffset: '4px' },
  '.cm-lintRange-warning': { backgroundImage: 'none', textDecoration: 'underline dotted var(--ink) 1.5px', textUnderlineOffset: '4px' },
  '.cm-searchMatch': { background: 'rgba(var(--rgb),.2)', outline: '1px solid var(--dim)' },
  '.cm-searchMatch-selected': { background: 'var(--ink)', color: 'var(--bg)' },
  '.cm-lint-marker': { width: '8px', height: '8px', content: '""', borderRadius: '50%', background: 'var(--ink)', marginTop: '7px' },
});

// ---------- suggestions ----------
const opt = (e, type, o = {}) => ({
  label: e.name,
  type,
  detail: e.call ? /\(.*\)/.exec(e.sig)?.[0] : undefined,
  info: e.about,
  apply:
    e.call && !o.bare
      ? (v, c, from, to) => {
          const none = /^\w+\(\)/.test(e.sig),
            s = e.name + '()';
          v.dispatch({
            changes: { from, to, insert: s },
            selection: { anchor: from + s.length - (none ? 0 : 1) },
            userEvent: 'input.complete',
          });
        }
      : undefined,
});
const expand = l =>
  l.flatMap(e =>
    e.call
      ? [e]
      : e.sig
          .split(/,\s*/)
          .filter(s => /^\w+$/.test(s))
          .map(name => ({ ...e, name, call: false }))
          .concat(/^\w+$/.test(e.sig.split(',')[0]) ? [] : [e]),
  );
const LISTS = Object.fromEntries(Object.entries(API).map(([k, a]) => [k, expand(a.list).map(e => opt(e, e.call ? 'method' : 'property'))]));
const things =
    /(?:this\.(?:object|game\.player|game\.find\([^)]*\)|game\.spawn\([^)]*\)|target|to)|\b(?:player|other|thing|enemy|target|shot|coin))(?:\?)?\.(\w*)$/,
  chains = {
    game: /this\.game\.(\w*)$/,
    input: /this\.input\.(\w*)$/,
    camera: /this\.camera\.(\w*)$/,
    physics: /this\.physics\??\.(\w*)$/,
    sound: /this\.sound\.(\w*)$/,
    ui: /this\.ui\.(\w*)$/,
  };
function suggest(c) {
  const line = c.state.doc.lineAt(c.pos),
    before = line.text.slice(0, c.pos - line.from);
  if (/\/\/.*$/.test(before)) return null;
  const inText = syntaxTree(c.state).resolveInner(c.pos, -1).name === 'String';
  let m;
  if (inText) {
    const s = /(['"])([^'"]*)$/.exec(before);
    if (!s) return null;
    const from = c.pos - s[2].length,
      w = before.slice(0, before.length - s[2].length),
      D = S.doc,
      pick = (l, type) => ({ from, options: l.map(label => ({ label, type })), validFor: /^[^'"]*$/ });
    if (/find\(\s*['"]$|findAll\(\s*['"]$/.test(w)) {
      const n = new Set();
      for (const s2 of Object.values(D.scenes))
        for (const o of Object.values(s2.objects)) {
          n.add(o.name);
          if (o.tag) n.add(o.tag);
        }
      return pick([...n], 'variable');
    }
    if (/spawn\(\s*['"]$/.test(w)) return pick(Object.keys(D.prefabs), 'class');
    if (/load\(\s*['"]$/.test(w)) return pick(Object.keys(D.scenes), 'namespace');
    if (/sfx\(\s*['"]$/.test(w))
      return pick(
        [
          'jump',
          'coin',
          'hit',
          'explosion',
          'laser',
          'power',
          'click',
          'step',
          'land',
          'lose',
          'win',
          'whoosh',
          'splash',
          'pop',
          'ring',
          'boing',
          ...Object.keys(D.files).filter(f => D.files[f].kind === 'sound'),
        ],
        'text',
      );
    if (/burst\(\s*['"]$/.test(w))
      return pick(['sparks', 'dust', 'smoke', 'fire', 'magic', 'confetti', 'stars', 'splash', 'ring', 'bubbles'], 'text');
    if (/(down|pressed|released)\(\s*['"]$/.test(w))
      return pick(['jump', 'fire', 'use', 'run', 'pause', 'space', 'shift', 'click', 'w', 'a', 's', 'd', 'e', 'q'], 'text');
    if (/get\(\s*['"]$/.test(w))
      return pick(
        Object.keys(D.scripts).map(f => f.replace(/\.js$/, '')),
        'class',
      );
    return null;
  }
  for (const k in chains) if ((m = chains[k].exec(before))) return { from: c.pos - m[1].length, options: LISTS[k], validFor: /^\w*$/ };
  if ((m = things.exec(before))) return { from: c.pos - m[1].length, options: LISTS.object, validFor: /^\w*$/ };
  if ((m = /this\.(\w*)$/.exec(before))) {
    const r = read(c.state.doc.toString(), 'x.js'),
      mine = [
        ...r.fields.map(f => ({ label: f.name, type: 'variable', info: f.tip })),
        ...r.methods.map(n => ({ label: n, type: 'method', detail: '()' })),
      ];
    return {
      from: c.pos - m[1].length,
      options: [...mine, ...SELF.filter(k => API[k]).map(k => ({ label: k, type: 'namespace', info: API[k].about, boost: 2 }))],
      validFor: /^\w*$/,
    };
  }
  if (/\.\w*$/.test(before)) return null;
  m = /(\w+)$/.exec(before);
  if (!m && !c.explicit) return null;
  const from = c.pos - (m ? m[1].length : 0),
    node = syntaxTree(c.state).resolveInner(c.pos, -1);
  let body = false;
  for (let n = node; n; n = n.parent) {
    if (n.name === 'Block') break;
    if (n.name === 'ClassBody') {
      body = true;
      break;
    }
  }
  if (body)
    return {
      from,
      options: EVENTS.map(e =>
        snippetCompletion(`${e.sig} {\n  \${}\n}`, { label: e.name, type: 'function', detail: /\(.*\)/.exec(e.sig)[0], info: e.about }),
      ),
      validFor: /^\w*$/,
    };
  const words = new Set();
  for (const w of c.state.doc.toString().matchAll(/\b(?:const|let|var|function|class)\s+(\w+)/g)) words.add(w[1]);
  return {
    from,
    options: [
      ...HELPERS.map(e => opt(e, e.call ? 'function' : 'variable')),
      ...[...words].map(label => ({ label, type: 'variable' })),
      { label: 'this', type: 'keyword', boost: 3 },
      ...[
        'const',
        'let',
        'if',
        'else',
        'for',
        'of',
        'return',
        'await',
        'async',
        'function',
        'true',
        'false',
        'null',
        'new',
        'while',
        'break',
        'continue',
      ].map(label => ({ label, type: 'keyword' })),
      { label: 'Math', type: 'class' },
    ],
    validFor: /^\w*$/,
  };
}
const about = hoverTooltip((v, pos) => {
  const w = v.state.wordAt(pos);
  if (!w) return null;
  const name = v.state.sliceDoc(w.from, w.to),
    before = v.state.sliceDoc(Math.max(0, w.from - 40), w.from);
  let e = null;
  for (const k in chains) if (new RegExp(`this\\.${k}\\??\\.$`).test(before)) e = API[k].list.find(x => x.name === name);
  if (!e && /\.$/.test(before)) e = API.object.list.find(x => x.name === name);
  if (!e) e = EVENTS.find(x => x.name === name) || HELPERS.find(x => x.name === name);
  return e
    ? {
        pos: w.from,
        end: w.to,
        above: true,
        create: () => ({
          dom: h(
            'div',
            { style: 'padding:7px 11px;max-width:300px;line-height:1.4' },
            h('b', e.sig),
            h('div', { style: 'color:var(--dim)' }, e.about),
          ),
        }),
      }
    : null;
});

// ---------- the panel ----------
let box,
  tabs,
  foot,
  ed,
  file = null,
  open = [],
  quiet = false;
const states = new Map(),
  scroll = new Map();
const mark = linter(
  v => {
    const r = read(v.state.doc.toString(), file || 'x.js'),
      D = v.state.doc,
      at = (e, severity) => {
        const l = D.line(Math.min(Math.max(1, e.line), D.lines)),
          from = Math.min(l.from + Math.max(0, (e.column || 1) - 1), l.to),
          w = v.state.wordAt(from);
        return { from: w?.from ?? from, to: Math.max(w?.to ?? from + 1, from), severity, message: e.message + (e.fix ? '. ' + e.fix : '') };
      };
    return [...r.errors.map(e => at(e, 'error')), ...r.warnings.map(e => at(e, 'warning'))].map(d => ({
      ...d,
      to: Math.min(d.to, D.length),
      from: Math.min(d.from, D.length),
    }));
  },
  { delay: 220 },
);
const write = debounce(() => {
  if (!file || S.doc.scripts[file] === undefined) return;
  const code = ed.state.doc.toString();
  if (code === S.doc.scripts[file]) return;
  quiet = true;
  run([{ script: file, code }], { label: 'Edit ' + file, key: 'code:' + file, stay: 2500 });
  quiet = false;
}, 260);
const setup = [
  lineNumbers(),
  highlightActiveLineGutter(),
  highlightSpecialChars(),
  history(),
  drawSelection(),
  EditorState.allowMultipleSelections.of(true),
  indentOnInput(),
  indentUnit.of('  '),
  bracketMatching(),
  closeBrackets(),
  autocompletion({ override: [suggest], icons: false, maxRenderedOptions: 60 }),
  highlightActiveLine(),
  highlightSelectionMatches(),
  search({ top: true }),
  lintGutter(),
  mark,
  about,
  javascript(),
  syntaxHighlighting(ink),
  look,
  EditorState.tabSize.of(2),
  EditorView.lineWrapping,
  keymap.of([
    {
      key: 'Mod-s',
      run: () => {
        write.now();
        return true;
      },
    },
    { key: 'Mod-/', run: toggleComment },
    {
      key: 'Escape',
      run: () => {
        if (document.querySelector('.cm-tooltip-autocomplete')) return false;
        close();
        return true;
      },
    },
    ...closeBracketsKeymap,
    ...defaultKeymap,
    ...searchKeymap,
    ...historyKeymap,
    ...foldKeymap,
    ...completionKeymap,
    ...lintKeymap,
    indentWithTab,
  ]),
  EditorView.updateListener.of(u => {
    if (u.docChanged) {
      write();
      note();
    }
  }),
  EditorView.contentAttributes.of({ 'aria-label': 'Script', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false' }),
];
void Compartment;
const fresh = code => EditorState.create({ doc: code, extensions: setup });
export function codePanel(host) {
  box = h(
    'section',
    { id: 'code', hidden: true, 'aria-label': 'Code' },
    (tabs = h('div.ctabs')),
    h('div.cmhost', { style: 'flex:1;min-height:0' }),
    (foot = h('div.foot')),
  );
  host.append(box);
  ed = new EditorView({ state: fresh(''), parent: box.querySelector('.cmhost') });
  on('code', f => show(f));
  on('codeline', ([f, l]) => {
    show(f);
    if (l) jump(l);
  });
  on('doc', e => {
    if (e?.project) {
      open = [];
      states.clear();
      file = null;
      close();
      return;
    }
    if (quiet || box.hidden) return;
    const gone = open.filter(f => S.doc.scripts[f] === undefined);
    if (gone.length) {
      open = open.filter(f => !gone.includes(f));
      for (const f of gone) states.delete(f);
      if (!open.length) return close();
      if (gone.includes(file)) {
        file = null;
        return show(open[0]);
      }
    }
    sync();
    draw();
  });
}
function sync() {
  // someone else changed this script: an AI, undo, or a file on disk
  if (!file) return;
  const want = S.doc.scripts[file],
    have = ed.state.doc.toString();
  if (want === have) return;
  let a = 0,
    b = 0;
  const n = Math.min(want.length, have.length);
  while (a < n && want[a] === have[a]) a++;
  while (b < n - a && want[want.length - 1 - b] === have[have.length - 1 - b]) b++;
  ed.dispatch({ changes: { from: a, to: have.length - b, insert: want.slice(a, want.length - b) } });
  write.now();
}
export function show(f) {
  if (S.doc.scripts[f] === undefined) return;
  if (file && file !== f) {
    write.now();
    states.set(file, ed.state);
    scroll.set(file, ed.scrollDOM.scrollTop);
  }
  if (!open.includes(f)) open.push(f);
  const was = file;
  file = f;
  box.hidden = false;
  if (was !== f) {
    ed.setState(states.get(f) || fresh(S.doc.scripts[f]));
    breakUndo();
    requestAnimationFrame(() => {
      ed.scrollDOM.scrollTop = scroll.get(f) || 0;
    });
  }
  sync();
  draw();
  note();
  emit('codeopen', true);
  if (!coarse()) ed.focus();
}
export function close() {
  if (box.hidden) return;
  write.now();
  box.hidden = true;
  emit('codeopen', false);
}
export const codeOpen = () => box && !box.hidden;
function jump(line) {
  const D = ed.state.doc,
    l = D.line(Math.min(line, D.lines));
  ed.dispatch({
    selection: { anchor: l.from + /^\s*/.exec(l.text)[0].length },
    effects: EditorView.scrollIntoView(l.from, { y: 'center' }),
  });
  ed.focus();
}
function draw() {
  fill(
    tabs,
    ...open.map(f =>
      h(
        'div',
        { class: 't' + (f === file ? ' on' : '') },
        h('button', { onclick: () => show(f) }, f.replace(/\.js$/, '')),
        h(
          'button',
          {
            'aria-label': 'Close ' + f,
            onclick: () => {
              write.now();
              open = open.filter(x => x !== f);
              states.delete(f);
              if (!open.length) {
                file = null;
                return close();
              }
              if (f === file) {
                file = null;
                show(open[open.length - 1]);
              } else draw();
            },
          },
          icon('close', 13),
        ),
      ),
    ),
    h(
      'button.tb',
      {
        'aria-label': 'Open another script',
        title: 'Open another script',
        onclick: e =>
          menu(
            [
              ...Object.keys(S.doc.scripts).map(f => ({ label: f.replace(/\.js$/, ''), icon: 'script', run: () => show(f) })),
              '-',
              { label: 'New script', icon: 'plus', run: () => emit('newscript') },
            ],
            e.currentTarget,
            { search: 'Search scripts' },
          ),
      },
      icon('plus', 16),
    ),
    h('span', { style: 'flex:1' }),
    h('button.tb', { onclick: e => words(e.currentTarget) }, 'What can I use?'),
    h('button.tb', { 'aria-label': 'Close the code editor', title: 'Back to the scene (Esc)', onclick: close }, icon('close')),
  );
}
function words(at) {
  const list = Object.entries(API).flatMap(([k, a]) => [
    { title: `this.${k}: ${a.about}` },
    ...a.list.map(e => ({
      label: e.sig,
      about: e.about,
      words: k,
      run: () => {
        ed.focus();
        const p = ed.state.selection.main.head,
          s = `this.${k}.${e.name}${e.call ? '()' : ''}`;
        ed.dispatch({ changes: { from: p, insert: s }, selection: { anchor: p + s.length } });
      },
    })),
  ]);
  menu(
    [
      { title: 'Called by the game' },
      ...EVENTS.map(e => ({
        label: e.sig,
        about: e.about,
        run: () => {
          ed.focus();
          const code = ed.state.doc.toString(),
            i = code.lastIndexOf('}');
          const s = `\n  ${e.sig} {\n    \n  }\n`;
          ed.dispatch({ changes: { from: i, insert: s }, selection: { anchor: i + s.length - 5 }, scrollIntoView: true });
        },
      })),
      ...list,
      { title: 'Helpers' },
      ...HELPERS.map(e => ({
        label: e.sig,
        about: e.about,
        run: () => {
          ed.focus();
          const p = ed.state.selection.main.head;
          ed.dispatch({ changes: { from: p, insert: e.name } });
        },
      })),
    ],
    at,
    { search: 'Search everything', wide: true, end: true },
  );
}
function note() {
  const r = read(ed.state.doc.toString(), file || 'x.js'),
    e = r.errors[0] || r.warnings[0],
    n = r.errors.length + r.warnings.length;
  fill(
    foot,
    e
      ? h(
          'button',
          { class: r.errors.length ? 'bad' : '', onclick: () => jump(e.line) },
          `Line ${e.line}: ${e.message}${e.fix ? '. ' + e.fix : ''}`,
        )
      : h(
          'span',
          { style: 'color:var(--dim)' },
          r.kind === 'module' && ed.state.doc.length
            ? 'Other scripts can import from this one'
            : r.fields.length
              ? `${r.fields.length} ${r.fields.length === 1 ? 'value shows' : 'values show'} in the Inspector`
              : 'Write speed = 5; // 0 to 10 at the top of the class to get a slider',
        ),
    n > 1 ? h('span', { style: 'color:var(--dim)' }, `and ${n - 1} more`) : null,
  );
}
void float;
