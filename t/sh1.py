# v1.9.0 스캔 문서 선명하게: detection per page + before/after crops of the right pane
import asyncio, json, sys
from playwright.async_api import async_playwright
URL = 'file:///home/claude/pdfapp/dist/local/PDF%20%EB%93%80%EC%96%BC%EB%B7%B0%EC%96%B4.html'
SC = '/home/claude/pdfapp/t/scan/'
DSF = float(sys.argv[1]) if len(sys.argv) > 1 else 1
def J(x): print(json.dumps(x, ensure_ascii=False), flush=True)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        ctx = await b.new_context(viewport={'width': 1694, 'height': 1000}, device_scale_factor=DSF)
        await ctx.add_init_script("window.showOpenFilePicker=undefined; localStorage.clear()")
        pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append('PE ' + str(e)))
        pg.on('console', lambda m: m.type in ('error', 'warning') and errs.append(m.text[:200]))
        await pg.goto(URL); await pg.wait_for_timeout(2500)
        async def openIn(i, f):
            await pg.click(f'section.pane >> nth={i} >> .b-more'); await pg.click(f'section.pane >> nth={i} >> [data-m=newtab]')
            await pg.set_input_files('#fileIn', [f]); await pg.wait_for_timeout(2500)
        for f in ['공보스캔_200dpi.pdf', '공보스캔_OCR.pdf', '일반_그림배경.pdf', '공보스캔_300dpi.pdf', '공보스캔_컬러.pdf', '공보스캔_1bit.pdf']: await openIn(1, SC + f)
        await pg.wait_for_timeout(1500)
        info = "PDV.panes.map(P=>P.tabs.map(t=>[t.name, t.pages.map(p=>p.scan===undefined?'?':p.scan?'S':'-').join(''), t.pages.map(p=>p.sharp?'*':'.').join('')]))"
        J({'dsf': DSF, 'btn': await pg.get_attribute('#b-sharp', 'aria-pressed'), 'now': await pg.evaluate(info)})
        # visit every tab of pane 2 so each first page is rendered and classified
        n = await pg.evaluate("PDV.panes[1].tabs.length")
        for k in range(n):
            await pg.evaluate(f"PDV.panes[1].switchTo(PDV.panes[1].tabs[{k}])"); await pg.wait_for_timeout(900)
        await pg.evaluate(f"PDV.panes[1].switchTo(PDV.panes[1].tabs.find(t=>t.name.includes('1bit')))"); await pg.wait_for_timeout(1200)
        J({'classified': await pg.evaluate(info)})
        box = await pg.evaluate("(()=>{const r=PDV.panes[1].t.pages[0].el.getBoundingClientRect();return {x:r.left,y:r.top,w:r.width,h:r.height}})()")
        clip = {'x': box['x'], 'y': box['y'], 'width': box['w'], 'height': min(560, 1000 - box['y'])}
        await pg.screenshot(path=f't/sh1_on_{DSF:g}.png', clip=clip)
        t0 = await pg.evaluate("performance.now()")
        await pg.click('#b-sharp'); await pg.wait_for_timeout(1500)
        J({'off': await pg.get_attribute('#b-sharp', 'aria-pressed'), 'toast': await pg.evaluate("document.querySelector('#toast')?.innerText"), 'state': await pg.evaluate(info)})
        await pg.screenshot(path=f't/sh1_off_{DSF:g}.png', clip=clip)
        await pg.keyboard.press('d'); await pg.wait_for_timeout(1500)
        J({'keyD': await pg.get_attribute('#b-sharp', 'aria-pressed'), 'ls': await pg.evaluate("localStorage.getItem('sharp') ?? Object.keys(localStorage).filter(k=>k.includes('sharp')).map(k=>[k,localStorage[k]])")})
        # timing of one sharpen at this size
        J({'ms': await pg.evaluate("(()=>{const c=PDV.panes[1].t.pages[0].canvas, d=document.createElement('canvas'); d.width=c.width; d.height=c.height; d.getContext('2d').drawImage(c,0,0); const t=performance.now(); PDV.sharpenCanvas(d); return [c.width,c.height,Math.round(performance.now()-t)]})()")})
        await pg.screenshot(path=f't/sh1_full_{DSF:g}.png')
        J({'errors': errs})
        await b.close()
asyncio.run(main())
