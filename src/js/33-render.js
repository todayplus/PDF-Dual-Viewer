/* ---------- 문서 → PDF 변환 엔진 (메일 본문·첨부 미리보기용)
   HTML을 숨은 틀(iframe, 스크립트 금지·외부 연결 금지)에 실제 화면처럼 배치한 뒤
   ① 배경·테두리·그림·글자를 쪽 그림으로 그리고 ② 같은 자리에 보이지 않는 글자층을 넣어
   검색·선택·형광 표시를 PDF처럼 쓸 수 있게 만든다. ---------- */
const CSS_PT = 0.75;                       // 1 CSS px = 0.75 pt (96 dpi)
const PAGE_A4 = { w: 794, h: 1123 };       // 210 × 297 mm in CSS px
const SHEET_CSP = "default-src 'none'; img-src data: blob:; style-src 'unsafe-inline'; font-src data:";
const BASE_FONT = '"Malgun Gothic","맑은 고딕","Apple SD Gothic Neo","Noto Sans KR","Noto Sans CJK KR","Nanum Gothic",sans-serif';

async function zlibDeflate(u8) {
  return new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
}
const nextFrame = () => new Promise(r => requestAnimationFrame(() => r()));
/* file ID of a made PDF from what it was made of: the same mail or attachment gives the same ID, so saved-later marks and
   OCR results (kept per PDF fingerprint) come back for it, and two different attachments never share them */
async function contentId(...parts) {
  const enc = new TextEncoder(), bufs = parts.map(p => p instanceof Uint8Array ? p : enc.encode(String(p ?? '')));
  const all = new Uint8Array(bufs.reduce((a, b) => a + b.length + 1, 0)); let o = 0; for (const b of bufs) { all.set(b, o); o += b.length + 1; }
  let h;
  try { h = new Uint8Array(await crypto.subtle.digest('SHA-256', all)); } catch { h = crypto.getRandomValues(new Uint8Array(16)); }
  return [...h.subarray(0, 16)].map(b => b.toString(16).padStart(2, '0')).join('').toUpperCase();
}

/* a whole HTML document for the hidden frame: no scripts, nothing fetched from outside */
function sheetDoc(body, { css = '', head = '', lang = 'ko' } = {}) {
  return `<!DOCTYPE html><html lang="${lang}"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${SHEET_CSP}">`
    + `<style>html,body{margin:0;padding:0;background:#fff}body{font-family:${BASE_FONT};font-size:14px;line-height:1.5;color:#111;overflow-wrap:break-word}img{max-width:100%}pre{white-space:pre-wrap}${css}</style>${head}</head><body>${body}</body></html>`;
}

/* ---------- tiny TrueType font with empty glyphs: the invisible text layer needs a font, not shapes ---------- */
let GLYPHLESS = null;
function glyphlessFont() {
  if (GLYPHLESS) return GLYPHLESS;
  const T = {}, B = n => new DataView(new ArrayBuffer(n));
  let d = B(54);                                         // head
  d.setUint32(0, 0x10000); d.setUint32(4, 0x10000); d.setUint32(12, 0x5F0F3CF5); d.setUint16(16, 0x000B); d.setUint16(18, 1000);
  d.setInt16(38, -200); d.setInt16(40, 1000); d.setInt16(42, 800); d.setUint16(46, 8); d.setInt16(48, 2); T.head = d;
  d = B(36);                                             // hhea
  d.setUint32(0, 0x10000); d.setInt16(4, 800); d.setInt16(6, -200); d.setUint16(10, 1000); d.setInt16(16, 1000); d.setInt16(18, 1); d.setUint16(34, 2); T.hhea = d;
  d = B(32); d.setUint32(0, 0x10000); d.setUint16(4, 2); d.setUint16(14, 2); T.maxp = d;   // maxp 1.0, 2 glyphs
  d = B(8); d.setUint16(0, 1000); d.setUint16(4, 1000); T.hmtx = d;
  T.loca = B(8);                                         // short offsets, both glyphs empty
  T.glyf = B(0);
  d = B(36); d.setUint16(2, 1); d.setUint16(4, 3); d.setUint16(6, 1); d.setUint32(8, 12);   // cmap: one (3,1) format-4 subtable
  d.setUint16(12, 4); d.setUint16(14, 24); d.setUint16(18, 2); d.setUint16(20, 2); d.setUint16(26, 0xFFFF); d.setUint16(30, 0xFFFF); d.setInt16(32, 1); T.cmap = d;
  d = B(32); d.setUint32(0, 0x30000); d.setInt16(8, -100); d.setInt16(10, 50); T.post = d;
  d = B(86);                                             // OS/2 v1
  d.setUint16(0, 1); d.setInt16(2, 1000); d.setUint16(4, 400); d.setUint16(6, 5); d.setUint16(62, 0x40); d.setUint16(64, 0x20); d.setUint16(66, 0xFFFF);
  d.setInt16(68, 800); d.setInt16(70, -200); d.setUint16(74, 800); d.setUint16(76, 200); d.setUint32(78, 1); T['OS/2'] = d;
  const names = [[1, 'GlyphLessFont'], [2, 'Regular'], [4, 'GlyphLessFont'], [6, 'GlyphLessFont']];
  const strs = names.map(([, s]) => { const u = new Uint8Array(s.length * 2); for (let i = 0; i < s.length; i++) { u[i * 2] = s.charCodeAt(i) >> 8; u[i * 2 + 1] = s.charCodeAt(i) & 255; } return u; });
  d = B(6 + 12 * names.length + strs.reduce((a, u) => a + u.length, 0)); d.setUint16(2, names.length); d.setUint16(4, 6 + 12 * names.length);
  let so = 0; names.forEach(([id], k) => { const o = 6 + 12 * k; d.setUint16(o, 3); d.setUint16(o + 2, 1); d.setUint16(o + 4, 0x409); d.setUint16(o + 6, id); d.setUint16(o + 8, strs[k].length); d.setUint16(o + 10, so); new Uint8Array(d.buffer).set(strs[k], 6 + 12 * names.length + so); so += strs[k].length; });
  T.name = d;
  const tags = Object.keys(T).sort(), n = tags.length, pad = x => (x + 3) & ~3;
  let off = 12 + 16 * n; const at = {};
  for (const t of tags) { at[t] = off; off += pad(T[t].byteLength); }
  const out = new Uint8Array(off), dv = new DataView(out.buffer);
  const es = Math.floor(Math.log2(n)), sr = (1 << es) * 16;
  dv.setUint32(0, 0x10000); dv.setUint16(4, n); dv.setUint16(6, sr); dv.setUint16(8, es); dv.setUint16(10, n * 16 - sr);
  const sum = (u, o, len) => { let s = 0; const v = new DataView(u.buffer, u.byteOffset); for (let i = 0; i < pad(len); i += 4) s = (s + (o + i + 4 <= u.length ? v.getUint32(o + i) : 0)) >>> 0; return s; };
  tags.forEach((t, k) => {
    out.set(new Uint8Array(T[t].buffer), at[t]);
    const r = 12 + 16 * k; for (let i = 0; i < 4; i++) dv.setUint8(r + i, t.charCodeAt(i));
    dv.setUint32(r + 4, sum(out, at[t], T[t].byteLength)); dv.setUint32(r + 8, at[t]); dv.setUint32(r + 12, T[t].byteLength);
  });
  dv.setUint32(at.head + 8, (0xB1B0AFBA - sum(out, 0, out.length)) >>> 0);
  return GLYPHLESS = out;
}

