// The MCP server inside the desktop app. It only listens on this computer, and only answers with the right key.
import http from 'node:http';
import { timingSafeEqual } from 'node:crypto';
import { serve } from './mcp.js';
const same = (a, b) => {
  const x = Buffer.from(String(a)),
    y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
};
export function startServer({ port, token, run }) {
  const s = http.createServer(async (q, a) => {
    const end = (status, body, headers = {}) => {
        a.writeHead(status, { 'content-type': 'application/json', ...headers });
        a.end(body ? JSON.stringify(body) : '');
      },
      host = q.headers.host || '',
      from = q.headers.origin; // a web page must not be able to reach this, even by pretending to be this address
    if (!new RegExp(`^(127\\.0\\.0\\.1|localhost|\\[::1\\]):${port}$`).test(host)) return end(403, { error: 'Wrong host' });
    if (from !== undefined && !/^(https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?|vscode-webview:\/\/.+|null)$/.test(from))
      return end(403, { jsonrpc: '2.0', error: { code: -32600, message: 'Not from a web page' } });
    if (q.url.split('?')[0] !== '/mcp') return end(404, { error: 'The address is /mcp' });
    const key = /^Bearer (.+)$/i.exec(q.headers.authorization || '')?.[1];
    if (q.method !== 'OPTIONS' && !same(key || '', token))
      return end(401, { error: 'This needs the key from the editor: Connect an AI app' });
    try {
      let size = 0;
      const parts = [];
      const r = await serve(
        {
          method: q.method,
          header: n => q.headers[n],
          text: () =>
            new Promise((ok, no) => {
              q.on('data', c => {
                size += c.length;
                if (size > 5e6) {
                  no(new Error('Too big'));
                  q.destroy();
                } else parts.push(c);
              });
              q.on('end', () => ok(Buffer.concat(parts).toString('utf8')));
              q.on('error', no);
            }),
        },
        { call: run, note: 'The game is open in the Tachyon app on this computer. The user sees every change as you make it.' },
      );
      a.writeHead(r.status, r.headers);
      a.end(r.text);
    } catch (e) {
      if (!a.headersSent) end(500, { error: e.message });
    }
  });
  s.requestTimeout = 200000;
  s.headersTimeout = 20000;
  return new Promise((ok, no) => {
    s.once('error', no);
    s.listen(port, '127.0.0.1', () =>
      ok({
        port,
        close: () => {
          s.close();
          s.closeAllConnections?.();
        },
      }),
    );
  });
}
