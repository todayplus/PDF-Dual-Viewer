import asyncio, json, time
from playwright.async_api import async_playwright
def J(x): print(json.dumps(x, ensure_ascii=False), flush=True)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        ctx = await b.new_context(viewport={'width':1400,'height':860})
        await ctx.add_init_script("window.showOpenFilePicker=undefined;")
        pg = await ctx.new_page()
        errs=[]; pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: m.type=='error' and errs.append(m.text[:160]))
        reqs=[]; pg.on('request', lambda r: reqs.append(r.url.split('/')[-1]))
        await pg.goto('http://localhost:8765/index.html'); await pg.wait_for_timeout(3500)
        J({'samples': [await pg.inner_text('#pA .fname'), await pg.inner_text('#pB .fname')], 'loaded': sorted(set(x for x in reqs if x.endswith('.js')))})
        await pg.click('#pB .b-more'); await pg.click('#pB [data-m=newtab]'); await pg.set_input_files('#fileIn', '/home/claude/pdfapp/t/folder/스캔_청구항.pdf'); await pg.wait_for_timeout(2000)
        t0=time.time()
        r = await pg.evaluate("(async()=>{const P=PDV.panes[1]; await PDV.runOcr(P,P.t,[0],'kor+eng','normal'); return (P.t.ocr.get(0)||{items:[]}).items.map(i=>i.str).join('').slice(0,60);})()")
        J({'ocr': r, 's': round(time.time()-t0,1), 'ocrAssets': sorted(set(x for x in reqs if x.startswith('ocr') or x.startswith('tess')))})
        print('ERRS', errs[:6])
        await b.close()
asyncio.run(main())
