import asyncio, json, time, base64
from playwright.async_api import async_playwright
def J(x): print(json.dumps(x, ensure_ascii=False))
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        pg = await (await b.new_context(viewport={'width':1400,'height':860})).new_page()
        errs=[]; pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: m.type=='error' and errs.append(m.text[:200]))
        await pg.goto('http://localhost:8765/index.html'); await pg.wait_for_timeout(3500)
        J({'samples': [await pg.inner_text('#pA .fname'), await pg.inner_text('#pB .fname')], 'hb': await pg.evaluate("document.querySelectorAll('#pA .hb').length")})
        kb = base64.b64encode(open('/home/claude/pdfapp/t/folder/한글_청구항.pdf','rb').read()).decode()
        big = base64.b64encode(open('/home/claude/pdfapp/t/big.pdf','rb').read()).decode()
        # write korean pdf into OPFS and open via handle (simulates a file from the folder dropdown)
        r = await pg.evaluate('''async (kb) => { const root = await navigator.storage.getDirectory(); const fh = await root.getFileHandle('한글.pdf', {create:true}); const w = await fh.createWritable(); await w.write(Uint8Array.from(atob(kb), c=>c.charCodeAt(0))); await w.close();
            await PDV.panes[1].open({name:'한글.pdf', handle: fh}); window._fh = fh; return [PDV.panes[1].pages.length, PDV.panes[1].entry.name]; }''', kb)
        await pg.wait_for_timeout(1200)
        J({'opfsOpen': r, 'spans': await pg.evaluate("[...document.querySelectorAll('#pB .textLayer span')].slice(0,3).map(s=>s.textContent)")})
        # highlight via selection on korean text then overwrite-save
        x,y,w,h = await pg.evaluate('''() => { const s=[...document.querySelectorAll('#pB .textLayer span')].find(x=>x.textContent.includes('래치 핀과')); const r=s.getBoundingClientRect(); return [r.left,r.top,r.width,r.height]; }''')
        await pg.mouse.move(round(x+3), y+h/2); await pg.mouse.down(); await pg.mouse.move(x+w-3, y+h/2, steps=8); await pg.mouse.up(); await pg.wait_for_timeout(200)
        await pg.click('#selpop .sw[data-c="0"]'); await pg.wait_for_timeout(200)
        J({'hlText': await pg.evaluate("PDV.panes[1].hls.at(-1)?.text")})
        await pg.click('#pB .b-save'); await pg.wait_for_timeout(300)
        J({'dlg': await pg.inner_text('#dlg h2')})
        await pg.click('#dlg .btn.pri'); await pg.wait_for_timeout(1500)
        size = await pg.evaluate("_fh.getFile().then(f=>f.size)")
        J({'afterSave': await pg.evaluate("[PDV.panes[1].dirty, PDV.panes[1].hls.map(h=>h.ref)]"), 'fileSize': size})
        # reopen from handle: highlight should come back as editable
        await pg.evaluate("PDV.panes[1].open({name:'한글.pdf', handle:_fh})"); await pg.wait_for_timeout(1500)
        J({'reopen': await pg.evaluate("PDV.panes[1].hls.map(h=>[h.ref,h.text])")})
        # big search timing
        await pg.evaluate(f"PDV.panes[0].open({{name:'big.pdf', bytes: Uint8Array.from(atob('{big}'), c=>c.charCodeAt(0))}})"); await pg.wait_for_timeout(800)
        t0=time.time(); await pg.evaluate("PDV.panes[0].openSearch('[14990]')")
        await pg.wait_for_function("/^\\d+ \\/ \\d+$/.test(document.querySelector('#pA .scount').textContent)", timeout=60000)
        J({'bigSearch_s': round(time.time()-t0,2), 'res': await pg.inner_text('#pA .scount'), 'cur': await pg.evaluate('PDV.panes[0].cur')})
        await pg.screenshot(path='t/http.png')
        print('ERRS', errs[:10])
        await b.close()
asyncio.run(main())
