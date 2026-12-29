// The only door between the editor page and the computer. Each job is checked again on the other side.
const { contextBridge, ipcRenderer } = require('electron');
const job = (...a) =>
  ipcRenderer.invoke('job', ...a).catch(e => {
    throw new Error(String(e.message).replace(/^Error invoking remote method '\w+': (Error: )?/, ''));
  });
contextBridge.exposeInMainWorld('desk', {
  platform: process.platform,
  version: (process.argv.find(a => a.startsWith('--tachyon=')) || '').slice(10),
  list: () => job('list'),
  load: id => job('load', id),
  saveGame: (id, list, more) => job('save', id, list, more),
  blob: (id, n) => job('blob', id, n),
  putBlob: (id, n, d) => job('putBlob', id, n, d),
  dropBlob: (id, n) => job('dropBlob', id, n),
  fresh: (n, a) => job('fresh', n, a),
  pickFolder: () => job('pickFolder'),
  forget: id => job('forget', id),
  show: id => job('show', id),
  save: (n, d) => job('saveAs', n, d),
  key: (w, v) => job('key', w, v),
  host: o => job('host', o),
  ask: (u, o) => job('ask', u, o && { method: o.method, headers: o.headers, body: o.body }),
  server: on => job('server', on),
  blender: o => job('blender', o),
  opening: () => job('opening'),
  look: white => ipcRenderer.send('look', !!white),
  onChanged: f => ipcRenderer.on('changed', (e, m) => f(m)),
  onMenu: f => ipcRenderer.on('menu', (e, ...a) => f(...a)),
  onTool: f =>
    ipcRenderer.on('tool', async (e, m) => {
      let result;
      try {
        result = await f(m.name, m.args);
      } catch (x) {
        result = { text: x.message, bad: true };
      }
      ipcRenderer.send('tool-done', { n: m.n, result });
    }),
});
