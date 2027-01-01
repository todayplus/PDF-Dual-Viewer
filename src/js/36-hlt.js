/* ---------- 특허 문서(.hlt) → PDF ----------
   HLT는 지식재산처 전자출원 서식작성기가 쓰는 ‘한글 Lite’ 문서다. 264바이트 머리(‘HAN Lite Document’, 서식 이름·기관·날짜)
   뒤에 raw deflate 스트림 하나가 있고, 풀면
   ① 서식의 식별항목 표(NUL이 섞인 고정 길이 칸), ② 본문 글자(CP949: 0x15 CR LF = 문단 끝, 문단 안의 CR LF = 작성기 화면의
   줄바꿈, FF CR LF = 쪽 나눔, ‘_’만 있는 문단 = 그림 자리; ‘~`!@#$%^&*()-+|=-TeCfMt’로 끝남),
   ③ 그 뒤에 그림(TIFF·JPEG 등)이 4바이트 길이 다음에 하나씩 — 그 앞 칸에 작성기에서의 높이·너비 — 들어 있다.
   본문은 지식재산처 양식처럼 배치해(【0001】 문단 번호 포함) 글자층이 있는 쪽으로, 도면은 【도 N】마다 한 쪽에 원래 해상도
   그대로 넣는다. 명세서면 특허 업무 모드에서 도면 나눠 보기(43-spec)가 그대로 된다. ---------- */
const HLT_MAGIC = 'HAN Lite Document';
const isHltBytes = u8 => u8?.length > 0x120 && new TextDecoder('latin1').decode(u8.subarray(0, 17)) === HLT_MAGIC;
const SERIF_FONT = '"Batang","바탕","BatangChe","Noto Serif KR","Noto Serif CJK KR","Nanum Myeongjo","AppleMyungjo",serif';

async function hltInflate(u8) {
  await officeLibs();   // pako
  if (!window.pako?.inflateRaw) throw new Error('압축 해제 구성 파일을 불러오지 못했습니다');
  const at = off => { try { const o = pako.inflateRaw(u8.subarray(off)); return o?.length > 256 ? o : null; } catch { return null; } };
  let out = at(0x108);
  for (let off = 0x100; !out && off < Math.min(u8.length - 16, 0x800); off++) if (off !== 0x108) out = at(off);
  if (!out) throw new Error('HLT 파일의 내용을 풀지 못했습니다');
  return out;
}

/* the text: from just after the NUL before the first paragraph end (0x15 CR LF) to the next NUL or the end mark */
function hltTextSpan(b) {
  const lim = Math.min(b.length - 2, 8 << 20);
  let p = -1;
  for (let i = 0; i < lim; i++) if (b[i] === 0x15 && b[i + 1] === 0x0D && b[i + 2] === 0x0A) { p = i; break; }
  if (p < 0) return null;
  let s = p; while (s > 0 && b[s - 1] !== 0) s--;
  let e = p; while (e < b.length && b[e] !== 0) e++;
  const mark = [0x7E, 0x60, 0x21, 0x40, 0x23, 0x24, 0x25, 0x5E, 0x26, 0x2A, 0x28, 0x29];   // ~`!@#$%^&*()
  for (let i = s; i < e - mark.length; i++) if (b[i] === 0x7E && mark.every((c, k) => b[i + k] === c)) { e = i; break; }
  return [s, e];
}

/* the pictures after the text: each starts with a known signature right after its byte length (u32 LE);
   16 bytes before the length: the size the writer shows it at (height, width) */
function hltPictures(b, from) {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength), out = [];
  const kind = i => b[i] === 0x49 && b[i + 1] === 0x49 && b[i + 2] === 42 && b[i + 3] === 0 ? 'tif'
    : b[i] === 0x4D && b[i + 1] === 0x4D && b[i + 2] === 0 && b[i + 3] === 42 ? 'tif'
    : b[i] === 0xFF && b[i + 1] === 0xD8 && b[i + 2] === 0xFF ? 'jpg'
    : b[i] === 0x89 && b[i + 1] === 0x50 && b[i + 2] === 0x4E && b[i + 3] === 0x47 ? 'png'
    : b[i] === 0x47 && b[i + 1] === 0x49 && b[i + 2] === 0x46 && b[i + 3] === 0x38 ? 'gif'
    : b[i] === 0x42 && b[i + 1] === 0x4D ? 'bmp' : null;
  for (let i = Math.max(from, 4); i < b.length - 8;) {
    const k = kind(i);
    if (k) {
      const len = dv.getUint32(i - 4, true);
      if (len >= 64 && i + len <= b.length && (k !== 'bmp' || dv.getUint32(i + 2, true) === len)) {
        const dh = i >= 24 ? dv.getUint32(i - 24, true) : 0, dw = i >= 24 ? dv.getUint32(i - 20, true) : 0;
        out.push({ kind: k, bytes: b.subarray(i, i + len), dw: dw > 0 && dw < 5000 ? dw : 0, dh: dh > 0 && dh < 5000 ? dh : 0 });
        i += len; continue;
      }
    }
    i++;
  }
  return out;
}

