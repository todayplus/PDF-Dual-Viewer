import asyncio, json, time
from playwright.async_api import async_playwright
URL = 'file:///home/claude/pdfapp/dist/local/PDF%20%EB%93%80%EC%96%BC%EB%B7%B0%EC%96%B4.html'
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        ctx = await b.new_context(viewport={'width':1300,'height':800})
        await ctx.add_init_script("localStorage.setItem('pdv.seen','true'); window.showOpenFilePicker=undefined;")
        pg = await ctx.new_page()
        pg.on('console', lambda m: print('C:', m.type, m.text[:250]))
        pg.on('pageerror', lambda e: print('PE', e))
        pg.on('worker', lambda w: print('WORKER', w.url[:60]))
        await pg.goto(URL); await pg.wait_for_timeout(600)
        await pg.click('#pA .b-pick2'); await pg.set_input_files('#fileIn', '/home/claude/pdfapp/t/folder/스캔_청구항.pdf'); await pg.wait_for_timeout(1500)
        t0=time.time()
        r = await pg.evaluate('''async () => { try { const P=PDV.panes[0]; await PDV.runOcr(P, P.t, [0], 'kor+eng', 'normal'); return [P.t.ocr.size, (P.t.ocr.get(0)||{items:[]}).items.map(i=>i.str).join('')]; } catch(e) { return 'ERR '+e.message+' '+e.stack; } }''')
        print('RESULT', round(time.time()-t0,1), json.dumps(r, ensure_ascii=False))
        await b.close()
asyncio.run(main())
