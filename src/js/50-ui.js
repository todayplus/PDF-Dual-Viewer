/* ---------- popovers ---------- */
function place(pop, x, y) {
  const w = pop.offsetWidth, h = pop.offsetHeight; let T = y;
  if (T + h > innerHeight - 8) T = y - h - 44;
  pop.style.left = clamp(x - w / 2, 8, innerWidth - w - 8) + 'px'; pop.style.top = clamp(T, 8, innerHeight - h - 8) + 'px';
}
function markKinds(pop, k) { $$('[data-k]', pop).forEach(b => b.setAttribute('aria-pressed', b.dataset.k === k)); }
function showSelPop(P) {
  const sel = getSelection(); if (!sel.rangeCount) return;
  const rs = sel.getRangeAt(0).getClientRects(), last = rs[rs.length - 1]; if (!last) return;
  const pop = $('#selpop'); S.selPane = P; $('#hlpop').hidden = true; pop.hidden = false;
  $('[data-a=find]', pop).hidden = !P.others.some(q => q.doc);
  markKinds(pop, S.kind);
  place(pop, last.right, last.bottom + 10);
}
function showHlPop(P, h, ev) {
  hidePops();
  S.hlCur = { P, h }; selId = h.id; P.drawHls(P.t, h.page); P.renderList();
  const pop = $('#hlpop');
  $('.memo', pop).value = h.note || ''; $('.lbl', pop).value = h.label || '';
  $$('.sw', pop).forEach((b, k) => b.classList.toggle('on', colorName(h.rgb) === COLORS[k].name));
  markKinds(pop, h.k || 'hl');
  $('.ptxt', pop).textContent = h.text || (h.area ? '영역 표시' : '');
  pop.hidden = false; place(pop, ev.clientX, ev.clientY + 16);
}
function hidePops() {
  $('#selpop').hidden = true;
  if (!$('#hlpop').hidden) {
    $('#hlpop').hidden = true; const c = S.hlCur; S.hlCur = null;
    if (c && selId === c.h.id) { selId = null; if (c.P.t) { c.P.drawHls(c.P.t, c.h.page); c.P.renderList(); } }
  }
}
function closeMenus() { panes.forEach(p => { p.closeMenu(); p.mmenu.hidden = true; }); togglePatMenu(false); hideCardMenu(); }
/* ---------- 특허 업무 모드: 특허 도구를 위쪽 띠에 펼치고 특허 용어로 표시 (끄면 '특허 도구' 메뉴 안으로) ---------- */
const PM_ATTR = { t: 'title', a: 'aria-label', ph: 'placeholder' };
function applyPMode(root = document) {
  const w = S.pmode ? 'Pat' : 'Gen';
  for (const [k, attr] of Object.entries(PM_ATTR)) for (const el of root.querySelectorAll(`[data-${k}-gen]`)) el.setAttribute(attr, el.dataset[k + w]);
  if (root === document) { document.body.classList.toggle('pmode', S.pmode); const c = $('#pm-on'); if (c) c.checked = S.pmode; }
}
function setPMode(on) {
  S.pmode = !!on; LS.set('pmode', S.pmode); togglePatMenu(false); applyPMode();
  toast(S.pmode ? '특허 업무 모드를 켰습니다 — 용어·대비표 버튼이 위쪽 띠에 나옵니다' : '특허 업무 모드를 껐습니다 — 특허 기능은 위쪽 띠의 "특허 도구" 메뉴에 있습니다', 3500);
}
function placePatMenu() {   // under the button; follows it while the top bar scrolls sideways (phones)
  const m = $('#patmenu'), r = $('#b-patent').getBoundingClientRect();
  if (r.right < 0 || r.left > innerWidth) { togglePatMenu(false); return; }
  m.style.left = Math.max(8, Math.min(r.left, innerWidth - m.offsetWidth - 8)) + 'px'; m.style.top = Math.round(r.bottom + 4) + 'px';
}
function togglePatMenu(open) {
  const m = $('#patmenu'), b = $('#b-patent'); if (!m || !b) return;
  open ??= m.hidden;
  if (open) { m.hidden = false; placePatMenu(); } else m.hidden = true;
  b.setAttribute('aria-expanded', String(!!open));
}

