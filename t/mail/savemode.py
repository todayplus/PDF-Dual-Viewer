# 메일 저장 방식(자동 저장·매번 묻기·저장 안 함) 시험 — 윈도우 앱 흉내(autosave.py의 가짜 pdvNative)
import asyncio, json, os, base64, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from autosave import FAKE, URL, HERE, EML, idle, J
from playwright.async_api import async_playwright

async def page(b, modes=None):
    b64 = base64.b64encode(open(os.path.join(HERE, EML), 'rb').read()).decode()
    ctx = await b.new_context(viewport={'width': 1500, 'height': 950})
    init = FAKE.replace('B64', b64).replace('EML', EML)
    # top page only, first load only: the hidden frames the app makes would otherwise run this again and undo a remembered choice
    if modes: init += "if (window === window.top && !sessionStorage.__modes) { sessionStorage.__modes = 1; " + ''.join(f"localStorage.setItem('pdv.{k}', JSON.stringify('{v}'));" for k, v in modes.items()) + "}" 
    await ctx.add_init_script(init)
    pg = await ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append('PE ' + str(e))); pg.on('console', lambda m: m.type == 'error' and errs.append(m.text[:300]))
    await pg.goto(URL); await pg.wait_for_timeout(2500)
    return ctx, pg, errs

SAVES = "__log.filter(l => l[0] === 'saveInto' || l[0] === 'same').map(l => l[1].split('\\\\').slice(-2).join('/'))"
async def reopen(pg):
    await pg.evaluate("Promise.all(PDV.panes.map(P => Promise.all(P.tabs.slice().map(t => P.closeTab(t, true)))))"); await pg.wait_for_timeout(600)
    await pg.evaluate("__log.length = 0")
    await pg.evaluate("void PDV.panes[0].open({ name: 'EML', native: 'C:\\\\메일\\\\EML', path: '' })".replace('EML', EML))

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        # A. 저장 안 함 (둘 다): no file written, body only on screen
        ctx, pg, errs = await page(b, {'mailPdf': 'never', 'mailAtt': 'never'})
        await pg.click('section.pane:nth-of-type(1) .b-pick2'); await idle(pg)
        J({'A_never': {'saves': await pg.evaluate(SAVES), 'bodyFile': await pg.evaluate("PDV.panes[0].t.entry.native || ''"), 'toast': await pg.inner_text('#toast')}, 'errors': errs})
        await ctx.close()
        # B. 매번 묻기 (둘 다): keep PDF, skip attachments, remember → next time no question
        ctx, pg, errs = await page(b, {'mailPdf': 'ask', 'mailAtt': 'ask'})
        await pg.click('section.pane:nth-of-type(1) .b-pick2')
        await pg.wait_for_selector('#dlg[open] #ms-pdf', timeout=20000)
        await pg.screenshot(path=os.path.join(HERE, 'out', 'savemode_ask.png'))
        await pg.uncheck('#ms-att'); await pg.check('#ms-keep'); await pg.click('#dlg .dlg-btns .pri'); await idle(pg)
        J({'B_ask': {'saves': await pg.evaluate(SAVES), 'bodyFile': await pg.evaluate("PDV.panes[0].t.entry.native || ''"), 'modes': await pg.evaluate("[localStorage['pdv.mailPdf'], localStorage['pdv.mailAtt']]"), 'toast': await pg.inner_text('#toast')}, 'errors': errs})
        await reopen(pg); await idle(pg)
        J({'B_again': {'dialog': await pg.evaluate("!!document.querySelector('#dlg[open]')"), 'saves': await pg.evaluate(SAVES), 'bodyFile': await pg.evaluate("PDV.panes[0].t.entry.native || ''"), 'toast': await pg.inner_text('#toast')}})
        # C. change it from the more menu: 본문 PDF → 저장 안 함, 첨부 → 자동 저장
        await pg.click('section.pane:nth-of-type(1) .b-more'); await pg.click('section.pane:nth-of-type(1) [data-m=msaveset]')
        await pg.wait_for_selector('#dlg[open] input[name=s-mpdf]')
        await pg.check('input[name=s-mpdf][value=never]'); await pg.check('input[name=s-matt][value=auto]'); await pg.click('#dlg .dlg-btns .pri'); await pg.wait_for_timeout(400)
        J({'C_menu': {'modes': await pg.evaluate("[localStorage['pdv.mailPdf'], localStorage['pdv.mailAtt']]"), 'toast': await pg.inner_text('#toast')}})
        # D. 저장 안 함 for the PDF, but the PDF made in B still opens as that file; attachments now saved
        await reopen(pg); await idle(pg)
        J({'D_never_reuse': {'saves': await pg.evaluate(SAVES), 'bodyFile': await pg.evaluate("PDV.panes[0].t.entry.native || ''"), 'toast': await pg.inner_text('#toast')}, 'errors': errs})
        # E. help dialog shows the same choice and keeps it
        await pg.evaluate("Promise.all(PDV.panes.map(P => Promise.all(P.tabs.slice().map(t => P.closeTab(t, true)))))")
        await pg.wait_for_timeout(500); await pg.click('#b-help'); await pg.wait_for_selector('#dlg[open] input[name=h-mpdf]')
        J({'E_help': await pg.evaluate("[...document.querySelectorAll('#dlg input[name^=h-m]:checked')].map(i => i.name + '=' + i.value)")})
        await (await pg.query_selector('#dlg .ms-set')).screenshot(path=os.path.join(HERE, 'out', 'savemode_help.png'))
        await ctx.close(); await b.close()
asyncio.run(main())
