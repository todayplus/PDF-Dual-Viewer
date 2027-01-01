/* ---------- shared state ---------- */
const COLORS = [
  { name: '노랑', hex: '#ffe14d', rgb: [255, 225, 77] },
  { name: '초록', hex: '#7ee08a', rgb: [126, 224, 138] },
  { name: '하늘', hex: '#7cc4ff', rgb: [124, 196, 255] },
  { name: '분홍', hex: '#ff8ec4', rgb: [255, 142, 196] },
  { name: '주황', hex: '#ffb35c', rgb: [255, 179, 92] },
];
const TERM_COLORS = [[255, 205, 0], [0, 190, 110], [40, 140, 255], [255, 70, 160], [255, 130, 0], [150, 90, 255], [0, 185, 200], [225, 50, 50]];
const colorName = rgb => { let best = 0, bd = 1e9; COLORS.forEach((c, i) => { const d = c.rgb.reduce((s, v, k) => s + (v - rgb[k]) ** 2, 0); if (d < bd) { bd = d; best = i; } }); return COLORS[best].name; };
const MAXP = 10;
if (LS.get('pmode', null) === null) LS.set('pmode', LS.get('layoutDef', 0) >= 2);   // v1.12.0 특허 업무 모드: 이전 버전을 쓰던 사용자는 켠 채(화면 그대로), 처음 쓰는 사용자는 끈 채 시작
if (LS.get('layoutDef', 0) < 2) { LS.set('layout', 'f'); LS.set('layoutDef', 2); }   // v1.5.1: '본원 고정 + 바꿔 보기' becomes the default once; the user's later choice is kept
const S = { layout: LS.get('layout', 'f'), n: DETACHED ? 1 : clamp(LS.get('npanes', 2), 1, MAXP), sizes: LS.get('sizes', null), sync: false, syncBase: [], color: LS.get('color', 0), kind: LS.get('kind', 'hl'), mode: null, night: LS.get('night', false), active: 0, dir: null, recent: [], overwrite: false, hlCur: null, selPane: null, jumpBoth: LS.get('jumpBoth', false), terms: LS.get('terms', []), termsOn: true, cmp: null, pmode: LS.get('pmode', false), sideW: clamp(+LS.get('sidew', 172) || 172, 110, 320), stripW: clamp(+LS.get('stripw', 148) || 148, 110, 320) };
const HAND = { space: false, used: false, t: 0 };   // 손 도구: Space를 누르고 있는 동안 / 휠 버튼 / 손 도구 모드(M)에서 끌어 화면 옮기기
const ENTRIES = new Map(); let KEYSEQ = 0;
const keyOf = e => { if (!e.key) { e.key = 'e' + (++KEYSEQ); ENTRIES.set(e.key, e); } return e.key; };
let panes = [];
let selId = null;
const draftKey = t => `draft:${t.entry?.name}|${t.entry?.img ? 'img' : t.entry?.conv ? 'conv' : t.bytes?.length}|${t.fp}`;   // a picture's PDF is remade on each open: its file ID (from the picture) is the stable part
function saveDraft(t) {
  if (!t.entry || t.entry.sample || t.entry.isNew) return;
  clearTimeout(t._dT); const key = draftKey(t);
  t._dT = setTimeout(() => { if (t.dirty) IDB.set(key, { hls: t.hls, removed: [...t.removed], at: Date.now() }); else IDB.del(key); }, 500);
}
const hasPending = t => t.removed.size > 0 || t.hls.some(h => !h.ref || h.mod);
function parseRange(v, n) {
  const out = new Set();
  for (const part of String(v || '').split(/[,\s]+/).filter(Boolean)) {
    const m = part.match(/^(\d*)\s*[-~]\s*(\d*)$/); let a, b;
    if (m) { a = m[1] ? +m[1] : 1; b = m[2] ? +m[2] : n; } else if (/^\d+$/.test(part)) a = b = +part; else continue;
    for (let k = Math.max(1, a); k <= Math.min(n, b); k++) out.add(k - 1);
  }
  return [...out].sort((x, y) => x - y);
}
function rangeStr(idx) {
  const s = [...idx].sort((a, b) => a - b), out = []; let a = null, p = null;
  for (const i of s) { if (a == null) { a = p = i; continue; } if (i === p + 1) { p = i; continue; } out.push(a === p ? `${a + 1}` : `${a + 1}-${p + 1}`); a = p = i; }
  if (a != null) out.push(a === p ? `${a + 1}` : `${a + 1}-${p + 1}`);
  return out.join(',');
}
function loadScript(src) { return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('불러오지 못했습니다: ' + src)); document.head.append(s); }); }
function addHlsTo(P, t, list) {
  if (!list.length) return;
  if (P.t === t) { P.addHls(list); return; }
  pushUndo(t, list.length > 1 ? `표시 ${list.length}개 추가` : '표시 추가');
  for (const h of list) t.hls.push({ id: uid(), ref: null, mod: false, note: '', label: '', k: 'hl', text: '', ...h });
  t.dirty = true; saveDraft(t); P.renderTabbar();
}

/* ---------- opening files and folders ---------- */
async function scanDir(dh, path = '', depth = 0, out = []) {
  for await (const [name, h] of dh.entries()) {
    if (out.length > 3000) break;
    if (h.kind === 'file' && isDocName(name)) out.push({ name, path, handle: h });
    else if (h.kind === 'directory' && depth < 3 && !name.startsWith('.')) await scanDir(h, path + name + '/', depth + 1, out);
  }
  return out;
}
function setDir(name, files, src = null) {
  files.sort((a, b) => natCmp(a.path + a.name, b.path + b.name));
  S.dir = { name, files, src };
  panes.forEach(p => { if (!p.fmenu.hidden) p.fillMenu(); });
}
async function loadDirHandle(dh) { toast('폴더를 읽는 중…', 8000); const files = await scanDir(dh); setDir(dh.name, files, dh); toast(`${dh.name} 폴더에서 ${docCount(files)}을 찾았습니다`); showLastDir({ name: dh.name, dh }); }
function docCount(files) { const m = files.filter(f => isMailName(f.name)).length; return `PDF ${files.length - m}개${m ? `·메일 ${m}개` : ''}`; }
async function loadNativeDir(dir) {
  const r = await NATIVE.scanFolder(dir); if (!r) { toast('폴더를 열 수 없습니다'); return false; }
  setDir(r.name, r.files.map(f => ({ name: f.name, path: f.path, native: f.full })), r.dir);
  LS.set('lastDirNative', r.dir); showLastDir({ name: r.name, native: r.dir });
  toast(`${r.name} 폴더에서 ${docCount(r.files)}을 찾았습니다`); return true;
}
async function pickFolder(P) {
  if (NATIVE) { const dir = await NATIVE.pickFolder(); if (dir && await loadNativeDir(dir)) P.openMenu(); return; }
  if (window.showDirectoryPicker) {
    try { const dh = await showDirectoryPicker({ id: 'pdv' }); await loadDirHandle(dh); IDB.set('lastDir', dh); P.openMenu(); return; }
    catch (e) { if (e.name === 'AbortError') return; }
  }
  const inp = $('#dirIn');
  inp.onchange = () => {
    const all = [...inp.files], files = all.filter(f => isDocName(f.name));
    const root = (all[0]?.webkitRelativePath || '').split('/')[0] || '선택한 폴더';
    setDir(root, files.map(f => { const parts = f.webkitRelativePath.split('/'); return { name: f.name, path: parts.slice(1, -1).map(s => s + '/').join(''), file: f }; }));
    inp.value = ''; toast(`${docCount(files)}을 찾았습니다`); P.openMenu();
  };
  inp.click();
}
async function pickEntries() {
  if (NATIVE) return (await NATIVE.openDialog() || []).map(p => ({ name: baseName(p), native: p, path: '' }));
  if (window.showOpenFilePicker) {
    try { return (await showOpenFilePicker({ multiple: true, types: [{ description: 'PDF·메일(eml)·그림·HTML·특허 문서(HLT)', accept: { 'application/pdf': ['.pdf'], 'message/rfc822': ['.eml'], 'image/*': ['.jpg', '.jpeg', '.jfif', '.png', '.gif', '.bmp', '.webp', '.tif', '.tiff'], 'text/html': ['.html', '.htm'], 'application/x-hlt': ['.hlt'] } }] })).map(h => ({ name: h.name, handle: h })); }
    catch (e) { if (e.name === 'AbortError') return []; }
  }
  return new Promise(res => { const inp = $('#fileIn'); inp.onchange = () => { const es = [...inp.files].map(f => ({ name: f.name, file: f })); inp.value = ''; res(es); }; inp.click(); });
}
async function pickFiles(P) { openList(P, await pickEntries()); }
/* first file goes to P; the rest fill empty panes, then new panes (up to MAXP), then tabs in P */
async function openList(P, es) {
  if (!es.length) return;
  if (es.length === 1) es[0].userOpen = true;      // one file dropped or opened: a patent spec may be split into body + drawings (43-spec)
  const n0 = panes.length;
  const first = await P.open(es[0]);
  for (const e of es.slice(1)) {
    let Q = panes.find(q => q !== P && !q.doc && !q.t?.loading);
    if (!Q && panes.length < MAXP) Q = addPane(true);
    await (Q || P).open(e);
  }
  if (first && P.t !== first && P.tabs.includes(first)) P.switchTo(first);
  if (panes.length > n0 && es.length > 1) toast(`파일 ${es.length}개를 열면서 창을 ${panes.length}개로 늘렸습니다`, 3500);
}
async function openPaths(paths) {
  const es = paths.filter(p => isDocName(p)).map(p => ({ name: baseName(p), native: p, path: '' }));
  if (!es.length) return;
  const P = panes.find(q => !q.doc && !q.t?.loading) || panes[S.active];
  openList(P, es);
}
async function onDrop(P, e) { const es = await dropEntries(e, P); if (es) openList(P, es); }
/* PDFs dropped from the file manager → entries; a dropped folder is loaded into the file lists instead (returns null) */
async function dropEntries(e, P = panes[S.active]) {
  if (NATIVE) {
    const paths = [...e.dataTransfer.files].map(f => NATIVE.pathOf(f)).filter(Boolean);
    for (const p of paths) if (!isDocName(p) && await loadNativeDir(p)) { P.openMenu(); return null; }
    const es = paths.filter(p => isDocName(p)).map(p => ({ name: baseName(p), native: p, path: '' }));
    if (!es.length) { toast('PDF·메일(eml)·그림·HTML·특허 문서(HLT) 파일만 열 수 있습니다'); return null; }
    return es;
  }
  const items = [...(e.dataTransfer.items || [])].filter(it => it.kind === 'file');
  const hp = items.map(it => (it.getAsFileSystemHandle ? it.getAsFileSystemHandle() : Promise.resolve(null)).catch(() => null));
  const files = items.map(it => it.getAsFile());
  const hs = await Promise.all(hp);
  const dir = hs.find(h => h?.kind === 'directory');
  if (dir) { await loadDirHandle(dir); IDB.set('lastDir', dir); P.openMenu(); return null; }
  const es = [];
  files.forEach((f, k) => { if (f && (isDocName(f.name) || f.type === 'application/pdf')) es.push({ name: f.name, file: f, handle: hs[k]?.kind === 'file' ? hs[k] : null }); });
  if (!es.length) { toast('PDF·메일(eml)·그림·HTML·특허 문서(HLT) 파일만 열 수 있습니다'); return null; }
  return es;
}
function addRecent(e) {
  if ((e?.img || e?.conv) && e.orig) e = e.orig;   // a picture or HTML page is kept as itself, not the PDF made from it
  if (!e || e.sample || e.isNew || e.norecent) return;
  S.recent = [e, ...S.recent.filter(x => !(x.name === e.name && (x.path || '') === (e.path || '') && (x.native || '') === (e.native || '')))].slice(0, 12);
  if (NATIVE) LS.set('recentNative', S.recent.filter(x => x.native).map(x => ({ name: x.name, native: x.native })));
  else IDB.set('recent', S.recent.filter(x => x.handle).map(x => ({ name: x.name, path: x.path || '', handle: x.handle })));
}
function showLastDir(d) { const b = $('#b-lastdir'); if (!d) { b.hidden = true; return; } b.hidden = false; $('span', b).textContent = d.name; b._d = d; }
async function reopenLastDir() {
  const d = $('#b-lastdir')._d; if (!d) return;
  if (d.native) { if (await loadNativeDir(d.native)) panes[S.active].openMenu(); return; }
  if (!(await perm(d.dh, 'read'))) { toast('폴더 접근 권한이 필요합니다'); return; }
  await loadDirHandle(d.dh); panes[S.active].openMenu();
}

