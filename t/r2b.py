import asyncio, json
from playwright.async_api import async_playwright
URL = 'file:///home/claude/pdfapp/dist/local/PDF%20%EB%93%80%EC%96%BC%EB%B7%B0%EC%96%B4.html'
def J(x): print(json.dumps(x, ensure_ascii=False), flush=True)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        ctx = await b.new_context(viewport={'width': 1600, 'height': 950})
        await ctx.add_init_script("window.showOpenFilePicker=undefined; localStorage.clear(); delete Element.prototype.moveBefore")
        pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append('PE ' + str(e)))
        await pg.goto(URL); await pg.wait_for_timeout(2000)
        J({'moveBefore': await pg.evaluate("!!Element.prototype.moveBefore")})
        await pg.evaluate("PDV.panes.forEach(p=>p.doc||0)")
        await pg.click('section.pane >> nth=0 >> .b-more'); await pg.click('section.pane >> nth=0 >> [data-m=newtab]')
        await pg.set_input_files('#fileIn', ['/home/claude/pdfapp/t/big.pdf']); await pg.wait_for_timeout(3500)
        J({'tabs': await pg.evaluate("PDV.panes.map(p=>p.tabs.map(t=>t.name))")})
        await pg.evaluate("PDV.panes[0].go(120)"); await pg.wait_for_timeout(1200)
        before = await pg.evaluate("[PDV.panes[0].view.scrollTop, PDV.panes[0].t.cur, PDV.panes[0].thumbBox.scrollTop]")
        r1 = await pg.evaluate("(()=>{const r=PDV.panes[1].el.getBoundingClientRect();return [r.right-60,(r.top+r.bottom)/2]})()")
        g = await pg.evaluate("(()=>{const r=PDV.panes[0].el.querySelector('.pno').getBoundingClientRect();return [r.left+5,r.top+5]})()")
        await pg.mouse.move(*g); await pg.mouse.down(); await pg.mouse.move(g[0]+20, g[1]+5, steps=3); await pg.mouse.move(*r1, steps=10); await pg.mouse.up(); await pg.wait_for_timeout(800)
        after = await pg.evaluate("[PDV.panes[1].view.scrollTop, PDV.panes[1].t.cur, PDV.panes[1].thumbBox.scrollTop, PDV.panes[1].t.name]")
        J({'paneMoveKeepsScroll': {'before': before, 'after': after}})
        # move big.pdf tab into the other pane, then scroll it and check pages + thumbnails keep rendering there
        await pg.evaluate("PDV.panes[1].t && 0")
        ok = await pg.evaluate("PDV.panes[0].moveTabTo(PDV.panes[1].t)")
        await pg.wait_for_timeout(1500)
        st = await pg.evaluate("(()=>{const P=PDV.panes[0],t=P.t;return {ok:true,name:t.name,cur:t.cur,scroll:P.view.scrollTop,tabs:P.tabs.length,other:PDV.panes[1].t}})()")
        J({'moveTab': ok, 'state': {k: v for k, v in st.items() if k != 'other'}, 'otherEmpty': st['other'] is None})
        await pg.evaluate("PDV.panes[0].go(250)"); await pg.wait_for_timeout(2000)
        J({'renderAfterMove': await pg.evaluate("(()=>{const t=PDV.panes[0].t;return {cur:t.cur,pageCanvas:!!t.pages[250].canvas&&t.pages[250].canvas.width>0,thumbsNear:t.pages.slice(240,260).filter(x=>x.thumbDone).length,vis:t.visThumbs.size}})()")})
        await pg.screenshot(path='t/r2a.png')
        J({'errors': errs})
        await b.close()
asyncio.run(main())
