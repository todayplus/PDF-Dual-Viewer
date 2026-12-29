/* ---------- tear a window off: drag a card, window number or tab out of the app (or 창 메뉴 → 새 창으로 꺼내기)
   and its documents open in a new app window, with their unsaved marks, page and zoom; they leave this window.
   Windows app: the main process opens the window and hands the documents over (pdvNative.detach / takeDetach).
   Browser / web app: window.open(?w=id), and the two windows trade the documents with postMessage. ---------- */
const MSG_TO = () => (location.protocol === 'file:' || !location.origin || location.origin === 'null' ? '*' : location.origin);   // file:// pages have an opaque origin
async function tabSnap(t, P) {
  const e = t.entry; if (!e || !t.doc) return null;
  const src = (e.conv || e.img) && e.orig ? e.orig : e;                 // a picture or HTML page is handed over as itself
  const d = { name: src.name, path: src.path || '', page: t.cur, fit: t.fit, scale: t.scale, active: t === P.t,
    snap: t.dirty || t.hls.length && e.isNew ? { hls: t.hls.map(h => ({ ...h })), removed: [...t.removed] } : null };
  if (!e.mkey && src.native) { d.native = src.native; return d; }
  if (!e.mkey && !e.isNew) { if (src.handle) d.handle = src.handle; else if (src.file) d.file = src.file; }
  try { const b = await readEntry(src); d.bytes = b instanceof Uint8Array ? b.slice() : new Uint8Array(b); } catch (er) { if (!d.handle && !d.file) return null; }
  if (e.isNew) d.isNew = true;
  if (e.mkey || e.isNew || e.norecent) d.norecent = true;
  if (e.kind && !e.conv) d.kind = e.kind;
  if (e.spec) { d.spec = e.spec; d.view = !!e.view; }
  return d;
}
function snapEntry(d) {
  const e = { name: d.name, path: d.path || '' };
  if (d.native) e.native = d.native; if (d.handle) e.handle = d.handle; if (d.file) e.file = d.file;
  if (d.bytes) e.bytes = d.bytes instanceof Uint8Array ? d.bytes : new Uint8Array(d.bytes);
  if (d.isNew) e.isNew = true; if (d.norecent) e.norecent = true; if (d.kind) e.kind = d.kind;
  if (d.spec) { e.spec = d.spec; if (d.view) e.view = true; }
  return e;
}
async function detachOut(src, sx, sy) {
  if (src.type === 'tab' && !src.t?.doc) return;
  const P = src.P, ts = src.type === 'tab' ? [src.t] : P.tabs.filter(t => t.doc);
  if (!ts.length) { toast('꺼낼 문서가 없습니다'); return; }
  const tabs = (await Promise.all(ts.map(t => tabSnap(t, P)))).filter(Boolean);
  if (!tabs.length) { toast('이 문서는 새 창으로 꺼낼 수 없습니다'); return; }
  const at = { x: Math.round(sx ?? (screenX + outerWidth / 2 - 300)), y: Math.round(sy ?? (screenY + 80)) };
  const ok = NATIVE?.detach ? await NATIVE.detach({ tabs }, at).catch(er => { console.warn(er); return false; }) : await detachWeb({ tabs }, at);
  if (!ok) { toast(NATIVE ? '새 창을 열지 못했습니다' : '새 창을 열지 못했습니다 — 브라우저가 팝업을 막았다면 주소창 오른쪽에서 이 사이트의 팝업을 허용해 주세요', 4500); return; }
  const F = S.fpane, A = panes[S.active];
  for (const t of ts) if (P.tabs.includes(t)) await P.closeTab(t, true, true);
  if (!P.tabs.some(t => t.doc) && panes.length > 2) await removePane(P);   // the last other window stays as an empty one
  if (panes.includes(F) && F !== S.fpane) showRight(F);
  if (panes.includes(A)) setActive(A.i);
  renderStrip(); tabPanelChanged();
  toast(`${ts.length > 1 ? `문서 ${ts.length}개를` : `${ts[0].name}을(를)`} 새 창으로 옮겼습니다`, 2600);
}
function detachWeb(pl, at) {
  return new Promise(res => {
    const id = uid(), W = Math.round(Math.min(outerWidth, screen.availWidth) * .85), H = Math.round(Math.min(outerHeight, screen.availHeight) * .85);
    const L = Math.max(screen.availLeft || 0, Math.min(at.x - 160, (screen.availLeft || 0) + screen.availWidth - W)), T = Math.max(screen.availTop || 0, Math.min(at.y - 30, (screen.availTop || 0) + screen.availHeight - H));
    let w = null;
    try { w = window.open(location.pathname + '?w=' + encodeURIComponent(id), 'pdv-' + id, `popup,width=${W},height=${H},left=${L},top=${T}`); } catch { }
    if (!w) { res(false); return; }
    let done = false;
    const end = ok => { if (done) return; done = true; removeEventListener('message', on); clearTimeout(tm); if (!ok) { try { w.close(); } catch { } } res(ok); };
    const on = ev => {
      if (ev.source !== w || ev.data?.w !== id) return;
      if (ev.data.pdv === 'hello') { try { w.postMessage({ pdv: 'take', w: id, payload: pl }, MSG_TO()); } catch (er) { console.warn(er); end(false); } }
      else if (ev.data.pdv === 'got') end(true);
    };
    const tm = setTimeout(() => end(false), 20000);
    addEventListener('message', on);
  });
}
/* the new window: get the documents and open them in its window 1 */
async function receiveDetached() {
  let pl = null;
  if (NATIVE?.takeDetach) pl = await NATIVE.takeDetach(DETACHED).catch(() => null);
  else if (window.opener) pl = await new Promise(res => {
    const tm = setTimeout(() => { removeEventListener('message', on); res(null); }, 15000);
    const on = ev => {
      if (ev.source !== window.opener || ev.data?.pdv !== 'take' || ev.data.w !== DETACHED) return;
      clearTimeout(tm); removeEventListener('message', on);
      try { window.opener.postMessage({ pdv: 'got', w: DETACHED }, MSG_TO()); } catch { }
      res(ev.data.payload);
    };
    addEventListener('message', on);
    try { window.opener.postMessage({ pdv: 'hello', w: DETACHED }, MSG_TO()); } catch { clearTimeout(tm); res(null); }
  });
  try { history.replaceState(null, '', location.pathname); } catch { }   // a reload is an ordinary window again
  if (!pl?.tabs?.length) { toast('옮길 문서를 받지 못했습니다', 3500); return; }
  const P = panes[0]; let front = null;
  for (const d of pl.tabs) {
    const t = await P.open(snapEntry(d), { snap: d.snap });
    if (!t?.doc) continue;
    if (P.t === t) {
      await new Promise(r => requestAnimationFrame(r));
      if (d.fit) P.setFit(d.fit); else if (d.scale) P.setScale(d.scale);
      if (d.page > 0 && d.page < t.pages.length) P.go(d.page);
    }
    if (d.active) front = t;
  }
  if (front && P.tabs.includes(front)) P.switchTo(front);
  setActive(0);
}
