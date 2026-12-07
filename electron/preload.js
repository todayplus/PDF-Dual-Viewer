// Bridge between the page and the Windows app: only these calls are exposed.
const { contextBridge, ipcRenderer, webUtils } = require('electron');
contextBridge.exposeInMainWorld('pdvNative', {
  pending: () => ipcRenderer.invoke('pending'),
  onOpenPaths: cb => ipcRenderer.on('open-paths', (e, ps) => cb(ps)),
  read: p => ipcRenderer.invoke('read', p),
  write: (p, data) => ipcRenderer.invoke('write', p, data),
  openDialog: () => ipcRenderer.invoke('open-dialog'),
  saveDialog: (name, filters) => ipcRenderer.invoke('save-dialog', name, filters),
  pickFolder: () => ipcRenderer.invoke('pick-folder'),
  scanFolder: dir => ipcRenderer.invoke('scan-folder', dir),
  print: () => ipcRenderer.invoke('print'),
  openManual: () => ipcRenderer.invoke('open-manual'),
  pathOf: file => { try { return webUtils.getPathForFile(file); } catch { return ''; } },
});