/* ---------- pixels → PDF image (1-bit / gray / RGB, deflated) ---------- */
async function encodePixels(rgba, W, H) {
  let gray = true, bw = true;
  for (let i = 0; i < rgba.length; i += 4) {
    const r = rgba[i], g = rgba[i + 1], b = rgba[i + 2];
    if (r !== g || g !== b) { gray = bw = false; break; }
    if (bw && r !== 0 && r !== 255) bw = false;
  }
  let raw, cs = 'DeviceGray', bpc = 8;
  if (bw) {
    const rb = (W + 7) >> 3; raw = new Uint8Array(rb * H); bpc = 1;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (rgba[(y * W + x) * 4]) raw[y * rb + (x >> 3)] |= 0x80 >> (x & 7);
  } else if (gray) { raw = new Uint8Array(W * H); for (let i = 0, j = 0; j < raw.length; i += 4, j++) raw[j] = rgba[i]; }
  else { cs = 'DeviceRGB'; raw = new Uint8Array(W * H * 3); for (let i = 0, j = 0; j < raw.length; i += 4, j += 3) { raw[j] = rgba[i]; raw[j + 1] = rgba[i + 1]; raw[j + 2] = rgba[i + 2]; } }
  return { width: W, height: H, cs, bpc, data: await zlibDeflate(raw) };
}

/* ---------- pages → PDF: picture of the page + invisible text (3 Tr) in the glyphless font ----------
   page: { w, h (pt), img: {width,height,cs,bpc,data} | {jpeg, width, height}, texts: [{ s, x, base, w, size } in pt from the top-left],
           draws?: [{ img (as above), x, y, w, h (pt from the top-left) }] — pictures placed on the page at their own resolution (HLT drawings) } */