/* paragraphs: { s, id (an identifier 【…】), pic (a picture's place), pb (a page break before it) }.
   A line wrap of the writer's layout is dropped (the words run on); a short line before a line break is a real break. */
function hltParas(text) {
  const raw = text.replace(/\r(?!\n)/g, '').split('\x15');
  const cols = l => { let n = 0; for (const ch of l) n += ch.charCodeAt(0) > 0x7F ? 2 : 1; return n; };
  const lens = [];
  for (const r of raw) { const ls = r.replace(/^\r?\n/, '').replace(/\x0C\r?\n?/g, '').split('\r\n'); for (const l of ls.slice(0, -1)) lens.push(cols(l)); }
  lens.sort((a, b) => a - b);
  const W = lens.length >= 8 ? lens[Math.floor(lens.length * 0.95)] : 78;
  const out = [];
  let pb = false;
  for (let r of raw) {
    r = r.replace(/^\r?\n/, '');
    while (/^\x0C/.test(r)) { pb = true; r = r.replace(/^\x0C\r?\n?/, ''); }
    const ls = r.replace(/\x0C/g, '').split('\r\n');
    let s = '';
    ls.forEach((l, k) => { s += l; if (k < ls.length - 1) s += cols(l) < W * 0.75 - (k ? 0 : 8) ? '\n' : ''; });
    s = s.replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, '').replace(/\s+$/, '');
    const id = /^【[^【】\n]{1,40}】$/.test(s.trim());
    out.push({ s: id ? s.trim() : s, id, pic: s.trim() === '_', pb });
    pb = false;
  }
  while (out.length && !out.at(-1).s) out.pop();
  return out;
}

async function parseHlt(u8) {
  if (!isHltBytes(u8)) throw new Error('HLT(한글 Lite) 형식이 아닙니다');
  const b = await hltInflate(u8);
  const span = hltTextSpan(b);
  if (!span) throw new Error('HLT 파일에서 본문을 찾지 못했습니다');
  const text = new TextDecoder('euc-kr').decode(b.subarray(span[0], span[1]));
  const form = new TextDecoder('euc-kr').decode(u8.subarray(0x24, 0x90)).replace(/\0[\s\S]*$/, '').trim();
  return { form, paras: hltParas(text), pics: hltPictures(b, span[1]) };
}

/* a picture → pixels for the page (PDF image) and, for one inside the text, a data URL */
async function hltDecode(pic) {
  if (pic.kind === 'tif') {
    await officeLibs();
    const u8 = pic.bytes, buf = u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength), ifd = UTIF.decode(buf)[0];
    if (!ifd) throw new Error('TIFF');
    UTIF.decodeImage(buf, ifd);
    const W = ifd.width, H = ifd.height, rgba = UTIF.toRGBA8(ifd);
    for (let i = 3; i < rgba.length; i += 4) if (rgba[i] < 255) { const a = rgba[i] / 255; rgba[i - 3] = rgba[i - 3] * a + 255 * (1 - a); rgba[i - 2] = rgba[i - 2] * a + 255 * (1 - a); rgba[i - 1] = rgba[i - 1] * a + 255 * (1 - a); rgba[i] = 255; }
    return { W, H, rgba: new Uint8ClampedArray(rgba.buffer, rgba.byteOffset, rgba.length) };
  }
  const bm = await createImageBitmap(new Blob([pic.bytes], { type: MIME_OF[pic.kind] || 'image/png' }));
  try {
    const cv = document.createElement('canvas'); cv.width = bm.width; cv.height = bm.height;
    const ctx = cv.getContext('2d', { willReadFrequently: true }); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height); ctx.drawImage(bm, 0, 0);
    return { W: cv.width, H: cv.height, rgba: ctx.getImageData(0, 0, cv.width, cv.height).data, jpeg: pic.kind === 'jpg' && jpegInfo(pic.bytes)?.orient === 1 ? pic.bytes : null };
  } finally { bm.close(); }
}
function pixelsUrl(px) {
  const cv = document.createElement('canvas'); cv.width = px.W; cv.height = px.H;
  cv.getContext('2d').putImageData(new ImageData(px.rgba, px.W, px.H), 0, 0);
  const u = cv.toDataURL('image/png'); cv.width = cv.height = 0; return u;
}

