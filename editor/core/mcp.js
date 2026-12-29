// Speaks MCP, the language AI apps use to reach tools. The current revision has no hello: every request stands alone.
// The ones before it start with "initialize". Both are answered here, by the desktop app and by the online server.
import { forMcp, START } from './tools.js';

export const NOW = '2026-07-28',
  BEFORE = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'],
  INFO = { name: 'tachyon', title: 'Tachyon editor', version: '2.1.0' };
const V = 'io.modelcontextprotocol/protocolVersion',
  ok = (id, result) => ({ status: 200, body: { jsonrpc: '2.0', id, result } }),
  no = (id, code, message, status = 200, data) => ({
    status,
    body: { jsonrpc: '2.0', id: id ?? null, error: { code, message, ...(data ? { data } : {}) } },
  });
const plain = h => {
  const m = /^=\?base64\?(.*)\?=$/.exec(h || '');
  if (!m) return h;
  try {
    return new TextDecoder().decode(Uint8Array.from(atob(m[1]), c => c.charCodeAt(0)));
  } catch {
    return null;
  }
};

// one message -> { status, body }. `call(name, args)` runs a tool and gives { text, images: [base64], bad }
export async function answer(m, { call, header, note = '', off = [] }) {
  if (Array.isArray(m)) {
    const out = [];
    for (const q of m) {
      const r = await answer(q, { call, header, note, off });
      if (r.body) out.push(r.body);
    }
    return out.length ? { status: 200, body: out } : { status: 202, body: null };
  }
  if (!m || typeof m !== 'object' || m.jsonrpc !== '2.0' || typeof m.method !== 'string')
    return no(m?.id, -32600, 'This is not a JSON-RPC request', 400);
  if (m.id === undefined || m.id === null) return { status: 202, body: null };
  const P = m.params || {},
    want = P._meta?.[V],
    id = m.id;
  const run = async () => {
      const r = await call(String(P.name || ''), P.arguments || {});
      return {
        content: [{ type: 'text', text: r.text }, ...(r.images || []).map(data => ({ type: 'image', data, mimeType: 'image/jpeg' }))],
        ...(r.bad ? { isError: true } : {}),
      };
    },
    guide = START + (note ? '\n\n' + note : '');
  if (want !== undefined || header?.('mcp-method')) {
    // the current way
    if (want === undefined) return no(id, -32602, `The request needs _meta["${V}"]`, 400);
    if (header) {
      const bad = (h, a, b) =>
          a === b
            ? null
            : no(
                id,
                -32020,
                a === null || a === undefined
                  ? `Header mismatch: ${h} is missing`
                  : `Header mismatch: ${h} header value '${a}' does not match body value '${b}'`,
                400,
              ),
        e =
          bad('MCP-Protocol-Version', header('mcp-protocol-version'), want) ||
          bad('Mcp-Method', header('mcp-method'), m.method) ||
          (m.method === 'tools/call' ? bad('Mcp-Name', plain(header('mcp-name')), P.name) : null);
      if (e) return e;
    }
    if (want !== NOW) return no(id, -32022, 'Unsupported protocol version', 400, { supported: [NOW, ...BEFORE], requested: want });
    const full = r => ok(id, { resultType: 'complete', ...r, _meta: { 'io.modelcontextprotocol/serverInfo': INFO } }),
      keep = { ttlMs: 3600000, cacheScope: 'public' };
    if (m.method === 'server/discover')
      return full({ supportedVersions: [NOW, ...BEFORE], capabilities: { tools: {} }, instructions: guide, ...keep });
    if (m.method === 'tools/list') return full({ tools: forMcp(off), ...keep });
    if (m.method === 'tools/call') return full(await run());
    return no(id, -32601, `Method not found: ${m.method}`, 404);
  }
  switch (m.method) {
    case 'initialize':
      return ok(id, {
        protocolVersion: BEFORE.includes(P.protocolVersion) ? P.protocolVersion : BEFORE[0],
        capabilities: { tools: {} },
        serverInfo: INFO,
        instructions: guide,
      });
    case 'ping':
    case 'logging/setLevel':
      return ok(id, {});
    case 'tools/list':
      return ok(id, { tools: forMcp(off) });
    case 'tools/call':
      return ok(id, await run());
    case 'resources/list':
      return ok(id, { resources: [] });
    case 'resources/templates/list':
      return ok(id, { resourceTemplates: [] });
    case 'prompts/list':
      return ok(id, { prompts: [] });
    case 'server/discover':
      return no(id, -32602, `The request needs _meta["${V}"]`, 400);
    default:
      return no(id, -32601, `Method not found: ${m.method}`);
  }
}
// a whole web request -> { status, headers, text }. q: { method, header(name), text() }
export async function serve(q, o) {
  const cors = {
      'access-control-allow-origin': q.header('origin') || '*',
      'access-control-allow-methods': 'POST, OPTIONS',
      'access-control-allow-headers':
        'content-type, accept, authorization, mcp-protocol-version, mcp-method, mcp-name, mcp-session-id, last-event-id',
      vary: 'origin',
    },
    say = (status, body, more) => ({
      status,
      headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...cors, ...more },
      text: body ? JSON.stringify(body) : '',
    });
  if (q.method === 'OPTIONS') return say(204);
  if (q.method !== 'POST')
    return say(405, { error: 'This address is for AI apps. Add it to one as an MCP server.' }, { allow: 'POST, OPTIONS' });
  const t = await q.text();
  if (t.length > 4e6) return say(413, { error: 'Too big' });
  let m;
  try {
    m = JSON.parse(t);
  } catch {
    return say(400, no(null, -32700, 'The body is not JSON').body);
  }
  const r = await answer(m, { ...o, header: q.header });
  return say(r.status, r.body);
}
