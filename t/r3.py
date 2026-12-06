import asyncio, json
from playwright.async_api import async_playwright
URL = 'file:///home/claude/pdfapp/dist/local/PDF%20%EB%93%80%EC%96%BC%EB%B7%B0%EC%96%B4.html'
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        ctx = await b.new_context(viewport={'width': 1600, 'height': 950})
        await ctx.add_init_script("window.showOpenFilePicker=undefined; localStorage.clear(); delete Element.prototype.moveBefore")
        pg = await ctx.new_page()
        await pg.goto(URL); await pg.wait_for_timeout(2000)
        await pg.click('section.pane >> nth=0 >> .b-more'); await pg.click('section.pane >> nth=0 >> [data-m=newtab]')
        await pg.set_input_files('#fileIn', ['/home/claude/pdfapp/t/big.pdf']); await pg.wait_for_timeout(3500)
        await pg.evaluate("PDV.panes[0].go(120)"); await pg.wait_for_timeout(1200)
        print(await pg.evaluate("""(()=>{const P=PDV.panes[0],Q=PDV.panes[1],tb=P.thumbBox,m=document.querySelector('#panes');const a=tb.scrollTop, v=P.view.scrollTop;
          document.querySelectorAll('.split').forEach(x=>x.remove());
          m.append(Q.el); const b1=tb.scrollTop; m.append(P.el); const b2=tb.scrollTop;
          P.view.scrollTop=v; const c1=tb.scrollTop; tb.scrollTop=a; const c2=tb.scrollTop;
          return {a,b1,b2,c1,c2,sh:tb.scrollHeight,ch:tb.clientHeight,vsh:P.view.scrollHeight}})()"""))
        await b.close()
asyncio.run(main())
