/* ---------- 메일 첨부 → 카드로 여는 PDF (이미지·TIFF는 원본 그대로, docx·hwpx·pptx·xlsx·txt·html은 서식을 단순화한 미리보기) ---------- */
let OFFICE_P = null;
function officeLibs() {   // postal-mime, JSZip, docx-preview, UTIF (+pako): one lazily loaded bundle
  return OFFICE_P ||= (async () => {
    if (!window.PostalMime) {
      const code = await asset('mailLib');
      const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
      try { await loadScript(url); } finally { URL.revokeObjectURL(url); }
    }
    if (!window.PostalMime || !window.JSZip) throw new Error('메일 구성 파일을 불러오지 못했습니다');
  })().catch(e => { OFFICE_P = null; throw e; });
}

const extOf = n => (String(n || '').match(/\.([a-z0-9]{1,8})$/i)?.[1] || '').toLowerCase();
const KIND_LABEL = { mail: '메일', pdf: 'PDF', img: 'IMG', hwp: 'HWP', doc: 'DOC', ppt: 'PPT', xls: 'XLS', txt: 'TXT', html: 'HTML', hlt: 'HLT' };
/* mode: auto = opens as a card as it is (PDF, pictures) · prev = simplified preview · none = save or open in its own program */
function attKind(name, mime = '') {
  const x = extOf(name), m = String(mime).toLowerCase().split(';')[0].trim();
  if (x === 'pdf' || (!x && m === 'application/pdf')) return { kind: 'pdf', mode: 'auto', label: 'PDF' };
  if (/^(jpe?g|jfif|png|gif|bmp|webp)$/.test(x) || (!x && /^image\/(jpeg|png|gif|bmp|webp)$/.test(m))) return { kind: 'img', mode: 'auto', label: 'IMG' };
  if (/^tiff?$/.test(x) || (!x && m === 'image/tiff')) return { kind: 'img', mode: 'auto', label: 'TIF', tiff: true };
  if (x === 'hlt') return { kind: 'hlt', mode: 'auto', label: 'HLT' };
  if (x === 'hwpx') return { kind: 'hwp', mode: 'prev', label: 'HWPX' };
  if (/^(docx|docm|dotx)$/.test(x)) return { kind: 'doc', mode: 'prev', label: 'DOCX' };
  if (/^(pptx|ppsx|pptm)$/.test(x)) return { kind: 'ppt', mode: 'prev', label: 'PPTX' };
  if (/^(xlsx|xlsm)$/.test(x)) return { kind: 'xls', mode: 'prev', label: 'XLSX' };
  if (/^(txt|text|log|md|csv|tsv)$/.test(x) || (!x && m === 'text/plain')) return { kind: 'txt', mode: 'prev', label: x === 'csv' || x === 'tsv' ? x.toUpperCase() : 'TXT' };
  if (/^html?$/.test(x) || (!x && m === 'text/html')) return { kind: 'html', mode: 'prev', label: 'HTML' };
  if (x === 'eml' || m === 'message/rfc822') return { kind: 'mail', mode: 'prev', label: 'EML' };
  return { kind: 'none', mode: 'none', label: (x || '파일').toUpperCase().slice(0, 5) };
}
const fmtSize = n => n < 1024 ? `${n} B` : n < 1048576 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1048576).toFixed(n < 10485760 ? 1 : 0)} MB`;
function b64(u8) { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); }
const dataUrl = (u8, mime) => `data:${mime || 'application/octet-stream'};base64,${b64(u8)}`;
const MIME_OF = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', jfif: 'image/jpeg', gif: 'image/gif', bmp: 'image/bmp', webp: 'image/webp', svg: 'image/svg+xml', tif: 'image/tiff', tiff: 'image/tiff', emf: 'image/emf', wmf: 'image/wmf' };
function decodeText(u8, hint) {
  if (u8[0] === 0xEF && u8[1] === 0xBB && u8[2] === 0xBF) return new TextDecoder('utf-8').decode(u8.subarray(3));
  if (u8[0] === 0xFF && u8[1] === 0xFE) return new TextDecoder('utf-16le').decode(u8.subarray(2));
  if (u8[0] === 0xFE && u8[1] === 0xFF) return new TextDecoder('utf-16be').decode(u8.subarray(2));
  if (hint) try { return new TextDecoder(hint).decode(u8); } catch { }
  try { return new TextDecoder('utf-8', { fatal: true }).decode(u8); } catch { return new TextDecoder('euc-kr').decode(u8); }
}

/* ---------- HTML from mail or an attachment: no scripts, forms or outside links; pictures only from the message itself ---------- */
function cleanHtml(src, cid = new Map()) {
  const d = new DOMParser().parseFromString(String(src || ''), 'text/html');
  let blocked = 0;
  d.querySelectorAll('script,noscript,iframe,frame,frameset,object,embed,applet,link,meta,base,audio,video,source,track,template,portal,input,button,select,textarea,dialog,map,area,title').forEach(e => e.remove());
  d.querySelectorAll('form').forEach(f => f.replaceWith(...f.childNodes));
  const fromCid = u => { let k = String(u).replace(/^cid:/i, '').trim(); try { k = decodeURIComponent(k); } catch { } k = k.replace(/^<|>$/g, ''); const a = cid.get(k); if (!a) return null; a.used = true; return dataUrl(a.bytes, a.mime); };
  const cleanCss = css => String(css).replace(/@import[^;]*;?/gi, '').replace(/expression\s*\(/gi, 'x(').replace(/position\s*:\s*fixed/gi, 'position:absolute')
    .replace(/url\(\s*(['"]?)(.*?)\1\s*\)/gi, (m0, q, u) => { if (/^cid:/i.test(u)) { const v = fromCid(u); return v ? `url("${v}")` : 'none'; } return /^data:image\//i.test(u) ? m0 : 'none'; });
  const placeholder = (img, remote) => {
    const num = v => { const n = parseFloat(v); return n > 0 ? n : 0; };
    const w = num(img.getAttribute('width')) || num(img.style.width), h = num(img.getAttribute('height')) || num(img.style.height);
    if ((w && w <= 3) || (h && h <= 3)) { img.remove(); if (remote) blocked++; return; }   // tracking pixel
    if (remote) blocked++;
    const alt = (img.getAttribute('alt') || '').trim().slice(0, 60);
    const sp = d.createElement('span');
    sp.textContent = `[${remote ? '외부 이미지' : '이미지 없음'}${alt ? ': ' + alt : ''}]`;
    sp.style.cssText = `display:inline-flex;align-items:center;justify-content:center;box-sizing:border-box;max-width:100%;border:1px dashed #a9b4be;color:#6b7884;background:#f6f8fa;font:12px/1.3 ${BASE_FONT};padding:2px 6px;margin:1px;vertical-align:middle${w ? `;width:${w}px` : ''}${h ? `;height:${Math.min(h, 400)}px` : ''}`;
    img.replaceWith(sp);
  };
  for (const el of [...d.querySelectorAll('*')]) {
    for (const at of [...el.attributes]) {
      const n = at.name.toLowerCase(), v = at.value.trim();
      if (n.startsWith('on') || n === 'srcset' || n === 'formaction' || n === 'ping' || n === 'background' || n === 'lowsrc' || n === 'dynsrc') el.removeAttribute(at.name);
      else if ((n === 'href' || n === 'xlink:href' || n === 'action' || n === 'src') && /^(javascript|vbscript):/i.test(v.replace(/\s+/g, ''))) el.removeAttribute(at.name);
      else if (n === 'style') el.setAttribute('style', cleanCss(v));
    }
    if (el.tagName === 'IMG') {
      const s = (el.getAttribute('src') || '').trim();
      if (/^cid:/i.test(s)) { const u = fromCid(s); if (u) el.setAttribute('src', u); else placeholder(el, false); }
      else if (!/^data:image\//i.test(s)) { if (s) placeholder(el, true); else el.remove(); }
    }
  }
  d.querySelectorAll('style').forEach(s => { s.textContent = cleanCss(s.textContent); });
  const b = d.body;
  let bodyStyle = b?.getAttribute('style') || '';
  if (b?.getAttribute('bgcolor')) bodyStyle = `background-color:${b.getAttribute('bgcolor')};` + bodyStyle;
  if (b?.getAttribute('text')) bodyStyle = `color:${b.getAttribute('text')};` + bodyStyle;
  return { styles: [...d.querySelectorAll('style')].map(s => s.outerHTML).join(''), body: b?.innerHTML || '', bodyStyle: cleanCss(bodyStyle), blocked };
}

