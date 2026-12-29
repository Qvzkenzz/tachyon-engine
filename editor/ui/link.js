// Letting other AI apps edit this game over MCP. In the desktop app they talk to a small server on this computer.
// On the web they talk to an online one, which keeps a copy of the game and passes changes along as they happen.
import { h, icon, dialog, toast, fill, pref } from './dom.js';
import { S, on, emit, commit, store } from './store.js';
import { diff, patch } from '../core/doc.js';
import { runTool, writes, moved, inGame } from '../core/tools.js';
import { context, b64 } from './ai.js';
import { games } from './hub.js';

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
// One link covers every game in this editor. The server is told which game is open, and AI apps then work on that one
export const myKey = () => pref.get('ailink', null)?.key || null,
  gone = () => {
    pref.set('ailink', false);
    emit('ailink', null);
    L = null;
    emit('link', false);
    toast('The AI link has been turned off');
  };
let attaching = Promise.resolve();
const attach = () => (attaching = attaching.then(join, join));
export async function linkOn() {
  const { key } = await api('/hub', {});
  pref.set('ailink', { key });
  emit('ailink', key);
  await attach();
  if (!L) throw new Error(why || 'The link could not be made. Try again');
}
// the same link in a second browser or on another device
export async function linkUse(address) {
  const key = /([a-z2-9]{32})\/?$/.exec(String(address).trim())?.[1];
  if (!key || !(await api('/open', { key, edit: null })).hub) throw new Error('No link was found at this address');
  pref.set('ailink', { key });
  emit('ailink', key);
  await attach();
}
// signing in brings your link along, and signing out leaves it behind
export async function linkFrom(key, tell) {
  const now = myKey();
  if (key === now) return;
  if (key) {
    pref.set('ailink', { key });
    L = null;
    shutSocket();
    await attach();
  } else if (tell) {
    if (now) await tell(now);
  } else pref.set('ailink', false);
}
export async function linkOff() {
  const key = myKey();
  clearTimeout(timer);
  await api('/stop', { key });
  shutSocket();
  L = null;
  pref.set('ailink', false);
  emit('ailink', null);
  await keepLink();
  emit('link', false);
}
const keepLink = async () => {
  S.link = L && { room: L.room, key: L.key, edit: L.edit, rev: L.rev };
  const s = store();
  await (s.patch ? s.patch(S.id, { link: S.link }) : s.save(S.id, S.doc, { link: S.link }));
};
const synced = rev => {
  L.rev = rev;
  if (S.link) S.link.rev = rev;
};
async function older() {
  // links used to be for one game. The address somebody already gave to an AI app becomes the one for all games
  if (pref.get('ailink', null) !== null) return null;
  const k = S.link?.key ? S.link : (await store().list()).find(p => p.link?.key)?.link;
  if (!k) return null;
  try {
    const { key } = await api('/hub', { key: k.key, edit: k.edit });
    pref.set('ailink', { key });
    return key;
  } catch {
    return null;
  }
}
let why = '';
async function join() {
  // put the open game under the link
  const id = S.id,
    here = () => S.id === id;
  why = '';
  if (!S.doc || L || !(await cloudInfo())) return;
  let key = null;
  try {
    key = myKey() || (await older());
    if (!key || !here()) return;
    if (S.link?.edit) {
      const k = S.link,
        o = await api('/open', { key, edit: k.edit });
      if (!here()) return;
      if (!o.hub) return gone();
      if (o.room) {
        const r = await api('/pull', { edit: k.edit, rev: -1 }),
          missed = k.rev && r.rev > k.rev ? await api('/pull', { edit: k.edit, rev: k.rev }) : null;
        if (!here()) return;
        // what AIs did while this game was closed goes on top of what is here
        const now = missed
          ? missed.doc
            ? r.doc
            : missed.edits.filter(e => e.by === 'ai' && e.rev <= r.rev).reduce((d, e) => patch(d, e.list), S.doc)
          : !k.rev && r.by === 'ai'
            ? r.doc
            : S.doc;
        L = { ...k, rev: 0, base: r.doc };
        synced(r.rev);
        if (diff(S.doc, now).length) {
          commit(now, { label: 'AI: Changes made while you were away' });
          emit('aichange', {});
        }
        push();
      }
    }
    if (!L) {
      const doc = S.doc,
        r = await api('/new', { key, doc, space: S.space });
      if (!here()) return;
      await api('/open', { key, edit: r.edit });
      if (!here()) return;
      L = { room: r.room, key: r.key, edit: r.edit, rev: r.rev, base: doc };
      await keepLink();
      push();
    }
    hear();
    emit('link', true);
  } catch (e) {
    if (!here()) return;
    why = e.message;
    if (e.status === 404) return gone();
    if (e.status) {
      // this game can't be linked, so AI apps must not go on changing the last one
      toast('AI apps can not reach this game. ' + e.message);
      if (key) api('/open', { key, edit: null }).catch(() => {});
    }
  }
}
on('project', () => {
  clearTimeout(timer);
  shutSocket();
  L = null;
  emit('link', false);
  attach();
});
let told = 0;
async function front() {
  // this window is the one being used now
  const key = myKey();
  if (!S.doc || !key || Date.now() - told < 1500) return;
  told = Date.now();
  if (!L) return attach();
  const l = L,
    o = await api('/open', { key, edit: l.edit }).catch(() => null);
  if (!o || L !== l) return;
  if (!o.hub) {
    shutSocket();
    gone();
  } else if (!o.room) again_();
}
function again_() {
  // the copy online is gone, for example after a month without use: make a new one
  shutSocket();
  L = null;
  S.link = null;
  attach();
}
addEventListener('focus', front);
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
        synced(r.rev);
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
      synced(r.rev);
      const now = patch(b, mine);
      if (diff(S.doc, now).length) commit(now, { label: 'AI: ' + (r.missed?.at(-1).why || 'Change') });
    }
  } catch (e) {
    if (e.status === 404) {
      again_();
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
  synced(rev);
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
async function sent() {
  for (let i = 0; i < 40 && L?.base && diff(L.base, S.doc).length; i++) {
    clearTimeout(timer);
    push();
    await wait(150);
  }
}
let working = false,
  rang = false; // somebody asked while the last job was being finished
async function jobs() {
  rang = true;
  if (working || !L) return;
  working = true;
  try {
    for (;;) {
      rang = false;
      const edit = L?.edit,
        r = edit && (await api('/jobs', { edit }));
      if (!r?.job) {
        if (rang && L) continue;
        break;
      }
      const a = r.job.name === 'games' ? await games(r.job.args) : await runTool(r.job.name, r.job.args, context({ who: 'AI' }));
      if (r.job.name === 'blender') await sent(); // the AI's next change needs to find the new model online
      if (r.job.name === 'games') await attaching; // the link has to be on the new game before the AI goes on
      await api('/done', {
        edit,
        n: r.job.n,
        text: a.text,
        bad: !!a.bad,
        images: await Promise.all((a.images || []).slice(0, 4).map(b64)),
      });
    }
  } catch {
    /* the caller hears that it took too long */
  }
  working = false;
  if (rang && L) setTimeout(jobs, 1000);
}
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) front();
  if (!document.hidden && L) {
    if (!ws || ws.readyState > 1) hear();
    pull();
    jobs();
  }
});

