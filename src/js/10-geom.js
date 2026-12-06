/* ---------- text, selection geometry, PDF annotation read/write ---------- */
function buildText(raw) {
  let str = ''; const st = [];
  for (const it of raw.items) { st.push(str.length); str += it.str || ''; if (it.hasEOL) str += '\n'; }
  const [cs, cm] = compactMap(str);
  return { raw, str, st, cs, cm };
}
async function textOf(t, i) {
  const p = t.pages[i];
  if (!p.tc) {
    p.tcP ||= (async () => buildText(t.ocr.get(i) || await p.proxy.getTextContent()))();
    p.tc = await p.tcP;
  }
  return p.tc;
}
async function allText(t, progress) {
  const n = t.pages.length; let done = 0;
  await pool(n, 4, async i => { await textOf(t, i); if (progress && ++done % 8 === 0) progress(done, n); });
}
function mergeRects(rs) {
  rs = rs.filter(r => r[2] - r[0] > 0.5 && r[3] - r[1] > 0.5).sort((a, b) => (a[1] + a[3]) - (b[1] + b[3]) || a[0] - b[0]);
  const out = [];
  for (const r of rs) {
    const h = r[3] - r[1];
    const L = out.find(l => { const ov = Math.min(l[3], r[3]) - Math.max(l[1], r[1]); return ov > 0.5 * Math.min(h, l[3] - l[1]) && r[0] <= l[2] + h && r[2] >= l[0] - h; });
    if (L) { L[0] = Math.min(L[0], r[0]); L[1] = Math.min(L[1], r[1]); L[2] = Math.max(L[2], r[2]); L[3] = Math.max(L[3], r[3]); }
    else out.push([...r]);
  }
  return out;
}
function rangeRects(tc, divs, s, e, org) {
  const out = [];
  for (let k = itemAt(tc.st, s); k < tc.st.length && tc.st[k] < e; k++) {
    const len = (tc.raw.items[k].str || '').length, a = Math.max(s, tc.st[k]) - tc.st[k], b = Math.min(e, tc.st[k] + len) - tc.st[k];
    const node = divs[k]?.firstChild; if (b <= a || !node || !node.isConnected) continue;
    const r = document.createRange(); r.setStart(node, Math.min(a, node.length)); r.setEnd(node, Math.min(b, node.length));
    for (const c of r.getClientRects()) if (c.width > 0.3) out.push([c.left - org.left, c.top - org.top, c.right - org.left, c.bottom - org.top]);
  }
  return out;
}
/* exact PDF rects for text offsets, measured on an off-screen text layer */
async function measureRanges(t, i, ranges) {
  const p = t.pages[i], tc = await textOf(t, i), vp = p.proxy.getViewport({ scale: 1, rotation: p.proxy.rotate });
  const host = document.createElement('div');
  host.style.cssText = `position:fixed;left:-30000px;top:0;width:${vp.width}px;height:${vp.height}px;visibility:hidden;--scale-factor:1`;
  const div = document.createElement('div'); div.className = 'textLayer'; host.append(div); document.body.append(host);
  try {
    const tl = new pdfjsLib.TextLayer({ textContentSource: tc.raw, container: div, viewport: vp }); await tl.render();
    const org = host.getBoundingClientRect();
    return ranges.map(R => mergeRects(rangeRects(tc, tl.textDivs, R.s, R.e, org)).map(([x1, y1, x2, y2]) => { const [a, b] = vp.convertToPdfPoint(x1, y1), [c, d] = vp.convertToPdfPoint(x2, y2); return [Math.min(a, c), Math.min(b, d), Math.max(a, c), Math.max(b, d)]; }));
  } finally { host.remove(); }
}
function selRects(P) {
  const sel = getSelection(); if (!sel?.rangeCount || sel.isCollapsed || !P.t) return null;
  const range = sel.getRangeAt(0);
  let root = range.commonAncestorContainer; if (root.nodeType !== 1) root = root.parentNode;
  if (!P.view.contains(root)) return null;
  const out = new Map();
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n; (n = walker.nextNode());) {
    if (!range.intersectsNode(n) || !n.parentElement.closest('.textLayer')) continue;
    const r = document.createRange(); r.selectNodeContents(n);
    if (n === range.startContainer) r.setStart(n, range.startOffset);
    if (n === range.endContainer) r.setEnd(n, range.endOffset);
    const txt = r.toString(); if (!txt) continue;
    const pageEl = n.parentElement.closest('.page'); const i = +pageEl.dataset.i;
    let o = out.get(i); if (!o) { o = { pr: pageEl.getBoundingClientRect(), rects: [], parts: [], lastTop: null }; out.set(i, o); }
    const rs = [...r.getClientRects()].filter(c => c.width > 0.5 && c.height > 0.5);
    for (const c of rs) o.rects.push([c.left - o.pr.left, c.top - o.pr.top, c.right - o.pr.left, c.bottom - o.pr.top]);
    if (rs[0]) { if (o.lastTop != null && Math.abs(rs[0].top - o.lastTop) > rs[0].height * 0.6) o.parts.push(' '); o.lastTop = rs[0].top; }
    o.parts.push(txt);
  }
  const res = [];
  for (const [i, o] of out) { const rects = mergeRects(o.rects).map(R => P.cssToPdf(i, R)); if (rects.length) res.push({ i, rects, text: o.parts.join('').replace(/\s+/g, ' ').trim() }); }
  return res.length ? res : null;
}
function textInRects(raw, rects) {
  const parts = []; let lastY = null;
  for (const it of raw.items) {
    if (!it.str) continue;
    const [, b, c, , e, f] = it.transform; const len = it.str.length;
    const hgt = it.height || Math.hypot(c, it.transform[3]) || 10;
    let piece = '';
    if (Math.abs(b) > 1e-3) { if (rects.some(R => e >= R[0] && e <= R[2] && f >= R[1] && f <= R[3])) piece = it.str; }
    else {
      const x1 = e, x2 = e + it.width, y1 = f - hgt * 0.2, y2 = f + hgt * 0.8, w = (x2 - x1) || 1;
      for (const R of rects) {
        const oy = Math.min(y2, R[3]) - Math.max(y1, R[1]); if (oy < (y2 - y1) * 0.4) continue;
        const ox1 = Math.max(x1, R[0]), ox2 = Math.min(x2, R[2]); if (ox2 <= ox1) continue;
        const s = Math.floor((ox1 - x1) / w * len + 0.35), tt = Math.ceil((ox2 - x1) / w * len - 0.35);
        if (tt > s) { piece = it.str.slice(s, tt); break; }
      }
    }
    if (piece) { if (lastY != null && Math.abs(f - lastY) > hgt * 0.5) parts.push(' '); parts.push(piece); lastY = f; }
  }
  return parts.join('').replace(/\s+/g, ' ').trim();
}

