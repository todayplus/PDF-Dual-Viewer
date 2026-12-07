# timing of sharpenCanvas at several canvas sizes + zoom/rotate/night/thumb behaviour
import asyncio, json
from playwright.async_api import async_playwright
URL = 'file:///home/claude/pdfapp/dist/local/PDF%20%EB%93%80%EC%96%BC%EB%B7%B0%EC%96%B4.html'
SC = '/home/claude/pdfapp/t/scan/'
def J(x): print(json.dumps(x, ensure_ascii=False), flush=True)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        ctx = await b.new_context(viewport={'width': 1694, 'height': 1000}, device_scale_factor=2)
        await ctx.add_init_script("window.showOpenFilePicker=undefined; localStorage.clear()")
        pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append('PE ' + str(e)))
        pg.on('console', lambda m: m.type in ('error', 'warning') and errs.append(m.text[:200]))
        await pg.goto(URL); await pg.wait_for_timeout(2500)
        await pg.click('section.pane >> nth=1 >> .b-more'); await pg.click('section.pane >> nth=1 >> [data-m=newtab]')
        await pg.set_input_files('#fileIn', [SC + '공보스캔_1bit.pdf']); await pg.wait_for_timeout(3000)
        J({'times': await pg.evaluate("""(()=>{const c=PDV.panes[1].t.pages[0].canvas; return [[1140,1612],[2000,2828],[3000,4243]].map(([w,h])=>{const d=document.createElement('canvas'); d.width=w; d.height=h; const x=d.getContext('2d',{willReadFrequently:true}); x.drawImage(c,0,0,w,h); const t=performance.now(); const ok=PDV.sharpenCanvas(d); return [w*h/1e6, ok, Math.round(performance.now()-t)]})})()""")})
        st = "(()=>{const P=PDV.panes[1], t=P.t; return {scale:+t.scale.toFixed(2), rot:t.rot, pages:t.pages.map(p=>[p.scan, p.sharp, !!p.canvas, p.canvas?.width]), thumbs:t.pages.map(p=>!!p.thumbDone)}})()"
        J({'fit': await pg.evaluate(st)})
        await pg.select_option('section.pane >> nth=1 >> .zsel', '2'); await pg.wait_for_timeout(2500)
        J({'zoom200': await pg.evaluate(st)})
        await pg.click('section.pane >> nth=1 >> .b-rot'); await pg.wait_for_timeout(2500)
        J({'rotated': await pg.evaluate(st)})
        await pg.select_option('section.pane >> nth=1 >> .zsel', 'width'); await pg.wait_for_timeout(2000)
        await pg.click('#b-night'); await pg.wait_for_timeout(800)
        await pg.screenshot(path='t/sh3_night.png', clip={'x': 860, 'y': 80, 'width': 830, 'height': 420})
        await pg.click('#b-night')
        J({'errors': errs})
        await b.close()
asyncio.run(main())
