/* ---------- close tabs in bulk, and reopen closed ones ---------- */
S.closed = [];                       // newest first: { id, entry, name, pane, pi, page, fit, scale, at, dirty, nh, active, snap }
const XP = { sel: new Set(), rsel: new Set() };
const CLOSED_MAX = 30;
const sameEntry = (a, b) => a === b || !!(a.native && a.native === b.native) || !!(a.handle && a.handle === b.handle) || !!(a.file && a.file === b.file)
  || (!a.native && !a.handle && !a.file && !a.bytes && !b.bytes && a.name === b.name && (a.path || '') === (b.path || ''));

function rememberClosed(t, P) {
  const e = t.entry; if (!e || !t.doc) return;
  const rec = {
    id: uid(), entry: e, name: t.name, pane: P, pi: P.i, page: t.cur, fit: t.fit, scale: t.scale, at: Date.now(),
    dirty: t.dirty, nh: t.hls.length, active: t === P.t,
    // files made inside the app (extract / merge / samples) have no saved draft, so keep their marks here
    snap: (e.isNew || e.sample) && t.dirty ? { hls: t.hls.map(h => ({ ...h })), removed: [...t.removed] } : null
  };
  S.closed = [rec, ...S.closed.filter(r => !sameEntry(r.entry, e))].slice(0, CLOSED_MAX);
  saveClosed(); tabPanelChanged();
}
function saveClosed() {
  const plain = r => ({ name: r.name, pi: r.pi, page: r.page, fit: r.fit, scale: r.scale, at: r.at, dirty: r.dirty, nh: r.nh });
  if (NATIVE) LS.set('closedNative', S.closed.filter(r => r.entry.native).map(r => ({ ...plain(r), native: r.entry.native })));
  else IDB.set('closed', S.closed.filter(r => r.entry.handle).map(r => ({ ...plain(r), path: r.entry.path || '', handle: r.entry.handle }))).catch(() => { });
}
function loadClosed() {
  const take = (list, mk) => { if (!Array.isArray(list)) return; S.closed = [...S.closed, ...list.filter(Boolean).map(x => ({ id: uid(), entry: mk(x), name: x.name, pane: null, pi: x.pi | 0, page: x.page | 0, fit: x.fit, scale: x.scale, at: x.at || 0, dirty: !!x.dirty, nh: x.nh | 0, snap: null }))].slice(0, CLOSED_MAX); tabPanelChanged(); };
  if (NATIVE) take(LS.get('closedNative', []), x => ({ name: x.name, native: x.native, path: '' }));
  else IDB.get('closed').then(r => take(r?.filter?.(x => x?.handle), x => ({ name: x.name, path: x.path || '', handle: x.handle }))).catch(() => { });
}

async function closeTabs(ts, what = '') {
  ts = ts.filter(t => t.pane && t.pane.tabs.includes(t));
  if (!ts.length) { toast('닫을 탭을 고르세요'); return false; }
  const dirty = ts.filter(t => t.dirty);
  if (dirty.length) {
    const v = await dialog({
      title: `탭 ${ts.length}개 닫기`,
      html: `<p>PDF에 저장하지 않은 표시가 있는 문서 ${dirty.length}개가 들어 있습니다: <b>${dirty.slice(0, 4).map(t => esc(t.name)).join(', ')}${dirty.length > 4 ? ` 외 ${dirty.length - 4}개` : ''}</b></p><p>닫아도 표시는 지워지지 않습니다. <b>탭 닫기 → 최근 닫은 탭</b>에서 복원하거나 같은 파일을 다시 열면 그대로 돌아옵니다.</p>`,
      buttons: [{ label: '취소', value: null }, { label: '닫기', value: true, primary: true }]
    });
    if (!v) return false;
  }
  for (const t of ts) await t.pane.closeTab(t, true);
  for (const t of ts) XP.sel.delete(t.id);
  toast(`${what || '탭'} ${ts.length}개를 닫았습니다 — 탭 닫기에서 다시 열 수 있습니다`, 3000);
  tabPanelChanged();
  return true;
}

