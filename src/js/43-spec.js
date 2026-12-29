/* ---------- 명세서 도면 나눠 보기: a patent specification or gazette is split into its body (the original, left) and a drawings-only copy
   (the window beside it), and the reference numerals in the drawings get name tags from 【부호의 설명】 (or, failing that, the body text).
   Numerals come from the text layer when the drawings are vector art, otherwise from a digits-only OCR of the drawing pages.
   Nothing leaves the PC; found numerals are cached per document (IDB 'ntag:' + fingerprint). ---------- */
const SPEC = { auto: LS.get('specAuto', true), on: LS.get('ntagOn', true), w: null, wP: null };
const FIG_STRONG = /【\s*(?:도|도면|図|圖)\s*[0-9０-９]+[A-Za-z]?\s*】/;
const FIG_LABEL = String.raw`(?:(?:FIG(?:URE)?S?|Figs?|Figures?)\s*\.?\s*[0-9]+[A-Za-z]?(?:\s*(?:,|and|-)\s*[0-9]+[A-Za-z]?)*|도\s?면\s*[0-9]+[A-Za-z]?|図\s*[0-9]+[A-Za-z]?|图\s*[0-9]+[A-Za-z]?)`;
const FIG_LINE = new RegExp(String.raw`^(?:${FIG_LABEL}\s*)+$|^(?:U\.?\s?S\.?\s+Patent\b.*)?\bSheet\s+[0-9]+\s+of\s+[0-9]+\b.*$|^[0-9]{1,3}\s*/\s*[0-9]{1,3}$`);   // a figure label alone on its line, not 'as shown in FIG. 1'
const SPEC_MARK = /부\s*호\s*의\s*설\s*명|청\s*구\s*범\s*위|【\s*청\s*구\s*항|특\s*허\s*청\s*구\s*의\s*범\s*위|발\s*명\s*의\s*설\s*명|符号の説明|特許請求の範囲|权利要求|附图说明|Reference\s+Signs|What\s+is\s+claimed|We\s+claim|BRIEF\s+DESCRIPTION\s+OF\s+(?:THE\s+)?DRAWINGS|\bCLAIMS\b/;
const SIGN_HEAD = [/【\s*부\s*호\s*의\s*설\s*명\s*】|부\s*호\s*의\s*설\s*명|【\s*符\s*号\s*の\s*説\s*明\s*】|附\s*图\s*标\s*记\s*说\s*明|REFERENCE\s+NUMERALS/g,
  /Reference\s+Signs\s+List|List\s+of\s+Reference\s+(?:Signs|Numerals|Characters|Symbols)|(?:Description|Explanation)\s+of\s+(?:the\s+)?(?:Reference\s+)?(?:Numerals|Signs|Symbols|Characters)/gi];
const SIGN_END = /【[^】\n]{1,24}】|청\s*구\s*범\s*위|특\s*허\s*청\s*구|What\s+is\s+claimed|We\s+claim|\bCLAIMS\b|【請求|权利要求/;
const CODE_SRC = String.raw`(?:S\s?)?\d{1,4}[A-Za-z]?'*`;
const CODE_ONE = /^S?\d{1,4}[A-Za-z]?'*$/;
const HEADER_JUNK = /(?:공개|등록|공고)\s*특허(?:공보)?\s*\d{2}-\d{4}-\d{7}|-\s*\d{1,3}\s*-|\(\s*\d{1,3}\s*\)\s*$/gm;
const LETTER = /[A-Za-z가-힣ぁ-んァ-ヶ一-龥]/;

/* ---- find the drawing pages ---- */
async function specScan(t) {
  if (t.specP) return t.specP;
  return t.specP = (async () => {
    const n = t.pages.length, info = [];
    for (let i = 0; i < n; i++) { if (!t.doc) return null; const tc = await textOf(t, i); info.push({ str: tc.str, n: tc.cs.length }); }
    const draw = new Array(n).fill(false);
    info.forEach((x, i) => {
      const m = FIG_STRONG.exec(x.str);
      if (m) { const after = compact(x.str.slice(m.index).replace(new RegExp(FIG_STRONG.source, 'g'), '')).length; if (x.n < 900 || after < 250) draw[i] = true; return; }
      if (x.n < 600 && x.str.normalize('NFKC').split('\n').some(l => FIG_LINE.test(l.trim()))) draw[i] = true;
    });
    // a page with (almost) no text next to a drawing page is a drawing without a label; so is a short page between two drawing pages
    for (let ch = true; ch;) { ch = false; for (let i = 0; i < n; i++) if (!draw[i] && (info[i].n < 40 || (info[i].n < 600 && draw[i - 1] && draw[i + 1])) && (draw[i - 1] || draw[i + 1])) { draw[i] = ch = true; } }
    const textPages = info.filter(x => x.n >= 40).length;
    const body = [], drawings = [];
    draw.forEach((d, i) => (d ? drawings : body).push(i));
    if (!textPages) return { scan: true, body, draw: [], map: new Map(), from: '' };
    const bodyText = body.map(i => pageText(info[i].str)).join('\n');
    let map = signList(bodyText), from = map.size ? 'list' : '';
    if (map.size < 3) { const m2 = signsFromBody(bodyText); if (m2.size > map.size) { map = m2; from = 'body'; } }
    const isSpec = map.size >= 3 || info.some(x => SPEC_MARK.test(x.str));
    if (!isSpec || !body.length) return { body, draw: [], map, from };
    // a mostly-scanned gazette (pictures with no text) can't be split until it is read: no drawing pages then
    if (!drawings.length && info.filter(x => x.n < 40).length > n / 2) return { scan: true, body, draw: [], map, from };
    return { body, draw: drawings, map, from };
  })();
}

