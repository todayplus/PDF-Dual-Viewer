import asyncio, sys, json
from playwright.async_api import async_playwright
URL = 'file:///home/claude/pdfapp/dist/local/' + 'PDF%20%EB%93%80%EC%96%BC%EB%B7%B0%EC%96%B4.html'
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        ctx = await b.new_context(viewport={'width':1500,'height':900}, device_scale_factor=1)
        pg = await ctx.new_page()
        pg.on('console', lambda m: print('console:', m.type, m.text[:300]))
        pg.on('pageerror', lambda e: print('PAGEERROR', e))
        await pg.goto(URL)
        await pg.wait_for_timeout(4000)
        await pg.screenshot(path='t/s1.png')
        info = await pg.evaluate('''() => ({
          a: document.querySelector('#pA .fname').textContent, b: document.querySelector('#pB .fname').textContent,
          pagesA: document.querySelectorAll('#pA .page').length, canv: document.querySelectorAll('#pA .page canvas').length,
          tl: document.querySelectorAll('#pA .textLayer span').length, hb: document.querySelectorAll('#pA .hb').length,
          hcount: document.querySelector('#pA .hcount').textContent, thumbs: document.querySelectorAll('#pA .th canvas').length })''')
        print(json.dumps(info, ensure_ascii=False))
        await b.close()
asyncio.run(main())
