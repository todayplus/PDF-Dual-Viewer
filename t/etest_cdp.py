import asyncio, json, hashlib, subprocess, os
from playwright.async_api import async_playwright
E = '/home/claude/pdfapp/electron'; EL = E+'/node_modules/electron/dist/electron'
def J(x): print(json.dumps(x, ensure_ascii=False), flush=True)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.connect_over_cdp('http://127.0.0.1:9333')
        pg = [pp for c in b.contexts for pp in c.pages if 'index.html' in pp.url][0]
        errs=[]; pg.on('pageerror', lambda e: errs.append('PE '+str(e)))
        await pg.wait_for_timeout(1500)
        J({'title': await pg.title(), 'native': await pg.evaluate("!!window.pdvNative"), 'A': await pg.inner_text('#pA .fname'), 'B': await pg.inner_text('#pB .fname'), 'entry': await pg.evaluate("PDV.panes[0].t && PDV.panes[0].t.entry.native")})
        # second launch -> single-instance hand-off
        sp = subprocess.Popen([EL, E, '/home/claude/pdfapp/t/etest/doc2.pdf', '--no-sandbox'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True)
        await pg.wait_for_timeout(4000)
        J({'secondExited': sp.poll()})
        J({'afterSecond': [await pg.inner_text('#pA .fname'), await pg.inner_text('#pB .fname')]})
        J({'scan': await pg.evaluate("window.pdvNative.scanFolder('/home/claude/pdfapp/t/folder').then(r=>[r.name, r.files.map(f=>f.path+f.name)])")})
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
        r = PdfReader('/home/claude/pdfapp/t/etest/doc1.pdf'); J({'annots': [str(a.get_object()['/Subtype']) for pg_ in r.pages for a in (pg_.get('/Annots') or [])]})
        J({'recent': await pg.evaluate("JSON.parse(localStorage.getItem('pdv.recentNative')||'[]').map(x=>x.native)")})
        J({'guard': await pg.evaluate("window.pdvNative.write('/tmp/evil.sh', new Uint8Array([1])).then(()=> 'WROTE', e=> 'refused')")})
        await pg.screenshot(path='t/electron.png')
        print('ERRS', errs[:8])
asyncio.run(main())
