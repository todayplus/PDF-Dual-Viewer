import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        m = await (await b.new_context(viewport={'width':390,'height':844}, device_scale_factor=2, is_mobile=True, has_touch=True)).new_page()
        await m.goto('http://localhost:8765/index.html'); await m.wait_for_timeout(3500); await m.screenshot(path='t/mobile.png')
        d = await (await b.new_context(viewport={'width':1366,'height':768}, color_scheme='dark')).new_page()
        await d.goto('http://localhost:8765/index.html'); await d.wait_for_timeout(3000)
        await d.click('#b-night'); await d.click('#pA .tabs [data-t=hls]'); await d.wait_for_timeout(600); await d.screenshot(path='t/dark.png')
        await d.click('#b-help'); await d.wait_for_timeout(300); await d.screenshot(path='t/help.png')
        await b.close()
asyncio.run(main())
