/* ---------- printing: pages are drawn as images (with the marks), then the system print window picks the printer ---------- */
const PR = { urls: [], busy: false };
function printCleanup() {
  document.body.classList.remove('printing');
  const r = $('#printroot'); if (r) r.textContent = '';
  PR.urls.forEach(u => URL.revokeObjectURL(u)); PR.urls = [];
}
addEventListener('afterprint', () => setTimeout(printCleanup, 300));

function markRect(t, p, vp, R, k, unit) {
  const [x1, y1, x2, y2] = vp.convertToViewportRectangle(R);
  const l = Math.min(x1, x2), r = Math.max(x1, x2), tp = Math.min(y1, y2), bt = Math.max(y1, y2), h = bt - tp, w = r - l;
  if (k === 'hl') return [l, tp, w, h];
  const vertical = h > w * 2.5 && (t.rot + p.proxy.rotate) % 180 !== 0, th = Math.max(1.5 * unit, (vertical ? w : h) * 0.09);
  if (vertical) return k === 'ul' ? [l, tp, th, h] : [l + w / 2 - th / 2, tp, th, h];
  return k === 'ul' ? [l, bt - th, w, th] : [l, tp + h / 2 - th / 2, w, th];
}
async function printImage(Q, t, i, dpi, withHl) {
  const p = t.pages[i], v1 = Q.vpOf(t, i, 1);
  let s = dpi / 72; const px = v1.width * v1.height * s * s; if (px > 16e6) s *= Math.sqrt(16e6 / px);
  const vp = Q.vpOf(t, i, s);
  let cv = document.createElement('canvas'); cv.width = Math.round(vp.width); cv.height = Math.round(vp.height);
  const ctx = cv.getContext('2d', { alpha: false }); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height);
  await p.proxy.render({ canvasContext: hiq(ctx), viewport: vp, intent: 'print' }).promise;
  if (withHl) {
    const list = t.hls.filter(h => h.page === i);
    if (list.length) {
      ctx.save(); ctx.globalCompositeOperation = 'multiply';
      for (const h of list) { ctx.fillStyle = rgbCss(h.rgb); for (const R of h.rects) { const [l, tp, w, hh] = markRect(t, p, vp, R, h.k || 'hl', s * 0.75); ctx.fillRect(l, tp, w, hh); } }
      ctx.restore();
    }
  }
  if (cv.width > cv.height * 1.05) {                       // landscape page (drawings): turn it to fit portrait paper
    const r = document.createElement('canvas'); r.width = cv.height; r.height = cv.width;
    const c2 = r.getContext('2d', { alpha: false }); c2.translate(0, r.height); c2.rotate(-Math.PI / 2); c2.drawImage(cv, 0, 0);
    cv.width = 0; cv = r;
  }
  const blob = await new Promise(res => cv.toBlob(res, 'image/jpeg', 0.92)); cv.width = 0;
  const url = URL.createObjectURL(blob); PR.urls.push(url); return url;
}
function printListHtml(jobs) {
  const rows = [];
  for (const { t } of jobs) for (const h of [...t.hls].sort((a, b) => a.page - b.page || (b.rects[0]?.[3] ?? 0) - (a.rects[0]?.[3] ?? 0)))
    rows.push(`<tr><td>${esc(t.name)}</td><td>${h.page + 1}</td><td>${h.area ? '영역' : KIND_NAME[h.k || 'hl']}</td><td>${esc(h.label || '')}</td><td>${esc((h.text || '').slice(0, 400))}</td><td>${esc(h.note || '')}</td></tr>`);
  return `<section class="pp-list"><h1>표시 목록</h1><p>${new Date().toLocaleString('ko-KR')} · ${jobs.map(j => esc(j.t.name)).join(', ')}</p>`
    + (rows.length ? `<table><thead><tr><th>문서</th><th>쪽</th><th>종류</th><th>라벨</th><th>표시한 글</th><th>메모</th></tr></thead><tbody>${rows.join('')}</tbody></table>` : '<p>표시가 없습니다.</p>') + '</section>';
}

