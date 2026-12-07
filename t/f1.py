import asyncio, json
from playwright.async_api import async_playwright
URL = 'file:///home/claude/pdfapp/dist/local/PDF%20%EB%93%80%EC%96%BC%EB%B7%B0%EC%96%B4.html'
F = '/home/claude/pdfapp/t/folder/'
def J(x): print(json.dumps(x, ensure_ascii=False), flush=True)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        ctx = await b.new_context(viewport={'width': 1853, 'height': 1000})
        await ctx.add_init_script("window.showOpenFilePicker=undefined; if(!sessionStorage.k){localStorage.clear();sessionStorage.k=1}")
        pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append('PE ' + str(e) + ' @ ' + (e.stack or '')[:600]))
        pg.on('console', lambda m: m.type == 'error' and errs.append(m.text[:200]))
        await pg.goto(URL); await pg.wait_for_timeout(2500)
        # pane1: big.pdf (main), pane2: 예시B, pane3: big2.pdf, pane4: 청구항_보정후
        await pg.evaluate("PDV.panes[0].closeTab(PDV.panes[0].t,true)")
        await pg.click('section.pane >> nth=0 >> .b-pick2')
        await pg.set_input_files('#fileIn', ['/home/claude/pdfapp/t/big.pdf', '/tmp/big2.pdf', F + '청구항_보정후.pdf']); await pg.wait_for_timeout(4000)
        names = lambda: pg.evaluate("PDV.panes.map(P=>P.t&&P.t.doc?P.t.name.replace('.pdf',''):'-')")
        vis = lambda: pg.evaluate("PDV.panes.map(P=>getComputedStyle(P.el).display!=='none'?Math.round(P.el.getBoundingClientRect().width):0)")
        J({'names': await names(), 'n': await pg.evaluate('PDV.panes.length')})
        await pg.click('[data-lay=f]'); await pg.wait_for_timeout(1200)
        strip = lambda: pg.evaluate("(()=>{const s=document.querySelector('#fstrip');return {shown:!s.hidden,w:Math.round(s.getBoundingClientRect().width),cards:[...s.querySelectorAll('.fs-c')].map(c=>(c.classList.contains('on')?'*':'')+c.innerText.replace(/\\s+/g,' ').trim()),imgs:s.querySelectorAll('.fs-img canvas').length}})()")
        J({'f_vis': await vis(), 'strip': await strip()})
        await pg.screenshot(path='t/f1a.png')
        # click card for pane 3 -> right side becomes pane 3
        await pg.click('#fstrip .fs-c[data-ps="2"]'); await pg.wait_for_timeout(800)
        J({'card3': await vis(), 'active': await pg.evaluate('PDV.S.active'), 'on': (await strip())['cards']})
        # keyboard ] -> pane 4, [ -> pane 3
        await pg.click('section.pane:nth-of-type(1) .view'); await pg.keyboard.press(']'); await pg.wait_for_timeout(300)
        await pg.keyboard.press(']'); await pg.wait_for_timeout(500)
        k1 = await vis()
        await pg.keyboard.press('['); await pg.wait_for_timeout(500)
        J({'keys': [k1, await vis()], 'active': await pg.evaluate('PDV.S.active')})
        # hidden pane keeps its page: pane3 (big2) to page 50, switch to pane 2 and back
        await pg.evaluate("PDV.panes[2].go(49)"); await pg.wait_for_timeout(600)
        await pg.click('#fstrip .fs-c[data-ps="1"]'); await pg.wait_for_timeout(600)
        mid = await pg.evaluate("PDV.panes[2].t.cur")
        await pg.click('#fstrip .fs-c[data-ps="2"]'); await pg.wait_for_timeout(900)
        J({'keepPage': [mid, await pg.evaluate("PDV.panes[2].t.cur"), await pg.evaluate("PDV.panes[2].getPos().i")]})
        # sync with a hidden pane: main at 10, pane3 at 50 -> offset 40; hide pane3, scroll main to 30 -> pane3 should be at 70 when shown
        await pg.evaluate("PDV.panes[0].go(10)"); await pg.wait_for_timeout(500)
        await pg.keyboard.press('s'); await pg.wait_for_timeout(200)
        await pg.click('#fstrip .fs-c[data-ps="3"]'); await pg.wait_for_timeout(500)
        await pg.evaluate("PDV.panes[0].go(30)"); await pg.wait_for_timeout(700)
        hidCur = await pg.evaluate("PDV.panes[2].t.cur")
        J({'stripPageWhileHidden': [c for c in (await strip())['cards'] if c.startswith('3')]})
        await pg.click('#fstrip .fs-c[data-ps="2"]'); await pg.wait_for_timeout(1200)
        J({'syncHidden': {'base': await pg.evaluate('PDV.S.syncBase'), 'hiddenCur': hidCur, 'shownPos': await pg.evaluate("PDV.panes[2].getPos().i"), 'main': await pg.evaluate("PDV.panes[0].getPos().i")}})
        await pg.keyboard.press('s')
        # splitter drag and double-click
        sp = await pg.evaluate("(()=>{const r=document.querySelector('#panes > .split').getBoundingClientRect();return [r.left+3,r.top+300]})()")
        await pg.mouse.move(*sp); await pg.mouse.down(); await pg.mouse.move(sp[0] + 200, sp[1], steps=6); await pg.mouse.up(); await pg.wait_for_timeout(400)
        J({'afterSplit': await vis(), 'fsz': await pg.evaluate('PDV.S.fsz.map(v=>+v.toFixed(2))')})
        await pg.dblclick('#panes > .split'); await pg.wait_for_timeout(400)
        J({'splitReset': await vis()})
        # drag the right pane's header onto the left half of the main pane -> they trade places
        g = await pg.evaluate("(()=>{const r=PDV.S.fpane.el.querySelector('.pno').getBoundingClientRect();return [r.left+5,r.top+5]})()")
        r0 = await pg.evaluate("(()=>{const r=PDV.panes[0].el.getBoundingClientRect();return [r.left+80,(r.top+r.bottom)/2]})()")
        await pg.mouse.move(*g); await pg.mouse.down(); await pg.mouse.move(g[0] - 20, g[1] + 5, steps=3); await pg.mouse.move(*r0, steps=10); await pg.mouse.up(); await pg.wait_for_timeout(800)
        J({'swapMain': await names(), 'right': await pg.evaluate("PDV.S.fpane.t.name"), 'vis': await vis()})
        # compare main vs a hidden pane -> that pane is brought to the right
        hidden = await pg.evaluate("PDV.panes.findIndex((P,i)=>i>0&&P!==PDV.S.fpane&&P.doc)")
        await pg.evaluate(f"PDV.runCompare('all',null,null,0,{hidden})"); await pg.wait_for_timeout(2500)
        J({'compareShows': [hidden, await pg.evaluate("PDV.S.fpane.i")]})
        await pg.evaluate("PDV.endCompare()")
        await pg.screenshot(path='t/f1b.png')
        # back to side-by-side: everything visible again, strip hidden
        await pg.click('[data-lay=h]'); await pg.wait_for_timeout(800)
        J({'backToH': await vis(), 'stripHidden': await pg.evaluate("document.querySelector('#fstrip').hidden")})
        await pg.click('[data-lay=f]'); await pg.wait_for_timeout(500)
        await pg.reload(); await pg.wait_for_timeout(2500)
        J({'reloadLayout': await pg.evaluate("[PDV.S.layout, document.querySelector('#panes').className]")})
        J({'errors': errs})
        await b.close()
asyncio.run(main())
