import asyncio, json
from playwright.async_api import async_playwright
URL = 'file:///home/claude/pdfapp/dist/local/PDF%20%EB%93%80%EC%96%BC%EB%B7%B0%EC%96%B4.html'
async def trial(b, press_h, start):
    pg = await (await b.new_context(viewport={'width':1500,'height':900})).new_page()
    await pg.goto(URL); await pg.wait_for_timeout(2500)
    if press_h: await pg.keyboard.press('h')
    box = await pg.evaluate(f'''() => {{ const s=[...document.querySelectorAll('#pA .page[data-i="0"] .textLayer span')].find(x=>x.textContent.startsWith('{start}')); const r=s.getBoundingClientRect(); return [r.left,r.top,r.width,r.height]; }}''')
    x,y,w,h = box
    await pg.mouse.move(x+2, y+h/2); await pg.mouse.down(); await pg.mouse.move(x+200, y+h*2.5, steps=8)
    s = await pg.evaluate('getSelection().toString()'); await pg.mouse.up(); await pg.wait_for_timeout(60)
    print(press_h, start, repr(s[:40]), await pg.evaluate('PDV.panes[0].hls.length'))
    await pg.close()
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        for ph in (False, True):
            for st in ('[0001]', '[0004]'):
                await trial(b, ph, st)
        await b.close()
asyncio.run(main())