async function printDialog(P) {
  if (PR.busy) return;
  const docs = []; for (const Q of panes) for (const t of Q.tabs) if (t.doc) docs.push({ Q, t });
  if (!docs.length) { toast('인쇄할 문서를 먼저 여세요'); return; }
  const cur = P?.t?.doc ? P.t : docs[0].t, sel = cur.thumbSel?.size ? rangeStr(cur.thumbSel) : '';
  const v = await dialog({
    title: '인쇄', wide: true,
    html: `<p class="pr-note">다음에 뜨는 인쇄 창에서 프린터를 고르세요. 이 PC에 연결된 프린터와 네트워크 프린터가 모두 나옵니다. 매수·양면·용지도 거기서 정합니다.</p>
      <div class="pr-sec"><b>인쇄할 문서</b><div class="mlist">${docs.map(({ Q, t }, k) => `<div class="mrow"><label class="chk"><input type="checkbox" id="pr-d${k}"${t === cur ? ' checked' : ''}> <span>${esc(t.name)}</span></label><span class="ms">창 ${Q.i + 1} · ${t.pages.length}쪽${t.hls.length ? ` · 표시 ${t.hls.length}` : ''}</span></div>`).join('')}</div></div>
      <div class="pr-sec pr-range"><b>쪽</b>
        <label class="chk"><input type="radio" name="pr-r" value="all"${sel ? '' : ' checked'}> 전체</label>
        <label class="chk"><input type="radio" name="pr-r" value="cur"> 지금 보는 쪽</label>
        <label class="chk"><input type="radio" name="pr-r" value="sel"${sel ? ' checked' : ''}> 지정</label><input id="pr-rng" value="${esc(sel)}" placeholder="예: 1-3, 7, 10-" autocomplete="off">
        <span class="pr-hint">문서를 여러 개 고르면 각 문서에 같은 쪽 범위를 씁니다.</span></div>
      <div class="pr-sec"><label class="chk"><input type="checkbox" id="pr-hl" checked> 하이라이트·밑줄·취소선 함께 인쇄</label>
        <label class="chk"><input type="checkbox" id="pr-list"> 표시 목록(쪽·라벨·표시한 글·메모)을 끝에 붙이기</label></div>
      <div class="pr-sec"><b>선명도</b><select id="pr-q"><option value="150">빠르게 (150dpi)</option><option value="200" selected>보통 (200dpi)</option><option value="300">선명하게 (300dpi, 느림)</option></select></div>`,
    buttons: [{ label: '취소', value: null }, { label: '다음: 프린터 고르기', value: true, primary: true }],
    onOpen: d => { const rng = $('#pr-rng', d); rng.addEventListener('focus', () => { $('input[name=pr-r][value=sel]', d).checked = true; }); }
  });
  if (!v) return;
  const f = dialog.form, picked = docs.filter((_, k) => f['pr-d' + k]);
  if (!picked.length) { toast('인쇄할 문서를 고르세요'); return; }
  const jobs = [];
  for (const { Q, t } of picked) {
    const n = t.pages.length, idx = f['pr-r'] === 'cur' ? [t.cur] : f['pr-r'] === 'sel' ? parseRange(f['pr-rng'], n) : [...Array(n).keys()];
    if (idx.length) jobs.push({ Q, t, idx });
  }
  const total = jobs.reduce((a, j) => a + j.idx.length, 0);
  if (!total) { toast('쪽 범위를 확인해 주세요'); return; }
  if (total > 200 && !(await dialog({ title: '인쇄 준비', html: `<p>${total}쪽을 그림으로 준비합니다. 시간이 꽤 걸리고 메모리를 많이 씁니다. 계속할까요?</p>`, buttons: [{ label: '취소', value: null }, { label: '계속', value: true, primary: true }] }))) return;
  await runPrint(P || jobs[0].Q, jobs, { dpi: +f['pr-q'] || 200, withHl: f['pr-hl'] !== false, list: !!f['pr-list'] });
}

async function runPrint(P, jobs, { dpi = 200, withHl = true, list = false } = {}) {
  PR.busy = true; printCleanup();
  let stop = false; const total = jobs.reduce((a, j) => a + j.idx.length, 0);
  const root = $('#printroot');
  try {
    let n = 0;
    for (const j of jobs) {
      for (const i of j.idx) {
        if (stop) return;
        P.showLoad(`인쇄 준비 중… ${++n} / ${total}쪽`, () => { stop = true; });
        const url = await printImage(j.Q, j.t, i, dpi, withHl);
        if (stop) return;
        root.insertAdjacentHTML('beforeend', `<div class="pp"><img src="${url}" alt=""></div>`);
      }
    }
    if (list) { for (const j of jobs) await j.Q.fillTexts(j.t); root.insertAdjacentHTML('beforeend', printListHtml(jobs)); }
    P.showLoad('인쇄 창 여는 중…');
    await Promise.all($$('img', root).map(im => im.decode().catch(() => { })));
    P.hideLoad();
    document.body.classList.add('printing');
    if (NATIVE?.print) {
      const r = await NATIVE.print();
      if (r?.ok) toast(`${total}쪽을 프린터로 보냈습니다`); else if (r?.why && !/cancel/i.test(r.why)) toast('인쇄하지 못했습니다: ' + r.why, 4500);
      printCleanup();
    } else window.print();                                  // browser: the print window lists every printer the PC knows
  } catch (e) { printCleanup(); toast('인쇄를 준비하지 못했습니다: ' + (e?.message || e), 4500); }
  finally { PR.busy = false; P.hideLoad(); if (stop) { printCleanup(); toast('인쇄를 취소했습니다'); } }
}
