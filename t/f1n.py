import asyncio, json
from playwright.async_api import async_playwright
URL = 'file:///home/claude/pdfapp/dist/local/PDF%20%EB%93%80%EC%96%BC%EB%B7%B0%EC%96%B4.html'
def J(x): print(json.dumps(x, ensure_ascii=False))
async def sel_span(pg, pane, page, start, frac=0.6):
    x,y,w,h = await pg.evaluate(f'''() => {{ const s=[...document.querySelectorAll('{pane} .page[data-i="{page}"] .textLayer span')].find(x=>x.textContent.startsWith('{start}')); const r=s.getBoundingClientRect(); return [r.left,r.top,r.width,r.height]; }}''')
    await pg.mouse.move(round(x+3), y+h/2); await pg.mouse.down(); await pg.mouse.move(x+w*frac, y+h/2, steps=8); await pg.mouse.up(); await pg.wait_for_timeout(200)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        pg = await (await b.new_context(viewport={'width':1500,'height':900}, accept_downloads=True)).new_page()
        errs=[]; pg.on('pageerror', lambda e: errs.append('PE '+str(e))); pg.on('console', lambda m: m.type=='error' and errs.append(m.text[:200]))
        await pg.goto(URL); await pg.wait_for_timeout(3000)
        H = lambda k: pg.evaluate(f"PDV.panes[{k}].t.hls.map(h=>[h.k,h.label,h.text.slice(0,25)])")
        await sel_span(pg, 'section.pane:nth-of-type(1)', 0, '[0001]')
        J({'selpop': await pg.is_visible('#selpop')})
        await pg.click('#selpop [data-k="ul"]'); await pg.click('#selpop .sw[data-c="2"]'); await pg.wait_for_timeout(200)
        J({'afterUL': await H(0), 'ulDivs': await pg.evaluate("document.querySelectorAll('section.pane:nth-of-type(1) .hb.ul').length")})
        # click existing yellow highlight -> label/memo/kind
        hb = await pg.evaluate("(()=>{const r=[...document.querySelectorAll('section.pane:nth-of-type(1) .page[data-i=\"0\"] .hb.hl')][0].getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()")
        await pg.mouse.click(hb[0], hb[1]); await pg.wait_for_timeout(200)
        J({'hlpop': await pg.is_visible('#hlpop'), 'lbl': await pg.input_value('#hlpop .lbl'), 'memo': await pg.input_value('#hlpop .memo')})
        await pg.fill('#hlpop .lbl', '1-1'); await pg.click('#hlpop [data-k="so"]'); await pg.wait_for_timeout(100)
        J({'edited': await pg.evaluate("(c=>[c.h.label,c.h.k,c.h.mod])(PDV.S.hlCur)"), 'soDivs': await pg.evaluate("document.querySelectorAll('section.pane:nth-of-type(1) .hb.so').length")})
        await pg.keyboard.press('Escape')
        # jumps
        await pg.click('section.pane:nth-of-type(1) .pnum'); await pg.keyboard.type('c3'); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(700)
        J({'claim3': await pg.evaluate("[PDV.panes[0].t.cur, PDV.panes[0].t.index && PDV.panes[0].t.index.claims.map(c=>c.n), PDV.panes[0].t.flash]")})
        await pg.click('section.pane:nth-of-type(1) .pnum'); await pg.keyboard.type('0005'); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(500)
        J({'para5': await pg.evaluate("[PDV.panes[0].t.cur, PDV.panes[0].t.index.paras.map(c=>c.label)]")})
        await pg.screenshot(path='t/f1a.png')
        # both-pane jump via toc chips
        await pg.click('section.pane:nth-of-type(1) .tabs [data-t=toc]'); await pg.wait_for_timeout(300)
        await pg.check('section.pane:nth-of-type(1) .jb'); await pg.click('section.pane:nth-of-type(1) .chip[data-j="p5"]'); await pg.wait_for_timeout(600)
        J({'both': await pg.evaluate("[PDV.panes[0].t.cur, PDV.panes[1].t.cur, PDV.panes[1].t.index && PDV.panes[1].t.index.paras.map(c=>c.label), PDV.panes[1].t.index && PDV.panes[1].t.index.claims.map(c=>c.n)]"), 'chips': await pg.evaluate("document.querySelectorAll('section.pane:nth-of-type(1) .chip').length")})
        await pg.screenshot(path='t/f1b.png')
        print('ERRS', errs[:10])
        await b.close()
asyncio.run(main())
