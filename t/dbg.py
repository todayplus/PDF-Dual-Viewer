import asyncio, json
from playwright.async_api import async_playwright
URL = 'file:///home/claude/pdfapp/dist/local/PDF%20%EB%93%80%EC%96%BC%EB%B7%B0%EC%96%B4.html'
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        pg = await (await b.new_context(viewport={'width':1500,'height':900})).new_page()
        pg.on('pageerror', lambda e: print('PAGEERROR', e))
        await pg.goto(URL); await pg.wait_for_timeout(3000)
        await pg.keyboard.press('h')
        print(await pg.evaluate('PDV.S.mode'))
        box = await pg.evaluate('''() => { const s=[...document.querySelectorAll('#pA .page[data-i="0"] .textLayer span')].find(x=>x.textContent.startsWith('[0004]')); const r=s.getBoundingClientRect(); return [r.left,r.top,r.width,r.height]; }''')
        x,y,w,h = box; print(box)
        print(await pg.evaluate(f'(()=>{{const e=document.elementFromPoint({x+2},{y+h/2});return e.tagName+"."+e.className+":"+(e.textContent||"").slice(0,30)}})()')); await pg.mouse.move(x+2, y+h/2); await pg.mouse.down(); await pg.mouse.move(x+200, y+h*2.5, steps=8)
        print('during', repr(await pg.evaluate('getSelection().toString()'))[:80])
        await pg.mouse.up(); await pg.wait_for_timeout(50)
        print('after', repr(await pg.evaluate('getSelection().toString()'))[:80], await pg.evaluate('PDV.panes[0].hls.length'))
        await b.close()
asyncio.run(main())
