# 메일 옆 자동 저장 시험
#  1) 윈도우 앱 흉내(가짜 pdvNative + 메모리 파일 시스템): eml 열기 → 본문 PDF·'이메일첨부파일' 저장, 표시 저장 → 다시 열기(복사본 없음, 표시 유지)
#  2) 웹(OPFS 폴더 핸들): '폴더 열기'로 연 폴더 안의 eml → 같은 폴더에 저장
import asyncio, json, os, base64, urllib.parse
from playwright.async_api import async_playwright
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
URL = 'file://' + urllib.parse.quote(os.path.join(ROOT, 'dist', 'local', 'PDF 듀얼뷰어.html'))
EML = '견적요청_첨부여러개.eml'
def J(x): print(json.dumps(x, ensure_ascii=False), flush=True)

FAKE = r'''localStorage.setItem('pdv.seen','true'); window.__log = [];
const FS = window.__FS = new Map(), DIRS = window.__DIRS = new Set(['C:\\메일', 'C:\\메일\\이메일첨부파일_없음']);
FS.set('C:\\메일\\EML', Uint8Array.from(atob('B64'), c => c.charCodeAt(0)));
DIRS.add('C:\\메일\\이메일첨부파일'); FS.set('C:\\메일\\이메일첨부파일\\메모.txt', new TextEncoder().encode('다른 메일의 메모'));   // same name, other content
const dirOf = p => p.slice(0, p.lastIndexOf('\\'));
const eq = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
window.pdvNative = {
  pending: async () => [], onOpenPaths: () => {}, print: async () => ({ ok: true }), openManual: async () => true, pathOf: () => '',
  read: async p => { __log.push(['read', p]); if (!FS.has(p)) throw new Error('ENOENT ' + p); return FS.get(p).slice(); },
  write: async (p, d) => { __log.push(['write', p, d.length]); FS.set(p, new Uint8Array(d)); return true; },
  openDialog: async () => ['C:\\메일\\EML'], saveDialog: async n => 'C:\\저장\\' + n,
  pickFolder: async () => 'C:\\첨부', scanFolder: async () => null, openWith: async () => true,
  showFolder: async d => { __log.push(['showFolder', d]); return true; },
  saveInto: async (dir, name, d, o = {}) => {
    if (o.mkdir) { if (!DIRS.has(dirOf(dir))) throw new Error('no parent'); DIRS.add(dir); }
    if (!DIRS.has(dir)) throw new Error('no dir ' + dir);
    const u = new Uint8Array(d), dot = name.lastIndexOf('.'), base = dot > 0 ? name.slice(0, dot) : name, ext = dot > 0 ? name.slice(dot) : '';
    let p = dir + '\\' + name;
    for (let k = 2; FS.has(p); k++) { if (o.same && eq(FS.get(p), u)) { __log.push(['same', p]); return { path: p, same: true }; } p = `${dir}\\${base} (${k})${ext}`; }
    FS.set(p, u); __log.push(['saveInto', p, u.length]); return { path: p, same: false };
  },
};'''

async def idle(pg):
    for _ in range(150):
        await pg.wait_for_timeout(400)
        if not await pg.evaluate("PDV.panes.some(P => !P.loadEl.hidden)"): break
    await pg.wait_for_timeout(800)

