/* ---------- updates (Windows app): check GitHub Releases at start, offer a one-click update ---------- */
const UP = { info: null, busy: false };

async function checkUpdate(manual = false) {
  if (!NATIVE?.updateCheck) { if (manual) toast('업데이트 확인은 윈도우 앱에서 됩니다'); return null; }
  if (manual) toast('업데이트 확인 중…');
  try {
    const info = await NATIVE.updateCheck(); UP.info = info;
    if (info.newer) showUpdateBar(info);
    else if (manual) toast(`최신 버전입니다 (v${info.current})`);
    return info;
  } catch (e) { if (manual) toast('업데이트를 확인하지 못했습니다: ' + (e?.message || e), 4000); return null; }
}

function showUpdateBar(info) {
  const bar = $('#updbar'); UP.info = info;
  bar.innerHTML = `<svg class="i"><use href="#i-down"/></svg><span class="ub-t">새 버전 <b>v${esc(info.latest)}</b>이 나왔습니다 <span class="ub-c">지금 v${esc(info.current)}</span></span><span class="grow"></span>`
    + `<button class="btn sm" data-u="notes">바뀐 점</button><button class="btn sm pri" data-u="go">지금 업데이트</button><button class="btn sm" data-u="later">나중에</button>`;
  bar.hidden = false;
}

function updateNotesHtml(info) {
  const lines = String(info.notes || '').split('\n').filter(l => /^\s*[-*]\s+/.test(l)).map(l => l.replace(/^\s*[-*]\s+/, ''));
  return lines.length ? `<ul class="ub-notes">${lines.map(l => `<li>${esc(l)}</li>`).join('')}</ul>` : '<p>바뀐 점 설명이 없습니다.</p>';
}

async function runUpdate() {
  const info = UP.info; if (!info || UP.busy) return;
  const open = panes.flatMap(P => P.tabs.filter(t => t.doc));
  const fresh = open.filter(t => t.dirty && t.entry?.isNew);
  const v = await dialog({
    title: `v${info.latest}(으)로 업데이트`,
    html: `${updateNotesHtml(info)}<p>새 버전을 내려받아 설치한 뒤 앱이 다시 열립니다. 지금 열려 있는 문서 ${open.length}개는 다시 열리고, 저장하지 않은 표시도 그대로 돌아옵니다.</p>`
      + (fresh.length ? `<p class="warn-t"><b>먼저 저장하세요:</b> 쪽 추출·합치기로 만든 새 문서 ${fresh.map(t => esc(t.name)).join(', ')}는 아직 파일이 아니라서 업데이트하면 사라집니다.</p>` : ''),
    buttons: [{ label: '취소', value: null }, { label: '업데이트', value: true, primary: true }]
  });
  if (!v) return;
  UP.busy = true; const before = S.closed.slice();
  const bar = $('#updbar'); bar.hidden = false;
  const say = t => { bar.innerHTML = `<svg class="i"><use href="#i-down"/></svg><span class="ub-t">${t}</span>`; };
  say('업데이트 내려받는 중…');
  NATIVE.onUpdateProgress?.(p => { if (UP.busy) say(p.pct >= 0 ? `업데이트 내려받는 중… ${p.pct}% <span class="ub-c">${(p.done / 1048576).toFixed(0)} / ${(p.total / 1048576).toFixed(0)} MB</span>` : '업데이트 내려받는 중…'); });
  try {
    // keep what is open: every open document goes to the closed-tab list (with its page and unsaved marks) and comes back after the restart
    for (const t of open) {
      rememberClosed(t, t.pane);
      if (t.dirty && t.entry && !t.entry.isNew && !t.entry.sample) await IDB.set(draftKey(t), { hls: t.hls, removed: [...t.removed], at: Date.now() });
    }
    LS.set('updReopen', open.map(t => t.entry?.native).filter(Boolean));
    const r = await NATIVE.updateInstall();
    if (r?.ok) { say(r.dry ? '업데이트 파일을 확인했습니다 (시험 실행)' : r.ui ? '설치 창을 열었습니다 — 안내에 따라 설치를 마치면 새 버전이 열립니다' : '설치 중… 잠시 후 새 버전으로 다시 열립니다'); return; }
    LS.set('updReopen', null); S.closed = before; saveClosed(); tabPanelChanged();
    if (r?.why === 'manual') { say('이 버전은 배포 페이지에서 직접 받아 설치하세요 (브라우저로 열었습니다)'); return; }
    say(`업데이트하지 못했습니다: ${esc(r?.why || '알 수 없는 오류')}`);
    bar.insertAdjacentHTML('beforeend', '<span class="grow"></span><button class="btn sm" data-u="page">배포 페이지 열기</button><button class="btn sm" data-u="later">닫기</button>');
  } catch (e) {
    LS.set('updReopen', null); S.closed = before; saveClosed(); tabPanelChanged(); say(`업데이트하지 못했습니다: ${esc(e?.message || e)}`);
  } finally { UP.busy = false; }
}

/* after an update: reopen what was open */
function reopenAfterUpdate() {
  const paths = LS.get('updReopen', null); if (!Array.isArray(paths) || !paths.length) return;
  LS.set('updReopen', null);
  const recs = S.closed.filter(r => r.entry.native && paths.includes(r.entry.native));
  if (recs.length) setTimeout(() => restoreClosed(recs).then(() => toast(`v${window.PDV_VERSION}(으)로 업데이트했습니다 — 열려 있던 문서 ${recs.length}개를 다시 열었습니다`, 4000)), 600);
}

function initUpdate() {
  $('#updbar').onclick = async e => {
    const b = e.target.closest('[data-u]'); if (!b) return;
    const u = b.dataset.u;
    if (u === 'later') $('#updbar').hidden = true;
    else if (u === 'go') runUpdate();
    else if (u === 'page') NATIVE?.updatePage?.();
    else if (u === 'notes') dialog({ title: `v${UP.info.latest}에서 바뀐 점`, html: updateNotesHtml(UP.info), buttons: [{ label: '닫기', value: null }, { label: '지금 업데이트', value: 'go', primary: true }] }).then(v => { if (v === 'go') runUpdate(); });
  };
  if (!NATIVE?.updateCheck) return;
  reopenAfterUpdate();
  if (LS.get('updAuto', true)) setTimeout(() => checkUpdate(false), 4000);
}