/* sections of a specification (older and newer form names) */
const HLT_DESC = /^(?:발명|고안)의(?:상세한)?설명$|^명세서$/, HLT_END_DESC = /청구(?:의)?범위$|^요약서$|^요약$|^도면$/, HLT_TITLE = /^(?:발명|고안)의명칭$/;
const HLT_NEWPAGE = /청구(?:의)?범위$|^요약서$/;

/* the text part as a page layout like the office's own: 【발명의 설명】 centred, paragraphs of the description numbered 【0001】… in the
   left margin (the writer numbers them when it files; a file that already carries 【0001】 identifiers keeps its own) */
function hltHtml(paras, picUrl) {
  const own = paras.some(p => p.id && /^【\d{4,5}】$/.test(p.s));
  let inDesc = false, title = false, no = 0;
  const h = [];
  for (const p of paras) {
    const name = p.id ? p.s.slice(1, -1).replace(/\s+/g, '') : '';
    let pb = p.pb;
    if (p.id) {
      if (HLT_DESC.test(name)) inDesc = true;
      else if (HLT_END_DESC.test(name)) { inDesc = false; if (HLT_NEWPAGE.test(name) && h.length) pb = true; }
      title = HLT_TITLE.test(name);
      h.push(`<p class="id${HLT_DESC.test(name) ? ' c' : ''}"${pb && h.length ? ' data-pb="1"' : ''}>${esc(p.s)}</p>`);
      continue;
    }
    const at = pb && h.length ? ' data-pb="1"' : '';
    if (p.pic) { const u = picUrl(p); h.push(`<div class="im"${at}>${u ? `<img src="${u.src}" style="width:${u.w}px">` : '<span class="nopic">[그림 없음]</span>'}</div>`); title = false; continue; }
    const num = inDesc && !title && !own && p.s.trim() ? `<span class="no">【${String(++no).padStart(4, '0')}】</span>` : '';
    h.push(`<p class="${title ? 'tt' : 'pp'}"${at}>${num}${p.s ? p.s.split('\n').map(esc).join('<br>') : '&nbsp;'}</p>`);
    title = false;
  }
  return h.join('');
}
const HLT_CSS = `body{font-family:${SERIF_FONT};font-size:15.5px;line-height:30px;color:#000;padding:4px 6px 0 66px}`
  + 'p{margin:0}.id{text-indent:0}.id.c{text-align:center}.pp,.tt{position:relative;text-indent:2.3em;text-align:justify}'
  + '.no{position:absolute;left:-66px;top:0;text-indent:0;font-size:12.5px;line-height:30px;color:#555;white-space:nowrap}'
  + '.im{text-align:center;margin:4px 0}.im img{max-width:100%}.nopic{color:#888;font-size:13px}';

/* one drawing page: 【도면】 (first) and 【도 N】 at the top left, the picture(s) below at their own resolution, fitted to the page */
async function hltFigPage(fig, first, pix) {
  const PW = PAGE_A4.w * CSS_PT, PH = PAGE_A4.h * CSS_PT, L = 60, T = 48, R = 44, B = 40, FS = 12, LH = 21, K = 4;
  const labels = [...(first ? ['【도면】'] : []), fig.label, ...fig.texts].filter(Boolean);
  const cv = document.createElement('canvas'), ctx = cv.getContext('2d', { willReadFrequently: true });
  const font = `${FS * K}px ${SERIF_FONT}`; ctx.font = font;
  const wmax = Math.max(1, ...labels.map(s => ctx.measureText(s).width / K));
  cv.width = Math.ceil((wmax + 4) * K); cv.height = Math.ceil(labels.length * LH * K);
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height); ctx.fillStyle = '#000'; ctx.font = font; ctx.textBaseline = 'alphabetic';
  const texts = [];
  labels.forEach((s, i) => { const base = i * LH + 15; ctx.fillText(s, 0, base * K); texts.push({ s, x: L, base: T + base, w: ctx.measureText(s).width / K, size: FS }); });
  const draws = [{ img: await encodePixels(ctx.getImageData(0, 0, cv.width, cv.height).data, cv.width, cv.height), x: L, y: T, w: cv.width / K, h: cv.height / K }];
  cv.width = cv.height = 0;
  const ims = fig.pics.map(pix).filter(Boolean);
  const top = T + labels.length * LH + 12, bw = PW - L - R, bh = (PH - top - B - 8 * Math.max(0, ims.length - 1)) / Math.max(1, ims.length);
  let y = top;
  for (const px of ims) {
    const s = Math.min(bw / px.W, bh / px.H), w = px.W * s, h = px.H * s;
    draws.push({ img: px.jpeg ? { jpeg: px.jpeg } : await encodePixels(px.rgba, px.W, px.H), x: L + (bw - w) / 2, y, w, h });
    y += h + 8; await sleep(0);
  }
  return { w: PW, h: PH, draws, texts };
}

