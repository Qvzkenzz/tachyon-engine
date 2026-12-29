// The AI panel. It works with Claude when the editor runs inside Claude, with your own key for any big AI, or with no
// account at all by copy and paste. Whatever the AI is, it uses the same checked commands as the rest of the editor.
import { h, icon, menu, dialog, toast, pref, coarse, fill } from './dom.js';
import { S, on, emit, view, select, commit, open as openSpace, undo, history, mark, backTo } from './store.js';
import { shot, focus, V } from './scene.js';
import { tryOut } from './play.js';
import { runTool, TOOLS, schemaOf, START } from '../core/tools.js';
import { outline } from '../core/outline.js';
import { help } from '../core/guide.js';
import { change } from '../core/ops.js';
import { worldOf, bounds, viewOf } from '../core/doc.js';
import { linkBox } from './link.js';
import { blender } from './blender.js';

let box = null,
  talk,
  form,
  input,
  sample = null,
  looked = false,
  turns = [],
  busy = null,
  brain = pref.get('brain', null),
  key = null,
  host = null;
const desk = window.desk || null;
const RULES = () =>
  `You are the helper inside the Tachyon game editor. The user sees the scene next to this chat and may be new to making games, on a computer or an iPad. Do what they ask by changing the game with your tools, then say in one or two short plain sentences what you did. Never show them commands, ids or code unless they ask. If something is unclear but harmless, choose sensibly and say what you chose. Make things look good: matching colors, sensible sizes, a few details. After writing scripts or rules, playtest with "try" and fix what it finds.\n\n${START}`;

// ---------- the tools, running here in the editor ----------
export const label = (r, why) => {
  const u = new Set([...r.added, ...r.touched]);
  return why || (u.size ? [...u].slice(0, 2).join(', ') : 'Change');
};
export const context = (o = {}) => ({
  get doc() {
    return S.doc;
  },
  get space() {
    return S.space;
  },
  get selected() {
    return S.sel;
  },
  commit(r, why, quiet) {
    if (S.playing) emit('stopplay');
    const v = r.space !== S.space && !quiet;
    commit(r.doc, { label: (o.who || 'AI') + ': ' + label(r, why), ...(v ? { space: r.space } : {}) });
    const ids = r.added.filter(id => view().map.has(id));
    if (ids.length && (v || r.space === S.space)) select(ids.length > 40 ? [] : ids);
    emit('aichange', { r, why });
  },
  async undo(n) {
    let k = 0;
    for (; k < n && history().can[0]; k++) undo();
    return k ? `Took back ${k} ${k === 1 ? 'change' : 'changes'}.` : 'There is nothing to undo.';
  },
  async try_(q) {
    emit('aibusy', 'Playing it');
    return tryOut(S.doc, { ...q, scene: q.scene || (S.doc.scenes[S.space] ? S.space : undefined) });
  },
  look: a => look(a),
  blender: a => {
    emit('aibusy', 'Making a 3D model');
    return blender(a);
  },
});
async function look(a) {
  // a picture for an AI
  const sp = a.space && a.space !== S.space ? a.space : S.space;
  if (sp !== S.space) {
    openSpace(sp);
    await new Promise(r => setTimeout(r, 400));
  }
  let c;
  if (a.of) {
    const v = view(),
      id = v.map.has(a.of) ? a.of : v.order.find(i => v.get(i).name.toLowerCase() === String(a.of).toLowerCase());
    if (!id) throw Object.assign(new Error(`There is no object "${a.of}" in ${sp}`), { plain: true });
    c = { of: [id] };
  } else if (a.from || a.to) c = { from: a.from, to: a.to };
  else if (a.view) {
    const v = viewOf(S.doc, sp);
    let lo = [1e9, 1e9, 1e9],
      hi = [-1e9, -1e9, -1e9];
    for (const id of v.order) {
      const o = v.get(id);
      if (o.water || o.scatter || o.grass) continue;
      const b = bounds(v, id, S.doc, false);
      if (b)
        for (let i = 0; i < 3; i++) {
          lo[i] = Math.min(lo[i], b.lo[i]);
          hi[i] = Math.max(hi[i], b.hi[i]);
        }
    }
    if (lo[0] > hi[0]) {
      lo = [-5, 0, -5];
      hi = [5, 5, 5];
    }
    const m = lo.map((q, i) => (q + hi[i]) / 2),
      d = Math.max(4, Math.hypot(...lo.map((q, i) => hi[i] - q))) * 1.05;
    c = {
      to: m,
      from:
        {
          top: [m[0], m[1] + d, m[2] + 0.01],
          front: [m[0], m[1] + d * 0.12, m[2] + d],
          back: [m[0], m[1] + d * 0.12, m[2] - d],
          side: [m[0] + d, m[1] + d * 0.12, m[2]],
        }[a.view] || undefined,
    };
  }
  const pic = await shot({ wide: 960, high: 600, labels: !!a.labels, ...c }),
    blob = await new Promise(r => pic.toBlob(r, 'image/jpeg', 0.8));
  return { picture: blob, text: `${sp}${a.of ? `, looking at ${a.of}` : ''}.` };
}
const b64 = async b => {
  const u = new Uint8Array(await b.arrayBuffer());
  let s = '';
  for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192));
  return btoa(s);
};
export { b64 };