async def native(b):
    b64 = base64.b64encode(open(os.path.join(HERE, EML), 'rb').read()).decode()
    ctx = await b.new_context(viewport={'width': 1500, 'height': 950})
    await ctx.add_init_script(FAKE.replace('B64', b64).replace('EML', EML))
    pg = await ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append('PE ' + str(e))); pg.on('console', lambda m: m.type == 'error' and errs.append(m.text[:300]))
    await pg.goto(URL); await pg.wait_for_timeout(2500)
    J({'step': 'loaded'})
    await pg.click('section.pane:nth-of-type(1) .b-pick2'); J({'step': 'clicked'}); await idle(pg); J({'step': 'idle', 'errs': errs[:3]})
    await pg.screenshot(path=os.path.join(HERE, 'out', 'autosave_1.png'))
    files = await pg.evaluate("[...__FS.keys()].filter(k => !k.endsWith('.eml')).sort()")
    body = await pg.evaluate("(() => { const e = PDV.panes[0].t.entry; return { name: e.name, native: e.native || '', notice: PDV.panes[0].notice.innerText.replace(/\\s+/g, ' ') }; })()")
    pdfAtt = await pg.evaluate("PDV.panes.map(P => P.t?.entry).filter(e => e?.kind === 'pdf').map(e => e.native || '(없음)')")
    J({'native_first': {'toast': await pg.inner_text('#toast'), 'files': files, 'body': body, 'pdfAttachmentFile': pdfAtt}})
    await pg.click('section.pane:nth-of-type(1) .notice [data-n=mdir]', timeout=5000); await pg.wait_for_timeout(200); J({'showFolder': await pg.evaluate("__log.filter(l => l[0] === 'showFolder')")})
    # mark a line in the body and save it into the PDF next to the mail (Ctrl S → overwrite)
    await pg.evaluate("(() => { const s = [...PDV.panes[0].el.querySelectorAll('.page[data-i=\"0\"] .textLayer span')].find(x => x.textContent.includes('안녕하세요')); s.scrollIntoView({ block: 'center' }); })()"); await pg.wait_for_timeout(500)
    x, y, w, h = await pg.evaluate("(() => { const s = [...PDV.panes[0].el.querySelectorAll('.page[data-i=\"0\"] .textLayer span')].find(x => x.textContent.includes('안녕하세요')); const r = s.getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; })()")
    await pg.mouse.move(x + 2, y + h / 2); await pg.mouse.down(); await pg.mouse.move(x + w - 2, y + h / 2, steps=8); await pg.mouse.up(); await pg.wait_for_timeout(300)
    if await pg.is_visible('#selpop'): await pg.click('#selpop .sw[data-c="0"]')
    await pg.wait_for_timeout(300)
    await pg.evaluate("void PDV.panes[0].save()"); await pg.wait_for_timeout(1500)
    if await pg.is_visible('#dlg'): await pg.click('#dlg .btn.pri'); await pg.wait_for_timeout(1500)
    J({'after_save': {'writes': await pg.evaluate("__log.filter(l => l[0] === 'write').map(l => l[1])"), 'dirty': await pg.evaluate("PDV.panes[0].t.dirty")}})
    # close everything and open the same mail again
    await pg.evaluate("Promise.all(PDV.panes.map(P => Promise.all(P.tabs.slice().map(t => P.closeTab(t, true)))))"); await pg.wait_for_timeout(800)
    n0 = await pg.evaluate("__FS.size")
    await pg.evaluate("void PDV.panes[0].open({ name: 'EML', native: 'C:\\\\메일\\\\EML', path: '' })".replace('EML', EML)); await idle(pg)
    J({'native_again': {'toast': await pg.inner_text('#toast'), 'newFiles': await pg.evaluate("__FS.size") - n0, 'marks': await pg.evaluate("PDV.panes[0].t.hls.length"), 'body': await pg.evaluate("PDV.panes[0].t.entry.native")}, 'errors': errs})
    await ctx.close()

async def web(b):
    # OPFS needs a secure origin (not file://): serve dist/local on localhost for this part
    import threading, functools, http.server
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(http.server.SimpleHTTPRequestHandler, directory=os.path.join(ROOT, 'dist', 'local')))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    url = f'http://127.0.0.1:{srv.server_address[1]}/' + urllib.parse.quote('PDF 듀얼뷰어.html')
    ctx = await b.new_context(viewport={'width': 1500, 'height': 950})
    await ctx.add_init_script("localStorage.setItem('pdv.seen','true');")
    pg = await ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append('PE ' + str(e))); pg.on('console', lambda m: m.type == 'error' and errs.append(m.text[:300]))
    await pg.goto(url); await pg.wait_for_timeout(2500)
    b64 = base64.b64encode(open(os.path.join(HERE, '구형_EUC-KR_헤더.eml'), 'rb').read()).decode()
    await pg.evaluate('''async (b64) => {
      const root = await navigator.storage.getDirectory(); try { await root.removeEntry('사건폴더', { recursive: true }); } catch {}
      const dh = await root.getDirectoryHandle('사건폴더', { create: true }), sub = await dh.getDirectoryHandle('메일', { create: true });
      const fh = await sub.getFileHandle('견적문의.eml', { create: true }), w = await fh.createWritable(); await w.write(Uint8Array.from(atob(b64), c => c.charCodeAt(0))); await w.close();
      PDV.S.dir = { name: '사건폴더', files: [], src: dh };
      void PDV.panes[0].open({ name: '견적문의.eml', path: '메일/', handle: fh });
    }''', b64)
    await idle(pg)
    tree = await pg.evaluate('''async () => { const out = []; const walk = async (d, p) => { for await (const [n, h] of d.entries()) { if (h.kind === 'directory') await walk(h, p + n + '/'); else out.push(p + n + ' ' + (await h.getFile()).size); } }; await walk(await (await navigator.storage.getDirectory()).getDirectoryHandle('사건폴더'), ''); return out.sort(); }''')
    J({'web': {'toast': await pg.inner_text('#toast'), 'files': tree, 'bodyHasHandle': await pg.evaluate("!!PDV.panes[0].t.entry.handle")}, 'errors': errs})
    await ctx.close(); srv.shutdown()

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        await native(b); await web(b)
        await b.close()
if __name__ == '__main__':
    asyncio.run(main())
