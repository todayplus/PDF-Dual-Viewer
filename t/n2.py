import asyncio, json
from playwright.async_api import async_playwright
URL = 'file:///home/claude/pdfapp/dist/local/PDF%20%EB%93%80%EC%96%BC%EB%B7%B0%EC%96%B4.html'
F = '/home/claude/pdfapp/t/folder/'
def J(x): print(json.dumps(x, ensure_ascii=False), flush=True)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        ctx = await b.new_context(viewport={'width':1800,'height':1000})
        await ctx.add_init_script("window.showOpenFilePicker=undefined; localStorage.setItem('pdv.seen','true');")
        pg = await ctx.new_page()
        errs=[]; pg.on('pageerror', lambda e: errs.append('PE '+str(e))); pg.on('console', lambda m: m.type=='error' and errs.append(m.text[:200]))
        await pg.goto(URL); await pg.wait_for_timeout(800)
        st = lambda: pg.evaluate("[PDV.panes.length, PDV.panes.map(p=>p.t&&p.t.doc?p.t.name:'-'), PDV.S.active]")
        # 4 long docs at once (big.pdf x2 + samples) -> auto-expand
        await pg.click('.pane:nth-child(1) .b-pick2')
        await pg.set_input_files('#fileIn', ['/home/claude/pdfapp/t/big.pdf', F+'청구항_보정전.pdf', '/home/claude/pdfapp/t/big.pdf', F+'한글_청구항.pdf']); await pg.wait_for_timeout(4000)
        J({'opened': await st()})
        # sync: panes 0 and 2 are 300-page docs; put pane 2 two pages ahead first
        await pg.evaluate("PDV.panes[2].go(2)"); await pg.wait_for_timeout(300)
        await pg.keyboard.press('Escape'); await pg.click('.pane:nth-child(1) .view'); await pg.keyboard.press('s'); await pg.wait_for_timeout(100)
        await pg.evaluate("PDV.panes[0].go(10)"); await pg.wait_for_timeout(600)
        J({'syncPages': await pg.evaluate("PDV.panes.map(p=>p.doc?p.t.cur:null)"), 'base': await pg.evaluate("PDV.S.syncBase")})
        await pg.keyboard.press('s')
        # jump-both with 4 panes
        J({'jump': await pg.evaluate("PDV.jumpTo(PDV.panes[1],'claim',1,true).then(()=>PDV.panes.map(p=>p.doc?p.t.cur:null))")})
        # search in all other panes from pane 2 selection-less path
        await pg.evaluate("PDV.panes[1].openSearch('청구항'); "); await pg.wait_for_timeout(400)
        await pg.click('.pane:nth-child(3) .b-sother') if False else None
        await pg.evaluate("document.querySelectorAll('.pane')[1].querySelector('.b-sother').click()"); await pg.wait_for_timeout(1500)
        J({'searchAll': await pg.evaluate("PDV.panes.map(p=>p.doc?p.scount.textContent:null)")})
        # remove middle pane with docs (confirm dialog)
        await pg.evaluate("PDV.removePane(PDV.panes[1]); 0"); await pg.wait_for_timeout(300)
        J({'dlg': await pg.inner_text('#dlg h2')}); await pg.click('#dlg .btn.pri'); await pg.wait_for_timeout(800)
        J({'afterRemove': await st(), 'pnos': await pg.eval_on_selector_all('.pno', 'e=>e.map(x=>x.textContent)'), 'splits': await pg.evaluate("document.querySelectorAll('.split').length"), 'cols': await pg.evaluate("document.querySelector('#panes').style.gridTemplateColumns")})
        await pg.click('.pane:nth-child(1) .view'); await pg.keyboard.press(']'); await pg.keyboard.press(']'); await pg.keyboard.press(']')
        J({'activeAfter3': await pg.evaluate("PDV.S.active")})
        await pg.click('[data-lay="1"]'); await pg.wait_for_timeout(500)
        J({'single': [await pg.is_visible('#pswitch'), await pg.eval_on_selector_all('#pswitch button', 'e=>e.map(x=>x.textContent+(x.getAttribute("aria-pressed")==="true"?"*":""))'), await pg.evaluate("[...document.querySelectorAll('.pane')].filter(e=>e.offsetParent).length")]})
        await pg.click('#pswitch [data-ps="2"]'); await pg.wait_for_timeout(400)
        J({'switched': await pg.evaluate("[PDV.S.active, [...document.querySelectorAll('.pane')].findIndex(e=>e.offsetParent)]")})
        await pg.screenshot(path='t/n2a.png')
        await pg.click('[data-lay=h]'); await pg.wait_for_timeout(300)
        await pg.click('#pcount [data-pc="-"]'); await pg.wait_for_timeout(300)
        if await pg.is_visible('#dlg'): await pg.click('#dlg .btn.pri')
        await pg.wait_for_timeout(500)
        J({'minus': await st(), 'ls': await pg.evaluate("localStorage.getItem('pdv.npanes')")})
        # reload keeps pane count
        await pg.reload(); await pg.wait_for_timeout(1200)
        J({'reload': await pg.evaluate("PDV.panes.length")})
        # mobile width -> single layout for 3+ panes
        await pg.set_viewport_size({'width':400,'height':800}); await pg.wait_for_timeout(500)
        J({'mobile': await pg.evaluate("[document.querySelector('#panes').className, !document.querySelector('#pswitch').hidden]")})
        print('ERRS', errs[:10])
        await b.close()
asyncio.run(main())
