import asyncio, json
from playwright.async_api import async_playwright
URL = 'file:///home/claude/pdfapp/dist/local/PDF%20%EB%93%80%EC%96%BC%EB%B7%B0%EC%96%B4.html'
def J(x): print(json.dumps(x, ensure_ascii=False), flush=True)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        ctx = await b.new_context(viewport={'width': 1760, 'height': 1000})
        await ctx.add_init_script("window.showOpenFilePicker=undefined; localStorage.clear()")
        pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append('PE ' + str(e) + ' @ ' + (e.stack or '')[:300]))
        await pg.goto(URL); await pg.wait_for_timeout(2500)
        J({'layout': await pg.evaluate('PDV.S.layout')})
        # open four long files at once in the default layout: panes 3 and 4 load while hidden
        await pg.click('#pcount [data-pc="+"]'); await pg.wait_for_timeout(300)    # pane 3 becomes the right pane (empty)
        async with pg.expect_file_chooser() as fc:
            await pg.click('section.pane:nth-of-type(3) .b-pick2')
        await (await fc.value).set_files(['/home/claude/pdfapp/t/big.pdf', '/tmp/big2.pdf', '/tmp/mixed.pdf']); await pg.wait_for_timeout(4000)
        J({'panes': await pg.evaluate("PDV.panes.map(P=>[P.t&&P.t.name, P.el.classList.contains('fhide'), P.t?P.t.tops.length:0])")})
        # no sync: send hidden, never-laid-out pane 4 (big2) to page 151, then show it
        await pg.evaluate("PDV.panes[3].go(150)"); await pg.wait_for_timeout(300)
        await pg.click('#fstrip .fs-c[data-ps="3"]'); await pg.wait_for_timeout(1500)
        J({'goWhileHidden': await pg.evaluate("[PDV.panes[3].t.cur, PDV.panes[3].getPos().i, Math.round(PDV.panes[3].getPos().f*100)/100]")})
        await pg.click('#fstrip .fs-c[data-ps="2"]'); await pg.wait_for_timeout(800)
        # sync on, main to page 2, show hidden never-laid-out pane 4 (big2)
        await pg.keyboard.press('s'); await pg.wait_for_timeout(200)
        await pg.evaluate("PDV.panes[0].go(1)"); await pg.wait_for_timeout(500)
        await pg.click('#fstrip .fs-c[data-ps="3"]'); await pg.wait_for_timeout(1500)
        J({'shown4': await pg.evaluate("[PDV.S.fpane.i, PDV.panes[3].t.name, PDV.panes[3].t.tops.length, PDV.panes[3].getPos().i, PDV.panes[3].t.cur]")})
        # jump all panes to a page via the page box with 'other panes too' on; hidden pane 5 (mixed) follows later
        await pg.evaluate("PDV.panes[3].go(120)"); await pg.wait_for_timeout(600)
        await pg.click('#fstrip .fs-c[data-ps="4"]'); await pg.wait_for_timeout(1200)
        J({'shown5': await pg.evaluate("[PDV.S.fpane.i, PDV.panes[4].t.name, PDV.panes[4].getPos().i]")})
        await pg.click('#fstrip .fs-c[data-ps="3"]'); await pg.wait_for_timeout(1200)
        J({'back4': await pg.evaluate("[PDV.panes[3].getPos().i, PDV.panes[3].t.cur]")})
        # search in other panes includes hidden ones
        await pg.click('section.pane:nth-of-type(1) .view'); await pg.keyboard.press('Control+f'); await pg.keyboard.type('hinge'); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(500)
        await pg.click('section.pane:nth-of-type(1) .b-sother'); await pg.wait_for_timeout(1500)
        J({'errors': errs})
        await b.close()
asyncio.run(main())
