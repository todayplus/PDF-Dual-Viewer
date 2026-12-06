import asyncio, json
from playwright.async_api import async_playwright
URL = 'file:///home/claude/pdfapp/dist/local/PDF%20%EB%93%80%EC%96%BC%EB%B7%B0%EC%96%B4.html'
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        for label, init in [('fresh', "localStorage.clear()"), ('upgradeFromH', "localStorage.clear(); localStorage.setItem('pdv.layout', JSON.stringify('h'))")]:
            ctx = await b.new_context(viewport={'width': 1853, 'height': 1000}); pg = await ctx.new_page()
            await pg.add_init_script("if(!sessionStorage.k){" + init + ";sessionStorage.k=1}")
            await pg.goto(URL); await pg.wait_for_timeout(2000)
            first = await pg.evaluate("[PDV.S.layout, document.querySelector('#panes').className, document.querySelector('[data-lay][aria-pressed=true]').dataset.lay]")
            await pg.click('[data-lay=g]'); await pg.wait_for_timeout(300); await pg.reload(); await pg.wait_for_timeout(2000)
            print(label, first, 'after choosing g + reload:', await pg.evaluate("PDV.S.layout"))
            await ctx.close()
        await b.close()
asyncio.run(main())