/* ---------- global UI ---------- */
function setActive(i) {
  if (effLayout() === 'f' && i > 0 && panes[i] && panes[i] !== S.fpane) showRight(panes[i]);
  if (S.active === i && panes[i]?.el.classList.contains('active')) return;
  S.active = clamp(i, 0, panes.length - 1); panes.forEach(p => p.el.classList.toggle('active', p.i === S.active));
  $$('#pswitch [data-ps]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.ps === S.active));
  updTitle();
}
function updTitle() {
  const P = panes[S.active]; if (!P) return;
  const dirty = panes.some(p => p.tabs.some(t => t.dirty));
  document.title = (dirty ? '● ' : '') + (P.t?.doc ? P.t.name + ' — ' : '') + 'PDF 듀얼뷰어';
  NATIVE?.setDirty?.(dirty);
  updUndoUI();
}
/* 되돌리기·다시 단추: they act on the active window's open document, like Ctrl Z / Ctrl Y */
function updUndoUI() {
  const u = $('#b-undo'), r = $('#b-redo'); if (!u) return;
  const t = panes[S.active]?.t, top = a => a?.length ? a[a.length - 1].l : '';
  u.disabled = !t?.undoS.length; r.disabled = !t?.redoS.length;
  u.title = `되돌리기 (Ctrl Z)${top(t?.undoS) ? ' — ' + top(t.undoS) : ''}`; r.title = `다시 실행 (Ctrl Y)${top(t?.redoS) ? ' — ' + top(t.redoS) : ''}`;
}
/* ---------- panes: count, layout, dividers ---------- */
const gridCols = N => N <= 2 ? N : N <= 4 ? 2 : N <= 6 ? 3 : N <= 8 ? 4 : 5;
function sizes() { const N = panes.length; if (!Array.isArray(S.sizes) || S.sizes.length !== N || S.sizes.some(v => !(v > 0))) S.sizes = Array(N).fill(1); return S.sizes; }
function effLayout() { const N = panes.length; if (N === 1) return '1'; if (innerWidth < 720 && S.layout !== '1') return N > 2 ? '1' : 'v'; return S.layout; }
function applyLayout() {
  const m = $('#panes'), N = panes.length, lay = effLayout(), sz = sizes();
  m.className = 'panes lay-' + lay;
  const key = lay + N; let restore = null;
  if (m._key !== key) {
    m._key = key;
    $$('.split', m).forEach(x => x.remove());
    restore = orderDom(m);
    if (lay === 'h' || lay === 'v') panes.forEach((P, k) => { if (k < N - 1) P.el.after(makeSplit(k)); });
    if (lay === 'f') panes[0].el.after(makeFSplit());
  }
  const tr = sz.map(v => `minmax(0,${v.toFixed(3)}fr)`).join(' 6px ');
  panes.forEach(P => { P.el.style.gridColumn = ''; P.el.classList.remove('fhide'); });
  const fs = $('#fstrip'); fs.hidden = lay !== 'f' || N < 2; $('#fsrz').hidden = fs.hidden;
  if (lay === 'h') { m.style.gridTemplateColumns = tr; m.style.gridTemplateRows = 'minmax(0,1fr)'; }
  else if (lay === 'v') { m.style.gridTemplateRows = tr; m.style.gridTemplateColumns = 'minmax(0,1fr)'; }
  else if (lay === 'g') {
    const c = gridCols(N), r = Math.ceil(N / c), rem = N % c;
    m.style.gridTemplateColumns = `repeat(${c},minmax(0,1fr))`; m.style.gridTemplateRows = `repeat(${r},minmax(0,1fr))`;
    if (rem) panes[N - 1].el.style.gridColumn = `span ${c - rem + 1}`;
  } else if (lay === 'f') {
    const F = focusPane(), z = fsizes();
    m.style.gridTemplateColumns = `minmax(0,${z[0].toFixed(3)}fr) 6px minmax(0,${z[1].toFixed(3)}fr)` + (fs.hidden ? '' : ' var(--stripw,148px)'); m.style.gridTemplateRows = 'minmax(0,1fr)';
    panes.forEach(P => P.el.classList.toggle('fhide', P !== panes[0] && P !== F));
    panes[0].el.style.gridColumn = '1'; F.el.style.gridColumn = '3'; const sp = $('.split', m); if (sp) sp.style.gridColumn = '2'; fs.style.gridColumn = '4'; $('#fsrz').style.gridColumn = '4';
    renderStrip();
  } else { m.style.gridTemplateColumns = 'minmax(0,1fr)'; m.style.gridTemplateRows = 'minmax(0,1fr)'; }
  $$('[data-lay]').forEach(b => b.setAttribute('aria-pressed', b.dataset.lay === S.layout));
  $('#pcount .pcn').textContent = `${N}창`;
  $('#pcount [data-pc="-"]').disabled = N <= 1; $('#pcount [data-pc="+"]').disabled = N >= MAXP;
  const sw = $('#pswitch'); sw.hidden = lay !== '1' || N < 2;
  sw.innerHTML = panes.map(P => `<button data-ps="${P.i}" aria-pressed="${P.i === S.active}" title="창 ${P.i + 1}${P.t?.doc ? ' · ' + esc(P.t.name) : ''}">${P.i + 1}</button>`).join('');
  restore?.();
}
/* put pane elements in array order; returns a function that puts scroll positions back once the grid is rebuilt */
function orderDom(m) {
  const keep = panes.flatMap(P => [P.view, P.thumbBox, P.hlsEl, P.tocEl, P.tabbar].map(el => [el, el.scrollTop, el.scrollLeft]));
  for (const P of panes) { try { if (m.moveBefore && P.el.isConnected) m.moveBefore(P.el, null); else m.append(P.el); } catch { m.append(P.el); } }
  return () => { for (const [el, t, l] of keep) { if (el.scrollTop !== t) el.scrollTop = t; if (el.scrollLeft !== l) el.scrollLeft = l; } };
}
function movePane(P, to, quiet = false) {
  const from = panes.indexOf(P); to = clamp(to, 0, panes.length - 1);
  if (from < 0 || from === to) return false;
  const act = panes[S.active], sz = sizes(), oldMain = panes[0];
  panes.splice(from, 1); panes.splice(to, 0, P); sz.splice(to, 0, ...sz.splice(from, 1));
  panes.forEach((q, k) => { q.setIndex(k); LS.set('side' + k, q.sideOn); });
  if (S.fpane === panes[0] && oldMain !== panes[0]) S.fpane = oldMain;          // main and right pane trade places
  if (S.fpane) LS.set('fpane', S.fpane.i);
  LS.set('sizes', S.sizes);
  $('#panes')._key = null; applyLayout(); resetSyncBase();
  S.active = -1; setActive(act ? act.i : to);
  if (S.cmp) updCmpBar();
  if (!$('#termpanel').hidden) renderTermPanel();
  if (!quiet) toast(`창 순서를 바꿨습니다 (${panes.map(q => q.t?.doc ? q.t.name.replace(/\.pdf$/i, '') : '빈 창').join(' · ')})`, 2600);
  return true;
}

/* ---------- drag to reorder panes (by their header) and tabs ---------- */
const DRAG = { eat: false, on: false };
const paneOf = el => panes.find(P => P.el.contains(el));
function dragSource(e) {
  if (e.button !== 0 || e.ctrlKey || e.shiftKey || e.metaKey || e.altKey) return null;
  const el = e.target;
  const tb = el.closest?.('.tb1');
  if (tb && !el.closest('.tx')) { const P = paneOf(tb), t = P?.tabs.find(x => x.id === tb.dataset.tab); return t ? { type: 'tab', P, t, el: tb } : null; }
  if (panes.length < 2) return null;
  const ps = el.closest?.('#pswitch [data-ps], #fstrip .fs-c[data-ps]');
  if (ps) return { type: 'pane', P: panes[+ps.dataset.ps], el: ps };
  const pb = el.closest?.('.pbar');
  if (pb && (el === pb || el.closest('.pno,.fbtn,.grow,.dirty'))) { const P = paneOf(pb); return P ? { type: 'pane', P, el: el.closest('.pno,.fbtn') || pb } : null; }
  return null;
}
function insAt(els, x) { let k = 0; for (const b of els) { const r = b.getBoundingClientRect(); if (x > r.left + r.width / 2) k++; } return k; }
function insAtY(els, y) { let k = 0; for (const b of els) { const r = b.getBoundingClientRect(); if (y > r.top + r.height / 2) k++; } return k; }
function markBetweenY(els, k) {
  const a = els[k]?.getBoundingClientRect(), b = els[k - 1]?.getBoundingClientRect(), r = a || b;
  const y = a && b ? (b.bottom + a.top) / 2 : a ? a.top - 4 : b.bottom + 4;
  markAt({ left: r.left, y, width: r.width }, true);
}
function markAt(r, vert) {
  const mk = $('#dmark'); mk.hidden = false;
  Object.assign(mk.style, vert ? { left: r.left + 'px', top: clamp(r.y - 2, 0, innerHeight - 4) + 'px', width: r.width + 'px', height: '4px' } : { left: clamp(r.x - 2, 0, innerWidth - 4) + 'px', top: r.top + 'px', width: '4px', height: r.height + 'px' });
}
function markBetween(els, k) {
  const a = els[k]?.getBoundingClientRect(), b = els[k - 1]?.getBoundingClientRect();
  const x = a && b ? (a.left + b.right) / 2 : a ? a.left - 1 : b.right + 1, r = a || b;
  markAt({ x, top: r.top, height: r.height }, false);
}
function dragTarget(src, x, y) {
  $$('.dtgt').forEach(e => { e.classList.remove('dtgt'); delete e.dataset.drop; });
  $('#dmark').hidden = true;
  const el = document.elementFromPoint(x, y); if (!el) return null;
  const sw = el.closest('#pswitch, #fstrip');
  if (sw) {
    const bs = $$('[data-ps]', sw);
    if (src.type === 'pane' && sw.id === 'fstrip') {               // cards stand for panes 2…N, top to bottom
      const k = insAtY(bs, y), kk = k + 1, to = kk > src.P.i ? kk - 1 : kk;
      if (to === src.P.i) return null; markBetweenY(bs, k); return { kind: 'pane', to };
    }
    if (src.type === 'pane') { const k = insAt(bs, x), to = k > src.P.i ? k - 1 : k; if (to === src.P.i) return null; markBetween(bs, k); return { kind: 'pane', to }; }
    const b = el.closest('[data-ps]'), P = b && panes[+b.dataset.ps];
    if (P && P !== src.P) { b.classList.add('dtgt'); return { kind: 'tab', P }; }
    return null;
  }
  const sp = el.closest('.split');
  if (sp && src.type === 'pane' && sp.dataset.k != null) { const k = +sp.dataset.k + 1, to = k > src.P.i ? k - 1 : k; if (to === src.P.i) return null; const r = sp.getBoundingClientRect(), vert = effLayout() === 'v'; markAt(vert ? { left: r.left, y: r.top + r.height / 2, width: r.width } : { x: r.left + r.width / 2, top: r.top, height: r.height }, vert); return { kind: 'pane', to }; }
  const P = paneOf(el); if (!P) return null;
  if (src.type === 'tab') {
    const tb = el.closest('.tabbar');
    if (tb && !tb.hidden) {
      const bs = $$('.tb1', tb), k = insAt(bs, x);
      if (P === src.P) { const i = P.tabs.indexOf(src.t); if (k === i || k === i + 1) return null; }
      markBetween(bs, k); return { kind: 'tab', P, idx: k };
    }
    if (P === src.P) return null;
    P.el.classList.add('dtgt'); P.el.dataset.drop = `창 ${P.i + 1}(으)로 이 문서 옮기기`;
    return { kind: 'tab', P };
  }
  if (P === src.P) return null;
  const r = P.el.getBoundingClientRect(), vert = effLayout() === 'v';
  const after = vert ? y > r.top + r.height / 2 : x > r.left + r.width / 2;
  const k = P.i + (after ? 1 : 0), to = k > src.P.i ? k - 1 : k;
  if (to === src.P.i) return null;
  if (vert) markAt({ left: r.left, y: after ? r.bottom + 1 : r.top - 1, width: r.width }, true);
  else markAt({ x: after ? r.right + 1 : r.left - 1, top: r.top, height: r.height }, false);
  return { kind: 'pane', to };
}
function dragDrop(src, tg) {
  if (tg.kind === 'pane') { movePane(src.P, tg.to); return; }
  if (tg.P.moveTabTo(src.t, tg.idx ?? tg.P.tabs.length)) setActive(tg.P.i);
}
const outside = ev => ev.clientX < -4 || ev.clientY < -4 || ev.clientX > innerWidth + 4 || ev.clientY > innerHeight + 4;   // released outside the app window
function onDragDown(e) {
  if (DRAG.on) return;
  const src = dragSource(e); if (!src) return;
  const id = e.pointerId, x0 = e.clientX, y0 = e.clientY;
  let on = false, stop = false, tg = null, ghost = null, lx = 0, ly = 0, raf = 0;
  const edgeScroll = () => {               // keep scrolling the card strip while the pointer rests near its top or bottom
    raf = 0; if (!on || stop) return;
    const sw = $('#fstrip'), r = sw && !sw.hidden && sw.getBoundingClientRect();
    if (r && lx >= r.left && lx <= r.right) { const d = ly < r.top + 48 ? -12 : ly > r.bottom - 48 ? 12 : 0; if (d) { const t0 = sw.scrollTop; sw.scrollTop += d; if (sw.scrollTop !== t0) tg = dragTarget(src, lx, ly); } }
    raf = requestAnimationFrame(edgeScroll);
  };
  const finish = () => {
    removeEventListener('pointermove', move, true); removeEventListener('pointerup', up, true); removeEventListener('pointercancel', up, true); removeEventListener('keydown', key, true);
    if (!on) return;
    DRAG.on = false; ghost?.remove(); $('#dmark').hidden = true; if (raf) cancelAnimationFrame(raf); raf = 0;
    $$('.dtgt').forEach(e => { e.classList.remove('dtgt'); delete e.dataset.drop; }); $$('.dsrc').forEach(e => e.classList.remove('dsrc'));
    document.documentElement.classList.remove('dragging', 'tearing');
  };
  const move = ev => {
    if (ev.pointerId !== id || stop) return;
    if (!on) {
      if (Math.hypot(ev.clientX - x0, ev.clientY - y0) < 6) return;
      on = DRAG.on = true; closeMenus(); hidePops(); getSelection()?.removeAllRanges();
      try { src.el.setPointerCapture(id); } catch { }           // keep getting the pointer outside the window (tear-off)
      ghost = document.createElement('div'); ghost.id = 'dghost';
      ghost.textContent = src.type === 'tab' ? src.t.name : `창 ${src.P.i + 1}` + (src.P.t?.doc ? ' · ' + src.P.t.name : '');
      document.body.append(ghost); document.documentElement.classList.add('dragging');
      (src.type === 'pane' ? src.P.el : src.el).classList.add('dsrc');
      if (src.type === 'pane') $$(`#pswitch [data-ps="${src.P.i}"], #fstrip [data-ps="${src.P.i}"]`).forEach(b => b.classList.add('dsrc'));
    }
    ev.preventDefault();
    lx = ev.clientX; ly = ev.clientY; if (!raf) raf = requestAnimationFrame(edgeScroll);
    ghost.style.transform = `translate(${ev.clientX + 14}px,${ev.clientY + 16}px)`;
    const out = outside(ev);
    document.documentElement.classList.toggle('tearing', out);
    if (out) { $$('.dtgt').forEach(e => e.classList.remove('dtgt')); $('#dmark').hidden = true; tg = null; }
    else tg = dragTarget(src, ev.clientX, ev.clientY);
  };
  const up = ev => {
    if (ev.pointerId !== id) return;
    const was = on && !stop; finish();
    if (on) { DRAG.eat = true; setTimeout(() => { DRAG.eat = false; }, 0); }
    if (was && ev.type === 'pointerup' && outside(ev) && matchMedia('(pointer: fine)').matches) { detachOut(src, ev.screenX, ev.screenY); return; }
    if (was && ev.type === 'pointerup' && tg) dragDrop(src, tg);
  };
  const key = ev => { if (on && ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); stop = true; tg = null; $('#dmark').hidden = true; $$('.dtgt').forEach(e => e.classList.remove('dtgt')); if (ghost) ghost.hidden = true; } };
  addEventListener('pointermove', move, true); addEventListener('pointerup', up, true); addEventListener('pointercancel', up, true); addEventListener('keydown', key, true);
}

