// The online link on Supabase: an Edge Function next to three tables. See README.md in this folder for how to set it up.
import { cloud } from './server.js';
import { accounts } from './accounts.js';

const URL_ = Deno.env.get('SUPABASE_URL'),
  KEY = (() => {
    const many = Deno.env.get('SUPABASE_SECRET_KEYS');
    if (many)
      try {
        const k = JSON.parse(many);
        if (k.default) return k.default;
      } catch {
        /* the older name then */
      }
    return Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  })(),
  head = { apikey: KEY, ...(KEY?.startsWith('eyJ') ? { authorization: `Bearer ${KEY}` } : {}), 'content-type': 'application/json' };
const ask = async (path, o = {}) => {
    const r = await fetch(URL_ + path, { ...o, headers: { ...head, ...o.headers } });
    if (!r.ok) throw new Error(`${path.split('?')[0]} ${r.status}: ${(await r.text()).slice(0, 300)}`);
    return r.status === 204 || (r.status === 201 && !o.headers?.prefer) ? null : r.json();
  },
  rpc = (name, body) => ask('/rest/v1/rpc/tachyon_' + name, { method: 'POST', body: JSON.stringify(body) }),
  E = encodeURIComponent;
const store = {
  make: r => rpc('new', { p_id: r.id, p_key: r.key, p_edit: r.edit, p_doc: r.doc, p_space: r.space, p_who: r.who }),
  open: (h, side, doc, most) => rpc('open', { p_hash: h, p_side: side, p_doc: !!doc, p_most: most }),
  swap: (id, rev, c) =>
    rpc('swap', { p_room: id, p_rev: rev, p_doc: c.doc, p_space: c.space, p_list: c.list, p_back: c.back, p_by: c.by, p_why: c.why }),
  take: room => rpc('take', { p_room: room }),
  since: (id, rev) => ask(`/rest/v1/tachyon_edits?room=eq.${E(id)}&rev=gt.${+rev || 0}&order=rev&select=rev,list,by,why`),
  mine: (id, n) =>
    ask(`/rest/v1/tachyon_edits?room=eq.${E(id)}&by=eq.ai&undone=is.false&back=not.is.null&order=rev.desc&limit=${+n}&select=rev,back`),
  undone: (id, l) =>
    ask(`/rest/v1/tachyon_edits?room=eq.${E(id)}&rev=in.(${l.map(Number).join(',')})`, { method: 'PATCH', body: '{"undone":true}' }),
  ask: (room, name, args) => rpc('ask', { p_room: room, p_name: name, p_args: args }),
  drop: (room, n) => ask(`/rest/v1/tachyon_jobs?room=eq.${E(room)}&n=eq.${+n}`, { method: 'DELETE' }),
  job: async (room, n) => (await ask(`/rest/v1/tachyon_jobs?room=eq.${E(room)}&n=eq.${+n}&select=n,state,result`))[0] || null,
  finish: (room, n, result) =>
    ask(`/rest/v1/tachyon_jobs?room=eq.${E(room)}&n=eq.${+n}&state=eq.taken`, {
      method: 'PATCH',
      body: JSON.stringify({ state: 'done', result }),
    }),
  end: id => ask(`/rest/v1/tachyon_rooms?id=eq.${E(id)}`, { method: 'DELETE' }),
  hub: h => rpc('hub', { p_id: h.id, p_key: h.key, p_edit: h.edit, p_who: h.who }),
  join: (key, edit, open) => rpc('join', { p_key: key, p_edit: edit, p_open: open }),
  make1: key => rpc('make', { p_key: key }),
  told: (hub, room) => ask(`/rest/v1/tachyon_hubs?id=eq.${E(hub)}`, { method: 'PATCH', body: JSON.stringify({ told: room }) }),
  names: async hub =>
    (await ask(`/rest/v1/tachyon_rooms?hub=eq.${E(hub)}&order=used.desc&limit=100&select=name:doc->>name`)).map(r => r.name),
  stop: async key => {
    await ask(`/rest/v1/tachyon_hubs?key_hash=eq.${E(key)}`, { method: 'DELETE' });
    await ask(`/rest/v1/tachyon_rooms?key_hash=eq.${E(key)}`, { method: 'DELETE' }); // the one game an older link was for
  },
};
const shout = (room, event, payload) =>
    fetch(URL_ + '/realtime/v1/api/broadcast', {
      method: 'POST',
      headers: head,
      body: JSON.stringify({ messages: [{ topic: 'live-' + room, event, payload, private: false }] }),
    }).catch(e => console.error(e.message)),
  // Blender needs its own server, so it is only offered when that has been set up
  handle = cloud({
    store,
    shout,
    more: { account: accounts({ ask, rpc }) },
    off: Deno.env.get('TACHYON_BLENDER') === 'on' ? [] : ['blender'],
  });
Deno.serve(q =>
  handle(
    q,
    new URL(q.url).pathname.replace(/^\/(functions\/v1\/)?[^/]+/, ''),
    (q.headers.get('x-forwarded-for') || '').split(',')[0].trim(),
  ),
);