// ---------- the brains ----------
const KINDS = {
  claude: {
    name: 'Claude',
    url: 'https://api.anthropic.com/v1',
    get: 'console.anthropic.com',
    first: ['claude-opus-5-6', 'claude-sonnet-5-6', 'claude-haiku-5-5'],
  },
  openai: { name: 'ChatGPT', url: 'https://api.openai.com/v1', get: 'platform.openai.com' },
  gemini: { name: 'Gemini', url: 'https://generativelanguage.googleapis.com/v1beta', get: 'aistudio.google.com' },
  other: { name: 'Another one', url: '', get: '' },
};
const net = async (url, o) => {
  const r = desk ? await desk.ask(url, o) : await fetch(url, o).then(async r => ({ ok: r.ok, status: r.status, text: await r.text() }));
  let j = null;
  try {
    j = JSON.parse(r.text);
  } catch {
    /* not JSON */
  }
  if (!r.ok)
    throw new Error(
      j?.error?.message ||
        j?.message ||
        {
          401: 'The key was refused',
          403: 'The key was refused',
          404: 'That model was not found',
          429: 'That AI says it has had too many requests, or the account has run out',
        }[r.status] ||
        `The AI answered with error ${r.status}`,
    );
  return j;
};
async function modelsOf(b, k) {
  const U = b.url || KINDS[b.kind].url;
  if (desk) await desk.host(new URL(U).origin);
  if (b.kind === 'claude') return (await net(`${U}/models?limit=100`, { headers: claudeHead(k) })).data.map(m => m.id);
  if (b.kind === 'gemini')
    return (await net(`${U}/models?pageSize=200`, { headers: { 'x-goog-api-key': k } })).models
      .filter(m => m.supportedGenerationMethods?.includes('generateContent'))
      .map(m => m.name.replace('models/', ''));
  return (await net(`${U.replace(/\/$/, '')}/models`, { headers: k ? { authorization: `Bearer ${k}` } : {} })).data.map(m => m.id).sort();
}
const claudeHead = k => ({
  'x-api-key': k,
  'anthropic-version': '2023-06-01',
  'anthropic-dangerous-direct-browser-access': 'true',
  'content-type': 'application/json',
});
const getKey = async () => (key ??= desk ? await desk.key('get') : pref.get('brainkey', '')),
  setKey = async v => {
    key = v;
    if (desk) await desk.key('set', v);
    else pref.set('brainkey', v);
  };
