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
  let d = 1, trm = 0, area = 0, glyphs = 0, big = 0, ptpx = 0;   // ptpx: pt² per pixel of the biggest picture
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
      case OP.paintImageXObject: case OP.paintInlineImageXObject: case OP.paintImageMaskXObject: {
        area += Math.abs(d);
        const w = f === OP.paintImageXObject ? a?.[1] : a?.[0]?.width, h = f === OP.paintImageXObject ? a?.[2] : a?.[0]?.height;
        if (Math.abs(d) > big && w > 0 && h > 0) { big = Math.abs(d); ptpx = big / (w * h); }
        break;
      }
      case OP.paintImageXObjectRepeat: area += Math.abs(d * a[1] * a[2]) * (a[3]?.length || 0) / 2; break;
      case OP.paintImageMaskXObjectRepeat: area += Math.abs(d * (a[1] * a[4] - a[2] * a[3])) * (a[5]?.length || 0) / 2; break;
      case OP.paintImageMaskXObjectGroup: for (const im of a[0] || []) area += Math.abs(d * det(im.transform)); break;
      case OP.paintInlineImageXObjectGroup: for (const e of a[1] || []) area += Math.abs(d * det(e.transform)); break;
    }
  }
  const page = Math.abs((view[2] - view[0]) * (view[3] - view[1])) || 1;
  return { cover: area / page, glyphs, ptpx };
}
const isScanInfo = s => s.cover >= 0.5 && s.glyphs < 200;   // a full-page picture with at most a short typed header/footer

/* Is page i a scan? Read the operator list pdf.js already built for the display render (no extra parsing);
   if it is gone, ask for it once. The answer is kept on the page. */
async function pageIsScan(p) {
  if (p.scan !== undefined) return p.scan;
  let ol = null;
  for (const st of p.proxy._intentStates?.values?.() || []) if (st?.operatorList?.lastChunk && st.operatorList.fnArray?.length) { ol = st.operatorList; break; }
  try { ol ||= await p.proxy.getOperatorList(); } catch { return (p.scan = false); }
  const s = scanInfo(ol, p.proxy.view); p.ptpx = s.ptpx;
  return (p.scan = isScanInfo(s));
}

/* Re-level a rendered scan in place. The tone curve works on brightness and moves R, G and B by the same amount,
   so coloured pages (screenshots, ClearType fringes) keep their colours; on grey scans it is the plain curve.
   r = 1: light 3×3 unsharp mask (shrunk or 1:1 pages, up to 3.5 MP; bigger canvases get the curve only).
   r ≥ 2: a picture shown larger than its own pixels (screenshot, photo at high zoom) — after smooth enlarging
   the edges are wide and soft, so the mask uses a blur of about the enlargement (two box passes ≈ Gaussian).
   Returns true when the canvas was changed. */
function sharpenCanvas(cv, { gamma = 1.55, amount = 0.5, r = 1 } = {}) {
  const W = cv.width, H = cv.height; if (W < 8 || H < 8) return false;
  const n = W * H, ctx = cv.getContext('2d'), im = ctx.getImageData(0, 0, W, H), px = im.data, usm = amount > 0 && n <= (r >= 2 ? MAX_PX * 1.05 : 3.5e6);
  const Y = new Uint8ClampedArray(n), hist = new Uint32Array(256);
  for (let i = 0, j = 0; i < n; i++, j += 4) { const y = (px[j] * 77 + px[j + 1] * 150 + px[j + 2] * 29) >> 8; Y[i] = y; hist[y]++; }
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
  const put = (j, y, y2) => { const dd = y2 - y; if (dd) { px[j] += dd; px[j + 1] += dd; px[j + 2] += dd; } };   // Uint8Clamped: clips at 0 and 255
  if (!usm) {
    for (let i = 0, j = 0; i < n; i++, j += 4) put(j, Y[i], lut[Y[i]]);
  } else if (r < 2) {
    // light unsharp mask on brightness (3×3 blur)
    for (let yy = 0, j = 0; yy < H; yy++) {
      const row = yy * W, up = (yy ? yy - 1 : 0) * W, dn = (yy < H - 1 ? yy + 1 : yy) * W;
      for (let x = 0; x < W; x++, j += 4) {
        const l = x ? x - 1 : 0, rr = x < W - 1 ? x + 1 : x, c = Y[row + x];
        const blur = (Y[up + l] + Y[up + rr] + Y[dn + l] + Y[dn + rr] + 2 * (Y[up + x] + Y[dn + x] + Y[row + l] + Y[row + rr]) + 4 * c) >> 4;
        put(j, c, lut[Math.max(0, Math.min(255, c + (c - blur) * amount)) | 0]);
      }
    }
  } else {
    const B = boxBlur2(Y, W, H, Math.min(r, 12));
    for (let i = 0, j = 0; i < n; i++, j += 4) { const c = Y[i]; put(j, c, lut[Math.max(0, Math.min(255, c + (c - B[i]) * amount)) | 0]); }
  }
  ctx.putImageData(im, 0, 0);
  return true;
}
/* two box-blur passes (radius r) in both directions over a brightness plane, in byte buffers;
   each pass blurs rows and writes them transposed, so every pass reads memory in order */
function boxBlur2(src, W, H, r) {
  const d = 2 * r + 1, a = new Uint8ClampedArray(src), t = new Uint8ClampedArray(W * H);
  const pass = (inp, out, w, h) => {
    for (let y = 0; y < h; y++) {
      const o = y * w; let s = inp[o] * (r + 1); for (let x = 1; x <= r; x++) s += inp[o + Math.min(w - 1, x)];
      for (let x = 0; x < w; x++) { out[x * h + y] = s / d; s += inp[o + (x + r + 1 < w ? x + r + 1 : w - 1)] - inp[o + (x - r > 0 ? x - r : 0)]; }
    }
  };
  for (let k = 0; k < 2; k++) { pass(a, t, W, H); pass(t, a, H, W); }
  return a;
}

/* After a page or thumbnail render: sharpen it if the option is on and the page is a scan */
async function sharpenIfScan(p, cv) {
  if (!SCAN.on || !(await pageIsScan(p))) return false;
  try { const f = enlargeOf(p, cv); return sharpenCanvas(cv, f >= 1.4 ? { amount: 0.8, r: Math.max(2, Math.round(f * 0.6)) } : {}); }
  catch (e) { console.warn(e); return false; }
}
/* canvas pixels per picture pixel for this render (> 1: the picture is shown larger than it is) */
function enlargeOf(p, cv) {
  const v = p.proxy.view, page = Math.abs((v[2] - v[0]) * (v[3] - v[1])) || 1;
  return p.ptpx > 0 ? Math.sqrt(p.ptpx * cv.width * cv.height / page) : 0;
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