/* ---------- PDFs dropped on the card strip: between cards = new pane at that place, on a card = tab in that pane ---------- */
function stripDropTarget(y) {
  const st = $('#fstrip'), cards = $$('.fs-c', st);
  $$('.fs-c.dtgt', st).forEach(c => c.classList.remove('dtgt')); $('#dmark').hidden = true;
  let tg = null;
  for (const [j, c] of cards.entries()) {
    const r = c.getBoundingClientRect(); if (y < r.top || y > r.bottom) continue;
    const f = (y - r.top) / r.height;
    tg = f > 0.25 && f < 0.75 ? { mode: 'tab', card: c } : { mode: 'new', k: f <= 0.25 ? j : j + 1 };
    break;
  }
  if (!tg) tg = { mode: 'new', k: insAtY(cards, y) };
  if (tg.mode === 'new' && panes.length >= MAXP) tg = { mode: 'tab', card: cards[clamp(tg.k - 1, 0, cards.length - 1)], full: true };
  if (tg.mode === 'tab') { tg.card.classList.add('dtgt'); return { mode: 'tab', P: panes[+tg.card.dataset.ps], full: !!tg.full }; }
  if (cards.length) markBetweenY(cards, tg.k);
  return { mode: 'new', at: tg.k + 1 };
}
function clearStripDrop() { const st = $('#fstrip'); st.classList.remove('fdrag'); $$('.fs-c.dtgt', st).forEach(c => c.classList.remove('dtgt')); $('#dmark').hidden = true; }
async function addToStrip(es, tg) {
  if (!es?.length) return;
  if (tg.mode === 'tab') {
    for (const en of es) await tg.P.open(en);
    showRight(tg.P); setActive(tg.P.i);
    toast(tg.full ? `창은 ${MAXP}개까지라서 ${tg.P.i + 1}번 창에 탭으로 열었습니다` : `${tg.P.i + 1}번 창에 열었습니다`, 3000);
    return;
  }
  let at = clamp(tg.at, 1, panes.length), first = null, made = 0; const rest = [];
  for (const en of es) {
    if (panes.length >= MAXP) { rest.push(en); continue; }
    const Q = addPane(true); movePane(Q, at, true); at = Q.i + 1; made++; first = first || Q;
    await Q.open(en);
  }
  const host = panes[Math.max(1, at - 1)] || panes[panes.length - 1];
  for (const en of rest) await host.open(en);
  if (first) { showRight(first); setActive(first.i); }
  toast(made ? `새 창 ${made}개로 추가했습니다${rest.length ? ` · 창이 가득 차서 ${rest.length}개는 ${host.i + 1}번 창에 탭으로 열었습니다` : ''}` : `창이 가득 차서 ${host.i + 1}번 창에 탭으로 열었습니다`, 3500);
}
function initStripDrop() {
  const st = $('#fstrip'), isFiles = e => [...(e.dataTransfer?.types || [])].includes('Files');
  st.addEventListener('dragover', e => { if (!isFiles(e)) return; e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; st.classList.add('fdrag'); stripDropTarget(e.clientY); });
  st.addEventListener('dragleave', e => { if (!st.contains(e.relatedTarget)) clearStripDrop(); });
  st.addEventListener('drop', async e => {
    if (!isFiles(e)) return; e.preventDefault();
    const tg = stripDropTarget(e.clientY); clearStripDrop();
    addToStrip(await dropEntries(e), tg);
  });
  st.addEventListener('click', async e => { if (e.target.closest('button.fs-add')) addToStrip(await pickEntries(), { mode: 'new', at: panes.length }); });
}

