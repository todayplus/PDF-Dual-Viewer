import asyncio, json, os, hashlib
from playwright.async_api import async_playwright
E = '/home/claude/pdfapp/electron'
def J(x): print(json.dumps(x, ensure_ascii=False), flush=True)
async def main():
    async with async_playwright() as p:
        app = await p._electron.launch(executable_path=E+'/node_modules/electron/dist/electron', args=[E, '/home/claude/pdfapp/t/etest/doc1.pdf', '--no-sandbox'], cwd=E)
        pg = await app.first_window()
        errs=[]; pg.on('pageerror', lambda e: errs.append('PE '+str(e))); pg.on('console', lambda m: m.type=='error' and errs.append(m.text[:200]))
        await pg.wait_for_timeout(3500)
        J({'title': await pg.title(), 'native': await pg.evaluate("!!window.pdvNative"), 'A': await pg.inner_text('#pA .fname'), 'B': await pg.inner_text('#pB .fname'), 'entry': await pg.evaluate("PDV.panes[0].t && PDV.panes[0].t.entry.native")})
        # second file via open-paths event (simulates double-clicking another PDF while running)
        await app.evaluate("({BrowserWindow}) => BrowserWindow.getAllWindows()[0].webContents.send('open-paths', ['/home/claude/pdfapp/t/etest/doc2.pdf'])")
        await pg.wait_for_timeout(2000)
        J({'afterSecond': [await pg.inner_text('#pA .fname'), await pg.inner_text('#pB .fname')]})
        # folder scan through the bridge
        r = await pg.evaluate("window.pdvNative.scanFolder('/home/claude/pdfapp/t/folder').then(r=>[r.name, r.files.map(f=>f.path+f.name)])")
        J({'scan': r})
        # highlight in A and overwrite-save through the bridge
        h0 = hashlib.md5(open('/home/claude/pdfapp/t/etest/doc1.pdf','rb').read()).hexdigest()
        box = await pg.evaluate('''() => { const s=[...document.querySelectorAll('#pA .page[data-i="0"] .textLayer span')].find(x=>x.textContent.includes('래치')); const r=s.getBoundingClientRect(); return [r.left,r.top,r.width,r.height]; }''')
        x,y,w,h = box; await pg.mouse.move(round(x+3), y+h/2); await pg.mouse.down(); await pg.mouse.move(x+w*0.7, y+h/2, steps=8); await pg.mouse.up(); await pg.wait_for_timeout(200)
        await pg.click('#selpop .sw[data-c="3"]'); await pg.wait_for_timeout(200)
        await pg.click('#pA .view'); await pg.keyboard.press('Control+s'); await pg.wait_for_timeout(400)
        J({'dlg': await pg.inner_text('#dlg h2')})
        await pg.click('#dlg .btn.pri'); await pg.wait_for_timeout(1500)
        h1 = hashlib.md5(open('/home/claude/pdfapp/t/etest/doc1.pdf','rb').read()).hexdigest()
        J({'fileChanged': h0 != h1, 'dirty': await pg.evaluate('PDV.panes[0].t.dirty')})
        from pypdf import PdfReader
        r = PdfReader('/home/claude/pdfapp/t/etest/doc1.pdf'); J({'annots': [a.get_object()['/Subtype'] for pg_ in r.pages for a in (pg_.get('/Annots') or [])]})
        # recent list persisted with native paths
        J({'recent': await pg.evaluate("JSON.parse(localStorage.getItem('pdv.recentNative')||'[]').map(x=>x.native)")})
        # write guard: refuses other extensions
        J({'guard': await pg.evaluate("window.pdvNative.write('/tmp/evil.sh', new Uint8Array([1])).then(()=> 'WROTE', e=> 'refused')")})
        await pg.screenshot(path='t/electron.png')
        print('ERRS', errs[:8])
        await app.close()
asyncio.run(main())