// ---------- the desktop app's own server ----------
let seen = null; // the game the AI saw last
if (desk)
  desk.onTool(async (name, args) => {
    if (name === 'games') {
      const r = await games(args);
      seen = S.id;
      return r;
    }
    if (!S.doc) return { text: 'No game is open in the editor. Open one first.', bad: true };
    const before = seen;
    if (name !== 'help') seen = S.id;
    if (before && before !== S.id && writes(name, args)) return moved(S.doc.name);
    const r = inGame(await runTool(name, args, context({ who: 'AI' })), S.doc.name, name, args);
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
            'An AI app you already use can see the game you have open, change it, play it and take pictures of it. Open another game and it works on that one. Every change is checked first, and you can undo it.',
          ),
          ...(desk ? [...(await here()), ...(await local())] : []),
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
  const local = async () => {
    // the Blender on this computer
    const b = await desk.blender(),
      go = async o => {
        await desk.blender(o).catch(e => toast(e.message));
        paint();
      };
    return [
      h(
        'label',
        { style: 'display:flex;gap:12px;align-items:center;font-weight:650' },
        h('input.sw', {
          type: 'checkbox',
          role: 'switch',
          checked: b.on && b.found,
          disabled: !b.found,
          'aria-label': 'Let AIs make 3D models with Blender',
          onchange: e => go({ on: e.target.checked }),
        }),
        'Let AIs make 3D models with Blender',
      ),
      h(
        'p',
        { style: 'color:var(--dim)' },
        b.found
          ? `Uses Blender ${b.version} on this computer, without opening its window. It runs scripts that the AI writes. They are checked first, but only turn this on for an AI you trust.`
          : b.why || 'Blender was not found on this computer. It is free, from blender.org. Version 4.2 or newer is needed.',
      ),
      b.found
        ? null
        : h(
            'button.btn',
            { type: 'button', style: 'justify-self:start', onclick: () => go({ pick: true }) },
            icon('folder', 16),
            'Find Blender myself',
          ),
    ].filter(Boolean);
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
    if (!myKey())
      return [
        step(
          desk
            ? 'For AIs that are not on this computer, like Claude or ChatGPT in the browser:'
            : 'This makes one private address for all your games. Games you open are copied online so the AI can reach them. Anyone who has the address can change them, so only give it to your own AI.',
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
          h(
            'details',
            h('summary', { style: 'color:var(--dim);cursor:pointer' }, 'I already have a link from another device'),
            (() => {
              const i = h('input', { placeholder: 'Paste the address', 'aria-label': 'Address of your link' }),
                note = h('p');
              return h(
                'div',
                { style: 'display:grid;gap:8px;margin-top:8px' },
                h(
                  'div.keyline',
                  i,
                  h(
                    'button.btn',
                    {
                      type: 'button',
                      onclick: () =>
                        linkUse(i.value)
                          .then(paint)
                          .catch(e => {
                            note.textContent = e.message;
                          }),
                    },
                    'Use it',
                  ),
                ),
                note,
              );
            })(),
          ),
        ),
      ];
    const url = c.link + myKey();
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
        L
          ? 'It works on the game you have open, and changes show up here as they happen. Playing the game and taking pictures needs this page open.'
          : 'This game is not connected right now. ' + why,
      ),
      h(
        'button.mb',
        {
          type: 'button',
          onclick: async () => {
            await linkOff().catch(e => toast(e.message));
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