async function think({ history: past, text, picture, call, signal, say }) {
  // one question, however many tool calls it takes
  if (sample && (!brain || brain.kind === 'page')) return page({ past, text, picture, call, signal, say });
  const b = brain,
    k = await getKey(),
    U = b.url || KINDS[b.kind].url,
    rounds = 24,
    pic = picture && (await b64(picture));
  let all = '';
  const post = (path, body, headers) => net(U.replace(/\/$/, '') + path, { method: 'POST', headers, body: JSON.stringify(body), signal }),
    stop = () => {
      if (signal.aborted) throw Object.assign(new Error('Stopped'), { code: 'cancelled' });
    };
  if (b.kind === 'claude') {
    const messages = [
      ...past.map(t => ({ role: t.role, content: t.content })),
      {
        role: 'user',
        content: [
          ...(pic ? [{ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: pic } }] : []),
          { type: 'text', text },
        ],
      },
    ];
    for (let i = 0; i < rounds; i++) {
      stop();
      const r = await post(
        '/messages',
        {
          model: b.model,
          max_tokens: 16000,
          system: [{ type: 'text', text: RULES(), cache_control: { type: 'ephemeral' } }],
          tools: TOOLS.map(t => ({ name: t.name, description: t.description, input_schema: schemaOf(t) })),
          messages,
        },
        claudeHead(k),
      );
      messages.push({ role: 'assistant', content: r.content });
      const t = r.content
        .filter(c => c.type === 'text')
        .map(c => c.text)
        .join('\n')
        .trim();
      if (t) {
        all += (all ? '\n\n' : '') + t;
        say(all);
      }
      const uses = r.content.filter(c => c.type === 'tool_use');
      if (!uses.length) return all;
      const out = [];
      for (const u of uses) {
        stop();
        const a = await call(u.name, u.input);
        out.push({
          type: 'tool_result',
          tool_use_id: u.id,
          is_error: !!a.bad,
          content: [
            { type: 'text', text: a.text },
            ...(await Promise.all(
              (a.images || []).map(async p => ({
                type: 'image',
                source: { type: 'base64', media_type: 'image/jpeg', data: await b64(p) },
              })),
            )),
          ],
        });
      }
      messages.push({ role: 'user', content: out });
    }
    return all;
  }
  if (b.kind === 'gemini') {
    const clean = s => {
        if (Array.isArray(s)) return s.map(clean);
        if (!s || typeof s !== 'object') return s;
        const o = {};
        for (const q in s) o[q] = clean(s[q]);
        return o;
      },
      contents = [
        ...past.map(t => ({ role: t.role === 'user' ? 'user' : 'model', parts: [{ text: t.content }] })),
        { role: 'user', parts: [...(pic ? [{ inlineData: { mimeType: 'image/jpeg', data: pic } }] : []), { text }] },
      ];
    for (let i = 0; i < rounds; i++) {
      stop();
      const r = await post(
          `/models/${b.model}:generateContent`,
          {
            systemInstruction: { parts: [{ text: RULES() }] },
            tools: [
              { functionDeclarations: TOOLS.map(t => ({ name: t.name, description: t.description, parameters: clean(schemaOf(t)) })) },
            ],
            contents,
          },
          { 'x-goog-api-key': k, 'content-type': 'application/json' },
        ),
        c = r.candidates?.[0]?.content;
      if (!c?.parts) return all || 'It gave no answer. Try asking in another way.';
      contents.push(c);
      const t = c.parts
        .filter(p => p.text && !p.thought)
        .map(p => p.text)
        .join('')
        .trim();
      if (t) {
        all += (all ? '\n\n' : '') + t;
        say(all);
      }
      const uses = c.parts.filter(p => p.functionCall);
      if (!uses.length) return all;
      const parts = [],
        pics = [];
      for (const u of uses) {
        stop();
        const a = await call(u.functionCall.name, u.functionCall.args);
        parts.push({
          functionResponse: {
            ...(u.functionCall.id ? { id: u.functionCall.id } : {}),
            name: u.functionCall.name,
            response: { result: a.text },
          },
        });
        for (const p of a.images || []) pics.push({ inlineData: { mimeType: 'image/jpeg', data: await b64(p) } });
      }
      contents.push({ role: 'user', parts: [...parts, ...pics] });
    }
    return all;
  }
  const messages = [
    { role: 'system', content: RULES() },
    ...past,
    {
      role: 'user',
      content: pic
        ? [
            { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,' + pic } },
            { type: 'text', text },
          ]
        : text,
    },
  ];
  for (let i = 0; i < rounds; i++) {
    stop();
    const r = await post(
        '/chat/completions',
        {
          model: b.model,
          messages,
          tools: TOOLS.map(t => ({ type: 'function', function: { name: t.name, description: t.description, parameters: schemaOf(t) } })),
        },
        { ...(k ? { authorization: `Bearer ${k}` } : {}), 'content-type': 'application/json' },
      ),
      m = r.choices[0].message;
    messages.push(m);
    if (m.content) {
      all += (all ? '\n\n' : '') + m.content.trim();
      say(all);
    }
    if (!m.tool_calls?.length) return all;
    const pics = [];
    for (const u of m.tool_calls) {
      stop();
      let a;
      try {
        a = await call(u.function.name, JSON.parse(u.function.arguments || '{}'));
      } catch (e) {
        if (e.code) throw e;
        a = { text: 'The arguments were not valid JSON: ' + e.message };
      }
      messages.push({ role: 'tool', tool_call_id: u.id, content: a.text });
      for (const p of a.images || []) pics.push({ type: 'image_url', image_url: { url: 'data:image/jpeg;base64,' + (await b64(p)) } });
    }
    if (pics.length) messages.push({ role: 'user', content: [...pics, { type: 'text', text: 'The pictures from your tools.' }] });
  }
  return all;
}
async function page({ past, text, picture, call, signal, say }) {
  // Claude, on the account of whoever is looking at this page
  const L = await sample.limits().catch(() => null),
    T = TOOLS.filter(t => t.name !== 'look' && t.name !== 'blender'),
    r = await sample(
      [
        {
          role: 'user',
          content: RULES() + '\n\nThere is no "look" tool here. A picture of what the user sees comes with their message instead.',
        },
        ...past,
        { role: 'user', content: text },
      ],
      {
        signal,
        onText: ({ text: t }) => say(t),
        ...(L && L.tools === undefined
          ? {}
          : {
              tools: T.map(t => ({
                name: t.name,
                description: t.description.slice(0, 1000),
                inputSchema: schemaOf(t),
                execute: async a => {
                  const q = await call(t.name, a);
                  if (q.bad && t.name !== 'try') throw new Error(q.text.slice(0, 9000));
                  return q.text.slice(0, 30000);
                },
              })),
            }),
        ...(L?.images && picture ? { images: [picture] } : {}),
      },
    );
  return r.text;
}
const SAY = {
  not_granted: 'Claude was not allowed to help on this page. Close and open the page to be asked again.',
  sampling_disabled: 'Claude is not available for this account.',
  rate_limited: 'Claude needs a short break, or your usage limit has been reached. Try again later.',
  session_expired: 'Sign in to Claude again, then try once more.',
  refused: 'Claude would not do that one. Try asking for something else.',
  prompt_too_large: 'That was too much at once. Start a new chat and ask for less.',
  empty_completion: 'No answer came back. Try asking in another way.',
};

