// The online link between AI apps and a game that is open in a web browser. It keeps one copy of the game, lets AIs
// change it through the same checked commands, and passes on what only an open editor can do: playing it and taking
// pictures. It does not know where it runs: `store` keeps things and `shout` tells open editors that something happened.
import { serve } from '../core/mcp.js';
import { runTool, writes, moved, inGame } from '../core/tools.js';
import { diff, patch, repair, spaceOf, isObj, viewOf } from '../core/doc.js';

const MOST_AI = 90,
  MOST_EDITOR = 240,
  BIG = 1.5e6,
  wait = ms => new Promise(r => setTimeout(r, ms));
export const hash = async s =>
  [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))]
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
export const secret = n => {
  const b = crypto.getRandomValues(new Uint8Array(n));
  let s = '';
  for (const v of b) s += 'abcdefghijkmnpqrstuvwxyz23456789'[v & 31];
  return s;
};
const full = () => new No(507, 'The online link is full right now. Try again later, or use the desktop app');
export class No extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// more: other things to answer, by name, like { account: { signin } }. off: tools that this server does not have
export function cloud({ store, shout, patience = 55000, more = {}, off = [] }) {
  const cors = {
      'access-control-allow-origin': '*',
      'access-control-allow-methods': 'POST, OPTIONS',
      'access-control-allow-headers': 'content-type',
      'access-control-max-age': '86400',
    },
    say = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...cors } });
  const okKey = k => typeof k === 'string' && k.length >= 20 && k.length <= 80;
  const enter = async (key, side, doc) => {
    if (!okKey(key)) throw new No(404, 'There is no game at this address');
    const r = await store.open(await hash(key), side, doc, side === 'ai' ? MOST_AI : MOST_EDITOR);
    if (!r) throw new No(404, 'There is no game at this address. The link may have been turned off');
    if (r.busy) throw new No(429, 'Too many calls in one minute. Wait a little');
    return r;
  };
  const doc3 = d => {
    if (!isObj(d) || !isObj(d.scenes) || !Object.keys(d.scenes).length || JSON.stringify(d).length > BIG)
      throw new No(413, 'This game is too big for the online link');
    return repair(d);
  };

  // ---------- what the editor asks ----------
  const editor = {
    // one link for every game in an editor. With the keys of an older link for one game, that address becomes this link
    async hub(b, who) {
      const old = okKey(b.key) && okKey(b.edit),
        key = old ? b.key : secret(32);
      if (
        !(await store.hub({
          id: crypto.randomUUID(),
          key: await hash(key),
          edit: old ? await hash(b.edit) : null,
          who: await hash(who + 'tachyon'),
        }))
      )
        throw old
          ? new No(404, 'There is no game at this address')
          : new No(429, 'No more links can be made right now. Try again in an hour');
      return { key };
    },
    // which game is open right now. Without "edit": none
    async open(b) {
      if (!okKey(b.key)) return { hub: false, room: false };
      return store.join(await hash(b.key), okKey(b.edit) ? await hash(b.edit) : null, true);
    },
    // may this link make one more 3D model today? Asked by the Blender server
    async make(b) {
      if (off.includes('blender')) throw new No(503, 'Blender is not switched on here yet');
      const r = okKey(b.key) ? await store.make1(await hash(b.key)) : 'none';
      if (r === 'none') throw new No(404, 'This link has been turned off');
      if (r !== 'ok')
        throw new No(
          429,
          r === 'link'
            ? 'You have made as many models online as one link can in a day. Go on tomorrow, or use the desktop app, which has no limit'
            : 'Everybody together has made too many models online today. Go on tomorrow, or use the desktop app, which has no limit',
        );
      return { ok: true };
    },
    async stop(b) {
      if (okKey(b.key)) await store.stop(await hash(b.key));
      return { ok: true };
    },
    async new(b, who) {
      const doc = doc3(b.doc),
        key = secret(32),
        edit = secret(32),
        room = crypto.randomUUID();
      if (
        !(await store.make({
          id: room,
          key: await hash(key),
          edit: await hash(edit),
          doc,
          space: spaceOf(doc, b.space) ? b.space : doc.start,
          who: await hash(who + 'tachyon'),
        }))
      )
        throw new No(429, 'No more links can be made right now. Try again in an hour');
      if (b.key !== undefined && !(okKey(b.key) && (await store.join(await hash(b.key), await hash(edit), false)).hub)) {
        await store.end(room);
        throw new No(404, 'This link has been turned off');
      }
      return { room, key, edit, rev: 1 };
    },
    async pull(b) {
      const r = await enter(b.edit, 'editor', b.rev < 0);
      if (b.rev < 0) return { rev: r.rev, doc: r.doc, by: r.by, when: r.changed };
      if (b.rev >= r.rev) return { rev: r.rev };
      const edits = await store.since(r.id, b.rev);
      if (edits.length && edits[0].rev === b.rev + 1) return { rev: edits.at(-1).rev, edits };
      const all = await enter(b.edit, 'editor', true);
      return { rev: all.rev, doc: all.doc, edits: [] };
    },
    async push(b) {
      if (!Array.isArray(b.list) || JSON.stringify(b.list).length > BIG) throw new No(413, 'That change is too big for the online link');
      for (let i = 0; i < 6; i++) {
        const r = await enter(b.edit, 'editor', true),
          missed = b.rev < r.rev ? await store.since(r.id, b.rev) : [],
          doc = repair(patch(r.doc, b.list));
        doc3(doc);
        const rev = await store.swap(r.id, r.rev, {
          doc,
          space: spaceOf(doc, b.space) ? b.space : r.space,
          list: b.list,
          back: null,
          by: 'user',
          why: null,
        });
        if (rev < 0) throw full();
        // older changes are thrown away after a while: then the whole game goes back in place of what was missed
        if (rev) return { rev, ...(missed.length < r.rev - b.rev ? { doc } : missed.length ? { missed } : {}) };
      }
      throw new No(409, 'Too many changes at once. Try again');
    },
    async jobs(b) {
      const r = await enter(b.edit, 'editor', false);
      return { job: await store.take(r.id) };
    },
    async done(b) {
      const r = await enter(b.edit, 'editor', false),
        result = {
          text: String(b.text ?? '').slice(0, 60000),
          bad: !!b.bad,
          images: (Array.isArray(b.images) ? b.images : [])
            .filter(s => typeof s === 'string' && s.length < 1.5e6 && /^[A-Za-z0-9+/=]+$/.test(s))
            .slice(0, 4),
        };
      await store.finish(r.id, b.n, result);
      return { ok: true };
    },
    async end(b) {
      const r = await enter(b.edit, 'editor', false);
      await store.end(r.id);
      return { ok: true };
    },
  };

  // ---------- what an AI asks ----------
  async function tool(key, name, args) {
    let last;
    for (let i = 0; i < 6; i++) {
      if (off.includes(name)) return { text: `"${name}" is not switched on here.`, bad: true };
      const r = await enter(key, 'ai', true);
      if (name === 'help') return runTool(name, args, {});
      if (name === 'games') return games(key, r, args);
      if (r.none)
        return {
          text: 'No game is open in the Tachyon editor right now, or the open one is too big for the online link. Ask the user to open a game there, then try again.',
          bad: true,
        };
      if (r.hub && r.told !== r.id) {
        await store.told(r.hub, r.id);
        if (r.told && writes(name, args)) return moved(r.name);
      }
      const sign = o => (r.hub ? inGame(o, r.name, name, args) : o);
      let made = null;
      const forward = async (n, a) => live(r, n, a),
        ctx = {
          doc: r.doc,
          space: spaceOf(r.doc, r.space) ? r.space : r.doc.start,
          selected: [],
          commit(c, why, quiet) {
            made = { doc: c.doc, space: quiet ? r.space : c.space, why };
          },
          async undo(n) {
            const l = await store.mine(r.id, n);
            if (!l.length) return 'There is nothing of yours to undo.';
            let doc = r.doc;
            for (const e of l) doc = patch(doc, e.back);
            made = { doc: repair(doc), space: r.space, why: 'Undo', undone: l.map(e => e.rev) };
            return `Took back ${l.length} ${l.length === 1 ? 'change' : 'changes'}.`;
          },
        };
      if (name === 'try' || name === 'look' || name === 'blender') return sign(await forward(name, args));
      const out = await runTool(name, args, ctx);
      if (!made) return sign(out);
      doc3(made.doc);
      const list = diff(r.doc, made.doc);
      if (!list.length) return sign(out);
      const rev = await store.swap(r.id, r.rev, {
        doc: made.doc,
        space: made.space,
        list,
        back: made.undone ? null : diff(made.doc, r.doc),
        by: 'ai',
        why: String(made.why || '').slice(0, 120),
      });
      if (rev < 0) return { text: full().message, bad: true };
      if (rev) {
        if (made.undone) await store.undone(r.id, made.undone);
        await shout(r.id, 'rev', { rev });
        return sign(out);
      }
      last = out;
      await wait(40 + Math.random() * 120);
    }
    return { text: 'The user is changing the game at the same moment. Nothing was changed. Try once more.', bad: true, last };
  }
  async function games(key, r, args) {
    if (!r.hub)
      return {
        text: 'This is an older link that is for one game only. Ask the user to open the Tachyon editor again: it then works for all games.',
        bad: true,
      };
    const asks = isObj(args) && (args.open || args.new),
      out = r.none ? null : await live(r, 'games', args);
    if (out && !out.away) {
      // the AI asked for this game itself, so it knows which one is open
      const now = await enter(key, 'ai', false);
      if (now.id && now.told !== now.id) await store.told(now.hub, now.id);
      return out;
    }
    if (asks)
      return {
        text: 'The editor is not open right now, so no other game can be opened. Ask the user to open the Tachyon editor.',
        bad: true,
      };
    const l = await store.names(r.hub);
    return {
      text: `The editor is not open right now.${r.name ? ` The last open game was "${r.name}", and changes go there.` : ''}${l.length ? ` Games opened lately: ${l.join(', ')}.` : ''}`,
    };
  }
  async function live(r, name, args) {
    // only an open editor can do this
    const n = await store.ask(r.id, name, isObj(args) ? args : {});
    if (!n) return { text: 'The editor is still busy with the last requests. Wait a little, then try again.', bad: true };
    await shout(r.id, 'call', { n });
    const t = Date.now();
    for (;;) {
      await wait(Date.now() - t < 5000 ? 350 : 900);
      const j = await store.job(r.id, n);
      if (j?.state === 'done') {
        await store.drop(r.id, n).catch(() => {});
        return j.result;
      }
      const s = Date.now() - t;
      if ((j?.state === 'new' && s > 9000) || !j) {
        await store.drop(r.id, n).catch(() => {}); // or it would still happen when the editor opens later
        return {
          text: 'The editor is not open right now, so the game can not be played or photographed. Everything else still works. Ask the user to open the game in the Tachyon editor, then try again.',
          bad: true,
          away: true,
        };
      }
      if (s > (name === 'blender' ? Math.max(patience, 125000) : patience))
        return { text: 'The editor took too long to answer. Try fewer steps.', bad: true };
    }
  }

  return async function handle(q, path, who) {
    // q: a web Request. path: what comes after the address of this server
    try {
      const m = /^\/m(?:cp)?\/([\w-]+)\/?$/.exec(path);
      if (m) {
        const r = await serve(
          { method: q.method, header: n => q.headers.get(n) ?? undefined, text: () => q.text() },
          {
            call: async (n, a) => {
              try {
                return await tool(m[1], n, a);
              } catch (e) {
                if (!(e instanceof No)) console.error(e);
                return { text: e instanceof No ? e.message : 'Something went wrong on the server. Try again.', bad: true };
              }
            },
            off,
            note: "You work on the game that is open in the Tachyon editor in the user's web browser, and they see each change as you make it. When they open another game, you work on that one from then on. Results say which game it was. Call games to see all of them.",
          },
        );
        return new Response(r.text || null, { status: r.status, headers: r.headers });
      }
      if (q.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
      const [name, sub] = path.replace(/^\/|\/$/g, '').split('/'),
        list = sub === undefined ? editor : Object.hasOwn(more, name) ? more[name] : {},
        job = Object.hasOwn(list, sub ?? name) ? list[sub ?? name] : null;
      if (q.method !== 'POST' || !job) return say({ error: 'Not here' }, 404);
      const t = await q.text();
      if (t.length > BIG * 1.6) throw new No(413, 'This game is too big to go online. Its files are fine, it is the scenes and scripts');
      let b;
      try {
        b = JSON.parse(t);
      } catch {
        throw new No(400, 'The body is not JSON');
      }
      return say(await job(b || {}, who || ''));
    } catch (e) {
      if (!(e instanceof No)) console.error(e);
      return say({ error: e instanceof No ? e.message : 'Something went wrong on the server' }, e.status || 500);
    }
  };
}
void viewOf;

