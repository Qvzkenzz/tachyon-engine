// Letting other AI apps edit this game over MCP. In the desktop app they talk to a small server on this computer.
// On the web they talk to an online one, which keeps a copy of the game and passes changes along as they happen.
import { h, icon, dialog, toast, fill } from './dom.js';
import { S, on, emit, commit, store } from './store.js';
import { diff, patch } from '../core/doc.js';
import { runTool } from '../core/tools.js';
import { context, b64 } from './ai.js';

const desk = window.desk || null;
let cloud;
export const cloudInfo = async () => {
  if (cloud === undefined)
    try {
      const r = await fetch('cloud.json', { cache: 'no-store' });
      cloud = r.ok ? await r.json() : null;
    } catch {
      cloud = null;
    }
  return cloud?.api ? cloud : null;
};
const wait = ms => new Promise(r => setTimeout(r, ms));

// ---------- the online link ----------
let L = null,
  sending = false,
  again = false,
  timer = 0,
  ws = null,
  tries = 0,
  beat = 0;
export const linked = () => !!L;
const api = async (path, body) => {
  const c = await cloudInfo();
  if (!c) throw new Error('The online link is not set up');
  const r = await fetch(c.api + path, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ...(L ? { edit: L.edit } : {}), ...body }),
    }),
    j = await r.json().catch(() => null);
  if (!r.ok) throw Object.assign(new Error(j?.error || `The server answered with error ${r.status}`), { status: r.status });
  return j;
};
export async function linkOn() {
  const r = await api('/new', { doc: S.doc, space: S.space });
  L = { room: r.room, key: r.key, edit: r.edit, rev: r.rev, base: S.doc };
  await keepLink();
  hear();
  emit('link', true);
  return L;
}
export async function linkOff(forget) {
  if (!L) return;
  const l = L;
  clearTimeout(timer);
  if (forget) await api('/end', {}).catch(() => {});
  shutSocket();
  L = null;
  if (forget) {
    S.link = null;
    await store().save(S.id, S.doc, { link: null });
  }
  void l;
  emit('link', false);
}
const keepLink = async () => {
  S.link = { room: L.room, key: L.key, edit: L.edit };
  await store().save(S.id, S.doc, { link: S.link });
};
on('project', async () => {
  shutSocket();
  L = null;
  emit('link', false);
  const k = S.link,
    id = S.id;
  if (!k || (desk && !k)) return;
  try {
    const l = (L = { ...k, rev: 0, base: null }),
      r = await api('/pull', { rev: -1 });
    if (S.id !== id || L !== l) return;
    const list = diff(r.doc, S.doc);
    L.base = r.doc;
    L.rev = r.rev;
    if (list.length && r.when > (S.opened || 0) && r.by === 'ai')
      take([{ list: diff(S.doc, r.doc), why: 'Changes made while you were away' }], r.rev, r.doc);
    else push();
    hear();
    emit('link', true);
  } catch (e) {
    L = null;
    if (e.status === 404) {
      S.link = null;
    }
    emit('link', false);
  }
});
let last = 0;
on('doc', e => {
  if (L?.base && !e?.project) {
    clearTimeout(timer);
    timer = setTimeout(push, performance.now() - last > 1500 ? 60 : 350);
    last = performance.now();
  }
});
async function push() {
  // send what changed here
  if (!L?.base) return;
  if (sending) {
    again = true;
    return;
  }
  sending = true;
  try {
    for (let first = true; L; first = false) {
      if (!first) await wait(200);
      again = false;
      const list = L && diff(L.base, S.doc);
      if (!list?.length) break;
      const l = L,
        r = await api('/push', { rev: L.rev, list, space: S.space });
      if (L !== l) break;
      if (!r.missed?.length && !r.doc) {
        L.base = patch(L.base, list);
        L.rev = r.rev;
        continue;
      }
      const mine = diff(L.base, S.doc);
      let b = r.doc || L.base;
      if (!r.doc)
        b = patch(
          r.missed.reduce((d, m) => patch(d, m.list), b),
          list,
        );
      L.base = b;
      L.rev = r.rev;
      const now = patch(b, mine);
      if (diff(S.doc, now).length) commit(now, { label: 'AI: ' + (r.missed?.at(-1).why || 'Change') });
    }
  } catch (e) {
    if (e.status === 404) {
      L = null;
      S.link = null;
      emit('link', false);
      toast('The online link has ended. Turn it on again to go on');
    } else {
      const big = e.status === 413 || e.status === 507; // too big, or full: say so, and don't keep asking
      if (big) toast(e.message);
      clearTimeout(timer);
      timer = setTimeout(push, big ? 60000 : 4000);
    }
  }
  sending = false;
  if (again) push();
}
function take(edits, rev, full) {
  const mine = diff(L.base, S.doc);
  let b = L.base;
  if (full) b = full;
  else for (const m of edits) b = patch(b, m.list);
  L.base = b;
  L.rev = rev;
  const now = mine.length && !full ? patch(b, mine) : b;
  if (diff(S.doc, now).length) {
    commit(now, { label: 'AI: ' + (edits.at(-1)?.why || 'Change') });
    emit('aichange', { why: edits.at(-1)?.why });
  }
}
async function pull() {
  if (!L?.base) return;
  if (sending) {
    setTimeout(pull, 120);
    return;
  }
  sending = true;
  try {
    const r = await api('/pull', { rev: L.rev });
    if (r.rev > L.rev) take(r.edits || [], r.rev, r.doc);
  } catch {
    /* the next one gets it */
  }
  sending = false;
  if (diff(L.base, S.doc).length) push();
}
async function hear() {
  // a live line, so changes arrive at once
  const c = await cloudInfo();
  if (!c || !L) return;
  shutSocket();
  const l = L,
    topic = 'realtime:live-' + L.room,
    w = (ws = new WebSocket(`${c.live.replace(/^http/, 'ws')}/realtime/v1/websocket?apikey=${encodeURIComponent(c.key)}&vsn=1.0.0`));
  let ref = 1;
  const say = (t, event, payload) => w.readyState === 1 && w.send(JSON.stringify({ topic: t, event, payload, ref: String(ref++) }));
  w.onopen = () =>
    say(topic, 'phx_join', {
      config: { broadcast: { ack: false, self: false }, presence: { key: '' }, postgres_changes: [], private: false },
      ...(c.key.startsWith('eyJ') ? { access_token: c.key } : {}),
    });
  w.onmessage = e => {
    let m;
    try {
      m = JSON.parse(e.data);
    } catch {
      return;
    }
    if (m.topic !== topic) return;
    if (m.event === 'phx_reply' && m.payload?.status === 'ok' && !w.in_) {
      w.in_ = true;
      tries = 0;
      pull();
      jobs();
    }
    if (m.event !== 'broadcast') return;
    const p = m.payload?.payload || {};
    if (m.payload?.event === 'rev' && p.rev > (L?.rev ?? 0)) pull();
    if (m.payload?.event === 'call') jobs();
  };
  w.onclose = () => {
    if (ws !== w || L !== l) return;
    tries++;
    setTimeout(
      () => {
        if (L === l) hear();
      },
      Math.min(15000, 500 * 1.7 ** tries),
    );
  };
  clearInterval(beat);
  beat = setInterval(() => say('phoenix', 'heartbeat', {}), 25000);
}
function shutSocket() {
  clearInterval(beat);
  const w = ws;
  ws = null;
  if (w) {
    w.onclose = null;
    try {
      w.close();
    } catch {
      /* gone */
    }
  }
}
let working = false;
async function jobs() {
  if (working || !L) return;
  working = true;
  try {
    for (;;) {
      const r = await api('/jobs', {});
      if (!r.job) break;
      const a = await runTool(r.job.name, r.job.args, context({ who: 'AI' }));
      await api('/done', { n: r.job.n, text: a.text, bad: !!a.bad, images: await Promise.all((a.images || []).slice(0, 4).map(b64)) });
    }
  } catch {
    /* the caller hears that it took too long */
  }
  working = false;
}
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && L) {
    if (!ws || ws.readyState > 1) hear();
    pull();
    jobs();
  }
});

