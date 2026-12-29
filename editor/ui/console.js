// The Console: what the game says while it runs, and a line to type code into.
import { h, icon, menu, fill } from './dom.js';
import { S, on, emit, select, get } from './store.js';
import { Play } from './play.js';

let box,
  list = [],
  show = { log: true, warn: true, error: true },
  line,
  past = [],
  at = 0;
export const counts = () => {
  const c = { log: 0, warn: 0, error: 0 };
  for (const l of list) c[l.kind === 'out' ? 'log' : l.kind] += l.n;
  return c;
};
export const lastLine = () => list[list.length - 1] || null;
export const errors = () => list.filter(l => l.kind === 'error');
export function consolePanel(el) {
  box = h('div.log', { role: 'log', 'aria-label': 'Console' });
  line = h('input', {
    placeholder: 'Run code in the game, like game.state',
    spellcheck: 'false',
    autocapitalize: 'off',
    autocomplete: 'off',
    'aria-label': 'Run code in the game',
    onkeydown: e => {
      if (e.key === 'Enter' && line.value.trim()) go(line.value);
      else if (e.key === 'ArrowUp' && past.length) {
        at = Math.max(0, at - 1);
        line.value = past[at] || '';
        e.preventDefault();
      } else if (e.key === 'ArrowDown') {
        at = Math.min(past.length, at + 1);
        line.value = past[at] || '';
      }
    },
  });
  el.append(box, h('div.cmd', icon('right', 14), line));
  draw();
}
async function go(code) {
  past.push(code);
  at = past.length;
  line.value = '';
  push({ kind: 'out', text: '› ' + code, t: Play.stats?.time || 0 });
  if (!S.playing) {
    push({ kind: 'warn', text: 'Press Play first. Code runs inside the game.', t: 0 });
    return;
  }
  try {
    const v = await Play.job('run', code);
    push({
      kind: 'out',
      text: v === null ? 'nothing' : typeof v === 'object' ? JSON.stringify(v, null, 1) : String(v),
      t: Play.stats?.time || 0,
    });
  } catch (e) {
    push({ kind: 'error', text: e.message, t: Play.stats?.time || 0 });
  }
}
export function push(l) {
  const w = list[list.length - 1];
  if (w && w.text === l.text && w.kind === l.kind) {
    w.n++;
    w.t = l.t;
  } else {
    list.push({ n: 1, ...l });
    if (list.length > 1200) list.splice(0, 200);
  }
  later();
  emit('logged', l);
}
let due = false;
const later = () => {
  if (due) return;
  due = true;
  requestAnimationFrame(() => {
    due = false;
    draw();
  });
};
export function clear() {
  list = [];
  draw();
  emit('logged');
}
on('log', push);
on('clearlog', clear);
function draw() {
  if (!box) return;
  const end = box.scrollHeight - box.scrollTop - box.clientHeight < 30,
    l = list.filter(l => show[l.kind === 'out' ? 'log' : l.kind]).slice(-400);
  fill(
    box,
    ...(l.length
      ? l.map(l =>
          h(
            'button',
            {
              class: l.kind,
              onclick: () => {
                if (l.script && S.doc.scripts[l.script]) (emit('code', l.script, l.line), emit('codeline', [l.script, l.line]));
                else if (l.object && get(l.object)) select([l.object]);
              },
            },
            icon({ warn: 'warn', error: 'error', out: 'right' }[l.kind] || 'info', 15),
            h('time', (l.t || 0).toFixed(1)),
            h('span', { style: 'white-space:pre-wrap;overflow-wrap:anywhere' }, l.text),
            l.n > 1 ? h('b', l.n) : null,
          ),
        )
      : [h('p.none', 'Messages from your game show up here.')]),
  );
  if (end) box.scrollTop = box.scrollHeight;
}
export const consoleTools = () => {
  const c = counts();
  return [
    ['error', 'Errors'],
    ['warn', 'Warnings'],
    ['log', 'Messages'],
  ]
    .map(([k, n]) =>
      h(
        'button.tb',
        {
          'aria-pressed': 'false',
          class: 'tb',
          title: n,
          'aria-label': `${n}: ${c[k]}`,
          style: show[k] ? '' : 'opacity:.35',
          onclick: () => {
            show[k] = !show[k];
            draw();
            emit('logged');
          },
        },
        icon(k === 'log' ? 'info' : k, 15),
        String(c[k]),
      ),
    )
    .concat(h('button.tb', { onclick: clear }, 'Clear'));
};
void menu;
