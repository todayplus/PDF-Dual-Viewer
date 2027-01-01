/* ---------- panes and tabs ---------- */
const ZOOMS = [0.25, 0.33, 0.5, 0.67, 0.75, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4, 5, 6];
const PANE_HTML = `
<div class="tabbar" hidden></div>
<div class="pbar">
  <span class="pno" title="창 번호 — 끌어서 창 순서 바꾸기"></span>
  <button class="ib b-side" title="미리보기 패널 열고 닫기 (T)">${icon('side')}</button>
  <div class="fsel">
    <button class="fbtn" title="파일 선택"><span class="fname">파일 선택</span>${icon('down', 'sm')}</button>
    <div class="fmenu" hidden>
      <input class="ffilter" type="search" placeholder="파일 이름으로 찾기" autocomplete="off" aria-label="파일 이름으로 찾기">
      <div class="flist" role="listbox"></div>
      <div class="ffoot"><button class="btn sm b-pick">${icon('file')}파일 열기</button><button class="btn sm b-folder">${icon('folder')}폴더 선택</button></div>
    </div>
  </div>
  <span class="dirty" title="저장하지 않은 표시가 있습니다" hidden></span>
  <span class="grow"></span>
  <div class="grp nav">
    <button class="ib b-prev" title="이전 쪽">${icon('up')}</button>
    <input class="pnum" aria-label="쪽 번호" title="쪽 번호를 입력하고 Enter" data-t-gen="쪽 번호를 입력하고 Enter" data-t-pat="쪽 번호, 식별번호(0012 또는 [12]), 청구항(c3 또는 청구항3)을 입력하고 Enter" data-a-gen="쪽 번호" data-a-pat="쪽 번호 또는 식별번호·청구항" value="–"><span class="ptot">/ 0</span>
    <button class="ib b-next" title="다음 쪽">${icon('down')}</button>
  </div>
  <div class="grp zoom">
    <button class="ib b-zout" title="축소 (Ctrl -)">${icon('minus')}</button>
    <select class="zsel" aria-label="배율"><option value="width">폭 맞춤</option><option value="page">쪽 맞춤</option>${[0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4].map(z => `<option value="${z}">${Math.round(z * 100)}%</option>`).join('')}<option value="cur" hidden>100%</option></select>
    <button class="ib b-zin" title="확대 (Ctrl +)">${icon('plus')}</button>
  </div>
  <button class="ib b-rot" title="90° 회전">${icon('rotate')}</button>
  <button class="ib b-find" title="문서 검색 (Ctrl F)">${icon('search')}</button>
  <button class="ib b-save" title="표시를 PDF에 저장 (Ctrl S)">${icon('save')}</button>
  <button class="ib b-print" title="인쇄 (Ctrl P) — 연결된 프린터·네트워크 프린터">${icon('print')}</button>
  <div class="more">
    <button class="ib b-more" title="더보기">${icon('more')}</button>
    <div class="mmenu" hidden>
      <button data-m="newtab">새 탭으로 파일 열기 <kbd>Ctrl O</kbd></button>
      <button data-m="matt" hidden>메일 첨부 목록…</button>
      <button data-m="msaveset" hidden>메일 저장 방식…</button>
      <button data-m="saveas">다른 이름으로 저장 <kbd>Ctrl Shift S</kbd></button>
      <button data-m="undo">실행 취소 <kbd>Ctrl Z</kbd></button>
      <button data-m="redo">다시 실행 <kbd>Ctrl Y</kbd></button>
      <hr>
      <button data-m="ocr">글자 인식 (OCR)…</button>
      <button data-m="spec">명세서 도면 나눠 보기</button>
      <button data-m="ntag" hidden>부호 표시 바꾸기 (색 상자·이름표·끄기)</button>
      <button data-m="nlist" hidden>도면 부호 목록…</button>
      <button data-m="extract">쪽 추출…</button>
      <button data-m="merge">PDF 합치기…</button>
      <hr>
      <button data-m="copy">표시 내용 복사</button>
      <button data-m="print">인쇄… (Ctrl P)</button>
      <button data-m="export">표시 요약 저장 (.md)</button>
      <button data-m="clear">표시 모두 지우기</button>
      <hr>
      <button data-m="close">탭 닫기</button>
      <button data-m="pfwd">창 순서 앞으로</button>
      <button data-m="pback">창 순서 뒤로</button>
      <button data-m="addpane">창 추가</button>
      <button data-m="detach" class="fine-only">새 창으로 꺼내기</button>
      <button data-m="closepane">이 창 닫기</button>
    </div>
  </div>
</div>
<div class="notice" hidden></div>
<div class="sbar" hidden>
  ${icon('search')}<input class="sq" type="search" placeholder="문서에서 찾기 · 띄어쓰기 무시" aria-label="문서에서 찾기">
  <span class="scount"></span>
  <button class="ib b-sprev" title="이전 결과 (Shift Enter)">${icon('up')}</button>
  <button class="ib b-snext" title="다음 결과 (Enter)">${icon('down')}</button>
  <button class="btn sm b-sother" title="같은 검색어로 다른 창 모두에서 찾기">다른 창에서도</button>
  <button class="ib b-sclose" title="검색 닫기 (Esc)">${icon('x')}</button>
</div>
<div class="pbody">
  <aside class="side">
    <div class="tabs" role="tablist"><button data-t="thumbs" class="on" title="쪽 미리보기"><span class="tl">미리보기</span><span class="ts">쪽</span></button><button data-t="hls" title="표시 목록">표시 <b class="hcount">0</b></button><button data-t="toc" title="목차" data-t-gen="목차" data-t-pat="식별번호·청구항·목차"><span class="tl"><span class="pm-only">번호·목차</span><span class="gm-only">목차</span></span><span class="ts">목차</span></button></div>
    <div class="tpane thumbs"><div class="thbar" hidden></div></div>
    <div class="tpane hls" hidden></div>
    <div class="tpane toc" hidden></div>
    <div class="rz side-rz" role="separator" aria-orientation="vertical" aria-label="미리보기 폭" title="끌어서 미리보기 폭 조절 · 두 번 누르면 기본 폭"></div>
  </aside>
  <div class="view" tabindex="0">
    <div class="empty">
      <div class="drop">
        <svg class="pic" viewBox="0 0 200 130" aria-hidden="true"><rect x="22" y="14" width="72" height="100" rx="4" class="pg"/><rect x="106" y="14" width="72" height="100" rx="4" class="pg"/><g class="ln"><rect x="32" y="30" width="52" height="5"/><rect x="32" y="44" width="46" height="5"/><rect x="32" y="58" width="52" height="5"/><rect x="32" y="72" width="38" height="5"/><rect x="116" y="30" width="52" height="5"/><rect x="116" y="44" width="40" height="5"/><rect x="116" y="58" width="52" height="5"/><rect x="116" y="72" width="48" height="5"/></g><rect x="30" y="42" width="50" height="9" rx="2" class="mk"/><rect x="114" y="56" width="56" height="9" rx="2" class="mk2"/></svg>
        <p class="e1">PDF·메일(eml)·그림·HTML·특허 문서(HLT)를 이 창으로 끌어다 놓으세요</p>
        <p class="e2">또는 위 드롭다운에서 파일을 고르세요. 폴더를 선택하면 그 안의 PDF·메일·그림·HTML·HLT가 목록에 나옵니다.</p>
        <div class="ebtn"><button class="btn pri b-pick2">${icon('file')}파일 열기</button><button class="btn b-folder2">${icon('folder')}폴더 선택</button><button class="btn ghost b-sample">예시 문서로 체험</button></div>
      </div>
    </div>
  </div>
  <aside class="nleg" hidden aria-label="도면 부호 색 상자 범례"></aside>
  <div class="loading" hidden><div class="spin"></div><span class="ltext">불러오는 중…</span><button class="btn sm lcancel" hidden>중지</button></div>
</div>`;

/* undo history of a document's marks: { s: JSON of [marks, removed refs], l: what the change was } */
const undoState = t => JSON.stringify([t.hls, [...t.removed]]);
function pushUndo(t, label) { if (!t) return; t.undoS.push({ s: undoState(t), l: label }); if (t.undoS.length > 80) t.undoS.shift(); t.redoS = []; }

class Tab {
  constructor(P, entry) {
    Object.assign(this, { pane: P, id: uid(), entry, bytes: null, doc: null, kill: null, pages: [], tops: [], scale: 1, fit: P.lastFit || 'width', rot: 0, cur: 0, hls: [], removed: new Set(), dirty: false, undoS: [], redoS: [], encrypted: false, noImport: false, fp: '', outline: [], visThumbs: new Set(), thumbSel: new Set(), selAnchor: null, search: { q: '', m: [], idx: -1, tok: 0 }, index: null, indexP: null, termHits: null, diff: null, flash: null, ocr: new Map(), scroll: null, thAct: null });
    this.pagesEl = document.createElement('div'); this.pagesEl.className = 'pages';
    this.thumbsEl = document.createElement('div'); this.thumbsEl.className = 'thumbs';
    this.attach(P);
  }
  attach(P) {
    this.pane = P; this.io?.disconnect(); this.visThumbs.clear();
    this.io = new IntersectionObserver(ents => { for (const en of ents) { const i = +en.target.dataset.i; if (en.isIntersecting) this.visThumbs.add(i); else this.visThumbs.delete(i); } this.pane.schedule(); }, { root: P.thumbBox, rootMargin: '300px 0px' });
    for (const th of this.thumbsEl.children) this.io.observe(th);
  }
  get name() { return this.entry?.name || '새 탭'; }
}

