// The desktop app: a window with the editor in it, games kept in ordinary folders, and a small server on this computer
// so AI apps can edit the open game.
import { app, BrowserWindow, protocol, net, ipcMain, dialog, shell, Menu, safeStorage } from 'electron';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { startServer } from './server.js';
import { findBlender, runBlender } from './blender.js';

const HERE = path.dirname(fileURLToPath(import.meta.url)),
  SITE = path.join(HERE, 'site'),
  MAC = process.platform === 'darwin',
  TYPES = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css',
    '.json': 'application/json',
    '.woff2': 'font/woff2',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.webmanifest': 'application/manifest+json',
  };
if (!app.requestSingleInstanceLock()) app.quit();
protocol.registerSchemesAsPrivileged([
  { scheme: 'tachyon', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, codeCache: true } },
]);
app.commandLine.appendSwitch('enable-unsafe-webgpu');
if (process.platform === 'linux') app.commandLine.appendSwitch('enable-features', 'Vulkan');
app.setName('Tachyon');

// ---------- what the app remembers: recent games and choices ----------
const DATA = () => path.join(app.getPath('userData'), 'app.json');
let mem = null;
const memory = () =>
  (mem ||= (() => {
    try {
      return JSON.parse(fs.readFileSync(DATA(), 'utf8'));
    } catch {
      return { games: {} };
    }
  })());
let saving = 0;
const remember = () => {
    clearTimeout(saving);
    saving = setTimeout(forgetNothing, 200);
  },
  forgetNothing = () => {
    try {
      fs.mkdirSync(path.dirname(DATA()), { recursive: true });
      const t = JSON.stringify(memory());
      fs.writeFileSync(DATA() + '.new', t);
      try {
        fs.renameSync(DATA() + '.new', DATA());
      } catch {
        fs.writeFileSync(DATA(), t);
      }
    } catch (e) {
      console.error(e.message);
    }
  };

// ---------- games are folders ----------
const known = id => {
    if (typeof id !== 'string' || !memory().games[id]) throw new Error('That folder is not one of your games');
    return id;
  },
  inside = (id, p) => {
    if (typeof p !== 'string' || !p || p.includes('\0')) throw new Error('That is not a file name');
    const f = path.resolve(known(id), p);
    if (f !== id && !f.startsWith(id + path.sep)) throw new Error('That file is outside the game');
    return f;
  };
const TEXT = /^(project\.json|materials\.json|animations\.json|(scenes|prefabs)\/[^/]+\.json|scripts\/[^/]+\.js)$/,
  wrote = new Map();
let watching = null,
  watched = null;
async function readAll(id) {
  const out = [];
  const one = async p => {
    try {
      out.push([p, await fsp.readFile(path.join(id, p), 'utf8')]);
    } catch (e) {
      if (e.code !== 'ENOENT') throw e;
    }
  };
  for (const p of ['project.json', 'materials.json', 'animations.json']) await one(p);
  for (const d of ['scenes', 'prefabs', 'scripts']) {
    let l = [];
    try {
      l = await fsp.readdir(path.join(id, d));
    } catch {
      /* none yet */
    }
    for (const f of l.sort()) if (TEXT.test(`${d}/${f}`)) await one(`${d}/${f}`);
  }
  return out;
}
const swap = async (from, to, data) => {
  // OneDrive and virus scanners sometimes hold a file for a moment
  for (let i = 0; ; i++)
    try {
      return await fsp.rename(from, to);
    } catch (e) {
      if (!['EPERM', 'EBUSY', 'EACCES'].includes(e.code)) throw e;
      if (i < 8) {
        await new Promise(r => setTimeout(r, 25 * 2 ** i));
        continue;
      }
      await fsp.writeFile(to, data);
      await fsp.rm(from, { force: true });
      return;
    }
};
const put = async (id, p, data) => {
    const f = inside(id, p);
    wrote.set(f, typeof data === 'string' ? data : '#' + data.length);
    await fsp.mkdir(path.dirname(f), { recursive: true });
    await fsp.writeFile(f + '.part', data);
    await swap(f + '.part', f, data);
  },
  drop = async (id, p) => {
    const f = inside(id, p);
    wrote.set(f, null);
    await fsp.rm(f, { force: true });
  };
