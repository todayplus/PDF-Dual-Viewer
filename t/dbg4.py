import asyncio, json
from playwright.async_api import async_playwright
URL = 'file:///home/claude/pdfapp/dist/local/PDF%20%EB%93%80%EC%96%BC%EB%B7%B0%EC%96%B4.html'
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        pg = await (await b.new_context(viewport={'width':1500,'height':900})).new_page()
        await pg.goto(URL); await pg.wait_for_timeout(4000)
        async def box(t):
            return await pg.evaluate(f'''() => {{ const s=[...document.querySelectorAll('#pA .page[data-i="0"] .textLayer span')].find(x=>x.textContent.startsWith('{t}')); const r=s.getBoundingClientRect(); return [r.left,r.top,r.width,r.height]; }}''')
        for t, dx, dy in [('[0004]', 0.6, 0), ('[0004]', 0.6, 0.3), ('[0004]', 0.6, 1.0), ('[0004]', 0.6, 2.0), ('[0005]', 0.3, 3.5)]:
            x,y,w,h = await box(t)
            await pg.mouse.move(x+3, y+h/2); await pg.mouse.down(); await pg.mouse.move(x+w*dx, y+h/2+h*dy, steps=8)
            s = await pg.evaluate('getSelection().toString()'); await pg.mouse.up(); await pg.wait_for_timeout(100)
            print(t, dx, dy, len(s), repr(s[-30:]), 'popup', await pg.is_visible('#selpop'))
            await pg.mouse.click(5, 880); await pg.wait_for_timeout(100)
        await b.close()
asyncio.run(main())
