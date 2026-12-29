// npm run dev: builds the editor, serves the site, and builds again when something in editor/ changes
import http from 'http';
import fs from 'fs';
import path from 'path';
import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url';
const E = path.dirname(fileURLToPath(import.meta.url)),
  S = path.join(E, '../site'),
  T = {
    '.js': 'text/javascript',
    '.html': 'text/html',
    '.css': 'text/css',
    '.json': 'application/json',
    '.woff2': 'font/woff2',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.webmanifest': 'application/manifest+json',
  };
export const serve = (port = 4173) =>
  new Promise(ok => {
    const s = http
      .createServer((q, a) => {
        let f = path.join(S, decodeURIComponent(q.url.split('?')[0]));
        if (f !== S && !f.startsWith(S + path.sep)) {
          a.statusCode = 404;
          return a.end('no');
        }
        if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
        fs.readFile(f, (e, b) => {
          if (e) {
            a.statusCode = 404;
            return a.end('no');
          }
          a.setHeader('content-type', T[path.extname(f)] || 'application/octet-stream');
          a.setHeader('cache-control', 'no-store');
          a.end(b);
        });
      })
      .listen(port, '127.0.0.1', () => ok(s));
  });
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const build = () => spawnSync(process.execPath, [E + '/build.mjs', '--dev'], { stdio: 'inherit' });
  build();
  await serve();
  console.log('\nhttp://localhost:4173/editor.html');
  let t = 0;
  fs.watch(E, { recursive: true }, (_, f) => {
    if (!f || /(^|[\\/])dist[\\/]/.test(f)) return;
    clearTimeout(t);
    t = setTimeout(build, 150);
  });
}