class Pane {
  constructor(i) {
    this.el = document.createElement('section'); this.el.className = 'pane';
    $('#panes').append(this.el);
    this.el.innerHTML = PANE_HTML;
    const q = s => $(s, this.el);
    applyPMode(this.el); sideResizer($('.side-rz', this.el));
    Object.assign(this, { view: q('.view'), emptyEl: q('.empty'), side: q('.side'), thumbBox: q('.tpane.thumbs'), thbar: q('.thbar'), hlsEl: q('.tpane.hls'), tocEl: q('.tpane.toc'), fname: q('.fname'), fbtn: q('.fbtn'), fmenu: q('.fmenu'), ffilter: q('.ffilter'), flist: q('.flist'), pnum: q('.pnum'), ptot: q('.ptot'), zsel: q('.zsel'), dirtyEl: q('.dirty'), sbar: q('.sbar'), sq: q('.sq'), scount: q('.scount'), loadEl: q('.loading'), ltext: q('.ltext'), lcancel: q('.lcancel'), hcount: q('.hcount'), mmenu: q('.mmenu'), saveBtn: q('.b-save'), tabbar: q('.tabbar'), notice: q('.notice') });
    this.tabs = []; this.t = null; this.lastFit = 'width'; this._quiet = 0; this.busy = false;
    this.sideOn = LS.get('side' + i, innerWidth > 900);
    this.el.classList.toggle('noside', !this.sideOn);
    this.sideTab = 'thumbs';
    this.setIndex(i);
    this.bind();
    this.showEmpty(true);
    this.renderList();
  }
  setIndex(i) { this.i = i; this.el.setAttribute('aria-label', `창 ${i + 1}`); $('.pno', this.el).textContent = i + 1; }
  get others() { return panes.filter(q => q !== this); }
  get doc() { return this.t?.doc || null; }

