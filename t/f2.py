import asyncio, json
from playwright.async_api import async_playwright
URL = 'file:///home/claude/pdfapp/dist/local/PDF%20%EB%93%80%EC%96%BC%EB%B7%B0%EC%96%B4.html'
def J(x): print(json.dumps(x, ensure_ascii=False))
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        ctx = await b.new_context(viewport={'width':1500,'height':900}, accept_downloads=True)
        await ctx.grant_permissions(['clipboard-read','clipboard-write'])
        pg = await ctx.new_page()
        errs=[]; pg.on('pageerror', lambda e: errs.append('PE '+str(e))); pg.on('console', lambda m: m.type=='error' and errs.append(m.text[:200]))
        await pg.goto(URL); await pg.wait_for_timeout(3000)
        # terms via panel
        await pg.click('#b-terms'); await pg.fill('.tp-in', 'latch pin'); await pg.keyboard.press('Enter')
        await pg.fill('.tp-in', 'notch'); await pg.keyboard.press('Enter'); await pg.fill('.tp-in', 'spring'); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(800)
        J({'terms': await pg.eval_on_selector_all('#termpanel .tr1', 'els=>els.map(e=>e.innerText.replace(/\\n/g," "))'), 'tmA': await pg.evaluate("document.querySelectorAll('#pA .tm').length"), 'tmB': await pg.evaluate("document.querySelectorAll('#pB .tm').length")})
        await pg.screenshot(path='t/f2a.png')
        await pg.click('#termpanel [data-tj$=":1"]'); await pg.wait_for_timeout(400)
        # terms -> highlights (both panes)
        await pg.click('#termpanel [data-tp="hl"]'); await pg.wait_for_timeout(200); await pg.click('#dlg .btn.pri'); await pg.wait_for_timeout(1500)
        J({'termHls': await pg.evaluate("[PDV.panes[0].t.hls.length, PDV.panes[1].t.hls.length, PDV.panes[1].t.hls.slice(0,3).map(h=>[h.label,h.text,h.rects.length])]")})
        # undo in B removes them
        await pg.click('#pB .view'); await pg.keyboard.press('Control+z'); await pg.wait_for_timeout(200)
        J({'undoB': await pg.evaluate("PDV.panes[1].t.hls.length")})
        await pg.keyboard.press('Control+y'); await pg.wait_for_timeout(200)
        await pg.click('#termpanel [data-tp="close"]')
        # compare
        await pg.click('#b-compare'); await pg.wait_for_timeout(200); await pg.click('#dlg .btn.pri'); await pg.wait_for_timeout(2000)
        J({'cmp': await pg.evaluate("[PDV.S.cmp.changes.length, PDV.S.cmp.idx, document.querySelector('#cmpbar .cb-c').textContent, document.querySelectorAll('#pA .dm.del').length, document.querySelectorAll('#pB .dm.ins').length]"), 'first': await pg.evaluate("PDV.S.cmp.changes.slice(0,4).map(c=>[c.textA.slice(0,40), c.textB.slice(0,40)])")})
        await pg.keyboard.press('n'); await pg.keyboard.press('n'); await pg.wait_for_timeout(400)
        J({'afterN': await pg.evaluate("PDV.S.cmp.idx")})
        await pg.screenshot(path='t/f2b.png')
        await pg.click('#cmpbar [data-c=list]'); await pg.wait_for_timeout(500)
        J({'listRows': await pg.evaluate("document.querySelectorAll('#dlg .clist tbody tr').length")})
        await pg.screenshot(path='t/f2c.png')
        await pg.click('#dlg .clist tbody tr:nth-child(5)'); await pg.wait_for_timeout(400)
        J({'afterRow': await pg.evaluate("PDV.S.cmp.idx")})
        # claims-only compare
        await pg.evaluate("PDV.runCompare('claims')"); await pg.wait_for_timeout(1200)
        J({'claimsCmp': await pg.evaluate("[PDV.S.cmp.changes.length, PDV.S.cmp.changes.slice(0,3).map(c=>[c.textA.slice(0,30),c.textB.slice(0,30)])]")})
        # changes -> highlights
        await pg.click('#cmpbar [data-c=mark]'); await pg.wait_for_timeout(200); await pg.click('#dlg .btn.pri'); await pg.wait_for_timeout(1500)
        J({'chgHls': await pg.evaluate("[PDV.panes[0].t.hls.filter(h=>h.k==='so').length, PDV.panes[1].t.hls.filter(h=>h.k==='ul').length]")})
        await pg.click('#cmpbar [data-c=end]')
        # table
        rows = await pg.evaluate("PDV.tableRows(0,{lab:true,term:true,unl:false}).then(r=>r.rows.map(x=>[x.key,x.a.length,x.b.length, (x.a[0]||'').slice(0,50), (x.b[0]||'').slice(0,50)]))")
        J({'rows': rows})
        await pg.click('#b-table'); await pg.wait_for_timeout(1200)
        await pg.screenshot(path='t/f2d.png')
        await pg.click('#dlg .btn.pri'); await pg.wait_for_timeout(400)
        clip = await pg.evaluate("navigator.clipboard.readText()")
        J({'clipLines': clip.count('\n'), 'clipHead': clip[:80]})
        await pg.evaluate("window.showSaveFilePicker=undefined")
        await pg.click('#b-table'); await pg.wait_for_timeout(1000)
        async with pg.expect_download() as dl:
            await pg.click('#dlg .dlg-btns button:nth-child(2)')
        d = await dl.value; await d.save_as('t/table.xlsx'); J({'xlsx': d.suggested_filename})
        print('ERRS', errs[:10])
        await b.close()
asyncio.run(main())
