import asyncio, json
from playwright.async_api import async_playwright
URL = 'file:///home/claude/pdfapp/dist/local/PDF%20%EB%93%80%EC%96%BC%EB%B7%B0%EC%96%B4.html'
F = '/home/claude/pdfapp/t/folder/'
def J(x): print(json.dumps(x, ensure_ascii=False), flush=True)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        ctx = await b.new_context(viewport={'width': 1760, 'height': 1000})
        await ctx.add_init_script("window.showOpenFilePicker=undefined; localStorage.clear()")
        pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append('PE ' + str(e)))
        await pg.goto(URL); await pg.wait_for_timeout(2500)
        await pg.click('#pcount [data-pc="+"]'); await pg.wait_for_timeout(300)
        async with pg.expect_file_chooser() as fc:
            await pg.click('section.pane:nth-of-type(3) .b-pick2')
        await (await fc.value).set_files([F + '청구항_보정전.pdf', F + '청구항_보정후.pdf', F + '한글_청구항.pdf']); await pg.wait_for_timeout(3500)
        names = lambda: pg.evaluate("PDV.panes.map(P=>(P===PDV.S.fpane?'>':'')+(P.t&&P.t.doc?P.t.name.replace('.pdf',''):'-'))")
        cards = lambda: pg.evaluate("[...document.querySelectorAll('#fstrip .fs-c')].map(c=>c.querySelector('.xp-pno').textContent+':'+c.querySelector('.fs-nm').textContent)")
        J({'start': await names(), 'cards': await cards()})
        async def drag(src_sel, tx, ty, shot=None, esc=False):
            r = await pg.evaluate(f"(()=>{{const e=document.querySelector({json.dumps(src_sel)}).getBoundingClientRect();return [e.left+e.width/2,e.top+40]}})()")
            await pg.mouse.move(*r); await pg.mouse.down(); await pg.mouse.move(r[0], r[1] + 10, steps=2); await pg.mouse.move(tx, ty, steps=12); await pg.wait_for_timeout(150)
            info = await pg.evaluate("({mark:!document.querySelector('#dmark').hidden, ghost:document.querySelector('#dghost')?.textContent})")
            if shot: await pg.screenshot(path=shot)
            if esc: await pg.keyboard.press('Escape')
            await pg.mouse.up(); await pg.wait_for_timeout(700)
            return info
        rect = lambda sel: pg.evaluate(f"(()=>{{const e=document.querySelector({json.dumps(sel)}).getBoundingClientRect();return [e.left,e.top,e.right,e.bottom]}})()")
        # last card (pane 5) to the top of the strip -> becomes pane 2
        c2 = await rect('#fstrip .fs-c[data-ps="1"]')
        info = await drag('#fstrip .fs-c[data-ps="4"]', (c2[0] + c2[2]) / 2, c2[1] + 10, shot='t/s2a.png')
        J({'lastToTop': info, 'order': await names(), 'cards': await cards()})
        # top card to the bottom
        cl = await rect('#fstrip .fs-c[data-ps="4"]')
        r = await pg.evaluate("(()=>{const e=document.querySelector('#fstrip .fs-c[data-ps=\"1\"]').getBoundingClientRect();return [e.left+e.width/2,e.top+40]})()")
        await pg.mouse.move(*r); await pg.mouse.down(); await pg.mouse.move(r[0], r[1] + 10, steps=2); await pg.mouse.move(r[0], 990, steps=12)
        await pg.wait_for_timeout(1500)      # rest at the bottom edge: the strip keeps scrolling
        info = await pg.evaluate("({mark:!document.querySelector('#dmark').hidden, scrolled:document.querySelector('#fstrip').scrollTop})")
        await pg.mouse.up(); await pg.wait_for_timeout(700)
        J({'topToBottom': info, 'order': await names()})
        # no-op over itself, and Esc cancel
        before = await names()
        c3 = await rect('#fstrip .fs-c[data-ps="2"]')
        info = await drag('#fstrip .fs-c[data-ps="2"]', (c3[0] + c3[2]) / 2, c3[1] + 30)
        J({'selfNoop': [info['mark'], before == await names()]})
        info = await drag('#fstrip .fs-c[data-ps="2"]', (c2[0] + c2[2]) / 2, c2[1] + 5, esc=True)
        J({'escCancel': before == await names()})
        # a plain click still shows that pane on the right
        await pg.click('#fstrip .fs-c[data-ps="3"]'); await pg.wait_for_timeout(500)
        J({'clickShows': await pg.evaluate("PDV.S.fpane.i")})
        # drag the right pane's header into the strip
        hdr = await pg.evaluate("(()=>{const e=PDV.S.fpane.el.querySelector('.pno').getBoundingClientRect();return [e.left+5,e.top+5]})()")
        c2 = await rect('#fstrip .fs-c[data-ps="1"]')
        await pg.mouse.move(*hdr); await pg.mouse.down(); await pg.mouse.move(hdr[0] + 15, hdr[1] + 5, steps=3); await pg.mouse.move((c2[0] + c2[2]) / 2, c2[1] + 8, steps=15); await pg.wait_for_timeout(150)
        mk = await pg.evaluate("!document.querySelector('#dmark').hidden"); await pg.mouse.up(); await pg.wait_for_timeout(700)
        J({'headerIntoStrip': [mk, await names()]})
        J({'errors': errs})
        await b.close()
asyncio.run(main())