async function restoreClosed(recs) {
  recs = recs.filter(r => S.closed.includes(r));
  if (!recs.length) { toast(S.closed.length ? '다시 열 탭을 고르세요' : '최근 닫은 탭이 없습니다'); return; }
  const done = [], fail = [], front = new Map();
  for (const r of [...recs].reverse()) {                     // oldest first, so tabs come back in their old order
    let P = panes.includes(r.pane) ? r.pane : panes[r.pi];
    if (!P) P = (panes.length < MAXP && addPane(true)) || panes[S.active];
    const t = await P.open(r.entry, { snap: r.snap });
    if (!t?.doc) { fail.push(r); continue; }
    S.closed = S.closed.filter(x => x !== r); XP.rsel.delete(r.id); done.push(r);
    if (P.t === t) {
      await new Promise(res => requestAnimationFrame(res));
      if (r.fit && r.fit !== t.fit) P.setFit(r.fit); else if (!r.fit && r.scale && r.scale !== t.scale) P.setScale(r.scale);
      if (r.page > 0 && r.page < t.pages.length) P.go(r.page);
    }
    if (r.active) front.set(P, t);
  }
  for (const [P, t] of front) if (P.tabs.includes(t)) P.switchTo(t);
  saveClosed(); tabPanelChanged();
  if (done.length) { const last = done[done.length - 1]; const P = panes.find(q => q.tabs.some(t => t.entry === last.entry)); if (P) setActive(P.i); }
  toast(fail.length ? `${done.length}개를 다시 열었고 ${fail.length}개는 열지 못했습니다 (파일이 옮겨졌거나 지워졌을 수 있습니다)` : `탭 ${done.length}개를 다시 열었습니다`, 3200);
}