// ---------- the desktop app's own server ----------
if (desk)
  desk.onTool(async (name, args) => {
    if (!S.doc) return { text: 'No game is open in the editor. Open one first.', bad: true };
    const r = await runTool(name, args, context({ who: 'AI' }));
    emit('mcp', name);
    return { text: r.text, bad: !!r.bad, images: await Promise.all((r.images || []).map(b64)) };
  });

// ---------- the dialog ----------
const copyLine = (text, label) => {
  const i = h('input', { value: text, readOnly: true, 'aria-label': label || 'Address', onfocus: e => e.target.select() });
  return h(
    'div.keyline',
    i,
    h(
      'button.btn',
      {
        type: 'button',
        onclick: async e => {
          const b = e.currentTarget;
          try {
            await navigator.clipboard.writeText(text);
          } catch {
            i.select();
            document.execCommand('copy');
          }
          b.textContent = 'Copied';
          setTimeout(() => {
            b.textContent = 'Copy';
          }, 1400);
        },
      },
      'Copy',
    ),
  );
};
const step = (t, ...k) => h('div', { style: 'display:grid;gap:8px' }, h('p', t), ...k);
export async function linkBox() {
  const body = h('div', { style: 'display:grid;gap:18px' }),
    paint = async () => {
      const c = await cloudInfo();
      fill(
        body,
        ...[
          h(
            'p',
            'An AI app you already use can see this game, change it, play it and take pictures of it. Every change is checked first, and you can undo it.',
          ),
          ...(desk ? await here() : []),
          ...(desk && !c ? [] : online(c)),
        ],
      );
    };
  const here = async () => {
    const s = await desk.server(),
      url = s.url,
      on2 = h('input.sw', {
        type: 'checkbox',
        role: 'switch',
        checked: s.on,
        'aria-label': 'Let AI apps on this computer connect',
        onchange: async () => {
          await desk.server(on2.checked);
          paint();
        },
      });
    const pick = h(
        'select',
        { 'aria-label': 'Your AI app', onchange: () => how() },
        ['Claude Code', 'Claude desktop app', 'Cursor', 'VS Code', 'Another app'].map(n => h('option', n)),
      ),
      out = h('div', { style: 'display:grid;gap:8px' }),
      json = (o, where) => [h('p', where), copyLine(JSON.stringify(o), 'Settings')],
      bridge = { command: s.command, args: s.args, env: s.env };
    const how = () =>
      fill(
        out,
        ...{
          'Claude Code': [
            h('p', 'Paste this in a terminal:'),
            copyLine(`claude mcp add --transport http tachyon ${url} --header "Authorization: Bearer ${s.token}"`, 'Command'),
          ],
          'Claude desktop app': json(
            { mcpServers: { tachyon: bridge } },
            'In Claude: Settings, Developer, Edit config. Put this in the file, then open Claude again:',
          ),
          Cursor: json(
            { mcpServers: { tachyon: { url, headers: { Authorization: `Bearer ${s.token}` } } } },
            'In Cursor: Settings, MCP, Add new server. Paste this:',
          ),
          'VS Code': json(
            { servers: { tachyon: { type: 'http', url, headers: { Authorization: `Bearer ${s.token}` } } } },
            'Put this in .vscode/mcp.json:',
          ),
          'Another app': [
            h('p', 'Address:'),
            copyLine(url),
            h('p', 'Header it has to send:'),
            copyLine(`Authorization: Bearer ${s.token}`, 'Header'),
          ],
        }[pick.value],
      );
    how();
    return [
      h('label', { style: 'display:flex;gap:12px;align-items:center;font-weight:650' }, on2, 'Let AI apps on this computer connect'),
      ...(s.on
        ? [
            h('label.f1', h('span', 'Your AI app'), pick),
            out,
            h(
              'p',
              { style: 'color:var(--dim)' },
              'Only programs on this computer can reach it, and only with this key. Keep the editor open while the AI works.',
            ),
          ]
        : []),
    ];
  };
  const online = c => {
    if (!c)
      return [
        h(
          'p',
          { style: 'color:var(--dim)' },
          'The online link is not switched on for this copy of the editor. The desktop app can connect AI apps on your computer without it, and Copy and paste works with any AI.',
        ),
      ];
    if (!L)
      return [
        step(
          desk
            ? 'For AIs that are not on this computer, like Claude or ChatGPT in the browser:'
            : 'This makes a private address for this game. Anyone who has it can change the game, so only give it to your own AI.',
          h(
            'button.btn.main',
            {
              type: 'button',
              style: 'justify-self:start',
              onclick: async e => {
                const b = e.currentTarget;
                b.disabled = true;
                b.textContent = 'Making it';
                try {
                  await linkOn();
                  await paint();
                } catch (x) {
                  b.disabled = false;
                  b.textContent = 'Make the link';
                  b.after(h('p', x.message));
                }
              },
            },
            icon('link', 16),
            'Make the link',
          ),
        ),
      ];
    const url = c.link + L.key;
    return [
      step(desk ? 'For AIs that are not on this computer:' : 'Your private address:', copyLine(url)),
      h('p', h('b', 'Claude: '), 'Settings, Connectors, Add custom connector. Paste the address and leave the rest empty.'),
      h(
        'p',
        h('b', 'ChatGPT: '),
        'Settings, Apps, Advanced, turn on Developer mode, then add the address. OpenAI decides which plans have this.',
      ),
      h('p', h('b', 'Cursor, VS Code and others: '), 'add it as an MCP server with this address.'),
      h(
        'p',
        { style: 'color:var(--dim)' },
        'Changes show up here as they happen. Playing the game and taking pictures needs this page open.',
      ),
      h(
        'button.mb',
        {
          type: 'button',
          onclick: async () => {
            await linkOff(true);
            paint();
          },
        },
        'Turn off this link',
      ),
    ];
  };
  await paint();
  await dialog('Connect an AI app', body, null, { cls: 'wide' });
}
