import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        pg = await (await b.new_context(viewport={'width':1366,'height':768})).new_page()
        await pg.goto('http://localhost:8765/index.html'); await pg.wait_for_timeout(3000)
        await pg.evaluate("PDV.addTerm('latch pin'); PDV.addTerm('notch'); PDV.addTerm('spring')"); await pg.wait_for_timeout(1200)
        await pg.click('#pA .tabs [data-t=hls]'); await pg.wait_for_timeout(300)
        await pg.screenshot(path='t/l1366.png')
        m = await (await b.new_context(viewport={'width':390,'height':844}, device_scale_factor=2, is_mobile=True, has_touch=True)).new_page()
        await m.goto('http://localhost:8765/index.html'); await m.wait_for_timeout(3500); await m.screenshot(path='t/mobile2.png')
        await b.close()
asyncio.run(main())
