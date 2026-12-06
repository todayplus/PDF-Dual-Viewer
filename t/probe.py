import asyncio, json
from playwright.async_api import async_playwright
URL = 'file:///home/claude/pdfapp/dist/local/PDF%20%EB%93%80%EC%96%BC%EB%B7%B0%EC%96%B4.html'
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        pg = await (await b.new_context(viewport={'width':1500,'height':900})).new_page()
        await pg.goto(URL); await pg.wait_for_timeout(2500)
        r = await pg.evaluate('''() => { const e=document.elementsFromPoint(56,68)[0]; const r=e.getBoundingClientRect(); return [e.outerHTML.slice(0,200), r.x,r.y,r.width,r.height, e.parentNode.className]; const s=getSelection(); const f=document.querySelector('#pA .fname'); const cs=getComputedStyle(f);
          return {sel:s.toString(), type:s.type, anchor: s.anchorNode && (s.anchorNode.nodeName+':'+(s.anchorNode.textContent||'').slice(0,20)), font: cs.fontFamily, fonts:[...document.fonts].map(x=>x.family).slice(0,5)} }''')
        print(json.dumps(r, ensure_ascii=False))
        await pg.screenshot(path='t/p.png', clip={'x':40,'y':52,'width':120,'height':32})
        await b.close()
asyncio.run(main())