/* ---------- outline ---------- */
async function loadOutline(t) {
  const ol = await t.doc?.getOutline().catch(() => null);
  t.outline = [];
  if (ol?.length) { const walk = (items, d) => items.map(it => { const id = t.outline.push(it) - 1; return `<button class="oi" style="padding-left:${10 + d * 14}px" data-o="${id}">${esc(it.title)}</button>` + (it.items?.length ? walk(it.items, d + 1) : ''); }).join(''); t.outlineHtml = walk(ol, 0); }
  if (t.pane.t === t && t.pane.sideTab === 'toc') t.pane.renderToc();
}
async function gotoOutline(P, id) {
  const t = P.t; let dest = t?.outline[id]?.dest; if (!dest) return;
  try {
    if (typeof dest === 'string') dest = await t.doc.getDestination(dest);
    if (!Array.isArray(dest)) return;
    const i = typeof dest[0] === 'object' ? await t.doc.getPageIndex(dest[0]) : dest[0];
    let y = null; if (dest[1]?.name === 'XYZ' && dest[3] != null) y = t.pages[i].vp.convertToViewportPoint(0, dest[3])[1];
    P.go(i, y == null ? null : y + P.view.clientHeight / 3 - 8);
  } catch (e) { console.warn(e); }
}

/* ---------- 식별번호 / 청구항 index and jumping ---------- */
const RX_PARA = /[【\[［]\s*(?:식별번호\s*)?(\d{4,5})\s*[】\]］]/g;
const RX_CLAIMS_HEAD = /^(what is claimed|claims?\s*:?$|i claim|we claim|the invention claimed is|权利要求书|特許請求の範囲|특허\s*청구의\s*범위|청구\s*범위)/i;
const RX_CLAIMS_END = /^(요\s*약\s*서?|요약|발명의\s*설명|명\s*세\s*서|도\s*면|도면의\s*간단한\s*설명|abstract|description|detailed description|brief description of (the )?drawings|要約書|明細書|说明书|摘要)\s*$/i;
function buildIndex(t) {
  return t.indexP ||= (async () => {
    await allText(t);
    const paras = new Map(), claims = new Map(), heads = []; let claimsOn = false;
    for (let i = 0; i < t.pages.length; i++) {
      const s = t.pages[i].tc?.str || '';
      for (const m of s.matchAll(RX_PARA)) { const n = +m[1]; if (!paras.has(n)) paras.set(n, { n, label: m[1], i, off: m.index, len: m[0].length }); }
      let off = 0;
      for (const line of s.split('\n')) {
        const L = line.trim(), lo = off + (line.length - line.trimStart().length), plain = L.replace(/[【】\[\]［］]/g, '').trim();
        let m, n = 0, len = 0;
        if ((m = L.match(/^【\s*(?:청구항|請求項)\s*(\d+)\s*】/))) { n = +m[1]; len = m[0].length; }
        else if ((m = L.match(/^청구항\s*(\d+)\s*(.*)$/)) && !/^(에|의|또는|내지|중|및|항|,|~|과|와|을|를|부터|까지|에서|으로|로)/.test(m[2])) { n = +m[1]; len = L.length - m[2].length; }
        else if (RX_CLAIMS_HEAD.test(plain)) { claimsOn = true; }
        else if (claimsOn && (m = L.match(/^(\d{1,3})\s*[.)．、]\s*\S/))) { n = +m[1]; len = m[0].length - 1; }
        else if ((m = L.match(/^claim\s+(\d+)\b/i))) { n = +m[1]; len = m[0].length; }
        if (RX_CLAIMS_END.test(plain)) heads.push({ i, off: lo });
        if (n && !claims.has(n)) claims.set(n, { n, i, off: lo, len });
        off += line.length + 1;
      }
    }
    const pos = (a, b) => a.i - b.i || a.off - b.off;
    const byPos = [...paras.values()].sort(pos), cByPos = [...claims.values()].sort(pos);
    t.index = { paras: [...paras.values()].sort((a, b) => a.n - b.n), claims: [...claims.values()].sort((a, b) => a.n - b.n), pmap: paras, cmap: claims, byPos, cByPos, heads };
    return t.index;
  })();
}
function parseJump(v) {
  v = v.replace(/\s+/g, ' ').trim(); let m;
  if ((m = v.match(/^(?:p|쪽|page)\s*\.?\s*(\d+)$/i)) || (m = v.match(/^(\d+)\s*쪽$/))) return { type: 'page', n: +m[1] };
  if ((m = v.match(/^(?:청구항|청|claim|cl|c|請求項)\s*(\d+)$/i))) return { type: 'claim', n: +m[1] };
  if ((m = v.match(/^[\[【［(]\s*(\d{1,5})\s*[\]】］)]$/)) || (m = v.match(/^(?:식별번호|단락|문단|para|¶)\s*(\d{1,5})$/i)) || (m = v.match(/^(0\d{3,4})$/))) return { type: 'para', n: +m[1] };
  if ((m = v.match(/^(\d+)$/))) return { type: 'page', n: +m[1] };
  return null;
}
async function jumpTo(P, type, n, both) {
  const go = async (Q, quiet) => {
    const t = Q.t; if (!t?.doc) return false;
    if (!t.index) { if (!quiet) Q.showLoad('번호 찾는 중…'); await buildIndex(t); Q.hideLoad(); if (Q.sideTab === 'toc') Q.renderToc(); }
    const hit = (type === 'claim' ? t.index.cmap : t.index.pmap).get(n);
    if (!hit) { if (!quiet) toast(`${type === 'claim' ? '청구항 ' + n : '식별번호 [' + String(n).padStart(4, '0') + ']'}을(를) 찾지 못했습니다`); else toast(`창 ${Q.i + 1}에는 해당 번호가 없습니다`); return false; }
    Q._quiet = performance.now() + 500;
    await Q.scrollToOff(t, hit.i, hit.off, hit.len);
    return true;
  };
  panes.forEach(q => { q._quiet = performance.now() + 500; });
  await go(P, false);
  if (both) for (const Q of P.others) if (Q.doc) await go(Q, true);
}
function paraAt(t, i, off) { let ans = ''; for (const p of t.index?.byPos || []) { if (p.i < i || (p.i === i && p.off <= off)) ans = p.label; else break; } return ans; }
function hlOffset(t, h) {
  const tc = t.pages[h.page]?.tc; if (!tc) return 0; const R = h.rects[0]; let best = 0, bd = Infinity;
  tc.raw.items.forEach((it, k) => { if (!it.str) return; const d = Math.abs(it.transform[5] - R[1]) * 3 + Math.abs(it.transform[4] - R[0]) * 0.2; if (d < bd) { bd = d; best = k; } });
  return tc.st[best] || 0;
}
function placeOf(t, i, off) {
  const ix = t.index, le = x => x.i < i || (x.i === i && x.off <= off);
  let p = null, c = null;
  for (const x of ix?.byPos || []) { if (le(x)) p = x; else break; }
  for (const x of ix?.cByPos || []) { if (le(x)) c = x; else break; }
  const end = c && ix.heads.find(h => (h.i > c.i || (h.i === c.i && h.off > c.off)) && le(h));
  const useC = c && !end && (!p || p.i < c.i || (p.i === c.i && p.off < c.off));
  return `${i + 1}쪽${useC ? ` 청구항 ${c.n}` : p ? ` [${p.label}]` : ''}`;
}