// everything kept in memory, for trying it out and for running your own small server
export function memory() {
  const rooms = new Map(),
    hubs = new Map(),
    edits = [],
    jobs = new Map();
  let n = 0;
  const copy = v => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
  return {
    rooms,
    hubs,
    async make(r) {
      rooms.set(r.id, { ...copy(r), rev: 1, by: 'user', changed: Date.now(), calls: 0, at: 0 });
      return true;
    },
    async hub(h) {
      if (h.edit && ![...rooms.values()].some(r => r.key === h.key && r.edit === h.edit)) return false;
      if (![...hubs.values()].some(x => x.key === h.key)) hubs.set(h.id, { id: h.id, key: h.key, open: null, told: null });
      return true;
    },
    async join(key, edit, open) {
      const b = [...hubs.values()].find(x => x.key === key),
        r = edit && [...rooms.values()].find(r => r.edit === edit);
      if (!b) return { hub: false, room: false };
      if (r) r.hub = b.id;
      if (open) b.open = r ? r.id : null;
      return { hub: true, room: !!r };
    },
    async make1(key) {
      return [...hubs.values()].some(x => x.key === key) ? 'ok' : 'none';
    },
    async told(hub, room) {
      hubs.get(hub).told = room;
    },
    async names(hub) {
      return [...rooms.values()].filter(r => r.hub === hub).map(r => r.doc.name);
    },
    async stop(key) {
      for (const r of [...rooms.values()]) if (r.key === key) rooms.delete(r.id);
      for (const b of [...hubs.values()])
        if (b.key === key) {
          hubs.delete(b.id);
          for (const r of [...rooms.values()]) if (r.hub === b.id) rooms.delete(r.id);
        }
    },
    async open(h, side, doc, most) {
      const b = side === 'ai' ? [...hubs.values()].find(x => x.key === h) : null,
        r = b ? rooms.get(b.open) : [...rooms.values()].find(r => (side === 'ai' ? r.key : r.edit) === h);
      if (!r) return b ? { hub: b.id, none: true } : null;
      if (Date.now() - r.at > 60000) {
        r.at = Date.now();
        r.calls = 0;
      }
      r.calls++;
      return {
        id: r.id,
        rev: r.rev,
        space: r.space,
        by: r.by,
        changed: r.changed,
        busy: r.calls > most,
        hub: b?.id ?? null,
        told: b?.told ?? null,
        name: r.doc.name,
        doc: doc ? copy(r.doc) : undefined,
      };
    },
    async swap(id, rev, c) {
      const r = rooms.get(id);
      if (!r || r.rev !== rev) return 0;
      r.rev++;
      r.doc = copy(c.doc);
      r.space = c.space;
      r.by = c.by;
      r.changed = Date.now();
      edits.push(copy({ room: id, rev: r.rev, list: c.list, back: c.back, by: c.by, why: c.why, undone: false }));
      return r.rev;
    },
    async since(id, rev) {
      return copy(edits.filter(e => e.room === id && e.rev > rev).map(({ rev, list, by, why }) => ({ rev, list, by, why })));
    },
    async mine(id, k) {
      return copy(
        edits
          .filter(e => e.room === id && e.by === 'ai' && e.back && !e.undone)
          .slice(-k)
          .reverse(),
      );
    },
    async undone(id, l) {
      for (const e of edits) if (e.room === id && l.includes(e.rev)) e.undone = true;
    },
    async ask(room, name, args) {
      jobs.set(++n, { n, room, name, args: copy(args), state: 'new' });
      return n;
    },
    async take(room) {
      const j = [...jobs.values()].find(j => j.room === room && j.state === 'new');
      if (!j) return null;
      j.state = 'taken';
      return { n: j.n, name: j.name, args: j.args };
    },
    async job(room, k) {
      const j = jobs.get(k);
      return j?.room === room ? j : null;
    },
    async finish(room, k, result) {
      const j = jobs.get(k);
      if (j?.room === room) {
        j.state = 'done';
        j.result = result;
      }
    },
    async drop(room, k) {
      if (jobs.get(k)?.room === room) jobs.delete(k);
    },
    async end(id) {
      rooms.delete(id);
    },
  };
}
