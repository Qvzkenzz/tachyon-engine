// Signing in, and keeping your games online. Everything is still saved in this browser first, so the editor works
// without the internet. When you are signed in, each game is also sent to your account a few seconds after a change.
import { h, icon, toast, pref, dialog, sure, fill } from './dom.js';
import { S, on, emit, web, setOwner, sums } from './store.js';
import { cloudInfo, linkFrom } from './link.js';

const desk = window.desk || null;
let me = desk ? null : pref.get('account', null); // { s, id, name }
setOwner(me?.id || null);
export const account = () => me;
export const canSignIn = async () => !desk && !!(await cloudInfo())?.accounts;

const call = async (job, body = {}) => {
  const c = await cloudInfo();
  let r;
  try {
    r = await fetch(`${c.api}/account/${job}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ...(me ? { s: me.s } : {}), ...body }),
    });
  } catch {
    throw Object.assign(new Error('There is no connection right now'), { off: true });
  }
  const j = await r.json().catch(() => null);
  if (r.ok) return j;
  if (r.status === 401 && me) {
    forgetMe();
    toast('You have been signed out. Sign in again to save online');
  }
  throw Object.assign(new Error(j?.error || `The server answered with error ${r.status}`), { status: r.status });
};
function forgetMe() {
  me = null;
  pref.set('account', null);
  setOwner(null);
  S.cloud = 'off';
  emit('account');
}
async function iAm(r) {
  me = { s: r.s, id: r.id, name: r.name };
  pref.set('account', me);
  pref.set('guest', true);
  setOwner(me.id);
  emit('account');
  await linkFrom(r.link, l => call('link', { link: l })).catch(() => {});
}
on('ailink', l => {
  if (me) call('link', { link: l }).catch(() => {});
});

// ---------- sending and fetching ----------
const hex = u => [...new Uint8Array(u)].map(b => b.toString(16).padStart(2, '0')).join('');
async function sum(id, name) {
  const k = id + '/' + name;
  if (!sums.has(k)) {
    const b = await web.blob(id, name);
    if (!b) return null;
    sums.set(k, { sha: hex(await crypto.subtle.digest('SHA-256', await b.arrayBuffer())), size: b.size });
  }
  return sums.get(k);
}
const waiting = p => p.owner && p.owner === me?.id && p.updated !== p.synced, // changes that are not online yet
  picture = p => p.owner && p.owner === me?.id && p.newPic; // only its little picture is new
async function send(id) {
  const p = await web.load(id);
  if (!p?.doc || !(waiting(p) || picture(p))) return;
  const files = {},
    from = {};
  for (const n in p.doc.files) {
    const f = await sum(id, n);
    if (f) {
      files[n] = f;
      from[f.sha] = n;
    }
  }
  const body = { id, doc: p.doc, files, rev: p.rev || 0, pic: p.pic, ...(waiting(p) ? {} : { quiet: true }) };
  let r = await call('put', body);
  if (r.need) {
    const { live } = await cloudInfo(),
      list = Object.entries(r.need);
    const one = async () => {
      for (let q; (q = list.pop());) {
        const a = await fetch(live + q[1], {
          method: 'PUT',
          headers: { 'content-type': 'application/octet-stream' },
          body: await web.blob(id, from[q[0]]).then(b => b.arrayBuffer()),
        });
        if (!a.ok && a.status !== 409) {
          const t = await a.text();
          if (!/Duplicate|already exists/i.test(t)) throw new Error('A file could not be sent. It is tried again later');
        }
      }
    };
    await Promise.all([one(), one(), one(), one()]);
    r = await call('put', body);
    if (r.need) throw new Error('Not every file arrived. It is tried again later');
  }
  await web.patch(id, r.stale ? { newPic: false } : { rev: r.rev, synced: p.updated, newPic: false });
  if (r.kept) toast(`${p.doc.name} was also changed on another device. That one is kept as its own game`);
}
let busy = null,
  more = false,
  timer = 0,
  told = '';
export function sync() {
  // send everything that is not online yet, one game at a time
  if (!me) return Promise.resolve();
  if (busy) {
    more = true;
    return busy;
  }
  busy = (async () => {
    do {
      more = false;
      const l = (await web.list()).filter(p => waiting(p) || picture(p));
      if (l.length) state('busy');
      try {
        for (const p of l) if (me) await send(p.id);
        told = '';
        state(me ? 'ok' : 'off');
      } catch (e) {
        state('wait');
        if (!e.off && e.message !== told) toast((told = e.message));
        clearTimeout(timer);
        timer = setTimeout(sync, 60000);
      }
    } while (more && me && S.cloud !== 'wait');
    busy = null;
  })();
  return busy;
}
const state = s => {
  if (S.cloud === s) return;
  S.cloud = s;
  emit('cloud', s);
};
on('saved', () => {
  if (!me) return;
  clearTimeout(timer);
  timer = setTimeout(sync, 3000);
});
addEventListener('online', sync);
document.addEventListener('visibilitychange', () => document.hidden && sync());

let far = []; // the games in the account
export async function look() {
  // what is in the account now
  if (!me) return (far = []);
  const r = await call('games');
  await linkFrom(r.link, l => call('link', { link: l })).catch(() => {});
  return (far = r.games);
}
export async function games() {
  // games in this browser together with the ones that are only in the account
  const here = await web.list();
  if (!me) return here;
  const ids = new Set(here.map(p => p.id)),
    gone = new Set(far.map(p => p.id));
  for (const p of here)
    if (far.known && p.owner === me.id && p.rev && !waiting(p) && !gone.has(p.id) && p.id !== S.id) {
      await web.remove(p.id); // deleted on another device
      ids.delete(p.id);
      p.dead = true;
    }
  return here
    .filter(p => !p.dead)
    .concat(far.filter(p => !ids.has(p.id)).map(p => ({ ...p, updated: +new Date(p.updated), far: true })))
    .sort((a, b) => b.updated - a.updated);
}
export async function refresh() {
  if (!me) return;
  const l = await look();
  l.known = true;
  sync();
}
export async function newerOnline(id) {
  const g = far.find(p => p.id === id),
    p = await web.load(id);
  return !!g && !!p && g.rev > (p.rev || 0) && !waiting(p) && S.saved;
}
export async function bringHere(id) {
  // before a game opens: fetch it when the account has a newer one than this browser
  if (!me) return;
  const g = far.find(p => p.id === id),
    p = await web.load(id);
  if (!g || (p && ((p.rev || 0) >= g.rev || waiting(p)))) return;
  const t = toast(`Fetching ${g.name}`, 60);
  try {
    const r = await call('game', { id }),
      { live } = await cloudInfo(),
      list = Object.entries(r.files);
    const one = async () => {
      for (let q; (q = list.pop());) {
        const [n, f] = q;
        if (p && (await sum(id, n))?.sha === f.sha) continue;
        const a = await fetch(live + r.url[f.sha]);
        if (!a.ok) throw new Error(`${n} could not be fetched`);
        await web.putBlob(id, n, new Blob([await a.arrayBuffer()], { type: TYPE[n.split('.').pop().toLowerCase()] || '' }));
        sums.set(id + '/' + n, f);
      }
    };
    await Promise.all([one(), one(), one(), one(), one(), one()]);
    await web.save(id, r.doc, { pic: r.pic || undefined, owner: me.id });
    const now = await web.load(id);
    await web.patch(id, { rev: r.rev, synced: now.updated });
  } catch (e) {
    if (!p) throw e;
    toast('The newest version could not be fetched, so this is the one from this device');
  } finally {
    t?.remove?.();
  }
}
const TYPE = {
  glb: 'model/gltf-binary',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
  svg: 'image/svg+xml',
  mp3: 'audio/mpeg',
  ogg: 'audio/ogg',
  wav: 'audio/wav',
  m4a: 'audio/mp4',
  woff2: 'font/woff2',
  woff: 'font/woff',
  ttf: 'font/ttf',
  hdr: 'image/vnd.radiance',
};
export async function removeOnline(id) {
  if (!me) return;
  if (busy) await busy;
  await call('remove', { id });
  far = far.filter(p => p.id !== id);
}

// ---------- the pages ----------
const field = (label, o) =>
  h('label.fld', h('span', label), h('input', { required: true, autocapitalize: 'none', spellcheck: 'false', ...o }));
let page = null;
export const closeSign = () => {
  page?.remove();
  page = null;
};
// resolves when the person has signed in or wants to go on without
export function signPage(mode = 'in', o = {}) {
  return new Promise(done => {
    closeSign();
    page = h('main', { id: 'sign' });
    document.body.append(page);
    const end = v => {
      closeSign();
      done(v);
    };
    const draw = m => {
      const note = h('p.bad', { role: 'alert' }),
        go = h('button.btn.main', { type: 'submit' }, { in: 'Sign in', new: 'Make my account', code: 'Set the new password' }[m]);
      const form = h(
        'form',
        {
          onsubmit: async e => {
            e.preventDefault();
            if (go.disabled) return;
            const v = Object.fromEntries(new FormData(form));
            note.textContent = '';
            go.disabled = true;
            try {
              const r = await call({ in: 'signin', new: 'join', code: 'recover' }[m], v);
              await iAm(r);
              if (r.code) return showCode(r.code);
              await mine();
              end(true);
            } catch (x) {
              note.textContent = x.message;
              go.disabled = false;
            }
          },
        },
        h('h1', { in: 'Sign in', new: 'Make an account', code: 'Forgot your password?' }[m]),
        h(
          'p',
          {
            in: 'Your games, on any device.',
            new: 'Your games are saved online, and open on any device. Only you can see them.',
            code: 'Use the recovery code you saved when you made your account.',
          }[m],
        ),
        field('Name', { name: 'name', autocomplete: 'username', maxlength: '20', minlength: m === 'new' ? '3' : '1' }),
        m === 'code' ? field('Recovery code', { name: 'code', autocomplete: 'off', placeholder: 'xxxxx-xxxxx-xxxxx-xxxxx' }) : null,
        field(m === 'code' ? 'New password' : 'Password', {
          name: 'pass',
          type: 'password',
          autocomplete: m === 'in' ? 'current-password' : 'new-password',
          minlength: m === 'in' ? '1' : '8',
          maxlength: '200',
        }),
        m === 'new' ? h('small', 'At least 8 characters. Use one you don’t use anywhere else.') : null,
        note,
        go,
        h(
          'div.alt',
          m !== 'in'
            ? h('button', { type: 'button', onclick: () => draw('in') }, 'I have an account')
            : h('button', { type: 'button', onclick: () => draw('new') }, 'Make an account'),
          m === 'in' ? h('button', { type: 'button', onclick: () => draw('code') }, 'Forgot password') : null,
        ),
        h(
          'button.btn.later',
          {
            type: 'button',
            onclick: () => {
              pref.set('guest', true);
              end(false);
            },
          },
          o.back ? 'Back' : 'Try without an account',
        ),
        o.back ? null : h('small', 'Without an account your games stay in this browser only.'),
      );
      fill(page, h('div.box', h('div.brand', o.logo?.(), 'Tachyon'), form));
      form.querySelector('input').focus();
    };
    const showCode = code => {
      const next = h(
        'button.btn.main',
        {
          type: 'button',
          onclick: async () => {
            await mine();
            end(true);
          },
        },
        'I have saved it',
      );
      fill(
        page,
        h(
          'div.box',
          h('div.brand', o.logo?.(), 'Tachyon'),
          h(
            'div.form',
            h('h1', 'Save this code'),
            h('p', 'It is the only way back in if you forget your password. It is shown once, so write it down or take a picture of it.'),
            h('code.code', code),
            h(
              'button.btn',
              {
                type: 'button',
                onclick: () =>
                  navigator.clipboard
                    ?.writeText(code)
                    .then(() => toast('Copied'))
                    .catch(() => toast('Select the code and copy it')),
              },
              icon('copy', 16),
              'Copy',
            ),
            next,
          ),
        ),
      );
    };
    draw(mode);
  });
}
async function mine() {
  // games made in this browser before there was an account
  const l = await web.loose();
  if (!l.length) return;
  const n = l.length === 1 ? 'the game' : `the ${l.length} games`;
  if (
    await sure(
      `Add ${n} in this browser to your account?`,
      'Then they are saved online too. If other people use this browser, only add your own.',
      'Add',
    )
  ) {
    for (const p of l) await web.patch(p.id, { owner: me.id });
    sync();
  }
}
export async function accountBox() {
  const change = async () => {
      const a = field('Old password', { type: 'password', name: 'old', autocomplete: 'current-password' }),
        b = field('New password', { type: 'password', name: 'pass', autocomplete: 'new-password', minlength: '8' }),
        bad = h('p.bad', { role: 'alert' });
      await dialog(
        'Change password',
        [a, b, bad],
        [
          {
            label: 'Change',
            main: true,
            run: async f => {
              try {
                await call('password', Object.fromEntries(new FormData(f)));
                toast('Your password is changed. Other devices have been signed out');
                return true;
              } catch (e) {
                bad.textContent = e.message;
                return false;
              }
            },
          },
        ],
      );
    },
    del = async () => {
      const a = field('Your password', { type: 'password', name: 'pass', autocomplete: 'current-password' }),
        bad = h('p.bad', { role: 'alert' });
      await dialog(
        'Delete your account?',
        [h('p', 'This deletes your account and every game saved in it. Games in this browser stay here. It can’t be undone.'), a, bad],
        [
          {
            label: 'Delete my account',
            main: true,
            run: async f => {
              try {
                const id = me.id;
                if (busy) await busy;
                await call('leave', Object.fromEntries(new FormData(f)));
                for (const p of await web.list()) if (p.owner === id) await web.patch(p.id, { owner: null, rev: 0, synced: 0 });
                forgetMe();
                toast('Your account is deleted');
                return true;
              } catch (e) {
                bad.textContent = e.message;
                return false;
              }
            },
          },
        ],
      );
    };
  await dialog(me.name, [
    h(
      'p',
      {
        ok: 'All your games are saved online.',
        busy: 'Saving your games online.',
        wait: 'Some work is not online yet. It is safe in this browser, and is tried again soon.',
      }[S.cloud] || 'Your games are saved online.',
    ),
    h(
      'div.acts',
      h(
        'button.btn',
        {
          type: 'button',
          onclick: e => {
            shut(e);
            change();
          },
        },
        'Change password',
      ),
      h(
        'button.btn',
        {
          type: 'button',
          onclick: e => {
            shut(e);
            signOut();
          },
        },
        'Sign out',
      ),
      h(
        'button.btn',
        {
          type: 'button',
          onclick: e => {
            shut(e);
            del();
          },
        },
        'Delete account',
      ),
    ),
  ]);
}
const shut = e => e.target.closest('dialog').querySelector('header .x').click();
async function signOut() {
  await sync();
  const l = (await web.list()).filter(p => p.owner === me.id),
    left = l.filter(waiting);
  if (
    left.length &&
    !(await sure(
      'Sign out anyway?',
      `${left.length === 1 ? `${left[0].name} is` : `${left.length} games are`} not online yet. The newest changes stay in this browser, and come back when you sign in here again.`,
      'Sign out',
    ))
  )
    return;
  await call('signout').catch(() => {});
  for (const p of l) if (!left.includes(p)) await web.remove(p.id); // they are safe online, and the next person here shouldn't see them
  await linkFrom(null).catch(() => {});
  if (l.some(p => p.id === S.id)) {
    S.doc = null;
    S.id = null;
  }
  pref.set('account', null);
  pref.set('guest', false);
  location.reload();
}
