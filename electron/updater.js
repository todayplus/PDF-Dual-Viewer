// Update check and install from GitHub Releases (todayplus/PDF-Dual-Viewer).
// check: latest release → is it newer than this app?
// install: download the Setup .exe, verify it against the release's .sha256 file,
//          then run it silently (/S) with /UPDATE so the installer restarts the app when done.
const { app, net, ipcMain, shell } = require('electron');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');

const REPO = 'todayplus/PDF-Dual-Viewer';
const API = `https://api.github.com/repos/${REPO}/releases/latest`;
const PAGE = `https://github.com/${REPO}/releases`;
const current = () => process.env.PDV_FAKE_VERSION || app.getVersion();          // env var only for testing
const parse = v => String(v).replace(/^v/, '').split('.').map(n => parseInt(n, 10) || 0);
const newer = (a, b) => { const x = parse(a), y = parse(b); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i]; return false; };
const headers = { Accept: 'application/vnd.github+json', 'User-Agent': 'PDF-Dual-Viewer-Updater' };
let last = null, busy = false;

async function check() {
  const r = await net.fetch(API, { headers, cache: 'no-store' });
  if (r.status === 404) throw new Error('아직 배포된 버전이 없습니다');
  if (!r.ok) throw new Error(`깃허브 응답 ${r.status}`);
  const j = await r.json();
  const latest = String(j.tag_name || '').replace(/^v/, '');
  if (!/^\d+\.\d+\.\d+$/.test(latest)) throw new Error('버전 정보를 읽지 못했습니다');
  const exe = (j.assets || []).find(a => /Setup-[\d.]+\.exe$/i.test(a.name));
  const sum = exe && (j.assets || []).find(a => a.name === exe.name + '.sha256');
  last = {
    current: current(), latest, newer: newer(latest, current()), notes: String(j.body || '').slice(0, 4000),
    page: j.html_url || PAGE, date: j.published_at || '',
    exe: exe ? { url: exe.browser_download_url, name: exe.name, size: exe.size } : null,
    sum: sum ? sum.browser_download_url : null,
  };
  return last;
}

async function download(url, file, size, onProgress) {
  const r = await net.fetch(url, { headers: { 'User-Agent': headers['User-Agent'] } });
  if (!r.ok || !r.body) throw new Error(`내려받기 실패 (${r.status})`);
  const total = Number(r.headers.get('content-length')) || size || 0;
  const hash = crypto.createHash('sha256'), out = fs.createWriteStream(file);
  const reader = r.body.getReader(); let got = 0, lastPct = -1;
  try {
    for (;;) {
      const { done, value } = await reader.read(); if (done) break;
      hash.update(value); got += value.length;
      if (!out.write(Buffer.from(value))) await new Promise(res => out.once('drain', res));
      const pct = total ? Math.floor(got / total * 100) : -1;
      if (pct !== lastPct) { lastPct = pct; onProgress(pct, got, total); }
    }
  } finally { await new Promise((res, rej) => { out.once('close', res); out.once('error', rej); out.end(); }); }   // 'close' = file handle released (not just 'finish')
  if (total && got !== total) throw new Error('내려받은 크기가 맞지 않습니다');
  return hash.digest('hex');
}

const sleep = ms => new Promise(res => setTimeout(res, ms));
const BUSY = /EBUSY|EPERM|EACCES|ETXTBSY/;
// start the installer; a freshly written .exe can stay locked for a moment (file handle, antivirus scan), so retry
async function launch(file, args) {
  let last;
  for (let i = 0; i < 12; i++) {
    try {
      await new Promise((res, rej) => { const ch = spawn(file, args, { detached: true, stdio: 'ignore' }); ch.once('error', rej); ch.once('spawn', () => { ch.unref(); res(); }); });
      return;
    } catch (err) { last = err; if (!BUSY.test(String(err?.code || err?.message))) throw err; await sleep(500 + i * 250); }
  }
  throw last;
}

function register({ beforeQuit }) {
  ipcMain.handle('update-check', async () => check());
  ipcMain.handle('update-page', () => shell.openExternal(last?.page?.startsWith('https://github.com/') ? last.page : PAGE));
  ipcMain.handle('update-install', async e => {
    if (busy) return { ok: false, why: '이미 업데이트 중입니다' };
    busy = true;
    try {
      const info = last && last.newer ? last : await check();
      if (!info.newer) return { ok: false, why: '이미 최신 버전입니다' };
      if (!info.exe || !info.sum) { await shell.openExternal(info.page); return { ok: false, why: 'manual', page: info.page }; }
      const r = await net.fetch(info.sum, { headers: { 'User-Agent': headers['User-Agent'] } });
      const want = r.ok ? ((await r.text()).match(/[a-f0-9]{64}/i) || [])[0]?.toLowerCase() : null;
      if (!want) throw new Error('확인용 해시 파일을 읽지 못했습니다');
      const dir = path.join(app.getPath('temp'), 'PDFDualViewer-update'); fs.mkdirSync(dir, { recursive: true });
      const file = path.join(dir, info.exe.name);
      const got = await download(info.exe.url, file, info.exe.size, (pct, done, total) => { if (!e.sender.isDestroyed()) e.sender.send('update-progress', { pct, done, total }); });
      if (got !== want) { try { fs.unlinkSync(file); } catch { } throw new Error('내려받은 파일이 손상되었습니다 (해시 불일치)'); }
      if (process.env.PDV_UPDATE_DRYRUN) return { ok: true, dry: true, file, sha256: got };
      await beforeQuit?.();
      try { await launch(file, ['/S', '/UPDATE']); }
      catch (err) {
        // last resort: open the installer window the normal way (it closes the app itself when the user goes on)
        const msg = await shell.openPath(file);
        if (msg) throw new Error(BUSY.test(String(err?.code)) ? '설치 파일이 다른 프로그램(백신 검사 등)에 잡혀 있어 실행하지 못했습니다' : msg);
        return { ok: true, ui: true };
      }
      setTimeout(() => app.exit(0), 400);
      return { ok: true };
    } catch (err) {
      return { ok: false, why: String(err?.message || err) };
    } finally { busy = false; }
  });
}

module.exports = { register, newer, launch };