/* ---------- 구성요소 용어: colour every occurrence in both documents ---------- */
function saveTerms() { LS.set('terms', S.terms); }
async function scanTerms(t) {
  if (!t?.doc) return;
  if (!S.terms.length) { t.termHits = new Map(); return; }
  await allText(t);
  const hits = new Map();
  for (const term of S.terms) {
    const q = compact(term.text), arr = [];
    if (q) for (let i = 0; i < t.pages.length; i++) { const tc = t.pages[i].tc; if (!tc) continue; let from = 0, k; while ((k = tc.cs.indexOf(q, from)) !== -1) { arr.push({ i, s: tc.cm[k], e: tc.cm[k + q.length - 1] + 1 }); from = k + q.length; } }
    hits.set(term.id, arr);
  }
  t.termHits = hits;
  if (t.pane.t === t) t.pane.redrawMarks(t);
  renderTermPanel();
}
async function refreshTerms() { saveTerms(); await Promise.all(panes.flatMap(P => P.tabs.filter(t => t.doc).map(scanTerms))); renderTermPanel(); }
function addTerm(text) {
  text = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 60);
  if (!text) return;
  if (S.terms.some(x => compact(x.text) === compact(text))) { toast('이미 있는 용어입니다'); return; }
  const used = new Set(S.terms.map(x => x.c.join())); const c = TERM_COLORS.find(c => !used.has(c.join())) || TERM_COLORS[S.terms.length % TERM_COLORS.length];
  S.terms.push({ id: uid(), text, c: [...c], on: true }); S.termsOn = true;
  openTermPanel(); refreshTerms();
}
function openTermPanel() { $('#termpanel').hidden = false; $('#b-terms').setAttribute('aria-pressed', 'true'); renderTermPanel(); }
function closeTermPanel() { $('#termpanel').hidden = true; $('#b-terms').setAttribute('aria-pressed', 'false'); }
function renderTermPanel() {
  const el = $('#termpanel'); if (el.hidden) return;
  const cnts = id => panes.map((P, k) => { const t = P.t; if (!t?.doc) return ''; const h = t.termHits?.get(id); return `<button class="tcnt" data-tj="${id}:${k}" title="창 ${k + 1}에서 다음 위치로"><b>${k + 1}</b> ${h ? h.length : '…'}</button>`; }).join('');
  $('.tp-list', el).innerHTML = S.terms.length ? S.terms.map((x, n) => `<div class="tr1${x.on ? '' : ' off'}"><button class="tsw" data-tc="${x.id}" style="--c:${rgbCss(x.c)}" title="색 바꾸기" aria-label="색 바꾸기"></button><span class="tno">${n + 1}</span><span class="tt">${esc(x.text)}</span>${cnts(x.id)}<button class="ib sm" data-tv="${x.id}" title="${x.on ? '숨기기' : '보이기'}">${icon(x.on ? 'eye' : 'eyeoff')}</button><button class="ib sm" data-td="${x.id}" title="삭제">${icon('x')}</button></div>`).join('') : '<p class="none">비교할 구성요소 용어를 넣으면 두 문서에서 용어마다 다른 색으로 표시하고 개수를 셉니다.</p>';
  $('.tp-on', el).checked = S.termsOn;
}
async function termClick(e) {
  const g = a => e.target.closest(`[${a}]`)?.getAttribute(a);
  let id;
  if ((id = g('data-tc'))) { const x = S.terms.find(x => x.id === id); const k = TERM_COLORS.findIndex(c => c.join() === x.c.join()); x.c = [...TERM_COLORS[(k + 1) % TERM_COLORS.length]]; saveTerms(); renderTermPanel(); panes.forEach(P => P.redrawMarks()); }
  else if ((id = g('data-tv'))) { const x = S.terms.find(x => x.id === id); x.on = !x.on; saveTerms(); renderTermPanel(); panes.forEach(P => P.redrawMarks()); }
  else if ((id = g('data-td'))) { S.terms = S.terms.filter(x => x.id !== id); refreshTerms(); panes.forEach(P => P.redrawMarks()); }
  else if ((id = g('data-tj'))) {
    const [tid, k] = id.split(':'), P = panes[+k], t = P.t, hits = t?.termHits?.get(tid); if (!hits?.length) return;
    t._tj = t._tj || {}; const n = t._tj[tid] = ((t._tj[tid] ?? -1) + 1) % hits.length; const h = hits[n];
    panes.forEach(q => { q._quiet = performance.now() + 500; });
    await P.scrollToOff(t, h.i, h.s, h.e - h.s); toast(`창 ${+k + 1}: ${n + 1} / ${hits.length}`, 1200);
  }
  else if ((id = g('data-tp'))) {
    if (id === 'close') closeTermPanel();
    else if (id === 'hl') termsToHighlights();
    else if (id === 'table') tableDialog(S.active);
    else if (id === 'clear') { if (S.terms.length && await dialog({ title: '용어를 모두 지울까요?', buttons: [{ label: '취소', value: null }, { label: '모두 지우기', value: true, primary: true, danger: true }] })) { S.terms = []; refreshTerms(); panes.forEach(P => P.redrawMarks()); } }
  }
}
async function termsToHighlights() {
  if (!S.terms.some(x => x.on)) { toast('표시할 용어가 없습니다'); return; }
  const v = await dialog({ title: '용어를 표시로 저장', html: `<p>보이는 용어의 모든 위치를 형광 표시로 만들어 PDF에 저장할 수 있게 합니다. 구성 번호에는 용어 이름이 들어가 대비표에서 짝지어집니다.</p><div class="radios">${panes.filter(P => P.doc).map(P => `<label><input type="checkbox" id="w-${P.i}" checked> 창 ${P.i + 1} <small>${esc(P.t.name)}</small></label>`).join('')}</div><div class="radios"><label><input type="radio" name="kk" value="hl" checked> 형광</label><label><input type="radio" name="kk" value="ul"> 밑줄</label></div>`, buttons: [{ label: '취소', value: null }, { label: '표시 만들기', value: true, primary: true }] });
  if (!v) return;
  const kind = dialog.form.kk || 'hl'; let made = 0;
  for (const P of panes) {
    if (!dialog.form['w-' + P.i]) continue;
    const t = P.t; if (!t?.doc || !t.termHits) continue;
    if (t.encrypted) { toast('보안 설정된 PDF에는 표시를 저장할 수 없어 앱에만 보관됩니다', 3500); }
    P.showLoad('용어 위치를 표시로 만드는 중…');
    const list = [];
    for (const term of S.terms.filter(x => x.on)) {
      const hits = t.termHits.get(term.id) || [], by = new Map();
      for (const h of hits) { if (!by.has(h.i)) by.set(h.i, []); by.get(h.i).push(h); }
      for (const [i, hs] of by) {
        const rects = await measureRanges(t, i, hs);
        hs.forEach((h, k) => { if (!rects[k].length) return; const dup = t.hls.some(x => x.page === i && x.label === term.text && Math.abs(x.rects[0][0] - rects[k][0][0]) < 2 && Math.abs(x.rects[0][1] - rects[k][0][1]) < 2); if (!dup) list.push({ page: i, rects: rects[k], rgb: [...term.c], text: t.pages[i].tc.str.slice(h.s, h.e), label: term.text, k: kind }); });
      }
    }
    P.hideLoad(); addHlsTo(P, t, list); made += list.length;
  }
  toast(made ? `표시 ${made}개를 만들었습니다. 저장(Ctrl S)하면 PDF에 들어갑니다` : '새로 만들 표시가 없습니다', 3500);
}

