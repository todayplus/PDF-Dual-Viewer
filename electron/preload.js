// Bridge between the page and the Windows app: only these calls are exposed.
const { contextBridge, ipcRenderer, webUtils } = require('electron');
contextBridge.exposeInMainWorld('pdvNative', {
  pending: () => ipcRenderer.invoke('pending'),
  onOpenPaths: cb => ipcRenderer.on('open-paths', (e, ps) => cb(ps)),
  read: p => ipcRenderer.invoke('read', p),
  htmlPdf: p => ipcRenderer.invoke('html-pdf', p),
  write: (p, data) => ipcRenderer.invoke('write', p, data),
  openDialog: () => ipcRenderer.invoke('open-dialog'),
  saveDialog: (name, filters) => ipcRenderer.invoke('save-dialog', name, filters),
  pickFolder: () => ipcRenderer.invoke('pick-folder'),
  scanFolder: dir => ipcRenderer.invoke('scan-folder', dir),
  print: () => ipcRenderer.invoke('print'),
  openManual: () => ipcRenderer.invoke('open-manual'),
  updateCheck: () => ipcRenderer.invoke('update-check'),
  updateInstall: () => ipcRenderer.invoke('update-install'),
  updatePage: () => ipcRenderer.invoke('update-page'),
  onUpdateProgress: cb => ipcRenderer.on('update-progress', (e, p) => cb(p)),
  pathOf: file => { try { return webUtils.getPathForFile(file); } catch { return ''; } },
  saveInto: (dir, name, data, opts) => ipcRenderer.invoke('save-into', dir, name, data, opts),
  showFolder: dir => ipcRenderer.invoke('show-folder', dir),
  openWith: (name, data) => ipcRenderer.invoke('open-temp', name, data),
});
