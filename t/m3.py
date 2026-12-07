import asyncio, json
from playwright.async_api import async_playwright
URL = 'file:///home/claude/pdfapp/dist/local/PDF%20%EB%93%80%EC%96%BC%EB%B7%B0%EC%96%B4.html'
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        ctx = await b.new_context(viewport={'width': 1500, 'height': 900}); pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(URL); await pg.wait_for_timeout(2000)
        await pg.click('#b-help'); await pg.wait_for_timeout(300)
        title = await pg.inner_text('#dlg h2'); btns = await pg.eval_on_selector_all('#dlg .dlg-btns button', 'e=>e.map(x=>x.textContent)')
        rows = await pg.evaluate("document.querySelectorAll('#dlg table.keys tr').length")
        async with ctx.expect_page() as np:
            await pg.click('#dlg .dlg-btns button:has-text("사용설명서 열기")')
        m = await np.value; await m.wait_for_load_state(); 
        print(json.dumps({'title': title, 'btns': btns, 'rows': rows, 'manualTitle': await m.title(), 'topbarOneRow1500': await pg.evaluate("document.querySelector('header.top').offsetHeight"), 'errors': errs}, ensure_ascii=False))
        await b.close()
asyncio.run(main())
