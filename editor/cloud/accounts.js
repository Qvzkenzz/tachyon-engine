// Accounts for the web editor: a name and a password, and your games saved online. No email address is asked for, so a
// forgotten password is reset with the recovery code that is shown once when the account is made.
import { No, hash, secret } from './server.js';
import { isObj } from '../core/doc.js';

const ROUNDS = 600000,
  MINE = 50e6, // bytes of files for one person
  ALL = 600e6, // and for everybody together
  FILE = 20e6,
  BUCKET = 'tachyon-games',
  hex = u => [...new Uint8Array(u)].map(b => b.toString(16).padStart(2, '0')).join('');
async function scramble(pass, salt) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass.normalize('NFKC')), 'PBKDF2', false, ['deriveBits']);
  return hex(
    await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: ROUNDS }, k, 256),
  );
}
const same = (a, b) => {
  let d = a.length ^ b.length;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i % b.length);
  return !d;
};
const EASY = /^(password|12345678|123456789|1234567890|qwertyui|qwerty123|password1|11111111|iloveyou|abcd1234|tachyon1?)$/i;

// ask(path, options): the database and the file store, with the server's own key
export function accounts({ ask, rpc }) {
  const E = encodeURIComponent,
    find = async name => (await ask(`/rest/v1/tachyon_users?name=eq.${E(name)}&select=id,shown,salt,pass,code_hash,link`))[0],
    nameOf = n => {
      const s = String(n ?? '').trim();
      if (!/^[a-z0-9][a-z0-9_-]{2,19}$/i.test(s)) throw new No(400, 'A name has 3 to 20 letters or numbers, and no spaces');
      return s;
    },
    passOf = (p, name) => {
      if (typeof p !== 'string' || p.length < 8 || p.length > 200) throw new No(400, 'A password needs at least 8 characters');
      if (EASY.test(p) || p.toLowerCase() === name.toLowerCase()) throw new No(400, 'That password is too easy to guess. Pick another one');
      return p;
    },
    plain = c =>
      String(c ?? '')
        .toLowerCase()
        .replace(/[^a-z0-9]/g, ''),
    newCode = () => secret(20).replace(/(.{5})(?=.)/g, '$1-'),
    may = async (what, who, name) => {
      if (!(await rpc('may', { p_what: what, p_who: await hash(who + 'tachyon'), p_name: name })))
        throw new No(
          429,
          what === 'join'
            ? 'No more accounts can be made right now. Try again in an hour'
            : 'Too many tries. Wait 15 minutes and try again',
        );
    },
    calm = name => ask(`/rest/v1/tachyon_tries?what=eq.in&name=eq.${E(name)}`, { method: 'DELETE' }),
    session = async (u, link) => {
      const s = secret(40);
      await ask('/rest/v1/tachyon_sessions', { method: 'POST', body: JSON.stringify({ hash: await hash(s), usr: u.id }) });
      return { s, id: u.id, name: u.shown, link: link ?? u.link ?? null };
    },
    me = async b => {
      const u = typeof b.s === 'string' && b.s.length === 40 ? await rpc('me', { p_hash: await hash(b.s) }) : null;
      if (!u) throw new No(401, 'You have been signed out. Sign in again');
      return u;
    },
    check = async (name, pass) => {
      const u = await find(name.toLowerCase()),
        got = await scramble(String(pass ?? '').slice(0, 200), u?.salt || 'nobody'); // takes as long when the name is not known
      return u && same(got, u.pass) ? u : null;
    },
    setPass = async (id, pass) => {
      const salt = secret(24);
      await ask(`/rest/v1/tachyon_users?id=eq.${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ salt, pass: await scramble(pass, salt) }),
      });
    },
    gameId = i => {
      if (!/^[a-z0-9]{6,40}$/.test(String(i))) throw new No(400, 'That is not a game');
      return i;
    },
    drop = async (usr, shas) => {
      for (let i = 0; i < shas.length; i += 100)
        await ask(`/storage/v1/object/${BUCKET}`, {
          method: 'DELETE',
          body: JSON.stringify({ prefixes: shas.slice(i, i + 100).map(x => `${usr}/${x}`) }),
        });
    },
    // take away files that no game uses any more. New ones stay a while, they may belong to a save that is on its way
    sweep = async (usr, old = 3600) => {
      const used = new Set(),
        [games, room] = await Promise.all([ask(`/rest/v1/tachyon_games?usr=eq.${usr}&select=files`), rpc('space', { p_usr: usr })]);
      for (const g of games) for (const f of Object.values(g.files)) used.add(f.sha);
      await drop(
        usr,
        Object.keys(room.mine).filter(x => !used.has(x) && room.mine[x][1] >= old),
      );
    };
  return {
    async join(b, who) {
      const name = nameOf(b.name),
        pass = passOf(b.pass, name);
      if (await find(name.toLowerCase())) throw new No(409, 'That name is taken. Try another one');
      await may('join', who, name.toLowerCase());
      const salt = secret(24),
        code = newCode();
      let u;
      try {
        [u] = await ask('/rest/v1/tachyon_users', {
          method: 'POST',
          headers: { prefer: 'return=representation' },
          body: JSON.stringify({
            name: name.toLowerCase(),
            shown: name,
            salt,
            pass: await scramble(pass, salt),
            code_hash: await hash(plain(code)),
          }),
        });
      } catch (e) {
        if (/ 409/.test(e.message)) throw new No(409, 'That name is taken. Try another one');
        throw e;
      }
      return { ...(await session(u)), code };
    },
    async signin(b, who) {
      const name = String(b.name ?? '')
        .trim()
        .slice(0, 60);
      await may('in', who, name.toLowerCase());
      const u = await check(name, b.pass);
      if (!u) throw new No(403, 'That name and password don’t match');
      await calm(name.toLowerCase());
      return session(u);
    },
    async recover(b, who) {
      const name = String(b.name ?? '')
        .trim()
        .slice(0, 60);
      await may('in', who, name.toLowerCase());
      const u = await find(name.toLowerCase());
      if (!u || !same(await hash(plain(b.code)), u.code_hash)) throw new No(403, 'That name and recovery code don’t match');
      const pass = passOf(b.pass, name),
        code = newCode();
      await setPass(u.id, pass);
      await ask(`/rest/v1/tachyon_users?id=eq.${u.id}`, { method: 'PATCH', body: JSON.stringify({ code_hash: await hash(plain(code)) }) });
      await ask(`/rest/v1/tachyon_sessions?usr=eq.${u.id}`, { method: 'DELETE' });
      await calm(name.toLowerCase());
      return { ...(await session(u)), code };
    },
    async me(b) {
      return me(b);
    },
    async signout(b) {
      if (typeof b.s === 'string') await ask(`/rest/v1/tachyon_sessions?hash=eq.${await hash(b.s)}`, { method: 'DELETE' });
      return { ok: true };
    },
    async password(b, who) {
      const m = await me(b);
      await may('in', who, m.name.toLowerCase());
      if (!(await check(m.name, b.old))) throw new No(403, 'The old password is not right');
      await setPass(m.id, passOf(b.pass, m.name));
      await ask(`/rest/v1/tachyon_sessions?usr=eq.${m.id}&hash=neq.${await hash(b.s)}`, { method: 'DELETE' });
      await calm(m.name.toLowerCase());
      return { ok: true };
    },
    async leave(b, who) {
      // the account and everything in it
      const m = await me(b);
      await may('in', who, m.name.toLowerCase());
      if (!(await check(m.name, b.pass))) throw new No(403, 'The password is not right');
      await drop(m.id, Object.keys((await rpc('space', { p_usr: m.id })).mine));
      await ask(`/rest/v1/tachyon_users?id=eq.${m.id}`, { method: 'DELETE' });
      return { ok: true };
    },
    async link(b) {
      const m = await me(b);
      if (b.link !== null && !/^[a-z2-9]{32}$/.test(String(b.link))) throw new No(400, 'That is not a link');
      await ask(`/rest/v1/tachyon_users?id=eq.${m.id}`, { method: 'PATCH', body: JSON.stringify({ link: b.link }) });
      return { ok: true };
    },
    async games(b) {
      const m = await me(b);
      return { link: m.link, games: await ask(`/rest/v1/tachyon_games?usr=eq.${m.id}&order=updated.desc&select=id,name,rev,pic,updated`) };
    },
    async game(b) {
      const m = await me(b),
        [g] = await ask(`/rest/v1/tachyon_games?usr=eq.${m.id}&id=eq.${gameId(b.id)}&select=doc,files,rev,pic`);
      if (!g) throw new No(404, 'That game is not in your account any more');
      const shas = [...new Set(Object.values(g.files).map(f => f.sha))],
        url = {};
      for (let i = 0; i < shas.length; i += 100)
        for (const r of await ask(`/storage/v1/object/sign/${BUCKET}`, {
          method: 'POST',
          body: JSON.stringify({ expiresIn: 900, paths: shas.slice(i, i + 100).map(x => `${m.id}/${x}`) }),
        }))
          if (r.signedURL) url[r.path.split('/')[1]] = '/storage/v1' + r.signedURL;
      return { ...g, url };
    },
    async put(b) {
      // first call: says which files are missing and where to send them. When all are there, the game is saved
      const m = await me(b),
        id = gameId(b.id),
        files = {};
      if (!isObj(b.doc) || !isObj(b.doc.scenes) || !isObj(b.files) || Object.keys(b.files).length > 500)
        throw new No(400, 'That is not a game');
      for (const [n, f] of Object.entries(b.files)) {
        if (!/^[0-9a-f]{64}$/.test(f?.sha) || !(f.size >= 0)) throw new No(400, 'That is not a file');
        if (f.size > FILE) throw new No(413, `${n} is too big to save online. The most is 20 MB`);
        files[n] = { sha: f.sha, size: f.size };
      }
      if (b.quiet) {
        // nothing but the picture is new, so it may not take the place of a newer version
        const [g] = await ask(`/rest/v1/tachyon_games?usr=eq.${m.id}&id=eq.${id}&select=rev`);
        if (!g || g.rev !== b.rev) return { stale: true };
      }
      const want = Object.fromEntries(Object.values(files).map(f => [f.sha, f.size])),
        room = await rpc('space', { p_usr: m.id }),
        need = Object.keys(want).filter(x => !room.mine[x]),
        more = need.reduce((a, x) => a + want[x], 0);
      if (need.length) {
        let mine = Object.values(room.mine).reduce((a, [s]) => a + s, 0);
        if (mine + more > MINE) {
          await sweep(m.id, 60);
          mine = Object.values((await rpc('space', { p_usr: m.id })).mine).reduce((a, [s]) => a + s, 0);
        }
        if (mine + more > MINE)
          throw new No(507, 'Your online space is full. The most is 50 MB of files. Delete a game, or keep this one on this device');
        if (room.all + more > ALL) throw new No(507, 'The online space for everybody is full right now. Your work is kept on this device');
        const to = {};
        for (let i = 0; i < need.length; i += 12)
          await Promise.all(
            need.slice(i, i + 12).map(async x => {
              to[x] =
                '/storage/v1' + (await ask(`/storage/v1/object/upload/sign/${BUCKET}/${m.id}/${x}`, { method: 'POST', body: '{}' })).url;
            }),
          );
        return { need: to };
      }
      const pic = typeof b.pic === 'string' && /^data:image\/jpeg;base64,[\w+/=]+$/.test(b.pic) && b.pic.length < 90000 ? b.pic : null,
        r = await rpc('put', {
          p_usr: m.id,
          p_id: id,
          p_rev: Number(b.rev) || 0,
          p_name: String(b.doc.name || 'My game').slice(0, 80),
          p_doc: b.doc,
          p_files: files,
          p_pic: pic,
        });
      if (r.full) throw new No(507, 'Your account is full. The most is 60 games. This one is kept on this device');
      if (Math.random() < 0.05) await sweep(m.id).catch(e => console.error(e.message));
      return r;
    },
    async remove(b) {
      const m = await me(b);
      await ask(`/rest/v1/tachyon_games?usr=eq.${m.id}&id=eq.${gameId(b.id)}`, { method: 'DELETE' });
      await sweep(m.id, 60).catch(e => console.error(e.message));
      return { ok: true };
    },
  };
}
