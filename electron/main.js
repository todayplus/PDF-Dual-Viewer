// PDF 듀얼뷰어 — Windows app shell (Electron main process)
const { app, BrowserWindow, ipcMain, dialog, shell, Menu, session, screen } = require('electron');
const path = require('path');
const fs = require('fs');
const { fileURLToPath } = require('url');
const updater = require('./updater');

const IMG_EXTS = ['jpg', 'jpeg', 'jfif', 'png', 'gif', 'bmp', 'webp', 'tif', 'tiff'];
const isPdf = p => /\.(pdf|eml|jpe?g|jfif|png|gif|bmp|webp|tiff?|html?|hlt)$/i.test(p);   // PDF, mail (.eml), pictures, HTML pages and patent documents (.hlt) open in the app
const isHtml = p => /\.html?$/i.test(p);
// attachments of a mail: what may be saved, and what may be handed to its own program (documents and pictures only, never programs or scripts)
const SAVE_OK = /\.(pdf|md|xlsx|csv|txt|eml|hwp|hwpx|hwt|doc|docx|dot|dotx|rtf|odt|ppt|pptx|pps|ppsx|odp|xls|xlsm|ods|jpe?g|png|gif|bmp|tiff?|webp|heic|zip|7z|rar|json|xml|log|ics|dat)$/i;
const OPEN_OK = /\.(pdf|hlt|hwp|hwpx|hwt|doc|docx|dot|dotx|rtf|odt|ppt|pptx|pps|ppsx|odp|xls|xlsx|xlsm|csv|ods|txt|log|md|jpe?g|png|gif|bmp|tiff?|webp|eml)$/i;
const safeName = n => String(n || '').replace(/[\u0000-\u001f\u007f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '').replace(/[\\/:*?"<>|]/g, '_').replace(/^[\s.]+|[\s.]+$/g, '').slice(-180);
const pdfArgs = (argv, cwd = process.cwd()) => argv.slice(1)
  .filter(a => a && !a.startsWith('-') && isPdf(a))
  .map(a => path.resolve(cwd, a))
  .filter(p => { try { return fs.statSync(p).isFile(); } catch { return false; } });

let win = null;                 // the main window (state saved, gets files from the command line); torn-off windows are in wins too
const wins = new Set();
const parentOf = e => BrowserWindow.fromWebContents(e.sender) || win;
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

function setMain(w) { win = w; }
function mainWin() { return win; }
function saveState() {
  try { if (win && !win.isDestroyed()) { const b = win.getNormalBounds(); fs.writeFileSync(stateFile(), JSON.stringify({ ...b, max: win.isMaximized() })); } } catch { }
}
updater.register({ beforeQuit: saveState });

function createWindow(opt = {}) {
  const main = !opt.detach;
  let st = {};
  if (main) try { st = JSON.parse(fs.readFileSync(stateFile(), 'utf8')); } catch { }
  if (opt.bounds) st = opt.bounds;
  const win = new BrowserWindow({
    width: st.width || 1400, height: st.height || 900, x: st.x, y: st.y,
    minWidth: 720, minHeight: 480, title: 'PDF 듀얼뷰어', backgroundColor: '#dff1f7',
    icon: path.join(__dirname, 'build', 'icon.png'), autoHideMenuBar: true, show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false },
  });
  if (main && st.max) win.maximize();
  Menu.setApplicationMenu(null);
  wins.add(win); if (main) setMain(win);
  win.once('ready-to-show', () => win.show());
  win.loadFile(path.join(__dirname, 'app', 'index.html'), opt.detach ? { query: { w: opt.detach } } : undefined);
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
  win.on('close', () => { if (win === mainWin()) saveState(); });
  win.on('closed', () => { wins.delete(win); if (mainWin() === win) setMain([...wins][0] || null); });
  return win;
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

ipcMain.handle('pending', e => { if (BrowserWindow.fromWebContents(e.sender) !== win) return []; const p = pending; pending = []; return p; });
// tear-off: a new app window next to where the drag ended gets the documents; the old window lets them go once it has them
const detachJobs = new Map();
ipcMain.handle('detach', (e, payload, at = {}) => new Promise(res => {
  const from = BrowserWindow.fromWebContents(e.sender), token = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const [w0, h0] = from ? from.getSize() : [1400, 900], p = { x: Math.round(+at.x || 0), y: Math.round(+at.y || 0) };
  const wa = screen.getDisplayNearestPoint(p).workArea, W = Math.min(Math.round(w0 * .85), wa.width), H = Math.min(Math.round(h0 * .85), wa.height);
  const bounds = { width: W, height: H, x: Math.max(wa.x, Math.min(p.x - 160, wa.x + wa.width - W)), y: Math.max(wa.y, Math.min(p.y - 30, wa.y + wa.height - H)) };
  const nw = createWindow({ detach: token, bounds });
  const timer = setTimeout(() => { if (detachJobs.delete(token)) { res(false); if (!nw.isDestroyed()) nw.destroy(); } }, 30000);
  detachJobs.set(token, { payload, done: () => { clearTimeout(timer); res(true); } });
  nw.on('closed', () => { if (detachJobs.delete(token)) { clearTimeout(timer); res(false); } });
}));
ipcMain.handle('detach-take', (e, token) => { const j = detachJobs.get(String(token)); if (!j) return null; detachJobs.delete(String(token)); j.done(); return j.payload; });
ipcMain.handle('read', async (e, p) => {
  if (!isPdf(p)) throw new Error('PDF·메일(eml)·그림·HTML·HLT 파일만 읽을 수 있습니다');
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
// an HTML page → PDF: Chromium lays it out and prints it, so its own styles, pictures next to it and scripts (charts) all show.
// It runs in a hidden window with its own in-memory session: files only from the page's own folder, from the web only
// what a page shows (styles, scripts, pictures, fonts) — no fetch/XHR, sockets, frames from the web, pop-ups, navigation or downloads.
let htmlRoot = '', htmlQueue = Promise.resolve();
function htmlSession() {
  const ses = session.fromPartition('pdv-html');
  if (ses._pdv) return ses; ses._pdv = true;
  const SHOWN = new Set(['stylesheet', 'script', 'image', 'font']);
  ses.webRequest.onBeforeRequest((d, cb) => {
    const u = d.url;
    if (/^(data|blob|about):/i.test(u)) return cb({});
    if (/^file:/i.test(u)) {
      let f = ''; try { f = path.resolve(fileURLToPath(u)); } catch { }
      const rel = htmlRoot && f ? path.relative(htmlRoot, f) : '..';
      const inside = rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
      return cb({ cancel: !inside });
    }
    if (/^https?:/i.test(u)) return cb({ cancel: !SHOWN.has(d.resourceType) });
    cb({ cancel: true });
  });
  ses.setPermissionRequestHandler((wc, perm, cb) => cb(false));
  ses.on('will-download', (e, item) => item.cancel());
  return ses;
}
async function htmlToPdf(p) {
  const w = new BrowserWindow({ show: false, width: 1100, height: 1400, webPreferences: { session: htmlSession(), sandbox: true, contextIsolation: true, nodeIntegration: false, javascript: true, spellcheck: false, backgroundThrottling: false } });
  w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  w.webContents.on('will-navigate', e => e.preventDefault());
  w.webContents.on('will-redirect', e => e.preventDefault());
  htmlRoot = path.dirname(path.resolve(p));
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const limit = (pr, ms) => Promise.race([pr, wait(ms).then(() => { throw new Error('시간 초과'); })]);
  try {
    await limit(w.loadFile(p), 20000).catch(err => { if (!/ERR_ABORTED|시간 초과/.test(String(err?.message))) throw err; });
    // lazy pictures load now; wait for fonts and pictures (up to a few seconds), then a moment for scripts that draw
    await limit(w.webContents.executeJavaScript(`(async () => {
      document.querySelectorAll('img[loading="lazy"]').forEach(i => { i.loading = 'eager'; });
      const imgs = [...document.images].filter(i => !i.complete).map(i => new Promise(r => { i.onload = i.onerror = r; }));
      await Promise.race([Promise.all([document.fonts ? document.fonts.ready : 0, ...imgs]), new Promise(r => setTimeout(r, 4000))]);
      return document.title || '';
    })()`, true), 6000).catch(() => '');
    await wait(500);
    const pdf = await limit(w.webContents.printToPDF({ printBackground: true, pageSize: 'A4', margins: { top: 0.4, bottom: 0.4, left: 0.4, right: 0.4 } }), 30000);
    return new Uint8Array(pdf);
  } finally { if (!w.isDestroyed()) w.destroy(); htmlRoot = ''; }
}
ipcMain.handle('html-pdf', (e, p) => {
  if (!isHtml(p)) throw new Error('HTML 파일이 아닙니다');
  const job = htmlQueue.then(() => htmlToPdf(p));    // one page at a time (the folder rule above is per page)
  htmlQueue = job.catch(() => { });
  return job;
});
ipcMain.handle('write', async (e, p, data) => {
  if (!SAVE_OK.test(p)) throw new Error('이 형식은 저장할 수 없습니다');
  const tmp = p + '.pdv-tmp';
  await fs.promises.writeFile(tmp, Buffer.from(data));
  await fs.promises.rename(tmp, p);
  lastDir = path.dirname(p);
  return true;
});
ipcMain.handle('open-dialog', async e => {
  const r = await dialog.showOpenDialog(parentOf(e), { title: 'PDF·메일·그림·HTML·HLT 열기', defaultPath: lastDir || undefined, properties: ['openFile', 'multiSelections'], filters: [{ name: 'PDF·메일·그림·HTML·HLT', extensions: ['pdf', 'eml', ...IMG_EXTS, 'html', 'htm', 'hlt'] }, { name: 'PDF', extensions: ['pdf'] }, { name: '메일 (eml)', extensions: ['eml'] }, { name: '그림 (jpg·png·tif 등)', extensions: IMG_EXTS }, { name: '웹 문서 (html)', extensions: ['html', 'htm'] }, { name: '특허 문서 (hlt)', extensions: ['hlt'] }] });
  if (!r.canceled && r.filePaths[0]) lastDir = path.dirname(r.filePaths[0]);
  return r.canceled ? [] : r.filePaths;
});
ipcMain.handle('save-dialog', async (e, name, filters) => {
  const r = await dialog.showSaveDialog(parentOf(e), { title: '저장', defaultPath: path.join(lastDir || app.getPath('documents'), String(name || 'document.pdf')), filters });
  return r.canceled ? null : r.filePath;
});
ipcMain.handle('pick-folder', async e => {
  const r = await dialog.showOpenDialog(parentOf(e), { title: '폴더 선택', defaultPath: lastDir || undefined, properties: ['openDirectory'] });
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
