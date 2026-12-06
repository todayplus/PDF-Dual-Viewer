import asyncio, json
from playwright.async_api import async_playwright
URL = 'file:///home/claude/pdfapp/dist/local/PDF%20%EB%93%80%EC%96%BC%EB%B7%B0%EC%96%B4.html'
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        pg = await (await b.new_context(viewport={'width':1500,'height':900})).new_page()
        await pg.goto(URL); await pg.wait_for_timeout(4000)
        x,y,w,h = await pg.evaluate('''() => { const s=[...document.querySelectorAll('#pA .page[data-i="0"] .textLayer span')].find(x=>x.textContent.startsWith('[0004]')); const r=s.getBoundingClientRect(); return [r.left,r.top,r.width,r.height]; }''')
        for X in range(247, 256):
            dx = X - x
            await pg.mouse.move(x+dx, y+h/2); await pg.mouse.down()
            a = await pg.evaluate("(()=>{const s=getSelection(); return s.anchorNode ? (s.anchorNode.nodeName+'|'+(s.anchorNode.textContent||'').slice(0,12)+'|'+s.anchorOffset+'|'+s.type) : 'none'})()")
            await pg.mouse.move(x+150, y+h/2, steps=6)
            t = await pg.evaluate('getSelection().toString().length')
            await pg.mouse.up(); await pg.mouse.click(5, 880); await pg.wait_for_timeout(50)
            print(X, a, t)
        await b.close()
asyncio.run(main())
