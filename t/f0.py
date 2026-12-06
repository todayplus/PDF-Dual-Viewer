import asyncio, json
from playwright.async_api import async_playwright
URL = 'file:///home/claude/pdfapp/dist/local/PDF%20%EB%93%80%EC%96%BC%EB%B7%B0%EC%96%B4.html'
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        pg = await (await b.new_context(viewport={'width': 1600, 'height': 950})).new_page()
        await pg.add_init_script("window.showOpenFilePicker=undefined; localStorage.clear()")
        await pg.goto(URL); await pg.wait_for_timeout(2000)
        await pg.click('section.pane >> nth=0 >> .b-more'); await pg.click('section.pane >> nth=0 >> [data-m=newtab]')
        await pg.set_input_files('#fileIn', ['/home/claude/pdfapp/t/big.pdf']); await pg.wait_for_timeout(3000)
        await pg.evaluate("PDV.panes[0].go(80)"); await pg.wait_for_timeout(800)
        a = await pg.evaluate("[PDV.panes[0].view.scrollTop, PDV.panes[0].t.cur]")
        await pg.click('[data-lay="1"]'); await pg.click('#pswitch [data-ps="1"]'); await pg.wait_for_timeout(500)
        mid = await pg.evaluate("[PDV.panes[0].view.scrollTop, getComputedStyle(PDV.panes[0].el).display]")
        await pg.click('#pswitch [data-ps="0"]'); await pg.wait_for_timeout(800)
        print(a, mid, await pg.evaluate("[PDV.panes[0].view.scrollTop, PDV.panes[0].t.cur]"))
        await b.close()
asyncio.run(main())
