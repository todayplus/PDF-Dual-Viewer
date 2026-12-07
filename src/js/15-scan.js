/* PDF 듀얼뷰어 — "스캔 문서 선명하게" (v1.9.0)
   A scanned page (e.g. a KIPRIS gazette) is one big picture. Shrunk to fit a pane, its thin black strokes
   average out into light grey and the small text gets hard to read. For pages that are mostly one picture,
   the rendered canvas is re-levelled: paper → white, darkest ink → black, mid greys pulled darker, plus a
   light unsharp mask. Pages drawn from real text and vector art are left exactly as they are. */
const SCAN = { on: LS.get('sharp', true) };
const OP = pdfjsLib.OPS;
const det = m => m ? m[0] * m[3] - m[1] * m[2] : 1;

/* Walk the page's operator list: how much of the page do pictures cover, and how many glyphs are drawn visibly?
   Only the determinant of the current transform matters (area of the unit square an image is drawn into). */
function scanInfo(ol, view) {
  const F = ol.fnArray, A = ol.argsArray, stack = [];
  let d = 1, trm = 0, area = 0, glyphs = 0;
  const push = () => stack.push([d, trm]), pop = () => { const s = stack.pop(); if (s) [d, trm] = s; };
  for (let i = 0; i < F.length; i++) {
    const f = F[i], a = A[i];
    switch (f) {
      case OP.save: push(); break;
      case OP.restore: pop(); break;
      case OP.transform: d *= det(a); break;
      case OP.paintFormXObjectBegin: push(); d *= det(a?.[0]); break;
      case OP.paintFormXObjectEnd: pop(); break;
      case OP.beginGroup: push(); d *= det(a?.[0]?.matrix); break;
      case OP.endGroup: pop(); break;
      case OP.setTextRenderingMode: trm = a[0]; break;
      case OP.showText: case OP.showSpacedText: case OP.nextLineShowText: case OP.nextLineSetSpacingShowText: {
        if (trm === 3 || trm === 7) break;          // invisible text = a scanner's OCR layer, still a scan
        const g = a[a.length - 1]; if (Array.isArray(g)) for (const x of g) if (x && typeof x === 'object' && x.unicode?.trim()) glyphs++;
        break;
      }
      case OP.paintImageXObject: case OP.paintInlineImageXObject: case OP.paintImageMaskXObject: area += Math.abs(d); break;
      case OP.paintImageXObjectRepeat: area += Math.abs(d * a[1] * a[2]) * (a[3]?.length || 0) / 2; break;
      case OP.paintImageMaskXObjectRepeat: area += Math.abs(d * (a[1] * a[4] - a[2] * a[3])) * (a[5]?.length || 0) / 2; break;
      case OP.paintImageMaskXObjectGroup: for (const im of a[0] || []) area += Math.abs(d * det(im.transform)); break;
      case OP.paintInlineImageXObjectGroup: for (const e of a[1] || []) area += Math.abs(d * det(e.transform)); break;
    }
  }
  const page = Math.abs((view[2] - view[0]) * (view[3] - view[1])) || 1;
  return { cover: area / page, glyphs };
}
const isScanInfo = s => s.cover >= 0.5 && s.glyphs < 200;   // a full-page picture with at most a short typed header/footer

/* Is page i a scan? Read the operator list pdf.js already built for the display render (no extra parsing);
   if it is gone, ask for it once. The answer is kept on the page. */
async function pageIsScan(p) {
  if (p.scan !== undefined) return p.scan;
  let ol = null;
  for (const st of p.proxy._intentStates?.values?.() || []) if (st?.operatorList?.lastChunk && st.operatorList.fnArray?.length) { ol = st.operatorList; break; }
  try { ol ||= await p.proxy.getOperatorList(); } catch { return (p.scan = false); }
  return (p.scan = isScanInfo(scanInfo(ol, p.proxy.view)));
}

/* Re-level a rendered scan in place. Big canvases (high zoom: strokes already thick) get the tone curve only,
   which needs no extra buffers and one pass. Returns true when the canvas was changed. */