  bind() {
    const q = s => $(s, this.el);
    this.el.addEventListener('pointerdown', () => setActive(this.i), true);
    q('.b-side').onclick = () => this.toggleSide();
    this.fbtn.onclick = () => this.fmenu.hidden ? this.openMenu() : this.closeMenu();
    this.ffilter.oninput = () => this.fillMenu();
    this.ffilter.onkeydown = e => this.menuKey(e);
    this.flist.onclick = e => { const it = e.target.closest('[data-k]'); if (it) { this.closeMenu(); this.open(ENTRIES.get(it.dataset.k)); } };
    q('.b-pick').onclick = q('.b-pick2').onclick = () => { this.closeMenu(); pickFiles(this); };
    q('.b-folder').onclick = q('.b-folder2').onclick = () => { this.closeMenu(); pickFolder(this); };
    q('.b-sample').onclick = () => openSamples();
    q('.b-prev').onclick = () => this.go(this.t ? this.t.cur - 1 : 0);
    q('.b-next').onclick = () => this.go(this.t ? this.t.cur + 1 : 0);
    this.pnum.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); this.jumpInput(); } else if (e.key === 'Escape') { this.updPage(); this.view.focus(); } };
    this.pnum.onchange = () => this.jumpInput();
    this.pnum.onfocus = () => this.pnum.select();
    q('.b-zin').onclick = () => this.zoomStep(1);
    q('.b-zout').onclick = () => this.zoomStep(-1);
    this.zsel.onchange = () => { const v = this.zsel.value; if (v === 'width' || v === 'page') this.setFit(v); else if (v !== 'cur') this.setScale(+v); };
    q('.b-rot').onclick = () => this.rotate();
    q('.b-find').onclick = () => this.sbar.hidden ? this.openSearch() : this.closeSearch();
    this.saveBtn.onclick = () => this.save();
    q('.b-print').onclick = () => printDialog(this);
    q('.b-more').onclick = () => { const h = this.mmenu.hidden; closeMenus(); this.mmenu.hidden = !h; };
    this.mmenu.onclick = e => { const b = e.target.closest('[data-m]'); if (!b) return; this.mmenu.hidden = true; this.menuAct(b.dataset.m); };
    this.sq.addEventListener('input', () => { clearTimeout(this._sqT); this._sqT = setTimeout(() => this.runSearch(this.sq.value), 260); });
    this.sq.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); this.step(e.shiftKey ? -1 : 1); } else if (e.key === 'Escape') { e.stopPropagation(); this.closeSearch(); } };
    q('.b-snext').onclick = () => this.step(1);
    q('.b-sprev').onclick = () => this.step(-1);
    q('.b-sclose').onclick = () => this.closeSearch();
    q('.b-sother').onclick = () => { const v = this.sq.value; if (!v.trim()) return; const os = this.others.filter(o => o.doc); if (!os.length) { toast('다른 창에 열린 문서가 없습니다'); return; } os.forEach(o => o.openSearch(v, false)); };
    q('.tabs').onclick = e => { const b = e.target.closest('[data-t]'); if (b) this.setSideTab(b.dataset.t); };
    this.thumbBox.addEventListener('click', e => { const th = e.target.closest('.th'); if (th) this.thumbClick(+th.dataset.i, e); const a = e.target.closest('[data-ta]'); if (a) this.thumbAct(a.dataset.ta); });
    this.hlsEl.onclick = e => this.listClick(e);
    this.tocEl.onclick = e => this.tocClick(e);
    this.tabbar.addEventListener('click', e => { const x = e.target.closest('[data-x]'); if (x) { const t = this.tabs.find(t => t.id === x.dataset.x); if (t) this.closeTab(t); return; } const b = e.target.closest('[data-tab]'); if (b) this.switchTo(this.tabs.find(t => t.id === b.dataset.tab)); if (e.target.closest('.tadd')) pickFiles(this); });
    this.tabbar.addEventListener('auxclick', e => { const b = e.target.closest('[data-tab]'); if (b && e.button === 1) { const t = this.tabs.find(t => t.id === b.dataset.tab); if (t) this.closeTab(t); } });
    this.notice.onclick = e => { const a = e.target.closest('[data-n]'); if (!a) return; const n = a.dataset.n; if (n === 'ocr') ocrDialog(this); else if (n === 'x') { this.notice.hidden = true; if (this.t) this.t.noticeOff = true; } else if (n.startsWith('sp-')) specAct(this, n); else mailAct(this, n); };
    this.view.addEventListener('scroll', () => this.onScroll(), { passive: true });
    this.view.addEventListener('wheel', e => { if ((e.ctrlKey || e.metaKey) && this.doc) { e.preventDefault(); this.zoomAt(e.deltaY < 0 ? 1.1 : 1 / 1.1, e); } }, { passive: false });
    this.initPinch();
    this.view.addEventListener('pointerdown', e => this.onDown(e));
    this.view.addEventListener('click', e => { const g = e.target.closest('.ntag, .nbox'); if (g && this.t?.entry?.spec) specFind(this.t, g.dataset.c); });
    this.nleg = $('.nleg', this.el); specBind(this);
    this.view.addEventListener('pointerup', e => this.onUp(e));
    this.el.addEventListener('dragover', e => { if ([...e.dataTransfer.types].includes('Files')) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; this.el.classList.add('drag'); } });
    this.el.addEventListener('dragleave', e => { if (!this.el.contains(e.relatedTarget)) this.el.classList.remove('drag'); });
    this.el.addEventListener('drop', e => { e.preventDefault(); this.el.classList.remove('drag'); onDrop(this, e); });
    this.ro = new ResizeObserver(() => { const t = this.t; if (!t?.doc) return; if (t._hidPos && this.view.clientHeight) { const hp = t._hidPos; t._hidPos = null; this.setPos(hp); } if (t.fit) { clearTimeout(this._rT); this._rT = setTimeout(() => this.setFit(t.fit, true), 90); } else this.schedule(); });
    this.ro.observe(this.view);
  }

  /* --- tabs --- */
  renderTabbar() {
    tabPanelChanged(); stripChanged();
    this.tabbar.hidden = this.tabs.length < 2;
    this.tabbar.innerHTML = this.tabs.map(t => `<div class="tb1${t === this.t ? ' on' : ''}" data-tab="${t.id}" title="${esc((t.entry?.path || '') + t.name)}&#10;끌어서 순서 바꾸기 · 다른 창에 놓으면 그 창으로 옮김"><span class="tn1">${esc(t.name)}</span>${t.dirty ? '<i class="tdot"></i>' : ''}<button class="tx" data-x="${t.id}" title="탭 닫기" aria-label="탭 닫기">${icon('x', 'sm')}</button></div>`).join('') + `<button class="tadd" title="새 탭으로 파일 열기" aria-label="새 탭으로 파일 열기">${icon('plus', 'sm')}</button>`;
  }
  /* move a tab within this pane, or bring a tab over from another pane (idx: position in this.tabs, default end) */
  moveTabTo(t, idx = this.tabs.length) {
    const from = t.pane;
    if (from === this) {
      const k = this.tabs.indexOf(t); if (k < 0) return false;
      this.tabs.splice(k, 1); if (idx > k) idx--; this.tabs.splice(clamp(idx, 0, this.tabs.length), 0, t);
      this.renderTabbar(); return true;
    }
    if (t.loading) { toast('파일을 여는 중에는 옮길 수 없습니다'); return false; }
    const dup = t.entry && !t.entry.isNew && this.findTab(t.entry);
    if (dup) { this.switchTo(dup); toast('이 창에 같은 파일이 이미 열려 있습니다'); return false; }
    if (S.cmp && (S.cmp.ta === t || S.cmp.tb === t)) endCompare();
    hidePops();
    const k = from.tabs.indexOf(t);
    if (t === from.t) {
      const nx = from.tabs[k + 1] || from.tabs[k - 1];
      if (nx) from.switchTo(nx);
      else { t.scroll = { top: from.view.scrollTop, left: from.view.scrollLeft }; t.pagesEl.remove(); t.thumbsEl.remove(); from.t = null; from.showEmpty(true); from.sbar.hidden = true; from.afterSwitch(); }
    }
    from.tabs.splice(from.tabs.indexOf(t), 1); from.renderTabbar();
    const blank = this.t && !this.t.doc && !this.t.loading ? this.t : null;
    t.attach(this);
    this.tabs.splice(clamp(idx, 0, this.tabs.length), 0, t);
    this.switchTo(t);
    if (blank) { this.tabs.splice(this.tabs.indexOf(blank), 1); blank.io.disconnect(); this.renderTabbar(); }
    resetSyncBase(); updTitle();
    return true;
  }
  findTab(e) {
    if (e.mkey) return this.tabs.find(t => t.entry?.mkey === e.mkey);
    return this.tabs.find(t => t.entry && !t.entry.isNew && !t.entry.mkey && ((e.native && t.entry.native === e.native) || (e.handle && t.entry.handle === e.handle) || (e.file && t.entry.file === e.file) || (!e.native && !e.handle && e.name === t.entry.name && (e.path || '') === (t.entry.path || '') && !e.bytes)));
  }
  switchTo(t) {
    if (!t || t === this.t) return;
    const old = this.t;
    if (old) { old.scroll = { top: this.view.scrollTop, left: this.view.scrollLeft }; old.pagesEl.remove(); old.thumbsEl.remove(); }
    hidePops();
    this.t = t;
    this.view.prepend(t.pagesEl); this.thumbBox.append(t.thumbsEl);
    this.showEmpty(!t.doc);
    this.sbar.hidden = !t.search.q; this.sq.value = t.search.raw || ''; this.scount.textContent = t.search.m.length ? `${t.search.idx + 1} / ${t.search.m.length}` : '';
    this.afterSwitch();
  }
  afterSwitch() {
    const t = this.t;
    this.fname.textContent = t?.doc ? t.name : '파일 선택'; this.fbtn.title = t?.entry ? (t.entry.path || '') + t.name : '파일 선택';
    $('[data-m="matt"]', this.mmenu).hidden = !MAILS.get(t?.entry?.mailId)?.atts.length;
    $('[data-m="msaveset"]', this.mmenu).hidden = !t?.entry?.mailId;
    $('[data-m="spec"]', this.mmenu).hidden = !!t?.entry?.spec; $('[data-m="ntag"]', this.mmenu).hidden = $('[data-m="nlist"]', this.mmenu).hidden = !t?.entry?.spec;
    this.ptot.textContent = '/ ' + (t?.pages.length || 0);
    this.setDirtyUI(); this.renderTabbar(); this.renderList(); this.renderToc(); this.renderThbar(); this.updZoom(); this.showNotice();
    if (t?.doc) {
      if (t.scroll) { this.view.scrollTop = t.scroll.top; this.view.scrollLeft = t.scroll.left; }
      if (t.fit) this.setFit(t.fit, true);
      this.updPage();
      for (let i = 0; i < t.pages.length; i++) if (t.pages[i].tlEl) this.drawMarks(t, i);
      this.schedule();
    } else this.pnum.value = '–';
    updTitle();
  }
  newTab(entry) {
    const t = new Tab(this, entry); this.tabs.push(t);
    if (this.tabs.length > 12) toast('탭이 많습니다. 쓰지 않는 탭을 닫으면 메모리를 아낄 수 있습니다', 3500);
    this.switchTo(t); return t;
  }
  async closeTab(t, force = false, quiet = false) {     // quiet: moved to another window, not 'closed'
    if (!force && t.dirty && !(await this.confirmDiscard(t))) return false;
    if (!quiet) rememberClosed(t, this);
    const k = this.tabs.indexOf(t);
    if (t === this.t) { const nx = this.tabs[k + 1] || this.tabs[k - 1]; if (nx) this.switchTo(nx); else { t.pagesEl.remove(); t.thumbsEl.remove(); this.t = null; this.showEmpty(true); this.sbar.hidden = true; this.afterSwitch(); } }
    this.tabs.splice(k, 1);
    if (S.cmp && (S.cmp.ta === t || S.cmp.tb === t)) endCompare();
    await this.unloadTab(t);
    this.renderTabbar(); updTitle();
    return true;
  }
  async unloadTab(t) {
    for (const p of t.pages) { p.task?.cancel(); if (p.canvas) p.canvas.width = 0; }
    t.io.disconnect(); t.pagesEl.textContent = ''; t.thumbsEl.textContent = '';
    const { doc, kill } = t; t.doc = null; t.pages = [];
    if (doc) { try { await doc.destroy(); } catch { } kill?.(); }
  }

  /* --- open / load --- */
  showLoad(txt, onCancel = null) { this.ltext.textContent = txt; this.loadEl.hidden = false; this.lcancel.hidden = !onCancel; this.lcancel.onclick = onCancel; }
  hideLoad() { this.loadEl.hidden = true; }
  showEmpty(v) { this.emptyEl.hidden = !v; this.el.classList.toggle('has-doc', !v); }
  async confirmDiscard(t = this.t) {
    const v = await dialog({ title: '저장하지 않은 표시', html: `<p><b>${esc(t.name)}</b>에 PDF로 저장하지 않은 표시가 있습니다.${t.entry?.isNew ? '' : ' 이 앱에는 자동 보관되어 같은 파일을 다시 열면 복원됩니다.'}</p>`, buttons: [{ label: '취소', value: null }, { label: '저장', value: 'save' }, { label: '닫고 계속', value: 'go', primary: true }] });
    if (v === 'save') { if (t !== this.t) this.switchTo(t); await this.save(); return !t.dirty; }
    return v === 'go';
  }
  async open(entry, opts = {}) {
    if (!entry) return null;
    if (!entry.mkey && isMailName(entry.name)) return openMailEntry(this, entry);
    if (!entry.mkey && !entry.make && !entry.img && isImgName(entry.name)) entry = imageEntry(entry);
    if (!entry.mkey && !entry.make && !entry.conv && isHtmlName(entry.name)) entry = htmlEntry(entry);
    if (!entry.mkey && !entry.make && !entry.conv && isHltName(entry.name)) entry = hltEntry(entry);
    const ex = this.findTab(entry); if (ex) { this.switchTo(ex); return ex; }
    let t = this.t && !this.t.doc && !this.t.loading ? this.t : this.newTab(entry);
    t.entry = entry; t.loading = true; t.restoreSnap = opts.snap || null; this.renderTabbar();
    this.showLoad(entry.loadMsg || '파일 읽는 중…');
    try {
      const bytes = await readEntry(entry);
      if (!isPdf(bytes)) throw new Error('PDF 형식이 아닙니다');
      t.bytes = bytes;
      await this.loadDoc(t);
      addRecent(entry);
      if (opts.dirty) { t.dirty = true; this.setDirtyUI(); }
      return t;
    } catch (e) {
      if (e?.name !== 'Cancel') toast('열 수 없습니다: ' + (e?.message || e), 4500);
      t.loading = false;
      if (!t.doc) await this.closeTab(t, true);
      return null;
    } finally { t.loading = false; if (t === this.t) this.hideLoad(); }
  }
  async scanPages(t, doc, found) {
    const n = doc.numPages, pages = new Array(n); let done = 0;
    await pool(n, 6, async k => {
      const p = await doc.getPage(k + 1); pages[k] = p;
      if (found) {
        const anns = await p.getAnnotations({ intent: 'display' }).catch(() => []);
        for (const a of anns) if (KIND_OF[a.subtype] && /^\d+R\d*$/.test(a.id) && !(a.annotationFlags & 0x22)) found.push(fromAnnot(a, k));
      }
      if (++done % 25 === 0 && t === this.t) this.showLoad(`쪽 정보 읽는 중… ${done}/${n}`);
    });
    return pages;
  }
  async loadDoc(t) {
    if (t === this.t) this.showLoad('문서 여는 중…');
    let { doc, kill } = await openPdf(t.bytes, t.name);
    const meta = await doc.getMetadata().catch(() => null);
    t.encrypted = !!meta?.info?.EncryptFilterName;
    t.sheet = /pdv:sheet/.test(String(meta?.info?.Keywords || ''));
    t.fp = doc.fingerprints?.[0] || '';
    let found = [];
    let pages = await this.scanPages(t, doc, found);
    if (found.length && !t.encrypted) {
      try {
        if (t === this.t) this.showLoad('기존 표시 불러오는 중…');
        const nd = await openPdf(await stripAnnots(t.bytes, new Set(found.map(h => h.ref))), t.name);
        await doc.destroy(); kill();
        ({ doc, kill } = nd);
        pages = await this.scanPages(t, doc, null);
      } catch (e) { console.warn(e); found = []; t.noImport = true; }
    } else if (found.length) { found = []; t.noImport = true; }
    Object.assign(t, { doc, kill, hls: found });
    this.buildPages(t, pages);
    if (t.sheet) for (const p of t.pages) p.scan = false;   // the app's own layouts (pictures of text + a text layer) are not scans: no re-levelling
    if (!t.entry.sample && !t.entry.isNew) {
      const d = await IDB.get(draftKey(t));
      if (d?.hls && !t.restoreSnap) { t.hls = d.hls; t.removed = new Set(d.removed || []); t.dirty = true; toast(`저장하지 않았던 표시 ${d.hls.length}개를 복원했습니다`, 4000); }   // marks handed over (reopen, new window) win
      const oc = await IDB.get('ocr:' + t.fp);
      if (oc?.pages) { for (const [i, tc] of oc.pages) if (t.pages[i]) t.ocr.set(+i, tc); t.ocrLangs = oc.langs; }
    }
    if (t.restoreSnap) { t.hls = t.restoreSnap.hls.map(h => ({ ...h })); t.removed = new Set(t.restoreSnap.removed || []); t.dirty = true; t.restoreSnap = null; }
    if (t.entry.isNew && !t.entry.view) t.dirty = true;   // a drawings-only view (명세서 도면 나눠 보기) is not unsaved work until it is marked
    if (t === this.t) {
      this.showEmpty(false);
      this.setFit(t.fit || 'width');
      this.view.scrollTop = 0;
    }
    this.afterSwitch();
    loadOutline(t);
    this.fillTexts(t);
    afterDocLoad(t);
    if (t.noImport) toast('보안 설정된 PDF라 기존 표시는 보기만 가능합니다', 4500);
  }

  /* --- pages & layout --- */
  buildPages(t, proxies) {
    t.pagesEl.textContent = ''; t.thumbsEl.textContent = '';
    t.pages = proxies.map((proxy, i) => {
      const el = document.createElement('div'); el.className = 'page'; el.dataset.i = i;
      el.innerHTML = '<div class="hl"></div><div class="ml"></div>';
      t.pagesEl.append(el);
      const th = document.createElement('button'); th.type = 'button'; th.className = 'th'; th.dataset.i = i;
      th.innerHTML = `<div class="tc"><div class="thl"></div></div><span class="tn">${i + 1}</span>`;
      t.thumbsEl.append(th); t.io.observe(th);
      return { proxy, el, hl: el.firstChild, ml: el.children[1], th, tc: null, tcP: null, canvas: null, tlEl: null, tl: null, stale: true, task: null, thumbDone: false, vp: null, vp1: null };
    });
    this.thumbAspect(t);
  }
  thumbAspect(t) { t.pages.forEach((p, i) => { const v = this.vpOf(t, i, 1); $('.tc', p.th).style.aspectRatio = `${v.width} / ${v.height}`; p.vp1 = v; }); }
  vpOf(t, i, scale = t.scale) { const p = t.pages[i]; return p.proxy.getViewport({ scale, rotation: (p.proxy.rotate + t.rot) % 360 }); }
  layout(t = this.t) {
    t.pagesEl.style.setProperty('--scale-factor', t.scale);
    for (let i = 0; i < t.pages.length; i++) {
      const p = t.pages[i], vp = this.vpOf(t, i); p.vp = vp;
      p.el.style.width = vp.width + 'px'; p.el.style.height = vp.height + 'px';
      if (p.task) { p.task.cancel(); p.task = null; }
      p.stale = true;
    }
    t.tops = t.pages.map(p => p.el.offsetTop);
    this.redrawAll(t);
    for (const p of t.pages) p.ml.textContent = '';
  }
  pageAt(y, t = this.t) { const a = t.tops; let lo = 0, hi = a.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (a[m] <= y) lo = m; else hi = m - 1; } return Math.max(0, lo); }
  getPos(ay = 0) {
    const t = this.t, v = this.view;
    if (!v.clientHeight || !t.tops.length || !t.pages[0]?.vp) return t._hidPos || { i: t.cur, f: 0, x: 0.5 };   // hidden by the layout, or not laid out yet
    const y = v.scrollTop + ay, i = this.pageAt(y), h = t.pages[i].vp.height + GAP, mx = v.scrollWidth - v.clientWidth;
    return { i, f: (y - t.tops[i]) / h, x: mx > 0 ? v.scrollLeft / mx : 0.5 };
  }
  setPos(pos, ay = 0) {
    const t = this.t, v = this.view, i = clamp(pos.i, 0, t.pages.length - 1);
    if (!v.clientHeight || !t.tops.length || !t.pages[i]?.vp) { t._hidPos = { i, f: pos.f, x: pos.x }; t.cur = i; stripChanged(); return; }   // applied when the pane is laid out
    const h = t.pages[i].vp.height + GAP;
    v.scrollTop = t.tops[i] + pos.f * h - ay;
    const mx = v.scrollWidth - v.clientWidth; if (mx > 0) v.scrollLeft = pos.x * mx;
  }
  go(i, y = null) {
    const t = this.t; if (!t?.doc) return;
    i = clamp(i, 0, t.pages.length - 1);
    if (!this.view.clientHeight || !t.tops.length) { t._hidPos = { i, f: 0, x: 0.5 }; t.cur = i; stripChanged(); return; }
    this.view.scrollTop = t.tops[i] - GAP / 2 + (y == null ? 0 : y - this.view.clientHeight / 3);
    t.cur = i; this.updPage();
  }
  async scrollToOff(t, i, off, len = 0, flash = true) {
    if (t !== this.t || !t.pages[i]) return;
    const tc = await textOf(t, i), p = t.pages[i];
    const it = tc.raw.items[itemAt(tc.st, off)];
    if (!this.view.clientHeight || !p.vp || !t.tops.length) {
      const y0 = it && p.vp ? p.vp.convertToViewportPoint(it.transform[4], it.transform[5])[1] / (p.vp.height + GAP) - 0.15 : 0;
      t._hidPos = { i, f: clamp(y0, 0, 1), x: 0.5 }; t.cur = i; stripChanged(); return;
    }
    const [x, y] = it ? p.vp.convertToViewportPoint(it.transform[4], it.transform[5]) : [0, 0];
    this.view.scrollTop = t.tops[i] + y - this.view.clientHeight * 0.35;
    const cw = this.view.clientWidth, px = p.el.offsetLeft + x;
    if (px < this.view.scrollLeft || px > this.view.scrollLeft + cw - 60) this.view.scrollLeft = px - cw / 3;
    t.cur = i; this.updPage();
    if (flash && len) { t.flash = { i, s: off, e: off + len }; if (p.tlEl) this.drawMarks(t, i); clearTimeout(t._flT); t._flT = setTimeout(() => { t.flash = null; if (t.pages[i]?.tlEl) this.drawMarks(t, i); }, 1700); }
  }
  onScroll() {
    if (!this.view.clientHeight) return;
    hidePops();
    const t = this.t; if (!t?.doc) return;
    const c = this.pageAt(this.view.scrollTop + this.view.clientHeight * 0.3);
    if (c !== t.cur) { t.cur = c; this.updPage(); }
    this.schedule();
    if (S.sync && performance.now() > this._quiet) for (const q of panes) if (q !== this) q.follow(this);
  }
  follow(src) {
    if (!this.doc || !src.doc) return;
    const p = src.getPos(), d = (S.syncBase[this.i] ?? 0) - (S.syncBase[src.i] ?? 0), t = this.t;
    let i = p.i + d, f = p.f;
    if (i < 0) { i = 0; f = 0; } else if (i >= t.pages.length) { i = t.pages.length - 1; f = 1; }
    this._quiet = performance.now() + 150;
    this.setPos({ i, f, x: p.x });
  }
  updPage() {
    const t = this.t; if (!t?.doc) return;
    if (document.activeElement !== this.pnum) this.pnum.value = t.cur + 1;
    stripChanged();
    const old = t.pages[t.thAct]; if (old) old.th.classList.remove('on');
    const p = t.pages[t.cur]; if (!p) return;
    p.th.classList.add('on'); t.thAct = t.cur;
    if (t.entry?.spec) specLegend(this);
    if (this.sideOn && this.sideTab === 'thumbs') { const b = this.thumbBox, top = p.th.offsetTop, bot = top + p.th.offsetHeight; if (top < b.scrollTop + 40) b.scrollTop = top - 48; else if (bot > b.scrollTop + b.clientHeight) b.scrollTop = bot - b.clientHeight + 8; }
  }

  /* --- zoom / rotate / side --- */
  updZoom() {
    const t = this.t, z = this.zsel, cur = z.querySelector('[value=cur]');
    if (!t || t.fit) { z.value = t?.fit || 'width'; cur.hidden = true; return; }
    const hit = [...z.options].find(o => +o.value && Math.abs(+o.value - t.scale) < 0.004);
    if (hit) { z.value = hit.value; cur.hidden = true; } else { cur.textContent = Math.round(t.scale * 100) + '%'; cur.hidden = false; z.value = 'cur'; }
  }
  setScale(s, ay = 0) {
    const t = this.t; if (!t?.doc) return;
    s = clamp(s, 0.2, 6); const pos = this.getPos(ay);
    t.scale = s; t.fit = null; this.lastFit = null;
    this.layout(); this.setPos(pos, ay); this.updZoom(); this.schedule();
  }
  setFit(mode, quiet) {
    const t = this.t; if (!t?.doc) return;
    const v = this.vpOf(t, t.cur, 1), W = this.view.clientWidth - 2 * GAP - 4, H = this.view.clientHeight - 2 * GAP;
    if (W < 40) return;
    let s = W / v.width; if (mode === 'page') s = Math.min(s, H / v.height);
    s = clamp(s, 0.2, 6);
    if (quiet && Math.abs(s - t.scale) < 0.002 && t.tops.length) { if (t._hidPos && t.pages[0].vp) { const hp = t._hidPos; t._hidPos = null; this.setPos(hp); } return; }
    const pos = t._hidPos || (t.tops.length && t.pages[0].vp ? this.getPos() : null); t._hidPos = null;
    t.scale = s; t.fit = mode; this.lastFit = mode;
    this.layout(); if (pos) this.setPos(pos); this.updZoom(); this.schedule();
  }
  zoomStep(d) { const t = this.t; if (!t) return; const s = t.scale; const n = d > 0 ? ZOOMS.find(v => v > s + 0.005) : [...ZOOMS].reverse().find(v => v < s - 0.005); this.setScale(n ?? s); }
  /* two-finger pinch on touch screens: preview with a CSS scale, then re-render at the new zoom around the fingers */
  initPinch() {
    const v = this.view; let G = null;
    const two = e => [e.touches[0], e.touches[1]].map(t => [t.clientX, t.clientY]);
    const dist = p => Math.hypot(p[0][0] - p[1][0], p[0][1] - p[1][1]) || 1;
    v.addEventListener('touchstart', e => {
      if (e.touches.length !== 2 || !this.t?.doc) return;
      const p = two(e), el = this.t.pagesEl, r = el.getBoundingClientRect();
      G = { el, d: dist(p), x: (p[0][0] + p[1][0]) / 2, y: (p[0][1] + p[1][1]) / 2, f: 1 };
      el.style.transformOrigin = `${G.x - r.left}px ${G.y - r.top}px`;
    }, { passive: true });
    v.addEventListener('touchmove', e => {
      if (!G || e.touches.length !== 2) return;
      e.preventDefault();
      const s = this.t.scale; G.f = clamp(dist(two(e)) / G.d, 0.2 / s, 6 / s);
      G.el.style.transform = `scale(${G.f.toFixed(4)})`;
    }, { passive: false });
    const end = e => {
      if (!G || e.touches.length >= 2) return;
      const { el, f, x, y } = G; G = null;
      el.style.transform = ''; el.style.transformOrigin = '';
      if (Math.abs(f - 1) > 0.02 && this.t?.doc) this.zoomAt(f, { clientX: x, clientY: y });
    };
    v.addEventListener('touchend', end); v.addEventListener('touchcancel', end);
  }
  zoomAt(f, e) {
    const r = this.view.getBoundingClientRect(), ay = e.clientY - r.top, ax = e.clientX - r.left, rx = (this.view.scrollLeft + ax) / this.view.scrollWidth;
    this.setScale(this.t.scale * f, ay);
    this.view.scrollLeft = rx * this.view.scrollWidth - ax;
  }
  rotate() {
    const t = this.t; if (!t?.doc) return;
    t.rot = (t.rot + 90) % 360;
    for (const p of t.pages) p.thumbDone = false;
    this.thumbAspect(t);
    const pos = this.getPos();
    if (t.fit) this.setFit(t.fit); else { this.layout(); this.setPos(pos); this.schedule(); }
  }
  toggleSide() { this.sideOn = !this.sideOn; this.el.classList.toggle('noside', !this.sideOn); LS.set('side' + this.i, this.sideOn); this.schedule(); if (this.sideOn) requestAnimationFrame(() => this.updPage()); updSidesBtn(); }
  setSideTab(name) {
    this.sideTab = name;
    $$('.tabs [data-t]', this.el).forEach(b => b.classList.toggle('on', b.dataset.t === name));
    this.thumbBox.hidden = name !== 'thumbs'; this.hlsEl.hidden = name !== 'hls'; this.tocEl.hidden = name !== 'toc';
    if (name === 'hls') this.renderList();
    if (name === 'toc') { this.renderToc(); const t = this.t; if (t?.doc && !t.index) buildIndex(t).then(() => { if (this.t === t) this.renderToc(); }); }
    if (!this.sideOn) this.toggleSide();
    this.schedule();
  }

  /* --- rendering --- */
  schedule() { if (this._raf || !this.doc) return; this._raf = requestAnimationFrame(() => { this._raf = 0; this.pump(); }); }
  async pump() {
    if (this.busy) return;
    const t = this.t; if (!t?.doc) return;
    const job = this.nextJob(t);
    if (!job) { this.cleanup(t); return; }
    this.busy = true;
    try { await job(); } catch (e) { if (e?.name !== 'RenderingCancelledException') console.warn(e); }
    this.busy = false;
    this.pump();
  }
  visRange(m, t = this.t) { const v = this.view, H = v.clientHeight; return [this.pageAt(Math.max(0, v.scrollTop - H * m), t), this.pageAt(v.scrollTop + H * (1 + m), t)]; }
  nextJob(t) {
    if (!t.pages.length || !t.tops.length) return null;
    for (const m of [0, 1]) {
      const [a, b] = this.visRange(m, t), order = [];
      for (let i = a; i <= b; i++) order.push(i);
      order.sort((x, y) => Math.abs(x - t.cur) - Math.abs(y - t.cur));
      for (const i of order) if (t.pages[i].stale) return () => this.renderPage(t, i);
    }
    if (this.sideOn && this.sideTab === 'thumbs') for (const i of [...t.visThumbs].sort((x, y) => x - y)) if (t.pages[i] && !t.pages[i].thumbDone) return () => this.renderThumb(t, i);
    return null;
  }
  async renderPage(t, i) {
    const p = t.pages[i], vp = this.vpOf(t, i), scale = t.scale, rot = t.rot;
    let k = window.devicePixelRatio || 1; if (vp.width * vp.height * k * k > MAX_PX) k = Math.sqrt(MAX_PX / (vp.width * vp.height));
    const cv = document.createElement('canvas'); cv.width = Math.max(1, Math.floor(vp.width * k)); cv.height = Math.max(1, Math.floor(vp.height * k));
    const task = p.proxy.render({ canvasContext: hiq(cv.getContext('2d', { alpha: false, willReadFrequently: !!(p.scan && SCAN.on) })), viewport: vp, transform: [cv.width / vp.width, 0, 0, cv.height / vp.height, 0, 0] });
    p.task = task;
    await task.promise;
    p.task = null;
    if (scale !== t.scale || rot !== t.rot) return;
    p.sharp = await sharpenIfScan(p, cv);
    if (scale !== t.scale || rot !== t.rot) return;
    if (p.canvas) { p.canvas.width = 0; p.canvas.replaceWith(cv); } else p.el.prepend(cv);
    p.canvas = cv; p.stale = false;
    await this.renderText(t, i, vp);
  }
  async renderText(t, i, vp) {
    const p = t.pages[i]; const tc = await textOf(t, i);
    if (p.stale || vp.scale !== t.scale) return;
    const div = document.createElement('div'); div.className = 'textLayer';
    const tl = new pdfjsLib.TextLayer({ textContentSource: tc.raw, container: div, viewport: vp });
    await tl.render();
    const eoc = document.createElement('div'); eoc.className = 'endOfContent'; div.append(eoc);
    if (p.tlEl) p.tlEl.replaceWith(div); else p.el.append(div);
    p.tlEl = div; p.tl = tl;
    if (t === this.t) this.drawMarks(t, i);
  }
  async renderThumb(t, i) {
    const p = t.pages[i], v1 = this.vpOf(t, i, 1), w = $('.tc', p.th).clientWidth || 112, vp = this.vpOf(t, i, w / v1.width), d = Math.min(2, window.devicePixelRatio || 1);
    const cv = document.createElement('canvas'); cv.width = Math.round(vp.width * d); cv.height = Math.round(vp.height * d);
    await p.proxy.render({ canvasContext: hiq(cv.getContext('2d', { alpha: false, willReadFrequently: !!(p.scan && SCAN.on) })), viewport: vp, transform: [d, 0, 0, d, 0, 0] }).promise;
    await sharpenIfScan(p, cv);
    const box = $('.tc', p.th), old = $('canvas', box);
    if (old) old.replaceWith(cv); else box.prepend(cv);
    p.thumbDone = true;
  }
  cleanup(t) {
    const [a, b] = this.visRange(2, t);
    for (let i = 0; i < t.pages.length; i++) {
      if (i >= a - 2 && i <= b + 2) continue;
      const p = t.pages[i];
      if (p.canvas) { p.canvas.width = 0; p.canvas.remove(); p.canvas = null; p.stale = true; }
      if (p.tlEl) { p.tlEl.remove(); p.tlEl = null; p.tl = null; p.ml.textContent = ''; }
    }
  }
  invalidateText(t, i) { const p = t.pages[i]; p.tc = null; p.tcP = null; p.stale = true; t.index = null; t.indexP = null; t.termHits = null; }

  /* --- drawing highlights and marks --- */
  cssToPdf(i, [x1, y1, x2, y2]) { const vp = this.t.pages[i].vp; const [a, b] = vp.convertToPdfPoint(x1, y1), [c, d] = vp.convertToPdfPoint(x2, y2); return [Math.min(a, c), Math.min(b, d), Math.max(a, c), Math.max(b, d)]; }
  drawHls(t, i, list = t.hls.filter(h => h.page === i)) {
    const p = t.pages[i]; if (!p) return;
    const box = (vp, R, k) => {
      let [x1, y1, x2, y2] = vp.convertToViewportRectangle(R); const l = Math.min(x1, x2), r = Math.max(x1, x2), tp = Math.min(y1, y2), bt = Math.max(y1, y2), h = bt - tp, w = r - l;
      if (k === 'hl') return [l, tp, w, h];
      const vertical = h > w * 2.5 && (t.rot + p.proxy.rotate) % 180 !== 0;
      const th = Math.max(1.5, (vertical ? w : h) * 0.09);
      if (vertical) return k === 'ul' ? [l, tp, th, h] : [l + w / 2 - th / 2, tp, th, h];
      return k === 'ul' ? [l, bt - th, w, th] : [l, tp + h / 2 - th / 2, w, th];
    };
    if (!list.length) { if (p.hl.firstChild) p.hl.textContent = ''; } else if (p.vp) {
      let html = '';
      for (const h of list) for (const R of h.rects) { const [l, tp, w, hh] = box(p.vp, R, h.k || 'hl'); html += `<div class="hb ${h.k || 'hl'}${h.id === selId ? ' sel' : ''}" style="left:${l}px;top:${tp}px;width:${w}px;height:${hh}px;background:${rgbCss(h.rgb)}"></div>`; }
      p.hl.innerHTML = html;
    }
    const v1 = p.vp1 || this.vpOf(t, i, 1); let th = '';
    for (const h of list) for (const R of h.rects) { const [l, tp, w, hh] = box(v1, R, h.k || 'hl'); th += `<i style="left:${l / v1.width * 100}%;top:${tp / v1.height * 100}%;width:${w / v1.width * 100}%;height:${Math.max(1.5, hh / v1.height * 100)}%;background:${rgbCss(h.rgb)}"></i>`; }
    $('.thl', p.th).innerHTML = th;
    $('.tn', p.th).innerHTML = `${i + 1}${list.length ? `<b>${list.length}</b>` : ''}`;
    if (t.ntag) this.drawTags(t, i);
  }
  drawTags(t, i) {   // 도면 부호 이름표 (43-spec)
    const p = t.pages[i]; if (!p) return;
    const html = tagHtml(t, i); if (!html && !p.nt) return;
    if (!p.nt) { p.nt = document.createElement('div'); p.nt.className = 'nt'; p.el.append(p.nt); }
    p.nt.innerHTML = html;
  }
  redrawAll(t = this.t) {
    if (!t) return;
    const by = new Map(); for (const h of t.hls) { if (!by.has(h.page)) by.set(h.page, []); by.get(h.page).push(h); }
    t.pages.forEach((p, i) => this.drawHls(t, i, by.get(i) || []));
    if (t === this.t) this.renderList();
  }
  drawMarks(t, i) {
    const p = t.pages[i]; if (!p) return;
    p.ml.textContent = '';
    if (!p.tl || !p.tc || t !== this.t) return;
    const specs = [], s = t.search;
    if (s.q && s.m.length) s.m.forEach((m, k) => { if (m.i === i) specs.push([m.s, m.e, 'qm' + (k === s.idx ? ' cur' : ''), '']); });
    if (t.termHits && S.termsOn) for (const term of S.terms) { if (!term.on) continue; for (const h of t.termHits.get(term.id) || []) if (h.i === i) specs.push([h.s, h.e, 'tm', `--tc:${rgbCss(term.c)}`]); }
    const d = t.diff?.get(i); if (d) for (const r of d) specs.push([r.s, r.e, `dm ${r.k}${S.cmp && r.ci === S.cmp.idx ? ' cur' : ''}`, '']);
    if (t.flash?.i === i) specs.push([t.flash.s, t.flash.e, 'fl', '']);
    if (!specs.length) return;
    const org = p.el.getBoundingClientRect(); let html = '';
    for (const [a, b, cls, st] of specs) for (const [x1, y1, x2, y2] of rangeRects(p.tc, p.tl.textDivs, a, b, org)) html += `<div class="${cls}" style="left:${x1 - 1}px;top:${y1}px;width:${x2 - x1 + 2}px;height:${y2 - y1}px;${st}"></div>`;
    p.ml.innerHTML = html;
  }
  redrawMarks(t = this.t) { if (!t || t !== this.t) return; for (let i = 0; i < t.pages.length; i++) if (t.pages[i].tlEl) this.drawMarks(t, i); }

  /* --- highlight editing --- */
  snap(label = '표시 바꾸기') { pushUndo(this.t, label); updUndoUI(); }
  changed(t = this.t) { this.redrawAll(t); t.dirty = true; this.setDirtyUI(); saveDraft(t); }
  // a snapshot that matches the marks as they are now (e.g. a note field that was focused but not changed) is skipped
  undo() { this.travel(this.t?.undoS, this.t?.redoS, '되돌릴 작업이 없습니다', '되돌렸습니다'); }
  redo() { this.travel(this.t?.redoS, this.t?.undoS, '다시 실행할 작업이 없습니다', '다시 실행했습니다'); }
  travel(from, to, none, done) {
    const t = this.t; if (!t || !from) return;
    const cur = undoState(t); let e; while ((e = from.pop()) && e.s === cur);
    if (!e) { toast(none); updUndoUI(); return; }
    to.push({ s: cur, l: e.l }); this.restore(e.s); toast(`${done} — ${e.l}`, 1600);
  }
  restore(s) { hidePops(); const [h, r] = JSON.parse(s); this.t.hls = h; this.t.removed = new Set(r); this.changed(); }
  addHls(list, label = list.length > 1 ? `표시 ${list.length}개 추가` : '표시 추가') { const t = this.t; if (!list.length) return; this.snap(label); for (const h of list) t.hls.push({ id: uid(), ref: null, mod: false, note: '', label: '', k: 'hl', text: '', ...h }); this.changed(); }
  hlFromSelection(ci, kind = S.kind) {
    const res = selRects(this); if (!res) return false;
    this.addHls(res.map(r => ({ page: r.i, rects: r.rects, rgb: [...COLORS[ci].rgb], text: r.text, k: kind })));
    getSelection().removeAllRanges(); hidePops();
    return true;
  }
  async addArea(i, R) {
    const t = this.t, h = { id: uid(), page: i, rects: [R], rgb: [...COLORS[S.color].rgb], k: 'hl', text: '', note: '', label: '', ref: null, mod: false, area: true };
    this.snap('영역 표시'); t.hls.push(h); this.changed();
    const tc = await textOf(t, i); h.text = textInRects(tc.raw, h.rects); this.renderList();
  }
  delHl(h) { const t = this.t; this.snap('표시 지우기'); t.hls = t.hls.filter(x => x.id !== h.id); if (h.ref) t.removed.add(h.ref); if (S.hlCur?.h.id === h.id) hidePops(); this.changed(); }
  editHl(h, patch) { this.snap(patch.rgb ? '색 바꾸기' : patch.k ? '표시 종류 바꾸기' : '표시 고치기'); Object.assign(h, patch); if (h.ref) h.mod = true; this.changed(); }
  clearAll() { const t = this.t; this.snap('표시 모두 지우기'); for (const h of t.hls) if (h.ref) t.removed.add(h.ref); t.hls = []; hidePops(); this.changed(); }
  hitHl(e) {
    const t = this.t, el = document.elementFromPoint(e.clientX, e.clientY), pageEl = el?.closest('.page');
    if (!pageEl || !this.view.contains(pageEl)) return null;
    const i = +pageEl.dataset.i, r = pageEl.getBoundingClientRect(), [x, y] = t.pages[i].vp.convertToPdfPoint(e.clientX - r.left, e.clientY - r.top);
    for (let k = t.hls.length - 1; k >= 0; k--) { const h = t.hls[k]; if (h.page === i && h.rects.some(R => x >= R[0] - 1 && x <= R[2] + 1 && y >= R[1] - 1 && y <= R[3] + 1)) return h; }
    return null;
  }
  onDown(e) {
    if (!this.doc) return;
    if (e.pointerType !== 'touch' && (e.button === 1 || (e.button === 0 && (S.mode === 'hand' || HAND.space)))) { this.startPan(e); return; }
    if (e.button !== 0) return;
    this._down = { x: e.clientX, y: e.clientY };
    if (e.target.closest('.ntag, .nbox')) return;
    const pageEl = e.target.closest('.page');
    if (S.mode === 'area' && pageEl) { e.preventDefault(); this.dragArea(e, pageEl); return; }
    e.target.closest('.textLayer')?.classList.add('selecting');
  }
  startPan(e) {   // 손 도구: 끄는 만큼 화면을 옮긴다 (함께 스크롤은 view의 scroll 이벤트로 그대로 따라감)
    e.preventDefault(); this._down = null; hidePops(); if (HAND.space) HAND.used = true;
    const v = this.view, x0 = e.clientX, y0 = e.clientY, sl = v.scrollLeft, st = v.scrollTop, R = document.documentElement;
    try { v.setPointerCapture(e.pointerId); } catch { }
    R.classList.add('panning');
    const move = ev => { v.scrollLeft = sl - (ev.clientX - x0); v.scrollTop = st - (ev.clientY - y0); };
    const up = () => { v.removeEventListener('pointermove', move); v.removeEventListener('pointerup', up); v.removeEventListener('pointercancel', up); R.classList.remove('panning'); };
    v.addEventListener('pointermove', move); v.addEventListener('pointerup', up); v.addEventListener('pointercancel', up);
  }
  onUp(e) {
    if (!this.doc || S.mode === 'area' || S.mode === 'hand' || !this._down || e.button !== 0) return;
    const moved = Math.hypot(e.clientX - this._down.x, e.clientY - this._down.y); this._down = null;
    setTimeout(() => {
      const sel = getSelection();
      if (sel && !sel.isCollapsed && this.view.contains(sel.anchorNode)) { if (S.mode === 'text') this.hlFromSelection(S.color); else showSelPop(this); return; }
      if (moved < 5) { const h = this.hitHl(e); if (h) showHlPop(this, h, e); else hidePops(); }
    }, 0);
  }
  dragArea(e, pageEl) {
    const i = +pageEl.dataset.i, box = document.createElement('div'); box.className = 'abox'; pageEl.append(box);
    const r0 = pageEl.getBoundingClientRect(), x0 = e.clientX - r0.left, y0 = e.clientY - r0.top; let R = null;
    const move = ev => { const r = pageEl.getBoundingClientRect(), x = clamp(ev.clientX - r.left, 0, r.width), y = clamp(ev.clientY - r.top, 0, r.height); R = [Math.min(x, x0), Math.min(y, y0), Math.max(x, x0), Math.max(y, y0)]; Object.assign(box.style, { left: R[0] + 'px', top: R[1] + 'px', width: R[2] - R[0] + 'px', height: R[3] - R[1] + 'px' }); };
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); box.remove(); if (R && R[2] - R[0] > 4 && R[3] - R[1] > 4) this.addArea(i, this.cssToPdf(i, R)); };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
  }
  async fillTexts(t = this.t) {
    const need = t.hls.filter(h => !h.text);
    for (const i of [...new Set(need.map(h => h.page))]) { if (!t.doc) return; const tc = await textOf(t, i); for (const h of need) if (h.page === i && !h.text) h.text = textInRects(tc.raw, h.rects); }
    if (need.length && t === this.t) this.renderList();
  }
  sorted(t = this.t) { const top = h => Math.max(...h.rects.map(R => R[3])), left = h => Math.min(...h.rects.map(R => R[0])); return [...t.hls].sort((a, b) => a.page - b.page || top(b) - top(a) || left(a) - left(b)); }
  renderList() {
    const t = this.t;
    this.hcount.textContent = t?.hls.length || 0;
    if (this.sideTab !== 'hls') return;
    if (!t?.hls.length) { this.hlsEl.innerHTML = `<p class="none">${t?.doc ? '아직 표시가 없습니다.<br>글자를 드래그한 뒤 색을 고르거나, 위의 바로 칠하기(H)를 켜 보세요.' : '열린 문서가 없습니다.'}</p>`; return; }
    const hs = this.sorted();
    let html = `<div class="hhead"><span>${hs.length}개</span><button class="btn sm" data-a="copy">${icon('copy')}복사</button><button class="btn sm" data-a="export">.md 저장</button><button class="btn sm" data-a="table">대비표</button></div>`, last = -1;
    for (const h of hs) {
      if (h.page !== last) { html += `<div class="hp">${h.page + 1}쪽</div>`; last = h.page; }
      html += `<div class="hi${h.id === selId ? ' sel' : ''}" data-id="${esc(h.id)}"><i class="k-${h.k || 'hl'}" style="--c:${rgbCss(h.rgb)}"></i>${h.label ? `<b class="lb">${esc(h.label)}</b>` : ''}<div class="ht">${esc(h.text || (h.area ? '영역 표시' : '…'))}</div>${h.note ? `<div class="hn">${esc(h.note)}</div>` : ''}<button class="ib sm hdel" data-del="${esc(h.id)}" title="삭제">${icon('x')}</button></div>`;
    }
    this.hlsEl.innerHTML = html;
  }
  listClick(e) {
    const t = this.t; if (!t) return;
    const a = e.target.closest('[data-a]'); if (a) { this.menuAct(a.dataset.a); return; }
    const d = e.target.closest('[data-del]'); if (d) { const h = t.hls.find(x => x.id === d.dataset.del); if (h) this.delHl(h); return; }
    const it = e.target.closest('.hi'); if (!it) return;
    const h = t.hls.find(x => x.id === it.dataset.id); if (h) this.reveal(h);
  }
  reveal(h) {
    const t = this.t, p = t.pages[h.page]; const [, y1, , y2] = p.vp.convertToViewportRectangle(h.rects[0]);
    this.go(h.page, Math.min(y1, y2));
    selId = h.id; this.drawHls(t, h.page); this.renderList();
    clearTimeout(this._selT); this._selT = setTimeout(() => { if (selId === h.id && !S.hlCur) { selId = null; this.drawHls(t, h.page); this.renderList(); } }, 1600);
  }
  markdown(t = this.t) {
    let s = `# ${t.name} — 표시 ${t.hls.length}개\n`, last = -1;
    for (const h of this.sorted(t)) {
      if (h.page !== last) { s += `\n## ${h.page + 1}쪽\n`; last = h.page; }
      s += `- ${h.label ? `[${h.label}] ` : ''}(${colorName(h.rgb)}${h.k && h.k !== 'hl' ? ' ' + KIND_NAME[h.k] : ''}) ${h.text || '[영역]'}\n`; if (h.note) s += `  - 메모: ${h.note}\n`;
    }
    return s;
  }
  async menuAct(m) {
    const t = this.t;
    if (m === 'newtab') { pickFiles(this); return; }
    if (m === 'addpane') { addPane(); return; }
    if (m === 'pfwd' || m === 'pback') { const to = this.i + (m === 'pfwd' ? -1 : 1); if (to < 0 || to >= panes.length) toast(panes.length < 2 ? '창이 하나뿐입니다' : `이미 맨 ${to < 0 ? '앞' : '뒤'} 창입니다`); else movePane(this, to); return; }
    if (m === 'closepane') { removePane(this); return; }
    if (m === 'detach') { detachOut({ type: 'pane', P: this }); return; }
    if (m === 'merge') { mergeDialog(this); return; }
    if (m === 'matt') { const M = MAILS.get(t?.entry?.mailId); if (M) attDialog(M); return; }
    if (m === 'msaveset') { mailSaveSettings(); return; }
    if (!t?.doc) { if (m !== 'close') toast('먼저 파일을 여세요'); return; }
    if (m === 'saveas') this.save(true);
    else if (m === 'undo') this.undo();
    else if (m === 'redo') this.redo();
    else if (m === 'ocr') ocrDialog(this);
    else if (m === 'spec') { t.specP = null; t.specInfo = null; specSplit(this, t); }
    else if (m === 'ntag') specAct(this, 'sp-tag');
    else if (m === 'nlist') specList(t);
    else if (m === 'extract') extractDialog(this);
    else if (m === 'table') tableDialog(this.i);
    else if (m === 'copy') { if (!t.hls.length) return toast('표시가 없습니다'); await this.fillTexts(); copyText(this.markdown()); }
    else if (m === 'print') printDialog(this);
    else if (m === 'export') { if (!t.hls.length) return toast('표시가 없습니다'); await this.fillTexts(); saveFile(stem(t.name) + '_표시.md', new TextEncoder().encode(this.markdown()), 'text/markdown', 'Markdown'); }
    else if (m === 'clear') { if (!t.hls.length) return; const v = await dialog({ title: '표시를 모두 지울까요?', html: `<p>${t.hls.length}개를 지웁니다. 실행 취소(Ctrl Z)로 되돌릴 수 있습니다.</p>`, buttons: [{ label: '취소', value: null }, { label: '모두 지우기', value: true, primary: true, danger: true }] }); if (v) this.clearAll(); }
    else if (m === 'close') this.closeTab(t);
  }

  /* --- dirty / save --- */
  setDirtyUI() { const t = this.t, v = !!t?.dirty; this.dirtyEl.hidden = !v; this.saveBtn.classList.toggle('hot', v); this.renderTabbar(); updTitle(); }
  async build(t = this.t) {
    const pd = await PL.PDFDocument.load(t.bytes, { updateMetadata: false });
    const ctx = pd.context, pgs = pd.getPages();
    const drop = new Set(t.removed); for (const h of t.hls) if (h.ref && h.mod) drop.add(h.ref);
    if (drop.size) for (const pg of pgs) { const an = pg.node.Annots(); if (!an) continue; for (let k = an.size() - 1; k >= 0; k--) { const it = an.get(k); if (it instanceof PL.PDFRef && drop.has(refKey(it))) an.remove(k); } }
    const made = [];
    for (const h of t.hls) {
      if (h.ref && !h.mod) continue;
      const pg = pgs[h.page]; if (!pg) continue;
      const ref = ctx.register(annotDict(ctx, pg.ref, h));
      let an = pg.node.Annots(); if (!an) { an = ctx.obj([]); pg.node.set(PL.PDFName.of('Annots'), an); }
      an.push(ref); made.push([h.id, refKey(ref)]);
    }
    return { out: await pd.save(), made };
  }
  async save(as = false) {
    const t = this.t;
    if (!t?.doc) { toast('열린 파일이 없습니다'); return; }
    if (t.encrypted) { await dialog({ title: 'PDF 안에 저장할 수 없는 문서', html: '<p>보안(암호화) 설정이 된 PDF라 파일 안에 표시를 넣을 수 없습니다.</p><p>표시는 이 앱에 자동 보관되고, 더보기 메뉴의 <b>표시 요약 저장</b>이나 <b>대비표</b>로 내보낼 수 있습니다.</p>' }); return; }
    if (!as && !t.dirty) { toast('저장할 변경 사항이 없습니다'); return; }
    const e = t.entry; let target = null;
    if (!as && canOverwrite(e)) {
      let c = S.overwrite ? 'over' : null;
      if (!c) {
        c = await dialog({ title: '원본 파일에 저장할까요?', html: `<p><b>${esc(e.name)}</b> 파일에 표시를 PDF 주석으로 덮어써 저장합니다. 아크로뱃 등 다른 뷰어에서도 보입니다.</p><label class="chk"><input type="checkbox" id="ow"> 이번 실행 동안 다시 묻지 않기</label>`, buttons: [{ label: '취소', value: null }, { label: '다른 이름으로', value: 'as' }, { label: '덮어쓰기', value: 'over', primary: true }] });
        if (c === 'over' && dialog.form.ow) S.overwrite = true;
      }
      if (c === 'as') as = true;
      else if (c !== 'over') return;
      else if (e.handle && !(await perm(e.handle, 'readwrite'))) { toast('파일 쓰기 권한이 없어 저장하지 못했습니다', 4000); return; }
      else target = { over: true };
    }
    if (!target) target = await pickSaveTarget(e.isNew ? e.name : stem(e.name) + (as ? '_사본' : '_표시') + '.pdf');
    if (!target) return;
    this.showLoad('저장 중…');
    try {
      const b = await this.build(t);
      if (target.over) await overwrite(e, b.out); else await writeTarget(target, b.out, 'application/pdf');
      const oldKey = draftKey(t);
      t.bytes = b.out;
      const map = new Map(b.made); for (const x of t.hls) { if (map.has(x.id)) x.ref = map.get(x.id); x.mod = false; }
      t.removed.clear(); t.undoS = []; t.redoS = []; updUndoUI();
      if (target.handle || target.native) { t.entry = { name: target.name, handle: target.handle, native: target.native, path: '' }; addRecent(t.entry); }
      t.dirty = false; this.afterSwitch(); IDB.del(oldKey);
      toast(target.download ? '표시가 들어간 PDF를 내려받았습니다' : `${t.name}에 저장했습니다`, 3500);
    } catch (err) {
      if (err?.code === 'declined') toast('저장을 취소했습니다');
      else toast('저장하지 못했습니다: ' + (err?.message || err?.code || err), 5000);
    } finally { this.hideLoad(); }
  }

  /* --- file dropdown --- */
  openMenu() { closeMenus(); this.fmenu.hidden = false; this.ffilter.value = ''; this.fillMenu(); if (matchMedia('(pointer:fine)').matches) this.ffilter.focus(); }
  closeMenu() { this.fmenu.hidden = true; }
  fillMenu() {
    const q = this.ffilter.value.trim().toLowerCase();
    const ok = e => !q || ((e.path || '') + e.name).toLowerCase().includes(q);
    const openNames = new Set(this.tabs.filter(t => t.doc).map(t => (t.entry.path || '') + t.name));
    const item = e => `<button class="fi${openNames.has((e.path || '') + e.name) ? ' cur' : ''}" data-k="${keyOf(e)}" role="option"><span class="fn">${esc(e.name)}</span>${e.path ? `<span class="fp">${esc(e.path)}</span>` : ''}</button>`;
    let html = '';
    if (S.dir) { const fs = S.dir.files.filter(ok); html += `<div class="fh">${icon('folder', 'sm')}<b>${esc(S.dir.name)}</b><span>${S.dir.files.length}개</span></div>` + (fs.length ? fs.slice(0, 600).map(item).join('') : `<div class="fe">${q ? '일치하는 파일이 없습니다' : '이 폴더에 PDF가 없습니다'}</div>`); }
    const inDir = e => S.dir?.files.some(f => f.name === e.name && (f.path || '') === (e.path || ''));
    const rs = S.recent.filter(e => ok(e) && !inDir(e));
    if (rs.length) html += `<div class="fh">${icon('clock', 'sm')}<b>최근 연 파일</b></div>` + rs.map(item).join('');
    if (!html) html = `<div class="fe">폴더를 선택하면 그 안의 PDF(하위 폴더 포함)가 여기에 나열됩니다.</div>`;
    this.flist.innerHTML = html; this.menuIdx = -1;
  }
  menuKey(e) {
    const its = $$('.fi', this.flist);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault(); if (!its.length) return;
      this.menuIdx = clamp((this.menuIdx ?? -1) + (e.key === 'ArrowDown' ? 1 : -1), 0, its.length - 1);
      its.forEach((b, k) => b.classList.toggle('act', k === this.menuIdx)); its[this.menuIdx].scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'Enter') { e.preventDefault(); (its[this.menuIdx] || its[0])?.click(); }
    else if (e.key === 'Escape') { e.stopPropagation(); this.closeMenu(); this.fbtn.focus(); }
  }

  /* --- search --- */
  openSearch(q, focus = true) {
    if (!this.doc) { if (focus) toast('먼저 파일을 여세요'); return; }
    this.sbar.hidden = false;
    if (q != null) { this.sq.value = q; this.runSearch(q); }
    if (focus) { this.sq.focus(); this.sq.select(); }
  }
  closeSearch() { const t = this.t; this.sbar.hidden = true; this.scount.textContent = ''; if (!t) return; t.search = { q: '', m: [], idx: -1, tok: t.search.tok + 1 }; this.redrawMarks(t); }
  async runSearch(raw) {
    const t = this.t; if (!t?.doc) return;
    const tok = t.search.tok + 1, q = compact(raw);
    t.search = { q, raw, m: [], idx: -1, tok };
    this.redrawMarks(t);
    if (!q) { this.scount.textContent = ''; return; }
    const m = [], n = t.pages.length;
    for (let i = 0; i < n; i++) {
      const tc = await textOf(t, i); if (tok !== t.search.tok) return;
      let from = 0, k; while ((k = tc.cs.indexOf(q, from)) !== -1) { m.push({ i, s: tc.cm[k], e: tc.cm[k + q.length - 1] + 1 }); from = k + q.length; }
      if (i % 15 === 14 && t === this.t) this.scount.textContent = `찾는 중 ${i + 1}/${n}`;
    }
    t.search.m = m;
    if (t !== this.t) return;
    if (!m.length) { this.scount.textContent = '결과 없음'; return; }
    const idx = m.findIndex(x => x.i >= t.cur); t.search.idx = idx < 0 ? 0 : idx;
    this.showMatch();
  }
  step(d) {
    const t = this.t; if (!t) return; const s = t.search;
    if (compact(this.sq.value) !== s.q) { this.runSearch(this.sq.value); return; }
    if (!s.m.length) return;
    s.idx = (s.idx + d + s.m.length) % s.m.length; this.showMatch();
  }
  async showMatch() {
    const t = this.t, s = t.search, mt = s.m[s.idx];
    this.scount.textContent = `${s.idx + 1} / ${s.m.length}`;
    await this.scrollToOff(t, mt.i, mt.s, 0, false);
    this.redrawMarks(t);
  }

  /* --- thumbnails: selection for extraction --- */
  thumbClick(i, e) {
    const t = this.t; if (!t?.doc) return;
    if (e.ctrlKey || e.metaKey) { t.thumbSel.has(i) ? t.thumbSel.delete(i) : t.thumbSel.add(i); t.selAnchor = i; }
    else if (e.shiftKey && t.selAnchor != null) { const [a, b] = [Math.min(t.selAnchor, i), Math.max(t.selAnchor, i)]; for (let k = a; k <= b; k++) t.thumbSel.add(k); }
    else { if (t.thumbSel.size) t.thumbSel.clear(); t.selAnchor = i; this.go(i); }
    this.renderThbar();
  }
  thumbAct(a) { const t = this.t; if (a === 'clear') t.thumbSel.clear(); else if (a === 'extract') extractDialog(this); this.renderThbar(); }
  renderThbar() {
    const t = this.t, n = t?.thumbSel.size || 0;
    t?.pages.forEach((p, i) => p.th.classList.toggle('sel', t.thumbSel.has(i)));
    this.thbar.hidden = !n;
    this.thbar.innerHTML = n ? `<span>${n}쪽 선택</span><button class="btn sm" data-ta="extract">추출</button><button class="btn sm" data-ta="clear">해제</button>` : '';
  }

  /* --- number index & outline panel --- */
  renderToc() {
    const t = this.t;
    if (!t?.doc) { this.tocEl.innerHTML = '<p class="none">열린 문서가 없습니다.</p>'; return; }
    const ix = t.index;
    let html = `<label class="chk tocopt"><input type="checkbox" class="jb"${S.jumpBoth ? ' checked' : ''}> 다른 창도 같은 번호로 이동</label>`;
    if (!ix) html += '<p class="none">번호를 찾는 중…</p>';
    else {
      html += `<div class="th2">청구항 <span>${ix.claims.length}</span></div>` + (ix.claims.length ? `<div class="chips">${ix.claims.map(c => `<button class="chip" data-j="c${c.n}">${c.n}</button>`).join('')}</div>` : '<p class="none">청구항 표시를 찾지 못했습니다.</p>');
      html += `<div class="th2">식별번호 <span>${ix.paras.length}</span></div>` + (ix.paras.length ? `<div class="chips">${ix.paras.map(c => `<button class="chip" data-j="p${c.n}">${esc(c.label)}</button>`).join('')}</div>` : '<p class="none">[0001] 같은 식별번호를 찾지 못했습니다.</p>');
    }
    html += `<div class="th2">책갈피</div>` + (t.outline.length ? t.outlineHtml : '<p class="none">이 문서에는 책갈피가 없습니다.</p>');
    this.tocEl.innerHTML = html;
  }
  tocClick(e) {
    const jb = e.target.closest('.jb'); if (jb) { S.jumpBoth = jb.checked; LS.set('jumpBoth', S.jumpBoth); return; }
    const j = e.target.closest('[data-j]'); if (j) { const v = j.dataset.j; jumpTo(this, v[0] === 'c' ? 'claim' : 'para', +v.slice(1), S.jumpBoth); return; }
    const o = e.target.closest('[data-o]'); if (o) gotoOutline(this, +o.dataset.o);
  }
  async jumpInput() {
    const v = this.pnum.value.trim(), t = this.t; if (!t?.doc || !v) { this.updPage(); return; }
    const j = parseJump(v);
    if (!j) { toast(S.pmode ? '쪽 번호, 식별번호(0012), 청구항(c3)을 입력하세요' : '쪽 번호를 입력하세요'); this.updPage(); return; }
    if (j.type === 'page') this.go(j.n - 1); else await jumpTo(this, j.type, j.n, S.jumpBoth);
    this.view.focus({ preventScroll: true });
  }
  showNotice() {
    const t = this.t;
    if (t?.doc && !t.noticeOff && t.entry?.mailId && mailNotice(this, t)) return;
    specLegend(this);
    if (t?.doc && !t.noticeOff && specNotice(this, t)) return;
    if (!t?.doc || t.noticeOff || !t.scanned) { this.notice.hidden = true; return; }
    const done = t.ocr.size;
    this.notice.hidden = false;
    this.notice.innerHTML = `${icon('scan')}<span>${done ? `글자 인식된 쪽 ${done}/${t.pages.length}` : '글자가 없는 스캔본으로 보입니다. 글자 인식(OCR)을 하면 선택·검색·표시를 쓸 수 있습니다.'}</span><button class="btn sm" data-n="ocr">글자 인식</button><button class="ib sm" data-n="x" title="닫기">${icon('x')}</button>`;
  }
}
