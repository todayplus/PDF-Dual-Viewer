/* PDF 듀얼뷰어 — web app (PWA) build only (window.PDV_WEB, served over https from GitHub Pages)
   - service worker: the app opens offline; a new version waits until the user reloads
   - install: Android/PC Chrome·Edge prompt, iPhone/iPad Safari instructions
   - PDFs shared from other apps (Android share sheet) and PDFs opened with the installed app (PC) */
const PWA = { prompt: null, reg: null };
const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isMobileUA = () => /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || isIOS();
const pwaOn = () => !NATIVE && !!window.PDV_WEB;

function pwaBar(html) {
  const bar = $('#updbar'); bar.innerHTML = html; bar.hidden = false;
}
function hidePwaBar() { const bar = $('#updbar'); if (bar.querySelector('[data-w]')) bar.hidden = true; }

/* how to install, per platform; uses the browser's own prompt where there is one */
async function installApp() {
  if (PWA.prompt) {
    const p = PWA.prompt; PWA.prompt = null; hidePwaBar();
    p.prompt(); const r = await p.userChoice.catch(() => null);
    if (r?.outcome !== 'accepted') LS.set('pwaAsk', Date.now());
    return;
  }
  if (isStandalone()) { toast('이미 앱으로 설치되어 실행 중입니다'); return; }
  const step = isIOS()
    ? `<ol class="pwa-steps"><li><b>Safari</b>로 이 주소를 엽니다.</li><li>아래쪽(아이패드는 위쪽)의 <b>공유</b> 버튼 <span class="kb">□↑</span>을 누릅니다.</li><li><b>홈 화면에 추가</b>를 고르고 <b>추가</b>를 누릅니다.</li></ol>`
    : /Android/i.test(navigator.userAgent)
      ? `<ol class="pwa-steps"><li><b>크롬</b>(또는 삼성 인터넷)으로 이 주소를 엽니다.</li><li>오른쪽 위 <b>⋮</b> 메뉴를 누릅니다.</li><li><b>앱 설치</b> 또는 <b>홈 화면에 추가</b>를 고릅니다.</li></ol>`
      : `<ol class="pwa-steps"><li><b>크롬</b> 또는 <b>엣지</b>로 이 주소를 엽니다.</li><li>주소창 오른쪽의 <b>설치</b> 아이콘을 누르거나, 메뉴 ⋮ → <b>앱 설치</b>(엣지: 앱 → 이 사이트를 앱으로 설치)를 고릅니다.</li></ol>`;
  dialog({ title: '앱으로 설치하기', html: `${step}<p class="tip">설치하면 홈 화면(바탕 화면) 아이콘으로 바로 열리고, 인터넷이 없어도 쓸 수 있습니다. 파일은 기기 밖으로 전송되지 않습니다.</p><p class="tip">주소: <b>${esc(location.origin + location.pathname)}</b></p>` });
}

/* ask once in a while, not on every visit */
function offerInstall() {
  if (isStandalone() || Date.now() - LS.get('pwaAsk', 0) < 30 * 864e5 || !$('#updbar').hidden) return;
  if (!PWA.prompt && !(isIOS() && isMobileUA())) return;
  pwaBar(`<svg class="i"><use href="#i-down"/></svg><span class="ub-t"><b>앱으로 설치</b>하면 홈 화면에서 바로 열고 인터넷 없이도 쓸 수 있습니다</span><span class="grow"></span>`
    + `<button class="btn sm pri" data-w="install">${PWA.prompt ? '설치' : '설치 방법'}</button><button class="btn sm" data-w="later">나중에</button>`);
}

/* a new version is installed and waiting: switch now if nothing is open, otherwise ask */
function swWaiting(w) {
  const busy = panes.some(P => P.tabs.some(t => t.doc && !t.entry?.sample));
  if (!busy) { w.postMessage('skipWaiting'); return; }
  pwaBar(`<svg class="i"><use href="#i-down"/></svg><span class="ub-t"><b>새 버전</b>이 준비됐습니다 <span class="ub-c">새로고침하면 적용됩니다 · 열린 문서는 다시 열어야 할 수 있습니다</span></span><span class="grow"></span>`
    + `<button class="btn sm pri" data-w="reload">새로고침</button><button class="btn sm" data-w="later">나중에</button>`);
  PWA.waiting = w;
}

/* PDFs handed over by the service worker (share sheet) */
async function takeShared() {
  const u = new URL(location.href); if (!u.searchParams.has('share')) return;
  u.searchParams.delete('share'); history.replaceState(null, '', u.pathname + (u.search || '') + u.hash);
  try {
    const c = await caches.open('pdv-share'), es = [];
    for (const k of await c.keys()) {
      const r = await c.match(k); if (!r) continue;
      const name = decodeURIComponent(r.headers.get('x-name') || '공유.pdf');
      es.push({ name, file: new File([await r.blob()], name, { type: 'application/pdf' }) });
      await c.delete(k);
    }
    const pdfs = es.filter(e => /\.pdf$/i.test(e.name) || e.file.type === 'application/pdf');
    if (!pdfs.length) { toast('공유받은 PDF가 없습니다'); return; }
    openList(panes.find(q => !q.doc && !q.t?.loading) || panes[S.active], pdfs);
  } catch (e) { console.warn(e); toast('공유받은 파일을 열지 못했습니다'); }
}

function initPwa() {
  if (!pwaOn()) return;
  document.documentElement.classList.toggle('standalone', isStandalone());
  $('#updbar').addEventListener('click', e => {
    const b = e.target.closest('[data-w]'); if (!b) return;
    const w = b.dataset.w;
    if (w === 'install') installApp();
    else if (w === 'later') { $('#updbar').hidden = true; if (!PWA.waiting) LS.set('pwaAsk', Date.now()); }
    else if (w === 'reload') { $('#updbar').hidden = true; PWA.waiting?.postMessage('skipWaiting'); }
  });
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); PWA.prompt = e; setTimeout(offerInstall, 4000); });
  addEventListener('appinstalled', () => { PWA.prompt = null; hidePwaBar(); toast('앱으로 설치했습니다. 홈 화면(바탕 화면)에서 열 수 있습니다', 4000); });
  if (isIOS()) setTimeout(offerInstall, 4000);
  // PDFs opened with the installed app (PC: "연결 프로그램"/drag onto the app icon)
  if ('launchQueue' in window) launchQueue.setConsumer(p => {
    const es = (p.files || []).filter(h => /\.pdf$/i.test(h.name)).map(h => ({ name: h.name, handle: h }));
    if (es.length) openList(panes.find(q => !q.doc && !q.t?.loading) || panes[S.active], es);
  });
  if (!('serviceWorker' in navigator) || !isSecureContext) return;
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (reloading || !PWA.hadCtl) return; reloading = true; location.reload(); });
  PWA.hadCtl = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js').then(reg => {
    PWA.reg = reg;
    if (reg.waiting && navigator.serviceWorker.controller) swWaiting(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      w?.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) swWaiting(w); });
    });
    const check = () => reg.update().catch(() => {});
    setInterval(check, 3 * 3600e3);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
  }).catch(e => console.warn('service worker', e));
  takeShared();
}
