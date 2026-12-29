// Blender for the web editor: runs one modelling script on a throwaway machine and sends back a .glb file.
// Each run gets a fresh machine without internet or secrets, so a script can only reach its own model.
// The first run makes the machine's disk (Blender and its libraries) and saves it. Later runs start from that copy.
import { Sandbox, Snapshot } from '@vercel/sandbox';
import run from './_run.js';

export const maxDuration = 120;
const CHECK = 'https://cknhpxaasursaavgwxnt.supabase.co/functions/v1/tachyon/make', // is this link real, and has it runs left today?
  VERSION = '5.2.6',
  REGION = 'lhr1',
  BIG = 4.2e6,
  cors = {
    'access-control-allow-origin': '*',
    'access-control-allow-methods': 'POST, OPTIONS',
    'access-control-allow-headers': 'content-type',
    'access-control-expose-headers': 'x-model',
    'access-control-max-age': '86400',
  },
  say = (error, status) => Response.json({ error }, { status, headers: cors }),
  LIBS =
    'libx11-6 libxrender1 libxxf86vm1 libxfixes3 libxi6 libxkbcommon0 libsm6 libice6 libgl1 libegl1 libgomp1';
let disk = null;
async function latest() {
  const { snapshots } = await Snapshot.list({ limit: 20 });
  return snapshots.filter(s => s.status === 'created').sort((a, b) => b.createdAt - a.createdAt)[0]?.id || null;
}
async function setUp() {
  const s = await Sandbox.create({ persistent: false, region: REGION, resources: { vcpus: 2 }, timeout: 110000 });
  const r = await s.runCommand({
    cmd: 'bash',
    args: [
      '-c',
      `set -e; sudo apt-get update -qq; sudo apt-get install -y -qq --no-install-recommends ${LIBS}; uv venv -q --python 3.13 /vercel/b; uv pip install -q --python /vercel/b/bin/python bpy==${VERSION}; /vercel/b/bin/python -c 'import bpy; bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.mesh.primitive_cube_add(); bpy.ops.export_scene.gltf(filepath="/tmp/a.glb")'; rm -rf ~/.cache /tmp/a.glb`,
    ],
    timeoutMs: 95000,
  });
  if (r.exitCode) {
    const e = await r.stderr();
    await s.stop().catch(() => {});
    throw new Error('Blender could not be set up: ' + e.slice(-300));
  }
  return (await s.snapshot({ expiration: 0 })).snapshotId;
}
const start = id =>
  Sandbox.create({
    source: { type: 'snapshot', snapshotId: id },
    persistent: false,
    networkPolicy: 'deny-all',
    region: REGION,
    resources: { vcpus: 2 },
    timeout: 100000,
  });

export const OPTIONS = () => new Response(null, { status: 204, headers: cors });
export async function POST(q) {
  let b;
  try {
    b = await q.json();
  } catch {
    return say('The body is not JSON', 400);
  }
  if (typeof b?.key !== 'string' || typeof b.code !== 'string' || !b.code.trim()) return say('This needs a key and a script', 400);
  if (b.code.length > 60000) return say('The script is too long. Stay under 60000 letters', 413);
  if (b.from !== undefined && typeof b.from !== 'string') return say('"from" has to be a model', 400);
  const ok = await fetch(CHECK, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ key: b.key }) }).catch(
    () => null,
  );
  if (!ok?.ok) return say((await ok?.json().catch(() => null))?.error || 'The link could not be checked. Try again', ok?.status || 502);
  let s = null;
  try {
    disk ||= (await latest()) || (await setUp());
    try {
      s = await start(disk);
    } catch (e) {
      if (![400, 404, 410].includes(e.response?.status)) throw e;
      disk = await setUp(); // the saved disk is gone
      s = await start(disk);
    }
    await s.writeFiles([
      { path: '/tmp/m/run.py', content: run },
      { path: '/tmp/m/job.json', content: JSON.stringify({ code: b.code }) },
      ...(b.from ? [{ path: '/tmp/m/from.glb', content: Buffer.from(b.from, 'base64') }] : []),
    ]);
    const r = await s.runCommand({ cmd: '/vercel/b/bin/python', args: ['/tmp/m/run.py', '/tmp/m'], timeoutMs: 75000 }),
      told = await s.readFileToBuffer({ path: '/tmp/m/result.json' });
    if (!told)
      return say(
        r.exitCode === 137 || r.exitCode === null
          ? 'Blender took too long or ran out of memory. Make the model simpler: fewer subdivisions, smaller pictures'
          : 'Blender stopped by itself. Make the script simpler',
        422,
      );
    const info = JSON.parse(told.toString());
    if (!info.ok) return say(info.error, 422);
    const glb = await s.readFileToBuffer({ path: '/tmp/m/out.glb' });
    if (glb.length > BIG)
      return say(`The model is ${(glb.length / 1e6).toFixed(1)} MB, and 4 MB is the most online. Use fewer triangles or smaller baked pictures`, 413);
    return new Response(glb, { headers: { ...cors, 'content-type': 'model/gltf-binary', 'x-model': encodeURIComponent(JSON.stringify(info)) } });
  } catch (e) {
    console.error(e);
    return e.response?.status === 402 || e.response?.status === 429
      ? say('The free Blender time for this month is used up, or it is very busy. Try again later, or use the desktop app', 429)
      : say('Blender could not start. Try again', 500);
  } finally {
    await s?.stop().catch(() => {});
  }
}
