import asyncio, json
from playwright.async_api import async_playwright
URL = 'file:///home/claude/pdfapp/dist/local/PDF%20%EB%93%80%EC%96%BC%EB%B7%B0%EC%96%B4.html'
F = '/home/claude/pdfapp/t/folder/'
def J(x): print(json.dumps(x, ensure_ascii=False), flush=True)
CHECK = """(()=>PDV.panes.map(P=>{const r=P.el.getBoundingClientRect(), bs=P.el.querySelector('.b-side').getBoundingClientRect(), mo=P.el.querySelector('.b-more').getBoundingClientRect();
  const tabs=[...P.el.querySelectorAll('.side .tabs button')];
  return {w:Math.round(r.width), sideBtn: bs.width>0, side: getComputedStyle(P.side).display!=='none' ? Math.round(P.side.getBoundingClientRect().width) : 0,
    moreInside: mo.width>0 && mo.right<=r.right+0.5, tabsOverflow: tabs.some(b=>b.scrollWidth>b.clientWidth+1), labels: tabs.map(b=>b.innerText.replace(/\\n/g,' '))}}))()"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        ctx = await b.new_context(viewport={'width': 1891, 'height': 1007})
        await ctx.add_init_script("window.showOpenFilePicker=undefined; localStorage.clear()")
        pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append('PE ' + str(e)))
        await pg.goto(URL); await pg.wait_for_timeout(2500)
        await pg.click('section.pane >> nth=0 >> .b-more'); await pg.click('section.pane >> nth=0 >> [data-m=newtab]')
        await pg.set_input_files('#fileIn', [F + '청구항_보정전.pdf', F + '청구항_보정후.pdf', F + '한글_청구항.pdf']); await pg.wait_for_timeout(3500)
        await pg.click('[data-lay=h]'); await pg.wait_for_timeout(600)
        J({'n': await pg.evaluate('PDV.panes.length'), 'panes4': await pg.evaluate(CHECK)})
        J({'dbg': await pg.evaluate("PDV.panes.map(P=>{const r=P.el.getBoundingClientRect(),pb=P.el.querySelector('.pbar'),mo=P.el.querySelector('.b-more').getBoundingClientRect();return [Math.round(r.right),Math.round(mo.right),pb.scrollWidth,pb.clientWidth,[...pb.children].filter(c=>c.getBoundingClientRect().width>0).map(c=>c.className.split(' ').pop()+':'+Math.round(c.getBoundingClientRect().width))]})")})
        await pg.screenshot(path='t/s1a.png')
        # per-pane toggle via its own button
        await pg.click('section.pane:nth-of-type(3) .b-side'); await pg.wait_for_timeout(300)
        J({'pane3off': await pg.evaluate("PDV.panes.map(P=>P.sideOn)"), 'btn': await pg.get_attribute('#b-sides', 'aria-pressed')})
        # global toggle: some on -> all off, then all on
        await pg.click('#b-sides'); await pg.wait_for_timeout(300)
        J({'allOff': await pg.evaluate("PDV.panes.map(P=>P.sideOn)"), 'btn': await pg.get_attribute('#b-sides', 'aria-pressed')})
        await pg.screenshot(path='t/s1b.png')
        await pg.click('section.pane:nth-of-type(1) .view'); await pg.keyboard.press('Shift+T'); await pg.wait_for_timeout(300)
        J({'shiftT_allOn': await pg.evaluate("PDV.panes.map(P=>P.sideOn)"), 'btn': await pg.get_attribute('#b-sides', 'aria-pressed')})
        await pg.keyboard.press('t'); await pg.wait_for_timeout(200)
        J({'t_one': await pg.evaluate("PDV.panes.map(P=>P.sideOn)")})
        await pg.keyboard.press('t')
        for n in (5, 6):
            await pg.click('#pcount [data-pc="+"]'); await pg.wait_for_timeout(500)
            await pg.click('[data-lay=h]'); await pg.wait_for_timeout(600)
            J({f'panes{n}_h': await pg.evaluate(CHECK)})
        await pg.screenshot(path='t/s1c.png')
        await pg.click('[data-lay=g]'); await pg.wait_for_timeout(600)
        J({'panes6_grid': await pg.evaluate(CHECK)})
        J({'errors': errs})
        await b.close()
asyncio.run(main())