/* ---------- 두 문서 비교 ---------- */
const TOK_RX = /[\p{L}\p{N}]+|[^\s\p{L}\p{N}]/gu;
async function compareDialog() {
  const av = panes.filter(P => P.doc);
  if (av.length < 2) { toast('비교하려면 두 창 이상에 문서를 여세요', 3500); return; }
  const da = S.cmp?.Pa.doc ? S.cmp.Pa.i : av[0].i;
  const db = S.cmp?.Pb.doc ? S.cmp.Pb.i : (av.find(P => P.i !== da && P.i === S.active) || av.find(P => P.i !== da)).i;
  const opt = sel => av.map(P => `<option value="${P.i}"${P.i === sel ? ' selected' : ''}>창 ${P.i + 1} · ${esc(P.t.name)}</option>`).join('');
  const v = await dialog({ title: '두 문서 비교', html: `<div class="pg2 cmpsel"><label>이전 문서 <select id="ca">${opt(da)}</select></label><label>바뀐 문서 <select id="cb">${opt(db)}</select></label></div><div class="radios"><label><input type="radio" name="scope" value="all" checked> 문서 전체</label><label><input type="radio" name="scope" value="claims"> 청구범위만</label><label><input type="radio" name="scope" value="pages"> 쪽 지정</label></div><div class="pg2"><label>이전 문서 쪽 <input id="ra" placeholder="예: 3-5"></label><label>바뀐 문서 쪽 <input id="rb" placeholder="예: 2-4"></label></div><p class="tip">지워진 글자는 이전 문서에 빨간 취소선, 새로 들어간 글자는 바뀐 문서에 초록 밑줄로 보입니다. 띄어쓰기·줄바꿈·대소문자 차이는 무시합니다.</p>`, buttons: [{ label: '취소', value: null }, { label: '비교 시작', value: true, primary: true }] });
  if (!v) return;
  const ia = +dialog.form.ca, ib = +dialog.form.cb;
  if (ia === ib) { toast('서로 다른 두 창을 고르세요'); return; }
  runCompare(dialog.form.scope || 'all', dialog.form.ra, dialog.form.rb, ia, ib);
}
function claimsSpan(t, ix) {
  if (!ix.claims.length) return null;
  const first = ix.claims.reduce((a, b) => (a.i < b.i || (a.i === b.i && a.off < b.off)) ? a : b);
  const last = ix.claims.reduce((a, b) => (a.i > b.i || (a.i === b.i && a.off > b.off)) ? a : b);
  const end = ix.heads.find(h => h.i > last.i || (h.i === last.i && h.off > last.off));
  return { start: { i: first.i, off: first.off }, end: end ? { i: end.i, off: end.off } : { i: t.pages.length - 1, off: Infinity } };
}
function tokens(t, sel) {
  const out = [], pages = sel.pages || Array.from({ length: sel.end.i - sel.start.i + 1 }, (_, k) => sel.start.i + k);
  for (const i of pages) {
    const s = t.pages[i].tc.str; let a = 0, b = s.length;
    if (sel.start && i === sel.start.i) a = sel.start.off;
    if (sel.end && i === sel.end.i) b = Math.min(b, sel.end.off);
    for (const m of s.slice(0, b).matchAll(TOK_RX)) if (m.index >= a) out.push({ w: m[0].toLowerCase(), raw: m[0], i, s: m.index, e: m.index + m[0].length });
  }
  return out;
}
function mergeRanges(list, str) {
  list.sort((x, y) => x.i - y.i || x.s - y.s); const out = [];
  for (const r of list) { const L = out[out.length - 1]; if (L && L.i === r.i && r.s - L.e <= 2 && !/\S/.test((str(r.i) || '').slice(L.e, r.s))) L.e = Math.max(L.e, r.e); else out.push({ ...r }); }
  return out;
}
function diffTokens(TA, TB, ta, tb) {
  const dmp = new diff_match_patch(); dmp.Diff_Timeout = 15;
  const dict = new Map(); let code = 0x100;
  const enc = T => { let s = ''; for (const x of T) { let c = dict.get(x.w); if (c === undefined) { if (code === 0xD800) code = 0xE000; if (code > 0xFFFD) throw new Error('문서가 너무 커서 한 번에 비교할 수 없습니다. 쪽 지정으로 범위를 줄여 주세요'); c = String.fromCharCode(code++); dict.set(x.w, c); } s += c; } return s; };
  const diffs = dmp.diff_main(enc(TA), enc(TB), false); dmp.diff_cleanupSemantic(diffs);
  const changes = []; let ia = 0, ib = 0, cur = null;
  for (const [op, txt] of diffs) {
    const n = txt.length;
    if (op === 0) { if (cur) changes.push(cur); cur = null; ia += n; ib += n; continue; }
    cur ||= { a0: ia, a1: ia, b0: ib, b1: ib };
    if (op === -1) { ia += n; cur.a1 = ia; } else { ib += n; cur.b1 = ib; }
  }
  if (cur) changes.push(cur);
  const strA = i => ta.pages[i].tc.str, strB = i => tb.pages[i].tc.str;
  for (const c of changes) {
    const A = TA.slice(c.a0, c.a1), B = TB.slice(c.b0, c.b1);
    c.textA = A.map(x => x.raw).join(' '); c.textB = B.map(x => x.raw).join(' ');
    let da = [], db = [];
    if (A.length && B.length && c.textA.length + c.textB.length < 3000) {
      const flat = T => { let s = ''; const map = []; T.forEach((x, k) => { if (k) { s += ' '; map.push(null); } for (let q = 0; q < x.raw.length; q++) { s += x.raw[q]; map.push({ i: x.i, s: x.s + q, e: x.s + q + 1 }); } }); return [s, map]; };
      const [sA, mA] = flat(A), [sB, mB] = flat(B), d = dmp.diff_main(sA, sB, false); dmp.diff_cleanupSemantic(d);
      let pa = 0, pb = 0;
      for (const [op, txt] of d) { const n = txt.length; if (op === 0) { pa += n; pb += n; } else if (op === -1) { for (let q = 0; q < n; q++) if (mA[pa + q]) da.push(mA[pa + q]); pa += n; } else { for (let q = 0; q < n; q++) if (mB[pb + q]) db.push(mB[pb + q]); pb += n; } }
    } else { da = A.map(x => ({ i: x.i, s: x.s, e: x.e })); db = B.map(x => ({ i: x.i, s: x.s, e: x.e })); }
    c.del = mergeRanges(da, strA); c.ins = mergeRanges(db, strB);
    const ra = TA[c.a0] || TA[c.a0 - 1], rb = TB[c.b0] || TB[c.b0 - 1];
    c.pa = c.del[0] || (ra && { i: ra.i, s: ra.s }); c.pb = c.ins[0] || (rb && { i: rb.i, s: rb.s });
  }
  return changes.filter(c => c.del.length || c.ins.length);
}
async function runCompare(scope, ra, rb, ia = 0, ib = 1) {
  const A = panes[ia], B = panes[ib], ta = A?.t, tb = B?.t, P = panes[S.active];
  if (!ta?.doc || !tb?.doc) { toast('비교할 두 창에 문서를 여세요'); return; }
  if (effLayout() === 'f') showRight(ia === 0 ? B : A);
  endCompare(true);
  P.showLoad('비교할 글자 읽는 중…');
  try {
    await Promise.all([allText(ta), allText(tb)]);
    const sel = async (t, r) => {
      if (scope === 'pages') { const ix = parseRange(r, t.pages.length); return { pages: ix.length ? ix : t.pages.map((_, i) => i) }; }
      if (scope === 'claims') { const sp = claimsSpan(t, await buildIndex(t)); if (!sp) throw new Error(`${t.name}에서 청구범위를 찾지 못했습니다`); return sp; }
      return { pages: t.pages.map((_, i) => i) };
    };
    const TA = tokens(ta, await sel(ta, ra)), TB = tokens(tb, await sel(tb, rb));
    if (!TA.length || !TB.length) throw new Error('비교할 글자가 없습니다. 스캔본이면 먼저 글자 인식(OCR)을 하세요');
    P.showLoad(`차이 계산 중… (${TA.length.toLocaleString()} / ${TB.length.toLocaleString()}단어)`); await sleep(40);
    const changes = diffTokens(TA, TB, ta, tb);
    ta.diff = new Map(); tb.diff = new Map();
    const put = (m, r, k, ci) => { if (!m.has(r.i)) m.set(r.i, []); m.get(r.i).push({ s: r.s, e: r.e, k, ci }); };
    changes.forEach((c, ci) => { for (const r of c.del) put(ta.diff, r, 'del', ci); for (const r of c.ins) put(tb.diff, r, 'ins', ci); });
    S.cmp = { Pa: A, Pb: B, ta, tb, changes, idx: changes.length ? 0 : -1, scope };
    $('#cmpbar').hidden = false; updCmpBar();
    A.redrawMarks(ta); B.redrawMarks(tb);
    P.hideLoad();
    if (changes.length) gotoChange(0); else toast('두 문서의 글자가 같습니다');
  } catch (e) { toast('비교하지 못했습니다: ' + e.message, 5000); }
  finally { P.hideLoad(); }
}
function updCmpBar() {
  const C = S.cmp, b = $('#cmpbar'); if (!C) { b.hidden = true; return; }
  const sc = { all: '전체', claims: '청구범위', pages: '지정한 쪽' }[C.scope];
  $('.cb-t', b).innerHTML = `<b>비교</b> <span class="cb-p">${C.Pa.i + 1}</span><span class="cb-n">${esc(C.ta.name)}</span> → <span class="cb-p">${C.Pb.i + 1}</span><span class="cb-n">${esc(C.tb.name)}</span> <span class="cb-s">${sc}</span>`;
  $('.cb-c', b).textContent = C.changes.length ? `${C.idx + 1} / ${C.changes.length}곳` : '차이 없음';
}
async function gotoChange(idx) {
  const C = S.cmp; if (!C?.changes.length) return;
  C.idx = (idx + C.changes.length) % C.changes.length; const c = C.changes[C.idx], A = C.Pa, B = C.Pb;
  panes.forEach(q => { q._quiet = performance.now() + 600; });
  if (A.t === C.ta && c.pa) await A.scrollToOff(C.ta, c.pa.i, c.pa.s, 0, false);
  if (B.t === C.tb && c.pb) await B.scrollToOff(C.tb, c.pb.i, c.pb.s, 0, false);
  A.redrawMarks(C.ta); B.redrawMarks(C.tb); updCmpBar();
}
function endCompare(silent) {
  const C = S.cmp; if (!C) return;
  C.ta.diff = null; C.tb.diff = null; S.cmp = null; $('#cmpbar').hidden = true;
  panes.forEach(P => P.redrawMarks());
}
async function changeList() {
  const C = S.cmp; if (!C) return;
  await Promise.all([buildIndex(C.ta), buildIndex(C.tb)]);
  const cut = s => s.length > 140 ? s.slice(0, 140) + '…' : s;
  const rows = C.changes.map((c, k) => `<tr data-ci="${k}"${k === C.idx ? ' class="cur"' : ''}><td>${k + 1}</td><td>${c.pa ? esc(placeOf(C.ta, c.pa.i, c.pa.s)) : ''}</td><td class="del">${esc(cut(c.del.map(r => C.ta.pages[r.i].tc.str.slice(r.s, r.e)).join(' ') || ''))}</td><td class="ins">${esc(cut(c.ins.map(r => C.tb.pages[r.i].tc.str.slice(r.s, r.e)).join(' ') || ''))}</td></tr>`).join('');
  const md = '| # | 위치 | 지워짐 | 추가됨 |\n|---|---|---|---|\n' + C.changes.map((c, k) => `| ${k + 1} | ${c.pa ? placeOf(C.ta, c.pa.i, c.pa.s) : ''} | ${c.del.map(r => C.ta.pages[r.i].tc.str.slice(r.s, r.e)).join(' ').replace(/\|/g, '/')} | ${c.ins.map(r => C.tb.pages[r.i].tc.str.slice(r.s, r.e)).join(' ').replace(/\|/g, '/')} |`).join('\n');
  const v = await dialog({ title: `바뀐 곳 ${C.changes.length}곳`, wide: true, html: `<div class="tscroll"><table class="ctab clist"><thead><tr><th>#</th><th>위치(이전 문서)</th><th>지워짐</th><th>추가됨</th></tr></thead><tbody>${rows}</tbody></table></div>`, buttons: [{ label: '닫기', value: null }, { label: '목록 복사', value: 'copy', primary: true }], onOpen: (d, done) => { $('tbody', d).onclick = e => { const tr = e.target.closest('[data-ci]'); if (tr) { done(null); gotoChange(+tr.dataset.ci); } }; } });
  if (v === 'copy') copyText(md);
}
async function changesToHighlights() {
  const C = S.cmp; if (!C?.changes.length) return;
  const v = await dialog({ title: '바뀐 곳을 표시로 남기기', html: '<p>이전 문서의 지워진 글자는 빨간 취소선, 바뀐 문서의 추가된 글자는 초록 밑줄 표시로 만듭니다. 저장(Ctrl S)하면 각 PDF에 들어갑니다.</p>', buttons: [{ label: '취소', value: null }, { label: '표시 만들기', value: true, primary: true }] });
  if (!v) return;
  for (const [P, t, key, rgb, kind] of [[C.Pa, C.ta, 'del', [230, 30, 60], 'so'], [C.Pb, C.tb, 'ins', [0, 160, 90], 'ul']]) {
    P.showLoad('표시 만드는 중…');
    const by = new Map();
    C.changes.forEach((c, ci) => { for (const r of c[key]) { if (!by.has(r.i)) by.set(r.i, []); by.get(r.i).push({ ...r, ci }); } });
    const list = [];
    for (const [i, rs] of by) { const rects = await measureRanges(t, i, rs); rs.forEach((r, k) => { if (rects[k].length) list.push({ page: i, rects: rects[k], rgb, k: kind, text: t.pages[i].tc.str.slice(r.s, r.e), label: `변경${r.ci + 1}` }); }); }
    P.hideLoad(); addHlsTo(P, t, list);
  }
  toast('표시를 만들었습니다. 각 창에서 저장하면 PDF에 들어갑니다', 3500);
}