/* ---------- pictures ---------- */
function jpegInfo(u8) {
  if (u8[0] !== 0xFF || u8[1] !== 0xD8) return null;
  let i = 2, orient = 1, comps = 0, w = 0, h = 0, dpi = 0;
  while (i + 9 < u8.length) {
    if (u8[i] !== 0xFF) { i++; continue; }
    const mk = u8[i + 1]; if (mk === 0xD9 || mk === 0xDA) break;
    if (mk === 0xFF || (mk >= 0xD0 && mk <= 0xD7) || mk === 0x01) { i++; continue; }
    const len = (u8[i + 2] << 8) | u8[i + 3];
    if (mk === 0xE0 && u8[i + 4] === 0x4A && u8[i + 5] === 0x46) { const un = u8[i + 11], xd = (u8[i + 12] << 8) | u8[i + 13]; if (un === 1) dpi = xd; else if (un === 2) dpi = xd * 2.54; }
    if (mk === 0xE1 && u8[i + 4] === 0x45 && u8[i + 5] === 0x78) orient = exifOrient(u8, i + 10);
    if (mk >= 0xC0 && mk <= 0xCF && mk !== 0xC4 && mk !== 0xC8 && mk !== 0xCC) { h = (u8[i + 5] << 8) | u8[i + 6]; w = (u8[i + 7] << 8) | u8[i + 8]; comps = u8[i + 9]; }
    i += 2 + len;
  }
  return { orient, comps, w, h, dpi };
}
function exifOrient(u8, t) {
  try {
    const le = u8[t] === 0x49, g16 = o => le ? u8[o] | (u8[o + 1] << 8) : (u8[o] << 8) | u8[o + 1];
    const g32 = o => (le ? (u8[o] | (u8[o + 1] << 8) | (u8[o + 2] << 16) | (u8[o + 3] << 24)) : ((u8[o] << 24) | (u8[o + 1] << 16) | (u8[o + 2] << 8) | u8[o + 3])) >>> 0;
    const ifd = t + g32(t + 4), n = g16(ifd);
    for (let k = 0; k < n; k++) { const e = ifd + 2 + k * 12; if (g16(e) === 0x0112) return g16(e + 8) || 1; }
  } catch { }
  return 1;
}
/* page size of a picture: its paper size when the dpi says so (a scan or drawing: 72–600 dpi, 3–33 in long side);
   otherwise 1 px = 1 CSS px, big pictures shrunk to an A4 long side but never below 1 pt per 4 px,
   so the highest zoom (600%) still shows every pixel of the picture at least twice as large */
function imgPageSize(w, h, dpi) {
  if (dpi >= 72 && dpi <= 600) { const pw = w * 72 / dpi, ph = h * 72 / dpi; if (Math.max(pw, ph) >= 216 && Math.max(pw, ph) <= 2400) return [pw, ph]; }
  const m = Math.max(w, h), s = m > 1123 ? Math.max(842 / m, 0.25) : CSS_PT, k = Math.min(1, 14000 / (m * s));   // PDF pages stop at 200 in
  return [w * s * k, h * s * k];
}
async function canvasPage(src, w, h, dpi, lossless) {
  const sc = Math.min(1, Math.sqrt(16e6 / (w * h))), W = Math.max(1, Math.round(w * sc)), H = Math.max(1, Math.round(h * sc));
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d', { alpha: false, willReadFrequently: true }); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); ctx.drawImage(src, 0, 0, W, H);
  const [pw, ph] = imgPageSize(w, h, dpi);
  if (lossless) return { w: pw, h: ph, img: await encodePixels(ctx.getImageData(0, 0, W, H).data, W, H), texts: [] };
  const jb = await new Promise(r => cv.toBlob(r, 'image/jpeg', 0.92));
  return { w: pw, h: ph, img: { jpeg: new Uint8Array(await jb.arrayBuffer()) }, texts: [] };
}
async function imagePdf(u8, name, mime, meta) {
  const x = extOf(name), pages = [];
  if (/^tiff?$/.test(x) || mime === 'image/tiff' || (u8[0] === 0x49 && u8[1] === 0x49 && u8[2] === 42) || (u8[0] === 0x4D && u8[1] === 0x4D && u8[3] === 42)) {
    await officeLibs();
    const buf = u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength), ifds = UTIF.decode(buf);
    for (const ifd of ifds.slice(0, 300)) {
      UTIF.decodeImage(buf, ifd); const W = ifd.width, H = ifd.height; if (!W || !H) continue;
      const rgba = UTIF.toRGBA8(ifd);
      for (let i = 3; i < rgba.length; i += 4) if (rgba[i] < 255) { const a = rgba[i] / 255; rgba[i - 3] = rgba[i - 3] * a + 255 * (1 - a); rgba[i - 2] = rgba[i - 2] * a + 255 * (1 - a); rgba[i - 1] = rgba[i - 1] * a + 255 * (1 - a); rgba[i] = 255; }
      let dpi = +(ifd.t282?.[0] || 0); if (ifd.t296?.[0] === 3) dpi *= 2.54;
      if (W * H > 40e6) { const cv = document.createElement('canvas'); cv.width = W; cv.height = H; cv.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(rgba.buffer), W, H), 0, 0); pages.push(await canvasPage(cv, W, H, dpi, true)); }
      else { const [pw, ph] = imgPageSize(W, H, dpi); pages.push({ w: pw, h: ph, img: await encodePixels(rgba, W, H), texts: [] }); }
      await sleep(0);
    }
    if (!pages.length) throw new Error('TIFF 그림을 읽지 못했습니다');
    return makePdf(pages, meta);
  }
  const j = jpegInfo(u8);
  if (j && j.w && j.h && j.orient === 1 && (j.comps === 1 || j.comps === 3)) {
    const [pw, ph] = imgPageSize(j.w, j.h, j.dpi);
    return makePdf([{ w: pw, h: ph, img: { jpeg: u8 }, texts: [] }], meta);
  }
  const bm = await createImageBitmap(new Blob([u8], { type: mime || MIME_OF[x] || 'image/png' })).catch(() => null);
  if (!bm) throw new Error('그림을 읽지 못했습니다');
  try { return makePdf([await canvasPage(bm, bm.width, bm.height, j?.dpi || 0, !j && !/^(webp)$/.test(x))], meta); }
  finally { bm.close(); }
}

