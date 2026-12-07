import asyncio, json
from playwright.async_api import async_playwright
URL = 'file:///home/claude/pdfapp/dist/manual/PDF%20%EB%93%80%EC%96%BC%EB%B7%B0%EC%96%B4%20%EC%82%AC%EC%9A%A9%EC%84%A4%EB%AA%85%EC%84%9C%20v1.6.1.html'
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        pg = await (await b.new_context(viewport={'width': 1400, 'height': 900})).new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: m.type == 'error' and errs.append(m.text[:150]))
        await pg.goto(URL); await pg.wait_for_timeout(1500)
        info = await pg.evaluate("""(()=>({title:document.title, imgs:document.images.length, broken:[...document.images].filter(i=>i.complete&&!i.naturalWidth&&i.src).length,
          marks:document.querySelectorAll('.mk').length, keys:document.querySelectorAll('#keys tr').length, vers:[...document.querySelectorAll('.vlog h4')].length,
          ver:[...document.querySelectorAll('.ver')].map(e=>e.textContent).slice(0,3), anchors:[...document.querySelectorAll('nav a')].filter(a=>!document.querySelector(a.getAttribute('href'))).length,
          icons:[...document.querySelectorAll('svg.ic use')].filter(u=>!document.querySelector(u.getAttribute('href'))).length}))()""")
        print(json.dumps(info, ensure_ascii=False))
        for sec, name in [('#intro', 'm_top'), ('#screen', 'm_screen'), ('#mark', 'm_mark'), ('#keys', 'm_keys')]:
            await pg.evaluate(f"document.querySelector('{sec}').scrollIntoView()"); await pg.wait_for_timeout(500)
            await pg.screenshot(path=f't/{name}.png')
        await pg.evaluate("document.querySelector('#screen').scrollIntoView()"); await pg.wait_for_timeout(300)
        await pg.click('#screen .shot'); await pg.wait_for_timeout(300)
        print('lightbox', await pg.evaluate("document.getElementById('lb').classList.contains('on')"))
        await pg.screenshot(path='t/m_lb.png'); await pg.keyboard.press('Escape')
        await pg.set_viewport_size({'width': 420, 'height': 860}); await pg.wait_for_timeout(300)
        await pg.evaluate("document.querySelector('#panes, #panes') ; document.querySelector('#screen').scrollIntoView()"); await pg.wait_for_timeout(300)
        await pg.screenshot(path='t/m_mobile.png')
        await pg.set_viewport_size({'width': 1400, 'height': 900})
        await pg.emulate_media(media='print'); await pg.pdf(path='/tmp/manual.pdf', format='A4', print_background=True)
        print('errors', errs)
        await b.close()
asyncio.run(main())
