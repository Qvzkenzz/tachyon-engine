// Builds the editor into site/. node editor/build.mjs [--dev]
import * as es from 'esbuild';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createHash } from 'crypto';
const E = path.dirname(fileURLToPath(import.meta.url)),
  R = path.dirname(E),
  S = R + '/site/',
  dev = process.argv.includes('--dev');
const engine = {
  name: 'engine',
  setup(b) {
    b.onResolve({ filter: /src\/(index|math)\.js$/ }, () => ({ path: './tachyon.min.js', external: true }));
  },
}; // the editor page shares the engine file with the rest of the site
const opt = {
    bundle: true,
    minify: !dev,
    target: 'es2022',
    charset: 'utf8',
    logLevel: 'warning',
    legalComments: 'none',
    define: { 'process.env.NODE_ENV': '"production"' },
  },
  made = [];
const go = async (entry, out, o = {}) => {
  if (!fs.existsSync(E + '/' + entry)) return;
  fs.mkdirSync(path.dirname(out[0] === '/' ? out : S + out), { recursive: true });
  const f = out[0] === '/' ? out : S + out;
  await es.build({ ...opt, entryPoints: [E + '/' + entry], outfile: f, ...o });
  made.push(`${path.basename(out)} ${(fs.statSync(f).size / 1024).toFixed(0)} KB`);
};
const copy = (from, to) => {
  if (fs.existsSync(from)) {
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.copyFileSync(from, to);
    made.push(path.basename(to));
  }
};
await go('play/play.js', 'play.js', { format: 'iife', logOverride: { 'empty-import-meta': 'silent' } });
await go('ui/main.js', 'editor.js', { format: 'esm', plugins: [engine] });
await go('cloud/supabase.js', E + '/cloud/dist/index.js', { format: 'esm', platform: 'neutral', target: 'es2022' }); // the online server, as one file to deploy
for (const f of ['editor.html', 'editor.css', 'play.html', 'editor.webmanifest', 'editor-font.woff2']) copy(`${E}/ui/${f}`, S + f);
for (const f of ['icon-192.png', 'icon-512.png']) copy(`${E}/ui/icons/${f}`, S + f);
if (fs.existsSync(E + '/ui/start')) for (const f of fs.readdirSync(E + '/ui/start')) copy(`${E}/ui/start/${f}`, `${S}start/${f}`);
fs.mkdirSync(S + 'api', { recursive: true });
fs.writeFileSync(
  S + 'api/_run.js',
  '// Made from editor/blender/run.py by editor/build.mjs\nexport default ' +
    JSON.stringify(fs.readFileSync(E + '/blender/run.py', 'utf8')) +
    ';\n',
);
copy(R + '/docs/third-party-editor.txt', S + 'editor-licences.txt');
const mark = createHash('sha256');
for (const f of ['editor.html', 'editor.css', 'editor.js', 'play.js', 'tachyon.min.js'])
  if (fs.existsSync(S + f)) mark.update(fs.readFileSync(S + f));
if (fs.existsSync(E + '/ui/sw.js')) {
  fs.writeFileSync(S + 'sw.js', fs.readFileSync(E + '/ui/sw.js', 'utf8').replace('__BUILD__', mark.digest('hex').slice(0, 10)));
  made.push('sw.js');
}
console.log(made.join(', '));