/* page furniture out: gazette headers (공개특허 10-…), and short lines with no letters (page numbers like - 7 -) */
const pageText = s => s.normalize('NFKC').replace(/[\uE000-\uF8FF\u0000-\u0008]/g, ' ').replace(HEADER_JUNK, ' ').split('\n').filter(l => LETTER.test(l) || l.trim().length > 12 || /[:：]/.test(l)).join('\n');

/* ---- numeral → name, from 【부호의 설명】 / Reference Signs List ---- */
function expandCodes(s) {
  const out = [];
  for (const part of s.split(/\s*(?:,|、|및|and)\s*/)) {
    const r = part.match(/^((?:S\s?)?)(\d{1,4})([A-Za-z]?)'*\s*(?:~|∼|-|내지|to)\s*(?:S\s?)?(\d{1,4})([A-Za-z]?)'*$/);
    if (r) {
      const pre = r[1] ? 'S' : '', a = +r[2], b = +r[4];
      if (r[3] && r[5] && a === b) { for (let c = r[3].charCodeAt(0); c <= r[5].charCodeAt(0) && out.length < 40; c++) out.push(pre + a + String.fromCharCode(c)); continue; }
      if (!r[3] && !r[5] && b > a && b - a <= 30) { for (let k = a; k <= b; k++) out.push(pre + k); continue; }
      out.push(pre + r[2] + r[3], pre + r[4] + r[5]); continue;
    }
    const c = part.replace(/\s+/g, ''); if (CODE_ONE.test(c)) out.push(c);
  }
  return out;
}
function cleanName(s) {
  s = String(s).split('【')[0].replace(/[\uE000-\uF8FF]/g, ' ').replace(/\s+/g, ' ').replace(/^[\s,;:：.、·\-–]+|[\s,;:：.、·\-–]+$/g, '').trim();
  if (!s || !LETTER.test(s) || /^(?:도|FIG|Fig)\b/.test(s)) return '';
  return s.length > 40 ? s.slice(0, 40).trim() : s;
}
function parseSigns(sec) {
  const out = new Map();
  const put = (codes, name) => { name = cleanName(name); if (!name) return; for (const c of expandCodes(codes)) if (!out.has(c)) out.set(c, name); };
  const colon = [...sec.matchAll(new RegExp(String.raw`(?:^|[\s,;、·])(${CODE_SRC}(?:\s*(?:,|、|~|∼|-|내지|및)\s*${CODE_SRC})*)\s*(?:[:：]|\.(?=\s*[^\d\s]))\s*`, 'g'))];
  if (colon.length >= 2) {
    colon.forEach((m, k) => put(m[1], sec.slice(m.index + m[0].length, k + 1 < colon.length ? colon[k + 1].index : sec.length)));
    return out;
  }
  const sp = [...sec.matchAll(new RegExp(String.raw`(?:^|[\s,;、·])(${CODE_SRC}(?:\s*(?:,|、|~|∼)\s*${CODE_SRC})*)\s+(?=[^\s\d:：])`, 'g'))];
  if (sp.length >= 3) sp.forEach((m, k) => put(m[1], sec.slice(m.index + m[0].length, k + 1 < sp.length ? sp[k + 1].index : sec.length)));
  return out;
}
function signList(text) {
  let best = new Map(); text = String(text).normalize('NFKC');
  for (const m of SIGN_HEAD.flatMap(re => [...text.matchAll(re)])) {
    const from = m.index + m[0].length, rest = text.slice(from, from + 6000), e = rest.slice(4).search(SIGN_END);
    const got = parseSigns(e < 0 ? rest : rest.slice(0, e + 4));
    if (got.size > best.size) best = got;
  }
  return best;
}
/* no list: '회전 암(140)', 'the hinge plate 12' — the name is the run of words that is the same at most mentions */
const KO_STOP = new Set(['상기', '및', '또는', '그리고', '이때', '여기서', '한편', '또한', '즉', '각', '각각', '해당', '이', '그', '본', '전술한', '후술할', '후술하는', '도시된', '복수의', '다수의', '하나의', '적어도', '일측', '타측']);
const EN_STOP = new Set(['the', 'a', 'an', 'said', 'each', 'of', 'and', 'or', 'to', 'in', 'on', 'at', 'by', 'with', 'from', 'for', 'as', 'is', 'are', 'be', 'been', 'into', 'onto', 'that', 'which', 'this', 'these', 'those', 'than', 'about', 'approximately', 'fig', 'figs', 'figure', 'figures', 'claim', 'claims', 'step', 'steps', 'paragraph', 'table', 'equation', 'example', 'embodiment', 'no', 'number', 'page', 'line', 'col', 'column', 'see', 'also', 'via', 'up', 'one', 'two', 'three', 'all', 'some', 'its', 'their', 'is', 'may', 'can', 'will', 'has', 'have', 'between', 'within', 'when', 'where', 'while', 'if', 'then']);
function signsFromBody(text) {
  const occ = new Map();      // code → [token lists ending at the code]
  const add = (code, toks) => { if (!toks.length) return; if (!occ.has(code)) occ.set(code, []); occ.get(code).push(toks); };
  for (const m of text.matchAll(/\((S?\d{1,4}[a-z]?'*)\)/g)) {          // 한국어: 명칭(부호)
    const before = text.slice(Math.max(0, m.index - 60), m.index).replace(/ $/, ''); if (!/[가-힣A-Za-z]$/.test(before)) continue;
    const words = before.split(/\s+/), toks = [];
    for (let k = words.length - 1; k >= 0 && toks.length < 4; k--) {
      const w = words[k];
      if (!w || /[,.;:()\[\]【】「」"'“”]/.test(w) || /^\d+$/.test(w) || KO_STOP.has(w)) break;
      if (toks.length && /(?:을|를|은|는|의|와|과|에|며|한|된|인|될|할|하는|되는|하여|되어|에서|으로)$/.test(w)) break;
      toks.unshift(w);
    }
    add(m[1], toks);
  }
  const ko = occ.size;
  if (ko < 3) for (const m of text.matchAll(/([A-Za-z][A-Za-z\- ]{2,60}?)\s(\d{1,4}[a-z]?'*)(?![\d.,]*\s*(?:mm|cm|nm|µm|um|m|%|°|degrees?|wt|kg|g|ml|V|A|W|Hz|kHz|MHz|GHz|s|ms|sec|min|h|K)\b)(?=[\s,.;:)])/g)) {   // English: hinge plate 12
    const words = m[1].trim().split(/\s+/), toks = [];
    for (let k = words.length - 1; k >= 0 && toks.length < 3; k--) { const w = words[k]; if (EN_STOP.has(w.toLowerCase()) || w.length < 2) break; toks.unshift(w); }
    add(m[2], toks);
  }
  const out = new Map();
  for (const [code, list] of occ) {
    const n = list.length, cnt = new Map();
    if (ko < 3 && n < 2) continue;        // English needs two consistent mentions
    for (const toks of list) for (let L = 1; L <= toks.length; L++) { const s = toks.slice(-L).join(' '); cnt.set(s, (cnt.get(s) || 0) + 1); }
    let best = '';
    if (n === 1) { const toks = list[0]; best = toks[toks.length - 1]; const p = toks[toks.length - 2]; if (p && /^(?:제\s?\d+|[0-9]+차|상부|하부|좌측|우측|전방|후방|내측|외측|상측|하측|first|second|third|upper|lower|left|right|front|rear|inner|outer)$/i.test(p)) best = p + ' ' + best; }
    else for (const [s, c] of cnt) if (c >= Math.max(2, Math.ceil(n * 0.6)) && s.split(' ').length > best.split(' ').filter(Boolean).length) best = s;
    best = cleanName(best); if (best) out.set(code, best);
  }
  return out;
}

/* ---- when a document has been read ---- */
async function specAfterLoad(t) {
  const e = t.entry; if (!e || !t.doc) return;
  if (e.spec) { specTags(t); return; }
  const user = e.userOpen; delete e.userOpen;
  if (e.isNew || e.mkey || e.sample || e.img || e.conv || t.pages.length < 2) return;
  const info = await specScan(t).catch(err => { console.warn(err); return null; });
  if (!info || !t.doc || !info.draw.length) return;
  t.specInfo = info;
  if (user && S.pmode && SPEC.auto && !specOpenFor(t)) { specSplit(t.pane, t, true); return; }
  t.specN = true; if (t.pane.t === t) t.pane.showNotice();
}
const specOpenFor = t => { for (const P of panes) for (const x of P.tabs) if (x.doc && x.entry?.spec && x.entry.spec.fp === t.fp) return { P, x }; return null; };
function specTarget(P) {
  let Q = panes.find(q => q !== P && !q.doc && !q.t?.loading);
  if (!Q && panes.length === 1) Q = addPane(true);
  if (!Q) Q = effLayout() === 'f' ? (P === panes[0] ? focusPane() : panes[0]) : (panes[P.i + 1] || panes[P.i - 1]);
  if (Q && S.layout === '1' && innerWidth >= 720) { S.layout = 'h'; applyLayout(); }
  return Q;
}
async function specSplit(P, t, auto = false) {
  if (!t?.doc) return;
  const have = specOpenFor(t); if (have) { have.P.switchTo(have.x); if (effLayout() === 'f' && have.P !== panes[0]) showRight(have.P); return; }
  if (t.encrypted) { toast('보안 설정된 PDF는 도면을 따로 나눌 수 없습니다', 4000); return; }
  const info = t.specInfo || await specScan(t);
  if (!info?.draw.length) {
    toast(info?.scan || t.scanned ? '글자가 없는 스캔본이라 도면 쪽을 가려낼 수 없습니다. 먼저 글자 인식(OCR)을 해 주세요' : '명세서의 도면 쪽을 찾지 못했습니다 — 【도 1】·도면1·FIG. 1 같은 도면 표시가 있는 쪽을 찾습니다', 5000);
    return;
  }
  t.specInfo = info; t.specN = false;
  P.showLoad('도면 쪽 나누는 중…');
  let bytes;
  try {
    const sd = await PL.PDFDocument.load(t.bytes, { updateMetadata: false }); markupFilter(sd, true);
    const out = await PL.PDFDocument.create(); (await out.copyPages(sd, info.draw)).forEach(p => out.addPage(p));
    out.setTitle(`${stem(t.name)} — 도면`); out.setProducer('PDF 듀얼뷰어');
    bytes = await out.save();
  } catch (e) { toast('도면을 나누지 못했습니다: ' + e.message, 4500); return; }
  finally { if (P.t === t) P.hideLoad(); P.showNotice(); }
  const Q = specTarget(P) || P;
  const entry = { name: `${stem(t.name)} (도면).pdf`, bytes, isNew: true, view: true, norecent: true,
    spec: { fp: t.fp, src: t.name, srcId: t.id, pages: info.draw, map: [...info.map], from: info.from, nbody: info.body.length } };
  const t2 = await Q.open(entry);
  if (!t2) return;
  if (effLayout() === 'f' && Q !== panes[0]) showRight(Q);
  setActive(P.i);
  toast(`${auto ? '명세서로 보여 ' : ''}도면 ${info.draw.length}쪽을 창 ${Q.i + 1}에 따로 띄웠습니다${info.map.size ? ` · 부호 ${info.map.size}개의 이름표를 붙입니다` : ' · 부호의 설명을 찾지 못해 이름표는 붙이지 않습니다'}`, 4500);
}

/* ---- numerals on the drawing pages ---- */
const specMap = t => t.specMap ||= new Map(t.entry.spec.map);
function codeFix(c, map) {            // OCR reads S as 5 now and then: 5110 → S110 when only that is a known numeral
  if (map.has(c)) return c;
  if (/^5\d{2,4}$/.test(c) && map.has('S' + c.slice(1))) return 'S' + c.slice(1);
  return c;
}
function textNums(tc) {               // numerals that are real text (vector drawings): items made of numerals only
  const out = [];
  for (const it of tc.raw.items) {
    const s = (it.str || '').trim(); if (!s || /[^0-9A-Za-z',\s]/.test(s)) continue;
    const toks = s.split(/[\s,]+/).filter(Boolean); if (!toks.length || !toks.every(x => CODE_ONE.test(x))) continue;
    const tr = it.transform, h = it.height || Math.hypot(tr[2], tr[3]) || 8, w = it.width || h * s.length * 0.55, x = tr[4], y = tr[5];
    let pos = 0;
    for (const tok of toks) {
      const k = s.indexOf(tok, pos); pos = k + tok.length;
      const x1 = x + w * k / s.length, x2 = x + w * (k + tok.length) / s.length;
      out.push([tok, x1, y - h * 0.15, x2, y + h * 0.85, 99]);
    }
  }
  return out;
}
async function numWorker() {
  return SPEC.wP ||= (async () => {
    if (!window.Tesseract) await loadScript('lib/tesseract.min.js');
    const w = await window.Tesseract.createWorker([{ code: 'eng', data: await ocrLangData('eng') }], 1, { workerPath: await ocrEngineUrl(), workerBlobURL: false, corePath: 'embedded.wasm.js', cacheMethod: 'none', gzip: true, errorHandler: e => console.warn(e) });
    await w.setParameters({ tessedit_char_whitelist: '0123456789Sabcdefgh', tessedit_pageseg_mode: '11', user_defined_dpi: '300' });
    return SPEC.w = w;
  })().catch(e => { SPEC.wP = null; throw e; });
}
function numIdle() {   // the digits reader holds ~100 MB: let it go a minute after the last drawing page
  clearTimeout(SPEC.idle);
  SPEC.idle = setTimeout(() => { if (panes.some(P => P.tabs.some(x => x.ntag?.run))) return numIdle(); const w = SPEC.w; SPEC.w = null; SPEC.wP = null; w?.terminate().catch(() => { }); }, 60000);
}
/* one numeral cut out with a wide margin, everything that is not digit-sized wiped (leader lines, bits of the drawing that run in
   from the edge of the cut), enlarged, and read as a single line */
async function rereadNum(w, src, bb) {
  const h = bb.y1 - bb.y0, mx = Math.round(h * 0.9), my = Math.round(h * 0.4);
  const x0 = Math.max(0, bb.x0 - mx), y0 = Math.max(0, bb.y0 - my), x1 = Math.min(src.width, bb.x1 + mx), y1 = Math.min(src.height, bb.y1 + my), W = x1 - x0, H = y1 - y0;
  if (W < 8 || H < 8 || h < 6) return null;
  const k = Math.max(1, Math.min(3, 64 / h)), c = document.createElement('canvas'), cw = c.width = Math.round(W * k), ch = c.height = Math.round(H * k), hk = h * k;
  const x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#fff'; x.fillRect(0, 0, cw, ch); x.imageSmoothingQuality = 'high';
  x.drawImage(src, x0, y0, W, H, 0, 0, cw, ch);
  const im = x.getImageData(0, 0, cw, ch), d = im.data, n = cw * ch, lab = new Int32Array(n).fill(-1), keep = [];
  for (let p = 0; p < n; p++) lab[p] = d[p * 4] + d[p * 4 + 1] + d[p * 4 + 2] < 480 ? 0 : -1;
  for (let p = 0, id = 0; p < n; p++) {
    if (lab[p] !== 0) continue;
    id++; const st = [p]; lab[p] = id; let l = cw, r = 0, tp = ch, bt = 0;
    while (st.length) {
      const q = st.pop(), X = q % cw, Y = (q - X) / cw;
      if (X < l) l = X; if (X > r) r = X; if (Y < tp) tp = Y; if (Y > bt) bt = Y;
      if (X > 0 && lab[q - 1] === 0) { lab[q - 1] = id; st.push(q - 1); } if (X < cw - 1 && lab[q + 1] === 0) { lab[q + 1] = id; st.push(q + 1); }
      if (Y > 0 && lab[q - cw] === 0) { lab[q - cw] = id; st.push(q - cw); } if (Y < ch - 1 && lab[q + cw] === 0) { lab[q + cw] = id; st.push(q + cw); }
    }
    const bh = bt - tp + 1, bw = r - l + 1, edge = l === 0 || tp === 0 || r === cw - 1 || bt === ch - 1;
    keep[id] = !edge && bh >= hk * 0.55 && bh <= hk * 1.5 && bw <= hk * 1.1;      // digit-sized
  }
  for (let p = 0; p < n; p++) { const v = lab[p] > 0 && keep[lab[p]] ? 0 : 255; d[p * 4] = d[p * 4 + 1] = d[p * 4 + 2] = v; }
  x.putImageData(im, 0, 0);
  try {
    await w.setParameters({ tessedit_pageseg_mode: '7' });
    const { data } = await w.recognize(c, {}, { blocks: true, text: false });
    let best = null;
    for (const b of data.blocks || []) for (const para of b.paragraphs || []) for (const line of para.lines || []) for (const wd of line.words || []) { const t = (wd.text || '').replace(/[^0-9A-Za-z']/g, ''); if (CODE_ONE.test(t) && (!best || wd.confidence > best.conf)) best = { c: t, conf: wd.confidence }; }
    return best;
  } finally { await w.setParameters({ tessedit_pageseg_mode: '11' }); c.width = c.height = 0; }
}
async function ocrNums(t, i, w) {
  const p = t.pages[i], base = p.proxy.getViewport({ scale: 1, rotation: p.proxy.rotate });
  const sc = Math.min(3.6, 3400 / Math.max(base.width, base.height)), vp = p.proxy.getViewport({ scale: sc, rotation: p.proxy.rotate });
  const cv = document.createElement('canvas'); cv.width = Math.ceil(vp.width); cv.height = Math.ceil(vp.height);
  const ctx = cv.getContext('2d', { alpha: false, willReadFrequently: true }); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height);
  await p.proxy.render({ canvasContext: ctx, viewport: vp, annotationMode: pdfjsLib.AnnotationMode.DISABLE }).promise;
  // white out the page's own text (headers like 공개특허 10-…, labels like 【도 1】) so only numerals inside the pictures are read
  const tc = await textOf(t, i); ctx.fillStyle = '#fff';
  for (const it of tc.raw.items) {
    if (!(it.str || '').trim()) continue;
    const tr = it.transform, h = it.height || Math.hypot(tr[2], tr[3]) || 8, wd = it.width || h * it.str.length * 0.6;
    const [a, b, c, d] = vp.convertToViewportRectangle([tr[4], tr[5] - h * 0.3, tr[4] + wd, tr[5] + h * 1.05]);
    ctx.fillRect(Math.min(a, c) - 3, Math.min(b, d) - 3, Math.abs(c - a) + 6, Math.abs(d - b) + 6);
  }
  const map = specMap(t);
  const read = async (src, back) => {
    const { data } = await w.recognize(src, {}, { blocks: true, text: false });
    const out = [];
    for (const b of data.blocks || []) for (const para of b.paragraphs || []) for (const line of para.lines || []) for (const wd of line.words || []) {
      let c = (wd.text || '').replace(/[^0-9A-Za-z']/g, ''), conf = wd.confidence, bb = wd.bbox;
      if (!/^S?\d{1,5}[A-Za-z]?'*$/.test(c)) continue;
      if (conf < 80 || !map.has(codeFix(c, map))) {       // a leader line touching the numeral spoils it: read the numeral alone once more
        const r = await rereadNum(w, src, bb);
        if (r && (map.has(codeFix(r.c, map)) || r.conf > conf)) ({ c, conf } = r);
      }
      if (!CODE_ONE.test(c) || conf < 50) continue;
      const [x0, y0, x1, y1] = back(bb), hpt = (y1 - y0) / sc, wpt = (x1 - x0) / sc;
      if (hpt < 3 || hpt > 30 || wpt > hpt * 0.95 * c.length + 6) continue;        // too small / large, or too wide to be the numeral
      const [pa, pb] = vp.convertToPdfPoint(x0, y1), [pc, pd] = vp.convertToPdfPoint(x1, y0);
      out.push([c, Math.min(pa, pc), Math.min(pb, pd), Math.max(pa, pc), Math.max(pb, pd), Math.round(conf)]);
    }
    return out;
  };
  let got = await read(cv, bb => [bb.x0, bb.y0, bb.x1, bb.y1]);
  const hits = got.filter(x => map.has(codeFix(x[0], map))).length;
  if (hits < 2 && map.size) {
    // a landscape figure set sideways on the sheet (its top at the left edge): read it turned a quarter clockwise
    const H = cv.height, rc = document.createElement('canvas'); rc.width = H; rc.height = cv.width;
    const rx = rc.getContext('2d'); rx.translate(H, 0); rx.rotate(Math.PI / 2); rx.drawImage(cv, 0, 0);
    const side = await read(rc, bb => [bb.y0, H - bb.x1, bb.y1, H - bb.x0]);
    if (side.filter(x => map.has(codeFix(x[0], map))).length > hits) got = side;
    rc.width = rc.height = 0;
  }
  cv.width = cv.height = 0;
  return got;
}
async function specTags(t) {
  const sp = t.entry.spec, P = () => t.pane; if (!sp || t.ntag) return;
  const map = specMap(t);
  t.ntag = { pages: new Map(), done: 0, total: t.pages.length, run: !!map.size, stop: false, err: '' };
  if (!map.size) { if (P().t === t) P().showNotice(); return; }
  const key = 'ntag:' + sp.fp, cache = (await IDB.get(key).catch(() => null)) || {};
  const todo = [];
  for (let k = 0; k < t.pages.length; k++) {
    if (!t.doc) return;
    const o = sp.pages[k], c = cache[o];
    if (Array.isArray(c)) { t.ntag.pages.set(k, c); t.ntag.done++; continue; }
    const tn = textNums(await textOf(t, k));
    if (tn.some(x => map.has(x[0]))) { t.ntag.pages.set(k, tn); cache[o] = tn; t.ntag.done++; }
    else todo.push(k);
  }
  specDraw(t);
  if (todo.length) {
    if (P().t === t) P().showNotice();
    try {
      const w = await numWorker();
      for (const k of todo) {
        if (!t.doc || t.ntag.stop) break;
        const got = await ocrNums(t, k, w);
        if (!t.doc) return;
        t.ntag.pages.set(k, got); cache[sp.pages[k]] = got; t.ntag.done++;
        specDraw(t, k); IDB.set(key, cache).catch(() => { });
        if (P().t === t) P().showNotice();
      }
    } catch (e) { console.warn(e); t.ntag.err = e.message || String(e); }
  }
  IDB.set(key, cache).catch(() => { });
  t.ntag.run = false; numIdle();
  if (t.doc && P().t === t) P().showNotice();
}
function specDraw(t, only = null) {
  if (!t.ntag) return;
  const ks = only == null ? t.pages.map((_, k) => k) : [only];
  for (const k of ks) t.pane.drawTags?.(t, k);
}
/* name tags beside each numeral — percent positions, so zoom needs no redraw (rotation goes through drawHls) */
function tagHtml(t, i) {
  const p = t.pages[i], list = t.ntag?.pages.get(i); if (!p || !list?.length || !SPEC.on) return '';
  const map = specMap(t), v1 = p.vp1 || p.proxy.getViewport({ scale: 1, rotation: (p.proxy.rotate + t.rot) % 360 }), W = v1.width, H = v1.height;
  const seen = new Set(); let html = '';
  for (const [c0, x1, y1, x2, y2, conf] of list) {
    const c = codeFix(c0, map), name = map.get(c); if (!name || (c.length < 2 && conf < 85)) continue;
    const [a, b, cc, d] = v1.convertToViewportRectangle([x1, y1, x2, y2]), l = Math.min(a, cc), r = Math.max(a, cc), tp = Math.min(b, d), bt = Math.max(b, d);
    const key = c + ':' + Math.round(l / 6) + ':' + Math.round(tp / 6); if (seen.has(key)) continue; seen.add(key);
    const y = (tp + bt) / 2 / H * 100, short = name.length > 14 ? name.slice(0, 13) + '…' : name, tip = esc(`${c} ${name} — 누르면 명세서 본문에서 찾습니다`);
    html += r / W > 0.8
      ? `<span class="ntag lft" data-c="${esc(c)}" title="${tip}" style="right:${(W - l + 2) / W * 100}%;top:${y}%">${esc(short)}</span>`
      : `<span class="ntag" data-c="${esc(c)}" title="${tip}" style="left:${(r + 2) / W * 100}%;top:${y}%">${esc(short)}</span>`;
  }
  return html;
}
function specNotice(P, t) {
  if (t.entry?.spec) {
    const g = t.ntag, sp = t.entry.spec, map = specMap(t); let html;
    if (!map.size) html = `${icon('tag')}<span>도면 ${t.pages.length}쪽 · 【부호의 설명】을 찾지 못해 부호 이름표를 붙이지 않았습니다</span>`;
    else if (g?.run) html = `${icon('tag')}<span>도면 부호 찾는 중 ${g.done}/${g.total}쪽…</span><button class="btn sm" data-n="sp-stop">멈추기</button>`;
    else {
      const n = specCount(t);
      html = `${icon('tag')}<span>도면 ${t.pages.length}쪽 · 부호 이름표 ${n}개${g?.stop ? ' (멈춤)' : ''}${g?.err ? ' · 글자 인식 실패' : ''} — ${sp.from === 'body' ? '부호의 설명이 없어 본문에 쓰인 명칭으로' : '부호의 설명에 있는 명칭으로'} 붙였습니다</span>`
        + `<button class="btn sm" data-n="sp-tag">이름표 ${SPEC.on ? '끄기' : '켜기'}</button><button class="btn sm" data-n="sp-list">부호 목록</button>`
        + (g?.stop ? '<button class="btn sm" data-n="sp-again">이어서 찾기</button>' : '');
    }
    P.notice.hidden = false; P.notice.innerHTML = html + `<button class="ib sm" data-n="x" title="닫기">${icon('x')}</button>`;
    return true;
  }
  if (!t.specN || !t.specInfo?.draw.length) return false;
  const I = t.specInfo;
  P.notice.hidden = false;
  P.notice.innerHTML = `${icon('tag')}<span>명세서로 보입니다 — 본문 ${I.body.length}쪽 · 도면 ${I.draw.length}쪽${I.map.size ? ` · 부호 ${I.map.size}개` : ''}. 도면만 옆 창에 띄우고 부호에 이름표를 붙일 수 있습니다.</span><button class="btn sm" data-n="sp-split">도면 나눠 보기</button><button class="ib sm" data-n="x" title="닫기">${icon('x')}</button>`;
  return true;
}
const specCount = t => { const map = specMap(t); let n = 0; for (const l of t.ntag?.pages.values() || []) for (const x of l) if (map.has(codeFix(x[0], map)) && (x[0].length > 1 || x[5] >= 85)) n++; return n; };
function specAct(P, n) {
  const t = P.t; if (!t) return;
  if (n === 'sp-split') specSplit(P, t);
  else if (n === 'sp-stop') { if (t.ntag) t.ntag.stop = true; }
  else if (n === 'sp-again') { t.ntag = null; specTags(t); }
  else if (n === 'sp-tag') { SPEC.on = !SPEC.on; LS.set('ntagOn', SPEC.on); for (const Q of panes) for (const x of Q.tabs) if (x.entry?.spec) specDraw(x); P.showNotice(); }
  else if (n === 'sp-list') specList(t);
}
/* 부호 목록: every numeral of the description, the drawing pages it was found on, and numerals in the drawings with no name */
function specList(t) {
  const map = specMap(t), where = new Map(), extra = new Map();
  for (const [k, l] of t.ntag?.pages || []) for (const x of l) {
    const c = codeFix(x[0], map);
    if (map.has(c)) { if (c.length < 2 && x[5] < 85) continue; if (!where.has(c)) where.set(c, new Set()); where.get(c).add(k + 1); }
    else if (x[5] >= 90 && c.length >= 2) { if (!extra.has(c)) extra.set(c, new Set()); extra.get(c).add(k + 1); }
  }
  const num = c => { const m = /^(S?)(\d+)(.*)$/.exec(c); return m ? [m[1] ? 1 : 0, +m[2], m[3]] : [2, 0, c]; };
  const order = (a, b) => { const x = num(a), y = num(b); return x[0] - y[0] || x[1] - y[1] || (x[2] < y[2] ? -1 : x[2] > y[2] ? 1 : 0); };
  const pg = s => [...s].sort((a, b) => a - b).join(', ');
  const rows = [...map.keys()].sort(order).map(c => `<tr${where.has(c) ? '' : ' class="miss"'}><td>${esc(c)}</td><td>${esc(map.get(c))}</td><td>${where.has(c) ? pg(where.get(c)) + '쪽' : '—'}</td></tr>`).join('');
  const miss = [...map.keys()].filter(c => !where.has(c)).length, done = !t.ntag?.run && !t.ntag?.stop;
  const ex = [...extra.keys()].sort(order).map(c => `<b>${esc(c)}</b>(${pg(extra.get(c))}쪽)`).join(' · ');
  dialog({
    title: '도면 부호 목록', wide: true,
    html: `<p class="tip">부호 ${map.size}개 · 도면에서 찾은 부호 ${map.size - miss}개${miss ? ` · <b>도면에서 못 찾은 부호 ${miss}개</b>(회색)` : ''}${done ? '' : ' — 아직 찾는 중이거나 멈춘 상태입니다'}. 그림 속 숫자는 글자 인식으로 찾으므로 빠지거나 잘못 읽힌 것이 있을 수 있습니다.</p>`
      + `<div class="ntlist"><table class="ctab"><thead><tr><th>부호</th><th>명칭</th><th>도면 쪽</th></tr></thead><tbody>${rows}</tbody></table></div>`
      + (ex ? `<p class="tip">도면에는 있는데 부호의 설명에 없는 숫자(확인 필요): ${ex}</p>` : ''),
    buttons: [{ label: '표로 복사', value: 'copy' }, { label: '닫기', value: true, primary: true }]
  }).then(v => { if (v === 'copy') copyText(['부호\t명칭\t도면 쪽', ...[...map.keys()].sort(order).map(c => `${c}\t${map.get(c)}\t${where.has(c) ? pg(where.get(c)) : ''}`)].join('\n')); });
}
/* a tag was pressed: find that part in the specification body */
async function specFind(t, code) {
  const sp = t.entry.spec, name = specMap(t).get(code); if (!name) return;
  let hit = null;
  for (const Q of panes) for (const x of Q.tabs) if (x.doc && (x.id === sp.srcId || (sp.fp && x.fp === sp.fp && !x.entry?.spec))) hit ||= { Q, x };
  if (!hit) { toast(`${code} ${name} — 명세서 원본 탭이 닫혀 있어 본문에서 찾을 수 없습니다`, 3500); return; }
  const { Q, x } = hit; if (Q.t !== x) Q.switchTo(x);
  if (effLayout() === 'f' && Q !== panes[0]) showRight(Q);
  const q1 = /[가-힣ぁ-んァ-ヶ一-龥]/.test(name) ? `${name}(${code})` : `${name} ${code}`;
  Q.sbar.hidden = false; Q.sq.value = q1; await Q.runSearch(q1);
  if (!x.search.m.length) { Q.sq.value = name; await Q.runSearch(name); }
  if (!x.search.m.length) toast(`본문에서 ‘${name}’을(를) 찾지 못했습니다`, 3000);
}
