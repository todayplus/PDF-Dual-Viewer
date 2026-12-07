# parameter variants for the tone curve / unsharp mask, on the same unsharpened render
import asyncio, json, sys, base64
from playwright.async_api import async_playwright
URL = 'file:///home/claude/pdfapp/dist/local/PDF%20%EB%93%80%EC%96%BC%EB%B7%B0%EC%96%B4.html'
SC = '/home/claude/pdfapp/t/scan/'
DSF = float(sys.argv[1]) if len(sys.argv) > 1 else 1
FILE = sys.argv[2] if len(sys.argv) > 2 else '공보스캔_1bit.pdf'
V = [(1, 0), (1.55, 0.5)]
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        ctx = await b.new_context(viewport={'width': 1694, 'height': 1000}, device_scale_factor=DSF)
        await ctx.add_init_script("window.showOpenFilePicker=undefined; localStorage.clear(); localStorage.setItem('pdv.sharp','false')")
        pg = await ctx.new_page()
        await pg.goto(URL); await pg.wait_for_timeout(2500)
        await pg.click('section.pane >> nth=1 >> .b-more'); await pg.click('section.pane >> nth=1 >> [data-m=newtab]')
        await pg.set_input_files('#fileIn', [SC + FILE]); await pg.wait_for_timeout(3000)
        out = await pg.evaluate("""(V)=>{const c=PDV.panes[1].t.pages[0].canvas; return V.map(([g,a])=>{const d=document.createElement('canvas'); d.width=c.width; d.height=c.height; d.getContext('2d').drawImage(c,0,0); if(g!==1||a) PDV.sharpenCanvas(d,{gamma:g,amount:a}); return d.toDataURL('image/png')})}""", V)
        for (g, a), u in zip(V, out): open(f't/sh2_{DSF:g}_{g}_{a}.png', 'wb').write(base64.b64decode(u.split(',')[1]))
        await b.close()
asyncio.run(main())