/* ---------- 'f' layout: pane 1 fixed on the left, one other pane on the right, the rest as cards in a strip ---------- */
const FS = { img: new WeakMap(), t: 0 };
function fsizes() { if (!Array.isArray(S.fsz) || S.fsz.length !== 2 || S.fsz.some(v => !(v > 0))) S.fsz = [1, 1]; return S.fsz; }
function focusPane() {
  if (!panes.includes(S.fpane) || S.fpane === panes[0]) S.fpane = panes[clamp(LS.get('fpane', 1), 1, panes.length - 1)] || panes[1] || panes[0];
  return S.fpane;
}
function showRight(P) {
  if (!P || P === panes[0] || P === S.fpane || !panes.includes(P)) return;
  S.fpane = P; LS.set('fpane', P.i); applyLayout();
  if (S.sync && P.doc && panes[0].doc) requestAnimationFrame(() => P.follow(panes[0]));
}
/* ---------- right-click (long-press on phones) menu on a card of the right list: close it like a tab ---------- */
function cardMenu(P, x, y) {
  const m = $('#cardmenu'), list = panes.slice(1), ts = P.tabs.filter(t => t.doc), t = P.t?.doc ? P.t : null, last = S.closed[0];
  const others = list.filter(q => q !== P);
  const it = (a, b, s = '') => `<button data-cm="${a}" role="menuitem"><span><b>${b}</b>${s ? `<small>${s}</small>` : ''}</span></button>`;
  m.innerHTML = `<p class="pm-h">창 ${P.i + 1} · ${t ? esc(t.name) : '빈 창'}</p>`
    + (t ? it('doc', ts.length > 1 ? '이 탭 닫기' : '이 문서 닫기', ts.length > 1 ? `이 창의 다른 탭 ${ts.length - 1}개는 남습니다` : list.length > 1 ? '카드도 함께 없어집니다' : '마지막 카드는 빈 창으로 남깁니다')
      : it('pane', '빈 창 닫기', '카드를 없앱니다'))
    + (ts.length > 1 ? it('pane', `이 창 닫기 (탭 ${ts.length}개 모두)`) : '')
    + (others.length ? it('others', '다른 카드 모두 닫기', `이 카드만 남기고 ${others.length}개를 닫습니다`) : '')
    + (t && matchMedia('(pointer: fine)').matches ? '<hr>' + it('detach', '새 창으로 꺼내기', '카드를 앱 밖으로 끌어 놓아도 됩니다') : '')
    + (last ? '<hr>' + it('undo', '닫은 문서 다시 열기', esc(last.name)) : '');
  m._P = P; m.hidden = false;
  m.style.left = Math.max(8, Math.min(x, innerWidth - m.offsetWidth - 8)) + 'px';
  m.style.top = Math.max(8, Math.min(y, innerHeight - m.offsetHeight - 8)) + 'px';
  m.querySelector('button')?.focus({ preventScroll: true });
}
function hideCardMenu() { const m = $('#cardmenu'); if (m && !m.hidden) { m.hidden = true; m._P = null; } }
async function closeCard(P, what) {
  if (!panes.includes(P) || P === panes[0]) return;
  const F = S.fpane, A = panes[S.active];
  // an emptied card goes away; the last one stays as an empty window that takes the next document
  const drop = async Q => {
    if (!panes.includes(Q) || Q === panes[0] || Q.tabs.some(t => t.doc) || (panes.length <= 2 && what !== 'pane')) return;
    await removePane(Q);
    S.closed.forEach(r => { if (r.pane === Q) r.pi = MAXP; });      // reopening brings the card back instead of a tab in another window
    saveClosed();
  };
  const back = () => {                                                // keep what was on the right, unless that card was closed
    if (panes.includes(F) && F !== S.fpane) showRight(F);
    if (panes.includes(A)) setActive(A.i);
  };
  if (what === 'undo') { if (S.closed[0]) await restoreClosed([S.closed[0]]); return; }
  if (what === 'doc') {
    const t = P.t, nm = t?.name; if (!t?.doc) return;
    if (!(await P.closeTab(t))) return;
    await drop(P); back();
    toast(`${nm}을(를) 닫았습니다 — 카드를 오른쪽 클릭하면 다시 열 수 있습니다`, 2800);
  } else if (what === 'pane') {
    const ts = P.tabs.filter(t => t.doc);
    if (ts.length && !(await closeTabs(ts, '탭'))) return;
    await drop(P); back();
  } else if (what === 'others') {
    const qs = panes.slice(1).filter(q => q !== P), ts = qs.flatMap(q => q.tabs.filter(t => t.doc));
    if (ts.length && !(await closeTabs(ts, '문서'))) return;
    for (const q of qs) await drop(q);
    showRight(P); setActive(A === panes[0] ? 0 : P.i);
  }
  renderStrip();
}
function stripChanged() { if (S.layout !== 'f' || $('#fstrip')?.hidden) return; clearTimeout(FS.t); FS.t = setTimeout(renderStrip, 250); }
function renderStrip() {
  const st = $('#fstrip'); if (!st || st.hidden) return;
  const F = S.fpane, list = panes.slice(1);
  st.innerHTML = `<div class="fs-h">다른 창 <b>${list.length}</b><span>누르면 오른쪽에 보기 · 끌어서 순서 바꾸기</span></div>` + list.map(P => {
    const t = P.t, ok = !!t?.doc, nt = P.tabs.filter(x => x.doc).length, ke = ok && t.entry?.kind;
    const kb = ke ? `<span class="fs-kind k-${ke}">${esc(KIND_LABEL[ke] || '')}</span>${t.entry.prev ? '<span class="fs-prev" title="서식을 단순화한 미리보기">미리보기</span>' : ''}` : '';
    return `<button class="fs-c${P === F ? ' on' : ''}" data-ps="${P.i}" title="창 ${P.i + 1}${ok ? ' · ' + esc(t.name) : ' (빈 창)'}${P === F ? ' — 지금 오른쪽에 보는 중' : ' — 누르면 오른쪽에 표시'} · 오른쪽 클릭: 닫기">`
      + `<span class="fs-top"><span class="xp-pno${P.i === S.active ? ' on' : ''}">${P.i + 1}</span>${kb}${P === F ? '<span class="fs-now">보는 중</span>' : ''}${nt > 1 ? `<span class="fs-tabs">탭 ${nt}</span>` : ''}</span>`
      + `<span class="fs-img" data-k="${P.i}">${ok ? '' : icon('file')}</span><span class="fs-nm">${ok ? esc(t.name.replace(/\.pdf$/i, '')) : '빈 창'}</span>`
      + (ok ? `<span class="fs-pg">${t.cur + 1} / ${t.pages.length}쪽${t.dirty ? '<i class="tdot" title="저장하지 않은 표시"></i>' : ''}</span>` : '') + '</button>';
  }).join('') + (panes.length < MAXP
    ? `<button class="fs-add" type="button" title="PDF·메일(eml)·그림·HTML·HLT를 끌어다 놓거나 눌러서 새 창으로 열기">${icon('plus')}<b>PDF 추가</b><span>끌어다 놓거나 눌러서 새 창으로</span></button>`
    : `<div class="fs-add full"><b>창 ${MAXP}개 (최대)</b><span>카드 위에 놓으면 그 창에 탭으로 열립니다</span></div>`);
  for (const P of list) if (P.t?.doc) stripImg(P, $(`.fs-img[data-k="${P.i}"]`, st));
}
async function stripImg(P, box) {
  const t = P.t, i = t.cur, W = Math.max(60, S.stripW - 24), key = `${i}|${t.rot}|${W}`;
  let c = FS.img.get(t);
  if (!c || c.key !== key) {
    const d = Math.min(2, window.devicePixelRatio || 1), v1 = P.vpOf(t, i, 1), vp = P.vpOf(t, i, W / v1.width);
    const cv = document.createElement('canvas'); cv.width = Math.round(vp.width * d); cv.height = Math.round(vp.height * d);
    c = { key, cv }; FS.img.set(t, c);
    c.p = t.pages[i].proxy.render({ canvasContext: hiq(cv.getContext('2d', { alpha: false })), viewport: vp, transform: [d, 0, 0, d, 0, 0] }).promise.catch(() => { });
  }
  await c.p;
  if (FS.img.get(t) !== c || !box.isConnected) return;
  const out = document.createElement('canvas'); out.width = c.cv.width; out.height = c.cv.height; out.getContext('2d').drawImage(c.cv, 0, 0); box.replaceChildren(out);
}
/* ---------- 미리보기 패널·카드 목록 폭 (끌어서 조절, 두 번 누르면 기본, 모든 창 공통·기억) ---------- */
function setSideW(w, done) {
  S.sideW = clamp(Math.round(w), 110, 320); const R = document.documentElement;
  R.style.setProperty('--sidew', S.sideW + 'px'); R.classList.toggle('side-narrow', S.sideW < 150);
  if (done) { LS.set('sidew', S.sideW); for (const P of panes) { for (const t of P.tabs) for (const p of t.pages || []) p.thumbDone = false; P.schedule?.(); } }
}
function setStripW(w, done) {
  S.stripW = clamp(Math.round(w), 110, 320); document.documentElement.style.setProperty('--stripw', S.stripW + 'px');
  if (done) { LS.set('stripw', S.stripW); renderStrip(); }
}
function dragWidth(el, get, set, dir, def) {   // dir +1: the edge is on the right (wider when dragged right), -1: on the left
  el.addEventListener('pointerdown', e => {
    if (e.button !== 0) return; e.preventDefault(); e.stopPropagation(); el.setPointerCapture(e.pointerId);
    const x0 = e.clientX, w0 = get(); document.documentElement.classList.add('rzing');
    el.onpointermove = ev => set(w0 + dir * (ev.clientX - x0));
    el.onpointerup = el.onpointercancel = () => { el.onpointermove = el.onpointerup = el.onpointercancel = null; document.documentElement.classList.remove('rzing'); set(get(), true); };
  });
  el.ondblclick = e => { e.stopPropagation(); set(def, true); };
  el.onkeydown = e => { const d = { ArrowLeft: -10, ArrowRight: 10 }[e.key]; if (d) { e.preventDefault(); set(get() + dir * d, true); } };
}
function sideResizer(el) { if (el) dragWidth(el, () => S.sideW, setSideW, 1, 172); }
function stripResizer(el) { if (el) dragWidth(el, () => S.stripW, setStripW, -1, 148); }
/* ---------- 손 도구: 스페이스바를 누르고 있는 동안 (짧게 누르면 예전처럼 다음 화면) ---------- */
function handKeys() {
  const R = document.documentElement, end = () => { HAND.space = false; R.classList.remove('hand-space'); };
  addEventListener('keydown', e => {
    if (e.code !== 'Space' || e.ctrlKey || e.metaKey || e.altKey || typing(e) || $('#dlg').open || e.target.closest?.('button,a,select,[role="button"],[role="separator"]')) return;
    e.preventDefault();
    if (!HAND.space) { HAND.space = true; HAND.used = false; HAND.t = Date.now(); HAND.shift = e.shiftKey; R.classList.add('hand-space'); }
  }, true);
  addEventListener('keyup', e => {
    if (e.code !== 'Space' || !HAND.space) return;
    const tap = !HAND.used && Date.now() - HAND.t < 350; end();
    const P = panes[S.active]; if (tap && P?.doc) P.view.scrollBy({ top: (HAND.shift ? -1 : 1) * P.view.clientHeight * 0.9, behavior: 'smooth' });
  }, true);
  addEventListener('blur', end);
}
function makeFSplit() {
  const sp = document.createElement('div'); sp.className = 'split'; sp.tabIndex = 0; sp.setAttribute('role', 'separator'); sp.title = '끌어서 두 창 폭 조절, 두 번 눌러 반반으로';
  const resize = d => { const z = fsizes(), a = z[0] + d, b = z[1] - d, min = 0.15 * (z[0] + z[1]); if (a < min || b < min) return; z[0] = a; z[1] = b; applyLayout(); };
  sp.addEventListener('pointerdown', e => {
    sp.setPointerCapture(e.pointerId);
    const z = fsizes(), A = panes[0].el.getBoundingClientRect(), B = focusPane().el.getBoundingClientRect(), frPx = (z[0] + z[1]) / Math.max(1, A.width + B.width);
    let last = e.clientX;
    sp.onpointermove = ev => { resize((ev.clientX - last) * frPx); last = ev.clientX; };
    sp.onpointerup = () => { sp.onpointermove = null; LS.set('fsz', S.fsz); };
  });
  sp.ondblclick = () => { S.fsz = [1, 1]; LS.set('fsz', S.fsz); applyLayout(); };
  sp.onkeydown = e => { const d = { ArrowLeft: -0.1, ArrowRight: 0.1 }[e.key]; if (d) { e.preventDefault(); resize(d); LS.set('fsz', S.fsz); } };
  return sp;
}

