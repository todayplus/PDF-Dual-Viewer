# 윈도우 앱 경로 흉내(pdvNative 가짜) — 파일 열기 대화상자로 eml 열기, 원본 앱 열기·모두 저장 버튼 확인
import asyncio, json, os, base64, urllib.parse
from playwright.async_api import async_playwright
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
URL = 'file://' + urllib.parse.quote(os.path.join(ROOT, 'dist', 'local', 'PDF 듀얼뷰어.html'))
EML = '견적요청_첨부여러개.eml'
def J(x): print(json.dumps(x, ensure_ascii=False))

async def main():
    b64 = base64.b64encode(open(os.path.join(HERE, EML), 'rb').read()).decode()
    init = '''localStorage.setItem('pdv.seen','true'); window.__log = [];
    const FILES = { 'C:\\\\메일\\\\EML': Uint8Array.from(atob('B64'), c => c.charCodeAt(0)) };
    window.pdvNative = {
      pending: async () => [], onOpenPaths: () => {}, print: async () => ({ ok: true }), openManual: async () => true,
      read: async p => { __log.push(['read', p]); if (!FILES[p]) throw new Error('no file ' + p); return FILES[p]; },
      write: async (p, d) => { __log.push(['write', p, d.length]); return true; },
      openDialog: async () => ['C:\\\\메일\\\\EML'], saveDialog: async (n, f) => { __log.push(['saveDialog', n, JSON.stringify(f)]); return 'C:\\\\저장\\\\' + n; },
      pickFolder: async () => 'C:\\\\첨부', scanFolder: async () => null, pathOf: () => '',
      saveInto: async (dir, name, d) => { __log.push(['saveInto', dir, name, d.length]); return { path: dir + '\\\\' + name, same: false }; },
      openWith: async (name, d) => { __log.push(['openWith', name, d.length]); return true; },
    };'''.replace('B64', b64).replace('EML', EML)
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
        await pg.wait_for_timeout(1000)
        await pg.click('section.pane:nth-of-type(1) .notice [data-n=matt]'); await pg.wait_for_timeout(500)
        J({'openButtons': await pg.eval_on_selector_all('#dlg [data-ma=open]', 'e => e.length'), 'saveButtons': await pg.eval_on_selector_all('#dlg [data-ma=save]', 'e => e.length')})
        await pg.click('#dlg [data-ma=open][data-ai="4"]'); await pg.wait_for_timeout(300)
        await pg.click('#dlg [data-ma=save][data-ai="8"]'); await pg.wait_for_timeout(300)
        await pg.click('#dlg .dlg-btns button:nth-child(2)'); await pg.wait_for_timeout(1200)   # 모두 저장
        J({'log': await pg.evaluate('__log'), 'recent': await pg.evaluate("PDV.S.recent.map(e => e.name + ' ' + (e.native || ''))"), 'toast': await pg.inner_text('#toast'), 'errors': errs})
        await b.close()

asyncio.run(main())
