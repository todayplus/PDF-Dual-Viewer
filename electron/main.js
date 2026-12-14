// PDF 듀얼뷰어 — Windows app shell (Electron main process)
const { app, BrowserWindow, ipcMain, dialog, shell, Menu } = require('electron');
const path = require('path');
const fs = require('fs');
const updater = require('./updater');

const IMG_EXTS = ['jpg', 'jpeg', 'jfif', 'png', 'gif', 'bmp', 'webp', 'tif', 'tiff'];
const isPdf = p => /\.(pdf|eml|jpe?g|jfif|png|gif|bmp|webp|tiff?)$/i.test(p);   // PDF, mail (.eml) and pictures open in the app
// attachments of a mail: what may be saved, and what may be handed to its own program (documents and pictures only, never programs or scripts)
const SAVE_OK = /\.(pdf|md|xlsx|csv|txt|eml|hwp|hwpx|hwt|doc|docx|dot|dotx|rtf|odt|ppt|pptx|pps|ppsx|odp|xls|xlsm|ods|jpe?g|png|gif|bmp|tiff?|webp|heic|zip|7z|rar|json|xml|log|ics|dat)$/i;
const OPEN_OK = /\.(pdf|hwp|hwpx|hwt|doc|docx|dot|dotx|rtf|odt|ppt|pptx|pps|ppsx|odp|xls|xlsx|xlsm|csv|ods|txt|log|md|jpe?g|png|gif|bmp|tiff?|webp|eml)$/i;
const safeName = n => String(n || '').replace(/[\u0000-\u001f\u007f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '').replace(/[\\/:*?"<>|]/g, '_').replace(/^[\s.]+|[\s.]+$/g, '').slice(-180);
const pdfArgs = (argv, cwd = process.cwd()) => argv.slice(1)
  .filter(a => a && !a.startsWith('-') && isPdf(a))
  .map(a => path.resolve(cwd, a))
  .filter(p => { try { return fs.statSync(p).isFile(); } catch { return false; } });

let win = null;
let pending = [];
let lastDir = null;
const stateFile = () => path.join(app.getPath('userData'), 'window.json');

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  pending = pdfArgs(process.argv);
  app.on('second-instance', (e, argv, cwd) => {
    const ps = pdfArgs(argv, cwd);
    if (!win) { pending.push(...ps); return; }
    if (win.isMinimized()) win.restore();
    win.focus();
    if (ps.length) win.webContents.send('open-paths', ps);
  });
  app.whenReady().then(() => { createWindow(); cleanTemp(); });
  app.on('window-all-closed', () => app.quit());
}

function saveState() {
  try { if (win && !win.isDestroyed()) { const b = win.getNormalBounds(); fs.writeFileSync(stateFile(), JSON.stringify({ ...b, max: win.isMaximized() })); } } catch { }
}
updater.register({ beforeQuit: saveState });

function createWindow() {
  let st = {};
  try { st = JSON.parse(fs.readFileSync(stateFile(), 'utf8')); } catch { }
  win = new BrowserWindow({
    width: st.width || 1400, height: st.height || 900, x: st.x, y: st.y,
    minWidth: 720, minHeight: 480, title: 'PDF 듀얼뷰어', backgroundColor: '#dff1f7',
    icon: path.join(__dirname, 'build', 'icon.png'), autoHideMenuBar: true, show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false },
  });
  if (st.max) win.maximize();
  Menu.setApplicationMenu(null);
  win.once('ready-to-show', () => win.show());
  win.loadFile(path.join(__dirname, 'app', 'index.html'));
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { e.preventDefault(); if (/^https?:\/\//.test(url)) shell.openExternal(url); });
  win.webContents.on('will-prevent-unload', e => {
    const c = dialog.showMessageBoxSync(win, {
      type: 'question', buttons: ['저장하지 않고 닫기', '취소'], defaultId: 1, cancelId: 1, title: 'PDF 듀얼뷰어',
      message: 'PDF에 저장하지 않은 표시가 있습니다.',
      detail: '닫아도 앱이 보관해 두었다가 같은 파일을 다시 열면 복원합니다. 새로 만든 합본·추출 문서는 저장하지 않으면 사라집니다.',
    });
    if (c === 0) e.preventDefault();
  });
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type === 'keyDown' && input.key === 'F12' && input.shift && input.control) win.webContents.toggleDevTools();
  });
  win.on('close', saveState);
  win.on('closed', () => { win = null; });
}

async function walk(dir, rel, depth, out) {
  let ents = [];
  try { ents = await fs.promises.readdir(dir, { withFileTypes: true }); } catch { return; }
  for (const d of ents) {
    if (out.length > 3000) return;
    if (d.isFile() && isPdf(d.name)) out.push({ name: d.name, path: rel, full: path.join(dir, d.name) });
    else if (d.isDirectory() && depth < 3 && !d.name.startsWith('.') && !d.name.startsWith('$')) await walk(path.join(dir, d.name), rel + d.name + '/', depth + 1, out);
  }
}

