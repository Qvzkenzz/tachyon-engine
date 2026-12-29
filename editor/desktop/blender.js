// Finds the Blender on this computer and runs one modelling script in it, without its window.
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url)),
  WIN = process.platform === 'win32';
const run = (file, args, o = {}) =>
  new Promise(ok =>
    execFile(file, args, { windowsHide: true, maxBuffer: 2e7, killSignal: 'SIGKILL', ...o }, (error, out, err) =>
      ok({ error, out: String(out), err: String(err) }),
    ),
  );
function places() {
  const sub = (d, f) => {
    try {
      return fs
        .readdirSync(d)
        .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }))
        .map(n => path.join(d, n, f));
    } catch {
      return [];
    }
  };
  if (WIN)
    return [
      process.env.ProgramFiles,
      process.env['ProgramFiles(x86)'],
      process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Programs'),
    ]
      .filter(Boolean)
      .flatMap(p => [
        ...sub(path.join(p, 'Blender Foundation'), 'blender.exe'),
        path.join(p, 'Steam/steamapps/common/Blender/blender.exe'),
      ]);
  if (process.platform === 'darwin')
    return ['/Applications', path.join(os.homedir(), 'Applications')].map(p => p + '/Blender.app/Contents/MacOS/Blender');
  return [...(process.env.PATH || '').split(':').map(p => path.join(p, 'blender')), '/snap/bin/blender', ...sub('/opt', 'blender')];
}
const known = new Map();
async function version(p) {
  if (!known.has(p)) known.set(p, /Blender (\d+)\.(\d+)(\.\d+)?/.exec((await run(p, ['--version'], { timeout: 30000 })).out));
  return known.get(p);
}
export async function findBlender(mine) {
  if (mine?.endsWith('.app')) mine = path.join(mine, 'Contents/MacOS/Blender');
  let why = '';
  for (const p of [mine, ...places()]) {
    if (!p || !fs.existsSync(p)) continue;
    const v = await version(p);
    if (!v) {
      if (p === mine) why = 'That file is not Blender.';
      known.delete(p);
      continue;
    }
    if (+v[1] > 4 || (+v[1] === 4 && +v[2] >= 2)) return { path: p, version: `${v[1]}.${v[2]}` };
    why = `Blender ${v[1]}.${v[2]} is on this computer, and 4.2 or newer is needed. It is free, from blender.org.`;
  }
  return { why };
}
let line = Promise.resolve(); // one at a time
export const runBlender = (...a) =>
  (line = line.then(
    () => one(...a),
    () => one(...a),
  ));
async function one(file, code, from) {
  if (code.length > 200000) throw new Error('The script is too long');
  const dir = await fsp.mkdtemp(path.join(os.tmpdir(), 'tachyon-blender-'));
  try {
    await fsp.writeFile(path.join(dir, 'job.json'), JSON.stringify({ code }));
    if (from) await fsp.writeFile(path.join(dir, 'from.glb'), Buffer.from(from));
    const r = await run(
        file,
        ['--background', '--factory-startup', '--disable-autoexec', '--offline-mode', '--python', path.join(HERE, 'run.py'), '--', dir],
        { cwd: dir, timeout: 120000 },
      ),
      told = await fsp.readFile(path.join(dir, 'result.json'), 'utf8').catch(() => null);
    if (!told) {
      console.error(r.err.slice(-2000));
      throw new Error(
        r.error?.killed ? 'Blender took too long. Make the model simpler' : 'Blender stopped by itself. Make the script simpler',
      );
    }
    const info = JSON.parse(told);
    return { info, glb: info.ok ? new Uint8Array(await fsp.readFile(path.join(dir, 'out.glb'))) : null };
  } finally {
    await fsp.rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}
