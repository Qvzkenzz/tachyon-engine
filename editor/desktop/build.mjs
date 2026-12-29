// Fills editor/desktop/dist/app with everything the desktop app is made of.
// Try it:            npx electron@45 editor/desktop/dist/app
// Make installers:   npm run desktop        (for the computer you are on)
// GitHub does the same for Windows, Mac and Linux: see .github/workflows/desktop.yml
import * as es from 'esbuild';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const D = path.dirname(fileURLToPath(import.meta.url)),
  R = path.join(D, '../..'),
  A = path.join(D, 'dist/app');
fs.rmSync(A, { recursive: true, force: true });
fs.mkdirSync(A + '/site/start', { recursive: true });
for (const f of ['main.js', 'server.js', 'bridge.js', 'blender.js', 'preload.cjs', 'package.json'])
  fs.copyFileSync(`${D}/${f}`, `${A}/${f}`);
fs.copyFileSync(R + '/editor/blender/run.py', A + '/run.py');
await es.build({
  entryPoints: [R + '/editor/core/mcp.js'],
  bundle: true,
  format: 'esm',
  platform: 'node',
  target: 'node22',
  minify: true,
  outfile: A + '/mcp.js',
  logLevel: 'warning',
});
for (const f of [
  'editor.html',
  'editor.css',
  'editor.js',
  'tachyon.min.js',
  'play.html',
  'play.js',
  'rapier3d.js',
  'tachyon-mesh.js',
  'editor-font.woff2',
  'icon-192.png',
  'icon-512.png',
  'editor.webmanifest',
  'cloud.json',
])
  if (fs.existsSync(`${R}/site/${f}`)) fs.copyFileSync(`${R}/site/${f}`, `${A}/site/${f}`);
for (const f of fs.readdirSync(R + '/site/start')) fs.copyFileSync(`${R}/site/start/${f}`, `${A}/site/start/${f}`);
fs.writeFileSync(
  A + '/third-party.txt',
  ['third-party.txt', 'third-party-editor.txt'].map(f => fs.readFileSync(`${R}/docs/${f}`, 'utf8')).join('\n\n'),
);
console.log('app folder ready: editor/desktop/dist/app');