/* a picture opened from a file, folder, drop or share: shown as a PDF made from it (TIFF: every page),
   marks are saved into a new PDF next to it — the picture itself is never overwritten (canOverwrite) */
function imageEntry(e) {
  const src = { ...e };
  return { ...e, bytes: undefined, img: true, kind: 'img', orig: src, loadMsg: '그림을 PDF 쪽으로 바꾸는 중…',
    make: async () => { const u8 = await readEntry(src); return imagePdf(u8, e.name, MIME_OF[extOf(e.name)] || '', { title: e.name, id: await contentId('img', e.name, u8) }); } };
}

/* an HTML page opened from a file, folder or drop: shown as a PDF made from it; marks go into a new PDF, the page is never overwritten.
   Windows app: Chromium prints the page itself (its styles, pictures next to it and scripts all show, real text).
   Browser: the app lays it out without scripts or outside files (like an HTML mail attachment). */
function htmlEntry(e) {
  const src = { ...e };
  return { ...e, bytes: undefined, conv: true, kind: 'html', orig: src, loadMsg: 'HTML을 PDF 쪽으로 바꾸는 중…',
    make: () => htmlFilePdf(src) };
}
async function htmlFilePdf(e) {
  const u8 = await readEntry(e), id = await contentId('html', e.name, u8), title = e.name.replace(/\.html?$/i, '');
  if (NATIVE?.htmlPdf && e.native) {
    try { return await restampPdf(new Uint8Array(await NATIVE.htmlPdf(e.native)), { id, title }); }
    catch (er) { console.warn('html-pdf', er); }      // falls back to the app's own layout below
  }
  const spec = htmlSpec(u8);
  if (spec.blocked) setTimeout(() => toast(`${e.name}: HTML 파일 밖에 있는 그림 ${spec.blocked}개는 표시하지 않았습니다${NATIVE ? '' : ' (윈도우 앱에서는 보입니다)'}`, 3600), 600);
  return sheetPdf(spec, { title, id });
}
/* a PDF made elsewhere (Chromium print): fixed file ID from its source, so marks and OCR come back on the next open */
async function restampPdf(u8, { id, title }) {
  const { PDFDocument, PDFHexString } = PL;
  const pd = await PDFDocument.load(u8, { updateMetadata: false });
  if (title) pd.setTitle(title);
  pd.setProducer('PDF 듀얼뷰어'); pd.setCreationDate(new Date(0)); pd.setModificationDate(new Date(0));
  pd.context.trailerInfo.ID = pd.context.obj([PDFHexString.of(id), PDFHexString.of(id)]);
  return pd.save({ useObjectStreams: false });
}

/* ---------- XML helpers (namespace prefixes vary between writers, so match on local names) ---------- */
const xmlOf = s => new DOMParser().parseFromString(s, 'application/xml');
const kidsOf = (el, n) => el ? [...el.children].filter(c => c.localName === n) : [];
const kidOf = (el, n) => el ? [...el.children].find(c => c.localName === n) || null : null;
const allOf = (el, n) => el ? [...el.getElementsByTagNameNS('*', n)] : [];
const firstOf = (el, n) => el ? el.getElementsByTagNameNS('*', n)[0] || null : null;
const attr = (el, n) => el?.getAttribute(n) ?? el?.getAttributeNS?.('*', n) ?? null;
const rId = el => el ? (el.getAttribute('r:id') || el.getAttribute('r:embed') || [...el.attributes].find(a => a.localName === 'id' || a.localName === 'embed')?.value || null) : null;
async function zipXml(z, p) { const f = z.file(p); return f ? xmlOf(await f.async('string')) : null; }
function relPath(base, target) { if (target.startsWith('/')) return target.slice(1); const st = base.split('/').slice(0, -1); for (const s of target.split('/')) { if (s === '..') st.pop(); else if (s !== '.') st.push(s); } return st.join('/'); }
async function zipRels(z, part) {
  const dir = part.split('/').slice(0, -1).join('/'), file = part.split('/').pop();
  const x = await zipXml(z, `${dir ? dir + '/' : ''}_rels/${file}.rels`), m = {};
  for (const r of allOf(x, 'Relationship')) m[r.getAttribute('Id')] = { type: r.getAttribute('Type') || '', target: r.getAttribute('TargetMode') === 'External' ? null : relPath(part, r.getAttribute('Target') || '') };
  return m;
}
async function zipDataUrl(z, p) { const f = p && z.file(p); if (!f) return null; const mime = MIME_OF[extOf(p)]; if (!mime || /emf|wmf/.test(mime)) return null; return dataUrl(await f.async('uint8array'), mime); }

/* ---------- Word (.docx): docx-preview lays the document out as HTML ---------- */
async function docxSpec(u8) {
  await officeLibs();
  const host = document.createElement('div'), st = document.createElement('div');
  await window.docx.renderAsync(u8, host, st, { className: 'docx', inWrapper: false, ignoreWidth: false, ignoreHeight: false, ignoreFonts: false, breakPages: true, ignoreLastRenderedPageBreak: true, experimental: false, trimXmlDeclaration: true, useBase64URL: true, renderHeaders: true, renderFooters: true, renderFootnotes: true, renderEndnotes: true, renderComments: false, renderChanges: false, debug: false });
  host.querySelectorAll('script,iframe,object,embed,link').forEach(e => e.remove());
  const sec = host.querySelector('section.docx'), pt = v => { const m = String(v || '').match(/([\d.]+)pt/); return m ? +m[1] * 4 / 3 : 0; };
  const pageW = pt(sec?.style.width) || PAGE_A4.w, pageH = pt(sec?.style.minHeight) || PAGE_A4.h;
  const styles = [...st.querySelectorAll('style')].map(s => `<style>${s.textContent.replace(/url\(\s*(['"]?)(?!data:)[^)]*\1\s*\)/gi, 'none')}</style>`).join('');
  return { html: sheetDoc(host.innerHTML, { head: styles, css: 'section.docx{margin:0!important;box-shadow:none!important;background:#fff}' }), pageW, pageH, margin: 0, layoutW: pageW, breaks: doc => [...doc.querySelectorAll('section.docx')].slice(1).map(s => s.getBoundingClientRect().top) };
}