ipcMain.handle('pending', () => { const p = pending; pending = []; return p; });
ipcMain.handle('read', async (e, p) => {
  if (!isPdf(p)) throw new Error('PDF·메일(eml)·그림 파일만 읽을 수 있습니다');
  lastDir = path.dirname(p);
  return fs.promises.readFile(p);
});
// user manual (built with the same version as the app) in its own window
let manualWin = null;
ipcMain.handle('open-manual', () => {
  if (manualWin && !manualWin.isDestroyed()) { manualWin.show(); manualWin.focus(); return true; }
  manualWin = new BrowserWindow({ width: 1240, height: 900, title: 'PDF 듀얼뷰어 사용설명서', autoHideMenuBar: true, icon: path.join(__dirname, 'build', 'icon.png'), webPreferences: { contextIsolation: true, sandbox: true } });
  manualWin.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  manualWin.loadFile(path.join(__dirname, 'app', 'manual.html'));
  manualWin.on('closed', () => { manualWin = null; });
  return true;
});
// print the page as it is laid out for print media; the system print window lists local and network printers
ipcMain.handle('print', e => new Promise(res => {
  try { e.sender.print({ silent: false, printBackground: true, margins: { marginType: 'none' } }, (ok, why) => res({ ok, why: why || '' })); }
  catch (err) { res({ ok: false, why: String(err?.message || err) }); }
}));
ipcMain.handle('write', async (e, p, data) => {
  if (!SAVE_OK.test(p)) throw new Error('이 형식은 저장할 수 없습니다');
  const tmp = p + '.pdv-tmp';
  await fs.promises.writeFile(tmp, Buffer.from(data));
  await fs.promises.rename(tmp, p);
  lastDir = path.dirname(p);
  return true;
});
ipcMain.handle('open-dialog', async () => {
  const r = await dialog.showOpenDialog(win, { title: 'PDF·메일·그림 열기', defaultPath: lastDir || undefined, properties: ['openFile', 'multiSelections'], filters: [{ name: 'PDF·메일·그림', extensions: ['pdf', 'eml', ...IMG_EXTS] }, { name: 'PDF', extensions: ['pdf'] }, { name: '메일 (eml)', extensions: ['eml'] }, { name: '그림 (jpg·png·tif 등)', extensions: IMG_EXTS }] });
  if (!r.canceled && r.filePaths[0]) lastDir = path.dirname(r.filePaths[0]);
  return r.canceled ? [] : r.filePaths;
});
ipcMain.handle('save-dialog', async (e, name, filters) => {
  const r = await dialog.showSaveDialog(win, { title: '저장', defaultPath: path.join(lastDir || app.getPath('documents'), String(name || 'document.pdf')), filters });
  return r.canceled ? null : r.filePath;
});
ipcMain.handle('pick-folder', async () => {
  const r = await dialog.showOpenDialog(win, { title: '폴더 선택', defaultPath: lastDir || undefined, properties: ['openDirectory'] });
  return r.canceled ? null : r.filePaths[0];
});
ipcMain.handle('scan-folder', async (e, dir) => {
  try { if (!(await fs.promises.stat(dir)).isDirectory()) return null; } catch { return null; }
  const files = []; await walk(dir, '', 0, files);
  lastDir = dir;
  return { dir, name: path.basename(dir) || dir, files };
});

// mail: save the body PDF and attachments into a folder (never over an existing file; a file with the same content is
// left as it is when opts.same), make one new sub folder ('이메일첨부파일') when opts.mkdir, or open a file in its own program
ipcMain.handle('save-into', async (e, dir, name, data, opts = {}) => {
  const n = safeName(name);
  if (!n || !SAVE_OK.test(n)) throw new Error('이 형식은 저장할 수 없습니다');
  if (opts.mkdir) {   // one level only, inside a folder that is already there
    if (!(await fs.promises.stat(path.dirname(dir))).isDirectory()) throw new Error('폴더가 아닙니다');
    await fs.promises.mkdir(dir).catch(er => { if (er.code !== 'EEXIST') throw er; });
  }
  if (!(await fs.promises.stat(dir)).isDirectory()) throw new Error('폴더가 아닙니다');
  const buf = Buffer.from(data), ext = path.extname(n), base = n.slice(0, n.length - ext.length);
  let p = path.join(dir, n);
  for (let k = 2; ; k++) {
    let st = null; try { st = await fs.promises.stat(p); } catch { }
    if (!st) break;
    if (opts.same && st.isFile() && st.size === buf.length && (await fs.promises.readFile(p)).equals(buf)) { lastDir = path.dirname(p); return { path: p, same: true }; }
    if (k >= 1000) throw new Error('같은 이름의 파일이 너무 많습니다');
    p = path.join(dir, `${base} (${k})${ext}`);
  }
  await fs.promises.writeFile(p, buf, { flag: 'wx' });
  lastDir = path.dirname(p);
  return { path: p, same: false };
});
ipcMain.handle('show-folder', async (e, dir) => {
  if (!(await fs.promises.stat(dir)).isDirectory()) throw new Error('폴더가 아닙니다');
  const err = await shell.openPath(dir);
  if (err) throw new Error(err);
  return true;
});
const tempRoot = () => path.join(app.getPath('temp'), 'PDFDualViewer');
ipcMain.handle('open-temp', async (e, name, data) => {
  const n = safeName(name);
  if (!n || !OPEN_OK.test(n)) throw new Error('이 형식은 열 수 없습니다');
  const dir = path.join(tempRoot(), 'att-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6));
  await fs.promises.mkdir(dir, { recursive: true });
  const p = path.join(dir, n);
  await fs.promises.writeFile(p, Buffer.from(data));
  const err = await shell.openPath(p);
  if (err) throw new Error(err);
  return true;
});
// attachments opened in other programs are copied to the temp folder: remove the ones older than two days
async function cleanTemp() {
  try {
    for (const d of await fs.promises.readdir(tempRoot(), { withFileTypes: true })) {
      if (!d.isDirectory() || !d.name.startsWith('att-')) continue;
      const p = path.join(tempRoot(), d.name);
      if (Date.now() - (await fs.promises.stat(p)).mtimeMs > 2 * 864e5) await fs.promises.rm(p, { recursive: true, force: true }).catch(() => { });
    }
  } catch { }
}
