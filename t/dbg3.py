import asyncio, json
from playwright.async_api import async_playwright
URL = 'file:///home/claude/pdfapp/dist/local/PDF%20%EB%93%80%EC%96%BC%EB%B7%B0%EC%96%B4.html'
async def trial(b, prep, label):
    pg = await (await b.new_context(viewport={'width':1500,'height':900})).new_page()
    await pg.goto(URL); await pg.wait_for_timeout(6000)
    await pg.evaluate(prep)
    box = await pg.evaluate('''() => { const s=[...document.querySelectorAll('#pA .page[data-i="0"] .textLayer span')].find(x=>x.textContent.startsWith('[0004]')); const r=s.getBoundingClientRect(); return [r.left,r.top,r.width,r.height]; }''')
    x,y,w,h = box
    await pg.mouse.move(x+2, y+h/2); await pg.mouse.down()
    out=[]
    for k in range(1,9):
        await pg.mouse.move(x+2+25*k, y+h/2+3*k*h/8*2.5/3)
        out.append(len(await pg.evaluate('getSelection().toString()')))
    await pg.mouse.up(); await pg.wait_for_timeout(60)
    print(label, out, await pg.evaluate('PDV.panes[0].hls.length'))
    await pg.close()
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        await trial(b, '0', 'baseline')
        await trial(b, "document.querySelectorAll('.endOfContent').forEach(e=>e.remove())", 'no-eoc')
        await trial(b, "document.querySelectorAll('.pbar').forEach(e=>0); PDV.panes[0].view.onpointerdown=null", 'x')
        await b.close()
asyncio.run(main())
