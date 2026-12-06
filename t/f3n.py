import asyncio, json
from playwright.async_api import async_playwright
URL = 'file:///home/claude/pdfapp/dist/local/PDF%20%EB%93%80%EC%96%BC%EB%B7%B0%EC%96%B4.html'
F = '/home/claude/pdfapp/t/folder/'
def J(x): print(json.dumps(x, ensure_ascii=False))
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        ctx = await b.new_context(viewport={'width':1500,'height':900}, accept_downloads=True)
        await ctx.grant_permissions(['clipboard-read','clipboard-write'])
        await ctx.add_init_script("localStorage.setItem('pdv.seen','true'); window.showOpenFilePicker=undefined; window.showSaveFilePicker=undefined;")
        pg = await ctx.new_page()
        errs=[]; pg.on('pageerror', lambda e: errs.append('PE '+str(e))); pg.on('console', lambda m: m.type=='error' and errs.append(m.text[:200]))
        await pg.goto(URL); await pg.wait_for_timeout(800)
        await pg.click('section.pane:nth-of-type(1) .b-pick2'); await pg.set_input_files('#fileIn', F+'청구항_보정전.pdf'); await pg.wait_for_timeout(1500)
        await pg.click('section.pane:nth-of-type(2) .b-pick2'); await pg.set_input_files('#fileIn', F+'청구항_보정후.pdf'); await pg.wait_for_timeout(1500)
        J({'names': [await pg.inner_text('section.pane:nth-of-type(1) .fname'), await pg.inner_text('section.pane:nth-of-type(2) .fname')]})
        await pg.evaluate("PDV.runCompare('claims')"); await pg.wait_for_timeout(1500)
        J({'claims': await pg.evaluate("PDV.S.cmp.changes.map(c=>[c.del.map(r=>PDV.S.cmp.ta.pages[r.i].tc.str.slice(r.s,r.e)).join('|'), c.ins.map(r=>PDV.S.cmp.tb.pages[r.i].tc.str.slice(r.s,r.e)).join('|')])")})
        await pg.screenshot(path='t/f3a.png')
        await pg.click('#cmpbar [data-c=list]'); await pg.wait_for_timeout(500); await pg.screenshot(path='t/f3b.png')
        await pg.click('#dlg .clist tbody tr:nth-child(2)'); await pg.wait_for_timeout(300)
        J({'idx': await pg.evaluate("PDV.S.cmp.idx")})
        await pg.evaluate("PDV.runCompare('all')"); await pg.wait_for_timeout(1200)
        J({'all': await pg.evaluate("PDV.S.cmp.changes.length")})
        await pg.click('#cmpbar [data-c=end]')
        # OCR: open scanned pdf in A as a new tab
        await pg.click('section.pane:nth-of-type(1) .b-more'); await pg.click('section.pane:nth-of-type(1) [data-m=newtab]'); await pg.set_input_files('#fileIn', F+'스캔_청구항.pdf'); await pg.wait_for_timeout(2000)
        J({'tabs': await pg.evaluate("[PDV.panes[0].tabs.length, PDV.panes[0].t.name, PDV.panes[0].t.scanned]"), 'notice': await pg.is_visible('section.pane:nth-of-type(1) .notice'), 'tabbar': await pg.is_visible('section.pane:nth-of-type(1) .tabbar')})
        await pg.click('section.pane:nth-of-type(1) .notice [data-n=ocr]'); await pg.wait_for_timeout(300)
        await pg.click('#dlg .btn.pri')
        await pg.wait_for_function("PDV.panes[0].t.ocr.size>0 && document.querySelector('section.pane:nth-of-type(1) .loading').hidden", timeout=180000)
        await pg.wait_for_timeout(1200)
        J({'ocrSpans': await pg.evaluate("[...document.querySelectorAll('section.pane:nth-of-type(1) .textLayer span')].map(s=>s.textContent).join('').slice(0,300)")})
        await pg.screenshot(path='t/f3c.png')
        await pg.click('section.pane:nth-of-type(1) .view'); await pg.keyboard.press('Control+f'); await pg.keyboard.type('래치 핀'); await pg.wait_for_timeout(900)
        J({'ocrSearch': await pg.inner_text('section.pane:nth-of-type(1) .scount'), 'qm': await pg.evaluate("document.querySelectorAll('section.pane:nth-of-type(1) .qm').length")})
        await pg.keyboard.press('Escape')
        # select OCR text + highlight
        box = await pg.evaluate('''() => { const s=[...document.querySelectorAll('section.pane:nth-of-type(1) .page[data-i="0"] .textLayer span')].find(x=>x.textContent.includes('회전축')); if(!s) return null; const r=s.getBoundingClientRect(); return [r.left,r.top,r.width,r.height]; }''')
        if box:
            x,y,w,h = box; await pg.mouse.move(round(x+3), y+h/2); await pg.mouse.down(); await pg.mouse.move(x+300, y+h/2, steps=8); await pg.mouse.up(); await pg.wait_for_timeout(200)
            await pg.click('#selpop .sw[data-c="0"]'); await pg.wait_for_timeout(200)
            J({'ocrHl': await pg.evaluate("PDV.panes[0].t.hls.map(h=>h.text)")})
        await pg.screenshot(path='t/f3d.png')
        print('ERRS', errs[:10])
        await b.close()
asyncio.run(main())
