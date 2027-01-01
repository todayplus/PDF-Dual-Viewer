/* ---------- 명세서 도면 나눠 보기: a patent specification or gazette is split into its body (the original, left) and a drawings-only copy
   (the window beside it), and the reference numerals in the drawings get name tags from 【부호의 설명】 (or, failing that, the body text).
   Numerals come from the text layer when the drawings are vector art, otherwise from a digits-only OCR of the drawing pages.
   Nothing leaves the PC; found numerals are cached per document (IDB 'ntag5:' + fingerprint; the number goes up when the reader changes). ---------- */
const SPEC = { auto: LS.get('specAuto', true), mode: LS.get('ntagMode', LS.get('ntagOn', true) === false ? 'off' : 'box'), w: null, wP: null };   // SPEC.dbg / dbgImg = []: collect what the numeral reader saw (tests, diagnosis)
const FIG_STRONG = /【\s*(?:도|도면|図|圖)\s*[0-9０-９]+[A-Za-z]?\s*】/;
const FIG_LABEL = String.raw`(?:(?:FIG(?:URE)?S?|Figs?|Figures?)\s*\.?\s*[0-9]+[A-Za-z]?(?:\s*(?:,|and|-)\s*[0-9]+[A-Za-z]?)*|도\s?면\s*[0-9]+[A-Za-z]?|図\s*[0-9]+[A-Za-z]?|图\s*[0-9]+[A-Za-z]?)`;
const FIG_LINE = new RegExp(String.raw`^(?:${FIG_LABEL}\s*)+$|^(?:U\.?\s?S\.?\s+Patent\b.*)?\bSheet\s+[0-9]+\s+of\s+[0-9]+\b.*$|^[0-9]{1,3}\s*/\s*[0-9]{1,3}$`);   // a figure label alone on its line, not 'as shown in FIG. 1'
const SPEC_MARK = /부\s*호\s*의\s*설\s*명|청\s*구\s*범\s*위|【\s*청\s*구\s*항|특\s*허\s*청\s*구\s*의\s*범\s*위|발\s*명\s*의\s*설\s*명|符号の説明|特許請求の範囲|权利要求|附图说明|Reference\s+Signs|What\s+is\s+claimed|We\s+claim|BRIEF\s+DESCRIPTION\s+OF\s+(?:THE\s+)?DRAWINGS|\bCLAIMS\b/;
const SIGN_HEAD = [/【\s*부\s*호\s*의\s*설\s*명\s*】|부\s*호\s*의\s*설\s*명|【\s*符\s*号\s*の\s*説\s*明\s*】|附\s*图\s*标\s*记\s*说\s*明|REFERENCE\s+NUMERALS/g,
  /Reference\s+Signs\s+List|List\s+of\s+Reference\s+(?:Signs|Numerals|Characters|Symbols)|(?:Description|Explanation)\s+of\s+(?:the\s+)?(?:Reference\s+)?(?:Numerals|Signs|Symbols|Characters)/gi];
const SIGN_END = /【(?!\s*\d{4,5}\s*】)[^】\n]{1,24}】|청\s*구\s*범\s*위|특\s*허\s*청\s*구|What\s+is\s+claimed|We\s+claim|\bCLAIMS\b|【請求|权利要求/;
const CODE_SRC = String.raw`(?:[A-Za-z]{1,2}\s?)?\d{1,4}[A-Za-z]?(?:-\d{1,2}(?!\d))?'*`;    // 110, 110a, S110, i1 (정보 부호), 115b-1 (하위 부호)
const CODE_ONE = /^[A-Za-z]{0,2}\d{1,4}[A-Za-z]?(?:-\d{1,2})?'*$/;
/* the characters of a word as read, keeping the hyphen of 115b-1 (but not one at either end: a bit of a leader line) */
const codeChars = s => String(s || '').replace(/[‐‑‒–—―−]/g, '-').replace(/[^0-9A-Za-z'\-]/g, '').replace(/^-+|-+$/g, '').replace(/--+/g, '-');
const HEADER_JUNK = /(?:공개|등록|공고)\s*(?:특허|실용신안)(?:공보)?\s*\d{2}-(?:\d{4}-)?\d{7}|^\s*-\s*\d{1,3}\s*-\s*$|^\s*\(\s*\d{1,3}\s*\)\s*$/gm;   // page numbers only on a line of their own: '지지대(170)' may end a line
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
      // a label alone on its line — but not '도 1' under 【대표도】 on the abstract's own page (a page with only 【대표도】 shows the picture)
      if (x.n < 600 && !/【\s*요\s*약/.test(x.str) && x.str.normalize('NFKC').split('\n').some(l => FIG_LINE.test(l.trim()))) draw[i] = true;
    });
    // a page with (almost) no text next to a drawing page is a drawing without a label; so is a short page between two drawing pages
    const textual = x => /【\s*(?:요\s*약|청\s*구|발\s*명)/.test(x.str);   // the abstract, claims or description, however short
    for (let ch = true; ch;) { ch = false; for (let i = 0; i < n; i++) if (!draw[i] && !textual(info[i]) && (info[i].n < 40 || (info[i].n < 600 && draw[i - 1] && draw[i + 1])) && (draw[i - 1] || draw[i + 1])) { draw[i] = ch = true; } }
    const textPages = info.filter(x => x.n >= 40).length;
    const body = [], drawings = [];
    draw.forEach((d, i) => (d ? drawings : body).push(i));
    if (!textPages) return { scan: true, body, draw: [], map: new Map(), from: '' };
    const bodyText = body.map(i => pageText(info[i].str)).join('\n');
    let map = signList(bodyText), from = map.size ? 'list' : '', extra = [];
    // names from the text: not from a gazette's front page, whose (54) 발명의 명칭 … (57) 요약 would read as '시스템(57)'
    const m2 = signsFromBody(body.filter(i => (info[i].str.match(/\(\s*(?:11|12|19|21|22|43|45|51|54|57|72|73|74)\s*\)/g) || []).length < 3).map(i => pageText(info[i].str)).join('\n'));
    if (map.size < 3) { if (m2.size > map.size) { map = m2; from = 'body'; } }
    else for (const [c, n] of m2) if (!map.has(c) && /\d{2}/.test(c) && m2.n.get(c) >= 2) { map.set(c, n); extra.push(c); }   // used in the text, left out of 【부호의 설명】 (232 레이저빔)
    const isSpec = map.size >= 3 || info.some(x => SPEC_MARK.test(x.str));
    if (!isSpec || !body.length) return { body, draw: [], map, from, extra };
    // a mostly-scanned gazette (pictures with no text) can't be split until it is read: no drawing pages then
    if (!drawings.length && info.filter(x => x.n < 40).length > n / 2) return { scan: true, body, draw: [], map, from, extra };
    return { body, draw: drawings, map, from, extra };
  })();
}