const KIND = { hl: 'Highlight', ul: 'Underline', so: 'StrikeOut' };
const KIND_OF = { Highlight: 'hl', Underline: 'ul', StrikeOut: 'so' };
const KIND_NAME = { hl: '형광', ul: '밑줄', so: '취소선' };
function pdfDate(d = new Date()) { const p = n => String(n).padStart(2, '0'); const off = -d.getTimezoneOffset(); return `D:${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}${off >= 0 ? '+' : '-'}${p(Math.floor(Math.abs(off) / 60))}'${p(Math.abs(off) % 60)}'`; }
function annotDict(ctx, pageRef, h) {
  const k = h.k || 'hl', c = h.rgb.map(v => +(v / 255).toFixed(4));
  let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity; const qp = [];
  let ops = (k === 'hl' ? '/GS0 gs ' : '') + `${c.join(' ')} rg\n`;
  for (const [a, b, cc, d] of h.rects) {
    x1 = Math.min(x1, a); y1 = Math.min(y1, b); x2 = Math.max(x2, cc); y2 = Math.max(y2, d); qp.push(a, d, cc, d, a, b, cc, b);
    const th = Math.max(0.6, (d - b) * 0.075);
    if (k === 'hl') ops += `${n2(a)} ${n2(b)} ${n2(cc - a)} ${n2(d - b)} re\n`;
    else if (k === 'ul') ops += `${n2(a)} ${n2(b + (d - b) * 0.05)} ${n2(cc - a)} ${n2(th)} re\n`;
    else ops += `${n2(a)} ${n2((b + d) / 2 - th / 2)} ${n2(cc - a)} ${n2(th)} re\n`;
  }
  ops += 'f\n';
  const bbox = [x1, y1, x2, y2].map(n2);
  const res = k === 'hl' ? { ExtGState: { GS0: { Type: 'ExtGState', BM: 'Multiply', ca: 1, CA: 1 } } } : {};
  const ap = ctx.stream(ops, { Type: 'XObject', Subtype: 'Form', BBox: bbox, Resources: res });
  const note = [h.label ? `[${h.label}]` : '', h.note || ''].filter(Boolean).join(' ');
  return ctx.obj({ Type: 'Annot', Subtype: KIND[k], Rect: bbox, QuadPoints: qp.map(n2), C: c, CA: 1, F: 4, P: pageRef, AP: { N: ctx.register(ap) }, NM: PL.PDFString.of(h.id), M: PL.PDFString.of(pdfDate()), T: PL.PDFHexString.fromText(AUTHOR), Contents: PL.PDFHexString.fromText(note) });
}
async function stripAnnots(bytes, refs) {
  const pd = await PL.PDFDocument.load(bytes, { updateMetadata: false });
  for (const pg of pd.getPages()) { const an = pg.node.Annots(); if (!an) continue; for (let k = an.size() - 1; k >= 0; k--) { const it = an.get(k); if (it instanceof PL.PDFRef && refs.has(refKey(it))) an.remove(k); } }
  return pd.save();
}
function fromAnnot(a, i) {
  const q = a.quadPoints, rects = [];
  if (q?.length >= 8) for (let k = 0; k + 7 < q.length; k += 8) { const xs = [q[k], q[k + 2], q[k + 4], q[k + 6]], ys = [q[k + 1], q[k + 3], q[k + 5], q[k + 7]]; rects.push([Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]); }
  else { const r = a.rect; rects.push([Math.min(r[0], r[2]), Math.min(r[1], r[3]), Math.max(r[0], r[2]), Math.max(r[1], r[3])]); }
  let note = a.contentsObj?.str || '', label = '';
  const m = note.match(/^\[([^\]]{1,20})\]\s*/); if (m) { label = m[1]; note = note.slice(m[0].length); }
  return { id: uid(), page: i, rects, rgb: a.color ? [...a.color] : [255, 225, 77], k: KIND_OF[a.subtype] || 'hl', text: '', note, label, ref: a.id, mod: false };
}
/* remove page back-references so copied pages do not drag their whole source document along */
function detachAnnots(pd) {
  for (const pg of pd.getPages()) {
    const an = pg.node.Annots(); if (!an) continue;
    for (let k = an.size() - 1; k >= 0; k--) {
      const d = pd.context.lookup(an.get(k)); if (!(d instanceof PL.PDFDict)) continue;
      if (d.get(PL.PDFName.of('Subtype'))?.toString() === '/Link') { an.remove(k); continue; }
      d.delete(PL.PDFName.of('P'));
    }
  }
}