async function hltPdf(u8, meta = {}, onProgress) {
  const H = await parseHlt(u8), paras = H.paras;
  // pictures in order to the '_' places; with more pictures than places, the last ones go to the places (drawings are last)
  // and the rest follow the text
  const places = paras.filter(p => p.pic), extra = Math.max(0, H.pics.length - places.length);
  places.forEach((p, k) => { p.pi = k + extra < H.pics.length ? k + extra : -1; });
  const px = new Map();
  const pix = async i => { if (i < 0 || i >= H.pics.length) return null; if (!px.has(i)) px.set(i, await hltDecode(H.pics[i]).catch(er => (console.warn('hlt picture', i, er), null))); return px.get(i); };
  // text blocks and drawing pages, in the file's order
  const blocks = []; let fig = null, inDraw = false;
  const textBlock = () => { let bl = blocks.at(-1); if (!bl || bl.t !== 'text') blocks.push(bl = { t: 'text', paras: [] }); return bl; };
  for (const p of paras) {
    const name = p.id ? p.s.slice(1, -1).replace(/\s+/g, '') : '';
    if (p.id && name === '도면') { inDraw = true; fig = null; continue; }
    if (inDraw && p.id && /^도\d+/.test(name)) { blocks.push(fig = { t: 'fig', label: p.s, pics: [], texts: [] }); continue; }
    if (inDraw && p.id && !/^도\d/.test(name)) { inDraw = false; fig = null; }
    if (inDraw) {
      if (!fig) blocks.push(fig = { t: 'fig', label: '', pics: [], texts: [] });
      if (p.pic) fig.pics.push(p.pi); else if (p.s.trim()) fig.texts.push(p.s.replace(/\n/g, ' '));
      continue;
    }
    textBlock().paras.push(p);
  }
  if (extra) { const bl = textBlock(); for (let i = 0; i < extra; i++) bl.paras.push({ s: '_', pic: true, pi: i, pb: i === 0 }); }
  const pages = []; let firstFig = true;
  const nText = blocks.filter(b => b.t === 'text').length;
  for (const bl of blocks) {
    if (bl.t === 'fig') {
      const ps = [];
      for (const i of bl.pics) ps.push(await pix(i));
      pages.push(await hltFigPage(bl, firstFig, (_, k) => ps[k])); firstFig = false;
      continue;
    }
    const urls = new Map();
    for (const p of bl.paras) if (p.pic && p.pi >= 0) {
      const q = await pix(p.pi); if (!q) continue;
      const pic = H.pics[p.pi], dw = pic.dw && pic.dh && Math.abs(pic.dw / pic.dh - q.W / q.H) < 0.08 * (q.W / q.H) ? pic.dw * 4 / 3 : q.W * 0.35;
      urls.set(p, { src: pixelsUrl(q), w: Math.round(Math.min(610, Math.max(24, dw))) });
    }
    const html = sheetDoc(`<div class="hlt">${hltHtml(bl.paras, p => urls.get(p))}</div>`, { css: HLT_CSS });
    const spec = { html, margin: 56, breaks: doc => [...doc.querySelectorAll('[data-pb]')].map(e => e.getBoundingClientRect().top) };
    pages.push(...await renderSheet(spec, nText === 1 ? onProgress : null));
  }
  if (!pages.length) throw new Error('HLT 파일에 보여 줄 내용이 없습니다');
  return makePdf(pages, { ...meta, sheet: true, subject: H.form || meta.subject });
}

/* an .hlt opened from a file, folder, drop or the Windows app: shown as the PDF made from it; marks go into a new PDF, the .hlt is never touched */
function hltEntry(e) {
  const src = { ...e };
  return { ...e, bytes: undefined, conv: true, kind: 'hlt', orig: src, loadMsg: '특허 문서(HLT)를 PDF로 바꾸는 중…',
    make: async () => { const u8 = await readEntry(src); return hltPdf(u8, { title: e.name.replace(/\.hlt$/i, ''), id: await contentId('hlt', e.name, u8) }); } };
}
