// Keeping games on the computer, for the desktop app. A game is a folder of small text files, so other programs,
// Git and AI tools can work on it too. What they change shows up here straight away.
import { S, on, emit, commit, forget, setWritten, writtenDoc } from './store.js';
import { toFiles, fromFiles } from '../core/files.js';
import { START } from '../core/guide.js';
import { toast } from './dom.js';
import { typeOf } from './files.js';
import { V } from './scene.js';
import { bring } from './assets.js';
import { hub, openGame } from './hub.js';
import { exportBox } from './files.js';

const desk = window.desk,
  last = new Map(); // what is on disk now, for each open game
const AGENTS = () =>
  `# A Tachyon game\n\nThis folder is a game for the Tachyon engine. It is open in the Tachyon editor while you work, and the editor loads every change you save here at once.\n\nIf you have the "tachyon" MCP tools (see, change, code, try, look), use those. They check each change, can play the game and take pictures. If not, edit the files:\n\n- project.json: the name, the first scene and the settings\n- scenes/*.json: one object on each line\n- prefabs/*.json: objects to use many times\n- scripts/*.js: one class in each file\n- materials.json, animations.json\n- files/: pictures, sounds and .glb models\n\nObjects in the files are written the same way as in the commands below.\n\n${START}\n`;
export const files = {
  kind: 'disk',
  list: async () => (await desk.list()).sort((a, b) => b.updated - a.updated),
  async load(id) {
    const { list, link } = await desk.load(id),
      doc = fromFiles(list);
    last.set(id, doc);
    return { id, doc, link };
  },
  async save(id, doc, more) {
    const was = last.get(id),
      list = was === doc ? [] : toFiles(doc, was);
    if (!list.length && !more) return;
    const extra = { ...more, name: doc.name };
    await desk.saveGame(id, list, extra);
    last.set(id, doc);
  },
  blob: async (id, n) => {
    const d = await desk.blob(id, n);
    return d ? new Blob([d], { type: typeOf(n) }) : null;
  },
  putBlob: async (id, n, b) => desk.putBlob(id, n, new Uint8Array(await b.arrayBuffer())),
  dropBlob: (id, n) => desk.dropBlob(id, n),
  remove: id => desk.forget(id),
  fresh: name => desk.fresh(name, AGENTS()),
  openFolder: async () => {},
};
desk.onChanged(async ({ id, list, files: F }) => {
  if (id !== S.id || !S.doc) return;
  if (list.length)
    try {
      const mine = S.doc,
        doc = fromFiles(list, mine);
      if (toFiles(doc, mine).length) {
        last.set(id, fromFiles(list, last.get(id) || mine));
        commit(doc, { label: 'Changed on disk' });
        toast(list.length === 1 ? `${list[0][0]} was changed by another program` : `${list.length} files were changed by another program`);
      }
    } catch (e) {
      toast(e.message);
    }
  const fresh = [];
  for (const [n, there] of F) {
    if (there && S.doc.files[n]) {
      forget(n);
      V.stage.files.forget(n);
      V.stage.arrived(n);
      emit('thumb');
    } else if (there) {
      const b = await files.blob(id, n);
      if (b) fresh.push(new File([b], n));
    }
  }
  if (fresh.length) await bring(fresh, { quiet: true });
});
desk.onMenu((what, id) => {
  if (what === 'hub') hub();
  else if (what === 'export') S.doc && exportBox();
  else if (what === 'open' && id) openGame(id);
});
void on;
void setWritten;
void writtenDoc;
