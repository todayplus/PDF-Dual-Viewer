/* PDF 듀얼뷰어 — shared helpers, storage, assets, file access, dialogs */
const pdfjsLib = globalThis.pdfjsLib;
const PL = globalThis.PDFLib;
const AUTHOR = 'PDF 듀얼뷰어';
const GAP = 12;
const MAX_PX = 16e6;
const hiq = ctx => { ctx.imageSmoothingQuality = 'high'; return ctx; };   // pictures drawn with the better resampler (pdf.js leaves the quality alone)
const NATIVE = window.pdvNative || null;
// lay the invisible text layer out in fonts metrically compatible with the PDF base fonts, so marks line up with the glyphs
try {
  Object.defineProperty(pdfjsLib.TextLayer, 'fontFamilyMap', { configurable: true, value: new Map([
    ['sans-serif', 'Arial, "Liberation Sans", Helvetica, "Malgun Gothic", sans-serif'],
    ['serif', '"Times New Roman", "Liberation Serif", Times, "Batang", serif'],
    ['monospace', '"Courier New", "Liberation Mono", Courier, monospace']]) });
} catch { }

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const uid = () => 'h' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const typing = e => { const t = e.target; return !!t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)); };
const icon = (n, c = '') => `<svg class="i ${c}" aria-hidden="true"><use href="#i-${n}"/></svg>`;
const n2 = v => Math.round(v * 100) / 100;
const natCmp = (a, b) => String(a).localeCompare(String(b), 'ko', { numeric: true, sensitivity: 'base' });
const isPdf = b => { const s = String.fromCharCode(...b.subarray(0, Math.min(1024, b.length))); return s.includes('%PDF'); };
const compactMap = s => { let o = ''; const m = []; for (let k = 0; k < s.length; k++) { const ch = s[k]; if (/\s/.test(ch)) continue; const lo = ch.toLowerCase(); o += lo.length === 1 ? lo : ch; m.push(k); } return [o, m]; };
const compact = s => compactMap(String(s || ''))[0];
const baseName = p => String(p).split(/[\\/]/).pop();
const stem = n => String(n).replace(/\.(pdf|jpe?g|jfif|png|gif|bmp|webp|tiff?|html?|hlt)$/i, '');
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function pool(n, k, fn) { let next = 0; const run = async () => { while (next < n) { const i = next++; await fn(i); } }; await Promise.all(Array.from({ length: Math.min(k, n) }, run)); }
function itemAt(st, off) { let lo = 0, hi = st.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (st[m] <= off) lo = m; else hi = m - 1; } return Math.max(0, lo); }
const refKey = r => `${r.objectNumber}R${r.generationNumber ? r.generationNumber : ''}`;
const rgbCss = (c, a = 1) => `rgb(${c.map(Number).join(' ')}${a < 1 ? ' / ' + a : ''})`;

