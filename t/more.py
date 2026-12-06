import asyncio, json, time
from playwright.async_api import async_playwright
URL = 'file:///home/claude/pdfapp/dist/local/PDF%20%EB%93%80%EC%96%BC%EB%B7%B0%EC%96%B4.html'
def J(x): print(json.dumps(x, ensure_ascii=False))
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        pg = await (await b.new_context(viewport={'width':1500,'height':900})).new_page()
        errs=[]; pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: m.type=='error' and errs.append(m.text[:200]))
        await pg.add_init_script("localStorage.setItem('pdv.seen','true'); window.showOpenFilePicker=undefined;")
        await pg.goto(URL); await pg.wait_for_timeout(600)
        # password
        await pg.click('#pA .b-pick2'); await pg.set_input_files('#fileIn', '/home/claude/pdfapp/t/locked.pdf'); await pg.wait_for_timeout(1200)
        J({'pwdDialog': await pg.is_visible('#dlg'), 'title': await pg.inner_text('#dlg h2')})
        await pg.fill('#dlg .dlg-in', '0000'); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(900)
        J({'retryTitle': await pg.inner_text('#dlg h2')})
        await pg.fill('#dlg .dlg-in', '1234'); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(1800)
        J({'opened': await pg.inner_text('#pA .fname'), 'enc': await pg.evaluate('PDV.panes[0].encrypted'), 'spans': await pg.evaluate("document.querySelectorAll('#pA .textLayer span').length")})
        await pg.click('#pA .b-save'); await pg.wait_for_timeout(300)
        J({'encSaveDialog': await pg.inner_text('#dlg h2')}); await pg.keyboard.press('Escape')
        # big file
        t0=time.time()
        await pg.click('#pB .b-pick2'); await pg.set_input_files('#fileIn', '/home/claude/pdfapp/t/big.pdf')
        await pg.wait_for_function("document.querySelectorAll('#pB .page canvas').length>0", timeout=30000)
        J({'bigFirstPaint_s': round(time.time()-t0,2), 'pages': await pg.evaluate("PDV.panes[1].pages.length")})
        await pg.evaluate("PDV.panes[1].go(250)"); await pg.wait_for_timeout(800)
        J({'afterJump': await pg.evaluate("[PDV.panes[1].cur, document.querySelectorAll('#pB .page canvas').length, document.querySelectorAll('#pB .textLayer').length, document.querySelector('#pB .pnum').value]")})
        t0=time.time()
        await pg.click('#pB .view'); await pg.keyboard.press('Control+f'); await pg.keyboard.type('[14990]')
        await pg.wait_for_function("document.querySelector('#pB .scount').textContent.includes('/')", timeout=30000)
        J({'bigSearch_s': round(time.time()-t0,2), 'res': await pg.inner_text('#pB .scount'), 'cur': await pg.evaluate('PDV.panes[1].cur')})
        await pg.keyboard.press('Escape')
        # sync with offset delta
        await pg.evaluate("PDV.panes[1].go(10)"); await pg.wait_for_timeout(300)
        await pg.keyboard.press('s'); await pg.wait_for_timeout(100)
        await pg.evaluate("PDV.panes[0].view.scrollTop = PDV.panes[0].tops[1] + 50"); await pg.wait_for_timeout(300)
        J({'syncDelta': await pg.evaluate('[PDV.S.syncDelta, PDV.panes[0].cur, PDV.panes[1].cur]')})
        # OPFS overwrite path
        ok = await pg.evaluate('''async () => { try { const root = await navigator.storage.getDirectory(); const fh = await root.getFileHandle('ow.pdf', {create:true}); const src = await (await fetch('data:application/pdf;base64,'+btoa(String.fromCharCode(...(await PDV.panes[1].build()).out.slice(0,0))))).arrayBuffer(); return 'opfs ok'; } catch(e) { return 'opfs err '+e.message; } }''')
        J({'opfs': ok})
        print('ERRS', errs[:10])
        await b.close()
asyncio.run(main())