function watch(id) {
  // hear about changes made by other programs: a code editor, an AI, Git
  watching?.close();
  watching = null;
  watched = id;
  const due = new Set();
  let t = 0;
  const tell = async () => {
    const list = [],
      files = [];
    for (const p of due) {
      const f = path.join(id, p);
      if (p.startsWith('files/')) {
        let n = null;
        try {
          n = (await fsp.stat(f)).size;
        } catch {
          /* gone */
        }
        if (wrote.get(f) !== (n === null ? null : '#' + n)) files.push([p.slice(6), n !== null]);
        continue;
      }
      let text = null;
      try {
        text = await fsp.readFile(f, 'utf8');
      } catch {
        /* gone */
      }
      if (wrote.has(f) && wrote.get(f) === text) continue;
      wrote.set(f, text);
      list.push([p, text]);
    }
    due.clear();
    if (list.length || files.length) win?.webContents.send('changed', { id, list, files });
  };
  try {
    watching = fs.watch(id, { recursive: true }, (_, name) => {
      if (!name) return;
      const p = String(name).split(path.sep).join('/');
      if ((!TEXT.test(p) && !/^files\/[^/]+$/.test(p)) || p.endsWith('.part')) return;
      due.add(p);
      clearTimeout(t);
      t = setTimeout(tell, 160);
    });
    watching.on('error', () => {});
  } catch {
    /* this disk can't be watched */
  }
}
const library = () => path.join(app.getPath('documents'), 'Tachyon'),
  clean = n =>
    String(n)
      .replace(/[<>:"/\\|?*\x00-\x1f]/g, ' ')
      .replace(/\s+/g, ' ')
      .replace(/[. ]+$/, '')
      .trim()
      .slice(0, 60) || 'Game';
const jobs = {
  list: async () => {
    const out = [];
    for (const [id, g] of Object.entries(memory().games)) {
      if (!fs.existsSync(path.join(id, 'project.json'))) continue;
      out.push({ id, name: g.name || path.basename(id), updated: g.updated || 0, pic: g.pic, folder: id.replace(os.homedir(), '~') });
    }
    return out;
  },
  async load(id) {
    known(id);
    const list = await readAll(id);
    for (const [p, t] of list) wrote.set(path.join(id, p), t);
    watch(id);
    return { list, link: memory().games[id].link || null };
  },
  async save(id, list, more) {
    known(id);
    if (watched !== id) watch(id);
    for (const [p, t] of list) {
      if (!TEXT.test(p)) throw new Error(`${p} is not part of a game`);
      if (t === null) await drop(id, p);
      else await put(id, p, t);
    }
    const g = memory().games[id];
    Object.assign(g, more);
    if (list.length) g.updated = Date.now();
    remember();
  },
  async blob(id, name) {
    try {
      return await fsp.readFile(inside(id, 'files/' + name));
    } catch (e) {
      if (e.code === 'ENOENT') return null;
      throw e;
    }
  },
  putBlob: (id, name, data) => put(id, 'files/' + name, Buffer.from(data)),
  dropBlob: (id, name) => drop(id, 'files/' + name),
  async fresh(name, agents) {
    let n = clean(name),
      i = 2;
    await fsp.mkdir(library(), { recursive: true });
    while (fs.existsSync(path.join(library(), n))) n = `${clean(name)} ${i++}`;
    const id = path.join(library(), n);
    await fsp.mkdir(id);
    if (agents) await fsp.writeFile(path.join(id, 'AGENTS.md'), agents);
    memory().games[id] = { name, updated: Date.now() };
    remember();
    return id;
  },
  async pickFolder() {
    const r = await dialog.showOpenDialog(win, {
      title: 'Open a Tachyon game',
      defaultPath: fs.existsSync(library()) ? library() : undefined,
      properties: ['openDirectory'],
    });
    return r.canceled ? null : adopt(r.filePaths[0]);
  },
  forget(id) {
    delete memory().games[id];
    remember();
  },
  show(id) {
    shell.openPath(known(id));
  },
  async saveAs(name, data) {
    const r = await dialog.showSaveDialog(win, { defaultPath: path.join(app.getPath('downloads'), clean(name)) });
    if (r.canceled) return false;
    await fsp.writeFile(r.filePath, Buffer.from(data));
    return true;
  },
  // keys for AIs are locked with the computer's own safe
  key(what, v) {
    const f = path.join(app.getPath('userData'), 'key');
    if (what === 'set') {
      if (!v) {
        fs.rmSync(f, { force: true });
        return '';
      }
      if (!safeStorage.isEncryptionAvailable()) {
        loose = v;
        return v;
      }
      fs.writeFileSync(f, safeStorage.encryptString(String(v)));
      return v;
    }
    if (loose) return loose;
    try {
      return safeStorage.decryptString(fs.readFileSync(f));
    } catch {
      return '';
    }
  },
  host(origin) {
    const u = new URL(origin);
    memory().host = u.origin;
    remember();
  },
  async ask(url, o = {}) {
    const u = new URL(url),
      ok =
        ['https://api.anthropic.com', 'https://api.openai.com', 'https://generativelanguage.googleapis.com', memory().host].includes(
          u.origin,
        ) || /^(localhost|127\.0\.0\.1)$/.test(u.hostname);
    if (!ok || !/^https?:$/.test(u.protocol)) throw new Error('That address has not been set up');
    const r = await net.fetch(url, { method: o.method || 'GET', headers: o.headers, body: o.body });
    return { ok: r.ok, status: r.status, text: await r.text() };
  },
  async server(on) {
    if (on !== undefined) {
      memory().server = !!on;
      remember();
      if (on) await serverOn();
      else serverOff();
    }
    const s = memory(),
      url = `http://127.0.0.1:${server?.port || s.port || 4747}/mcp`;
    return {
      on: !!server,
      url,
      token: s.token,
      command: process.execPath,
      args: [path.join(HERE, 'bridge.js')],
      env: { ELECTRON_RUN_AS_NODE: '1', TACHYON_URL: url, TACHYON_TOKEN: s.token },
    };
  },
  // Blender without its window. Nothing given: is it here, and is it switched on?
  async blender(o) {
    const m = memory();
    if (o?.pick) {
      const r = await dialog.showOpenDialog(win, { title: 'Where is Blender?', properties: ['openFile'] });
      if (!r.canceled) {
        m.blender = r.filePaths[0];
        remember();
      }
    }
    if (o?.on !== undefined) {
      m.blenderOn = !!o.on;
      remember();
    }
    const b = await findBlender(m.blender);
    if (!o?.code) return { on: !!m.blenderOn, found: !!b.path, version: b.version, why: b.why };
    if (!m.blenderOn || !b.path) throw new Error('Blender is switched off');
    return runBlender(b.path, String(o.code), o.from);
  },
  opening: () => {
    const o = opening;
    opening = null;
    return o;
  },
};
let loose = '',
  opening = null;
const adopt = p => {
  p = path.resolve(p);
  if (!fs.existsSync(path.join(p, 'project.json'))) {
    dialog.showMessageBox(win, {
      message: 'There is no Tachyon game in that folder',
      detail: 'A game folder has a file called project.json in it.',
    });
    return null;
  }
  memory().games[p] ||= { updated: Date.now() };
  try {
    memory().games[p].name = JSON.parse(fs.readFileSync(path.join(p, 'project.json'), 'utf8')).name;
  } catch {
    /* the editor says what is wrong with it */
  }
  remember();
  return p;
};
ipcMain.handle('job', async (e, name, ...a) => {
  if (e.senderFrame !== win?.webContents.mainFrame || !e.senderFrame.url.startsWith('tachyon://app/')) throw new Error('Not allowed');
  if (!Object.hasOwn(jobs, name)) throw new Error(`No job ${name}`);
  return jobs[name](...a);
});

// ---------- the server for AI apps ----------
let server = null,
  calls = new Map(),
  count = 0;
const run = (name, args) =>
  new Promise(ok => {
    if (!win) return ok({ text: 'The editor is closed. Open Tachyon first.', bad: true });
    const n = ++count,
      t = setTimeout(() => {
        calls.delete(n);
        ok({ text: 'The editor did not answer in time.', bad: true });
      }, 170000);
    calls.set(n, r => {
      clearTimeout(t);
      ok(r);
    });
    win.webContents.send('tool', { n, name, args });
  });
ipcMain.on('tool-done', (e, { n, result }) => {
  const f = calls.get(n);
  calls.delete(n);
  f?.(result);
});
async function serverOn() {
  if (server) return;
  const s = memory();
  s.token ||= [...crypto.getRandomValues(new Uint8Array(24))].map(b => b.toString(16).padStart(2, '0')).join('');
  for (let p = s.port || 4747, i = 0; i < 12; i++, p++)
    try {
      server = await startServer({ port: p, token: s.token, run });
      s.port = p;
      break;
    } catch (e) {
      if (e.code !== 'EADDRINUSE') {
        console.error(e.message);
        break;
      }
    }
  remember();
}
const serverOff = () => {
  server?.close();
  server = null;
};

// ---------- the window ----------
let win = null;
function open() {
  const b = memory().window || { width: 1440, height: 900 };
  win = new BrowserWindow({
    ...b,
    minWidth: 700,
    minHeight: 480,
    show: false,
    backgroundColor: '#000000',
    title: 'Tachyon',
    autoHideMenuBar: true,
    ...(process.platform === 'linux' ? { icon: path.join(SITE, 'icon-512.png') } : {}),
    ...(MAC
      ? { titleBarStyle: 'hiddenInset', trafficLightPosition: { x: 15, y: 15 } }
      : process.platform === 'win32'
        ? { titleBarStyle: 'hidden', titleBarOverlay: { color: '#000000', symbolColor: '#ffffff', height: 45 } }
        : {}),
    webPreferences: {
      preload: path.join(HERE, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      additionalArguments: ['--tachyon=' + app.getVersion()],
      spellcheck: false,
      backgroundThrottling: false,
    },
  });
  if (b.big) win.maximize();
  win.once('ready-to-show', () => win.show());
  win.on('close', () => {
    memory().window = { ...win.getNormalBounds(), big: win.isMaximized() };
    forgetNothing();
  });
  win.on('closed', () => {
    win = null;
    watching?.close();
    watching = watched = null;
  });
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith('tachyon://app/')) {
      e.preventDefault();
      if (/^https:\/\//.test(url)) shell.openExternal(url);
    }
  });
  win.webContents.session.setPermissionRequestHandler((w, what, ok) =>
    ok(['pointerLock', 'fullscreen', 'clipboard-sanitized-write', 'keyboardLock'].includes(what)),
  );
  win.loadURL('tachyon://app/editor.html');
}
ipcMain.on('look', (e, white) => {
  if (process.platform === 'win32')
    try {
      win?.setTitleBarOverlay({ color: white ? '#ffffff' : '#000000', symbolColor: white ? '#000000' : '#ffffff', height: 45 });
    } catch {
      /* older Windows */
    }
});
const menu = () =>
  Menu.buildFromTemplate([
    ...(MAC ? [{ role: 'appMenu' }] : []),
    {
      label: 'File',
      submenu: [
        { label: 'All games', accelerator: 'CmdOrCtrl+O', click: () => win?.webContents.send('menu', 'hub') },
        { label: 'Export', click: () => win?.webContents.send('menu', 'export') },
        { type: 'separator' },
        MAC ? { role: 'close' } : { role: 'quit' },
      ],
    },
    { label: 'Edit', submenu: [{ role: 'cut' }, { role: 'copy' }, { role: 'paste' }] },
    {
      label: 'View',
      submenu: [
        { role: 'togglefullscreen' },
        { role: 'toggleDevTools' },
        { label: 'Reload', accelerator: 'CmdOrCtrl+Shift+R', click: () => win?.webContents.reload() },
      ],
    },
    { role: 'windowMenu' },
  ]);
const given = argv =>
  argv
    .slice(1)
    .filter(a => !a.startsWith('-') && a !== '.')
    .map(a => path.resolve(a))
    .find(a => {
      try {
        return fs.statSync(a).isDirectory() && fs.existsSync(path.join(a, 'project.json'));
      } catch {
        return false;
      }
    });
app.on('second-instance', (e, argv) => {
  if (!win) open();
  else {
    if (win.isMinimized()) win.restore();
    win.focus();
  }
  const g = given(argv);
  if (g) {
    adopt(g);
    win.webContents.send('menu', 'open', g);
  }
});
app.on('open-file', (e, p) => {
  e.preventDefault();
  if (fs.existsSync(path.join(p, 'project.json'))) {
    opening = p;
    if (win) win.webContents.send('menu', 'open', adopt(p));
  }
});
app.whenReady().then(async () => {
  protocol.handle('tachyon', async q => {
    const u = new URL(q.url),
      f = path.normalize(path.join(SITE, decodeURIComponent(u.pathname)));
    if (u.host !== 'app' || !f.startsWith(SITE + path.sep)) return new Response('no', { status: 404 });
    try {
      const r = await net.fetch(pathToFileURL(f).href);
      return new Response(r.body, {
        headers: {
          'content-type': TYPES[path.extname(f)] || 'application/octet-stream',
          'cache-control': 'no-cache',
          'access-control-allow-origin': '*',
        },
      });
    } catch {
      return new Response('no', { status: 404 });
    }
  });
  Menu.setApplicationMenu(menu());
  if (MAC && app.isPackaged && !app.isInApplicationsFolder() && !memory().stay) {
    const { response } = await dialog.showMessageBox({
      message: 'Move Tachyon to Applications?',
      detail: 'It works best from there: AI apps can always find it.',
      buttons: ['Move', 'Not now'],
      defaultId: 0,
      cancelId: 1,
    });
    if (response === 0) {
      try {
        if (app.moveToApplicationsFolder()) return;
      } catch (e) {
        console.error(e.message);
      }
    } else {
      memory().stay = true;
      remember();
    }
  }
  const g = given(process.argv);
  if (g) {
    memory();
    opening = adopt(g);
  }
  if (memory().server !== false) await serverOn();
  open();
  app.on('activate', () => {
    if (!win) open();
  });
});
app.on('window-all-closed', () => {
  if (!MAC) app.quit();
});
app.on('before-quit', () => {
  serverOff();
  forgetNothing();
});