async function makePdf(pages, meta = {}) {
  const { PDFDocument, PDFName, PDFString, PDFHexString, PDFBool } = PL;
  const pd = await PDFDocument.create({ updateMetadata: false }), C = pd.context;
  const when = meta.date instanceof Date && !isNaN(meta.date) ? meta.date : new Date();
  pd.setCreator(AUTHOR); pd.setProducer(AUTHOR); pd.setCreationDate(when); pd.setModificationDate(when);
  if (meta.title) pd.setTitle(String(meta.title).slice(0, 300));
  if (meta.author) pd.setAuthor(String(meta.author).slice(0, 300));
  if (meta.subject) pd.setSubject(String(meta.subject).slice(0, 300));
  if (meta.sheet) pd.setKeywords(['pdv:sheet']);   // laid out by the app (mail, HTML, office files): crisp already, never a scan
  if (meta.id) C.trailerInfo.ID = C.obj([PDFHexString.of(meta.id), PDFHexString.of(meta.id)]);
  // widths of the characters used, in 1/1000 em (from the layout), so selections inside a run land near the letters
  const wid = new Map();
  for (const p of pages) for (const t of p.texts || []) for (const [c, w] of t.cw || []) if (!wid.has(c)) wid.set(c, w);
  let fontRef = null;
  if (pages.some(p => p.texts?.length)) {
    const ttf = glyphlessFont();
    const ff = C.register(C.flateStream(ttf, { Length1: ttf.length }));
    const desc = C.register(C.obj({ Type: 'FontDescriptor', FontName: 'GlyphLessFont', Flags: 5, FontBBox: [0, -200, 1000, 800], ItalicAngle: 0, Ascent: 800, Descent: -200, CapHeight: 800, StemV: 80, FontFile2: ff }));
    const map = new Uint8Array(131072); for (let i = 1; i < map.length; i += 2) map[i] = 1;   // every CID → glyph 1 (empty)
    const c2g = C.register(C.flateStream(map));
    const cids = [...wid.keys()].sort((a, b) => a - b), W = [];
    for (let i = 0; i < cids.length;) { const s = cids[i], ws = []; while (i < cids.length && cids[i] === s + ws.length) ws.push(wid.get(cids[i++])); W.push(s, ws); }
    const cid = C.register(C.obj({ Type: 'Font', Subtype: 'CIDFontType2', BaseFont: 'GlyphLessFont', CIDSystemInfo: { Registry: PDFString.of('Adobe'), Ordering: PDFString.of('Identity'), Supplement: 0 }, FontDescriptor: desc, DW: 1000, W, CIDToGIDMap: c2g }));
    const rg = []; for (let hi = 0; hi < 256; hi++) if (hi < 0xD8 || hi > 0xDF) { const h = hi.toString(16).padStart(2, '0').toUpperCase(); rg.push(`<${h}00> <${h}FF> <${h}00>`); }
    let cm = '/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n/CMapName /Adobe-Identity-UCS def\n/CMapType 2 def\n1 begincodespacerange\n<0000> <FFFF>\nendcodespacerange\n';
    for (let i = 0; i < rg.length; i += 100) { const part = rg.slice(i, i + 100); cm += `${part.length} beginbfrange\n${part.join('\n')}\nendbfrange\n`; }
    cm += 'endcmap\nCMapName currentdict /CMap defineresource pop\nend\nend\n';
    const tu = C.register(C.flateStream(cm));
    fontRef = C.register(C.obj({ Type: 'Font', Subtype: 'Type0', BaseFont: 'GlyphLessFont', Encoding: 'Identity-H', DescendantFonts: [cid], ToUnicode: tu }));
  }
  const f = v => (Math.round(v * 1000) / 1000).toString();
  for (const p of pages) {
    const page = pd.addPage([p.w, p.h]);
    let cs = '';
    if (p.img) {
      let ref;
      // /Interpolate: enlarged on screen (high zoom, small screenshot) the picture is smoothed instead of drawn as blocks
      if (p.img.jpeg) { const im = await pd.embedJpg(p.img.jpeg); await im.embed(); ref = im.ref; C.lookup(ref)?.dict?.set(PDFName.of('Interpolate'), PDFBool.True); }
      else ref = C.register(C.stream(p.img.data, { Type: 'XObject', Subtype: 'Image', Width: p.img.width, Height: p.img.height, ColorSpace: p.img.cs, BitsPerComponent: p.img.bpc, Filter: 'FlateDecode', Interpolate: true }));
      page.node.setXObject(PDFName.of('Im0'), ref);
      cs += `q ${f(p.w)} 0 0 ${f(p.h)} 0 0 cm /Im0 Do Q\n`;
    }
    for (const [k, d] of (p.draws || []).entries()) {
      let ref;
      if (d.img.jpeg) { const im = await pd.embedJpg(d.img.jpeg); await im.embed(); ref = im.ref; C.lookup(ref)?.dict?.set(PDFName.of('Interpolate'), PDFBool.True); }
      else ref = C.register(C.stream(d.img.data, { Type: 'XObject', Subtype: 'Image', Width: d.img.width, Height: d.img.height, ColorSpace: d.img.cs, BitsPerComponent: d.img.bpc, Filter: 'FlateDecode', Interpolate: true }));
      page.node.setXObject(PDFName.of('Im' + (k + 1)), ref);
      cs += `q ${f(d.w)} 0 0 ${f(d.h)} ${f(d.x)} ${f(p.h - d.y - d.h)} cm /Im${k + 1} Do Q\n`;
    }
    if (fontRef && p.texts?.length) {
      page.node.setFontDictionary(PDFName.of('FG'), fontRef);
      cs += 'BT 3 Tr\n'; let lastSize = -1;
      for (const t of p.texts) {
        let hex = '', nat = 0;
        for (const ch of t.s) { const c = ch.codePointAt(0); if (c < 32 || c > 0xFFFF || (c >= 0xD800 && c <= 0xDFFF)) continue; hex += c.toString(16).padStart(4, '0'); nat += wid.get(c) ?? 1000; }
        if (!hex || !(t.size > 0) || !(t.w > 0)) continue;
        const tz = clamp(t.w / (nat / 1000 * t.size) * 100, 1, 1000);
        if (t.size !== lastSize) { cs += `/FG ${f(t.size)} Tf\n`; lastSize = t.size; }
        cs += `${f(tz)} Tz 1 0 0 1 ${f(t.x)} ${f(p.h - t.base)} Tm <${hex}> Tj\n`;
      }
      cs += 'ET\n';
    }
    page.node.addContentStream(C.register(C.flateStream(cs)));
  }
  return pd.save({ useObjectStreams: true });
}