// a window torn off another one (drag a card, window number or tab out of the app): ?w=<id> in its address
const DETACHED = (() => { try { return new URLSearchParams(location.search).get('w') || ''; } catch { return ''; } })();
const LS = {
  get(k, d) { try { const v = localStorage.getItem('pdv.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) {
    if (DETACHED && /^(npanes|layout|fpane|sizes|fsz|side\d+)$/.test(k)) return;   // a torn-off window keeps the main window's layout as it is
    try { localStorage.setItem('pdv.' + k, JSON.stringify(v)); } catch { }
  }
};
const IDB = (() => {
  let dbp;
  const open = () => dbp ||= new Promise((res, rej) => { try { const r = indexedDB.open('pdf-dual-viewer', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); } catch (e) { rej(e); } });
  const tx = async (mode, fn) => { const db = await open(); return new Promise((res, rej) => { const t = db.transaction('kv', mode); const q = fn(t.objectStore('kv')); t.oncomplete = () => res(q?.result); t.onerror = () => rej(t.error); }); };
  return { get: k => tx('readonly', s => s.get(k)).catch(() => undefined), set: (k, v) => tx('readwrite', s => s.put(v, k)).catch(() => { }), del: k => tx('readwrite', s => s.delete(k)).catch(() => { }) };
})();

/* ---------- embedded assets (inline in the offline file, lib/*.js on the hosted page) ---------- */
const b64bytes = b64 => { const s = atob(b64); const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; };
async function gunzip(u8) { return new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()); }
const assetP = {};
function asset(name, gz = true) {
  return assetP[name] ||= (async () => {
    const A = window.__PDV_ASSETS__ ||= {};
    if (!A[name]) await new Promise((res, rej) => { const s = document.createElement('script'); s.src = `lib/${name}.js`; s.onload = res; s.onerror = () => rej(new Error('구성 파일을 불러오지 못했습니다: ' + name)); document.head.append(s); });
    if (!A[name]) throw new Error('구성 파일이 비어 있습니다: ' + name);
    const raw = b64bytes(A[name]); A[name] = null;
    return gz ? gunzip(raw) : raw;
  })();
}
let workerUrlP, cmapsP;
const workerUrl = () => workerUrlP ||= asset('worker').then(b => URL.createObjectURL(new Blob([b], { type: 'text/javascript' })));
const cmaps = () => cmapsP ||= asset('cmaps').then(b => JSON.parse(new TextDecoder().decode(b)));
class CMapFactory {
  constructor() { }
  async fetch({ name }) { const m = await cmaps(); if (!m[name]) throw new Error('CMap 없음: ' + name); return { cMapData: b64bytes(m[name]), isCompressed: true }; }
}
async function openPdf(bytes, name) {
  const web = new Worker(await workerUrl());
  const pw = new pdfjsLib.PDFWorker({ port: web });
  const kill = () => { try { pw.destroy(); } catch { } web.terminate(); };
  const task = pdfjsLib.getDocument({ data: bytes.slice(), worker: pw, CMapReaderFactory: CMapFactory, cMapUrl: 'cmaps/', cMapPacked: true, useWorkerFetch: false, isEvalSupported: false, enableXfa: false });
  task.onPassword = async (update, reason) => {
    const v = await dialog({ title: reason === pdfjsLib.PasswordResponses.INCORRECT_PASSWORD ? '비밀번호가 맞지 않습니다' : '비밀번호가 걸린 PDF', html: `<p><b>${esc(name || '')}</b> 파일의 열기 비밀번호를 입력하세요.</p>`, input: { type: 'password' }, buttons: [{ label: '취소', value: null }, { label: '열기', value: true, primary: true }] });
    if (v == null) task.destroy(); else update(v);
  };
  try { const doc = await task.promise; return { doc, kill }; }
  catch (e) { kill(); if (task.destroyed) { const er = new Error('취소됨'); er.name = 'Cancel'; throw er; } throw e; }
}

/* ---------- toast & dialog ---------- */
let toastT;
function toast(msg, ms = 2600) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), ms); }
function dialog({ title, html = '', buttons = [{ label: '확인', value: true, primary: true }], input = null, wide = false, onOpen = null }) {
  return new Promise(res => {
    const d = $('#dlg');
    d.classList.toggle('wide', wide);
    d.innerHTML = `<form class="dlg-f"><h2>${esc(title)}</h2><div class="dlg-b">${html}</div>${input ? `<input class="dlg-in" type="${input.type || 'text'}" value="${esc(input.value || '')}" placeholder="${esc(input.placeholder || '')}" autocomplete="off">` : ''}<div class="dlg-btns">${buttons.map((b, i) => `<button type="button" data-i="${i}" class="btn${b.primary ? ' pri' : ''}${b.danger ? ' danger' : ''}">${esc(b.label)}</button>`).join('')}</div></form>`;
    const inp = $('.dlg-in', d);
    const collect = () => { dialog.form = {}; $$('input,select,textarea', d).forEach(c => { if (!c.id && !c.name) return; const k = c.id || c.name; if (c.type === 'checkbox') dialog.form[k] = c.checked; else if (c.type === 'radio') { if (c.checked) dialog.form[c.name] = c.value; } else dialog.form[k] = c.value; }); };
    const done = v => { collect(); d.close(); d.onclick = null; res(v); };
    d.onclick = e => { const b = e.target.closest('.dlg-btns [data-i]'); if (!b) return; const bt = buttons[+b.dataset.i]; done(input && bt.value === true ? inp.value : bt.value); };
    d.oncancel = e => { e.preventDefault(); done(null); };
    $('form', d).onsubmit = e => { e.preventDefault(); const p = buttons.find(b => b.primary); done(input ? inp.value : p ? p.value : null); };
    d.showModal();
    onOpen?.(d, done);
    (inp || $('[autofocus]', d) || $('.pri', d) || $('button', d))?.focus();
  });
}
dialog.form = {};

