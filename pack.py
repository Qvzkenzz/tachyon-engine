# Puts the site and the download together from the same files.  python3 pack.py
import json, os, re, shutil, subprocess, sys, zipfile
import markdown
strip = lambda t: re.sub(r'<meta name="description"[^>]*>\n', '', t)
R = os.path.dirname(os.path.abspath(__file__)); S = R + '/site/'; P = R + '/tachyon/'
rd = lambda p: open(p, encoding='utf8').read()
def wr(p, t): os.makedirs(os.path.dirname(p), exist_ok=True); open(p, 'w', encoding='utf8').write(t)

for f in ['tachyon.js', 'tachyon.min.js', 'tachyon-mesh.js', 'tachyon-three.js', 'rapier3d.js', 'rapier2d.js']: shutil.copy(f'{R}/dist/{f}', S + f)

guide = rd(R + '/docs/guide.md'); body = guide.split('\n', 1)[1]
html = markdown.markdown(body, extensions=['tables', 'fenced_code'])
page = rd(S + 'page.html').replace('<!--DOCS-->', html).replace('/*LINES*/', str(round(len(rd(S + 'game.js')) / 1024)))
speed = R + '/speed.json'; page = page.replace('/*SPEED*/null', rd(speed) if os.path.exists(speed) else 'null'); wr(S + 'index.html', page)

# ---------- the download ----------
shutil.rmtree(P, ignore_errors=True); T = {}
starter = '''<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>My first scene</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
</head>
<body>
<script type="module">
import { create } from './tachyon.js';

const app = await create({ sky: 'morning' });
app.ground({ size: 600, color: '#9cbf73', rough: 1 });

const box = app.box({ at: [0, 1, 0], size: 1.6, round: 0.1, color: '#ff5a36' });
box.on('tap', () => {
  app.tween(box, { y: 3 }, { time: 0.35, yoyo: true });
  app.burst('stars', box);
  app.sfx('boing');
});

app.camera.orbit([0, 1, 0], { distance: 9, tilt: 0.35, yaw: 0.5 });
app.update(dt => { box.turnY += dt; });
</script>
</body>
</html>
'''
T['index.html'] = starter
T['README.md'] = '''# Tachyon 2.0

A 2D and 3D engine for the web. Write plain JavaScript and the graphics chip does the heavy work.

## Start

1. Open this folder in a terminal and run `npx serve`.
2. Open the address it prints. You should see a box you can tap.
3. Change `index.html` and refresh.

Double-clicking `index.html` won't work, because browsers only load modules from a web server.

## What's here

| File | What it is |
|---|---|
| `tachyon.js` | The engine, readable, about 220 KB zipped |
| `tachyon.min.js` | The same engine, smaller. Use this one when you publish |
| `tachyon-mesh.js` | Makes simpler versions of models. Loaded only when a model needs it |
| `tachyon-three.js` | Runs a Three.js project on Tachyon by changing one line. Needs `tachyon.js` next to it |
| `rapier3d.js`, `rapier2d.js` | Physics. Loaded only when you turn physics on, so keep them next to the engine |
| `tachyon.d.ts` | Types, so your code editor can suggest and check things |
| `GUIDE.md` | How everything works |
| `AGENTS.md`, `CLAUDE.md`, `llms.txt` | Rules that make AI agents build with Tachyon. Keep them in your project folder |
| `check.html` | Tests a phone, tablet or computer in about a minute |
| `examples/` | One short page for each idea |
| `game/` | Sky Marble, a finished game |
| `editor/` | The visual editor |

## With a bundler

Copy the folder into your project and import it: `import { create } from './tachyon/tachyon.js'`. Keep the other `.js` files next to it, or tell physics where its file is: `create({ physics: { url: '/files/rapier3d.js' } })`.

## Which browsers

WebGPU or WebGL 2, whichever suits the device: iPhones and iPads start with WebGL 2. Tested in Chrome 159 (both), Firefox 155 and WebKit 26.6, the engine inside Safari, on a computer without a graphics card. It has not been tried on a real phone or iPad yet. `check.html` does that for you.

## Licence

MIT. See `LICENSE`. The physics, mesh and sharpening parts have their own licences in `THIRD-PARTY.txt`.
'''
T['LICENSE'] = rd(R + '/LICENSE')
T['THIRD-PARTY.txt'] = rd(R + '/docs/third-party.txt'); T['GUIDE.md'] = guide; T['tachyon.d.ts'] = rd(R + '/types/tachyon.d.ts'); T['AGENTS.md'] = rd(R + '/docs/agents.md'); T['CLAUDE.md'] = 'Read AGENTS.md before writing any code in this project. It says how to use Tachyon, the engine this project is built on.\n\n@AGENTS.md\n'; T['llms.txt'] = rd(R + '/docs/llms.txt'); T['check.html'] = strip(rd(S + 'check.html'))
T['package.json'] = json.dumps({'name': 'tachyon-web', 'version': '2.0.0', 'description': 'A 2D and 3D engine for the web', 'type': 'module', 'main': 'tachyon.js', 'module': 'tachyon.js', 'types': 'tachyon.d.ts', 'exports': {'.': {'types': './tachyon.d.ts', 'default': './tachyon.js'}, './min': {'types': './tachyon.d.ts', 'default': './tachyon.min.js'}, './three': {'default': './tachyon-three.js'}}, 'license': 'MIT', 'sideEffects': False}, indent=2) + '\n'
ex = json.loads(subprocess.run(['node', '--input-type=module', '-e', f"import {{examples}} from '{S}examples.js';console.log(JSON.stringify(examples))"], capture_output=True, text=True, check=True).stdout)
for e in ex: T[f"examples/{e['id']}.html"] = f'''<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>{e['name']}</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
</head>
<body>
<script type="module">
// {e['about']}
{e['code'].replace("from 'tachyon'", "from '../tachyon.js'").replace("from 'tachyon-three'", "from '../tachyon-three.js'").replace("from 'three'", "from 'https://cdn.jsdelivr.net/npm/three@0.188.0/build/three.module.js'")}</script>
</body>
</html>
'''
T['game/index.html'] = strip(rd(S + 'game.html')); T['game/game.js'] = rd(S + 'game.js').replace("'./tachyon.min.js'", "'../tachyon.min.js'")
T['editor/index.html'] = strip(rd(S + 'editor.html')); T['editor/editor.js'] = rd(S + 'editor.js').replace("from './tachyon.min.js'", "from '../tachyon.min.js'")
F = {f: f for f in ['tachyon.js', 'tachyon.min.js', 'tachyon-mesh.js', 'tachyon-three.js', 'rapier3d.js', 'rapier2d.js']}
for k, v in T.items(): wr(P + k, v)
for k in F: shutil.copy(S + k, P + k)
wr(S + 'pack.json', json.dumps({'text': T, 'files': F}))
os.makedirs(R + '/pkg', exist_ok=True); z = R + '/pkg/tachyon-2.0.zip'
with zipfile.ZipFile(z, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as o:
    for d, _, fs in os.walk(P):
        for f in sorted(fs): p = os.path.join(d, f); o.write(p, os.path.relpath(p, R))
print('zip', os.path.getsize(z) // 1024, 'KB', len(T) + len(F), 'files; page', len(page) // 1024, 'KB')