/* page furniture out: gazette headers (공개특허 10-…), and short lines with no letters (page numbers like - 7 -) */
const pageText = s => s.normalize('NFKC').replace(/[\uE000-\uF8FF\u0000-\u0008]/g, ' ').replace(HEADER_JUNK, ' ').split('\n').filter(l => LETTER.test(l) || l.trim().length > 12 || /[:：]/.test(l)).join('\n');

/* ---- numeral → name, from 【부호의 설명】 / Reference Signs List ---- */
function expandCodes(s) {
  const out = [];
  for (const part of s.split(/\s*(?:,|、|및|and)\s*/)) {
    // 115b-1, 100-2: a sub-numbered part (the number after the hyphen is the smaller); 10-12 is a range
    const sub = part.replace(/\s+/g, '').match(/^([A-Za-z]{0,2}\d{1,4}[A-Za-z]?)-(\d{1,2})'*$/);
    if (sub && (/[A-Za-z]$/.test(sub[1]) || +sub[2] < +sub[1].replace(/\D/g, ''))) { out.push(sub[1] + '-' + sub[2]); continue; }
    const r = part.match(/^([A-Za-z]{0,2})\s?(\d{1,4})([A-Za-z]?)'*\s*(?:~|∼|-|내지|to)\s*(?:[A-Za-z]{0,2})\s?(\d{1,4})([A-Za-z]?)'*$/);
    if (r) {
      const pre = r[1], a = +r[2], b = +r[4];
      if (r[3] && r[5] && a === b) { for (let c = r[3].charCodeAt(0); c <= r[5].charCodeAt(0) && out.length < 40; c++) out.push(pre + a + String.fromCharCode(c)); continue; }
      if (!r[3] && !r[5] && b > a && b - a <= 30) { for (let k = a; k <= b; k++) out.push(pre + k); continue; }
      out.push(pre + r[2] + r[3], pre + r[4] + r[5]); continue;
    }
    const c = part.replace(/\s+/g, ''); if (CODE_ONE.test(c) || /^[A-Z]$/.test(c)) out.push(c);    // V : 차량의 속도
  }
  return out;
}
function cleanName(s) {
  s = String(s).split('【')[0].replace(/[\uE000-\uF8FF]/g, ' ').replace(/\[\s*\d{4,5}\s*\]/g, ' ').replace(/\s+/g, ' ').replace(/^[\s,;:：.、·\-–]+|[\s,;:：.、·\-–]+$/g, '').trim();
  if (!s || !LETTER.test(s) || /^(?:도|FIG|Fig)\b/.test(s)) return '';
  return s.length > 40 ? s.slice(0, 40).trim() : s;
}
function parseSigns(sec) {
  const out = new Map();
  sec = sec.replace(/[\[【]\s*\d{4,5}\s*[\]】]/g, ' ');       // paragraph numbers ([0073], 【0097】) wherever the text layer put them
  const put = (codes, name) => { name = cleanName(name); if (!name) return; for (const c of expandCodes(codes)) if (!out.has(c)) out.set(c, name); };
  const colon = [...sec.matchAll(new RegExp(String.raw`(?:^|[\s,;、·】)])(${CODE_SRC}(?:\s*(?:,|、|~|∼|-|내지|및)\s*${CODE_SRC})*|[A-Z](?=\s*[:：]))\s*(?:[:：]|;(?=\s*[^\d\s])|\.(?=\s*[^\d\s]))\s*`, 'g'))];    // 150;제어부 (a ; for a :) too
  if (colon.length >= 2) {
    colon.forEach((m, k) => put(m[1], sec.slice(m.index + m[0].length, k + 1 < colon.length ? colon[k + 1].index : sec.length)));
    return out;
  }
  const sp = [...sec.matchAll(new RegExp(String.raw`(?:^|[\s,;、·】)])(${CODE_SRC}(?:\s*(?:,|、|~|∼)\s*${CODE_SRC})*)\s+(?=[^\s\d:：])`, 'g'))];
  if (sp.length >= 3) sp.forEach((m, k) => put(m[1], sec.slice(m.index + m[0].length, k + 1 < sp.length ? sp[k + 1].index : sec.length)));
  return out;
}
function signList(text) {
  let best = new Map(); text = String(text).normalize('NFKC').replace(HEADER_JUNK, ' ');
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
  for (const m of text.matchAll(/\(([A-Za-z]{0,2}\d{1,4}[a-z]?(?:-\d{1,2})?'*)\)/g)) {          // 한국어: 명칭(부호)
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
  const out = new Map(); out.n = new Map();      // out.n: how many times each numeral is named in the text
  for (const [code, list] of occ) {
    const n = list.length, cnt = new Map(); out.n.set(code, n);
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
  const hlt = e.kind === 'hlt';   // a patent document (.hlt) made into a PDF is a spec like any other; from a mail it is only offered
  if (e.isNew || (e.mkey && !hlt) || e.sample || e.img || (e.conv && !hlt) || t.pages.length < 2) return;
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
    spec: { fp: t.fp, src: t.name, srcId: t.id, pages: info.draw, map: [...info.map], from: info.from, extra: info.extra || [], nbody: info.body.length } };
  const t2 = await Q.open(entry);
  if (!t2) return;
  if (effLayout() === 'f' && Q !== panes[0]) showRight(Q);
  setActive(P.i);
  toast(`${auto ? '명세서로 보여 ' : ''}도면 ${info.draw.length}쪽을 창 ${Q.i + 1}에 따로 띄웠습니다${info.map.size ? ` · 도면 속 부호에 색 상자와 명칭을 표시합니다` : ' · 부호의 설명을 찾지 못해 부호 명칭은 표시하지 않습니다'}`, 4500);
}

/* ---- numerals on the drawing pages ---- */
const specMap = t => t.specMap ||= new Map(t.entry.spec.map);   // numeral → name
const specExtra = (t, c) => !!t.entry.spec.extra?.includes(c);   // a name taken from the text: the numeral is missing from 【부호의 설명】
function codeFix(c, map) {            // OCR reads S as 5 now and then: 5110 → S110 when only that is a known numeral
  if (map.has(c)) return c;
  if (/^5\d{2,4}$/.test(c) && map.has('S' + c.slice(1))) return 'S' + c.slice(1);
  if (/^[1lI]\d{1,3}$/.test(c) && map.has('i' + c.slice(1))) return 'i' + c.slice(1);     // i1 read as 11
  const one = c.replace(/[iIl|]/g, '1'); if (one !== c && map.has(one)) return one;      // a 1 with a leader line ending on it reads as i: i11c, 1i1e → 111c, 111e
  const h = c.replace(/^(.*[A-Za-z])(\d{1,2})$/, '$1-$2'); if (h !== c && map.has(h)) return h;      // 115b-1 read without its hyphen
  return c;
}
function textNums(tc) {               // numerals that are real text (vector drawings): items made of numerals only
  const out = [];
  for (const it of tc.raw.items) {
    const s = (it.str || '').trim().replace(/[‐‑‒–—―−]/g, '-'); if (!s || /[^0-9A-Za-z',\s\-]/.test(s)) continue;
    const toks = s.split(/[\s,]+/).filter(Boolean); if (!toks.length || !toks.every(x => CODE_ONE.test(x))) continue;
    const tr = it.transform, x = tr[4], y = tr[5], vert = Math.abs(tr[1]) > Math.abs(tr[0]);
    const h = vert ? (Math.hypot(tr[0], tr[1]) || 8) : (it.height || Math.hypot(tr[2], tr[3]) || 8), w = (vert ? it.width || it.height : it.width) || h * s.length * 0.55;
    let pos = 0;
    for (const tok of toks) {
      const k = s.indexOf(tok, pos); pos = k + tok.length;
      const a0 = w * k / s.length, a1 = w * (k + tok.length) / s.length;
      if (!vert) out.push([tok, x + a0, y - h * 0.15, x + a1, y + h * 0.85, 99]);
      else if (tr[1] > 0) out.push([tok, x - h * 0.85, y + a0, x + h * 0.15, y + a1, 99]);      // written upwards (turned anticlockwise)
      else out.push([tok, x - h * 0.15, y - a1, x + h * 0.85, y - a0, 99]);                      // written downwards (turned clockwise)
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
/* wipe everything on a black-and-white picture that is not the size of a numeral's digit (box edges, leader lines, hatching, most
   of a Hangul syllable's strokes); the dot over an i stays. hk = digit height in pixels. Returns the digit-sized marks */
function keepDigits(im, hk, dropEdge) {
  const cw = im.width, ch = im.height, d = im.data, n = cw * ch, lab = new Int32Array(n), box = [null];
  for (let p = 0; p < n; p++) lab[p] = d[p * 4] + d[p * 4 + 1] + d[p * 4 + 2] < 540 ? 0 : -1;
  const st = [];
  for (let p = 0; p < n; p++) {
    if (lab[p] !== 0) continue;
    const id = box.length; st.push(p); lab[p] = id; let l = cw, r = 0, tp = ch, bt = 0;
    while (st.length) {
      const q = st.pop(), X = q % cw, Y = (q - X) / cw;
      if (X < l) l = X; if (X > r) r = X; if (Y < tp) tp = Y; if (Y > bt) bt = Y;
      if (X > 0 && lab[q - 1] === 0) { lab[q - 1] = id; st.push(q - 1); } if (X < cw - 1 && lab[q + 1] === 0) { lab[q + 1] = id; st.push(q + 1); }
      if (Y > 0 && lab[q - cw] === 0) { lab[q - cw] = id; st.push(q - cw); } if (Y < ch - 1 && lab[q + cw] === 0) { lab[q + cw] = id; st.push(q + cw); }
    }
    const bh = bt - tp + 1, bw = r - l + 1, edge = dropEdge && (l === 0 || tp === 0 || r === cw - 1 || bt === ch - 1);
    box.push({ l, r, tp, bt, keep: !edge && bh >= hk * 0.55 && bh <= hk * 1.45 && bw <= hk * 1.05, small: !edge && bh < hk * 0.35 && bw < hk * 0.35 });
  }
  const digits = box.filter(b => b?.keep);
  for (const b of box) if (b?.small && digits.some(g => (b.l + b.r) / 2 >= g.l - hk * 0.2 && (b.l + b.r) / 2 <= g.r + hk * 0.2 && b.bt <= g.tp + hk * 0.1 && g.tp - b.bt < hk * 0.6)) b.keep = true;
  // a thin stroke of a digit that came apart from it (the foot of a serif 2 — without it the 2 reads as 7): a piece that lies
  // mostly inside a digit's box is part of that digit
  for (const b of box) {
    if (!b || b.keep || b.r - b.l > hk * 1.1 || b.bt - b.tp > hk * 1.1) continue;
    const area = (b.r - b.l + 1) * (b.bt - b.tp + 1), e = hk * 0.12;
    if (digits.some(g => { const w = Math.min(b.r, g.r + e) - Math.max(b.l, g.l - e) + 1, h = Math.min(b.bt, g.bt + e) - Math.max(b.tp, g.tp - e) + 1; return w > 0 && h > 0 && w * h >= area * 0.6; })) b.keep = true;
  }
  // the hyphen of 115b-1: a short flat stroke half-way up, between two digits close by
  for (const b of box) {
    if (!b || b.keep) continue;
    const bh = b.bt - b.tp + 1, bw = b.r - b.l + 1, cy = (b.tp + b.bt) / 2;
    if (bh > hk * 0.3 || bw < hk * 0.15 || bw > hk * 0.9) continue;
    const mid = g => cy > g.tp + (g.bt - g.tp) * 0.25 && cy < g.bt - (g.bt - g.tp) * 0.2;
    if (digits.some(g => g.r <= b.l + 2 && b.l - g.r < hk * 0.5 && mid(g)) && digits.some(g => g.l >= b.r - 2 && g.l - b.r < hk * 0.5 && mid(g))) { b.keep = true; b.hyphen = true; }
  }
  for (let p = 0; p < n; p++) { const v = lab[p] > 0 && box[lab[p]].keep ? 0 : 255; d[p * 4] = d[p * 4 + 1] = d[p * 4 + 2] = v; }
  return [...digits, ...box.filter(b => b?.hyphen)];     // a hyphen joins the digits on either side into one numeral
}
/* a word that came out wrong (a leader line or a nearby picture or label ran into the numeral): cut it out with a margin, keep
   only digit-sized marks (and the dot over an i), wipe the rest, enlarge, and read again — returns every numeral found there */
async function rereadNum(w, src, bb, dh) {
  const m = Math.round(dh * 0.5), x0 = Math.max(0, Math.floor(bb.x0 - m)), y0 = Math.max(0, Math.floor(bb.y0 - m)), x1 = Math.min(src.width, Math.ceil(bb.x1 + m)), y1 = Math.min(src.height, Math.ceil(bb.y1 + m)), W = x1 - x0, H = y1 - y0;
  if (W < 8 || H < 8 || W * H > 4e6) return [];
  const k = Math.max(1, Math.min(3, 64 / dh)), c = document.createElement('canvas'), cw = c.width = Math.round(W * k), ch = c.height = Math.round(H * k), hk = dh * k;
  const x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#fff'; x.fillRect(0, 0, cw, ch); x.imageSmoothingQuality = 'high';
  x.drawImage(src, x0, y0, W, H, 0, 0, cw, ch);
  const im = x.getImageData(0, 0, cw, ch), digits = keepDigits(im, hk, true);
  x.putImageData(im, 0, 0);
  if (!digits.length) { c.width = c.height = 0; return []; }
  // marks in a row close together are one numeral: read each group on its own, so a stray Hangul stroke next to it can't spoil it
  const groups = [];
  for (const g of digits.sort((a, b) => a.l - b.l)) {     // (hyphens of 115b-1 are among them, so 115b-1 stays one group)
    const cy = (g.tp + g.bt) / 2, last = groups.find(q => g.l - q.r <= hk * 0.45 && Math.abs((q.tp + q.bt) / 2 - cy) < hk * 0.6);
    if (last) { last.r = Math.max(last.r, g.r); last.l = Math.min(last.l, g.l); last.tp = Math.min(last.tp, g.tp); last.bt = Math.max(last.bt, g.bt); }
    else groups.push({ l: g.l, r: g.r, tp: g.tp, bt: g.bt });
  }
  try {
    const out = [];
    for (const q of groups.slice(0, 5)) {
      const pad = Math.round(hk * 0.5), gx = Math.max(0, q.l - pad), gy = Math.max(0, q.tp - hk * 0.7 | 0), gw = Math.min(cw, q.r + pad) - gx, gh = Math.min(ch, q.bt + pad) - gy;
      const gc = document.createElement('canvas'); gc.width = gw; gc.height = gh; const gx2 = gc.getContext('2d'); gx2.drawImage(c, gx, gy, gw, gh, 0, 0, gw, gh);
      SPEC.dbgImg?.push(gc.toDataURL());
      const { data } = await w.recognize(gc, {}, { blocks: true, text: false });
      for (const b of data.blocks || []) for (const para of b.paragraphs || []) for (const line of para.lines || []) for (const wd of line.words || []) {
        const t = codeChars(wd.text); if (!CODE_ONE.test(t)) continue;
        out.push({ c: t, conf: wd.confidence, bb: { x0: x0 + (gx + wd.bbox.x0) / k, y0: y0 + (gy + wd.bbox.y0) / k, x1: x0 + (gx + wd.bbox.x1) / k, y1: y0 + (gy + wd.bbox.y1) / k } });
      }
      gc.width = gc.height = 0;
    }
    return out;
  } finally { c.width = c.height = 0; }
}
/* one numeral cut from the sheet as drawn (a small margin, no enlarging, nothing wiped) and read alone; the word nearest the middle */
async function cropRead(w, src, bb, dh) {
  const m = Math.round(dh * 0.45), x0 = Math.max(0, Math.floor(bb.x0 - m)), y0 = Math.max(0, Math.floor(bb.y0 - m)), x1 = Math.min(src.width, Math.ceil(bb.x1 + m)), y1 = Math.min(src.height, Math.ceil(bb.y1 + m));
  const W = x1 - x0, H = y1 - y0; if (W < 8 || H < 8 || W > dh * 8 || H > dh * 3) return null;
  const c = document.createElement('canvas'); c.width = W; c.height = H; c.getContext('2d').drawImage(src, x0, y0, W, H, 0, 0, W, H);
  try {
    const { data } = await w.recognize(c, {}, { blocks: true, text: false }); let best = null;
    for (const b of data.blocks || []) for (const para of b.paragraphs || []) for (const line of para.lines || []) {
      // words of a line that nearly touch are one numeral: 115b and -1 read apart are 115b-1
      const runs = [];
      for (const wd of [...(line.words || [])].sort((p, q) => p.bbox.x0 - q.bbox.x0)) {
        const r = runs[runs.length - 1];
        if (r && wd.bbox.x0 - r.x1 < dh * 0.35) { r.t += wd.text || ''; r.x1 = wd.bbox.x1; r.conf = Math.min(r.conf, wd.confidence); r.y0 = Math.min(r.y0, wd.bbox.y0); r.y1 = Math.max(r.y1, wd.bbox.y1); }
        else runs.push({ t: wd.text || '', x0: wd.bbox.x0, x1: wd.bbox.x1, y0: wd.bbox.y0, y1: wd.bbox.y1, conf: wd.confidence });
      }
      for (const r of runs) {
        const t = codeChars(r.t); if (!CODE_ONE.test(t)) continue;
        const d = Math.abs((r.x0 + r.x1) / 2 - W / 2) + Math.abs((r.y0 + r.y1) / 2 - H / 2);
        if (!best || d < best.d) best = { c: t, conf: r.conf, d };
      }
    }
    return best;
  } finally { c.width = c.height = 0; }
}
/* of two readings of one spot, the fuller numeral wins (115b-1 over 115b, whose -1 came apart), else the surer */
function keepsOver(a, b, map) {
  if (a[0] !== b[0] && map.has(a[0]) && a[0].startsWith(b[0] + '-')) return true;
  if (a[0] !== b[0] && map.has(b[0]) && b[0].startsWith(a[0] + '-')) return false;
  return a[5] > b[5];
}
/* two readings [code, x1, y1, x2, y2, conf] of the same spot: the same numeral close by, or any numerals whose boxes mostly overlap */
function sameSpot(a, b, tol) {
  if (a[0] === b[0]) return Math.abs((a[1] + a[3]) / 2 - (b[1] + b[3]) / 2) < tol && Math.abs((a[2] + a[4]) / 2 - (b[2] + b[4]) / 2) < tol;
  const w = Math.min(a[3], b[3]) - Math.max(a[1], b[1]), h = Math.min(a[4], b[4]) - Math.max(a[2], b[2]);
  return w > 0 && h > 0 && w * h > 0.5 * Math.min((a[3] - a[1]) * (a[4] - a[2]), (b[3] - b[1]) * (b[4] - b[2]));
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
    const tr = it.transform, x = tr[4], y = tr[5], vert = Math.abs(tr[1]) > Math.abs(tr[0]);     // vert: text set sideways
    const h = vert ? (Math.hypot(tr[0], tr[1]) || 8) : (it.height || Math.hypot(tr[2], tr[3]) || 8), wd = it.width || h * it.str.length * 0.6;
    const [a, b, c, d] = vp.convertToViewportRectangle(!vert ? [x, y - h * 0.3, x + wd, y + h * 1.05]
      : tr[1] > 0 ? [x - h * 1.05, y, x + h * 0.3, y + wd] : [x - h * 0.3, y - wd, x + h * 1.05, y]);
    ctx.fillRect(Math.min(a, c) - 3, Math.min(b, d) - 3, Math.abs(c - a) + 6, Math.abs(d - b) + 6);
  }
  const map = specMap(t);
  // read only the characters the numerals use: digits, and the letters of codes like S110 or i1
  const wl = '0123456789' + [...new Set([...map.keys()].filter(c => /\d/.test(c)).join('').replace(/[^A-Za-z\-]/g, ''))].join('');   // and - for 115b-1
  if (SPEC.wl !== wl) { await w.setParameters({ tessedit_char_whitelist: wl }); SPEC.wl = wl; }
  const read = async (src, back, dh0 = 0, orig = src, pre = null) => {
    const { data } = pre || await w.recognize(src, {}, { blocks: true, text: false });
    const words = [];
    for (const b of data.blocks || []) for (const para of b.paragraphs || []) for (const line of para.lines || []) {
      const ws = [...(line.words || [])].sort((p, q) => p.bbox.x0 - q.bbox.x0);
      for (let k = 0; k < ws.length; k++) {
        const wd = ws[k], nx = ws[k + 1];
        SPEC.dbg?.push(['w', i, wd.text, Math.round(wd.confidence), Math.round(wd.bbox.x0), Math.round(wd.bbox.y0), Math.round(wd.bbox.x1), Math.round(wd.bbox.y1)]);
        // 115b and -1 read as two words that nearly touch: one numeral, 115b-1
        if (nx && nx.bbox.x0 - wd.bbox.x1 < (wd.bbox.y1 - wd.bbox.y0) * 0.35 && /^[-‐‑‒–—―−]/.test((nx.text || '').trim())) {
          const j = codeChars((wd.text || '') + (nx.text || ''));
          if (CODE_ONE.test(j) && j.includes('-')) { words.push({ c: j, conf: Math.min(wd.confidence, nx.confidence), bb: { x0: wd.bbox.x0, y0: Math.min(wd.bbox.y0, nx.bbox.y0), x1: nx.bbox.x1, y1: Math.max(wd.bbox.y1, nx.bbox.y1) } }); k++; continue; }
        }
        const c = codeChars(wd.text);
        if (/\d/.test(c) && c.length <= 10) words.push({ c, conf: wd.confidence, bb: wd.bbox });   // i1i3 (i1, i3 run together) too: the re-read splits it
      }
    }
    // how tall a numeral is on this sheet: the well-read ones tell
    const hs = words.filter(x => x.conf >= 85 && CODE_ONE.test(x.c)).map(x => x.bb.y1 - x.bb.y0).sort((a, b) => a - b);
    const dh = dh0 || (hs.length ? hs[hs.length >> 1] : Math.max(12, Math.max(src.width, src.height) * 0.011));
    const out = [];
    const add = async (c, conf, bb) => {
      // check every numeral once more on its own, cut from the sheet as drawn: read alone it is read best (the whole-sheet and
      // cleaned readings now and then take a serif 3 for a 5 or a 2 for a 7)
      const v = await cropRead(w, orig, bb, dh);
      SPEC.dbg?.push(['chk', i, c, v && v.c + '@' + Math.round(v.conf)]);
      // …but a check that only lost the end of it (115b-1 read as 115b: the -1 came apart) does not overrule it
      if (v && v.c !== c && v.conf >= 80 && (map.has(v.c) || !map.has(c)) && !(map.has(c) && c.startsWith(v.c))) { c = v.c; conf = v.conf; }
      const [x0, y0, x1, y1] = back(bb), hpt = (y1 - y0) / sc, wpt = (x1 - x0) / sc;
      if (hpt < 3 || hpt > 30 || wpt > hpt * 0.95 * c.length + 6) return;        // too small / large, or too wide to be the numeral
      const [pa, pb] = vp.convertToPdfPoint(x0, y1), [pc, pd] = vp.convertToPdfPoint(x1, y0), row = [c, Math.min(pa, pc), Math.min(pb, pd), Math.max(pa, pc), Math.max(pb, pd), Math.round(conf)];
      const k = out.findIndex(o => sameSpot(o, row, dh / sc));
      if (k < 0) out.push(row); else if (keepsOver(row, out[k], map)) out[k] = row;
    };
    for (const x of words) {
      if (x.conf >= 80 && map.has(codeFix(x.c, map))) { await add(codeFix(x.c, map), x.conf, x.bb); continue; }
      const re = await rereadNum(w, src, x.bb, dh);
      SPEC.dbg?.push(['re', i, x.c, re.map(r => r.c + '@' + Math.round(r.conf)).join(' ')]);
      const good = re.filter(r => map.has(codeFix(r.c, map)) && r.conf >= 30);
      const whole = codeFix(x.c, map);
      // two readings agree on a known numeral, however unsure each was (a small 115c is often read with confidence near 0)
      let agree = whole.length > 1 && map.has(whole) && re.some(r => codeFix(r.c, map) === whole);
      // or the numeral cut out as drawn says the same (the third reading)
      if (!agree && whole.length > 1 && map.has(whole) && !good.length) { const v = await cropRead(w, orig, x.bb, dh); agree = !!v && codeFix(v.c, map) === whole; SPEC.dbg?.push(['3rd', i, x.c, v && v.c]); }
      // the box of what the re-read found: the numeral without the bit of leader line the word took in
      const rb = re.length ? { x0: Math.min(...re.map(r => r.bb.x0)), y0: Math.min(...re.map(r => r.bb.y0)), x1: Math.max(...re.map(r => r.bb.x1)), y1: Math.max(...re.map(r => r.bb.y1)) } : x.bb;
      if (agree) await add(whole, Math.max(50, x.conf, ...re.map(r => r.conf)), rb);
      // the word itself is a known numeral and the re-read only found the front of it (115b of 115b-2): keep the word
      else if (good.length && map.has(whole) && good.every(r => whole.startsWith(codeFix(r.c, map) + '-'))) await add(whole, Math.max(...good.map(r => r.conf)), rb);
      else if (good.length) for (const r of good) await add(codeFix(r.c, map), r.conf, r.bb);
      else if (CODE_ONE.test(x.c) && x.conf >= 50) await add(x.c, x.conf, x.bb);
    }
    return { out, dh };
  };
  // two readings of each sheet: as drawn, and with only digit-sized marks left (a numeral run into by a line or lost among the
  // drawing's strokes turns up in one or the other); the same numeral found twice in one place counts once
  const both = async (src, back, pre) => {
    SPEC.dbg?.push(['pass', i, 'as drawn']);
    const a = await read(src, back, 0, src, pre), x2 = src.getContext('2d', { willReadFrequently: true }), im = x2.getImageData(0, 0, src.width, src.height);
    keepDigits(im, a.dh, false);
    const cl = document.createElement('canvas'); cl.width = src.width; cl.height = src.height; cl.getContext('2d').putImageData(im, 0, 0);
    SPEC.dbg?.push(['pass', i, 'digits only']);
    const b = await read(cl, back, a.dh, src); cl.width = cl.height = 0;
    const out = [...a.out];         // the drawing as drawn wins a tie: the cleaned copy is only there for what the first reading missed
    for (const r of b.out) { const k = out.findIndex(o => sameSpot(o, r, a.dh / sc)); if (k < 0) out.push(r); else if (keepsOver(r, out[k], map)) out[k] = r; }
    out.dh = a.dh; return out;
  };
  // which way up: a figure is often set sideways on the sheet, turned a quarter either way. A quick reading each way counts the
  // numerals of the description it finds surely read; the page is then read fully the way(s) that found them. The reading as drawn
  // is the first pass anyway; the sideways ones are only tried when it found few, at half size (four times quicker; the numerals
  // are still well over the size the reader needs)
  const probe = async src => {
    const r = await w.recognize(src, {}, { blocks: true, text: false }); let hits = 0, nums = 0;
    for (const b of r.data.blocks || []) for (const para of b.paragraphs || []) for (const line of para.lines || []) for (const wd of line.words || []) {
      const c = codeChars(wd.text); if (!/\d/.test(c)) continue; nums++;
      if (wd.confidence >= 80 && map.has(codeFix(c, map))) hits++;
    }
    return { pre: r, hits, nums };
  };
  const turn = (cw, k = 1) => {     // the sheet turned a quarter, clockwise (a figure lying on its left side) or anticlockwise; k: size
    const W = cv.width, H = cv.height, rc = document.createElement('canvas'); rc.width = Math.round(H * k); rc.height = Math.round(W * k);
    const rx = rc.getContext('2d'); rx.imageSmoothingQuality = 'high'; rx.scale(k, k);
    if (cw) { rx.translate(H, 0); rx.rotate(Math.PI / 2); } else { rx.translate(0, W); rx.rotate(-Math.PI / 2); }
    rx.drawImage(cv, 0, 0);
    return { src: rc, cw, back: cw ? bb => [bb.y0, H - bb.x1, bb.y1, H - bb.x0] : bb => [W - bb.y1, bb.x0, W - bb.y0, bb.x1] };
  };
  const ways = [{ src: cv, back: bb => [bb.x0, bb.y0, bb.x1, bb.y1], ...(await probe(cv)) }];
  SPEC.dbg?.push(['probe', i, 'up', ways[0].hits, ways[0].nums]);
  if (map.size && (ways[0].hits < 4 || ways[0].hits * 4 < ways[0].nums)) {
    for (const cw of [true, false]) {
      const o = turn(cw, 0.5), r = await probe(o.src); o.src.width = o.src.height = 0;
      ways.push({ cw, hits: r.hits, nums: r.nums }); SPEC.dbg?.push(['probe', i, cw ? 'cw' : 'ccw', r.hits, r.nums]);
    }
  }
  const best = Math.max(...ways.map(o => o.hits));
  // every way that found a fair share is read in full (a sheet may hold an upright figure and a sideways one); what two ways put
  // on the same spot is settled as between two readings
  // (with only a couple found any way, the way that found the most, upright on a tie; turning for a single one is not worth it: a
  // sideways reading of plain writing can make one numeral up)
  const use = best < 3 ? [ways.reduce((a, o) => o.hits > a.hits && o.hits >= 2 ? o : a)] : ways.filter((o, k) => o.hits >= Math.max(k ? 3 : 1, best * 0.4));
  let got = [];
  for (const o of use) {
    if (!o.src) Object.assign(o, turn(o.cw));
    const part = await both(o.src, o.back, o.pre), tol = (part.dh || 30) / sc;
    for (const r of part) { const k = got.findIndex(x => sameSpot(x, r, tol)); if (k < 0) got.push(r); else if (keepsOver(r, got[k], map)) got[k] = r; }
  }
  for (const o of ways) if (o.src && o.src !== cv) o.src.width = o.src.height = 0;
  cv.width = cv.height = 0;
  return got;
}
async function specTags(t) {
  const sp = t.entry.spec, P = () => t.pane; if (!sp || t.ntag) return;
  const map = specMap(t);
  t.ntag = { pages: new Map(), done: 0, total: t.pages.length, run: !!map.size, stop: false, err: '' };
  if (!map.size) { if (P().t === t) P().showNotice(); return; }
  const key = 'ntag5:' + sp.fp,   // 5: v1.20.3 reader (results of earlier readers are not reused)
    cache = (await IDB.get(key).catch(() => null)) || {};
  for (const k of ['ntag:', 'ntag2:', 'ntag3:', 'ntag4:']) IDB.del(k + sp.fp);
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
/* ---- how the numerals are shown: 'box' — a see-through coloured box on each numeral and a key of colour → numeral → name beside
   the page (the drawing's lines stay visible however many numerals there are); 'tag' — a name tag beside each numeral; 'off' ---- */
const NMODES = { box: '색 상자', tag: '이름표', off: '끄기' };
const codeParts = c => { const m = /^([A-Za-z]*)(\d+)(.*)$/.exec(c); return m ? [m[1] ? 1 : 0, m[1], +m[2], m[3]] : [2, c, 0, '']; };
const cmpStr = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const codeOrder = (a, b) => { const x = codeParts(a), y = codeParts(b); return x[0] - y[0] || cmpStr(x[1], y[1]) || x[2] - y[2] || cmpStr(x[3], y[3]); };
/* colours: each numeral keeps its colour from page to page (by its place in the list), except that two numerals on the same page
   never get look-alike colours — then the later one takes the colour farthest from those already used there */
const NHUES = [210, 0, 120, 270, 30, 180, 300, 60, 240, 90, 330, 150, 225, 15, 135, 285, 45, 195, 315, 75, 255, 105, 345, 165];
const hueGap = (a, b) => { const d = Math.abs(a - b) % 360; return Math.min(d, 360 - d); };
function pageHues(t, codes) {
  const order = t.specOrder ||= new Map([...specMap(t).keys()].sort(codeOrder).map((c, k) => [c, k]));
  const out = new Map(), used = [];
  for (const c of [...codes].sort(codeOrder)) {
    let h = NHUES[(order.get(c) ?? 0) % NHUES.length];
    if (used.some(u => hueGap(u, h) < 32)) h = NHUES.reduce((b, x) => { const d = Math.min(...used.map(u => hueGap(u, x))); return d > b.d ? { h: x, d } : b; }, { h, d: -1 }).h;
    out.set(c, h); used.push(h);
  }
  return out;
}
/* the named numerals found on a page, in the page's own units (scale 1, with the view's rotation) */
function pageCodes(t, i) {
  const p = t.pages[i], list = t.ntag?.pages.get(i); if (!p || !list?.length) return null;
  const map = specMap(t), v1 = p.vp1 || p.proxy.getViewport({ scale: 1, rotation: (p.proxy.rotate + t.rot) % 360 }), W = v1.width, H = v1.height;
  const seen = new Set(), items = [];
  for (const [c0, x1, y1, x2, y2, conf] of list) {
    const c = codeFix(c0, map), name = map.get(c); if (!name || (c.length < 2 && conf < 85)) continue;
    const [a, b, cc, d] = v1.convertToViewportRectangle([x1, y1, x2, y2]), l = Math.min(a, cc), r = Math.max(a, cc), tp = Math.min(b, d), bt = Math.max(b, d);
    const key = c + ':' + Math.round(l / 6) + ':' + Math.round(tp / 6); if (seen.has(key)) continue; seen.add(key);
    items.push({ c, name, l, r, tp, bt });
  }
  return items.length ? { items, W, H } : null;
}
function tagHtml(t, i) {
  if (SPEC.mode === 'off') return '';
  const pc = pageCodes(t, i); if (!pc) return '';
  return SPEC.mode === 'box' ? boxHtml(t, pc) : nameTagHtml(pc);
}
function boxHtml(t, { items, W, H }) {
  const pad = 1.8, hue = pageHues(t, new Set(items.map(x => x.c)));
  return items.map(x => `<span class="nbox" data-c="${esc(x.c)}" data-name="${esc(x.name)}" title="${esc(`${x.c} ${x.name} — 누르면 명세서 본문에서 찾습니다`)}" style="--h:${hue.get(x.c)};left:${(x.l - pad) / W * 100}%;top:${(x.tp - pad) / H * 100}%;width:${(x.r - x.l + pad * 2) / W * 100}%;height:${(x.bt - x.tp + pad * 2) / H * 100}%"></span>`).join('');
}
/* name tags are placed in page units (a tag's text is 8.5 units high): beside the numeral, or left of it, or above / below,
   whichever overlaps no other tag and no other numeral — percent positions, so zoom needs no redraw (rotation goes through drawHls) */
const TAG_FS = 8.5, TAG_H = TAG_FS * 1.45 + 2;
const tagW = s => [...s].reduce((a, ch) => a + (/[\u1100-\u11ff\u3130-\u318f\uac00-\ud7a3\u3040-\u30ff\u4e00-\u9fff]/.test(ch) ? 0.98 : ch === ' ' ? 0.3 : 0.58), 0) * TAG_FS + TAG_FS * 0.8 + 2;
function nameTagHtml({ items, W, H }) {
  items = [...items].sort((a, b) => a.tp - b.tp || a.l - b.l);
  const taken = items.map(x => [x.l - 1, x.tp - 1, x.r + 1, x.bt + 1]), hit = (q, skip) => taken.some((o, k) => k !== skip && q[0] < o[2] && q[2] > o[0] && q[1] < o[3] && q[3] > o[1]);
  let html = '';
  items.forEach((x, k) => {
    const short = x.name.length > 14 ? x.name.slice(0, 13) + '…' : x.name, w = Math.min(tagW(short), W * 0.45), cy = (x.tp + x.bt) / 2;
    const spots = [[x.r + 2, cy - TAG_H / 2], [x.l - 2 - w, cy - TAG_H / 2], [x.r + 2, x.tp - TAG_H - 1], [x.r + 2, x.bt + 1], [x.l - 2 - w, x.tp - TAG_H - 1], [x.l - 2 - w, x.bt + 1],
      [x.l, x.tp - TAG_H - 1], [x.l, x.bt + 1]].filter(([X, Y]) => X >= 0 && Y >= 0 && X + w <= W && Y + TAG_H <= H);
    const [X, Y] = spots.find(([X, Y]) => !hit([X, Y, X + w, Y + TAG_H], k)) || spots[0] || [Math.min(x.r + 2, W - w), cy - TAG_H / 2];
    taken.push([X, Y, X + w, Y + TAG_H]);
    html += `<span class="ntag" data-c="${esc(x.c)}" data-name="${esc(x.name)}" title="${esc(`${x.c} ${x.name} — 누르면 명세서 본문에서 찾습니다`)}" style="left:${X / W * 100}%;top:${Y / H * 100}%">${esc(short)}</span>`;
  });
  return html;
}
/* the key beside the page (색 상자): colour · numeral · name for the page in view; hovering a row lights its boxes, and the reverse */
function specLegend(P) {
  const el = P.nleg; if (!el) return;
  const t = P.t, show = !!(t?.doc && t.entry?.spec && SPEC.mode === 'box' && specMap(t).size);
  if (P.el.classList.contains('legend') !== show) P.el.classList.toggle('legend', show);
  if (el.hidden === show) el.hidden = !show;
  if (!show) { el._key = ''; return; }
  const i = clamp(t.cur || 0, 0, t.pages.length - 1), pc = pageCodes(t, i), key = [t.id, i, pc?.items.length ?? -1, t.ntag?.run, t.ntag?.done].join(':');
  if (el._key === key) return; el._key = key;
  const map = specMap(t), codes = pc ? [...new Set(pc.items.map(x => x.c))].sort(codeOrder) : [], hue = pageHues(t, codes);
  el.innerHTML = `<div class="nl-h"><b>${i + 1}쪽 부호</b><span>${codes.length ? codes.length + '개' : ''}</span></div>`
    + (codes.length ? `<div class="nl-list">${codes.map(c => { const x = specExtra(t, c); return `<button class="nl-row${x ? ' x' : ''}" data-c="${esc(c)}" title="${esc(`${c} ${map.get(c)}${x ? ' — 【부호의 설명】에 없어 본문에서 가져온 명칭' : ''} — 누르면 명세서 본문에서 찾습니다`)}"><i style="--h:${hue.get(c)}"></i><b>${esc(c)}</b><span>${esc(map.get(c))}${x ? '<em>본문</em>' : ''}</span></button>`; }).join('')}</div>`
      : `<p class="nl-none">${t.ntag?.run ? '부호 찾는 중…' : '이 쪽에서 찾은 부호가 없습니다'}</p>`);
}
function specBind(P) {
  const el = P.nleg, light = (c, on) => {
    const t = P.t; if (!t?.pagesEl) return;
    for (const b of t.pagesEl.querySelectorAll(`.nbox[data-c="${CSS.escape(c)}"]`)) b.classList.toggle('on', on);
    for (const r of el.querySelectorAll(`.nl-row[data-c="${CSS.escape(c)}"]`)) { r.classList.toggle('on', on); if (on) r.scrollIntoView({ block: 'nearest' }); }
  };
  let cur = null;
  const over = e => { const g = e.target.closest('.nl-row, .nbox'); const c = g?.dataset.c || null; if (c === cur) return; if (cur) light(cur, false); cur = c; if (c) light(c, true); };
  el.addEventListener('mouseover', over); el.addEventListener('mouseleave', () => { if (cur) light(cur, false); cur = null; });
  P.view.addEventListener('mouseover', over);
  el.addEventListener('click', e => { const r = e.target.closest('.nl-row'); if (r && P.t?.entry?.spec) specFind(P.t, r.dataset.c); });
}
function specNotice(P, t) {
  if (t.entry?.spec) {
    const g = t.ntag, sp = t.entry.spec, map = specMap(t); let html;
    if (!map.size) html = `${icon('tag')}<span>도면 ${t.pages.length}쪽 · 【부호의 설명】을 찾지 못해 부호 명칭은 표시하지 않았습니다</span>`;
    else if (g?.run) html = `${icon('tag')}<span>도면 부호 찾는 중 ${g.done}/${g.total}쪽…</span><button class="btn sm" data-n="sp-stop">멈추기</button>`;
    else {
      const n = specCount(t);
      html = `${icon('tag')}<span>도면 ${t.pages.length}쪽 · 부호 ${n}개${g?.stop ? ' (멈춤)' : ''}${g?.err ? ' · 글자 인식 실패' : ''} · 명칭: ${sp.from === 'body' ? '본문(부호의 설명 없음)' : '부호의 설명'}</span>`
        + `<div class="nmode" role="group" aria-label="도면 부호 표시">${Object.entries(NMODES).map(([m, l]) => `<button class="btn sm${SPEC.mode === m ? ' pri' : ''}" data-n="sp-m:${m}" aria-pressed="${SPEC.mode === m}">${l}</button>`).join('')}</div>`
        + `<button class="btn sm" data-n="sp-list">부호 목록</button>` + (g?.stop ? '<button class="btn sm" data-n="sp-again">이어서 찾기</button>' : '');
    }
    P.notice.hidden = false; P.notice.innerHTML = html + `<button class="ib sm" data-n="x" title="닫기">${icon('x')}</button>`;
    return true;
  }
  if (!t.specN || !t.specInfo?.draw.length) return false;
  const I = t.specInfo;
  P.notice.hidden = false;
  P.notice.innerHTML = `${icon('tag')}<span>명세서로 보입니다 — 본문 ${I.body.length}쪽 · 도면 ${I.draw.length}쪽${I.map.size ? ` · 부호 ${I.map.size}개` : ''}. 도면만 옆 창에 띄우고 도면 속 부호에 명칭을 표시할 수 있습니다.</span><button class="btn sm" data-n="sp-split">도면 나눠 보기</button><button class="ib sm" data-n="x" title="닫기">${icon('x')}</button>`;
  return true;
}
const specCount = t => { const map = specMap(t); let n = 0; for (const l of t.ntag?.pages.values() || []) for (const x of l) if (map.has(codeFix(x[0], map)) && (x[0].length > 1 || x[5] >= 85)) n++; return n; };
function specMode(m) {
  if (!NMODES[m]) return;
  SPEC.mode = m; LS.set('ntagMode', m);
  for (const Q of panes) { for (const x of Q.tabs) if (x.entry?.spec) specDraw(x); Q.showNotice(); }
}
function specAct(P, n) {
  const t = P.t; if (!t) return;
  if (n === 'sp-split') specSplit(P, t);
  else if (n === 'sp-stop') { if (t.ntag) t.ntag.stop = true; }
  else if (n === 'sp-again') { t.ntag = null; specTags(t); }
  else if (n === 'sp-tag') specMode(SPEC.mode === 'box' ? 'tag' : SPEC.mode === 'tag' ? 'off' : 'box');      // pane menu: next way of showing
  else if (n.startsWith('sp-m:')) specMode(n.slice(5));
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
  const order = codeOrder;
  const pg = s => [...s].sort((a, b) => a - b).join(', ');
  const rows = [...map.keys()].sort(order).map(c => `<tr${where.has(c) ? '' : ' class="miss"'}><td>${esc(c)}</td><td>${esc(map.get(c))}${specExtra(t, c) ? ' <em class="nl-x">부호의 설명에 없음 · 본문에서</em>' : ''}</td><td>${where.has(c) ? pg(where.get(c)) + '쪽' : '—'}</td></tr>`).join('');
  const nx = (t.entry.spec.extra || []).length;
  const miss = [...map.keys()].filter(c => !where.has(c)).length, done = !t.ntag?.run && !t.ntag?.stop;
  const ex = [...extra.keys()].sort(order).map(c => `<b>${esc(c)}</b>(${pg(extra.get(c))}쪽)`).join(' · ');
  dialog({
    title: '도면 부호 목록', wide: true,
    html: `<p class="tip">부호 ${map.size}개 · 도면에서 찾은 부호 ${map.size - miss}개${miss ? ` · <b>도면에서 못 찾은 부호 ${miss}개</b>(회색)` : ''}${nx ? ` · <b>부호의 설명에 없이 본문에만 쓰인 부호 ${nx}개</b>` : ''}${done ? '' : ' — 아직 찾는 중이거나 멈춘 상태입니다'}. 그림 속 숫자는 글자 인식으로 찾으므로 빠지거나 잘못 읽힌 것이 있을 수 있습니다.</p>`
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
