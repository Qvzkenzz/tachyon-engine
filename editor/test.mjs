// npm test: the parts of the editor that need no browser. The project format, the commands, the ready-made things and the AI tools.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { newDoc } from './core/doc.js';
import { change } from './core/ops.js';
import { review } from './core/review.js';
import { read } from './core/script.js';
import { toFiles, fromFiles } from './core/files.js';
import { PROPS, SCRIPTS, addProp, addScript } from './core/library.js';
import { TEMPLATES, build } from './core/templates.js';
import { TOOLS, runTool } from './core/tools.js';
import { answer } from './core/mcp.js';
import { cloud, memory } from './cloud/server.js';
const ok = r => {
    assert.ok(r.ok, JSON.stringify(r.errors));
    return r;
  },
  box = { add: { name: 'Box', at: [0, 1, 0], mesh: { color: 'red' } } };
const ctx = (doc = newDoc()) => {
  const c = {
    doc,
    space: 'Main',
    selected: [],
    commit(r) {
      c.back = c.doc;
      c.doc = r.doc;
    },
    undo() {
      c.doc = c.back;
      return 'Took back 1 change.';
    },
    try_: async () => ({ steps: [], errors: [], warnings: [], logs: [], happened: [], pictures: [] }),
    look: async () => ({ text: 'a picture' }),
  };
  return c;
};

test('every ready-made thing can be added', () => {
  for (const n in PROPS) {
    const d = newDoc();
    ok(change(d, addProp(d, n)));
  }
  for (const n in SCRIPTS) ok(change(newDoc(), addScript(n)));
});
test('every starter builds, and the review finds nothing wrong with it', () => {
  for (const n in TEMPLATES) {
    const d = build(n);
    assert.ok(d.scenes[d.start], n);
    for (const s in d.scenes)
      assert.deepEqual(
        review(d, s).filter(q => q.bad),
        [],
        n,
      );
  }
});
test('a list of commands runs completely or not at all', () => {
  const d = newDoc(),
    before = JSON.stringify(d),
    r = change(d, [box, { set: 'box', to: { 'mesh.colr': 'blue' } }]);
  assert.equal(r.ok, false);
  assert.match(JSON.stringify(r.errors), /Did you mean/);
  assert.equal(JSON.stringify(d), before);
});
test('scripts are read and mistakes are found', () => {
  const r = read('export default class A { speed = 5; // 0 to 20\n update(dt) { this.object.x += this.speed * dt; } }', 'A.js');
  assert.ok(r.ok);
  assert.deepEqual(
    r.fields.map(f => f.name),
    ['speed'],
  );
  assert.equal(read('export default class A { update( }', 'A.js').ok, false);
});
test('a game survives being saved as files', () => {
  for (const n in TEMPLATES) {
    const files = toFiles(build(n)),
      again = fromFiles(files);
    assert.deepEqual(toFiles(again.doc || again), files);
  }
});
test('the AI tools', async () => {
  assert.equal(TOOLS.length, 8);
  const c = ctx();
  let r = await runTool('change', { do: [box] }, c);
  assert.ok(!r.bad, r.text);
  assert.ok(c.doc.scenes.Main.objects.box);
  r = await runTool('see', {}, c);
  assert.match(r.text, /box/);
  r = await runTool('change', { do: [{ remove: 'bax' }] }, c);
  assert.ok(r.bad);
  assert.match(r.text, /box/);
  for (const n of ['help', 'code', 'undo', 'try', 'look', 'blender']) assert.equal(typeof (await runTool(n, {}, c)).text, 'string');
});
test('the MCP server answers new and old clients', async () => {
  const call = async () => ({ text: 'hi' });
  let a = await answer(
    {
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } },
    },
    { call },
  );
  a = a.body || a;
  assert.equal(a.result.protocolVersion, '2025-06-18');
  a = await answer({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} }, { call });
  a = a.body || a;
  assert.equal(a.result.tools.length, 9);
});
test('the online link: a private address, and nothing without it', async () => {
  const h = cloud({ store: memory(), shout: async () => {}, patience: 50 }),
    post = async (path, body) => {
      const r = await h(
        new Request('http://x' + path, {
          method: 'POST',
          headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
          body: JSON.stringify(body),
        }),
        path,
        '1.1.1.1',
      );
      return { status: r.status, body: await r.json().catch(() => null) };
    };
  const room = (await post('/new', { doc: newDoc(), space: 'Main' })).body;
  assert.ok(room.key && room.edit && room.key !== room.edit);
  const say = (key, name, args) => post('/mcp/' + key, { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } });
  let r = await say(room.key, 'change', { do: [box] });
  assert.ok(!r.body.result.isError, JSON.stringify(r.body));
  r = await post('/pull', { edit: room.edit, rev: room.rev });
  assert.ok(r.body.edits.length === 1);
  // one link for all games: it follows the open one, and holds back a change meant for the last one
  const { key } = (await post('/hub', { key: room.key, edit: room.edit })).body,
    two = (await post('/new', { key, doc: { ...newDoc(), name: 'Two' }, space: 'Main' })).body,
    here = async k => (await post('/pull', { edit: k.edit, rev: -1 })).body.doc.scenes.Main.objects;
  assert.equal(key, room.key);
  assert.ok((await post('/open', { key, edit: room.edit })).body.room);
  r = await say(key, 'change', { do: [{ remove: 'box' }] });
  assert.ok(!r.body.result.isError && !(await here(room)).box);
  await post('/open', { key, edit: two.edit });
  r = await say(key, 'change', { do: [box] });
  assert.ok(r.body.result.isError && /Two/.test(r.body.result.content[0].text) && !(await here(two)).box);
  r = await say(key, 'change', { do: [box] });
  assert.ok(!r.body.result.isError && (await here(two)).box && !(await here(room)).box);
  await post('/open', { key, edit: null });
  assert.ok((await say(key, 'change', { do: [box] })).body.result.isError);
  assert.match((await say(key, 'games', {})).body.result.content[0].text, /Two/);
  await post('/stop', { key });
  assert.equal((await post('/pull', { edit: two.edit, rev: -1 })).status, 404);
  r = await say('wrongwrongwrongwrongwrong', 'see', {});
  assert.ok(r.body.error || r.body.result.isError || r.status >= 400);
});