// ---------- the chat ----------
const DID = {
  see: 'Looked at the game',
  help: 'Read the manual',
  look: 'Took a picture',
  blender: 'Made a 3D model',
  undo: 'Took something back',
};
const row = (ic, t, bad) => h('div.did', { class: 'did' + (bad ? ' bad' : '') }, icon(ic, 15), h('span', t)),
  end = () => {
    talk.scrollTop = talk.scrollHeight;
  };
async function send(text) {
  if (busy || !text.trim()) return;
  if (!ready()) return setup();
  const ctl = (busy = new AbortController()),
    at = mark(),
    past = turns.slice(-12),
    wait = h('div.did', icon('ai', 15), h('span', 'Thinking'));
  let bubble = null,
    n = 0;
  draw();
  talk.querySelector('.hello')?.remove();
  talk.append(h('div.me', text), wait);
  input.value = '';
  end();
  emit('aibusy', 'Thinking');
  const offs = on('aibusy', t => {
    if (t) wait.lastChild.textContent = t;
  });
  const call = async (name, a) => {
    wait.lastChild.textContent =
      {
        change: 'Building',
        code: 'Writing a script',
        try: 'Playing it',
        see: 'Looking at the game',
        look: 'Taking a picture',
        blender: 'Making a 3D model',
        help: 'Reading the manual',
      }[name] || 'Working';
    const r = await runTool(name, a, context());
    if (name === 'change' || (name === 'code' && (a.code !== undefined || a.edit))) {
      n++;
      if (!r.bad) wait.before(row('check', a.why || r.text.split('\n')[0].replace(/\.$/, '')));
    } else if (name === 'try')
      wait.before(row(r.bad ? 'warn' : 'play', r.bad ? 'Played it and found something to fix' : 'Played it. No errors'));
    else if (name === 'blender' && r.bad) wait.before(row('warn', 'That model did not work yet'));
    else if (DID[name] && name !== 'help')
      wait.before(row(name === 'blender' ? 'cube' : name === 'look' ? 'camera' : name === 'undo' ? 'undo' : 'eye', DID[name]));
    for (const p of r.images || []) wait.before(h('img', { src: URL.createObjectURL(p), alt: 'A picture of the game' }));
    bubble = null;
    shown = all.length;
    end();
    return r;
  };
  let shown = 0,
    all = '';
  const say = t => {
    if (t.slice(0, shown) !== all.slice(0, shown)) shown = 0;
    all = t;
    const now = t.slice(shown).trim();
    if (!now) return;
    if (!bubble) wait.before((bubble = h('div.it')));
    bubble.textContent = now;
    end();
  };
  try {
    const scene = outline(S.doc, S.space, { selected: S.sel });
    let picture = null;
    try {
      if (view().order.length) picture = (await look({})).picture;
    } catch {
      /* no picture then */
    }
    const answer = await think({
      history: past,
      text: `${text}\n\n(The game now, so you need not call see first)\n${scene.slice(0, 24000)}`,
      picture,
      call,
      signal: ctl.signal,
      say: t => {
        say(t);
      },
    });
    turns.push({ role: 'user', content: text }, { role: 'assistant', content: (answer || 'Done.').slice(0, 6000) });
    if (n) {
      const done = row('undo', '');
      done.lastChild.replaceWith(
        h(
          'button',
          {
            style: 'font-weight:650;color:#fff',
            onclick: () => {
              backTo(at);
              done.remove();
              toast('Put back how it was');
            },
          },
          'Undo all of this',
        ),
      );
      wait.before(done);
    }
  } catch (e) {
    if (e.code !== 'cancelled' && !ctl.signal.aborted)
      wait.before(row('warn', SAY[e.code] || e.message || 'Something went wrong. Try again.', true));
    else wait.before(row('stop', 'Stopped'));
    if (['not_granted', 'sampling_disabled', 'capability_disabled', 'not_declared', 'capability_removed'].includes(e.code)) sample = null;
  }
  offs();
  wait.remove();
  busy = null;
  emit('aibusy', null);
  draw();
  end();
  if (!coarse()) input.focus();
}
const ready = () => !!sample || (!!brain && brain.kind !== 'page');
const IDEAS = () => {
  const n = view().order.length;
  return n < 3
    ? ['Make a little island with trees and a player', 'Make a 2D platform game', 'Make a race track with a car']
    : S.sel.length
      ? ['Make this look better', 'Make this move back and forth', 'Put 10 of these in a circle']
      : ['Add coins and a score', 'Make it look like sunset', 'Add enemies that chase the player', 'Play it and fix what is broken'];
};
function draw() {
  if (!box) return;
  const go = form.querySelector('.go');
  fill(go, icon(busy ? 'stop' : 'up'));
  go.setAttribute('aria-label', busy ? 'Stop' : 'Send');
  if (!talk.childElementCount)
    talk.append(
      h(
        'div.hello',
        { style: 'display:grid;gap:10px' },
        h(
          'div.it',
          ready()
            ? 'Tell me what to build or change. I can make objects, looks, scripts and rules, and I play the game to check them.'
            : 'An AI can build and change your game from here. Pick how to connect one.',
        ),
        h(
          'div.sug',
          ready()
            ? IDEAS().map(t => h('button', { onclick: () => send(t) }, t))
            : [
                h('button', { onclick: setup }, 'Use my own key'),
                h('button', { onclick: () => linkBox() }, 'Connect an AI app'),
                h('button', { onclick: paste }, 'Copy and paste'),
              ],
        ),
      ),
    );
  input.placeholder = ready() ? 'Ask for anything' : 'Connect an AI first';
}
export async function openAi(el) {
  host = el || host;
  if (!looked) {
    looked = true;
    try {
      if (window.claude?.use) {
        const s = await Promise.race([window.claude.use('sample'), new Promise(r => setTimeout(() => r(null), 12000))]);
        if (s) {
          const L = await s.limits().catch(() => null);
          if (!L || L.tools) sample = s;
        }
      }
    } catch {
      /* not inside Claude */
    }
  }
  if (box) {
    input?.focus();
    draw();
    return;
  }
  talk = h('div.talk', { 'aria-live': 'polite' });
  input = h('textarea', {
    rows: 1,
    'aria-label': 'Message',
    onkeydown: e => {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
        e.preventDefault();
        send(input.value);
      }
    },
  });
  form = h(
    'form',
    {
      onsubmit: e => {
        e.preventDefault();
        busy ? busy.abort() : send(input.value);
      },
    },
    input,
    h('button.go', { type: 'submit' }),
  );
  form.querySelector('.go').type = 'submit';
  box = h(
    'section',
    { id: 'ai', 'aria-label': 'AI' },
    h(
      'div.head',
      h('h2', 'AI'),
      h(
        'button.tb',
        {
          'aria-label': 'Options',
          onclick: e =>
            menu(
              [
                {
                  label: 'New chat',
                  icon: 'plus',
                  run: () => {
                    busy?.abort();
                    turns = [];
                    talk.replaceChildren();
                    draw();
                  },
                },
                { label: ready() ? 'Change the AI' : 'Use my own key', icon: 'gear', run: setup },
                {
                  label: 'Connect an AI app',
                  about: 'Claude, ChatGPT, Cursor and others can edit this game',
                  icon: 'link',
                  run: () => linkBox(),
                },
                { label: 'Copy and paste', about: 'Works with any AI, no account needed here', icon: 'copy', run: paste },
              ],
              e.currentTarget,
              { end: true, wide: true },
            ),
        },
        icon('more'),
      ),
      h('button.tb', { 'aria-label': 'Close', onclick: closeAi }, icon('close')),
    ),
    talk,
    form,
  );
  host.append(box);
  emit('aiopen', true);
  draw();
  if (!coarse()) input.focus();
}
export const aiInto = el => {
  host = el;
  if (box && box.parentNode !== el) {
    el.append(box);
    end();
  }
};
export function closeAi() {
  if (!box) return;
  busy?.abort();
  box.remove();
  box = null;
  emit('aiopen', false);
}
export const aiOpen = () => !!box;
export const askAi = async (text, el) => {
  await openAi(el);
  send(text);
};