/* ---------- 한글 (.hwpx, OWPML): paragraphs, character shapes, tables and pictures ---------- */
const HU = v => (+v || 0) / 75;   // HWPUNIT (1/7200 inch) → CSS px
async function hwpxSpec(u8) {
  await officeLibs();
  const z = await JSZip.loadAsync(u8);
  const hpf = await zipXml(z, 'Contents/content.hpf'), items = {};
  for (const it of allOf(hpf, 'item')) items[it.getAttribute('id')] = it.getAttribute('href');
  let secs = allOf(hpf, 'itemref').map(r => items[r.getAttribute('idref')]).filter(h => h && /section\d+\.xml$/i.test(h));
  if (!secs.length) secs = Object.keys(z.files).filter(n => /^Contents\/section\d+\.xml$/i.test(n)).sort(natCmp);
  const head = await zipXml(z, 'Contents/header.xml');
  const faces = {};
  for (const ff of allOf(head, 'fontface')) if ((ff.getAttribute('lang') || '').toUpperCase() === 'HANGUL') for (const f of kidsOf(ff, 'font')) faces[f.getAttribute('id')] = f.getAttribute('face');
  const famOf = face => face ? `"${face.replace(/"/g, '')}",${/바탕|명조|Batang|Myeongjo|serif/i.test(face) ? '"Batang","바탕","Noto Serif KR","Noto Serif CJK KR",serif,' : ''}${BASE_FONT}` : BASE_FONT;
  const chars = {}, paras = {}, fills = {};
  for (const c of allOf(head, 'charPr')) {
    const fr = kidOf(c, 'fontRef'), ul = kidOf(c, 'underline'), so = kidOf(c, 'strikeout');
    let css = `font-size:${((+c.getAttribute('height') || 1000) / 100 * 4 / 3).toFixed(2)}px;font-family:${famOf(faces[fr?.getAttribute('hangul')])};`;
    const col = c.getAttribute('textColor'); if (col && /^#[0-9a-f]{6}$/i.test(col) && col !== '#000000') css += `color:${col};`;
    const sh = c.getAttribute('shadeColor'); if (sh && /^#[0-9a-f]{6}$/i.test(sh) && sh.toLowerCase() !== '#ffffff') css += `background:${sh};`;
    if (kidOf(c, 'bold')) css += 'font-weight:700;';
    if (kidOf(c, 'italic')) css += 'font-style:italic;';
    const deco = [ul && ul.getAttribute('type') !== 'NONE' ? 'underline' : '', so && !/NONE/.test(so.getAttribute('shape') || 'NONE') ? 'line-through' : ''].filter(Boolean).join(' ');
    if (deco) css += `text-decoration:${deco};`;
    chars[c.getAttribute('id')] = css;
  }
  for (const p of allOf(head, 'paraPr')) {
    const al = { LEFT: 'left', RIGHT: 'right', CENTER: 'center', JUSTIFY: 'justify', DISTRIBUTE: 'justify', DISTRIBUTE_SPACE: 'justify' }[firstOf(p, 'align')?.getAttribute('horizontal')] || 'justify';
    const mg = firstOf(p, 'margin'), v = n => +(kidOf(mg, n)?.getAttribute('value') || 0), ls = firstOf(p, 'lineSpacing');
    const lh = ls && (ls.getAttribute('type') || 'PERCENT') === 'PERCENT' ? Math.max(1, (+ls.getAttribute('value') || 160) / 100) : 1.6;
    // the first <hh:margin> is the hp:case (HwpUnitChar) one: values in HWPUNIT (100 per pt); hp:default repeats them doubled for old readers
    paras[p.getAttribute('id')] = `text-align:${al};line-height:${lh.toFixed(2)};margin:${HU(v('prev')).toFixed(1)}px 0 ${HU(v('next')).toFixed(1)}px ${HU(v('left')).toFixed(1)}px;padding-right:${HU(v('right')).toFixed(1)}px;text-indent:${HU(v('intent')).toFixed(1)}px;`;
  }
  for (const b of allOf(head, 'borderFill')) {
    let css = '';
    for (const [s, n] of [['top', 'topBorder'], ['bottom', 'bottomBorder'], ['left', 'leftBorder'], ['right', 'rightBorder']]) {
      const e = kidOf(b, n); const t = e?.getAttribute('type') || 'NONE';
      if (t !== 'NONE') css += `border-${s}:${parseFloat(e.getAttribute('width')) >= 0.4 ? 2 : 1}px ${/DASH|DOT/.test(t) ? 'dashed' : 'solid'} ${e.getAttribute('color') || '#000'};`;
    }
    const wb = firstOf(b, 'winBrush'), fc = wb?.getAttribute('faceColor'); if (fc && /^#[0-9a-f]{6}$/i.test(fc) && fc.toLowerCase() !== '#ffffff') css += `background:${fc};`;
    fills[b.getAttribute('id')] = css;
  }
  const bin = {}; for (const [id, h] of Object.entries(items)) if (/^BinData\//i.test(h || '')) bin[id] = h;
  let page = null, textCount = 0;
  const textOf = t => {
    let s = '';
    for (const n of t.childNodes) {
      if (n.nodeType === 3) { s += esc(n.data); textCount += n.data.trim().length; }
      else if (n.nodeType === 1) { const ln = n.localName; if (ln === 'tab') s += '<span style="display:inline-block;width:2.2em"></span>'; else if (ln === 'lineBreak') s += '<br>'; else if (ln === 'nbSpace' || ln === 'fwSpace') s += '&nbsp;'; else if (ln === 'hyphen') s += '-'; else if (n.textContent) { s += esc(n.textContent); textCount += n.textContent.trim().length; } }
    }
    return s;
  };
  const sub = el => kidsOf(kidOf(el, 'subList') || el, 'p').map(para).join('');
  const pic = async p => {
    const im = firstOf(p, 'img'), id = im?.getAttribute('binaryItemIDRef'), u = await zipDataUrl(z, bin[id] || (id && Object.keys(z.files).find(f => f.startsWith('BinData/' + id + '.'))));
    const sz = kidOf(p, 'sz') || firstOf(p, 'curSz'), w = HU(sz?.getAttribute('width')), h = HU(sz?.getAttribute('height'));
    return u ? `<img src="${u}" style="${w ? `width:${w.toFixed(1)}px;` : ''}${h ? `height:${h.toFixed(1)}px;` : ''}vertical-align:bottom">` : `<span style="display:inline-block;border:1px dashed #aaa;color:#888;font-size:11px;padding:2px 6px">[그림]</span>`;
  };
  const table = t => {
    const rows = kidsOf(t, 'tr').map(tr => '<tr>' + kidsOf(tr, 'tc').map(tc => {
      const sp = kidOf(tc, 'cellSpan'), sz = kidOf(tc, 'cellSz'), w = HU(sz?.getAttribute('width')), h = HU(sz?.getAttribute('height'));
      const cs = +(sp?.getAttribute('colSpan') || 1), rs = +(sp?.getAttribute('rowSpan') || 1), mg = kidOf(tc, 'cellMargin');
      const pad = mg ? `${HU(mg.getAttribute('top'))}px ${HU(mg.getAttribute('right'))}px ${HU(mg.getAttribute('bottom'))}px ${HU(mg.getAttribute('left'))}px` : '2px 5px';
      return `<td${cs > 1 ? ` colspan="${cs}"` : ''}${rs > 1 ? ` rowspan="${rs}"` : ''} style="${fills[tc.getAttribute('borderFillIDRef')] || ''}${w ? `width:${w.toFixed(1)}px;` : ''}${h ? `height:${h.toFixed(1)}px;` : ''}padding:${pad};vertical-align:${{ TOP: 'top', BOTTOM: 'bottom' }[kidOf(tc, 'subList')?.getAttribute('vertAlign')] || 'middle'}">${tc._html || ''}</td>`;
    }).join('') + '</tr>').join('');
    const sz = kidOf(t, 'sz'), w = HU(sz?.getAttribute('width'));
    return `<table style="border-collapse:collapse;${w ? `width:${w.toFixed(1)}px;` : ''}max-width:100%;margin:2px 0;${fills[t.getAttribute('borderFillIDRef')] || ''}">${rows}</table>`;
  };
  // tables, pictures and text boxes nest paragraphs: render bottom-up (async pictures first)
  const picHtml = new Map();
  const para = p => {
    let s = '';
    for (const run of kidsOf(p, 'run')) {
      const css = chars[run.getAttribute('charPrIDRef')] || '';
      for (const c of run.children) {
        const ln = c.localName;
        if (ln === 't') { const tx = textOf(c); if (tx) s += `<span style="${css}">${tx}</span>`; }
        else if (ln === 'tbl') { for (const tc of allOf(c, 'tc')) if (!tc._html) tc._html = sub(tc); s += table(c); }
        else if (ln === 'pic') s += picHtml.get(c) || '';
        else if (ln === 'secPr' && !page) page = c;
        else if (ln === 'equation') { const sc = firstOf(c, 'script')?.textContent; if (sc) s += `<i style="${css}">${esc(sc)}</i>`; }
        else if (/^(rect|ellipse|polygon|container|textart|curve|arc|connectLine)$/.test(ln)) { const dt = firstOf(c, 'drawText'); if (dt) s += `<div style="border:1px solid #888;padding:4px 6px;margin:2px 0">${sub(dt)}</div>`; }
      }
    }
    const brk = p.getAttribute('pageBreak') === '1' ? ' data-pb="1"' : '';
    return `<div class="hp"${brk} style="${paras[p.getAttribute('paraPrIDRef')] || ''}">${s || '&nbsp;'}</div>`;
  };
  let body = '';
  for (const s of secs) {
    const x = await zipXml(z, s); if (!x) continue;
    for (const pc of allOf(x, 'pic')) picHtml.set(pc, await pic(pc));
    const root = x.documentElement;
    for (const p of kidsOf(root, 'p')) body += para(p);
  }
  if (!textCount && !picHtml.size) {   // nothing readable: fall back to the preview picture Hancom stores in the file
    const pv = await zipDataUrl(z, 'Preview/PrvImage.png'), pt = z.file('Preview/PrvText.txt') ? await z.file('Preview/PrvText.txt').async('string') : '';
    if (!pv && !pt) throw new Error('한글 문서 내용을 읽지 못했습니다');
    body = (pv ? `<img src="${pv}" style="width:100%">` : '') + (pt ? `<pre style="font-size:12px">${esc(pt)}</pre>` : '');
  }
  const pp = kidOf(page, 'pagePr'), pm = kidOf(pp, 'margin');
  const pageW = HU(pp?.getAttribute('width')) || PAGE_A4.w, pageH = HU(pp?.getAttribute('height')) || PAGE_A4.h;
  const margin = pm ? clamp(Math.min(HU(pm.getAttribute('left')), HU(pm.getAttribute('top')) + HU(pm.getAttribute('header')) / 2), 24, 120) : 56;
  return { html: sheetDoc(body, { css: `body{font-size:13.3px;line-height:1.6}.hp{white-space:pre-wrap;word-break:keep-all;overflow-wrap:anywhere}table{font-size:inherit}td .hp{margin:0!important}` }), pageW, pageH, margin, breaks: doc => [...doc.querySelectorAll('[data-pb]')].map(e => e.getBoundingClientRect().top) };
}

/* ---------- PowerPoint (.pptx): each slide is a page; text boxes, pictures and tables at their places ---------- */
const EMU = v => (+v || 0) / 9525;
async function pptxSpec(u8) {
  await officeLibs();
  const z = await JSZip.loadAsync(u8);
  const pres = await zipXml(z, 'ppt/presentation.xml'); if (!pres) throw new Error('슬라이드 정보를 찾지 못했습니다');
  const ss = firstOf(pres, 'sldSz'), SW = EMU(ss?.getAttribute('cx')) || 960, SH = EMU(ss?.getAttribute('cy')) || 540;
  const prel = await zipRels(z, 'ppt/presentation.xml');
  const slides = allOf(pres, 'sldId').map(s => prel[rId(s)]?.target).filter(Boolean);
  const color = el => { const c = firstOf(el, 'srgbClr')?.getAttribute('val'); return c && /^[0-9a-f]{6}$/i.test(c) ? '#' + c : null; };
  const xf = sp => { const x = kidOf(kidOf(sp, 'spPr'), 'xfrm') || kidOf(sp, 'xfrm'); const o = kidOf(x, 'off'), e = kidOf(x, 'ext'); return o && e ? { x: +o.getAttribute('x'), y: +o.getAttribute('y'), w: +e.getAttribute('cx'), h: +e.getAttribute('cy') } : null; };
  const phKey = sp => { const ph = firstOf(kidOf(sp, 'nvSpPr') || kidOf(sp, 'nvPicPr') || sp, 'ph'); return ph ? { type: ph.getAttribute('type') || 'body', idx: ph.getAttribute('idx') } : null; };
  const phMap = async part => {   // placeholders of a layout or master: position, alignment, size, anchor
    const x = await zipXml(z, part), m = {}; if (!x) return m;
    for (const sp of allOf(x, 'sp')) {
      const k = phKey(sp); if (!k) continue;
      const tb = kidOf(sp, 'txBody'), lv = firstOf(firstOf(tb, 'lstStyle'), 'lvl1pPr'), sz = firstOf(lv, 'defRPr')?.getAttribute('sz');
      const info = { f: xf(sp), algn: lv?.getAttribute('algn') || null, sz: sz ? +sz / 100 * 4 / 3 : 0, anchor: firstOf(tb, 'bodyPr')?.getAttribute('anchor') || null };
      m['t:' + k.type] ||= info; if (k.idx) m['i:' + k.idx] ||= info;
    }
    return m;
  };
  const sizes = { title: 32, body: 20, other: 16 }, aligns = { title: 'l', body: 'l', other: 'l' };
  let master0 = null;
  const out = [];
  for (const [si, sp0] of slides.entries()) {
    const sx = await zipXml(z, sp0); if (!sx) continue;
    const rels = await zipRels(z, sp0);
    const lay = Object.values(rels).find(r => /slideLayout$/.test(r.type))?.target;
    const lmap = lay ? await phMap(lay) : {}, lrels = lay ? await zipRels(z, lay) : {};
    const mst = Object.values(lrels).find(r => /slideMaster$/.test(r.type))?.target;
    const mmap = mst ? await phMap(mst) : {};
    if (mst && !master0) {
      master0 = mst; const mx = await zipXml(z, mst);
      const sz = n => { const v = firstOf(firstOf(firstOf(mx, n), 'lvl1pPr'), 'defRPr')?.getAttribute('sz'); return v ? +v / 100 * 4 / 3 : 0; };
      const al = n => firstOf(firstOf(mx, n), 'lvl1pPr')?.getAttribute('algn') || 'l';
      sizes.title = sz('titleStyle') || sizes.title; sizes.body = sz('bodyStyle') || sizes.body; sizes.other = sz('otherStyle') || sizes.other;
      aligns.title = al('titleStyle'); aligns.body = al('bodyStyle'); aligns.other = al('otherStyle');
    }
    const phInfo = k => {   // first value found in: layout by idx, layout by type, master by idx, master by type (ctrTitle → title, subTitle → body)
      if (!k) return {};
      const mt = { ctrTitle: 'title', subTitle: 'body' }[k.type] || k.type;
      const L = [lmap['i:' + k.idx], lmap['t:' + k.type], mmap['i:' + k.idx], mmap['t:' + mt]].filter(Boolean), get = n => L.find(o => o[n])?.[n] || null;
      return { f: get('f'), algn: get('algn'), sz: get('sz'), anchor: get('anchor') };
    };
    const where = (sp, k) => xf(sp) || phInfo(k).f || null;
    const txt = (body, k, scale) => {
      if (!body) return '';
      const isTitle = k && /title|ctrTitle/i.test(k.type), isBody = k && !isTitle && /body|obj/.test(k.type), pi = phInfo(k);
      const base = (pi.sz || (isTitle ? sizes.title : isBody || k?.type === 'subTitle' ? sizes.body : sizes.other)) * scale;
      return kidsOf(body, 'p').map(p => {
        const pPr = kidOf(p, 'pPr'), lvl = +(pPr?.getAttribute('lvl') || 0);
        const al = { ctr: 'center', r: 'right', just: 'justify', dist: 'justify' }[pPr?.getAttribute('algn') || pi.algn || (isTitle ? aligns.title : isBody || k?.type === 'subTitle' ? aligns.body : aligns.other)] || 'left';
        let s = '', any = false;
        for (const r of p.children) {
          if (r.localName === 'br') { s += '<br>'; continue; }
          if (r.localName !== 'r' && r.localName !== 'fld') continue;
          const rp = kidOf(r, 'rPr'), t = kidOf(r, 't')?.textContent || ''; if (!t) continue; any = true;
          const sz = rp?.getAttribute('sz') ? +rp.getAttribute('sz') / 100 * 4 / 3 * scale : base, c = color(kidOf(rp, 'solidFill'));
          s += `<span style="font-size:${sz.toFixed(1)}px;${rp?.getAttribute('b') === '1' ? 'font-weight:700;' : ''}${rp?.getAttribute('i') === '1' ? 'font-style:italic;' : ''}${rp?.getAttribute('u') && rp.getAttribute('u') !== 'none' ? 'text-decoration:underline;' : ''}${c ? `color:${c};` : ''}">${esc(t)}</span>`;
        }
        const bu = pPr && kidOf(pPr, 'buChar')?.getAttribute('char'), none = pPr && kidOf(pPr, 'buNone');
        const bullet = any && !none && (bu || (isBody && !kidOf(pPr, 'buAutoNum'))) ? `<span style="display:inline-block;width:1.1em;margin-left:-1.1em">${esc(bu || '•')}</span>` : '';
        const num = any && pPr && kidOf(pPr, 'buAutoNum') ? '' : '';
        return `<div style="text-align:${al};margin-left:${(lvl * 24 + (bullet ? 20 : 0))}px;font-size:${base.toFixed(1)}px;line-height:1.2;margin-bottom:${(base * 0.25).toFixed(1)}px">${bullet}${num}${s || '&nbsp;'}</div>`;
      }).join('');
    };
    const box = (f, inner, extra = '') => f ? `<div style="position:absolute;left:${EMU(f.x).toFixed(1)}px;top:${EMU(f.y).toFixed(1)}px;width:${EMU(f.w).toFixed(1)}px;height:${EMU(f.h).toFixed(1)}px;box-sizing:border-box;${extra}">${inner}</div>` : '';
    const shapes = async (tree, map) => {
      let s = '';
      for (const c of tree.children) {
        const ln = c.localName;
        if (ln === 'grpSp') {
          const g = firstOf(kidOf(c, 'grpSpPr'), 'xfrm'), o = kidOf(g, 'off'), e = kidOf(g, 'ext'), co = kidOf(g, 'chOff'), ce = kidOf(g, 'chExt');
          const m2 = o && e && co && ce ? f => f && { x: +o.getAttribute('x') + (f.x - +co.getAttribute('x')) * (+e.getAttribute('cx') / (+ce.getAttribute('cx') || 1)), y: +o.getAttribute('y') + (f.y - +co.getAttribute('y')) * (+e.getAttribute('cy') / (+ce.getAttribute('cy') || 1)), w: f.w * (+e.getAttribute('cx') / (+ce.getAttribute('cx') || 1)), h: f.h * (+e.getAttribute('cy') / (+ce.getAttribute('cy') || 1)) } : f => f;
          s += await shapes(c, f => map(m2(f)));
        } else if (ln === 'sp') {
          const k = phKey(c); if (k && /^(sldNum|dt|ftr|hdr)$/.test(k.type)) continue;
          const f = map(where(c, k)); if (!f) continue;
          const sp = kidOf(c, 'spPr'), fill = color(kidOf(sp, 'solidFill')), ln2 = kidOf(sp, 'ln'), lc = ln2 && !kidOf(ln2, 'noFill') ? color(kidOf(ln2, 'solidFill')) : null;
          const bp = firstOf(kidOf(c, 'txBody'), 'bodyPr'), anc = { ctr: 'center', b: 'flex-end' }[bp?.getAttribute('anchor') || phInfo(k).anchor] || 'flex-start';
          const fs = firstOf(bp, 'normAutofit')?.getAttribute('fontScale'), sc = fs ? +fs / 100000 : 1;
          const ins = n => EMU(bp?.getAttribute(n) ?? (/[lr]Ins/.test(n) ? 91440 : 45720));
          s += box(f, txt(kidOf(c, 'txBody'), k, sc), `display:flex;flex-direction:column;justify-content:${anc};padding:${ins('tIns').toFixed(1)}px ${ins('rIns').toFixed(1)}px ${ins('bIns').toFixed(1)}px ${ins('lIns').toFixed(1)}px;${fill ? `background:${fill};` : ''}${lc ? `border:1px solid ${lc};` : ''}overflow-wrap:break-word`);
        } else if (ln === 'pic') {
          const f = map(where(c, phKey(c))), u = await zipDataUrl(z, rels[rId(firstOf(c, 'blip'))]?.target);
          if (f) s += box(f, u ? `<img src="${u}" style="width:100%;height:100%;max-width:none;object-fit:fill">` : '<div style="width:100%;height:100%;border:1px dashed #aaa"></div>');
        } else if (ln === 'graphicFrame') {
          const tb = firstOf(c, 'tbl'), x = kidOf(c, 'xfrm'), o = kidOf(x, 'off'), e = kidOf(x, 'ext');
          const f = map(o && e ? { x: +o.getAttribute('x'), y: +o.getAttribute('y'), w: +e.getAttribute('cx'), h: +e.getAttribute('cy') } : null);
          if (!tb || !f) continue;
          const cols = allOf(firstOf(tb, 'tblGrid'), 'gridCol').map(g => EMU(g.getAttribute('w')));
          const rows = kidsOf(tb, 'tr').map(tr => `<tr style="height:${EMU(tr.getAttribute('h')).toFixed(1)}px">` + kidsOf(tr, 'tc').filter(tc => !tc.getAttribute('hMerge') && !tc.getAttribute('vMerge')).map(tc => {
            const gs = +(tc.getAttribute('gridSpan') || 1), rs = +(tc.getAttribute('rowSpan') || 1), bg = color(kidOf(kidOf(tc, 'tcPr'), 'solidFill'));
            return `<td${gs > 1 ? ` colspan="${gs}"` : ''}${rs > 1 ? ` rowspan="${rs}"` : ''} style="border:1px solid #9aa5b1;padding:3px 6px;vertical-align:top;${bg ? `background:${bg};` : ''}">${txt(kidOf(tc, 'txBody'), null, 1) || '&nbsp;'}</td>`;
          }).join('') + '</tr>').join('');
          s += box(f, `<table style="border-collapse:collapse;width:100%;table-layout:fixed;font-size:${(sizes.other * 0.8).toFixed(1)}px"><colgroup>${cols.map(w => `<col style="width:${w.toFixed(1)}px">`).join('')}</colgroup>${rows}</table>`);
        }
      }
      return s;
    };
    const tree = firstOf(firstOf(sx, 'cSld'), 'spTree');
    const bg = color(firstOf(firstOf(sx, 'bg'), 'solidFill')) || '#fff';
    out.push(`<div class="sl" style="position:relative;width:${SW}px;height:${SH}px;overflow:hidden;background:${bg}">${tree ? await shapes(tree, f => f) : ''}<span style="position:absolute;right:8px;bottom:4px;font-size:11px;color:#9aa5b1">${si + 1}</span></div>`);
    await sleep(0);
  }
  if (!out.length) throw new Error('슬라이드를 읽지 못했습니다');
  return { html: sheetDoc(out.join(''), { css: '.sl{font-size:16px;line-height:1.2}.sl img{max-width:none}' }), pageW: SW, pageH: SH, margin: 0, layoutW: SW, breaks: doc => [...doc.querySelectorAll('.sl')].slice(1).map(e => e.getBoundingClientRect().top) };
}

/* ---------- Excel (.xlsx): values of each sheet as a table (first 500 rows × 40 columns) ---------- */
async function xlsxSpec(u8) {
  await officeLibs();
  const z = await JSZip.loadAsync(u8);
  const wb = await zipXml(z, 'xl/workbook.xml'); if (!wb) throw new Error('엑셀 통합 문서를 찾지 못했습니다');
  const rels = await zipRels(z, 'xl/workbook.xml');
  const sst = allOf(await zipXml(z, 'xl/sharedStrings.xml'), 'si').map(si => allOf(si, 't').filter(t => t.parentElement?.localName !== 'rPh').map(t => t.textContent).join(''));
  const st = await zipXml(z, 'xl/styles.xml'), fmts = {};
  for (const n of allOf(st, 'numFmt')) fmts[n.getAttribute('numFmtId')] = n.getAttribute('formatCode') || '';
  const xfs = kidsOf(firstOf(st, 'cellXfs'), 'xf').map(x => +x.getAttribute('numFmtId') || 0);
  const isDate = id => (id >= 14 && id <= 22) || (id >= 45 && id <= 47) || (fmts[id] && /[dmyhs]/i.test(fmts[id].replace(/"[^"]*"|\[[^\]]*\]|\\./g, '')) && !/^[#0.,%\s]+$/.test(fmts[id]));
  const date1904 = firstOf(wb, 'workbookPr')?.getAttribute('date1904') === '1';
  const fmtDate = v => { const ms = Math.round(((date1904 ? v + 1462 : v) - 25569) * 86400000); const d = new Date(ms); if (isNaN(d)) return String(v); const p = n => String(n).padStart(2, '0'); const t = v % 1 ? ` ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}` : ''; return v < 1 ? t.trim() : `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}${t}`; };
  const colN = s => { let n = 0; for (const ch of s) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };
  const parts = []; let wide = false, k = 0;
  for (const sh of allOf(wb, 'sheet').slice(0, 30)) {
    if (sh.getAttribute('state') === 'hidden' || sh.getAttribute('state') === 'veryHidden') continue;
    const target = rels[rId(sh)]?.target; const x = target && await zipXml(z, target); if (!x) continue;
    const cells = new Map(); let maxR = -1, maxC = -1, more = false;
    for (const row of allOf(x, 'row')) {
      const r = (+row.getAttribute('r') || 1) - 1; if (r >= 500) { more = true; break; }
      let cAuto = 0;
      for (const c of kidsOf(row, 'c')) {
        const ref = c.getAttribute('r'), col = ref ? colN(ref.replace(/\d+/g, '')) : cAuto; cAuto = col + 1;
        if (col >= 40) { more = true; continue; }
        const t = c.getAttribute('t'), fid = xfs[+c.getAttribute('s') || 0] || 0, fx = kidOf(c, 'f')?.textContent;
        let v = kidOf(c, 'v')?.textContent ?? '';
        if (v === '' && fx && t !== 'inlineStr') { cells.set(r * 64 + col, { val: '=' + fx, num: false, f: true }); maxR = Math.max(maxR, r); maxC = Math.max(maxC, col); continue; }
        let val = '', num = false;
        if (t === 's') val = sst[+v] ?? '';
        else if (t === 'inlineStr') val = allOf(kidOf(c, 'is'), 't').map(e => e.textContent).join('');
        else if (t === 'b') val = v === '1' ? 'TRUE' : 'FALSE';
        else if (t === 'str' || t === 'e') val = v;
        else if (v !== '') {
          const n = +v; num = true;
          if (isDate(fid)) val = fmtDate(n);
          else if (fid === 9 || fid === 10 || /%/.test(fmts[fid] || '')) val = `${+(n * 100).toFixed(fid === 9 ? 0 : 2)}%`;
          else if (fid === 3 || fid === 4 || /#,##0/.test(fmts[fid] || '')) val = n.toLocaleString('ko-KR', { maximumFractionDigits: /0\.0/.test(fmts[fid] || '') || fid === 4 ? 2 : 0 });
          else val = String(parseFloat(n.toPrecision(15)));
        }
        if (val === '') continue;
        cells.set(r * 64 + col, { val, num }); maxR = Math.max(maxR, r); maxC = Math.max(maxC, col);
      }
    }
    const span = new Map(), hide = new Set();
    for (const mc of allOf(x, 'mergeCell')) {
      const [a, b] = (mc.getAttribute('ref') || '').split(':'); if (!a || !b) continue;
      const r0 = +a.replace(/\D/g, '') - 1, c0 = colN(a.replace(/\d/g, '')), r1 = +b.replace(/\D/g, '') - 1, c1 = colN(b.replace(/\d/g, ''));
      span.set(r0 * 64 + c0, [r1 - r0 + 1, c1 - c0 + 1]);
      for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) if (r !== r0 || c !== c0) hide.add(r * 64 + c);
    }
    const widths = Array(Math.max(0, maxC + 1)).fill(0);
    for (const c of allOf(x, 'col')) { const w = +c.getAttribute('width'); if (!(w > 0)) continue; for (let i = +c.getAttribute('min') - 1; i <= +c.getAttribute('max') - 1 && i <= maxC; i++) if (i >= 0) widths[i] = c.getAttribute('hidden') === '1' ? 1 : Math.round(w * 7 + 5); }
    const vw = s => [...String(s)].reduce((a, ch) => a + (ch.charCodeAt(0) > 0x2e80 ? 11 : 6.3), 10);   // rough width at 11px
    for (let c = 0; c <= maxC; c++) if (!widths[c]) { let w = 64; for (let r = 0; r <= maxR; r++) { const v = cells.get(r * 64 + c); if (v && !span.has(r * 64 + c)) w = Math.max(w, Math.min(260, vw(v.val))); } widths[c] = Math.round(w); }
    const tw = widths.reduce((a, b) => a + b, 32); if (tw > PAGE_A4.w - 96) wide = true;
    let rows = '';
    for (let r = 0; r <= maxR; r++) {
      rows += `<tr><th>${r + 1}</th>`;
      for (let c = 0; c <= maxC; c++) { const key = r * 64 + c; if (hide.has(key)) continue; const v = cells.get(key), sp = span.get(key); rows += `<td${sp && sp[0] > 1 ? ` rowspan="${sp[0]}"` : ''}${sp && sp[1] > 1 ? ` colspan="${sp[1]}"` : ''}${v?.num ? ' class="n"' : v?.f ? ' class="f"' : ''}>${v ? esc(v.val) : ''}</td>`; }
      rows += '</tr>';
    }
    const head = '<tr><th></th>' + widths.map((w, i) => `<th>${String.fromCharCode(65 + (i >= 26 ? Math.floor(i / 26) - 1 : i % 26))}${i >= 26 ? String.fromCharCode(65 + i % 26) : ''}</th>`).join('') + '</tr>';
    parts.push(`<section class="sh"${k++ ? ' data-pb="1"' : ''}><h2>${esc(sh.getAttribute('name') || '시트')}</h2>${maxR < 0 ? '<p class="e">빈 시트</p>' : `<table><colgroup><col style="width:32px">${widths.map(w => `<col style="width:${w}px">`).join('')}</colgroup>${head}${rows}</table>`}${more ? '<p class="e">처음 500행·40열까지만 보여 줍니다.</p>' : ''}</section>`);
  }
  if (!parts.length) throw new Error('보여 줄 시트가 없습니다');
  const css = 'h2{font-size:14px;margin:0 0 8px}table{border-collapse:collapse;table-layout:fixed;font-size:11px;line-height:1.35}td,th{border:1px solid #c9d1d9;padding:2px 4px;overflow:hidden;white-space:pre-wrap;word-break:break-all;vertical-align:top}th{background:#f1f4f7;color:#5b6b78;font-weight:600;text-align:center}td.n{text-align:right;white-space:nowrap}td.f{color:#6b7884;font-style:italic}.e{color:#8a5a00;font-size:12px}';
  return { html: sheetDoc(parts.join(''), { css }), pageW: wide ? PAGE_A4.h : PAGE_A4.w, pageH: wide ? PAGE_A4.w : PAGE_A4.h, margin: 36, breaks: doc => [...doc.querySelectorAll('[data-pb]')].map(e => e.getBoundingClientRect().top) };
}

/* ---------- plain text, CSV, HTML ---------- */
function csvRows(s, sep) {
  const rows = []; let row = [], f = '', q = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === '"') { if (s[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; continue; }
    if (c === '"' && f === '') q = true; else if (c === sep) { row.push(f); f = ''; } else if (c === '\n' || c === '\r') { if (c === '\r' && s[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; if (rows.length >= 3000) break; } else f += c;
  }
  if (f !== '' || row.length) { row.push(f); rows.push(row); }
  return rows;
}
function textSpec(u8, name) {
  const s = decodeText(u8), x = extOf(name);
  if (x === 'csv' || x === 'tsv') {
    const rows = csvRows(s, x === 'tsv' ? '\t' : ','), n = Math.min(40, Math.max(1, ...rows.map(r => r.length)));
    const html = `<table>${rows.map((r, i) => `<tr>${Array.from({ length: n }, (_, k) => `<${i ? 'td' : 'th'}>${esc(r[k] ?? '')}</${i ? 'td' : 'th'}>`).join('')}</tr>`).join('')}</table>`;
    return { html: sheetDoc(html, { css: 'table{border-collapse:collapse;font-size:11px}td,th{border:1px solid #c9d1d9;padding:2px 5px;white-space:pre-wrap;word-break:break-all;vertical-align:top}th{background:#f1f4f7}' }), margin: 36 };
  }
  return { html: sheetDoc(`<pre style="margin:0;font-family:'D2Coding','Consolas','Malgun Gothic',monospace;font-size:12.5px;line-height:1.55;white-space:pre-wrap;word-break:break-all">${esc(s.slice(0, 3e6))}</pre>`) };
}
function htmlSpec(u8) {
  const head = new TextDecoder('latin1').decode(u8.subarray(0, 4096));
  const cs = head.match(/<meta[^>]+charset\s*=\s*["']?([\w-]+)/i)?.[1];
  const c = cleanHtml(decodeText(u8, cs));
  return { html: sheetDoc(`<div style="${esc(c.bodyStyle)}">${c.body}</div>`, { head: c.styles }), blocked: c.blocked };
}

/* attachment bytes → PDF bytes for a card */
async function attachmentPdf(a, meta, onProgress) {
  const k = attKind(a.name, a.mime);
  if (k.kind === 'pdf') return a.bytes;
  meta = { ...meta, id: await contentId('att', a.name, a.bytes) };
  if (k.kind === 'img') return imagePdf(a.bytes, a.name, a.mime, meta);
  if (k.kind === 'hlt') return hltPdf(a.bytes, meta, onProgress);
  let spec;
  if (k.kind === 'doc') spec = await docxSpec(a.bytes);
  else if (k.kind === 'hwp') spec = await hwpxSpec(a.bytes);
  else if (k.kind === 'ppt') spec = await pptxSpec(a.bytes);
  else if (k.kind === 'xls') spec = await xlsxSpec(a.bytes);
  else if (k.kind === 'txt') spec = textSpec(a.bytes, a.name);
  else if (k.kind === 'html') spec = htmlSpec(a.bytes);
  else throw new Error('이 형식은 미리 볼 수 없습니다');
  return sheetPdf(spec, meta, onProgress);
}
