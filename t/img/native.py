# 윈도우 앱 경로 흉내(pdvNative 가짜) — python3 t/img/mk.py 후 실행. 파일 열기 대화상자로 여러 쪽 TIFF 열기, Ctrl S가 그림을 덮어쓰지 않고 새 PDF로 저장되는지 확인
import asyncio, json, os, base64, urllib.parse
from playwright.async_api import async_playwright
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
URL = 'file://' + urllib.parse.quote(os.path.join(ROOT, 'dist', 'local', 'PDF 듀얼뷰어.html'))
TIF = '도면_G4_3쪽.tif'
def J(x): print(json.dumps(x, ensure_ascii=False))

async def main():
    b64 = base64.b64encode(open(os.path.join(HERE, TIF), 'rb').read()).decode()
    init = '''localStorage.setItem('pdv.seen','true'); window.__log = [];
    const FILES = { 'C:\\\\도면\\\\TIF': Uint8Array.from(atob('B64'), c => c.charCodeAt(0)) };
    window.pdvNative = {
      pending: async () => [], onOpenPaths: () => {}, print: async () => ({ ok: true }), openManual: async () => true,
      read: async p => { __log.push(['read', p]); if (!FILES[p]) throw new Error('no file ' + p); return FILES[p]; },
      write: async (p, d) => { __log.push(['write', p, d.length]); return true; },
      openDialog: async () => ['C:\\\\도면\\\\TIF'], saveDialog: async (n, f) => { __log.push(['saveDialog', n, JSON.stringify(f)]); return 'C:\\\\도면\\\\' + n; },
      pickFolder: async () => 'C:\\\\도면', scanFolder: async () => null, pathOf: () => '',
      saveInto: async (dir, name, d) => { __log.push(['saveInto', dir, name, d.length]); return { path: dir + '\\\\' + name, same: false }; },
      openWith: async (name, d) => { __log.push(['openWith', name, d.length]); return true; },
    };'''.replace('B64', b64).replace('TIF', TIF)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        ctx = await b.new_context(viewport={'width': 1500, 'height': 950})
        await ctx.add_init_script(init)
        pg = await ctx.new_page()
        errs = []; pg.on('pageerror', lambda e: errs.append('PE ' + str(e))); pg.on('console', lambda m: m.type == 'error' and errs.append(m.text[:300]))
        await pg.goto(URL); await pg.wait_for_timeout(2500)
        await pg.click('section.pane:nth-of-type(1) .b-pick2')
        for _ in range(120):
            await pg.wait_for_timeout(500)
            if not await pg.evaluate("PDV.panes.some(P => !P.loadEl.hidden)"): break
        await pg.wait_for_timeout(800)
        st = await pg.evaluate("(() => { const t = PDV.panes[0].t; return t?.doc ? { name: t.name, pages: t.doc.numPages, native: t.entry.native, img: !!t.entry.img } : null; })()")
        await pg.evaluate("(() => { const P = PDV.panes[0]; P.t.dirty = true; P.setDirtyUI?.(); })()")
        await pg.keyboard.press('Control+s'); await pg.wait_for_timeout(1500)
        dlg = await pg.evaluate("document.querySelector('#dlg')?.open ? document.querySelector('#dlg').innerText.slice(0, 200) : ''")
        after = await pg.evaluate("(() => { const t = PDV.panes[0].t; return { name: t.name, native: t.entry.native, img: !!t.entry.img, dirty: t.dirty }; })()")
        J({'opened': st, 'dialog': dlg, 'log': await pg.evaluate('__log'), 'after': after,
           'recent': await pg.evaluate("PDV.S.recent.map(e => e.name + ' ' + (e.native || ''))"), 'lsRecent': await pg.evaluate("localStorage.getItem('pdv.recentNative')"),
           'toast': await pg.inner_text('#toast'), 'errors': errs})
        await b.close()

asyncio.run(main())
