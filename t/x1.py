import asyncio, json
from playwright.async_api import async_playwright
URL = 'file:///home/claude/pdfapp/dist/local/PDF%20%EB%93%80%EC%96%BC%EB%B7%B0%EC%96%B4.html'
F = '/home/claude/pdfapp/t/folder/'
def J(x): print(json.dumps(x, ensure_ascii=False), flush=True)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        ctx = await b.new_context(viewport={'width': 1853, 'height': 990})
        await ctx.add_init_script("window.showOpenFilePicker=undefined; localStorage.clear()")
        pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append('PE ' + str(e)))
        pg.on('console', lambda m: m.type == 'error' and errs.append(m.text[:200]))
        await pg.goto(URL); await pg.wait_for_timeout(2500)   # first run opens two samples in panes 1-2
        await pg.click('[data-lay=h]'); await pg.wait_for_timeout(300)
        await pg.click('section.pane >> nth=0 >> .b-more'); await pg.click('section.pane >> nth=0 >> [data-m=newtab]')
        await pg.set_input_files('#fileIn', ['/home/claude/pdfapp/t/big.pdf', F + '청구항_보정후.pdf']); await pg.wait_for_timeout(3500)
        state = lambda: pg.evaluate("PDV.panes.map(P=>P.tabs.map(t=>(t===P.t?'*':'')+t.name.replace('.pdf','')+(t.hls.length?'['+t.hls.length+(t.dirty?'!':'')+']':'')))")
        # marks: one on the sample in pane 2 (no draft for samples), one on big.pdf (draft), and move big.pdf to page 41
        await pg.evaluate("""(()=>{const P=PDV.panes[1]; P.addHls([{page:0,rects:[[72,700,300,712]],rgb:[1,0.88,0.3],text:'sample mark'}]);
           const Q=PDV.panes[0]; Q.addHls([{page:0,rects:[[72,700,300,712]],rgb:[1,0.88,0.3],text:'big mark'}]); Q.go(40)})()""")
        await pg.wait_for_timeout(900)
        J({'start': await state(), 'n': await pg.evaluate('PDV.panes.length'), 'bigPage': await pg.evaluate('PDV.panes[0].t.cur')})
        # open the panel
        J({'dlg': await pg.evaluate("document.querySelector('#dlg').open && document.querySelector('#dlg').innerText")})
        await pg.click('#b-tabs'); await pg.wait_for_timeout(300)
        panel = lambda: pg.evaluate("""(()=>{const p=document.querySelector('#tabpanel');return {open:!p.hidden, groups:[...p.querySelectorAll('.xp-gh')].map(g=>g.innerText.replace(/\\s+/g,' ').trim()), rows:[...p.querySelectorAll('.xp-open .xp-row')].map(r=>r.innerText.replace(/\\s+/g,' ').trim()), closed:[...p.querySelectorAll('.xp-closed .xp-row')].map(r=>r.innerText.replace(/\\s+/g,' ').trim()), btn:[...p.querySelectorAll('[data-xa]')].map(b=>b.textContent.trim()+(b.disabled?'(off)':'')).filter(Boolean)}})()""")
        J({'panel': await panel()})
        await pg.screenshot(path='t/x1a.png')
        # tick two tabs (예시A in pane 1, 청구항_보정후 in pane 3) and close the selection
        await pg.click('#tabpanel .xp-row:has-text("예시A") input'); await pg.click('#tabpanel .xp-row:has-text("청구항_보정후") input')
        J({'selBtn': await pg.inner_text('#tabpanel [data-xa=closesel]')})
        await pg.click('#tabpanel [data-xa=closesel]'); await pg.wait_for_timeout(600)
        J({'afterCloseSel': await state(), 'panel': await panel(), 'badge': await pg.inner_text('#b-tabs .nb')})
        # group tick for pane 1 -> its remaining tab is selected
        await pg.click('#tabpanel .xp-gh:has-text("창 1") input')
        J({'groupSel': await pg.evaluate("[...document.querySelectorAll('#tabpanel .xp-open input[data-tid]')].map(i=>i.checked)")})
        await pg.click('#tabpanel .xp-gh:has-text("창 1") input')
        # close all: dirty docs -> confirmation
        await pg.click('#tabpanel [data-xa=closeall]'); await pg.wait_for_timeout(300)
        J({'confirm': await pg.inner_text('#dlg')})
        await pg.click('#dlg .btn.pri'); await pg.wait_for_timeout(800)
        J({'afterCloseAll': await state(), 'panelStillOpen': await pg.evaluate("!document.querySelector('#tabpanel').hidden"), 'closed': (await panel())['closed']})
        await pg.screenshot(path='t/x1b.png')
        # restore all
        await pg.click('#tabpanel [data-xa=restall]'); await pg.wait_for_timeout(4000)
        J({'afterRestoreAll': await state(), 'bigPage': await pg.evaluate("(PDV.panes[0].tabs.find(t=>t.name==='big.pdf')||{}).cur"), 'closedLeft': await pg.evaluate('PDV.S.closed.length'), 'errorsSoFar': errs})
        # close one tab with the tab-bar X, then tick it in the list and restore selected
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(200)
        J({'escClosesPanel': await pg.evaluate("document.querySelector('#tabpanel').hidden")})
        await pg.click('section.pane:nth-of-type(1) .tb1:has-text("예시A") .tx'); await pg.wait_for_timeout(500)
        J({'xClosed': await state(), 'closedNames': await pg.evaluate("PDV.S.closed.map(r=>r.name)")})
        await pg.click('#b-tabs'); await pg.wait_for_timeout(200)
        await pg.click('#tabpanel .xp-closed .xp-row:has-text("예시A") input'); await pg.click('#tabpanel [data-xa=restsel]'); await pg.wait_for_timeout(2000)
        J({'restSel': await state()})
        # outside click closes the panel
        await pg.mouse.click(900, 600); await pg.wait_for_timeout(200)
        J({'outsideCloses': await pg.evaluate("document.querySelector('#tabpanel').hidden")})
        # Ctrl+Shift+T restores the last closed tab
        await pg.click('section.pane:nth-of-type(3) .view'); await pg.keyboard.press('Control+w'); await pg.wait_for_timeout(500)
        before = await state()
        await pg.keyboard.press('Control+Shift+T'); await pg.wait_for_timeout(2000)
        J({'ctrlShiftT': [before, await state()]})
        J({'errors': errs})
        await b.close()
asyncio.run(main())