function makeSplit(k) {
  const sp = document.createElement('div'); sp.className = 'split'; sp.dataset.k = k; sp.tabIndex = 0; sp.setAttribute('role', 'separator'); sp.title = '끌어서 크기 조절, 두 번 눌러 모두 같게';
  const resize = (d) => { const sz = sizes(), a = sz[k] + d, b = sz[k + 1] - d, min = 0.12 * (sz[k] + sz[k + 1]); if (a < min || b < min) return; sz[k] = a; sz[k + 1] = b; applyLayout(); };
  sp.addEventListener('pointerdown', e => {
    sp.setPointerCapture(e.pointerId);
    const m = $('#panes'), r = m.getBoundingClientRect(), vert = m.classList.contains('lay-v'), N = panes.length;
    const frPx = sizes().reduce((a, b) => a + b, 0) / ((vert ? r.height : r.width) - 6 * (N - 1));
    let last = vert ? e.clientY : e.clientX;
    sp.onpointermove = ev => { const cur = vert ? ev.clientY : ev.clientX; resize((cur - last) * frPx); last = cur; };
    sp.onpointerup = () => { sp.onpointermove = null; LS.set('sizes', S.sizes); };
  });
  sp.ondblclick = () => { S.sizes = null; LS.set('sizes', null); applyLayout(); };
  sp.onkeydown = e => { const d = { ArrowLeft: -0.05, ArrowUp: -0.05, ArrowRight: 0.05, ArrowDown: 0.05 }[e.key]; if (d) { e.preventDefault(); resize(d * sizes().length); LS.set('sizes', S.sizes); } };
  return sp;
}
function addPane(quiet) {
  if (panes.length >= MAXP) { if (!quiet) toast(`창은 ${MAXP}개까지 열 수 있습니다`); return null; }
  const P = new Pane(panes.length); panes.push(P);
  S.n = panes.length; LS.set('npanes', S.n); S.sizes = null; updSidesBtn();
  if (S.layout === '1' && !quiet) S.layout = panes.length > 3 ? 'g' : 'h';
  applyLayout(); resetSyncBase();
  if (!quiet) { setActive(P.i); toast(`창 ${P.i + 1}을(를) 추가했습니다`); }
  return P;
}
async function removePane(P = panes[panes.length - 1]) {
  if (panes.length <= 1 || !P) return;
  const open = P.tabs.filter(t => t.doc), dirty = open.filter(t => t.dirty);
  if (open.length) {
    const v = await dialog({ title: `창 ${P.i + 1}을(를) 닫을까요?`, html: `<p>이 창에 열린 문서 ${open.length}개를 닫습니다.${dirty.length ? ` <b>PDF에 저장하지 않은 표시가 있는 문서 ${dirty.length}개</b>도 함께 닫힙니다(앱에 보관된 표시는 같은 파일을 다시 열면 복원됩니다).` : ''}</p>`, buttons: [{ label: '취소', value: null }, { label: '창 닫기', value: true, primary: true, danger: !!dirty.length }] });
    if (!v) return;
  }
  for (const t of [...P.tabs]) await P.closeTab(t, true);
  P.ro.disconnect(); P.el.remove();
  panes.splice(panes.indexOf(P), 1); panes.forEach((q, k) => q.setIndex(k));
  S.n = panes.length; LS.set('npanes', S.n); S.sizes = null; updSidesBtn();
  $('#panes')._key = null; applyLayout(); resetSyncBase();
  S.active = -1; setActive(Math.min(P.i, panes.length - 1));
  if (S.cmp) updCmpBar();
}
function updSidesBtn() { $('#b-sides')?.setAttribute('aria-pressed', panes.some(P => P.sideOn)); }
function toggleAllSides() {
  const on = !panes.some(P => P.sideOn);
  panes.forEach(P => { if (P.sideOn !== on) P.toggleSide(); });
  updSidesBtn(); toast(on ? '모든 창의 미리보기 패널을 켰습니다' : '모든 창의 미리보기 패널을 껐습니다 (창마다 켜려면 창 번호 옆 패널 아이콘)', 2600);
}
function resetSyncBase() { S.syncBase = panes.map(p => { if (!p.doc) return 0; const q = p.getPos(); return Math.round(q.i + q.f); }); }
function setMode(m) {
  S.mode = m; const r = document.documentElement;
  r.classList.toggle('mode-text', m === 'text'); r.classList.toggle('mode-area', m === 'area'); r.classList.toggle('mode-hand', m === 'hand');
  $('#b-mtext').setAttribute('aria-pressed', m === 'text'); $('#b-marea').setAttribute('aria-pressed', m === 'area'); $('#b-mhand').setAttribute('aria-pressed', m === 'hand');
  if (m === 'text') { const P = panes.find(p => { const s = getSelection(); return s && !s.isCollapsed && p.view.contains(s.anchorNode); }); if (P) P.hlFromSelection(S.color); }
  if (m) toast(m === 'text' ? `바로 칠하기: 글자를 드래그하면 바로 ${KIND_NAME[S.kind]} 표시됩니다 (H로 끄기)` : m === 'hand' ? '손 도구: 문서를 끌어 화면을 옮깁니다 (M으로 끄기 · 스페이스바를 누른 채 끌어도 됩니다)' : '영역 모드: 페이지 위를 드래그해 사각형으로 칠합니다 (A로 끄기)', 3000);
}
function setColor(i) { S.color = i; LS.set('color', i); $$('#swatches .sw').forEach((b, k) => b.setAttribute('aria-checked', k === i)); }
function setKind(k) { S.kind = k; LS.set('kind', k); $$('#kinds [data-k]').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === k)); markKinds($('#selpop'), k); }
function toggleSync() {
  S.sync = !S.sync; resetSyncBase();
  $('#b-sync').setAttribute('aria-pressed', S.sync);
  const off = new Set(S.syncBase.filter((v, k) => panes[k].doc));
  toast(S.sync ? `동기 스크롤 켬 (${panes.filter(p => p.doc).length}개 창)` + (off.size > 1 ? ' — 지금 창마다 다른 쪽 차이를 그대로 유지합니다' : '') : '동기 스크롤 끔');
}
function setNight(v) { S.night = v; LS.set('night', v); document.documentElement.classList.toggle('night', v); $('#b-night').setAttribute('aria-pressed', v); }
/* the build reads this list for the manual's shortcut table: keep it a plain array literal */
const HELP_ROWS = /*HELP*/[['Ctrl O', '파일 열기 (새 탭)'], ['Ctrl W / Ctrl Tab', '탭 닫기 / 다음 탭', 'app'], ['Ctrl P', '인쇄 — 문서·쪽 범위를 고른 뒤 인쇄 창에서 프린터(연결·네트워크) 선택, 하이라이트도 함께 인쇄'], ['탭 닫기 (위쪽 띠)', '열린 탭을 창별로 체크해 닫거나 모두 닫기 · 최근 닫은 탭을 골라 원래 창·보던 쪽으로 다시 열기'], ['Ctrl Shift T', '마지막으로 닫은 탭 다시 열기 (윈도우 앱)'], ['Ctrl S / Ctrl Shift S', '저장 / 다른 이름으로 저장'], ['Ctrl F', '검색 (선택한 글자로 바로 검색)'], ['G', '쪽·식별번호·청구항 입력칸으로 이동 (12 → 12쪽, 0012 → [0012], c3 → 청구항 3)'], ['Ctrl Z / Ctrl Y', '되돌리기 / 다시 실행 — 위쪽 띠의 ↶ ↷ 단추와 같음 (표시 추가·지우기·색·메모 고치기를 한 단계씩, 단추에 마우스를 올리면 무엇을 되돌리는지 보임)'], ['Ctrl + / Ctrl − / Ctrl 0', '확대 / 축소 / 폭 맞춤 (Ctrl+휠도 가능)'], ['H', '바로 칠하기 켜기·끄기'], ['A', '영역(사각형) 표시'], ['M / 스페이스바 누른 채 끌기', '손 도구 켜기·끄기 / 누르는 동안만 손 도구 — 확대한 화면을 끌어 옮기기 (휠 버튼을 누른 채 끌어도 됨, 스페이스바를 짧게 누르면 다음 화면)'], ['D', '스캔 문서 선명하게 켜기·끄기 — 스캔(이미지)으로 된 쪽의 흐린 글자를 진하고 또렷하게 (위쪽 띠 오른쪽 반쪽 원 버튼, 글자로 된 PDF는 그대로)'], ['1 ~ 5', '선택한 글자를 해당 색으로 칠하기 (선택 없으면 색만 바꿈)'], ['S', '동기 스크롤 켜기·끄기'], ['N / P', '비교 중 다음 / 이전 바뀐 곳'], ['T / Shift T', '이 창의 미리보기 패널 열기·닫기 / 모든 창 한꺼번에 (위쪽 띠의 미리보기 버튼과 같음)'], ['미리보기·카드 목록 폭', '쪽 미리보기 패널의 오른쪽 경계, 오른쪽 카드 목록의 왼쪽 경계를 끌어 폭 조절 (두 번 누르면 기본 폭, 모든 창에 같게 적용·기억)'], ['[ / ]', '이전 창 / 다음 창으로 이동'], ['명세서 도면 나눠 보기', '창 메뉴(⋯) → 명세서 도면 나눠 보기 — 도면 쪽만 옆 창에 띄우고 도면 속 부호를 【부호의 설명】의 명칭과 짝지어 표시: 색 상자(부호마다 다른 색 상자 + 오른쪽 범례, 기본) · 이름표 · 끄기 중 고름 (상자·범례·이름표를 누르면 본문에서 찾기 · 부호 목록으로 도면에 없는 부호 확인). 특허 업무 모드에서는 명세서 하나를 끌어다 놓으면 자동'], ['특허 도구 (위쪽 띠)', '구성요소 용어 색 표시 · 구성 번호로 대비표 · 식별번호·청구항 이동 — 도움말 창의 "특허 업무 모드"를 켜면 위쪽 띠에 펼쳐 보이고, 끄면 "특허 도구" 메뉴에 모아 둠'], ['창 추가 / 닫기', '위쪽 띠의 − 2창 + 로 최대 10개 (파일 여러 개를 한꺼번에 열면 창이 자동으로 늘어납니다)'], ['본원 고정 + 바꿔 보기', '배치 버튼 맨 오른쪽 — 1번 창은 왼쪽 고정, 오른쪽에 다른 창 하나, 나머지 창은 맨 오른쪽 미리보기 카드로 표시 (카드를 누르거나 [ / ] 키로 오른쪽 창 바꾸기, 카드를 위아래로 끌어 순서 바꾸기, 탐색기의 PDF를 카드 사이에 놓으면 새 창·카드 위에 놓으면 그 창의 탭으로 열기, 가운데 경계선을 끌어 폭 조절)'], ['창 순서 바꾸기', '창 머리의 번호·파일 이름을 끌어 다른 창의 앞(왼쪽·위)이나 뒤(오른쪽·아래)에 놓기 — 한 창 보기에서는 위쪽 띠의 창 번호를 끌기, 더보기 메뉴의 "창 순서 앞으로/뒤로"도 가능'], ['탭 옮기기', '탭을 끌어 순서를 바꾸거나, 다른 창에 놓아 그 창으로 옮기기 (Esc로 취소)'], ['← / →', '이전 쪽 / 다음 쪽'], ['Ctrl·Shift + 썸네일', '여러 쪽 골라 추출'], ['Delete', '고른 표시 지우기'], ['Esc', '팝업·검색·모드 닫기']]/*END*/;
function openManual() {
  if (NATIVE?.openManual) { NATIVE.openManual(); return; }
  const w = window.PDV_MANUAL && window.open(window.PDV_MANUAL, '_blank');
  if (!w) toast('사용설명서를 열지 못했습니다. 설명서 HTML 파일을 직접 여세요', 3500);
}
/* copyright, disclaimer and open-source notices (도움말 아래, 오픈소스 라이선스 창) */
const COPYRIGHT = '© 2026 jkwoo. All rights reserved.';
const LEGAL_HTML = `<p class="tip legal">${COPYRIGHT} · <button type="button" class="lnk" id="h-oss">오픈소스 라이선스</button><br>이 프로그램은 있는 그대로 제공됩니다. 관련 법령이 허용하는 범위에서 저작권자는 명시적·묵시적 보증을 하지 않으며, 프로그램 사용으로 생긴 손해에 책임지지 않습니다.</p>`;
function showLicenses() {
  const O = window.PDV_OSS || { list: [], texts: {} };
  const row = o => `<details class="oss"><summary><b>${esc(o.name)}</b>${o.version ? ` ${esc(o.version)}` : ''} · ${esc(o.license)}${o.in ? ` <small>(${esc(o.in)}에 포함)</small>` : ''}</summary>${o.url ? `<p><a href="${esc(o.url)}" target="_blank" rel="noopener">${esc(o.url)}</a></p>` : ''}${o.note ? `<p class="tip">${esc(o.note)}</p>` : ''}${O.texts[o.t] ? `<pre>${esc(O.texts[o.t])}</pre>` : ''}</details>`;
  const app = NATIVE ? `<details class="oss"><summary><b>Electron</b>${O.electron ? ` ${esc(O.electron)}` : ''} · MIT <small>(윈도우 앱)</small></summary><p class="tip">Electron과 그 안의 Chromium 등 구성 요소의 라이선스 전문은 앱 설치 폴더의 LICENSE.electron.txt, LICENSES.chromium.html 파일에 있습니다.</p></details>` : '';
  dialog({ title: '오픈소스 라이선스', wide: true, buttons: [{ label: '뒤로', value: 'back' }, { label: '닫기', value: true, primary: true }], html: `<p class="tip">PDF 듀얼뷰어에는 아래 오픈소스 소프트웨어가 들어 있습니다. 각 라이선스에 따라 저작권 표시와 라이선스 전문을 싣습니다. 이름을 누르면 전문이 펼쳐집니다.</p><div class="osslist">${O.list.map(row).join('')}${app}</div><p class="tip">PDF 듀얼뷰어 자체는 오픈소스로 배포하지 않습니다. ${COPYRIGHT}</p>` }).then(v => { if (v === 'back') showHelp(); });
}
function showHelp() {
  const gen = { 'G': ['G', '쪽 번호 입력칸으로 이동 (12 → 12쪽, 특허 업무 모드에서는 0012 → [0012], c3 → 청구항 3도)'], '본원 고정 + 바꿔 보기': ['기준 문서 고정 + 바꿔 보기'] };
  const rows = HELP_ROWS.filter(r => !r[2] || NATIVE).map(r => S.pmode || !gen[r[0]] ? r : [gen[r[0]][0], gen[r[0]][1] ?? r[1]]);

  dialog({ title: `사용법과 단축키 · v${window.PDV_VERSION || ''}`, wide: true, buttons: [...(NATIVE?.updateCheck ? [{ label: '업데이트 확인', value: 'upd' }] : []), ...(pwaOn() && !isStandalone() ? [{ label: '앱으로 설치', value: 'install' }] : []), ...(NATIVE?.openManual || window.PDV_MANUAL ? [{ label: '사용설명서 열기', value: 'manual' }] : []), { label: '닫기', value: true, primary: true }], html: `<table class="keys">${rows.map(([k, v]) => `<tr><td><kbd>${esc(k)}</kbd></td><td>${esc(v)}</td></tr>`).join('')}</table><p class="tip"><b>표시 저장</b> — 형광·밑줄·취소선과 메모·구성 번호는 표준 PDF 주석으로 파일 안에 들어가 아크로뱃·엣지에서도 보이고, 다시 열면 이 앱에서 계속 고칠 수 있습니다. 저장 전 작업은 이 PC에 자동 보관됩니다.</p>${S.pmode ? '<p class="tip"><b>대비표</b> — 표시를 누르고 구성 번호(1, 1-2…)를 넣으면 양쪽 문서의 같은 번호끼리 한 줄로 짝지어집니다. 용어 하이라이트 결과도 넣을 수 있습니다.</p>' : ''}<label class="chk"><input type="checkbox" id="h-pmode"${S.pmode ? ' checked' : ''}> <b>특허 업무 모드</b> — 특허 도구(구성요소 용어 색 표시·대비표·식별번호·청구항 이동)를 위쪽 띠에 펼치고, 화면 문구를 특허 용어(본원 등)로 표시</label><label class="chk"><input type="checkbox" id="h-spec"${SPEC.auto ? ' checked' : ''}> <b>명세서 도면 자동 나눠 보기</b> — 특허 업무 모드에서 명세서 PDF 하나를 끌어다 놓으면 도면만 옆 창에 띄우고 부호 이름표를 붙임</label>${mailModeHtml('h')}${NATIVE?.updateCheck ? `<label class="chk"><input type="checkbox" id="h-upd"${LS.get('updAuto', true) ? ' checked' : ''}> 앱을 켤 때 새 버전이 있는지 확인</label>` : ''}<p class="tip"><b>보안</b> — 파일과 글자 인식은 모두 이 기기 안에서 처리되며 어디에도 전송되지 않습니다.</p>${LEGAL_HTML}`, onOpen: (d, done) => { $('#h-oss', d).onclick = () => done('oss'); } }).then(v => { if (NATIVE?.updateCheck) LS.set('updAuto', dialog.form['h-upd'] !== false); applyMailModeForm('h'); const sa = dialog.form['h-spec']; if (typeof sa === 'boolean') { SPEC.auto = sa; LS.set('specAuto', sa); } const pm = dialog.form['h-pmode']; if (typeof pm === 'boolean' && pm !== S.pmode) setPMode(pm); if (v === 'manual') openManual(); else if (v === 'upd') checkUpdate(true); else if (v === 'install') installApp(); else if (v === 'oss') showLicenses(); });
}