/* ---------- HTML → laid-out page pictures + text runs ---------- */
function parseCssColor(s) {
  const m = String(s).match(/rgba?\(([^)]+)\)/); if (!m) return null;
  const v = m[1].split(/[\s,/]+/).filter(Boolean).map(parseFloat);
  return [v[0], v[1], v[2], v.length > 3 ? v[3] : 1];
}
const cssRgba = c => `rgba(${c[0]},${c[1]},${c[2]},${c[3]})`;
/* computed background-image → the first gradient: { lin: true, ang (deg), stops: [[pos 0..1 | null, rgba[]]] } or null.
   Linear gradients are drawn as such; radial and conic ones as their colours side by side would be wrong, so as a linear stand-in. */
function parseGradient(s) {
  const m = String(s || '').match(/(repeating-)?(linear|radial|conic)-gradient\(/); if (!m) return null;
  let i = m.index + m[0].length, depth = 1, cur = '', parts = [];
  for (; i < s.length && depth; i++) {
    const ch = s[i];
    if (ch === '(') depth++; else if (ch === ')') { depth--; if (!depth) break; }
    if (ch === ',' && depth === 1) { parts.push(cur.trim()); cur = ''; } else cur += ch;
  }
  parts.push(cur.trim());
  let ang = 180;
  if (m[2] === 'linear' && parts.length && !/rgba?\(/.test(parts[0])) {
    const h = parts.shift(), d = h.match(/(-?[\d.]+)deg/), t = h.match(/(-?[\d.]+)turn/);
    if (d) ang = +d[1]; else if (t) ang = +t[1] * 360;
    else if (/^to /.test(h)) { const k = h.slice(3); ang = { top: 0, right: 90, bottom: 180, left: 270, 'top right': 45, 'right top': 45, 'bottom right': 135, 'right bottom': 135, 'bottom left': 225, 'left bottom': 225, 'top left': 315, 'left top': 315 }[k] ?? 180; }
  } else if (m[2] !== 'linear' && parts.length && !/^rgba?\(/.test(parts[0])) parts.shift();   // radial shape / conic start
  const stops = parts.map(p => { const c = parseCssColor(p); if (!c) return null; const q = p.replace(/rgba?\([^)]*\)/, '').match(/(-?[\d.]+)%/); return [q ? +q[1] / 100 : null, c]; }).filter(Boolean);
  if (stops.length < 1) return null;
  if (stops.length === 1) stops.push([1, stops[0][1]]);
  stops.forEach((st, k) => { if (st[0] == null) st[0] = k / (stops.length - 1); });
  return { lin: m[2] === 'linear', ang, stops };
}

/* walk the laid-out document and list what to paint, in document order */
function collectPaint(doc, win) {
  const ops = [], R = doc.createRange(), meas = document.createElement('canvas').getContext('2d');
  const fontInfo = new Map();
  const finfo = font => {
    let fi = fontInfo.get(font); if (fi) return fi;
    meas.font = font; const m = meas.measureText('가Hg');
    fi = { asc: m.fontBoundingBoxAscent || 0, desc: m.fontBoundingBoxDescent || 0, w: new Map() }; fontInfo.set(font, fi); return fi;
  };
  const cw = (fi, font, ch, size) => { let w = fi.w.get(ch); if (w == null) { meas.font = font; w = Math.round(meas.measureText(ch).width / size * 1000); fi.w.set(ch, w); } return w; };
  const isect = (a, b) => { if (!a) return b; const x = Math.max(a.x, b.x), y = Math.max(a.y, b.y), r = Math.min(a.x + a.w, b.x + b.w), bt = Math.min(a.y + a.h, b.y + b.h); return { x, y, w: Math.max(0, r - x), h: Math.max(0, bt - y) }; };
  const outside = (c, x, y, w, h) => c && (x + w <= c.x || x >= c.x + c.w || y + h <= c.y || y >= c.y + c.h);
  const text = (node, cs, clip, alpha) => {
    const s = node.data; if (!/\S/.test(s)) return;
    const size = parseFloat(cs.fontSize); if (!(size > 0)) return;
    const col = parseCssColor(cs.webkitTextFillColor && cs.webkitTextFillColor !== cs.color ? cs.webkitTextFillColor : cs.color); if (!col || col[3] * alpha < 0.05) return;
    col[3] *= alpha;
    const font = `${/italic|oblique/.test(cs.fontStyle) ? 'italic ' : ''}${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    const fi = finfo(font), tt = cs.textTransform, deco = cs.textDecorationLine || '', ls = parseFloat(cs.letterSpacing) || 0;
    const tf = w => tt === 'uppercase' ? w.toUpperCase() : tt === 'lowercase' ? w.toLowerCase() : w;
    const push = (str, r) => {
      if (!(r.width > 0) || !(r.height > 0) || outside(clip, r.left, r.top, r.width, r.height)) return;
      const s2 = tf(str), widths = [];
      for (const ch of s2) { const c = ch.codePointAt(0); if (c >= 32 && c <= 0xFFFF) widths.push([c, cw(fi, font, ch, size)]); }
      ops.push({ t: 'text', s: s2, x: r.left, y: r.top, w: r.width, h: r.height, base: r.top + fi.asc, font, size, color: cssRgba(col), deco, ls, cw: widths, clip });
    };
    const re = /\S+/g; let m;
    while ((m = re.exec(s))) {
      const a = m.index, b = a + m[0].length;
      R.setStart(node, a); R.setEnd(node, b);
      const rs = R.getClientRects(); if (!rs.length) continue;
      if (rs.length === 1) { push(m[0], rs[0]); continue; }
      let cur = null;   // the word wraps over lines: place it letter by letter
      for (let i = a; i < b;) {
        const c = s.charCodeAt(i), n = c >= 0xD800 && c <= 0xDBFF ? 2 : 1;
        R.setStart(node, i); R.setEnd(node, i + n); const r = R.getClientRects()[0]; const ch = s.slice(i, i + n); i += n;
        if (!r || !r.width) continue;
        if (cur && Math.abs(r.top - cur.top) < 1 && r.left >= cur.right - 1) { cur.s += ch; cur.right = r.right; }
        else { if (cur) push(cur.s, { left: cur.left, top: cur.top, width: cur.right - cur.left, height: cur.h }); cur = { s: ch, left: r.left, top: r.top, right: r.right, h: r.height }; }
      }
      if (cur) push(cur.s, { left: cur.left, top: cur.top, width: cur.right - cur.left, height: cur.h });
    }
  };
  const walk = (el, clip, alpha) => {
    const cs = win.getComputedStyle(el);
    if (cs.display === 'none') return;
    const op = parseFloat(cs.opacity); if (op === 0) return;
    alpha *= isNaN(op) ? 1 : op;
    const vis = cs.visibility === 'visible';
    if (vis && el.tagName !== 'HTML') {
      const bg = parseCssColor(cs.backgroundColor);
      const rects = el.getClientRects();
      if (bg && bg[3] > 0) { bg[3] *= alpha; for (const r of rects) if (r.width && r.height) ops.push({ t: 'rect', x: r.left, y: r.top, w: r.width, h: r.height, color: cssRgba(bg), clip }); }
      const gr = cs.backgroundImage !== 'none' ? parseGradient(cs.backgroundImage) : null;   // header bands and buttons in web pages
      if (gr) for (const r of rects) if (r.width && r.height) ops.push({ t: 'grad', x: r.left, y: r.top, w: r.width, h: r.height, g: gr, alpha, clip });
      for (const [side, horiz] of [['Top', 1], ['Bottom', 1], ['Left', 0], ['Right', 0]]) {
        const bw = parseFloat(cs[`border${side}Width`]); if (!(bw > 0)) continue;
        const st = cs[`border${side}Style`]; if (st === 'none' || st === 'hidden') continue;
        const bc = parseCssColor(cs[`border${side}Color`]); if (!bc || !bc[3]) continue; bc[3] *= alpha;
        for (const r of rects) {
          if (!r.width && !r.height) continue;
          const o = horiz ? { x: r.left, y: side === 'Top' ? r.top : r.bottom - bw, w: r.width, h: bw } : { x: side === 'Left' ? r.left : r.right - bw, y: r.top, w: bw, h: r.height };
          ops.push({ t: 'rect', ...o, color: cssRgba(bc), clip });
        }
      }
      if (el.tagName === 'IMG' && el.complete && el.naturalWidth) {
        const r = el.getBoundingClientRect();
        const px = k => parseFloat(cs[k]) || 0;
        const x = r.left + px('borderLeftWidth') + px('paddingLeft'), y = r.top + px('borderTopWidth') + px('paddingTop');
        const w = r.width - px('borderLeftWidth') - px('paddingLeft') - px('borderRightWidth') - px('paddingRight');
        const h = r.height - px('borderTopWidth') - px('paddingTop') - px('borderBottomWidth') - px('paddingBottom');
        if (w > 0 && h > 0 && !outside(clip, x, y, w, h)) ops.push({ t: 'img', el, x, y, w, h, alpha, clip });
      }
    }
    if (cs.overflowX !== 'visible' || cs.overflowY !== 'visible') {
      const r = el.getBoundingClientRect(), px = k => parseFloat(cs[k]) || 0;
      if (el.tagName !== 'HTML' && el.tagName !== 'BODY') clip = isect(clip, { x: r.left + px('borderLeftWidth'), y: r.top + px('borderTopWidth'), w: r.width - px('borderLeftWidth') - px('borderRightWidth'), h: r.height - px('borderTopWidth') - px('borderBottomWidth') });
    }
    for (const c of el.childNodes) {
      if (c.nodeType === 3) { if (vis) text(c, cs, clip, alpha); }
      else if (c.nodeType === 1 && !/^(SCRIPT|STYLE|HEAD|TITLE|META|LINK|TEMPLATE)$/.test(c.tagName)) walk(c, clip, alpha);
    }
  };
  walk(doc.documentElement, null, 1);
  return ops;
}

const SYM_PUA = { 0xb7: '•', 0xa7: '▪', 0xa8: '◆', 0x6e: '■', 0x6f: '□', 0x71: '❑', 0x76: '❖', 0xd8: '➢', 0xe0: '➔', 0xfc: '✓', 0xfe: '☑', 0x2d: '−', 0x3e: '›', 0x9f: '•' };
/* ::before / ::after text (numbering made with CSS counters, e.g. Word lists) → real text the painter can see */
function pseudoToText(doc, win) {
  const C = new Map(), marks = [];
  const each = (v, def, fn) => { if (!v || v === 'none') return; const t = v.trim().split(/\s+/); for (let i = 0; i < t.length; i++) { const k = t[i]; let n = def; if (/^-?\d+$/.test(t[i + 1] || '')) n = +t[++i]; fn(k, n); } };
  const counters = cs => { each(cs.counterReset, 0, (k, n) => C.set(k, n)); each(cs.counterSet, 0, (k, n) => C.set(k, n)); each(cs.counterIncrement, 1, (k, n) => C.set(k, (C.get(k) || 0) + n)); };
  const alpha = n => { let s = ''; while (n > 0) { n--; s = String.fromCharCode(65 + n % 26) + s; n = Math.floor(n / 26); } return s; };
  const fmt = (n, st = 'decimal') => ({ 'lower-alpha': () => alpha(n).toLowerCase(), 'lower-latin': () => alpha(n).toLowerCase(), 'upper-alpha': () => alpha(n), 'upper-latin': () => alpha(n), 'lower-roman': () => roman(n).toLowerCase(), 'upper-roman': () => roman(n), 'decimal-leading-zero': () => String(n).padStart(2, '0'), disc: () => '•', circle: () => '◦', square: () => '▪', none: () => '', 'hangul': () => '가나다라마바사아자차카타파하'[(n - 1) % 14] || '', 'hangul-consonant': () => 'ㄱㄴㄷㄹㅁㅂㅅㅇㅈㅊㅋㅌㅍㅎ'[(n - 1) % 14] || '', 'decimal': () => String(n) }[st] || (() => String(n)))();
  const unq = s => s.slice(1, -1).replace(/\\([0-9a-fA-F]{1,6})\s?|\\(.)/g, (m, h, c) => h ? String.fromCodePoint(parseInt(h, 16) || 0xFFFD) : c);
  const value = (c, el) => {
    let out = '';
    for (const m of c.matchAll(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|counters?\(([^)]*)\)|attr\(\s*([\w-]+)\s*\)|(open|close)-quote/g)) {
      if (m[0][0] === '"' || m[0][0] === "'") out += unq(m[0]);
      else if (m[0].startsWith('counters(')) { const a = m[1].split(',').map(s => s.trim()); out += fmt(C.get(a[0]) || 0, a[2]) ; }
      else if (m[0].startsWith('counter(')) { const a = m[1].split(',').map(s => s.trim()); out += fmt(C.get(a[0]) || 0, a[1]); }
      else if (m[2]) out += el.getAttribute(m[2]) || '';
      else if (m[3]) out += m[3] === 'open' ? '“' : '”';
    }
    return out;
  };
  const all = doc.body ? doc.body.getElementsByTagName('*') : [];
  for (let i = 0; i < all.length && i < 40000; i++) {
    const el = all[i]; if (/^(BR|IMG|INPUT|HR|WBR|STYLE|SCRIPT)$/.test(el.tagName)) continue;
    counters(win.getComputedStyle(el));
    for (const ps of ['::before', '::after']) {
      const p = win.getComputedStyle(el, ps), c = p.content;
      if (!c || c === 'none' || c === 'normal') continue;
      counters(p);
      if (p.display === 'none') continue;
      let txt = value(c, el), fam = p.fontFamily;
      if (/[\uf000-\uf0ff]/.test(txt)) { txt = txt.replace(/[\uf000-\uf0ff]/g, ch => SYM_PUA[ch.charCodeAt(0) - 0xf000] || '•'); fam = 'inherit'; }   // Word bullets in the Symbol/Wingdings fonts
      if (!txt.trim()) continue;
      marks.push({ el, ps, txt, css: `font-family:${fam};font-size:${p.fontSize};font-weight:${p.fontWeight};font-style:${p.fontStyle};color:${p.color};letter-spacing:${p.letterSpacing};${/block/.test(p.display) ? `display:${p.display};` : ''}${p.position === 'absolute' ? 'display:none;' : ''}` });
    }
  }
  if (!marks.length) return;
  const st = doc.createElement('style'); st.textContent = '.pdv-nb::before{content:none!important}.pdv-na::after{content:none!important}'; doc.head.append(st);
  for (const m of marks) {
    const sp = doc.createElement('span'); sp.textContent = m.txt; sp.style.cssText = m.css;
    if (m.ps === '::before') { m.el.prepend(sp); m.el.classList.add('pdv-nb'); } else { m.el.append(sp); m.el.classList.add('pdv-na'); }
  }
}

/* inline SVG → <img> (the painter draws pictures, not vector markup); list markers → real text */
async function prepPaint(doc, win) {
  pseudoToText(doc, win);
  for (const sv of [...doc.querySelectorAll('svg')]) {
    if (sv.parentElement?.closest('svg')) continue;
    const r = sv.getBoundingClientRect(); if (!r.width || !r.height) continue;
    const c = sv.cloneNode(true); c.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); c.setAttribute('width', r.width); c.setAttribute('height', r.height);
    const im = doc.createElement('img'); im.width = r.width; im.height = r.height; im.style.cssText = `width:${r.width}px;height:${r.height}px;vertical-align:${win.getComputedStyle(sv).verticalAlign}`;
    im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(c));
    sv.replaceWith(im);
  }
  for (const li of [...doc.querySelectorAll('li')]) {
    const cs = win.getComputedStyle(li); if (cs.display !== 'list-item' || cs.listStyleType === 'none' || cs.listStyleImage !== 'none') continue;
    const list = li.parentElement, t = cs.listStyleType;
    let mk = '•';
    if (t === 'circle') mk = '◦'; else if (t === 'square') mk = '▪';
    else if (t !== 'disc') {
      const sib = [...(list?.children || [])].filter(x => x.tagName === 'LI');
      const n = (parseInt(li.getAttribute('value')) || (parseInt(list?.getAttribute('start')) || 1) + sib.indexOf(li));
      mk = t === 'lower-alpha' || t === 'lower-latin' ? String.fromCharCode(96 + ((n - 1) % 26) + 1) + '.' : t === 'upper-alpha' || t === 'upper-latin' ? String.fromCharCode(64 + ((n - 1) % 26) + 1) + '.' : t === 'lower-roman' ? roman(n).toLowerCase() + '.' : t === 'upper-roman' ? roman(n) + '.' : t === 'hangul' ? '가나다라마바사아자차카타파하'[(n - 1) % 14] + '.' : n + '.';
    }
    const sp = doc.createElement('span'); sp.textContent = mk; sp.style.cssText = 'display:inline-block;white-space:nowrap;text-indent:0;font-style:normal;text-decoration:none';
    sp.dataset.pdvMk = '1'; li.prepend(sp); li.style.listStyleType = 'none';
  }
  for (const sp of doc.querySelectorAll('[data-pdv-mk]')) {   // hang the marker left of the item's text, as the browser draws it
    const w = sp.getBoundingClientRect().width, gap = (parseFloat(win.getComputedStyle(sp).fontSize) || 14) * 0.45;
    sp.style.marginLeft = `${-(w + gap)}px`; sp.style.marginRight = `${gap}px`;
  }
  const ims = [...doc.images];
  for (const im of ims) { im.loading = 'eager'; im.decoding = 'sync'; }
  await Promise.all(ims.map(im => im.complete ? 0 : im.decode().catch(() => { })));
  try { await doc.fonts?.ready; } catch { }
  await nextFrame();
}
function roman(n) { let s = ''; for (const [v, r] of [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']]) while (n >= v) { s += r; n -= v; } return s; }

/* split the layout into pages without cutting through a line of text */
function paginate(ops, total, ph, forced) {
  const cuts = [0]; let y = 0, guard = 0;
  forced = [...new Set(forced.map(v => Math.round(v * 10) / 10))].sort((a, b) => a - b);
  while (y < total - 1 && guard++ < 600) {
    let end = y + ph;
    const f = forced.find(v => v > y + 2 && v < end - 1);
    if (f != null) end = f;
    else if (end < total) {
      let cut = end;
      for (let k = 0; k < 30; k++) {
        let moved = false;
        for (const o of ops) if ((o.t === 'text' || (o.t === 'img' && o.h < ph * 0.45)) && o.y < cut - 0.5 && o.y + o.h > cut + 0.5) { cut = o.y - 0.5; moved = true; }
        if (!moved) break;
      }
      if (cut > y + ph * 0.3) end = cut;
    }
    cuts.push(Math.min(end, Math.max(total, y + 1))); y = end;
  }
  const pages = []; for (let i = 1; i < cuts.length; i++) pages.push([cuts[i - 1], cuts[i]]);
  return pages.length ? pages : [[0, Math.max(1, ph)]];
}

/* spec: { html, pageW, pageH, margin, layoutW?, scale?, prepare(doc, win)?, breaks(doc, win)? → [y...] }
   returns pages for makePdf. Coordinates: layout px → page px (×k, + margin) → pt (×0.75). */
async function renderSheet(spec, onProgress) {
  const pageW = spec.pageW || PAGE_A4.w, pageH = spec.pageH || PAGE_A4.h, M = spec.margin ?? 48, S = spec.scale || 2;
  const cw = pageW - 2 * M;
  const fr = document.createElement('iframe');
  fr.setAttribute('sandbox', 'allow-same-origin'); fr.setAttribute('aria-hidden', 'true'); fr.tabIndex = -1;
  fr.style.cssText = `position:fixed;left:-40000px;top:0;width:${Math.round(spec.layoutW || cw)}px;height:${pageH}px;border:0;opacity:0;pointer-events:none`;
  const loaded = new Promise(r => fr.addEventListener('load', r, { once: true }));
  fr.srcdoc = spec.html; document.body.append(fr);
  try {
    await loaded;
    const doc = fr.contentDocument, win = fr.contentWindow;
    if (!doc?.documentElement) throw new Error('미리보기 화면을 만들지 못했습니다');
    if (spec.prepare) await spec.prepare(doc, win);
    await prepPaint(doc, win);
    let lw = fr.clientWidth;
    for (let k = 0; k < 3; k++) {   // content wider than the page: lay it out at its own width, then shrink to fit
      const sw = Math.ceil(Math.max(doc.documentElement.scrollWidth, doc.body?.scrollWidth || 0));
      if (sw <= lw + 1) break;
      lw = Math.min(sw, 8000); fr.style.width = lw + 'px'; await nextFrame();
    }
    const kf = Math.min(1, cw / lw);
    const ops = collectPaint(doc, win);
    let total = Math.max(1, doc.body ? doc.body.getBoundingClientRect().bottom : 1);   // not the frame's own height
    for (const o of ops) total = Math.max(total, o.y + o.h);
    const ph = (pageH - 2 * M) / kf;
    const spans = paginate(ops, total, ph, spec.breaks ? spec.breaks(doc, win) : []).slice(0, spec.maxPages || 300);
    const W = Math.round(pageW * S), H = Math.round(pageH * S);
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d', { alpha: false, willReadFrequently: true });
    const out = [];
    for (const [pi, [y0, y1]] of spans.entries()) {
      onProgress?.(pi + 1, spans.length);
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
      ctx.setTransform(S * kf, 0, 0, S * kf, S * M, S * M - S * kf * y0);
      ctx.save(); ctx.beginPath(); ctx.rect(-1, y0, lw + 2, y1 - y0); ctx.clip();
      const texts = [];
      for (const o of ops) {
        if (o.y + o.h <= y0 || o.y >= y1) continue;
        if (o.clip) { ctx.save(); ctx.beginPath(); ctx.rect(o.clip.x, o.clip.y, o.clip.w, o.clip.h); ctx.clip(); }
        if (o.t === 'rect') { ctx.fillStyle = o.color; ctx.fillRect(o.x, o.y, o.w, o.h); }
        else if (o.t === 'grad') {
          const a = (o.g.ang - 90) * Math.PI / 180, cx = o.x + o.w / 2, cy = o.y + o.h / 2;
          const L = Math.abs(o.w * Math.cos(a)) / 2 + Math.abs(o.h * Math.sin(a)) / 2;     // CSS gradient line half-length
          const lg = ctx.createLinearGradient(cx - Math.cos(a) * L, cy - Math.sin(a) * L, cx + Math.cos(a) * L, cy + Math.sin(a) * L);
          for (const [p, c] of o.g.stops) lg.addColorStop(Math.min(1, Math.max(0, p)), cssRgba([c[0], c[1], c[2], c[3] * o.alpha]));
          ctx.fillStyle = lg; ctx.fillRect(o.x, o.y, o.w, o.h);
        }
        else if (o.t === 'img') { ctx.globalAlpha = o.alpha; try { ctx.drawImage(o.el, o.x, o.y, o.w, o.h); } catch { } ctx.globalAlpha = 1; }
        else if (o.t === 'text') {
          ctx.font = o.font; ctx.fillStyle = o.color; ctx.letterSpacing = o.ls ? o.ls + 'px' : '0px'; ctx.textBaseline = 'alphabetic';
          ctx.fillText(o.s, o.x, o.base, o.w + Math.max(1, o.size * 0.15));
          if (/underline/.test(o.deco)) ctx.fillRect(o.x, o.base + Math.max(1, o.size * 0.1), o.w, Math.max(0.7, o.size / 16));
          if (/line-through/.test(o.deco)) ctx.fillRect(o.x, o.base - o.size * 0.3, o.w, Math.max(0.7, o.size / 16));
          const mid = o.y + o.h / 2;
          if (mid >= y0 && mid < y1) texts.push({ s: o.s, cw: o.cw, x: (M + o.x * kf) * CSS_PT, base: (M + (o.base - y0) * kf) * CSS_PT, w: o.w * kf * CSS_PT, size: o.size * kf * CSS_PT });
        }
        if (o.clip) ctx.restore();
      }
      ctx.restore();
      const img = await encodePixels(ctx.getImageData(0, 0, W, H).data, W, H);
      out.push({ w: pageW * CSS_PT, h: pageH * CSS_PT, img, texts });
      await sleep(0);
    }
    return out;
  } finally { fr.remove(); }
}
async function sheetPdf(spec, meta, onProgress) { return makePdf(await renderSheet(spec, onProgress), { ...meta, sheet: true }); }
