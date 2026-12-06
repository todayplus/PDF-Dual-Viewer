import asyncio, json
from playwright.async_api import async_playwright
URL = 'file:///home/claude/pdfapp/dist/local/PDF%20%EB%93%80%EC%96%BC%EB%B7%B0%EC%96%B4.html'
F = '/home/claude/pdfapp/t/folder/'
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        ctx = await b.new_context(viewport={'width':1600,'height':900}); await ctx.add_init_script('window.showOpenFilePicker=undefined;'); pg = await ctx.new_page()
        errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(URL); await pg.wait_for_timeout(2500)
        await pg.click('section.pane:nth-of-type(2) .b-more'); await pg.click('section.pane:nth-of-type(2) [data-m=newtab]')
        await pg.set_input_files('#fileIn', [F+'청구항_보정전.pdf', F+'청구항_보정후.pdf', F+'한글_청구항.pdf']); await pg.wait_for_timeout(3500)
        print(json.dumps(await pg.evaluate("PDV.panes.map(p=>[p.el.offsetWidth, getComputedStyle(p.side).display])")))
        await pg.screenshot(path='t/n3.png')
        print('ERRS', errs)
        await b.close()
asyncio.run(main())