// ---------- choosing an AI ----------
async function setup() {
  if (!looked) await openAi();
  const B = { kind: 'claude', ...(brain && brain.kind !== 'page' ? brain : {}) };
  let k = (await getKey()) || '';
  const body = h('div', { style: 'display:grid;gap:14px' }),
    note = h('p', { style: 'color:var(--dim)' });
  const paint = models => {
    const K = KINDS[B.kind],
      sel = h(
        'select',
        {
          'aria-label': 'AI',
          onchange: () => {
            B.kind = sel.value;
            B.model = '';
            B.url = '';
            paint();
          },
        },
        Object.entries(KINDS).map(([v, q]) => h('option', { value: v }, q.name)),
      );
    sel.value = B.kind;
    const list = models || K.first || [],
      ki = h('input', {
        type: 'password',
        value: k,
        placeholder: 'Paste the key',
        autocomplete: 'off',
        spellcheck: 'false',
        'aria-label': 'Key',
        oninput: () => {
          k = ki.value.trim();
        },
      }),
      mi = list.length
        ? h(
            'select',
            {
              'aria-label': 'Model',
              onchange: () => {
                B.model = mi.value;
              },
            },
            list.map(m => h('option', { value: m }, m)),
          )
        : h('input', {
            value: B.model || '',
            placeholder: 'Press Check to see the list',
            'aria-label': 'Model',
            oninput: () => {
              B.model = mi.value.trim();
            },
          });
    if (list.length) {
      if (!list.includes(B.model)) B.model = list[0];
      mi.value = B.model;
    }
    fill(
      body,
      ...[
        h('label.f1', h('span', 'AI'), sel),
        B.kind === 'other'
          ? h(
              'label.f1',
              h('span', 'Address'),
              h('input', {
                value: B.url || '',
                placeholder: 'http://localhost:11434/v1',
                spellcheck: 'false',
                autocapitalize: 'off',
                oninput: e => {
                  B.url = e.target.value.trim();
                },
              }),
            )
          : null,
        h('label.f1', h('span', B.kind === 'other' ? 'Key, if it needs one' : `Key from ${K.get}`), ki),
        h('label.f1', h('span', 'Model'), mi),
        h(
          'button.btn',
          {
            type: 'button',
            style: 'justify-self:start',
            onclick: async e => {
              const b = e.currentTarget;
              b.disabled = true;
              note.textContent = 'Checking';
              try {
                const l = await modelsOf(B, k);
                paint(l.length ? l : null);
                note.textContent = `It works. ${l.length} models to choose from.`;
              } catch (x) {
                note.textContent = `${x.message}. ${B.kind === 'other' && !desk ? 'A web page can only reach an AI that allows it. The desktop app has no such limit.' : ''}`;
                b.disabled = false;
              }
            },
          },
          'Check',
        ),
        note,
        h(
          'p',
          { style: 'color:var(--dim)' },
          desk
            ? 'The key is locked away on this computer, and is only sent to that AI.'
            : 'The key stays in this browser and is only sent to that AI. Using it costs what that AI charges.',
        ),
      ].filter(Boolean),
    );
  };
  paint();
  const ok = await dialog('Use my own key', body, [
    { label: 'Cancel', value: null },
    ...(brain && brain.kind !== 'page'
      ? [
          {
            label: 'Remove',
            run: async () => {
              brain = null;
              pref.set('brain', null);
              await setKey('');
              return 'gone';
            },
          },
        ]
      : []),
    {
      label: 'Save',
      main: true,
      run: async () => {
        if (!B.model || (B.kind !== 'other' && !k)) {
          note.textContent = !k && B.kind !== 'other' ? 'Paste a key first.' : 'Pick a model first. Press Check to see them.';
          return false;
        }
        if (B.kind === 'other' && !/^https?:\/\//.test(B.url || '')) {
          note.textContent = 'The address has to start with http:// or https://';
          return false;
        }
        brain = B;
        pref.set('brain', B);
        await setKey(k);
        if (desk) await desk.host(new URL(B.url || KINDS[B.kind].url).origin);
        return true;
      },
    },
  ]);
  if (ok) {
    talk?.replaceChildren();
    draw();
  }
}
// any AI chat at all: copy a text in, paste its answer back
export async function paste() {
  const wish = h('textarea', {
      rows: 3,
      placeholder: 'What should it do? Like: add 10 coins in a circle and a score',
      'aria-label': 'What should it do?',
    }),
    back = h('textarea', {
      rows: 6,
      placeholder: 'Paste the whole answer here',
      'aria-label': 'The answer',
      spellcheck: 'false',
      style: 'font-family:ui-monospace,Menlo,monospace;font-size:12.5px',
    }),
    note = h('p', { style: 'white-space:pre-wrap' });
  const copy = async () => {
    const t = `${START}\n\n${help('scripts')}\n\n${help('library')}\n\nThis is my game now:\n${outline(S.doc, S.space, { selected: S.sel })}\n\nWhat I want: ${wish.value.trim() || '(I will tell you next)'}\n\nAnswer with only one JSON list of commands in a code block, nothing else. I paste it into the editor, which checks it.`;
    try {
      await navigator.clipboard.writeText(t);
      note.textContent = 'Copied. Paste it into any AI, then bring its answer back here.';
    } catch {
      back.value = t;
      back.select();
      note.textContent = 'Copy the text from the box by hand.';
    }
  };
  await dialog(
    'Copy and paste',
    h(
      'div',
      { style: 'display:grid;gap:12px' },
      h('label.f1', h('span', '1. Say what you want'), wish),
      h('button.btn', { type: 'button', style: 'justify-self:start', onclick: copy }, icon('copy', 16), 'Copy for the AI'),
      h('label.f1', h('span', '2. Bring the answer back'), back),
      note,
    ),
    [
      { label: 'Cancel', value: null },
      {
        label: 'Do it',
        main: true,
        run: () => {
          const r = applyText(back.value);
          if (!r.ok) {
            note.textContent = r.text;
            return false;
          }
          toast(r.text);
          return true;
        },
      },
    ],
    { cls: 'wide' },
  );
}
export function applyText(t) {
  const m = /```(?:json)?\s*([\s\S]*?)```/.exec(t),
    s = (m ? m[1] : t).trim(),
    a = s.indexOf('['),
    b = s.lastIndexOf(']'),
    c = s.indexOf('{');
  let list;
  try {
    list = JSON.parse(a >= 0 && (c < 0 || a < c) ? s.slice(a, b + 1) : s.slice(c, s.lastIndexOf('}') + 1));
  } catch (e) {
    return { ok: false, text: 'That could not be read as commands. Ask the AI for only one JSON list in a code block.\n' + e.message };
  }
  const r = change(S.doc, list, { space: S.space });
  if (!r.ok)
    return {
      ok: false,
      text:
        r.errors.map(e => `Command ${e.command}: ${e.problem}${e.fix ? ' ' + e.fix : ''}`).join('\n') +
        '\nPaste this back to the AI and it can correct it.',
    };
  context().commit(r, 'Pasted');
  focus(r.added);
  return {
    ok: true,
    text: `${Array.isArray(list) ? list.length : 1} ${Array.isArray(list) && list.length > 1 ? 'commands' : 'command'} done`,
  };
}
void V;
void worldOf;
