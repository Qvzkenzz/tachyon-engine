// For AI apps that start a program instead of opening an address: passes messages between that app and Tachyon.
import { createInterface } from 'node:readline';
const url = process.env.TACHYON_URL || 'http://127.0.0.1:4747/mcp',
  token = process.env.TACHYON_TOKEN || '',
  V = 'io.modelcontextprotocol/protocolVersion',
  say = m => process.stdout.write(JSON.stringify(m) + '\n');
let open = 0,
  over = false;
const head = m => {
  const v = m.params?._meta?.[V];
  return v ? { 'mcp-protocol-version': v, 'mcp-method': m.method, ...(m.params?.name ? { 'mcp-name': m.params.name } : {}) } : {};
};
createInterface({ input: process.stdin })
  .on('line', async line => {
    if (!line.trim()) return;
    let m;
    try {
      m = JSON.parse(line);
    } catch {
      return say({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'That is not JSON' } });
    }
    open++;
    try {
      const r = await fetch(url, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            accept: 'application/json, text/event-stream',
            authorization: `Bearer ${token}`,
            ...head(m),
          },
          body: line,
        }),
        t = await r.text();
      if (t && m.id !== undefined) {
        const j = JSON.parse(t);
        if (j.jsonrpc || Array.isArray(j)) process.stdout.write(t + '\n');
        else say({ jsonrpc: '2.0', id: m.id, error: { code: -32000, message: j.error || `Tachyon answered ${r.status}` } });
      }
    } catch {
      if (m.id !== undefined)
        say({
          jsonrpc: '2.0',
          id: m.id,
          error: { code: -32000, message: 'Tachyon is not open. Start the Tachyon app and open a game, then try again.' },
        });
    }
    if (--open === 0 && over) process.exit(0);
  })
  .on('close', () => {
    over = true;
    if (!open) process.exit(0);
  });
