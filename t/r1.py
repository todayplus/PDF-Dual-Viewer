import asyncio, json
from playwright.async_api import async_playwright
URL = 'file:///home/claude/pdfapp/dist/local/PDF%20%EB%93%80%EC%96%BC%EB%B7%B0%EC%96%B4.html'
F = '/home/claude/pdfapp/t/folder/'
def J(x): print(json.dumps(x, ensure_ascii=False), flush=True)

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        ctx = await b.new_context(viewport={'width': 1800, 'height': 1000})
        await ctx.add_init_script("window.showOpenFilePicker=undefined; window.showSaveFilePicker=undefined; localStorage.clear()")
        pg = await ctx.new_page()
        errs = []
        pg.on('pageerror', lambda e: errs.append('PE ' + str(e)))
        pg.on('console', lambda m: m.type == 'error' and errs.append(m.text[:200]))
        await pg.goto(URL); await pg.wait_for_timeout(2500); await pg.click('[data-lay=h]'); await pg.wait_for_timeout(300)
        names = lambda: pg.evaluate("PDV.panes.map(p=>p.t&&p.t.doc?p.t.name.replace('.pdf',''):'-')")
        pnos = lambda: pg.evaluate("[...document.querySelectorAll('#panes > section.pane')].map(e=>e.querySelector('.pno').textContent+':'+(e.querySelector('.fname').textContent.replace('.pdf','')))")

        async def drag(x0, y0, x1, y1, shot=None, esc=False):
            await pg.mouse.move(x0, y0); await pg.mouse.down()
            await pg.mouse.move(x0 + 10, y0 + 4, steps=2)
            await pg.mouse.move(x1, y1, steps=12)
            await pg.wait_for_timeout(120)
            if shot: await pg.screenshot(path=shot)
            info = await pg.evaluate("({mark:!document.querySelector('#dmark').hidden, ghost:document.querySelector('#dghost')?.textContent, tgt:[...document.querySelectorAll('.dtgt')].map(e=>e.dataset.drop||e.textContent)})")
            if esc: await pg.keyboard.press('Escape')
            await pg.mouse.up(); await pg.wait_for_timeout(500)
            return info

        def ctr(sel):
            return pg.evaluate(f"(()=>{{const r=document.querySelector({json.dumps(sel)}).getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2,r.left,r.right,r.top,r.bottom]}})()")
        def pane_rect(i):
            return pg.evaluate(f"(()=>{{const r=PDV.panes[{i}].el.getBoundingClientRect();return [r.left,r.right,r.top,r.bottom]}})()")

        # open three files -> three panes side by side
        await pg.click('section.pane >> nth=0 >> .b-more'); await pg.click('section.pane >> nth=0 >> [data-m=newtab]')
        await pg.set_input_files('#fileIn', [F + '청구항_보정전.pdf', F + '청구항_보정후.pdf', F + '한글_청구항.pdf']); await pg.wait_for_timeout(3500)
        J({'start': await names(), 'dom': await pnos()})
        await pg.evaluate("PDV.panes[1].view.scrollTop=420; PDV.panes[2].view.scrollTop=250"); await pg.wait_for_timeout(300)
        sc0 = await pg.evaluate("PDV.panes.map(p=>Math.round(p.view.scrollTop))")

        # 1) drag pane 3 header (number badge) to the left half of pane 1
        pno = await ctr('section.pane:nth-of-type(3) .pno')
        r0 = await pane_rect(0)
        info = await drag(pno[0], pno[1], r0[0] + 80, (r0[2] + r0[3]) / 2, shot='t/r1a.png')
        J({'drag3to1': info, 'order': await names(), 'dom': await pnos(), 'scroll': await pg.evaluate("PDV.panes.map(p=>Math.round(p.view.scrollTop))"), 'before': sc0, 'active': await pg.evaluate('PDV.S.active')})

        # 2) drag pane 1 by its file name to the right half of the last pane -> goes to the end; the click must not open the file menu
        fb = await ctr('section.pane:nth-of-type(1) .fbtn')
        r2 = await pane_rect(2)
        info = await drag(fb[0], fb[1], r2[1] - 60, (r2[2] + r2[3]) / 2)
        J({'drag1toEnd': info, 'order': await names(), 'menuOpen': await pg.evaluate("PDV.panes.some(p=>!p.fmenu.hidden)")})

        # 3) plain click on file name still opens the menu
        fb = await ctr('section.pane:nth-of-type(1) .fbtn')
        await pg.mouse.click(fb[0], fb[1]); await pg.wait_for_timeout(200)
        J({'clickOpensMenu': await pg.evaluate("!PDV.panes[0].fmenu.hidden")})
        await pg.keyboard.press('Escape'); await pg.mouse.click(900, 980); await pg.wait_for_timeout(100)

        # 4) Esc cancels a drag
        g = await ctr('section.pane:nth-of-type(2) .grow')
        r0 = await pane_rect(0)
        before = await names()
        info = await drag(g[0], g[1], r0[0] + 60, (r0[2] + r0[3]) / 2, esc=True)
        J({'escCancel': before == await names(), 'info': info})

        # 5) drop onto own pane / neighbour no-op side does nothing
        g = await ctr('section.pane:nth-of-type(2) .grow')
        r1 = await pane_rect(1)
        info = await drag(g[0], g[1], r1[0] + 50, (r1[2] + r1[3]) / 2)
        J({'selfNoop': info, 'order': await names()})

        # 6) tabs: open a second document in pane 1 -> tab bar, reorder tabs, then move a tab to pane 2
        await pg.click('section.pane:nth-of-type(1) .b-more'); await pg.click('section.pane:nth-of-type(1) [data-m=newtab]')
        await pg.set_input_files('#fileIn', ['/home/claude/pdfapp/t/big.pdf']); await pg.wait_for_timeout(2500)
        tabs = lambda: pg.evaluate("PDV.panes.map(p=>p.tabs.map(t=>(t===p.t?'*':'')+t.name.replace('.pdf','')))")
        J({'tabs': await tabs()})
        t2 = await ctr('section.pane:nth-of-type(1) .tb1:nth-child(2)')
        t1 = await ctr('section.pane:nth-of-type(1) .tb1:nth-child(1)')
        info = await drag(t2[0], t2[1], t1[2] + 8, t1[1], shot='t/r1b.png')
        J({'tabReorder': info, 'tabs': await tabs()})
        t1 = await ctr('section.pane:nth-of-type(1) .tb1:nth-child(1)')
        r1 = await pane_rect(1)
        info = await drag(t1[0], t1[1], (r1[0] + r1[1]) / 2, (r1[2] + r1[3]) / 2, shot='t/r1c.png')
        await pg.wait_for_timeout(1500)
        J({'tabToPane2': info, 'tabs': await tabs(), 'tabbarHidden': await pg.evaluate("PDV.panes.map(p=>p.tabbar.hidden)"),
           'pane2render': await pg.evaluate("(()=>{const t=PDV.panes[1].t;return {name:t.name,pane:t.pane===PDV.panes[1],canvases:t.pagesEl.querySelectorAll('canvas').length,thumbs:t.pages.filter(x=>x.thumbDone).length,inBox:PDV.panes[1].thumbBox.contains(t.thumbsEl)}})()"),
           'pane1': await pg.evaluate("(()=>{const p=PDV.panes[0];return {cur:p.t&&p.t.name,emptyShown:!p.emptyEl.hidden}})()")})
        await pg.evaluate("PDV.panes[1].view.scrollTop=9000"); await pg.wait_for_timeout(1500)
        J({'afterScrollMovedTab': await pg.evaluate("(()=>{const t=PDV.panes[1].t;return {cur:t.cur,thumbs:t.pages.filter(x=>x.thumbDone).length,vis:t.visThumbs.size}})()")})
        await pg.screenshot(path='t/r1d.png')

        # 7) more menu: move pane order forward/back
        before = await names()
        await pg.click('section.pane:nth-of-type(3) .b-more'); await pg.click('section.pane:nth-of-type(3) [data-m=pfwd]'); await pg.wait_for_timeout(400)
        J({'menuFwd': [before, await names()]})

        # 8) stacked layout uses vertical position
        await pg.click('[data-lay=v]'); await pg.wait_for_timeout(700)
        before = await names()
        g = await ctr('section.pane:nth-of-type(1) .grow')
        r2 = await pane_rect(2)
        info = await drag(g[0], g[1], (r2[0] + r2[1]) / 2, r2[3] - 30, shot='t/r1e.png')
        J({'vertical': [before, await names()], 'mark': info['mark']})

        # 9) single-pane view: drag the pane-number buttons in the top bar
        await pg.click('[data-lay="1"]'); await pg.wait_for_timeout(500)
        before = await names()
        b3 = await ctr('#pswitch [data-ps="2"]'); b1 = await ctr('#pswitch [data-ps="0"]')
        info = await drag(b3[0], b3[1], b1[2] + 4, b1[1], shot='t/r1f.png')
        J({'pswitch': [before, await names()], 'mark': info['mark'], 'btns': await pg.eval_on_selector_all('#pswitch button', 'e=>e.map(x=>x.title)')})
        # a plain click still switches panes
        await pg.click('#pswitch [data-ps="1"]'); await pg.wait_for_timeout(200)
        J({'pswitchClick': await pg.evaluate('PDV.S.active')})
        await pg.click('[data-lay=h]'); await pg.wait_for_timeout(600)

        # 10) sync scroll still lines panes up after reordering
        await pg.evaluate("PDV.panes.forEach(p=>p.doc&&(p.view.scrollTop=0))"); await pg.wait_for_timeout(300)
        await pg.keyboard.press('s'); await pg.wait_for_timeout(100)
        await pg.evaluate("PDV.panes[0].view.scrollTop=600"); await pg.wait_for_timeout(500)
        J({'sync': await pg.evaluate("PDV.panes.map(p=>p.doc?p.getPos().i:null)")})
        J({'errors': errs})
        await b.close()

asyncio.run(main())