/* ---------- init ---------- */
function init() {
  $('#swatches').innerHTML = COLORS.map((c, i) => `<button class="sw" role="radio" style="--c:${c.hex}" data-c="${i}" title="${c.name} (${i + 1})" aria-label="${c.name}"></button>`).join('');
  const sw = COLORS.map((c, i) => `<button class="sw" style="--c:${c.hex}" data-c="${i}" title="${c.name} (${i + 1})" aria-label="${c.name}"></button>`).join('');
  const kinds = `<div class="kseg">${['hl', 'ul', 'so'].map(k => `<button data-k="${k}" title="${KIND_NAME[k]}" aria-label="${KIND_NAME[k]}">${icon('k' + k)}</button>`).join('')}</div>`;
  $('#selpop').innerHTML = `<div class="swr">${sw}${kinds}</div><div class="row2"><button class="btn sm" data-a="copy">${icon('copy')}복사</button><button class="btn sm" data-a="find">${icon('search')}다른 창에서 찾기</button><button class="btn sm" data-a="term">${icon('tag')}용어로 추가</button></div>`;
  $('#hlpop').innerHTML = `<div class="swr">${sw}${kinds}</div><p class="ptxt"></p><input class="lbl" placeholder="구성 번호 (예: 1, 1-2) — 대비표에서 짝짓기" data-ph-gen="구성 번호 (선택 — 특허 도구의 대비표용)" data-ph-pat="구성 번호 (예: 1, 1-2) — 대비표에서 짝짓기" aria-label="구성 번호"><textarea class="memo" rows="2" placeholder="메모 — PDF 주석 내용으로 함께 저장됩니다"></textarea><div class="row"><button class="btn sm" data-a="copy">${icon('copy')}텍스트 복사</button><button class="btn sm danger" data-a="del">${icon('trash')}삭제</button></div>`;
  $('#panes').insertAdjacentHTML('beforeend', '<aside id="fstrip" hidden aria-label="다른 창 미리보기"></aside><div id="fsrz" class="rz" role="separator" aria-orientation="vertical" aria-label="카드 목록 폭" tabindex="0" title="끌어서 카드 목록 폭 조절 · 두 번 누르면 기본 폭" hidden></div>'); setSideW(S.sideW); setStripW(S.stripW); stripResizer($('#fsrz')); S.fsz = LS.get('fsz', null);
  for (let k = 0; k < S.n; k++) panes.push(new Pane(k));
  setColor(S.color); setKind(S.kind); setNight(S.night); applyLayout(); setActive(0);
  $('#pcount').onclick = e => { const b = e.target.closest('[data-pc]'); if (!b) return; if (b.dataset.pc === '+') addPane(); else removePane(); };
  document.body.insertAdjacentHTML('beforeend', '<div id="dmark" hidden></div>');
  document.addEventListener('pointerdown', onDragDown, true);
  addEventListener('click', e => { if (DRAG.eat) { DRAG.eat = false; e.stopPropagation(); e.preventDefault(); } }, true);
  $('#fstrip').onclick = e => { const b = e.target.closest('[data-ps]'); if (!b) return; const P = panes[+b.dataset.ps]; if (!P) return; showRight(P); setActive(P.i); P.view.focus({ preventScroll: true }); };
  $('#pswitch').onclick = e => { const b = e.target.closest('[data-ps]'); if (b) { setActive(+b.dataset.ps); panes[S.active].view.focus({ preventScroll: true }); } };

  $('#swatches').onclick = e => { const b = e.target.closest('[data-c]'); if (b) setColor(+b.dataset.c); };
  $('#kinds').onclick = e => { const b = e.target.closest('[data-k]'); if (b) setKind(b.dataset.k); };
  $$('[data-lay]').forEach(b => b.onclick = () => { S.layout = b.dataset.lay; LS.set('layout', S.layout); applyLayout(); setActive(S.active); });
  $('#b-sync').onclick = toggleSync;
  $('#b-sides').onclick = toggleAllSides; updSidesBtn();
  $('#b-mtext').onclick = () => setMode(S.mode === 'text' ? null : 'text');
  $('#b-marea').onclick = () => setMode(S.mode === 'area' ? null : 'area');
  $('#b-mhand').onclick = () => setMode(S.mode === 'hand' ? null : 'hand');
  $('#b-undo').onclick = () => panes[S.active]?.undo();
  $('#b-redo').onclick = () => panes[S.active]?.redo();
  $('#b-night').onclick = () => setNight(!S.night);
  $('#b-sharp').onclick = () => setSharp(!SCAN.on); setSharp(SCAN.on, true);
  $('#b-help').onclick = showHelp;
  $('#b-folder').onclick = () => pickFolder(panes[S.active]);
  $('#b-lastdir').onclick = reopenLastDir;
  $('#b-compare').onclick = () => S.cmp ? endCompare() : compareDialog();
  $('#b-terms').onclick = () => $('#termpanel').hidden ? openTermPanel() : closeTermPanel();
  $('#b-table').onclick = () => tableDialog(0);
  $('#b-patent').onclick = () => togglePatMenu();
  $('#fstrip').addEventListener('contextmenu', e => {
    const c = e.target.closest('.fs-c[data-ps]'); if (!c) return;
    e.preventDefault(); const P = panes[+c.dataset.ps]; if (!P) return;
    const r = c.getBoundingClientRect(), kb = !e.clientX && !e.clientY;   // menu key / Shift+F10: next to the card
    cardMenu(P, kb ? r.left - 8 : e.clientX, kb ? r.top + 8 : e.clientY);
  });
  $('#cardmenu').onclick = e => { const b = e.target.closest('[data-cm]'), P = $('#cardmenu')._P; if (!b || !P) return; hideCardMenu(); if (b.dataset.cm === 'detach') detachOut({ type: 'pane', P }); else closeCard(P, b.dataset.cm); };
  $('#cardmenu').addEventListener('keydown', e => {
    const bs = $$('#cardmenu button'), k = bs.indexOf(document.activeElement);
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); hideCardMenu(); }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); bs[(k + (e.key === 'ArrowDown' ? 1 : -1) + bs.length) % bs.length]?.focus(); }
  });
  $('#fstrip').addEventListener('scroll', hideCardMenu, { passive: true }); addEventListener('resize', hideCardMenu); addEventListener('blur', hideCardMenu);
  $('#patmenu').onclick = e => { const b = e.target.closest('[data-pm]'); if (!b) return; togglePatMenu(false); const a = b.dataset.pm, P = panes[S.active];
    if (a === 'terms') $('#b-terms').click(); else if (a === 'table') $('#b-table').click(); else if (a === 'jump') { if (P?.doc) { P.pnum.focus(); P.pnum.select(); } else toast('먼저 문서를 여세요'); } };
  $('#pm-on').onchange = e => setPMode(e.target.checked);
  $('.top').addEventListener('scroll', () => { if (!$('#patmenu').hidden) placePatMenu(); }, { passive: true }); addEventListener('resize', () => togglePatMenu(false));
  applyPMode();
  initTabPanel();
  initUpdate();
  initStripDrop();
  // phones/tablets cannot pick a whole folder in the browser: hide the folder buttons there
  if (!NATIVE && !window.showDirectoryPicker && isMobileUA()) document.documentElement.classList.add('nofolder');
  handKeys();
  initPwa();
  const cb = $('#cmpbar');
  cb.onclick = e => { const a = e.target.closest('[data-c]')?.dataset.c; if (!a || !S.cmp) return; if (a === 'prev') gotoChange(S.cmp.idx - 1); else if (a === 'next') gotoChange(S.cmp.idx + 1); else if (a === 'list') changeList(); else if (a === 'mark') changesToHighlights(); else if (a === 'again') compareDialog(); else if (a === 'end') endCompare(); };
  const tp = $('#termpanel');
  tp.addEventListener('click', termClick);
  $('.tp-add', tp).onsubmit = e => { e.preventDefault(); const inp = $('.tp-in', tp); addTerm(inp.value); inp.value = ''; inp.focus(); };
  $('.tp-on', tp).onchange = e => { S.termsOn = e.target.checked; panes.forEach(P => P.redrawMarks()); };

  const selpop = $('#selpop'), hlpop = $('#hlpop'), memo = $('.memo', hlpop), lbl = $('.lbl', hlpop);
  [selpop, hlpop].forEach(p => p.addEventListener('mousedown', e => { if (!e.target.closest('textarea,input')) e.preventDefault(); }));
  selpop.onclick = e => {
    const P = S.selPane; if (!P) return; const c = e.target.closest('[data-c]'), a = e.target.closest('[data-a]'), k = e.target.closest('[data-k]');
    if (k) { setKind(k.dataset.k); return; }
    if (c) P.hlFromSelection(+c.dataset.c);
    else if (a?.dataset.a === 'copy') { copyText(getSelection().toString()); selpop.hidden = true; }
    else if (a?.dataset.a === 'find') { const t = getSelection().toString().replace(/\s+/g, ' ').trim().slice(0, 120); selpop.hidden = true; if (t) P.others.filter(o => o.doc).forEach(o => o.openSearch(t, false)); }
    else if (a?.dataset.a === 'term') { const t = getSelection().toString(); selpop.hidden = true; getSelection().removeAllRanges(); addTerm(t); }
  };
  hlpop.onclick = e => {
    const cur = S.hlCur; if (!cur) return; const c = e.target.closest('[data-c]'), a = e.target.closest('[data-a]'), k = e.target.closest('[data-k]');
    if (c) { cur.P.editHl(cur.h, { rgb: [...COLORS[+c.dataset.c].rgb] }); $$('.sw', hlpop).forEach((b, n) => b.classList.toggle('on', n === +c.dataset.c)); selId = cur.h.id; cur.P.drawHls(cur.P.t, cur.h.page); }
    else if (k) { cur.P.editHl(cur.h, { k: k.dataset.k }); markKinds(hlpop, k.dataset.k); selId = cur.h.id; cur.P.drawHls(cur.P.t, cur.h.page); }
    else if (a?.dataset.a === 'del') cur.P.delHl(cur.h);
    else if (a?.dataset.a === 'copy') copyText(cur.h.text || '');
  };
  let memoT;
  const edit = (field, el) => { el.addEventListener('focus', () => S.hlCur?.P.snap(field === 'note' ? '메모 고치기' : '구성 번호 고치기')); el.addEventListener('input', () => { const c = S.hlCur; if (!c) return; c.h[field] = el.value.trim() && field === 'label' ? el.value.trim().slice(0, 20) : el.value; if (c.h.ref) c.h.mod = true; c.P.t.dirty = true; c.P.setDirtyUI(); saveDraft(c.P.t); clearTimeout(memoT); memoT = setTimeout(() => c.P.renderList(), 300); }); };
  edit('note', memo); edit('label', lbl);
  lbl.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); hidePops(); } });

  document.addEventListener('pointerdown', e => {
    if (!e.target.closest('.fsel')) panes.forEach(p => p.closeMenu());
    if (!e.target.closest('.more')) panes.forEach(p => { p.mmenu.hidden = true; });
    if (!e.target.closest('#patmenu, #b-patent')) togglePatMenu(false);
    if (!e.target.closest('#cardmenu')) hideCardMenu();
    if (!e.target.closest('.pop') && !e.target.closest('.view')) hidePops();
  }, true);
  // text selection helper ported from PDF.js TextLayerBuilder: keeps drags over blank areas from jumping
  let tlDown = false, prevRange = null;
  const resetTL = () => { for (const l of $$('.textLayer')) { const e = l.querySelector('.endOfContent'); if (e) { l.append(e); e.style.width = e.style.height = ''; } l.classList.remove('selecting'); } };
  document.addEventListener('pointerdown', () => { tlDown = true; });
  document.addEventListener('pointerup', () => { tlDown = false; resetTL(); });
  window.addEventListener('blur', () => { tlDown = false; resetTL(); });
  document.addEventListener('keyup', () => { if (!tlDown) resetTL(); });
  document.addEventListener('selectionchange', () => {
    const sel = getSelection();
    if (!selpop.hidden && sel.isCollapsed) selpop.hidden = true;
    if (!sel.rangeCount) { resetTL(); return; }
    const range = sel.getRangeAt(0);
    for (const l of $$('.textLayer')) { if (range.intersectsNode(l)) l.classList.add('selecting'); else if (l.classList.contains('selecting')) { const e = l.querySelector('.endOfContent'); if (e) l.append(e); l.classList.remove('selecting'); } }
    try {
      const modStart = prevRange && (range.compareBoundaryPoints(Range.END_TO_END, prevRange) === 0 || range.compareBoundaryPoints(Range.START_TO_END, prevRange) === 0);
      let anchor = modStart ? range.startContainer : range.endContainer;
      if (anchor.nodeType === 3) anchor = anchor.parentNode;
      if (!modStart && range.endOffset === 0) { do { while (!anchor.previousSibling) anchor = anchor.parentNode; anchor = anchor.previousSibling; } while (!anchor.childNodes.length); }
      const layer = anchor.parentElement?.closest('.textLayer'), end = layer?.querySelector('.endOfContent');
      if (end && end !== anchor) { end.style.width = layer.style.width; end.style.height = layer.style.height; anchor.parentElement.insertBefore(end, modStart ? anchor : anchor.nextSibling); }
    } catch { }
    prevRange = range.cloneRange();
  });
  document.addEventListener('keydown', onKey);
  window.addEventListener('resize', applyLayout);
  window.addEventListener('beforeunload', e => { if (panes.some(p => p.tabs.some(t => t.dirty))) { e.preventDefault(); e.returnValue = ''; } });
  document.addEventListener('dragover', e => e.preventDefault());
  document.addEventListener('drop', e => e.preventDefault());

  window.PDV = { panes, S, SCAN, SPEC, specScan, ocrNums, numWorker, signList, signsFromBody, specSplit, specList, setSharp, sharpenCanvas, PWA, installApp, addPane, removePane, movePane, closeTabs, restoreClosed, detachOut, showUpdateBar, checkUpdate, applyLayout, jumpTo, runCompare, tableRows, xlsx, addTerm, runOcr, ocrPage, buildIndex, endCompare, gotoChange, changesToHighlights, termsToHighlights, openPaths, MAILS, attDialog, openAtts, mailDebug: { attachmentPdf, docxSpec, hwpxSpec, pptxSpec, xlsxSpec, textSpec, renderSheet, sheetDoc, officeLibs } };
  if (NATIVE) {
    S.recent = LS.get('recentNative', []).map(x => ({ name: x.name, native: x.native, path: '' }));
    const ld = LS.get('lastDirNative', null); if (ld) showLastDir({ name: baseName(ld), native: ld });
    NATIVE.onOpenPaths(ps => openPaths(ps));
    if (DETACHED) receiveDetached();
    else NATIVE.pending().then(ps => { if (ps?.length) { LS.set('seen', true); openPaths(ps); } else firstRun(); });
  } else {
    IDB.get('recent').then(r => { if (Array.isArray(r)) { S.recent = r.filter(x => x?.handle).map(x => ({ name: x.name, path: x.path, handle: x.handle })); panes.forEach(p => { if (!p.fmenu.hidden) p.fillMenu(); }); } });
    IDB.get('lastDir').then(dh => { if (dh?.kind === 'directory') showLastDir({ name: dh.name, dh }); });
    if (DETACHED) receiveDetached(); else firstRun();
  }
}
function firstRun() { if (!LS.get('seen', false)) { LS.set('seen', true); openSamples(); } }
function onKey(e) {
  const P = panes[S.active], mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
  if (e.key === 'Escape') { if ($('#dlg').open) return; if (!$('#tabpanel').hidden) { closeTabPanel(); return; } hidePops(); closeMenus(); if (S.mode) setMode(null); else if (!P.sbar.hidden) P.closeSearch(); return; }
  if (mod && !e.altKey) {
    if (k === 't' && e.shiftKey) { e.preventDefault(); restoreClosed(S.closed.slice(0, 1)); }
    else if (k === 's') { e.preventDefault(); P.save(e.shiftKey); }
    else if (k === 'o') { e.preventDefault(); pickFiles(P); }
    else if (k === 'p') { e.preventDefault(); printDialog(P); }
    else if (k === 'f') { e.preventDefault(); const t = getSelection().toString().replace(/\s+/g, ' ').trim(); const sp = panes.find(p => p.view.contains(getSelection().anchorNode)); (sp || P).openSearch(t && t.length < 120 ? t : null); }
    else if ((k === 'z' || k === 'y') && !typing(e)) { e.preventDefault(); if (k === 'y' || e.shiftKey) P.redo(); else P.undo(); }
    else if (k === '=' || k === '+') { e.preventDefault(); P.zoomStep(1); }
    else if (k === '-' || k === '_') { e.preventDefault(); P.zoomStep(-1); }
    else if (k === '0') { e.preventDefault(); P.setFit('width'); }
    else if (k === 'w' && P.t) { e.preventDefault(); P.closeTab(P.t); }
    else if (e.key === 'Tab' && P.tabs.length > 1) { e.preventDefault(); const n = P.tabs.indexOf(P.t); P.switchTo(P.tabs[(n + (e.shiftKey ? -1 : 1) + P.tabs.length) % P.tabs.length]); }
    return;
  }
  if (typing(e) || e.altKey || $('#dlg').open) return;
  const sel = getSelection();
  if (/^[1-5]$/.test(e.key)) {
    const sp = sel && !sel.isCollapsed && panes.find(p => p.view.contains(sel.anchorNode));
    if (sp) { e.preventDefault(); sp.hlFromSelection(+e.key - 1); } else setColor(+e.key - 1);
    return;
  }
  if (k === 'h') setMode(S.mode === 'text' ? null : 'text');
  else if (k === 'a') setMode(S.mode === 'area' ? null : 'area');
  else if (k === 'm') setMode(S.mode === 'hand' ? null : 'hand');
  else if (k === 'd') setSharp(!SCAN.on);
  else if (k === 's') toggleSync();
  else if (k === 't') { if (e.shiftKey) toggleAllSides(); else P.toggleSide(); }
  else if (k === 'g' && P.doc) { e.preventDefault(); P.pnum.focus(); }
  else if ((k === 'n' || k === 'p') && S.cmp) gotoChange(S.cmp.idx + (k === 'n' ? 1 : -1));
  else if (e.key === '[' || e.key === ']') { const N = panes.length, i = (S.active + (e.key === '[' ? -1 : 1) + N) % N; setActive(i); panes[i].view.focus({ preventScroll: true }); }
  else if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && P.doc && P.view.scrollWidth <= P.view.clientWidth + 2) { e.preventDefault(); P.go(P.t.cur + (e.key === 'ArrowLeft' ? -1 : 1)); }
  else if ((e.key === 'Delete' || e.key === 'Backspace') && S.hlCur) { e.preventDefault(); S.hlCur.P.delHl(S.hlCur.h); }
}
init();