/* ---------- file access: Windows app (native), File System Access, or plain files ---------- */
let DL = null;
if (window.claude?.use) window.claude.use('downloads').then(d => { DL = d; }).catch(() => { });
async function perm(h, mode = 'read') {
  if (!h?.queryPermission) return true;
  try { if ((await h.queryPermission({ mode })) === 'granted') return true; return (await h.requestPermission({ mode })) === 'granted'; } catch { return false; }
}
async function readEntry(e) {
  if (e.make && !e.bytes) e.bytes = await e.make();   // mail body / attachment converted to PDF on first open
  if (e.bytes) return e.bytes;
  if (e.native) return new Uint8Array(await NATIVE.read(e.native));
  let file = e.file;
  if (!file && e.handle) { if (!(await perm(e.handle, 'read'))) throw new Error('파일 읽기 권한이 없습니다'); file = await e.handle.getFile(); }
  if (!file) throw new Error('파일을 찾을 수 없습니다');
  return new Uint8Array(await file.arrayBuffer());
}
const canOverwrite = e => !!(e && !e.isNew && !e.img && !e.conv && (e.native || e.handle?.createWritable));   // a picture or HTML page is never overwritten with a PDF
async function overwrite(e, data) {
  if (e.native) return NATIVE.write(e.native, data);
  if (!(await perm(e.handle, 'readwrite'))) throw new Error('파일 쓰기 권한이 없습니다');
  const w = await e.handle.createWritable(); await w.write(data); await w.close();
}
async function download(name, data, mime) {
  const blob = new Blob([data], { type: mime });
  if (DL) { await DL.save({ filename: name, data: blob }); return; }
  const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 15000);
}
async function pickSaveTarget(name, desc = 'PDF', mime = 'application/pdf', ext = '.pdf') {
  if (NATIVE) { const p = await NATIVE.saveDialog(name, [{ name: desc, extensions: [ext.slice(1)] }]); return p ? { native: p, name: baseName(p) } : null; }
  if (window.showSaveFilePicker) {
    try { const handle = await showSaveFilePicker({ suggestedName: name, types: [{ description: desc, accept: { [mime]: [ext] } }] }); return { handle, name: handle.name }; }
    catch (e) { if (e.name === 'AbortError') return null; }
  }
  return { download: name, name };
}
async function writeTarget(t, data, mime) {
  if (t.native) await NATIVE.write(t.native, data);
  else if (t.handle) { const w = await t.handle.createWritable(); await w.write(data); await w.close(); }
  else await download(t.download, data, mime);
}
async function saveFile(name, data, mime, desc) {
  const ext = '.' + name.split('.').pop();
  const t = await pickSaveTarget(name, desc, mime, ext); if (!t) return false;
  try { await writeTarget(t, data, mime); toast(t.download ? '내려받기로 저장했습니다' : `${t.name}에 저장했습니다`); return true; }
  catch (e) { if (e?.code !== 'declined') toast('저장하지 못했습니다: ' + (e.message || e.code)); return false; }
}
async function copyText(text, html) {
  try {
    if (html && window.ClipboardItem) await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([text], { type: 'text/plain' }) })]);
    else await navigator.clipboard.writeText(text);
    toast('복사했습니다');
  } catch { toast('클립보드에 복사할 수 없습니다'); }
}