/* ---------- 대비표: 본원 + 인용발명 1..n ---------- */
async function tableRows(pri, opt) {
  const P0 = panes[pri], cites = panes.filter(P => P !== P0 && P.doc);
  const ts = [P0?.t?.doc ? P0.t : null, ...cites.map(P => P.t)];
  for (const t of ts) if (t) { await t.pane.fillTexts(t); await buildIndex(t); }
  const cell = (t, h) => `${h.text || '(영역)'} — ${placeOf(t, h.page, hlOffset(t, h))}`;
  const lists = ts.map(t => t ? t.pane.sorted(t) : []);
  const termNames = new Set(S.terms.map(x => x.text)), rows = [];
  if (opt.lab) {
    const labels = [...new Set(lists.flat().map(h => h.label).filter(l => l && !(opt.term && termNames.has(l)) && !/^변경\d+$/.test(l)))].sort(natCmp);
    for (const l of labels) { const hs = lists.map(L => L.filter(h => h.label === l)); rows.push({ key: l, cells: hs.map((L, k) => L.map(h => cell(ts[k], h))), note: hs.flat().map(h => h.note).filter(Boolean).join(' / ') }); }
  }
  if (opt.term) for (const x of S.terms.filter(x => x.on)) {
    const loc = t => { if (!t?.doc) return []; const hs = t.termHits?.get(x.id) || []; const ps = [...new Set(hs.map(h => placeOf(t, h.i, h.s)))]; return ps.length ? [`${hs.length}곳: ${ps.slice(0, 10).join(', ')}${ps.length > 10 ? ` 외 ${ps.length - 10}곳` : ''}`] : ['없음']; };
    rows.push({ key: x.text, cells: ts.map(loc), note: '' });
  }
  if (opt.unl) lists.forEach((L, k) => { for (const h of L.filter(h => !h.label)) rows.push({ key: '', cells: ts.map((_, j) => j === k ? [cell(ts[k], h)] : []), note: h.note || '' }); });
  return { rows, names: ts.map(t => t?.name || '(없음)'), panesNo: [P0.i, ...cites.map(P => P.i)] };
}
const tableHead = d => ['구성', `본원: ${d.names[0]}`, ...d.names.slice(1).map((n, k) => `인용발명 ${k + 1}: ${n}`), '메모', '대비 결과'];
function tableHtml(d, inline) {
  const st = inline ? ' style="border:1px solid #888;padding:4px 6px;vertical-align:top"' : '', th = inline ? ' style="border:1px solid #888;padding:4px 6px;background:#e8f0f3;font-weight:bold"' : '';
  return `<table class="ctab"${inline ? ' style="border-collapse:collapse;font-size:10pt"' : ''}><thead><tr>${tableHead(d).map(h => `<th${th}>${esc(h)}</th>`).join('')}</tr></thead><tbody>${d.rows.map(r => `<tr><td${st}>${esc(r.key)}</td>${r.cells.map(a => `<td${st}>${a.map(esc).join('<br>')}</td>`).join('')}<td${st}>${esc(r.note)}</td><td${st}></td></tr>`).join('')}</tbody></table>`;
}
async function tableDialog(pri = 0) {
  if (!panes.some(P => P.doc)) { toast('먼저 문서를 여세요'); return; }
  if (!panes[pri]?.doc) pri = panes.find(P => P.doc).i;
  let opt = { pri, lab: true, unl: false, term: S.terms.length > 0 }, data = null;
  const draw = async d => { data = await tableRows(opt.pri, opt); $('.tprev', d).innerHTML = data.rows.length ? tableHtml(data) : '<p class="none">표에 넣을 내용이 없습니다. 표시를 누르고 <b>구성 번호</b>(예: 1, 1-2)를 넣으면 모든 창의 같은 번호끼리 한 줄로 짝지어집니다. 용어 하이라이트를 쓰면 용어별 위치도 들어갑니다.</p>'; };
  const av = panes.filter(P => P.doc);
  const v = await dialog({
    title: '대비표', wide: true,
    html: `<div class="topts"><label>본원 <select id="o-pri">${av.map(P => `<option value="${P.i}"${P.i === pri ? ' selected' : ''}>창 ${P.i + 1} · ${esc(P.t.name)}</option>`).join('')}</select></label><span class="sep2"></span><label><input type="checkbox" id="o-lab" checked> 구성 번호 표시</label><label><input type="checkbox" id="o-term"${opt.term ? ' checked' : ''}> 용어 위치</label><label><input type="checkbox" id="o-unl"> 번호 없는 표시</label></div><div class="tscroll tprev"><p class="none">만드는 중…</p></div><p class="tip">본원을 뺀 나머지 창의 문서가 창 번호 순서대로 인용발명 1, 2, 3…이 됩니다. 표 복사 후 한글·워드·엑셀에 붙여 넣으면 표 그대로 들어갑니다.</p>`,
    buttons: [{ label: '닫기', value: null }, { label: '엑셀 저장', value: 'xlsx' }, { label: '표 복사', value: 'copy', primary: true }],
    onOpen: d => { $('.topts', d).onchange = () => { opt = { pri: +$('#o-pri', d).value, lab: $('#o-lab', d).checked, term: $('#o-term', d).checked, unl: $('#o-unl', d).checked }; draw(d); }; draw(d); }
  });
  if (!v || !data) return;
  const head = tableHead(data), body = data.rows.map(r => [r.key, ...r.cells.map(a => a.join('\n')), r.note, '']);
  if (v === 'copy') {
    const tsv = [head, ...body].map(r => r.map(c => /[\t\n"]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c).join('\t')).join('\n');
    copyText(tsv, `<meta charset="utf-8">${tableHtml(data, true)}`);
  } else {
    const n = data.names.length;
    saveFile(`대비표_${stem(data.names[0]).slice(0, 30)}.xlsx`, xlsx([head, ...body], [12, 46, ...Array(n - 1).fill(n > 3 ? 36 : 44), 26, 14]), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Excel');
  }
}
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = u => { let c = 0xFFFFFFFF; for (let i = 0; i < u.length; i++) c = CRC[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
function zipStore(files) {
  const enc = new TextEncoder(), parts = [], cent = []; let off = 0;
  const d = new Date(), dt = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate(), tm = (d.getHours() << 11) | (d.getMinutes() << 5);
  for (const f of files) {
    const name = enc.encode(f.name), data = typeof f.data === 'string' ? enc.encode(f.data) : f.data, crc = crc32(data), sz = data.length;
    const lh = new DataView(new ArrayBuffer(30));
    [[0, 0x04034b50, 4], [4, 20, 2], [6, 0x0800, 2], [8, 0, 2], [10, tm, 2], [12, dt, 2], [14, crc, 4], [18, sz, 4], [22, sz, 4], [26, name.length, 2], [28, 0, 2]].forEach(([o, v, n]) => n === 4 ? lh.setUint32(o, v, true) : lh.setUint16(o, v, true));
    parts.push(new Uint8Array(lh.buffer), name, data);
    const ch = new DataView(new ArrayBuffer(46));
    [[0, 0x02014b50, 4], [4, 20, 2], [6, 20, 2], [8, 0x0800, 2], [10, 0, 2], [12, tm, 2], [14, dt, 2], [16, crc, 4], [20, sz, 4], [24, sz, 4], [28, name.length, 2], [30, 0, 2], [32, 0, 2], [34, 0, 2], [36, 0, 2], [38, 0, 4], [42, off, 4]].forEach(([o, v, n]) => n === 4 ? ch.setUint32(o, v, true) : ch.setUint16(o, v, true));
    cent.push(new Uint8Array(ch.buffer), name);
    off += 30 + name.length + sz;
  }
  const cs = cent.reduce((s, a) => s + a.length, 0), end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, cs, true); end.setUint32(16, off, true);
  const all = [...parts, ...cent, new Uint8Array(end.buffer)], out = new Uint8Array(all.reduce((s, a) => s + a.length, 0)); let p = 0;
  for (const a of all) { out.set(a, p); p += a.length; }
  return out;
}
function xlsx(rows, widths) {
  const x = s => String(s ?? '').replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const col = n => { let s = ''; n++; while (n) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; };
  const NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main', R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const sheet = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="${NS}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${widths.map((w, k) => `<col min="${k + 1}" max="${k + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${rows.map((r, ri) => `<row r="${ri + 1}">${r.map((v, ci) => `<c r="${col(ci)}${ri + 1}" t="inlineStr" s="${ri ? 1 : 2}"><is><t xml:space="preserve">${x(v)}</t></is></c>`).join('')}</row>`).join('')}</sheetData></worksheet>`;
  const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="${NS}"><fonts count="2"><font><sz val="10"/><name val="맑은 고딕"/></font><font><b/><sz val="10"/><name val="맑은 고딕"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFDFF1F7"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color rgb="FF999999"/></left><right style="thin"><color rgb="FF999999"/></right><top style="thin"><color rgb="FF999999"/></top><bottom style="thin"><color rgb="FF999999"/></bottom><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf><xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf></cellXfs></styleSheet>`;
  return zipStore([
    { name: '[Content_Types].xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>` },
    { name: '_rels/.rels', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>` },
    { name: 'xl/workbook.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="${NS}" xmlns:r="${R}"><sheets><sheet name="대비표" sheetId="1" r:id="rId1"/></sheets></workbook>` },
    { name: 'xl/_rels/workbook.xml.rels', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${R}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${R}/styles" Target="styles.xml"/></Relationships>` },
    { name: 'xl/worksheets/sheet1.xml', data: sheet },
    { name: 'xl/styles.xml', data: styles },
  ]);
}

/* ---------- 쪽 추출 / PDF 합치기 ---------- */
function markupFilter(pd, drop) {
  detachAnnots(pd);
  if (!drop) return;
  for (const pg of pd.getPages()) { const an = pg.node.Annots(); if (!an) continue; for (let k = an.size() - 1; k >= 0; k--) { const d = pd.context.lookup(an.get(k)); const st = d instanceof PL.PDFDict ? d.get(PL.PDFName.of('Subtype'))?.toString() : ''; if (['/Highlight', '/Underline', '/StrikeOut'].includes(st)) an.remove(k); } }
}
async function docBytes(t, withHl) { return withHl && hasPending(t) ? (await t.pane.build(t)).out : t.bytes; }
async function extractDialog(P) {
  const t = P.t; if (!t?.doc) return;
  if (t.encrypted) { toast('보안 설정된 PDF는 쪽을 추출할 수 없습니다'); return; }
  const v = await dialog({ title: '쪽 추출', html: `<p>새 PDF로 꺼낼 쪽을 적으세요. 예: <b>1-3, 5, 8-</b> (전체 ${t.pages.length}쪽) · 미리보기에서 Ctrl·Shift를 누르고 썸네일을 눌러 고를 수도 있습니다.</p><label class="chk"><input type="checkbox" id="x-hl" checked> 표시(형광·밑줄·메모) 포함</label>`, input: { value: t.thumbSel.size ? rangeStr(t.thumbSel) : String(t.cur + 1) }, buttons: [{ label: '취소', value: null }, { label: '추출', value: true, primary: true }] });
  if (v == null) return;
  const idx = parseRange(v, t.pages.length); if (!idx.length) { toast('쪽 범위를 확인해 주세요'); return; }
  P.showLoad('쪽 추출 중…');
  try {
    const withHl = dialog.form['x-hl'] !== false;
    const sd = await PL.PDFDocument.load(await docBytes(t, withHl), { updateMetadata: false }); markupFilter(sd, !withHl);
    const out = await PL.PDFDocument.create(); (await out.copyPages(sd, idx)).forEach(p => out.addPage(p));
    const bytes = await out.save();
    P.hideLoad(); t.thumbSel.clear(); P.renderThbar();
    await P.open({ name: `${stem(t.name)}_${rangeStr(idx).replace(/,/g, '_')}쪽.pdf`, bytes, isNew: true });
    toast('추출한 쪽을 새 탭으로 열었습니다. 저장(Ctrl S)하면 파일이 됩니다', 3500);
  } catch (e) { toast('추출하지 못했습니다: ' + e.message, 4500); }
  finally { P.hideLoad(); }
}
async function mergeDialog(P) {
  const items = []; for (const Q of panes) for (const t of Q.tabs) if (t.doc) items.push({ t, name: t.name, side: `창 ${Q.i + 1}`, on: true, n: t.pages.length });
  const draw = d => { $('.mlist', d).innerHTML = items.length ? items.map((x, k) => `<div class="mrow"><label class="chk"><input type="checkbox" data-mo="${k}"${x.on ? ' checked' : ''}> <span>${esc(x.name)}</span></label><span class="ms">${x.side} · ${x.n}쪽</span><button type="button" class="ib sm" data-mu="${k}" title="위로">${icon('up')}</button><button type="button" class="ib sm" data-md="${k}" title="아래로">${icon('down')}</button></div>`).join('') : '<p class="none">합칠 문서를 추가하세요.</p>'; };
  const v = await dialog({
    title: 'PDF 합치기',
    html: `<p>합칠 문서와 순서를 고르세요. 결과는 새 탭으로 열리고, 저장(Ctrl S)하면 파일이 됩니다.</p><div class="mlist"></div><div class="mfoot"><button type="button" class="btn sm m-add">${icon('plus')}파일 추가</button><label class="chk"><input type="checkbox" id="m-hl" checked> 표시 포함</label></div>`,
    buttons: [{ label: '취소', value: null }, { label: '합치기', value: true, primary: true }],
    onOpen: d => {
      draw(d);
      d.addEventListener('click', async e => {
        const g = a => e.target.closest(`[${a}]`)?.getAttribute(a);
        let k;
        if ((k = g('data-mu')) != null && +k > 0) { [items[k - 1], items[k]] = [items[k], items[k - 1]]; draw(d); }
        else if ((k = g('data-md')) != null && +k < items.length - 1) { [items[+k + 1], items[k]] = [items[k], items[+k + 1]]; draw(d); }
        else if (e.target.closest('.m-add')) { for (const en of await pickEntries()) { try { const b = await readEntry(en); items.push({ bytes: b, name: en.name, side: '추가 파일', on: true, n: '?' }); } catch { } } draw(d); }
      });
      d.addEventListener('change', e => { const k = e.target.dataset.mo; if (k != null) items[k].on = e.target.checked; });
    }
  });
  if (!v) return;
  const withHl = dialog.form['m-hl'] !== false, use = items.filter(x => x.on);
  if (use.length < 2) { toast('두 개 이상 고르세요'); return; }
  P.showLoad('합치는 중…'); const skipped = [];
  try {
    const out = await PL.PDFDocument.create();
    for (const x of use) {
      try {
        if (x.t?.encrypted) throw 0;
        const d = await PL.PDFDocument.load(x.t ? await docBytes(x.t, withHl) : x.bytes, { updateMetadata: false });
        markupFilter(d, !withHl);
        (await out.copyPages(d, d.getPageIndices())).forEach(p => out.addPage(p));
      } catch { skipped.push(x.name); }
    }
    if (!out.getPageCount()) throw new Error('합칠 수 있는 문서가 없습니다');
    const bytes = await out.save();
    P.hideLoad();
    await P.open({ name: `합본_${stem(use[0].name).slice(0, 20)}_외${use.length - 1}개.pdf`, bytes, isNew: true });
    toast(skipped.length ? `보안 설정 등으로 빠진 문서: ${skipped.join(', ')}` : `${use.length}개 문서를 합쳤습니다. 저장(Ctrl S)하면 파일이 됩니다`, 4500);
  } catch (e) { toast('합치지 못했습니다: ' + e.message, 4500); }
  finally { P.hideLoad(); }
}

/* ---------- 글자 인식 (OCR, tesseract) ---------- */
const OCR = { worker: null, langs: '', engineP: null, logger: null };
const OCR_LANGS = [['kor', '한국어', true], ['eng', '영어', true], ['jpn', '일본어', false], ['chi_sim', '중국어 간체', false]];
async function ocrLangData(code) {
  if (code === 'kor') return asset('ocrKor', false);
  if (code === 'eng') return asset('ocrEng', false);
  const r = await fetch(`https://cdn.jsdelivr.net/npm/@tesseract.js-data/${code}/4.0.0_best_int/${code}.traineddata.gz`).catch(() => null);
  if (!r?.ok) throw new Error(`${code} 언어 자료를 내려받지 못했습니다(인터넷 연결 필요)`);
  return new Uint8Array(await r.arrayBuffer());
}
const ocrEngineUrl = () => (OCR.engineP ||= asset('ocrEngine').then(b => URL.createObjectURL(new Blob([b], { type: 'text/javascript' }))));
async function ocrWorker(langs) {
  if (OCR.worker && OCR.langs === langs) return OCR.worker;
  if (OCR.worker) { await OCR.worker.terminate().catch(() => { }); OCR.worker = null; }
  if (!window.Tesseract) await loadScript('lib/tesseract.min.js');
  const engine = await ocrEngineUrl();
  const data = [];
  for (const code of langs.split('+')) data.push({ code, data: await ocrLangData(code) });
  const w = await window.Tesseract.createWorker(data, 1, { workerPath: engine, workerBlobURL: false, corePath: 'embedded.wasm.js', cacheMethod: 'none', gzip: true, logger: m => OCR.logger?.(m), errorHandler: e => console.warn(e) });
  OCR.worker = w; OCR.langs = langs;
  return w;
}
async function ocrPage(t, i, w, quality) {
  const p = t.pages[i], base = p.proxy.getViewport({ scale: 1, rotation: p.proxy.rotate });
  await pageIsScan(p).catch(() => { });
  // a low-resolution picture (screenshot, phone capture: long side ≤ 3000 px) is read at 1.5–2× its own pixels — tiny screen text needs it;
  // big scans keep the usual scale
  const ppt = p.ptpx > 0 ? 1 / Math.sqrt(p.ptpx) : 0, own = ppt && Math.max(base.width, base.height) * ppt <= 3000 ? (quality === 'high' ? 2 : 1.5) * ppt : 0;
  const sc = Math.min(Math.max(quality === 'high' ? 3.3 : 2.4, own), 4600 / Math.max(base.width, base.height));
  const vp = p.proxy.getViewport({ scale: sc, rotation: p.proxy.rotate });
  const cv = document.createElement('canvas'); cv.width = Math.ceil(vp.width); cv.height = Math.ceil(vp.height);
  const ctx = hiq(cv.getContext('2d', { alpha: false })); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height);
  await p.proxy.render({ canvasContext: ctx, viewport: vp, annotationMode: pdfjsLib.AnnotationMode.DISABLE }).promise;
  const { data } = await w.recognize(cv, {}, { blocks: true, text: false });
  cv.width = cv.height = 0;
  const items = [];
  for (const b of data.blocks || []) for (const para of b.paragraphs || []) for (const line of para.lines || []) {
    const CJK = /[\u1100-\u11ff\u3040-\u30ff\u3130-\u318f\u3400-\u9fff\uac00-\ud7af\uff00-\uffef【】「」『』（）]/;
    const ws = [], raw = (line.words || []).filter(x => x.text.trim() && x.confidence > 20);
    const med = a => { const s = [...a].sort((p, q) => p - q); return s.length ? s[s.length >> 1] : 0; };
    const H = med(raw.map(x => x.bbox.y1 - x.bbox.y0)) || 10;
    const gaps = []; for (let k = 1; k < raw.length; k++) if (CJK.test(raw[k - 1].text.trim().slice(-1)) && CJK.test(raw[k].text.trim()[0])) gaps.push(raw[k].bbox.x0 - raw[k - 1].bbox.x1);
    const gm = Math.max(0, med(gaps)), thr = Math.min(0.4 * H, Math.max(gm * 2, gm + 0.12 * H));
    for (const x of raw) {
      const g = ws[ws.length - 1], tx = x.text.trim();
      if (g && x.bbox.x0 - g.bbox.x1 < thr && CJK.test(g.text.slice(-1)) && CJK.test(tx[0])) { g.text += tx; g.bbox = { x0: g.bbox.x0, y0: Math.min(g.bbox.y0, x.bbox.y0), x1: x.bbox.x1, y1: Math.max(g.bbox.y1, x.bbox.y1) }; }
      else ws.push({ text: tx, bbox: { ...x.bbox } });
    }
    ws.forEach((wd, k) => {
      const bb = wd.bbox, nx = ws[k + 1]?.bbox, h = Math.max(4, bb.y1 - bb.y0);
      const x1 = nx && nx.x0 > bb.x1 && nx.x0 - bb.x1 < h * 3 ? nx.x0 : bb.x1, yb = bb.y1 + h * 0.1;
      const [ax, ay] = vp.convertToPdfPoint(bb.x0, yb), [bx, by] = vp.convertToPdfPoint(x1, yb), [cx, cy] = vp.convertToPdfPoint(bb.x0, yb - h * 1.12);
      const len = Math.hypot(bx - ax, by - ay) || 1, fh = Math.hypot(cx - ax, cy - ay), ux = (bx - ax) / len, uy = (by - ay) / len;
      items.push({ str: wd.text.trim() + (k < ws.length - 1 ? ' ' : ''), dir: 'ltr', width: len, height: fh, transform: [ux * fh, uy * fh, -uy * fh, ux * fh, ax, ay], fontName: 'ocr', hasEOL: k === ws.length - 1 });
    });
  }
  return { items, styles: { ocr: { fontFamily: 'sans-serif', ascent: 0.88, descent: -0.12, vertical: false } }, lang: 'ko' };
}
async function ocrDialog(P) {
  const t = P.t; if (!t?.doc) return;
  const v = await dialog({
    title: '글자 인식 (OCR)',
    html: `<p>스캔한 쪽의 글자를 이 PC에서 인식합니다. 인식된 글자는 선택·검색·표시·비교에 쓸 수 있고, 같은 파일을 다시 열면 그대로 남아 있습니다. 파일은 어디로도 전송되지 않습니다.</p><div class="radios"><label><input type="radio" name="rg" value="empty" checked> 글자 없는 쪽만</label><label><input type="radio" name="rg" value="cur"> 지금 쪽 (${t.cur + 1}쪽)</label><label><input type="radio" name="rg" value="all"> 모든 쪽</label><label><input type="radio" name="rg" value="pick"> 쪽 지정 <input id="o-pg" placeholder="예: 1-5" style="width:90px"></label></div><div class="radios">${OCR_LANGS.map(([c, n, local]) => `<label><input type="checkbox" id="l-${c}"${c === 'kor' || c === 'eng' ? ' checked' : ''}> ${n}${local ? '' : ' <small>(인터넷 필요)</small>'}</label>`).join('')}</div><div class="radios"><label><input type="radio" name="q" value="normal" checked> 보통 (빠름)</label><label><input type="radio" name="q" value="high"> 정밀 (느림, 작은 글자)</label></div>`,
    buttons: [{ label: '취소', value: null }, { label: '인식 시작', value: true, primary: true }]
  });
  if (!v) return;
  const f = dialog.form, langs = OCR_LANGS.map(([c]) => c).filter(c => f['l-' + c]).join('+') || 'kor+eng';
  let pages;
  if (f.rg === 'cur') pages = [t.cur];
  else if (f.rg === 'all') pages = t.pages.map((_, i) => i);
  else if (f.rg === 'pick') pages = parseRange(f['o-pg'], t.pages.length);
  else { pages = []; for (let i = 0; i < t.pages.length; i++) { if (t.ocr.has(i)) continue; const tc = await (t.pages[i].proxy.getTextContent()); if (buildText(tc).cs.length < 20) pages.push(i); } }
  if (!pages.length) { toast('인식할 쪽이 없습니다'); return; }
  runOcr(P, t, pages, langs, f.q);
}
async function runOcr(P, t, pages, langs, quality) {
  let stop = false, k = 0;
  const label = () => `글자 인식 중 ${k}/${pages.length}쪽`;
  P.showLoad('글자 인식 엔진 준비 중…', () => { stop = true; P.ltext.textContent = '멈추는 중…'; });
  OCR.logger = m => { if (stop || P.loadEl.hidden) return; if (m.status === 'recognizing text') P.ltext.textContent = `${label()} · ${Math.round((m.progress || 0) * 100)}%`; };
  try {
    const w = await ocrWorker(langs);
    for (const i of pages) {
      if (stop || !t.doc) break;
      k++; P.ltext.textContent = label();
      const tc = await ocrPage(t, i, w, quality);
      t.ocr.set(i, tc); P.invalidateText(t, i);
      if (P.t === t) P.schedule();
    }
    if (t.doc) {
      t.scanned = true;
      IDB.set('ocr:' + t.fp, { langs, pages: [...t.ocr.entries()] });
      toast(stop ? `${k - 1}쪽까지 인식하고 멈췄습니다` : `${k}쪽의 글자를 인식했습니다. 이제 선택·검색·표시할 수 있습니다`, 4000);
      if (S.terms.length) scanTerms(t);
      t.specP = null; t.specInfo = null; if (!t.entry?.spec) specAfterLoad(t);   // a scanned gazette can be split once it has been read
    }
  } catch (e) { console.warn(e); toast('글자 인식에 실패했습니다: ' + (e.message || e), 5000); }
  finally { P.hideLoad(); OCR.logger = null; P.showNotice(); }
}
async function afterDocLoad(t) {
  const n = Math.min(3, t.pages.length); let chars = 0;
  for (let i = 0; i < n; i++) { if (!t.doc) return; if (t.ocr.has(i)) { chars += 999; continue; } const tc = await textOf(t, i); chars += tc.cs.length; }
  t.scanned = t.ocr.size > 0 || chars < 15 * n;
  if (t.pane.t === t) t.pane.showNotice();
  if (S.terms.length) scanTerms(t);
  if (t.pages.length <= 400 || t.entry?.spec) specAfterLoad(t);
}

/* ---------- 예시 문서 ---------- */
async function makeSample(which) {
  const { PDFDocument, StandardFonts, rgb } = PL;
  const pd = await PDFDocument.create(); pd.setTitle(which === 'A' ? 'Sample A - application (fictional)' : 'Sample B - prior art (fictional)');
  const font = await pd.embedFont(StandardFonts.Helvetica), bold = await pd.embedFont(StandardFonts.HelveticaBold);
  const W = 595, H = 842, M = 66, lines = []; let page, y;
  const hdr = which === 'A' ? 'SAMPLE A  |  Patent application (fictional demo document)' : 'SAMPLE B  |  Prior art publication (fictional demo document)';
  const grey = rgb(0.42, 0.47, 0.52);
  const newPage = () => { page = pd.addPage([W, H]); y = H - M - 10; page.drawText(hdr, { x: M, y: H - 42, size: 8, font, color: grey }); page.drawText(String(pd.getPageCount()), { x: W - M, y: 36, size: 8, font, color: grey }); };
  const para = (text, { size = 10.5, f = font, gap = 9, ind = 0 } = {}) => {
    const maxW = W - 2 * M - ind; let line = '';
    const flush = () => { if (y < M + 24) newPage(); page.drawText(line, { x: M + ind, y, size, font: f, color: rgb(0.08, 0.1, 0.12) }); lines.push({ pi: pd.getPageCount() - 1, x: M + ind, y, w: f.widthOfTextAtSize(line, size), size, text: line }); y -= size * 1.5; };
    for (const w of text.split(' ')) { const tt = line ? line + ' ' + w : w; if (f.widthOfTextAtSize(tt, size) > maxW && line) { flush(); line = w; } else line = tt; }
    if (line) flush(); y -= gap;
  };
  newPage();
  if (which === 'A') {
    para('FOLDING BICYCLE HINGE WITH SELF-LOCKING LATCH', { size: 15, f: bold, gap: 16 });
    para('Technical Field', { size: 11.5, f: bold, gap: 4 });
    para('[0001] The present invention relates to a hinge assembly for a folding bicycle frame, and more particularly to a hinge having a latch that locks automatically when the frame is unfolded.');
    para('Background', { size: 11.5, f: bold, gap: 4 });
    para('[0002] Conventional folding hinges require the rider to close a clamp lever by hand. If the lever is left open, the frame may fold unexpectedly while riding, which is a well known safety problem.');
    para('[0003] An object of the invention is to provide a hinge in which a spring-loaded latch pin engages a notch in the opposing hinge plate as soon as the two frame halves are aligned, without any action by the rider.');
    para('Summary', { size: 11.5, f: bold, gap: 4 });
    para('[0004] The hinge comprises a first hinge plate 10, a second hinge plate 20 rotatable about a pivot shaft 30, a latch pin 40 slidably held in the first hinge plate, and a compression spring 50 that biases the latch pin toward the second hinge plate.');
    para('[0005] The notch 22 has a tapered entry surface, so that the latch pin is pushed back against the spring while the frame is being unfolded and then snaps into the notch in the fully unfolded position.');
    para('[0006] A release button 60 connected to the latch pin allows the rider to withdraw the pin and fold the frame again. Because the lock engages by itself, the frame cannot be ridden in an unlocked state.');
    newPage();
    para('CLAIMS', { size: 13, f: bold, gap: 10 });
    para('1. A hinge assembly for a folding bicycle frame, comprising: a first hinge plate fixed to a front frame member; a second hinge plate fixed to a rear frame member and rotatable about a pivot shaft; a latch pin slidably mounted in the first hinge plate; and a spring biasing the latch pin toward the second hinge plate, wherein the latch pin engages a notch formed in the second hinge plate when the frame is unfolded.');
    para('2. The hinge assembly of claim 1, wherein the notch has a tapered entry surface that pushes the latch pin back against the spring during unfolding.');
    para('3. The hinge assembly of claim 1, further comprising a release button connected to the latch pin for withdrawing the latch pin from the notch.');
    para('4. The hinge assembly of claim 3, wherein the release button is recessed in the first hinge plate so that it cannot be pressed by accident while riding.');
    newPage();
    para('DRAWINGS  -  FIG. 1', { size: 13, f: bold, gap: 10 });
    const ink = rgb(0.1, 0.12, 0.14), cx = W / 2, cy = 470;
    page.drawRectangle({ x: cx - 190, y: cy - 40, width: 170, height: 80, borderColor: ink, borderWidth: 1.6 });
    page.drawRectangle({ x: cx + 20, y: cy - 40, width: 170, height: 80, borderColor: ink, borderWidth: 1.6 });
    page.drawCircle({ x: cx, y: cy - 40, size: 14, borderColor: ink, borderWidth: 1.6 });
    page.drawRectangle({ x: cx - 70, y: cy + 4, width: 100, height: 14, borderColor: ink, borderWidth: 1.4, color: rgb(0.86, 0.88, 0.9) });
    for (let k = 0; k < 6; k++) page.drawLine({ start: { x: cx - 150 + k * 12, y: cy + (k % 2 ? 18 : 4) }, end: { x: cx - 138 + k * 12, y: cy + (k % 2 ? 4 : 18) }, thickness: 1.2, color: ink });
    page.drawRectangle({ x: cx + 26, y: cy + 2, width: 16, height: 18, borderColor: ink, borderWidth: 1.4 });
    [[10, cx - 210, cy + 60], [20, cx + 200, cy + 60], [30, cx - 10, cy - 78], [40, cx - 40, cy + 34], [50, cx - 150, cy + 34], [22, cx + 30, cy + 34]].forEach(([n, x, yy]) => page.drawText(String(n), { x, y: yy, size: 11, font: bold, color: ink }));
    page.drawText('FIG. 1 is a side view of the hinge in the unfolded, locked position.', { x: M, y: cy - 130, size: 10, font, color: ink });
  } else {
    para('QUICK-RELEASE CLAMP FOR A FOLDING FRAME', { size: 15, f: bold, gap: 6 });
    para('Publication No. XX 0000-000000 A (fictional)', { size: 9.5, f: font, gap: 14 });
    para('[0005] A folding frame is held in the unfolded position by a clamp lever which the user closes after unfolding. The clamp presses the two hinge plates against each other by means of a cam.');
    para('[0009] The hinge plates rotate about a common pivot. A rubber pad between the plates reduces rattling when the frame is ridden on rough surfaces.');
    para('[0012] The clamp includes a hook that engages a notch on the opposite hinge plate. The hook must be rotated manually by the user; no spring is provided to move the hook into the notch.');
    para('[0014] If the user forgets to close the lever, a warning flag protrudes from the frame so that the open state can be noticed before riding.');
    para('[0018] A safety pin may additionally be inserted through aligned holes of both hinge plates as a secondary lock. The safety pin is held on a short cable so that it is not lost.');
    newPage();
    para('[0021] In a second embodiment the hook is replaced by a sliding bolt. The bolt is moved by a thumb lever and is retained by friction only.');
    para('[0024] The notch may be formed with parallel side walls. A tapered notch was considered but rejected because the bolt could slip out under load.');
    para('[0027] The clamp lever, hook and safety pin may be made of aluminium alloy or reinforced plastic.');
    para('What is claimed is:', { size: 11.5, f: bold, gap: 6 });
    para('1. A folding frame comprising two hinge plates rotatable about a pivot, a clamp lever with a cam, and a hook that is manually rotated into a notch of the opposite hinge plate.');
  }
  if (which === 'A') {
    const pgs = pd.getPages();
    const mark = (pred, rgbv, note, label) => { const L = lines.find(l => pred(l.text)); if (!L) return; const h = { id: uid(), rgb: rgbv, note, label, k: 'hl', rects: [[L.x - 1, L.y - L.size * 0.28, L.x + L.w + 1, L.y + L.size * 0.92]] }; pgs[L.pi].node.addAnnot(pd.context.register(annotDict(pd.context, pgs[L.pi].ref, h))); };
    mark(t => t.includes('spring-loaded latch pin'), [255, 225, 77], '스프링으로 자동 잠금 (선행문헌 B [0012]는 수동)', '1');
    mark(t => t.includes('spring biasing'), [126, 224, 138], '', '2');
  }
  return pd.save();
}
async function openSamples() {
  const [a, b] = await Promise.all([makeSample('A'), makeSample('B')]);
  await panes[0].open({ name: '예시A_출원명세서_가상.pdf', bytes: a, sample: true });
  await panes[1].open({ name: '예시B_선행문헌_가상.pdf', bytes: b, sample: true });
}