function sharpenCanvas(cv, { gamma = 1.55, amount = 0.5 } = {}) {
  const W = cv.width, H = cv.height; if (W < 8 || H < 8) return false;
  const ctx = cv.getContext('2d'), im = ctx.getImageData(0, 0, W, H), px = im.data, n = W * H, usm = amount > 0 && n <= 3.5e6;
  const Y = usm ? new Uint8ClampedArray(n) : null, hist = new Uint32Array(256);
  for (let i = 0, j = 0; i < n; i++, j += 4) { const y = (px[j] * 77 + px[j + 1] * 150 + px[j + 2] * 29) >> 8; if (Y) Y[i] = y; hist[y]++; }
  // paper level = median brightness; a dark page (photo, negative) is not text on paper — leave it alone
  let acc = 0, paper = 255; for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc >= n / 2) { paper = v; break; } }
  if (paper < 170) return false;
  const white = Math.max(150, paper - 8);
  // ink level = 3rd percentile of the clearly non-paper pixels
  let ink = 0; for (let v = 0; v < white - 24; v++) ink += hist[v];
  if (ink < n * 0.0005) return false;                        // (almost) blank page
  let k = 0, black = 0; for (let v = 0; v < 256; v++) { k += hist[v]; if (k >= ink * 0.03) { black = v; break; } }
  black = Math.min(black, 110);
  // tone curve: black..white stretched to 0..255, then mid greys darkened (gamma) so faint strokes read as ink
  const lut = new Uint8ClampedArray(256), span = Math.max(1, white - black);
  for (let v = 0; v < 256; v++) { const x = Math.min(1, Math.max(0, (v - black) / span)); lut[v] = Math.round(255 * Math.pow(x, gamma)); }
  if (!usm) {
    for (let j = 0; j < px.length; j += 4) { px[j] = lut[px[j]]; px[j + 1] = lut[px[j + 1]]; px[j + 2] = lut[px[j + 2]]; }
  } else {
    // light unsharp mask on brightness (3×3 blur), added to each channel so colours keep their hue
    for (let yy = 0, j = 0; yy < H; yy++) {
      const r = yy * W, up = (yy ? yy - 1 : 0) * W, dn = (yy < H - 1 ? yy + 1 : yy) * W;
      for (let x = 0; x < W; x++, j += 4) {
        const l = x ? x - 1 : 0, rr = x < W - 1 ? x + 1 : x, c = Y[r + x];
        const blur = (Y[up + l] + Y[up + rr] + Y[dn + l] + Y[dn + rr] + 2 * (Y[up + x] + Y[dn + x] + Y[r + l] + Y[r + rr]) + 4 * c) >> 4;
        const o = (c - blur) * amount;
        px[j] = lut[Math.max(0, Math.min(255, px[j] + o)) | 0]; px[j + 1] = lut[Math.max(0, Math.min(255, px[j + 1] + o)) | 0]; px[j + 2] = lut[Math.max(0, Math.min(255, px[j + 2] + o)) | 0];
      }
    }
  }
  ctx.putImageData(im, 0, 0);
  return true;
}

/* After a page or thumbnail render: sharpen it if the option is on and the page is a scan */
async function sharpenIfScan(p, cv) {
  if (!SCAN.on || !(await pageIsScan(p))) return false;
  try { return sharpenCanvas(cv); } catch (e) { console.warn(e); return false; }
}

/* Top-bar toggle: redraw the scan pages that are on screen (their unsharpened pixels are gone) */
function setSharp(v, quiet = false) {
  SCAN.on = v; LS.set('sharp', v);
  const b = document.getElementById('b-sharp'); if (b) b.setAttribute('aria-pressed', v);
  if (quiet) return;
  let n = 0;
  for (const P of panes) {
    for (const t of P.tabs) for (const p of t.pages || []) if (p.scan) { n++; if (p.canvas) p.stale = true; p.thumbDone = false; }
    P.schedule();
  }
  toast(v ? `스캔 문서 선명하게 켬${n ? '' : ' — 스캔(이미지)으로 된 쪽에만 적용됩니다'}` : '스캔 문서 선명하게 끔', 2200);
}