/* ---- panel ---- */
const agoText = at => { const s = (Date.now() - at) / 1000; if (s < 60) return '방금'; if (s < 3600) return `${Math.floor(s / 60)}분 전`; if (s < 86400) return `${Math.floor(s / 3600)}시간 전`; const d = new Date(at); return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const openTabs = () => panes.flatMap(P => P.tabs.filter(t => t.doc));
function tabPanelChanged() {
  const n = S.closed.length, b = $('#b-tabs .nb');
  if (b) { b.hidden = !n; b.textContent = n; }
  if (!$('#tabpanel')?.hidden) { clearTimeout(XP._t); XP._t = setTimeout(renderTabPanel, 30); }
}
function placeTabPanel() {
  const p = $('#tabpanel'), r = $('#b-tabs').getBoundingClientRect(), w = p.offsetWidth;
  p.style.left = clamp(r.right - w, 8, innerWidth - w - 8) + 'px'; p.style.top = r.bottom + 6 + 'px';
}
function openTabPanel() { const p = $('#tabpanel'); p.hidden = false; $('#b-tabs').setAttribute('aria-pressed', 'true'); renderTabPanel(); placeTabPanel(); }
function closeTabPanel() { $('#tabpanel').hidden = true; $('#b-tabs').setAttribute('aria-pressed', 'false'); }
function renderTabPanel() {
  const p = $('#tabpanel'); if (p.hidden) return;
  const live = new Set(openTabs().map(t => t.id)); for (const id of [...XP.sel]) if (!live.has(id)) XP.sel.delete(id);
  const recIds = new Set(S.closed.map(r => r.id)); for (const id of [...XP.rsel]) if (!recIds.has(id)) XP.rsel.delete(id);
  const groups = panes.map(P => ({ P, ts: P.tabs.filter(t => t.doc) })).filter(g => g.ts.length);
  const all = groups.flatMap(g => g.ts);
  const ck = (on, attrs) => `<input type="checkbox" ${attrs}${on ? ' checked' : ''}>`;
  $('.xp-open', p).innerHTML = groups.length ? groups.map(({ P, ts }) => {
    const n = ts.filter(t => XP.sel.has(t.id)).length;
    return `<div class="xp-g"><label class="xp-gh">${ck(n === ts.length, `data-gp="${P.i}"`)}<span class="xp-pno${P.i === S.active ? ' on' : ''}">${P.i + 1}</span>창 ${P.i + 1}<span class="xp-meta">탭 ${ts.length}개</span></label>`
      + ts.map(t => `<div class="xp-row">${`<label>${ck(XP.sel.has(t.id), `data-tid="${t.id}"`)}<span class="xp-nm" title="${esc((t.entry?.path || '') + t.name)}">${esc(t.name)}</span></label>`}<span class="xp-meta">${t.hls.length ? `표시 ${t.hls.length}` : ''}${t.dirty ? '<i class="tdot" title="PDF에 저장하지 않은 표시"></i>' : ''}</span><button class="ib sm" data-xt="${t.id}" title="이 탭 닫기" aria-label="이 탭 닫기">${icon('x', 'sm')}</button></div>`).join('') + '</div>';
  }).join('') : '<p class="xp-empty">열린 탭이 없습니다</p>';
  $('.xp-n', p).textContent = `(${all.length})`;
  const allBox = $('.xp-all', p); allBox.checked = all.length > 0 && all.every(t => XP.sel.has(t.id)); allBox.indeterminate = !allBox.checked && all.some(t => XP.sel.has(t.id)); allBox.disabled = !all.length;
  $('[data-xa="closesel"]', p).disabled = !XP.sel.size; $('[data-xa="closesel"]', p).textContent = XP.sel.size ? `선택한 탭 닫기 (${XP.sel.size})` : '선택한 탭 닫기';
  $('[data-xa="closeall"]', p).disabled = !all.length;

  $('.xp-closed', p).innerHTML = S.closed.length ? S.closed.map(r => `<div class="xp-row"><label>${ck(XP.rsel.has(r.id), `data-rid="${r.id}"`)}<span class="xp-nm" title="${esc((r.entry.native || r.entry.path || '') + (r.entry.native ? '' : r.name))}">${esc(r.name)}</span></label><span class="xp-meta">창 ${r.pi + 1} · ${r.page + 1}쪽${r.nh ? ` · 표시 ${r.nh}` : ''}${r.dirty ? '<i class="tdot" title="저장하지 않은 표시가 있던 문서"></i>' : ''} · ${agoText(r.at)}</span><button class="ib sm" data-xr="${r.id}" title="다시 열기" aria-label="다시 열기">${icon('rotate', 'sm')}</button></div>`).join('') : '<p class="xp-empty">최근 닫은 탭이 없습니다</p>';
  $('.xp-rn', p).textContent = `(${S.closed.length})`;
  const rAll = $('.xp-rall', p); rAll.checked = S.closed.length > 0 && S.closed.every(r => XP.rsel.has(r.id)); rAll.indeterminate = !rAll.checked && S.closed.some(r => XP.rsel.has(r.id)); rAll.disabled = !S.closed.length;
  $('[data-xa="restsel"]', p).disabled = !XP.rsel.size; $('[data-xa="restsel"]', p).textContent = XP.rsel.size ? `선택 복원 (${XP.rsel.size})` : '선택 복원';
  $('[data-xa="restall"]', p).disabled = $('[data-xa="clear"]', p).disabled = !S.closed.length;
}
function tabPanelChange(e) {
  const el = e.target, p = $('#tabpanel');
  if (el.matches('.xp-all')) { openTabs().forEach(t => el.checked ? XP.sel.add(t.id) : XP.sel.delete(t.id)); }
  else if (el.matches('.xp-rall')) { S.closed.forEach(r => el.checked ? XP.rsel.add(r.id) : XP.rsel.delete(r.id)); }
  else if (el.dataset.gp != null) { panes[+el.dataset.gp]?.tabs.filter(t => t.doc).forEach(t => el.checked ? XP.sel.add(t.id) : XP.sel.delete(t.id)); }
  else if (el.dataset.tid) { el.checked ? XP.sel.add(el.dataset.tid) : XP.sel.delete(el.dataset.tid); }
  else if (el.dataset.rid) { el.checked ? XP.rsel.add(el.dataset.rid) : XP.rsel.delete(el.dataset.rid); }
  else return;
  renderTabPanel();
}
async function tabPanelClick(e) {
  const b = e.target.closest('[data-xa],[data-xt],[data-xr]'); if (!b || b.disabled) return;
  const tabById = id => openTabs().find(t => t.id === id);
  if (b.dataset.xt) { const t = tabById(b.dataset.xt); if (t) await closeTabs([t]); return; }
  if (b.dataset.xr) { const r = S.closed.find(x => x.id === b.dataset.xr); if (r) await restoreClosed([r]); return; }
  const a = b.dataset.xa;
  if (a === 'close') closeTabPanel();
  else if (a === 'closesel') await closeTabs(openTabs().filter(t => XP.sel.has(t.id)), '선택한 탭');
  else if (a === 'closeall') {
    const ts = openTabs(); if (!ts.length) return;
    if (!ts.some(t => t.dirty)) { const ok = await dialog({ title: '열린 탭 모두 닫기', html: `<p>모든 창의 탭 ${ts.length}개를 닫습니다. 닫은 탭은 <b>최근 닫은 탭</b>에서 한꺼번에 다시 열 수 있습니다.</p>`, buttons: [{ label: '취소', value: null }, { label: '모두 닫기', value: true, primary: true }] }); if (!ok) return; }
    await closeTabs(ts, '모든 탭');
  }
  else if (a === 'restsel') await restoreClosed(S.closed.filter(r => XP.rsel.has(r.id)));
  else if (a === 'restall') await restoreClosed([...S.closed]);
  else if (a === 'clear') { S.closed = []; XP.rsel.clear(); saveClosed(); tabPanelChanged(); renderTabPanel(); toast('최근 닫은 탭 목록을 비웠습니다'); }
}
function initTabPanel() {
  const p = $('#tabpanel');
  $('#b-tabs').onclick = () => p.hidden ? openTabPanel() : closeTabPanel();
  p.addEventListener('change', tabPanelChange);
  p.addEventListener('click', tabPanelClick);
  document.addEventListener('pointerdown', e => { if (!p.hidden && !p.contains(e.target) && !e.target.closest('#b-tabs') && !e.target.closest('#dlg')) closeTabPanel(); }, true);
  addEventListener('resize', () => { if (!p.hidden) placeTabPanel(); });
  loadClosed(); tabPanelChanged();
}
